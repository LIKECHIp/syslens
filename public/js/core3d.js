// SysLens Interactive 3D Hardware Core (Zero Dependencies, Pure Canvas 3D Projection)
// Supports drag-to-orbit, inertia, theme-aware obsidian/titanium shading & live CPU reactivity.

function makeIcosahedron(radius = 1) {
  const t = (1 + Math.sqrt(5)) / 2;
  const raw = [
    [-1,  t,  0], [ 1,  t,  0], [-1, -t,  0], [ 1, -t,  0],
    [ 0, -1,  t], [ 0,  1,  t], [ 0, -1, -t], [ 0,  1, -t],
    [ t,  0, -1], [ t,  0,  1], [-t,  0, -1], [-t,  0,  1],
  ];
  const verts = raw.map(([x, y, z]) => {
    const len = Math.hypot(x, y, z);
    return [(x / len) * radius, (y / len) * radius, (z / len) * radius];
  });
  const faces = [
    [0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],
    [1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
    [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],
    [4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1],
  ];
  const edgeSet = new Set();
  const edges = [];
  for (const [a, b, c] of faces) {
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const key = u < v ? `${u}:${v}` : `${v}:${u}`;
      if (!edgeSet.has(key)) { edgeSet.add(key); edges.push([u, v]); }
    }
  }
  return { verts, faces, edges };
}

function makeOctahedron(radius = 0.52) {
  const verts = [
    [ radius, 0, 0], [-radius, 0, 0],
    [0,  radius, 0], [0, -radius, 0],
    [0, 0,  radius], [0, 0, -radius],
  ];
  const faces = [
    [0,2,4],[2,1,4],[1,3,4],[3,0,4],
    [2,0,5],[1,2,5],[3,1,5],[0,3,5],
  ];
  return { verts, faces };
}

function rotatePoint([x, y, z], rx, ry) {
  // Y rotation
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  // X rotation
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const y2 = y * cx - z1 * sx;
  const z2 = y * sx + z1 * cx;
  return [x1, y2, z2];
}

function makeRing(radius, segs = 96, tiltX = 0, tiltZ = 0) {
  const pts = [];
  const cx = Math.cos(tiltX), sx = Math.sin(tiltX);
  const cz = Math.cos(tiltZ), sz = Math.sin(tiltZ);
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    let x = Math.cos(a) * radius;
    let y = 0;
    let z = Math.sin(a) * radius;
    // tiltX
    const y1 = y * cx - z * sx;
    const z1 = y * sx + z * cx;
    // tiltZ
    const x2 = x * cz - y1 * sz;
    const y2 = x * sz + y1 * cz;
    pts.push([x2, y2, z1, i % 8 === 0]);
  }
  return pts;
}

