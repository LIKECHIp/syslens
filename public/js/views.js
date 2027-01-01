// SysLens View Renderers (Monochrome Luxury Minimal Edition)
import {
  CATEGORY_META,
  CREATOR_CONFIG,
  INSTALL_PRESETS,
  OS_ARCHITECTURE_MATRIX,
  REFERENCE_PROFILES,
  clearEl,
  el,
  formatBytes,
  formatSpeed,
  formatUptime,
} from './data.js';
import { TreemapRenderer, getMonoCategoryTone } from './treemap.js';
import { drawMultiLineChart, drawRadarChart, drawRingGauge } from './charts.js';
import { buildArcReactorCore, buildHudDial, buildRadarScope } from './hud-widgets.js';
import { mountCore3D } from './core3d.js';
import { buildSmartAdvisor } from './modules-pro.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const ICON_PATHS = {
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
  maximize: 'M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3',
  minimize: 'M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7',
  refresh: 'M21 12a9 9 0 1 1-2.64-6.36L21 8M21 3v5h-5',
  volume: 'M11 5 6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07',
  x: 'M18 6 6 18M6 6l12 12',
  check: 'M20 6 9 17l-5-5',
  copy: 'M9 9h11a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
  external: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3',
  download: 'M12 3v12m0 0-4-4m4 4 4-4M4 19h16',
  archive: 'M21 8v13H3V8M1 3h22v5H1zM10 12h4',
  activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
  'arrow-left': 'M19 12H5M12 19l-7-7 7-7',
  'arrow-right': 'M5 12h14M12 5l7 7-7 7',
  'chevron-right': 'M9 18l6-6-6-6',
  'chevron-up': 'M18 15l-6-6-6 6',
  'chevron-down': 'M6 9l6 6 6-6',
  undo: 'M3 7v6h6M3 13a9 9 0 1 0 3-6.7L3 7',
};

export function svgIcon(name, size = 13) {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', String(size));
  s.setAttribute('height', String(size));
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.5');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  s.style.flexShrink = '0';
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', ICON_PATHS[name] || ICON_PATHS.file);
  s.appendChild(p);
  return s;
}

function computeHealthScore(state) {
  const t = state.telemetry;
  if (!t) return { score: 80, findings: [] };
  let score = 100;
  const findings = [];
  const ramPct = t.memory.loadPct || 0;
  const cpuPct = t.cpu.usagePct || 0;
  const commitPct = t.memory.commitLimitBytes > 0 ? (t.memory.commitTotalBytes / t.memory.commitLimitBytes) * 100 : 0;

  if (ramPct >= 88) {
    score -= 22;
    findings.push({ sev: 'high', title: `High memory pressure (${ramPct}%)`, body: 'Physical RAM is nearly full. Inspect Task Manager to close heavy background apps.' });
  } else if (ramPct >= 75) {
    score -= 10;
    findings.push({ sev: 'med', title: `Elevated memory usage (${ramPct}%)`, body: `${formatBytes(t.memory.availBytes)} free. Heavy workloads may spill to virtual memory.` });
  } else {
    findings.push({ sev: 'ok', title: `Healthy memory headroom (${ramPct}%)`, body: `${formatBytes(t.memory.availBytes)} physically available.` });
  }

  if (cpuPct >= 85) {
    score -= 18;
    findings.push({ sev: 'high', title: `High CPU utilization (${cpuPct.toFixed(0)}%)`, body: 'Open Task Manager to identify processes driving load.' });
  } else if (cpuPct >= 60) {
    score -= 8;
    findings.push({ sev: 'med', title: `Moderate CPU load (${cpuPct.toFixed(0)}%)`, body: 'Sustained load can affect responsiveness and frame pacing.' });
  }

  if (commitPct >= 80) {
    score -= 14;
    findings.push({ sev: 'med', title: `High virtual commit (${commitPct.toFixed(0)}%)`, body: `${formatBytes(t.memory.commitTotalBytes)} committed of ${formatBytes(t.memory.commitLimitBytes)}. Review sizing under Hardware & Memory.` });
  }

  for (const d of (t.drives || [])) {
    if (d.usedPct >= 90) {
      score -= 16;
      findings.push({ sev: 'high', title: `Volume ${d.id} critically full (${d.usedPct}%)`, body: `${formatBytes(d.freeBytes)} left. SSD write performance drops above 90% capacity.` });
    } else if (d.usedPct >= 80) {
      score -= 6;
      findings.push({ sev: 'med', title: `Volume ${d.id} filling up (${d.usedPct}%)`, body: `${formatBytes(d.freeBytes)} remaining. Inspect with Storage Map.` });
    }
  }

  const gameMode = (state.tweaks || []).find((x) => x.id === 'game_mode');
  if (gameMode && !gameMode.applied) {
    score -= 4;
    findings.push({ sev: 'low', title: 'Game Mode disabled', body: 'Enable Windows Game Mode in Gaming Optimization to suppress background updates.' });
  }

  return { score: Math.max(15, Math.min(100, Math.round(score))), findings };
}

function buildPageHeader(title, sub, actions = []) {
  return el('div', { class: 'page-head' }, [
    el('div', {}, [
      el('h1', { class: 'page-title', text: title }),
      el('p', { class: 'page-sub', text: sub }),
    ]),
    actions.length ? el('div', { class: 'head-actions' }, actions) : null,
  ]);
}

function sevColor(sev) {
  return { high: 'var(--mono-1)', med: 'var(--mono-2)', ok: 'var(--mono-3)', low: 'var(--mono-4)' }[sev] || 'var(--mono-2)';
}

function safetyBadge(safety) {
  const cls = safety === 'Safe' ? 'badge-safe' : safety === 'Caution' ? 'badge-caution' : 'badge-advanced';
  return el('span', { class: `badge ${cls}`, text: safety });
}

