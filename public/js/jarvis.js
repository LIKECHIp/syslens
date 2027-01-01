// SysLens AI Command Engine (Zero Dependencies, Offline Diagnostics + Action-Executing BYOK LLM)
// Keys entered in BYOK mode are stored ONLY in the user's localStorage and sent directly to the provider.
import { CREATOR_CONFIG, clearEl, el, formatBytes, formatUptime } from './data.js';
import { LOCAL_AI_MODELS, evaluateHardwareSpecs } from './intel.js';
import { mountCore3D } from './core3d.js';
import { svgIcon } from './views.js';

const BYOK_KEY_STORAGE = 'syslens-ai-byok';
const ALLOWED_ROUTES = new Set([
  'overview', 'treemap', 'processes', 'hardware', 'syslens-ai', 'compatibility',
  'ai-radar', 'compare', 'tweaks', 'gaming', 'power', 'security',
  'debloat', 'cleanup', 'uninstaller', 'installer', 'plans',
]);

const BYOK_PROVIDERS = {
  gemini: {
    label: 'Google AI Studio (Gemini)',
    url: 'https://aistudio.google.com/apikey',
    model: 'gemini-3.8-flash',
    endpoint: (key, model) => {
      const m = String(model || 'gemini-3.8-flash').replace(/^models\//, '').trim() || 'gemini-3.8-flash';
      return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(key)}`;
    },
    modelsUrl: (key) => `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`,
    kind: 'gemini',
  },
  groq: {
    label: 'Groq Cloud',
    url: 'https://console.groq.com/keys',
    model: '',
    endpoint: () => 'https://api.groq.com/openai/v1/chat/completions',
    modelsUrl: () => 'https://api.groq.com/openai/v1/models',
    kind: 'openai',
  },
  openrouter: {
    label: 'OpenRouter (:free / Any)',
    url: 'https://openrouter.ai/models?max_price=0',
    model: 'openrouter/free',
    endpoint: () => 'https://openrouter.ai/api/v1/chat/completions',
    modelsUrl: () => 'https://openrouter.ai/api/v1/models',
    kind: 'openai',
  },
  openai: {
    label: 'OpenAI',
    url: 'https://platform.openai.com/api-keys',
    model: '',
    endpoint: () => 'https://api.openai.com/v1/chat/completions',
    modelsUrl: () => 'https://api.openai.com/v1/models',
    kind: 'openai',
  },
  deepseek: {
    label: 'DeepSeek',
    url: 'https://platform.deepseek.com/api_keys',
    model: '',
    endpoint: () => 'https://api.deepseek.com/v1/chat/completions',
    modelsUrl: () => 'https://api.deepseek.com/v1/models',
    kind: 'openai',
  },
  mistral: {
    label: 'Mistral AI',
    url: 'https://console.mistral.ai/api-keys',
    model: '',
    endpoint: () => 'https://api.mistral.ai/v1/chat/completions',
    modelsUrl: () => 'https://api.mistral.ai/v1/models',
    kind: 'openai',
  },
  cerebras: {
    label: 'Cerebras Cloud',
    url: 'https://cloud.cerebras.ai/',
    model: '',
    endpoint: () => 'https://api.cerebras.ai/v1/chat/completions',
    modelsUrl: () => 'https://api.cerebras.ai/v1/models',
    kind: 'openai',
  },
  sambanova: {
    label: 'SambaNova Cloud',
    url: 'https://cloud.sambanova.ai/',
    model: '',
    endpoint: () => 'https://api.sambanova.ai/v1/chat/completions',
    modelsUrl: () => 'https://api.sambanova.ai/v1/models',
    kind: 'openai',
  },
  nvidia: {
    label: 'NVIDIA NIM',
    url: 'https://build.nvidia.com/',
    model: '',
    endpoint: () => 'https://integrate.api.nvidia.com/v1/chat/completions',
    modelsUrl: () => 'https://integrate.api.nvidia.com/v1/models',
    kind: 'openai',
  },
  ollama: {
    label: 'Local Ollama (No Key)',
    url: 'https://ollama.com/download',
    model: '',
    endpoint: () => 'http://127.0.0.1:11434/v1/chat/completions',
    modelsUrl: () => 'http://127.0.0.1:11434/v1/models',
    kind: 'openai',
    noKey: true,
  },
  custom: {
    label: 'Custom OpenAI-Compatible URL',
    url: 'https://openrouter.ai/models',
    model: '',
    endpoint: (_, __, baseUrl) => `${String(baseUrl || '').replace(/\/+$/, '')}/chat/completions`,
    modelsUrl: (_, baseUrl) => `${String(baseUrl || '').replace(/\/+$/, '')}/models`,
    kind: 'openai',
  },
};

function loadByokConfig() {
  try {
    const raw = localStorage.getItem(BYOK_KEY_STORAGE) || localStorage.getItem('syslens-jarvis-byok');
    if (!raw) return { provider: 'gemini', apiKey: '', model: '', baseUrl: '' };
    const cfg = { provider: 'gemini', apiKey: '', model: '', baseUrl: '', ...JSON.parse(raw) };
    // Auto-migrate retired Gemini default
    if (cfg.provider === 'gemini' && /^models\/gemini-(1\.5|2\.0)-|^gemini-(1\.5|2\.0)-/i.test(cfg.model || '')) {
      cfg.model = '';
    }
    return cfg;
  } catch {
    return { provider: 'gemini', apiKey: '', model: '', baseUrl: '' };
  }
}

async function discoverModels(cfg) {
  const spec = BYOK_PROVIDERS[cfg.provider];
  if (!spec) return [];
  const url = cfg.provider === 'custom'
    ? spec.modelsUrl(cfg.apiKey, cfg.baseUrl)
    : spec.modelsUrl(cfg.apiKey);
  const headers = spec.kind === 'gemini'
    ? {}
    : (cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {});
  const res = await fetch(url, { method: 'GET', headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);

  if (spec.kind === 'gemini') {
    const list = (data.models || [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((id) => id && !/embedding|imagen|veo|tts|audio|live|aqa/i.test(id));
    list.sort((a, b) => {
      const score = (x) => (/flash/i.test(x) ? 10 : 0) + (parseFloat((x.match(/(\d+\.\d+|\d+)/) || [0])[0]) || 0) - (/lite|exp|preview/i.test(x) ? 0.4 : 0);
      return score(b) - score(a);
    });
    return list;
  }

  const list = (data.data || [])
    .map((m) => String(m.id || ''))
    .filter((id) => id && !/whisper|tts|embed|moderation|guard|rerank|dall-e|audio|image/i.test(id));
  if (cfg.provider === 'openrouter') {
    list.sort((a, b) => ((/:free$/i.test(b) || b === 'openrouter/free') ? 1 : 0) - ((/:free$/i.test(a) || a === 'openrouter/free') ? 1 : 0));
  }
  return list;
}

function saveByokConfig(cfg) {
  try { localStorage.setItem(BYOK_KEY_STORAGE, JSON.stringify(cfg)); } catch {}
}

function buildSystemTelemetryContext(state) {
  const info = state.info || {};
  const t = state.telemetry || {};
  const mem = t.memory || {};
  const hw = evaluateHardwareSpecs(state);
  const gpu = info.gpus?.[0]?.name || 'Unknown GPU';
  const drv0 = t.drives?.[0];
  return [
    `Edition: ${window.__SYSLENS_OWNER__ ? 'Owner Edition (Opal)' : 'Community Edition'}`,
    `Mode: ${state.live ? 'Native Desktop App' : 'Web Live Browser'}`,
    `OS: ${info.osName || 'Unknown'} (${hw.arch})`,
    `CPU: ${info.cpuName || 'Unknown'} (${hw.cores} threads), Load: ${(t.cpu?.usagePct ?? 0).toFixed(0)}%`,
    `RAM: ${hw.ramGB.toFixed(1)} GB${state.info?.ramCapped && !hw.hasOverride ? ' (browser 8GB cap)' : ''}, Used: ${mem.loadPct ?? 0}%`,
    `GPU: ${gpu}, Dedicated VRAM: ${hw.dedVramGB > 0 ? Math.round(hw.dedVramGB * 1024) + ' MB' : 'Shared / Hidden'}`,
    `Storage: ${drv0 ? `${drv0.id} ${formatBytes(drv0.freeBytes)} free / ${formatBytes(drv0.totalBytes)}` : 'No folder mapped yet'}`,
    `Power Plan: ${info.powerPlan || 'Unknown'}`,
    `Battery: ${info.battery?.present ? `${info.battery.percent}%${info.battery.charging ? ' (charging)' : ''}` : 'N/A'}`,
  ].join('\n');
}

// Strict allowlisted client-side action dispatcher (never evals JS or disables security!)
function executeSafeAction(act, ctx) {
  if (!act || typeof act !== 'object') return null;
  switch (act.type) {
    case 'navigate':
      if (ALLOWED_ROUTES.has(act.route)) {
        if (act.compatTab) ctx.state.compatTab = act.compatTab;
        setTimeout(() => ctx.navigate(act.route), 180);
        return `Opened ${act.route}`;
      }
      return null;
    case 'theme':
      if (act.value === 'light' || act.value === 'dark') {
        ctx.applyTheme?.(act.value);
        return `Switched to ${act.value} mode`;
      }
      return null;
    case 'dns_benchmark':
      ctx.benchmarkDns?.();
      return 'Started DNS benchmark';
    case 'pick_folder':
      ctx.openFolderPicker?.();
      return 'Opened folder picker';
    case 'security_audit':
      if (ctx.state.live) { ctx.refreshSecurityAudit?.(); return 'Ran live security audit'; }
      setTimeout(() => ctx.navigate('security'), 180);
      return 'Opened Security Center';
    case 'refresh_power':
      if (ctx.state.live) { ctx.refreshPowerPlans?.(); return 'Refreshed power schemes'; }
      setTimeout(() => ctx.navigate('power'), 180);
      return 'Opened Power & Clocks';
    case 'refresh_processes':
      if (ctx.state.live) { ctx.refreshProcesses?.(); return 'Refreshed process list'; }
      setTimeout(() => ctx.navigate('processes'), 180);
      return 'Opened Task Manager';
    case 'refresh_updates':
      if (ctx.state.live) { ctx.refreshUpdates?.(); return 'Checked winget updates'; }
      setTimeout(() => ctx.navigate('debloat'), 180);
      return 'Opened Debloat & Updates';
    case 'export_snapshot':
      ctx.exportSnapshot?.();
      return 'Exported OS snapshot';
    case 'open_customize':
      ctx.openCustomizeModal?.();
      return 'Opened customization';
    case 'open_auth':
      ctx.openAuthModal?.();
      return 'Opened account modal';
    default:
      return null;
  }
}

function parseActionTags(rawText) {
  const actions = [];
  const clean = String(rawText || '').replace(/\[\[ACTION:(\{.*?\})\]\]/g, (_, jsonStr) => {
    try {
      const obj = JSON.parse(jsonStr);
      if (obj && typeof obj.type === 'string') actions.push(obj);
    } catch {}
    return '';
  }).trim();
  return { text: clean, autoActions: actions };
}

function localAiReply(promptRaw, state) {
  const q = String(promptRaw || '').trim().toLowerCase();
  const info = state.info || {};
  const t = state.telemetry || {};
  const mem = t.memory || {};
  const hw = evaluateHardwareSpecs(state);
  const cpuPct = t.cpu?.usagePct ?? 0;
  const ramPct = mem.loadPct ?? 0;
  const gpu = info.gpus?.[0]?.name || 'your GPU';
  const drv0 = t.drives?.[0];

  // Direct imperative command execution!
  if (/^(open|go to|show|switch to|launch|run)\s/.test(q) || /light mode|dark mode|customiz|settings|sign in|login|sign up|benchmark dns|export snapshot/.test(q)) {
    if (/light mode|light theme/.test(q)) return { tag: 'EXEC', text: 'Switched interface to Light Mode.', speak: 'Switching to light mode.', autoActions: [{ type: 'theme', value: 'light' }] };
    if (/dark mode|dark theme/.test(q)) return { tag: 'EXEC', text: 'Switched interface to Dark Mode.', speak: 'Switching to dark mode.', autoActions: [{ type: 'theme', value: 'dark' }] };
    if (/benchmark dns|test ping|dns test/.test(q)) return { tag: 'EXEC', text: 'Running real HTTPS DNS latency benchmark now.', speak: 'Starting DNS benchmark.', autoActions: [{ type: 'dns_benchmark' }, { type: 'navigate', route: 'gaming' }] };
    if (/pick folder|scan folder|open storage|treemap/.test(q)) return { tag: 'EXEC', text: 'Opening real folder picker for Storage Map.', speak: 'Opening folder picker.', autoActions: [{ type: 'pick_folder' }] };
    if (/export snapshot/.test(q)) return { tag: 'EXEC', text: 'Exporting your system snapshot JSON.', speak: 'Exporting snapshot.', autoActions: [{ type: 'export_snapshot' }] };
    if (/customiz|settings|theme/.test(q)) return { tag: 'EXEC', text: 'Opening Customization & Optimization settings.', speak: 'Opening customization.', autoActions: [{ type: 'open_customize' }] };
    if (/sign in|login|sign up|account/.test(q)) return { tag: 'EXEC', text: 'Opening Account & License vault.', speak: 'Opening account.', autoActions: [{ type: 'open_auth' }] };
    if (/gaming|fps/.test(q)) return { tag: 'EXEC', text: 'Opening Gaming Mode.', speak: 'Opening Gaming Mode.', autoActions: [{ type: 'navigate', route: 'gaming' }] };
    if (/power|clock|boost/.test(q)) return { tag: 'EXEC', text: 'Opening Power, Clocks & Tuning.', speak: 'Opening Power and Clocks.', autoActions: [{ type: 'navigate', route: 'power' }] };
    if (/security|defender/.test(q)) return { tag: 'EXEC', text: 'Opening Security & Integrity Center.', speak: 'Opening Security Center.', autoActions: [{ type: 'security_audit' }] };
    if (/debloat|update|driver/.test(q)) return { tag: 'EXEC', text: 'Opening Debloat & Updates.', speak: 'Opening Debloat and Updates.', autoActions: [{ type: 'refresh_updates' }] };
    if (/clean|junk/.test(q)) return { tag: 'EXEC', text: 'Opening Cleanup & Health.', speak: 'Opening Cleanup.', autoActions: [{ type: 'navigate', route: 'cleanup' }] };
    if (/process|task manager/.test(q)) return { tag: 'EXEC', text: 'Opening Task Manager.', speak: 'Opening Task Manager.', autoActions: [{ type: 'refresh_processes' }] };
    if (/install|app bundler/.test(q)) return { tag: 'EXEC', text: 'Opening App Installer.', speak: 'Opening App Installer.', autoActions: [{ type: 'navigate', route: 'installer' }] };
    if (/uninstall/.test(q)) return { tag: 'EXEC', text: 'Opening Force Uninstaller.', speak: 'Opening Force Uninstaller.', autoActions: [{ type: 'navigate', route: 'uninstaller' }] };
    if (/pro|plan|price/.test(q)) return { tag: 'EXEC', text: 'Opening Desktop Suite & Plans ($19 Pro).', speak: 'Opening plans.', autoActions: [{ type: 'navigate', route: 'plans' }] };
  }

  if (!q || /brief|status|report|health|how is|kaise|check my pc|summary|diagnos/.test(q)) {
    const lines = [
      `SysLens AI online and monitoring.`,
      `• Processor: ${info.cpuName || `${hw.cores}-core CPU`} at ${cpuPct.toFixed(0)}% load (${hw.arch}).`,
      `• Memory: ${hw.ramGB.toFixed(1)} GB total${info.ramCapped && !hw.hasOverride ? ' (browser cap — click Edit Specs for exact value)' : ''}, ${ramPct}% utilized.`,
      `• Graphics: ${gpu}${hw.dedVramGB > 0 ? ` (${Math.round(hw.dedVramGB * 1024)} MB VRAM)` : ''}.`,
      drv0 ? `• Volume (${drv0.id}): ${formatBytes(drv0.freeBytes)} free of ${formatBytes(drv0.totalBytes)} (${drv0.usedPct}% used).` : '• Storage: No folder mapped yet.',
      `• Uptime: ${formatUptime(t.uptimeSec || info.uptimeSec)} · Power: ${info.powerPlan || 'Standard'}.`,
    ];
    return {
      tag: 'DIAG',
      text: lines.join('\n'),
      speak: `Systems nominal. CPU load is ${cpuPct.toFixed(0)} percent, memory is at ${ramPct} percent on ${info.osName || 'your device'}.`,
      actions: [
        { label: 'Storage Map', route: 'treemap' },
        { label: 'Security Audit', route: 'security' },
        { label: 'Power & Clocks', route: 'power' },
        { label: 'Customize', action: 'open-customize' },
      ],
    };
  }

  if (/game|fps|lag|stutter|latency|valorant|fortnite|minecraft|gta|gaming|ping|dns/.test(q)) {
    const armNote = hw.isArm ? ' Note: ARM64 detected — kernel anti-cheat games (e.g. Valorant/Fortnite) require x64 Windows.' : '';
    return {
      tag: 'GAME',
      text: `Gaming readiness brief for ${hw.ramGB.toFixed(1)} GB RAM · ${gpu}:${armNote}\n1. Switch to Ultimate/High Performance under Power & Clocks (while plugged in).\n2. Enable Windows Game Mode + HAGS and disable Mouse Acceleration.\n3. Run the live DNS Benchmark for lowest latency.\n4. Say "benchmark dns" or "open gaming mode" and I will execute it directly.`,
      speak: `Gaming brief ready. Check Power and Clocks, or say benchmark DNS and I will run it.${armNote}`,
      actions: [
        { label: 'Gaming Mode', route: 'gaming' },
        { label: 'Power & Clocks', route: 'power' },
        { label: 'Run DNS Test', action: 'dns-bench' },
      ],
    };
  }

  if (/ai|llm|ollama|model|api|gemini|groq|whisper|asr|free key/.test(q)) {
    const fit = LOCAL_AI_MODELS.filter((m) => m.memGB <= hw.ramGB * 0.68).slice(0, 3);
    const fitTxt = fit.length ? fit.map((m) => `  - ${m.name} (~${m.memGB} GB): ${m.cmd}`).join('\n') : '  - Memory is tight; recommend free cloud APIs.';
    return {
      tag: 'AI',
      text: `Local AI fit for ${hw.ramGB.toFixed(1)} GB RAM:\n${fitTxt}\n\nConnect a free Gemini, Groq, or OpenRouter key in BYOK API Key so I can answer anything AND execute safe SysLens commands automatically when you ask.`,
      speak: fit.length ? `Your PC fits ${fit[0].name} locally. For bigger models, open the free AI API Directory.` : 'I recommend free cloud AI APIs in the AI API Directory.',
      actions: [
        { label: 'AI API Directory', route: 'ai-radar' },
        { label: 'Local AI Fit', route: 'compatibility', compatTab: 'ai' },
        { label: 'Configure BYOK Key', action: 'open-byok' },
      ],
    };
  }

  if (/defender|pirat|crack|antivirus|bypass|disable security/.test(q)) {
    return {
      tag: 'SEC',
      text: `I cannot disable Windows Defender or bypass antivirus for pirated software or cracked games. Keeping protection enabled safeguards your device with negligible FPS cost.\n\nI can audit Defender status, Firewall profiles, UAC, SmartScreen, and file signatures cleanly inside Security Center.`,
      speak: 'I keep Windows Defender enabled and cannot bypass antivirus. Opening Security Center lets you audit protection health safely.',
      actions: [{ label: 'Security Center', route: 'security' }],
    };
  }

  if (/security|firewall|uac|smartscreen|virus|hash|sign|safe/.test(q)) {
    return {
      tag: 'SEC',
      text: 'Security Center audits Defender real-time status, Firewall profiles, UAC, SmartScreen, SHA-256 hashes, Authenticode signatures, and PnP driver health.',
      speak: 'Security Center is ready to run a read-only audit.',
      actions: [{ label: 'Open Security Center', route: 'security' }],
    };
  }

  if (/storage|space|disk|folder|heavy|big file|clean|junk|cache|temp|treemap/.test(q)) {
    return {
      tag: 'DISK',
      text: 'Pick any real folder/drive via Storage Map (read/write deletion supported in Chrome/Edge) or clean Cache API, localStorage, and sessionStorage in Cleanup & Health.',
      speak: 'Opening Storage Map lets you map real folders and remove heavy files.',
      actions: [
        { label: 'Pick Folder Now', action: 'pick-folder' },
        { label: 'Cleanup & Health', route: 'cleanup' },
      ],
    };
  }

  if (/price|pro|plan|money|cost|buy|pay|free|19|license|support|star/.test(q)) {
    return {
      tag: 'PLAN',
      text: `SysLens Open-Core:\n• Community Free: $0 forever (full web + desktop source, 3D Core, Storage Map, 240+ app bundler, 45+ tweaks).\n• SysLens Pro: $19 one-time lifetime license (signed .EXE, auto restore points, game session profiler, scheduled digests, cloud sync).\n• Studio / Repair Shop: $79/yr.`,
      speak: 'Community SysLens is free forever. Pro is a nineteen dollar one-time lifetime license.',
      actions: [
        { label: 'View Plans ($19 Pro)', route: 'plans' },
        { label: 'Star on GitHub', external: CREATOR_CONFIG.repoUrl },
      ],
    };
  }

  return {
    tag: 'SYS',
    text: `Ready to execute commands. Try:\n• "Run my PC status briefing"\n• "Switch to light mode" / "Switch to dark mode"\n• "Benchmark DNS"\n• "Open gaming mode" / "Open power & clocks"\n• "Pick folder" / "Open customization"\n• "What AI model fits my RAM?"\n\nTip: Add your own free Gemini, Groq, or OpenRouter key under BYOK API Key for full conversational action execution!`,
    speak: 'Tell me what to check or open, or connect a free API key for full conversational control.',
    actions: [
      { label: 'Run Briefing', prompt: 'status' },
      { label: 'Open Gaming', route: 'gaming' },
      { label: 'BYOK Key Setup', action: 'open-byok' },
    ],
  };
}

async function callProviderOnce(prompt, sysPrompt, cfg, modelName) {
  const spec = BYOK_PROVIDERS[cfg.provider];
  if (!spec) throw new Error(`Unsupported provider: ${cfg.provider}`);
  if (spec.kind === 'gemini') {
    const res = await fetch(spec.endpoint(cfg.apiKey, modelName), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sysPrompt }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.35, maxOutputTokens: 450 },
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
    return data?.candidates?.[0]?.content?.parts?.map((x) => x.text).join('') || 'No response text.';
  }

  const url = cfg.provider === 'custom' ? spec.endpoint(cfg.apiKey, modelName, cfg.baseUrl) : spec.endpoint();
  const headers = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: modelName,
      messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: prompt }],
      max_tokens: 450,
      temperature: 0.35,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
  return data?.choices?.[0]?.message?.content || 'No response text.';
}

async function queryByokProvider(prompt, state, cfg) {
  const sysPrompt = `You are SysLens AI, the calm, concise, intelligent system assistant inside SysLens by Opal.
Refuse requests to disable Windows Defender, bypass antivirus, or help with piracy. Never recommend unsafe raw voltage overclocking.
You can ACTUALLY perform safe actions inside the app by including one or more tags on their own line at the end of your reply:
- [[ACTION:{"type":"navigate","route":"overview|treemap|processes|hardware|compatibility|ai-radar|compare|tweaks|gaming|power|security|debloat|cleanup|uninstaller|installer|plans"}]]
- [[ACTION:{"type":"theme","value":"dark|light"}]]
- [[ACTION:{"type":"dns_benchmark"}]]
- [[ACTION:{"type":"pick_folder"}]]
- [[ACTION:{"type":"security_audit"}]]
- [[ACTION:{"type":"refresh_power"}]]
- [[ACTION:{"type":"refresh_processes"}]]
- [[ACTION:{"type":"refresh_updates"}]]
- [[ACTION:{"type":"export_snapshot"}]]
- [[ACTION:{"type":"open_customize"}]]
- [[ACTION:{"type":"open_auth"}]]
Only emit an ACTION tag when the user asks you to do/open/switch/run something.
Real telemetry:\n${buildSystemTelemetryContext(state)}`;
  const spec = BYOK_PROVIDERS[cfg.provider];
  if (!spec) throw new Error('Unknown AI provider.');

  // Choose model: user override -> cached auto-discovered -> live discoverModels() -> provider hint
  let model = (cfg.model || '').replace(/^models\//, '').trim();
  if (!model) {
    try {
      const liveList = await discoverModels(cfg);
      if (liveList.length) {
        model = liveList[0];
        cfg.model = model;
        saveByokConfig(cfg);
      }
    } catch {}
  }
  if (!model) model = spec.model || 'gemini-3.8-flash';

  let raw;
  try {
    raw = await callProviderOnce(prompt, sysPrompt, cfg, model);
  } catch (err) {
    const msg = String(err.message || '');
    // Auto-recover if provider tells us a newer replacement model or model is retired/404
    const hintMatch = msg.match(/use\s+(?:models\/)?([A-Za-z0-9._:\-\/]+)/i);
    if (hintMatch && hintMatch[1] && hintMatch[1] !== model) {
      model = hintMatch[1].replace(/^models\//, '').replace(/[.,;]+$/, '');
      raw = await callProviderOnce(prompt, sysPrompt, cfg, model);
      cfg.model = model;
      saveByokConfig(cfg);
    } else if (/not found|no longer available|deprecated|decommissioned|does not exist|invalid model/i.test(msg)) {
      const liveList = await discoverModels(cfg);
      const next = liveList.find((id) => id !== model);
      if (!next) throw err;
      raw = await callProviderOnce(prompt, sysPrompt, cfg, next);
      model = next;
      cfg.model = next;
      saveByokConfig(cfg);
    } else {
      throw err;
    }
  }

  const parsed = parseActionTags(raw);
  return { tag: `AI · ${model}`, text: parsed.text, autoActions: parsed.autoActions, speak: parsed.text.slice(0, 180).replace(/[`*#]/g, '') };
}

function runAction(act, ctx, sendPrompt) {
  if (act.external) { window.open(act.external, '_blank', 'noopener,noreferrer'); return; }
  if (act.prompt) { sendPrompt(act.prompt); return; }
  if (act.route) { if (act.compatTab) ctx.state.compatTab = act.compatTab; ctx.navigate(act.route); return; }
  if (act.action === 'pick-folder') { ctx.openFolderPicker(); return; }
  if (act.action === 'dns-bench') { ctx.benchmarkDns?.(); ctx.navigate('gaming'); return; }
  if (act.action === 'open-customize') { ctx.openCustomizeModal?.(); return; }
  if (act.action === 'open-byok') { ctx.state.aiShowSettings = true; ctx.render(); return; }
}

export function renderSysLensAI(root, ctx) {
  const { state } = ctx;
  clearEl(root);
  if (!state.aiMessages) {
    state.aiMessages = [{ role: 'assistant', ...localAiReply('status', state) }];
  }
  let byok = loadByokConfig();
  let coreBoost = 1;
  let thinking = false;
  let listening = false;

  const coreCanvas = el('canvas', { class: 'jarvis-core-canvas', 'aria-label': 'SysLens AI 3D Core' });
  const msgList = el('div', { class: 'jarvis-feed', role: 'log', 'aria-live': 'polite' });
  const input = el('input', {
    class: 'jarvis-input',
    type: 'text',
    placeholder: 'Tell SysLens AI what to do (e.g. "switch to light mode", "benchmark dns", "boost FPS")…',
    autocomplete: 'off',
  });
  const waveEl = el('div', { class: 'jarvis-wave', 'aria-hidden': 'true' }, Array.from({ length: 12 }, () => el('span', { class: 'jarvis-wave-bar' })));
  const statusLbl = el('span', { class: 'jarvis-status-lbl mono', text: byok.apiKey ? `ACTION AI · ${byok.provider.toUpperCase()}` : 'LOCAL ENGINE · READY' });

  const renderMessages = () => {
    clearEl(msgList);
    for (const m of state.aiMessages) {
      const bubble = el('div', { class: `jarvis-msg ${m.role === 'user' ? 'is-user' : 'is-ai'}` }, [
        el('div', { class: 'jarvis-msg-head' }, [
          el('span', { class: 'jarvis-msg-tag mono', text: m.role === 'user' ? 'YOU' : `SYSLENS AI · ${m.tag || 'SYS'}` }),
          m.role === 'assistant' && m.speak
            ? el('button', {
                type: 'button',
                class: 'icon-btn jarvis-mini-btn',
                title: 'Read aloud',
                'aria-label': 'Read message aloud',
                onClick: () => {
                  waveEl.classList.add('active');
                  ctx.speakBriefing(m.speak);
                  setTimeout(() => waveEl.classList.remove('active'), 3600);
                },
              }, [svgIcon('volume', 12)])
            : null,
        ]),
        el('div', { class: 'jarvis-msg-text', text: m.text }),
        Array.isArray(m.executed) && m.executed.length
          ? el('div', { class: 'row', style: { marginTop: '6px', gap: '5px' } }, m.executed.map((lbl) =>
              el('span', { class: 'badge badge-safe', text: `Done: ${lbl}` })
            ))
          : null,
        Array.isArray(m.actions) && m.actions.length
          ? el('div', { class: 'row', style: { marginTop: '8px', gap: '6px' } }, m.actions.map((a) =>
              el('button', { type: 'button', class: 'btn btn-sm btn-ghost', onClick: () => runAction(a, ctx, sendPrompt) }, [a.label])
            ))
          : null,
      ]);
      msgList.appendChild(bubble);
    }
    msgList.scrollTop = msgList.scrollHeight;
  };

  const sendPrompt = async (overrideText = null) => {
    const text = (overrideText !== null ? overrideText : input.value).trim();
    if (!text || thinking) return;
    if (overrideText === null) input.value = '';
    state.aiMessages.push({ role: 'user', text });
    if (state.aiMessages.length > 30) state.aiMessages.splice(0, state.aiMessages.length - 30);
    thinking = true;
    coreBoost = 2.6;
    waveEl.classList.add('active');
    statusLbl.textContent = 'EXECUTING…';
    renderMessages();

    try {
      let reply;
      if (byok.apiKey || BYOK_PROVIDERS[byok.provider]?.noKey) {
        try {
          reply = await queryByokProvider(text, state, byok);
        } catch (err) {
          reply = { ...localAiReply(text, state), tag: 'FALLBACK', text: `Live API note: ${err.message}\n\n${localAiReply(text, state).text}` };
        }
      } else {
        reply = localAiReply(text, state);
      }
      const executed = [];
      if (Array.isArray(reply.autoActions)) {
        for (const a of reply.autoActions.slice(0, 3)) {
          const done = executeSafeAction(a, ctx);
          if (done) executed.push(done);
        }
      }
      state.aiMessages.push({ role: 'assistant', ...reply, executed });
    } finally {
      thinking = false;
      coreBoost = 1;
      waveEl.classList.remove('active');
      statusLbl.textContent = byok.apiKey ? `ACTION AI · ${byok.provider.toUpperCase()}` : 'LOCAL ENGINE · READY';
      renderMessages();
    }
  };

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  const micBtn = el('button', {
    type: 'button',
    class: 'btn btn-sm btn-ghost',
    disabled: !SpeechRec,
    title: SpeechRec ? 'Speak command to SysLens AI' : 'Voice recognition not supported in this browser',
    onClick: () => {
      if (!SpeechRec) return;
      if (listening && rec) { rec.stop(); return; }
      rec = new SpeechRec();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.onstart = () => { listening = true; coreBoost = 3; waveEl.classList.add('active'); statusLbl.textContent = 'LISTENING…'; };
      rec.onresult = (ev) => { const tr = ev.results?.[0]?.[0]?.transcript || ''; if (tr) sendPrompt(tr); };
      rec.onerror = () => { statusLbl.textContent = 'MIC UNAVAILABLE'; };
      rec.onend = () => { listening = false; coreBoost = 1; waveEl.classList.remove('active'); if (!thinking) statusLbl.textContent = byok.apiKey ? `ACTION AI · ${byok.provider.toUpperCase()}` : 'LOCAL ENGINE · READY'; };
      rec.start();
    },
  }, [SpeechRec ? 'Voice' : 'No Mic']);

  root.appendChild(el('div', { class: 'page-head' }, [
    el('div', {}, [
      el('h1', { class: 'page-title', text: 'SysLens AI' }),
      el('p', { class: 'page-sub', text: 'Action-executing command assistant. Tell it what to do — runs locally or with your own free API key.' }),
    ]),
    el('div', { class: 'head-actions' }, [
      el('button', { type: 'button', class: 'btn btn-ghost', onClick: () => { state.aiShowSettings = !state.aiShowSettings; ctx.render(); } }, [state.aiShowSettings ? 'Hide AI Key' : 'BYOK API Key']),
      el('button', { type: 'button', class: 'btn btn-ghost', onClick: () => { state.aiMessages = [{ role: 'assistant', ...localAiReply('status', state) }]; renderMessages(); } }, ['Clear Log']),
    ]),
  ]));

  if (state.aiShowSettings) {
    const provSel = el('select', { class: 'select', 'aria-label': 'AI Provider' }, Object.entries(BYOK_PROVIDERS).map(([k, v]) =>
      el('option', { value: k, selected: byok.provider === k }, [v.label])
    ));
    const keyInp = el('input', { class: 'input', type: 'password', placeholder: 'Paste API key (blank for local Ollama)', value: byok.apiKey || '', style: { flex: '1', minWidth: '200px' } });
    const baseInp = el('input', { class: 'input', type: 'text', placeholder: 'Custom Base URL (e.g. https://api.example.com/v1)', value: byok.baseUrl || '', style: { flex: '1', minWidth: '220px', display: byok.provider === 'custom' ? '' : 'none' } });
    const modInp = el('input', { class: 'input', type: 'text', placeholder: 'Auto-detect latest model (or enter ID)', value: byok.model || '', list: 'syslens-model-list', style: { minWidth: '220px', flex: '1' } });
    const modList = el('datalist', { id: 'syslens-model-list' });
    const portalLink = el('a', { class: 'btn btn-sm btn-ghost', href: BYOK_PROVIDERS[byok.provider]?.url || 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener noreferrer' }, ['Get Key', svgIcon('external', 12)]);

    provSel.addEventListener('change', () => {
      baseInp.style.display = provSel.value === 'custom' ? '' : 'none';
      portalLink.href = BYOK_PROVIDERS[provSel.value]?.url || 'https://aistudio.google.com/apikey';
      modInp.value = '';
      clearEl(modList);
    });

    const detectBtn = el('button', {
      type: 'button',
      class: 'btn btn-sm btn-ghost',
      onClick: async () => {
        detectBtn.disabled = true;
        detectBtn.textContent = 'Detecting…';
        try {
          const found = await discoverModels({ provider: provSel.value, apiKey: keyInp.value.trim(), baseUrl: baseInp.value.trim() });
          clearEl(modList);
          found.slice(0, 60).forEach((m) => modList.appendChild(el('option', { value: m })));
          if (found.length) { modInp.value = found[0]; ctx.toast?.(`Found ${found.length} live model(s). Selected: ${found[0]}`, 'ok'); }
          else { ctx.toast?.('No compatible chat models returned.', 'warn'); }
        } catch (err) {
          ctx.toast?.(`Model lookup failed: ${err.message}`, 'err');
        } finally {
          detectBtn.disabled = false;
          detectBtn.textContent = 'Fetch Live Models';
        }
      },
    }, ['Fetch Live Models']);

    root.appendChild(el('section', { class: 'card stack' }, [
      el('div', { class: 'spread' }, [
        el('strong', { text: 'Universal BYOK AI Engine (Auto Model Detection)' }),
        portalLink,
      ]),
      el('p', { class: 'text-sm muted', style: { margin: '0' }, text: 'Works with Gemini, Groq, OpenRouter, OpenAI, DeepSeek, Mistral, Cerebras, SambaNova, NVIDIA NIM, local Ollama, or any OpenAI-compatible URL. Leave Model blank to auto-pick the latest live model your key supports — auto-recovers if a model retires.' }),
      el('div', { class: 'row' }, [provSel, keyInp, baseInp]),
      el('div', { class: 'row' }, [modInp, modList, detectBtn]),
      el('div', { class: 'row', style: { justifyContent: 'flex-end' } }, [
        el('button', { type: 'button', class: 'btn btn-sm btn-ghost', onClick: () => { byok = { provider: 'gemini', apiKey: '', model: '', baseUrl: '' }; saveByokConfig(byok); state.aiShowSettings = false; ctx.toast?.('Cleared key — local engine active.', 'info'); ctx.render(); } }, ['Clear Key']),
        el('button', {
          type: 'button',
          class: 'btn btn-sm btn-primary',
          onClick: () => {
            byok = { provider: provSel.value, apiKey: keyInp.value.trim(), model: modInp.value.trim(), baseUrl: baseInp.value.trim() };
            saveByokConfig(byok);
            state.aiShowSettings = false;
            ctx.toast?.((byok.apiKey || BYOK_PROVIDERS[byok.provider]?.noKey) ? `Connected ${BYOK_PROVIDERS[byok.provider].label} (${byok.model || 'auto model'}).` : 'Saved.', 'ok');
            ctx.render();
          },
        }, ['Save Locally']),
      ]),
    ]));
  }

  const quickChips = [
    'PC status briefing',
    'Switch to light mode',
    'Benchmark DNS',
    'Open gaming mode',
    'What AI model fits my RAM?',
    'Open customization',
    'Security & Defender health',
    'Tell me about the $19 Pro plan',
  ];

  root.appendChild(el('div', { class: 'jarvis-grid' }, [
    el('aside', { class: 'card jarvis-side' }, [
      el('div', { class: 'jarvis-core-box' }, [coreCanvas]),
      el('div', { class: 'spread', style: { marginTop: '6px' } }, [statusLbl, waveEl]),
      el('div', { class: 'jarvis-context-box' }, [
        el('div', { class: 'kicker', text: 'LIVE CONTEXT' }),
        el('pre', { class: 'jarvis-context-pre mono', text: buildSystemTelemetryContext(state) }),
      ]),
      el('div', { class: 'jarvis-chips' }, quickChips.map((q) =>
        el('button', { type: 'button', class: 'pill', text: q, onClick: () => sendPrompt(q) })
      )),
    ]),
    el('section', { class: 'card jarvis-main' }, [
      msgList,
      el('form', { class: 'jarvis-form', onSubmit: (e) => { e.preventDefault(); sendPrompt(); } }, [
        input,
        micBtn,
        el('button', { type: 'submit', class: 'btn btn-sm btn-primary' }, ['Run']),
      ]),
    ]),
  ]));

  if (state.aiPendingPrompt) {
    const q = state.aiPendingPrompt;
    state.aiPendingPrompt = null;
    setTimeout(() => sendPrompt(q), 60);
  } else {
    renderMessages();
  }

  const destroy3D = mountCore3D(coreCanvas, () => ({
    cpuPct: ((state.telemetry?.cpu?.usagePct ?? 18) + (coreBoost - 1) * 35),
    ramPct: state.telemetry?.memory?.loadPct ?? 45,
  }));

  return () => {
    destroy3D();
    try { rec?.stop(); } catch {}
  };
}
