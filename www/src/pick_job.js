// www/src/pick_job.js — Le crochetage en cours du héros (pur, 0 DOM/Three/aléa) : entre le mini-jeu (lockgame.js) et le monde. La
// partie se joue pendant que le monde tourne : chaque faute grince (les dormeurs voisins s'éveillent, le guet tend l'oreille), un sceau
// qui décharge brûle, trop de fautes cassent le crochet ; gagnée, la serrure cède jusqu'à l'aube, comme au coup de dé (locks.pickLock,
// qui reste la règle des voleurs PNJ et du jeu sans mini-jeu). Tant que la partie dure, qui voit peut interpeller (pick_halt.js).
// Transitoire : s.lk.job = { i, what, id, x, y, town, m, tune, G, on, ok: { témoin: jusqu'à quel pas il ferme les yeux }, told }.
import { getNpc, setNpc } from './state.js';
import { gainXp, D } from './disciplines.js';
import { witnesses } from './repute.js';
import { hearNoise } from './patrol.js';
import { noteMethod } from './ward_adapt.js';
import { lk, pickLock, PICK } from './locks.js';
import { mechOf, tuneOf } from './lock_mech.js';
import { newGame } from './lockgame.js';

const N = {};
// burn : points de vie perdus par cran de sceau qui décharge ; loud : rayon du bruit qui porte (chaîne, décharge) ; free : usure du treuil.
export const PICKJ = Object.freeze({ burn: 2, loud: 14, free: 99 });
const OPEN_FR = { chest: 'Clic. Le couvercle se soulève.', gate: 'Le pêne cède : la poterne s\'entrouvre.', winch: 'Les verrous sont tirés : la barre se lève sans un cri de chaîne.', door: 'Clic. La porte cède sans bruit.' };

// i se met à crocheter : { ok, text } s'il ne peut pas, { ok, picked } si rien n'est fermé, sinon { ok, game, mech, tune, job }.
// Rappelé sur la même serrure tant que la partie dure, il la reprend où elle en était (interpellé puis cru, par exemple).
export function pickStart(s, i, what, id) {
  const L = lk(s), m = mechOf(s, what, id, i);
  if (!m) return { ok: true, picked: true, text: 'Ce n\'est pas fermé.' };
  if (s.combat) return { ok: false, text: 'Pas le moment !' };
  if (what !== 'winch' && !pickLock.has(s, i)) return { ok: false, text: 'Fermé à clé. Il te faudrait un crochet (forgeron, arrière-boutique).' };
  if (L.cd[i] > s.tick) return { ok: false, text: 'Doucement… tes doigts tremblent encore.' };
  let J = L.job;
  if (!J || J.i !== i || J.what !== what || J.id !== id || J.G.done) {
    const tune = tuneOf(s, i, m); if (what === 'winch') tune.wear = PICKJ.free; // à mains nues : rien à casser
    J = L.job = { i, what, id, x: m.x, y: m.y, town: m.town, t0: s.tick, m, tune, G: newGame(m, tune, s.seed), on: 0, ok: {}, told: {} };
    if (i === s.playerIdx) noteMethod(s, m.town, 'pick'); // deux effractions : de meilleures serrures (ward_adapt.js)
  }
  J.on = 1;
  s.events.push({ t: 'lock', k: 'start', what, id, idx: i, x: m.x, y: m.y, mech: m.k, tick: s.tick });
  return { ok: true, game: J.G, mech: m, tune: J.tune, job: J };
}