function memoryPressureBlock(mem, gpuSharedBytes = 0) {
  const total = mem.totalBytes || 1;
  const usedPct = Math.min(100, ((mem.usedBytes || 0) / total) * 100);
  const commitRatio = mem.commitLimitBytes > 0 ? Math.min(100, ((mem.commitTotalBytes || 0) / mem.commitLimitBytes) * 100) : 0;
  const availPct = Math.max(0, 100 - usedPct);
  const swapOver = Math.max(0, (mem.commitTotalBytes || 0) - (mem.usedBytes || 0));
  const swapBarPct = Math.min(availPct, (swapOver / total) * 100);
  const status = mem.loadPct >= 85 ? 'High Pressure' : mem.loadPct >= 65 ? 'Moderate' : 'Normal';

  return el('div', { style: { marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' } }, [
    el('div', { class: 'spread text-sm', style: { marginBottom: '7px' } }, [
      el('span', { style: { color: 'var(--text-secondary)', fontWeight: '500' }, text: 'Memory Pressure' }),
      el('span', { class: 'num', style: { color: 'var(--text-primary)', fontWeight: '500' }, text: `${status} · ${mem.loadPct || 0}%` }),
    ]),
    el('div', { class: 'meter-stack' }, [
      el('div', { class: 'meter-seg', style: { width: `${usedPct}%`, background: 'var(--mono-1)' }, title: `Active Physical RAM: ${formatBytes(mem.usedBytes || 0)}` }),
      swapBarPct > 0 ? el('div', { class: 'meter-seg', style: { width: `${swapBarPct}%`, background: 'var(--mono-4)' }, title: `Commit Overhead: ${formatBytes(swapOver)}` }) : null,
      el('div', { class: 'meter-seg', style: { width: `${Math.max(0, availPct - swapBarPct)}%`, background: 'var(--bg-elevated)' }, title: `Available: ${formatBytes(mem.availBytes || 0)}` }),
    ]),
    el('div', { class: 'row text-sm muted num', style: { marginTop: '7px', gap: '16px', flexWrap: 'wrap' } }, [
      el('span', { text: `Active ${formatBytes(mem.usedBytes || 0)}` }),
      el('span', { text: `Commit ${formatBytes(mem.commitTotalBytes || 0)} (${commitRatio.toFixed(0)}%)` }),
      el('span', { text: `Available ${formatBytes(mem.availBytes || 0)}` }),
      gpuSharedBytes > 0 ? el('span', { text: `Shared GPU ~${formatBytes(gpuSharedBytes, 0)}` }) : null,
    ]),
  ]);
}

/* ========================= 1. OVERVIEW ========================= */
export function renderOverview(root, ctx) {
  const { state } = ctx;
  clearEl(root);
  const info = state.info || {};
  const t = state.telemetry;
  const mem = t?.memory || {};
  const health = computeHealthScore(state);
  const cpuPct = t?.cpu?.usagePct ?? 0;
  const ramPct = mem.loadPct ?? 0;
  const commitPct = mem.commitLimitBytes > 0 ? (mem.commitTotalBytes / mem.commitLimitBytes) * 100 : 0;
  const primaryGpu = (info.gpus && info.gpus[0]) || { name: 'Integrated GPU', dedicatedMB: 0 };
  const primaryDrive = (t?.drives && t.drives[0]) || { id: 'C:\\', usedPct: 0, freeBytes: 0, totalBytes: 0 };
  const pullers = t?.topPullers || [];
  const totalRam = mem.totalBytes || 1;
  const scoreColor = health.score >= 80 ? 'var(--mono-1)' : health.score >= 60 ? 'var(--mono-2)' : 'var(--mono-3)';
  const summaryLine = health.score >= 85
    ? `All systems nominal. CPU ${cpuPct.toFixed(0)}%, memory ${ramPct}% with ${formatBytes(mem.availBytes || 0)} available.`
    : `${health.findings[0]?.title || 'Elevated load detected'}. Review Storage Map or Task Manager to free headroom.`;

  const powerPlan = info.powerPlan && info.powerPlan !== 'Unknown' ? info.powerPlan : null;
  const battery = info.battery?.present ? info.battery : null;

  if (!state.live) {
    root.appendChild(el('div', { class: 'banner banner-warn' }, [
      el('span', { text: 'Web Live Mode — Showing real browser-detected CPU, GPU, RAM, storage quota, network & battery. Browsers sandbox direct Registry, process kill, and disk deletion; download the source files to run full OS control or build your own version.' }),
      el('div', { class: 'row' }, [
        el('a', { class: 'btn btn-sm btn-primary', href: CREATOR_CONFIG.zipUrl, target: '_blank', rel: 'noopener noreferrer' }, ['Download Source']),
        el('button', { class: 'btn btn-sm', onClick: () => ctx.openFolderPicker() }, ['Scan Real Folder']),
      ]),
    ]));
  }

  const arcCore = buildArcReactorCore(health.score, health.score >= 80 ? 'Optimal' : health.score >= 60 ? 'Advisory' : 'High Load', scoreColor);
  const core3dCanvas = el('canvas', { class: 'core3d-canvas', 'aria-label': 'Interactive 3D system hardware core — drag to rotate' });
  const advisorTips = buildSmartAdvisor(state);
  const heroAskInput = el('input', {
    class: 'jarvis-hero-input',
    type: 'text',
    placeholder: 'Tell SysLens AI what to do — e.g. "benchmark dns", "switch to light mode", "boost FPS"',
    autocomplete: 'off',
  });

  root.appendChild(el('section', { class: 'hero-bento' }, [
    el('div', { class: 'hero-bento-left' }, [
      el('div', { class: 'hero-eyebrow', text: `${info.hostname || 'Local'} · ${info.arch || '64-bit'} · Up ${formatUptime(t?.uptimeSec || info.uptimeSec)}` }),
      el('h1', { class: 'hero-bento-title', text: info.cpuName || 'SysLens Command Deck' }),
      el('p', { class: 'hero-msg', text: summaryLine }),
      el('form', {
        class: 'jarvis-hero-form',
        onSubmit: (e) => {
          e.preventDefault();
          const val = heroAskInput.value.trim() || 'status';
          state.aiPendingPrompt = val;
          ctx.navigate('syslens-ai');
        },
      }, [
        heroAskInput,
        el('button', { type: 'submit', class: 'btn btn-sm btn-primary' }, ['Ask SysLens AI']),
      ]),
      el('div', { class: 'hero-tags' }, [
        el('span', { class: 'bento-stamp', text: info.osName || 'OS' }),
        el('span', { class: 'bento-stamp', text: primaryGpu.name }),
        el('span', { class: 'bento-stamp num', text: `${t?.counts?.processes || 0} active` }),
        info.screenInfo ? el('span', { class: 'bento-stamp num', text: info.screenInfo }) : null,
        powerPlan ? el('span', { class: 'bento-stamp', text: `Power: ${powerPlan}` }) : null,
        battery ? el('span', { class: 'bento-stamp num', text: `Battery ${battery.percent}%${battery.charging ? ' · AC' : ''}` }) : null,
      ]),
      el('div', { class: 'row', style: { marginTop: '6px' } }, [
        el('button', { class: 'btn btn-primary btn-sm', onClick: () => (state.live ? ctx.navigate('treemap') : ctx.openFolderPicker()) }, ['Scan Storage']),
        el('button', { class: 'btn btn-sm', onClick: () => ctx.navigate('power') }, ['Power & Clocks']),
        el('button', { class: 'btn btn-sm', onClick: () => ctx.navigate('security') }, ['Security']),
        el('button', { class: 'btn btn-sm', onClick: () => ctx.navigate('debloat') }, ['Debloat & Updates']),
        el('button', { class: 'btn btn-sm btn-ghost', onClick: () => ctx.navigate('plans') }, ['Pro — $19 Once']),
        el('button', { class: 'btn btn-sm btn-ghost', title: 'Read summary aloud', onClick: () => ctx.speakBriefing(summaryLine) }, [svgIcon('volume', 13), 'Briefing']),
      ]),
    ]),
    el('div', { class: 'hero-bento-right' }, [
      core3dCanvas,
      el('div', { class: 'core3d-overlay' }, [
        el('div', { class: 'core3d-score' }, [
          el('span', { class: 'core3d-lbl', text: 'HEALTH' }),
          el('span', { class: 'core3d-val num', style: { color: scoreColor }, text: `${health.score}` }),
        ]),
        el('span', { class: 'core3d-hint', text: 'Drag 3D core to orbit' }),
      ]),
    ]),
  ]));

  // Smart SysLens Advisor Bento Strip
  if (advisorTips.length) {
    root.appendChild(el('section', { class: 'advisor-grid', 'aria-label': 'Smart system recommendations' }, advisorTips.map((tip) =>
      el('article', { class: 'advisor-card' }, [
        el('div', { class: 'advisor-tag', text: tip.tag }),
        el('div', { class: 'advisor-title', text: tip.title }),
        el('div', { class: 'advisor-body', text: tip.body }),
        el('button', {
          class: 'btn btn-sm btn-ghost advisor-cta',
          onClick: () => (tip.action === 'override' ? ctx.openSpecOverrideModal() : ctx.navigate(tip.route)),
        }, [tip.cta, svgIcon('arrow-right', 12)]),
      ])
    )));
  }

  // Secondary compact health/memory radar strip
  const radarScope = buildRadarScope(pullers, totalRam);
  root.appendChild(el('section', { class: 'hero-deck', style: { marginTop: '0' } }, [
    el('div', { class: 'hero-core-card' }, [
      arcCore,
      el('div', { class: 'hero-info' }, [
        el('div', { class: 'hero-eyebrow', text: 'SYSTEM POSTURE & OPTIMIZATION SUITE' }),
        el('div', { class: 'row', style: { marginTop: '4px' } }, [
          el('button', { class: 'btn btn-sm', onClick: () => ctx.navigate('gaming') }, ['Gaming Mode']),
          el('button', { class: 'btn btn-sm', onClick: () => ctx.navigate('tweaks') }, ['45 Tweaks']),
          el('button', { class: 'btn btn-sm', onClick: () => ctx.navigate('installer') }, ['App Bundler']),
          el('button', { class: 'btn btn-sm', onClick: () => ctx.navigate('compatibility') }, ['Compatibility']),
          el('button', { class: 'btn btn-sm', onClick: () => ctx.navigate('ai-radar') }, ['AI APIs']),
        ]),
      ]),
    ]),
    el('div', { class: 'radar-card' }, [
      el('div', { class: 'radar-meta' }, [
        el('div', { class: 'radar-title', text: 'Memory Allocation' }),
        el('div', { class: 'muted text-sm', text: 'Top active processes' }),
        el('div', { class: 'radar-list' }, pullers.slice(0, 5).map((p) => {
          const pct = Math.min(100, (p.wsBytes / totalRam) * 100);
          return el('div', { class: 'radar-row' }, [
            el('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: pct > 12 ? 'var(--text-primary)' : pct > 6 ? 'var(--text-secondary)' : 'var(--text-muted)', fontWeight: pct > 12 ? '600' : '400' }, text: p.name }),
            el('span', { class: 'num muted', text: formatBytes(p.wsBytes, 0) }),
          ]);
        })),
      ]),
      radarScope,
    ]),
  ]));

  root.appendChild(el('section', { class: 'dial-grid', 'aria-label': 'Core telemetry' }, [
    buildHudDial(cpuPct, 'var(--mono-1)', 'CPU', `${cpuPct.toFixed(0)}%`, 'Processor', `${info.cpuCores || 0} cores`, `${t?.counts?.threads || 0} threads`),
    buildHudDial(ramPct, 'var(--mono-2)', 'RAM', `${ramPct}%`, 'Memory', formatBytes(mem.usedBytes || 0), formatBytes(mem.totalBytes || 0)),
    buildHudDial(commitPct, 'var(--mono-3)', 'COMMIT', `${commitPct.toFixed(0)}%`, 'Virtual Memory', formatBytes(mem.commitTotalBytes || 0), `Page ${formatBytes(mem.virtualPagefileBytes || 0, 0)}`),
    buildHudDial(primaryDrive.usedPct || 0, 'var(--mono-4)', primaryDrive.id || 'C:\\', `${(primaryDrive.usedPct || 0).toFixed(0)}%`, 'Primary Volume', `VRAM ${primaryGpu.dedicatedMB || 0} MB`, `${formatBytes(primaryDrive.freeBytes || 0, 0)} free`),
  ]));

  const mainChart = el('canvas', { class: 'chart-canvas', style: { height: '190px' }, 'aria-label': 'Resource history chart' });

  root.appendChild(el('div', { class: 'grid-2-1' }, [
    el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: 'Resource History' }),
        el('span', { class: 'card-meta num', text: `${state.history.cpu.length} samples · 2.5s` }),
      ]),
      mainChart,
      memoryPressureBlock(mem, t?.gpu?.sharedAvailBytes || 0),
    ]),
    el('section', { class: 'card stack' }, [
      el('div', { class: 'card-head', style: { marginBottom: '2px' } }, [
        el('h2', { class: 'card-title', text: 'Activity Log' }),
        el('span', { class: 'card-meta num', text: `${(state.logs || []).length} events` }),
      ]),
      el('div', { class: 'hud-console' }, (state.logs || []).slice(-6).reverse().map((l) =>
        el('div', { class: 'console-line' }, [
          el('span', { class: 'console-ts', text: l.ts }),
          el('span', { class: `console-tag${l.level === 'warn' ? ' warn' : ''}`, text: l.tag }),
          el('span', { text: l.msg }),
        ])
      )),
      el('div', { class: 'finding-list', style: { marginTop: '4px' } }, health.findings.slice(0, 2).map((f) =>
        el('div', { class: 'finding' }, [
          el('span', { class: 'finding-dot', style: { background: sevColor(f.sev) } }),
          el('div', {}, [
            el('div', { class: 'finding-title', text: f.title }),
            el('div', { class: 'finding-body', text: f.body }),
          ]),
        ])
      )),
    ]),
  ]));

  const drivesEl = el('div', { class: 'stack' }, (t?.drives || []).map((d) => {
    const col = d.usedPct >= 90 ? 'var(--mono-1)' : d.usedPct >= 75 ? 'var(--mono-2)' : 'var(--mono-3)';
    return el('div', { style: { padding: '12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' } }, [
      el('div', { class: 'spread', style: { marginBottom: '8px' } }, [
        el('div', {}, [el('strong', { text: `${d.id} ` }), el('span', { class: 'muted text-sm', text: `${d.label} · ${d.fs}` })]),
        el('button', { class: 'btn btn-sm btn-ghost', onClick: () => (state.live ? ctx.openDriveTreemap(d.id) : ctx.openFolderPicker()) }, [state.live ? 'Inspect' : 'Pick Folder', svgIcon('chevron-right', 12)]),
      ]),
      el('div', { class: 'meter meter-lg' }, [el('div', { class: 'meter-fill', style: { width: `${Math.min(100, d.usedPct)}%`, background: col } })]),
      el('div', { class: 'spread text-sm muted', style: { marginTop: '6px' } }, [
        el('span', { class: 'num', text: `${formatBytes(d.usedBytes)} used (${d.usedPct}%)` }),
        el('span', { class: 'num', text: `${formatBytes(d.freeBytes)} free` }),
      ]),
    ]);
  }));

  const pullTable = el('div', { class: 'table-wrap' }, [
    el('table', { class: 'data-table' }, [
      el('thead', {}, el('tr', {}, [
        el('th', { text: 'Process' }),
        el('th', { class: 'right', text: 'PID' }),
        el('th', { class: 'right', text: 'Memory' }),
        el('th', { class: 'right', text: 'Share' }),
        el('th', { class: 'right', text: '' }),
      ])),
      el('tbody', {}, pullers.slice(0, 6).map((p) => {
        const pct = Math.min(100, (p.wsBytes / totalRam) * 100);
        return el('tr', {}, [
          el('td', {}, el('span', { class: 'cell-primary', text: p.name })),
          el('td', { class: 'right num muted', text: p.pid }),
          el('td', { class: 'right num', text: formatBytes(p.wsBytes) }),
          el('td', { class: 'right' }, el('div', { class: 'pull-bar' }, [
            el('div', { class: 'pull-track' }, el('div', { class: 'pull-fill', style: { width: `${Math.max(2, pct)}%`, background: pct > 15 ? 'var(--mono-1)' : pct > 7 ? 'var(--mono-2)' : 'var(--mono-3)' } })),
            el('span', { class: 'num muted', style: { width: '36px' }, text: `${pct.toFixed(1)}%` }),
          ])),
          el('td', { class: 'right' }, state.live ? el('button', { class: 'btn btn-sm btn-ghost', disabled: p.pid <= 4, onClick: () => ctx.confirmKillProcess(p) }, ['End']) : el('span', { class: 'muted text-sm', text: 'Tab' })),
        ]);
      })),
    ]),
  ]);

  root.appendChild(el('div', { class: 'grid-1-2' }, [
    el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: 'Storage Volumes' }),
        el('span', { class: 'card-meta num', text: `Net ${formatSpeed(t?.network?.rxBps || 0)}` }),
      ]),
      drivesEl,
    ]),
    el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: 'Top Memory' }),
        el('button', { class: 'btn btn-sm btn-ghost', onClick: () => ctx.navigate('processes') }, ['Task Manager', svgIcon('arrow-right', 12)]),
      ]),
      pullTable,
    ]),
  ]));

  const destroy3D = mountCore3D(core3dCanvas, () => ({
    cpuPct: state.telemetry?.cpu?.usagePct ?? cpuPct,
    ramPct: state.telemetry?.memory?.loadPct ?? ramPct,
  }));

  requestAnimationFrame(() => {
    drawMultiLineChart(mainChart, [
      { label: 'CPU %', color: 'var(--mono-1)', values: state.history.cpu, fill: true, dash: [] },
      { label: 'RAM %', color: 'var(--mono-3)', values: state.history.ram, dash: [6, 4] },
      { label: 'Commit %', color: 'var(--mono-4)', values: state.history.commit, dash: [2, 3] },
    ], { height: 190, maxVal: 100, unit: '%' });
  });
  return destroy3D;
}

