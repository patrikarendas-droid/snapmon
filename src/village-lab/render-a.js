/* SnapMon VILLAGE LABORATORY — renderer A: classic top-down 2D pixel village (Canvas2D).
   Flat tile/sprite world in the common "top-down with front faces" convention: roofs seen from above, the front wall
   of each building visible, everything y-sorted by its ground line. All art is generated at art resolution (32 art
   pixels per tile) by px.js and scaled with nearest-neighbour filtering; static layers are pre-rendered once.
   Monsters are the exact game sprites (1 sprite cell = 1 art pixel), anchored at their feet. */
(function () {
  'use strict';
  const VL = window.VL;
  const { Buf, col, shade, hash, mix } = VL.px, PAL = VL.PAL;
  const T = 32; // art pixels per tile

  const vnoise = VL.art2d.vnoise;
  const C = {}; const cc = hex => C[hex] || (C[hex] = col(hex)); // packed colour cache
  const sh = (hex, f) => cc(shade(hex, f));

  /* ---------------- terrain (static, one canvas) ---------------- */
  function terrain() {
    const M = VL.MAP, W = M.w * T, H = M.h * T, b = new Buf(W, H);
    const G = PAL.grass, ground = VL.art2d.groundColor;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = ground((x + 0.5) / T, (y + 0.5) / T, x, y);
      b.d[y * W + x] = c;
    }
    // grass tufts and tiny flowers
    for (let i = 0; i < 900; i++) {
      const x = Math.floor(hash(i, 1, 21) * W), y = Math.floor(hash(i, 2, 21) * H), tx = x / T, ty = y / T;
      if (VL.pondVal(tx, ty) < 1.3 || VL.pathDist(tx, ty) < 0.15) continue;
      if (i % 7 === 0) { const fc = cc(PAL.flowers[i % 5]); b.put(x, y, fc); b.put(x + 1, y, fc); b.put(x, y - 1, fc); b.put(x, y + 1, cc(G[0])); }
      else { const g = cc(G[4]); b.put(x, y, g); b.put(x - 1, y - 1, g); b.put(x + 1, y - 1, g); b.put(x, y + 1, cc(G[1])); }
    }
    // flower beds
    for (const f of VL.FLOWER_BEDS) for (let i = 0; i < f.w * 26; i++) {
      const x = Math.round((f.x - f.w / 2) * T + hash(i, 3, f.x * 10) * f.w * T), y = Math.round(f.y * T - 6 + hash(i, 4, f.y * 10) * 12);
      b.put(x, y + 1, cc(G[0])); b.put(x, y, cc(PAL.flowers[(i + (f.x | 0)) % 5])); b.put(x + 1, y, cc(shade(PAL.flowers[(i + (f.x | 0)) % 5], -0.2)));
    }
    // lily pads
    for (const p of VL.PROPS.filter(o => o.kind === 'lily')) {
      const cx = p.x * T, cy = p.y * T;
      b.ellipse(cx, cy, 7, 4.5, (x, y, dx) => cc(dx > 0.3 && Math.abs(y - cy) < 1 ? PAL.water[1] : PAL.leaf[3]));
      b.put(cx - 2, cy - 1, cc(PAL.flowers[0])); b.put(cx - 1, cy - 1, cc(PAL.flowers[3]));
    }
    // vegetable garden (flat bed)
    const g = VL.PROPS.find(o => o.kind === 'garden');
    if (g) {
      const x0 = Math.round((g.x - g.w / 2) * T), y0 = Math.round((g.y - g.h / 2) * T), w = Math.round(g.w * T), h = Math.round(g.h * T);
      b.rect(x0 - 2, y0 - 2, w + 4, h + 4, cc(PAL.wood[1]));
      b.rect(x0, y0, w, h, (x, y) => cc(((y - y0) % 10) < 5 ? '#6b4a2e' : '#5a3d25'));
      for (let yy = y0 + 2; yy < y0 + h - 2; yy += 10) for (let xx = x0 + 3; xx < x0 + w - 3; xx += 7) {
        const k = (xx + yy) % 3; const leaf = cc(k ? PAL.leaf[3] : PAL.leaf[4]);
        b.put(xx, yy, leaf); b.put(xx - 1, yy - 1, leaf); b.put(xx + 1, yy - 1, leaf); b.put(xx, yy - 2, leaf);
        if (k === 2) { b.put(xx, yy + 1, cc('#e8752a')); b.put(xx + 1, yy + 1, cc('#e8752a')); }
      }
    }
    // soft ground shadows (light from the upper left): buildings and trees
    const shadow = col('#0e1a10', 0.22);
    for (const o of VL.BUILDINGS) b.poly([[(o.x + o.w) * T, (o.y - 0.3) * T], [(o.x + o.w + 0.7) * T, (o.y + 0.3) * T], [(o.x + o.w + 0.7) * T, (o.y + o.h + 0.35) * T], [(o.x + 0.4) * T, (o.y + o.h + 0.35) * T], [o.x * T + 6, (o.y + o.h) * T]], shadow);
    for (const t of VL.TREES) b.ellipse(t.x * T + 7, t.y * T + 2, 17 * t.s, 7 * t.s, shadow);
    return b.toCanvas();
  }

  /* ---------------- sprites (pre-rendered) ---------------- */
  // a sprite: canvas + world art position of its top-left + y-sort line
  const spr = (b, x, y, sortY, extra = {}) => ({ c: b.toCanvas(), x, y, w: b.w, h: b.h, sortY, ...extra });

  const { treeSprite, propSprite, box } = VL.art2d;

  function fenceSprites() {
    const out = [], post = cc(PAL.wood[1]), rail = cc(PAL.wood[3]), dark = cc(PAL.wood[0]);
    for (const f of VL.FENCE) {
      const horiz = Math.abs(f.a[1] - f.b[1]) < 0.01;
      if (horiz) {
        const x0 = f.a[0] * T, x1 = f.b[0] * T, y = f.a[1] * T, w = Math.round(x1 - x0) + 6, b = new Buf(w, 24);
        b.rect(0, 6, w, 3, rail); b.rect(0, 13, w, 3, rail); b.rect(0, 9, w, 1, dark); b.rect(0, 16, w, 1, dark);
        for (let px = 0; px < w; px += T) { b.rect(px, 1, 5, 22, post); b.rect(px, 1, 5, 2, cc(PAL.wood[2])); }
        b.outline(cc(PAL.outline)); out.push({ c: b.toCanvas(), x: Math.round(x0 - 3), y: Math.round(y - 21), w, h: 24, sortY: y, kind: 'fence' });
      } else {
        const x = f.a[0] * T;
        for (let ty = f.a[1]; ty <= f.b[1] + 0.01; ty += 1) {
          const b = new Buf(9, 24 + T); b.rect(3, 6, 3, T + 4, rail); b.rect(2, 1 + T, 5, 22, post); b.rect(2, 1 + T, 5, 2, cc(PAL.wood[2])); b.outline(cc(PAL.outline));
          out.push({ c: b.toCanvas(), x: Math.round(x - 4), y: Math.round(ty * T - 21 - T), w: 9, h: 24 + T, sortY: ty * T, kind: 'fence' });
        }
      }
    }
    return out;
  }

  /* ---------------- buildings (top-down with a visible front wall) ---------------- */
  function buildingSprite(o) {
    const W = o.w * T, FH = Math.round(o.height * T * 0.66), lift = Math.round(0.7 * T), ov = 5;
    const roofH = o.h * T - FH + lift, w = W + ov * 2, h = roofH + FH + 4, b = new Buf(w, h);
    const fx = ov, fy = roofH; // facade top-left in the sprite
    // --- facade (front wall) by function/theme
    const wall = o.fn === 'workshop' ? PAL.wood : o.fn === 'kitchen' ? PAL.stone : PAL.plaster;
    b.rect(fx, fy, W, FH, (x, y) => {
      if (o.fn === 'workshop') { const pl = (x - fx) % 9; return cc(pl === 0 ? wall[0] : (hash(x, y >> 3, 2) > 0.85 ? wall[1] : wall[2])); }
      if (o.fn === 'kitchen') { const row = (y - fy) >> 3, off = row % 2 ? 6 : 0, bx = (x - fx + off) % 13, by = (y - fy) % 8; if (y - fy < FH * 0.42) return cc((hash(x >> 2, y >> 2, 4) > 0.7) ? PAL.plaster[1] : PAL.plaster[2]); return cc(bx === 0 || by === 0 ? wall[0] : hash(x >> 2, row, 1) > 0.6 ? wall[3] : wall[2]); }
      return cc(hash(x >> 1, y >> 1, 3) > 0.88 ? wall[1] : wall[2]);
    });
    if (o.fn === 'home') { // timber frame
      const tb = cc(PAL.wood[1]);
      b.rect(fx, fy, W, 3, tb); b.rect(fx, fy + FH - 4, W, 4, cc(PAL.stone[1]));
      for (let px = fx; px <= fx + W - 4; px += Math.round(W / 4)) b.rect(px, fy, 4, FH - 4, tb);
      b.rect(fx + W - 4, fy, 4, FH - 4, tb);
      b.line(fx + 4, fy + FH - 5, fx + W / 4, fy + 3, tb);
    }
    // windows (lit panes are where the night glow goes)
    const lights = [];
    for (const wx of o.windows) {
      const cx = Math.round((wx - o.x) * T) + fx, wy = fy + Math.round(FH * 0.22), ww = 16, wh = 14;
      b.rect(cx - ww / 2 - 2, wy - 2, ww + 4, wh + 4, cc(PAL.wood[0]));
      b.rect(cx - ww / 2, wy, ww, wh, (x, y) => cc(y - wy < 4 && x - (cx - ww / 2) < 7 ? PAL.glass[2] : PAL.glass[1]));
      b.rect(cx - 1, wy, 2, wh, cc(PAL.wood[1])); b.rect(cx - ww / 2, wy + wh / 2 - 1, ww, 2, cc(PAL.wood[1]));
      if (o.fn === 'home') { b.rect(cx - ww / 2 - 2, wy + wh + 2, ww + 4, 5, cc(PAL.wood[2])); for (let k = 0; k < 6; k++) b.put(cx - ww / 2 + k * 3, wy + wh + 1, cc(PAL.flowers[k % 5])); }
      lights.push({ x: (o.x * T - ov) + cx, y: o.y * T + o.h * T - FH - 4 + (wy - fy) + wh / 2 + 4 });
    }
    // door
    const dx = Math.round((o.door.x - o.x) * T) + fx, dw = o.fn === 'workshop' ? 30 : 18, dh = Math.round(FH * (o.fn === 'workshop' ? 0.82 : 0.74));
    b.rect(dx - dw / 2 - 2, fy + FH - dh - 2, dw + 4, dh + 2, cc(PAL.wood[0]));
    b.rect(dx - dw / 2, fy + FH - dh, dw, dh, (x, y) => cc(((x - dx + dw) % 6) === 0 ? PAL.wood[1] : PAL.wood[o.fn === 'workshop' ? 2 : 3]));
    if (o.fn === 'workshop') { b.line(dx - dw / 2, fy + FH - dh, dx + dw / 2 - 1, fy + FH - 1, cc(PAL.wood[1])); b.line(dx + dw / 2 - 1, fy + FH - dh, dx - dw / 2, fy + FH - 1, cc(PAL.wood[1])); }
    b.rect(dx + dw / 2 - 5, fy + FH - dh / 2, 2, 2, cc(PAL.gold[1]));
    b.rect(dx - dw / 2 - 3, fy + FH, dw + 6, 3, cc(PAL.stone[2])); // step
    // --- roof (seen from above): back slope (short, darker) + ridge + front slope (long, lit) + eave shadow
    const roof = o.fn === 'workshop' ? PAL.roofSlate : o.fn === 'kitchen' ? PAL.roofThatch : PAL.roofRed;
    const ridge = Math.round(roofH * 0.36);
    b.rect(0, 0, w, roofH, (x, y) => {
      const front = y >= ridge, ry = front ? y - ridge : y, n = hash(x, y, 8);
      if (o.fn === 'kitchen') { const strand = (x + (n > 0.5 ? 1 : 0)) % 3 === 0; return cc(front ? (strand ? roof[1] : n > 0.8 ? roof[3] : roof[2]) : (strand ? roof[0] : roof[1])); }
      const rowH = o.fn === 'workshop' ? 6 : 7, row = Math.floor(ry / rowH), off = row % 2 ? (o.fn === 'workshop' ? 5 : 6) : 0;
      const seam = ry % rowH === rowH - 1 || (x + off) % (o.fn === 'workshop' ? 10 : 12) === 0;
      const scallop = o.fn === 'home' && ry % rowH === rowH - 2 && (x + off) % 12 > 3 && (x + off) % 12 < 9;
      return cc(front ? (seam || scallop ? roof[1] : (n > 0.9 ? roof[3] : roof[2])) : (seam ? roof[0] : roof[1]));
    });
    b.rect(0, ridge - 1, w, 3, cc(shade(roof[3], 0.15)));               // ridge cap
    b.rect(0, roofH - 3, w, 3, cc(roof[0]));                              // eave
    b.rect(fx, roofH, W, 3, col('#000000', 0.25));                        // eave shadow on the wall
    // chimney
    if (o.chimney) {
      const cx = Math.round((o.chimney.x - o.x) * T) + fx, cy = Math.max(2, Math.round(ridge * 0.4));
      box(b, cx - 6, cy - 8, 12, 5, 14, cc(PAL.stone[3]), (x, y) => cc((y + (x >> 2)) % 4 ? PAL.stone[2] : PAL.stone[0]));
      b.rect(cx - 4, cy - 7, 8, 3, cc('#2a2420'));
    }
    if (o.fn === 'workshop') { const sx = fx + 18; b.rect(sx, ridge + 6, 16, 10, cc(PAL.wood[0])); b.rect(sx + 2, ridge + 8, 12, 6, cc(PAL.glass[1])); }
    b.outline(cc(PAL.outline));
    const X = Math.round(o.x * T - ov), Y = Math.round((o.y + o.h) * T - FH - roofH);
    const chim = o.chimney ? { x: X + Math.round((o.chimney.x - o.x) * T) + fx, y: Y + Math.max(2, Math.round(ridge * 0.4)) - 8 } : null;
    return { c: b.toCanvas(), x: X, y: Y, w, h, sortY: (o.y + o.h) * T, kind: 'building', id: o.id, chimney: chim, lights };
  }

  /* ---------------- interiors ---------------- */
  const WALLH = 2 * T;
  function interiorLayer(id) {
    const I = VL.INTERIORS[id], W = I.w * T, H = I.h * T, pad = 12, b = new Buf(W + pad * 2, H + WALLH + pad + 14);
    const ox = pad, oy = WALLH;
    // floor
    b.rect(ox, oy, W, H, (x, y) => {
      const lx = x - ox, ly = y - oy;
      if (I.floor === 'stone') { const r = ly >> 4, off = r % 2 ? 8 : 0, s = (lx + off) % 16 === 0 || ly % 16 === 0; return cc(s ? PAL.stone[0] : hash((lx + off) >> 4, r, 5) > 0.5 ? PAL.stone[2] : PAL.stone[1]); }
      if (I.floor === 'tile') { const chk = ((lx >> 4) + (ly >> 4)) % 2; return cc((lx % 16 === 0 || ly % 16 === 0) ? PAL.tile[0] : chk ? PAL.tile[2] : PAL.tile[1]); }
      const plank = ly >> 3, off = (plank * 23) % 48, seam = ly % 8 === 0 || (lx + off) % 48 === 0;
      return cc(seam ? PAL.wood[1] : hash((lx + off) / 48 | 0, plank, 2) > 0.5 ? PAL.wood[3] : PAL.wood[2]);
    });
    // rugs
    for (const it of I.items.filter(o => o.kind === 'rug')) {
      const x0 = ox + it.x * T, y0 = oy + it.y * T, w = it.w * T, h = it.h * T;
      b.rect(x0, y0, w, h, (x, y) => { const e = Math.min(x - x0, y - y0, x0 + w - 1 - x, y0 + h - 1 - y); return cc(e < 3 ? PAL.gold[1] : e < 6 ? PAL.red[0] : ((x + y) >> 2) % 3 ? PAL.red[1] : PAL.red[2]); });
    }
    // back wall
    const wallPal = I.wall === 'brick' ? PAL.brick : I.wall === 'planks' ? PAL.wood : PAL.plaster;
    b.rect(ox, 0, W, oy, (x, y) => {
      const lx = x - ox;
      if (I.wall === 'brick') { const r = y >> 3, off = r % 2 ? 7 : 0; return cc((lx + off) % 14 === 0 || y % 8 === 0 ? '#5d2c20' : hash((lx + off) / 14 | 0, r, 3) > 0.6 ? wallPal[2] : wallPal[1]); }
      if (I.wall === 'planks') return cc(lx % 10 === 0 ? wallPal[0] : hash(lx / 10 | 0, y >> 4, 4) > 0.6 ? wallPal[2] : wallPal[1]);
      return cc(y > oy - 10 ? PAL.wood[1] : hash(x >> 1, y >> 1, 6) > 0.9 ? wallPal[1] : wallPal[2]);
    });
    b.rect(ox, oy - 4, W, 4, cc(PAL.wood[0])); // skirting
    b.rect(ox, 0, W, 4, cc(PAL.wood[1]));       // top beam
    // a window in the back wall (left part)
    const wx = ox + Math.round(W * (id === 'workshop' ? 0.08 : 0.15)) + (id === 'cottage' ? 10 : 0);
    if (id !== 'workshop') { b.rect(wx - 2, 12, 28, 24, cc(PAL.wood[0])); b.rect(wx, 14, 24, 20, (x, y) => cc(y < 20 ? PAL.glass[2] : PAL.glass[1])); b.rect(wx + 11, 14, 2, 20, cc(PAL.wood[1])); }
    // side walls (thick tops) and the cut-away front wall with the doorway
    const top = cc('#3b2a1e'), face = cc(PAL.wood[0]);
    b.rect(0, 0, ox, oy + H + 10, top); b.rect(ox + W, 0, pad, oy + H + 10, top);
    const dX = ox + I.door.x * T, dW = 36;
    b.rect(0, oy + H, dX - dW / 2, 10, top); b.rect(dX + dW / 2, oy + H, b.w - dX - dW / 2, 10, top);
    b.rect(0, oy + H + 10, dX - dW / 2, 4, face); b.rect(dX + dW / 2, oy + H + 10, b.w - dX - dW / 2, 4, face);
    b.rect(dX - 14, oy + H - 6, 28, 10, (x, y) => cc((x + y) % 3 ? '#7a5a2c' : '#8f6c38')); // door mat
    b.outline(cc(PAL.outline));
    return { c: b.toCanvas(), x: -ox, y: -oy, w: b.w, h: b.h, door: { x: I.door.x * T, y: H + 4 }, win: id !== 'workshop' ? { x: wx - ox + 12, y: 24 - oy } : null };
  }
  // furniture: three-quarter view boxes with details; anchor = footprint, sorted by its front edge
  function itemSprite(it, id) {
    if (it.kind === 'rug') return null;
    const k = it.kind, w = Math.round(it.w * T), d = Math.round(it.h * T * 0.62), hz = Math.round(it.z * T * 0.62), lift = Math.round(it.z * T * 0.4);
    const bh = d + hz + lift + 4, b = new Buf(w + 2, bh + 2), X = Math.round(it.x * T), Y0 = Math.round((it.y + it.h) * T) - (d + hz + lift);
    const top = lift, wood = PAL.wood;
    const plain = (tc, fc) => box(b, 1, top, w, d, hz, cc(tc), (x, y) => cc(y > top + d + hz - 3 ? shade(fc, -0.2) : fc));
    let light = null;
    if (k === 'bed') {
      plain(wood[2], wood[1]);
      b.rect(1, top - lift + 2, w, lift + 6, cc(wood[1])); b.rect(3, top - lift + 4, w - 4, 4, cc(wood[3]));         // headboard
      b.rect(4, top + 4, w - 6, d - 4, (x, y) => cc(y < top + 14 ? '#f4efe6' : ((x >> 2) + (y >> 2)) % 2 ? PAL.cloth[1] : PAL.cloth[2])); // pillow + quilt
      b.rect(4, top + d, w - 6, 4, cc(PAL.cloth[0]));
    } else if (k === 'nightstand') { plain(wood[3], wood[2]); b.rect(w / 2 - 1, top - 6, 3, 7, cc('#f4efe6')); b.rect(w / 2, top - 9, 1, 3, cc(PAL.fire[2])); light = { x: X + w / 2, y: Y0 + top - 8 }; }
    else if (k === 'fireplace') {
      box(b, 1, top, w, d, hz, cc(PAL.stone[3]), (x, y) => cc(((y >> 3) + (x >> 4)) % 2 ? PAL.stone[2] : PAL.stone[1]));
      b.rect(w / 2 - 14, top + d + hz - 24, 28, 24, cc('#1b1410')); b.rect(1, top + d - 2, w, 4, cc(wood[1]));
      light = { x: X + w / 2, y: Y0 + top + d + hz - 10, fire: true };
    } else if (k === 'bookshelf' || k === 'shelves') {
      box(b, 1, top, w, d, hz, cc(wood[3]), cc(wood[1]));
      const rows = 4, rh = Math.floor((hz - 4) / rows);
      for (let r = 0; r < rows; r++) { const yy = top + d + 2 + r * rh; b.rect(3, yy + rh - 2, w - 4, 2, cc(wood[0]));
        for (let xx = 4; xx < w - 4;) { const bw = k === 'shelves' ? 6 : 3 + Math.floor(hash(xx, r, 9) * 3), bh2 = rh - 3 - Math.floor(hash(r, xx, 4) * 3);
          const c2 = k === 'shelves' ? ['#c9e3f0', '#e3b04b', '#c0503a', '#8fbf6a'][(xx + r) % 4] : [PAL.red[1], PAL.cloth[1], PAL.leaf[3], PAL.gold[1], '#7a4b8f'][(xx * 7 + r) % 5];
          b.rect(xx, yy + rh - 2 - bh2, bw - 1, bh2, cc(c2)); if (k === 'shelves') b.rect(xx, yy + rh - 2 - bh2, bw - 1, 2, cc('#6b4528')); xx += bw; } }
    } else if (k === 'table') {
      box(b, 1, top, w, d, 4, cc(wood[3]), cc(wood[1]));
      b.rect(4, top + d + 4, 4, hz - 4, cc(wood[0])); b.rect(w - 6, top + d + 4, 4, hz - 4, cc(wood[0]));
      if (id === 'kitchen') { b.ellipse(w * 0.3, top + d / 2, 7, 4, cc('#d99a4e')); b.ellipse(w * 0.3, top + d / 2 - 1, 5, 2, cc('#f0c27a')); b.ellipse(w * 0.65, top + d / 2, 6, 4, cc('#e9e2d4')); b.ellipse(w * 0.65, top + d / 2, 4, 2, cc(PAL.red[1])); }
      else { b.rect(w * 0.35, top + 4, 5, 6, cc('#e9e2d4')); b.ellipse(w * 0.65, top + d / 2, 6, 3, cc('#e9e2d4')); b.put(w * 0.65, top + d / 2, cc(PAL.leaf[3])); }
    } else if (k === 'stool') { box(b, 1, top, w, d, 3, cc(wood[3]), cc(wood[1])); b.rect(3, top + d + 3, 3, hz - 3, cc(wood[0])); b.rect(w - 4, top + d + 3, 3, hz - 3, cc(wood[0])); }
    else if (k === 'chest') { plain(wood[3], wood[2]); b.rect(1, top + d + 2, w, 3, cc(PAL.metal[1])); b.rect(w / 2 - 2, top + d + 4, 5, 6, cc(PAL.gold[1])); b.rect(1, top, w, 2, cc(PAL.metal[1])); }
    else if (k === 'plant') { b.rect(5, top + d, w - 8, hz, (x) => cc(x < w / 2 ? '#a8543a' : '#c4693f')); b.ellipse(w / 2 + 1, top + d - 4, w / 2, d * 0.9 + 4, (x, y, dx, dy) => cc(PAL.leaf[-dx - dy > 0.4 ? 4 : -dx - dy > -0.3 ? 3 : 2])); }
    else if (k === 'workbench') { box(b, 1, top, w, d, 5, cc(wood[4]), cc(wood[2])); b.rect(4, top + d + 5, 5, hz - 5, cc(wood[1])); b.rect(w - 8, top + d + 5, 5, hz - 5, cc(wood[1]));
      b.rect(10, top + 4, 22, 4, cc(PAL.metal[2])); b.rect(30, top + 3, 5, 6, cc(wood[1])); b.rect(w - 30, top + 6, 12, 3, cc(PAL.metal[1])); b.rect(w - 22, top + 3, 3, 9, cc(wood[1])); b.rect(48, top + 2, 10, 10, cc(PAL.metal[0])); }
    else if (k === 'toolrack') { box(b, 1, top, w, d, hz, cc(wood[2]), cc(wood[1]));
      for (let j = 0; j < 5; j++) { const tx = 8 + j * Math.floor((w - 14) / 5), ty = top + d + 6; b.rect(tx + 2, ty, 2, hz - 14, cc(wood[3])); b.rect(tx, ty, 6 + (j % 2) * 2, j % 2 ? 4 : 6, cc(PAL.metal[j % 2 ? 2 : 1])); } }
    else if (k === 'forge') { box(b, 1, top, w, d, hz, cc(PAL.stone[2]), (x, y) => cc(((y >> 3) + (x >> 4)) % 2 ? PAL.stone[1] : PAL.stone[0]));
      b.rect(8, top + 4, w - 16, d - 6, cc('#2a1a14')); for (let j = 0; j < 14; j++) b.put(10 + hash(j, 1, 3) * (w - 20), top + 6 + hash(j, 2, 3) * (d - 10), cc(PAL.fire[j % 3]));
      light = { x: X + w / 2, y: Y0 + top + d / 2, fire: true }; }
    else if (k === 'anvil') { b.rect(w / 2 - 6, top + d, 12, hz, cc(PAL.metal[0])); b.rect(2, top + 2, w - 4, d, cc(PAL.metal[2])); b.rect(w - 10, top + 4, 8, d - 4, cc(PAL.metal[1])); b.rect(2, top + 2, w - 6, 2, cc(PAL.metal[3])); }
    else if (k === 'crate') { plain(wood[3], wood[2]); b.line(2, top + d, w, top + d + hz - 1, cc(wood[1])); b.line(w, top + d, 2, top + d + hz - 1, cc(wood[1])); }
    else if (k === 'barrel') { b.rect(2, top + d / 2, w - 2, hz + d / 2, (x) => cc(x < w * 0.3 ? wood[1] : x < w * 0.7 ? wood[2] : wood[1])); b.ellipse(w / 2 + 1, top + d / 2, w / 2 - 1, d / 2, cc(wood[3])); b.rect(2, top + d + 3, w - 2, 2, cc(PAL.metal[1])); b.rect(2, top + d + hz - 4, w - 2, 2, cc(PAL.metal[1])); }
    else if (k === 'lumber') { for (let j = 0; j < 4; j++) box(b, 1 + j * 2, top + j * 4, w - 8, 4, 3, cc(wood[4]), cc(wood[2])); }
    else if (k === 'stove') { box(b, 1, top, w, d, hz, cc(PAL.metal[1]), cc(PAL.metal[0])); b.ellipse(w * 0.3, top + d / 2, 6, 3, cc('#202024')); b.ellipse(w * 0.7, top + d / 2, 6, 3, cc('#202024'));
      b.rect(w * 0.6, top + d / 2 - 10, 14, 9, cc(PAL.metal[2])); b.rect(w * 0.2, top + d + 6, w * 0.6, hz - 12, cc('#2b2b30')); b.rect(w * 0.25, top + d + 9, w * 0.5, 5, cc(PAL.fire[1])); light = { x: X + w / 2, y: Y0 + top + d + 11, fire: true }; }
    else if (k === 'counter') { box(b, 1, top, w, d, hz, cc(wood[4]), (x, y) => cc((x % 22) === 0 ? wood[0] : wood[2])); b.rect(10, top + 4, 20, 12, cc('#d9b27a')); b.ellipse(16, top + 9, 3, 3, cc(PAL.red[1])); b.ellipse(23, top + 10, 3, 2, cc('#e8752a')); b.rect(w - 26, top + 3, 12, 12, cc('#c9e3f0')); }
    else if (k === 'sacks') { for (const [sx, sy] of [[w * 0.3, top + d], [w * 0.7, top + d + 2], [w * 0.5, top + d - 8]]) { b.ellipse(sx, sy + 2, 12, 12, (x, y, dx, dy) => cc(dx - dy > 0.4 ? PAL.sack[2] : dx + dy > 0.6 ? PAL.sack[0] : PAL.sack[1])); b.rect(sx - 3, sy - 11, 6, 4, cc(PAL.sack[0])); } }
    else plain(wood[3], wood[2]);
    b.outline(cc(PAL.outline));
    return { c: b.toCanvas(), x: X - 1, y: Y0 - 1, w: b.w, h: b.h, sortY: (it.y + it.h) * T, kind: 'item', id: it.kind, label: it.label, light, hit: { x0: X, y0: Y0 + top, x1: X + w, y1: Y0 + bh } };
  }

  /* ---------------- the renderer ---------------- */
  VL.renderers.A = function (ctx) {
    let canvas = null, g = null, W = 1, H = 1, dpr = 1, scene = 'exterior', ext = null, ints = {}, statsN = { drawImage: 0, sprites: 0 };
    const smoke = [];
    function buildExterior() {
      const tr = terrain();
      const items = [];
      VL.TREES.forEach((t, i) => items.push(treeSprite(t, i)));
      VL.PROPS.forEach((p, i) => { if (p.kind !== 'lily' && p.kind !== 'garden') { const s = propSprite(p, i); if (s) items.push(s); } });
      items.push(...fenceSprites());
      const bs = VL.BUILDINGS.map(buildingSprite); items.push(...bs);
      const shimmer = []; for (let i = 0; i < 26; i++) { const a = hash(i, 1, 77) * Math.PI * 2, r = Math.sqrt(hash(i, 2, 77)) * 0.8; shimmer.push({ x: (VL.POND.x + Math.cos(a) * r * VL.POND.rx) * T, y: (VL.POND.y + Math.sin(a) * r * VL.POND.ry) * T, p: hash(i, 3, 77) * 6 }); }
      const lights = []; for (const s of items) { if (s.light) lights.push(s.light); if (s.lights) lights.push(...s.lights); }
      return { terrain: tr, items, buildings: bs, shimmer, lights, W: VL.MAP.w * T, H: VL.MAP.h * T };
    }
    function buildInterior(id) {
      const layer = interiorLayer(id), items = VL.INTERIORS[id].items.map(it => itemSprite(it, id)).filter(Boolean);
      const lights = items.filter(s => s.light).map(s => s.light); if (layer.win) lights.push({ x: layer.win.x, y: layer.win.y, window: true });
      return { layer, items, lights };
    }
    const api = {
      pixelArt: true,
      async init() {
        canvas = document.createElement('canvas'); canvas.setAttribute('aria-label', 'Village, top-down 2D'); ctx.stage.appendChild(canvas);
        g = canvas.getContext('2d', { alpha: false });
        ctx.fixtures.forEach((f, i) => ctx.sprite(i, 4));
        ext = buildExterior();
      },
      async setScene(id) { scene = id; if (id !== 'exterior' && !ints[id]) ints[id] = buildInterior(id); },
      view(id) {
        if (id === 'exterior') return { bounds: { x0: 0, y0: 0, x1: ext.W, y1: ext.H }, home: { x: 12 * T, y: 17 * T, span: 9.5 * T } };
        const I = VL.INTERIORS[id];
        return { bounds: { x0: -16, y0: -WALLH - 10, x1: I.w * T + 16, y1: I.h * T + 26 }, home: { x: I.w * T / 2, y: (I.h * T - WALLH) / 2 + 8, span: I.w * T + 40 } };
      },
      project(sceneId, x, y, z = 0) { return { x: x * T, y: y * T - z * T }; },
      resize(w, h) { W = w; H = h; dpr = ctx.dpr(); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); },
      frame(st) {
        if (!g) return;
        if (canvas.width !== Math.round(W * dpr)) api.resize(W, H);
        const cam = st.cam, z = cam.zoom * dpr, t = st.t;
        g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false;
        g.fillStyle = scene === 'exterior' ? '#2b4a26' : '#120d0a'; g.fillRect(0, 0, canvas.width, canvas.height);
        const tx = Math.round((W / 2 - cam.x * cam.zoom) * dpr), ty = Math.round((H / 2 - cam.y * cam.zoom) * dpr);
        g.setTransform(z, 0, 0, z, tx, ty);
        const vx0 = cam.x - W / 2 / cam.zoom - 64, vx1 = cam.x + W / 2 / cam.zoom + 64, vy0 = cam.y - H / 2 / cam.zoom - 96, vy1 = cam.y + H / 2 / cam.zoom + 96;
        let n = 0;
        const list = [];
        if (scene === 'exterior') {
          g.drawImage(ext.terrain, 0, 0); n++;
          // water shimmer
          for (const s of ext.shimmer) { const a = 0.5 + 0.5 * Math.sin(t * 1.6 + s.p); if (a < 0.45) continue; g.fillStyle = a > 0.85 ? '#d4f0ff' : '#79bde4'; g.fillRect(Math.round(s.x + Math.sin(t * 0.7 + s.p) * 3), Math.round(s.y), a > 0.8 ? 5 : 3, 1); }
          for (const s of ext.items) if (s.x + s.w > vx0 && s.x < vx1 && s.y + s.h > vy0 && s.y < vy1) list.push(s);
        } else {
          const R = ints[scene]; g.drawImage(R.layer.c, R.layer.x, R.layer.y); n++;
          for (const s of R.items) list.push(s);
        }
        // residents of this scene (shadows first)
        const sim = st.sim;
        for (const a of sim.agents) {
          if (a.scene !== scene) continue;
          const sp = ctx.sprite(a.fi, 4), px = a.x * T, py = a.y * T;
          if (px < vx0 || px > vx1 || py < vy0 || py > vy1 + 60) continue;
          g.fillStyle = 'rgba(10,20,12,0.28)'; g.beginPath(); g.ellipse(Math.round(px), Math.round(py), Math.max(6, sp.bodyW * 0.42), 4, 0, 0, Math.PI * 2); g.fill();
          list.push({ resident: a, sp, sortY: py });
        }
        list.sort((p, q) => p.sortY - q.sortY);
        for (const s of list) {
          if (s.resident) { drawResident(s.resident, s.sp, t); n++; continue; }
          if (s.sway != null) { // trees: the canopy sways by a whole art pixel, the trunk stays
            const off = Math.round(Math.sin(t * 1.1 + s.sway) * 0.9);
            g.drawImage(s.c, 0, s.h - 22, s.w, 22, s.x, s.y + s.h - 22, s.w, 22);
            g.drawImage(s.c, 0, 0, s.w, s.h - 22, s.x + off, s.y, s.w, s.h - 22); n += 2; continue;
          }
          let dy = 0;
          if (s.kind === 'item' && st.highlight && st.highlight.id === s.id && performance.now() - st.highlight.t < 400) dy = -Math.round(Math.sin((performance.now() - st.highlight.t) / 400 * Math.PI) * 3);
          g.drawImage(s.c, s.x, s.y + dy); n++;
        }
        // fire flicker indoors
        if (scene !== 'exterior') for (const l of ints[scene].lights) if (l.fire) for (let k = 0; k < 6; k++) { const f = Math.sin(t * 9 + k * 1.7); g.fillStyle = PAL.fire[(k + (f > 0 ? 1 : 0)) % 3]; g.fillRect(Math.round(l.x - 8 + k * 3), Math.round(l.y + 2 - Math.abs(f) * 5 - (k % 2) * 2), 2, 3 + Math.round(Math.abs(f) * 3)); }
        // chimney smoke (exterior)
        if (scene === 'exterior') for (const b of ext.buildings) if (b.chimney) for (let k = 0; k < 6; k++) {
          const age = ((t * 0.35 + k / 6 + b.x * 0.001) % 1), r = 2 + Math.round(age * 4);
          g.fillStyle = `rgba(235,235,240,${(0.55 * (1 - age)).toFixed(2)})`;
          g.fillRect(Math.round(b.chimney.x + Math.sin(age * 5 + k) * 3 + age * 14 - r / 2), Math.round(b.chimney.y - age * 46 - r / 2), r, r);
        }
        // emotes on top
        for (const a of sim.agents) if (a.scene === scene && a.emote) { const sp = ctx.sprite(a.fi, 4), e = ctx.emote(a.emote.type); g.drawImage(e, Math.round(a.x * T - 8), Math.round(a.y * T - (sp.footY - sp.top) - 18 - hopOf(a) * 0)); n++; }
        // time of day: tint + warm lights
        if (st.time !== 'day') {
          const night = st.time === 'night', inside = scene !== 'exterior';
          g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply';
          g.fillStyle = night ? (inside ? '#6f6a8a' : '#3a4772') : (inside ? '#b8a2a0' : '#c79a8a'); g.fillRect(0, 0, canvas.width, canvas.height);
          g.globalCompositeOperation = 'lighter'; g.setTransform(z, 0, 0, z, tx, ty);
          const lights = scene === 'exterior' ? ext.lights : ints[scene].lights;
          for (const l of lights) { const r = l.fire ? 70 : l.window ? 60 : 44, gr = g.createRadialGradient(l.x, l.y, 2, l.x, l.y, r); gr.addColorStop(0, night ? 'rgba(255,190,100,0.55)' : 'rgba(255,190,100,0.25)'); gr.addColorStop(1, 'rgba(255,190,100,0)'); g.fillStyle = gr; g.fillRect(l.x - r, l.y - r, r * 2, r * 2); }
          g.globalCompositeOperation = 'source-over';
        }
        statsN = { drawImage: n, sprites: list.length };
      },
      pick(sx, sy, cam) {
        const ax = cam.x + (sx - W / 2) / cam.zoom, ay = cam.y + (sy - H / 2) / cam.zoom;
        // residents first (front-most wins)
        const res = ctx.sim().agents.filter(a => a.scene === scene).sort((p, q) => q.y - p.y);
        for (const a of res) { const sp = ctx.sprite(a.fi, 4), px = a.x * T, py = a.y * T; if (ax > px - sp.bodyW / 2 - 4 && ax < px + sp.bodyW / 2 + 4 && ay > py - (sp.footY - sp.top) - 4 && ay < py + 4) return { type: 'resident', id: a.id }; }
        if (scene === 'exterior') {
          for (const b of ext.buildings) if (ax >= b.x && ax <= b.x + b.w && ay >= b.y && ay <= b.y + b.h) return { type: 'building', id: b.id };
          return null;
        }
        const R = ints[scene], I = VL.INTERIORS[scene];
        if (Math.abs(ax - R.layer.door.x) < 30 && ay > I.h * T - 22 && ay < I.h * T + 26) return { type: 'door', id: scene };
        for (const s of R.items.slice().sort((p, q) => q.sortY - p.sortY)) if (ax >= s.hit.x0 && ax <= s.hit.x1 && ay >= s.hit.y0 && ay <= s.hit.y1) return { type: 'item', id: s.id, label: s.label };
        return null;
      },
      stats() { return { ...statsN, canvas: canvas ? `${canvas.width}x${canvas.height}` : '-', interiorsBuilt: Object.keys(ints).length }; },
      suspend() {}, resume() {},
      dispose() { if (canvas) { canvas.width = canvas.height = 0; canvas.remove(); } canvas = g = null; ext = null; ints = {}; },
    };
    function hopOf(a) { return a.hop > 0 ? Math.sin((0.45 - a.hop) / 0.45 * Math.PI) : 0; }
    function drawResident(a, sp, t) {
      const walking = a.state === 'walk';
      const bob = walking ? Math.round(Math.abs(Math.sin(a.walk * 3.2)) * 2) : (Math.sin(t * 2.2 + a.fi) > 0.7 ? 1 : 0);
      const hop = Math.round(hopOf(a) * 10);
      // facing: flip when moving left (kept while idle)
      if (Math.abs(a.vx) > 0.2) a._faceA = a.vx < 0 ? -1 : 1;
      const face = a._faceA || 1, px = Math.round(a.x * T), py = Math.round(a.y * T) - bob - hop;
      const s = 1 / sp.scale, w = sp.cellsW, h = sp.cellsH;
      g.save(); g.translate(px, py);
      if (a.hop > 0 && a.hop < 0.1) g.scale(1.08, 0.92); // landing squash
      g.scale(face, 1);
      g.drawImage(sp.canvas, -sp.footX, -sp.footY, w, h);
      g.restore(); void s;
    }
    return api;
  };
})();
