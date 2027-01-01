// SysLens AI Intel: Free AI API Radar, Best/Cheapest Models (LLM + ASR/Speech) & PC Compatibility Engines

export const AI_API_PROVIDERS = [
  {
    id: 'google-ai-studio',
    name: 'Google AI Studio (Gemini API)',
    tier: 'Free Tier',
    tierType: 'free',
    categories: ['LLM', 'Coding', 'Vision', 'Audio'],
    cardRequired: 'No card required',
    quota: 'Generous RPM/RPD project quotas on Flash & Flash-Lite; free tier prompts may improve Google products.',
    bestModels: 'Gemini Flash / Flash-Lite, Gemma open models',
    pricing: 'Free tier $0 · Budget Flash ~$0.075–$0.10 / 1M in, ~$0.30–$0.40 / 1M out',
    envVar: 'GEMINI_API_KEY',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta',
    url: 'https://aistudio.google.com/apikey',
    pricingUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
    note: 'Best overall zero-card starter for multimodal, long context, and cheap production apps.',
  },
  {
    id: 'groq',
    name: 'Groq Cloud (LPU Inference)',
    tier: 'Free Tier',
    tierType: 'free',
    categories: ['LLM', 'Coding', 'ASR / Speech'],
    cardRequired: 'No card required',
    quota: 'Free tier capped ~10–30 RPM + daily request/TPM ceilings per model.',
    bestModels: 'Llama / Qwen fast models, Whisper Turbo ASR',
    pricing: 'Free tier $0 · Ultra-fast LPU pay-as-you-go tiers',
    envVar: 'GROQ_API_KEY',
    endpoint: 'https://api.groq.com/openai/v1',
    url: 'https://console.groq.com/keys',
    pricingUrl: 'https://groq.com/pricing/',
    note: 'Fastest token speeds for real-time SysLens AI voice/chat assistants and Whisper transcription.',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter (:free Pool)',
    tier: 'Free Tier',
    tierType: 'free',
    categories: ['LLM', 'Coding', 'Reasoning', 'Router'],
    cardRequired: 'No card for :free',
    quota: '~50 req/day strictly free (scales up to 1,000/day with a $10 credit balance).',
    bestModels: 'Rotating :free models (Nemotron, GLM, Gemma, Qwen, DeepSeek)',
    pricing: '$0 for :free models · Unified OpenAI-compatible routing',
    envVar: 'OPENROUTER_API_KEY',
    endpoint: 'https://openrouter.ai/api/v1',
    url: 'https://openrouter.ai/models?max_price=0',
    pricingUrl: 'https://openrouter.ai/models',
    note: 'One API key switches between dozens of free promo models and paid frontier models.',
  },
  {
    id: 'deepgram',
    name: 'Deepgram (Speech / ASR)',
    tier: 'Free Credit',
    tierType: 'credit',
    categories: ['ASR / Speech'],
    cardRequired: 'No card upfront',
    quota: '$200 free developer credit on Pay-As-You-Go signup (check current promo terms).',
    bestModels: 'Nova-3 Monolingual & Streaming ASR',
    pricing: '~$0.26–$0.29 / audio hour ($0.0043/min) batch',
    envVar: 'DEEPGRAM_API_KEY',
    endpoint: 'https://api.deepgram.com/v1/listen',
    url: 'https://console.deepgram.com/',
    pricingUrl: 'https://deepgram.com/pricing',
    note: 'Top pick for accurate, ultra-low-cost real-time voice-to-text & SysLens AI mic commands.',
  },
  {
    id: 'cloudflare-ai',
    name: 'Cloudflare Workers AI',
    tier: 'Free Tier',
    tierType: 'free',
    categories: ['LLM', 'Vision', 'ASR / Speech'],
    cardRequired: 'Free account',
    quota: '10,000 Neurons/day recurring free edge allowance (hard reset daily).',
    bestModels: 'Llama, Qwen, Whisper, FLUX edge models',
    pricing: '$0 inside daily Neuron cap',
    envVar: 'CLOUDFLARE_API_TOKEN',
    endpoint: 'https://api.cloudflare.com/client/v4/accounts/{ID}/ai/run',
    url: 'https://dash.cloudflare.com/',
    pricingUrl: 'https://developers.cloudflare.com/workers-ai/platform/pricing/',
    note: 'Runs open-weight models directly on Cloudflare global edge with daily free quota.',
  },
  {
    id: 'nvidia-nim',
    name: 'NVIDIA NIM (build.nvidia.com)',
    tier: 'Free Prototype',
    tierType: 'free',
    categories: ['LLM', 'Coding', 'Reasoning', 'Vision'],
    cardRequired: 'Developer signup',
    quota: 'Rate-limited free prototyping access across massive open-model catalog.',
    bestModels: 'Nemotron, Llama, DeepSeek, Qwen',
    pricing: 'Free prototyping tier · Enterprise GPU scaling',
    envVar: 'NVIDIA_API_KEY',
    endpoint: 'https://integrate.api.nvidia.com/v1',
    url: 'https://build.nvidia.com/',
    pricingUrl: 'https://build.nvidia.com/explore/discover',
    note: 'Great playground for testing huge open models that won’t fit on local VRAM.',
  },
  {
    id: 'sambanova',
    name: 'SambaNova Cloud',
    tier: 'Free Tier',
    tierType: 'free',
    categories: ['LLM', 'Reasoning'],
    cardRequired: 'No card required',
    quota: 'Free tier (~20 req/day per model depending on token limits).',
    bestModels: 'Open-weight GPT-OSS, Gemma & Llama runs',
    pricing: '$0 free daily cap · High-speed wafer-scale inference',
    envVar: 'SAMBANOVA_API_KEY',
    endpoint: 'https://api.sambanova.ai/v1',
    url: 'https://cloud.sambanova.ai/',
    pricingUrl: 'https://cloud.sambanova.ai/plans/pricing',
    note: 'Blazing-fast open model inference with clean OpenAI-compatible API.',
  },
  {
    id: 'cerebras',
    name: 'Cerebras Inference',
    tier: 'Free / Trial',
    tierType: 'free',
    categories: ['LLM', 'Coding'],
    cardRequired: 'Check current signup',
    quota: 'Strict RPM prototyping free tier on ultra-fast WSE hardware.',
    bestModels: 'Fast open-weight Llama & Qwen coder runs',
    pricing: 'Free prototyping · Ultra-low-latency paid tiers',
    envVar: 'CEREBRAS_API_KEY',
    endpoint: 'https://api.cerebras.ai/v1',
    url: 'https://cloud.cerebras.ai/',
    pricingUrl: 'https://www.cerebras.ai/pricing',
    note: 'Extreme tokens/second output ideal for agentic coding loops.',
  },
  {
    id: 'huggingface',
    name: 'Hugging Face Inference',
    tier: 'Free Allowance',
    tierType: 'free',
    categories: ['LLM', 'Vision', 'ASR / Speech'],
    cardRequired: 'Free account',
    quota: 'Small monthly free allowance (PRO includes $2/mo inference credit).',
    bestModels: '500k+ open models, Whisper, Embeddings, Flux',
    pricing: 'Micro free tier · Pay-as-you-go providers',
    envVar: 'HF_TOKEN',
    endpoint: 'https://router.huggingface.co/v1',
    url: 'https://huggingface.co/settings/tokens',
    pricingUrl: 'https://huggingface.co/pricing',
    note: 'Widest model variety — great for niche ASR, embeddings, and open models.',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek API',
    tier: 'Ultra-Cheap Paid',
    tierType: 'cheap',
    categories: ['LLM', 'Coding', 'Reasoning'],
    cardRequired: 'Prepaid balance',
    quota: 'No perpetual free API, famous for lowest reasoning-per-dollar pricing.',
    bestModels: 'DeepSeek V-series & Reasoning models',
    pricing: 'Budget pay-as-you-go · Very strong coding value',
    envVar: 'DEEPSEEK_API_KEY',
    endpoint: 'https://api.deepseek.com',
    url: 'https://platform.deepseek.com/',
    pricingUrl: 'https://api-docs.deepseek.com/quick_start/pricing',
    note: 'Top paid value pick when you outgrow free RPM limits for coding & reasoning.',
  },
  {
    id: 'openai-whisper',
    name: 'OpenAI API (Mini + Whisper)',
    tier: 'Ultra-Cheap Paid',
    tierType: 'cheap',
    categories: ['LLM', 'Coding', 'ASR / Speech'],
    cardRequired: 'Billing required',
    quota: 'Entry Luna / Mini tiers cut pricing dramatically.',
    bestModels: 'GPT-mini/Luna entry models, Whisper / gpt-4o-mini-transcribe',
    pricing: 'Entry ~$0.10–$0.20 / 1M in · Whisper ~$0.27 / audio hr',
    envVar: 'OPENAI_API_KEY',
    endpoint: 'https://api.openai.com/v1',
    url: 'https://platform.openai.com/api-keys',
    pricingUrl: 'https://openai.com/api/pricing/',
    note: 'Gold-standard compatibility and affordable entry/transcription endpoints.',
  },
  {
    id: 'mistral',
    name: 'Mistral La Plateforme',
    tier: 'Promo / Startup',
    tierType: 'credit',
    categories: ['LLM', 'Coding'],
    cardRequired: 'Varies by promo',
    quota: 'Baseline free API tightened; look for signup promos & startup credit packs.',
    bestModels: 'Mistral Small, Codestral',
    pricing: 'Low-cost European API tiers + promo credits',
    envVar: 'MISTRAL_API_KEY',
    endpoint: 'https://api.mistral.ai/v1',
    url: 'https://console.mistral.ai/',
    pricingUrl: 'https://mistral.ai/pricing',
    note: 'Strong coding model family (Codestral) and EU data residency options.',
  },
  {
    id: 'self-hosted-whisper',
    name: 'Self-Hosted faster-whisper (GPU Rent)',
    tier: 'Ultra-Cheap Scale',
    tierType: 'cheap',
    categories: ['ASR / Speech'],
    cardRequired: 'Spot GPU rental',
    quota: 'Full privacy & no per-minute vendor lock-in.',
    bestModels: 'faster-whisper large-v3-turbo',
    pricing: '~$0.02 / audio hour on spot GPUs at batch scale',
    envVar: 'LOCAL_WHISPER_URL',
    endpoint: 'http://127.0.0.1:8000/v1/audio/transcriptions',
    url: 'https://github.com/SYSTRAN/faster-whisper',
    pricingUrl: 'https://github.com/SYSTRAN/faster-whisper',
    note: 'Cheapest possible ASR at high volume if you batch-transcribe audio/video.',
  },
  {
    id: 'github-models',
    name: 'GitHub Models (Status Notice)',
    tier: 'Retired',
    tierType: 'retired',
    categories: ['LLM'],
    cardRequired: 'N/A',
    quota: 'Standalone free GitHub Models API sandbox has been retired.',
    bestModels: 'Use OpenRouter, Google AI Studio, or Groq instead',
    pricing: 'No longer active as standalone free API',
    envVar: '—',
    endpoint: '—',
    url: 'https://github.com/marketplace/models',
    pricingUrl: 'https://openrouter.ai/models?max_price=0',
    note: 'Flagged accurately so you don’t waste time searching for deprecated keys.',
  },
];