/* ========================= 2. STORAGE MAP (TREEMAP) ========================= */
export function renderTreemap(root, ctx) {
  const { state } = ctx;
  clearEl(root);

  const drives = state.telemetry?.drives || [{ id: 'C:\\' }];
  const scan = state.scan;
  const activeNode = state.treemapStack.length ? state.treemapStack[state.treemapStack.length - 1] : scan?.tree;
  const pathInput = el('input', {
    class: 'input mono',
    type: 'text',
    value: state.scanPath || drives[0]?.id || 'C:\\',
    placeholder: 'e.g. C:\\ or /Users/you',
    style: { minWidth: '170px' },
    'aria-label': 'Path to scan',
  });
  const depthSel = el('select', { class: 'select', 'aria-label': 'Scan depth' }, [
    el('option', { value: '3', selected: state.scanDepth === 3 }, ['Depth 3 (Fast)']),
    el('option', { value: '4', selected: state.scanDepth === 4 }, ['Depth 4 (Balanced)']),
    el('option', { value: '5', selected: state.scanDepth === 5 }, ['Depth 5 (Deep)']),
  ]);
  depthSel.addEventListener('change', () => { state.scanDepth = Number(depthSel.value); });

  const shell = el('div', { class: `treemap-shell${state.treemapFullscreen ? ' fullscreen' : ''}` });
  const doScan = (p) => { state.scanPath = p; ctx.runDiskScan(p, state.scanDepth); };

  if (!state.treemapFullscreen) {
    root.appendChild(buildPageHeader(
      'Storage Map',
      'Proportional space allocation across folders and files. Double-click any folder to drill in.',
      [
        el('button', { class: 'btn', onClick: () => ctx.openFolderPicker() }, ['Pick Folder']),
        el('button', { class: 'btn btn-primary', onClick: () => { state.treemapFullscreen = true; ctx.render(); } }, [svgIcon('maximize', 13), 'Full Screen']),
      ]
    ));
  }

  const driveButtons = state.live ? drives.map((d) =>
    el('button', {
      class: `pill${state.scanPath === d.id ? ' active' : ''}`,
      onClick: () => doScan(d.id),
      text: `${d.id}${d.freeBytes ? ` · ${formatBytes(d.freeBytes, 0)} free` : ''}`,
    })
  ) : [];

  shell.appendChild(el('div', { class: 'treemap-toolbar' }, [
    el('div', { class: 'treemap-controls' }, [
      ...driveButtons,
      state.live ? pathInput : null,
      depthSel,
      state.live
        ? el('button', { class: `btn btn-sm${state.treemapFullscreen ? ' btn-primary' : ''}`, disabled: state.scanning, onClick: () => doScan(pathInput.value.trim()) }, [state.scanning ? 'Scanning…' : 'Scan'])
        : el('button', { class: 'btn btn-sm btn-primary', disabled: state.scanning, onClick: () => ctx.openFolderPicker() }, [svgIcon('folder', 12), state.scanning ? 'Scanning…' : 'Select Folder / Drive']),
    ]),
    el('div', { class: 'treemap-controls' }, [
      state.treemapStack.length > 1
        ? el('button', { class: 'btn btn-sm', onClick: () => { state.treemapStack.pop(); ctx.render(); } }, [svgIcon('arrow-left', 12), 'Up'])
        : null,
      el('button', {
        class: 'btn btn-sm btn-ghost',
        onClick: () => { state.treemapFullscreen = !state.treemapFullscreen; ctx.render(); },
      }, [svgIcon(state.treemapFullscreen ? 'minimize' : 'maximize', 12), state.treemapFullscreen ? 'Exit' : 'Expand']),
    ]),
  ]));

  // DaisyDisk-style ellipsis-collapsed breadcrumb with hover size/count tooltips
  const crumbs = state.treemapStack.length ? state.treemapStack : (scan?.tree ? [scan.tree] : []);
  const crumbItems = [];
  if (crumbs.length > 5) {
    crumbItems.push({ node: crumbs[0], idx: 0 });
    crumbItems.push({ ellipsis: true, hidden: crumbs.slice(1, crumbs.length - 3) });
    for (let i = crumbs.length - 3; i < crumbs.length; i++) crumbItems.push({ node: crumbs[i], idx: i });
  } else {
    crumbs.forEach((n, idx) => crumbItems.push({ node: n, idx }));
  }

  shell.appendChild(el('div', { class: 'spread' }, [
    el('div', { class: 'breadcrumbs', 'aria-label': 'Folder path' }, crumbItems.flatMap((entry, i) => {
      const out = [];
      if (i > 0) out.push(el('span', { class: 'crumb-sep' }, [svgIcon('chevron-right', 11)]));
      if (entry.ellipsis) {
        const lastHidden = entry.hidden[entry.hidden.length - 1];
        out.push(el('button', {
          class: 'crumb',
          text: '…',
          title: entry.hidden.map((h) => `${h.name} (${formatBytes(h.size)})`).join('\n'),
          onClick: () => { state.treemapStack = state.treemapStack.slice(0, crumbs.indexOf(lastHidden) + 1); ctx.render(); },
        }));
      } else {
        const n = entry.node;
        const isLast = entry.idx === crumbs.length - 1;
        out.push(el('button', {
          class: `crumb${isLast ? ' current' : ''}`,
          text: n.name,
          title: `${n.path}\n${formatBytes(n.size)}${n.fileCount ? ` · ${n.fileCount.toLocaleString()} files` : ''}`,
          onClick: () => { state.treemapStack = state.treemapStack.slice(0, entry.idx + 1); ctx.render(); },
        }));
      }
      return out;
    })),
    scan ? el('div', { class: 'text-sm muted num' }, [
      `${scan.totalFiles.toLocaleString()} files · ${formatBytes(scan.tree?.size || 0)} · ${scan.scanMs}ms`,
      scan.skipped ? ` · ${scan.skipped} skipped` : '',
      scan.truncated ? ' · truncated' : '',
      scan.localOnly ? ' · read-only' : '',
    ]) : null,
  ]));

  let renderer = null;
  const legendStrip = el('div', { class: 'legend-strip' });
  const renderLegend = () => {
    clearEl(legendStrip);
    const cats = Object.entries(scan?.categories || {}).sort((a, b) => b[1].bytes - a[1].bytes);
    for (const [key, val] of cats) {
      const meta = CATEGORY_META[key] || CATEGORY_META.other;
      const tone = getMonoCategoryTone(key);
      const isActive = state.treemapFilter === key;
      const isDim = state.treemapFilter && !isActive;
      legendStrip.appendChild(el('button', {
        class: `legend-chip${isActive ? ' active' : ''}${isDim ? ' dimmed' : ''}`,
        onClick: () => {
          state.treemapFilter = renderer ? renderer.setFilter(key) : null;
          renderLegend();
        },
      }, [
        el('span', { class: 'swatch', style: { background: tone.swatch } }),
        el('span', { text: meta.label }),
        el('span', { class: 'num muted', text: formatBytes(val.bytes, 1) }),
      ]));
    }
    if (state.treemapFilter) {
      legendStrip.appendChild(el('button', {
        class: 'legend-chip',
        onClick: () => { state.treemapFilter = null; if (renderer) { renderer.filterCategory = null; renderer.draw(); } renderLegend(); },
      }, ['Clear', svgIcon('x', 11)]));
    }
  };
  renderLegend();
  shell.appendChild(legendStrip);

  const canvas = el('canvas', { class: 'treemap-canvas', 'aria-label': 'Interactive disk treemap' });
  const stage = el('div', { class: 'treemap-stage' }, [
    canvas,
    state.scanning ? el('div', { class: 'treemap-empty' }, [
      el('strong', { style: { color: 'var(--text-primary)', fontSize: '14px' }, text: `Scanning ${state.scanPath}…` }),
      el('span', { class: 'text-sm muted', text: 'Mapping real directory structure and largest files.' }),
    ]) : (!scan ? el('div', { class: 'treemap-empty' }, [
      svgIcon('folder', 28),
      el('strong', { style: { color: 'var(--text-primary)', fontSize: '15px' }, text: 'Select a real folder or drive to map storage' }),
      el('span', { class: 'text-sm muted', style: { maxWidth: '420px', textAlign: 'center' }, text: 'Uses the browser File System Access API — zero files are uploaded anywhere. On Chrome/Edge, grant write access to delete files directly.' }),
      el('button', { class: 'btn btn-primary', style: { marginTop: '8px' }, onClick: () => ctx.openFolderPicker() }, [svgIcon('folder', 13), 'Select Folder / Drive']),
    ]) : null),
  ]);
  shell.appendChild(stage);

  const inspectorSlot = el('div');
  const renderInspector = () => {
    clearEl(inspectorSlot);
    const sel = state.selectedNode;
    if (!sel) {
      inspectorSlot.appendChild(el('div', { class: 'inspector-bar' }, [
        el('span', { class: 'muted text-sm', text: 'Select a tile to inspect, copy path, reveal in Finder/Explorer, or remove. Double-click folders to zoom.' }),
      ]));
      return;
    }
    const meta = CATEGORY_META[sel.category] || CATEGORY_META.other;
    inspectorSlot.appendChild(el('div', { class: 'inspector-bar' }, [
      el('div', { class: 'inspector-info' }, [
        el('div', { class: 'inspector-name' }, [
          svgIcon(sel.isDir ? 'folder' : 'file', 14),
          el('span', { text: sel.name }),
          el('span', { class: 'badge badge-info num', text: formatBytes(sel.size) }),
          el('span', { class: 'badge badge-neutral', text: sel.isDir ? `${(sel.fileCount || 0).toLocaleString()} files` : meta.label }),
        ]),
        el('div', { class: 'inspector-path', text: sel.path }),
      ]),
      el('div', { class: 'inspector-actions' }, [
        sel.isDir && sel.children?.length
          ? el('button', { class: 'btn btn-sm', onClick: () => { state.treemapStack.push(sel); ctx.render(); } }, ['Zoom In'])
          : null,
        el('button', { class: 'btn btn-sm', onClick: () => ctx.copyText(sel.path, 'Path copied') }, [svgIcon('copy', 12), 'Copy']),
        state.live && !scan?.localOnly
          ? el('button', { class: 'btn btn-sm', onClick: () => ctx.revealPath(sel.path) }, ['Reveal'])
          : null,
        (state.live && !scan?.localOnly) || (scan?.canDelete && scan?.handles?.has(sel.path))
          ? el('button', { class: 'btn btn-sm btn-danger', onClick: () => ctx.confirmDeletePath(sel) }, ['Delete'])
          : el('span', { class: 'badge badge-neutral', text: scan?.webFs ? 'Read-only access' : 'Select writable folder to delete' }),
      ]),
    ]));
  };
  renderInspector();
  shell.appendChild(inspectorSlot);
  root.appendChild(shell);

  const fileRowMap = new Map();
  if (!state.treemapFullscreen && scan) {
    const totalMapped = scan.tree?.size || 1;
    const catEntries = Object.entries(scan.categories || {}).sort((a, b) => b[1].bytes - a[1].bytes);
    const catBars = el('div', { class: 'stack' }, catEntries.map(([k, v]) => {
      const m = CATEGORY_META[k] || CATEGORY_META.other;
      const tone = getMonoCategoryTone(k);
      const pct = (v.bytes / totalMapped) * 100;
      return el('div', {}, [
        el('div', { class: 'spread text-sm', style: { marginBottom: '5px' } }, [
          el('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '7px' } }, [
            el('span', { class: 'swatch', style: { background: tone.swatch } }),
            m.label,
            el('span', { class: 'muted num', text: `(${v.count.toLocaleString()})` }),
          ]),
          el('span', { class: 'num', text: `${formatBytes(v.bytes)} · ${pct.toFixed(1)}%` }),
        ]),
        el('div', { class: 'meter' }, el('div', { class: 'meter-fill', style: { width: `${Math.max(1, pct)}%`, background: tone.mid } })),
      ]);
    }));

    const topTable = el('div', { class: 'table-wrap' }, [
      el('table', { class: 'data-table' }, [
        el('thead', {}, el('tr', {}, [
          el('th', { text: 'File' }),
          el('th', { text: 'Type' }),
          el('th', { class: 'right', text: 'Size' }),
          el('th', { class: 'right', text: '' }),
        ])),
        el('tbody', {}, (scan.topFiles || []).slice(0, 15).map((f) => {
          const m = CATEGORY_META[f.category] || CATEGORY_META.other;
          const tr = el('tr', {
            dataset: { path: f.path },
            onMouseenter: () => { if (renderer) renderer.highlightPath(f.path); },
            onMouseleave: () => { if (renderer) renderer.highlightPath(null); },
          }, [
            el('td', {}, [
              el('div', { class: 'cell-primary', text: f.name }),
              el('div', { class: 'cell-sub mono', text: f.path }),
            ]),
            el('td', {}, el('span', { class: 'badge badge-neutral', text: f.ext || m.label })),
            el('td', { class: 'right num', text: formatBytes(f.size) }),
            el('td', { class: 'right' }, el('div', { class: 'row', style: { justifyContent: 'flex-end', gap: '4px', flexWrap: 'nowrap' } }, [
              state.live && !scan.localOnly
                ? el('button', { class: 'btn btn-sm btn-ghost', onClick: () => ctx.revealPath(f.path) }, ['Reveal'])
                : null,
              state.live && !scan.localOnly
                ? el('button', { class: 'btn btn-sm btn-danger', onClick: () => ctx.confirmDeletePath({ ...f, isDir: false }) }, ['Delete'])
                : null,
            ])),
          ]);
          fileRowMap.set(f.path, tr);
          return tr;
        })),
      ]),
    ]);

    root.appendChild(el('div', { class: 'grid-2-1' }, [
      el('section', { class: 'card' }, [
        el('div', { class: 'card-head' }, [
          el('h2', { class: 'card-title', text: 'Largest Files' }),
          el('span', { class: 'card-meta', text: 'Hover row to locate in map' }),
        ]),
        topTable,
      ]),
      el('section', { class: 'card' }, [
        el('div', { class: 'card-head' }, [
          el('h2', { class: 'card-title', text: 'Space by Category' }),
        ]),
        catBars,
      ]),
    ]));
  }

  requestAnimationFrame(() => {
    const tooltip = document.getElementById('treemap-tooltip');
    let syncedRow = null;
    renderer = new TreemapRenderer(canvas, tooltip, {
      onSelect: (node) => { state.selectedNode = node; renderInspector(); },
      onDrill: (node) => { state.treemapStack.push(node); state.selectedNode = node; ctx.render(); },
      onHover: (node) => {
        if (syncedRow) { syncedRow.style.background = ''; syncedRow = null; }
        if (node && fileRowMap.has(node.path)) {
          syncedRow = fileRowMap.get(node.path);
          syncedRow.style.background = 'var(--bg-active)';
        }
      },
    });
    renderer.filterCategory = state.treemapFilter;
    renderer.selectedPath = state.selectedNode?.path || null;
    renderer.resize();
    if (scan?.tree) renderer.setData(scan.tree, activeNode);

    const onResize = () => renderer.resize();
    window.addEventListener('resize', onResize, { passive: true });
    ctx.registerCleanup(() => {
      window.removeEventListener('resize', onResize);
      tooltip.hidden = true;
    });
  });
}

