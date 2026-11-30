/* SnapMon VILLAGE LABORATORY (EXPERIMENTAL, developer-only) — shared scene model + resident simulation.
   Renderer-independent: terrain, paths, pond, props, buildings (function / theme / upgrade level are separate fields),
   entrances, interiors, obstacles and resident fixtures, plus a small deterministic wander simulation (fixed 30 Hz
   step, seeded). No DOM, no game state, no storage: A, B and C all read this same model, so they show the same
   village. Units: tiles (x → east, y → south). Node-testable (tests/village-lab-model.js).
   Nothing here is a production village design: layout, residents and buildings are visual/performance fixtures. */
(function (root) {
  'use strict';
  const VL = root.VL = root.VL || {};

  // seeded randomness (same algorithm as sprites.js mulberry; kept local so the model has no game dependency)
  function rng(seed) {
    let a = seed >>> 0;
    const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    r.range = (lo, hi) => lo + r() * (hi - lo);
    r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
    r.pick = arr => arr[Math.floor(r() * arr.length)];
    return r;
  }
  VL.rng = rng;

  /* ---------------- the exterior ---------------- */
  const MAP = { w: 24, h: 32 };
  // building identity (fn = what it is for), its look (theme) and its upgrade level are independent: a renderer builds
  // an asset from (fn, theme, level); swapping a theme or level never changes what the building is.
  const BUILDINGS = [
    { id: 'cottage', fn: 'home', theme: 'woodland', level: 1, name: 'Cottage', x: 3, y: 6, w: 6, h: 5, height: 2.1, door: { x: 6, y: 11 }, chimney: { x: 7.4, y: 7.2 }, windows: [4.3, 7.7] },
    { id: 'workshop', fn: 'workshop', theme: 'woodland', level: 1, name: 'Workshop', x: 14, y: 7, w: 7, h: 5, height: 2.4, door: { x: 17.5, y: 12 }, chimney: { x: 19.6, y: 8.2 }, windows: [15.3, 20] },
    { id: 'kitchen', fn: 'kitchen', theme: 'woodland', level: 1, name: 'Kitchen & granary', x: 14, y: 19, w: 6, h: 5, height: 2.0, door: { x: 17, y: 24 }, chimney: { x: 15.3, y: 20.2 }, windows: [15.2, 18.8] },
  ];
  for (const b of BUILDINGS) b.entrance = { x: b.door.x, y: b.door.y + 0.75 };
  // paths: polylines (centre lines) with a width in tiles; the gate is at the bottom
  const PATHS = [
    { w: 1.7, pts: [[12, 32.5], [12, 16]] },
    { w: 1.4, pts: [[12, 16], [9, 14.2], [6.6, 12.8], [6, 11.4]] },
    { w: 1.4, pts: [[12, 16], [15.2, 14.1], [17.5, 12.6], [17.5, 12]] },
    { w: 1.4, pts: [[12, 26.2], [15, 25.4], [17, 24.6], [17, 24]] },
    { w: 1.1, pts: [[12, 21.6], [10.2, 21.9], [9, 22.6]] },
  ];
  const PLAZA = { x: 12, y: 16, r: 2.4 };
  const POND = { x: 5.8, y: 20.4, rx: 3.3, ry: 2.3 };

  // static props (x, y = ground contact point). r = blocking radius (circle) or w/h = blocking box centred on x,y.
  const PROPS = [
    { kind: 'well', x: 12, y: 16, r: 0.75 },
    { kind: 'bench', x: 8.8, y: 23.3, w: 1.8, h: 0.6 },
    { kind: 'lantern', x: 10.6, y: 13.2, r: 0.25 }, { kind: 'lantern', x: 13.5, y: 19.4, r: 0.25 }, { kind: 'lantern', x: 10.6, y: 28.6, r: 0.25 },
    { kind: 'crate', x: 21.7, y: 12.6, w: 0.9, h: 0.9 }, { kind: 'crate', x: 21.6, y: 11.5, w: 0.9, h: 0.9 }, { kind: 'barrel', x: 13.3, y: 11.7, r: 0.4 },
    { kind: 'logs', x: 21.6, y: 9.4, w: 1.2, h: 1.6 },
    { kind: 'sacks', x: 20.7, y: 23.4, w: 1.0, h: 0.8 }, { kind: 'barrel', x: 13.3, y: 23.5, r: 0.4 },
    { kind: 'garden', x: 5.2, y: 14.6, w: 3.6, h: 1.6 },
    { kind: 'sign', x: 14, y: 29.6, r: 0.25 },
    { kind: 'stump', x: 19.4, y: 16.4, r: 0.4 },
    { kind: 'rock', x: 2.6, y: 22.4, r: 0.55 }, { kind: 'rock', x: 9.3, y: 18.8, r: 0.4 }, { kind: 'rock', x: 21.8, y: 21.4, r: 0.6 }, { kind: 'rock', x: 4.2, y: 27.8, r: 0.45 },
    { kind: 'bush', x: 2.2, y: 12.4, r: 0.55 }, { kind: 'bush', x: 9.6, y: 9.8, r: 0.5 }, { kind: 'bush', x: 22, y: 17.6, r: 0.55 }, { kind: 'bush', x: 16.2, y: 28.4, r: 0.55 },
    { kind: 'reeds', x: 2.9, y: 19.2, r: 0.3 }, { kind: 'reeds', x: 8.6, y: 19.6, r: 0.3 }, { kind: 'lily', x: 6.4, y: 20.9, water: true }, { kind: 'lily', x: 4.6, y: 19.8, water: true },
  ];
  // flowers / grass tufts: decoration only (never block)
  const FLOWER_BEDS = [{ x: 3.6, y: 11.6, w: 1.6 }, { x: 7.6, y: 11.6, w: 1.4 }, { x: 14.6, y: 12.5, w: 1.8 }, { x: 18.8, y: 24.5, w: 1.2 }, { x: 10.2, y: 17.6, w: 1.0 }, { x: 13.9, y: 15.3, w: 1.0 }];
  // fence: segments of posts + rails; the bottom gap is the gate
  const FENCE = [
    { a: [0.7, 30.8], b: [10.6, 30.8] }, { a: [13.4, 30.8], b: [23.3, 30.8] },
    { a: [0.7, 13.6], b: [0.7, 30.8] }, { a: [23.3, 14.2], b: [23.3, 30.8] },
  ];

  /* ---------------- interiors (one per building) ---------------- */
  // items: x,y = top-left corner of the footprint, w,h tiles, z = height in tiles; wall: 'n' = stands on the back wall
  const INTERIORS = {
    cottage: { w: 9, h: 7, floor: 'wood', wall: 'plaster', door: { x: 4.5, y: 7 }, items: [
      { kind: 'bed', x: 0.4, y: 0.5, w: 2.0, h: 3.0, z: 0.55, label: 'Bed' },
      { kind: 'nightstand', x: 2.6, y: 0.5, w: 0.8, h: 0.7, z: 0.6, label: 'Nightstand' },
      { kind: 'fireplace', x: 3.9, y: 0, w: 2.0, h: 0.8, z: 1.6, wall: 'n', label: 'Fireplace' },
      { kind: 'bookshelf', x: 6.8, y: 0, w: 1.8, h: 0.6, z: 1.9, wall: 'n', label: 'Bookshelf' },
      { kind: 'table', x: 5.1, y: 2.9, w: 2.0, h: 1.3, z: 0.7, label: 'Table' },
      { kind: 'stool', x: 4.4, y: 3.2, w: 0.6, h: 0.6, z: 0.4, label: 'Stool' }, { kind: 'stool', x: 7.3, y: 3.2, w: 0.6, h: 0.6, z: 0.4, label: 'Stool' },
      { kind: 'rug', x: 1.0, y: 4.0, w: 3.0, h: 2.0, z: 0, walk: true, label: 'Rug' },
      { kind: 'chest', x: 0.3, y: 5.6, w: 1.3, h: 0.8, z: 0.6, label: 'Chest' },
      { kind: 'plant', x: 8.0, y: 5.9, w: 0.7, h: 0.7, z: 0.9, label: 'Plant' },
    ], points: [{ x: 2.8, y: 2.2, emote: 'zzz' }, { x: 4.9, y: 1.5, emote: 'heart' }, { x: 6.1, y: 4.9, emote: 'note' }, { x: 7.6, y: 1.3, emote: 'dots' }] },
    workshop: { w: 10, h: 7, floor: 'stone', wall: 'planks', door: { x: 5, y: 7 }, items: [
      { kind: 'workbench', x: 0.6, y: 0.3, w: 3.0, h: 1.0, z: 0.8, label: 'Workbench' },
      { kind: 'toolrack', x: 4.0, y: 0, w: 2.2, h: 0.3, z: 1.6, wall: 'n', label: 'Tool rack' },
      { kind: 'forge', x: 7.6, y: 0.2, w: 2.0, h: 1.4, z: 1.1, label: 'Forge' },
      { kind: 'anvil', x: 6.0, y: 3.0, w: 1.1, h: 0.7, z: 0.6, label: 'Anvil' },
      { kind: 'crate', x: 0.4, y: 5.0, w: 1.0, h: 1.0, z: 0.8, label: 'Crate' }, { kind: 'crate', x: 1.5, y: 5.4, w: 0.9, h: 0.9, z: 0.7, label: 'Crate' },
      { kind: 'barrel', x: 8.6, y: 5.2, w: 0.9, h: 0.9, z: 0.9, label: 'Barrel' },
      { kind: 'lumber', x: 2.6, y: 2.8, w: 2.2, h: 0.8, z: 0.4, label: 'Lumber' },
    ], points: [{ x: 2.1, y: 1.8, emote: 'spark' }, { x: 6.5, y: 4.2, emote: 'excl' }, { x: 7.0, y: 1.9, emote: 'spark' }, { x: 3.6, y: 4.6, emote: 'dots' }] },
    kitchen: { w: 9, h: 7, floor: 'tile', wall: 'brick', door: { x: 4.5, y: 7 }, items: [
      { kind: 'stove', x: 0.4, y: 0.2, w: 1.7, h: 1.0, z: 1.0, label: 'Stove' },
      { kind: 'counter', x: 2.3, y: 0.2, w: 2.8, h: 0.9, z: 0.85, label: 'Counter' },
      { kind: 'shelves', x: 5.8, y: 0, w: 2.8, h: 0.5, z: 1.8, wall: 'n', label: 'Pantry shelves' },
      { kind: 'table', x: 3.2, y: 3.0, w: 2.4, h: 1.3, z: 0.7, label: 'Kitchen table' },
      { kind: 'sacks', x: 7.0, y: 3.8, w: 1.6, h: 1.4, z: 0.7, label: 'Grain sacks' },
      { kind: 'barrel', x: 0.4, y: 4.4, w: 0.9, h: 0.9, z: 0.9, label: 'Barrel' }, { kind: 'barrel', x: 0.4, y: 5.5, w: 0.9, h: 0.9, z: 0.9, label: 'Barrel' },
    ], points: [{ x: 1.3, y: 1.8, emote: 'heart' }, { x: 4.4, y: 4.9, emote: 'note' }, { x: 6.4, y: 4.6, emote: 'dots' }, { x: 3.6, y: 1.7, emote: 'spark' }] },
  };
  for (const id in INTERIORS) { const I = INTERIORS[id]; I.inside = { x: I.door.x, y: I.door.y - 0.7 }; }

  const EXT_POINTS = [
    { x: 9.7, y: 20.6, emote: 'note' }, { x: 5.8, y: 23.2, emote: 'heart' }, { x: 1.6, y: 21.2, emote: 'dots' },
    { x: 12, y: 17.4, emote: 'spark' }, { x: 8.8, y: 24.1, emote: 'zzz' }, { x: 5.2, y: 16.2, emote: 'heart' },
    { x: 10.2, y: 5.4, emote: 'note' }, { x: 20.4, y: 13.6, emote: 'excl' }, { x: 19.8, y: 24.9, emote: 'dots' }, { x: 18.6, y: 17.2, emote: 'spark' },
  ];

  // trees: a seeded forest edge (top and sides) + a few loose trees; rejected where they would block paths, buildings,
  // the pond or the fence line. Deterministic.
  function makeTrees() {
    const R = rng(4242), out = [];
    const free = (x, y, r) => !inPath(x, y, 0.9) && !inPond(x, y, 1.0) && !BUILDINGS.some(b => x > b.x - 1 - r && x < b.x + b.w + 1 + r && y > b.y - 0.6 && y < b.y + b.h + 1.6)
      && Math.hypot(x - PLAZA.x, y - PLAZA.y) > PLAZA.r + 1.2 && !PROPS.some(p => Math.hypot(p.x - x, p.y - y) < 1.4) && !EXT_POINTS.some(p => Math.hypot(p.x - x, p.y - y) < 1.2)
      && out.every(t => Math.hypot(t.x - x, t.y - y) > 1.25);
    for (let y = 1.2; y < 4.6; y += 1.05) for (let x = 0.8; x < MAP.w - 0.4; x += 1.25) { const px = x + R.range(-0.3, 0.3), py = y + R.range(-0.25, 0.25); if (free(px, py, 0)) out.push({ x: px, y: py, s: R.range(0.85, 1.15), k: R.int(0, 2) }); }
    for (let y = 4.6; y < 13.5; y += 1.2) for (const x0 of [0.9, 2.0, 22.2, 23.2]) { const px = x0 + R.range(-0.2, 0.2), py = y + R.range(-0.3, 0.3); if (free(px, py, 0)) out.push({ x: px, y: py, s: R.range(0.85, 1.1), k: R.int(0, 2) }); }
    for (const [x, y] of [[10.6, 7.4], [2.2, 16.6], [21.6, 19.6], [22, 27.6], [2.0, 26.0], [8.4, 27.4], [19.2, 28.6], [1.4, 30], [22.4, 30]]) if (free(x, y, 0)) out.push({ x, y, s: R.range(0.9, 1.15), k: R.int(0, 2) });
    return out;
  }
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }
  // distance-based masks (renderers use them to paint terrain; the sim uses them for walkability)
  function pathDist(x, y) { // < 0 inside a path; the plaza counts as path
    let d = Math.hypot(x - PLAZA.x, y - PLAZA.y) - PLAZA.r;
    for (const p of PATHS) for (let i = 0; i < p.pts.length - 1; i++) d = Math.min(d, segDist(x, y, p.pts[i][0], p.pts[i][1], p.pts[i + 1][0], p.pts[i + 1][1]) - p.w / 2);
    return d;
  }
  function inPath(x, y, pad = 0) { return pathDist(x, y) < pad; }
  function pondVal(x, y) { const dx = (x - POND.x) / POND.rx, dy = (y - POND.y) / POND.ry; return dx * dx + dy * dy; } // < 1 inside
  function inPond(x, y, pad = 0) { const dx = (x - POND.x) / (POND.rx + pad), dy = (y - POND.y) / (POND.ry + pad); return dx * dx + dy * dy < 1; }
  const TREES = makeTrees();

  VL.MAP = MAP; VL.BUILDINGS = BUILDINGS; VL.PATHS = PATHS; VL.PLAZA = PLAZA; VL.POND = POND; VL.PROPS = PROPS;
  VL.FLOWER_BEDS = FLOWER_BEDS; VL.FENCE = FENCE; VL.INTERIORS = INTERIORS; VL.TREES = TREES; VL.EXT_POINTS = EXT_POINTS;
  VL.pathDist = pathDist; VL.pondVal = pondVal; VL.inPond = inPond;
  VL.SCENES = ['exterior', 'cottage', 'workshop', 'kitchen'];
  VL.sceneName = id => id === 'exterior' ? 'Village' : (BUILDINGS.find(b => b.id === id) || {}).name || id;

  /* ---------------- resident fixtures ---------------- */
  // exact SnapMon monsters, made by the game's own generator (src/village-lab/adapter.js); chosen for different
  // silhouettes (wide bus/skateboard, tall scissors/bottle), sizes, rarities and variants. home = starts indoors.
  VL.FIXTURES = [
    { obj: 'teddy', rarity: 'legendary', variant: 'shiny', seed: 9101, home: 'cottage' },
    { obj: 'rubber_duck', rarity: 'uncommon', variant: null, seed: 9102, home: 'workshop' },
    { obj: 'mug', rarity: 'common', variant: null, seed: 9103, home: 'kitchen' },
    { obj: 'scissors', rarity: 'rare', variant: 'spectral', seed: 9104 },
    { obj: 'bus', rarity: 'rare', variant: 'mutated', seed: 9105 },
    { obj: 'skateboard', rarity: 'uncommon', variant: null, seed: 9106 },
    { obj: 'giraffe', rarity: 'common', variant: null, seed: 9107 },
    { obj: 'i_dalmatian', rarity: 'epic', variant: null, seed: 9108 },
    { obj: 'bottle', rarity: 'uncommon', variant: null, seed: 9109 },
    { obj: 'cat', rarity: 'epic', variant: null, seed: 9110 },
  ];
  // foot anchor of a sprite from its 40x40 grid (exact): horizontal centre of the silhouette and the bottom edge of
  // its lowest row, in cells, offset by the variant margin (pad) when the image carries one
  VL.anchorFromGrid = function (px, gw, gh, pad) {
    let x0 = gw, x1 = -1, y0 = gh, y1 = -1;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (px[y * gw + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return { footX: gw / 2 + pad, footY: gh + pad, w: 0, h: 0, top: pad };
    return { footX: (x0 + x1 + 1) / 2 + pad, footY: y1 + 1 + pad, w: x1 - x0 + 1, h: y1 - y0 + 1, top: y0 + pad, left: x0 + pad };
  };

  /* ---------------- navigation grids ---------------- */
  const CELL = 0.5; // nav cell size in tiles
  function makeGrid(sceneId) {
    const isExt = sceneId === 'exterior', I = isExt ? null : INTERIORS[sceneId];
    const W = isExt ? MAP.w : I.w, H = isExt ? MAP.h : I.h, gw = Math.round(W / CELL), gh = Math.round(H / CELL);
    const block = new Uint8Array(gw * gh), M = 0.28; // agent radius margin
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const x = (i + 0.5) * CELL, y = (j + 0.5) * CELL; let b = false;
      if (isExt) {
        b = x < 0.9 || x > W - 0.9 || y < 0.8 || y > H - 0.6;
        if (!b) b = inPond(x, y, M) || BUILDINGS.some(o => x > o.x - M && x < o.x + o.w + M && y > o.y - M && y < o.y + o.h + M);
        if (!b) b = PROPS.some(p => !p.water && (p.r ? Math.hypot(p.x - x, p.y - y) < p.r + M : Math.abs(p.x - x) < p.w / 2 + M && Math.abs(p.y - y) < p.h / 2 + M));
        if (!b) b = TREES.some(t => Math.hypot(t.x - x, t.y - y) < 0.42 * t.s + M);
        if (!b) b = FENCE.some(f => segDist(x, y, f.a[0], f.a[1], f.b[0], f.b[1]) < 0.12 + M);
      } else {
        b = x < 0.35 || x > W - 0.35 || y < 0.75 || y > H - 0.3;
        if (!b) b = I.items.some(o => !o.walk && x > o.x - M && x < o.x + o.w + M && y > o.y - M && y < o.y + o.h + M);
        if (b && Math.abs(x - I.door.x) < 0.6 && y > H - 0.9) b = false; // the doorway itself
      }
      block[j * gw + i] = b ? 1 : 0;
    }
    return { id: sceneId, gw, gh, W, H, block };
  }
  const cellOf = (g, x, y) => [Math.max(0, Math.min(g.gw - 1, Math.floor(x / CELL))), Math.max(0, Math.min(g.gh - 1, Math.floor(y / CELL)))];
  const freeCell = (g, i, j) => i >= 0 && j >= 0 && i < g.gw && j < g.gh && !g.block[j * g.gw + i];
  function walkable(g, x, y) { const [i, j] = cellOf(g, x, y); return freeCell(g, i, j); }
  // nearest free cell centre (spiral search)
  function nearestFree(g, x, y) {
    const [ci, cj] = cellOf(g, x, y);
    for (let r = 0; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      if (freeCell(g, ci + di, cj + dj)) return { x: (ci + di + 0.5) * CELL, y: (cj + dj + 0.5) * CELL };
    }
    return { x, y };
  }
  // A* (8 directions, no corner cutting), then line-of-sight smoothing
  function findPath(g, sx, sy, tx, ty) {
    const s = cellOf(g, sx, sy), t = cellOf(g, tx, ty), N = g.gw * g.gh;
    if (!freeCell(g, t[0], t[1])) return null;
    const si = s[1] * g.gw + s[0], ti = t[1] * g.gw + t[0];
    const gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const open = [si]; gs[si] = 0;
    const h = i => { const dx = Math.abs(i % g.gw - t[0]), dy = Math.abs(((i / g.gw) | 0) - t[1]); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
    const f = new Float32Array(N).fill(Infinity); f[si] = h(si);
    let guard = 0;
    while (open.length && guard++ < 20000) {
      let bi = 0; for (let k = 1; k < open.length; k++) if (f[open[k]] < f[open[bi]]) bi = k;
      const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (cur === ti) break;
      if (closed[cur]) continue; closed[cur] = 1;
      const ci = cur % g.gw, cj = (cur / g.gw) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj; if (!freeCell(g, ni, nj)) continue;
        if (di && dj && (!freeCell(g, ci + di, cj) || !freeCell(g, ci, cj + dj))) continue;
        const n = nj * g.gw + ni, ng = gs[cur] + (di && dj ? 1.414 : 1);
        if (ng < gs[n]) { gs[n] = ng; from[n] = cur; f[n] = ng + h(n); if (!closed[n]) open.push(n); }
      }
    }
    if (from[ti] < 0 && ti !== si) return null;
    const cells = []; for (let c = ti; c >= 0; c = c === si ? -1 : from[c]) cells.unshift(c);
    const pts = cells.map(c => ({ x: (c % g.gw + 0.5) * CELL, y: (((c / g.gw) | 0) + 0.5) * CELL }));
    pts[pts.length - 1] = { x: tx, y: ty };
    // smoothing: keep a point only when the straight line from the last kept point to the next one is blocked
    const out = [{ x: sx, y: sy }]; let k = 0;
    while (k < pts.length - 1) { let far = k + 1; for (let m = pts.length - 1; m > k + 1; m--) if (clearLine(g, out[out.length - 1], pts[m])) { far = m; break; } out.push(pts[far]); k = far; }
    if (out.length === 1) out.push({ x: tx, y: ty });
    return out.slice(1);
  }
  function clearLine(g, a, b) {
    const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / (CELL * 0.35));
    for (let i = 1; i <= n; i++) { const t = i / n; if (!walkable(g, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false; }
    return true;
  }
  VL.makeGrid = makeGrid; VL.findPath = findPath; VL.walkable = walkable; VL.nearestFree = nearestFree; VL.NAV_CELL = CELL;

  /* ---------------- resident simulation ---------------- */
  const STEP = 1 / 30;
  const EMOTES = ['note', 'heart', 'dots', 'spark', 'zzz', 'excl'];
  VL.EMOTES = EMOTES;
  // opts: { seed, count (10 / 25 / 50: residents beyond 10 reuse the fixtures, outdoors only) }
  function Sim(opts = {}) {
    const seed = opts.seed >>> 0 || 20261130, count = Math.max(1, Math.min(50, opts.count || VL.FIXTURES.length));
    this.seed = seed; this.t = 0; this.steps = 0; this.acc = 0;
    this.grids = {}; for (const s of VL.SCENES) this.grids[s] = makeGrid(s);
    this.agents = [];
    const R = rng(seed);
    const taken = [];
    for (let i = 0; i < count; i++) {
      const fi = i % VL.FIXTURES.length, F = VL.FIXTURES[fi], home = i < VL.FIXTURES.length ? F.home || null : null;
      const scene = home || 'exterior', g = this.grids[scene];
      let p = null;
      for (let tries = 0; tries < 400 && !p; tries++) {
        const x = R.range(1, g.W - 1), y = scene === 'exterior' ? R.range(12, g.H - 2) : R.range(1.5, g.H - 1);
        if (walkable(g, x, y) && taken.every(q => q.scene !== scene || Math.hypot(q.x - x, q.y - y) > 1.3)) p = { x, y };
      }
      if (!p) p = nearestFree(g, g.W / 2, g.H / 2);
      taken.push({ scene, x: p.x, y: p.y });
      this.agents.push({ id: 'r' + i, fi, scene, x: p.x, y: p.y, vx: 0, vy: 0, path: null, state: 'idle', timer: R.range(0.3, 2.5), point: null,
        speed: 1.05 + R.range(0, 0.4), rng: rng(seed + 977 * (i + 1)), emote: null, hop: 0, walk: 0, waited: 0, visitUntil: 0, cool: R.range(6, 20), enters: 0, exits: 0, lastScene: scene });
    }
  }
  Sim.STEP = STEP;
  // residents in a scene who are staying (one already walking out does not count): a building never empties
  Sim.prototype.occupants = function (scene) { let n = 0; for (const a of this.agents) if (a.scene === scene && !(a.target && a.target.leave)) n++; return n; };
  // advance by real elapsed time (clamped: after a pause the village continues, it never fast-forwards)
  Sim.prototype.advance = function (dt) {
    this.acc += Math.max(0, Math.min(dt, 0.25));
    let n = 0; while (this.acc >= STEP && n < 10) { this.step(); this.acc -= STEP; n++; }
    if (n >= 10) this.acc = 0;
    return n;
  };
  Sim.prototype.step = function () {
    this.t += STEP; this.steps++;
    for (const a of this.agents) this.stepAgent(a);
  };
  Sim.prototype.goTo = function (a, x, y) {
    const g = this.grids[a.scene];
    const path = findPath(g, a.x, a.y, x, y);
    if (!path || !path.length) return false;
    a.path = path; a.state = 'walk'; a.waited = 0; return true;
  };
  Sim.prototype.decide = function (a) {
    const R = a.rng, ext = a.scene === 'exterior', g = this.grids[a.scene];
    a.point = null; a.target = null;
    if (ext && a.cool <= 0 && R() < 0.22) {
      // visit the building with the fewest residents (never more than 3 inside)
      const b = BUILDINGS.slice().sort((p, q) => this.occupants(p.id) - this.occupants(q.id))[0];
      if (this.occupants(b.id) < 3 && this.goTo(a, b.entrance.x, b.entrance.y)) { a.target = { enter: b.id }; return; }
    }
    if (!ext && this.t > a.visitUntil && this.occupants(a.scene) > 1 && R() < 0.45) {
      const I = INTERIORS[a.scene];
      if (this.goTo(a, I.inside.x, I.inside.y)) { a.target = { leave: a.scene }; return; }
    }
    const pts = ext ? EXT_POINTS : INTERIORS[a.scene].points;
    if (R() < 0.38) {
      const free = pts.filter(p => !this.agents.some(o => o !== a && o.scene === a.scene && o.point === p));
      if (free.length) { const p = R.pick(free); if (this.goTo(a, p.x, p.y)) { a.point = p; return; } }
    }
    for (let tries = 0; tries < 12; tries++) {
      const rad = ext ? 6 : 4, x = a.x + R.range(-rad, rad), y = a.y + R.range(-rad, rad);
      if (x < 0.5 || y < 0.5 || x > g.W - 0.5 || y > g.H - 0.5 || !walkable(g, x, y)) continue;
      if (this.agents.some(o => o !== a && o.scene === a.scene && Math.hypot(o.x - x, o.y - y) < 1.1)) continue;
      if (this.goTo(a, x, y)) return;
    }
    a.state = 'idle'; a.timer = R.range(0.8, 2);
  };
  Sim.prototype.stepAgent = function (a) {
    const dt = STEP, R = a.rng;
    if (a.emote) { a.emote.t -= dt; if (a.emote.t <= 0) a.emote = null; }
    if (a.hop > 0) a.hop = Math.max(0, a.hop - dt);
    if (a.cool > 0) a.cool -= dt;
    if (a.state === 'idle' || a.state === 'act') {
      a.vx = a.vy = 0; a.timer -= dt;
      if (a.timer <= 0) { a.state = 'idle'; this.decide(a); if (a.state === 'idle' && a.timer <= 0) a.timer = R.range(1, 3); }
      return;
    }
    if (a.state === 'wait') { a.timer -= dt; a.vx = a.vy = 0; if (a.timer <= 0) a.state = 'walk'; return; }
    // walking
    const n = a.path && a.path[0];
    if (!n) { this.arrive(a); return; }
    const dx = n.x - a.x, dy = n.y - a.y, d = Math.hypot(dx, dy), v = a.speed * dt;
    // personal space: someone right ahead in this scene → wait a moment (then go around via a new target)
    const ux = d ? dx / d : 0, uy = d ? dy / d : 0;
    for (const o of this.agents) {
      if (o === a || o.scene !== a.scene) continue;
      const ox = o.x - a.x, oy = o.y - a.y, od = Math.hypot(ox, oy);
      if (od < 0.75 && ox * ux + oy * uy > 0.15 * od && (o.state !== 'walk' || a.id > o.id)) {
        a.waited += 0.35;
        if (a.waited > 2.4) { a.path = null; a.state = 'idle'; a.timer = R.range(0.2, 0.8); a.target = null; a.point = null; return; }
        a.state = 'wait'; a.timer = 0.35; a.vx = a.vy = 0; return;
      }
    }
    if (d <= v) { a.x = n.x; a.y = n.y; a.path.shift(); }
    else { a.x += ux * v; a.y += uy * v; }
    a.vx = ux * a.speed; a.vy = uy * a.speed; a.walk += v;
    if (!a.path.length) this.arrive(a);
  };
  Sim.prototype.arrive = function (a) {
    const R = a.rng; a.path = null; a.vx = a.vy = 0;
    if (a.target && a.target.enter) {
      const I = INTERIORS[a.target.enter];
      a.lastScene = a.scene; a.scene = a.target.enter; a.x = I.inside.x; a.y = I.inside.y; a.enters++;
      a.visitUntil = this.t + R.range(12, 24); a.target = null;
      a.state = 'idle'; a.timer = 0.4; return; // then wanders inside
    }
    if (a.target && a.target.leave) {
      const b = BUILDINGS.find(o => o.id === a.target.leave);
      a.lastScene = a.scene; a.scene = 'exterior'; a.x = b.entrance.x; a.y = b.entrance.y; a.exits++;
      a.cool = R.range(15, 30); a.target = null; a.state = 'idle'; a.timer = 0.4; return;
    }
    if (a.point) { a.state = 'act'; a.timer = R.range(1.8, 3.2); a.emote = { type: a.point.emote, t: 2.2 }; return; }
    a.state = 'idle'; a.timer = R.range(1, 3.5);
  };
  // a tap on a resident: a little hop and an emote (purely visual; no game effect)
  Sim.prototype.poke = function (id) {
    const a = this.agents.find(o => o.id === id); if (!a) return null;
    a.hop = 0.45; a.emote = { type: a.rng.pick(['heart', 'note', 'excl', 'spark']), t: 1.8 };
    if (a.state === 'walk') { a.state = 'wait'; a.timer = 0.6; }
    return a;
  };
  // snapshot for tests/diagnostics (no references to live objects)
  Sim.prototype.snapshot = function () { return this.agents.map(a => ({ id: a.id, fi: a.fi, scene: a.scene, x: +a.x.toFixed(4), y: +a.y.toFixed(4), state: a.state })); };
  VL.Sim = Sim;

  if (typeof module !== 'undefined' && module.exports) module.exports = VL;
})(typeof window !== 'undefined' ? window : globalThis);