export const GAMES_CATALOG = [
  { name: 'Valorant', genre: 'Tactical FPS', ramGB: 4, vramGB: 1, diskGB: 42, x86Only: true, note: 'Vanguard anti-cheat requires x64 Windows (not ARM64 emulation).' },
  { name: 'Counter-Strike 2', genre: 'Competitive FPS', ramGB: 8, vramGB: 2, diskGB: 40, x86Only: false, note: 'CPU + GPU bound; wants 16 GB RAM for smooth 1% lows.' },
  { name: 'Minecraft (Java/Bedrock)', genre: 'Sandbox', ramGB: 4, vramGB: 0.5, diskGB: 4, x86Only: false, note: 'Runs great on almost any hardware; mods/shaders raise RAM to 12+ GB.' },
  { name: 'League of Legends', genre: 'MOBA', ramGB: 4, vramGB: 1, diskGB: 22, x86Only: true, note: 'Lightweight engine, check Vanguard anti-cheat compatibility on ARM64.' },
  { name: 'Roblox', genre: 'Platform', ramGB: 4, vramGB: 0.5, diskGB: 2, x86Only: false, note: 'Very light; smooth on integrated GPUs.' },
  { name: 'Dota 2', genre: 'MOBA', ramGB: 6, vramGB: 1, diskGB: 60, x86Only: false, note: 'CPU single-thread friendly; scales well at 720p–1080p.' },
  { name: 'Fortnite', genre: 'Battle Royale', ramGB: 8, vramGB: 2, diskGB: 55, x86Only: true, note: 'Performance mode runs on lower VRAM; EAC anti-cheat requires x64.' },
  { name: 'GTA V (Enhanced/Legacy)', genre: 'Open World', ramGB: 8, vramGB: 2, diskGB: 115, x86Only: false, note: 'Large disk footprint; smooth on 4+ GB VRAM at 1080p.' },
  { name: 'Apex Legends', genre: 'Battle Royale', ramGB: 8, vramGB: 2, diskGB: 75, x86Only: true, note: 'Demands steady frame times and x64 anti-cheat support.' },
  { name: 'Rocket League', genre: 'Sports', ramGB: 4, vramGB: 1, diskGB: 28, x86Only: false, note: 'Low latency title; loves 120Hz+ display & raw input.' },
  { name: 'Forza Horizon 5', genre: 'Racing', ramGB: 8, vramGB: 4, diskGB: 110, x86Only: false, note: 'Streaming open world favors SSD + 4–8 GB VRAM.' },
  { name: 'Elden Ring', genre: 'Action RPG', ramGB: 12, vramGB: 4, diskGB: 60, x86Only: false, note: 'Needs 12+ GB RAM and 4+ GB VRAM for stable 60 FPS.' },
  { name: 'Red Dead Redemption 2', genre: 'Open World', ramGB: 12, vramGB: 4, diskGB: 150, x86Only: false, note: 'Huge 150 GB install; benefits greatly from 16 GB RAM.' },
  { name: 'Cyberpunk 2077', genre: 'RPG', ramGB: 16, vramGB: 6, diskGB: 75, x86Only: false, note: 'Very GPU & VRAM intensive; ray tracing wants 8–12+ GB VRAM.' },
  { name: 'Baldur’s Gate 3', genre: 'CRPG', ramGB: 16, vramGB: 4, diskGB: 150, x86Only: false, note: 'Act 3 is heavy on CPU and 16 GB RAM; SSD strongly recommended.' },
  { name: 'Hogwarts Legacy', genre: 'Action RPG', ramGB: 16, vramGB: 6, diskGB: 85, x86Only: false, note: 'Known to stutter under 16 GB RAM; loves fast SSD + pagefile.' },
  { name: 'Black Myth: Wukong', genre: 'Action RPG', ramGB: 16, vramGB: 6, diskGB: 130, x86Only: false, note: 'Unreal Engine 5 title demanding modern discrete GPU.' },
  { name: 'Starfield', genre: 'Sci-Fi RPG', ramGB: 16, vramGB: 8, diskGB: 140, x86Only: false, note: 'SSD mandatory; high VRAM & CPU load in dense cities.' },
];