/* ========================= 3. TASK MANAGER ========================= */
export function renderProcesses(root, ctx) {
  const { state } = ctx;
  clearEl(root);

  root.appendChild(buildPageHeader(
    'Task Manager',
    'Inspect working set, private bytes, virtual memory, threads, handles, priority class, and startup entries.',
    [
      el('button', { class: 'btn btn-primary', onClick: () => ctx.refreshProcesses() }, [svgIcon('refresh', 13), 'Refresh']),
    ]
  ));

  root.appendChild(el('div', { class: 'pill-bar' }, [
    el('button', { class: `pill${state.procTab === 'procs' ? ' active' : ''}`, onClick: () => { state.procTab = 'procs'; ctx.render(); } }, [`Processes (${state.processes.length})`]),
    el('button', { class: `pill${state.procTab === 'startup' ? ' active' : ''}`, onClick: () => { state.procTab = 'startup'; ctx.render(); } }, [`Startup (${state.startupApps.length})`]),
  ]));

  if (state.procTab === 'startup') {
    root.appendChild(el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: 'Startup Items' }),
        el('span', { class: 'card-meta', text: 'Registry Run keys executed at sign-in' }),
      ]),
      state.startupApps.length
        ? el('div', { class: 'table-wrap' }, el('table', { class: 'data-table' }, [
          el('thead', {}, el('tr', {}, [
            el('th', { text: 'Name' }),
            el('th', { text: 'Scope' }),
            el('th', { text: 'Command' }),
          ])),
          el('tbody', {}, state.startupApps.map((s) => el('tr', {}, [
            el('td', { class: 'cell-primary', text: s.name }),
            el('td', {}, el('span', { class: 'badge badge-info', text: s.scope })),
            el('td', { class: 'mono text-sm', style: { wordBreak: 'break-all' }, text: s.command }),
          ]))),
        ]))
        : el('div', { class: 'empty-state', text: 'No registry Run-key startup items detected.' }),
    ]));
    return;
  }

  const searchInput = el('input', {
    class: 'input input-search',
    type: 'search',
    placeholder: 'Filter by name, PID, or path…',
    value: state.procSearch,
  });
  const sysToggle = el('label', { class: 'row text-sm', style: { cursor: 'pointer', color: 'var(--text-secondary)' } }, [
    el('input', {
      type: 'checkbox',
      checked: state.procShowSystem,
      onChange: (e) => { state.procShowSystem = e.target.checked; drawRows(); },
    }),
    'Show system',
  ]);

  const sortCol = (key, label, right = false, extraCls = '') => el('th', {
    class: `sortable${right ? ' right' : ''}${extraCls ? ' ' + extraCls : ''}`,
    onClick: () => {
      if (state.procSort === key) state.procSortDir *= -1;
      else { state.procSort = key; state.procSortDir = key === 'name' ? 1 : -1; }
      drawRows();
    },
  }, [
    el('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '3px', justifyContent: right ? 'flex-end' : 'flex-start' } }, [
      label,
      state.procSort === key ? svgIcon(state.procSortDir > 0 ? 'chevron-up' : 'chevron-down', 11) : null,
    ]),
  ]);

  const tbody = el('tbody');
  const detailSlot = el('div');
  const totalRam = state.totalMemBytes || state.telemetry?.memory?.totalBytes || 1;

  const drawDetail = () => {
    clearEl(detailSlot);
    const p = state.processes.find((x) => x.pid === state.procSelectedPid);
    if (!p) {
      detailSlot.appendChild(el('div', { class: 'card muted text-sm', style: { padding: '16px 18px' }, text: 'Select a process row to view memory details, adjust priority, suspend, or end task.' }));
      return;
    }
    const prioSel = el('select', { class: 'select' }, ['Idle', 'BelowNormal', 'Normal', 'AboveNormal', 'High'].map((lv) =>
      el('option', { value: lv, selected: p.priority === lv }, [lv])
    ));
    detailSlot.appendChild(el('section', { class: 'card stack' }, [
      el('div', { class: 'spread' }, [
        el('div', {}, [
          el('strong', { style: { fontSize: '14px' }, text: p.name }),
          el('span', { class: 'muted num text-sm', style: { marginLeft: '8px' }, text: `PID ${p.pid}` }),
        ]),
        el('button', { class: 'btn btn-sm btn-ghost', title: 'Close inspector', onClick: () => { state.procSelectedPid = null; drawRows(); } }, [svgIcon('x', 13)]),
      ]),
      el('div', { class: 'grid-4', style: { gap: '10px' } }, [
        el('div', {}, [el('div', { class: 'kpi-label', text: 'Working Set' }), el('div', { class: 'num', text: formatBytes(p.wsBytes) })]),
        el('div', {}, [el('div', { class: 'kpi-label', text: 'Private' }), el('div', { class: 'num', text: formatBytes(p.privateBytes) })]),
        el('div', {}, [el('div', { class: 'kpi-label', text: 'Virtual' }), el('div', { class: 'num', text: formatBytes(p.virtualBytes) })]),
        el('div', {}, [el('div', { class: 'kpi-label', text: 'Threads / Handles' }), el('div', { class: 'num', text: `${p.threads || 0} / ${p.handles || 0}` })]),
      ]),
      p.path ? el('div', { class: 'tweak-key', text: p.path }) : null,
      el('div', { class: 'spread', style: { flexWrap: 'wrap', gap: '8px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' } }, [
        el('div', { class: 'row', style: { gap: '6px' } }, [
          prioSel,
          el('button', { class: 'btn btn-sm', disabled: !state.live || p.pid <= 4, onClick: () => ctx.setProcessPriority(p.pid, prioSel.value) }, ['Set Priority']),
          el('button', { class: 'btn btn-sm btn-ghost', disabled: !state.live || p.isSystem, onClick: () => ctx.toggleSuspend(p.pid, true) }, ['Suspend']),
          el('button', { class: 'btn btn-sm btn-ghost', disabled: !state.live || p.isSystem, onClick: () => ctx.toggleSuspend(p.pid, false) }, ['Resume']),
          p.path ? el('button', { class: 'btn btn-sm btn-ghost', disabled: !state.live, onClick: () => ctx.revealPath(p.path) }, ['Reveal']) : null,
        ]),
        el('div', { class: 'row', style: { gap: '6px' } }, [
          el('button', { class: 'btn btn-sm btn-ghost', onClick: () => ctx.openProcessDetail(p) }, ['Full Details']),
          el('button', { class: 'btn btn-sm btn-danger', disabled: !state.live || p.pid <= 4, onClick: () => ctx.confirmKillProcess(p) }, ['End Task']),
        ]),
      ]),
    ]));
  };

  const drawRows = () => {
    clearEl(tbody);
    const q = state.procSearch.trim().toLowerCase();
    const list = state.processes
      .filter((p) => (state.procShowSystem || !p.isSystem) && (!q || p.name.toLowerCase().includes(q) || String(p.pid).includes(q) || (p.path || '').toLowerCase().includes(q)))
      .sort((a, b) => {
        const k = state.procSort;
        if (k === 'name') return a.name.localeCompare(b.name) * state.procSortDir;
        return ((Number(a[k]) || 0) - (Number(b[k]) || 0)) * state.procSortDir;
      });

    if (!list.length) {
      tbody.appendChild(el('tr', {}, el('td', { colspan: '9', class: 'empty-state', text: 'No matching processes.' })));
      drawDetail();
      return;
    }

    for (const p of list.slice(0, 120)) {
      const pct = Math.min(100, (p.wsBytes / totalRam) * 100);
      const selected = state.procSelectedPid === p.pid;
      tbody.appendChild(el('tr', {
        style: { cursor: 'pointer', background: selected ? 'var(--bg-active)' : '' },
        onClick: (e) => {
          if (e.target.closest('button')) return;
          state.procSelectedPid = selected ? null : p.pid;
          drawRows();
        },
      }, [
        el('td', {}, [
          el('div', { class: 'row', style: { gap: '6px' } }, [
            el('span', { class: 'cell-primary', text: p.name }),
            p.isSystem ? el('span', { class: 'badge badge-neutral', text: 'System' }) : null,
            !p.responding ? el('span', { class: 'badge badge-advanced', text: 'Unresponsive' }) : null,
          ]),
          p.desc || p.title ? el('div', { class: 'cell-sub', text: p.title || p.desc }) : null,
        ]),
        el('td', { class: 'right num muted', text: p.pid }),
        el('td', { class: 'right num', text: formatBytes(p.wsBytes) }),
        el('td', { class: 'right num muted col-opt', text: formatBytes(p.privateBytes) }),
        el('td', { class: 'right num muted col-opt', text: formatBytes(p.virtualBytes) }),
        el('td', { class: 'right num col-opt', text: `${Number(p.cpuSec || 0).toFixed(1)}s` }),
        el('td', { class: 'right num muted col-opt', text: `${p.threads || 0} / ${p.handles || 0}` }),
        el('td', { class: 'right' }, el('div', { class: 'pull-bar' }, [
          el('div', { class: 'pull-track' }, el('div', { class: 'pull-fill', style: { width: `${Math.max(2, pct)}%`, background: pct > 15 ? 'var(--mono-1)' : pct > 6 ? 'var(--mono-2)' : 'var(--mono-3)' } })),
          el('span', { class: 'num muted', style: { width: '36px' }, text: `${pct.toFixed(1)}%` }),
        ])),
        el('td', { class: 'right' }, el('div', { class: 'row', style: { justifyContent: 'flex-end', gap: '4px', flexWrap: 'nowrap' } }, [
          el('button', { class: 'btn btn-sm btn-ghost', onClick: () => ctx.openProcessDetail(p) }, ['Inspect']),
          el('button', { class: 'btn btn-sm btn-danger', disabled: p.pid <= 4, onClick: () => ctx.confirmKillProcess(p) }, ['End']),
        ])),
      ]));
    }
    drawDetail();
  };

  searchInput.addEventListener('input', () => { state.procSearch = searchInput.value; drawRows(); });
  drawRows();

  root.appendChild(detailSlot);
  root.appendChild(el('section', { class: 'card' }, [
    el('div', { class: 'card-head' }, [
      el('div', { class: 'row' }, [searchInput, sysToggle]),
      el('span', { class: 'card-meta', text: 'Click a row for quick controls' }),
    ]),
    el('div', { class: 'table-wrap' }, el('table', { class: 'data-table' }, [
      el('thead', {}, el('tr', {}, [
        sortCol('name', 'Process'),
        sortCol('pid', 'PID', true),
        sortCol('wsBytes', 'Working Set', true),
        sortCol('privateBytes', 'Private', true, 'col-opt'),
        sortCol('virtualBytes', 'Virtual', true, 'col-opt'),
        sortCol('cpuSec', 'CPU Time', true, 'col-opt'),
        el('th', { class: 'right col-opt', text: 'Thr / Hdl' }),
        sortCol('wsBytes', 'Share', true),
        el('th', { class: 'right', text: '' }),
      ])),
      tbody,
    ])),
  ]));
}

