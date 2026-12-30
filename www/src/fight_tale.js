// www/src/fight_tale.js — Le récit d'un combat (pur, 0 DOM/Three/aléa) : ce que chacun du groupe a donné, reçu, fait tomber, et ce que
// sont devenus ceux d'en face. feedTale lit les événements au fil des tours et rend le bilan quand le combat finit (ui_fight_end.js
// l'affiche) ; taleWords le met en mots. tagOf donne à chacun un nom qui le distingue : « Bandit 1 », « Bandit 2 », gardé jusqu'à la fin.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { foes, inParty, stillFighting } from './relations.js'; import { hunt } from './pursuit.js';

const FL = MATH_CAPS.FLAGS, N = {};
const row = (T, i) => T.by[i] || (T.by[i] = { i, dealt: 0, taken: 0, fell: 0, care: 0, down: false });

function look(T, s) { // qui est de quel bord, relu tant que le combat dure (renforts, trahisons) ; un tombé garde le sien (un compagnon mort ne « suit » plus)
  const cb = s.combat; if (!cb) return; T.cb = cb;
  for (let k = 0; k < cb.n; k++) { const i = cb.slots[k]; if (T.side[i] && !(getNpc(s, i, N).bitFlags & FL.ALIVE)) continue; T.side[i] = i === s.playerIdx || inParty(s, i) ? 'us' : foes(s, s.playerIdx, i) ? 'foe' : 'ally'; }
}
function felled(T, i) { if (T.gone.has(i)) return; T.gone.add(i); if (T.last[i] !== undefined) row(T, T.last[i]).fell++; }

// ev : un lot d'événements. T : l'état du récit (un objet vide au départ, gardé par l'appelant). Retourne le bilan à la fin du combat, sinon null.
export function feedTale(T, s, ev) {
  let end = -1;
  for (const e of ev) {
    if (e.t === 'combat_start' || !T.by) { Object.assign(T, { by: {}, side: {}, last: {}, gone: new Set(), down: new Set(), rout: new Set(), blood: 0, cb: null }); end = -1; }
    if (e.t === 'hit') { if (e.a >= 0) row(T, e.a).dealt += e.dmg | 0; row(T, e.d).taken += e.dmg | 0; if (e.a >= 0) T.last[e.d] = e.a; T.blood += e.dmg | 0; }
    else if (e.t === 'death') felled(T, e.idx);
    else if (e.t === 'down') { felled(T, e.idx); row(T, e.idx).down = true; T.down.add(e.idx); }
    else if (e.t === 'revive') { if (end < 0) T.down.delete(e.idx); } // relevé en plein combat ; après, c'est la fin qui relève tout le monde
    else if (e.t === 'rout') T.rout.add(e.idx);
    else if (e.t === 'care') row(T, e.a).care++;
    else if (e.t === 'combat_end') end = e.rounds | 0;
    look(T, s);
  }
  if (end < 0) return null;
  const r = T.cb && (end > 0 || (T.cb.out && T.cb.out.has(s.playerIdx))) ? sum(T, s, end) : null; T.by = null; // céder dès le premier tour se dit aussi
  return r;
}

function sum(T, s, rounds) {
  let fell = 0, fled = 0, gave = 0, cold = 0, up = 0, law = 0; const rows = [];
  for (const k in T.side) {
    const i = +k, n = getNpc(s, i, N), live = (n.bitFlags & FL.ALIVE) !== 0;
    if (T.side[k] === 'foe') { if (live && n.faction === 1 && !(n.bitFlags & FL.HOSTILE) && (((s.ext[i] || {}).cls ?? n.primaryDisc) & 7) === 0) law = 1; if (!live || T.down.has(i)) fell++; else if (T.cb.ko && T.cb.ko[i] > T.cb.round) cold++; else if (T.rout.has(i) || n.bitFlags & FL.FLEE) fled++; else if (stillFighting.quit(T.cb, i)) gave++; else up++; }
    else if (T.side[k] === 'us') rows.push({ ...row(T, i), dead: !live, hp: n.hp, maxHp: n.maxHp, bleed: (n.injuryFlags & 32) !== 0 });
  }
  rows.sort((a, b) => (b.i === s.playerIdx) - (a.i === s.playerIdx) || b.fell - a.fell || b.dealt - a.dealt || a.i - b.i);
  const me = rows.find((r) => r.i === s.playerIdx);
  const ceded = !!(T.cb.out && T.cb.out.has(s.playerIdx)), after = hunt.on(s, s.playerIdx); // il a cédé ; combien le laissent filer pour mieux le chasser (surrender.js)
  return { k: me && me.dead ? 'lost' : ceded ? 'ceded' : up ? 'broke' : fell || cold ? 'won' : gave ? 'gave' : 'fled', rounds, sf: T.cb.sfm | 0, fate: ((s.ext[s.playerIdx] || {}).fate || [])[0] || '', fell, fled, gave, cold, up, after, law, blood: T.blood, rows };
}

const FATES = { left: 'On vous laisse là', robbed: 'Des mains fouillent vos poches', tended: 'Des pas approchent', taken: 'On vous traîne par les pieds', sold: 'On vous lie les mains', jailed: 'La garde vous relève', mauled: 'Un souffle chaud, puis plus rien' }; // defeat.js
const TITLE = { ceded: 'Vous avez cédé', won: 'Victoire', lost: 'Défaite', broke: 'Combat rompu', gave: 'Ils se rendent', fled: 'Ils ont fui' };
export function taleWords(r) {
  const L = [r.fell && `${r.fell} à terre`, r.cold && `${r.cold} assommé${r.cold > 1 ? 's' : ''}`, r.fled && `${r.fled} en fuite`, r.gave && `${r.gave} rendu${r.gave > 1 ? 's' : ''}`, r.up && `${r.up} encore debout`].filter(Boolean);
  if (r.k === 'lost' && FATES[r.fate]) return { title: 'À terre', sub: FATES[r.fate] };
  if (r.k === 'ceded') return { title: TITLE.ceded, sub: r.after ? 'On vous laisse filer pour mieux vous chasser : courez !' : r.law ? 'La garde n\'en a pas fini avec vous' : 'On vous laisse partir' };
  if (r.k === 'broke' && r.after) return { title: TITLE.broke, sub: `${r.after > 1 ? 'Ils se lancent' : 'On se lance'} à votre poursuite : courez !` };
  return { title: TITLE[r.k], sub: `${L.join(' · ')}${L.length ? ' · ' : ''}${r.rounds} ${r.sf ? 'souffle' : 'tour'}${r.rounds > 1 ? 's' : ''}` };
}

// Le nom d'un combattant : base(i) donne son nom commun ; deux du même nom reçoivent un numéro, dans l'ordre où ils sont entrés.
export function tagOf(s, i, base) {
  const cb = s.combat; if (!cb || i === s.playerIdx) return base(i);
  const T = cb.tags || (cb.tags = { of: {}, n: {} });
  if (T.of[i] === undefined) for (let k = 0; k < cb.n; k++) { const j = cb.slots[k], b = T.of[j] === undefined && j !== s.playerIdx ? base(j) : ''; if (b) { T.n[b] = (T.n[b] | 0) + 1; T.of[j] = [b, T.n[b]]; } }
  const t = T.of[i]; return !t ? base(i) : T.n[t[0]] > 1 ? `${t[0]} ${t[1]}` : t[0]; // le nom pris à l'entrée tient jusqu'au bout : un compagnon tombé ne devient pas « Bandit »
}
