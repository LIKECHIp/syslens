// SysLens Application Controller (ES Module, Zero Dependencies)
import { CREATOR_CONFIG, SOFTWARE_CATALOG, clearEl, el, formatBytes, formatSpeed } from './data.js';
import { scanDirectoryHandleToTree, scanFileListToTree } from './treemap.js';
import {
  renderCleanup,
  renderCompare,
  renderGaming,
  renderHardware,
  renderInstaller,
  renderOverview,
  renderProcesses,
  renderTreemap,
  renderTweaks,
  renderUninstaller,
} from './views.js';
import { renderAiRadar, renderCompatibility } from './views-intel.js';
import { renderDebloatUpdates, renderPlans, renderPowerTuning, renderSecurityCenter } from './modules-pro.js';
import { renderSysLensAI } from './jarvis.js';
import { getCurrentUser, isOwnerBuild, openAuthModal } from './auth.js';
import { playHudSfx } from './hud-widgets.js';

const TOKEN = document.querySelector('meta[name="syslens-token"]')?.content || '';
const MAX_HIST = 36;

const state = {
  route: 'overview',
  live: false,
  paused: false,
  info: null,
  telemetry: null,
  history: { cpu: [], ram: [], commit: [], netKbps: [], txKbps: [] },
  processes: [],
  totalMemBytes: 0,
  startupApps: [],
  tweaks: [],
  junk: [],
  installedApps: [],
  scan: null,
  scanPath: 'C:\\',
  scanDepth: 4,
  scanning: false,
  treemapStack: [],
  treemapFilter: null,
  treemapFullscreen: false,
  selectedNode: null,
  procTab: 'procs',
  procSearch: '',
  procShowSystem: false,
  procSort: 'wsBytes',
  procSortDir: -1,
  tweakCat: 'All',
  tweakPreset: 'All',
  appSearch: '',
  installerPlatform: 'windows',
  installerCat: 'All',
  installerSearch: '',
  pagefileProfile: 'standard',
  compatTab: 'games',
  aiFilter: 'All',
  aiSearch: '',
  aiSort: 'tier',
  aiSortDir: 1,
  aiExpandedId: null,
  procSelectedPid: null,
  tweakBackups: [],
  sfxEnabled: false,
  winutilApps: [],
  dnsProfiles: [],
  dnsResults: [],
  dnsLoading: false,
  logs: [{ ts: new Date().toLocaleTimeString(), tag: 'INIT', msg: 'SysLens initialized.', level: 'ok' }],
  selectedPkgIds: new Set(['wiztree', 'sysinformer', '7zip']),
  compareA: 'live-machine',
  compareB: 'mbp-m4-pro',
  importedSnapshots: [],
  consent: null,
  specOverride: null,
  ghStars: null,
  powerPlans: [],
  securityAudit: null,
  updatesList: [],
  selectedBloat: null,
  aiMessages: null,
  aiShowSettings: false,
  aiPendingPrompt: null,
  user: getCurrentUser(),
  prefs: { surface: 'obsidian', density: 'default', motion: 'full', pollMs: 2500 },
};

let cleanupFn = null;
let pollTimer = null;

function toast(msg, type = 'info') {
  addLog(type === 'err' || type === 'warn' ? 'WARN' : 'SYS', msg, type === 'err' || type === 'warn' ? 'warn' : 'ok');
  const region = document.getElementById('toast-region');
  const t = el('div', { class: `toast ${type}`, text: msg });
  region.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 220); }, 3600);
}

function addLog(tag, msg, level = 'ok') {
  state.logs.push({ ts: new Date().toLocaleTimeString(), tag, msg, level });
  if (state.logs.length > 40) state.logs.shift();
}

function asArr(v) {
  return Array.isArray(v) ? v : (v ? [v] : []);
}

async function apiGet(path) {
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function apiPost(path, body = {}) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-SysLens-Token': TOKEN },
    body: JSON.stringify(body),
  });
  return res.json();
}

function showConfirm({ title, bodyNodes = [], okText = 'Confirm', okClass = 'btn-danger', checkbox = null }) {
  return new Promise((resolve) => {
    const dlg = document.getElementById('confirm-dialog');
    document.getElementById('confirm-title').textContent = title;
    const bodyEl = document.getElementById('confirm-body');
    const optEl = document.getElementById('confirm-options');
    const okBtn = document.getElementById('confirm-ok-btn');
    clearEl(bodyEl); clearEl(optEl);
    for (const n of bodyNodes) bodyEl.appendChild(typeof n === 'string' ? el('p', { text: n }) : n);
    let cbEl = null;
    if (checkbox) {
      cbEl = el('input', { type: 'checkbox', checked: Boolean(checkbox.checked) });
      optEl.appendChild(el('label', { class: 'row text-sm', style: { cursor: 'pointer' } }, [cbEl, checkbox.label]));
    }
    okBtn.textContent = okText;
    okBtn.className = `btn ${okClass}`;
    dlg.returnValue = 'cancel';
    dlg.addEventListener('close', () => {
      resolve({ ok: dlg.returnValue === 'ok', checked: cbEl ? cbEl.checked : false });
    }, { once: true });
    dlg.showModal();
  });
}

function showDetailModal(title, bodyNodes, footNodes = []) {
  const dlg = document.getElementById('detail-dialog');
  document.getElementById('detail-title').textContent = title;
  const body = document.getElementById('detail-body');
  const foot = document.getElementById('detail-foot');
  clearEl(body); clearEl(foot);
  bodyNodes.forEach((n) => body.appendChild(n));
  footNodes.forEach((n) => foot.appendChild(n));
  if (!dlg.open) dlg.showModal();
}

function updateChrome() {
  const badge = document.getElementById('host-badge');
  const badgeTxt = document.getElementById('host-badge-text');
  if (state.live) {
    badge.className = 'status-pill live';
    badgeTxt.textContent = state.info?.platform === 'macos' ? 'LIVE MACOS' : (state.info?.isAdmin ? 'LIVE WIN · ADMIN' : 'LIVE WINDOWS');
  } else {
    badge.className = 'status-pill live';
    badgeTxt.textContent = 'WEB LIVE';
  }
  const t = state.telemetry;
  if (t) {
    document.getElementById('top-cpu').textContent = `${(t.cpu?.usagePct || 0).toFixed(0)}%`;
    document.getElementById('top-ram').textContent = `${t.memory?.loadPct || 0}%`;
    document.getElementById('top-commit').textContent = formatBytes(t.memory?.commitTotalBytes || 0, 1);
    document.getElementById('top-disk').textContent = `${t.drives?.[0]?.usedPct ?? 0}%`;
    document.getElementById('top-net').textContent = formatSpeed(t.network?.rxBps || 0);
    document.getElementById('nav-proc-count').textContent = String(t.counts?.processes || state.processes.length);
  }
  if (state.info) {
    document.getElementById('mini-host').textContent = state.info.hostname || 'Local Machine';
    document.getElementById('mini-os').textContent = state.info.osName || '';
    document.getElementById('mini-meta').textContent = `${state.info.arch || ''} · ${state.info.cpuCores || 0}T`;
  }
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.route === state.route);
  });
}

function pushTelemetry(t) {
  state.telemetry = t;
  const push = (arr, v) => { arr.push(v); if (arr.length > MAX_HIST) arr.shift(); };
  push(state.history.cpu, t.cpu?.usagePct || 0);
  push(state.history.ram, t.memory?.loadPct || 0);
  const comPct = t.memory?.commitLimitBytes > 0 ? (t.memory.commitTotalBytes / t.memory.commitLimitBytes) * 100 : 0;
  push(state.history.commit, comPct);
  push(state.history.netKbps, (t.network?.rxBps || 0) / 1024);
  push(state.history.txKbps, (t.network?.txBps || 0) / 1024);
  updateChrome();
}

async function probeBrowserHardware({ includeBattery = false, includeQuota = true } = {}) {
  const ua = navigator.userAgent || '';
  const uaData = navigator.userAgentData;
  const platRaw = (uaData?.platform || navigator.platform || ua).toLowerCase();
  const platform = platRaw.includes('mac') ? 'macos' : (platRaw.includes('linux') && !platRaw.includes('android') ? 'linux' : 'windows');
  let osName = platform === 'macos' ? 'macOS (Web Live)' : (platform === 'linux' ? 'Linux (Web Live)' : 'Windows (Web Live)');
  let arch = /arm64|aarch64/i.test(ua) ? 'ARM64' : 'x64';
  try {
    if (uaData?.getHighEntropyValues) {
      const hi = await uaData.getHighEntropyValues(['architecture', 'bitness', 'platformVersion']);
      if (hi.architecture) arch = `${hi.architecture.toUpperCase()}${hi.bitness ? ` (${hi.bitness}-bit)` : ''}`;
      if (hi.platformVersion) osName = `${platform === 'macos' ? 'macOS' : (platform === 'windows' ? 'Windows' : 'Linux')} ${hi.platformVersion.split('.')[0]} (Web Live)`;
    }
  } catch {}

  const cpuCores = navigator.hardwareConcurrency || 4;
  const rawMem = navigator.deviceMemory;
  const ramGB = rawMem || 8;
  const ramCapped = Boolean(rawMem && rawMem >= 8);
  const screenInfo = `${window.screen?.width || 0}×${window.screen?.height || 0} @${(window.devicePixelRatio || 1).toFixed(1)}x`;
  let gpuName = 'Browser WebGL GPU';
  try {
    const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      gpuName = dbg ? (gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || gpuName) : (gl.getParameter(gl.RENDERER) || gpuName);
      gpuName = String(gpuName).replace(/ANGLE \((.*)\)/i, '$1').trim().slice(0, 72);
    }
  } catch {}

  let battery = { present: false, percent: 0, charging: false, lineStatus: 'Permission not granted' };
  if (includeBattery) {
    try {
      if (navigator.getBattery) {
        const b = await navigator.getBattery();
        battery = {
          present: true,
          percent: Math.round((b.level || 0) * 100),
          charging: Boolean(b.charging),
          lineStatus: b.charging ? 'Online' : 'Battery',
        };
      }
    } catch {}
  }

  let quotaBytes = 0;
  let usageBytes = 0;
  if (includeQuota) {
    try {
      if (navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        quotaBytes = est.quota || 0;
        usageBytes = est.usage || 0;
      }
    } catch {}
  }

  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const linkMbps = conn?.downlink ? Math.round(conn.downlink * 10) / 10 : 0;
  const ifaceLabel = conn?.effectiveType ? conn.effectiveType.toUpperCase() : 'Browser Network';
  const rttMs = conn?.rtt || 0;

  return {
    platform, osName, arch, cpuCores, ramGB, ramCapped, screenInfo, gpuName, battery,
    quotaBytes, usageBytes, linkMbps, ifaceLabel, rttMs,
  };
}