// Applique au monde ce que la partie vient de produire (G.ev) : bruit, brûlure, casse, ouverture. -> { open, broke, text, n } ou null.
export function pickFeed(s) {
  const L = lk(s), J = L.job; if (!J) return null;
  const G = J.G, i = J.i, e = s.ext[i], out = { open: false, broke: false, text: '', n: 0 }, salt = J.id * 7 + (J.what === 'chest' ? 1 : J.what === 'door' ? 0 : 3);
  for (const q of G.ev.splice(0)) {
    out.n++;
    if (q.k === 'miss' || (q.k === 'drop' && q.loud)) { // faute : ça s'entend
      const woke = pickLock.creak(s, J.x, J.y, i, salt + G.miss * 3 + G.slip); if (q.loud) hearNoise(s, J.x, J.y, PICKJ.loud);
      const burn = J.m.k === 'seal' && q.k === 'miss'; // la rune fausse décharge ; le sceau qu'on fait luire pour revoir la suite ne brûle pas
      if (burn) { const n = getNpc(s, i, N); setNpc(s, i, { hp: Math.max(1, n.hp - PICKJ.burn * J.m.lvl) }); }
      s.events.push({ t: 'lock', k: 'slip', what: J.what, id: J.id, idx: i, x: J.x, y: J.y, loud: q.loud | 0, burn: burn ? 1 : 0, woke: woke.length, tick: s.tick });
    } else if (q.k === 'break') {
      if (e && e.inv && e.inv.lockpick > 0) e.inv.lockpick--;
      L.cd[i] = s.tick + PICK.cd; gainXp(s, i, D.TRAQUE, 1); L.job = null; out.broke = true; out.text = J.m.k === 'seal' ? 'Le sceau fond la pointe du crochet.' : 'Le crochet casse dans la serrure.';
      s.events.push({ t: 'lock', k: 'fail', what: J.what, id: J.id, idx: i, x: J.x, y: J.y, snap: true, tick: s.tick });
    } else if (q.k === 'open') {
      pickLock.open(s, i, J.what, J.id, J.m.lvl, J.x, J.y, tuneOf.skill(J.m)); L.job = null; out.open = true;
      if (J.what === 'gate' && pickFeed.gate) pickFeed.gate(s, J.id); else if (J.what === 'winch' && pickFeed.lift) pickFeed.lift(s, J.id);
      const W = witnesses(s, J.x, J.y, i).filter((w) => !(J.ok[w] > s.tick)), w = W.length ? pickLock.seen(s, i, J.x, J.y, J.town) : -1; // vu à l'instant où ça cède
      out.cry = w; out.text = OPEN_FR[J.what] + (w >= 0 ? ' « Au voleur ! »' : '');
    }
  }
  return out;
}
// Le geste « it » du héros (option o) ouvre-t-il une partie ? -> { what, id }, ou null : geste ordinaire, ou réglage « coup de dé »
// (s.settings.pickGame === 0 : locks.pickLock tranche d'un jet, comme pour les PNJ). Les petites portes se lèvent d'un geste.
pickStart.plan = (s, it, o) => {
  if (!it || (s.settings && s.settings.pickGame === 0)) return null;
  if (it.kind === 'room' && it.sub === 'pick') return o === 'knock' ? null : { what: it.what, id: it.rid }; // toquer n'est pas crocheter (knock.js)
  if (it.kind !== 'ward' || it.sub !== 'gate') return null;
  return o === 'g_pick' ? { what: 'gate', id: it.g } : o === 'g_lift' && mechOf(s, 'winch', it.g) ? { what: 'winch', id: it.g } : null;
};
pickFeed.gate = null; pickFeed.lift = null; // posés par homes.installHomes : la poterne reste entrouverte, la barre du portail se lève (ward_gate.js)

// Il lâche la serrure : why 'quit' (il renonce), 'moved' (il s'éloigne, on l'attaque), 'cry' (on a crié), 'fight', 'halt' (interpellé : la
// partie attend sa réponse). Sauf interpellé, la tension relâchée fait tout retomber : la partie est perdue.
export function pickStop(s, why = 'quit') {
  const L = lk(s), J = L.job; if (!J) return false;
  J.on = 0; if (why !== 'halt') L.job = null;
  s.events.push({ t: 'lock', k: 'stop', what: J.what, id: J.id, idx: J.i, x: J.x, y: J.y, why, tick: s.tick });
  return true;
}
export const jobOf = (s) => (s.lk && s.lk.job) || null;