export function mountCore3D(canvas, getMetrics = () => ({ cpuPct: 18, ramPct: 45 })) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const outer = makeIcosahedron(1.0);
  const inner = makeOctahedron(0.5);
  const rings = [
    { pts: makeRing(1.36, 96, 1.18, 0.25), speed: 0.28, dash: true },
    { pts: makeRing(1.56, 72, 0.52, -0.58), speed: -0.19, dash: false },
    { pts: makeRing(1.72, 48, 1.48, -0.15), speed: 0.12, dash: true },
  ];

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let rotX = 0.42;
  let rotY = 0.65;
  let velX = 0;
  let velY = 0.0045;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let rafId = 0;
  let w = 0;
  let h = 0;
  let dpr = 1;
  let lastTime = performance.now();

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(120, Math.round(rect.width || 320));
    h = Math.max(120, Math.round(rect.height || 260));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  };

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(canvas);
  resize();

  const onDown = (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
    canvas.style.cursor = 'grabbing';
  };
  const onMove = (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    velY = dx * 0.008;
    velX = dy * 0.008;
    rotY += velY;
    rotX = Math.max(-1.35, Math.min(1.35, rotX + velX));
  };
  const onUp = () => {
    dragging = false;
    canvas.style.cursor = 'grab';
  };

  canvas.style.cursor = 'grab';
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);

  const project = ([x, y, z], scale, fov = 4.2) => {
    const k = fov / (fov + z);
    return [w / 2 + x * scale * k, h / 2 + y * scale * k, z, k];
  };

  const renderFrame = (now) => {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const { cpuPct = 18 } = getMetrics();
    const speedMult = 1 + Math.min(1.8, cpuPct / 55);
    const isLight = document.documentElement.dataset.theme === 'light';

    if (!dragging && !reduced) {
      rotY += (velY * 0.25 + 0.0042 * speedMult) * (dt * 60);
      rotX += velX * 0.15;
      velX *= 0.92;
      velY *= 0.96;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const scale = Math.min(w, h) * 0.245;

    // Subtle radial ambient depth behind core
    const grad = ctx.createRadialGradient(w / 2, h / 2, scale * 0.1, w / 2, h / 2, scale * 2.05);
    if (isLight) {
      grad.addColorStop(0, 'rgba(24,24,27,0.08)');
      grad.addColorStop(0.55, 'rgba(24,24,27,0.02)');
      grad.addColorStop(1, 'rgba(24,24,27,0)');
    } else {
      grad.addColorStop(0, 'rgba(244,244,246,0.12)');
      grad.addColorStop(0.52, 'rgba(212,212,216,0.03)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Draw orbital rings
    rings.forEach((ring, ri) => {
      const spin = reduced ? 0 : (now * 0.0005 * ring.speed * speedMult);
      const rPts = ring.pts.map(([x, y, z, major]) => {
        const p = rotatePoint([x, y, z], rotX * 0.55, rotY * 0.65 + spin + ri * 0.3);
        return [...project(p, scale), major];
      });
      ctx.beginPath();
      rPts.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.strokeStyle = isLight ? `rgba(24,24,27,${ri === 0 ? 0.22 : 0.11})` : `rgba(244,244,246,${ri === 0 ? 0.24 : 0.11})`;
      ctx.lineWidth = ri === 0 ? 1 : 0.75;
      ctx.setLineDash(ring.dash ? [4, 5] : []);
      ctx.stroke();
      ctx.setLineDash([]);

      // Micro degree tick dots
      for (const [px, py, pz, major] of rPts) {
        if (!major) continue;
        const alpha = Math.max(0.08, Math.min(0.65, 0.36 - pz * 0.16));
        ctx.fillStyle = isLight ? `rgba(24,24,27,${alpha})` : `rgba(244,244,246,${alpha})`;
        ctx.fillRect(px - 1, py - 1, 2, 2);
      }
    });

    // Transform inner solid metallic octahedron
    const light = [-0.5, -0.7, -0.6];
    const lLen = Math.hypot(...light);
    const lDir = light.map((v) => v / lLen);
    const pulse = reduced ? 1 : (1 + Math.sin(now * 0.0022 * speedMult) * 0.035);

    const innerRot = inner.verts.map((v) => rotatePoint(v.map((c) => c * pulse), -rotX * 1.15, -rotY * 1.3));
    const innerFaces = inner.faces.map(([a, b, c]) => {
      const va = innerRot[a], vb = innerRot[b], vc = innerRot[c];
      const ux = vb[0] - va[0], uy = vb[1] - va[1], uz = vb[2] - va[2];
      const vx = vc[0] - va[0], vy = vc[1] - va[1], vz = vc[2] - va[2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      const diff = Math.max(0.08, Math.min(1, (nx * lDir[0] + ny * lDir[1] + nz * lDir[2]) / nl));
      const cz = (va[2] + vb[2] + vc[2]) / 3;
      return { pts: [va, vb, vc], cz, diff };
    }).sort((a, b) => b.cz - a.cz);

    for (const f of innerFaces) {
      const p0 = project(f.pts[0], scale);
      const p1 = project(f.pts[1], scale);
      const p2 = project(f.pts[2], scale);
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.closePath();
      if (isLight) {
        const shade = Math.round(215 - f.diff * 155);
        ctx.fillStyle = `rgba(${shade},${shade},${shade + 4},0.92)`;
        ctx.strokeStyle = 'rgba(24,24,27,0.35)';
      } else {
        const shade = Math.round(26 + f.diff * 145);
        ctx.fillStyle = `rgba(${shade},${shade},${shade + 4},0.88)`;
        ctx.strokeStyle = 'rgba(244,244,246,0.32)';
      }
      ctx.fill();
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Outer geodesic icosahedron wireframe
    const outerRot = outer.verts.map((v) => rotatePoint(v, rotX, rotY));
    const outerProj = outerRot.map((v) => project(v, scale));

    for (const [a, b] of outer.edges) {
      const pa = outerProj[a], pb = outerProj[b];
      const zAvg = (pa[2] + pb[2]) / 2;
      const alpha = Math.max(0.08, Math.min(0.82, 0.44 - zAvg * 0.32));
      ctx.beginPath();
      ctx.moveTo(pa[0], pa[1]);
      ctx.lineTo(pb[0], pb[1]);
      ctx.strokeStyle = isLight ? `rgba(24,24,27,${alpha})` : `rgba(244,244,246,${alpha})`;
      ctx.lineWidth = zAvg < 0 ? 1.15 : 0.7;
      ctx.stroke();
    }

    // Outer nodes
    for (const [px, py, pz, pk] of outerProj) {
      const r = Math.max(1.4, 2.7 * pk);
      const alpha = Math.max(0.18, Math.min(0.95, 0.56 - pz * 0.36));
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = isLight ? `rgba(24,24,27,${alpha})` : `rgba(244,244,246,${alpha})`;
      ctx.fill();
    }

    if (!reduced) {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  rafId = requestAnimationFrame(renderFrame);

  return () => {
    if (rafId) cancelAnimationFrame(rafId);
    if (ro) ro.disconnect();
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onUp);
  };
}
