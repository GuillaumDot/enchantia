// tools/souffle.mjs — Équilibre du Souffle (sf_*.js) sans navigateur : des centaines de duels par affiche, contre l'ancien tour par tour.
//   node tools/souffle.mjs                 toutes les affiches (durée en souffles, victoires du premier, PV restants, gestes joués)
//   node tools/souffle.mjs --hero lit      le héros répond à ce qu'il lit (sage : il voit tout ; sourd : toujours le même coup)
//   node tools/souffle.mjs --hero fuit     il tourne le dos dès le premier souffle : semés (en 1, en 3 souffles), courus après, PV perdus
//   node tools/souffle.mjs --n 400 --only 'loup|garde'   --moves : table geste contre geste   --log 'épée' : un duel raconté
globalThis.ENCHANTIA_SEED = 7;
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] === undefined || process.argv[i + 1].startsWith('--') ? true : process.argv[i + 1]; };
const SRC = new URL('../www/src/', import.meta.url).href, imp = (n) => import(SRC + n + '.js');
const ST = await imp('state'), CB = await imp('combat'), PR = await imp('progression'), CORE = await imp('sf_core'), MV = await imp('sf_moves'), MD = await imp('sf_mind'), MO = await imp('sf_mods'), { MATH_CAPS } = await imp('data_world'), FLOW = await imp('combat_ai');
await imp('sf_catch'); await imp('sf_world'); await imp('spell_cast'); const DS = await imp('disciplines'); const FL = MATH_CAPS.FLAGS, N = +arg('n', 160), only = arg('only', '') ? new RegExp(arg('only', ''), 'i') : null;