export const LOCAL_AI_MODELS = [
  { name: 'Llama 3.2 1B (Q4_K_M)', kind: 'Chat / Edge', memGB: 1.3, diskGB: 0.9, cmd: 'ollama run llama3.2:1b' },
  { name: 'Qwen 2.5 Coder 1.5B (Q4)', kind: 'Coding', memGB: 1.6, diskGB: 1.1, cmd: 'ollama run qwen2.5-coder:1.5b' },
  { name: 'DeepSeek-R1 Distill 1.5B', kind: 'Reasoning', memGB: 1.8, diskGB: 1.2, cmd: 'ollama run deepseek-r1:1.5b' },
  { name: 'Gemma 3 4B (Q4_K_M)', kind: 'Chat / Vision', memGB: 3.4, diskGB: 2.6, cmd: 'ollama run gemma3:4b' },
  { name: 'Llama 3.2 3B (Q4_K_M)', kind: 'Fast Chat', memGB: 2.8, diskGB: 2.0, cmd: 'ollama run llama3.2:3b' },
  { name: 'Phi-4 Mini (3.8B Q4)', kind: 'Reasoning / Code', memGB: 3.5, diskGB: 2.5, cmd: 'ollama run phi4-mini' },
  { name: 'Whisper Small / Turbo', kind: 'ASR / Speech', memGB: 2.2, diskGB: 1.6, cmd: 'pip install faster-whisper' },
  { name: 'Qwen 2.5 Coder 7B (Q4)', kind: 'Coding', memGB: 5.8, diskGB: 4.7, cmd: 'ollama run qwen2.5-coder:7b' },
  { name: 'DeepSeek-R1 Distill 8B', kind: 'Reasoning', memGB: 6.4, diskGB: 5.0, cmd: 'ollama run deepseek-r1:8b' },
  { name: 'Mistral 7B Instruct (Q4)', kind: 'General LLM', memGB: 5.6, diskGB: 4.4, cmd: 'ollama run mistral:7b' },
  { name: 'Gemma 3 12B (Q4_K_M)', kind: 'Quality Chat', memGB: 9.8, diskGB: 8.1, cmd: 'ollama run gemma3:12b' },
  { name: 'Qwen 2.5 Coder 14B (Q4)', kind: 'Pro Coding', memGB: 11.5, diskGB: 9.0, cmd: 'ollama run qwen2.5-coder:14b' },
  { name: 'SDXL / Flux Schnell (Q4)', kind: 'Image Gen', memGB: 11.0, diskGB: 8.5, cmd: 'Use ComfyUI / Cloud API' },
  { name: 'DeepSeek-R1 Distill 32B', kind: 'Heavy Reasoning', memGB: 22.0, diskGB: 19.8, cmd: 'ollama run deepseek-r1:32b' },
];

