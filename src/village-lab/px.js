/* SnapMon VILLAGE LABORATORY (EXPERIMENTAL, developer-only) — a tiny pixel raster shared by the renderers.
   Everything is drawn at "art resolution" into a Uint32 ImageData buffer with NO anti-aliasing (scanline polygons,
   affine face shader, ellipses, lines, dithering), then put on a canvas that the renderers scale with
   nearest-neighbour filtering. A and B draw their whole world with it; C uses it for its pixel textures.
   All art is generated from this code at runtime (seeded, deterministic): there are no image files. */
(function () {
  'use strict';
  const VL = window.VL = window.VL || {};
  const LE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

  function hexToRGBA(hex, a = 1) {
    let h = hex.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join('');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), Math.round(a * 255)];
  }
  const pack = (r, g, b, a = 255) => LE ? ((a << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
  const unpack = c => LE ? [c & 255, (c >>> 8) & 255, (c >>> 16) & 255, c >>> 24] : [c >>> 24, (c >>> 16) & 255, (c >>> 8) & 255, c & 255];
  const col = (hex, a = 1) => { const [r, g, b, al] = hexToRGBA(hex, a); return pack(r, g, b, al); };
  // mix two hex colours (t = 0 → a, 1 → b)
  function mix(a, b, t) { const A = hexToRGBA(a), B = hexToRGBA(b); return '#' + [0, 1, 2].map(i => Math.round(A[i] + (B[i] - A[i]) * t).toString(16).padStart(2, '0')).join(''); }
  const shade = (hex, f) => f >= 0 ? mix(hex, '#fff8e8', f) : mix(hex, '#1a1420', -f);
  function hash(x, y, s = 0) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

  function Buf(w, h) { this.w = w | 0; this.h = h | 0; this.img = new ImageData(this.w, this.h); this.d = new Uint32Array(this.img.data.buffer); }
  Buf.prototype.put = function (x, y, c) {
    x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h || !c) return;
    const a = LE ? c >>> 24 : c & 255;
    if (a === 255) { this.d[y * this.w + x] = c; return; }
    const i = y * this.w + x, D = unpack(this.d[i]), S = unpack(c), t = a / 255, da = D[3] / 255, oa = t + da * (1 - t);
    if (oa <= 0) return;
    this.d[i] = pack(...[0, 1, 2].map(k => Math.round((S[k] * t + D[k] * da * (1 - t)) / oa)), Math.round(oa * 255));
  };
  Buf.prototype.get = function (x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[(y | 0) * this.w + (x | 0)]; };
  Buf.prototype.rect = function (x, y, w, h, c) {
    const f = typeof c === 'function';
    for (let j = Math.max(0, y | 0); j < Math.min(this.h, (y + h) | 0); j++) for (let i = Math.max(0, x | 0); i < Math.min(this.w, (x + w) | 0); i++) this.put(i, j, f ? c(i, j) : c);
  };
  // even-odd scanline polygon at pixel centres; c = colour or shader(x, y)
  Buf.prototype.poly = function (pts, c) {
    const f = typeof c === 'function';
    let y0 = Infinity, y1 = -Infinity; for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.h - 1, Math.ceil(y1)); y++) {
      const cy = y + 0.5, xs = [];
      for (let i = 0, n = pts.length; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        if ((a[1] <= cy && b[1] > cy) || (b[1] <= cy && a[1] > cy)) xs.push(a[0] + (cy - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(this.w - 1, Math.floor(xs[k + 1] - 0.5)); x++) this.put(x, y, f ? c(x, y) : c);
    }
  };
  // affine parallelogram o + u*e1 + v*e2 (u, v in [0,1]); shader(u, v, x, y) → colour (0 = skip). tri: u + v <= 1
  Buf.prototype.face = function (o, e1, e2, shader, tri = false) {
    const pts = tri ? [o, [o[0] + e1[0], o[1] + e1[1]], [o[0] + e2[0], o[1] + e2[1]]] : [o, [o[0] + e1[0], o[1] + e1[1]], [o[0] + e1[0] + e2[0], o[1] + e1[1] + e2[1]], [o[0] + e2[0], o[1] + e2[1]]];
    const det = e1[0] * e2[1] - e1[1] * e2[0]; if (Math.abs(det) < 1e-6) return;
    this.poly(pts, (x, y) => {
      const px = x + 0.5 - o[0], py = y + 0.5 - o[1];
      const u = Math.min(0.9999, Math.max(0, (px * e2[1] - py * e2[0]) / det)), v = Math.min(0.9999, Math.max(0, (e1[0] * py - e1[1] * px) / det));
      return shader(u, v, x, y);
    });
  };
  Buf.prototype.ellipse = function (cx, cy, rx, ry, c) {
    const f = typeof c === 'function';
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1) this.put(x, y, f ? c(x, y, dx, dy) : c);
    }
  };
  Buf.prototype.line = function (x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (let n = 0; n < 4000; n++) { this.put(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  };
  // 1-px dark outline around everything opaque (pixel-art finish)
  Buf.prototype.outline = function (c) {
    const src = this.d.slice(), w = this.w, h = this.h, alpha = v => (LE ? v >>> 24 : v & 255) > 40;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (alpha(src[y * w + x])) continue;
      if ((x > 0 && alpha(src[y * w + x - 1])) || (x < w - 1 && alpha(src[y * w + x + 1])) || (y > 0 && alpha(src[(y - 1) * w + x])) || (y < h - 1 && alpha(src[(y + 1) * w + x]))) this.d[y * w + x] = c;
    }
  };
  Buf.prototype.toCanvas = function (canvas) {
    const c = canvas || document.createElement('canvas'); c.width = this.w; c.height = this.h;
    c.getContext('2d').putImageData(this.img, 0, 0); return c;
  };

  // a cosy woodland palette shared by all three styles (so colour is not what is being compared)
  const PAL = {
    grass: ['#3f7a35', '#4b8b3b', '#5a9c44', '#6cae4e', '#86c45d'], grassDeep: '#346b2e',
    path: ['#a8824f', '#bb9460', '#cba571', '#dcbb86'], pebble: '#8d7048',
    water: ['#2e6aa0', '#3a7fb8', '#4f97cc', '#79bde4', '#d4f0ff'], shore: ['#7c6a43', '#998457'],
    leaf: ['#24512e', '#2f683a', '#3f8546', '#56a152', '#78c063'], leaf2: ['#2a5a3c', '#356f49', '#46895a', '#5fa56d', '#82c189'],
    bark: ['#4a3220', '#634329', '#7f5634'], rock: ['#5f646e', '#7b818c', '#9aa0a9', '#c0c5cc'],
    wood: ['#5a3a22', '#7a4f2e', '#97653b', '#b47d4b', '#cd9a63'], plaster: ['#c9b38e', '#dcc9a5', '#ece0c3', '#f7efd9'],
    stone: ['#6e6862', '#857e77', '#9e978e', '#bab2a8'], brick: ['#7d3b2b', '#9a4b35', '#b45f43'],
    roofRed: ['#6e2b22', '#8e3b2a', '#b2513a', '#cf6c4c'], roofSlate: ['#2f3a55', '#3e4c6e', '#53658d', '#7184ab'], roofThatch: ['#7d5a22', '#9c7530', '#bf9640', '#dbb65e'],
    glass: ['#3a6f96', '#6fb2dd', '#bfe6ff'], glow: ['#ffcf6e', '#ffe9a8'], fire: ['#ff6a2b', '#ffb03b', '#ffe27a'],
    cloth: ['#3f5fa8', '#5878c4', '#7c9ae0'], red: ['#a8323a', '#cc4a4a', '#e8706a'], gold: ['#b8860b', '#e0b13a', '#ffe08a'],
    flowers: ['#f2708e', '#ffd45c', '#b48cff', '#ffffff', '#ff9a52'], metal: ['#3f444f', '#5c6370', '#8a919d', '#c6ccd4'],
    outline: '#1d1724', shadow: 'rgba(14,22,18,0.33)', sack: ['#a88a5c', '#c4a574', '#dcc391'], tile: ['#b9a283', '#cfbb9b', '#e2d2b6'],
  };

  // emote bubbles (11x11 icon in a 15x14 bubble with a tail) — used by all three renderers
  const EMO_ART = {
    note: ['....##.', '....###', '....#.#', '....#..', '.###...', '####...', '.##....'],
    heart: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'],
    dots: ['.......', '.......', '#..#..#', '.......'],
    spark: ['...#...', '...#...', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '...#...'],
    zzz: ['####...', '..#....', '.#.....', '####...', '....###', '.....#.', '....###'],
    excl: ['.##.', '.##.', '.##.', '.##.', '....', '.##.'],
  };
  const EMO_COL = { note: '#5b4bd6', heart: '#e0405e', dots: '#5b5770', spark: '#e2a21a', zzz: '#3b7fd1', excl: '#d6412f' };
  function emoteCanvas(type) {
    const b = new Buf(17, 16), white = col('#fffdf6'), edge = col('#2b2335');
    b.ellipse(8.5, 6.8, 8, 6.6, edge); b.ellipse(8.5, 6.8, 7, 5.6, white);
    b.poly([[6, 11.5], [10, 11.5], [6.5, 15.5]], edge); b.poly([[6.9, 11], [9.2, 11], [7.2, 13.8]], white);
    const art = EMO_ART[type] || EMO_ART.dots, c = col(EMO_COL[type] || '#333');
    const ox = Math.round(8.5 - art[0].length / 2), oy = Math.round(6.8 - art.length / 2);
    art.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') b.put(ox + x, oy + y, c); }));
    return b.toCanvas();
  }
  const emoCache = {};
  VL.emote = type => emoCache[type] || (emoCache[type] = emoteCanvas(type));

  VL.px = { Buf, col, pack, unpack, mix, shade, hash, hexToRGBA };
  VL.PAL = PAL;
})();
