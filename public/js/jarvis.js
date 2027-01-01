// SysLens J.A.R.V.I.S. AI Command Engine (Zero Dependencies, Offline Intelligence + Optional BYOK LLM)
// Keys entered in BYOK mode are stored ONLY in the user's localStorage and sent directly to the provider.
import { CREATOR_CONFIG, clearEl, el, formatBytes, formatUptime } from './data.js';
import { LOCAL_AI_MODELS, evaluateHardwareSpecs } from './intel.js';
import { mountCore3D } from './core3d.js';
import { svgIcon } from './views.js';

const BYOK_KEY_STORAGE = 'syslens-jarvis-byok';

const BYOK_PROVIDERS = {
  gemini: {
    label: 'Google AI Studio (Gemini)',
    url: 'https://aistudio.google.com/apikey',
    model: 'gemini-2.0-flash',
    endpoint: (key) => `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`,
  },
  groq: {
    label: 'Groq Cloud (Llama 3.3 70B)',
    url: 'https://console.groq.com/keys',
    model: 'llama-3.3-70b-versatile',
    endpoint: () => 'https://api.groq.com/openai/v1/chat/completions',
  },
  openrouter: {
    label: 'OpenRouter (:free / Any)',
    url: 'https://openrouter.ai/models?max_price=0',
    model: 'openrouter/free',
    endpoint: () => 'https://openrouter.ai/api/v1/chat/completions',
  },
};

function loadByokConfig() {
  try {
    const raw = localStorage.getItem(BYOK_KEY_STORAGE);
    if (!raw) return { provider: 'gemini', apiKey: '', model: '' };
    return { provider: 'gemini', apiKey: '', model: '', ...JSON.parse(raw) };
  } catch {
    return { provider: 'gemini', apiKey: '', model: '' };
  }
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
    `Mode: ${state.live ? 'Native Local Desktop' : 'Web Live Browser'}`,
    `OS: ${info.osName || 'Unknown'} (${hw.arch})`,
    `CPU: ${info.cpuName || 'Unknown'} (${hw.cores} threads), Load: ${(t.cpu?.usagePct ?? 0).toFixed(0)}%`,
    `RAM: ${hw.ramGB.toFixed(1)} GB${state.info?.ramCapped && !hw.hasOverride ? ' (browser 8GB cap)' : ''}, Used: ${mem.loadPct ?? 0}%`,
    `GPU: ${gpu}, Dedicated VRAM: ${hw.dedVramGB > 0 ? Math.round(hw.dedVramGB * 1024) + ' MB' : 'Shared / Hidden'}`,
    `Storage: ${drv0 ? `${drv0.id} ${formatBytes(drv0.freeBytes)} free / ${formatBytes(drv0.totalBytes)}` : 'No folder mapped yet'}`,
    `Power Plan: ${info.powerPlan || 'Unknown'}`,
    `Battery: ${info.battery?.present ? `${info.battery.percent}%${info.battery.charging ? ' (charging)' : ''}` : 'N/A'}`,
  ].join('\n');
}