export const SOFTWARE_COMPAT_CATALOG = [
  { name: 'VS Code + Web Dev', cat: 'Coding', ramGB: 4, vramGB: 0, diskGB: 2, armNative: true },
  { name: 'Git / Python / Node.js', cat: 'Coding', ramGB: 2, vramGB: 0, diskGB: 2, armNative: true },
  { name: 'Docker Desktop + Containers', cat: 'DevOps', ramGB: 12, vramGB: 0, diskGB: 15, armNative: true },
  { name: 'Android Studio + Emulator', cat: 'Mobile Dev', ramGB: 16, vramGB: 1, diskGB: 22, armNative: false },
  { name: 'OBS Studio (1080p Recording)', cat: 'Streaming', ramGB: 8, vramGB: 2, diskGB: 2, armNative: true },
  { name: 'Adobe Photoshop', cat: 'Design', ramGB: 8, vramGB: 1.5, diskGB: 6, armNative: true },
  { name: 'Blender 3D (EEVEE / Modeling)', cat: '3D', ramGB: 16, vramGB: 4, diskGB: 4, armNative: true },
  { name: 'DaVinci Resolve (1080p/4K)', cat: 'Video Edit', ramGB: 16, vramGB: 4, diskGB: 10, armNative: true },
  { name: 'Adobe Premiere Pro (4K)', cat: 'Video Edit', ramGB: 16, vramGB: 4, diskGB: 12, armNative: false },
  { name: 'Unity 6 Engine', cat: 'Game Dev', ramGB: 12, vramGB: 2, diskGB: 15, armNative: true },
  { name: 'Unreal Engine 5', cat: 'Game Dev', ramGB: 32, vramGB: 8, diskGB: 65, armNative: false },
  { name: 'VirtualBox / Hyper-V VMs', cat: 'Virtualization', ramGB: 16, vramGB: 0, diskGB: 40, armNative: true },
  { name: 'Ollama Local LLM Server', cat: 'AI Dev', ramGB: 8, vramGB: 2, diskGB: 8, armNative: true },
  { name: 'AutoCAD / Heavy CAD', cat: 'Engineering', ramGB: 16, vramGB: 4, diskGB: 12, armNative: false },
];

