// www/src/memo_talk.js — Les souvenirs passent de bouche en bouche (pur, 0 DOM/Three/aléa). Le soir (18 h - 22 h), ceux qui se trouvent
// dans le même lieu, à quelques pas l'un de l'autre (veillée, taverne, voisins, compagnons du héros de passage), se racontent ce qu'ils
// savent : un meurtre, un exploit, une morsure, un service. Qui écoute le sait désormais (memo.tell) et pourra le raconter ailleurs : la
// mémoire voyage avec les gens, sans le héros. D'autres modules s'accrochent à ces causeries (gossip.after : le savoir de lore_talk.js).
// Pour le rendu : chatMem (un souvenir partagé, pour les bulles de npc_news.chatOf) ; pour le dialogue : talkMemory (« Raconte-moi »).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { placeAt } from './repute.js';
import { traitsOf } from './hero_traits.js';
import { heldBy, holds, tell, MK } from './memo.js';
import { memLine, replyTo, toTell } from './memo_say.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const GOSSIP = Object.freeze({ from: 18, to: 22, near: 6, odds: 4, max: 60 }); // heures, cases, 1 chance sur 4 par paire et par heure, paires au plus par heure
const CHATTY = { jovial: 2, curious: 2, gentle: 1, dreamy: 1, hot: 1, proud: 1, sly: 1, wary: -1, grim: -1, stoic: -1 };
const ok = (n) => n.bitFlags & FL.ALIVE && !(n.bitFlags & (FL.BEAST | FL.ASLEEP | FL.HOSTILE | FL.COMBAT | FL.PLAYER)) && (n.ageLife & 7) >= 2;

// Une heure de veillée : rend le nombre de souvenirs passés d'une bouche à l'autre.
export function gossip(s) {
  const hr = (s.minute / 60) | 0; if (hr < GOSSIP.from || hr >= GOSSIP.to || s.playerIdx < 0) return 0;
  const G = new Map(), L = s.w && s.w.mo ? s.w.mo.L : [];
  for (let i = 0; i < s.npcCount; i++) { const n = getNpc(s, i, N); if (!ok(n)) continue; const p = placeAt(n.gridX, n.gridY); if (p < 0) continue; (G.get(p) || G.set(p, []).get(p)).push([i, n.gridX, n.gridY]); }
  let k = 0, pairs = 0;
  for (const [, A] of G) for (let u = 0; u < A.length && pairs < GOSSIP.max; u++) for (let v = u + 1; v < A.length; v++) {
    const [a, ax, ay] = A[u], [b, bx, by] = A[v]; if (Math.max(Math.abs(ax - bx), Math.abs(ay - by)) > GOSSIP.near) continue;
    const h = hash2D(a * 613 + b, s.day * 24 + hr, s.seed | 0) >>> 0, ch = (CHATTY[traitsOf(s, a).temper.k] | 0) + (CHATTY[traitsOf(s, b).temper.k] | 0);
    if (h % Math.max(2, GOSSIP.odds - ch) !== 0) continue;
    pairs++;
    const [t, l] = (h >>> 8) & 1 ? [a, b] : [b, a], m = L.length ? toTell(s, t, l, L) : null; // le plus bavard des deux parle d'abord
    if (m && tell(s, t, l, m)) { k++; if (s.events) s.events.push({ t: 'memo_told', by: t, to: l, k: MK[m[1]][0], tick: s.tick }); }
    for (const f of gossip.after) f(s, t, l, h);
    break; // une causerie par personne et par heure
  }
  return k;
}
gossip.after = [];

// Deux voisins en bulles (rendu, npc_news.chatOf) : un souvenir qu'ils ont en commun. [réplique de a, réponse de b] ou null. Ne change rien.
export function chatMem(s, a, b, h = 0) {
  if (!s.w || !s.w.mo) return null;
  const L = heldBy(s, a, (m) => !!holds(s, b, m) && MK[m[1]][0] !== 'said' && MK[m[1]][0] !== 'promise' && m[5] >= 3);
  const m = L[(h >>> 3) % Math.min(3, L.length || 1)]; if (!m) return null;
  return [`Tu te souviens ? ${memLine(s, a, m, b)}`, (chatMem.fix && chatMem.fix(s, a, b, m)) || replyTo(s, m, h >>> 5)]; // chatMem.fix : le témoin rectifie (tales.js)
}
chatMem.fix = null;

// « Raconte-moi ce qui s'est passé ici » : un souvenir que le héros ne sait pas encore ; il le sait désormais. '' si rien.
export function talkMemory(s, i) {
  const me = s.playerIdx; if (me < 0 || !s.w || !s.w.mo) return '';
  const m = toTell(s, i, me, s.w.mo.L); if (!m) return '';
  const line = memLine(s, i, m, me); tell(s, i, me, m);
  return line;
}
// Ce que i retient du héros, le plus fort d'abord (lignes), pour « Tu te souviens de moi ? ».
export function memOfHero(s, i, max = 2) {
  const me = s.playerIdx, n = getNpc(s, me, P); if (me < 0 || !(n.bitFlags & FL.ALIVE)) return [];
  return heldBy(s, i, (m) => (m[2] === me || m[3] === me) && MK[m[1]][0] !== 'said').slice(0, max).map((m) => memLine(s, i, m, me)).filter(Boolean);
}
