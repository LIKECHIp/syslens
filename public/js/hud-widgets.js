// SysLens v4 — Precision Monochrome Instruments (Pure SVG + Web Audio, Zero Dependencies)

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}, children = []) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) n.setAttribute(k, String(v));
  }
  for (const ch of children) {
    if (ch) n.appendChild(typeof ch === 'string' ? document.createTextNode(ch) : ch);
  }
  return n;
}

function isLightTheme() {
  return document.documentElement.dataset.theme === 'light';
}

function getVar(name, fallback) {
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

function getThemeTokens() {
  const light = isLightTheme();
  return {
    light,
    textPrimary: getVar('--text-primary', light ? '#09090B' : '#F4F4F6'),
    textSecondary: getVar('--text-secondary', light ? '#52525B' : '#A1A1AA'),
    textMuted: getVar('--text-muted', light ? '#71717A' : '#6E6E77'),
    borderSubtle: getVar('--border-subtle', light ? 'rgba(0, 0, 0, 0.07)' : 'rgba(255, 255, 255, 0.07)'),
    borderStrong: getVar('--border-strong', light ? 'rgba(0, 0, 0, 0.14)' : 'rgba(255, 255, 255, 0.13)'),
    bgCard: getVar('--bg-card', light ? '#FFFFFF' : '#111216'),
    bgElevated: getVar('--bg-elevated', light ? '#F1F2F5' : '#181A20'),
    bgInput: getVar('--bg-input', light ? '#F5F6F8' : '#0B0C0F'),
    mono1: getVar('--mono-1', light ? '#18181B' : '#F4F4F6'),
    mono2: getVar('--mono-2', light ? '#3F3F46' : '#D4D4D8'),
    mono3: getVar('--mono-3', light ? '#71717A' : '#A1A1AA'),
    mono4: getVar('--mono-4', light ? '#A1A1AA' : '#71717A'),
    mono5: getVar('--mono-5', light ? '#D4D4D8' : '#3F3F46'),
  };
}

function resolveCssColor(input, fallback) {
  if (!input || typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  const varMatch = trimmed.match(/^var\(\s*(--[a-zA-Z0-9_-]+)(?:\s*,\s*([^)]+))?\s*\)$/);
  if (varMatch) {
    const resolved = getComputedStyle(document.documentElement).getPropertyValue(varMatch[1]).trim();
    if (resolved) return resolved;
    return varMatch[2] ? varMatch[2].trim() : fallback;
  }
  return trimmed;
}

function parseColorRgb(color, fallbackRgb = null) {
  const c = resolveCssColor(color, '').toLowerCase();
  if (c.startsWith('#')) {
    let hex = c.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      hex = hex.slice(0, 3).split('').map((ch) => ch + ch).join('');
    }
    if (hex.length === 6 || hex.length === 8) {
      const n = parseInt(hex.slice(0, 6), 16);
      if (!Number.isNaN(n)) return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
  }
  const rgbMatch = c.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
  if (rgbMatch) {
    return [
      Math.max(0, Math.min(255, Math.round(Number(rgbMatch[1])))),
      Math.max(0, Math.min(255, Math.round(Number(rgbMatch[2])))),
      Math.max(0, Math.min(255, Math.round(Number(rgbMatch[3])))),
    ];
  }
  return fallbackRgb;
}

function withAlpha(color, alpha, fallbackRgb = [128, 128, 128]) {
  const rgb = parseColorRgb(color, fallbackRgb) || fallbackRgb;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function toMonochrome(color, fallback, tokens) {
  const resolved = resolveCssColor(color, fallback);
  const rgb = parseColorRgb(resolved);
  if (!rgb) return fallback;
  const [r, g, b] = rgb;
  if (Math.max(r, g, b) - Math.min(r, g, b) <= 28) return resolved;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum >= 0.65 ? tokens.mono1 : lum >= 0.42 ? tokens.mono2 : tokens.mono3;
}

/**
 * Static Swiss-precision concentric health ring gauge with hairline graduation ticks.
 */
export function buildArcReactorCore(score, statusLabel, color = 'var(--text-primary)') {
  const t = getThemeTokens();
  const primary = toMonochrome(color, t.mono1, t);
  const size = 148;
  const cx = 74;
  const cy = 74;
  const rProgress = 50;
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));

  const ticks = [];
  for (let i = 0; i < 60; i++) {
    const angle = ((i * 6 - 90) * Math.PI) / 180;
    const major = i % 5 === 0;
    const r1 = major ? 58 : 60.5;
    const r2 = 64;
    ticks.push(svgEl('line', {
      x1: (cx + Math.cos(angle) * r1).toFixed(1),
      y1: (cy + Math.sin(angle) * r1).toFixed(1),
      x2: (cx + Math.cos(angle) * r2).toFixed(1),
      y2: (cy + Math.sin(angle) * r2).toFixed(1),
      stroke: major ? withAlpha(t.textPrimary, 0.24) : withAlpha(t.textPrimary, 0.09),
      'stroke-width': major ? '1' : '0.65',
    }));
  }

  const circ = 2 * Math.PI * rProgress;
  const dashOffset = circ * (1 - clamped / 100);
  const tipAngle = ((-90 + (360 * clamped) / 100) * Math.PI) / 180;
  const tipX = cx + Math.cos(tipAngle) * rProgress;
  const tipY = cy + Math.sin(tipAngle) * rProgress;

  const nodes = [
    svgEl('circle', {
      cx, cy, r: 66.5, fill: 'none',
      stroke: withAlpha(t.textPrimary, 0.06), 'stroke-width': '0.8',
    }),
    svgEl('g', { class: 'arc-ticks' }, ticks),
    svgEl('circle', {
      cx, cy, r: rProgress, fill: 'none',
      stroke: withAlpha(t.textPrimary, 0.08), 'stroke-width': '3.5',
    }),
    svgEl('circle', {
      cx, cy, r: rProgress, fill: 'none',
      stroke: primary, 'stroke-width': '3.5',
      'stroke-linecap': 'round',
      'stroke-dasharray': circ.toFixed(2),
      'stroke-dashoffset': dashOffset.toFixed(2),
      transform: `rotate(-90 ${cx} ${cy})`,
      class: 'arc-progress',
    }),
    svgEl('circle', {
      cx, cy, r: 38.5, fill: t.bgInput,
      stroke: withAlpha(t.textPrimary, 0.07), 'stroke-width': '0.8',
    }),
  ];

  if (clamped > 0 && clamped < 100) {
    nodes.push(svgEl('circle', {
      cx: tipX.toFixed(1), cy: tipY.toFixed(1), r: '2.4',
      fill: primary, stroke: t.bgCard, 'stroke-width': '1',
    }));
  }

  nodes.push(
    svgEl('text', {
      x: cx, y: 71, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
      fill: t.textPrimary, 'font-size': '27', 'font-weight': '500',
      'letter-spacing': '-0.03em', 'font-family': 'var(--font-mono)',
      style: 'font-variant-numeric: tabular-nums;',
    }, [String(Math.round(clamped))]),
    svgEl('text', {
      x: cx, y: 89, 'text-anchor': 'middle', fill: t.textMuted,
      'font-size': '8', 'font-weight': '500', 'letter-spacing': '0.14em',
      'font-family': 'var(--font-mono)',
    }, [String(statusLabel || '').toUpperCase()])
  );

  const svg = svgEl('svg', {
    viewBox: '0 0 148 148', width: size, height: size,
    class: 'arc-svg', role: 'img', 'aria-label': `System health ${Math.round(clamped)}`,
  }, nodes);

  const wrap = document.createElement('div');
  wrap.className = 'arc-core-wrap';
  wrap.appendChild(svg);
  return wrap;
}