export function evaluateHardwareSpecs(state) {
  const info = state.info || {};
  const t = state.telemetry;
  const ov = state.specOverride || {};
  const detectedRamGB = (t?.memory?.totalBytes || 8 * 1024 ** 3) / 1024 ** 3;
  const ramGB = Number(ov.ramGB) > 0 ? Number(ov.ramGB) : detectedRamGB;
  const freeRamGB = Number(ov.ramGB) > 0 ? Math.max(1, ramGB * 0.6) : (t?.memory?.availBytes || 2 * 1024 ** 3) / 1024 ** 3;
  const detectedVramGB = (info.gpus?.[0]?.dedicatedMB || 0) / 1024;
  const dedVramGB = Number.isFinite(Number(ov.vramGB)) && ov.vramGB !== '' && ov.vramGB !== undefined ? Math.max(0, Number(ov.vramGB)) : detectedVramGB;
  const sharedPoolGB = (t?.gpu?.sharedAvailBytes || (ramGB * 0.5 * 1024 ** 3)) / 1024 ** 3;
  const effectiveVramGB = info.platform === 'macos' ? ramGB * 0.72 : Math.max(dedVramGB, Math.min(ramGB * 0.45, 2.5));
  const detectedFreeDisk = Math.max(0, ...(t?.drives || []).map((d) => (d.freeBytes || 0) / 1024 ** 3));
  const bestDiskFreeGB = Number.isFinite(Number(ov.diskFreeGB)) && ov.diskFreeGB !== '' && ov.diskFreeGB !== undefined ? Math.max(0, Number(ov.diskFreeGB)) : detectedFreeDisk;
  const archStr = ov.arch || info.arch || '';
  const isArm = /arm/i.test(archStr);
  const cores = Number(ov.cores) > 0 ? Number(ov.cores) : (info.cpuCores || 4);
  const hasOverride = Boolean(ov.ramGB || (ov.vramGB !== '' && ov.vramGB !== undefined) || (ov.diskFreeGB !== '' && ov.diskFreeGB !== undefined) || ov.arch || ov.cores);
  return { ramGB, freeRamGB, dedVramGB, sharedPoolGB, effectiveVramGB, bestDiskFreeGB, isArm, cores, platform: info.platform || 'windows', hasOverride, arch: archStr || 'x64' };
}