/* ========================= 4. HARDWARE & MEMORY ========================= */
export function renderHardware(root, ctx) {
  const { state } = ctx;
  clearEl(root);
  const info = state.info || {};
  const t = state.telemetry;
  const mem = t?.memory || {};
  const totalPhys = mem.totalBytes || 1;
  const physGB = totalPhys / (1024 ** 3);
  const gpus = info.gpus || [];
  const powerPlan = info.powerPlan && info.powerPlan !== 'Unknown' ? info.powerPlan : null;
  const battery = info.battery?.present ? info.battery : null;

  root.appendChild(buildPageHeader(
    'Hardware & Memory',
    'Processor topology, physical RAM pressure, commit charge, virtual pagefile sizing, GPU VRAM, and network throughput.'
  ));

  if (powerPlan || battery) {
    root.appendChild(el('div', { class: 'grid-4' }, [
      el('div', { class: 'kpi-card' }, [
        el('div', { class: 'kpi-label', text: 'CPU Load' }),
        el('div', { class: 'kpi-value num', text: `${(t?.cpu?.usagePct || 0).toFixed(0)}%` }),
        el('div', { class: 'kpi-foot', text: `${info.cpuCores || 0} logical cores` }),
      ]),
      el('div', { class: 'kpi-card' }, [
        el('div', { class: 'kpi-label', text: 'Memory' }),
        el('div', { class: 'kpi-value num', text: `${mem.loadPct || 0}%` }),
        el('div', { class: 'kpi-foot', text: `${formatBytes(mem.availBytes || 0)} free` }),
      ]),
      powerPlan ? el('div', { class: 'kpi-card' }, [
        el('div', { class: 'kpi-label', text: 'Power Plan' }),
        el('div', { class: 'kpi-value', style: { fontSize: '16px' }, text: powerPlan }),
        el('div', { class: 'kpi-foot', text: 'Active Windows scheme' }),
      ]) : null,
      battery ? el('div', { class: 'kpi-card' }, [
        el('div', { class: 'kpi-label', text: 'Battery' }),
        el('div', { class: 'kpi-value num', text: `${battery.percent}%` }),
        el('div', { class: 'kpi-foot', text: battery.lineStatus || (battery.charging ? 'Charging' : 'On battery') }),
      ]) : null,
    ]));
  }

  const cpuChart = el('canvas', { class: 'chart-canvas', style: { height: '155px' } });
  const netChart = el('canvas', { class: 'chart-canvas', style: { height: '155px' } });
  const commitRatio = mem.commitLimitBytes > 0 ? (mem.commitTotalBytes / mem.commitLimitBytes) * 100 : 0;

  const profileSel = el('select', { class: 'select' }, [
    el('option', { value: 'standard', selected: state.pagefileProfile === 'standard' }, ['Standard Daily Use']),
    el('option', { value: 'gaming', selected: state.pagefileProfile === 'gaming' }, ['Gaming & Modded Titles']),
    el('option', { value: 'workstation', selected: state.pagefileProfile === 'workstation' }, ['Video / 3D / Dev']),
  ]);
  const calcOut = el('div', { class: 'modal-code' });
  const updateCalc = () => {
    const mode = profileSel.value;
    state.pagefileProfile = mode;
    const baseMB = Math.round(physGB * 1024);
    let minMB = 4096, maxMB = Math.min(32768, Math.round(baseMB * 1.5));
    if (mode === 'gaming') {
      minMB = physGB <= 8 ? 12288 : physGB <= 16 ? 16384 : 8192;
      maxMB = physGB <= 8 ? 24576 : physGB <= 16 ? 32768 : 24576;
    } else if (mode === 'workstation') {
      minMB = Math.max(8192, baseMB);
      maxMB = Math.max(24576, baseMB * 2);
    }
    calcOut.textContent =
      `Physical RAM: ${physGB.toFixed(2)} GB (${baseMB} MB)\n` +
      `Current pagefile: ${(info.pagefiles || ['System Managed']).join(', ')}\n` +
      `Recommended min: ${minMB} MB  |  max: ${maxMB} MB\n` +
      `Place pagefile.sys on your fastest NVMe volume.`;
  };
  profileSel.addEventListener('change', updateCalc);
  updateCalc();

  root.appendChild(el('div', { class: 'grid-2' }, [
    el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: 'Processor' }),
        el('span', { class: 'badge badge-info num', text: `${(t?.cpu?.usagePct || 0).toFixed(1)}%` }),
      ]),
      el('div', { class: 'kv-list', style: { marginBottom: '12px' } }, [
        el('span', { class: 'kv-k', text: 'Model' }), el('span', { class: 'kv-v', text: info.cpuName || 'Unknown' }),
        el('span', { class: 'kv-k', text: 'Architecture' }), el('span', { class: 'kv-v', text: info.arch || '64-bit' }),
        el('span', { class: 'kv-k', text: 'Logical Cores' }), el('span', { class: 'kv-v', text: `${info.cpuCores || 0} threads` }),
        el('span', { class: 'kv-k', text: 'Base Clock' }), el('span', { class: 'kv-v', text: info.cpuBaseMhz ? `${info.cpuBaseMhz} MHz` : 'Dynamic' }),
        el('span', { class: 'kv-k', text: 'Handles / Threads' }), el('span', { class: 'kv-v', text: `${(t?.counts?.handles || 0).toLocaleString()} / ${(t?.counts?.threads || 0).toLocaleString()}` }),
      ]),
      cpuChart,
    ]),
    el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: 'Graphics & Network' }),
        el('span', { class: 'badge badge-neutral', text: `${gpus.length || 1} GPU` }),
      ]),
      ...(gpus.length ? gpus.map((g) => el('div', { style: { padding: '12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', marginBottom: '10px' } }, [
        el('div', { style: { fontWeight: '600', marginBottom: '6px' }, text: g.name }),
        el('div', { class: 'kv-list' }, [
          el('span', { class: 'kv-k', text: 'Driver' }), el('span', { class: 'kv-v', text: g.driver || 'System' }),
          el('span', { class: 'kv-k', text: 'Dedicated VRAM' }), el('span', { class: 'kv-v', text: g.dedicatedMB > 0 ? `${g.dedicatedMB} MB (${(g.dedicatedMB / 1024).toFixed(2)} GB)` : 'Shared / Unified' }),
          el('span', { class: 'kv-k', text: 'Shared Pool' }), el('span', { class: 'kv-v', text: `~${formatBytes(t?.gpu?.sharedAvailBytes || totalPhys * 0.5)}` }),
        ]),
      ])) : [el('div', { class: 'muted', text: 'No GPU descriptor returned.' })]),
      el('div', { class: 'card-head', style: { marginTop: '14px' } }, [
        el('h2', { class: 'card-title', text: 'Network' }),
        el('span', { class: 'badge badge-neutral num', text: `${t?.network?.iface || 'N/A'} · ${t?.network?.linkMbps || 0} Mbps` }),
      ]),
      netChart,
    ]),
  ]));

  root.appendChild(el('div', { class: 'grid-2' }, [
    el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: 'Memory Breakdown' }),
        el('span', { class: 'badge badge-safe num', text: `${mem.loadPct || 0}% load` }),
      ]),
      el('div', { class: 'kv-list' }, [
        el('span', { class: 'kv-k', text: 'Total Physical' }), el('span', { class: 'kv-v', text: formatBytes(mem.totalBytes, 2) }),
        el('span', { class: 'kv-k', text: 'Active' }), el('span', { class: 'kv-v', text: formatBytes(mem.usedBytes, 2) }),
        el('span', { class: 'kv-k', text: 'Available' }), el('span', { class: 'kv-v', text: formatBytes(mem.availBytes, 2) }),
        el('span', { class: 'kv-k', text: 'Committed' }), el('span', { class: 'kv-v', text: `${formatBytes(mem.commitTotalBytes, 2)} / ${formatBytes(mem.commitLimitBytes, 2)} (${commitRatio.toFixed(0)}%)` }),
        el('span', { class: 'kv-k', text: 'Peak Commit' }), el('span', { class: 'kv-v', text: formatBytes(mem.commitPeakBytes, 2) }),
        el('span', { class: 'kv-k', text: 'Pagefile Max' }), el('span', { class: 'kv-v', text: formatBytes(mem.virtualPagefileBytes, 2) }),
        el('span', { class: 'kv-k', text: 'Kernel Paged / Non-Paged' }), el('span', { class: 'kv-v', text: `${formatBytes(mem.kernelPagedBytes)} / ${formatBytes(mem.kernelNonpagedBytes)}` }),
      ]),
      memoryPressureBlock(mem, t?.gpu?.sharedAvailBytes || 0),
    ]),
    el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: 'Pagefile Calculator' }),
        profileSel,
      ]),
      el('p', { class: 'text-sm muted', style: { marginTop: '0' }, text: 'Windows backs committed memory with pagefile.sys; macOS allocates compressed vm.swapfile* automatically.' }),
      calcOut,
      el('div', { class: 'row', style: { marginTop: '12px' } }, [
        el('button', { class: 'btn btn-sm', onClick: () => ctx.copyText('sysdm.cpl ,3', 'Copied: Win+R then sysdm.cpl ,3') }, [svgIcon('copy', 12), 'Copy Settings Command']),
      ]),
    ]),
  ]));

  requestAnimationFrame(() => {
    drawMultiLineChart(cpuChart, [{ label: 'CPU %', color: 'var(--mono-1)', values: state.history.cpu, fill: true, dash: [] }], { height: 155, maxVal: 100, unit: '%' });
    drawMultiLineChart(netChart, [
      { label: 'Down KB/s', color: 'var(--mono-1)', values: state.history.netKbps, fill: true, dash: [] },
      { label: 'Up KB/s', color: 'var(--mono-3)', values: state.history.txKbps, dash: [6, 4] },
    ], { height: 155, maxVal: 64, fmtY: (v) => `${Math.round(v)}K` });
  });
}