/**
 * Calm iStat-style circular telemetry dial with radial hairline ticks and thin precision arc.
 */
export function buildHudDial(pct, color, unitLabel, bigValue, title, footLeft, footRight) {
  const t = getThemeTokens();
  const accent = toMonochrome(color, t.mono1, t);
  const safePct = Math.max(0, Math.min(100, Number(pct) || 0));
  const cx = 56;
  const cy = 55;
  const r = 40;
  const startDeg = 130;
  const sweepDeg = 280;
  const circ = 2 * Math.PI * r;
  const dash = circ * (sweepDeg / 360);
  const filled = dash * (safePct / 100);

  const ticks = [];
  const tickCount = 28;
  for (let i = 0; i <= tickCount; i++) {
    const deg = startDeg + (sweepDeg * i) / tickCount;
    const rad = (deg * Math.PI) / 180;
    const major = i % 7 === 0;
    const r1 = major ? 45.2 : 46.4;
    const r2 = 48.8;
    ticks.push(svgEl('line', {
      x1: (cx + Math.cos(rad) * r1).toFixed(1),
      y1: (cy + Math.sin(rad) * r1).toFixed(1),
      x2: (cx + Math.cos(rad) * r2).toFixed(1),
      y2: (cy + Math.sin(rad) * r2).toFixed(1),
      stroke: major ? withAlpha(t.textPrimary, 0.24) : withAlpha(t.textPrimary, 0.08),
      'stroke-width': major ? '0.9' : '0.6',
    }));
  }

  const tipRad = ((startDeg + sweepDeg * (safePct / 100)) * Math.PI) / 180;
  const svgNodes = [
    svgEl('g', {}, ticks),
    svgEl('circle', {
      cx, cy, r, fill: 'none',
      stroke: withAlpha(t.textPrimary, 0.09), 'stroke-width': '3.5',
      'stroke-linecap': 'round',
      'stroke-dasharray': `${dash.toFixed(2)} ${circ.toFixed(2)}`,
      transform: `rotate(${startDeg} ${cx} ${cy})`,
    }),
  ];

  if (safePct > 0.2) {
    svgNodes.push(svgEl('circle', {
      cx, cy, r, fill: 'none',
      stroke: accent, 'stroke-width': '3.5',
      'stroke-linecap': 'round',
      'stroke-dasharray': `${filled.toFixed(2)} ${circ.toFixed(2)}`,
      transform: `rotate(${startDeg} ${cx} ${cy})`,
      class: 'dial-arc',
    }));
    svgNodes.push(svgEl('circle', {
      cx: (cx + Math.cos(tipRad) * r).toFixed(1),
      cy: (cy + Math.sin(tipRad) * r).toFixed(1),
      r: '2.1', fill: accent, stroke: t.bgCard, 'stroke-width': '0.9',
    }));
  }

  svgNodes.push(
    svgEl('text', {
      x: cx, y: 53, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
      fill: t.textPrimary, 'font-size': '19', 'font-weight': '500',
      'letter-spacing': '-0.03em', 'font-family': 'var(--font-mono)',
      style: 'font-variant-numeric: tabular-nums;',
    }, [bigValue]),
    svgEl('text', {
      x: cx, y: 71, 'text-anchor': 'middle', fill: t.textMuted,
      'font-size': '7.6', 'font-weight': '500', 'letter-spacing': '0.12em',
      'font-family': 'var(--font-mono)',
    }, [unitLabel])
  );

  const svg = svgEl('svg', { viewBox: '0 0 112 104', width: 112, height: 104, class: 'dial-svg' }, svgNodes);

  const card = document.createElement('div');
  card.className = 'dial-pod';
  card.style.setProperty('--dial-accent', accent);

  const head = document.createElement('div');
  head.className = 'dial-head';
  head.textContent = title;

  const foot = document.createElement('div');
  foot.className = 'dial-foot';
  const fl = document.createElement('span'); fl.textContent = footLeft;
  const fr = document.createElement('span'); fr.className = 'num'; fr.textContent = footRight;
  foot.append(fl, fr);

  card.append(head, svg, foot);
  return card;
}

