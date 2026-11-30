/* SnapMon VILLAGE LABORATORY — shared 2D pixel art for renderers A and B (Canvas2D).
   Ground colours (by world position, so A's top-down terrain and B's isometric ground are painted by the same rules),
   trees and upright props (lanterns, rocks, bushes, reeds, barrels, sacks, logs, signs, stumps, the well, the bench and
   crates as A draws them). Upright sprites look the same in a top-down and an isometric view; anything that is a box
   on the ground (buildings, furniture, fences, crates) is drawn per projection by each renderer. */
(function () {
  'use strict';
  const VL = window.VL;
  const { Buf, col, shade, hash } = VL.px, PAL = VL.PAL;
  const T = 32;
  function vnoise(x, y, s) { // smooth value noise (0..1)
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const C = {}; const cc = hex => C[hex] || (C[hex] = col(hex));
  // colour of the ground at world position (tx, ty) tiles; (x, y) = the art pixel being painted (for dithering/noise)
  function groundColor(tx, ty, x, y) {
    const G = PAL.grass, Pp = PAL.path, Wt = PAL.water;
    const pv = VL.pondVal(tx, ty), pd = VL.pathDist(tx, ty), n = hash(x, y, 7);
    let c;
    if (pv < 1) {
      const depth = 1 - pv, k = depth > 0.55 ? 0 : depth > 0.22 ? 1 : 2;
      c = cc(Wt[k]); if (k < 2 && n > 0.93 && ((x + y) & 1)) c = cc(Wt[k + 1]);
    } else if (pv < 1.2) c = cc(pv < 1.08 ? PAL.shore[0] : PAL.shore[1]);
    else if (pd < 0) {
      const nn = vnoise(tx * 3, ty * 3, 3); let k = nn < 0.35 ? 0 : nn < 0.7 ? 1 : 2;
      if (pd > -0.1) k = 0; else if (n > 0.985) k = 3;
      c = cc(Pp[k]); if (n < 0.02 && pd < -0.2) c = cc(PAL.pebble);
    } else {
      const big = vnoise(tx * 0.7, ty * 0.7, 11), small = vnoise(tx * 2.5, ty * 2.5, 12);
      let k = 2 + (big > 0.62 ? 1 : big < 0.34 ? -1 : 0);
      if (small > 0.72 && ((x ^ y) & 1)) k = Math.min(4, k + 1);
      if (pd < 0.12) k = Math.max(0, k - 1); // worn grass at the path edge
      c = cc(G[Math.max(0, Math.min(4, k))]);
    }
    return c;
  }
  const spr = (b, x, y, sortY, extra = {}) => ({ c: b.toCanvas(), b, x, y, w: b.w, h: b.h, sortY, ...extra });
  function treeSprite(t, i) {
    const s = t.s, R = Math.round(23 * s), w = R * 2 + 8, h = R * 2 + 26, b = new Buf(w, h), cx = w / 2, base = h - 3;
    const L = t.k === 1 ? PAL.leaf2 : PAL.leaf;
    // trunk
    b.rect(cx - 3, base - 16, 6, 16, (x) => cc(x < cx - 1 ? PAL.bark[0] : x < cx + 1 ? PAL.bark[1] : PAL.bark[2]));
    b.rect(cx - 5, base - 2, 10, 2, cc(PAL.bark[0]));
    const cy = base - 14 - R * 0.8;
    if (t.k === 1) { // pine: stacked tiers
      for (let k = 0; k < 3; k++) { const ty = cy - R * 0.55 + k * R * 0.5, half = R * (0.55 + k * 0.22); b.poly([[cx, ty - R * 0.5], [cx + half, ty + R * 0.35], [cx - half, ty + R * 0.35]], (x, y) => cc(L[(x < cx - 2 ? 1 : x < cx + 3 ? 2 : 3) + (hash(x, y, i) > 0.8 ? 1 : 0) - (y > ty + R * 0.22 ? 1 : 0)])); }
    } else {
      const blobs = [[0, 0, 1], [-0.55, 0.25, 0.68], [0.55, 0.22, 0.7], [0, -0.45, 0.72], [-0.3, -0.25, 0.6]];
      for (const [bx, by, r] of blobs) b.ellipse(cx + bx * R, cy + by * R, R * r, R * r * 0.9, (x, y, dx, dy) => {
        const l = -dx * 0.6 - dy * 0.8 + (hash(x >> 1, y >> 1, i) - 0.5) * 0.5;
        return cc(L[l > 0.55 ? 4 : l > 0.1 ? 3 : l > -0.45 ? 2 : 1]);
      });
      if (t.k === 2) for (let k = 0; k < 10; k++) b.put(cx + (hash(k, i, 5) - 0.5) * R * 1.4, cy + (hash(k, i, 6) - 0.5) * R * 1.2, cc(k % 2 ? '#ffd45c' : '#f2708e')); // blossoms
    }
    b.outline(cc(PAL.outline));
    return spr(b, Math.round(t.x * T - cx), Math.round(t.y * T - base), t.y * T, { sway: hash(i, 9, 1) * 6, canopyFrom: 0 });
  }


  function propSprite(p, i) {
    const k = p.kind, x = p.x * T, y = p.y * T;
    let b, ox, oy;
    const mk = (w, h, ax, ay) => { b = new Buf(w, h); ox = Math.round(x - ax); oy = Math.round(y - ay); };
    if (k === 'well') {
      mk(52, 62, 26, 46);
      b.ellipse(26, 44, 21, 12, (xx, yy, dx, dy) => cc(dy > 0.2 ? PAL.stone[0] : (hash(xx >> 2, yy >> 1, 3) > 0.5 ? PAL.stone[2] : PAL.stone[1])));
      b.ellipse(26, 41, 15, 8, cc('#1c2d3a')); b.ellipse(26, 42, 11, 5, cc('#2e5878'));
      b.rect(5, 14, 4, 34, cc(PAL.wood[1])); b.rect(43, 14, 4, 34, cc(PAL.wood[1]));
      b.poly([[0, 18], [26, 2], [52, 18], [48, 22], [26, 9], [4, 22]], (xx, yy) => cc(((yy + (xx >> 2)) % 4) < 2 ? PAL.roofRed[2] : PAL.roofRed[1]));
      b.rect(9, 24, 34, 2, cc(PAL.wood[0])); b.rect(23, 26, 6, 8, cc(PAL.wood[2])); b.rect(22, 33, 8, 2, cc(PAL.metal[2]));
    } else if (k === 'bench') {
      mk(60, 26, 30, 20); box(b, 2, 6, 56, 8, 5, cc(PAL.wood[3]), cc(PAL.wood[1])); b.rect(2, 2, 56, 4, cc(PAL.wood[2]));
      b.rect(6, 19, 4, 6, cc(PAL.wood[0])); b.rect(50, 19, 4, 6, cc(PAL.wood[0]));
    } else if (k === 'lantern') {
      mk(14, 50, 7, 47); b.rect(5, 12, 4, 36, cc(PAL.metal[0])); b.rect(3, 46, 8, 3, cc(PAL.metal[1]));
      b.rect(1, 2, 12, 12, cc(PAL.metal[0])); b.rect(3, 4, 8, 8, cc(PAL.glow[0])); b.rect(4, 5, 3, 3, cc(PAL.glow[1])); b.rect(0, 0, 14, 3, cc(PAL.metal[1]));
    } else if (k === 'crate') {
      mk(32, 36, 16, 26); box(b, 1, 3, 30, 12, 18, cc(PAL.wood[3]), cc(PAL.wood[2]));
      b.line(2, 16, 30, 32, cc(PAL.wood[1])); b.line(30, 16, 2, 32, cc(PAL.wood[1])); b.rect(1, 15, 30, 2, cc(PAL.wood[1]));
    } else if (k === 'barrel') {
      mk(28, 36, 14, 28); b.rect(2, 8, 24, 24, (xx) => cc(xx < 7 ? PAL.wood[1] : xx < 18 ? PAL.wood[2] : PAL.wood[1]));
      b.ellipse(14, 8, 12, 5, cc(PAL.wood[3])); b.ellipse(14, 8, 9, 3, cc(PAL.wood[2])); b.rect(2, 14, 24, 2, cc(PAL.metal[1])); b.rect(2, 25, 24, 2, cc(PAL.metal[1]));
    } else if (k === 'logs') {
      mk(44, 58, 22, 30);
      for (let r = 0; r < 3; r++) for (let c2 = 0; c2 < 3 - (r === 2 ? 1 : 0); c2++) { const lx = 8 + c2 * 13 + (r === 2 ? 6 : 0), ly = 46 - r * 11; b.ellipse(lx, ly, 6.5, 6, cc(PAL.bark[1])); b.ellipse(lx, ly, 4.5, 4, cc('#c59a64')); b.put(lx, ly, cc(PAL.bark[0])); }
    } else if (k === 'sacks') {
      mk(40, 30, 20, 22); for (const [sx, sy] of [[11, 17], [28, 18], [20, 10]]) { b.ellipse(sx, sy, 9, 9, (xx, yy, dx, dy) => cc(dx - dy > 0.4 ? PAL.sack[2] : dx + dy > 0.6 ? PAL.sack[0] : PAL.sack[1])); b.rect(sx - 2, sy - 10, 4, 3, cc(PAL.sack[0])); }
    } else if (k === 'sign') {
      mk(34, 40, 17, 37); b.rect(15, 12, 4, 26, cc(PAL.wood[1])); box(b, 1, 3, 32, 3, 13, cc(PAL.wood[4]), cc(PAL.wood[3]));
      for (let j = 0; j < 3; j++) b.rect(5, 9 + j * 3, 18 - j * 4, 1, cc(PAL.wood[1]));
    } else if (k === 'stump') {
      mk(30, 26, 15, 18); b.rect(4, 10, 22, 10, cc(PAL.bark[1])); b.ellipse(15, 10, 11, 6, cc('#c59a64')); b.ellipse(15, 10, 6, 3, cc('#a87c4c')); b.put(15, 10, cc('#8a6038'));
    } else if (k === 'rock') {
      const r = p.r * T; mk(Math.ceil(r * 2.4), Math.ceil(r * 1.9), r * 1.2, r * 1.4);
      b.ellipse(r * 1.2, r * 1.05, r * 1.1, r * 0.82, (xx, yy, dx, dy) => cc(PAL.rock[-dx - dy > 0.7 ? 3 : -dx - dy > 0 ? 2 : dy > 0.5 ? 0 : 1]));
    } else if (k === 'bush') {
      const r = p.r * T; mk(Math.ceil(r * 2.6), Math.ceil(r * 2.2), r * 1.3, r * 1.8);
      for (const [bx, by, rr] of [[0, 0, 1], [-0.5, 0.2, 0.7], [0.5, 0.25, 0.7]]) b.ellipse(r * 1.3 + bx * r, r * 1.1 + by * r, r * rr, r * rr * 0.85, (xx, yy, dx, dy) => cc(PAL.leaf[-dx - dy > 0.6 ? 4 : -dx - dy > -0.2 ? 3 : 2]));
      for (let j = 0; j < 4; j++) b.put(r * 0.6 + hash(j, i, 2) * r * 1.4, r * 0.6 + hash(j, i, 3) * r, cc('#f2708e'));
    } else if (k === 'reeds') {
      mk(20, 34, 10, 30); for (let j = 0; j < 7; j++) { const rx = 3 + j * 2.3, top = 6 + (j * 5) % 11; b.line(rx, 32, rx + (j % 3) - 1, top, cc(PAL.leaf[j % 2 ? 3 : 2])); if (j % 3 === 0) { b.rect(rx - 1 + (j % 3) - 1, top, 2, 5, cc(PAL.bark[1])); } }
    } else return null;
    b.outline(cc(PAL.outline));
    return { c: b.toCanvas(), x: ox, y: oy, w: b.w, h: b.h, sortY: y, kind: k, light: k === 'lantern' ? { x: x, y: y - 40 } : null };
  }

  function box(b, x, y, w, d, hgt, top, front) { b.rect(x, y, w, d, top); b.rect(x, y + d, w, hgt, front); }
  VL.art2d = { T, vnoise, groundColor, treeSprite, propSprite, box, cc };
})();
