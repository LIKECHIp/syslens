// High-DPI Editorial Monochrome Canvas Charts (Sparklines, Multi-Series Area + Crosshair, Ring Gauges, Radar)

const multiChartStore = new WeakMap();

function setupCanvas(canvas, cssHeight) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(80, Math.floor(canvas.clientWidth || canvas.parentElement?.clientWidth || 260));
  const h = cssHeight || Math.floor(canvas.clientHeight || 120);
  if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function isLightTheme() {
  return document.documentElement.dataset.theme === 'light';
}

function getVar(name, fallback) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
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

function isNeutralColor(color) {
  const rgb = parseColorRgb(color);
  if (!rgb) return false;
  return Math.max(rgb[0], rgb[1], rgb[2]) - Math.min(rgb[0], rgb[1], rgb[2]) <= 28;
}

function withAlpha(color, alpha, fallbackRgb = [128, 128, 128]) {
  const rgb = parseColorRgb(color, fallbackRgb) || fallbackRgb;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function toMonochrome(color, fallback, tokens) {
  const resolved = resolveCssColor(color, fallback);
  const rgb = parseColorRgb(resolved);
  if (!rgb) return fallback;
  if (Math.max(rgb[0], rgb[1], rgb[2]) - Math.min(rgb[0], rgb[1], rgb[2]) <= 28) return resolved;
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  return lum >= 0.65 ? tokens.mono1 : lum >= 0.42 ? tokens.mono2 : tokens.mono3;
}

function roundedRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function formatTooltipVal(val, options) {
  const num = Number(val) || 0;
  if (options.fmtY) return options.fmtY(num);
  if (options.unit === '%') return `${num.toFixed(1)}%`;
  return num >= 100 ? `${Math.round(num)}` : num.toFixed(1);
}

export function drawSparkline(canvas, values, color, maxVal = 100) {
  if (!canvas) return;
  const t = getThemeTokens();
  const { ctx, w, h } = setupCanvas(canvas, 40);
  if (!values || values.length < 2) return;
  const stroke = toMonochrome(color, t.mono1, t);
  const top = Math.max(maxVal, ...values, 1);
  const padX = 3;
  const padY = 4;
  const stepX = (w - padX * 2) / (values.length - 1);

  let lastX = padX;
  let lastY = h - padY;
  ctx.beginPath();
  values.forEach((v, i) => {
    const x = padX + i * stepX;
    const y = h - padY - ((Math.max(0, v) / top) * (h - padY * 2));
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    lastX = x;
    lastY = y;
  });
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.lineTo(lastX, h);
  ctx.lineTo(padX, h);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, padY, 0, h);
  g.addColorStop(0, withAlpha(stroke, t.light ? 0.08 : 0.09));
  g.addColorStop(1, withAlpha(stroke, 0));
  ctx.fillStyle = g;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(lastX, lastY, 2.0, 0, Math.PI * 2);
  ctx.fillStyle = stroke;
  ctx.fill();
  ctx.strokeStyle = t.bgCard;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function paintMultiLineChart(canvas, state) {
  const { seriesList, options, hoverIdx } = state;
  const t = getThemeTokens();
  const height = options.height || 175;
  const { ctx, w, h } = setupCanvas(canvas, height);
  const padL = 38, padR = 12, padT = 14, padB = 26;
  const pw = w - padL - padR;
  const ph = h - padT - padB;

  const maxData = Math.max(
    options.maxVal || 100,
    ...seriesList.flatMap((s) => s.values || [])
  );

  // Subtle editorial stroke hierarchy: crisp 1.5px primary, quiet secondary/tertiary dashes.
  const monoStyles = [
    { color: t.mono1, dash: [], width: 1.5 },
    { color: t.mono2, dash: [4, 3], width: 1.35 },
    { color: t.mono3, dash: [1.5, 2.5], width: 1.25 },
    { color: t.mono2, dash: [6, 3, 1.5, 3], width: 1.25 },
  ];

  // Faint 0.06-alpha dashed gridlines (solid subtle anchor baseline)
  ctx.lineWidth = 1;
  ctx.fillStyle = t.textMuted;
  ctx.font = '400 10px "JetBrains Mono", "Cascadia Mono", ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= 4; i++) {
    const frac = i / 4;
    const y = Math.round(padT + ph * (1 - frac)) + 0.5;
    ctx.save();
    ctx.strokeStyle = i === 0 ? withAlpha(t.textPrimary, 0.09) : withAlpha(t.textPrimary, 0.06);
    ctx.setLineDash(i === 0 ? [] : [3, 3]);
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + pw, y);
    ctx.stroke();
    ctx.restore();
    const lbl = options.unit === '%'
      ? `${Math.round(maxData * frac)}%`
      : options.fmtY
        ? options.fmtY(maxData * frac)
        : String(Math.round(maxData * frac));
    ctx.fillText(lbl, padL - 8, y);
  }

  const usedColors = new Set();
  const resolvedSeries = seriesList.map((s, idx) => {
    const style = monoStyles[idx % monoStyles.length];
    const resolved = resolveCssColor(s.color, '');
    const color = (resolved && isNeutralColor(resolved) && !usedColors.has(resolved.toLowerCase()))
      ? resolved
      : style.color;
    usedColors.add(color.toLowerCase());
    const dash = Array.isArray(s.dash) ? s.dash : style.dash;
    return { ...s, strokeColor: color, strokeDash: dash, strokeWidth: style.width, idx };
  });

  const maxLen = Math.max(0, ...resolvedSeries.map((s) => (s.values ? s.values.length : 0)));
  state.metrics = { padL, padR, padT, padB, pw, ph, maxLen, maxData };

  for (const s of resolvedSeries) {
    const vals = s.values || [];
    if (vals.length < 2) continue;
    const stepX = pw / (vals.length - 1);

    let lastX = padL;
    let lastY = padT + ph;
    ctx.beginPath();
    vals.forEach((v, i) => {
      const x = padL + i * stepX;
      const y = padT + ph * (1 - Math.min(1, Math.max(0, v) / maxData));
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      lastX = x;
      lastY = y;
    });

    ctx.save();
    ctx.strokeStyle = s.strokeColor;
    ctx.lineWidth = s.strokeWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.setLineDash(s.strokeDash);
    ctx.stroke();
    ctx.restore();

    if (s.fill) {
      ctx.save();
      ctx.lineTo(lastX, padT + ph);
      ctx.lineTo(padL, padT + ph);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, padT, 0, padT + ph);
      g.addColorStop(0, withAlpha(s.strokeColor, t.light ? 0.08 : 0.09));
      g.addColorStop(1, withAlpha(s.strokeColor, 0));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }

    // Crisp endpoint indicator dot on the latest sample
    ctx.beginPath();
    ctx.arc(lastX, lastY, s.idx === 0 ? 2.6 : 2.0, 0, Math.PI * 2);
    ctx.fillStyle = s.strokeColor;
    ctx.fill();
    ctx.strokeStyle = t.bgCard;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Interactive hover crosshair & lightweight monochrome tooltip card
  if (hoverIdx !== null && maxLen >= 2) {
    const hi = Math.max(0, Math.min(maxLen - 1, hoverIdx));
    const hx = padL + (pw * hi) / (maxLen - 1);

    ctx.save();
    ctx.strokeStyle = withAlpha(t.textPrimary, 0.16);
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(Math.round(hx) + 0.5, padT);
    ctx.lineTo(Math.round(hx) + 0.5, padT + ph);
    ctx.stroke();
    ctx.restore();

    const rows = [];
    for (const s of resolvedSeries) {
      const vals = s.values || [];
      if (vals.length < 2) continue;
      const si = Math.min(vals.length - 1, Math.round((hi / (maxLen - 1)) * (vals.length - 1)));
      const v = vals[si];
      const px = padL + (pw * si) / (vals.length - 1);
      const py = padT + ph * (1 - Math.min(1, Math.max(0, v) / maxData));

      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = s.strokeColor;
      ctx.fill();
      ctx.strokeStyle = t.bgCard;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      rows.push({
        label: s.label,
        valText: formatTooltipVal(v, options),
        color: s.strokeColor,
        dash: s.strokeDash,
      });
    }

    if (rows.length) {
      const ago = maxLen - 1 - hi;
      const header = options.fmtX
        ? options.fmtX(hi, maxLen)
        : (ago === 0 ? 'Latest' : `${ago} ago`);

      const rowH = 16;
      const padX = 10;
      const padTop = 8;
      const headerH = 15;
      ctx.font = '500 9.5px "JetBrains Mono", "Cascadia Mono", ui-monospace, monospace';
      const headerW = ctx.measureText(header).width;
      let maxLabelW = 0;
      let maxValW = 0;
      for (const r of rows) {
        ctx.font = '400 10px "Inter", "Segoe UI", system-ui, sans-serif';
        maxLabelW = Math.max(maxLabelW, ctx.measureText(r.label).width);
        ctx.font = '500 10px "JetBrains Mono", "Cascadia Mono", ui-monospace, monospace';
        maxValW = Math.max(maxValW, ctx.measureText(r.valText).width);
      }

      const tipW = Math.max(118, padX * 2 + headerW, padX * 2 + 17 + maxLabelW + 14 + maxValW);
      const tipH = padTop * 2 + headerH + rows.length * rowH;
      const tx = (hx + 12 + tipW <= padL + pw) ? hx + 12 : Math.max(padL + 2, hx - tipW - 12);
      const ty = Math.max(padT + 2, Math.min(padT + ph - tipH - 2, padT + 8));

      ctx.save();
      ctx.shadowColor = t.light ? 'rgba(0, 0, 0, 0.08)' : 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      roundedRectPath(ctx, tx, ty, tipW, tipH, 7);
      ctx.fillStyle = t.bgElevated;
      ctx.fill();
      ctx.restore();

      roundedRectPath(ctx, tx, ty, tipW, tipH, 7);
      ctx.strokeStyle = t.borderStrong;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = t.textMuted;
      ctx.font = '500 9.5px "JetBrains Mono", "Cascadia Mono", ui-monospace, monospace';
      ctx.fillText(header, tx + padX, ty + padTop + 5);

      rows.forEach((r, ri) => {
        const ry = ty + padTop + headerH + ri * rowH + 6;
        ctx.save();
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 1.6;
        ctx.setLineDash(r.dash);
        ctx.beginPath();
        ctx.moveTo(tx + padX, ry);
        ctx.lineTo(tx + padX + 12, ry);
        ctx.stroke();
        ctx.restore();

        ctx.textAlign = 'left';
        ctx.fillStyle = t.textSecondary;
        ctx.font = '400 10px "Inter", "Segoe UI", system-ui, sans-serif';
        ctx.fillText(r.label, tx + padX + 17, ry);

        ctx.textAlign = 'right';
        ctx.fillStyle = t.textPrimary;
        ctx.font = '500 10px "JetBrains Mono", "Cascadia Mono", ui-monospace, monospace';
        ctx.fillText(r.valText, tx + tipW - padX, ry);
      });
    }
  }

  // Quiet bottom legend with thin dash-matched swatches
  let lx = padL;
  ctx.font = '500 10.5px "Inter", "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const s of resolvedSeries) {
    ctx.save();
    ctx.strokeStyle = s.strokeColor;
    ctx.lineWidth = 1.5;
    ctx.setLineDash(s.strokeDash);
    ctx.beginPath();
    ctx.moveTo(lx, h - 10);
    ctx.lineTo(lx + 14, h - 10);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = t.textSecondary;
    ctx.fillText(s.label, lx + 19, h - 10);
    lx += ctx.measureText(s.label).width + 34;
  }
}