/* ========================= 5. WINDOWS VS MACOS ========================= */
export function renderCompare(root, ctx) {
  const { state } = ctx;
  clearEl(root);

  const liveProf = ctx.buildCurrentSnapshot();
  const candidates = [liveProf, ...state.importedSnapshots, ...REFERENCE_PROFILES];
  const profA = candidates.find((p) => p.id === state.compareA) || liveProf;
  const profB = candidates.find((p) => p.id === state.compareB) || REFERENCE_PROFILES[0];

  const selA = el('select', { class: 'select', 'aria-label': 'Machine A' }, candidates.map((c) =>
    el('option', { value: c.id, selected: c.id === profA.id }, [`[${c.platform.toUpperCase()}] ${c.name}`])
  ));
  const selB = el('select', { class: 'select', 'aria-label': 'Machine B' }, candidates.map((c) =>
    el('option', { value: c.id, selected: c.id === profB.id }, [`[${c.platform.toUpperCase()}] ${c.name}`])
  ));
  selA.addEventListener('change', () => { state.compareA = selA.value; ctx.render(); });
  selB.addEventListener('change', () => { state.compareB = selB.value; ctx.render(); });

  root.appendChild(buildPageHeader(
    'Windows vs macOS',
    'Compare your machine against reference hardware or an imported snapshot from another Mac or PC.',
    [
      el('button', { class: 'btn', onClick: () => ctx.exportSnapshot() }, ['Export Snapshot']),
      el('button', { class: 'btn btn-primary', onClick: () => ctx.importSnapshot() }, ['Import Snapshot']),
    ]
  ));

  root.appendChild(el('div', { class: 'card' }, [
    el('div', { class: 'cmp-picker' }, [
      el('div', { class: 'cmp-slot' }, [el('span', { class: 'badge badge-info', text: 'Machine A' }), selA]),
      el('span', { class: 'cmp-vs', text: 'vs' }),
      el('div', { class: 'cmp-slot' }, [el('span', { class: 'badge badge-neutral', text: 'Machine B' }), selB]),
    ]),
  ]));

  const radarCanvas = el('canvas', { class: 'chart-canvas', style: { height: '280px' } });
  const metrics = [
    { label: 'Logical Cores', a: profA.cpuCores, b: profB.cpuCores, fmt: (v) => `${v} cores`, max: Math.max(profA.cpuCores, profB.cpuCores, 16) },
    { label: 'Physical / Unified RAM', a: profA.ramGB, b: profB.ramGB, fmt: (v) => `${Number(v).toFixed(1)} GB`, max: Math.max(profA.ramGB, profB.ramGB, 32) },
    { label: 'GPU / VRAM Pool', a: profA.vramGB, b: profB.vramGB, fmt: (v) => `${Number(v).toFixed(1)} GB`, max: Math.max(profA.vramGB, profB.vramGB, 16) },
    { label: 'Virtual RAM / Swap', a: profA.virtualRamGB, b: profB.virtualRamGB, fmt: (v) => `${Number(v).toFixed(1)} GB`, max: Math.max(profA.virtualRamGB, profB.virtualRamGB, 16) },
    { label: 'Primary Disk', a: profA.diskTotalGB, b: profB.diskTotalGB, fmt: (v) => `${Number(v).toFixed(0)} GB`, max: Math.max(profA.diskTotalGB, profB.diskTotalGB, 512) },
    { label: 'Free Disk', a: profA.diskFreeGB, b: profB.diskFreeGB, fmt: (v) => `${Number(v).toFixed(0)} GB`, max: Math.max(profA.diskFreeGB, profB.diskFreeGB, 256) },
    { label: 'Active Processes', a: profA.idleProcs, b: profB.idleProcs, fmt: (v) => `${v}`, max: Math.max(profA.idleProcs, profB.idleProcs, 200) },
  ];

  root.appendChild(el('div', { class: 'grid-1-2' }, [
    el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: 'Capability Profile' }),
        el('div', { class: 'row text-sm muted', style: { gap: '12px' } }, [
          el('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--text-primary)' } }, [
            el('span', { style: { width: '10px', height: '2px', background: 'var(--mono-1)', display: 'inline-block' } }),
            profA.platform.toUpperCase(),
          ]),
          el('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--text-secondary)' } }, [
            el('span', { style: { width: '10px', height: '0', borderTop: '2px dashed var(--mono-3)', display: 'inline-block' } }),
            profB.platform.toUpperCase(),
          ]),
        ]),
      ]),
      radarCanvas,
    ]),
    el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: 'Hardware Comparison' }),
        el('span', { class: 'card-meta', text: `${profA.diskFS} vs ${profB.diskFS}` }),
      ]),
      el('div', {}, metrics.map((m) => el('div', { class: 'cmp-row' }, [
        el('div', { class: 'cmp-label-row' }, [el('strong', { text: m.label })]),
        el('div', { class: 'cmp-bars' }, [
          el('div', { class: 'cmp-bar-line' }, [
            el('span', { class: 'cmp-bar-tag', text: profA.platform.toUpperCase() }),
            el('div', { class: 'cmp-bar-track' }, el('div', { class: 'cmp-bar-fill', style: { width: `${Math.max(4, (m.a / m.max) * 100)}%`, background: 'var(--mono-1)' } })),
            el('span', { class: 'cmp-bar-val', text: m.fmt(m.a) }),
          ]),
          el('div', { class: 'cmp-bar-line' }, [
            el('span', { class: 'cmp-bar-tag', text: profB.platform.toUpperCase() }),
            el('div', { class: 'cmp-bar-track' }, el('div', { class: 'cmp-bar-fill', style: { width: `${Math.max(4, (m.b / m.max) * 100)}%`, background: 'var(--mono-3)' } })),
            el('span', { class: 'cmp-bar-val', text: m.fmt(m.b) }),
          ]),
        ]),
      ]))),
    ]),
  ]));

  root.appendChild(el('section', { class: 'card' }, [
    el('div', { class: 'card-head' }, [
      el('h2', { class: 'card-title', text: 'Architecture Equivalents' }),
      el('span', { class: 'card-meta', text: 'Subsystem mapping across Windows and macOS' }),
    ]),
    el('div', { class: 'table-wrap' }, el('table', { class: 'data-table' }, [
      el('thead', {}, el('tr', {}, [
        el('th', { text: 'Subsystem' }),
        el('th', { style: { color: 'var(--text-primary)' }, text: 'Windows' }),
        el('th', { style: { color: 'var(--text-secondary)' }, text: 'macOS' }),
      ])),
      el('tbody', {}, OS_ARCHITECTURE_MATRIX.map((r) => el('tr', {}, [
        el('td', { class: 'cell-primary', text: r.area }),
        el('td', { class: 'mono text-sm', text: r.win }),
        el('td', { class: 'mono text-sm', text: r.mac }),
      ]))),
    ])),
  ]));

  requestAnimationFrame(() => {
    const labels = ['CPU', 'Memory', 'GPU', 'Storage', 'Efficiency', 'Gaming'];
    const sA = profA.scores;
    const sB = profB.scores;
    drawRadarChart(
      radarCanvas,
      labels,
      { color: 'var(--mono-1)', values: [sA.cpu, sA.memory, sA.gpu, sA.storage, sA.efficiency, sA.gaming] },
      { color: 'var(--mono-3)', values: [sB.cpu, sB.memory, sB.gpu, sB.storage, sB.efficiency, sB.gaming] }
    );
  });
}

/* ========================= 6. SYSTEM TWEAKS ========================= */
export function renderTweaks(root, ctx) {
  const { state } = ctx;
  clearEl(root);
  const presets = ['All', 'Safe', 'Recommended', 'Aggressive'];
  const cats = ['All', 'Gaming', 'Performance', 'Privacy', 'UI & Explorer', 'Network', 'Power & Storage'];
  const tweaks = state.tweaks || [];
  const activePreset = state.tweakPreset || 'All';
  const backups = state.tweakBackups || [];

  const filtered = tweaks.filter((t) => {
    if (state.tweakCat !== 'All' && t.category !== state.tweakCat) return false;
    if (activePreset === 'Safe') return t.safety === 'Safe';
    if (activePreset === 'Recommended') return t.safety === 'Safe' && ['Performance', 'Gaming', 'UI & Explorer'].includes(t.category);
    if (activePreset === 'Aggressive') return t.safety !== 'Safe';
    return true;
  });

  root.appendChild(buildPageHeader(
    'System Tweaks',
    'Curated registry settings with automatic rollback backups written to backups/ before every change.',
    [
      el('button', { class: 'btn', onClick: () => ctx.exportTweaksScript(filtered) }, [svgIcon('download', 13), 'Export .ps1']),
      el('button', { class: 'btn btn-primary', onClick: () => ctx.refreshTweaks() }, [svgIcon('refresh', 13), 'Re-Read Values']),
    ]
  ));

  if (state.info?.platform === 'macos') {
    root.appendChild(el('div', { class: 'banner banner-info', text: 'On macOS, registry tweaks map to defaults write commands listed on each item.' }));
  } else if (state.live && !state.info?.isAdmin) {
    root.appendChild(el('div', { class: 'banner banner-warn', text: 'Standard user mode: HKCU tweaks apply directly. HKLM tweaks require Administrator rights.' }));
  }

  root.appendChild(el('div', { class: 'spread', style: { flexWrap: 'wrap', gap: '10px' } }, [
    el('div', { class: 'pill-bar' }, presets.map((p) =>
      el('button', { class: `pill${activePreset === p ? ' active' : ''}`, text: p, onClick: () => { state.tweakPreset = p; ctx.render(); } })
    )),
    el('div', { class: 'pill-bar' }, cats.map((c) =>
      el('button', { class: `pill${state.tweakCat === c ? ' active' : ''}`, text: c, onClick: () => { state.tweakCat = c; ctx.render(); } })
    )),
  ]));

  root.appendChild(el('div', { class: 'tweak-grid' }, filtered.map((t) => {
    const matchingBackup = backups.find((b) => String(b.file || '').includes(t.id));
    return el('article', { class: `tweak-card${t.applied ? ' applied' : ''}` }, [
      el('div', { class: 'tweak-head' }, [
        el('div', {}, [
          el('h3', { class: 'tweak-title', text: t.title }),
          el('div', { class: 'row', style: { marginTop: '5px', gap: '5px' } }, [
            safetyBadge(t.safety),
            el('span', { class: 'badge badge-neutral', text: t.scope }),
            t.requiresPermission ? el('span', { class: 'badge badge-caution', text: 'Consent' }) : null,
            t.applied ? el('span', { class: 'badge badge-safe', style: { display: 'inline-flex', alignItems: 'center', gap: '3px' } }, [svgIcon('check', 10), 'Applied']) : null,
          ]),
        ]),
      ]),
      el('p', { class: 'tweak-desc', text: t.description }),
      el('div', { class: 'tweak-key', text: `${t.path}\\${t.name} = ${t.currentValue ?? '(unset)'} -> ${t.targetValue}` }),
      el('div', { class: 'tweak-mac', text: `macOS: ${t.macEquiv}` }),
      el('div', { class: 'tweak-foot' }, [
        el('span', { class: 'muted text-sm mono', text: t.needsAdmin ? 'Admin' : `Default: ${t.defaultValue}` }),
        el('div', { class: 'row', style: { gap: '6px' } }, [
          matchingBackup
            ? el('button', { class: 'btn btn-sm btn-ghost', title: `Restore ${matchingBackup.file}`, disabled: !state.live, onClick: () => ctx.restoreBackup(matchingBackup.file) }, [svgIcon('undo', 12), 'Undo'])
            : null,
          state.live ? el('button', { class: 'btn btn-sm btn-ghost', onClick: () => ctx.applyTweak(t, true) }, ['Revert']) : null,
          state.live
            ? el('button', { class: 'btn btn-sm', onClick: () => ctx.applyTweak(t, false) }, [t.applied ? 'Re-Apply' : 'Apply'])
            : el('button', { class: 'btn btn-sm', onClick: () => {
              const v = t.type === 'DWord' ? t.targetValue : `"${t.targetValue}"`;
              ctx.copyText(`if (-not (Test-Path '${t.path}')) { New-Item -Path '${t.path}' -Force | Out-Null }; Set-ItemProperty -Path '${t.path}' -Name '${t.name}' -Value ${v} -Type ${t.type} -Force`, `Copied: ${t.title}`);
            } }, [svgIcon('copy', 12), 'Copy Cmd']),
        ]),
      ]),
    ]);
  })));

  if (backups.length) {
    root.appendChild(el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: 'Backup History' }),
        el('span', { class: 'card-meta num', text: `${backups.length} snapshots in backups/` }),
      ]),
      el('div', { class: 'stack' }, backups.slice(0, 6).map((b) =>
        el('div', { class: 'spread', style: { padding: '8px 12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' } }, [
          el('span', { class: 'mono text-sm', text: `${b.file} · ${b.time}` }),
          el('button', { class: 'btn btn-sm btn-ghost', disabled: !state.live, onClick: () => ctx.restoreBackup(b.file) }, [svgIcon('undo', 12), 'Restore']),
        ])
      )),
    ]));
  }
}

