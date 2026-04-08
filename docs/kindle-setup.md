# Kindle Paperwhite 3 Setup Guide

Complete guide to setting up a Kindle PW3 for MCP-based plugin development. Takes a stock (or previously jailbroken) Kindle to a fully SSH-accessible, KOReader-running, MCP-enabled device.

## Prerequisites

- Kindle Paperwhite 3 (model KV or PW3, 7th generation, 2015)
- USB cable
- Computer with SSH client
- WiFi network the Kindle and your server share

## Overview

```mermaid
flowchart TD
    A[Stock Kindle PW3] --> B[1. Jailbreak]
    B --> C[2. Install MRPI]
    C --> D[3. Install KUAL]
    D --> E[4. Install USBNet]
    E --> F[5. Enable WiFi SSH]
    F --> G[6. Copy SSH Keys]
    G --> H[7. Install KOReader]
    H --> I[8. Deploy MCP Plugin]
    I --> J[MCP-Enabled Kindle]

    style A fill:#f66
    style J fill:#6f6
```

## Step 1: Jailbreak

**Check your firmware version first:**
```bash
# If you already have SSH access:
cat /etc/version.txt

# If not, check on Kindle:
# Settings → Device Options → Device Info → Firmware Version
```

**Jailbreak methods by firmware:**

