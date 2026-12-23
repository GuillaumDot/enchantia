// www/src/squad_sense.js — L'escouade lit son chef sans ordre (pur, 0 DOM/Three/aléa) : quand le héros se baisse ou se couche,
// chacun s'interroge (une réplique selon son caractère) puis l'imite à son rythme : le vif d'abord, le rêveur et celui qui est loin
// ensuite ; on se relève plus vite qu'on ne se baisse. Sauf en combat, ou si ce qu'il fait le tient debout (charge lourde, objet
// porté à deux, escalade, bête, sommeil, fuite). orderWhy : un ordre a-t-il un sens maintenant (ui_squad grise les autres).
// État transitoire s._sqp (jamais sauvegardé) ; les répliques attendent dans s._sqp.say, que ui_squad affiche en bulles.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js'; import { roomAt } from './interiors.js';
import { mates, canAttack } from './squad.js';
import { traitsOf } from './hero_traits.js';
import { haulOf } from './haul.js';
import { aloft } from './climb.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const SENSE = Object.freeze({ near: 12, heavy: 25000, base: 4, spread: 9, cell: 1, sync: 50, ask: 2, foe: 14 }); // pas de 100 ms
const QUICK = { bold: -3, hot: -2, wary: -3, loyal: -2, hardy: -1, stoic: -1, dreamy: 6, proud: 4, curious: 2, jovial: 1, greedy: 2 }; // qui suit vite, qui traîne
const ASK = { // ce qu'il se demande en voyant le chef se baisser, selon son caractère
  curious: 'Qu\'est-ce que tu as vu ?', wary: 'Des ennemis ?', dreamy: 'Hein ? On se cache ?', jovial: 'On joue à cache-cache ?', proud: 'Se cacher, nous ?',
  hot: 'Où ça ? Je les vois pas.', gentle: 'Chut… compris.', grim: '…', pious: 'Que les dieux nous gardent.', greedy: 'Pourvu qu\'on mange après.', sly: 'Bien vu.' };
const LIE = { curious: 'À plat ventre ? Pourquoi ?', proud: 'Dans la boue, vraiment ?', jovial: 'Je vais salir ma chemise.', dreamy: 'On dort ici ?' };
const UP = { curious: 'C\'est passé ?', hot: 'Enfin !', dreamy: 'On repart ?', wary: 'Prudence quand même.' };
const st = (s) => s._sqp || (s._sqp = { p: -1, due: new Map(), mine: new Set(), say: [], next: 0 });
const cheb = (a, b) => (roomAt.apart(a.gridX, a.gridY, b.gridX, b.gridY) ? 99 : Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY))); // un plancher entre eux : loin

// Ce qui le tient debout : '' si rien ; sinon 'combat' | 'beast' | 'busy' | 'haul' | 'climb' | 'load'.
export function standsFor(s, i, n = getNpc(s, i, N)) {
  const f = n.bitFlags;
  if (f & FL.COMBAT || (s.combat && Array.prototype.indexOf.call(s.combat.slots, i) >= 0)) return 'combat';
  if (f & FL.BEAST) return 'beast';
  if (f & (FL.ASLEEP | FL.FLEE)) return 'busy';
  if (haulOf(s, i)) return 'haul';
  if (aloft(s, i)) return 'climb';
  return (n.carryGrams | 0) > SENSE.heavy ? 'load' : '';
}

// Il suit le chef de l'œil : en formation (Suivre, Protéger), ou posté mais assez près pour le voir.
const watches = (s, i, n, p) => { const o = (s.ext[i] && s.ext[i].order) || 'follow'; return o === 'follow' || o === 'defend' || cheb(n, p) <= SENSE.near; };

function delay(s, i, n, p, up) {
  const t = SENSE.base + ((hash2D(i, s.tick, s.seed | 0) >>> 0) % SENSE.spread) + (QUICK[traitsOf(s, i).temper.k] || 0) + Math.min(8, cheb(n, p)) * SENSE.cell;
  return Math.max(2, up ? Math.ceil(t / 2) : t);
}