function readWebHeapSnapshot(hw) {
  const gb = 1024 ** 3;
  const memPerf = performance?.memory;
  const heapUsed = memPerf?.usedJSHeapSize || Math.round(hw.ramGB * 0.14 * gb);
  const heapTotal = memPerf?.totalJSHeapSize || Math.round(hw.ramGB * 0.28 * gb);
  const estTotalBytes = Math.round(hw.ramGB * gb);
  const estUsedBytes = Math.min(estTotalBytes, memPerf ? Math.round(estTotalBytes * (0.42 + (heapUsed / Math.max(1, memPerf.jsHeapSizeLimit || heapTotal)) * 0.35)) : Math.round(estTotalBytes * 0.48));
  const estAvailBytes = Math.max(0, estTotalBytes - estUsedBytes);
  const loadPct = Math.round((estUsedBytes / Math.max(1, estTotalBytes)) * 100);
  const totalDisk = hw.quotaBytes > 0 ? hw.quotaBytes : 128 * gb;
  const usedDisk = hw.usageBytes;
  const freeDisk = Math.max(0, totalDisk - usedDisk);
  const usedPct = Number(((usedDisk / Math.max(1, totalDisk)) * 100).toFixed(1));
  const cpuSample = memPerf ? Math.min(85, Math.max(4, Math.round(10 + ((heapUsed / Math.max(1, heapTotal)) * 28)))) : 12;

  return {
    uptimeSec: Math.round(performance.now() / 1000),
    cpu: { usagePct: cpuSample, cores: hw.cpuCores },
    memory: {
      loadPct,
      totalBytes: estTotalBytes,
      usedBytes: estUsedBytes,
      availBytes: estAvailBytes,
      commitTotalBytes: estUsedBytes + Math.round(heapUsed),
      commitLimitBytes: Math.round(estTotalBytes * 1.5),
      commitPeakBytes: estUsedBytes + Math.round(heapTotal),
      virtualPagefileBytes: Math.round(estTotalBytes * 0.5),
      systemCacheBytes: Math.round(heapTotal),
      kernelPagedBytes: 0,
      kernelNonpagedBytes: 0,
    },
    gpu: { sharedAvailBytes: Math.round(estTotalBytes * 0.5) },
    counts: { processes: 1, threads: hw.cpuCores, handles: 0 },
    drives: [{
      id: 'Browser Quota',
      label: 'Web Origin Storage (Real)',
      fs: 'OPFS / Cache',
      totalBytes: totalDisk,
      freeBytes: freeDisk,
      usedBytes: usedDisk,
      usedPct,
    }],
    network: {
      iface: hw.ifaceLabel,
      linkMbps: hw.linkMbps,
      rxBps: hw.linkMbps > 0 ? Math.round((hw.linkMbps * 1e6) / 8 * 0.01) : 0,
      txBps: hw.rttMs > 0 ? hw.rttMs * 100 : 0,
    },
    topPullers: [
      { pid: 1, name: 'Active Browser Tab (JS Heap)', wsBytes: heapUsed, privateBytes: heapTotal, cpuSec: Number((performance.now() / 1000).toFixed(1)), handles: 0, threads: hw.cpuCores },
    ],
  };
}

async function collectRealWebResources() {
  const perf = performance?.memory;
  const rows = [];
  if (perf) {
    rows.push({
      pid: 1, name: 'Active JS Heap', desc: 'Real live browser memory (performance.memory)',
      path: location.origin, wsBytes: perf.usedJSHeapSize || 0, privateBytes: perf.totalJSHeapSize || 0,
      virtualBytes: perf.jsHeapSizeLimit || 0, cpuSec: Number((performance.now() / 1000).toFixed(1)),
      handles: document.getElementsByTagName('*').length, threads: navigator.hardwareConcurrency || 4,
      priority: 'Normal', responding: true, isSystem: false, webResource: true,
    });
  }
  try {
    const entries = performance.getEntriesByType('resource') || [];
    entries.slice(-60).forEach((e, idx) => {
      let shortName = e.name;
      try { const u = new URL(e.name); shortName = u.pathname.split('/').pop() || u.hostname; } catch {}
      const bytes = e.decodedBodySize || e.transferSize || 0;
      rows.push({
        pid: idx + 10, name: shortName, desc: `${e.initiatorType || 'resource'} · ${Math.round(e.duration || 0)}ms`,
        path: e.name, wsBytes: bytes, privateBytes: e.transferSize || bytes,
        virtualBytes: e.encodedBodySize || bytes, cpuSec: Number(((e.duration || 0) / 1000).toFixed(2)),
        handles: 0, threads: 1, priority: 'Normal', responding: true, isSystem: false, webResource: true,
      });
    });
  } catch {}
  rows.sort((a, b) => b.wsBytes - a.wsBytes);
  return rows;
}

async function scanRealWebStorage() {
  const out = [];
  // 1. Origin Quota (navigator.storage.estimate)
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      out.push({
        id: 'origin_quota', name: 'Browser Origin Quota', cat: 'Storage',
        path: location.origin, desc: `Real site storage usage out of ${formatBytes(est.quota || 0)} quota.`,
        exists: true, sizeBytes: est.usage || 0, fileCount: 1, webReadOnly: true,
      });
    }
  } catch {}
  // 2. Cache API
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      let bytes = 0; let count = 0;
      for (const k of keys) {
        const c = await caches.open(k);
        const reqs = await c.keys();
        count += reqs.length;
      }
      out.push({
        id: 'cache_api', name: 'Cache API Stores', cat: 'Browser',
        path: `${keys.length} cache bucket(s)`, desc: 'Real offline/asset cache buckets stored by this web app.',
        exists: true, sizeBytes: bytes, fileCount: count, webCleanable: true,
      });
    }
  } catch {}
  // 3. localStorage exact UTF-16 byte size
  try {
    let lsBytes = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      lsBytes += (k.length + (localStorage.getItem(k) || '').length) * 2;
    }
    out.push({
      id: 'local_storage', name: 'localStorage Data', cat: 'Browser',
      path: `${localStorage.length} key(s) on ${location.hostname}`, desc: 'Saved theme & local preferences. Safe to reset.',
      exists: true, sizeBytes: lsBytes, fileCount: localStorage.length, webCleanable: true,
    });
  } catch {}
  // 4. sessionStorage exact byte size
  try {
    let ssBytes = 0;
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i) || '';
      ssBytes += (k.length + (sessionStorage.getItem(k) || '').length) * 2;
    }
    out.push({
      id: 'session_storage', name: 'sessionStorage Data', cat: 'Browser',
      path: `${sessionStorage.length} key(s) in current tab`, desc: 'Temporary per-tab state.',
      exists: true, sizeBytes: ssBytes, fileCount: sessionStorage.length, webCleanable: true,
    });
  } catch {}
  // 5. IndexedDB databases list
  try {
    if (indexedDB?.databases) {
      const dbs = await indexedDB.databases();
      out.push({
        id: 'indexed_db', name: 'IndexedDB Databases', cat: 'Browser',
        path: `${dbs.length} database(s)`, desc: dbs.length ? dbs.map((d) => d.name).join(', ') : 'No IndexedDB databases created on this origin.',
        exists: true, sizeBytes: 0, fileCount: dbs.length, webReadOnly: true,
      });
    }
  } catch {}
  return out;
}

function loadStoredJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function updateStarBadges(count) {
  if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) return;
  const txt = count >= 1000 ? `${(count / 1000).toFixed(1)}k` : String(count);
  ['top-star-count', 'side-star-count', 'bar-star-count'].forEach((id) => {
    const node = document.getElementById(id);
    if (!node) return;
    node.textContent = txt;
    node.hidden = false;
  });
}

