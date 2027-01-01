# SysLens by Opal — Standalone Windows App & Open-Core System Optimizer

**GitHub Pages Web App:** https://likechip.github.io/syslens/  
**Source Code / Fork:** https://github.com/LIKECHIp/syslens  
**Download Source ZIP:** https://github.com/LIKECHIp/syslens/archive/refs/heads/main.zip

**SysLens** (built by **Opal**) is a quiet-luxury monochrome system monitor, disk treemap visualizer, **SysLens AI** action assistant, power & boost tuner, security health auditor, bloatware remover, and `240+` bulk app installer — zero ads, zero spyware, zero always-on background bloat.

---

## Standalone Desktop `.EXE` (No Browser Toolbar, No Console Window)
Build the real standalone **Community Edition** `.exe` yourself using built-in Windows `csc.exe` (zero dependencies):
```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\build-exe.ps1
```
Output: **`SysLens-Community.exe`** — embeds `public/` and `server.ps1`, launches silently in a frameless app window (`msedge`/`chrome --app=`), and terminates cleanly when you close the window (zero idle RAM).

*(Legacy launchers `Start-Windows.bat` and `Start-macOS.command` are also included for developers and macOS users.)*

---

## Pricing & Open-Core Plans
| Tier | Price | Includes |
| --- | --- | --- |
| **Community Free** | **\$0 forever** | Full web & open-source runner, 3D Core, Storage Map, `240+` app bundler, `45+` tweaks/power/debloat/security scripts, SysLens AI local + BYOK free API key |
| **SysLens Pro** | **\$19 one-time** | Pay once, own forever — signed standalone `.EXE`, automated System Restore Points, game session auto-profiler, scheduled update digests, multi-PC profile sync |
| **Studio / Repair Shop** | **\$79 / year** | Portable USB technician kit, custom-branded installer bundles, client audit exports & commercial license |

*(To wire live checkout for the \$19 Pro tier, configure your Gumroad, Lemon Squeezy, Stripe, Razorpay, or UPI link in `CREATOR_CONFIG` inside `public/js/data.js`.)*

---

## Core Features
- **Boot Intro Splash & Micro-Interactions:** Precision monochrome startup animation (click-to-skip, `prefers-reduced-motion` friendly), tactile controls, and smooth view transitions.
- **Bento Command Deck + Interactive 3D Hardware Core:** Drag-to-orbit pure Canvas 3D core reacting live to CPU load and Dark/Light mode.
- **SysLens AI (Action-Executing Assistant, `Ctrl+J`):** Instant offline diagnostics + optional **BYOK** live chat (**Google AI Studio / Gemini**, **Groq**, **OpenRouter** stored only in browser `localStorage`). Emits strictly allowlisted safe actions (`navigate`, `theme`, `dns_benchmark`, `pick_folder`, `security_audit`, `refresh_power`, `export_snapshot`, `open_customize`, `open_auth`) — never runs arbitrary scripts or disables antivirus.
- **Local Encrypted Accounts:** Sign Up / Sign In using Web Crypto **PBKDF2-SHA256** (`100,000` iterations, random salt) on-device. *(Connect Supabase or Firebase Auth if you later want cross-device cloud accounts.)*
- **Customization & Extra Optimize Pack:** Surface finishes (`Obsidian`, `Carbon OLED`, `High Contrast`), UI density, refresh interval, and one-click `SysLens-Quick-Optimize.ps1`.
- **Storage Map (Real Squarified Treemap):** Browser `showDirectoryPicker` with read/write deletion (Chrome/Edge) or fast native C# `C:\` scan (`28,000+` files in ~2–4s).
- **Power & Clocks:** Safe `powercfg` profiles, hidden Processor Performance Boost Mode unlock, and official vendor tools (**AMD Ryzen Master**, **Intel XTU**, **MSI Afterburner**, **G-Helper**, **FanControl**, **QuickCPU**).
- **Security & Integrity Center:** Read-only Defender, Firewall, UAC, SmartScreen, signature/SHA-256 verification, and PnP driver health checks. **Policy:** SysLens never disables Windows Defender or bypasses antivirus for pirated software or cracked games.
- **Debloat, Updates & Zero-Bloat Reminders:** `16` safe Win11Debloat-inspired Appx packages (Store/Calculator/Notepad/Terminal/Defender protected), `winget upgrade` audit, GPU driver portals, and optional weekly Task Scheduler reminder.

## Security Guarantees
- Loopback-only server (`127.0.0.1`) with random per-launch `X-SysLens-Token` CSRF protection.
- Strict CSP (`default-src 'self'; script-src 'self'`), zero `innerHTML`/`eval` sinks, and zero hardcoded secrets or user data.
- Vercel & Cloudflare Worker deployments have been removed; this repo serves as the clean community source and open-core distribution.

Created by **Opal** · Star the repo at https://github.com/LIKECHIp/syslens
