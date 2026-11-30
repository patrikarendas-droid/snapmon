/* SnapMon VILLAGE LABORATORY — renderer B: angled 2.5D village, still 2D rendering (Canvas2D).
   Projection: 2:1 DIMETRIC, the usual "pixel isometric" (not true isometric): a tile is a 48×24 px diamond,
   screen = ((x − y)·24, (x + y)·12 − z·26). Buildings and furniture are boxes with two visible walls (south + east) and
   gabled roofs drawn by an affine face shader (px.js); the village sits on a diorama base. Depth: everything is
   sorted by x + y of its ground point; box-shaped things (buildings, furniture, cut-away walls) are sliced into 12-px
   screen columns, each with the depth of the front face it shows, so a monster behind or in front of a large building
   is ordered correctly (anchor points are the feet, not the image centre). Interiors are cut-away rooms. */
(function () {
  'use strict';
  const VL = window.VL;
  const { Buf, col, shade, hash } = VL.px, PAL = VL.PAL, A2 = VL.art2d, cc = A2.cc;
  const HW = 24, HH = 12, ZH = 26, T = 32, COLW = 12;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];

  // a local projector: world (x, y, z) → pixel in a buffer whose top-left is at screen (ox, oy)
  const proj = (OX, OY) => (x, y, z = 0) => [OX + (x - y) * HW, OY + (x + y) * HH - z * ZH];

  /* face helpers: south face (y = y1, u along +x, v up), east face (x = x1, u from y1 towards y0, v up), top (u x, v y) */
  function isoBox(b, P, x, y, z, w, d, h, sh) {
    if (h > 0 && sh.s) { const o = P(x, y + d, z); b.face(o, sub(P(x + w, y + d, z), o), sub(P(x, y + d, z + h), o), sh.s); }
    if (h > 0 && sh.e) { const o = P(x + w, y + d, z); b.face(o, sub(P(x + w, y, z), o), sub(P(x + w, y + d, z + h), o), sh.e); }
    if (sh.top) { const o = P(x, y, z + h); b.face(o, sub(P(x + w, y, z + h), o), sub(P(x, y + d, z + h), o), sh.top); }
  }
  const flat = (hex, edge = 0.97) => (u, v) => cc(v > edge || u > 0.985 ? shade(hex, 0.12) : hex);
  const box3 = (top, s, e) => ({ top: flat(top), s: flat(s), e: flat(e) });
  const woodBox = () => box3(PAL.wood[3], PAL.wood[2], PAL.wood[1]);

  // a sprite drawn by fn(buffer, P) around world corners pts (for the bounding box); returns screen position too
  function makeSprite(world, pts, fn, pad = 2) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) { const s = world(p[0], p[1], p[2] || 0); x0 = Math.min(x0, s[0]); y0 = Math.min(y0, s[1]); x1 = Math.max(x1, s[0]); y1 = Math.max(y1, s[1]); }
    x0 = Math.floor(x0) - pad; y0 = Math.floor(y0) - pad; x1 = Math.ceil(x1) + pad; y1 = Math.ceil(y1) + pad;
    const b = new Buf(x1 - x0, y1 - y0), P = (x, y, z = 0) => { const s = world(x, y, z); return [s[0] - x0, s[1] - y0]; };
    fn(b, P);
    b.outline(cc(PAL.outline));
    return { b, c: b.toCanvas(), x: x0, y: y0, w: b.w, h: b.h };
  }
  // slice a box-like sprite with footprint [fx0..fx1]×[fy0..fy1] into screen columns, each with its front-face depth
  function sliced(s, world, fx0, fy0, fx1, fy1, extra = {}) {
    const ox = world(0, 0)[0], cols = [];
    for (let c = 0; c * COLW < s.w; c++) {
      const sx = s.x + c * COLW + COLW / 2, dX = (sx - ox) / HW; let depth;
      if (dX <= fx1 - fy1) { const x = Math.max(fx0, Math.min(fx1, dX + fy1)); depth = x + fy1; }
      else { const y = Math.max(fy0, Math.min(fy1, fx1 - dX)); depth = fx1 + y; }
      cols.push({ col: c, depth });
    }
    return { ...s, ...extra, cols, foot: [fx0, fy0, fx1, fy1] };
  }

  /* ---------------- exterior ---------------- */
  function buildExterior() {
    const M = VL.MAP, OX = M.h * HW + 40, OY = 150, W = (M.w + M.h) * HW + 80, H = (M.w + M.h) * HH + OY + 60;
    const world = proj(OX, OY);
    // ground (painted by the same colour rules as A, through the inverse projection) + a diorama base
    const g = new Buf(W, H);
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const u = (px + 0.5 - OX) / HW, v = (py + 0.5 - OY) / HH, x = (u + v) / 2, y = (v - u) / 2;
      if (x < 0 || y < 0 || x > M.w || y > M.h) continue;
      g.d[py * W + px] = A2.groundColor(x, y, px, py);
    }
    const P = (x, y, z = 0) => world(x, y, z);
    const soil = (u, v, k) => cc(v > 0.86 ? PAL.grass[0] : v > 0.78 ? '#5a3f25' : (hash(Math.floor(u * 90), Math.floor(v * 6), k) > 0.7 ? '#6e4c2c' : v < 0.35 ? '#4a3220' : '#5c3e26'));
    { const o = P(0, M.h, -0.9); g.face(o, sub(P(M.w, M.h, -0.9), o), sub(P(0, M.h, 0), o), (u, v) => soil(u, v, 1)); }
    { const o = P(M.w, M.h, -0.9); g.face(o, sub(P(M.w, 0, -0.9), o), sub(P(M.w, M.h, 0), o), (u, v) => soil(u, v, 2)); }
    // tufts, flowers, flower beds, lily pads, the garden bed
    for (let i = 0; i < 1100; i++) {
      const x = hash(i, 1, 21) * M.w, y = hash(i, 2, 21) * M.h; if (VL.pondVal(x, y) < 1.3 || VL.pathDist(x, y) < 0.15) continue;
      const [sx, sy] = P(x, y);
      if (i % 7 === 0) { const fc = cc(PAL.flowers[i % 5]); g.put(sx, sy, fc); g.put(sx + 1, sy, fc); g.put(sx, sy - 1, fc); g.put(sx, sy + 1, cc(PAL.grass[0])); }
      else { const c = cc(PAL.grass[4]); g.put(sx, sy, c); g.put(sx - 1, sy - 1, c); g.put(sx + 1, sy - 1, c); }
    }
    for (const f of VL.FLOWER_BEDS) for (let i = 0; i < f.w * 26; i++) { const [sx, sy] = P(f.x - f.w / 2 + hash(i, 3, f.x * 10) * f.w, f.y - 0.2 + hash(i, 4, f.y * 10) * 0.4); g.put(sx, sy + 1, cc(PAL.grass[0])); g.put(sx, sy, cc(PAL.flowers[(i + (f.x | 0)) % 5])); }
    for (const p of VL.PROPS.filter(o => o.kind === 'lily')) { const [sx, sy] = P(p.x, p.y); g.ellipse(sx, sy, 8, 4, cc(PAL.leaf[3])); g.put(sx - 2, sy - 1, cc(PAL.flowers[0])); }
    const gd = VL.PROPS.find(o => o.kind === 'garden');
    if (gd) { const x0 = gd.x - gd.w / 2, y0 = gd.y - gd.h / 2;
      isoBox(g, P, x0, y0, 0, gd.w, gd.h, 0.18, { s: flat(PAL.wood[2]), e: flat(PAL.wood[1]), top: (u, v) => cc(Math.floor(v * 5) % 2 ? '#6b4a2e' : '#5a3d25') });
      for (let r = 0; r < 5; r++) for (let k = 0; k < 9; k++) { const [sx, sy] = P(x0 + (k + 0.5) / 9 * gd.w, y0 + (r + 0.5) / 5 * gd.h, 0.18); const leaf = cc(k % 3 ? PAL.leaf[3] : PAL.leaf[4]); g.put(sx, sy - 1, leaf); g.put(sx - 1, sy - 2, leaf); g.put(sx + 1, sy - 2, leaf); g.put(sx, sy - 3, leaf); } }
    // ground shadows (light from the west / upper left)
    const shadow = col('#0e1a10', 0.22);
    for (const o of VL.BUILDINGS) g.poly([[o.x + o.w, o.y], [o.x + o.w + 1.2, o.y + 0.6], [o.x + o.w + 1.2, o.y + o.h + 0.6], [o.x + 0.6, o.y + o.h + 0.6], [o.x, o.y + o.h]].map(p => P(p[0], p[1])), shadow);
    for (const t of VL.TREES) { const [sx, sy] = P(t.x + 0.35, t.y + 0.1); g.ellipse(sx, sy, 20 * t.s, 8 * t.s, shadow); }
    const ground = g.toCanvas();

    const items = [];
    // trees and upright props: the shared art (anchor recovered from A's placement)
    VL.TREES.forEach((t, i) => { const s = A2.treeSprite(t, i), ax = t.x * T - s.x, ay = t.y * T - s.y, [sx, sy] = P(t.x, t.y); items.push({ c: s.c, b: s.b, x: Math.round(sx - ax), y: Math.round(sy - ay), w: s.w, h: s.h, depth: t.x + t.y, sway: hash(i, 9, 1) * 6 }); });
    VL.PROPS.forEach((p, i) => {
      if (p.kind === 'lily' || p.kind === 'garden') return;
      if (p.kind === 'crate' || p.kind === 'bench') {
        const w = p.kind === 'bench' ? p.w : 0.85, d = p.kind === 'bench' ? p.h : 0.85, h = p.kind === 'bench' ? 0.45 : 0.75, x0 = p.x - w / 2, y0 = p.y - d / 2;
        const s = makeSprite(world, [[x0, y0, 0], [x0 + w, y0 + d, 0], [x0, y0, h + 0.4], [x0 + w, y0 + d, h + 0.4]], (b, Q) => {
          if (p.kind === 'crate') isoBox(b, Q, x0, y0, 0, w, d, h, { top: (u, v) => cc(Math.floor(u * 5) % 2 ? PAL.wood[3] : PAL.wood[4]), s: (u, v) => cc(Math.abs(u - v) < 0.08 || Math.abs(u + v - 1) < 0.08 ? PAL.wood[1] : PAL.wood[2]), e: (u, v) => cc(Math.abs(u - v) < 0.08 || Math.abs(u + v - 1) < 0.08 ? PAL.wood[0] : PAL.wood[1]) });
          else { isoBox(b, Q, x0, y0, 0, w, d, h, { top: (u, v) => cc(Math.floor(v * 4) % 2 ? PAL.wood[3] : PAL.wood[4]), s: flat(PAL.wood[1]), e: flat(PAL.wood[0]) }); isoBox(b, Q, x0, y0 - 0.02, h, w, 0.12, 0.38, woodBox()); }
        });
        items.push(sliced(s, world, x0, y0, x0 + w, y0 + d));
        return;
      }
      const s = A2.propSprite(p, i); if (!s) return;
      const ax = p.x * T - s.x, ay = p.y * T - s.y, [sx, sy] = P(p.x, p.y);
      const light = p.kind === 'lantern' ? { x: sx, y: sy - 40 } : null;
      items.push({ c: s.c, b: s.b, x: Math.round(sx - ax), y: Math.round(sy - ay), w: s.w, h: s.h, depth: p.x + p.y, light });
    });
    // fence: posts with the rail towards the previous post
    for (const f of VL.FENCE) {
      const n = Math.round(Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]));
      for (let k = 0; k <= n; k++) {
        const t = n ? k / n : 0, x = f.a[0] + (f.b[0] - f.a[0]) * t, y = f.a[1] + (f.b[1] - f.a[1]) * t, px = k ? f.a[0] + (f.b[0] - f.a[0]) * (k - 1) / n : x, py = k ? f.a[1] + (f.b[1] - f.a[1]) * (k - 1) / n : y;
        const s = makeSprite(world, [[x, y, 0], [x, y, 1], [px, py, 0], [px, py, 1]], (b, Q) => {
          if (k) for (const zz of [0.42, 0.72]) { const a = Q(px, py, zz), c = Q(x, y, zz); b.line(a[0], a[1], c[0], c[1], cc(PAL.wood[3])); b.line(a[0], a[1] + 1, c[0], c[1] + 1, cc(PAL.wood[1])); }
          const base = Q(x, y, 0); b.rect(base[0] - 2, base[1] - 24, 4, 24, cc(PAL.wood[1])); b.rect(base[0] - 2, base[1] - 24, 4, 2, cc(PAL.wood[3]));
        });
        items.push({ ...s, depth: x + y + 0.01 });
      }
    }
    // buildings
    const bsprites = VL.BUILDINGS.map(o => buildingSprite(o, world));
    items.push(...bsprites);
    const shimmer = []; for (let i = 0; i < 26; i++) { const a = hash(i, 1, 77) * Math.PI * 2, r = Math.sqrt(hash(i, 2, 77)) * 0.8; const [sx, sy] = P(VL.POND.x + Math.cos(a) * r * VL.POND.rx, VL.POND.y + Math.sin(a) * r * VL.POND.ry); shimmer.push({ x: sx, y: sy, p: hash(i, 3, 77) * 6 }); }
    const lights = []; for (const s of items) { if (s.light) lights.push(s.light); if (s.lights) lights.push(...s.lights); }
    const bounds = { x0: P(0, M.h)[0] - 20, x1: P(M.w, 0)[0] + 20, y0: P(0, 0)[1] - 110, y1: P(M.w, M.h, -0.9)[1] + 20 };
    return { ground, items, buildings: bsprites, shimmer, lights, world, bounds };
  }

  function buildingSprite(o, world) {
    const ov = 0.3, Hw = o.height, rh = o.h * 0.42 + 0.3, ym = o.y + o.h / 2, x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h;
    const roof = o.fn === 'workshop' ? PAL.roofSlate : o.fn === 'kitchen' ? PAL.roofThatch : PAL.roofRed;
    const wallC = o.fn === 'workshop' ? PAL.wood : o.fn === 'kitchen' ? PAL.stone : PAL.plaster;
    const lights = [];
    const pts = [[x0 - ov, y0 - ov, 0], [x1 + ov, y1 + ov, 0], [x1 + ov, y0 - ov, Hw], [x0 - ov, y1 + ov, Hw], [x0 - ov, ym, Hw + rh + 1.2], [x1 + ov, ym, Hw + rh + 1.2]];
    const s = makeSprite(world, pts, (b, P) => {
      // wall texture by building type; u, v → world position on the face
      const wallTex = (wx, wz, dark) => {
        let c;
        if (o.fn === 'workshop') c = Math.floor(wx * 3.4) !== Math.floor((wx - 0.04) * 3.4) ? wallC[0] : hash(Math.floor(wx * 3.4), Math.floor(wz * 2), 3) > 0.8 ? wallC[1] : wallC[2];
        else if (o.fn === 'kitchen') { if (wz > Hw * 0.55) c = hash(Math.floor(wx * 20), Math.floor(wz * 20), 4) > 0.8 ? PAL.plaster[1] : PAL.plaster[2]; else { const row = Math.floor(wz * 3.2), off = row % 2 ? 0.25 : 0; c = (wz * 3.2) % 1 < 0.14 || ((wx + off) * 2) % 1 < 0.06 ? wallC[0] : hash(Math.floor((wx + off) * 2), row, 1) > 0.6 ? wallC[3] : wallC[2]; } }
        else { c = hash(Math.floor(wx * 30), Math.floor(wz * 30), 3) > 0.9 ? wallC[1] : wallC[2]; if (wz < 0.22) c = PAL.stone[1]; else if (Math.abs(((wx - x0) * 1.0) % 1.5) < 0.09 || wz > Hw - 0.12 || Math.abs(wz - Hw * 0.55) < 0.06) c = PAL.wood[1]; }
        return cc(dark ? shade(c, -0.22) : c);
      };
      const openings = (wx, wz, along, wins, doorX) => { // windows + door on a face; along = world coordinate along the face
        if (doorX != null) { const dw = o.fn === 'workshop' ? 0.62 : 0.38; if (Math.abs(along - doorX) < dw && wz < Hw * 0.72) { if (Math.abs(along - doorX) > dw - 0.07 || wz > Hw * 0.72 - 0.08) return cc(PAL.wood[0]); if (o.fn === 'workshop' && Math.abs(Math.abs(along - doorX) / dw - (1 - wz / (Hw * 0.72))) < 0.07) return cc(PAL.wood[1]); return cc(Math.floor(along * 12) % 2 ? PAL.wood[2] : PAL.wood[3]); } }
        for (const wxp of wins) if (Math.abs(along - wxp) < 0.34 && wz > Hw * 0.38 && wz < Hw * 0.78) { if (Math.abs(along - wxp) > 0.27 || wz < Hw * 0.38 + 0.07 || wz > Hw * 0.78 - 0.07 || Math.abs(along - wxp) < 0.03 || Math.abs(wz - Hw * 0.58) < 0.03) return cc(PAL.wood[0]); return cc(wz > Hw * 0.64 && along < wxp ? PAL.glass[2] : PAL.glass[1]); }
        return 0;
      };
      // south wall (with door + windows) and east wall (one window)
      { const o0 = P(x0, y1, 0); b.face(o0, sub(P(x1, y1, 0), o0), sub(P(x0, y1, Hw), o0), (u, v) => { const wx = x0 + u * o.w, wz = v * Hw; return openings(wx, wz, wx, o.windows, o.door.x) || wallTex(wx, wz, false); }); }
      { const o0 = P(x1, y1, 0); b.face(o0, sub(P(x1, y0, 0), o0), sub(P(x1, y1, Hw), o0), (u, v) => { const wy = y1 - u * o.h, wz = v * Hw; return openings(wy, wz, wy, [ym], null) || wallTex(wy, wz, true); }); }
      // east gable (a triangle: base along the east wall top, apex under the ridge) with timber / planks
      { const a = P(x1, y1, Hw); b.face(a, sub(P(x1, y0, Hw), a), sub(P(x1, ym, Hw + rh), a), (u, v) => {
          const wy = y1 + u * (y0 - y1) + v * (ym - y1), wz = v * rh;
          if (o.fn === 'workshop') return cc(Math.floor((wy - y0) * 3.4) % 2 ? PAL.wood[1] : PAL.wood[0]);
          if (o.fn === 'home' && (Math.abs(wy - ym) < 0.07 || wz < 0.1 || Math.abs(Math.abs(wy - ym) - (rh - wz) * 0.5) < 0.06)) return cc(PAL.wood[0]);
          if (o.fn === 'home' && Math.hypot((wy - ym) * 1.0, wz - rh * 0.45) < 0.22) return cc(Math.hypot(wy - ym, wz - rh * 0.45) < 0.15 ? PAL.glass[1] : PAL.wood[0]);
          return cc(shade(o.fn === 'kitchen' ? PAL.plaster[2] : wallC[2], -0.2 + (hash(Math.floor(wy * 20), Math.floor(wz * 20), 2) > 0.9 ? 0.06 : 0)));
        }, true); }
      // roof: north slope, then south slope (shingle rows parallel to the ridge)
      const roofTex = (u, v, lit) => {
        if (o.fn === 'kitchen') { const strand = Math.floor(u * o.w * 9 + (hash(Math.floor(u * 60), Math.floor(v * 8), 2) > 0.5 ? 1 : 0)) % 3 === 0; return cc(lit ? (strand ? roof[1] : hash(Math.floor(u * 80), Math.floor(v * 30), 5) > 0.85 ? roof[3] : roof[2]) : (strand ? roof[0] : roof[1])); }
        const rows = o.fn === 'workshop' ? 9 : 8, rv = v * rows, row = Math.floor(rv), off = row % 2 ? 0.5 : 0, seam = rv % 1 > 0.82 || ((u * o.w * (o.fn === 'workshop' ? 3.2 : 2.6) + off) % 1) < 0.08;
        return cc(lit ? (seam ? roof[1] : hash(Math.floor(u * 40), row, 8) > 0.9 ? roof[3] : roof[2]) : (seam ? roof[0] : roof[1]));
      };
      { const a = P(x0 - ov, y0 - ov, Hw - 0.12); b.face(a, sub(P(x1 + ov, y0 - ov, Hw - 0.12), a), sub(P(x0 - ov, ym, Hw + rh), a), (u, v) => roofTex(u, v, false)); }
      { const a = P(x0 - ov, y1 + ov, Hw - 0.12); b.face(a, sub(P(x1 + ov, y1 + ov, Hw - 0.12), a), sub(P(x0 - ov, ym, Hw + rh), a), (u, v) => v > 0.94 ? cc(shade(roof[3], 0.1)) : v < 0.07 ? cc(roof[0]) : roofTex(u, v, true)); }
      // barge boards along the east gable's roof edges (the roof overhang seen end-on)
      for (const [ya, za] of [[y1 + ov, Hw - 0.12], [y0 - ov, Hw - 0.12]]) for (let t2 = 0; t2 < 3; t2++) { const p0 = P(x1 + ov, ya, za), p1 = P(x1 + ov, ym, Hw + rh); b.line(p0[0], p0[1] + t2, p1[0], p1[1] + t2, cc(t2 === 2 ? roof[0] : o.fn === 'kitchen' ? roof[1] : PAL.wood[1])); }
      // chimney (a box through the roof)
      if (o.chimney) { const cx = o.chimney.x - 0.25, cy = Math.min(ym - 0.3, o.chimney.y); isoBox(b, P, cx, cy, Hw + rh * 0.5, 0.5, 0.5, rh * 0.5 + 0.7, { top: () => cc('#2a2420'), s: (u, v) => cc(Math.floor(v * 5 + u * 2) % 2 ? PAL.stone[2] : PAL.stone[1]), e: (u, v) => cc(Math.floor(v * 5 + u * 2) % 2 ? PAL.stone[1] : PAL.stone[0]) }); }
      // step in front of the door
      isoBox(b, P, o.door.x - 0.5, y1, 0, 1, 0.28, 0.1, box3(PAL.stone[3], PAL.stone[2], PAL.stone[1]));
    });
    const P = (x, y, z) => world(x, y, z);
    for (const wx of o.windows) { const [sx, sy] = P(wx, y1, Hw * 0.58); lights.push({ x: sx, y: sy }); }
    const ch = o.chimney ? P(o.chimney.x, Math.min(ym - 0.3, o.chimney.y) + 0.25, Hw + rh + 0.8) : null;
    return sliced(s, world, x0 - 0.02, y0 - 0.02, x1 + ov, y1 + 0.05, { kind: 'building', id: o.id, lights, chimney: ch && { x: ch[0], y: ch[1] } });
  }

  /* ---------------- interiors (cut-away rooms) ---------------- */
  const HWALL = 2.0, STUB = 0.32;
  function buildInterior(id) {
    const I = VL.INTERIORS[id], w = I.w, h = I.h, OX = h * HW + 30, OY = HWALL * ZH + 40;
    const world = proj(OX, OY), P = (x, y, z = 0) => world(x, y, z);
    const W = (w + h) * HW + 60, H = (w + h) * HH + OY + 50, b = new Buf(W, H);
    const floorTex = (x, y) => {
      if (I.floor === 'stone') { const r = Math.floor(y * 2), off = r % 2 ? 0.25 : 0, s = ((x + off) * 2) % 1 < 0.06 || (y * 2) % 1 < 0.06; return cc(s ? PAL.stone[0] : hash(Math.floor((x + off) * 2), r, 5) > 0.5 ? PAL.stone[2] : PAL.stone[1]); }
      if (I.floor === 'tile') { const chk = (Math.floor(x * 2) + Math.floor(y * 2)) % 2; return cc((x * 2) % 1 < 0.05 || (y * 2) % 1 < 0.05 ? PAL.tile[0] : chk ? PAL.tile[2] : PAL.tile[1]); }
      const plank = Math.floor(y * 4), off = (plank * 0.37) % 1.5, seam = (y * 4) % 1 < 0.1 || ((x + off) / 1.5) % 1 < 0.025;
      return cc(seam ? PAL.wood[1] : hash(Math.floor((x + off) / 1.5), plank, 2) > 0.5 ? PAL.wood[3] : PAL.wood[2]);
    };
    { const o = P(0, 0, 0); b.face(o, sub(P(w, 0, 0), o), sub(P(0, h, 0), o), (u, v) => {
      const x = u * w, y = v * h;
      for (const r of I.items) if (r.kind === 'rug' && x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) { const e = Math.min(x - r.x, y - r.y, r.x + r.w - x, r.y + r.h - y); return cc(e < 0.1 ? PAL.gold[1] : e < 0.2 ? PAL.red[0] : Math.floor((x + y) * 6) % 3 ? PAL.red[1] : PAL.red[2]); }
      if (Math.abs(x - I.door.x) < 0.45 && y > h - 0.4) return cc(Math.floor((x + y) * 12) % 2 ? '#7a5a2c' : '#8f6c38');
      return floorTex(x, y);
    }); }
    // back walls: north (y = 0, faces south) and west (x = 0, faces east)
    const wallPal = I.wall === 'brick' ? PAL.brick : I.wall === 'planks' ? PAL.wood : PAL.plaster;
    const wallTex = (a, z, dark) => {
      let c;
      if (z < 0.14) c = PAL.wood[1];
      else if (I.wall === 'brick') { const r = Math.floor(z * 4), off = r % 2 ? 0.25 : 0; c = (z * 4) % 1 < 0.12 || ((a + off) * 2) % 1 < 0.06 ? '#5d2c20' : hash(Math.floor((a + off) * 2), r, 3) > 0.6 ? wallPal[2] : wallPal[1]; }
      else if (I.wall === 'planks') c = (a * 3) % 1 < 0.08 ? wallPal[0] : hash(Math.floor(a * 3), Math.floor(z * 2), 4) > 0.6 ? wallPal[2] : wallPal[1];
      else c = hash(Math.floor(a * 30), Math.floor(z * 30), 6) > 0.9 ? wallPal[1] : wallPal[2];
      return cc(dark ? shade(c, -0.18) : c);
    };
    const winX = id === 'workshop' ? null : 1.6;
    { const o = P(0, 0, 0); b.face(o, sub(P(w, 0, 0), o), sub(P(0, 0, HWALL), o), (u, v) => { const a = u * w, z = v * HWALL;
      if (winX != null && Math.abs(a - winX) < 0.5 && z > 0.85 && z < 1.65) return cc(Math.abs(a - winX) > 0.42 || z < 0.92 || z > 1.58 || Math.abs(a - winX) < 0.04 ? PAL.wood[0] : z > 1.3 ? PAL.glass[2] : PAL.glass[1]);
      return wallTex(a, z, false); }); }
    { const o = P(0, 0, 0); b.face(o, sub(P(0, h, 0), o), sub(P(0, 0, HWALL), o), (u, v) => wallTex(u * h, v * HWALL, true)); }
    // wall tops (thickness)
    b.poly([P(-0.25, -0.25, HWALL), P(w, -0.25, HWALL), P(w, 0, HWALL), P(0, 0, HWALL), P(0, h, HWALL), P(-0.25, h, HWALL)], cc('#3b2a1e'));
    b.outline(cc(PAL.outline));
    const layer = { c: b.toCanvas(), x: 0, y: 0, w: W, h: H };
    const items = [];
    for (const it of I.items) { if (it.kind === 'rug') continue; const s = furniture(it, id, world); if (s) items.push(s); }
    // the cut-away front walls: low stubs, with the doorway in the south one
    const dl = I.door.x - 0.6, dr = I.door.x + 0.6;
    for (const [a0, a1] of [[-0.2, dl], [dr, w]]) {
      const s = makeSprite(world, [[a0, h, 0], [a1, h + 0.2, STUB]], (bb, Q) => isoBox(bb, Q, a0, h, 0, a1 - a0, 0.2, STUB, { top: () => cc('#3b2a1e'), s: (u, v) => wallTex(u, v, false), e: (u, v) => wallTex(u, v, true) }));
      items.push(sliced(s, world, a0, h, a1, h + 0.2, { stub: true }));
    }
    { const s = makeSprite(world, [[w, -0.25, 0], [w + 0.2, h + 0.2, STUB]], (bb, Q) => isoBox(bb, Q, w, -0.25, 0, 0.2, h + 0.45, STUB, { top: () => cc('#3b2a1e'), s: (u, v) => wallTex(u, v, false), e: (u, v) => wallTex(u, v, true) }));
      items.push(sliced(s, world, w, -0.25, w + 0.2, h + 0.2, { stub: true })); }
    const lights = items.filter(s => s.light).map(s => s.light);
    if (winX != null) { const [sx, sy] = P(winX, 0, 1.25); lights.push({ x: sx, y: sy, window: true }); }
    const bounds = { x0: P(0, h)[0] - 30, x1: P(w, 0)[0] + 30, y0: P(0, 0, HWALL)[1] - 30, y1: P(w, h)[1] + 40 };
    const door = P(I.door.x, h, 0);
    return { layer, items, lights, world, bounds, door: { x: door[0], y: door[1] } };
  }

  function furniture(it, id, world) {
    const k = it.kind, x0 = it.x, y0 = it.y, w = it.w, d = it.h, z = it.z, wood = PAL.wood;
    let light = null;
    const s = makeSprite(world, [[x0, y0, 0], [x0 + w, y0 + d, 0], [x0, y0, z + 0.6], [x0 + w, y0 + d, z + 0.6], [x0 + w, y0, z + 0.6], [x0, y0 + d, z + 0.6]], (b, P) => {
      const WB = woodBox();
      if (k === 'bed') {
        isoBox(b, P, x0, y0, 0, w, d, 0.32, box3(wood[2], wood[2], wood[1]));
        isoBox(b, P, x0 + 0.06, y0 + 0.06, 0.32, w - 0.12, d - 0.12, 0.16, { top: (u, v) => cc(v < 0.22 ? '#f4efe6' : (Math.floor(u * 6) + Math.floor(v * 8)) % 2 ? PAL.cloth[1] : PAL.cloth[2]), s: flat(PAL.cloth[0]), e: flat(PAL.cloth[0]) });
        isoBox(b, P, x0, y0 - 0.05, 0, w, 0.14, 0.95, box3(wood[3], wood[1], wood[0]));
      } else if (k === 'table' || k === 'stool' || k === 'workbench') {
        const leg = k === 'stool' ? 0.12 : 0.14;
        for (const [lx, ly] of [[0, 0], [w - leg, 0], [0, d - leg], [w - leg, d - leg]]) isoBox(b, P, x0 + lx, y0 + ly, 0, leg, leg, z - 0.1, box3(wood[1], wood[1], wood[0]));
        isoBox(b, P, x0, y0, z - 0.1, w, d, 0.1, { top: flat(k === 'workbench' ? wood[4] : wood[3]), s: flat(wood[2]), e: flat(wood[1]) });
        if (k === 'table' && id === 'kitchen') { const [a, c] = P(x0 + w * 0.3, y0 + d * 0.5, z); b.ellipse(a, c - 2, 8, 4, cc('#d99a4e')); b.ellipse(a, c - 3, 6, 2, cc('#f0c27a')); const [e, f] = P(x0 + w * 0.7, y0 + d * 0.5, z); b.ellipse(e, f - 1, 7, 3.5, cc('#e9e2d4')); b.ellipse(e, f - 1, 4, 2, cc(PAL.red[1])); }
        else if (k === 'table') { const [a, c] = P(x0 + w * 0.35, y0 + d * 0.4, z); b.rect(a - 2, c - 7, 5, 6, cc('#e9e2d4')); const [e, f] = P(x0 + w * 0.65, y0 + d * 0.55, z); b.ellipse(e, f - 1, 7, 3, cc('#e9e2d4')); }
        else if (k === 'workbench') { const [a, c] = P(x0 + 0.6, y0 + 0.4, z); b.rect(a - 6, c - 4, 14, 3, cc(PAL.metal[2])); const [e, f] = P(x0 + 2.2, y0 + 0.5, z); b.rect(e - 4, f - 8, 9, 8, cc(PAL.metal[0])); b.rect(e - 1, f - 12, 3, 4, cc(PAL.metal[1])); }
      } else if (k === 'fireplace') {
        isoBox(b, P, x0, y0, 0, w, d, z, { top: flat(PAL.stone[3]), s: (u, v) => (Math.abs(u - 0.5) < 0.28 && v < 0.5 ? cc('#1b1410') : cc(Math.floor(v * 7 + (Math.floor(u * 4) % 2) * 0.5) % 2 ? PAL.stone[2] : PAL.stone[1])), e: (u, v) => cc(Math.floor(v * 7) % 2 ? PAL.stone[1] : PAL.stone[0]) });
        isoBox(b, P, x0 - 0.08, y0, z * 0.62, w + 0.16, d + 0.12, 0.1, box3(wood[3], wood[1], wood[0]));
        const [a, c] = P(x0 + w / 2, y0 + d, 0.25); light = { x: a, y: c, fire: true, local: true };
      } else if (k === 'bookshelf' || k === 'shelves' || k === 'toolrack') {
        isoBox(b, P, x0, y0, 0, w, d, z, { top: flat(wood[2]), e: flat(wood[0]), s: (u, v) => {
          if (k === 'toolrack') { const slot = Math.floor(u * 5), fu = (u * 5) % 1; if (v > 0.35 && v < 0.9 && fu > 0.35 && fu < 0.55) return cc(wood[3]); if (v > 0.75 && v < 0.92 && fu > 0.2 && fu < 0.8) return cc(PAL.metal[slot % 2 ? 2 : 1]); return cc(wood[1]); }
          const rows = 4, rv = v * rows, r = Math.floor(rv), fr = rv % 1; if (fr < 0.12 || u < 0.04 || u > 0.96) return cc(wood[0]);
          const slot = Math.floor(u * (k === 'shelves' ? 9 : 16)), hgt = 0.55 + hash(slot, r, 9) * 0.35; if (fr > hgt) return cc(shade(wood[0], -0.2));
          return cc(k === 'shelves' ? ['#c9e3f0', '#e3b04b', '#c0503a', '#8fbf6a'][(slot + r) % 4] : [PAL.red[1], PAL.cloth[1], PAL.leaf[3], PAL.gold[1], '#7a4b8f'][(slot * 7 + r) % 5]);
        } });
      } else if (k === 'chest') {
        isoBox(b, P, x0, y0, 0, w, d, z, { top: (u, v) => cc(u < 0.06 || u > 0.94 ? PAL.metal[1] : wood[3]), s: (u, v) => cc(Math.abs(v - 0.65) < 0.08 ? PAL.metal[1] : Math.abs(u - 0.5) < 0.06 && v > 0.4 && v < 0.75 ? PAL.gold[1] : wood[2]), e: flat(wood[1]) });
      } else if (k === 'plant') {
        isoBox(b, P, x0 + 0.12, y0 + 0.12, 0, w - 0.24, d - 0.24, 0.42, box3('#5a3d25', '#c4693f', '#a8543a'));
        const [a, c] = P(x0 + w / 2, y0 + d / 2, 0.42); b.ellipse(a, c - 12, 13, 14, (x, y, dx, dy) => cc(PAL.leaf[-dx - dy > 0.4 ? 4 : -dx - dy > -0.3 ? 3 : 2]));
      } else if (k === 'nightstand') {
        isoBox(b, P, x0, y0, 0, w, d, z, box3(wood[3], wood[2], wood[1]));
        const [a, c] = P(x0 + w / 2, y0 + d / 2, z); b.rect(a - 1, c - 7, 3, 7, cc('#f4efe6')); b.rect(a, c - 10, 1, 3, cc(PAL.fire[2])); light = { x: a, y: c - 9 };
      } else if (k === 'forge') {
        isoBox(b, P, x0, y0, 0, w, d, z, { top: (u, v) => (u > 0.15 && u < 0.85 && v > 0.15 && v < 0.85 ? cc(hash(Math.floor(u * 20), Math.floor(v * 14), 3) > 0.6 ? PAL.fire[1] : '#2a1a14') : cc(PAL.stone[2])), s: (u, v) => cc(Math.floor(v * 6 + (Math.floor(u * 5) % 2) * 0.5) % 2 ? PAL.stone[1] : PAL.stone[0]), e: (u, v) => cc(Math.floor(v * 6) % 2 ? PAL.stone[0] : '#4f4a44') });
        const [a, c] = P(x0 + w / 2, y0 + d / 2, z); light = { x: a, y: c, fire: true, local: true };
      } else if (k === 'anvil') {
        isoBox(b, P, x0 + 0.3, y0 + 0.2, 0, w - 0.6, d - 0.4, z * 0.7, box3(PAL.metal[1], PAL.metal[0], '#2b2f37'));
        isoBox(b, P, x0, y0 + 0.05, z * 0.7, w, d - 0.1, z * 0.3, box3(PAL.metal[3], PAL.metal[2], PAL.metal[1]));
      } else if (k === 'crate') {
        isoBox(b, P, x0, y0, 0, w, d, z, { top: (u, v) => cc(Math.floor(u * 5) % 2 ? wood[3] : wood[4]), s: (u, v) => cc(Math.abs(u - v) < 0.08 || Math.abs(u + v - 1) < 0.08 ? wood[1] : wood[2]), e: (u, v) => cc(Math.abs(u - v) < 0.08 || Math.abs(u + v - 1) < 0.08 ? wood[0] : wood[1]) });
      } else if (k === 'barrel') {
        const [a, c] = P(x0 + w / 2, y0 + d / 2, 0), r = 15, hh = Math.round(z * ZH);
        b.rect(a - r, c - hh, r * 2, hh, (x) => cc(x < a - r * 0.4 ? wood[1] : x < a + r * 0.4 ? wood[2] : wood[1])); b.ellipse(a, c, r, r / 2, cc(wood[1]));
        b.ellipse(a, c - hh, r, r / 2, cc(wood[3])); b.ellipse(a, c - hh, r - 4, r / 2 - 2, cc(wood[2])); b.rect(a - r, c - hh * 0.75, r * 2, 2, cc(PAL.metal[1])); b.rect(a - r, c - hh * 0.25, r * 2, 2, cc(PAL.metal[1]));
      } else if (k === 'lumber') {
        for (let j = 0; j < 4; j++) isoBox(b, P, x0 + j * 0.05, y0 + (j % 2) * 0.1, j * 0.1, w - 0.2, d - 0.3, 0.1, box3(wood[4], wood[3], wood[2]));
      } else if (k === 'stove') {
        isoBox(b, P, x0, y0, 0, w, d, z, { top: (u, v) => { const r1 = Math.hypot((u - 0.3) * w, (v - 0.5) * d), r2 = Math.hypot((u - 0.72) * w, (v - 0.5) * d); return cc(r1 < 0.24 || r2 < 0.24 ? '#202024' : PAL.metal[1]); },
          s: (u, v) => cc(u > 0.2 && u < 0.8 && v > 0.2 && v < 0.6 ? (v > 0.32 && v < 0.48 && u > 0.28 && u < 0.72 ? PAL.fire[1] : '#2b2b30') : PAL.metal[0]), e: flat('#2b2f37') });
        const [a, c] = P(x0 + w * 0.72, y0 + d * 0.5, z); b.rect(a - 7, c - 10, 14, 9, cc(PAL.metal[2])); b.rect(a - 7, c - 10, 14, 2, cc(PAL.metal[3]));
        const [e, f] = P(x0 + w / 2, y0 + d, z * 0.4); light = { x: e, y: f, fire: true };
      } else if (k === 'counter') {
        isoBox(b, P, x0, y0, 0, w, d, z, { top: (u, v) => cc(u > 0.1 && u < 0.4 && v > 0.2 && v < 0.8 ? '#d9b27a' : wood[4]), s: (u, v) => cc((u * w * 1.6) % 1 < 0.06 ? wood[0] : wood[2]), e: flat(wood[1]) });
        const [a, c] = P(x0 + w * 0.25, y0 + d * 0.5, z); b.ellipse(a - 3, c - 2, 3, 3, cc(PAL.red[1])); b.ellipse(a + 4, c - 1, 3, 2, cc('#e8752a'));
      } else if (k === 'sacks') {
        for (const [sx, sy, sz] of [[0.3, 0.6, 0], [0.75, 0.55, 0], [0.5, 0.3, 0.35]]) { const [a, c] = P(x0 + w * sx, y0 + d * sy, sz); b.ellipse(a, c - 10, 13, 12, (x, y, dx, dy) => cc(dx - dy > 0.4 ? PAL.sack[2] : dx + dy > 0.6 ? PAL.sack[0] : PAL.sack[1])); b.rect(a - 3, c - 24, 6, 4, cc(PAL.sack[0])); }
      } else isoBox(b, P, x0, y0, 0, w, d, z, WB);
    });
    if (light) { light.x += s.x; light.y += s.y; } // drawn in sprite coordinates → room coordinates
    const sl = sliced(s, world, x0, y0, x0 + w, y0 + d, { kind: 'item', id: k + ':' + x0, label: it.label, light });
    return sl;
  }

  /* ---------------- the renderer ---------------- */
  VL.renderers.B = function (ctx) {
    let canvas = null, g = null, W = 1, H = 1, dpr = 1, scene = 'exterior', ext = null, ints = {}, statsN = {};
    const R = () => scene === 'exterior' ? ext : ints[scene];
    const api = {
      pixelArt: true,
      async init() {
        canvas = document.createElement('canvas'); canvas.setAttribute('aria-label', 'Village, angled 2.5D'); ctx.stage.appendChild(canvas);
        g = canvas.getContext('2d', { alpha: false });
        ctx.fixtures.forEach((f, i) => ctx.sprite(i, 4));
        ext = buildExterior();
      },
      async setScene(id) { scene = id; if (id !== 'exterior' && !ints[id]) ints[id] = buildInterior(id); },
      view(id) {
        const r = id === 'exterior' ? ext : (ints[id] || (ints[id] = buildInterior(id)));
        const home = id === 'exterior' ? r.world(12, 17) : r.world(VL.INTERIORS[id].w / 2, VL.INTERIORS[id].h / 2, 0.6);
        return { bounds: r.bounds, home: { x: home[0], y: home[1], span: id === 'exterior' ? 13 * HW * 2 : (r.bounds.x1 - r.bounds.x0) * 0.86 } };
      },
      project(sceneId, x, y, z = 0) { const r = sceneId === 'exterior' ? ext : ints[sceneId]; const p = r.world(x, y, z); return { x: p[0], y: p[1] }; },
      resize(w, h) { W = w; H = h; dpr = ctx.dpr(); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); },
      frame(st) {
        if (!g) return;
        const cam = st.cam, z = cam.zoom * dpr, t = st.t, r = R();
        g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false;
        g.fillStyle = scene === 'exterior' ? '#1d2a22' : '#120d0a'; g.fillRect(0, 0, canvas.width, canvas.height);
        const tx = Math.round((W / 2 - cam.x * cam.zoom) * dpr), ty = Math.round((H / 2 - cam.y * cam.zoom) * dpr);
        g.setTransform(z, 0, 0, z, tx, ty);
        const vx0 = cam.x - W / 2 / cam.zoom - 80, vx1 = cam.x + W / 2 / cam.zoom + 80, vy0 = cam.y - H / 2 / cam.zoom - 120, vy1 = cam.y + H / 2 / cam.zoom + 120;
        let n = 0;
        const list = [];
        if (scene === 'exterior') {
          g.drawImage(ext.ground, 0, 0); n++;
          for (const s of ext.shimmer) { const a = 0.5 + 0.5 * Math.sin(t * 1.6 + s.p); if (a < 0.45) continue; g.fillStyle = a > 0.85 ? '#d4f0ff' : '#79bde4'; g.fillRect(Math.round(s.x + Math.sin(t * 0.7 + s.p) * 3), Math.round(s.y), a > 0.8 ? 5 : 3, 1); }
        } else { g.drawImage(r.layer.c, 0, 0); n++; }
        for (const s of r.items) {
          if (s.x + s.w < vx0 || s.x > vx1 || s.y + s.h < vy0 || s.y > vy1) continue;
          if (s.cols) for (const c of s.cols) list.push({ s, col: c.col, depth: c.depth });
          else list.push({ s, depth: s.depth });
        }
        for (const a of st.sim.agents) {
          if (a.scene !== scene) continue;
          const p = r.world(a.x, a.y, 0);
          if (p[0] < vx0 || p[0] > vx1 || p[1] < vy0 || p[1] > vy1 + 60) continue;
          const sp = ctx.sprite(a.fi, 4);
          g.fillStyle = 'rgba(10,20,12,0.28)'; g.beginPath(); g.ellipse(Math.round(p[0]), Math.round(p[1]), Math.max(6, sp.bodyW * 0.42), 4, 0, 0, Math.PI * 2); g.fill();
          list.push({ a, sp, p, depth: a.x + a.y });
        }
        list.sort((p, q) => p.depth - q.depth);
        for (const it of list) {
          if (it.a) { drawResident(it.a, it.sp, it.p, t); n++; continue; }
          const s = it.s;
          if (it.col != null) { const cx = it.col * COLW, cw = Math.min(COLW, s.w - cx); let dy = 0; if (s.kind === 'item' && st.highlight && st.highlight.id === s.id && performance.now() - st.highlight.t < 400) dy = -Math.round(Math.sin((performance.now() - st.highlight.t) / 400 * Math.PI) * 3); g.drawImage(s.c, cx, 0, cw, s.h, s.x + cx, s.y + dy, cw, s.h); n++; continue; }
          if (s.sway != null) { const off = Math.round(Math.sin(t * 1.1 + s.sway) * 0.9); g.drawImage(s.c, 0, s.h - 22, s.w, 22, s.x, s.y + s.h - 22, s.w, 22); g.drawImage(s.c, 0, 0, s.w, s.h - 22, s.x + off, s.y, s.w, s.h - 22); n += 2; continue; }
          g.drawImage(s.c, s.x, s.y); n++;
        }
        if (scene !== 'exterior') for (const l of r.lights) if (l.fire) for (let k = 0; k < 6; k++) { const f = Math.sin(t * 9 + k * 1.7); g.fillStyle = PAL.fire[(k + (f > 0 ? 1 : 0)) % 3]; g.fillRect(Math.round(l.x - 8 + k * 3), Math.round(l.y - Math.abs(f) * 5 - (k % 2) * 2), 2, 3 + Math.round(Math.abs(f) * 3)); }
        if (scene === 'exterior') for (const b of ext.buildings) if (b.chimney) for (let k = 0; k < 6; k++) {
          const age = ((t * 0.35 + k / 6 + b.x * 0.001) % 1), rr = 2 + Math.round(age * 4);
          g.fillStyle = `rgba(235,235,240,${(0.55 * (1 - age)).toFixed(2)})`; g.fillRect(Math.round(b.chimney.x + Math.sin(age * 5 + k) * 3 + age * 14 - rr / 2), Math.round(b.chimney.y - age * 46 - rr / 2), rr, rr);
        }
        for (const a of st.sim.agents) if (a.scene === scene && a.emote) { const sp = ctx.sprite(a.fi, 4), p = r.world(a.x, a.y, 0), e = ctx.emote(a.emote.type); g.drawImage(e, Math.round(p[0] - 8), Math.round(p[1] - (sp.footY - sp.top) - 18)); n++; }
        if (st.time !== 'day') {
          const night = st.time === 'night', inside = scene !== 'exterior';
          g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply';
          g.fillStyle = night ? (inside ? '#6f6a8a' : '#3a4772') : (inside ? '#b8a2a0' : '#c79a8a'); g.fillRect(0, 0, canvas.width, canvas.height);
          g.globalCompositeOperation = 'lighter'; g.setTransform(z, 0, 0, z, tx, ty);
          for (const l of r.lights) { const rr = l.fire ? 70 : l.window ? 60 : 44, gr = g.createRadialGradient(l.x, l.y, 2, l.x, l.y, rr); gr.addColorStop(0, night ? 'rgba(255,190,100,0.55)' : 'rgba(255,190,100,0.25)'); gr.addColorStop(1, 'rgba(255,190,100,0)'); g.fillStyle = gr; g.fillRect(l.x - rr, l.y - rr, rr * 2, rr * 2); }
          g.globalCompositeOperation = 'source-over';
        }
        statsN = { drawImage: n, sorted: list.length };
      },
      pick(sx, sy, cam) {
        const ax = cam.x + (sx - W / 2) / cam.zoom, ay = cam.y + (sy - H / 2) / cam.zoom, r = R();
        const res = ctx.sim().agents.filter(a => a.scene === scene).sort((p, q) => (q.x + q.y) - (p.x + p.y));
        for (const a of res) { const sp = ctx.sprite(a.fi, 4), p = r.world(a.x, a.y, 0); if (ax > p[0] - sp.bodyW / 2 - 4 && ax < p[0] + sp.bodyW / 2 + 4 && ay > p[1] - (sp.footY - sp.top) - 4 && ay < p[1] + 4) return { type: 'resident', id: a.id }; }
        const opaque = s => { const lx = Math.floor(ax - s.x), ly = Math.floor(ay - s.y); return lx >= 0 && ly >= 0 && lx < s.w && ly < s.h && (s.b.get(lx, ly) !== 0); };
        if (scene === 'exterior') { for (const b of ext.buildings) if (opaque(b)) return { type: 'building', id: b.id }; return null; }
        if (Math.hypot(ax - r.door.x, (ay - r.door.y) * 1.6) < 34) return { type: 'door', id: scene };
        for (const s of r.items.filter(s => s.kind === 'item').sort((p, q) => (q.foot[2] + q.foot[3]) - (p.foot[2] + p.foot[3]))) if (opaque(s)) return { type: 'item', id: s.id, label: s.label };
        return null;
      },
      stats() { return { ...statsN, canvas: canvas ? `${canvas.width}x${canvas.height}` : '-', interiorsBuilt: Object.keys(ints).length }; },
      suspend() {}, resume() {},
      dispose() { if (canvas) { canvas.width = canvas.height = 0; canvas.remove(); } canvas = g = null; ext = null; ints = {}; },
    };
    function drawResident(a, sp, p, t) {
      const walking = a.state === 'walk', bob = walking ? Math.round(Math.abs(Math.sin(a.walk * 3.2)) * 2) : (Math.sin(t * 2.2 + a.fi) > 0.7 ? 1 : 0);
      const hop = a.hop > 0 ? Math.round(Math.sin((0.45 - a.hop) / 0.45 * Math.PI) * 10) : 0;
      const sxv = a.vx - a.vy; if (Math.abs(sxv) > 0.25) a._faceB = sxv < 0 ? -1 : 1;
      g.save(); g.translate(Math.round(p[0]), Math.round(p[1]) - bob - hop);
      if (a.hop > 0 && a.hop < 0.1) g.scale(1.08, 0.92);
      g.scale(a._faceB || 1, 1); g.drawImage(sp.canvas, -sp.footX, -sp.footY, sp.cellsW, sp.cellsH); g.restore();
    }
    return api;
  };
})();
