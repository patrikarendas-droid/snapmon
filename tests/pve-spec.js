// PvE specification and decision log (Phase 4.0b): verbatim sources unchanged; SPEC.md v1.1 = spec v1.0 plus ONLY the
// marked amendments (stripping them and the title gives v1.0 byte for byte); DECISIONS.md holds D-001…D-084 once each,
// with the owner's 25 answers verbatim; every amendment cites existing decisions; D-018 (Second Wind) is the changed rule.
// Usage: node tests/pve-spec.js
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const R = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const errors = [];
const ok = (c, msg) => { if (!c) { errors.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };

const SRC = JSON.parse(R('docs/pve/sources/SOURCES.json'));
for (const f of SRC.files) {
  const b = fs.readFileSync(path.join(ROOT, 'docs/pve/sources', f.file));
  ok(crypto.createHash('sha256').update(b).digest('hex') === f.sha256 && b.length === f.bytes, `source unchanged: ${f.file} (${f.sha256.slice(0, 12)}…)`);
}
const v10 = R('docs/pve/sources/SnapMon_Combat_Laboratory_Spec_v1.0.md');
ok(v10.includes(JSON.parse(R('content/pve/identity/manifest.json')).sha256), 'spec v1.0 §9 records the identity JSON SHA-256 that the manifest approves');

// SPEC.md v1.1: amendments are the only change
const spec = R('docs/pve/SPEC.md').split('\n'), BEGIN = '<!-- v1.1 amendment begin -->', END = '<!-- v1.1 amendment end -->';
const kept = []; let blocks = 0, bad = 0;
for (let i = 0; i < spec.length; i++) {
  if (spec[i] === BEGIN) { if (kept[kept.length - 1] !== '') bad++; kept.pop(); blocks++; while (i < spec.length && spec[i] !== END) i++; continue; }
  if (spec[i] === END) { bad++; continue; }
  kept.push(spec[i]);
}
ok(bad === 0 && blocks >= 25, `${blocks} well-formed amendment blocks`);
ok(spec[0] === '# SnapMon — PvE Combat Laboratory Specification v1.1', 'title says v1.1');
kept[0] = kept[0].replace('v1.1', 'v1.0');
ok(kept.join('\n') === v10, 'SPEC.md without its amendment blocks (and with the v1.0 title) equals spec v1.0 byte for byte');

// DECISIONS.md
const dec = R('docs/pve/DECISIONS.md'), resp = R('docs/pve/sources/SnapMon_Claude_Phase_4_0_Response_v1.2.txt');
const ids = [...dec.matchAll(/^### (D-\d{3}) · /mg)].map(m => m[1]);
const want = Array.from({ length: 84 }, (_, i) => 'D-' + String(i + 1).padStart(3, '0'));
ok(JSON.stringify(ids) === JSON.stringify(want), `decision log has ${want[0]}…${want[want.length - 1]} exactly once each, in order`);
const secC = resp.slice(resp.indexOf('C. ANSWERS TO ALL 25 QUESTIONS'), resp.indexOf('D. TECHNICAL / TEST REQUIREMENTS'));
const answers = secC.split('\n').map(l => l.trim().match(/^(\d+)\. (.*)$/)).filter(Boolean);
ok(answers.length === 25, 'Response v1.2 §C has 25 numbered answers');
ok(answers.every(([, n, text]) => dec.includes(`**Owner answer (verbatim, Response v1.2 §C.${n}):** ${text}`)), 'all 25 owner answers appear verbatim in their decision');
const cited = [...R('docs/pve/SPEC.md').matchAll(/D-(\d{3})/g)].map(m => 'D-' + m[1]);
ok(cited.length > 0 && cited.every(d => want.includes(d)), `every decision cited in SPEC.md exists (${new Set(cited).size} distinct cited)`);
ok(want.every(d => R('docs/pve/SPEC.md').includes(`| ${d} |`)), `SPEC.md §5.5 lists all ${want.length} decisions`);
ok(/### D-018 · Second Wind[^\n]*CHANGED RULE/.test(dec) && /1 remaining, cost 2, reserve 3/.test(dec) && /\*\*Superseded part:\*\*[^\n]*exactly zero/.test(R('docs/pve/SPEC.md')), 'Second Wind change recorded (D-018) and the superseded v1.0 wording is marked in SPEC.md');
const brief = R('docs/pve/sources/Owner_Phase_4.0b_Acceptance_and_4A_Brief_2026-12-08.txt');
const clar = brief.split('\n').filter(l => /^- (D-018:|D-017:|Legacy object IDs:|The exact damage formula)/.test(l)).map(l => l.slice(2));
ok(clar.length === 4 && clar.every(c => dec.includes(`**Owner clarification (verbatim):** ${c}`)), 'the four 4.0b-acceptance clarifications appear verbatim in D-031…D-034');
ok(/### D-031 · [^\n]*\n\n- \*\*Rule:\*\*[^\n]*released capacity stays available[^\n]*no discount is consumed/.test(dec) && /### D-034 · Provisional direct-damage formula/.test(dec), 'D-031 (released capacity kept) and D-034 (provisional formula) recorded');
{ const b4 = R('docs/pve/sources/Owner_Phase_4A_Acceptance_and_4B_Brief_2026-12-08.txt');
  const part = (x, y) => b4.slice(b4.indexOf(x), b4.indexOf(y, b4.indexOf(x))).trim();
  ok([part('Turn-order ties', 'Basic attack Energy recovery'), part('Basic attack Energy recovery', 'Other findings'), part('Other findings', 'Record the approved clarifications')].every(q => dec.includes('```text\n' + q + '\n```')), 'the 4A-acceptance decisions appear verbatim in D-035…D-037');
  ok(/### D-035 · Neutral turn-order tie-breaking[\s\S]*Event-order contract/.test(dec) && /\*\*Tie order changed:\*\*/.test(R('docs/pve/SPEC.md')), 'D-035 records the event-order contract; SPEC.md marks the changed tie order'); }
{ const b5 = R('docs/pve/sources/Owner_Phase_4B_Acceptance_and_4E1_Brief_2026-12-08.txt').split('\n'), L = (x, y) => b5.slice(x - 1, y).join('\n');
  const quotes = [L(5, 17), L(58, 59), L(61, 62), b5[28], b5[18], b5[20], L(23, 27), L(31, 52), b5[62], L(115, 124), L(152, 158)];
  ok(quotes.every(q => dec.includes('```text\n' + q + '\n```')), 'the 4B-acceptance decisions and deferred items appear verbatim in D-038…D-045');
  ok(/### D-040 · [^\n]*\n\n- \*\*Rule:\*\*[^\n]*largest remainder[^\n]*no minimum potency/.test(dec) && /### D-045 · [^\n]*\n\n- \*\*Rule:\*\*[^\n]*primaryEffect review[^\n]*Phase 6/.test(dec), 'D-040 (exact conversion budget) and D-045 (deferred items) recorded'); }
{ const b6 = R('docs/pve/sources/Owner_Phase_4E1_Revision_Quick_Actions_2026-12-08.txt');
  const part = (x, y) => b6.slice(b6.indexOf(x), b6.indexOf(y, b6.indexOf(x))).replace(/\n+$/, '');
  ok([part('2. Approved gameplay change', '3. Combat Laboratory interface'), part('4. Engine and causal integrity', '5. AI, replay and determinism'), part('5. AI, replay and determinism', '6. Required verification')].every(q => dec.includes('```text\n' + q + '\n```')), 'the 4E-1 revision (Quick Action, flexible order) appears verbatim in D-046');
  ok(/\*\*\[v1\.1 · D-046\]\*\* \*\*Quick Action and flexible order \(supersedes/.test(R('docs/pve/SPEC.md')) && /### D-046 · [^\n]*supersedes the bonus-before-main/.test(dec), 'D-046 recorded; SPEC.md marks the superseded bonus-before-main rule'); }
{ const b7 = R('docs/pve/sources/Owner_Phase_4E1_Consolidated_Revision_2026-12-09.txt');
  const part = (x, y) => b7.slice(b7.indexOf(x), b7.indexOf(y, b7.indexOf(x))).replace(/\n+$/, '');
  const qs = [['### Q8 —', '### Q9 —'], ['### Q9 —', '### Q10 —'], ['### Q10 —', '### Q11 —'], ['### Q11 —', '## 4. Mandatory'], ['## 4. Mandatory', '## 5. Clear'], ['## 5. Clear', '## 6. Reduce'], ['## 6. Reduce', '## 7. Effective'], ['## 7. Effective', '## 8. Seeded'], ['## 8. Seeded', '## 9. Timeline'], ['## 9. Timeline', '## 10. Hold'], ['## 10. Hold', '## 11. Verification']];
  ok(qs.every(([x, y]) => dec.includes('```text\n' + part(x, y) + '\n```')), 'the consolidated 4E-1 revision (Q8–Q11, End Turn, presentation, ties, timeline, tooltips) appears verbatim in D-047…D-056');
  const sp = R('docs/pve/SPEC.md');
  ok(/\[v1\.1 · D-053\]\*\* \*\*Tie priority changed again \(supersedes the D-035 alternation\)/.test(sp) && /\[v1\.1 · D-050 · D-051\]\*\* \*\*Mandatory End Turn \(supersedes D-046/.test(sp) && /supersedes the D-040 floor-mean merge/.test(sp), 'SPEC.md marks the superseded alternation, automatic turn end and floor-mean merge'); }
{ const b8 = R('docs/pve/sources/Owner_Phase_4E1_Corrections_and_4E1V_Visual_Lab_Brief_2026-12-09.txt');
  const part = (x, y) => b8.slice(b8.indexOf(x), b8.indexOf(y, b8.indexOf(x))).replace(/\n+$/, '');
  const qs = [['A. Functional status effect principle', 'B. Complete self-contained'], ['B. Complete self-contained', 'C. Documentation correction'], ['2. IMPORTANT PRODUCT DIRECTION', '3. COMPLETE OUTSTANDING'], ['4. VISUAL COMBAT LABORATORY v1', '5. MEANINGFUL DRAFT']];
  ok(qs.every(([x, y]) => dec.includes('```text\n' + part(x, y) + '\n```')), 'the 4E-1 corrections / 4E-1V brief (functional status principle, tooltips, product direction, visual lab) appears verbatim in D-057…D-059');
  ok(/### D-057 · Functional status principle/.test(dec) && /Open owner question Q12/.test(dec) && /\*\*Product direction \(recorded, NOT decisions\):\*\*/.test(dec), 'D-057 records the open question Q12; D-059 records the product direction as NOT decisions');
  const sp = R('docs/pve/SPEC.md');
  ok(/\[v1\.1 · D-057\]\*\* Functional status principle/.test(sp) && /\[v1\.1 · D-059\]\*\* Roadmap with the visual prototype/.test(sp), 'SPEC.md carries the marked D-057 and D-059 amendments'); }
{ const b9 = R('docs/pve/sources/Owner_Build36_Targeted_Quickfix_2026-12-09.txt');
  const part = (x, y) => b9.slice(b9.indexOf(x), b9.indexOf(y, b9.indexOf(x))).replace(/\n+$/, '');
  const qs = [['2. APPROVED CONVERSION REVISION', '3. Q12'], ['3. Q12', '4. FINITE EFFECT EXTENSION'], ['4. FINITE EFFECT EXTENSION', '5. V01'], ['5. V01', '6. FOCUSED ACCEPTANCE TESTS']];
  ok(qs.every(([x, y]) => dec.includes('```text\n' + part(x, y) + '\n```')), 'the Build 36 quickfix brief (conversion, Q12, extension option C, V01) appears verbatim in D-060…D-063');
  const sp = R('docs/pve/SPEC.md');
  ok(/\[v1\.1 · D-060 · D-061 · D-062\]\*\* Build 36 quickfix/.test(sp) && /### D-061 · [^\n]*\(Q12 closed\)/.test(dec) && /### D-060 · [^\n]*supersedes the D-047/.test(dec) && /### D-062 · [^\n]*supersedes the D-057 refusal/.test(dec), 'SPEC.md marks D-060–D-062; D-060 supersedes D-047, D-061 closes Q12, D-062 supersedes the D-057 refusal'); }
{ const b10 = R('docs/pve/sources/Owner_Build38_Combat_Refinement_2026-12-09.txt');
  const part = (x, y) => b10.slice(b10.indexOf(x), b10.indexOf(y, b10.indexOf(x))).replace(/\n+$/, '');
  const qs = [['2. OWNER DECISIONS AND OPEN IMPLEMENTATION INTERPRETATIONS', '3. UNIVERSAL DAMAGE AND HEALING VARIANCE'], ['3. UNIVERSAL DAMAGE AND HEALING VARIANCE', '4. MULTI-OWNER DAMAGE ATTRIBUTION'], ['4. MULTI-OWNER DAMAGE ATTRIBUTION', '5. V02'], ['5. V02', '6. ACCEPTANCE, TESTING AND RELEASE']];
  ok(qs.every(([x, y]) => dec.includes('```text\n' + part(x, y) + '\n```')), 'the Build 38 refinement brief (owner direction, variance, attribution, V02) appears verbatim in D-064…D-067');
  ok(/### D-065 · [^\n]*supersedes the D-060 largest-contributor[^\n]*confirmation pending/.test(dec) && /### D-066 · [^\n]*confirmation pending/.test(dec) && /ChatGPT RECOMMENDATIONS/.test(dec), 'D-065 / D-066 are recorded as recommended interpretations awaiting owner confirmation');
  ok(/\[v1\.1 · D-064 · D-065 · D-066\]\*\* Build 38 refinement/.test(R('docs/pve/SPEC.md')), 'SPEC.md marks D-064–D-066'); }
{ const b11 = R('docs/pve/sources/Owner_Build39_Combat_UI_and_Cycle_Refinement_2026-12-10.txt');
  const part = (x, y) => b11.slice(b11.indexOf(x), y ? b11.indexOf(y, b11.indexOf(x)) : b11.length).replace(/\n+$/, '');
  const qs = [['2. GOAL AND PERMANENT PLAYER EXPERIENCE PRINCIPLES', '3. V03–V05'], ['3. V03–V05', '4. V06–V09'], ['4. V06–V09', '5. APPROVED PLAYER-FACING TIME LANGUAGE'], ['5. APPROVED PLAYER-FACING TIME LANGUAGE', '6. V10–V11'], ['6. V10–V11', '7. BUILD 39 DECISION CONFIRMATIONS'], ['7. BUILD 39 DECISION CONFIRMATIONS', '8. ACCEPTANCE AND REGRESSION TESTS'], ["Owner's final confirmation, 10 December 2026 (verbatim):", null]];
  ok(qs.every(([x, y]) => dec.includes('```text\n' + part(x, y) + '\n```')), 'the Build 39 brief (principles, V03–V11, Combat Cycles, confirmations, final owner confirmation) appears verbatim in D-068…D-075');
  ok(/### D-068 · D-065 and D-066 confirmed; missing-HP healing is exact/.test(dec) && /\[v1\.1 · D-068\]\*\* Build 39/.test(R('docs/pve/SPEC.md')) && /\[v1\.1 · D-073 · D-075\]\*\* Player-facing combat/.test(R('docs/pve/SPEC.md')), 'D-068 records the confirmations and the exact missing-HP rule; SPEC.md marks D-068 and D-073 / D-075'); }
{ const b12 = R('docs/pve/sources/Owner_Build42_Periodic_Effects_and_Future_AI_Direction_2026-12-10.txt');
  const part = (x, y) => b12.slice(b12.indexOf(x), y ? b12.indexOf(y, b12.indexOf(x)) : b12.length).replace(/\n+$/, '');
  const qs = [['OWNER EVIDENCE:', '2. DURABLE FUTURE DESIGN REQUIREMENTS'], ['2. DURABLE FUTURE DESIGN REQUIREMENTS', 'B. Locked-In intentions'], ['B. Locked-In intentions', '3. NOW: OPTION C'], ['3. NOW: OPTION C', 'Bleed special case'], ['Bleed special case', '4. PLAYER EXPERIENCE'], ['4. PLAYER EXPERIENCE', '5. VERIFICATION']];
  ok(qs.every(([x, y]) => dec.includes('```text\n' + part(x, y) + '\n```')), 'the Build 42 follow-up brief (owner evidence, future AI, Locked-In intentions, Option C, Bleed rhythm, player experience) appears verbatim in D-076…D-080');
  ok(/\[v1\.1 · D-079 · D-080\]\*\* Option C cadence/.test(R('docs/pve/SPEC.md')) && /\[v1\.1 · D-077 · D-078\]\*\* Future enemy AI/.test(R('docs/pve/SPEC.md')) && /approved product direction; not implemented/.test(dec) && /engineering interpretation for review/.test(dec), 'SPEC.md marks D-077…D-080; DECISIONS separates approved direction, implemented experiment and interpretations for review'); }
{ const b13 = R('docs/pve/sources/Owner_Phase_4E1_4E1V_Closure_and_Build43_Recovery_2026-12-11.txt');
  const part = (x, y) => b13.slice(b13.indexOf(x), y ? b13.indexOf(y, b13.indexOf(x)) : b13.length).replace(/\n+$/, '');
  ok([['2. OWNER EVIDENCE AND ACCEPTANCE', '3. CLOSE THE CURRENT MILESTONE'], ['3. CLOSE THE CURRENT MILESTONE', '4. BUILD 43 RECOVERY CHECKPOINT']].every(([x, y]) => dec.includes('```text\n' + part(x, y) + '\n```')), 'the 4E-1 / 4E-1V closure brief (owner evidence, closure scope) appears verbatim in D-081');
  ok(/\[v1\.1 · D-081\]\*\* Phase 4E-1 \/ 4E-1V closed/.test(R('docs/pve/SPEC.md')) && /NOT separately owner-confirmed/.test(dec), 'SPEC.md marks D-081; the D-080 Bleed choices stay marked provisional'); }
{ const b14 = R('docs/pve/sources/Owner_Phase_4C_Implementation_Authorization_A1-A7_2026-12-11.txt');
  const part = (x, y) => b14.slice(b14.indexOf(x), b14.indexOf(y, b14.indexOf(x))).replace(/\n+$/, '');
  const qs = [['APPROVED R1–R14', 'APPROVED Q1–Q16'], ['PURPOSE AND AUTHORIZATION', 'WRITE ACCESS:'], ['STAGED EXECUTION — A1 THROUGH A7 ONLY', 'ACCEPTANCE AND REGRESSION REQUIREMENTS FOR AUTHORIZED A'],
    ['APPROVED Q1–Q16: ADJUDICATION (11 DEC)', 'CAP POLICY AND INTERMEDIATE GATE'], ['CAP POLICY AND INTERMEDIATE GATE', 'STAGED EXECUTION — A1 THROUGH A7 ONLY']];
  ok(qs.every(([x, y]) => b14.indexOf(x) >= 0 && dec.includes('```text\n' + part(x, y) + '\n```')), 'the Phase 4C authorization (R1–R14, scope, staged execution, Q1–Q16, cap policy) appears verbatim in D-082…D-084');
  ok(dec.includes('"All agree, some extra: / Back button I meant not the android') && /### D-084 · [^\n]*exact limits NOT decided/.test(dec) && /Open for the 4C-A checkpoint \(not decided here\)/.test(dec), 'D-082 quotes the owner\'s final message; D-083 lists the open checkpoint items; D-084 leaves the cap values open');
  // the archived review is Appendix A of the authorization, byte for byte between its delimiters (historical evidence, not normative)
  const B = '--- BEGIN VERBATIM REPORT ---\n', E = '\n--- END VERBATIM REPORT ---';
  ok(R('docs/pve/sources/Claude_Phase_4C_Independent_Review_2026-12-11.md') === b14.slice(b14.indexOf(B) + B.length, b14.indexOf(E)) + '\n', 'the archived independent review equals Appendix A of the 4C authorization');
  const sp = R('docs/pve/SPEC.md');
  ok(/\[v1\.1 · D-082 · D-083\]\*\* \*\*Phase 4C contract/.test(sp) && ['Organic', 'Botanical', 'Elemental', 'Mechanical', 'Electronics', 'Artifact'].every(f => sp.includes(`[v1.1 · D-082 · D-083]** ${f} (4C):`)), 'SPEC.md marks the 4C contract and one 4C amendment per family'); }
ok(/### D-026 · Post-capture PvE identity boundary/.test(dec) && /never influence the existing pre-capture hunt/.test(dec), 'post-capture PvE identity boundary recorded (D-026)');

console.log(errors.length ? `\n${errors.length} PvE spec check(s) FAILED` : '\nall PvE spec checks passed');
process.exit(errors.length ? 1 : 0);