function cue(s, S, was, now) { // le chef vient de changer de posture
  const p = getNpc(s, s.playerIdx, P), pool = now === 2 ? LIE : now > was ? ASK : UP; let asked = 0;
  for (const i of mates(s)) {
    const n = getNpc(s, i, N), w = standsFor(s, i, n); if (!watches(s, i, n, p)) continue;
    if (w) { if ((w === 'load' || w === 'haul') && now > was && asked < SENSE.ask) { S.say.push({ i, text: 'Pas avec ce fardeau.', t: s.tick + 3 + asked * 6 }); asked++; } continue; } // ce qu'il porte le tient debout
    const d = delay(s, i, n, p, now < was); S.due.set(i, s.tick + d);
    const k = traitsOf(s, i).temper.k, h = hash2D(i, s.tick, 77) >>> 0;
    if (asked < SENSE.ask && (pool[k] || (now > was && h % 3 === 0))) { S.say.push({ i, text: pool[k] || (now === 2 ? 'À terre ?' : now > was ? 'On se cache ?' : 'On y va ?'), t: s.tick + 2 + asked * 6 }); asked++; }
  }
}

function copy(s, S, i) { // il fait comme le chef, si rien ne l'en empêche
  if (!(s.ext[i] && s.ext[i].follow)) return;
  const n = getNpc(s, i, N); if (standsFor(s, i, n) || !watches(s, i, n, getNpc(s, s.playerIdx, P))) return;
  setNpc(s, i, { posture: S.p }); if (S.p) S.mine.add(i); else S.mine.delete(i);
}

// Un pas de 100 ms (sim_core.simTick). Rend le nombre de recrues qui viennent de changer de posture.
export function stepSquadSense(s) {
  if (s.playerIdx < 0) return 0;
  const S = st(s), hp = (getNpc(s, s.playerIdx, P).posture | 0) % 3; let k = 0;
  if (hp !== S.p) { const was = S.p; S.p = hp; if (was >= 0) cue(s, S, was, hp); }
  if (S.due.size) for (const [i, t] of S.due) if (t <= s.tick) { S.due.delete(i); copy(s, S, i); k++; }
  if (s.tick >= S.next) { // toutes les 5 s : celui qu'on a baissé et que le combat, une charge, un mur relève ; le nouveau venu se met au pas
    S.next = s.tick + SENSE.sync;
    for (const i of S.mine) { const e = s.ext[i], n = getNpc(s, i, N), w = standsFor(s, i, n); if (!(e && e.follow) || (w && w !== 'busy')) { if ((n.posture | 0) % 3) setNpc(s, i, { posture: 0 }); S.mine.delete(i); } }
    if (S.p) { const p = getNpc(s, s.playerIdx, P); for (const i of mates(s)) { const n = getNpc(s, i, N); if ((n.posture | 0) % 3 !== S.p && !S.due.has(i) && !standsFor(s, i, n) && watches(s, i, n, p)) S.due.set(i, s.tick + delay(s, i, n, p, false)); } }
  }
  return k;
}

// Les répliques dont l'heure est venue (vidées) : [{ i, text }].
export function takeSquadSay(s) { const S = s._sqp; if (!S || !S.say.length) return []; const out = S.say.filter((x) => x.t <= s.tick); if (out.length) S.say = S.say.filter((x) => x.t > s.tick); return out; }

// Pourquoi un ordre n'a pas de sens maintenant : '' s'il en a un.
export function orderWhy(s, k) {
  if (k === 'retreat' && !s.combat) return 'Aucun combat à rompre';
  if (k === 'goto' && s.combat) return 'En combat : Tenir, Protéger, Attaquer ou Repli';
  if (k !== 'attack') return '';
  const p = getNpc(s, s.playerIdx, P);
  if (s.combat) { const cb = s.combat; for (let j = 0; j < cb.n; j++) if (canAttack(s, cb.slots[j])) return ''; return 'Aucun ennemi dans la mêlée'; }
  for (let i = 0; i < s.npcCount; i++) { if (i === s.playerIdx) continue; const n = getNpc(s, i, N); if (n.bitFlags & FL.ALIVE && cheb(n, p) <= SENSE.foe && canAttack(s, i)) return ''; }
  return 'Aucun ennemi en vue';
}
