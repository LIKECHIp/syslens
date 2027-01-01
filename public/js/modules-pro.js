// SysLens v5 Pro Modules: Power & Clocks, Security & Integrity, Debloat & Updates, Plans & Jarvis Advisor
import { CREATOR_CONFIG, clearEl, el, formatBytes } from './data.js';
import { evaluateHardwareSpecs } from './intel.js';
import { svgIcon } from './views.js';

// Safe, reversible preinstalled Windows Appx packages (inspired by Raphire/Win11Debloat).
// Essential components (Store, Calculator, Notepad, Terminal, Defender, Settings) are NEVER listed.
export const SAFE_BLOAT_PACKAGES = [
  { id: 'Microsoft.3DBuilder', label: '3D Builder', cat: 'Legacy', desc: 'Legacy 3D model editor rarely used.' },
  { id: 'Microsoft.Microsoft3DViewer', label: '3D Viewer', cat: 'Legacy', desc: 'Discontinued 3D object viewer.' },
  { id: 'Microsoft.WindowsFeedbackHub', label: 'Feedback Hub', cat: 'Telemetry', desc: 'Diagnostic feedback uploader.' },
  { id: 'Microsoft.GetHelp', label: 'Get Help', cat: 'Support', desc: 'Microsoft web support wrapper.' },
  { id: 'Microsoft.Getstarted', label: 'Tips / Get Started', cat: 'Promo', desc: 'Onboarding tips & suggestions.' },
  { id: 'Microsoft.BingNews', label: 'Microsoft News', cat: 'News/Bing', desc: 'Background news feed app.' },
  { id: 'Microsoft.BingWeather', label: 'MSN Weather', cat: 'News/Bing', desc: 'Weather live tile & alerts.' },
  { id: 'Microsoft.BingSearch', label: 'Bing Search App', cat: 'News/Bing', desc: 'Search integration package.' },
  { id: 'Microsoft.WindowsMaps', label: 'Windows Maps', cat: 'Utilities', desc: 'Offline maps app (deprecated).' },
  { id: 'Microsoft.People', label: 'Microsoft People', cat: 'Legacy', desc: 'Legacy contacts hub.' },
  { id: 'Microsoft.MicrosoftSolitaireCollection', label: 'Solitaire Collection', cat: 'Games', desc: 'Ad-supported preinstalled game.' },
  { id: 'Microsoft.Todos', label: 'Microsoft To Do', cat: 'Productivity', desc: 'Optional tasks app (reinstallable).' },
  { id: 'Microsoft.PowerAutomateDesktop', label: 'Power Automate Desktop', cat: 'Enterprise', desc: 'Heavy automation suite if unused.' },
  { id: 'Clipchamp.Clipchamp', label: 'Clipchamp Video Editor', cat: 'Media', desc: 'Cloud-linked video editor.' },
  { id: 'Microsoft.ZuneVideo', label: 'Movies & TV', cat: 'Media', desc: 'Legacy video storefront app.' },
  { id: 'Microsoft.ZuneMusic', label: 'Legacy Media Player', cat: 'Media', desc: 'Replaceable with VLC.' },
];

export const OFFICIAL_TUNING_TOOLS = [
  { name: 'AMD Ryzen Master', scope: 'AMD Desktop CPUs', safe: 'Official', desc: 'Per-core clocks, PBO auto-overclock, temps & curve optimizer.', url: 'https://www.amd.com/en/products/software/ryzen-master.html' },
  { name: 'Intel XTU', scope: 'Intel K/KF CPUs', safe: 'Official', desc: 'Official tuning, thermal limits, stress tests & AI Assist.', url: 'https://www.intel.com/content/www/us/en/download/17881/intel-extreme-tuning-utility-intel-xtu.html' },
  { name: 'MSI Afterburner', scope: 'NVIDIA / AMD GPUs', safe: 'Trusted', desc: 'Safe GPU clock/power curve tuning & RTSS FPS overlay.', url: 'https://www.msi.com/Landing/afterburner' },
  { name: 'G-Helper', scope: 'ASUS Laptops', safe: 'Open Source', desc: 'Tiny Armoury Crate replacement for fans, PL1/PL2 & modes.', url: 'https://github.com/seerge/g-helper' },
  { name: 'FanControl', scope: 'Desktop Cooling', safe: 'Open Source', desc: 'Precision GPU/CPU-linked custom fan curves.', url: 'https://getfancontrol.com/' },
  { name: 'QuickCPU', scope: 'Windows Power', safe: 'Trusted', desc: 'Core parking, frequency scaling & turbo index controls.', url: 'https://coderbag.com/product/quickcpu' },
];