function localJarvisReply(promptRaw, state) {
  const q = String(promptRaw || '').trim().toLowerCase();
  const info = state.info || {};
  const t = state.telemetry || {};
  const mem = t.memory || {};
  const hw = evaluateHardwareSpecs(state);
  const cpuPct = t.cpu?.usagePct ?? 0;
  const ramPct = mem.loadPct ?? 0;
  const gpu = info.gpus?.[0]?.name || 'your GPU';
  const drv0 = t.drives?.[0];

  if (!q || /brief|status|report|health|how is|kaise|check my pc|summary|diagnos/.test(q)) {
    const lines = [
      `Online and monitoring, ${CREATOR_CONFIG.creatorName ? 'operator' : 'user'}.`,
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
      ],
    };
  }

  if (/game|fps|lag|stutter|latency|valorant|fortnite|minecraft|gta|gaming|ping|dns/.test(q)) {
    const armNote = hw.isArm
      ? ' Note: ARM64 detected — kernel anti-cheat games (e.g. Valorant/Fortnite) require x64 Windows.'
      : '';
    return {
      tag: 'GAME',
      text: `Gaming readiness brief for ${hw.ramGB.toFixed(1)} GB RAM · ${gpu}:${armNote}\n1. Switch to Ultimate/High Performance under Power & Clocks (while plugged in).\n2. Enable Windows Game Mode + HAGS and disable Mouse Acceleration in Gaming Mode.\n3. Run the live HTTPS DoH DNS Benchmark to pick the lowest-ping resolver.\n4. Clear shader/temp caches only if stuttering occurs.`,
      speak: `Gaming brief ready. Check Power and Clocks for Ultimate Performance, and run the DNS latency benchmark in Gaming Mode.${armNote}`,
      actions: [
        { label: 'Gaming Mode', route: 'gaming' },
        { label: 'Power & Clocks', route: 'power' },
        { label: 'Game Compatibility', route: 'compatibility' },
      ],
    };
  }

  if (/ai|llm|ollama|model|api|gemini|groq|whisper|asr|free key/.test(q)) {
    const fit = LOCAL_AI_MODELS.filter((m) => m.memGB <= hw.ramGB * 0.68).slice(0, 3);
    const fitTxt = fit.length
      ? fit.map((m) => `  - ${m.name} (~${m.memGB} GB): ${m.cmd}`).join('\n')
      : '  - Memory is tight; recommend using free cloud APIs instead.';
    return {
      tag: 'AI',
      text: `Local AI fit for ${hw.ramGB.toFixed(1)} GB RAM:\n${fitTxt}\n\nFor heavier reasoning, coding, or fast voice ASR with $0 upfront, open AI API Directory (Google AI Studio, Groq, OpenRouter :free, Cloudflare Workers AI).`,
      speak: fit.length
        ? `Your PC can comfortably run ${fit[0].name} locally. For bigger models, open the free AI API Directory.`
        : 'I recommend free cloud AI APIs in the AI API Directory for best speed on this memory tier.',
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
      text: `I cannot disable Windows Defender or bypass antivirus for pirated software or cracked games. Keeping protection enabled protects your files and passwords with negligible FPS impact on modern CPUs.\n\nInstead, I can audit Defender real-time status, Firewall profiles, UAC, SmartScreen, and file digital signatures cleanly inside Security Center.`,
      speak: 'I keep Windows Defender enabled and cannot bypass antivirus. Opening Security Center lets you audit protection health safely.',
      actions: [
        { label: 'Security Center', route: 'security' },
      ],
    };
  }

  if (/security|firewall|uac|smartscreen|virus|hash|sign|safe/.test(q)) {
    return {
      tag: 'SEC',
      text: `Security Center provides read-only checks for Microsoft Defender (Get-MpComputerStatus), Firewall profiles, UAC, SmartScreen, SHA-256 hashes, and Authenticode signatures — plus problem PnP driver checks.`,
      speak: 'Security Center is ready to audit Defender, Firewall, UAC, SmartScreen, and driver status.',
      actions: [
        { label: 'Open Security Center', route: 'security' },
      ],
    };
  }

  if (/storage|space|disk|folder|heavy|big file|clean|junk|cache|temp|treemap/.test(q)) {
    return {
      tag: 'DISK',
      text: `Let's reclaim space cleanly.\n1. In Web Live mode, pick any real folder/drive via Storage Map (read/write deletion supported in Chrome/Edge).\n2. Clear real browser Cache API, localStorage, and sessionStorage in Cleanup & Health.\n3. Download the native local runner for full C:\\ scanning (28,000+ files in ~2–4s) and Windows Temp/Shader cleanup.`,
      speak: 'Open Storage Map to pick a real folder and locate the heaviest files, or clean browser caches in Cleanup and Health.',
      actions: [
        { label: 'Pick Folder Now', action: 'pick-folder' },
        { label: 'Cleanup & Health', route: 'cleanup' },
      ],
    };
  }

  if (/overclock|clock|ghz|power|heat|temp|fan|throttle|battery|boost/.test(q)) {
    return {
      tag: 'PWR',
      text: `Safe clock & thermal options for ${info.cpuName || 'your CPU'}:\n• Use Cool & Quiet (disable aggressive turbo boost) to slash laptop fan noise & heat.\n• Use Ultimate/High Performance while plugged in for steady frame times.\n• For real manual clock/voltage tuning, use official vendor-signed utilities inside Power & Clocks (Ryzen Master, Intel XTU, MSI Afterburner, G-Helper, FanControl).`,
      speak: 'For safe clock tuning, use power plans and boost mode in Power and Clocks, or launch official vendor utilities.',
      actions: [
        { label: 'Power & Clocks', route: 'power' },
        { label: 'Hardware & RAM', route: 'hardware' },
      ],
    };
  }

  if (/bloat|debloat|update|driver|winget|app|install|ninite|uninstal|reminder/.test(q)) {
    return {
      tag: 'APPS',
      text: `Software & bloatware deck:\n• Debloat & Updates: Safe 16-app Win11Debloat-inspired checklist (Store, Notepad, Calculator, Defender protected) + winget upgrade + official GPU driver links + zero-overhead weekly reminder.\n• App Installer: Bundle 240+ apps into a single .ps1/.sh script (or native .EXE/.ZIP locally).`,
      speak: 'You can safely remove preinstalled bloatware, check updates, or bundle over 240 apps in one script.',
      actions: [
        { label: 'Debloat & Updates', route: 'debloat' },
        { label: 'App Installer', route: 'installer' },
        { label: 'Force Uninstaller', route: 'uninstaller' },
      ],
    };
  }

  if (/price|pro|plan|money|cost|buy|pay|free|19|license|support|star/.test(q)) {
    return {
      tag: 'PLAN',
      text: `SysLens uses an open-core model:\n• Free & Open-Source: $0 forever (web app, 3D Core, Storage Map, 240+ app bundler, 45+ tweak & debloat scripts).\n• SysLens Pro: $19 one-time lifetime license (planned — signed .EXE, automated restore points, game session auto-profiler, scheduled update digests, cloud sync).\n• Studio / Repair Shop: $79/yr (planned — USB kit & white-label bundles).`,
      speak: 'Core SysLens is free forever. SysLens Pro is planned at a nineteen dollar one-time lifetime license.',
      actions: [
        { label: 'View Plans ($19 Pro)', route: 'plans' },
        { label: 'Star on GitHub', external: CREATOR_CONFIG.repoUrl },
        { label: 'Support Creator', action: 'support' },
      ],
    };
  }

  if (/light mode|light theme|dark mode|dark theme|switch theme/.test(q)) {
    const target = /light/.test(q) ? 'light' : 'dark';
    return {
      tag: 'UI',
      text: `Switching interface palette to ${target === 'light' ? 'Light Mode' : 'Dark Mode'}.`,
      speak: `Switching to ${target} mode.`,
      actions: [{ label: `Apply ${target} mode`, action: `theme-${target}` }],
      autoTheme: target,
    };
  }

  if (/mac|windows|compare|vs/.test(q)) {
    return {
      tag: 'CMP',
      text: 'Opening side-by-side Windows vs macOS architecture comparison with live snapshot import/export.',
      speak: 'You can compare Windows and macOS side by side in the Win vs Mac lab.',
      actions: [{ label: 'Win vs Mac', route: 'compare' }],
    };
  }

  return {
    tag: 'SYS',
    text: `Understood. Try asking me:\n• "Run my PC status briefing"\n• "How do I boost FPS safely?"\n• "What local AI model fits my RAM?"\n• "Check storage and junk"\n• "Show power plans & boost tuning"\n• "Tell me about the $19 Pro plan"\n\nTip: Connect your own free Gemini, Groq, or OpenRouter key under AI Engine Settings for open-ended live conversation.`,
    speak: 'I can run a PC briefing, check gaming and AI compatibility, open safe power or security tools, or connect your own free API key.',
    actions: [
      { label: 'Run Briefing', prompt: 'status' },
      { label: 'Power & Clocks', route: 'power' },
      { label: 'AI API Directory', route: 'ai-radar' },
      { label: 'BYOK Key Setup', action: 'open-byok' },
    ],
  };
}

