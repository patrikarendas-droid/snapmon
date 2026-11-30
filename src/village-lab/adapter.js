/* SnapMon VILLAGE LABORATORY (EXPERIMENTAL, developer-only) — read-only adapter to the game.
   The ONLY place the lab touches game code, and only through pure, read-only functions:
     createMonster(fakeS, …)  – the game's own generator, called with a throw-away { level } object and a seeded RNG;
                                it does not record sightings, roll encounters, award anything or touch the real save
     OBJECTS, RARITY, variantLabel, familyOf, FAMILIES – names for the read-only resident card
     renderSprite, buildGrid, mulberry, VFX_PAD, hasVfx – exact sprite pixels (incl. the variant glow) and anchors
   Everything returned is a copy; the lab never holds a reference to the real save (window.__snapmon.S is not read).
   Sprites are cached here (per DNA + scale), not in the game's spriteURL cache. */
(function () {
  'use strict';
  const VL = window.VL = window.VL || {};
  const deepCopy = o => JSON.parse(JSON.stringify(o));
  let fixtures = null;
  const spriteCache = new Map();

  // the exact SnapMon monsters of VL.FIXTURES (same DNA in A, B and C)
  VL.fixtureMonsters = function () {
    if (fixtures) return fixtures;
    fixtures = VL.FIXTURES.map((F, i) => {
      const o = OBJECTS[F.obj];
      if (!o) throw new Error('fixture object missing: ' + F.obj);
      const m = createMonster({ level: 8 }, { obj: F.obj, rarity: F.rarity, variant: F.variant, word: o.name, rng: mulberry(F.seed) });
      let family = '';
      try { const f = familyOf(m); family = (FAMILIES[f] && FAMILIES[f].name) || f; } catch (e) {}
      return Object.freeze({
        index: i, obj: F.obj, objName: o.name, name: m.name, rarity: m.rarity, rarityName: (RARITY[m.rarity] || {}).name || m.rarity,
        rarityColor: (RARITY[m.rarity] || {}).color || '#ccc', variant: m.variant || null, variantName: variantLabel(m.variant) || 'Normal',
        family, dna: Object.freeze(deepCopy(m.dna)),
      });
    });
    return fixtures;
  };

  // a rendered sprite of fixture i: canvas (scale px per cell), its size in cells and the exact foot anchor in cells
  VL.fixtureSprite = function (i, scale = 4) {
    const key = i + ':' + scale;
    if (spriteCache.has(key)) return spriteCache.get(key);
    const f = VL.fixtureMonsters()[i], dna = deepCopy(f.dna);
    const canvas = renderSprite(document.createElement('canvas'), dna, scale, { fx: true });
    const pad = hasVfx(dna) ? VFX_PAD : 0, grid = buildGrid(dna);
    const a = VL.anchorFromGrid(grid.px, grid.w, grid.h, pad);
    const s = { canvas, scale, cellsW: canvas.width / scale, cellsH: canvas.height / scale, pad, footX: a.footX, footY: a.footY, bodyW: a.w, bodyH: a.h, top: a.top, left: a.left };
    spriteCache.set(key, s);
    return s;
  };
  VL.releaseSprites = function () { spriteCache.clear(); };
  VL.spriteCacheSize = () => spriteCache.size;
})();