export const POWER_PROFILES = [
  {
    id: 'ultimate',
    name: 'Ultimate Performance',
    guid: 'e9a42b02-d5df-448d-aa00-03f14749eb61',
    boost: 2,
    minCpu: 100,
    maxCpu: 100,
    desc: 'Eliminates micro-latencies for desktops & plugged-in gaming rigs.',
    script: `powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61\n$ult = (powercfg -list | Select-String "Ultimate Performance").ToString() -replace '.*GUID:\\s*([a-f0-9-]+).*','$1'\nif ($ult) { powercfg -setactive $ult }`,
  },
  {
    id: 'high',
    name: 'High Performance',
    guid: '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c',
    boost: 2,
    minCpu: 80,
    maxCpu: 100,
    desc: 'Responsive clocks with active cooling while plugged in.',
    script: 'powercfg -setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c',
  },
  {
    id: 'balanced',
    name: 'Balanced (Recommended Daily)',
    guid: '381b4222-f694-41f0-9685-ff5bb260df2e',
    boost: 1,
    minCpu: 5,
    maxCpu: 100,
    desc: 'Best balance of snappy turbo boost, quiet fans & battery life.',
    script: 'powercfg -setactive 381b4222-f694-41f0-9685-ff5bb260df2e',
  },
  {
    id: 'cool',
    name: 'Cool & Quiet (Laptop Battery)',
    guid: '381b4222-f694-41f0-9685-ff5bb260df2e',
    boost: 0,
    minCpu: 5,
    maxCpu: 99,
    desc: 'Disables aggressive CPU turbo spikes to cut heat, fan noise & drain.',
    script: `powercfg -setactive 381b4222-f694-41f0-9685-ff5bb260df2e\npowercfg -setacvalueindex SCHEME_CURRENT SUB_PROCESSOR PROCTHROTTLEMAX 99\npowercfg -setdcvalueindex SCHEME_CURRENT SUB_PROCESSOR PROCTHROTTLEMAX 95\npowercfg -setactive SCHEME_CURRENT`,
  },
];

function pageHead(title, sub, actions = []) {
  return el('div', { class: 'page-head' }, [
    el('div', {}, [
      el('h1', { class: 'page-title', text: title }),
      el('p', { class: 'page-sub', text: sub }),
    ]),
    actions.length ? el('div', { class: 'head-actions' }, actions) : null,
  ]);
}

function moduleBanner(imgSrc, kicker, title, desc, actions = []) {
  return el('section', { class: 'media-banner' }, [
    el('img', { class: 'media-banner-img', src: imgSrc, alt: '', loading: 'lazy' }),
    el('div', { class: 'media-banner-scrim', 'aria-hidden': 'true' }),
    el('div', { class: 'media-banner-body' }, [
      el('div', { class: 'kicker', text: kicker }),
      el('h2', { class: 'media-banner-title', text: title }),
      el('p', { class: 'media-banner-desc', text: desc }),
      actions.length ? el('div', { class: 'row', style: { marginTop: '10px' } }, actions) : null,
    ]),
  ]);
}

export function buildJarvisAdvisor(state) {
  const tips = [];
  const hw = evaluateHardwareSpecs(state);
  if (!state.scan) {
    tips.push({
      tag: 'STORAGE',
      title: 'Map your heaviest files',
      body: 'No real folder mapped yet. Open Storage Map to visualize what pulls space and delete junk directly.',
      cta: 'Map Folder',
      route: 'treemap',
    });
  }
  if (!state.live && state.info?.ramCapped && !hw.hasOverride) {
    tips.push({
      tag: 'SPECS',
      title: 'Verify exact RAM & VRAM',
      body: 'Browser caps RAM detection at 8 GB for privacy. Enter your exact specs for accurate game & AI verdicts.',
      cta: 'Edit Specs',
      action: 'override',
    });
  }
  if (hw.isArm && hw.platform === 'windows') {
    tips.push({
      tag: 'ARM64',
      title: 'ARM64 efficiency tips',
      body: 'Great battery life! Prefer native ARM64 builds, cloud AI APIs, and check kernel anti-cheat compatibility.',
      cta: 'Check Games',
      route: 'compatibility',
    });
  }
  tips.push({
    tag: 'SECURITY',
    title: 'Audit Defender & drivers',
    body: 'Check real-time protection, Firewall, UAC, SmartScreen, and outdated apps without slowing your PC.',
    cta: 'Open Security',
    route: 'security',
  });
  tips.push({
    tag: 'POWER',
    title: 'Tune boost & power plans',
    body: 'Unlock Windows Ultimate Performance or cut laptop fan noise using safe, reversible powercfg profiles.',
    cta: 'Power & Clocks',
    route: 'power',
  });
  return tips.slice(0, 4);
}

