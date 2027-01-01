// High-DPI Squarified Treemap Disk Visualizer + Browser Folder Fallback Scanner
import { CATEGORY_META, formatBytes } from './data.js';

const MONO_CATEGORY_TONES = {
  dark: {
    app:     { top: '#d4d4d8', mid: '#b0b0b8', bottom: '#82828c', swatch: '#d4d4d8', ink: '#09090b', sub: '#27272a', darkText: true },
    video:   { top: '#b4b4bc', mid: '#92929c', bottom: '#686872', swatch: '#b4b4bc', ink: '#09090b', sub: '#18181b', darkText: true },
    archive: { top: '#9898a2', mid: '#787882', bottom: '#50505a', swatch: '#9898a2', ink: '#09090b', sub: '#18181b', darkText: true },
    doc:     { top: '#767680', mid: '#5b5b64', bottom: '#3a3a42', swatch: '#767680', ink: '#fafafa', sub: '#e4e4e7', darkText: false },
    image:   { top: '#686872', mid: '#505059', bottom: '#32323a', swatch: '#686872', ink: '#fafafa', sub: '#d4d4d8', darkText: false },
    audio:   { top: '#585861', mid: '#42424a', bottom: '#28282e', swatch: '#585861', ink: '#fafafa', sub: '#d4d4d8', darkText: false },
    code:    { top: '#4a4a52', mid: '#36363e', bottom: '#1f1f25', swatch: '#4a4a52', ink: '#f4f4f6', sub: '#b4b4bc', darkText: false },
    other:   { top: '#3c3c44', mid: '#2a2a30', bottom: '#18181d', swatch: '#3c3c44', ink: '#e4e4e7', sub: '#a1a1aa', darkText: false },
    system:  { top: '#2e2e34', mid: '#202026', bottom: '#121216', swatch: '#2e2e34', ink: '#e4e4e7', sub: '#a1a1aa', darkText: false },
  },
  light: {
    app:     { top: '#27272a', mid: '#3a3a42', bottom: '#18181b', swatch: '#27272a', ink: '#fafafa', sub: '#d4d4d8', darkText: false },
    video:   { top: '#3f3f46', mid: '#52525b', bottom: '#27272a', swatch: '#3f3f46', ink: '#fafafa', sub: '#d4d4d8', darkText: false },
    archive: { top: '#52525b', mid: '#63636c', bottom: '#38383f', swatch: '#52525b', ink: '#fafafa', sub: '#e4e4e7', darkText: false },
    image:   { top: '#a8a8b2', mid: '#92929c', bottom: '#7a7a84', swatch: '#92929c', ink: '#09090b', sub: '#18181b', darkText: true },
    doc:     { top: '#c4c4cc', mid: '#b0b0b8', bottom: '#96969f', swatch: '#b0b0b8', ink: '#09090b', sub: '#27272a', darkText: true },
    audio:   { top: '#d4d4d8', mid: '#c0c0c8', bottom: '#a8a8b2', swatch: '#c0c0c8', ink: '#09090b', sub: '#27272a', darkText: true },
    code:    { top: '#e4e4e7', mid: '#d0d0d6', bottom: '#babac2', swatch: '#d0d0d6', ink: '#09090b', sub: '#3f3f46', darkText: true },
    other:   { top: '#ececef', mid: '#dadae0', bottom: '#c4c4cc', swatch: '#dadae0', ink: '#18181b', sub: '#3f3f46', darkText: true },
    system:  { top: '#fafafa', mid: '#e8e8ec', bottom: '#d4d4d8', swatch: '#e8e8ec', ink: '#18181b', sub: '#52525b', darkText: true },
  },
};

function isLightMode() {
  return document.documentElement.dataset.theme === 'light';
}

export function getMonoCategoryTone(cat, light = isLightMode()) {
  const palette = light ? MONO_CATEGORY_TONES.light : MONO_CATEGORY_TONES.dark;
  return palette[cat] || palette.other;
}

