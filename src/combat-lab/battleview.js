/* SnapMon COMBAT LABORATORY — Battle View renderer (Phase 4E-1V, EXPERIMENTAL, developer-only, DRAFT visuals).
   A second presentation of the SAME lab session (host.js): it draws a compact portrait battlefield with sprites, bars,
   status icons, persistent status overlays and short event-driven animations. It only reads what host.js gives it
   (engine view snapshots, the per-beat display state and the recorded events of the beat) — it never calls the
   engine, never decides anything and never touches an engine random stream (particle jitter uses a local hash).
   Lightweight on purpose: DOM + CSS + the Web Animations API, transform/opacity only, no blur filters, a bounded pool
   of transient elements, everything cancelled on Skip / Back / restart / teardown / backgrounding.
   Asset seam: actors are drawn from generic descriptors (visual-model.js §1). The catalogue provider below renders a
   real SnapMon appearance with the game's own makeDNA/renderSprite into a lab-local canvas (no game cache, no curated
   data or sprite change); a placeholder provider covers anything else. Pixelated sampling is per asset. */
(function () {
  'use strict';
  const VM = () => window.CombatLabVisualModel;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const CSS = `
  .cbv-field{position:relative;border-radius:14px;overflow:hidden;border:1px solid #2e2648;background:linear-gradient(#1d2347 0%,#2b2f5e 38%,#3a3157 52%,#2a2440 53%,#1c1a2e 100%);padding:8px 6px 10px;touch-action:pan-y}
  .cbv-field::before{content:'';position:absolute;left:-10%;right:-10%;top:47%;height:22%;background:radial-gradient(ellipse at 50% 50%,rgba(124,245,211,.10),transparent 70%);pointer-events:none}
  .cbv-note{position:relative;font-size:10.5px;color:#b9b0dd;text-align:center;margin:0 0 4px}
  .cbv-zone{position:relative;display:grid;gap:4px 6px;justify-items:center;align-items:end}
  .cbv-zone.cbv-B{margin-bottom:14px}
  .cbv-a{position:relative;display:flex;flex-direction:column;align-items:center;width:100%;min-width:0;min-height:56px;border:0;border-radius:12px;background:transparent;padding:2px 2px 3px;cursor:pointer;color:inherit;font:inherit}
  .cbv-a.cbv-act{background:rgba(255,207,90,.12);box-shadow:0 0 0 2px #ffcf5a}
  .cbv-a.cbv-playing{background:rgba(255,207,90,.16);box-shadow:0 0 0 2px #ffcf5a}
  .cbv-a.cbv-tgt{background:rgba(124,245,211,.14);box-shadow:0 0 0 2px #7cf5d3}
  /* V03: the selected target = cyan outline + crosshair (outline, so it can coexist with the gold acting box-shadow) */
  .cbv-a{touch-action:manipulation}
  .cbv-a.cbv-sel{outline:2px solid #4fe3ff;outline-offset:1px;background:rgba(79,227,255,.12)}
  .cbv-a.cbv-sel .cbv-spr::after{content:'⌖';position:absolute;right:-6px;top:-8px;font-size:20px;line-height:1;color:#4fe3ff;text-shadow:0 0 3px #000,0 0 2px #000;pointer-events:none}
  .cbv-spr{position:relative;display:flex;align-items:flex-end;justify-content:center}
  .cbv-img{display:block;width:100%;height:100%;object-fit:contain;transform-origin:50% 95%}
  .cbv-px{image-rendering:pixelated;image-rendering:crisp-edges}
  .cbv-bob{animation:cbvBob 2.6s ease-in-out infinite}
  @keyframes cbvBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
  .cbv-a.cbv-dead .cbv-spr{opacity:.28;transform:translateY(5px) scale(.94);transition:opacity .45s,transform .45s}
  .cbv-a.cbv-dead .cbv-img{animation:none}
  .cbv-a.cbv-dead{cursor:default}
  .cbv-shadow{position:absolute;left:18%;right:18%;bottom:-2px;height:7px;border-radius:50%;background:rgba(0,0,0,.35)}
  .cbv-lbl{width:100%;min-width:0;text-align:center;line-height:1.1;margin-top:2px}
  .cbv-nm{display:block;font-size:11.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .cbv-sub{display:block;font-size:9.5px;color:#a99fd2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .cbv-bar{display:block;position:relative;height:6px;border-radius:3px;background:#2b2442;margin:2px 4px 0;overflow:hidden}
  .cbv-bar i{position:absolute;left:0;top:0;bottom:0;background:#56d17b;transition:width .25s}
  .cbv-bar i.cbv-lo{background:#ffb347} .cbv-bar i.cbv-crit{background:#ff5d73}
  .cbv-bar s{position:absolute;right:0;top:0;bottom:0;background:rgba(124,200,255,.9)}
  .cbv-num{font-size:10px;color:#dcd6f5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .cbv-icons{display:flex;flex-wrap:wrap;justify-content:center;gap:2px;margin-top:2px;min-height:0}
  .cbv-ic{font-size:10px;line-height:14px;border-radius:5px;padding:0 3px;background:#2b2442;white-space:nowrap}
  .cbv-ic.cbv-bad{background:#4a1f2c;color:#ffd5dc} .cbv-ic.cbv-good{background:#1d3e33;color:#d2fbec}
  .cbv-dense .cbv-nm{font-size:10px} .cbv-dense .cbv-sub{display:none} .cbv-dense .cbv-num{font-size:9px} .cbv-dense .cbv-ic{font-size:9px;line-height:12px;padding:0 2px}
  .cbv-fx{position:absolute;inset:0;pointer-events:none;overflow:hidden}
  .cbv-ov{position:absolute;pointer-events:none}
  .cbv-head{position:absolute;left:0;right:0;top:-6px;display:flex;justify-content:center;gap:2px;pointer-events:none;z-index:3}
  .cbv-head span{font-size:11px;line-height:15px;min-width:15px;text-align:center;border-radius:8px;background:rgba(11,10,20,.78);border:1px solid var(--c,#fff);color:var(--c,#fff)}
  .cbv-ov-fumes{inset:14% 4% 18%;background:radial-gradient(circle at 28% 62%,rgba(125,255,90,.34),transparent 34%),radial-gradient(circle at 70% 36%,rgba(125,255,90,.26),transparent 32%),radial-gradient(circle at 52% 80%,rgba(90,220,70,.22),transparent 36%);animation:cbvDrift 3.2s ease-in-out infinite alternate}
  .cbv-ov-flames{left:8%;right:8%;bottom:-2%;height:38%;background:radial-gradient(ellipse at 25% 100%,rgba(255,150,40,.62),transparent 58%),radial-gradient(ellipse at 62% 100%,rgba(255,85,30,.5),transparent 55%),radial-gradient(ellipse at 85% 100%,rgba(255,200,80,.4),transparent 45%);transform-origin:50% 100%;animation:cbvFlicker .55s steps(2) infinite alternate}
  .cbv-ov-arcs{inset:6%;background:repeating-linear-gradient(118deg,transparent 0 10px,rgba(255,236,110,.6) 10px 11px,transparent 11px 24px);animation:cbvArc .9s steps(3) infinite;opacity:.55}
  .cbv-ov-ice{inset:6% 8% 2%;border-radius:14px;background:linear-gradient(160deg,rgba(225,247,255,.36),rgba(140,200,255,.14));box-shadow:inset 0 0 0 2px rgba(225,247,255,.7),0 0 6px rgba(160,220,255,.4)}
  .cbv-ov-haze{left:0;right:0;bottom:0;height:44%;background:linear-gradient(to top,rgba(143,200,255,.32),transparent);animation:cbvPulse 2.4s ease-in-out infinite}
  .cbv-ov-glow{left:6%;right:6%;bottom:-4%;height:30%;border-radius:50%;background:radial-gradient(ellipse,rgba(109,255,168,.45),transparent 70%);animation:cbvPulse 1.8s ease-in-out infinite}
  .cbv-ov-aura{left:10%;right:10%;bottom:calc(-3% + var(--i,0) * 5%);height:16%;border-radius:50%;border:2px solid var(--c);opacity:.55;animation:cbvPulse 2.2s ease-in-out infinite}
  .cbv-ov-wisp{left:14%;right:14%;bottom:calc(-2% + var(--i,0) * 5%);height:14%;border-radius:50%;background:radial-gradient(ellipse,var(--c),transparent 70%);opacity:.45;animation:cbvPulse 3s ease-in-out infinite}
  .cbv-ov-target{left:4%;right:4%;bottom:-6%;height:22%;border-radius:50%;border:2px dashed rgba(255,107,125,.85);animation:cbvSpin 6s linear infinite}
  .cbv-ov-hex{inset:-4% -2%;border-radius:42%;border:2px solid rgba(124,245,255,.72);box-shadow:inset 0 0 10px rgba(124,245,255,.18)}
  .cbv-ov-mirror{inset:-2%;border-radius:46%;border:2px dotted rgba(214,184,255,.8)}
  .cbv-ov-shield{inset:-6% -4% -2%;border-radius:50%;border:2px solid rgba(143,208,255,.8);background:radial-gradient(ellipse,transparent 58%,rgba(143,208,255,.2));z-index:2}
  @keyframes cbvDrift{0%{transform:translateY(2px);opacity:.75}100%{transform:translateY(-4px);opacity:1}}
  @keyframes cbvFlicker{0%{opacity:.6;transform:scaleY(1)}100%{opacity:.95;transform:scaleY(1.14)}}
  @keyframes cbvArc{0%{opacity:.25;background-position:0 0}50%{opacity:.7;background-position:6px 0}100%{opacity:.35;background-position:-4px 0}}
  @keyframes cbvPulse{0%,100%{opacity:.4}50%{opacity:.8}}
  @keyframes cbvSpin{to{transform:rotate(360deg)}}
  .cbv-t{position:absolute;left:0;top:0;will-change:transform,opacity;pointer-events:none}
  .cbv-t-num{font:800 14px/1 var(--font-body,system-ui);text-shadow:0 1px 0 #000,0 0 3px #000;white-space:nowrap}
  .cbv-t-num.cbv-crit{font-size:18px}
  .cbv-t-dot{width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:var(--c);box-shadow:0 0 8px var(--c)}
  .cbv-t-band{height:8px;margin-top:-4px;border-radius:4px;background:linear-gradient(90deg,transparent,var(--c),transparent);opacity:.8}
  .cbv-t-ring{width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;border:3px solid var(--c)}
  .cbv-t-ring.cbv-flame{border:0;background:radial-gradient(circle,rgba(255,200,90,.9),rgba(255,90,30,.5) 45%,transparent 70%)}
  .cbv-t-ring.cbv-splash{border:0;background:radial-gradient(circle,rgba(150,255,110,.8),rgba(70,200,50,.35) 50%,transparent 72%)}
  .cbv-t-ring.cbv-frost{border:2px solid #e6f8ff;background:radial-gradient(circle,rgba(230,248,255,.55),transparent 70%)}
  .cbv-t-ring.cbv-spark{border:2px dashed #ffe55c}
  .cbv-t-ring.cbv-shatter{border:3px dashed #8fd0ff}
  .cbv-t-ring.cbv-leaf{border:0;background:radial-gradient(circle,rgba(124,245,160,.7),transparent 70%)}
  .cbv-t-ring.cbv-blast{border:0;width:56px;height:56px;margin:-28px 0 0 -28px;background:radial-gradient(circle,#fff6c8,var(--c) 40%,transparent 72%)}
  .cbv-t-ring.cbv-hit{border:0;background:radial-gradient(circle,var(--c),transparent 65%)}
  .cbv-t-ring.cbv-motes,.cbv-t-ring.cbv-sink{border:2px dotted var(--c)}
  .cbv-t-ring.cbv-rise{border:2px solid var(--c);border-radius:40% 40% 50% 50%}
  .cbv-t-p{width:5px;height:5px;margin:-2px 0 0 -2px;border-radius:50%;background:var(--c)}
  .cbv-t-icon{font-size:16px;text-shadow:0 0 4px #000}
  @media (max-height: 700px){.cbv-dense .cbv-nm,.cbv-dense .cbv-num{display:none}}
  @media (prefers-reduced-motion: reduce){.cbv-field *{animation:none!important;transition:none!important}}
  `;

  /* ---------------- actor appearance providers (the asset seam) ---------------- */
  const spriteCache = new Map(); // lab-local (not the game's sprite cache)
  function catalogueDescriptor(c) {
    try {
      if (typeof OBJECTS === 'undefined' || !OBJECTS[c.obj] || typeof makeDNA !== 'function' || typeof renderSprite !== 'function') throw new Error('catalogue renderer unavailable');
      const key = c.obj + '|' + c.rarity;
      let hit = spriteCache.get(key);
      if (!hit) {
        const seed = VM().hash('lab-costume|' + key); // fixed per appearance: same costume, same look
        const dna = makeDNA({ obj: c.obj, cat: OBJECTS[c.obj].cat, rarity: c.rarity, seed });
        const cv = renderSprite(document.createElement('canvas'), dna, 4, { fx: true });
        hit = { src: cv.toDataURL(), aspect: cv.width / cv.height };
        spriteCache.set(key, hit);
      }
      const name = (typeof curatedMonsterName === 'function' && curatedMonsterName(c.obj, c.rarity)) || OBJECTS[c.obj].name;
      const rar = typeof RARITY !== 'undefined' && RARITY[c.rarity];
      return { source: 'snapmon-catalogue', render: 'pixel-sprite', src: hit.src, aspect: hit.aspect, anchor: { x: 0.5, y: 0.95 }, scale: c.scale, facing: c.facing, pixelated: true,
        label: c.label, sub: name + (rar ? ' · ' + rar.name : ''), rarityColor: rar ? rar.color : null };
    } catch (e) { return Object.assign(VM().placeholder({ label: c.label, scale: c.scale }), { sub: 'placeholder (' + e.message + ')' }); }
  }
  const PROVIDERS = { 'snapmon-catalogue': catalogueDescriptor, placeholder: c => VM().placeholder(c) };
  function describe(costume) { return (PROVIDERS[costume.source] || PROVIDERS.placeholder)(costume); }

  /* ---------------- instance ---------------- */
  function mount(container, opts) {
    if (!document.getElementById('cbv-style')) { const st = document.createElement('style'); st.id = 'cbv-style'; st.textContent = CSS; document.head.appendChild(st); }
    const costumes = opts.costumes, actors = opts.view.actors, desc = {}, nodes = {};
    for (const a of actors) desc[a.id] = describe(costumes[a.id] || { source: 'placeholder', label: a.name, scale: 1 });
    const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const side = s => actors.filter(a => a.side === s);
    const cols = (n, s) => n <= 1 ? 1 : n <= 3 ? n : s === 'B' ? Math.min(5, n) : Math.min(4, n);
    const dense = s => side(s).length > 6;
    container.innerHTML = `<div class="cbv-field" id="cbvField"><p class="cbv-note">Synthetic test combatants wearing real SnapMon appearances — not PvE builds or final art</p>
      ${['B', 'A'].map(s => `<div class="cbv-zone cbv-${s}${dense(s) ? ' cbv-dense' : ''}" style="grid-template-columns:repeat(${cols(side(s).length, s)},minmax(0,1fr))">${side(s).map(a => actorHtml(a)).join('')}</div>`).join('')}
      <div class="cbv-fx" id="cbvFx"></div></div>`;
    const field = container.querySelector('#cbvField'), fxLayer = container.querySelector('#cbvFx');
    for (const a of actors) nodes[a.id] = { el: container.querySelector(`[data-id="${a.id}"]`), ov: {}, shieldOv: null, last: {} };
    for (const a of actors) { const n = nodes[a.id]; n.spr = n.el.querySelector('.cbv-spr'); n.img = n.el.querySelector('.cbv-img'); n.ovl = n.el.querySelector('.cbv-ovl'); n.head = n.el.querySelector('.cbv-head');
      n.bar = n.el.querySelector('.cbv-bar i'); n.sh = n.el.querySelector('.cbv-bar s'); n.num = n.el.querySelector('.cbv-num'); n.icons = n.el.querySelector('.cbv-icons'); }

    function actorHtml(a) {
      const d = desc[a.id], n = side(a.side).length, w = d.scale >= 1.5 ? 132 : n > 6 ? 46 : n > 3 ? 62 : 84, h = Math.round(w * Math.max(0.7, Math.min(1.25, 1 / (d.aspect || 1))));
      const delay = (VM().hash(a.id) % 2600) / 1000;
      return `<button class="cbv-a" data-c="card" data-id="${a.id}" aria-label="${esc(a.name)} (team ${a.side})"><span class="cbv-spr" style="width:${w}px;height:${h}px">
        <span class="cbv-shadow"></span><img class="cbv-img${d.pixelated ? ' cbv-px' : ''}${reduced ? '' : ' cbv-bob'}" alt="" src="${d.src}" style="animation-delay:-${delay}s" draggable="false"><span class="cbv-ovl"></span><span class="cbv-head"></span></span>
        <span class="cbv-lbl"><span class="cbv-nm" style="${d.rarityColor ? 'color:' + d.rarityColor : ''}">${esc(a.name)}</span><span class="cbv-sub">${esc(d.sub || '')}</span>
        <span class="cbv-bar"><i></i><s></s></span><span class="cbv-num"></span></span><span class="cbv-icons"></span></button>`;
    }

    /* ---------- state render (idempotent; called per beat and on every state change) ---------- */
    // s: { view, disp, fx (overlay state), cur (acting), pending, targets:Set, selected:[] }
    function render(s) {
      for (const a of s.view.actors) {
        const n = nodes[a.id]; if (!n) continue; const d = s.disp[a.id] || a;
        const pct = Math.max(0, Math.round(100 * d.hp / a.maxHp)), sh = Math.min(100, Math.round(100 * (d.shield || 0) / a.maxHp));
        n.bar.style.width = pct + '%'; n.bar.className = pct < 25 ? 'cbv-crit' : pct < 50 ? 'cbv-lo' : ''; n.sh.style.width = sh + '%';
        n.num.textContent = `${d.hp}/${a.maxHp}${d.shield ? ' 🛡' + d.shield : ''} ⚡${d.energy}`;
        const cls = { 'cbv-dead': !d.alive, 'cbv-act': s.pending === a.id, 'cbv-playing': s.cur === a.id, 'cbv-tgt': !!(s.targets && s.targets.has(a.id)), 'cbv-sel': !!(s.selected && s.selected.includes(a.id)) };
        for (const k in cls) n.el.classList.toggle(k, cls[k]);
        n.el.setAttribute('aria-label', `${a.name} (team ${a.side}) HP ${d.hp} of ${a.maxHp}${d.alive ? '' : ', defeated'}${cls['cbv-sel'] ? ', selected target' : ''}. Tap to target, double-tap or press I to inspect.`); n.el.setAttribute('aria-pressed', String(!!cls['cbv-sel']));
        // persistent overlays: from the overlay state (playback position), one per kind, bounded
        const entries = d.alive ? (s.fx[a.id] || {}) : {}, want = VM().overlaysOf(entries);
        for (const k of Object.keys(n.ov)) if (!want.includes(k)) { n.ov[k].remove(); delete n.ov[k]; }
        let feet = 0; const headKinds = [];
        for (const k of want) {
          const v = VM().statusVisual(k, true);
          if (v.zone === 'head') { headKinds.push(k); continue; }
          if (!n.ov[k]) { const el = document.createElement('span'); el.className = 'cbv-ov cbv-ov-' + v.overlay; el.dataset.kind = k; el.style.setProperty('--c', v.color); n.ovl.appendChild(el); n.ov[k] = el; }
          if (v.zone === 'feet') n.ov[k].style.setProperty('--i', feet++);
        }
        const headKey = headKinds.join();
        if (n.last.head !== headKey) { n.head.innerHTML = headKinds.map(k => { const v = VM().statusVisual(k, true); return `<span style="--c:${v.color}" data-kind="${k}">${v.icon}</span>`; }).join(''); n.last.head = headKey; }
        const wantShield = d.alive && d.shield > 0;
        if (wantShield && !n.shieldOv) { n.shieldOv = document.createElement('span'); n.shieldOv.className = 'cbv-ov cbv-ov-shield'; n.ovl.appendChild(n.shieldOv); }
        else if (!wantShield && n.shieldOv) { n.shieldOv.remove(); n.shieldOv = null; }
        // icons (accessible text backup; hold to read): from the snapshot effects of this playback position
        // an effect applied earlier in this playback segment is not in the snapshot yet: icon from the event state, no window
        const fxList = d.alive ? Object.keys(entries).map(iid => a.effects.find(e => e.iid === iid) || { iid, kind: entries[iid].kind, stacks: entries[iid].stacks, pending: true }) : [];
        const iconKey = fxList.map(e => e.iid + ':' + (e.stacks || '') + ':' + (e.charges || '') + (e.pending ? ':p' : '')).join('|') + (a.stunPending && d.alive ? '|stun' : '');
        if (n.last.icons !== iconKey) {
          n.icons.innerHTML = fxList.map(e => { const v = VM().statusVisual(e.kind, true); return `<span class="cbv-ic ${v.harmful ? 'cbv-bad' : 'cbv-good'}"${e.pending ? '' : ` data-tip="effect:${a.id}:${e.iid}"`}>${v.icon}${dense(a.side) ? '' : ' ' + esc(v.short)}${e.stacks ? '×' + e.stacks : ''}${e.charges != null && e.kind === 'barrier' ? '×' + e.charges : ''}</span>`; }).join('');
          n.last.icons = iconKey;
        }
      }
    }

    /* ---------- transient cues ---------- */
    // V01 (owner, 2026-12-09): every short-lived feedback shown over a sprite (numbers, labels, hit / status / tick / shield
    // / heal / crit / reaction / defeat bursts) has its OWN wall-clock life: a quick entrance, fully readable until 1,000 ms,
    // a smooth fade to 0 by 2,000 ms, then removal — independent of playback speed, later beats, turns or reactions. Movement
    // (lunge, projectile, AoE band, shake) and loose particles keep their short beat-scaled timing.
    const LIFE = VM().FEEDBACK_LIFE; // { enter, hold, fade } ms
    const live = new Set(), timers = new Set(), pool = []; let active = 0, evicted = 0, fidSeq = 0; const CAP = 64;
    const owned = []; // live transient elements in creation order (eviction at saturation)
    const slots = {}; // per actor: occupied stacking slots of semantic over-sprite feedback
    const center = id => { const n = nodes[id]; if (!n) return null; const f = field.getBoundingClientRect(), r = n.spr.getBoundingClientRect(); return { x: r.left - f.left + r.width / 2, y: r.top - f.top + r.height * 0.55, w: r.width, h: r.height, top: r.top - f.top }; };
    // saturation: motion and particles are skipped first; semantic feedback evicts the oldest motion/particle, then the
    // oldest burst, then (only if 64 readable cues are already on screen) the oldest number — counted in stats().evicted
    function take(cls, kind) {
      if (active >= CAP) {
        if (kind !== 'semantic') return null;
        const victim = owned.find(x => x._kind !== 'semantic') || owned.find(x => x._kind === 'semantic' && !x._slot) || owned[0];
        if (!victim) return null; evicted++; drop(victim);
      }
      active++; const el = pool.pop() || document.createElement('span'); el.className = 'cbv-t ' + cls; el.textContent = ''; el.style.cssText = '';
      el._kind = kind || 'motion'; el._fid = ++fidSeq; el._born = performance.now(); el._slot = null; el._anim = null; fxLayer.appendChild(el); owned.push(el); return el;
    }
    function give(el) { if (!el || !el.isConnected) return; active--; const i = owned.indexOf(el); if (i >= 0) owned.splice(i, 1);
      if (el._slot) { slots[el._slot.id].delete(el._slot.k); el._slot = null; } el.remove(); if (pool.length < CAP) pool.push(el); }
    function drop(el) { if (el._anim) el._anim.cancel(); else give(el); }
    function anim(el, frames, ms, done, opts) {
      if (!el || !el.animate) { give(el); return; }
      const a = el.animate(frames, Object.assign({ duration: Math.max(80, ms), easing: 'ease-out', fill: 'forwards' }, opts || {})); live.add(a); el._anim = a;
      a.onfinish = a.oncancel = () => { live.delete(a); if (done) done(); };
      return a;
    }
    const at = (p, x, y) => `translate(${x}px,${y}px)`;
    // the lifecycle keyframes: entrance (from → to), hold at full readability, fade to 0, removal at hold + fade
    function lifecycle(el, from, to, peak, settle) {
      const T = LIFE.hold + LIFE.fade, e = LIFE.enter / T, h = LIFE.hold / T;
      const frames = reduced ? [{ transform: to, opacity: settle, offset: 0 }, { transform: to, opacity: settle, offset: h }, { transform: to, opacity: 0, offset: 1 }]
        : [{ transform: from, opacity: 0.15, offset: 0 }, { transform: to, opacity: peak, offset: e }, { transform: to, opacity: settle, offset: Math.min(h, e * 2) }, { transform: to, opacity: settle, offset: h }, { transform: to, opacity: 0, offset: 1 }];
      return anim(el, frames, T, () => give(el), { easing: 'linear' });
    }
    // compact collision-aware slots above an actor: rows upward, then a second column left / right; modest jitter (local hash)
    function slotFor(id, el, seed) {
      const used = slots[id] || (slots[id] = new Set()); let k = 0; while (used.has(k) && k < 11) k++; used.add(k); el._slot = { id, k };
      const p = center(id), dense = p.w < 56, row = k % 4, col = Math.floor(k / 4), dx = col === 0 ? 0 : (col === 1 ? -1 : 1) * (dense ? 20 : 26);
      const j = (VM().hash(seed + '|' + k) % 9) - 4, fw = field.clientWidth;
      const x = Math.max(2, Math.min(fw - 44, p.x + dx + j - 12)), y = Math.max(2, p.top - 4 - row * (dense ? 13 : 16));
      return { x, y };
    }
    function run(c, W) {
      const dur = Math.max(120, W * 0.45);
      if (c.type === 'number') { if (!nodes[c.target]) return; const el = take('cbv-t-num' + (c.cls === 'crit' ? ' cbv-crit' : ''), 'semantic'); if (!el) return;
        el.textContent = c.text; el.style.color = VM().NUM[c.cls] || '#fff'; el.dataset.cue = c.cls || 'number'; el.dataset.actor = c.target;
        const q = slotFor(c.target, el, c.text + c.target + c.at);
        lifecycle(el, at(0, q.x, q.y + 8) + ' scale(.85)', at(0, q.x, q.y), 1, 1); return; }
      if (c.type === 'lunge' || c.type === 'cast') {
        const n = nodes[c.actor]; if (!n || reduced) { if (c.type === 'cast') burst({ actor: c.actor, kind: 'rise', color: c.color }, dur); return; }
        const up = n.el.closest('.cbv-A') ? -1 : 1;
        if (c.type === 'lunge') { const a = n.spr.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-4 * up}px)`, offset: 0.3 }, { transform: `translateY(${14 * up}px) scale(1.06)`, offset: 0.55 }, { transform: 'translateY(0)' }], { duration: dur * 1.3, easing: 'ease-in-out' }); live.add(a); a.onfinish = a.oncancel = () => live.delete(a);
          if (c.aoe) band(c, dur); }
        else { burst({ actor: c.actor, kind: 'rise', color: c.color }, dur); for (const t of (c.targets || []).slice(0, 6)) if (t !== c.actor) setT(() => burst({ actor: t, kind: 'rise', color: c.color }, dur), dur * 0.4); }
        return; }
      if (c.type === 'projectile') { const p = center(c.actor); if (!p) return; if (c.aoe && (c.targets || []).length > 4) { band(c, dur); return; }
        for (const t of (c.targets || []).slice(0, 6)) { const q = center(t); if (!q) continue; const el = take('cbv-t-dot', 'motion'); if (!el) return; el.style.setProperty('--c', c.color);
          anim(el, [{ transform: at(0, p.x, p.y), opacity: 1 }, { transform: at(0, q.x, q.y), opacity: 1 }], dur * 0.75, () => give(el)); } return; }
      if (c.type === 'shake' || c.type === 'dodge') { const n = nodes[c.actor]; if (!n || reduced) return; const k = c.type === 'dodge' ? 12 : c.strong ? 5 : 3;
        const a = n.img.animate(c.type === 'dodge' ? [{ transform: 'translateX(0)' }, { transform: `translateX(${k}px)` }, { transform: 'translateX(0)' }] : [{ transform: 'translateX(0)' }, { transform: `translateX(${-k}px)` }, { transform: `translateX(${k}px)` }, { transform: 'translateX(0)' }], { duration: Math.max(120, dur * 0.6) }); live.add(a); a.onfinish = a.oncancel = () => live.delete(a); return; }
      if (c.type === 'burst' || c.type === 'pulse' || c.type === 'critflash') { burst(c.type === 'critflash' ? { actor: c.actor, kind: 'blast', color: '#ffb347' } : c, dur); return; }
      if (c.type === 'spotlight' || c.type === 'react') { burst({ actor: c.actor, kind: 'rise', color: '#ffcf5a' }, dur); return; }
      if (c.type === 'defeat') { burst({ actor: c.actor, kind: 'hit', color: '#9aa2b8' }, dur * 1.2); return; }
    }
    function band(c, dur) { const p = center(c.actor), t0 = center((c.targets || [])[0]); if (!p || !t0) return; const el = take('cbv-t-band', 'motion'); if (!el) return;
      const f = field.getBoundingClientRect(); el.style.setProperty('--c', c.color); el.style.width = (f.width - 12) + 'px';
      anim(el, [{ transform: `translate(6px,${p.y}px) scaleX(.2)`, opacity: 0 }, { transform: `translate(6px,${(p.y + t0.y) / 2}px) scaleX(1)`, opacity: 1, offset: 0.4 }, { transform: `translate(6px,${t0.y}px) scaleX(1)`, opacity: 0 }], dur * 1.1, () => give(el)); }
    function burst(c, dur) {
      const p = center(c.actor); if (!p) return;
      if (c.type === 'pulse') { const n = nodes[c.actor], ov = n && n.ov[c.kind]; if (ov && ov.animate && !reduced) { const a = ov.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 1, transform: `scale(${c.kind === 'shock' ? 1.12 : 1.06})` }, { opacity: 0.6, transform: 'scale(1)' }], { duration: Math.max(140, dur * 0.8) }); live.add(a); a.onfinish = a.oncancel = () => live.delete(a); } }
      const kind = c.type === 'pulse' ? VM().statusVisual(c.kind, true).burst : c.kind;
      const el = take('cbv-t-ring cbv-' + kind, 'semantic'); if (el) { el.style.setProperty('--c', c.color || '#fff'); el.dataset.cue = kind; el.dataset.actor = c.actor;
        const s = c.strong ? 1.5 : 1, sz = Math.max(0.5, Math.min(1.6, p.w / 70));
        lifecycle(el, `${at(0, p.x, p.y)} scale(${0.3 * sz})`, `${at(0, p.x, p.y)} scale(${1.15 * s * sz})`, 0.95, 0.55); }
      const sz = Math.max(0.5, Math.min(1.6, p.w / 70));
      if (!reduced && (kind === 'flame' || kind === 'splash' || kind === 'spark' || kind === 'frost' || kind === 'leaf' || kind === 'blast' || kind === 'shatter')) for (let i = 0; i < 4; i++) {
        const q = take('cbv-t-p', 'particle'); if (!q) break; q.style.setProperty('--c', c.color || '#fff'); const h = VM().hash(c.actor + kind + i), ang = (h % 360) * Math.PI / 180, r = 14 + (h % 13);
        anim(q, [{ transform: at(0, p.x, p.y), opacity: 1 }, { transform: at(0, p.x + Math.cos(ang) * r * sz, p.y + Math.sin(ang) * r * sz - (kind === 'flame' || kind === 'leaf' ? 10 : 0)), opacity: 0 }], dur * 0.9, () => give(q));
      }
      if (c.label && c.type !== 'pulse') { const t = take('cbv-t-icon', 'semantic'); if (t) { t.textContent = c.label; t.dataset.cue = 'label'; t.dataset.actor = c.actor; const q = slotFor(c.actor, t, c.label + c.actor);
        lifecycle(t, at(0, q.x, q.y + 8), at(0, q.x, q.y), 1, 1); } }
    }
    function setT(fn, ms) { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); }
    // play one beat's cues inside its window (ms at the current speed); a zero window plays nothing (Skip / compressed)
    function play(cues, W) {
      if (!W || W < 60) return;
      for (const c of cues) { if (c.at <= 0) run(c, W); else setT(() => run(c, W), c.at * W); }
    }
    function cancel() { for (const id of timers) clearTimeout(id); timers.clear(); for (const a of [...live]) a.cancel(); live.clear(); for (const el of [...fxLayer.children]) give(el); owned.length = 0; for (const k in slots) slots[k].clear(); active = 0; }
    function destroy() { cancel(); container.innerHTML = ''; pool.length = 0; }
    // live semantic feedback (for tests / diagnostics): kind, actor, age (ms), computed opacity, slot; born (creation,
    // performance.now ms) and anim = its lifecycle animation's clock (startTime = the frame it started on, same time base;
    // currentTime; timing; play state) so a test can tell rendering latency before the first frame from the cue's life
    const animInfo = a => { if (!a) return null; const t = a.effect.getTiming(); return { start: a.startTime, t: a.currentTime, dur: t.duration, delay: t.delay, rate: a.playbackRate, state: a.playState }; };
    const feedback = () => owned.filter(x => x._kind === 'semantic').map(x => ({ fid: x._fid, cue: x.dataset.cue, actor: x.dataset.actor, age: Math.round(performance.now() - x._born), born: x._born, anim: animInfo(x._anim), opacity: +getComputedStyle(x).opacity, slot: x._slot ? x._slot.k : null, text: x.textContent, rect: x.getBoundingClientRect().toJSON() }));
    function stats() { return { actors: Object.keys(nodes).length, transient: fxLayer.children.length, timers: timers.size, animations: live.size, pool: pool.length, evicted, cap: CAP, life: LIFE, overlays: Object.fromEntries(Object.entries(nodes).map(([id, n]) => [id, Object.keys(n.ov).concat(n.last.head ? n.last.head.split(',').filter(Boolean) : []).concat(n.shieldOv ? ['shield'] : [])])), descriptors: Object.fromEntries(Object.entries(desc).map(([id, d]) => [id, { source: d.source, render: d.render, pixelated: d.pixelated, aspect: +(+d.aspect).toFixed(3), scale: d.scale, sub: d.sub }])) }; }
    return { render, play, cancel, destroy, stats, feedback, describe: id => desc[id] };
  }

  window.CombatLabBattleView = { mount, describe, PROVIDERS };
})();
