## 1. Current Understanding
<current_mode>active</current_mode>
<active_task>Distribution pipeline — replace SCP+tar manual deploy with proper plugin distribution</active_task>
<parked_tasks>
- Second PPW3 setup (needs jailbreak + USBNet + SSH keys — documented in LOG-004)
- Reverse proxy for remote Kindle access (GitHub issue #1 — Option A: SSH tunnel + Traefik)
</parked_tasks>
<vision>Reliable KOReader plugin dev + WiFi distribution pipeline for 2 Kindle PW3 devices, with autonomous agent dev loop via MCP</vision>
<decisions>
- Device confirmed: Kindle Paperwhite 3 (not PocketBook)
- Build custom MCP server ON the Kindle (koreader_mcp.koplugin) — Lua HTTP+JSON-RPC server using luasocket
- Build kindle-gateway (Node.js MCP relay on thinkpad) — stable endpoint for proxy, forwards to registered Kindles
- Phone-home pattern for IP discovery — Kindle registers with gateway on WiFi connect via onNetworkConnected hook
- Emulator for dev, Kindle MCP for prod deployment + troubleshooting
- Keep Kindle MCP lean (no ripgrep/RTK) — heavy dev work stays on personal host fs-mcp
- Emulator: native AppImage + Xvfb (NOT Docker) — thinkpad→archive.ubuntu.com is 514 B/s, Docker builds infeasible. GitHub CDN is 35MB/s.
- Per-session McpServer factory (not singleton) — SDK requires 1 transport per server instance
- defineTool() wrapper to bypass TS2589 with Zod 3.25 + MCP SDK
- rssreader.koplugin: multi-layer disk cache (structure 1hr, stories 5min, articles permanent with 50-entry LRU)
- rssreader.koplugin: background prefetch 10 articles on feed open (staggered 3s gaps)
- Deploy script must EXCLUDE config files (rssreader_configuration.lua, rssreader_local_defaults.lua) — contains device-specific credentials
- stories_per_page=10 for fast initial render, rely on Load More for pagination
</decisions>
<blockers>
- None — full chain operational
</blockers>
<next_action>1. Build proper plugin distribution pipeline (replace manual SCP+tar — config exclusion is error-prone). 2. Set up emulator test loop on personal host for regression testing. 3. Enhance kindle-mcp with line-range read + grep (GitHub issue #2).</next_action>

## 2. Key Events
| Date | Event | Impact |
|------|-------|--------|
| 2026-04-07 | Backup transferred from Mac to thinkpad | kosettings_backup + rssreader.koplugin now in /home/ubuntu/dev/koreader-ppw3/ |
| 2026-04-07 | KOReader source cloned | Full codebase available at koreader-src/ for emulator build + code research |
| 2026-04-07 | Research: WiFi distribution methods | 4 options identified: SSH/SCP, App Store plugin, Updates Manager, MyUploadPlugin |
| 2026-04-07 | Research: Dev workflow | KOReader SDL emulator (kodev run), Docker image (koreader/koappimage), busted test framework |
| 2026-04-07 | Device confirmed: Kindle PW3 | NiLuJe tools relevant (KUAL, MRPI). Plugin path: /mnt/us/koreader/plugins/ |
| 2026-04-07 | Architecture: MCP device bridge designed | Two components: koreader_mcp.koplugin (Lua, on Kindle) + kindle-gateway (Node.js, on thinkpad) |
| 2026-04-07 | koreader_mcp.koplugin built + tested | All 6 verification tests pass: health, read_files, run_command, device_status, list_tools, error handling |
| 2026-04-07 | kindle-gateway scaffolded | All source files written, npm installed, TS type error fixed (z.any). Needs typecheck verify + jest + E2E |
| 2026-04-07 | Research: Dev workflow | KOReader has SDL emulator (kodev run), Docker image (koreader/virdevenv), logger-based debugging |
| 2026-04-08 | Gateway: TS2589 fixed + 21/21 tests green | defineTool() wrapper for Zod 3.25 compat, per-session McpServer factory, E2E test suite added |
| 2026-04-08 | Emulator working (native, not Docker) | Pre-built AppImage + Xvfb + SDL2. Both plugins (koreader_mcp, rssreader) load and run headless |
| 2026-04-08 | Gateway registration implemented | Plugin phone-home via onNetworkConnected, config.lua loading, deploy script created |
| 2026-04-08 | Docker approach abandoned | archive.ubuntu.com at 514 B/s from thinkpad, GitHub CDN at 35MB/s. Native install is instant |
| 2026-04-08 | **MCP plugin deployed to real Kindle** | SCP over WiFi SSH, plugin starts on KOReader boot, port 8888 open |
| 2026-04-08 | **Phone-home registration working** | Kindle auto-registers with gateway on WiFi connect. Device name: kindle-unknown |
| 2026-04-08 | **kindle-gateway Dockerized** | `docker compose up -d`, `network_mode: host`, `restart: unless-stopped` on thinkpad |
| 2026-04-08 | **Gateway registered with mcpproxy** | `mcpproxy upstream add kindle-gateway http://localhost:9999/mcp` — 4 tools exposed |
| 2026-04-08 | **Full E2E chain verified** | Claude → daemon → proxy → gateway → Kindle. device_status, run_command, read_files all working |
| 2026-04-08 | Kindle iptables: self-opening firewall | Plugin opens port 8888 on init via `os.execute("iptables")` — survives KOReader restarts |
| 2026-04-08 | SSH/USBNet archaeology completed | NiLuJe stack: Jailbreak → MRPI → KUAL → USBNet (OpenSSH + WiFi SSH) → KOReader |
| 2026-04-08 | **rssreader.koplugin performance overhaul** | Multi-layer cache + bg prefetch. Articles cached permanently with 50-entry LRU eviction. Feed lists + sanitized content instant on re-read |
| 2026-04-08 | Kindle↔GitHub drift analysis | All 23 .lua files identical between Kindle-live and GitHub repo. Only config files differ (gitignored) |
| 2026-04-08 | Deploy script created | `scripts/deploy-rssreader.sh` — SCP tarball excluding config files. Bug found: first deploy overwrote Kindle credentials (fixed) |
| 2026-04-08 | 3 commits pushed to GitHub | `e82f7f6` cache+prefetch, `6adfcbf` prefetch tuning, `8b9b0ab` permanent cache+LRU |
| 2026-04-08 | kindle-mcp issue #2 filed | Feature request: line-range read + grep support for code exploration on Kindle |
| 2026-04-08 | Config architecture established | .gitignore excludes creds, deploy excludes configs, dev workspace uses REDACTED passwords |

## 3. Atomic Session Log

### [LOG-001] - [DISCOVERY] [EXEC] - KOReader PPW3 workspace setup and distribution research - Task: ad-hoc
**Timestamp:** 2026-04-07
**Depends On:** none (first log)

---

#### What Was Done

**1. Backup Transfer (Mac → Thinkpad)**
- Located `~/kosettings_backup/` on Mac containing: plugins (askgpt, 2wallabag, hardcoverapp, readtimer), fonts (Bookerly, Noto CJK, Nerd, etc.), settings (gestures, profiles, wallabag, SSH keys), ARM binaries (dropbear, scp, tar), USBNet stack (46MB)
- Located `~/dev/rssreader.koplugin/` on Mac (main dev target, Git repo)
- Created tarball (67MB), SCP'd via `thinkpad_dev` SSH alias (Mac port 60004 → personal host)
- Extracted to `/home/ubuntu/dev/koreader-ppw3/`

**2. KOReader Source Cloned**
- `git clone https://github.com/koreader/koreader` → `koreader-src/`

**3. WiFi Distribution Research**

| Method | Mechanism | Best For |
|--------|-----------|----------|
| SSH/SCP | `scp -r plugin root@<device>:/applications/koreader/plugins/` | Dev iteration |
| App Store Plugin | On-device manager, discovers `koreader-plugin` tagged GitHub repos | Production distribution |
| Updates Manager | Monitors GitHub repos, MD5 verification, uses `_meta.lua` version | Auto-update |
| MyUploadPlugin | Web server on device (port 8080), upload via browser | Ad-hoc file drops |
| `extra_plugin_paths` | Load plugins from additional dirs (WebDAV, cloud-synced) | Multi-device sync |

**4. Dev Workflow Research**
- KOReader has SDL-based desktop emulator: `make` then `./kodev run --screen_width=1500 --screen_height=2000 --screen_dpi=600`
- Docker image `koreader/virdevenv` available for CI
- Plugin testing: symlink `.koplugin` into emulator `plugins/`, restart
- Debugging: `require("logger").warn("msg", var)`, `error()` for stack traces
- Editor: VSCode + LuaLS, `.luarc.json` → `./koreader/frontend` for autocomplete
- Must target Lua 5.1 (LuaJIT)

**5. NiLuJe Clarification**
- NiLuJe's tools (KUAL, MRPI, jailbreak hotfixes) are for **Kindle** PW3, not PocketBook
- PocketBook doesn't need jailbreaking — KOReader is a drag-and-drop .app install
- Need user to confirm: are devices Kindle PW3 or PocketBook?

#### SSH Config for Devices (from thinkpad)
```
Host kindle
  HostName 192.168.1.9
  User root, Port 22

Host ukindle
  HostName 192.168.15.201
  User root, Port 22
```

#### Key Files
- `dev/rssreader.koplugin/main.lua` — main plugin code, performance target
- `dev/rssreader.koplugin/_meta.lua` — version 0.2.1
- `kosettings_backup/configuration.lua` — device config
- `koreader-src/frontend/pluginloader.lua` — plugin loading mechanism

---

📦 STATELESS HANDOFF
**Dependency chain:** LOG-001 (first)
**What was decided:** Workspace set up on thinkpad with backup + source. WiFi distribution via SSH (dev) + App Store plugin (production). Emulator for local testing.
**Next action:** Build KOReader emulator (`make` in koreader-src), symlink rssreader.koplugin, profile performance bottlenecks (likely network fetches or EPUB generation)
**If pivoting:** Start from this log. Key unknowns: actual device type (Kindle vs PocketBook), rssreader performance bottleneck location.
**Key file:** `dev/rssreader.koplugin/main.lua`

### [LOG-002] - [DISCOVERY] [EXEC] - KOReader MCP device bridge — architecture + Phase 1 build - Task: ad-hoc
**Timestamp:** 2026-04-07
**Depends On:** LOG-001 (workspace setup)

---

#### Problem Statement
Developing KOReader plugins (especially rssreader.koplugin) requires deploying to physical Kindle PW3 devices for real testing. Current workflow is manual USB — painful, breaks flow, requires human intervention at every step. Goal: autonomous agent dev loop where AI can edit code on personal host, deploy to Kindle over WiFi, verify on-device, iterate.

#### Architecture Decision: Custom MCP on Kindle

Rejected alternatives:
- **SSH scripts only** — fragile, no structured tool interface, IP drift breaks config
- **Phone-home + deploy script** — solves IP but no device introspection (battery, crash logs, screenshots)
- **fs-mcp cross-compiled for ARM** — no KOReader integration (can't restart, take screenshots, check plugin state)

Chosen: **Two-component MCP system**

```mermaid
sequenceDiagram
    participant C as Claude Agent
    participant P as MCP Proxy
    participant G as kindle-gateway :9999
    participant K as koreader_mcp.koplugin :8888
    K->>G: POST /register {name, ip, port}
    C->>P: kindle1:read_files(...)
    P->>G: MCP StreamableHTTP
    G->>K: HTTP JSON-RPC forward
    K-->>G: result
    G-->>C: result
```

#### Component 1: koreader_mcp.koplugin (Lua) — BUILT ✅

**Location:** `dev/koreader_mcp.koplugin/`
**Status:** All 6 tests pass in standalone mode (luajit + luasocket)

| File | Lines | Purpose |
|------|-------|---------|
| `_meta.lua` | 10 | Plugin metadata (name, version 0.1.0) |
| `server.lua` | ~200 | HTTP server with built-in JSON parser, non-blocking TCP on :8888 |
| `handlers.lua` | ~100 | Tool implementations: read_files, run_command, device_status, list_tools |
| `main.lua` | ~70 | KOReader plugin entry, UIManager polling, standalone fallback |
| `standalone_test.lua` | 15 | Test launcher for standalone mode |

**Key design decisions:**
- Built-in JSON parser (no external deps) — recursive descent, handles all JSON types
- Standalone mode works with just `luajit + luasocket` — no KOReader modules needed
- KOReader mode uses `UIManager:scheduleIn(0.5, poll)` for non-blocking accept
- HTTP parsing: request line → headers → Content-Length body → route → JSON-RPC dispatch

**Verification results:**
| Test | Result |
|------|--------|
| `GET /health` | `{"status":"ok","device":"koreader_mcp","port":8888}` ✅ |
| `read_files` | Read /etc/hostname successfully ✅ |
| `run_command` | Executed `uname -a`, got stdout + exit_code=0 ✅ |
| `device_status` | Mock standalone data returned ✅ |
| `list_tools` | Array of 4 tools with descriptions ✅ |
| `bogus method` | JSON-RPC error -32601 "Method not found" ✅ |

#### Component 2: kindle-gateway (Node.js) — SCAFFOLDED, NEEDS VERIFY

**Location:** `kindle-gateway/`
**Status:** All files written, npm installed. TS type error fixed (z.record→z.any). Typecheck + jest blocked by thinkpad MCP server blips.

| File | Purpose |
|------|---------|
| `src/device-registry.ts` | Device registration, online/offline tracking, lastSeen |
| `src/kindle-client.ts` | HTTP client forwarding JSON-RPC to Kindle |
| `src/gateway-server.ts` | Express + MCP StreamableHTTP + registration endpoint |
| `src/index.ts` | Entry point, port 9999 |
| `tests/device-registry.test.ts` | Unit tests for registry |
| `tests/kindle-client.test.ts` | Integration test with mock HTTP server |
| `mock/fake-kindle.ts` | Mock Kindle for gateway testing |

**MCP tools exposed:**
- `list_devices` — shows registered devices + status
- `read_files(device, params)` — forwards to Kindle
- `run_command(device, params)` — forwards to Kindle
- `device_status(device, params)` — forwards to Kindle

#### IP Discovery: Phone-Home via onNetworkConnected

KOReader has `NetworkMgr` with `onNetworkConnected` event hook. On WiFi connect:
1. Plugin gets device IP via `socket.udp():setpeername("8.8.8.8",80):getsockname()`
2. POSTs to gateway: `{name: "kindle1", ip: "192.168.1.X", port: 8888}`
3. Gateway stores IP, marks device online
4. Proxy can now route tool calls to correct IP

Fallback: MAC-based nmap scan (Kindle PW3 OUI: `F0:27:2D` or `AC:63:BE`).

#### Network Path
```
Claude (cloud) → MCP proxy → personal host (container 172.25.x.x)
  → ProxyJump thinkpad (192.168.1.x LAN) → Kindle PW3 :8888
```
Personal host can't reach Kindle directly (Docker bridge). Must jump through thinkpad host which is on the same WiFi LAN.

#### What's Left for MVP

| Step | Status | Blocker |
|------|--------|---------|
| Lua plugin built + tested | ✅ Done | — |
| Gateway files written | ✅ Done | — |
| Gateway typecheck passes | ⏳ Pending | Thinkpad server blips during session |
| Gateway jest tests pass | ⏳ Pending | Depends on typecheck |
| E2E: gateway + Lua plugin | ⏳ Pending | Both components verified first |
| Docker emulator running | ⏳ Pending | kodev build in koreader/koappimage container |
| Deploy to real Kindle | ⏳ Pending | Device must be awake + on WiFi |
| Add gateway to MCP proxy config | ⏳ Pending | Gateway verified first |

#### SSH Config Notes (from thinkpad)
```
Host kindle — 192.168.1.9 (STALE, drifted)
Host ukindle — 192.168.15.201 (USB-tethered, not WiFi)
```
Both currently offline in ARP table. The phone-home MCP approach eliminates the static IP problem permanently.

---

📦 STATELESS HANDOFF
**Dependency chain:** LOG-002 ← LOG-001
**What was decided:** Build 2-component MCP system: Lua plugin on Kindle + Node.js gateway on thinkpad. Lua plugin done, gateway scaffolded.
**Next action:** Verify gateway (tsc + jest + E2E with fake-kindle mock). Then build Docker emulator. Then deploy to real Kindle.
**If pivoting:** Start from LOG-002. Lua plugin at `dev/koreader_mcp.koplugin/` is verified and ready. Gateway at `kindle-gateway/` needs typecheck fix verified.
**Key files:** `dev/koreader_mcp.koplugin/server.lua` (Lua MCP core), `kindle-gateway/src/gateway-server.ts` (Node.js relay core)

### [LOG-003] - [EXEC] [DECISION] - Gateway verification, E2E tests, emulator pivot, phone-home implementation - Task: ad-hoc
**Timestamp:** 2026-04-08 14:00
**Depends On:** LOG-002 (MCP system scaffolded)

---

#### What Was Done

**1. Gateway TypeScript Fix (TS2589)**

MCP SDK 1.29.0 + Zod 3.25.76 + TypeScript 5.9.3 caused `TS2589: Type instantiation is excessively deep` at every `mcpServer.tool()` call. Root cause: Zod 3.25 changed internal type hierarchy, making McpServer's generic inference chain exceed TS depth limits.

**Fix:** `defineTool()` wrapper that casts through `Function` to break the inference chain:
```typescript
function defineTool(
  server: McpServer, name: string, description: string,
  schema: Record<string, z.ZodTypeAny>,
  handler: (args: ToolArgs) => Promise<ToolResult>
): void {
  (server.tool as Function)(name, description, schema, handler);
}
```
Typecheck passes clean. All 13 original unit tests pass.

**2. E2E Integration — Found + Fixed Real Bug**

Wrote `tests/e2e.test.ts` with 8 tests covering full round-trip:
- Gateway health, device registration, MCP session init
- Tool call (list_devices) through full MCP StreamableHTTP protocol
- Multiple concurrent MCP sessions
- Fake kindle JSON-RPC
- Error handling (missing fields)

**Bug found:** Gateway used a **singleton McpServer** but MCP SDK only allows **one transport per server instance**. Second MCP session crashed with `"Already connected to a transport"`.

**Fix:** Refactored to per-session factory pattern:
```typescript
function createMcpServer(): McpServer {
  const server = new McpServer({ name: 'kindle-gateway', version: '1.0.0' });
  // Register all tools on fresh server instance
  defineTool(server, 'list_devices', ...);
  defineTool(server, 'read_files', ...);
  // ...
  return server;
}

// In POST /mcp handler:
const sessions = new Map<string, { server: McpServer; transport: ... }>();
if (existingSession) { reuse transport }
else { const server = createMcpServer(); const transport = new ...; await server.connect(transport); }
```

Also fixed: StreamableHTTP requires `Accept: application/json, text/event-stream` header for init (was returning 406).

**Final test results:** 3 suites, 21 tests, all green:
- `device-registry.test.ts` — 9 passed
- `kindle-client.test.ts` — 4 passed
- `e2e.test.ts` — 8 passed

**3. Docker Emulator — Attempted + Pivoted**

Created `docker/Dockerfile` + `entrypoint.sh` + `docker-compose.yml` using pre-built AppImage.

**Problem discovered:** Thinkpad's network to `archive.ubuntu.com` runs at **514 bytes/sec** (measured with curl). At that rate, installing 67MB of deps would take ~36 hours. Meanwhile, GitHub CDN downloads at **35MB/s** (3 orders of magnitude faster).

| Source | Speed | 28MB download |
|--------|-------|---------------|
| archive.ubuntu.com | 514 B/s | ~15 hours |
| github.com CDN | 35 MB/s | 0.8 seconds |
| google.com | 380 KB/s | ~74 seconds |

**Decision: Abandon Docker, go native.**

**4. Native Emulator Setup — Working ✅**

Steps:
1. Downloaded `koreader-linux-x86_64-v2026.03.tar.xz` from GitHub (28MB, instant)
2. `sudo apt-get install libsdl2-2.0-0` (Xvfb + luajit already installed)
3. Extracted tarball → `lib/koreader/`
4. Symlinked custom plugins into `lib/koreader/plugins/`
5. `xvfb-run -a -s "-screen 0 600x800x24" timeout 10 bin/koreader`

**Emulator output confirms both plugins load:**
```
04/08/26-14:31:48 WARN  RSSReader Local defaults file not found: .../rssreader.koplugin/rssreader_local_defaults.lua
04/08/26-14:31:48 INFO  [MCP] Server started on port 8888
04/08/26-14:31:48 INFO  [MCP] Plugin initialized with UIManager polling
```

**5. Gateway Registration Implementation**

Implemented `registerWithGateway()` in `main.lua`:
- Uses `socket.http` + `ltn12` for HTTP POST to gateway `/register`
- `getLocalIP()` via UDP trick: `socket.udp():setpeername("192.168.1.1",80):getsockname()`
- Config file loading: `dofile(plugin_dir .. "/config.lua")` reads gateway_url set by deploy script
- Called from `onNetworkConnected()` KOReader hook

**6. Deploy Script Created**

`scripts/deploy-to-kindle.sh` — SSH/SCP-based:
- Tests connectivity, creates plugin dir, copies files, optionally sets gateway URL
- Usage: `./deploy-to-kindle.sh kindle 192.168.1.5:9999`

#### Files Changed

| File | Change |
|------|---------|
| `kindle-gateway/src/gateway-server.ts` | defineTool wrapper, per-session McpServer factory |
| `kindle-gateway/tests/e2e.test.ts` | NEW — 8 E2E integration tests |
| `dev/koreader_mcp.koplugin/main.lua` | Gateway registration, config loading, socket import |
| `scripts/deploy-to-kindle.sh` | NEW — SSH deploy script |
| `docker/Dockerfile` | NEW — Docker setup (working but impractical due to network) |
| `docker/entrypoint.sh` | NEW — Docker entrypoint |
| `docker/docker-compose.yml` | NEW — Docker compose |

---

📦 STATELESS HANDOFF
**Dependency chain:** LOG-003 ← LOG-002 ← LOG-001
**What was decided:** Gateway is production-ready (21/21 tests, per-session architecture). Emulator works natively (skip Docker). Plugin has gateway registration. Both Kindles still offline.
**Next action:** Wake a Kindle → run deploy script → start gateway → verify phone-home → test full MCP chain (proxy → gateway → Kindle)
**If pivoting:** Gateway at `kindle-gateway/` is fully tested. Plugin at `dev/koreader_mcp.koplugin/` is verified standalone + in emulator. Emulator: `xvfb-run bin/koreader` in `koreader-ppw3/`. Key issue is Kindle WiFi connectivity.
**Key files:** `kindle-gateway/src/gateway-server.ts` (per-session factory), `dev/koreader_mcp.koplugin/main.lua` (registration logic), `scripts/deploy-to-kindle.sh`

### [LOG-004] - [EXEC] [DISCOVERY] - First real Kindle deploy, full chain verification, SSH archaeology - Task: ad-hoc
**Timestamp:** 2026-04-08 22:00
**Depends On:** LOG-003 (gateway + emulator ready)

---

#### Part 1: Deploy to Real Kindle

**SSH connectivity confirmed** via NiLuJe USBNet WiFi SSH:
```
ssh kindle "uname -a"
Linux kindle 3.0.35-lab126 #2 PREEMPT Tue Feb 1 01:29:54 UTC 2022 armv7l GNU/Linux
```

**Deployment steps:**
1. `ssh kindle "mkdir -p /mnt/us/koreader/plugins/koreader_mcp.koplugin"`
2. `scp -r dev/koreader_mcp.koplugin/* kindle:/mnt/us/koreader/plugins/koreader_mcp.koplugin/`
3. Restart KOReader: `ssh kindle "pkill -f reader.lua"` → manual relaunch via `nohup sh ./koreader.sh`
4. KOReader crash.log confirms: `[MCP] Server started on port 8888` + `[MCP] Plugin initialized with UIManager polling`

**Firewall issue found + fixed:**
- Kindle INPUT policy is DROP. Only ports 22, 2222, 40317 allowed.
- Added: `iptables -I INPUT -p tcp --dport 8888 -j ACCEPT`
- Made persistent: plugin's `init()` now calls `os.execute("iptables -C INPUT ... || iptables -I INPUT ...")` — opens its own port on every KOReader start.

**Device data from real Kindle MCP:**
```json
{"model":"KindlePaperWhite3", "screen_width":1072, "screen_height":1448,
 "battery_level":45, "has_wifi":true, "is_kindle":true, "is_charging":false}
```

#### Part 2: Network Topology Discovery

**Key insight:** The "personal" host is a Docker container (`thinkpad_dev`) on the thinkpad. Its `/home/ubuntu` is bind-mounted from `/home/ken/dev/docker_dev_vm/thinkpad_dev/persistent/home`. It can SSH to the Kindle (via host network routing) but raw TCP to WiFi LAN IPs (192.168.1.x) doesn't work from the container directly.

```mermaid
flowchart LR
    C[Claude Cloud] --> D[MCP Daemon :3456]
    D --> P[MCP Proxy\nwmcpproxy.kenluu.org]
    P --> TH[thinkpad host\n192.168.1.19]
    TH --> GW[kindle-gateway\nDocker host network :9999]
    GW --> K[Kindle PW3\n192.168.1.9:8888]
    K -->|phone-home POST /register| GW
    TH --> PC[personal container\n172.25.x.x]
    PC -.->|SSH jump via thinkpad| K
```

**Gateway must run on thinkpad host** (not in personal container) because it needs direct TCP to Kindle on WiFi LAN. Solution: Docker with `network_mode: host`.

#### Part 3: Gateway Dockerized + Registered with Proxy

**Gateway Docker setup:**
```yaml
# kindle-gateway/docker-compose.yml
services:
  kindle-gateway:
    build: .
    container_name: kindle-gateway
    restart: unless-stopped
    network_mode: host
    environment:
      - PORT=9999
```

Build: 12 seconds (node:22-slim from Docker Hub CDN).

**Registered with mcpproxy:**
```bash
mcpproxy upstream add kindle-gateway http://localhost:9999/mcp --no-quarantine
```

Proxy now exposes 4 Kindle tools: `list_devices`, `read_files`, `run_command`, `device_status`.

**Full chain test results:**

| Call | Via | Result |
|------|-----|--------|
| `list_devices` | proxy → gateway | `kindle-unknown at 192.168.1.9:8888, status: online` |
| `device_status` | proxy → gateway → Kindle | `KindlePaperWhite3, battery 43%, WiFi on` |
| `run_command("uptime")` | proxy → gateway → Kindle | `up 150 days, 14:00` |

#### Part 4: Phone-Home Registration

**Config deployed to Kindle:**
```lua
-- /mnt/us/koreader/plugins/koreader_mcp.koplugin/config.lua
return { gateway_url = "http://192.168.1.19:9999" }
```

Plugin reads this on init, then on `onNetworkConnected` calls `registerWithGateway()` → POST `/register` with device name + current IP + port. Gateway logs: `Device registered: kindle-unknown at 192.168.1.9:8888`.

**This solves the dynamic IP problem:** Kindle re-registers on every WiFi connect, so the gateway always has the correct IP. No hardcoding.

#### Part 5: SSH/Jailbreak Archaeology (for second PPW3 setup)

**What's installed on this Kindle (forensic analysis):**

| Component | Evidence | Location |
|-----------|----------|----------|
| **Jailbreak** | Root SSH access, custom binaries | System partition |
| **KUAL** | `KUAL.cfg` in extensions | `/mnt/us/extensions/KUAL.cfg` |
| **MR Installer** | Full install with bin/lib/data | `/mnt/us/extensions/MRInstaller/` |
| **USBNet (NiLuJe)** | 60+ binaries including OpenSSH, curl, jq, htop, gdb, strace, tmux, zsh | `/mnt/us/usbnet/` |
| **KOReader** | v2025.04 with 39 plugins | `/mnt/us/koreader/` |
| **SSH config** | `USE_WIFI=true`, `USE_OPENSSH=true` | `/mnt/us/usbnet/etc/config` |
| **SSH keys** | Authorized keys present | `/mnt/us/usbnet/etc/authorized_keys` |

**USBNet config (key settings):**
```
KINDLE_IP=192.168.15.244   # USB tethered IP
USE_WIFI="true"             # SSH over WiFi
USE_OPENSSH="true"          # OpenSSH (faster than dropbear)
```

**Replication procedure for second PPW3:**

| Step | Action | Verification |
|------|--------|--------------|
| 1 | **Jailbreak** — Check firmware: `cat /etc/version.txt`. Use LanguageBreak or WatchThis exploit from MobileRead wiki | Device shows `;log` in search bar |
| 2 | **MR Installer** — Copy `MRInstaller/` to USB root, trigger via `;log mrpi` | MRPI menu appears |
| 3 | **KUAL** — Install via MRPI | KUAL app appears in library |
| 4 | **USBNet** — Install via MRPI. Edit `/mnt/us/usbnet/etc/config`: set `USE_WIFI=true`, `USE_OPENSSH=true` | `ssh root@<ip>` works |
| 5 | **SSH keys** — `scp ~/.ssh/id_rsa.pub kindle2:/mnt/us/usbnet/etc/authorized_keys` | Passwordless SSH |
| 6 | **KOReader** — Install via MRPI or manual copy to `/mnt/us/koreader/` | KOReader launches |
| 7 | **MCP plugin** — `scripts/deploy-to-kindle.sh kindle2 192.168.1.19:9999` | `[MCP] Server started` in crash.log |

**Open questions for second device:**

| Question | Priority | Status |
|----------|----------|--------|
| What firmware version is device 2? | 🔴 Critical | OPEN — determines jailbreak method |
| Is device 2 already jailbroken? | 🔴 Critical | OPEN — user doesn't remember |
| Where to get MRPI/USBNet packages? | 🟡 Medium | MobileRead forums, NiLuJe's thread |
| Can we automate the MRPI install? | 🟢 Low | Likely not — requires USB + search bar interaction |

---

📦 STATELESS HANDOFF
**Dependency chain:** LOG-004 ← LOG-003 ← LOG-002 ← LOG-001
**What was decided:** Full MCP chain is operational. Gateway runs in Docker on thinkpad host with `network_mode: host`. Phone-home solves dynamic IP. Plugin self-opens firewall. SSH archaeology documented for second device.
**Next action:** 1. Package kindle-mcp for GitHub (README + architecture diagram). 2. Profile rssreader.koplugin performance. 3. Set up second PPW3.
**If pivoting:** Everything is deployed and running. Gateway: `docker compose up -d` in `kindle-gateway/`. Plugin: SCP to `/mnt/us/koreader/plugins/`. Proxy registration: `mcpproxy upstream add kindle-gateway http://localhost:9999/mcp`.
**Key files:** `kindle-gateway/docker-compose.yml`, `dev/koreader_mcp.koplugin/main.lua` (firewall + registration), `/mnt/us/usbnet/etc/config` (SSH settings on Kindle)

### [LOG-005] - [EXEC] - GitHub packaging + reverse proxy issue filed - Task: ad-hoc
**Timestamp:** 2026-04-08 22:30
**Depends On:** LOG-004 (full chain verified)

---

#### What Was Done

**1. GitHub repo created and published:**
- Repo: [luutuankiet/kindle-mcp](https://github.com/luutuankiet/kindle-mcp)
- 23 files, 2107 lines. Zero credentials leaked.
- `.gitignore` excludes: `kosettings_backup/`, `koreader-src/`, `config.lua`, `gsd-lite/`, emulator binaries
- README with 2 Mermaid diagrams (architecture + phone-home flow)
- `docs/kindle-setup.md` — full PPW3 jailbreak → SSH → MCP pipeline

**2. GitHub Issue #1 filed:**
- [Reverse proxy for remote access](https://github.com/luutuankiet/kindle-mcp/issues/1)
- 4 architecture options analyzed (SSH tunnel, Tailscale, WebSocket, Cloudflare Tunnel)
- Recommendation: start with SSH reverse tunnel (Option A), investigate Tailscale long-term
- Key constraint: Kindle kernel 3.0.35 limits tunnel tech options

---

📦 STATELESS HANDOFF
**Dependency chain:** LOG-005 ← LOG-004 ← LOG-003 ← LOG-002 ← LOG-001
**What was decided:** Project published to GitHub. Reverse proxy design documented as issue #1. Infrastructure phase complete — ready for real plugin work.
**Next action:** Fork session for plugin enhancement work. Use the full dev loop: edit on personal host → emulator test (`xvfb-run bin/koreader`) → deploy via SCP → verify on real Kindle via MCP tools.
**If pivoting:** GitHub repo is the canonical source. Gateway is running in Docker (`docker compose up -d` in `kindle-gateway/`). Kindle is live at 192.168.1.9:8888. Proxy tools: `kindle-gateway__device_status`, `kindle-gateway__run_command`, `kindle-gateway__read_files`.
**Key files:** `README.md` (architecture), `docs/kindle-setup.md` (PPW3 setup), GitHub issue #1 (reverse proxy design)

### [LOG-006] - [EXEC] [DECISION] - rssreader.koplugin performance overhaul — cache + prefetch MVP - Task: ad-hoc
**Timestamp:** 2026-04-08 16:30
**Depends On:** LOG-005 (GitHub repo established), LOG-004 (Kindle MCP chain verified)

---

#### Context & Goal
The rssreader.koplugin was deployed to Kindle but had severe performance issues: synchronous HTTP fetching, no caching, FiveFilters sanitization taking ~60s per article, and self-imposed fetch limits to prevent Kindle crashes. User's vision: "phone-like snappy news reading on e-ink."

Two FreshRSS accounts configured:
- **FreshRSS** (news firehose) at `freshrss.kenluu.org`
- **read it later** (Linkding → FreshRSS pipeline) at `freshrss-linkding.kenluu.org` — bookmarks wired through FreshRSS for the reader+sanitizer experience

Self-hosted FiveFilters at `rss.kenluu.org` for article sanitization.

#### What Was Built

**1. Multi-layer disk cache (`rssreader_cache.lua` — new module)**
- File-based JSON cache at `settings/rssreader_cache/`
- TTL-based expiry (configurable per call) with `ttl=0` meaning permanent
- LRU eviction: when prefix exceeds 50 entries, oldest half purged
- API: `Cache.get(key, ttl)`, `Cache.set(key, data)`, `Cache.invalidate(key)`, `Cache.invalidatePrefix(prefix)`, `Cache.clear()`, `Cache.stats()`

**2. Cache integration across all backends**

| Layer | TTL | Where |
|-------|-----|-------|
| Feed structure (folder/feed tree) | 1 hour | `rssreader_freshrss.lua:fetchStructure` |
| Story lists | 5 min | `rssreader_freshrss.lua:fetchStories`, `rssreader_feed_fetcher.lua:fetch` |
| Sanitized articles | **Permanent** (LRU at 50) | `rssreader_menu.lua:fetchStoryContent` |

- Cache invalidated on mark-as-read/unread (clears story caches for that account)
- FreshRSS, CommaFeed, NewsBlur, local feeds — all integrated

**3. Background prefetch**
- `schedulePrefetch()` function triggers after any feed list renders
- Prefetches 10 articles via FiveFilters in background (configurable via `performance.prefetch_count`)
- Staggered: 2s, 5s, 8s, 11s... 29s — non-blocking, silent
- Skips already-cached articles
- Inserted at all 4 feed type locations (local, NewsBlur, CommaFeed, FreshRSS)

**4. Configurable performance section**
```lua
performance = {
    stories_per_page = 10,
    stories_cache_ttl = 300,
    structure_cache_ttl = 3600,
    fetch_timeout = 10,
    sanitizer_timeout = 15,
    prefetch_count = 10,
}
```

**5. FiveFilters improvements**
- Configurable timeout for sanitizer calls (prevents hangs)
- `sanitizer` config now passed to `buildUrl()` — self-hosted `base_url` works correctly

#### Bug: Deploy Overwrote Kindle Credentials
The deploy tarball included `rssreader_configuration.lua` from the dev workspace (REDACTED passwords). This overwrote the Kindle's working config. Symptom: 401 on re-open (caches masked it initially). Fix: deploy script now excludes config files. Lesson: `.gitignore` and deploy exclusions must be aligned.

#### Drift Analysis
All 23 `.lua` files have **identical md5 checksums** between Kindle-live and the GitHub repo. Only device-specific files differ:
- `rssreader_configuration.lua` (credentials — gitignored)
- `rssreader_local_defaults.lua` (local feeds — gitignored)
- `sanitizers/rssreader_sanitizer_fivefilters.lua` (modified Jan 24 on Kindle, but content identical to GitHub)

#### Performance Tuning Decisions
- `stories_per_page`: Started at 15 (original) → bumped to 25 (too slow for Kindle menu render) → settled at **10** (fast initial load, use Load More for pagination)
- `prefetch_count`: Started at 3 → bumped to **10** (user prefers aggressive prefetch, doesn't care about wasted CPU)
- Article cache TTL: Started at 24hr → changed to **permanent** (user: "once they download they are ready to read") with 50-entry LRU eviction

#### Commits Pushed
| Hash | Message |
|------|---------|
| `e82f7f6` | feat: add multi-layer disk cache + background prefetch for performance |
| `6adfcbf` | perf: bump prefetch to 10 articles, drop initial page size to 10 |
| `8b9b0ab` | perf: permanent article cache with LRU eviction at 50 entries |

#### Open Items for Next Session
1. **Distribution pipeline** — SCP+tar with manual config exclusion is fragile. Need a proper distribution mechanism (KOReader App Store plugin? OTA update endpoint? Git-based sync?)
2. **Emulator test loop** — AppImage at `koreader-ppw3/koreader-emu.tar.xz` needs to be set up for regression testing before deploying to Kindle
3. **kindle-mcp enhancements** — GitHub issue #2: line-range reads + grep for on-device code exploration
4. **Read-it-later UX** — Menu structure (Today Unread vs All Unread) may not be ideal for bookmark-style reading

---

📦 STATELESS HANDOFF
**Dependency chain:** LOG-006 ← LOG-005 ← LOG-004
**What was decided:** rssreader.koplugin now has permanent article cache (50-entry LRU), 10-article background prefetch, configurable performance tuning. Deploy script excludes config files. 3 commits pushed to GitHub.
**Next action:** Build a proper distribution pipeline. Current SCP+tar approach is fragile (credential overwrite bug proved this). Investigate: KOReader App Store plugin, OTA update via kindle-gateway, or git-based sync.
**If pivoting:** GitHub repo `luutuankiet/rssreader.koplugin` is canonical. Dev workspace: `personal:/home/ubuntu/dev/koreader-ppw3/rssreader.koplugin/`. Deploy: `scripts/deploy-rssreader.sh kindle` (excludes config). Kindle config has real creds at `/mnt/us/koreader/plugins/rssreader.koplugin/rssreader_configuration.lua`. Cache at `settings/rssreader_cache/`.
**Key files:** `rssreader_cache.lua` (cache module), `rssreader_menu.lua:schedulePrefetch` (bg prefetch), `rssreader_configuration.sample.lua` (all config docs), `scripts/deploy-rssreader.sh` (deploy script)