/* ========================= 7. GAMING OPTIMIZATION ========================= */
export function renderGaming(root, ctx) {
  const { state } = ctx;
  clearEl(root);
  const gameTweaks = (state.tweaks || []).filter((t) => ['game_mode', 'hags', 'game_dvr', 'gamedvr_global', 'mouse_accel', 'sticky_keys', 'net_throttle', 'mmcss_resp', 'win32_prio', 'games_gpu_prio', 'games_cpu_prio', 'games_sched_cat', 'disable_mpo', 'transparency', 'wu_prefer_ipv4', 'wu_bg_apps'].includes(t.id));
  const appliedCount = gameTweaks.filter((t) => t.applied).length;
  const pct = gameTweaks.length ? Math.round((appliedCount / gameTweaks.length) * 100) : 0;
  const ring = el('canvas');
  const powerPlan = state.info?.powerPlan && state.info.powerPlan !== 'Unknown' ? state.info.powerPlan : null;

  const procSel = el('select', { class: 'select', style: { minWidth: '220px' } }, (state.processes || [])
    .filter((p) => !p.isSystem && p.pid > 4)
    .slice(0, 60)
    .map((p) => el('option', { value: String(p.pid) }, [`${p.name} (PID ${p.pid} · ${formatBytes(p.wsBytes, 0)})`])));

  root.appendChild(buildPageHeader(
    'Gaming Optimization',
    `Latency and scheduler tuning: Game Mode, HAGS, MMCSS priority, raw input, shader cache, and DNS benchmark.${powerPlan ? ` Active power plan: ${powerPlan}.` : ''}`,
    [
      el('button', { class: 'btn', disabled: !state.live, onClick: () => ctx.flushDns() }, ['Flush DNS']),
      el('button', { class: 'btn', disabled: !state.live, onClick: () => ctx.applyGamingPreset('esports') }, ['Low-Latency Preset']),
      el('button', { class: 'btn btn-primary', disabled: !state.live, onClick: () => ctx.applyGamingPreset('safe') }, ['Safe Preset']),
    ]
  ));

  root.appendChild(el('div', { class: 'grid-2' }, [
    el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: 'Readiness' }),
        el('span', { class: 'badge badge-info num', text: `${appliedCount} / ${gameTweaks.length} active` }),
      ]),
      el('div', { class: 'ring-wrap', style: { marginBottom: '12px' } }, [
        ring,
        el('div', { class: 'stack', style: { gap: '4px' } }, [
          el('strong', { text: pct >= 80 ? 'Tuned' : pct >= 45 ? 'Partially Tuned' : 'Default Profile' }),
          el('span', { class: 'text-sm muted', text: 'Game Mode, HAGS, raw mouse input, and disabled DVR improve frame-time consistency.' }),
        ]),
      ]),
      el('div', { class: 'finding-list' }, gameTweaks.map((t) =>
        el('div', { class: 'finding', style: { alignItems: 'center', justifyContent: 'space-between' } }, [
          el('div', { class: 'row', style: { gap: '10px', flexWrap: 'nowrap' } }, [
            el('span', { class: 'finding-dot', style: { marginTop: '0', background: t.applied ? 'var(--mono-1)' : 'var(--mono-4)' } }),
            el('div', {}, [
              el('div', { class: 'finding-title', text: t.title }),
              el('div', { class: 'finding-body', text: t.applied ? 'Active' : `Current: ${t.currentValue ?? 'unset'} · Target: ${t.targetValue}` }),
            ]),
          ]),
          el('button', { class: `btn btn-sm ${t.applied ? 'btn-ghost' : ''}`, disabled: !state.live, onClick: () => ctx.applyTweak(t, t.applied) }, [t.applied ? 'Revert' : 'Enable']),
        ])
      )),
    ]),
    el('div', { class: 'stack' }, [
      el('section', { class: 'card' }, [
        el('div', { class: 'card-head' }, [
          el('h2', { class: 'card-title', text: 'Process Priority' }),
          powerPlan ? el('span', { class: 'badge badge-neutral', text: powerPlan }) : null,
        ]),
        el('p', { class: 'text-sm muted', style: { marginTop: '0' }, text: 'Elevate a running game or creative application to High scheduling priority.' }),
        el('div', { class: 'row' }, [
          procSel,
          el('button', { class: 'btn btn-sm', disabled: !state.live || !procSel.value, onClick: () => ctx.setProcessPriority(Number(procSel.value), 'High') }, ['Set High']),
          el('button', { class: 'btn btn-sm btn-ghost', disabled: !state.live || !procSel.value, onClick: () => ctx.setProcessPriority(Number(procSel.value), 'Normal') }, ['Reset']),
        ]),
      ]),
      el('section', { class: 'card' }, [
        el('div', { class: 'card-head' }, [el('h2', { class: 'card-title', text: 'Maintenance Shortcuts' })]),
        el('div', { class: 'stack' }, [
          el('div', { class: 'spread' }, [
            el('div', {}, [el('strong', { text: 'DirectX Shader Cache' }), el('div', { class: 'text-sm muted', text: 'Clear stale shaders after GPU driver updates.' })]),
            el('button', { class: 'btn btn-sm btn-danger', disabled: !state.live, onClick: () => ctx.cleanJunk('shader_dx', 'DirectX Shader Cache') }, ['Clear']),
          ]),
          el('div', { class: 'spread' }, [
            el('div', {}, [el('strong', { text: 'Temporary Files' }), el('div', { class: 'text-sm muted', text: 'Reclaim disk space and reduce I/O overhead.' })]),
            el('button', { class: 'btn btn-sm btn-danger', disabled: !state.live, onClick: () => ctx.cleanJunk('user_temp', 'User Temp Folder') }, ['Clean']),
          ]),
          el('div', { class: 'spread' }, [
            el('div', {}, [el('strong', { text: 'Ultimate Performance Scheme' }), el('div', { class: 'text-sm muted', text: 'Copy command to unlock the power scheme.' })]),
            el('button', { class: 'btn btn-sm', onClick: () => ctx.copyText('powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61', 'Copied powercfg command') }, [svgIcon('copy', 12), 'Copy']),
          ]),
        ]),
      ]),
    ]),
  ]));

  const dnsProfiles = state.dnsProfiles || [];
  const dnsResults = state.dnsResults || [];
  const dnsCards = (dnsResults.length ? dnsResults : dnsProfiles).map((d) => {
    const ms = typeof d.latencyMs === 'number' ? d.latencyMs : null;
    const msColor = ms === null ? 'badge-neutral' : (ms >= 0 && ms < 40 ? 'badge-safe' : ms < 90 ? 'badge-caution' : 'badge-advanced');
    return el('div', { class: 'dns-card' }, [
      el('div', { class: 'spread' }, [
        el('strong', { style: { fontSize: '12.5px' }, text: d.name }),
        ms !== null ? el('span', { class: `badge ${msColor} num`, text: ms >= 0 ? `${ms} ms` : 'Timeout' }) : null,
      ]),
      el('div', { class: 'mono text-sm muted', text: `${d.primary} / ${d.secondary}` }),
      el('div', { class: 'row', style: { gap: '5px', marginTop: '4px' } }, [
        el('button', { class: 'btn btn-sm', disabled: !state.live, onClick: () => ctx.applyDns(d) }, ['Apply']),
        el('button', { class: 'btn btn-sm btn-ghost', onClick: () => ctx.copyText(`Set-DnsClientServerAddress -ServerAddresses "${d.primary}","${d.secondary}"`, 'Copied DNS command') }, [svgIcon('copy', 12), 'Copy']),
      ]),
    ]);
  });

  root.appendChild(el('section', { class: 'card' }, [
    el('div', { class: 'card-head' }, [
      el('h2', { class: 'card-title', text: 'DNS Latency' }),
      el('button', { class: 'btn btn-sm', disabled: state.dnsLoading, onClick: () => ctx.benchmarkDns() }, [svgIcon('activity', 12), state.dnsLoading ? 'Measuring…' : (state.live ? 'Benchmark Ping' : 'Benchmark DoH')]),
    ]),
    el('div', { class: 'dns-grid' }, dnsCards),
  ]));

  requestAnimationFrame(() => {
    drawRingGauge(ring, pct, pct >= 80 ? 'var(--mono-1)' : 'var(--mono-3)', `${pct}%`, 'READY');
  });
}

