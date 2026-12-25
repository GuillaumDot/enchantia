// www/src/stall_hero.js — Le héros devant un étal (pur, 0 DOM/Three/aléa). Quelqu'un sert : le bouton ouvre le marché avec lui, et la
// liste montre toute la marchandise du comptoir, celle que l'on voit. Le marchand est parti manger : sa marchandise reste sous l'auvent,
// et ce qu'on y prend est volé, à lui (son sac), pas au bourg. Personne de la journée : les planches sont nues.
//   obj_use.useObj.stall(s, i, o)   { talk, pick } (ouvrir le dialogue et ce choix), { box } (fouiller), ou { ok: false, text }
import { getNpc } from './state.js';
import { useObj } from './obj_use.js';
import { npcChoose } from './interact_npc.js';
import { npcRole } from './npc_look.js'; import { dispositionOf } from './disposition.js'; import { personOf } from './npc_names.js';
import { keeperAt, stallOf, tending } from './stall_keep.js';
import { stallAt } from './stall_site.js';
import { waresOf } from './stall_goods.js';
import { shopWords } from './shop_words.js';

const N = {};
export const BOOTH = Object.freeze({ open: 7.5, close: 18, list: 8 }); // heures où un marchand laisse sa marchandise en vue ; objets proposés au plus

// Ce qui est posé sur le comptoir en ce moment : [[objet, n]] (vide : rien, ou remballé).
export function laidOut(s, id) {
  const i = keeperAt(s, id); if (i < 0) return []; const S = stallAt(s, id), h = s.minute / 60, t = S ? tending(s, i, S) : 0;
  if (!S || (keeperAt.shop(s, id) ? (s.ext[i] || N).shopDay !== s.day || (!t && (h < BOOTH.open || h >= BOOTH.close)) : !t || !s.mind[i].fs)) return []; // le voisin déballe en arrivant ; le marchand, le matin (stall_life.stepStalls) : regarder un étal, ou le dessiner, ne déballe rien
  const W = waresOf(s, id); return W ? W.L : [];
}
export function stallLook(s, i, o) {
  const id = o.id, who = keeperAt(s, id), S = who >= 0 ? stallAt(s, id) : null, t = S ? tending(s, who, S) : 0;
  if (who >= 0 && who !== i && t === 2 && i === s.playerIdx) { const d = dispositionOf(s, who); if (!d.talk && d.k !== 'ignore') { s.events.push({ t: 'dispo', idx: who, k: d.k, by: i }); return { ok: false, text: d.line.replace('{n}', personOf(s, who).first) }; } } // peur, rancune : il ne sert pas celui à qui il ne parle pas
  if (who >= 0 && who !== i && t === 2) return { ok: true, text: '', talk: who, pick: npcChoose.market.STOCK[npcRole(getNpc(s, who, N), s.ext[who])] ? 'trade' : 'bt:ask' };
  const w = who === i ? null : shopWords.stall(s, id); if (t === 1) return { ok: false, text: w ? w.line : 'Quelqu\'un vient tenir l\'étal.' };
  const L = laidOut(s, id); if (!L.length) return { ok: false, text: w ? `L'étal est vide. ${w.line}` : who >= 0 ? 'L\'étal est vide. Il sera garni aux heures du marchand.' : 'L\'étal est vide : personne n\'y vend aujourd\'hui.' };
  return { ok: true, text: '', box: { inv: Object.fromEntries(L), x: o.x, y: o.y, id, k: o.k, tid: S.t, own: who === i, who, title: w ? `Étal · ${w.tag}` : 'Étal' } };
}
stallLook.label = (s, o) => { const who = keeperAt(s, o.id); return who >= 0 && who !== s.playerIdx && tending(s, who) === 2 ? 'Acheter, vendre' : 'Regarder l\'étal'; };
stallLook.taken = (s, b, got) => { const v = (s.ext[b.who] || N).inv; if (v) for (const k in got) { v[k] = Math.max(0, (v[k] | 0) - got[k]); if (!v[k]) delete v[k]; } }; // pris sur le comptoir : au marchand

// À poser une fois par monde (barter_life.installBarter). Idempotent.
export function installStallHero() {
  useObj.stall = stallLook;
  npcChoose.wares = (s, i) => { const S = stallOf(s, i), W = S && tending(s, i, S) ? waresOf(s, S.id) : null; return W ? W.L.slice(0, BOOTH.list).map((x) => x[0]) : null; };
}
