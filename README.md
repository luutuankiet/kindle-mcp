# kindle-mcp

> **Archived.** This HTTP-server version of the bridge is superseded. The current bridge, the gateway and every plugin now live in [luutuankiet/koreader-ppw3](https://github.com/luutuankiet/koreader-ppw3).

An MCP (Model Context Protocol) bridge that gives AI agents direct access to Kindle e-readers over WiFi. Develop, deploy, and manage KOReader plugins without touching the device.

## What This Does

```mermaid
flowchart LR
    subgraph Cloud
        A[AI Agent<br/>Claude / GPT / etc]
    end
    subgraph Thinkpad / Server
        P[MCP Proxy] --> G[kindle-gateway<br/>Docker :9999]
    end
    subgraph Kindle PW3
        K[koreader_mcp<br/>Lua :8888]
    end
    A --> P
    G <-->|JSON-RPC<br/>over WiFi| K
    K -->|phone-home<br/>POST /register| G
```

An AI agent can:
- **Read files** on the Kindle (`/mnt/us/documents/`, KOReader configs, logs)
- **Run commands** (`uptime`, `df -h`, check battery, restart services)
- **Get device status** (battery %, WiFi state, screen resolution, KOReader version)
- **Deploy plugins** over WiFi without USB

## Architecture

Two components that work together:

### 1. `koreader_mcp.koplugin` (runs ON the Kindle)

A KOReader plugin written in Lua that exposes an HTTP + JSON-RPC server on port 8888. Uses `luasocket` (bundled with KOReader) — zero external dependencies.

**Features:**
- JSON-RPC tools: `read_files`, `run_command`, `device_status`, `list_tools`
- Built-in JSON parser (no external deps)
- UIManager integration (non-blocking polling)
- Phone-home registration with gateway on WiFi connect
- Self-opening firewall (`iptables` rule on init)
- Config file support (`config.lua` for gateway URL)

### 2. `kindle-gateway` (runs on your server)

A Node.js MCP relay server that gives the MCP proxy a stable endpoint. Kindles register their current IP with the gateway — no hardcoded IPs.

**Features:**
- MCP StreamableHTTP transport (compatible with any MCP proxy)
- Device registry with online/offline tracking
- Per-session MCP server instances (SDK-compliant)
- Docker deployment with `network_mode: host`
- 21 tests (unit + E2E)

## Phone-Home Flow (Dynamic IP Solution)

```mermaid
sequenceDiagram
    participant K as Kindle PW3
    participant G as kindle-gateway :9999
    participant A as AI Agent

    Note over K: WiFi connects
    K->>K: Discover local IP<br/>(UDP socket trick)
    K->>G: POST /register<br/>{name, ip, port}
    G->>G: Store device IP

    Note over A: Later...
    A->>G: MCP tools/call read_files<br/>{device: "kindle-1"}
    G->>G: Lookup current IP
    G->>K: JSON-RPC forward<br/>POST /jsonrpc
    K-->>G: {files: [...]}
    G-->>A: MCP result

    Note over K: IP changes after reboot
    K->>G: POST /register<br/>{name, ip: NEW_IP, port}
    Note over G: Updated. No breakage.
```

## Quick Start

### Prerequisites

- Kindle Paperwhite 3 with **jailbreak** + **USBNet** + **KOReader** installed
- SSH access to Kindle over WiFi
- Node.js 22+ on your server
- Docker (optional, recommended)

### 1. Deploy the Kindle Plugin

```bash
# From this repo root
scp -r koreader_mcp.koplugin/ root@<kindle-ip>:/mnt/us/koreader/plugins/

# Set gateway URL
ssh root@<kindle-ip> 'printf "return { gateway_url = \"http://<server-ip>:9999\" }\n" > /mnt/us/koreader/plugins/koreader_mcp.koplugin/config.lua'

# Restart KOReader on the Kindle
```

Or use the deploy script:
```bash
scripts/deploy-to-kindle.sh <ssh-alias> <server-ip>:9999
```

### 2. Start the Gateway

**With Docker (recommended):**
```bash
cd kindle-gateway
docker compose up -d
```

**Without Docker:**
```bash
cd kindle-gateway
npm install
npx tsx src/index.ts
```

Gateway listens on port 9999.

### 3. Register with MCP Proxy (optional)

If you use [mcpproxy-go](https://github.com/smart-mcp-proxy/mcpproxy-go):
```bash
mcpproxy upstream add kindle-gateway http://localhost:9999/mcp --no-quarantine
```

### 4. Verify

```bash
# Check gateway
curl http://localhost:9999/health
# → {"ok":true,"devices":1}

# Check Kindle directly
curl http://<kindle-ip>:8888/health
# → {"device":"koreader_mcp","status":"ok","port":8888}

# Test device status via gateway
curl -X POST http://localhost:9999/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"test","version":"1.0.0"}}}'
```

## Kindle Setup Guide (PPW3 from scratch)

See [`docs/kindle-setup.md`](docs/kindle-setup.md) for the full jailbreak → SSH → MCP pipeline.

**TL;DR:**
1. Jailbreak (LanguageBreak / WatchThis — depends on firmware)
2. Install MRPI (MR Package Installer)
3. Install KUAL + USBNet via MRPI
4. Enable WiFi SSH: edit `/mnt/us/usbnet/etc/config` → `USE_WIFI=true`
5. Copy SSH keys
6. Install KOReader via MRPI
7. Deploy `koreader_mcp.koplugin`

## Project Structure

```
├── koreader_mcp.koplugin/     # Lua MCP server (runs on Kindle)
│   ├── _meta.lua              # Plugin metadata
│   ├── main.lua               # Entry point, UIManager, registration
│   ├── server.lua             # HTTP + JSON-RPC server
│   ├── handlers.lua           # Tool implementations
│   └── standalone_test.lua    # Test without KOReader
├── kindle-gateway/            # Node.js MCP relay (runs on server)
│   ├── src/
│   │   ├── index.ts           # Entry point
│   │   ├── gateway-server.ts  # MCP + Express + registration
│   │   ├── device-registry.ts # Device tracking
│   │   └── kindle-client.ts   # JSON-RPC forwarder
│   ├── tests/                 # Jest tests (21 total)
│   ├── mock/fake-kindle.ts    # Mock for testing
│   ├── Dockerfile
│   └── docker-compose.yml
├── scripts/
│   └── deploy-to-kindle.sh    # WiFi deployment script
└── docs/
    └── kindle-setup.md        # PPW3 jailbreak + setup guide
```

## Development

### Testing the Gateway
```bash
cd kindle-gateway
npm install
npm test          # 21 tests across 3 suites
npm run typecheck # TypeScript verification
```

### Testing the Plugin (standalone)
```bash
# Requires luajit + luasocket
cd koreader_mcp.koplugin
luajit standalone_test.lua
# Server starts on :8888, test with curl
```

### Emulator Testing (headless)
```bash
# Download KOReader AppImage
curl -LO https://github.com/koreader/koreader/releases/download/v2026.03/koreader-linux-x86_64-v2026.03.tar.xz
tar xf koreader-linux-x86_64-v2026.03.tar.xz

# Symlink plugin
ln -sf $(pwd)/koreader_mcp.koplugin lib/koreader/plugins/

# Run headless
apt install libsdl2-2.0-0 xvfb
xvfb-run -a bin/koreader
# Check logs for: [MCP] Server started on port 8888
```

## License

MIT