export function drawMultiLineChart(canvas, seriesList, options = {}) {
  if (!canvas) return;
  let state = multiChartStore.get(canvas);
  if (!state) {
    state = { seriesList, options, hoverIdx: null, metrics: null, bound: false };
    multiChartStore.set(canvas, state);
  } else {
    state.seriesList = seriesList;
    state.options = options;
  }

  if (!state.bound) {
    state.bound = true;
    canvas.style.cursor = 'crosshair';
    canvas.addEventListener('mousemove', (e) => {
      const m = state.metrics;
      if (!m || m.maxLen < 2) return;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const ratio = Math.max(0, Math.min(1, (mx - m.padL) / Math.max(1, m.pw)));
      const nextIdx = Math.round(ratio * (m.maxLen - 1));
      if (state.hoverIdx !== nextIdx) {
        state.hoverIdx = nextIdx;
        paintMultiLineChart(canvas, state);
      }
    });
    canvas.addEventListener('mouseleave', () => {
      if (state.hoverIdx !== null) {
        state.hoverIdx = null;
        paintMultiLineChart(canvas, state);
      }
    });
  }

  paintMultiLineChart(canvas, state);
}

export function drawRingGauge(canvas, pct, color, label, sub) {
  if (!canvas) return;
  const t = getThemeTokens();
  const size = 96;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2, cy = size / 2, r = 39;
  const stroke = toMonochrome(color, t.mono1, t);
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const endAngle = -Math.PI / 2 + (Math.PI * 2 * clamped) / 100;

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = withAlpha(t.textPrimary, 0.08);
  ctx.lineWidth = 3.5;
  ctx.stroke();

  if (clamped > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, endAngle);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    if (clamped < 100) {
      ctx.beginPath();
      ctx.arc(cx + Math.cos(endAngle) * r, cy + Math.sin(endAngle) * r, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = stroke;
      ctx.fill();
      ctx.strokeStyle = t.bgCard;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  ctx.fillStyle = t.textPrimary;
  ctx.font = '500 20px "JetBrains Mono", "Cascadia Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label || `${Math.round(clamped)}`, cx, cy - (sub ? 5 : 0));

  if (sub) {
    ctx.fillStyle = t.textMuted;
    ctx.font = '500 8.5px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillText(sub, cx, cy + 13);
  }
}

export function drawRadarChart(canvas, labels, seriesA, seriesB) {
  if (!canvas) return;
  const t = getThemeTokens();
  const { ctx, w, h } = setupCanvas(canvas, 280);
  const cx = w / 2, cy = h / 2 + 4;
  const r = Math.min(w, h) * 0.34;
  const n = labels.length;

  // Concentric hairline polygon grid rings
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  for (let ring = 1; ring <= 4; ring++) {
    const rr = (r * ring) / 4;
    ctx.strokeStyle = ring === 4 ? withAlpha(t.textPrimary, 0.11) : withAlpha(t.textPrimary, 0.06);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.PI * 2 * i) / n;
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Axes & quiet labels
  ctx.font = '500 11px "Inter", "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = t.textSecondary;
  ctx.strokeStyle = withAlpha(t.textPrimary, 0.06);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.PI * 2 * i) / n;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
    const lx = cx + Math.cos(a) * (r + 18);
    const ly = cy + Math.sin(a) * (r + 14);
    ctx.textAlign = Math.abs(Math.cos(a)) < 0.2 ? 'center' : (Math.cos(a) > 0 ? 'left' : 'right');
    ctx.textBaseline = 'middle';
    ctx.fillText(labels[i], lx, ly);
  }

  const drawPoly = (s, strokeColor, dash, width, fillAlpha, hollowDots) => {
    const pts = s.values.map((v, i) => {
      const a = -Math.PI / 2 + (Math.PI * 2 * i) / n;
      const rr = (Math.max(0, Math.min(100, v)) / 100) * r;
      return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
    });
    if (!pts.length) return;

    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = withAlpha(strokeColor, fillAlpha);
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.restore();

    for (const [x, y] of pts) {
      ctx.beginPath();
      ctx.arc(x, y, hollowDots ? 2.2 : 2.6, 0, Math.PI * 2);
      ctx.fillStyle = hollowDots ? t.bgCard : strokeColor;
      ctx.fill();
      if (hollowDots) {
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
    }
  };

  // Distinct editorial solid primary polygon (mono1) vs dashed secondary polygon (mono3)
  const colorA = seriesA && isNeutralColor(resolveCssColor(seriesA.color, ''))
    ? resolveCssColor(seriesA.color, t.mono1)
    : t.mono1;
  let colorB = seriesB && isNeutralColor(resolveCssColor(seriesB.color, ''))
    ? resolveCssColor(seriesB.color, t.mono3)
    : t.mono3;
  if (seriesB && colorB.toLowerCase() === colorA.toLowerCase()) {
    colorB = t.mono3;
  }

  if (seriesB) drawPoly(seriesB, colorB, [4, 3], 1.25, t.light ? 0.07 : 0.08, true);
  if (seriesA) drawPoly(seriesA, colorA, [], 1.5, t.light ? 0.09 : 0.11, false);
}