/**
 * Bruls-Huizinga-van Wijk Squarified Treemap Layout
 * Places largest items first in near-square proportional boxes.
 */
function squarify(items, rect) {
  if (!items.length || rect.w <= 0 || rect.h <= 0) return [];
  const total = items.reduce((s, it) => s + it.size, 0);
  if (total <= 0) return [];

  const areaTotal = rect.w * rect.h;
  const scaled = items
    .filter((it) => it.size > 0)
    .map((it) => ({ node: it, area: (it.size / total) * areaTotal }));

  const out = [];
  let row = [];
  let cur = { ...rect };

  const worstRatio = (r, side) => {
    if (!r.length || side <= 0) return Infinity;
    const sum = r.reduce((s, x) => s + x.area, 0);
    const maxA = Math.max(...r.map((x) => x.area));
    const minA = Math.min(...r.map((x) => x.area));
    const s2 = side * side;
    const sum2 = sum * sum;
    return Math.max((s2 * maxA) / sum2, sum2 / (s2 * minA));
  };

  const layoutRow = (r) => {
    const sum = r.reduce((s, x) => s + x.area, 0);
    if (cur.w >= cur.h) {
      const colW = sum / cur.h;
      let y = cur.y;
      for (const it of r) {
        const ih = it.area / colW;
        out.push({ node: it.node, x: cur.x, y, w: colW, h: ih });
        y += ih;
      }
      cur.x += colW;
      cur.w = Math.max(0, cur.w - colW);
    } else {
      const rowH = sum / cur.w;
      let x = cur.x;
      for (const it of r) {
        const iw = it.area / rowH;
        out.push({ node: it.node, x, y: cur.y, w: iw, h: rowH });
        x += iw;
      }
      cur.y += rowH;
      cur.h = Math.max(0, cur.h - rowH);
    }
  };

  for (const item of scaled) {
    const shortSide = Math.min(cur.w, cur.h);
    if (!row.length || worstRatio([...row, item], shortSide) <= worstRatio(row, shortSide)) {
      row.push(item);
    } else {
      layoutRow(row);
      row = [item];
    }
  }
  if (row.length) layoutRow(row);
  return out;
}

function getFolderDominantCategory(node) {
  if (!node.isDir) return node.category || 'other';
  if (!node.children || !node.children.length) return 'other';
  const tally = {};
  const walk = (n, depth) => {
    if (depth > 3) return;
    if (!n.isDir) {
      const c = n.category || 'other';
      tally[c] = (tally[c] || 0) + (n.size || 0);
      return;
    }
    if (n.children) for (const ch of n.children) walk(ch, depth + 1);
  };
  walk(node, 0);
  let best = 'other', max = -1;
  for (const [k, v] of Object.entries(tally)) {
    if (v > max) { max = v; best = k; }
  }
  return best;
}

export class TreemapRenderer {
  constructor(canvas, tooltipEl, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.tooltip = tooltipEl;
    this.cb = callbacks;
    this.rootNode = null;
    this.activeNode = null;
    this.selectedPath = null;
    this.hoverBox = null;
    this.externalHoverPath = null;
    this.filterCategory = null;
    this.boxes = []; // flat leaf/clickable boxes for hit testing (ordered top-most last)
    this.width = 0;
    this.height = 0;
    this.dpr = window.devicePixelRatio || 1;
    this._animAlpha = 1;
    this._animRaf = null;
    this._bindEvents();
  }

  _bindEvents() {
    this.canvas.addEventListener('mousemove', (e) => this._onMove(e));
    this.canvas.addEventListener('mouseleave', () => {
      this.hoverBox = null;
      this.tooltip.hidden = true;
      if (this.cb.onHover) this.cb.onHover(null);
      this.draw();
    });
    this.canvas.addEventListener('click', (e) => this._onClick(e));
    this.canvas.addEventListener('dblclick', (e) => this._onDblClick(e));
  }

