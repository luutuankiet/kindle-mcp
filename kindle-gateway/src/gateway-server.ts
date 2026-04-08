import express, { Request, Response } from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { DeviceRegistry } from './device-registry';
import { KindleClient } from './kindle-client';
import { z } from 'zod';

// --- Type helper to bypass TS2589 with McpServer.tool() + Zod 3.25 ---
// Zod 3.25 changed internal type hierarchy, causing McpServer's generic
// inference chain to exceed TS depth limits. This wrapper breaks the chain.
type ToolResult = { content: Array<{ type: 'text'; text: string }>; isError?: boolean };
type ToolArgs = Record<string, string | undefined>;

function defineTool(
  server: McpServer,
  name: string,
  description: string,
  schema: Record<string, z.ZodTypeAny>,
  handler: (args: ToolArgs) => Promise<ToolResult>
): void {
  (server.tool as Function)(name, description, schema, handler);
}

export function createApp(registry: DeviceRegistry) {
  const app = express();
  app.use(express.json());

  // --- Registration endpoint ---
  app.post('/register', (req: Request, res: Response) => {
    const { name, ip, port, tools } = req.body;

    if (!name || !ip || !port) {
      res.status(400).json({ error: 'Missing required fields: name, ip, port' });
      return;
    }

    const device = registry.register(
      name,
      ip,
      port,
      tools || ['read_files', 'run_command', 'device_status']
    );

    console.log(`[registry] Device registered: ${name} at ${ip}:${port}`);
    res.json({ ok: true, device });
  });

  // --- Health endpoint ---
  app.get('/health', (_req: Request, res: Response) => {
    res.json({ ok: true, devices: registry.list().length });
  });

  // --- MCP server factory (per-session instances to satisfy SDK's single-transport rule) ---
  function createMcpServer(): McpServer {
    const server = new McpServer({
      name: 'kindle-gateway',
      version: '1.0.0',
    });

    defineTool(server,
      'list_devices',
      'List all registered Kindle devices and their status',
      {},
      async () => {
        const devices = registry.list();
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify(devices, null, 2),
          }],
        };
      }
    );

    defineTool(server,
      'read_files',
      'Read files from a registered Kindle device',
      {
        device: z.string().describe('Name of the registered device'),
        params: z.string().describe('JSON-encoded parameters to forward to the device'),
      },
      async (args) => {
        const params = JSON.parse(args.params!) as Record<string, unknown>;
        return await forwardToolCall(registry, args.device!, 'read_files', params);
      }
    );

    defineTool(server,
      'run_command',
      'Run a command on a registered Kindle device',
      {
        device: z.string().describe('Name of the registered device'),
        params: z.string().describe('JSON-encoded parameters to forward to the device'),
      },
      async (args) => {
        const params = JSON.parse(args.params!) as Record<string, unknown>;
        return await forwardToolCall(registry, args.device!, 'run_command', params);
      }
    );

    defineTool(server,
      'device_status',
      'Get status from a registered Kindle device',
      {
        device: z.string().describe('Name of the registered device'),
        params: z.string().optional().describe('Optional JSON-encoded parameters'),
      },
      async (args) => {
        const params = args.params ? JSON.parse(args.params) as Record<string, unknown> : {};
        return await forwardToolCall(registry, args.device!, 'device_status', params);
      }
    );

    return server;
  }

  // --- MCP StreamableHTTP transport (per-session server + transport pairs) ---
  const sessions = new Map<string, { server: McpServer; transport: StreamableHTTPServerTransport }>();

  app.post('/mcp', async (req: Request, res: Response) => {
    try {
      const sessionId = req.headers['mcp-session-id'] as string | undefined;

      if (sessionId && sessions.has(sessionId)) {
        const session = sessions.get(sessionId)!;
        await session.transport.handleRequest(req, res, req.body);
      } else {
        const server = createMcpServer();
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => `kindle-gw-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          onsessioninitialized: (sid) => {
            sessions.set(sid, { server, transport });
          },
        });

        transport.onclose = () => {
          const sid = (transport as any).sessionId;
          if (sid) sessions.delete(sid);
        };

        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
      }
    } catch (err) {
      console.error('[mcp] Error handling request:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  });

  app.get('/mcp', async (req: Request, res: Response) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (sessionId && sessions.has(sessionId)) {
      const session = sessions.get(sessionId)!;
      await session.transport.handleRequest(req, res);
    } else {
      res.status(400).json({ error: 'No valid session. Send an initialize request first.' });
    }
  });

  app.delete('/mcp', async (req: Request, res: Response) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    if (sessionId && sessions.has(sessionId)) {
      const session = sessions.get(sessionId)!;
      await session.transport.handleRequest(req, res);
    } else {
      res.status(400).json({ error: 'No valid session.' });
    }
  });

  return app;
}

async function forwardToolCall(
  registry: DeviceRegistry,
  deviceName: string,
  method: string,
  params: Record<string, unknown>
) {
  const device = registry.get(deviceName);
  if (!device) {
    return {
      content: [{ type: 'text' as const, text: `Error: Device '${deviceName}' not found` }],
      isError: true,
    };
  }

  if (device.status === 'offline') {
    return {
      content: [{ type: 'text' as const, text: `Error: Device '${deviceName}' is offline` }],
      isError: true,
    };
  }

  const client = new KindleClient(device);

  try {
    const response = await client.callTool(method, params);
    registry.updateLastSeen(deviceName);

    if (response.error) {
      return {
        content: [{ type: 'text' as const, text: `Device error: ${response.error.message}` }],
        isError: true,
      };
    }

    return {
      content: [{
        type: 'text' as const,
        text: typeof response.result === 'string'
          ? response.result
          : JSON.stringify(response.result, null, 2),
      }],
    };
  } catch (err) {
    console.error(`[forward] Failed to reach ${deviceName}:`, err);
    registry.markOffline(deviceName);
    return {
      content: [{
        type: 'text' as const,
        text: `Error: Failed to reach device '${deviceName}': ${err instanceof Error ? err.message : String(err)}`,
      }],
      isError: true,
    };
  }
}
