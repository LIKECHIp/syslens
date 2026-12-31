# SysLens by Opal — Minimal System Monitor, Disk Treemap & Optimizer

**Live Website (Google-indexable, non-GitHub URL):** https://syslens-opal.vercel.app/  
**GitHub Pages Mirror:** https://likechip.github.io/syslens/  
**Download Source ZIP:** https://github.com/LIKECHIp/syslens/archive/refs/heads/main.zip

**SysLens** (created by **Opal**) is a zero-dependency monochrome system utility combining **WizTree / DaisyDisk** storage treemaps, **System Informer / Activity Monitor** process inspection, **WinUtil / Optimizer** registry tweaks, **BCUninstaller** leftover removal, **UniGetUI**-style bulk software installation (`.EXE` & `.ZIP` bundler), PC Compatibility checks, and an AI API directory.

- **Web Live Mode (in browser):** Reads real browser-exposed hardware telemetry (CPU cores, RAM estimate, WebGL GPU, battery, network speed, storage quota), runs real local folder treemaps, checks PC compatibility, compares Windows vs macOS, generates real `.ps1`/`.sh` install & tweak scripts, and browses the AI API directory.
- **Full OS Control (open-source files for creators & users):** Download or fork this repo and launch `Start-Windows.bat` or `Start-macOS.command` for real live Registry tweaks, process controls, `C:\` / `/` deep scanning, Recycle Bin deletion, and custom branding — anyone can customize their own version!

## Support Creator & Suggestions
- Click **Support Creator** or **Suggestions** in the sidebar footer to star/share the repo or open a pre-filled GitHub Issue (or save locally to `suggestions.jsonl` when running the local server).
- To add your own Buy Me a Coffee, Ko-fi, GitHub Sponsors, or UPI ID, fill in `CREATOR_CONFIG` inside `public/js/data.js`.

## Features (v2 — Jarvis Gaming-Coder Edition)
- **Jarvis HUD Overview:** Animated cyber-grid command center, scanning topbar pulse, corner reticle HUD cards, live sparklines, Health & Bottleneck Advisor ring, **Speak Status** voice briefing (Web Speech API), and a live timestamped **HUD Activity Feed** console.
- **Storage Box Map (Full-Screen Squarified Treemap):** Visualizes `C:\`, `D:\`, `/`, or any folder with largest files/folders as the biggest boxes and smaller items nested inside (`28,000+` files mapped in `<2–4s` via native C# scanner). Includes zoom/drill-down breadcrumbs, category filter chips, full-screen focus mode, Top Heaviest Files ranking, reveal in Explorer/Finder, copy path, and safe deletion (Recycle Bin / Trash by default, permanent optional).
- **PC Compatibility & Upgrade Advisor:** Automatically analyzes your live CPU, RAM, VRAM/Shared GPU pool, free disk, and architecture (`ARM64` / `x64`) across **18 popular Games**, **14 Local AI Models** (with Ollama commands), **14 Heavy Software/Dev Tools**, and generates a personalized **Hardware & Storage Upgrade Roadmap**.
- **AI API Radar (Free Keys, Promos & Cheapest Models):** Curated directory of **14 AI & ASR/Speech APIs** (Google AI Studio, Groq, OpenRouter `:free`, Deepgram `$200` credit, Cloudflare Workers AI, NVIDIA NIM, SambaNova, Cerebras, Hugging Face, DeepSeek, OpenAI Whisper, Mistral, faster-whisper) with direct official portal & pricing links, env vars, endpoints, and deprecated-tier notices (e.g. GitHub Models retired).
- **Task Manager Pro:** Live process table with Working Set RAM, Private Bytes, Virtual RAM, CPU time, threads/handles, RAM Pull bars, priority controls, suspend/resume, end task, and Registry Startup Apps viewer.
- **Hardware, RAM, VRAM & Virtual RAM:** Real-time CPU/RAM/Commit/Network sparklines, dedicated vs shared GPU VRAM readout, commit charge & kernel memory breakdown, and an interactive Pagefile (Virtual RAM) sizing calculator.
- **Windows vs macOS Comparison Lab:** Export `.json` snapshots from your Windows PC or Mac and import them side-by-side — plus built-in reference profiles, Radar chart, and a full subsystem mapping matrix.
- **Registry Optimization & Tweaks (29 Real Keys):** Safe, Caution, and Advanced tweaks (`Win32PrioritySeparation`, MMCSS `Tasks\Games`, HAGS, Game Mode, GameDVR, MPO fix, Delivery Optimization P2P, Copilot/Widgets/Tips, Long Paths, Fast Startup, Verbose Status, etc.) with macOS `defaults` equivalents, **explicit user permission checkboxes** for Caution/Advanced/HKLM changes, automatic JSON backups, **one-click Restore/Rollback panel**, and `.ps1` script export.
- **Gaming Mode Hub:** Readiness scorecard, **Safe Gaming** & **Esports Low-Latency** presets (permission-gated), process focus priority booster, DNS flush, and shader cache cleanup.
- **Cleanup & Health Center (13 Targets + Repair):** Scans User Temp, Windows Temp, DirectX Shader Cache, Crash Dumps, Explorer Thumbnails, WinINet, Chrome Cache, Edge Cache, `npm`, `pip`, `NuGet`, Delivery Optimization, and Windows Update Cache — plus **Empty Recycle Bin** and one-click copyable `SFC /scannow` & `DISM` health commands.
- **Force Uninstaller & Leftover Cleaner:** Lists installed apps, scans `%APPDATA%`, `%LOCALAPPDATA%`, `%LOCALAPPDATA%\Programs`, `%PROGRAMDATA%`, Desktop & Start Menu shortcuts for leftovers, asks **explicit user permission**, backs up registry entries, and removes selected junk safely.
- **Software Installer (56+ Apps + Single-Click `.EXE` & `.ZIP` Bundler):** Curated catalog (including Ollama, LM Studio, Jan, AnythingLLM, WizTree, System Informer, HWiNFO, CPU-Z, GPU-Z, CrystalDiskInfo, BCUninstaller, BleachBit, Revo, VC++ Redist, .NET 8, DirectX, Steam, Heroic, OBS, VS Code, Docker, etc.) with preset packs and **one-click downloadable `.EXE` bootstrapper** (compiled locally via Windows `csc.exe`) or **`.ZIP` multi-platform pack**!
- **Power Off Button:** Always-visible **Power Off** button in the top bar (and `Ctrl+K` Command Palette) cleanly stops the local server and releases its port.

## Quick Start

### Windows (Zero dependencies — uses built-in PowerShell 5.1 + C#)
Double-click **`Start-Windows.bat`**, or run:
```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\server.ps1
```
Run as Administrator if you want to modify `HKLM` registry tweaks or clean `C:\Windows\Temp`.

### macOS (Uses built-in Python 3 stdlib)
Double-click **`Start-macOS.command`** (after `chmod +x Start-macOS.command`), or run:
```bash
python3 server_macos.py
```

### Offline / Static Mode
Opening `public/index.html` directly works in **Demo Mode** — and you can still use **Pick Local Folder** to generate a real interactive treemap in your browser!

## Security & Safety Notes
- Binds strictly to `127.0.0.1:47890` (loopback only, never exposed to your LAN or internet).
- Validates `Host` headers and protects every `POST` mutation endpoint with a random per-launch `X-SysLens-Token` CSRF token injected into `index.html`.
- Blocks deletion of root drives and critical OS folders (`C:\Windows`, `C:\Windows\System32`, `C:\Program Files`, etc.).
- Moves deleted items to the Recycle Bin / Trash by default and backs up registry keys to `backups/` before modifying them.
- Uses safe DOM construction (`textContent`) everywhere so untrusted filenames/process names cannot execute script.

## Chrome DevTools Plugin Note
SysLens is built to pair smoothly with **`chrome-devtools-plugin`** (`chrome-devtools-mcp`) for inspecting Canvas rendering, accessibility, Core Web Vitals, network polling, and memory usage once the `chrome-devtools` MCP server is enabled in your client config.