async function loadGitHubStars() {
  const cached = loadStoredJson('syslens-gh-stars');
  if (cached && typeof cached.count === 'number' && Date.now() - (cached.ts || 0) < 15 * 60 * 1000) {
    state.ghStars = cached.count;
    updateStarBadges(cached.count);
    return;
  }
  try {
    const res = await fetch('https://api.github.com/repos/LIKECHIp/syslens', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (typeof data.stargazers_count === 'number') {
      state.ghStars = data.stargazers_count;
      updateStarBadges(data.stargazers_count);
      localStorage.setItem('syslens-gh-stars', JSON.stringify({ count: data.stargazers_count, ts: Date.now() }));
    }
  } catch {}
}

async function initWebLiveMode(overrideConsent = null) {
  state.live = false;
  const consent = overrideConsent || loadStoredJson('syslens-consent-v1');
  state.consent = consent;
  state.specOverride = loadStoredJson('syslens-spec-override');
  const hw = await probeBrowserHardware({
    includeBattery: Boolean(consent?.battery),
    includeQuota: consent ? Boolean(consent.storage) : true,
  });
  state.info = {
    platform: hw.platform,
    osName: hw.osName,
    arch: hw.arch,
    hostname: location.hostname || 'THIS-DEVICE',
    cpuName: `${hw.cpuCores}-Core Processor (${hw.arch})`,
    cpuCores: hw.cpuCores,
    ramCapped: hw.ramCapped,
    screenInfo: hw.screenInfo,
    isAdmin: false,
    powerPlan: hw.battery.present ? (hw.battery.charging ? 'Charging / AC' : 'Battery Power') : 'Browser Runtime',
    battery: hw.battery,
    gpus: [{ name: hw.gpuName, driver: 'WebGL', dedicatedMB: 0 }],
    pagefiles: ['Managed by OS (use native runner for exact pagefile.sys)'],
    hasWinget: false,
    hasBrew: false,
    uptimeSec: Math.round(performance.now() / 1000),
    webLive: true,
  };
  for (let i = 0; i < 6; i++) {
    pushTelemetry(readWebHeapSnapshot(hw));
  }
  state.processes = await collectRealWebResources();
  state.totalMemBytes = state.telemetry?.memory?.totalBytes || 1;
  state.junk = consent && !consent.storage ? [] : await scanRealWebStorage();
  state.installedApps = [];
  state.startupApps = [];
  state.scan = null;
  state.treemapStack = [];
  try {
    const twCat = await apiGet('./data/tweaks-catalog.json');
    state.tweaks = asArr(twCat);
  } catch { state.tweaks = []; }
  addLog('INIT', `Web Live active: ${hw.cpuCores} cores, ~${hw.ramGB} GB RAM${hw.ramCapped ? ' (browser cap)' : ''}, ${hw.gpuName}, ${hw.screenInfo}.`);
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(async () => {
    if (state.paused || document.hidden || state.live) return;
    pushTelemetry(readWebHeapSnapshot(hw));
    if (state.route === 'overview' || state.route === 'hardware') render();
  }, 2500);
}

function buildCurrentSnapshot() {
  const info = state.info || {};
  const t = state.telemetry;
  const ramGB = (t?.memory?.totalBytes || 0) / (1024 ** 3);
  const vramGB = ((info.gpus?.[0]?.dedicatedMB || 0) / 1024) || (info.platform === 'macos' ? ramGB * 0.7 : 1);
  const d0 = t?.drives?.[0] || { totalBytes: 0, freeBytes: 0, fs: 'NTFS' };
  const cpuScore = Math.min(98, Math.round(32 + (info.cpuCores || 4) * 4.5));
  const memScore = Math.min(98, Math.round(ramGB * 3.1));
  const gpuScore = Math.min(98, Math.round(28 + vramGB * 6));
  const diskScore = Math.min(98, Math.round(45 + ((d0.freeBytes / Math.max(1, d0.totalBytes)) * 45)));
  return {
    id: 'live-machine',
    name: `${info.hostname || 'This Machine'} (${state.live ? 'Live OS' : 'Web Live'})`,
    platform: info.platform || 'windows',
    osName: info.osName || 'OS',
    cpuName: info.cpuName || 'CPU',
    cpuCores: info.cpuCores || 8,
    ramGB: Number(ramGB.toFixed(1)),
    vramGB: Number(vramGB.toFixed(1)),
    virtualRamGB: Number(((t?.memory?.virtualPagefileBytes || 0) / (1024 ** 3)).toFixed(1)),
    diskTotalGB: Number(((d0.totalBytes || 0) / (1024 ** 3)).toFixed(0)),
    diskFreeGB: Number(((d0.freeBytes || 0) / (1024 ** 3)).toFixed(0)),
    diskFS: d0.fs || 'NTFS',
    gpuName: info.gpus?.[0]?.name || 'GPU',
    idleProcs: t?.counts?.processes || 0,
    scores: {
      cpu: cpuScore, memory: memScore, gpu: gpuScore, storage: diskScore,
      efficiency: info.platform === 'macos' ? 92 : (info.arch?.includes('ARM') ? 88 : 68),
      gaming: info.platform === 'macos' ? 46 : Math.min(95, Math.round(36 + vramGB * 5.2)),
    },
  };
}

const ctx = {
  state,
  navigate(route) {
    playHudSfx('nav', state.sfxEnabled);
    state.route = route;
    state.treemapFullscreen = false;
    document.getElementById('sidebar').classList.remove('open');
    if (route === 'treemap' && !state.scan && state.live) ctx.runDiskScan(state.scanPath, state.scanDepth);
    if (route === 'processes' && state.live) ctx.refreshProcesses();
    if ((route === 'tweaks' || route === 'gaming') && state.live) ctx.refreshTweaks();
    if (route === 'cleanup' && state.live) ctx.refreshJunk();
    if ((route === 'uninstaller' || route === 'installer') && state.live && !state.installedApps.length) ctx.refreshApps();
    render();
  },
  render,
  toast,
  showDetailModal,
  applyTheme: (theme) => applyTheme(theme),
  openAuthModal: (m) => openAuthModal(ctx, m),
  openCustomizeModal: () => openCustomizeModal(),
  updateAccountUi: () => updateAccountUi(),
  registerCleanup(fn) { cleanupFn = fn; },
  buildCurrentSnapshot,

  getAllApps() {
    const seen = new Set();
    const merged = [];
    for (const a of [...SOFTWARE_CATALOG, ...(state.winutilApps || [])]) {
      const k = (a.winget || a.brew || a.id).toLowerCase();
      if (!k || seen.has(k)) continue;
      seen.add(k);
      merged.push(a);
    }
    return merged;
  },

  async benchmarkDns() {
    state.dnsLoading = true;
    render();
    try {
      if (state.live) {
        const d = await apiGet('/api/dns/benchmark');
        state.dnsResults = asArr(d.results);
        toast('DNS ping benchmark complete!', 'ok');
      } else {
        // Real HTTPS DoH latency benchmark right from the browser!
        const endpoints = [
          { id: 'Cloudflare', name: 'Cloudflare Fast', primary: '1.1.1.1', secondary: '1.0.0.1', url: 'https://cloudflare-dns.com/dns-query' },
          { id: 'Google', name: 'Google Public DNS', primary: '8.8.8.8', secondary: '8.8.4.4', url: 'https://dns.google/resolve?name=example.com&type=A' },
          { id: 'Quad9', name: 'Quad9 Security', primary: '9.9.9.9', secondary: '149.112.112.112', url: 'https://dns.quad9.net/dns-query' },
          { id: 'AdGuard_Ads_Trackers', name: 'AdGuard AdBlock', primary: '94.140.14.14', secondary: '94.140.15.15', url: 'https://dns.adguard-dns.com/dns-query' },
        ];
        const results = [];
        for (const ep of endpoints) {
          let latencyMs = -1;
          try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 2500);
            const t0 = performance.now();
            await fetch(ep.url, { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal });
            latencyMs = Math.round(performance.now() - t0);
            clearTimeout(timer);
          } catch {}
          results.push({ id: ep.id, name: ep.name, primary: ep.primary, secondary: ep.secondary, latencyMs });
        }
        results.sort((a, b) => (a.latencyMs >= 0 ? a.latencyMs : 9999) - (b.latencyMs >= 0 ? b.latencyMs : 9999));
        state.dnsResults = results;
        toast('Measured real HTTPS DoH latency from this browser!', 'ok');
      }
    } catch (e) { toast(`DNS benchmark failed: ${e.message}`, 'err'); }
    finally { state.dnsLoading = false; render(); }
  },

  async applyDns(d) {
    const res = await showConfirm({
      title: `Switch DNS to ${d.name}?`,
      bodyNodes: [`Updates active adapter DNS to ${d.primary} / ${d.secondary} and flushes DNS cache.`],
      okText: 'Apply DNS',
      okClass: 'btn-primary',
      checkbox: { label: 'I agree to change my network adapter DNS settings.', checked: false },
    });
    if (!res.ok || !res.checked) return;
    const r = await apiPost('/api/dns/set', { primary: d.primary, secondary: d.secondary });
    toast(r.ok ? `DNS switched on ${r.adapter} → ${r.dns}` : (r.error || 'Failed'), r.ok ? 'ok' : 'err');
  },

  async openDriveTreemap(driveId) {
    state.route = 'treemap';
    state.scanPath = driveId;
    render();
    if (state.live) await ctx.runDiskScan(driveId, state.scanDepth);
  },

  async runDiskScan(path, depth = 4) {
    if (!state.live) { toast('Connect local server or click Pick Local Folder to scan real drives.', 'warn'); return; }
    state.scanning = true;
    state.selectedNode = null;
    state.treemapFilter = null;
    render();
    try {
      const data = await apiGet(`/api/scan?path=${encodeURIComponent(path)}&depth=${depth}`);
      if (data.error) throw new Error(data.error);
      state.scan = data;
      state.treemapStack = data.tree ? [data.tree] : [];
      toast(`Scanned ${data.totalFiles.toLocaleString()} files in ${data.scanMs}ms`, 'ok');
    } catch (e) {
      toast(`Scan failed: ${e.message}`, 'err');
    } finally {
      state.scanning = false;
      render();
    }
  },

  async openFolderPicker() {
    if (window.showDirectoryPicker) {
      let handle = null;
      let writable = false;
      try {
        handle = await window.showDirectoryPicker({ mode: 'readwrite' });
        writable = true;
      } catch (err) {
        if (err?.name === 'AbortError') return;
        try {
          handle = await window.showDirectoryPicker({ mode: 'read' });
        } catch (e2) {
          if (e2?.name === 'AbortError') return;
        }
      }
      if (handle) {
        state.route = 'treemap';
        state.scanning = true;
        state.selectedNode = null;
        state.treemapFilter = null;
        state.scanPath = handle.name;
        render();
        try {
          const data = await scanDirectoryHandleToTree(handle, { maxDepth: state.scanDepth, writable });
          state.scan = data;
          state.treemapStack = data.tree ? [data.tree] : [];
          toast(`Mapped ${data.totalFiles.toLocaleString()} real files in ${data.scanMs}ms${writable ? ' (write/delete enabled)' : ' (read-only)'}`, 'ok');
        } catch (e) {
          toast(`Folder scan failed: ${e.message}`, 'err');
        } finally {
          state.scanning = false;
          render();
        }
        return;
      }
    }
    document.getElementById('dir-fallback-input').click();
  },

  openPermissionsModal({ firstRun = false } = {}) {
    const saved = state.consent || { battery: true, storage: true, folder: false };
    const cbBattery = el('input', { type: 'checkbox', class: 'perm-check', checked: saved.battery !== false });
    const cbStorage = el('input', { type: 'checkbox', class: 'perm-check', checked: saved.storage !== false });
    const cbFolder = el('input', { type: 'checkbox', class: 'perm-check', checked: false });
    const dlg = document.getElementById('detail-dialog');

    const body = el('div', { class: 'stack' }, [
      el('p', {
        class: 'text-sm',
        style: { margin: '0', color: 'var(--text-secondary)', lineHeight: '1.5' },
        text: firstRun
          ? 'Before scanning your device, review the exact browser permissions SysLens uses. Everything runs locally inside your browser — no PC data is uploaded to any server.'
          : 'Review or update which local browser APIs SysLens can read for live telemetry and storage inspection.',
      }),
      el('div', { class: 'perm-list' }, [
        el('div', { class: 'perm-row' }, [
          el('div', { class: 'perm-meta' }, [
            el('div', { class: 'perm-title', text: 'Core Hardware & Display Specs (Read-only)' }),
            el('div', { class: 'perm-desc', text: 'Reads CPU logical threads, approx RAM, WebGL GPU name, OS/architecture, screen size, and network type locally in your browser.' }),
          ]),
          el('span', { class: 'badge badge-safe', text: 'Always local' }),
        ]),
        el('label', { class: 'perm-row', style: { cursor: 'pointer' } }, [
          el('div', { class: 'perm-meta' }, [
            el('div', { class: 'perm-title', text: 'Battery & Browser Storage Quota' }),
            el('div', { class: 'perm-desc', text: 'Reads battery level/charging state (where supported) and site storage usage (Cache API, localStorage, sessionStorage, IndexedDB). Nothing is cleared without your click.' }),
          ]),
          cbBattery,
        ]),
        el('label', { class: 'perm-row', style: { cursor: 'pointer' } }, [
          el('div', { class: 'perm-meta' }, [
            el('div', { class: 'perm-title', text: 'Real Storage Cleanup Inspection' }),
            el('div', { class: 'perm-desc', text: 'Enumerates browser cache buckets and storage keys so you can inspect and clean them inside Cleanup & Health.' }),
          ]),
          cbStorage,
        ]),
        el('label', { class: 'perm-row', style: { cursor: 'pointer' } }, [
          el('div', { class: 'perm-meta' }, [
            el('div', { class: 'perm-title', text: 'Pick a Local Folder / Drive Now (Optional)' }),
            el('div', { class: 'perm-desc', text: 'Opens your browser native folder picker (File System Access API) to map real files inside Storage Map. Delete works only after explicit confirmation.' }),
          ]),
          cbFolder,
        ]),
      ]),
      el('div', { class: 'perm-note' }, [
        el('strong', { style: { color: 'var(--text-primary)' }, text: 'Security boundary: ' }),
        'Browsers never allow websites to silently edit the Windows Registry, kill other OS processes, uninstall desktop apps, or scan C:\\ directly. For full OS-level control, download the open-source local runner (Start-Windows.bat / Start-macOS.command).',
      ]),
    ]);

    const saveAndApply = async (consentObj, openPicker) => {
      state.consent = { ...consentObj, ts: Date.now() };
      localStorage.setItem('syslens-consent-v1', JSON.stringify(state.consent));
      dlg.close();
      if (!state.live) {
        await initWebLiveMode(state.consent);
        render();
      }
      toast('Permissions saved — live browser telemetry updated.', 'ok');
      if (openPicker) await ctx.openFolderPicker();
    };

    showDetailModal(
      firstRun ? 'Permissions & Privacy Check' : 'Browser Permissions & Privacy',
      [body],
      [
        el('a', { class: 'btn btn-sm btn-ghost', href: CREATOR_CONFIG.zipUrl, target: '_blank', rel: 'noopener noreferrer' }, ['Local Runner ZIP']),
        el('button', { class: 'btn btn-sm btn-ghost', onClick: () => saveAndApply({ battery: false, storage: false }, false) }, ['Basic Read-Only']),
        el('button', { class: 'btn btn-sm btn-primary', onClick: () => saveAndApply({ battery: cbBattery.checked, storage: cbStorage.checked }, cbFolder.checked) }, ['Allow & Scan My PC']),
      ]
    );
  },

  openSpecOverrideModal() {
    const ov = state.specOverride || {};
    const ramInp = el('input', { class: 'input', type: 'number', min: '2', max: '512', step: '1', placeholder: `Detected: ${Math.round((state.telemetry?.memory?.totalBytes || 0) / (1024 ** 3)) || 8}`, value: ov.ramGB || '', style: { width: '100%' } });
    const vramInp = el('input', { class: 'input', type: 'number', min: '0', max: '192', step: '0.5', placeholder: `Detected: ${((state.info?.gpus?.[0]?.dedicatedMB || 0) / 1024).toFixed(1)}`, value: ov.vramGB ?? '', style: { width: '100%' } });
    const diskInp = el('input', { class: 'input', type: 'number', min: '0', max: '16000', step: '10', placeholder: 'e.g. 250', value: ov.diskFreeGB ?? '', style: { width: '100%' } });
    const archSel = el('select', { class: 'select', style: { width: '100%' } }, [
      el('option', { value: '', selected: !ov.arch }, [`Auto-detected (${state.info?.arch || 'x64'})`]),
      el('option', { value: 'x64', selected: ov.arch === 'x64' }, ['x64 (Intel / AMD 64-bit)']),
      el('option', { value: 'ARM64', selected: ov.arch === 'ARM64' }, ['ARM64 (Snapdragon / Apple Silicon)']),
    ]);
    const dlg = document.getElementById('detail-dialog');

    showDetailModal(
      'Edit Exact PC Specs',
      [
        el('div', { class: 'stack' }, [
          el('p', { class: 'text-sm muted', style: { margin: '0' }, text: 'Browsers cap RAM detection at 8 GB and hide discrete VRAM. Enter your exact specs here (stored only in this browser) for accurate Game, Local AI, and Upgrade recommendations.' }),
          el('label', { class: 'stack', style: { gap: '4px' } }, [el('span', { class: 'text-sm muted', text: 'System RAM (GB)' }), ramInp]),
          el('label', { class: 'stack', style: { gap: '4px' } }, [el('span', { class: 'text-sm muted', text: 'Dedicated GPU VRAM (GB — 0 for integrated)' }), vramInp]),
          el('label', { class: 'stack', style: { gap: '4px' } }, [el('span', { class: 'text-sm muted', text: 'Free Disk Space (GB)' }), diskInp]),
          el('label', { class: 'stack', style: { gap: '4px' } }, [el('span', { class: 'text-sm muted', text: 'CPU Architecture' }), archSel]),
        ]),
      ],
      [
        el('button', { class: 'btn btn-sm btn-ghost', onClick: () => { state.specOverride = null; localStorage.removeItem('syslens-spec-override'); dlg.close(); toast('Reset to auto-detected browser specs.', 'info'); render(); } }, ['Reset']),
        el('button', {
          class: 'btn btn-sm btn-primary',
          onClick: () => {
            const next = {
              ramGB: ramInp.value ? Number(ramInp.value) : '',
              vramGB: vramInp.value !== '' ? Number(vramInp.value) : '',
              diskFreeGB: diskInp.value !== '' ? Number(diskInp.value) : '',
              arch: archSel.value || '',
            };
            state.specOverride = next;
            localStorage.setItem('syslens-spec-override', JSON.stringify(next));
            dlg.close();
            toast('Custom PC specs saved locally for Compatibility.', 'ok');
            render();
          },
        }, ['Save Specs']),
      ]
    );
  },

  openSupportModal(initialTab = 'support') {
    let tab = initialTab;
    const renderBody = () => {
      const wrap = el('div', { class: 'stack' });
      const tabs = el('div', { class: 'pill-bar' }, [
        el('button', { class: `pill${tab === 'support' ? ' active' : ''}`, text: 'Support Creator', onClick: () => { tab = 'support'; update(); } }),
        el('button', { class: `pill${tab === 'suggest' ? ' active' : ''}`, text: 'Suggestions', onClick: () => { tab = 'suggest'; update(); } }),
      ]);
      wrap.appendChild(tabs);

      if (tab === 'support') {
        const directLinks = [
          ['Buy Me a Coffee', CREATOR_CONFIG.buyMeACoffee],
          ['Ko-fi', CREATOR_CONFIG.kofi],
          ['GitHub Sponsors', CREATOR_CONFIG.githubSponsors],
        ].filter(([, url]) => Boolean(url));

        wrap.appendChild(el('p', { class: 'text-sm muted', style: { margin: '4px 0' }, text: `SysLens is built by ${CREATOR_CONFIG.creatorName} and is free & open-source. Creators and users can fork or download the source files to customize and run their own version.` }));
        wrap.appendChild(el('div', { class: 'stack' }, [
          el('div', { class: 'spread', style: { padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' } }, [
            el('div', {}, [el('strong', { text: state.ghStars !== null ? `Star on GitHub (${state.ghStars})` : 'Star on GitHub' }), el('div', { class: 'text-sm muted', text: `Support ${CREATOR_CONFIG.creatorName}'s open-source project.` })]),
            el('a', { class: 'btn btn-sm btn-primary', href: CREATOR_CONFIG.repoUrl, target: '_blank', rel: 'noopener noreferrer' }, ['Star Repo']),
          ]),
          el('div', { class: 'spread', style: { padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' } }, [
            el('div', {}, [el('strong', { text: 'Share Live Website' }), el('div', { class: 'text-sm muted mono', text: CREATOR_CONFIG.webUrl || CREATOR_CONFIG.pagesUrl })]),
            el('button', { class: 'btn btn-sm', onClick: () => ctx.copyText(CREATOR_CONFIG.webUrl || CREATOR_CONFIG.pagesUrl, 'Live website URL copied') }, ['Copy Link']),
          ]),
          el('div', { class: 'spread', style: { padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' } }, [
            el('div', {}, [el('strong', { text: 'Download Full Desktop App' }), el('div', { class: 'text-sm muted', text: 'Run live Windows or macOS telemetry locally.' })]),
            el('a', { class: 'btn btn-sm', href: CREATOR_CONFIG.zipUrl, target: '_blank', rel: 'noopener noreferrer' }, ['Download ZIP']),
          ]),
          ...directLinks.map(([label, url]) => el('div', { class: 'spread', style: { padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' } }, [
            el('strong', { text: label }),
            el('a', { class: 'btn btn-sm btn-primary', href: url, target: '_blank', rel: 'noopener noreferrer' }, ['Support']),
          ])),
          CREATOR_CONFIG.upiId ? el('div', { class: 'spread', style: { padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' } }, [
            el('div', {}, [el('strong', { text: 'UPI ID' }), el('div', { class: 'text-sm mono muted', text: CREATOR_CONFIG.upiId })]),
            el('button', { class: 'btn btn-sm', onClick: () => ctx.copyText(CREATOR_CONFIG.upiId, 'UPI ID copied') }, ['Copy UPI']),
          ]) : el('div', { class: 'text-sm muted', style: { padding: '6px 2px' }, text: 'Creator tip: add your Buy Me a Coffee, Ko-fi, GitHub Sponsors, or UPI ID in CREATOR_CONFIG (public/js/data.js) to enable direct support links.' }),
        ]));
      } else {
        const catSel = el('select', { class: 'select', 'aria-label': 'Suggestion category' }, [
          'Feature Request', 'Bug Report', 'Registry / Gaming Tweak', 'App / AI API Suggestion', 'UI & Design Polish',
        ].map((c) => el('option', { value: c }, [c])));
        const titleInp = el('input', { class: 'input', type: 'text', placeholder: 'Short title (e.g. Add GPU temperature chart)', style: { width: '100%' } });
        const detailInp = el('textarea', { class: 'input', rows: '4', placeholder: 'Describe your idea, bug, or tweak suggestion...', style: { width: '100%', height: 'auto', padding: '10px', resize: 'vertical' } });

        const buildIssueUrl = () => {
          const title = `[${catSel.value}] ${titleInp.value.trim() || 'Feedback'}`;
          const osMeta = state.info ? `${state.info.osName || ''} (${state.info.arch || ''})` : 'Web Live';
          const body = `### Category\n${catSel.value}\n\n### Details\n${detailInp.value.trim() || '(describe here)'}\n\n### Environment\n${osMeta} | Mode: ${state.live ? 'Live Local' : 'Web Live'}`;
          return `${CREATOR_CONFIG.issuesUrl}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
        };

        wrap.appendChild(el('p', { class: 'text-sm muted', style: { margin: '4px 0' }, text: 'Share ideas, bugs, or apps and tweaks to add next. Submit as a GitHub Issue or save locally.' }));
        wrap.appendChild(el('div', { class: 'stack', style: { gap: '8px' } }, [
          el('label', { class: 'stack', style: { gap: '4px' } }, [el('span', { class: 'text-sm muted', text: 'Category' }), catSel]),
          el('label', { class: 'stack', style: { gap: '4px' } }, [el('span', { class: 'text-sm muted', text: 'Title' }), titleInp]),
          el('label', { class: 'stack', style: { gap: '4px' } }, [el('span', { class: 'text-sm muted', text: 'Details' }), detailInp]),
          el('div', { class: 'row', style: { marginTop: '4px', justifyContent: 'flex-end' } }, [
            el('button', { class: 'btn btn-sm btn-ghost', onClick: () => ctx.copyText(`[${catSel.value}] ${titleInp.value}\n\n${detailInp.value}`, 'Suggestion copied') }, ['Copy Text']),
            state.live ? el('button', {
              class: 'btn btn-sm',
              onClick: async () => {
                if (!titleInp.value.trim() && !detailInp.value.trim()) { toast('Enter a title or details first.', 'warn'); return; }
                const r = await apiPost('/api/suggestions', { category: catSel.value, title: titleInp.value.trim(), details: detailInp.value.trim() });
                toast(r.ok ? 'Saved suggestion locally in suggestions.jsonl' : (r.error || 'Save failed'), r.ok ? 'ok' : 'err');
                if (r.ok) { titleInp.value = ''; detailInp.value = ''; }
              },
            }, ['Save Locally']) : null,
            el('button', {
              class: 'btn btn-sm btn-primary',
              onClick: () => {
                window.open(buildIssueUrl(), '_blank', 'noopener,noreferrer');
                toast('Opened pre-filled GitHub Issue form.', 'ok');
              },
            }, ['Send via GitHub Issue']),
          ]),
        ]));
      }
      return wrap;
    };

    const update = () => {
      showDetailModal(
        tab === 'support' ? 'Support Creator' : 'Suggestions & Feedback',
        [renderBody()],
        [el('button', { class: 'btn btn-sm btn-ghost', onClick: () => document.getElementById('detail-dialog').close() }, ['Close'])]
      );
    };
    update();
  },

  async revealPath(path) {
    const r = await apiPost('/api/reveal', { path });
    if (!r.ok) toast(r.error || 'Could not open location', 'err');
  },

  downloadText(filename, content, type = 'text/plain;charset=utf-8') {
    downloadFile(filename, content, type);
    toast(`Downloaded ${filename}`, 'ok');
  },

  async refreshPowerPlans() {
    if (!state.live) return;
    try {
      const d = await apiGet('/api/power');
      state.powerPlans = asArr(d.plans);
      if (d.activeName && state.info) state.info.powerPlan = d.activeName;
      toast(`Loaded ${state.powerPlans.length} Windows power scheme(s).`, 'ok');
      render();
    } catch (e) { toast(`Power plan check failed: ${e.message}`, 'err'); }
  },

  async applyPowerProfile(p) {
    if (!state.live) { ctx.copyText(p.script || p.guid, `Copied ${p.name} command`); return; }
    const res = await showConfirm({
      title: `Switch Power Plan to ${p.name}?`,
      bodyNodes: ['Activates the selected Windows powercfg scheme immediately. Reversible anytime.'],
      okText: 'Activate Plan',
      okClass: 'btn-primary',
      checkbox: { label: 'I confirm switching my active Windows power scheme.', checked: true },
    });
    if (!res.ok || !res.checked) return;
    try {
      const r = await apiPost('/api/power/set', { guid: p.guid, duplicateUltimate: p.id === 'ultimate' });
      if (r.ok) {
        if (state.info) state.info.powerPlan = p.name;
        toast(`Power plan switched to ${p.name}`, 'ok');
        await ctx.refreshPowerPlans();
      } else { toast(r.error || 'Could not switch power plan', 'err'); }
    } catch (e) { toast(e.message, 'err'); }
  },

  async refreshSecurityAudit() {
    if (!state.live) return;
    try {
      state.securityAudit = await apiGet('/api/security');
      toast('Read-only security & driver audit complete.', 'ok');
      render();
    } catch (e) { toast(`Security audit failed: ${e.message}`, 'err'); }
  },

  async refreshUpdates() {
    if (!state.live) return;
    try {
      const d = await apiGet('/api/updates');
      state.updatesList = asArr(d.updates);
      toast(d.available ? `Found ${state.updatesList.length} update line(s).` : (d.message || 'winget not installed'), 'info');
      render();
    } catch (e) { toast(`Update check failed: ${e.message}`, 'err'); }
  },

  async removeSelectedBloat(ids) {
    if (!state.live || !ids.length) return;
    const res = await showConfirm({
      title: `Remove ${ids.length} Preinstalled App(s)?`,
      bodyNodes: [
        'Removes only the checked non-essential Appx packages for your user. Protected apps (Store, Calculator, Notepad, Defender, Terminal) cannot be removed.',
        el('div', { class: 'modal-code', text: ids.join('\n') }),
      ],
      okText: 'Remove Selected',
      checkbox: { label: 'I understand removed apps can be reinstalled later from Microsoft Store.', checked: false },
    });
    if (!res.ok || !res.checked) return;
    try {
      const r = await apiPost('/api/bloatware/remove', { ids });
      toast(r.ok ? `Removed ${r.removed || 0} package(s).` : (r.error || 'Removal failed'), r.ok ? 'ok' : 'err');
    } catch (e) { toast(e.message, 'err'); }
  },

  async copyText(text, msg = 'Copied to clipboard') {
    try { await navigator.clipboard.writeText(text); toast(msg, 'ok'); }
    catch { toast('Copy failed — select manually', 'warn'); }
  },

  async confirmDeletePath(node) {
    const canWebDelete = Boolean(state.scan?.webFs && state.scan?.handles?.has(node.path));
    if (!state.live && !canWebDelete) {
      toast('Re-open this folder via "Pick Folder" with write permission to delete directly.', 'warn');
      return;
    }
    const res = await showConfirm({
      title: node.isDir ? 'Delete Folder?' : 'Delete File?',
      bodyNodes: [
        `You are about to remove this item (${formatBytes(node.size)}):`,
        el('div', { class: 'modal-code', text: node.path }),
      ],
      okText: 'Delete Item',
      checkbox: canWebDelete ? { label: 'I confirm permanent deletion from my selected folder (File System Access API bypasses Recycle Bin).', checked: false } : { label: 'Bypass Recycle Bin (delete permanently — cannot undo)', checked: false },
    });
    if (!res.ok) return;
    if (canWebDelete) {
      if (!res.checked) { toast('Cancelled: confirmation checkbox required for direct web deletion.', 'warn'); return; }
      const entry = state.scan.handles.get(node.path);
      try {
        await entry.parentHandle.removeEntry(entry.entryName, { recursive: entry.isDir });
        toast(`Deleted ${node.name} from disk.`, 'ok');
        state.selectedNode = null;
        state.scanning = true;
        render();
        const data = await scanDirectoryHandleToTree(state.scan.rootHandle, { maxDepth: state.scanDepth, writable: true });
        state.scan = data;
        state.treemapStack = data.tree ? [data.tree] : [];
      } catch (e) {
        toast(`Delete failed: ${e.message}`, 'err');
      } finally {
        state.scanning = false;
        render();
      }
      return;
    }
    const api = await apiPost('/api/delete', { path: node.path, permanent: res.checked });
    if (api.ok) {
      toast(`Deleted ${node.name} (${api.mode})`, 'ok');
      state.selectedNode = null;
      await ctx.runDiskScan(state.scanPath, state.scanDepth);
    } else {
      toast(api.error || 'Delete failed', 'err');
    }
  },

  async refreshProcesses() {
    if (!state.live) {
      state.processes = await collectRealWebResources();
      if (state.route === 'processes' || state.route === 'gaming') render();
      return;
    }
    try {
      const data = await apiGet('/api/processes');
      state.processes = asArr(data.processes);
      state.totalMemBytes = data.totalMemoryBytes || state.telemetry?.memory?.totalBytes || 1;
      const st = await apiGet('/api/startup');
      state.startupApps = asArr(st.items);
      if (state.route === 'processes' || state.route === 'gaming') render();
    } catch (e) { toast(`Process read failed: ${e.message}`, 'err'); }
  },

  async confirmKillProcess(p) {
    const res = await showConfirm({
      title: `Terminate "${p.name}"?`,
      bodyNodes: [
        `Force-terminating PID ${p.pid} immediately ends the process and may lose unsaved work.`,
        el('div', { class: 'modal-code', text: `Name: ${p.name} | PID: ${p.pid} | RAM: ${formatBytes(p.wsBytes || 0)}` }),
      ],
      okText: 'End Task',
    });
    if (!res.ok) return;
    const r = await apiPost('/api/process/kill', { pid: p.pid });
    if (r.ok) { toast(`Terminated ${p.name} (${p.pid})`, 'ok'); await ctx.refreshProcesses(); }
    else toast(r.error || 'Failed to terminate process', 'err');
  },

  async setProcessPriority(pid, priority) {
    const r = await apiPost('/api/process/priority', { pid, priority });
    if (r.ok) { toast(`Set PID ${pid} priority → ${priority}`, 'ok'); await ctx.refreshProcesses(); }
    else toast(r.error || 'Could not change priority', 'err');
  },

  async toggleSuspend(pid, suspend) {
    const r = await apiPost('/api/process/suspend', { pid, suspend });
    if (r.ok) toast(`${suspend ? 'Suspended' : 'Resumed'} PID ${pid}`, 'ok');
    else toast(r.error || 'Operation failed', 'err');
  },

  openProcessDetail(p) {
    const prioSel = el('select', { class: 'select' }, ['Idle', 'BelowNormal', 'Normal', 'AboveNormal', 'High'].map((lv) =>
      el('option', { value: lv, selected: p.priority === lv }, [lv])
    ));
    showDetailModal(
      `${p.name} (PID ${p.pid})`,
      [
        el('div', { class: 'kv-list' }, [
          el('span', { class: 'kv-k', text: 'Executable Path' }), el('span', { class: 'kv-v', text: p.path || 'Protected / System' }),
          el('span', { class: 'kv-k', text: 'Description' }), el('span', { class: 'kv-v', text: p.desc || '—' }),
          el('span', { class: 'kv-k', text: 'Working Set RAM' }), el('span', { class: 'kv-v', text: formatBytes(p.wsBytes) }),
          el('span', { class: 'kv-k', text: 'Private Bytes' }), el('span', { class: 'kv-v', text: formatBytes(p.privateBytes) }),
          el('span', { class: 'kv-k', text: 'Virtual Memory' }), el('span', { class: 'kv-v', text: formatBytes(p.virtualBytes) }),
          el('span', { class: 'kv-k', text: 'CPU Time' }), el('span', { class: 'kv-v', text: `${p.cpuSec}s` }),
          el('span', { class: 'kv-k', text: 'Threads / Handles' }), el('span', { class: 'kv-v', text: `${p.threads} / ${p.handles}` }),
          el('span', { class: 'kv-k', text: 'Started' }), el('span', { class: 'kv-v', text: p.startTime || '—' }),
        ]),
        el('div', { class: 'row', style: { marginTop: '14px' } }, [
          el('span', { class: 'text-sm muted', text: 'Priority Class:' }),
          prioSel,
          el('button', { class: 'btn btn-sm btn-primary', disabled: !state.live || p.pid <= 4, onClick: () => ctx.setProcessPriority(p.pid, prioSel.value) }, ['Apply Priority']),
        ]),
      ],
      [
        el('button', { class: 'btn btn-sm', disabled: !state.live || p.isSystem, onClick: () => ctx.toggleSuspend(p.pid, true) }, ['Suspend']),
        el('button', { class: 'btn btn-sm', disabled: !state.live || p.isSystem, onClick: () => ctx.toggleSuspend(p.pid, false) }, ['Resume']),
        p.path ? el('button', { class: 'btn btn-sm', disabled: !state.live, onClick: () => ctx.revealPath(p.path) }, ['Open Location']) : null,
        el('button', { class: 'btn btn-sm btn-danger', disabled: !state.live || p.pid <= 4, onClick: () => { document.getElementById('detail-dialog').close(); ctx.confirmKillProcess(p); } }, ['End Task']),
      ]
    );
  },

  async refreshTweaks() {
    try {
      const data = await apiGet('/api/tweaks');
      state.tweaks = asArr(data.tweaks);
      try {
        const b = await apiGet('/api/tweaks/backups');
        state.tweakBackups = asArr(b.backups);
      } catch {}
      if (state.route === 'tweaks' || state.route === 'gaming') render();
    } catch {}
  },

  async restoreBackup(file) {
    const res = await showConfirm({
      title: 'Restore Registry Backup?',
      bodyNodes: ['Rolls back the saved registry state from:', el('div', { class: 'modal-code', text: file })],
      okText: 'Restore Now',
      okClass: 'btn-primary',
    });
    if (!res.ok) return;
    const r = await apiPost('/api/tweaks/restore', { file });
    if (r.ok) { toast(`Restored ${r.id} → ${r.restored}`, 'ok'); await ctx.refreshTweaks(); }
    else toast(r.error || 'Restore failed', 'err');
  },

  async emptyRecycleBin() {
    const res = await showConfirm({
      title: 'Empty Recycle Bin Permanently?',
      bodyNodes: ['This permanently deletes all items currently in the Windows Recycle Bin and cannot be undone.'],
      okText: 'I Agree — Empty Bin',
    });
    if (!res.ok) return;
    const r = await apiPost('/api/recycle/empty', {});
    toast(r.message || 'Done', r.ok ? 'ok' : 'err');
  },

  speakBriefing(text) {
    try {
      if (!('speechSynthesis' in window)) { toast('Voice synthesis not supported in this browser', 'warn'); return; }
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.02; u.pitch = 0.96;
      window.speechSynthesis.speak(u);
      addLog('VOICE', 'Speaking system summary.');
    } catch { toast('Could not start voice briefing', 'warn'); }
  },

  async downloadBundle(apps, format) {
    toast(`Building ${format.toUpperCase()} bundle for ${apps.length} apps…`, 'info');
    try {
      const resp = await fetch('/api/install/bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-SysLens-Token': TOKEN },
        body: JSON.stringify({
          format,
          apps: apps.map((a) => ({ name: a.name, winget: a.winget, brew: a.brew, url: a.url || '' })),
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ error: `HTTP ${resp.status}` }));
        throw new Error(err.error || `HTTP ${resp.status}`);
      }
      const blob = await resp.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = format === 'exe' ? 'SysLens-Installer-Bundle.exe' : 'SysLens-Software-Bundle.zip';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      toast(`Downloaded ${a.download}!`, 'ok');
    } catch (e) {
      toast(`Bundle build failed: ${e.message}`, 'err');
    }
  },

  async applyTweak(t, revert = false) {
    const needsAgree = Boolean(t.requiresPermission && !revert);
    const res = await showConfirm({
      title: `${revert ? 'Revert' : 'Apply'} "${t.title}"?`,
      bodyNodes: [
        t.description,
        el('div', { class: 'modal-code', text: `${t.path}\\${t.name}\n${t.currentValue ?? '(unset)'}  →  ${revert ? t.defaultValue : t.targetValue}\n(Automatic backup written to backups/)` }),
      ],
      okText: revert ? 'Revert Tweak' : 'Apply Tweak',
      okClass: revert ? 'btn' : 'btn-primary',
      checkbox: needsAgree ? { label: 'I understand & give permission to modify this system/registry key (backup saved).', checked: false } : null,
    });
    if (!res.ok) return;
    if (needsAgree && !res.checked) {
      toast('Cancelled: permission agreement checkbox was not checked.', 'warn');
      return;
    }
    const r = await apiPost('/api/tweaks/apply', { id: t.id, revert });
    if (r.ok) {
      toast(`${revert ? 'Reverted' : 'Applied'} ${t.title} (backup: ${r.backup})`, 'ok');
      await ctx.refreshTweaks();
    } else {
      toast(r.error || 'Tweak failed', 'err');
    }
  },

  async applyGamingPreset(mode = 'safe') {
    const safeIds = ['game_mode', 'game_dvr', 'gamedvr_global', 'mouse_accel', 'sticky_keys', 'transparency'];
    const esportsIds = [...safeIds, 'net_throttle', 'mmcss_resp', 'games_gpu_prio', 'games_cpu_prio', 'games_sched_cat', 'win32_prio'];
    const ids = mode === 'esports' ? esportsIds : safeIds;
    const todo = state.tweaks.filter((t) => ids.includes(t.id) && !t.applied);
    if (!todo.length) { toast(`All ${mode} gaming tweaks are already active!`, 'ok'); return; }
    const res = await showConfirm({
      title: `Apply ${mode === 'esports' ? 'Esports Low-Latency' : 'Safe Gaming'} Preset (${todo.length})?`,
      bodyNodes: [
        'Each key is backed up automatically into backups/ before updating:',
        el('div', { class: 'modal-code', text: todo.map((t) => `• ${t.title}: ${t.currentValue ?? 'unset'} → ${t.targetValue}`).join('\n') }),
      ],
      okText: 'Apply Preset',
      okClass: 'btn-primary',
      checkbox: { label: 'I agree & grant permission to apply these Windows gaming tweaks.', checked: false },
    });
    if (!res.ok) return;
    if (!res.checked) { toast('Cancelled: permission checkbox required.', 'warn'); return; }
    for (const t of todo) {
      const r = await apiPost('/api/tweaks/apply', { id: t.id, revert: false });
      if (r.ok) toast(`Enabled ${t.title}`, 'ok');
      else toast(`${t.title}: ${r.error}`, 'warn');
    }
    await ctx.refreshTweaks();
  },

  exportTweaksScript(list) {
    const lines = ['# SysLens Generated Windows Registry Tweak Script (Review before running)', ''];
    for (const t of list) {
      const v = t.type === 'DWord' ? `${t.targetValue}` : `"${t.targetValue}"`;
      lines.push(`# ${t.title} (${t.safety})`);
      lines.push(`if (-not (Test-Path '${t.path}')) { New-Item -Path '${t.path}' -Force | Out-Null }`);
      lines.push(`Set-ItemProperty -Path '${t.path}' -Name '${t.name}' -Value ${v} -Type ${t.type} -Force`, '');
    }
    downloadFile('syslens-tweaks.ps1', lines.join('\n'), 'text/plain');
    toast('Downloaded syslens-tweaks.ps1', 'ok');
  },

  async flushDns() {
    const r = await apiPost('/api/network/flush', {});
    toast(r.ok ? 'DNS resolver cache flushed!' : (r.error || 'Flush failed'), r.ok ? 'ok' : 'err');
  },

  async refreshJunk() {
    if (!state.live) {
      state.junk = await scanRealWebStorage();
      if (state.route === 'cleanup') render();
      return;
    }
    try {
      const d = await apiGet('/api/junk');
      state.junk = d.items || [];
      if (state.route === 'cleanup') render();
    } catch {}
  },

  async cleanJunk(id, name) {
    const res = await showConfirm({
      title: `Clean ${name}?`,
      bodyNodes: [state.live ? 'Temporary cache files in this location will be deleted. Files currently locked by running apps are safely skipped.' : 'Clears this real browser storage bucket on the current site origin.'],
      okText: 'Clean Now',
    });
    if (!res.ok) return;
    if (!state.live) {
      try {
        if (id === 'cache_api' && 'caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        } else if (id === 'local_storage') {
          localStorage.clear();
        } else if (id === 'session_storage') {
          sessionStorage.clear();
        }
        toast(`Cleared ${name}!`, 'ok');
        await ctx.refreshJunk();
      } catch (e) { toast(`Clear failed: ${e.message}`, 'err'); }
      return;
    }
    const r = await apiPost('/api/junk/clean', { id });
    if (r.ok) {
      toast(`Cleaned ${r.removed} items (~${formatBytes(r.freedBytes)}) · skipped ${r.skippedInUse} in use`, 'ok');
      await ctx.refreshJunk();
    } else toast(r.error || 'Clean failed', 'err');
  },

  exportUninstallerScript() {
    const script = [
      '# SysLens Installed Apps Exporter (Windows)',
      'Get-ItemProperty HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*, HKLM:\\Software\\Wow6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*, HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\* -ErrorAction SilentlyContinue |',
      '  Where-Object { $_.DisplayName } | Select-Object DisplayName, DisplayVersion, Publisher, EstimatedSize |',
      '  Sort-Object DisplayName | Export-Csv -NoTypeInformation -Path "$HOME\\Desktop\\installed-apps.csv"',
      'Write-Host "Saved installed-apps.csv to Desktop!" -ForegroundColor Green',
    ].join('\n');
    downloadFile('export-installed-apps.ps1', script, 'text/plain');
    toast('Downloaded export-installed-apps.ps1', 'ok');
  },

  async refreshApps() {
    try {
      const d = await apiGet('/api/apps');
      state.installedApps = d.apps || [];
      if (state.route === 'uninstaller' || state.route === 'installer') render();
    } catch {}
  },

  async runStandardUninstall(app) {
    const res = await showConfirm({
      title: `Launch uninstaller for ${app.name}?`,
      bodyNodes: ['Runs the app’s registered uninstall command:', el('div', { class: 'modal-code', text: app.uninstallString })],
      okText: 'Launch Uninstaller',
      okClass: 'btn-primary',
    });
    if (!res.ok) return;
    const r = await apiPost('/api/apps/uninstall', { uninstallString: app.uninstallString, force: false });
    toast(r.ok ? r.message : r.error, r.ok ? 'ok' : 'err');
  },

  async openForceUninstall(app) {
    const data = await apiGet(`/api/apps/leftovers?name=${encodeURIComponent(app.name)}&dir=${encodeURIComponent(app.installLocation || '')}`);
    const items = asArr(data.items);
    const checks = items.map((it) => ({ it, cb: el('input', { type: 'checkbox', checked: true }) }));
    const permCb = el('input', { type: 'checkbox', checked: false });
    showDetailModal(
      `Force Remove & Leftovers: ${app.name}`,
      [
        el('p', { class: 'text-sm muted', text: 'Select leftover folders/shortcuts to move to Recycle Bin and remove the uninstall registry entry (backed up to backups/ automatically).' }),
        items.length
          ? el('div', { class: 'stack' }, checks.map(({ it, cb }) =>
            el('label', { class: 'finding', style: { cursor: 'pointer', alignItems: 'center' } }, [
              cb,
              el('div', { style: { minWidth: 0, flex: 1 } }, [
                el('div', { class: 'finding-title mono', style: { wordBreak: 'break-all' }, text: it.path }),
                el('div', { class: 'finding-body', text: `${it.kind} · ${formatBytes(it.sizeBytes)}` }),
              ]),
            ])
          ))
          : el('div', { class: 'empty-state', text: 'No matching leftover folders or shortcuts found in AppData/ProgramData/Desktop/Start Menu.' }),
        el('label', { class: 'row text-sm', style: { marginTop: '12px', cursor: 'pointer', padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-elevated)', border: '1px solid var(--border-strong)' } }, [
          permCb,
          'I agree & grant permission to remove the registry entry and recycle selected leftover files.',
        ]),
      ],
      [
        el('button', {
          class: 'btn btn-sm btn-danger',
          onClick: async () => {
            if (!permCb.checked) { toast('Please check the permission agreement checkbox first.', 'warn'); return; }
            const selectedPaths = checks.filter((c) => c.cb.checked).map((c) => c.it.path);
            const r = await apiPost('/api/apps/uninstall', { force: true, regPath: app.regPath, leftovers: selectedPaths });
            document.getElementById('detail-dialog').close();
            if (r.ok) {
              toast(`Force cleanup complete (${asArr(r.log).length} steps)`, 'ok');
              await ctx.refreshApps();
            } else toast(r.error || 'Force remove failed', 'err');
          },
        }, ['Backup & Force Remove']),
      ]
    );
  },

  exportAppsCsv() {
    const rows = ['Name,Version,Publisher,Scope,SizeBytes', ...state.installedApps.map((a) =>
      [a.name, a.version, a.publisher, a.scope, a.sizeBytes].map((v) => `"${String(v || '').replace(/"/g, '""')}"`).join(',')
    )];
    downloadFile('syslens-installed-apps.csv', rows.join('\n'), 'text/csv');
    toast('Exported installed apps CSV', 'ok');
  },

  copyInstallScript(apps, plat) {
    const cmd = buildInstallScript(apps, plat);
    ctx.copyText(cmd, `Copied ${apps.length} install commands`);
  },

  downloadInstallScript(apps, plat) {
    const cmd = buildInstallScript(apps, plat);
    downloadFile(plat === 'windows' ? 'syslens-install.ps1' : 'syslens-install.sh', cmd, 'text/plain');
    toast('Downloaded installer script', 'ok');
  },

  async runWingetInstall(apps) {
    const ids = apps.map((a) => a.winget).filter(Boolean);
    const r = await apiPost('/api/install', { ids });
    if (r.ok) toast(r.message, 'ok');
    else if (r.wingetMissing) {
      showDetailModal('winget Not Detected in PATH', [
        el('p', { text: 'Microsoft winget is not installed in PATH on this machine. Copy or download this script to install the selected apps once winget is available:' }),
        el('div', { class: 'modal-code', text: r.script }),
      ], [el('button', { class: 'btn btn-sm btn-primary', onClick: () => ctx.copyText(r.script) }, ['Copy Script'])]);
    } else toast(r.error || 'Install failed', 'err');
  },

  exportSnapshot() {
    const snap = buildCurrentSnapshot();
    snap.id = `snap-${Date.now()}`;
    snap.exportedAt = new Date().toISOString();
    downloadFile(`syslens-snapshot-${snap.platform}-${(snap.name || 'pc').replace(/[^a-z0-9]/gi, '_')}.json`, JSON.stringify(snap, null, 2), 'application/json');
    toast('Snapshot exported! Import it on your other Mac or PC to compare side-by-side.', 'ok');
  },

  importSnapshot() {
    document.getElementById('snap-import-input').click();
  },
};

function buildInstallScript(apps, plat) {
  if (plat === 'windows') {
    return ['# SysLens Bulk Installer (Windows winget)', ...apps.filter((a) => a.winget).map((a) =>
      `winget install --id ${a.winget} -e --accept-source-agreements --accept-package-agreements`
    )].join('\n');
  }
  if (plat === 'choco') {
    return ['# SysLens Bulk Installer (Chocolatey)', ...apps.filter((a) => a.choco).map((a) =>
      `choco install ${a.choco} -y`
    )].join('\n');
  }
  return ['#!/bin/bash', '# SysLens Bulk Installer (macOS Homebrew)', ...apps.filter((a) => a.brew).map((a) =>
    `brew install ${a.brew}`
  )].join('\n');
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
}

function render() {
  if (cleanupFn) { try { cleanupFn(); } catch {} cleanupFn = null; }
  const root = document.getElementById('view-root');
  updateChrome();
  switch (state.route) {
    case 'overview': cleanupFn = renderOverview(root, ctx); return;
    case 'treemap': return renderTreemap(root, ctx);
    case 'processes': return renderProcesses(root, ctx);
    case 'hardware': return renderHardware(root, ctx);
    case 'syslens-ai': cleanupFn = renderSysLensAI(root, ctx); return;
    case 'compatibility': return renderCompatibility(root, ctx);
    case 'ai-radar': return renderAiRadar(root, ctx);
    case 'compare': return renderCompare(root, ctx);
    case 'tweaks': return renderTweaks(root, ctx);
    case 'gaming': return renderGaming(root, ctx);
    case 'power': return renderPowerTuning(root, ctx);
    case 'security': return renderSecurityCenter(root, ctx);
    case 'debloat': return renderDebloatUpdates(root, ctx);
    case 'cleanup': return renderCleanup(root, ctx);
    case 'uninstaller': return renderUninstaller(root, ctx);
    case 'installer': return renderInstaller(root, ctx);
    case 'plans': return renderPlans(root, ctx);
    default: cleanupFn = renderOverview(root, ctx); return;
  }
}

async function pollLoop() {
  if (!state.live || state.paused || document.hidden) return;
  try {
    const t = await apiGet('/api/telemetry');
    pushTelemetry(t);
    if (state.route === 'overview' || state.route === 'hardware') render();
  } catch {}
}

function openCommandPalette() {
  const dlg = document.getElementById('cmd-dialog');
  const inp = document.getElementById('cmd-input');
  const listEl = document.getElementById('cmd-list');
  const driveScans = (state.telemetry?.drives || [{ id: state.info?.platform === 'macos' ? '/' : 'C:\\' }]).slice(0, 4).map((d) => ({
    label: `Scan Drive ${d.id}`,
    cat: 'Action',
    run: () => ctx.openDriveTreemap(d.id),
  }));
  const actions = [
    { label: 'Overview', cat: 'View', run: () => ctx.navigate('overview') },
    { label: 'Storage Map', cat: 'View', run: () => ctx.navigate('treemap') },
    { label: 'Task Manager', cat: 'View', run: () => ctx.navigate('processes') },
    { label: 'Hardware & Memory', cat: 'View', run: () => ctx.navigate('hardware') },
    { label: 'SysLens AI Assistant (Ctrl+J)', cat: 'Intel', run: () => ctx.navigate('syslens-ai') },
    { label: 'Customize & Quick Optimize', cat: 'System', run: () => openCustomizeModal() },
    { label: 'Account — Sign In / Sign Up', cat: 'Project', run: () => openAuthModal(ctx) },
    { label: 'System Compatibility', cat: 'Intel', run: () => ctx.navigate('compatibility') },
    { label: 'AI API Directory', cat: 'Intel', run: () => ctx.navigate('ai-radar') },
    { label: 'Windows vs macOS Comparison', cat: 'View', run: () => ctx.navigate('compare') },
    { label: 'System Tweaks', cat: 'Optimize', run: () => ctx.navigate('tweaks') },
    { label: 'Gaming Optimization', cat: 'Optimize', run: () => ctx.navigate('gaming') },
    { label: 'Power, Clocks & Boost Tuning', cat: 'Optimize', run: () => ctx.navigate('power') },
    { label: 'Security & Integrity Center', cat: 'Optimize', run: () => ctx.navigate('security') },
    { label: 'Debloat, Updates & Reminders', cat: 'Optimize', run: () => ctx.navigate('debloat') },
    { label: 'Cleanup & Health', cat: 'Optimize', run: () => ctx.navigate('cleanup') },
    { label: 'Uninstaller', cat: 'Software', run: () => ctx.navigate('uninstaller') },
    { label: 'App Installer', cat: 'Software', run: () => ctx.navigate('installer') },
    { label: 'Desktop Suite & Plans (Free vs Pro)', cat: 'Project', run: () => ctx.navigate('plans') },
    ...driveScans,
    { label: 'Pick Local Folder for Storage Map', cat: 'Action', run: () => ctx.openFolderPicker() },
    { label: 'Toggle Dark / Light Mode', cat: 'Theme', run: () => toggleTheme() },
    { label: 'Switch to Dark Mode', cat: 'Theme', run: () => applyTheme('dark') },
    { label: 'Switch to Light Mode', cat: 'Theme', run: () => applyTheme('light') },
    { label: 'Apply Safe Gaming Preset', cat: 'Optimize', run: () => ctx.applyGamingPreset('safe') },
    { label: 'Benchmark DNS Latency', cat: 'Network', run: () => { ctx.navigate('gaming'); ctx.benchmarkDns(); } },
    { label: 'Flush DNS Cache', cat: 'Network', run: () => ctx.flushDns() },
    { label: 'Refresh Process List', cat: 'Action', run: () => ctx.refreshProcesses() },
    { label: 'Rescan Cleanup Targets', cat: 'Action', run: () => { ctx.navigate('cleanup'); ctx.refreshJunk(); } },
    { label: 'Pause / Resume Live Telemetry', cat: 'System', run: () => { state.paused = !state.paused; document.getElementById('btn-pause')?.setAttribute('aria-pressed', String(state.paused)); toast(state.paused ? 'Live telemetry paused' : 'Live telemetry resumed', 'info'); } },
    { label: 'Toggle Sound Effects', cat: 'System', run: () => { state.sfxEnabled = !state.sfxEnabled; document.getElementById('btn-sfx')?.setAttribute('aria-pressed', String(state.sfxEnabled)); toast(state.sfxEnabled ? 'Sound effects enabled' : 'Sound effects muted', 'info'); } },
    { label: 'Export OS Snapshot (.json)', cat: 'Action', run: () => ctx.exportSnapshot() },
    { label: 'Import Comparison Snapshot (.json)', cat: 'Action', run: () => ctx.importSnapshot() },
    { label: 'Permissions & Privacy Check', cat: 'Project', run: () => ctx.openPermissionsModal({ firstRun: false }) },
    { label: 'Edit Exact PC Specs (RAM / VRAM)', cat: 'Intel', run: () => ctx.openSpecOverrideModal() },
    { label: 'Star SysLens on GitHub', cat: 'Project', run: () => window.open(CREATOR_CONFIG.repoUrl, '_blank', 'noopener,noreferrer') },
    { label: 'Support Creator', cat: 'Project', run: () => ctx.openSupportModal('support') },
    { label: 'Send Suggestion or Feedback', cat: 'Project', run: () => ctx.openSupportModal('suggest') },
    { label: 'Power Off Local Server', cat: 'System', run: () => triggerShutdown() },
  ];
  const drawList = () => {
    clearEl(listEl);
    const q = inp.value.trim().toLowerCase();
    actions.filter((a) => !q || a.label.toLowerCase().includes(q) || a.cat.toLowerCase().includes(q)).forEach((a) => {
      listEl.appendChild(el('button', {
        class: 'cmd-item',
        onClick: () => { dlg.close(); a.run(); },
      }, [el('span', { text: a.label }), el('span', { class: 'cmd-cat', text: a.cat })]));
    });
  };
  inp.value = '';
  inp.oninput = drawList;
  drawList();
  dlg.showModal();
  inp.focus();
}

function normalizeTheme(raw) {
  return raw === 'light' ? 'light' : 'dark';
}

function syncThemeButtons(activeTheme = normalizeTheme(document.documentElement.dataset.theme)) {
  document.querySelectorAll('.theme-opt[data-set-theme]').forEach((btn) => {
    const isActive = btn.dataset.setTheme === activeTheme;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
  const btnTheme = document.getElementById('btn-theme');
  if (btnTheme) {
    btnTheme.setAttribute('data-theme-current', activeTheme);
    if (!btnTheme.querySelector('.theme-opt')) {
      btnTheme.setAttribute('aria-label', activeTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode');
      btnTheme.title = activeTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode';
    }
  }
}

function applyTheme(theme, { silent = false } = {}) {
  const next = normalizeTheme(theme);
  document.documentElement.dataset.theme = next;
  localStorage.setItem('syslens-theme', next);
  syncThemeButtons(next);
  if (!silent) {
    playHudSfx('ok', state.sfxEnabled);
    toast(`Theme: ${next === 'light' ? 'Light Mode' : 'Dark Mode'}`, 'info');
  }
  render();
}

function toggleTheme() {
  const cur = normalizeTheme(document.documentElement.dataset.theme);
  applyTheme(cur === 'dark' ? 'light' : 'dark');
}

async function triggerShutdown() {
  const res = await showConfirm({
    title: 'Power Off SysLens Web App?',
    bodyNodes: [
      state.live
        ? 'This cleanly stops the local telemetry server process (server.ps1 / server_macos.py) and releases its port immediately.'
        : 'You are in Web Live Mode (no local server running). This will show the stopped screen.',
    ],
    okText: 'Power Off App',
  });
  if (!res.ok) return;
  if (pollTimer) clearInterval(pollTimer);
  if (state.live) {
    try { await apiPost('/api/shutdown', {}); } catch {}
  }
  state.live = false;
  document.getElementById('shutdown-screen').hidden = false;
}

function updateAccountUi() {
  const lbl = document.getElementById('btn-auth-label');
  if (lbl) {
    if (isOwnerBuild()) lbl.textContent = 'Opal · Owner';
    else if (state.user) lbl.textContent = state.user.name?.split(' ')[0] || 'Account';
    else lbl.textContent = 'Sign In';
  }
  const starBar = document.getElementById('star-bar');
  if (starBar && isOwnerBuild()) starBar.hidden = true;
}

function applyPrefs(prefs) {
  state.prefs = { ...state.prefs, ...prefs };
  try { localStorage.setItem('syslens-prefs-v1', JSON.stringify(state.prefs)); } catch {}
  document.documentElement.dataset.surface = state.prefs.surface === 'obsidian' ? '' : state.prefs.surface;
  document.documentElement.dataset.density = state.prefs.density === 'default' ? '' : state.prefs.density;
}

function openCustomizeModal() {
  const dlg = document.getElementById('detail-dialog');
  const surfSel = el('select', { class: 'select', style: { width: '100%' } }, [
    ['obsidian', 'Obsidian (Default Dark)'],
    ['carbon', 'Carbon (Pure OLED Black)'],
    ['contrast', 'High Contrast Hairlines'],
  ].map(([v, l]) => el('option', { value: v, selected: state.prefs.surface === v }, [l])));
  const denSel = el('select', { class: 'select', style: { width: '100%' } }, [
    ['compact', 'Compact Density'],
    ['default', 'Default Density'],
    ['comfortable', 'Comfortable Density'],
  ].map(([v, l]) => el('option', { value: v, selected: state.prefs.density === v }, [l])));
  const pollSel = el('select', { class: 'select', style: { width: '100%' } }, [
    ['1000', '1.0s Fast'],
    ['2500', '2.5s Balanced'],
    ['5000', '5.0s Low Power'],
    ['0', 'Manual Only'],
  ].map(([v, l]) => el('option', { value: v, selected: String(state.prefs.pollMs) === v }, [l])));

  const quickOptScript = `# SysLens One-Click Safe Optimization Pack (Windows)\n# Keeps Defender, SmartScreen & Windows Update intact!\ntry { Checkpoint-Computer -Description "SysLens Optimize" -RestorePointType "MODIFY_SETTINGS" -ErrorAction Stop } catch {}\n# Game Mode On\nreg add "HKCU\\Software\\Microsoft\\GameBar" /v AutoGameModeEnabled /t REG_DWORD /d 1 /f\n# Disable Background GameDVR\nreg add "HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\GameDVR" /v AppCaptureEnabled /t REG_DWORD /d 0 /f\n# Disable Mouse Acceleration\nreg add "HKCU\\Control Panel\\Mouse" /v MouseSpeed /t REG_SZ /d 0 /f\n# Show File Extensions\nreg add "HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced" /v HideFileExt /t REG_DWORD /d 0 /f\n# Win32 Long Paths (requires Admin)\nreg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\FileSystem" /v LongPathsEnabled /t REG_DWORD /d 1 /f\n# Update Defender Signatures\ntry { Update-MpSignature -ErrorAction SilentlyContinue } catch {}\nWrite-Host "Done! Restart Explorer or PC for full effect."`;

  const body = el('div', { class: 'stack' }, [
    el('label', { class: 'stack', style: { gap: '4px' } }, [el('span', { class: 'text-sm muted', text: 'Monochrome Surface Finish' }), surfSel]),
    el('label', { class: 'stack', style: { gap: '4px' } }, [el('span', { class: 'text-sm muted', text: 'Interface Density' }), denSel]),
    el('label', { class: 'stack', style: { gap: '4px' } }, [el('span', { class: 'text-sm muted', text: 'Telemetry Refresh Interval' }), pollSel]),
    el('div', { class: 'perm-row' }, [
      el('div', { class: 'perm-meta' }, [
        el('div', { class: 'perm-title', text: 'All-in-One Safe Optimize Script (.ps1)' }),
        el('div', { class: 'perm-desc', text: 'Game Mode, GameDVR Off, raw mouse, file extensions, long paths + Defender signature update + Restore Point.' }),
      ]),
      el('button', { type: 'button', class: 'btn btn-sm btn-primary', onClick: () => ctx.downloadText('SysLens-Quick-Optimize.ps1', quickOptScript) }, ['Download']),
    ]),
  ]);

  showDetailModal('Customize & Optimize', [body], [
    el('button', { type: 'button', class: 'btn btn-sm btn-danger', onClick: () => { localStorage.clear(); toast('Local preferences cleared — reload to reset.', 'info'); dlg.close(); } }, ['Reset Data']),
    el('button', { type: 'button', class: 'btn btn-sm btn-ghost', onClick: () => dlg.close() }, ['Cancel']),
    el('button', {
      type: 'button',
      class: 'btn btn-sm btn-primary',
      onClick: () => {
        applyPrefs({ surface: surfSel.value, density: denSel.value, pollMs: Number(pollSel.value) });
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
        if (state.live && state.prefs.pollMs > 0) pollTimer = setInterval(pollLoop, state.prefs.pollMs);
        dlg.close();
        toast('Customization saved.', 'ok');
      },
    }, ['Save']),
  ]);
}

function runBootSplash() {
  const splash = document.getElementById('boot-splash');
  if (!splash) return;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const dismiss = () => splash.classList.add('is-done');
  splash.addEventListener('click', dismiss, { once: true });
  if (reduced) { dismiss(); return; }
  const st = document.getElementById('boot-status');
  const steps = ['INITIALIZING CORE', 'BINDING TELEMETRY', 'SECURITY CHECK', 'READY'];
  steps.forEach((txt, i) => setTimeout(() => { if (st) st.textContent = txt; }, i * 240));
  setTimeout(dismiss, 1080);
}

function bindChrome() {
  const savedPrefs = loadStoredJson('syslens-prefs-v1');
  if (savedPrefs) applyPrefs(savedPrefs);
  updateAccountUi();
  runBootSplash();
  const savedTheme = localStorage.getItem('syslens-theme');
  const initialTheme = normalizeTheme(savedTheme);
  document.documentElement.dataset.theme = initialTheme;
  if (savedTheme !== initialTheme) localStorage.setItem('syslens-theme', initialTheme);
  syncThemeButtons(initialTheme);

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => ctx.navigate(btn.dataset.route));
  });
  document.getElementById('btn-menu')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.toggle('open');
  });
  const themeOpts = document.querySelectorAll('.theme-opt[data-set-theme]');
  themeOpts.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = normalizeTheme(btn.dataset.setTheme);
      if (document.documentElement.dataset.theme !== target) {
        applyTheme(target);
      } else {
        syncThemeButtons(target);
      }
    });
  });
  const btnTheme = document.getElementById('btn-theme');
  if (btnTheme && themeOpts.length === 0) {
    btnTheme.addEventListener('click', toggleTheme);
  }
  document.getElementById('btn-sfx')?.addEventListener('click', (e) => {
    state.sfxEnabled = !state.sfxEnabled;
    e.currentTarget.setAttribute('aria-pressed', String(state.sfxEnabled));
    playHudSfx('ok', state.sfxEnabled);
    toast(state.sfxEnabled ? 'Sound effects enabled' : 'Sound effects muted', 'info');
  });
  document.getElementById('btn-cmd')?.addEventListener('click', openCommandPalette);
  document.getElementById('btn-customize')?.addEventListener('click', openCustomizeModal);
  document.getElementById('btn-auth')?.addEventListener('click', () => openAuthModal(ctx));
  document.getElementById('btn-syslens-ai-fab')?.addEventListener('click', () => ctx.navigate('syslens-ai'));
  document.getElementById('btn-pause')?.addEventListener('click', (e) => {
    state.paused = !state.paused;
    e.currentTarget.setAttribute('aria-pressed', String(state.paused));
    toast(state.paused ? 'Live telemetry paused' : 'Live telemetry resumed', 'info');
  });
  document.getElementById('btn-shutdown')?.addEventListener('click', triggerShutdown);
  document.getElementById('btn-support')?.addEventListener('click', () => ctx.openSupportModal('support'));
  document.getElementById('btn-permissions')?.addEventListener('click', () => ctx.openPermissionsModal({ firstRun: false }));
  document.getElementById('btn-suggest')?.addEventListener('click', () => ctx.openSupportModal('suggest'));
  document.getElementById('star-bar-support')?.addEventListener('click', () => ctx.openSupportModal('support'));
  const starBar = document.getElementById('star-bar');
  if (starBar && !isOwnerBuild() && !localStorage.getItem('syslens-starbar-dismissed')) {
    starBar.hidden = false;
  }
  document.getElementById('star-bar-dismiss')?.addEventListener('click', () => {
    if (starBar) starBar.hidden = true;
    localStorage.setItem('syslens-starbar-dismissed', '1');
  });
  document.getElementById('btn-export-snap')?.addEventListener('click', () => ctx.exportSnapshot());
  document.getElementById('detail-close')?.addEventListener('click', () => document.getElementById('detail-dialog')?.close());
  document.getElementById('btn-retry-connect')?.addEventListener('click', async () => {
    document.getElementById('shutdown-screen').hidden = true;
    await initWebLiveMode();
    render();
  });

  // Close command palette on backdrop click
  document.getElementById('cmd-dialog').addEventListener('click', (e) => {
    if (e.target.id === 'cmd-dialog') e.target.close();
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openCommandPalette();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
      e.preventDefault();
      ctx.navigate('syslens-ai');
    } else if (e.key === 'Escape' && state.treemapFullscreen) {
      state.treemapFullscreen = false;
      render();
    }
  });

  // Local browser folder picker fallback (works even in demo mode!)
  document.getElementById('dir-fallback-input').addEventListener('change', (e) => {
    const files = e.target.files;
    if (!files || !files.length) return;
    state.scan = scanFileListToTree(files);
    state.treemapStack = [state.scan.tree];
    state.selectedNode = null;
    state.route = 'treemap';
    toast(`Mapped ${files.length.toLocaleString()} local files in ${state.scan.scanMs}ms`, 'ok');
    render();
  });

  // Snapshot JSON import for cross-OS Win vs Mac comparison
  document.getElementById('snap-import-input').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const snap = JSON.parse(await f.text());
      if (!snap.name || !snap.scores) throw new Error('Invalid SysLens snapshot format');
      state.importedSnapshots.push(snap);
      state.compareB = snap.id;
      toast(`Imported "${snap.name}" for comparison!`, 'ok');
      ctx.navigate('compare');
    } catch (err) {
      toast(`Snapshot import failed: ${err.message}`, 'err');
    }
    e.target.value = '';
  });
}