/* ========================= 8. CLEANUP & HEALTH ========================= */
export function renderCleanup(root, ctx) {
  const { state } = ctx;
  clearEl(root);
  const items = state.junk || [];
  const totalBytes = items.reduce((s, i) => s + (i.sizeBytes || 0), 0);

  root.appendChild(buildPageHeader(
    'Cleanup & Health',
    `${formatBytes(totalBytes)} reclaimable across ${items.length} cache locations. Files in active use are skipped automatically.`,
    [
      el('button', { class: 'btn btn-danger', disabled: !state.live, onClick: () => ctx.emptyRecycleBin() }, ['Empty Recycle Bin']),
      el('button', { class: 'btn btn-primary', onClick: () => ctx.refreshJunk() }, [svgIcon('refresh', 13), 'Rescan']),
    ]
  ));

  root.appendChild(el('div', { class: 'grid-3' }, items.map((it) => {
    const canAutoClean = state.live ? (it.id !== 'win_update') : Boolean(it.webCleanable);
    const disableClean = state.live ? (it.sizeBytes === 0 && it.id !== 'delivery_opt') : (it.fileCount === 0 && it.sizeBytes === 0);
    return el('article', { class: 'card stack' }, [
      el('div', { class: 'spread' }, [
        el('div', { class: 'row', style: { gap: '6px' } }, [
          el('strong', { text: it.name }),
          it.cat ? el('span', { class: 'badge badge-neutral', text: it.cat }) : null,
        ]),
        el('span', { class: `badge ${it.sizeBytes > 100 * 1024 * 1024 ? 'badge-caution' : 'badge-neutral'} num`, text: formatBytes(it.sizeBytes) }),
      ]),
      el('p', { class: 'text-sm muted', style: { margin: '0' }, text: it.desc }),
      el('div', { class: 'tweak-key', text: it.path || 'N/A' }),
      el('div', { class: 'spread' }, [
        el('span', { class: 'text-sm muted num', text: `${it.fileCount.toLocaleString()} items` }),
        canAutoClean
          ? el('button', { class: 'btn btn-sm btn-danger', disabled: disableClean, onClick: () => ctx.cleanJunk(it.id, it.name) }, ['Clean'])
          : el('span', { class: 'badge badge-neutral', text: it.webReadOnly ? 'Read-only' : 'Use cleanmgr' }),
      ]),
    ]);
  })));

  root.appendChild(el('section', { class: 'card' }, [
    el('div', { class: 'card-head' }, [
      el('h2', { class: 'card-title', text: 'Repair Commands' }),
      el('span', { class: 'card-meta', text: 'Execute in an elevated terminal' }),
    ]),
    el('div', { class: 'grid-2' }, [
      ['System File Checker', 'sfc /scannow'],
      ['Component Store Repair', 'DISM /Online /Cleanup-Image /RestoreHealth'],
      ['Analyze WinSxS Size', 'DISM /Online /Cleanup-Image /AnalyzeComponentStore'],
      ['Clear Delivery Optimization', 'Delete-DeliveryOptimizationCache -Force'],
    ].map(([label, cmd]) => el('div', { class: 'spread', style: { padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' } }, [
      el('div', { style: { minWidth: 0 } }, [
        el('div', { style: { fontWeight: '500', fontSize: '12.5px' }, text: label }),
        el('code', { class: 'text-sm muted', text: cmd }),
      ]),
      el('button', { class: 'btn btn-sm btn-ghost', onClick: () => ctx.copyText(cmd, `Copied: ${cmd}`) }, [svgIcon('copy', 12), 'Copy']),
    ]))),
  ]));
}

/* ========================= 9. UNINSTALLER ========================= */
export function renderUninstaller(root, ctx) {
  const { state } = ctx;
  clearEl(root);

  const search = el('input', { class: 'input input-search', type: 'search', placeholder: 'Search applications or publishers…', value: state.appSearch });
  const tbody = el('tbody');
  const draw = () => {
    clearEl(tbody);
    const q = search.value.trim().toLowerCase();
    state.appSearch = search.value;
    const list = (state.installedApps || []).filter((a) => !q || a.name.toLowerCase().includes(q) || (a.publisher || '').toLowerCase().includes(q));
    if (!list.length) {
      tbody.appendChild(el('tr', {}, el('td', { colspan: '5', class: 'empty-state', text: state.live ? 'No matching applications.' : 'Browsers cannot read installed OS apps directly. Download the PowerShell exporter script or run Start-Windows.bat locally.' })));
      return;
    }
    for (const a of list) {
      tbody.appendChild(el('tr', {}, [
        el('td', {}, [
          el('div', { class: 'cell-primary', text: a.name }),
          el('div', { class: 'cell-sub', text: a.publisher || a.installLocation || 'Unknown publisher' }),
        ]),
        el('td', { class: 'mono text-sm muted', text: a.version || '—' }),
        el('td', {}, el('span', { class: 'badge badge-neutral', text: a.scope || 'Installed' })),
        el('td', { class: 'right num', text: a.sizeBytes > 0 ? formatBytes(a.sizeBytes) : '—' }),
        el('td', { class: 'right' }, el('div', { class: 'row', style: { justifyContent: 'flex-end', gap: '5px', flexWrap: 'nowrap' } }, [
          el('button', { class: 'btn btn-sm', disabled: !state.live, onClick: () => ctx.openForceUninstall(a) }, ['Preview Leftovers']),
          el('button', { class: 'btn btn-sm btn-ghost', disabled: !state.live || !a.uninstallString, onClick: () => ctx.runStandardUninstall(a) }, ['Uninstall']),
        ])),
      ]));
    }
  };
  search.addEventListener('input', draw);
  draw();

  root.appendChild(buildPageHeader(
    'Uninstaller',
    'Scan, preview, and confirm leftover cleanup (sent to Recycle Bin with automatic registry backup).',
    [
      state.live ? el('button', { class: 'btn', onClick: () => ctx.exportAppsCsv() }, ['Export CSV']) : el('button', { class: 'btn btn-primary', onClick: () => ctx.exportUninstallerScript() }, ['Download Scanner (.ps1)']),
      state.live ? el('button', { class: 'btn btn-primary', onClick: () => ctx.refreshApps() }, [svgIcon('refresh', 13), 'Rescan']) : null,
    ]
  ));

  root.appendChild(el('section', { class: 'card' }, [
    el('div', { class: 'card-head' }, [
      search,
      el('span', { class: 'card-meta num', text: `${(state.installedApps || []).length} installed` }),
    ]),
    el('div', { class: 'table-wrap' }, el('table', { class: 'data-table' }, [
      el('thead', {}, el('tr', {}, [
        el('th', { text: 'Application' }),
        el('th', { text: 'Version' }),
        el('th', { text: 'Scope' }),
        el('th', { class: 'right', text: 'Size' }),
        el('th', { class: 'right', text: '' }),
      ])),
      tbody,
    ])),
  ]));
}

/* ========================= 10. APP INSTALLER ========================= */
export function renderInstaller(root, ctx) {
  const { state } = ctx;
  clearEl(root);
  const allCatalog = ctx.getAllApps();
  const pkgPlatform = state.installerPlatform;
  const cats = ['All', ...new Set(allCatalog.map((a) => a.cat))];

  root.appendChild(buildPageHeader(
    'App Installer',
    `${allCatalog.length} curated packages across winget, Chocolatey, and Homebrew. Select apps to build a bundle or install directly.`,
    [
      el('div', { class: 'pill-bar' }, [
        el('button', { class: `pill${pkgPlatform === 'windows' ? ' active' : ''}`, onClick: () => { state.installerPlatform = 'windows'; ctx.render(); } }, ['winget']),
        el('button', { class: `pill${pkgPlatform === 'choco' ? ' active' : ''}`, onClick: () => { state.installerPlatform = 'choco'; ctx.render(); } }, ['Chocolatey']),
        el('button', { class: `pill${pkgPlatform === 'macos' ? ' active' : ''}`, onClick: () => { state.installerPlatform = 'macos'; ctx.render(); } }, ['Homebrew']),
      ]),
    ]
  ));

  const searchInput = el('input', {
    class: 'input input-search',
    type: 'search',
    placeholder: `Search ${allCatalog.length} packages…`,
    value: state.installerSearch,
  });
  const gridContainer = el('div', { class: 'app-catalog-grid' });
  const barSlot = el('div');

  const getPkgId = (a) => pkgPlatform === 'windows' ? a.winget : (pkgPlatform === 'choco' ? a.choco : a.brew);

  const drawCatalog = () => {
    clearEl(gridContainer);
    clearEl(barSlot);
    const q = state.installerSearch.toLowerCase();
    const filtered = allCatalog.filter((a) => {
      if (!getPkgId(a)) return false;
      if (state.installerCat !== 'All' && a.cat !== state.installerCat) return false;
      if (q && !a.name.toLowerCase().includes(q) && !(a.desc || '').toLowerCase().includes(q) && !(a.winget || '').toLowerCase().includes(q)) return false;
      return true;
    });
    for (const a of filtered.slice(0, 180)) {
      const pkgId = getPkgId(a);
      const checked = state.selectedPkgIds.has(a.id);
      const installed = state.installedApps.some((x) => x.name.toLowerCase().includes(a.name.split(' ')[0].toLowerCase()));
      gridContainer.appendChild(el('label', { class: `pkg-card${checked ? ' selected' : ''}` }, [
        el('input', {
          type: 'checkbox',
          checked,
          onChange: (e) => {
            if (e.target.checked) state.selectedPkgIds.add(a.id);
            else state.selectedPkgIds.delete(a.id);
            drawCatalog();
          },
        }),
        el('div', { style: { minWidth: 0, flex: 1 } }, [
          el('div', { class: 'spread', style: { gap: '4px' } }, [
            el('span', { class: 'pkg-name', text: a.name }),
            installed ? el('span', { class: 'badge badge-safe', text: 'Installed' }) : null,
          ]),
          el('div', { class: 'pkg-desc', text: a.desc || a.cat }),
          el('div', { class: 'pkg-id', text: pkgId }),
        ]),
      ]));
    }
    if (filtered.length > 180) {
      gridContainer.appendChild(el('div', { class: 'muted text-sm', style: { padding: '8px' }, text: `Showing 180 of ${filtered.length} packages. Refine search or category to narrow.` }));
    }
    if (state.selectedPkgIds.size > 0) {
      const selApps = allCatalog.filter((a) => state.selectedPkgIds.has(a.id));
      barSlot.appendChild(el('div', { class: 'install-bar' }, [
        el('div', {}, [
          el('strong', { class: 'num', text: `${selApps.length} selected` }),
          el('span', { class: 'muted text-sm', text: ` · ${pkgPlatform === 'windows' ? 'winget' : (pkgPlatform === 'choco' ? 'Chocolatey' : 'Homebrew')}` }),
        ]),
        el('div', { class: 'row' }, [
          el('button', { class: 'btn btn-sm btn-ghost', onClick: () => { state.selectedPkgIds.clear(); drawCatalog(); } }, ['Clear']),
          el('button', { class: 'btn btn-sm', onClick: () => ctx.copyInstallScript(selApps, pkgPlatform) }, [svgIcon('copy', 12), 'Copy']),
          el('button', { class: 'btn btn-sm', onClick: () => ctx.downloadInstallScript(selApps, pkgPlatform) }, ['Script']),
          state.live ? el('button', { class: 'btn btn-sm', onClick: () => ctx.downloadBundle(selApps, 'zip') }, [svgIcon('archive', 12), 'ZIP']) : null,
          pkgPlatform === 'windows' && state.live
            ? el('button', { class: 'btn btn-sm', onClick: () => ctx.downloadBundle(selApps, 'exe') }, [svgIcon('download', 12), 'EXE Bundle'])
            : null,
          pkgPlatform === 'windows' && state.live
            ? el('button', { class: 'btn btn-sm btn-primary', onClick: () => ctx.runWingetInstall(selApps) }, ['Install Now'])
            : null,
        ]),
      ]));
    }
  };
  searchInput.addEventListener('input', () => { state.installerSearch = searchInput.value; drawCatalog(); });

  root.appendChild(el('div', { class: 'card stack' }, [
    el('div', { class: 'spread', style: { flexWrap: 'wrap', gap: '8px' } }, [
      searchInput,
      el('div', { class: 'row', style: { gap: '5px' } }, [
        el('span', { class: 'muted text-sm', text: 'Presets:' }),
        ...INSTALL_PRESETS.map((pr) => el('button', {
          class: 'btn btn-sm btn-ghost',
          text: pr.label,
          onClick: () => {
            for (const app of allCatalog) {
              if ((app.presets || []).includes(pr.id) && getPkgId(app)) state.selectedPkgIds.add(app.id);
            }
            drawCatalog();
          },
        })),
        el('button', { class: 'btn btn-sm btn-ghost', text: 'Clear', onClick: () => { state.selectedPkgIds.clear(); drawCatalog(); } }),
      ]),
    ]),
    el('div', { class: 'pill-bar' }, cats.map((c) =>
      el('button', { class: `pill${state.installerCat === c ? ' active' : ''}`, text: c, onClick: () => { state.installerCat = c; ctx.render(); } })
    )),
  ]));

  drawCatalog();
  root.appendChild(gridContainer);
  root.appendChild(barSlot);
}
