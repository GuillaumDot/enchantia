// www/src/fight_keep.js — Quitter en plein combat (pur, headless). La bulle de combat (combat.enterCombat) ne vit qu'en mémoire : sans rien
// de plus, une partie quittée à son tour reprenait les armes baissées. On en garde la photo dans les réglages sauvegardés : qui se bat, dans
// quel ordre, les PA et la réserve de chacun, le tour, et ce que les règles y ont noté (parades, coups reçus, appuis). À la reprise, la même
// bulle, au même tour : le jeu attend le joueur en pause tactique.
//   keepFight(s)    à chaque écriture de la partie en cours (save.js encode) : photo posée, ou effacée s'il n'y a pas de combat ;
//   resumeFight(s)  après le chargement : la bulle, ou null si personne ne peut plus s'y battre.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { inParty } from './relations.js';

const FL = MATH_CAPS.FLAGS, N = {}, FAR = 24, OWN = new Set(['slots', 'ap', 'bank', 'n', 'undo', 'log', 'over', 'br']); // br : un souffle à moitié joué ne se garde pas, on relit les corps à la reprise (sf_core.js)
const plain = (v, d = 0) => v === null || /^(number|string|boolean)$/.test(typeof v) || (d < 4 && typeof v === 'object' && (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype) && Object.values(v).every((q) => plain(q, d + 1)));

export function keepFight(s) {
  const cb = s.combat; if (!cb || cb.over || !(cb.n > 0)) { delete s.settings.fight; return null; }
  const k = { x: {} }; for (const f of ['slots', 'ap', 'bank']) k[f] = Array.from(cb[f].subarray(0, cb.n));
  for (const f in cb) if (!OWN.has(f) && cb[f] !== undefined && plain(cb[f])) k.x[f] = cb[f]; // ce qui n'est pas simple donnée se refait en jouant
  if (cb.out && cb.out.size) k.out = [...cb.out]; // qui a renoncé ou s'est rendu
  if (cb.env) k.env = [Array.from(cb.env.guard.subarray(0, cb.n)), Array.from(cb.env.stun.subarray(0, cb.n))]; // gardes levées, chancelants
  return (s.settings.fight = k);
}

export function resumeFight(s) {
  const k = s.settings.fight; delete s.settings.fight; if (!k || s.combat || !Array.isArray(k.slots)) return null;
  const up = (i) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, N).bitFlags & FL.ALIVE); if (!(up(s.playerIdx) || (k.x && k.x.down && k.x.down[s.playerIdx] > 0)) || !k.slots.includes(s.playerIdx)) return null; // à terre, il se bat encore (sf_ground.js)
  const h = getNpc(s, s.playerIdx, {}); if (!k.slots.some((i) => up(i) && !inParty(s, i) && Math.max(Math.abs(getNpc(s, i, N).gridX - h.gridX), Math.abs(N.gridY - h.gridY)) <= FAR)) return null; // plus personne en face : on dort
  const S = MATH_CAPS.BUBBLE_SLOTS, cb = Object.assign({ slots: new Int32Array(S).fill(-1), ap: new Uint8Array(S), bank: new Uint8Array(S), n: Math.min(S, k.slots.length), turn: 0, round: 1, cx: 0, cy: 0 }, k.x, { undo: null, log: [], over: false });
  for (let i = 0; i < cb.n; i++) { cb.slots[i] = k.slots[i]; cb.ap[i] = k.ap[i]; cb.bank[i] = k.bank[i]; if (up(k.slots[i])) setNpc(s, k.slots[i], { bitFlags: (getNpc(s, k.slots[i], N).bitFlags | FL.COMBAT) & ~FL.ASLEEP }); }
  if (Array.isArray(k.out)) cb.out = new Set(k.out);
  if (Array.isArray(k.env)) { cb.env = { guard: new Uint8Array(S), stun: new Uint8Array(S) }; cb.env.guard.set(k.env[0]); cb.env.stun.set(k.env[1]); }
  if (!(cb.turn >= 0 && cb.turn < cb.n)) cb.turn = 0;
  s.combat = cb; s.events.push({ t: 'combat_start', n: cb.n, again: 1, tick: s.tick });
  return cb;
}