| Firmware | Method | Source |
|----------|--------|--------|
| 5.x.x (older) | LanguageBreak | [MobileRead thread](https://www.mobileread.com/forums/showthread.php?t=346037) |
| 5.14.x - 5.16.x | WatchThis | [MobileRead thread](https://www.mobileread.com/forums/showthread.php?t=346680) |
| 5.17.x+ | May need downgrade first | Check MobileRead wiki |

**General jailbreak steps:**
1. Download jailbreak package for your firmware
2. Connect Kindle via USB
3. Copy files to Kindle USB drive root
4. Safely eject
5. Follow exploit-specific trigger (usually: search bar command, language change, or OTA trigger)
6. Verify: you should be able to run custom code

> **Important:** After jailbreaking, install the "Jailbreak Hotfix" to survive firmware updates. Available from the same MobileRead threads.

## Step 2: Install MR Package Installer (MRPI)

MRPI is the package manager for Kindle hacks.

1. Download MRPI from [NiLuJe's MobileRead thread](https://www.mobileread.com/forums/showthread.php?t=225030)
2. Connect Kindle via USB
3. Extract `MRInstaller/` to the USB drive root → `/mnt/us/extensions/MRInstaller/`
4. Safely eject
5. On Kindle: open search bar, type `;log mrpi`
6. MRPI should install and show a success screen

## Step 3: Install KUAL

KUAL (Kindle Unified Application Launcher) gives you a menu to launch extensions.

1. Download KUAL from the MRPI thread or [NiLuJe's snapshots](https://www.mobileread.com/forums/showthread.php?t=225030)
2. Install via MRPI: copy the `.bin` to `mrpackages/` on USB, trigger MRPI
3. KUAL should appear as a book in your library

## Step 4: Install USBNet

USBNet provides SSH, networking tools, and the full NiLuJe binary toolkit.

1. Download `kindle-usbnet-*.tar.xz` from NiLuJe's thread
2. Install via MRPI: copy to `mrpackages/`, trigger MRPI
3. After install, USBNet files are at `/mnt/us/usbnet/`

**What you get:**
- dropbear and OpenSSH servers
- 60+ CLI tools: `curl`, `jq`, `htop`, `gdb`, `strace`, `tmux`, `zsh`, `rsync`, `nano`
- USB-over-Ethernet networking
- WiFi SSH capability

## Step 5: Enable WiFi SSH

Edit the USBNet config to enable SSH over WiFi:

```bash
# Connect via USB first, or edit the file on the USB drive directly
# File: /mnt/us/usbnet/etc/config

USE_WIFI="true"            # Enable WiFi SSH
USE_OPENSSH="true"         # Use OpenSSH (faster than dropbear)
KINDLE_IP=192.168.15.244   # USB tethered IP (for USB debugging)
```

**After editing:**
1. Safely eject Kindle
2. On Kindle: open KUAL → USBNet → toggle "Enable" (or reboot)
3. SSH should now be accessible over WiFi

**Find the Kindle's WiFi IP:**
- On Kindle: Settings → Device Options → Device Info → WiFi MAC Address (then check your router's DHCP leases)
- Or: `nmap -p 22 192.168.1.0/24` from your server

## Step 6: Copy SSH Keys

```bash
# First time — will ask for password (default: usually empty or "mario")
ssh-copy-id -i ~/.ssh/id_rsa root@<kindle-ip>

# Or manually:
scp ~/.ssh/id_rsa.pub root@<kindle-ip>:/mnt/us/usbnet/etc/authorized_keys

# Verify passwordless login
ssh root@<kindle-ip> "echo SUCCESS"
```

**Recommended SSH config** (add to `~/.ssh/config`):
```
Host kindle
  HostName <kindle-wifi-ip>
  User root
  Port 22
  HostKeyAlgorithms ssh-rsa,rsa-sha2-256,rsa-sha2-512
  IdentityFile ~/.ssh/id_rsa

Host ukindle
  HostName 192.168.15.244
  User root
  Port 22
  HostKeyAlgorithms ssh-rsa,rsa-sha2-256,rsa-sha2-512
  IdentityFile ~/.ssh/id_rsa
```

## Step 7: Install KOReader

1. Download KOReader Kindle package from [koreader/koreader releases](https://github.com/koreader/koreader/releases)
2. Install via MRPI, or manually:
   ```bash
   scp koreader-kindle-*.zip root@<kindle-ip>:/mnt/us/
   ssh root@<kindle-ip> "cd /mnt/us && unzip koreader-kindle-*.zip"
   ```
3. Launch: KUAL → KOReader, or it starts automatically if set as default reader

## Step 8: Deploy MCP Plugin

```bash
# From the kindle-mcp repo root
scripts/deploy-to-kindle.sh kindle <your-server-ip>:9999

# Or manually:
scp -r koreader_mcp.koplugin/ root@<kindle-ip>:/mnt/us/koreader/plugins/
ssh root@<kindle-ip> 'printf "return { gateway_url = \"http://<server-ip>:9999\" }\n" > /mnt/us/koreader/plugins/koreader_mcp.koplugin/config.lua'
```

Restart KOReader. Check logs:
```bash
ssh root@<kindle-ip> "tail -5 /mnt/us/koreader/crash.log"
# Should show: [MCP] Server started on port 8888
```

## Troubleshooting

| Problem | Cause | Fix |
|---------|-------|-----|
| Can't SSH over WiFi | USBNet WiFi not enabled | Edit `/mnt/us/usbnet/etc/config`: `USE_WIFI=true` |
| SSH connection refused | Wrong IP (DHCP changed) | Check router DHCP leases, or use USB: `ssh ukindle` |
| Port 8888 unreachable | Kindle firewall | Plugin auto-opens port on init. If not working: `ssh kindle "iptables -I INPUT -p tcp --dport 8888 -j ACCEPT"` |
| KOReader won't start | Corrupt install | Re-copy KOReader files, check `/mnt/us/koreader/crash.log` |
| Plugin not loading | Wrong directory | Must be at `/mnt/us/koreader/plugins/koreader_mcp.koplugin/` with `_meta.lua` |
| Phone-home not working | Wrong gateway URL | Check `config.lua` on device, ensure gateway is reachable from Kindle |

## Verified Working Configuration

From our reference Kindle PW3 (April 2026):

| Component | Version/Details |
|-----------|----------------|
| Kernel | `3.0.35-lab126` |
| KOReader | v2025.04 |
| USBNet | NiLuJe build with OpenSSH |
| SSH | OpenSSH, WiFi mode, key auth |
| Uptime | 150+ days stable |
| Plugins | 39 installed + koreader_mcp |
| Storage | 27GB free of 27.6GB |

## Resources

- [MobileRead Kindle Hacking Forum](https://www.mobileread.com/forums/forumdisplay.php?f=150)
- [NiLuJe's Kindle Tools Thread](https://www.mobileread.com/forums/showthread.php?t=225030)
- [KOReader GitHub](https://github.com/koreader/koreader)
- [KOReader Plugin Development Wiki](https://github.com/koreader/koreader/wiki/Plugins)
