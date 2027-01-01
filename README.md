# SysLens by Opal — Interactive 3D System Monitor, Optimizer & Software Suite

**Standalone Web App (Vercel):** https://syslens-opal.vercel.app/  
**Cloudflare Worker Mirror:** https://syslens-opal.opal-apps.workers.dev/  
**GitHub Pages Mirror:** https://likechip.github.io/syslens/  
**Download Open-Source Desktop Suite (ZIP):** https://github.com/LIKECHIp/syslens/archive/refs/heads/main.zip

**SysLens** (built by **Opal**) combines the cleanest parts of **WizTree / DaisyDisk**, **System Informer / Activity Monitor**, **Chris Titus WinUtil**, **Win11Debloat**, **UniGetUI / Ninite**, and **QuickCPU** into one quiet-luxury monochrome Command Deck — zero ads, zero spyware, zero background bloat.

---

## Web App vs Native Desktop Runner

| Capability | Web Live (Browser) | Native Runner (`Start-Windows.bat` / `Start-macOS.command`) |
| --- | --- | --- |
| Live Telemetry & Interactive 3D Core | Real browser CPU/RAM/GPU/Battery/Network/Quota | Exact OS Win32/macOS CPU, RAM, VRAM, Commit & Drives |
| Storage Map (Squarified Treemap) | Real folder/drive picker (`showDirectoryPicker`) + confirm delete | Fast native C# `C:\` / `/` scan (`28,000+` files in ~2–4s) |
| Tweaks, Power & Boost Tuning | `45` real tweaks + `powercfg` & boost-mode `.ps1` downloads | Direct Registry writes with backups + live `powercfg` switch |
| Security & Integrity Center | Browser CSP/HTTPS checks + downloadable Defender/Driver audit `.ps1` | Live read-only `Get-MpComputerStatus`, Firewall, UAC, SmartScreen, PnP check |
| Debloat & Software Updates | `16` safe Appx bloat packages `.ps1` + `winget` & driver portals | Safe allowlisted Appx removal + live `winget upgrade` scan |
| App Installer (`240+` apps) | Single-click `.ps1` / `.sh` bulk scripts | Native `.EXE` & `.ZIP` multi-app bundler (`csc.exe`) |
| Zero Background Bloat | Runs only while tab is open | On-demand only — exits cleanly via **Power Off** |

## What's New in v5
- **Bento Command Deck + Interactive 3D Hardware Core:** Drag-to-orbit pure Canvas 3D core (`public/js/core3d.js`) reacting live to CPU load and Dark/Light mode, paired with custom monochrome SVG studio hardware renders (`public/assets/*.svg`) and a **Jarvis Smart Advisor** strip.
- **Permission-First Consent & Security Hardening:** Asks transparent permissions before reading optional battery/storage/folder APIs; enforces strict `Content-Security-Policy`, `Permissions-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `HSTS` with zero `innerHTML`/`eval` sinks.
- **Power, Clocks & Safe Tuning:** Native Windows `powercfg` schemes (Ultimate Performance, High Performance, Balanced, Cool & Quiet), hidden Processor Performance Boost Mode unlock, and links to official vendor tools (**AMD Ryzen Master**, **Intel XTU**, **MSI Afterburner**, **G-Helper**, **FanControl**, **QuickCPU**).
- **Security & Integrity Center:** Read-only Microsoft Defender, Firewall, UAC, SmartScreen, file signature (`Get-AuthenticodeSignature`), SHA-256 hash, and driver health checks. **Policy:** SysLens never disables Windows Defender or bypasses antivirus for pirated software or cracked games.
- **Debloat, Updates & Zero-Bloat Reminders:** Safe Win11Debloat-inspired Appx cleanup checklist (essential Store/Calculator/Notepad/Terminal/Defender protected), `winget upgrade` audit, official GPU driver links, and an optional weekly Task Scheduler reminder command.
- **Open-Core Monetization Blueprint:** Dedicated **Desktop & Plans** view detailing how SysLens keeps its core web tool and scripts **free forever**, paired with optional future **Pro Desktop (\$19 one-time / \$29/yr)** and **Studio / Repair Shop (\$79/yr)** tiers — zero adware or forced subscriptions.
- **Star on GitHub + Support Creator:** Live GitHub star badge, topbar/sidebar star links, dismissible Star Bar, and creator suggestions modal. Configure payment links in `CREATOR_CONFIG` (`public/js/data.js`).

## Quick Start (Full Native OS Control)

### Windows (Zero dependencies — PowerShell 5.1 + built-in C#)
Double-click **`Start-Windows.bat`**, or run:
```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\server.ps1
```
Run as Administrator for `HKLM` Registry tweaks, `powercfg` plan activation, and system-wide cleanup.

### macOS (Built-in Python 3 stdlib)
```bash
chmod +x Start-macOS.command && ./Start-macOS.command
```

## Security Guarantees
- Loopback only (`127.0.0.1:47890`) — never exposed to your LAN or internet.
- Random per-launch `X-SysLens-Token` CSRF protection on all `POST` endpoints.
- Strict allowlists for bloatware removal and GUID regex validation for `powercfg`.
- Never disables Windows Defender, SmartScreen, or UAC.
- Zero personal data uploaded anywhere; custom PC spec overrides stay in browser `localStorage`.

## License & Support
Created by **Opal**. Star the repo at https://github.com/LIKECHIp/syslens or open an issue to suggest features, tweaks, or apps!