// Un camp : { n, lvl, weapon, armor, hp, fac, beast (0 loup 1 sanglier 2 ours 3 cerf), stage, tmp (tempérament 0-15), off }
const man = (o = {}) => Object.assign({ n: 1, lvl: 5, weapon: 'sword_iron', armor: null, hp: 60 }, o);
const wild = (v, o = {}) => Object.assign({ n: 1, lvl: 4, beast: v, stage: 1, hp: [90, 120, 190, 70][v] }, o);
const CARDS = [
  ['mage de la Braise contre épée', man({ weapon: 'staff_wood', mage: 'f', c: 32, far: 0 }), man()], ['mage de la Source contre épée', man({ weapon: 'staff_wood', mage: 'e', c: 32 }), man()], ['mage de la Nuit contre épée', man({ weapon: 'dagger_iron', mage: 'n', c: 32 }), man()], ['grand mage contre 3 brigands', man({ lvl: 9, hp: 80, weapon: 'staff_wood', mage: 'f', c: 65 }), man({ n: 3, lvl: 3, hp: 45 })], ['mage de la Braise, six pas', man({ weapon: 'staff_wood', mage: 'f', c: 32 }), man({ far: 6 })], ['mage de la Source, six pas', man({ weapon: 'staff_wood', mage: 'e', c: 32 }), man({ far: 6 })], ['mage de la Nuit, six pas', man({ weapon: 'staff_wood', mage: 'n', c: 32 }), man({ far: 6 })], ['mage couvert par deux épées', man({ n: 3, one: { weapon: 'staff_wood', mage: 'f', c: 32 } }), man({ n: 3 })], ['parchemins contre épée', man({ inv: { sc_spark: 2, sc_sleep: 1 } }), man()], ['mage à couvert (deux gardes)', man({ n: 3, weapon: 'staff_wood', mage: 'f', c: 32 }), man({ n: 3 })],
  ['épée contre épée', man(), man()], ['novice contre garde', man({ lvl: 2, hp: 50 }), man({ lvl: 9, hp: 90, armor: 'chain' })],
  ['dague contre hache', man({ weapon: 'dagger_iron' }), man({ weapon: 'axe_iron' })], ['lance contre espadon', man({ weapon: 'spear_iron' }), man({ weapon: 'greatsword_iron' })],
  ['poings contre poings', man({ weapon: 'fists' }), man({ weapon: 'fists' })], ['épée contre arc', man(), man({ weapon: 'bow_yew', far: 6 })],
  ['héros contre loup', man(), wild(0)], ['héros contre sanglier', man(), wild(1)], ['héros contre ours', man({ lvl: 9, hp: 90 }), wild(2)],
  ['héros contre 3 brigands', man({ lvl: 9, hp: 90, armor: 'leather' }), man({ n: 3, lvl: 3, hp: 45 })], ['quatre contre quatre', man({ n: 4 }), man({ n: 4 })], ['deux contre meute', man({ n: 2, lvl: 7, hp: 80 }), wild(0, { n: 3 })]
];
// En rase campagne : douze cases libres dans les huit sens (rien ne fausse une course).
const { pathTo } = await imp('collide'), [X0, Y0] = (() => { const s = ST.createWorldState(100); for (let r = 0; r < 900; r += 3) for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r]]) if ([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].every(([dx, dy]) => { const p = pathTo(s, 40 + a, 40 + b, 40 + a + dx * 12, 40 + b + dy * 12, 24, 0); return p.length === 12; })) return [a, b]; return [0, 0]; })();
function put(s, O0, fac, x) {
  const ids = []; for (let i = 0; i < O0.n; i++) { const o = i || !O0.one ? O0 : Object.assign({}, O0, O0.one); // one : le premier n'est pas comme les autres
    const b = o.beast !== undefined, id = ST.dispatchIntent(s, { type: 'spawn', npc: { gridX: X0 + x + (x > 40 ? (o.far | 0) : 0), gridY: Y0 + 40 + i * 2, faction: fac, level: o.lvl, hp: o.hp, maxHp: o.hp, bodyFitness: 128, ageLife: 2, bitFlags: b ? FL.BEAST | FL.HOSTILE : fac ? FL.HOSTILE : ids.length || s.npcCount ? 0 : FL.PLAYER, beastVar: o.beast | 0, stage: o.stage | 0 } });
    if (!b) PR.generateUniqueNpcProfile(s, id, s.seed); ST.setNpc(s, id, { level: o.lvl, hp: o.hp, maxHp: o.hp }); const e = s.ext[id] || (s.ext[id] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
    if (!b) { e.gear.weapon = o.weapon; e.gear.armor = o.armor; e.gear.off = o.off || null; if (o.weapon.startsWith('bow')) { e.inv.arrow = 40; } if (o.tmp !== undefined) e.tmp = o.tmp; if (o.mage) { e.ord = o.mage; e.dx = Array(7).fill(0); e.dx[6] = DS.xpFor(o.c || 30); e.dg = ((o.c >= 25 ? 1 : 0) | (o.c >= 50 ? 2 : 0)) << 24; for (const k of { f: ['spark', 'gust', 'bolt'], e: ['ice', 'sleep', 'gust'], n: ['dead', 'leech', 'glow'] }[o.mage]) e.inv['rn_' + k] = 1; } if (o.inv) Object.assign(e.inv, o.inv); } ids.push(id); if (fac === 0 && id !== s.playerIdx) e.follow = 1;
  }
  return ids;
}
// Le héros d'un essai : 'pnj' (se bat comme eux), 'lit' (répond au mieux à ce qu'il a lu), 'sage' (voit tout), 'sourd' (toujours le même coup).
const POL = arg('hero', 'pnj'), RESP = ['quick', 'strike', 'heavy', 'guard', 'dodge', 'feint', 'shove'];
function hero(s) {
  if (POL === 'fuit') return { k: 'flee', t: -1, via: '' }; const br = s.combat.br, me = s.playerIdx, base = MD.intend(s, me); if (POL === 'pnj' || !base || base.via || base.k === 'wait') return base; if (POL === 'sourd') return Object.assign(base, { k: 'strike' });
  if (MO.elanOf(s, me) >= MO.ELAN.fin) return Object.assign(base, { k: 'final' }); const on = Object.keys(br.A).map(Number).filter((i) => br.A[i].t === me), t = on.includes(base.t) || !on.length ? base.t : on[0], r = br.rd[t], k = POL === 'sage' ? br.A[t] && br.A[t].k : r && r.lvl >= 2 ? r.k : r && r.lvl === 1 ? { att: 'strike', def: 'guard' }[r.fam] || 'move' : '';
  if (!k) return base; let b = 'strike', v = -9; for (const x of RESP) { const w = MV.worthOf(x, k); if (w > v) { v = w; b = x; } } return Object.assign(base, { k: b, t, as: '' });
}
function run1(s) { CORE.openBreath(s); CORE.commit(s, CORE.heroIn(s) ? hero(s) : null); while (s.combat && !CORE.advance(s, 1e6)); if (s.combat) CORE.closeBreath(s); }
function duel(card, seed, mode, tell) {
  const s = ST.createWorldState(seed); const a = put(s, card[1], 0, 40), b = put(s, card[2], 2, 41); s.settings.gore = false; s.rng = ST.createPrng(seed * 77 + 5);
  CB.enterCombat(s, 0); let n = 0; const use = {}, hpA = a.map((i) => ST.getNpc(s, i, {}).maxHp); let k0 = 0;
  if (mode) while (s.combat && n < 120) { n++; k0 = s.events.length; run1(s); for (const e of s.events.slice(k0)) { if (tell) line(s, e); } if (s.combat && s.combat.br) for (const i in s.combat.br.A) { const k = s.combat.br.A[i].k; use[k] = (use[k] | 0) + 1; } }
  else { let g = 0; while (s.combat && g++ < 4000) { CB.runAiTurn(s, s.combat.slots[s.combat.turn]); if (s.combat) n = s.combat.round; } }
  const up = (L) => L.filter((i) => ST.getNpc(s, i, {}).bitFlags & FL.ALIVE).length; return { n, w: up(a) && !up(b) ? 1 : up(b) && !up(a) ? 0 : 0.5, hp: a.reduce((t, i, j) => t + ST.getNpc(s, i, {}).hp / hpA[j], 0) / a.length, use, end: !s.combat };
}
function line(s, e) { if (e.t === 'sf_open') { const br = s.combat && s.combat.br; console.log(`— souffle ${e.n}` + (br ? ' : ' + Object.keys(br.A).map((i) => `${i} ${MV.MOVES[br.A[i].k].fr}`).join(' · ') : '')); } else if (/^(hit|miss|sf_|death|down|react|guard|stagger|combo|rout|plea|yield)/.test(e.t)) console.log('  ', e.t, JSON.stringify(Object.fromEntries(Object.entries(e).filter(([k]) => !/^(t|tick)$/.test(k))))); }

if (arg('moves')) { const K = ['quick', 'strike', 'heavy', 'feint', 'shove', 'final', 'guard', 'dodge']; console.log(''.padEnd(8), K.map((k) => k.padStart(7)).join('')); for (const a of K) console.log(a.padEnd(8), K.map((d) => MV.worthOf(a, d).toFixed(2).padStart(7)).join('')); }
if (POL === 'fuit') { console.log('affiche'.padEnd(26), 'semés', ' en 1', ' en 3', ' tués', ' PV restants', ' courses après lui'); for (const c of CARDS) { if (only && !only.test(c[0])) continue; let w = 0, w1 = 0, w3 = 0, d = 0, hp = 0, ch = 0; for (let i = 0; i < N; i++) { const s = ST.createWorldState(100 + i); put(s, c[1], 0, 40); put(s, c[2], 2, 42); s.settings.gore = false; s.rng = ST.createPrng(i * 77 + 5); CB.enterCombat(s, 0); let n = 0, k0 = 0; while (s.combat && n < 20) { n++; k0 = s.events.length; run1(s); for (const e of s.events.slice(k0)) { if (e.t === 'sf_away') { w++; w1 += e.fn <= 1; w3 += e.fn <= 3; } if (e.t === 'sf_chase') ch++; } } const p = ST.getNpc(s, 0, {}); hp += p.hp / p.maxHp; d += !(p.bitFlags & FL.ALIVE) || p.hp <= 0; }
  const pc = (x) => (x / N * 100).toFixed(0).padStart(4) + ' %'; console.log(c[0].padEnd(26), pc(w), pc(w1), pc(w3), pc(d), '     ', pc(hp), (ch / N).toFixed(1).padStart(10)); } process.exit(0); }
const tell = arg('log', ''); if (tell) { const c = CARDS.find((x) => new RegExp(tell, 'i').test(x[0])); console.log(c[0], duel(c, +arg('seed', 3), 1, true)); process.exit(0); }
console.log('affiche'.padEnd(26), 'souffles', ' 1er gagne', ' PV restants', '| ancien : tours, 1er gagne, PV | gestes');
for (const c of CARDS) { if (only && !only.test(c[0])) continue; const r = [0, 1].map((m) => { if (!m && arg('hero', '')) return [{ n: 0, w: 0, hp: 0 }]; const L = []; for (let i = 0; i < N; i++) L.push(duel(c, 100 + i, m)); return L; }), av = (L, f) => L.reduce((t, x) => t + f(x), 0) / L.length, u = {}; let tot = 0; for (const x of r[1]) for (const k in x.use) { u[k] = (u[k] | 0) + x.use[k]; tot += x.use[k]; }
  console.log(c[0].padEnd(26), av(r[1], (x) => x.n).toFixed(1).padStart(6), (av(r[1], (x) => x.w) * 100).toFixed(0).padStart(9) + ' %', (av(r[1], (x) => x.hp) * 100).toFixed(0).padStart(10) + ' %', '  |', av(r[0], (x) => x.n).toFixed(1).padStart(5), (av(r[0], (x) => x.w) * 100).toFixed(0).padStart(4) + ' %', (av(r[0], (x) => x.hp) * 100).toFixed(0).padStart(4) + ' %', '|', Object.entries(u).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / tot * 100).toFixed(0)}`).join(' '), r[1].some((x) => !x.end) ? ' SANS FIN ' + r[1].filter((x) => !x.end).length : ''); }