/**
 * Static concentric polar memory-distribution scope plotting top RAM pullers cleanly by weight.
 */
export function buildRadarScope(pullers = [], totalRam = 1) {
  const t = getThemeTokens();
  const wrap = document.createElement('div');
  wrap.className = 'radar-wrap';

  const cx = 80;
  const cy = 80;
  const dialFill = t.bgInput;
  const outerRing = withAlpha(t.textPrimary, 0.11);
  const ringMid = withAlpha(t.textPrimary, 0.065);
  const ringInner = withAlpha(t.textPrimary, 0.085);
  const axisLine = withAlpha(t.textPrimary, 0.055);
  const tickMark = withAlpha(t.textPrimary, 0.18);

  const spokes = [];
  const blips = [];
  const list = pullers.slice(0, 8);
  list.forEach((p, idx) => {
    const ratio = Math.min(1, (p.wsBytes || 0) / Math.max(1, totalRam * 0.25));
    const dist = 16 + (1 - ratio) * 46; // heavier processes sit closer to center core
    const angle = ((idx * 137.5 + (p.pid % 50)) * Math.PI) / 180;
    const x = cx + Math.cos(angle) * dist;
    const y = cy + Math.sin(angle) * dist;
    const isHeavy = ratio > 0.55;
    const isMid = ratio > 0.28;
    const bFill = isHeavy
      ? t.textPrimary
      : isMid
        ? t.textSecondary
        : t.textMuted;
    const bRadius = isHeavy ? '3.6' : isMid ? '2.9' : '2.2';
    const bOpacity = isHeavy ? '1' : isMid ? '0.88' : '0.72';

    if (idx < 3) {
      spokes.push(svgEl('line', {
        x1: cx, y1: cy, x2: x.toFixed(1), y2: y.toFixed(1),
        stroke: withAlpha(t.textPrimary, 0.075), 'stroke-width': '0.75',
      }));
    }
    if (isHeavy) {
      blips.push(svgEl('circle', {
        cx: x.toFixed(1), cy: y.toFixed(1), r: '6.8',
        fill: 'none', stroke: withAlpha(t.textPrimary, 0.22), 'stroke-width': '0.75',
      }));
    }
    blips.push(svgEl('circle', {
      cx: x.toFixed(1), cy: y.toFixed(1), r: bRadius,
      fill: bFill, opacity: bOpacity,
    }, [
      svgEl('title', {}, [`${p.name} (PID ${p.pid})`]),
    ]));
    if (idx < 3) {
      const anchorEnd = x >= cx + 28 || (x < cx && x > cx - 28);
      blips.push(svgEl('text', {
        x: (anchorEnd ? x - 6.5 : x + 6.5).toFixed(1),
        y: (y + 2.5).toFixed(1),
        'text-anchor': anchorEnd ? 'end' : 'start',
        fill: t.textSecondary, stroke: dialFill,
        'stroke-width': '2.4', 'stroke-linejoin': 'round',
        style: 'paint-order: stroke;',
        'font-size': '7', 'font-weight': '500', 'font-family': 'var(--font-mono)',
      }, [String(p.name).slice(0, 10)]));
    }
  });

  const svg = svgEl('svg', { viewBox: '0 0 160 160', width: 154, height: 154, class: 'radar-svg' }, [
    svgEl('circle', { cx, cy, r: 68, fill: dialFill, stroke: outerRing, 'stroke-width': '1' }),
    svgEl('circle', { cx, cy, r: 51, fill: 'none', stroke: ringMid, 'stroke-width': '0.75', 'stroke-dasharray': '2 3' }),
    svgEl('circle', { cx, cy, r: 34, fill: 'none', stroke: ringMid, 'stroke-width': '0.75' }),
    svgEl('circle', { cx, cy, r: 17, fill: 'none', stroke: ringInner, 'stroke-width': '0.75' }),
    svgEl('line', { x1: 12, y1: cy, x2: 148, y2: cy, stroke: axisLine, 'stroke-width': '0.75' }),
    svgEl('line', { x1: cx, y1: 12, x2: cx, y2: 148, stroke: axisLine, 'stroke-width': '0.75' }),
    // Cardinal hairline index ticks
    svgEl('line', { x1: cx, y1: 12, x2: cx, y2: 16, stroke: tickMark, 'stroke-width': '0.85' }),
    svgEl('line', { x1: cx, y1: 144, x2: cx, y2: 148, stroke: tickMark, 'stroke-width': '0.85' }),
    svgEl('line', { x1: 12, y1: cy, x2: 16, y2: cy, stroke: tickMark, 'stroke-width': '0.85' }),
    svgEl('line', { x1: 144, y1: cy, x2: 148, y2: cy, stroke: tickMark, 'stroke-width': '0.85' }),
    ...spokes,
    svgEl('circle', { cx, cy, r: '1.6', fill: withAlpha(t.textPrimary, 0.25) }),
    ...blips,
  ]);
  wrap.appendChild(svg);
  return wrap;
}

/**
 * Subtle Web Audio click / confirmation tones (only when user enables SFX).
 */
let audioCtx = null;
export function playHudSfx(type = 'tick', enabled = false) {
  if (!enabled) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    if (type === 'nav') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.055);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      osc.start(now); osc.stop(now + 0.075);
    } else if (type === 'ok') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(780, now + 0.05);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.start(now); osc.stop(now + 0.15);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      gain.gain.setValueAtTime(0.025, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
      osc.start(now); osc.stop(now + 0.045);
    }
  } catch {}
}