export function buildUpgradeRecommendations(state) {
  const hw = evaluateHardwareSpecs(state);
  const info = state.info || {};
  const recs = [];

  if (hw.ramGB < 12) {
    recs.push({
      priority: 'HIGH',
      area: 'System RAM',
      current: `${hw.ramGB.toFixed(1)} GB detected`,
      target: '16 GB (sweet spot) or 32 GB (gaming + Docker + AI)',
      impact: 'Biggest instant upgrade: stops pagefile stuttering, unlocks 7B–14B local AI models & heavy multitasking.',
    });
  } else if (hw.ramGB < 24) {
    recs.push({
      priority: 'MED',
      area: 'System RAM',
      current: `${hw.ramGB.toFixed(1)} GB detected`,
      target: '32 GB dual-channel',
      impact: 'Smooth headroom for UE5, 4K editing, multiple VMs, and 14B local coding LLMs.',
    });
  } else {
    recs.push({
      priority: 'GOOD',
      area: 'System RAM',
      current: `${hw.ramGB.toFixed(1)} GB detected`,
      target: 'Already strong!',
      impact: 'No urgent RAM upgrade needed — tune pagefile & background apps instead.',
    });
  }

  if (hw.dedVramGB < 4 && hw.platform === 'windows') {
    recs.push({
      priority: 'HIGH',
      area: 'GPU / VRAM',
      current: `${info.gpus?.[0]?.name || 'Integrated'} (${Math.round(hw.dedVramGB * 1024)} MB dedicated)`,
      target: '8 GB+ VRAM discrete GPU (or use Free AI APIs on laptops)',
      impact: 'Modern AAA games & local diffusion/7B+ LLMs heavily rely on dedicated VRAM bandwidth. Use AI API Radar for zero-cost cloud power!',
    });
  }

  const tightDrives = (state.telemetry?.drives || []).filter((d) => d.usedPct >= 75);
  if (tightDrives.length) {
    recs.push({
      priority: 'HIGH',
      area: 'Storage Space',
      current: tightDrives.map((d) => `${d.id} ${d.usedPct}% full`).join(', '),
      target: 'Keep ≥ 20% free / upgrade to 1 TB NVMe PCIe 4.0 SSD',
      impact: 'SSDs stay fast and wear-balanced when ≥ 15–20% free. Run Storage Map & Cleanup right now first!',
    });
  } else {
    recs.push({
      priority: 'GOOD',
      area: 'Storage Health',
      current: `${hw.bestDiskFreeGB.toFixed(0)} GB free on largest volume`,
      target: 'NVMe Gen4 SSD (1 TB+) when adding big AAA games',
      impact: 'Current free headroom is healthy. Keep pagefile on your fastest SSD.',
    });
  }

  if (hw.isArm && hw.platform === 'windows') {
    recs.push({
      priority: 'INFO',
      area: 'Windows ARM64 Platform',
      current: `${info.cpuName || 'ARM64'} (${info.arch})`,
      target: 'Prefer native ARM64 builds & cloud AI APIs',
      impact: 'Battery efficiency is awesome! Note kernel anti-cheat games (Valorant/Fortnite) require x64 Windows, while VS Code/browsers/small Ollama models run great.',
    });
  }

  return recs;
}