/* ========================= POWER, CLOCKS & PERFORMANCE ========================= */
export function renderPowerTuning(root, ctx) {
  const { state } = ctx;
  clearEl(root);
  const info = state.info || {};
  const boostScript = `# Reveal hidden "Processor performance boost mode" in Windows Power Options\n# Run as Administrator\nreg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerSettings\\54533251-82be-4824-96c1-47b60b740d00\\be337238-0d82-4146-a960-4f3749d470c7" /v Attributes /t REG_DWORD /d 2 /f\nWrite-Host "Unlocked! Open Control Panel -> Power Options -> Processor power management."`;

  root.appendChild(pageHead(
    'Power, Clocks & Tuning',
    'Safe Windows powercfg profiles, CPU boost-mode unlock, cooling presets & official vendor overclocking tools.',
    [
      state.live
        ? el('button', { class: 'btn btn-ghost', onClick: () => ctx.refreshPowerPlans() }, [svgIcon('refresh', 13), 'Refresh Plans'])
        : el('button', { class: 'btn btn-primary', onClick: () => ctx.downloadText('SysLens-Boost-Unlock.ps1', boostScript) }, [svgIcon('download', 13), 'Boost Unlock (.ps1)']),
    ]
  ));

  root.appendChild(moduleBanner(
    './assets/module-power.svg',
    'THERMAL & CLOCK GOVERNANCE',
    info.powerPlan ? `Active Plan: ${info.powerPlan}` : 'Control Turbo Boost Safely',
    'SysLens avoids unsafe raw voltage overclocking scripts. Use native Windows powercfg plans and hidden boost-mode controls here, or launch official vendor-signed tuning tools below.',
    [
      el('button', { class: 'btn btn-sm btn-primary', onClick: () => ctx.copyText(boostScript, 'Boost unlock command copied') }, [svgIcon('copy', 12), 'Copy Boost Unlock']),
      el('button', { class: 'btn btn-sm btn-ghost', onClick: () => ctx.navigate('gaming') }, ['Gaming Mode']),
    ]
  ));

  // Power profiles bento grid
  root.appendChild(el('div', { class: 'grid-2' }, POWER_PROFILES.map((p) =>
    el('article', { class: 'card stack' }, [
      el('div', { class: 'spread' }, [
        el('strong', { text: p.name }),
        el('span', { class: 'badge badge-safe num', text: `CPU ${p.minCpu}–${p.maxCpu}%` }),
      ]),
      el('p', { class: 'text-sm muted', style: { margin: '0' }, text: p.desc }),
      el('div', { class: 'row', style: { justifyContent: 'space-between', marginTop: '4px' } }, [
        el('code', { class: 'text-sm muted mono', text: p.guid.slice(0, 18) + '…' }),
        el('div', { class: 'row' }, [
          el('button', { class: 'btn btn-sm btn-ghost', onClick: () => ctx.copyText(p.script, `Copied ${p.name} command`) }, [svgIcon('copy', 12), 'Copy']),
          state.live && info.platform === 'windows'
            ? el('button', { class: 'btn btn-sm btn-primary', onClick: () => ctx.applyPowerProfile(p) }, ['Apply'])
            : el('button', { class: 'btn btn-sm btn-primary', onClick: () => ctx.downloadText(`SysLens-Power-${p.id}.ps1`, `# SysLens Power Profile: ${p.name}\n${p.script}\n`) }, [svgIcon('download', 12), '.ps1']),
        ]),
      ]),
    ])
  )));

  // Native active powercfg list if live
  if (state.live && Array.isArray(state.powerPlans) && state.powerPlans.length) {
    root.appendChild(el('div', { class: 'card' }, [
      el('div', { class: 'card-head' }, [el('h3', { class: 'card-title', text: 'Detected Windows Power Schemes' })]),
      el('div', { class: 'stack' }, state.powerPlans.map((s) =>
        el('div', { class: 'spread', style: { padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' } }, [
          el('div', {}, [el('strong', { text: s.name }), el('div', { class: 'text-sm muted mono', text: s.guid })]),
          s.active
            ? el('span', { class: 'badge badge-safe', text: 'Active' })
            : el('button', { class: 'btn btn-sm', onClick: () => ctx.applyPowerProfile(s) }, ['Activate']),
        ])
      )),
    ]));
  }

  // Official vendor overclocking tools
  root.appendChild(el('div', { class: 'section-label', text: 'Official Overclocking & Cooling Utilities' }));
  root.appendChild(el('div', { class: 'grid-3' }, OFFICIAL_TUNING_TOOLS.map((tool) =>
    el('article', { class: 'card stack' }, [
      el('div', { class: 'spread' }, [
        el('strong', { text: tool.name }),
        el('span', { class: 'badge badge-info', text: tool.safe }),
      ]),
      el('div', { class: 'text-sm muted mono', text: tool.scope }),
      el('p', { class: 'text-sm muted', style: { margin: '0' }, text: tool.desc }),
      el('div', { class: 'row', style: { marginTop: 'auto', paddingTop: '6px' } }, [
        el('a', { class: 'btn btn-sm btn-ghost', href: tool.url, target: '_blank', rel: 'noopener noreferrer' }, [svgIcon('external', 12), 'Official Site']),
      ]),
    ])
  )));
}

/* ========================= SECURITY & INTEGRITY CENTER ========================= */
export function renderSecurityCenter(root, ctx) {
  const { state } = ctx;
  clearEl(root);

  const auditScript = `# SysLens Read-Only Windows Security & Driver Health Audit
# Never disables Defender or bypasses security. Run in PowerShell as Admin.
Write-Host "=== MICROSOFT DEFENDER ===" -ForegroundColor White
try { Get-MpComputerStatus | Select AMServiceEnabled, AntivirusEnabled, RealTimeProtectionEnabled, BehaviorMonitorEnabled, AntivirusSignatureAge, QuickScanEndTime | Format-List } catch { Write-Host "Defender status unavailable or 3rd-party AV active." }
Write-Host "=== FIREWALL PROFILES ===" -ForegroundColor White
Get-NetFirewallProfile | Select Name, Enabled, DefaultInboundAction, DefaultOutboundAction | Format-Table -AutoSize
Write-Host "=== UAC & SMARTSCREEN ===" -ForegroundColor White
$uac = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name EnableLUA -ErrorAction SilentlyContinue).EnableLUA
$ss = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer" -Name SmartScreenEnabled -ErrorAction SilentlyContinue).SmartScreenEnabled
Write-Host "UAC Enabled (EnableLUA): $uac  |  SmartScreen: $ss"
Write-Host "=== DEVICE / DRIVER ISSUES ===" -ForegroundColor White
$bad = Get-PnpDevice | Where-Object { $_.Status -ne "OK" -and $_.Status -ne "Unknown" }
if ($bad) { $bad | Select FriendlyName, Class, Status | Format-Table -AutoSize } else { Write-Host "All PnP devices report OK." }
Write-Host "=== AVAILABLE APP UPDATES ===" -ForegroundColor White
if (Get-Command winget -ErrorAction SilentlyContinue) { winget upgrade } else { Write-Host "winget not installed." }`;

  root.appendChild(pageHead(
    'Security & Integrity',
    'Audit Microsoft Defender, Firewall, UAC, SmartScreen, signed binaries & driver health without compromising safety.',
    [
      state.live
        ? el('button', { class: 'btn btn-primary', onClick: () => ctx.refreshSecurityAudit() }, [svgIcon('refresh', 13), 'Run Audit'])
        : el('button', { class: 'btn btn-primary', onClick: () => ctx.downloadText('SysLens-Security-Audit.ps1', auditScript) }, [svgIcon('download', 13), 'Audit Script (.ps1)']),
    ]
  ));

  root.appendChild(moduleBanner(
    './assets/module-security.svg',
    'ZERO-COMPROMISE PROTECTION',
    'Performance Without Disabling Security',
    'SysLens does not disable Windows Defender or bypass antivirus for pirated software or cracked games. Verify protection health, keep signatures fresh, and scan suspicious installers cleanly.',
    [
      el('button', { class: 'btn btn-sm btn-primary', onClick: () => ctx.copyText(auditScript, 'Security audit PowerShell script copied') }, [svgIcon('copy', 12), 'Copy Audit Script']),
      el('a', { class: 'btn btn-sm btn-ghost', href: 'https://www.virustotal.com/gui/home/upload', target: '_blank', rel: 'noopener noreferrer' }, [svgIcon('external', 12), 'VirusTotal Check']),
    ]
  ));

  // Browser security posture (REAL checks in web mode!)
  const isHttps = location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  const hasCsp = Boolean(document.querySelector('meta[http-equiv="Content-Security-Policy"]'));
  const sec = state.securityAudit;

  const cards = sec ? [
    { title: 'Microsoft Defender', val: sec.defender?.realTime ? 'Enabled' : 'Check Status', sub: sec.defender?.sigAge !== undefined ? `Signature age: ${sec.defender.sigAge}d` : 'Run Audit as Admin' },
    { title: 'Windows Firewall', val: (sec.firewall || []).every((f) => f.enabled) && (sec.firewall || []).length ? 'All On' : 'Review', sub: `${(sec.firewall || []).filter((f) => f.enabled).length}/${(sec.firewall || []).length || 3} profiles active` },
    { title: 'UAC Protection', val: sec.uacEnabled ? 'Active' : 'Off / Warn', sub: `EnableLUA = ${sec.uacEnabled ? 1 : 0}` },
    { title: 'SmartScreen & PnP', val: sec.problemDevices?.length ? `${sec.problemDevices.length} Issue(s)` : 'Healthy', sub: `SmartScreen: ${sec.smartScreen || 'Default'}` },
  ] : [
    { title: 'Connection Transport', val: isHttps ? 'Secure' : 'HTTP', sub: `${location.protocol}//${location.host}` },
    { title: 'Content Security Policy', val: hasCsp ? 'Enforced' : 'Review', sub: 'Zero inline scripts or eval sinks' },
    { title: 'Folder Sandbox', val: state.scan?.webFs ? 'Scoped' : 'Unrequested', sub: state.scan?.webFs ? 'Explicit user folder handle only' : 'No disk access granted' },
    { title: 'Host Telemetry Mode', val: state.live ? 'Loopback' : 'Local Only', sub: 'Zero PC data uploaded externally' },
  ];

  root.appendChild(el('div', { class: 'grid-4' }, cards.map((c) =>
    el('div', { class: 'kpi-card' }, [
      el('div', { class: 'kpi-label', text: c.title }),
      el('div', { class: 'kpi-value', style: { fontSize: '20px' }, text: c.val }),
      el('div', { class: 'kpi-foot', text: c.sub }),
    ])
  )));

  const commands = [
    { name: 'Update Defender Signatures', desc: 'Pull latest malware definitions immediately.', cmd: 'Update-MpSignature' },
    { name: 'Quick Defender Scan', desc: 'Run non-intrusive background quick scan.', cmd: 'Start-MpScan -ScanType QuickScan' },
    { name: 'Verify File Digital Signature', desc: 'Check if any installer .exe is officially signed.', cmd: 'Get-AuthenticodeSignature "C:\\path\\to\\setup.exe" | Format-List Status, SignerCertificate' },
    { name: 'Compute SHA-256 File Hash', desc: 'Verify downloads match official hashes or check on VirusTotal.', cmd: 'Get-FileHash "C:\\path\\to\\setup.exe" -Algorithm SHA256' },
    { name: 'Re-Enable UAC Safety Prompt', desc: 'Restores default User Account Control (reboot needed).', cmd: 'Set-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name EnableLUA -Value 1' },
    { name: 'Repair System Files (SFC / DISM)', desc: 'Fix corrupted Windows core system files safely.', cmd: 'DISM /Online /Cleanup-Image /RestoreHealth; sfc /scannow' },
  ];

  root.appendChild(el('div', { class: 'card' }, [
    el('div', { class: 'card-head' }, [
      el('h3', { class: 'card-title', text: 'Legitimate Protection & Verification Commands' }),
      el('span', { class: 'badge badge-safe', text: 'Read-only / Defensive' }),
    ]),
    el('div', { class: 'stack' }, commands.map((c) =>
      el('div', { class: 'spread', style: { padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' } }, [
        el('div', { style: { minWidth: '0', flex: '1' } }, [
          el('strong', { text: c.name }),
          el('div', { class: 'text-sm muted', text: c.desc }),
          el('code', { class: 'text-sm mono muted', style: { display: 'block', marginTop: '4px', wordBreak: 'break-all' }, text: c.cmd }),
        ]),
        el('button', { class: 'btn btn-sm', onClick: () => ctx.copyText(c.cmd, `Copied: ${c.name}`) }, [svgIcon('copy', 12), 'Copy']),
      ])
    )),
  ]));
}

/* ========================= BLOATWARE, UPDATES & REMINDERS ========================= */
export function renderDebloatUpdates(root, ctx) {
  const { state } = ctx;
  clearEl(root);
  if (!state.selectedBloat) state.selectedBloat = new Set(['Microsoft.3DBuilder', 'Microsoft.WindowsFeedbackHub', 'Microsoft.BingNews', 'Microsoft.Getstarted', 'Microsoft.MicrosoftSolitaireCollection']);
  const sel = state.selectedBloat;

  const buildDebloatScript = () => {
    const pkgs = SAFE_BLOAT_PACKAGES.filter((p) => sel.has(p.id));
    if (!pkgs.length) return '# Select at least one package first.';
    return [
      '# SysLens Safe Bloatware Remover (Win11Debloat-inspired)',
      '# Protected apps (Store, Calculator, Notepad, Defender, Terminal) are excluded.',
      '# Run in PowerShell as Administrator.',
      'try { Checkpoint-Computer -Description "SysLens Before Debloat" -RestorePointType "MODIFY_SETTINGS" -ErrorAction Stop; Write-Host "Restore point created." } catch { Write-Host "Skipping restore point: $_" }',
      ...pkgs.map((p) => `Get-AppxPackage -Name "${p.id}" -AllUsers | Remove-AppxPackage -ErrorAction SilentlyContinue`),
      'Write-Host "Done! Any removed app can be reinstalled from Microsoft Store."',
    ].join('\n');
  };

  const updateScript = `# SysLens Software & Driver Audit\nwinget upgrade\nWrite-Host ""\nWrite-Host "To upgrade all apps safely (interactive prompt): winget upgrade --all --include-unknown"\nStart-Process ms-settings:windowsupdate`;
  const reminderCmd = `schtasks /create /tn "SysLens Weekly Update Check" /tr "powershell.exe -NoProfile -Command winget upgrade" /sc weekly /d SUN /st 11:00`;

  root.appendChild(pageHead(
    'Debloat & Updates',
    'Remove safe preinstalled bloatware, audit outdated apps & drivers, and schedule zero-overhead reminders.',
    [
      el('button', { class: 'btn btn-ghost', onClick: () => ctx.copyText(buildDebloatScript(), `Copied debloat script (${sel.size} apps)`) }, [svgIcon('copy', 13), `Copy Script (${sel.size})`]),
      el('button', { class: 'btn btn-primary', onClick: () => ctx.downloadText('SysLens-Safe-Debloat.ps1', buildDebloatScript()) }, [svgIcon('download', 13), 'Download .ps1']),
    ]
  ));

  // Zero background bloat banner
  root.appendChild(el('div', { class: 'perm-note', style: { marginTop: '0', marginBottom: '4px' } }, [
    el('strong', { style: { color: 'var(--text-primary)' }, text: 'Zero-background-bloat design: ' }),
    'SysLens uses no resident tray service or idle RAM daemon. Use the optional weekly Windows Task Scheduler command below only if you want update reminders — it runs once and exits immediately.',
  ]));

  // Bloatware checklist
  root.appendChild(el('div', { class: 'card' }, [
    el('div', { class: 'card-head' }, [
      el('div', {}, [
        el('h3', { class: 'card-title', text: 'Safe Bloatware Packages (Win11Debloat-inspired)' }),
        el('div', { class: 'text-sm muted', text: `${sel.size} selected · Store, Calculator, Notepad, Terminal & Defender are protected.` }),
      ]),
      el('div', { class: 'row' }, [
        el('button', { class: 'btn btn-sm btn-ghost', onClick: () => { SAFE_BLOAT_PACKAGES.forEach((p) => sel.add(p.id)); ctx.render(); } }, ['Select All']),
        el('button', { class: 'btn btn-sm btn-ghost', onClick: () => { sel.clear(); ctx.render(); } }, ['Clear']),
        state.live && ctx.removeSelectedBloat
          ? el('button', { class: 'btn btn-sm btn-danger', disabled: sel.size === 0, onClick: () => ctx.removeSelectedBloat([...sel]) }, ['Remove Selected'])
          : null,
      ]),
    ]),
    el('div', { class: 'grid-2' }, SAFE_BLOAT_PACKAGES.map((p) => {
      const checked = sel.has(p.id);
      const cb = el('input', {
        type: 'checkbox',
        class: 'perm-check',
        checked,
        onChange: () => { if (cb.checked) sel.add(p.id); else sel.delete(p.id); ctx.render(); },
      });
      return el('label', { class: 'perm-row', style: { cursor: 'pointer' } }, [
        el('div', { class: 'perm-meta' }, [
          el('div', { class: 'row', style: { gap: '6px' } }, [
            el('span', { class: 'perm-title', text: p.label }),
            el('span', { class: 'badge badge-info', text: p.cat }),
          ]),
          el('div', { class: 'perm-desc', text: p.desc }),
          el('code', { class: 'text-sm muted mono', text: p.id }),
        ]),
        cb,
      ]);
    })),
  ]));

  // Software & driver update center
  root.appendChild(el('div', { class: 'grid-2' }, [
    el('div', { class: 'card stack' }, [
      el('div', { class: 'spread' }, [
        el('h3', { class: 'card-title', text: 'Software & Driver Updates' }),
        state.live ? el('button', { class: 'btn btn-sm', onClick: () => ctx.refreshUpdates() }, [svgIcon('refresh', 12), 'Scan']) : null,
      ]),
      el('p', { class: 'text-sm muted', style: { margin: '0' }, text: 'Audit outdated apps via winget and grab official signed GPU/chipset drivers directly from hardware vendors.' }),
      state.live && state.updatesList?.length
        ? el('div', { class: 'stack' }, state.updatesList.slice(0, 8).map((u) => el('div', { class: 'spread text-sm' }, [el('strong', { text: u.name || u.raw }), el('span', { class: 'muted mono', text: u.version || '' })])))
        : el('div', { class: 'row' }, [
            el('button', { class: 'btn btn-sm btn-primary', onClick: () => ctx.downloadText('SysLens-Update-Audit.ps1', updateScript) }, [svgIcon('download', 12), 'Update Audit (.ps1)']),
            el('button', { class: 'btn btn-sm btn-ghost', onClick: () => ctx.copyText('winget upgrade --all --include-unknown', 'Copied winget upgrade command') }, [svgIcon('copy', 12), 'Copy winget']),
          ]),
      el('div', { class: 'row', style: { marginTop: '6px' } }, [
        ['NVIDIA Drivers', 'https://www.nvidia.com/drivers'],
        ['AMD Drivers', 'https://www.amd.com/en/support'],
        ['Intel Drivers', 'https://www.intel.com/content/www/us/en/support/detect.html'],
        ['Qualcomm Adreno', 'https://www.qualcomm.com/support'],
      ].map(([label, url]) => el('a', { class: 'btn btn-sm btn-ghost', href: url, target: '_blank', rel: 'noopener noreferrer' }, [label]))),
    ]),
    el('div', { class: 'card stack' }, [
      el('h3', { class: 'card-title', text: 'Zero-Bloat Weekly Reminder' }),
      el('p', { class: 'text-sm muted', style: { margin: '0' }, text: 'Instead of running a heavy updater daemon 24/7, register one tiny native Windows Scheduled Task (Sundays 11:00 AM).' }),
      el('div', { class: 'modal-code', text: reminderCmd }),
      el('div', { class: 'row' }, [
        el('button', { class: 'btn btn-sm btn-primary', onClick: () => ctx.copyText(reminderCmd, 'Copied Task Scheduler command') }, [svgIcon('copy', 12), 'Copy Reminder Cmd']),
        el('button', { class: 'btn btn-sm btn-ghost', onClick: () => ctx.copyText('schtasks /delete /tn "SysLens Weekly Update Check" /f', 'Copied remove command') }, ['Remove Cmd']),
      ]),
    ]),
  ]));
}

/* ========================= PLANS, FREE VS PRO & DESKTOP SUITE ========================= */
export function renderPlans(root, ctx) {
  clearEl(root);

  root.appendChild(pageHead(
    'Desktop Suite & Plans',
    'Open-core monetization blueprint: what stays free forever vs optional Pro desktop conveniences.',
    [
      el('a', { class: 'btn btn-primary', href: CREATOR_CONFIG.zipUrl, target: '_blank', rel: 'noopener noreferrer' }, [svgIcon('download', 13), 'Download Open-Source ZIP']),
    ]
  ));

  root.appendChild(moduleBanner(
    './assets/module-desktop.svg',
    'WEB + NATIVE HYBRID MODEL',
    'Free Web Tools. Lightweight Desktop Power.',
    'Inspired by Raycast, Process Lasso, and UniGetUI: keep the core web tool & open-source runner completely free forever with zero ads or spyware, while funding signed builds and automation through optional Pro tiers.',
    [
      el('a', { class: 'btn btn-sm btn-primary', href: CREATOR_CONFIG.repoUrl, target: '_blank', rel: 'noopener noreferrer' }, ['Star on GitHub']),
      el('button', { class: 'btn btn-sm btn-ghost', onClick: () => ctx.openSupportModal('support') }, ['Support Creator']),
    ]
  ));

  const tiers = [
    {
      name: 'Free & Open-Source',
      price: '$0',
      period: 'forever',
      tag: 'Available Now',
      items: [
        'Full web telemetry, 3D Core & Bento deck',
        'Real browser folder treemap (showDirectoryPicker)',
        '240+ WinUtil & curated app script bundler',
        '45+ Registry, Power, Security & Debloat scripts',
        'PC Compatibility, AI API Directory & Win vs Mac',
        'Forkable open-source local runner (Win & Mac)',
      ],
    },
    {
      name: 'SysLens Pro',
      price: '$19',
      period: 'one-time lifetime license',
      tag: 'Best Value · Early Access',
      featured: true,
      items: [
        'Pay once, own forever — zero forced subscription',
        'Code-signed standalone .EXE (no SmartScreen friction)',
        'Automated System Restore Points & rollback history',
        'Game Session auto-profiler (restores after exit)',
        'Scheduled winget & driver reminder digests',
        'J.A.R.V.I.S. AI multi-PC profile cloud sync',
        'Priority gaming & AI workstation preset packs',
      ],
    },
    {
      name: 'Studio / Repair Shop (Planned)',
      price: '$79',
      period: 'per year',
      tag: 'Commercial',
      items: [
        'Portable USB technician toolkit license',
        'Custom white-label app installer bundles',
        'Exportable client PC audit reports (JSON / PDF)',
        'Multi-machine deployment checklists',
        'Priority feature requests & issue support',
        'Commercial client servicing rights',
      ],
    },
  ];

  root.appendChild(el('div', { class: 'grid-3' }, tiers.map((tier) =>
    el('article', { class: `card plan-card${tier.featured ? ' plan-featured' : ''}` }, [
      el('div', { class: 'spread' }, [
        el('strong', { text: tier.name }),
        el('span', { class: `badge ${tier.featured ? 'badge-safe' : 'badge-info'}`, text: tier.tag }),
      ]),
      el('div', { class: 'plan-price-row' }, [
        el('span', { class: 'plan-price num', text: tier.price }),
        el('span', { class: 'text-sm muted', text: tier.period }),
      ]),
      el('ul', { class: 'plan-list' }, tier.items.map((it) => el('li', { text: it }))),
      tier.price === '$0'
        ? el('a', { class: 'btn btn-sm btn-primary full-w', href: CREATOR_CONFIG.zipUrl, target: '_blank', rel: 'noopener noreferrer' }, ['Use Free Now'])
        : tier.featured
          ? el('button', { class: 'btn btn-sm btn-primary full-w', onClick: () => ctx.openSupportModal('suggest') }, ['Reserve $19 Pro Early Access'])
          : el('button', { class: 'btn btn-sm btn-ghost full-w', onClick: () => ctx.openSupportModal('suggest') }, ['Request Studio License']),
    ])
  )));

  const matrix = [
    ['Real Browser Telemetry & 3D Core', 'Included', 'Included', 'Included'],
    ['Storage Treemap (Folder Picker)', 'Included', 'Included + Fast C:\\ EXE', 'Included + Fleet'],
    ['45+ Tweaks, Power & Security Scripts', 'Included', 'Auto-apply + Rollback', 'White-label'],
    ['240+ App Bundler', '.ps1 / .sh scripts', 'Signed .EXE bundler', 'Custom brand pack'],
    ['J.A.R.V.I.S. AI Assistant', 'Local + BYOK Free Key', 'Multi-PC Sync', 'Client Audit Exports'],
    ['Updates & Commercial Use', 'Personal / Open-Source', 'Lifetime Updates', 'Commercial Kit'],
  ];
  root.appendChild(el('div', { class: 'card' }, [
    el('div', { class: 'card-head' }, [el('h3', { class: 'card-title', text: 'Plan Comparison — Transparent Open-Core Model' })]),
    el('div', { class: 'table-wrap' }, [
      el('table', { class: 'data-table' }, [
        el('thead', {}, el('tr', {}, [
          el('th', { text: 'Capability' }),
          el('th', { text: 'Free ($0)' }),
          el('th', { text: 'Pro ($19 Once)' }),
          el('th', { text: 'Studio ($79/yr)' }),
        ])),
        el('tbody', {}, matrix.map((row) => el('tr', {}, row.map((cell, i) =>
          el('td', { class: i === 2 ? 'cell-primary' : (i === 0 ? 'cell-primary' : 'muted'), text: cell })
        )))),
      ]),
    ]),
    el('div', { class: 'perm-note' }, [
      el('strong', { style: { color: 'var(--text-primary)' }, text: 'Creator payment note: ' }),
      'Checkout is intentionally not wired to any placeholder payment link yet. To accept live $19 Pro orders cleanly, attach Gumroad, Lemon Squeezy, Stripe, Razorpay, or UPI inside CREATOR_CONFIG (public/js/data.js).',
    ]),
  ]));

  root.appendChild(el('div', { class: 'card stack' }, [
    el('h3', { class: 'card-title', text: 'How SysLens Earns Cleanly (No Ads, No Bundled Bloat)' }),
    el('div', { class: 'kv-list' }, [
      el('span', { class: 'kv-k', text: '1. Open-Core' }),
      el('span', { class: 'kv-v', text: 'Web app & core scripts stay free to build trust and GitHub stars (like WinUtil & UniGetUI).' }),
      el('span', { class: 'kv-k', text: '2. One-Time Pro' }),
      el('span', { class: 'kv-v', text: 'Signed .EXE + automation sold once — gamers hate forced subscriptions (like Process Lasso).' }),
      el('span', { class: 'kv-k', text: '3. Commercial Kit' }),
      el('span', { class: 'kv-v', text: 'Repair shops & PC builders pay yearly for USB kits and branded multi-app packs.' }),
      el('span', { class: 'kv-k', text: '4. Creator Support' }),
      el('span', { class: 'kv-v', text: 'Direct voluntary support (GitHub Sponsors, Ko-fi, Buy Me a Coffee, UPI) via CREATOR_CONFIG.' }),
    ]),
  ]));
}