async function init() {
  bindChrome();
  loadGitHubStars();
  // Relative path works both on localhost AND GitHub Pages subpath (/syslens/)
  apiGet('./data/winutil-apps.json').then((d) => { state.winutilApps = asArr(d); }).catch(() => {});
  apiGet('./data/dns-profiles.json').then((d) => { state.dnsProfiles = asArr(d); }).catch(() => {});
  try {
    const info = await apiGet('/api/info');
    state.live = true;
    state.info = info;
    state.installerPlatform = info.platform === 'macos' ? 'macos' : 'windows';
    state.scanPath = info.platform === 'macos' ? '/' : 'C:\\';
    const [tel, procs, tweaks, junk, apps] = await Promise.allSettled([
      apiGet('/api/telemetry'),
      apiGet('/api/processes'),
      apiGet('/api/tweaks'),
      apiGet('/api/junk'),
      apiGet('/api/apps'),
    ]);
    if (tel.status === 'fulfilled') pushTelemetry(tel.value);
    if (procs.status === 'fulfilled') {
      state.processes = asArr(procs.value.processes);
      state.totalMemBytes = procs.value.totalMemoryBytes || 0;
    }
    if (tweaks.status === 'fulfilled') state.tweaks = asArr(tweaks.value.tweaks);
    if (junk.status === 'fulfilled') state.junk = asArr(junk.value.items);
    if (apps.status === 'fulfilled') state.installedApps = asArr(apps.value.apps);
    apiGet('/api/startup').then((s) => { state.startupApps = asArr(s.items); }).catch(() => {});
    apiGet('/api/tweaks/backups').then((b) => { state.tweakBackups = asArr(b.backups); }).catch(() => {});
    // Also grab a slightly second telemetry sample quickly so sparklines start alive
    setTimeout(async () => {
      try { pushTelemetry(await apiGet('/api/telemetry')); if (state.route === 'overview') render(); } catch {}
    }, 600);
    pollTimer = setInterval(pollLoop, 2500);
  } catch {
    await initWebLiveMode();
  }
  render();
  if (!state.live && !state.consent && !isOwnerBuild()) {
    setTimeout(() => ctx.openPermissionsModal({ firstRun: true }), 1150);
  }
}

init();