  highlightPath(path) {
    if (this.externalHoverPath === path) return;
    this.externalHoverPath = path || null;
    this.draw();
  }

  _makeIconSvg(isDir) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '13');
    svg.setAttribute('height', '13');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.6');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.style.flexShrink = '0';
    svg.style.opacity = '0.75';
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', isDir
      ? 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z'
      : 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6');
    svg.appendChild(path);
    return svg;
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = Math.floor(rect.width);
    this.height = Math.floor(rect.height);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.draw();
  }

  setData(rootNode, activeNode = null) {
    const changed = this.activeNode && activeNode && this.activeNode.path !== activeNode.path;
    this.rootNode = rootNode;
    this.activeNode = activeNode || rootNode;
    this.hoverBox = null;
    if (this._animRaf) { cancelAnimationFrame(this._animRaf); this._animRaf = null; }
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (changed && !reduce) {
      const start = performance.now();
      const dur = 180;
      const tick = (now) => {
        const t = Math.min(1, (now - start) / dur);
        this._animAlpha = 0.25 + 0.75 * (1 - Math.pow(1 - t, 3));
        this.draw();
        if (t < 1) this._animRaf = requestAnimationFrame(tick);
        else { this._animAlpha = 1; this._animRaf = null; }
      };
      this._animRaf = requestAnimationFrame(tick);
    } else {
      this._animAlpha = 1;
      this.draw();
    }
  }

  setFilter(cat) {
    this.filterCategory = cat === this.filterCategory ? null : cat;
    this.draw();
    return this.filterCategory;
  }

  setSelected(path) {
    this.selectedPath = path;
    this.draw();
  }

  draw() {
    const ctx = this.ctx;
    if (!ctx || this.width < 10 || this.height < 10) return;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    const light = isLightMode();
    const stageBg = light ? '#ececef' : '#08080a';
    const frameBg = light ? '#e2e2e7' : '#111115';
    const frameDimBg = light ? 'rgba(226, 226, 231, 0.72)' : 'rgba(17, 17, 21, 0.68)';
    const frameBorder = light ? 'rgba(24, 24, 27, 0.22)' : 'rgba(212, 212, 216, 0.20)';
    const frameHdr = light ? '#18181b' : '#d4d4d8';
    const frameHdrDim = light ? 'rgba(113, 113, 122, 0.45)' : 'rgba(161, 161, 170, 0.35)';
    const boxOutline = light ? 'rgba(255, 255, 255, 0.85)' : 'rgba(8, 8, 10, 0.85)';
    const selOuter = light ? '#09090b' : '#f4f4f6';
    const selInner = light ? '#fafafa' : '#09090b';
    const hoverOuter = light ? '#18181b' : '#ffffff';
    const hoverInner = light ? '#ffffff' : '#09090b';
    const emptyText = light ? '#52525b' : '#71717a';
    const glossLight = light ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.14)';
    const glossDark = light ? 'rgba(0, 0, 0, 0.08)' : 'rgba(0, 0, 0, 0.28)';

    // Monochrome obsidian (dark) / alabaster (light) stage background
    ctx.fillStyle = stageBg;
    ctx.fillRect(0, 0, this.width, this.height);

    this.boxes = [];
    const node = this.activeNode;
    if (!node || !node.children || !node.children.length) {
      ctx.fillStyle = emptyText;
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(node ? `${node.name} — ${formatBytes(node.size)} (empty or leaf item)` : 'No scan data loaded', this.width / 2, this.height / 2);
      ctx.restore();
      return;
    }

    const totalSize = node.size || 1;
    const baseAlpha = this._animAlpha;
    ctx.globalAlpha = baseAlpha;

    const renderLevel = (children, rect, depth, parentNode) => {
      const laid = squarify(children, rect);
      const pad = depth === 0 ? 2 : 1;
      let tinyCount = 0;
      let tinyBytes = 0;
      let tinyFiles = 0;
      let tMinX = Infinity, tMinY = Infinity, tMaxX = -Infinity, tMaxY = -Infinity;

      for (const item of laid) {
        const bx = item.x + pad * 0.5;
        const by = item.y + pad * 0.5;
        const bw = item.w - pad;
        const bh = item.h - pad;
        if (bw < 3 || bh < 3) {
          if (bw > 0 && bh > 0) {
            tinyCount += 1;
            tinyBytes += item.node.size || 0;
            tinyFiles += item.node.fileCount || 1;
            tMinX = Math.min(tMinX, bx);
            tMinY = Math.min(tMinY, by);
            tMaxX = Math.max(tMaxX, bx + Math.max(0.5, bw));
            tMaxY = Math.max(tMaxY, by + Math.max(0.5, bh));
          }
          continue;
        }

        const n = item.node;
        const cat = getFolderDominantCategory(n);
        const tone = getMonoCategoryTone(cat, light);
        const dimmed = this.filterCategory && cat !== this.filterCategory;
        const hasVisibleKids = n.isDir && n.children && n.children.length > 0 && depth < 2 && bw > 46 && bh > 38;

        if (hasVisibleKids) {
          // Outer folder frame with subtle monochrome label strip
          ctx.fillStyle = dimmed ? frameDimBg : frameBg;
          ctx.fillRect(bx, by, bw, bh);
          ctx.strokeStyle = this.selectedPath === n.path ? selOuter : frameBorder;
          ctx.lineWidth = this.selectedPath === n.path ? 2 : 1;
          ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

          const hdrH = bh > 54 && bw > 80 ? 17 : 0;
          if (hdrH > 0) {
            ctx.fillStyle = dimmed ? frameHdrDim : frameHdr;
            ctx.font = '500 10.5px "Inter", "Segoe UI", system-ui, sans-serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            const label = this._fitText(ctx, `${n.name} (${formatBytes(n.size)})`, bw - 10);
            ctx.fillText(label, bx + 5, by + hdrH / 2 + 0.5);
          }

          this.boxes.push({ node: n, parent: parentNode, cat, x: bx, y: by, w: bw, h: bh, depth, totalSize, isFrame: true });
          renderLevel(n.children, { x: bx + 2, y: by + hdrH + 1, w: bw - 4, h: bh - hdrH - 3 }, depth + 1, n);
        } else {
          // Leaf box (or collapsed small folder) with tactile monochrome cushion shading
          ctx.save();
          ctx.globalAlpha = baseAlpha * (dimmed ? 0.16 : 0.96);
          const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
          grad.addColorStop(0, tone.top);
          grad.addColorStop(0.45, tone.mid);
          grad.addColorStop(1, tone.bottom);
          ctx.fillStyle = grad;
          ctx.fillRect(bx, by, bw, bh);

          // Subtle gloss highlight for crisp matte metallic finish
          const gloss = ctx.createRadialGradient(bx + bw * 0.3, by + bh * 0.25, 2, bx + bw * 0.5, by + bh * 0.5, Math.max(bw, bh) * 0.85);
          gloss.addColorStop(0, glossLight);
          gloss.addColorStop(1, glossDark);
          ctx.fillStyle = gloss;
          ctx.fillRect(bx, by, bw, bh);
          ctx.restore();

          // Hairline box outline
          ctx.strokeStyle = boxOutline;
          ctx.lineWidth = 1;
          ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

          // Adaptive text label inside big/medium boxes
          if (!dimmed && bw > 54 && bh > 28) {
            ctx.fillStyle = tone.ink;
            ctx.font = `600 ${bw > 150 && bh > 60 ? 12 : 10.5}px "Inter", "Segoe UI", system-ui, sans-serif`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.shadowColor = tone.darkText ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.45)';
            ctx.shadowBlur = 2;
            const nameTxt = this._fitText(ctx, n.name, bw - 12);
            ctx.fillText(nameTxt, bx + 6, by + 6);
            if (bh > 42) {
              ctx.font = '400 10px "JetBrains Mono", ui-monospace, monospace';
              ctx.fillStyle = tone.sub;
              const pct = ((n.size / totalSize) * 100).toFixed(n.size / totalSize >= 0.1 ? 1 : 2);
              const sizeTxt = this._fitText(ctx, `${formatBytes(n.size)} · ${pct}%`, bw - 12);
              ctx.fillText(sizeTxt, bx + 6, by + (bw > 150 && bh > 60 ? 23 : 20));
            }
            ctx.shadowBlur = 0;
          }

          this.boxes.push({ node: n, parent: parentNode, cat, x: bx, y: by, w: bw, h: bh, depth, totalSize, isFrame: false });
        }
      }

      // Group <3px items into one subtle inspectable "Other small files" bucket
      if (tinyCount > 0 && isFinite(tMinX)) {
        const uw = Math.max(3, tMaxX - tMinX);
        const uh = Math.max(3, tMaxY - tMinY);
        ctx.fillStyle = light ? 'rgba(24,24,27,0.10)' : 'rgba(255,255,255,0.06)';
        ctx.fillRect(tMinX, tMinY, uw, uh);
        ctx.strokeStyle = frameBorder;
        ctx.lineWidth = 0.75;
        ctx.strokeRect(tMinX + 0.5, tMinY + 0.5, Math.max(0, uw - 1), Math.max(0, uh - 1));
        const bucketNode = {
          name: `${tinyCount} smaller item${tinyCount > 1 ? 's' : ''}`,
          path: parentNode?.path || node.path,
          isDir: Boolean(parentNode?.isDir),
          size: tinyBytes,
          fileCount: tinyFiles,
          category: 'other',
          children: [],
          isBucket: true,
        };
        this.boxes.push({ node: bucketNode, parent: parentNode, cat: 'other', x: tMinX, y: tMinY, w: uw, h: uh, depth, totalSize, isFrame: false, isBucket: true });
      }
    };

    renderLevel(node.children, { x: 2, y: 2, w: this.width - 4, h: this.height - 4 }, 0, node);
    ctx.globalAlpha = 1;

    // Draw selected highlight with dual hairline so it pops on both light and dark tiles
    if (this.selectedPath) {
      const sel = this._findByPath(this.selectedPath);
      if (sel) {
        ctx.strokeStyle = selOuter;
        ctx.lineWidth = 2;
        ctx.strokeRect(sel.x + 1, sel.y + 1, Math.max(0, sel.w - 2), Math.max(0, sel.h - 2));
        ctx.strokeStyle = selInner;
        ctx.lineWidth = 0.8;
        ctx.strokeRect(sel.x + 2.5, sel.y + 2.5, Math.max(0, sel.w - 5), Math.max(0, sel.h - 5));
      }
    }

    // Draw hover highlight (canvas pointer or synced from Largest Files table)
    const activeHover = this.hoverBox || (this.externalHoverPath ? this._findByPath(this.externalHoverPath) : null);
    if (activeHover) {
      ctx.strokeStyle = hoverOuter;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(activeHover.x + 1, activeHover.y + 1, Math.max(0, activeHover.w - 2), Math.max(0, activeHover.h - 2));
      ctx.strokeStyle = hoverInner;
      ctx.lineWidth = 0.75;
      ctx.strokeRect(activeHover.x + 2.5, activeHover.y + 2.5, Math.max(0, activeHover.w - 5), Math.max(0, activeHover.h - 5));
    }

    ctx.restore();
  }

  _findByPath(path) {
    for (let i = this.boxes.length - 1; i >= 0; i--) {
      if (this.boxes[i].node.path === path) return this.boxes[i];
    }
    return null;
  }

  _hitTest(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    // Reverse order so deepest/smallest box wins
    for (let i = this.boxes.length - 1; i >= 0; i--) {
      const b = this.boxes[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
    }
    return null;
  }

  _onMove(e) {
    const hit = this._hitTest(e.clientX, e.clientY);
    if (hit !== this.hoverBox) {
      this.hoverBox = hit;
      if (this.cb.onHover) this.cb.onHover(hit ? hit.node : null);
      this.draw();
    }
    if (!hit) {
      this.tooltip.hidden = true;
      return;
    }
    const n = hit.node;
    const meta = CATEGORY_META[hit.cat] || CATEGORY_META.other;
    const pctRoot = ((n.size / (hit.totalSize || 1)) * 100).toFixed(2);
    const parentSize = hit.parent ? hit.parent.size : hit.totalSize;
    const pctParent = ((n.size / (parentSize || 1)) * 100).toFixed(1);

    this.tooltip.replaceChildren();
    const nameEl = document.createElement('div');
    nameEl.className = 'tt-name';
    nameEl.style.display = 'flex';
    nameEl.style.alignItems = 'center';
    nameEl.style.gap = '6px';
    nameEl.append(this._makeIconSvg(n.isDir), document.createTextNode(n.name));
    const pathEl = document.createElement('div');
    pathEl.className = 'tt-path';
    pathEl.textContent = n.path;
    const grid = document.createElement('div');
    grid.className = 'tt-grid';
    const rows = [
      ['Size', formatBytes(n.size)],
      ['Share of View', `${pctRoot}%`],
      ['Share of Folder', `${pctParent}%`],
      ['Category', n.isBucket ? 'Grouped (<3px)' : meta.label],
      ['Files', n.fileCount ? String(n.fileCount.toLocaleString()) : '1'],
      ['Action', n.isBucket ? 'Click to inspect parent' : (n.isDir ? 'Double-click to zoom' : 'Click to inspect')],
    ];
    for (const [k, v] of rows) {
      const ke = document.createElement('span'); ke.className = 'tt-k'; ke.textContent = k;
      const ve = document.createElement('span'); ve.className = 'tt-v'; ve.textContent = v;
      grid.append(ke, ve);
    }
    this.tooltip.append(nameEl, pathEl, grid);
    this.tooltip.hidden = false;

    const tx = Math.min(window.innerWidth - 350, e.clientX + 16);
    const ty = Math.min(window.innerHeight - 170, e.clientY + 14);
    this.tooltip.style.left = `${Math.max(8, tx)}px`;
    this.tooltip.style.top = `${Math.max(8, ty)}px`;
  }

  _onClick(e) {
    const hit = this._hitTest(e.clientX, e.clientY);
    if (!hit) return;
    const targetNode = hit.isBucket && hit.parent ? hit.parent : hit.node;
    this.selectedPath = targetNode.path;
    this.draw();
    if (this.cb.onSelect) this.cb.onSelect(targetNode, hit.parent);
  }

  _onDblClick(e) {
    const hit = this._hitTest(e.clientX, e.clientY);
    if (!hit) return;
    if (hit.node.isDir && hit.node.children && hit.node.children.length > 0 && this.cb.onDrill) {
      this.cb.onDrill(hit.node);
    }
  }

  _fitText(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let s = text;
    while (s.length > 3 && ctx.measureText(s + '…').width > maxW) {
      s = s.slice(0, -1);
    }
    return s + '…';
  }
}

