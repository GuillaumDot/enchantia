// www/src/fight_tale.js — Le récit d'un combat (pur, 0 DOM/Three/aléa) : ce que chacun du groupe a donné, reçu, fait tomber, et ce que
// sont devenus ceux d'en face. feedTale lit les événements au fil des tours et rend le bilan quand le combat finit (ui_fight_end.js
// l'affiche) ; taleWords le met en mots. tagOf donne à chacun un nom qui le distingue : « Bandit 1 », « Bandit 2 », gardé jusqu'à la fin.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { foes, inParty, stillFighting } from './relations.js';

const FL = MATH_CAPS.FLAGS, N = {};
const row = (T, i) => T.by[i] || (T.by[i] = { i, dealt: 0, taken: 0, fell: 0, care: 0, down: false });

function look(T, s) { // qui est de quel bord, relu tant que le combat dure (renforts, trahisons)
  const cb = s.combat; if (!cb) return; T.cb = cb;
  for (let k = 0; k < cb.n; k++) { const i = cb.slots[k]; T.side[i] = i === s.playerIdx || inParty(s, i) ? 'us' : foes(s, s.playerIdx, i) ? 'foe' : 'ally'; }
}
function felled(T, i) { if (T.gone.has(i)) return; T.gone.add(i); if (T.last[i] !== undefined) row(T, T.last[i]).fell++; }

// ev : un lot d'événements. T : l'état du récit (un objet vide au départ, gardé par l'appelant). Retourne le bilan à la fin du combat, sinon null.
export function feedTale(T, s, ev) {
  let end = -1;
  for (const e of ev) {
    if (e.t === 'combat_start' || !T.by) { Object.assign(T, { by: {}, side: {}, last: {}, gone: new Set(), blood: 0, cb: null }); end = -1; }
    if (e.t === 'hit') { if (e.a >= 0) row(T, e.a).dealt += e.dmg | 0; row(T, e.d).taken += e.dmg | 0; if (e.a >= 0) T.last[e.d] = e.a; T.blood += e.dmg | 0; }
    else if (e.t === 'death') felled(T, e.idx);
    else if (e.t === 'down') { felled(T, e.idx); row(T, e.idx).down = true; }
    else if (e.t === 'care') row(T, e.a).care++;
    else if (e.t === 'combat_end') end = e.rounds | 0;
    look(T, s);
  }
  if (end < 0) return null;
  const r = end > 0 && T.cb ? sum(T, s, end) : null; T.by = null;
  return r;
}

function sum(T, s, rounds) {
  let fell = 0, fled = 0, gave = 0, up = 0; const rows = [];
  for (const k in T.side) {
    const i = +k, n = getNpc(s, i, N), live = (n.bitFlags & FL.ALIVE) !== 0;
    if (T.side[k] === 'foe') { if (!live) fell++; else if (stillFighting.quit(T.cb, i)) gave++; else if (n.bitFlags & FL.FLEE) fled++; else up++; }
    else if (T.side[k] === 'us') rows.push({ ...row(T, i), dead: !live, hp: n.hp, maxHp: n.maxHp, bleed: (n.injuryFlags & 32) !== 0 });
  }
  rows.sort((a, b) => (b.i === s.playerIdx) - (a.i === s.playerIdx) || b.fell - a.fell || b.dealt - a.dealt || a.i - b.i);
  const me = rows.find((r) => r.i === s.playerIdx);
  return { k: me && me.dead ? 'lost' : up ? 'broke' : fell ? 'won' : gave ? 'gave' : 'fled', rounds, fell, fled, gave, up, blood: T.blood, rows };
}

const TITLE = { won: 'Victoire', lost: 'Défaite', broke: 'Combat rompu', gave: 'Ils se rendent', fled: 'Ils ont fui' };
export function taleWords(r) {
  const L = [r.fell && `${r.fell} à terre`, r.fled && `${r.fled} en fuite`, r.gave && `${r.gave} hors de combat`, r.up && `${r.up} encore debout`].filter(Boolean);
  return { title: TITLE[r.k], sub: `${L.join(' · ')}${L.length ? ' · ' : ''}${r.rounds} tour${r.rounds > 1 ? 's' : ''}` };
}

// Le nom d'un combattant : base(i) donne son nom commun ; deux du même nom reçoivent un numéro, dans l'ordre où ils sont entrés.
export function tagOf(s, i, base) {
  const cb = s.combat, name = base(i); if (!cb || i === s.playerIdx) return name;
  const T = cb.tags || (cb.tags = { of: {}, n: {} });
  if (T.of[i] === undefined) for (let k = 0; k < cb.n; k++) { const j = cb.slots[k], b = T.of[j] === undefined && j !== s.playerIdx ? base(j) : ''; if (b) { T.n[b] = (T.n[b] | 0) + 1; T.of[j] = [b, T.n[b]]; } }
  const t = T.of[i]; return t && t[0] === name && T.n[name] > 1 ? `${name} ${t[1]}` : name;
}