async function queryByokProvider(prompt, state, cfg) {
  const sysPrompt = `You are J.A.R.V.I.S., the calm, concise, intelligent system assistant inside SysLens by Opal. Refuse requests to disable Windows Defender, bypass antivirus, or help with piracy. Never recommend unsafe raw voltage overclocking. Ground advice strictly in the user's real telemetry:\n${buildSystemTelemetryContext(state)}`;
  const p = cfg.provider;
  const model = (cfg.model || '').trim() || BYOK_PROVIDERS[p]?.model || 'gemini-2.0-flash';

  if (p === 'gemini') {
    const res = await fetch(BYOK_PROVIDERS.gemini.endpoint(cfg.apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sysPrompt }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 450 },
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
    const text = data?.candidates?.[0]?.content?.parts?.map((x) => x.text).join('') || 'No response text.';
    return { tag: 'AI·LIVE', text, speak: text.slice(0, 180).replace(/[`*#]/g, '') };
  }

  const res = await fetch(BYOK_PROVIDERS[p].endpoint(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: sysPrompt },
        { role: 'user', content: prompt },
      ],
      max_tokens: 450,
      temperature: 0.4,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
  const text = data?.choices?.[0]?.message?.content || 'No response text.';
  return { tag: 'AI·LIVE', text, speak: text.slice(0, 180).replace(/[`*#]/g, '') };
}

function runAction(act, ctx, sendPrompt) {
  if (act.external) { window.open(act.external, '_blank', 'noopener,noreferrer'); return; }
  if (act.prompt) { sendPrompt(act.prompt); return; }
  if (act.route) {
    if (act.compatTab) ctx.state.compatTab = act.compatTab;
    ctx.navigate(act.route);
    return;
  }
  if (act.action === 'pick-folder') { ctx.openFolderPicker(); return; }
  if (act.action === 'support') { ctx.openSupportModal('support'); return; }
  if (act.action === 'open-byok') { ctx.state.jarvisShowSettings = true; ctx.render(); return; }
  if (act.action === 'theme-light') { ctx.applyTheme?.('light'); return; }
  if (act.action === 'theme-dark') { ctx.applyTheme?.('dark'); return; }
}

export function renderJarvis(root, ctx) {
  const { state } = ctx;
  clearEl(root);
  if (!state.jarvisMessages) {
    state.jarvisMessages = [
      {
        role: 'assistant',
        ...localJarvisReply('status', state),
      },
    ];
  }
  let byok = loadByokConfig();
  let coreBoost = 1;
  let thinking = false;
  let listening = false;

  const coreCanvas = el('canvas', { class: 'jarvis-core-canvas', 'aria-label': 'J.A.R.V.I.S. 3D Core' });
  const msgList = el('div', { class: 'jarvis-feed', role: 'log', 'aria-live': 'polite' });
  const input = el('input', {
    class: 'jarvis-input',
    type: 'text',
    placeholder: 'Ask J.A.R.V.I.S. (e.g. "boost FPS", "what AI model fits my RAM?", "$19 Pro plan")…',
    autocomplete: 'off',
  });
  const waveEl = el('div', { class: 'jarvis-wave', 'aria-hidden': 'true' }, Array.from({ length: 12 }, () => el('span', { class: 'jarvis-wave-bar' })));
  const statusLbl = el('span', { class: 'jarvis-status-lbl mono', text: byok.apiKey ? `BYOK LIVE · ${byok.provider.toUpperCase()}` : 'LOCAL ENGINE · ONLINE' });

  const renderMessages = () => {
    clearEl(msgList);
    for (const m of state.jarvisMessages) {
      const bubble = el('div', { class: `jarvis-msg ${m.role === 'user' ? 'is-user' : 'is-ai'}` }, [
        el('div', { class: 'jarvis-msg-head' }, [
          el('span', { class: 'jarvis-msg-tag mono', text: m.role === 'user' ? 'YOU' : `J.A.R.V.I.S. · ${m.tag || 'SYS'}` }),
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
    state.jarvisMessages.push({ role: 'user', text });
    if (state.jarvisMessages.length > 30) state.jarvisMessages.splice(0, state.jarvisMessages.length - 30);
    thinking = true;
    coreBoost = 2.6;
    waveEl.classList.add('active');
    statusLbl.textContent = 'PROCESSING…';
    renderMessages();

    try {
      let reply;
      if (byok.apiKey && !/^(status|dark|light|theme)/i.test(text)) {
        try {
          reply = await queryByokProvider(text, state, byok);
        } catch (err) {
          reply = {
            tag: 'FALLBACK',
            text: `Live API note: ${err.message}\n\nFalling back to local diagnostics:\n${localJarvisReply(text, state).text}`,
          };
        }
      } else {
        reply = localJarvisReply(text, state);
      }
      if (reply.autoTheme && ctx.applyTheme) {
        ctx.applyTheme(reply.autoTheme);
      }
      state.jarvisMessages.push({ role: 'assistant', ...reply });
    } finally {
      thinking = false;
      coreBoost = 1;
      waveEl.classList.remove('active');
      statusLbl.textContent = byok.apiKey ? `BYOK LIVE · ${byok.provider.toUpperCase()}` : 'LOCAL ENGINE · ONLINE';
      renderMessages();
    }
  };

  // Voice Input (Web SpeechRecognition if browser supports it)
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  const micBtn = el('button', {
    type: 'button',
    class: 'btn btn-sm btn-ghost',
    disabled: !SpeechRec,
    title: SpeechRec ? 'Speak command to J.A.R.V.I.S.' : 'Voice recognition not supported in this browser',
    onClick: () => {
      if (!SpeechRec) return;
      if (listening && rec) { rec.stop(); return; }
      rec = new SpeechRec();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.onstart = () => { listening = true; coreBoost = 3; waveEl.classList.add('active'); statusLbl.textContent = 'LISTENING…'; };
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        if (transcript) sendPrompt(transcript);
      };
      rec.onerror = () => { statusLbl.textContent = 'MIC UNAVAILABLE'; };
      rec.onend = () => { listening = false; coreBoost = 1; waveEl.classList.remove('active'); if (!thinking) statusLbl.textContent = byok.apiKey ? `BYOK LIVE · ${byok.provider.toUpperCase()}` : 'LOCAL ENGINE · ONLINE'; };
      rec.start();
    },
  }, [SpeechRec ? 'Voice' : 'No Mic']);

  // Head
  root.appendChild(el('div', { class: 'page-head' }, [
    el('div', {}, [
      el('h1', { class: 'page-title', text: 'J.A.R.V.I.S. AI' }),
      el('p', { class: 'page-sub', text: 'Calm, local-first PC command assistant. Instant offline diagnostics + optional BYOK free AI API.' }),
    ]),
    el('div', { class: 'head-actions' }, [
      el('button', { type: 'button', class: 'btn btn-ghost', onClick: () => { state.jarvisShowSettings = !state.jarvisShowSettings; ctx.render(); } }, [state.jarvisShowSettings ? 'Hide AI Key' : 'BYOK API Key']),
      el('button', { type: 'button', class: 'btn btn-ghost', onClick: () => { state.jarvisMessages = [{ role: 'assistant', ...localJarvisReply('status', state) }]; renderMessages(); } }, ['Clear Log']),
    ]),
  ]));

  // Optional BYOK Settings Drawer
  if (state.jarvisShowSettings) {
    const provSel = el('select', { class: 'select', 'aria-label': 'AI Provider' }, Object.entries(BYOK_PROVIDERS).map(([k, v]) =>
      el('option', { value: k, selected: byok.provider === k }, [v.label])
    ));
    const keyInp = el('input', { class: 'input', type: 'password', placeholder: 'Paste your own API key (stored locally only)', value: byok.apiKey || '', style: { flex: '1', minWidth: '200px' } });
    const modInp = el('input', { class: 'input', type: 'text', placeholder: `Default: ${BYOK_PROVIDERS[byok.provider]?.model}`, value: byok.model || '', style: { minWidth: '180px' } });

    root.appendChild(el('section', { class: 'card stack' }, [
      el('div', { class: 'spread' }, [
        el('strong', { text: 'Bring Your Own Free API Key (Optional)' }),
        el('a', { class: 'btn btn-sm btn-ghost', href: BYOK_PROVIDERS[byok.provider]?.url || 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener noreferrer' }, ['Get Free Key', svgIcon('external', 12)]),
      ]),
      el('p', { class: 'text-sm muted', style: { margin: '0' }, text: 'Keys never touch SysLens servers. They stay in your browser localStorage and connect directly to Google AI Studio, Groq, or OpenRouter over HTTPS.' }),
      el('div', { class: 'row' }, [provSel, keyInp, modInp]),
      el('div', { class: 'row', style: { justifyContent: 'flex-end' } }, [
        el('button', { type: 'button', class: 'btn btn-sm btn-ghost', onClick: () => { byok = { provider: 'gemini', apiKey: '', model: '' }; saveByokConfig(byok); state.jarvisShowSettings = false; ctx.toast?.('Cleared BYOK key — using local engine.', 'info'); ctx.render(); } }, ['Clear Key']),
        el('button', {
          type: 'button',
          class: 'btn btn-sm btn-primary',
          onClick: () => {
            byok = { provider: provSel.value, apiKey: keyInp.value.trim(), model: modInp.value.trim() };
            saveByokConfig(byok);
            state.jarvisShowSettings = false;
            ctx.toast?.(byok.apiKey ? `Connected ${BYOK_PROVIDERS[byok.provider].label} (stored locally).` : 'Saved (local engine active).', 'ok');
            ctx.render();
          },
        }, ['Save Key Locally']),
      ]),
    ]));
  }

  // Main Split Layout: 3D Core Telemetry Panel + Chat Command Deck
  const quickChips = [
    'PC status briefing',
    'Boost FPS safely',
    'What AI model fits my RAM?',
    'Clean storage & junk',
    'Power & clock tuning',
    'Security & Defender health',
    'Debloat & driver updates',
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
      el('form', {
        class: 'jarvis-form',
        onSubmit: (e) => { e.preventDefault(); sendPrompt(); },
      }, [
        input,
        micBtn,
        el('button', { type: 'submit', class: 'btn btn-sm btn-primary' }, ['Send']),
      ]),
    ]),
  ]));

  // Consume any queued prompt from Overview Hero prompt bar!
  if (state.jarvisPendingPrompt) {
    const q = state.jarvisPendingPrompt;
    state.jarvisPendingPrompt = null;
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