/**
 * Client-side fallback scanner using <input webkitdirectory> FileList
 * Builds the exact same tree shape as server.ps1 / server_macos.py!
 */
export function scanFileListToTree(fileList) {
  const t0 = performance.now();
  const rootName = fileList[0]?.webkitRelativePath?.split('/')[0] || 'Selected Folder';
  const root = { name: rootName, path: rootName, isDir: true, size: 0, fileCount: 0, childrenMap: new Map() };
  const cats = {};
  const topFiles = [];

  const extCat = (name) => {
    const m = name.toLowerCase().match(/\.[a-z0-9]+$/);
    const ext = m ? m[0] : '';
    if (['.mp4','.mkv','.mov','.avi','.webm'].includes(ext)) return ['video', ext];
    if (['.zip','.rar','.7z','.iso','.dmg','.tar','.gz'].includes(ext)) return ['archive', ext];
    if (['.exe','.dll','.app','.bin','.pak'].includes(ext)) return ['app', ext];
    if (['.sys','.log','.tmp','.dmp','.bak'].includes(ext)) return ['system', ext];
    if (['.png','.jpg','.jpeg','.webp','.gif','.svg','.heic','.psd'].includes(ext)) return ['image', ext];
    if (['.mp3','.wav','.flac','.m4a','.ogg'].includes(ext)) return ['audio', ext];
    if (['.js','.ts','.py','.html','.css','.json','.md','.cs','.go','.rs'].includes(ext)) return ['code', ext];
    if (['.pdf','.docx','.xlsx','.pptx','.txt','.csv'].includes(ext)) return ['doc', ext];
    return ['other', ext];
  };

  for (const f of fileList) {
    const parts = (f.webkitRelativePath || f.name).split('/');
    const [cat, ext] = extCat(f.name);
    cats[cat] = cats[cat] || { bytes: 0, count: 0 };
    cats[cat].bytes += f.size;
    cats[cat].count += 1;

    const fn = { name: f.name, path: f.webkitRelativePath || f.name, size: f.size, isDir: false, fileCount: 1, ext, category: cat, mtime: f.lastModified || 0 };
    if (topFiles.length < 40 || f.size > topFiles[topFiles.length - 1].size) {
      topFiles.push(fn);
      topFiles.sort((a, b) => b.size - a.size);
      if (topFiles.length > 40) topFiles.pop();
    }

    let cur = root;
    cur.size += f.size;
    cur.fileCount += 1;
    for (let i = 1; i < parts.length - 1; i++) {
      const seg = parts[i];
      let next = cur.childrenMap.get(seg);
      if (!next) {
        next = { name: seg, path: parts.slice(0, i + 1).join('/'), isDir: true, size: 0, fileCount: 0, childrenMap: new Map() };
        cur.childrenMap.set(seg, next);
      }
      next.size += f.size;
      next.fileCount += 1;
      cur = next;
    }
    cur.childrenMap.set(f.name + Math.random().toString(36).slice(2, 5), fn);
  }

  const finalize = (node) => {
    if (!node.isDir) return node;
    const kids = Array.from(node.childrenMap.values()).map(finalize).sort((a, b) => b.size - a.size);
    delete node.childrenMap;
    node.children = kids.slice(0, 40);
    return node;
  };
  const tree = finalize(root);
  return {
    rootPath: rootName,
    scanMs: Math.round(performance.now() - t0),
    totalFiles: fileList.length,
    totalDirs: 0,
    skipped: 0,
    truncated: false,
    driveTotal: tree.size,
    driveFree: 0,
    categories: cats,
    topFiles,
    tree,
    localOnly: true,
    canDelete: false,
  };
}

/**
 * Real W3C File System Access API scanner (showDirectoryPicker).
 * Retains parent directory handles so files/folders can be genuinely deleted from disk
 * after user permission + confirmation, even on GitHub Pages / Vercel!
 */
export async function scanDirectoryHandleToTree(rootHandle, { maxDepth = 4, maxFiles = 25000, writable = false, onProgress = null } = {}) {
  const t0 = performance.now();
  const cats = {};
  const topFiles = [];
  const handles = new Map();
  let totalFiles = 0;
  let totalDirs = 0;
  let skipped = 0;
  let truncated = false;

  const extCat = (name) => {
    const m = name.toLowerCase().match(/\.[a-z0-9]+$/);
    const ext = m ? m[0] : '';
    if (['.mp4','.mkv','.mov','.avi','.webm','.m4v'].includes(ext)) return ['video', ext];
    if (['.zip','.rar','.7z','.iso','.dmg','.tar','.gz','.xz','.esd','.wim'].includes(ext)) return ['archive', ext];
    if (['.exe','.dll','.app','.bin','.pak','.msi','.msix'].includes(ext)) return ['app', ext];
    if (['.sys','.log','.tmp','.dmp','.bak','.etl','.evtx'].includes(ext)) return ['system', ext];
    if (['.png','.jpg','.jpeg','.webp','.gif','.svg','.heic','.psd','.raw'].includes(ext)) return ['image', ext];
    if (['.mp3','.wav','.flac','.m4a','.ogg','.opus'].includes(ext)) return ['audio', ext];
    if (['.js','.ts','.py','.html','.css','.json','.md','.cs','.go','.rs','.ps1','.sh'].includes(ext)) return ['code', ext];
    if (['.pdf','.docx','.xlsx','.pptx','.txt','.csv'].includes(ext)) return ['doc', ext];
    return ['other', ext];
  };

  async function walk(dirHandle, path, depth) {
    totalDirs++;
    const node = { name: dirHandle.name, path, isDir: true, size: 0, fileCount: 0, mtime: 0 };
    const children = depth < maxDepth ? [] : null;
    try {
      for await (const [entryName, entryHandle] of dirHandle.entries()) {
        if (totalFiles >= maxFiles) { truncated = true; break; }
        const childPath = `${path}/${entryName}`;
        if (writable) {
          handles.set(childPath, { parentHandle: dirHandle, entryName, isDir: entryHandle.kind === 'directory' });
        }
        if (entryHandle.kind === 'file') {
          try {
            const f = await entryHandle.getFile();
            const [cat, ext] = extCat(entryName);
            totalFiles++;
            node.fileCount++;
            node.size += f.size;
            cats[cat] = cats[cat] || { bytes: 0, count: 0 };
            cats[cat].bytes += f.size;
            cats[cat].count += 1;
            const fn = { name: entryName, path: childPath, size: f.size, isDir: false, fileCount: 1, ext, category: cat, mtime: f.lastModified || 0 };
            if (topFiles.length < 40 || f.size > topFiles[topFiles.length - 1].size) {
              topFiles.push(fn);
              topFiles.sort((a, b) => b.size - a.size);
              if (topFiles.length > 40) topFiles.pop();
            }
            if (children && f.size > 0) children.push(fn);
            if (onProgress && totalFiles % 250 === 0) onProgress(totalFiles, path);
          } catch { skipped++; }
        } else if (entryHandle.kind === 'directory') {
          const ch = await walk(entryHandle, childPath, depth + 1);
          node.size += ch.size;
          node.fileCount += ch.fileCount;
          if (children && ch.size > 0) children.push(ch);
        }
      }
    } catch { skipped++; }
    if (children) {
      children.sort((a, b) => b.size - a.size);
      if (children.length > 36) {
        const rest = children.splice(36);
        const rsz = rest.reduce((s, x) => s + x.size, 0);
        const rfc = rest.reduce((s, x) => s + (x.fileCount || 1), 0);
        if (rsz > 0) children.push({ name: `Other smaller items (${rfc} files)`, path, size: rsz, isDir: false, fileCount: rfc, ext: '', category: 'other', mtime: 0 });
      }
      node.children = children;
    }
    return node;
  }

  const tree = await walk(rootHandle, rootHandle.name, 0);
  return {
    rootPath: rootHandle.name,
    rootHandle,
    handles,
    canDelete: writable,
    scanMs: Math.round(performance.now() - t0),
    totalFiles,
    totalDirs,
    skipped,
    truncated,
    driveTotal: tree.size,
    driveFree: 0,
    categories: cats,
    topFiles,
    tree,
    localOnly: false,
    webFs: true,
  };
}
