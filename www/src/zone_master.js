// www/src/zone_master.js — Les maîtres cachés de la Frontière (Z5) (pur, 0 DOM/Three ; aléa = graine). Un ermite ou un voyageur de la Z5
// sur cinquante est un Grand Maître qui ne le dit pas : rang banal, habits de rien, aucune vantardise. Le tirage tient à la personne (son
// numéro et la graine), jamais à l'écran. Il n'enseigne qu'à qui le reconnaît : un œil exercé (Expert de sa discipline), ou un ami.
//   ext.hm : 1 caché, 2 reconnu ; ext.dx porte son vrai savoir (disciplines.js) ; son rang (level) reste celui d'un passant.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { learn, xpFor, discLevel, DISC } from './disciplines.js';
import { zoneAt } from './biome.js';
import { SETTLEMENTS } from './settlement.js';

const FL = MATH_CAPS.FLAGS, N = {}, D0 = [0, 1, 3, 5, 6]; // mêlée, tir, remèdes, traque, Cercle : ce qu'on emporte au bout du monde
export const MASTER = Object.freeze({ one: 50, lvl: 84, eye: 50, trust: 20, rank: 4 });
const draw = (seed, i) => hash2D(i, 0x4d17, seed ^ 0x6a57) >>> 0;
// La discipline que cette personne cache (indice de DISC), ou -1 : 1 personne sur MASTER.one.
export const secretOf = (seed, i) => { const h = draw(seed, i); return h % MASTER.one ? -1 : D0[(h >>> 8) % D0.length]; };

// Cette personne vit ou passe en Z5 : est-elle de celles-là ? Une seule fois, puis c'est dans sa fiche. Retourne vrai si elle l'est.
export function veil(s, i) {
  const e = s.ext[i]; if (!e || e.hm) return !!(e && e.hm);
  const d = secretOf(s.seed, i); if (d < 0) return false;
  const dx = learn(s, i); dx[d] = Math.max(dx[d] | 0, xpFor(MASTER.lvl + (draw(s.seed, i) >>> 12) % 12)); e.hm = 1;
  setNpc(s, i, { level: Math.min(MASTER.rank, getNpc(s, i, N).level) }); return true;
}
// Un jour : ceux qui se trouvent en Z5 sans y avoir de bourg (ermites, voyageurs). Retourne le nombre de maîtres cachés vivants.
export function stepVeils(s) {
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || i === s.playerIdx || e.tamed || e.follow) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.HOSTILE) || (n.ageLife & 7) < 3) continue;
    if (e.hm) { k++; continue; }
    if (secretOf(s.seed, i) < 0 || (e.town !== undefined && (SETTLEMENTS[e.town] || {}).zone === 5) || n.gridX < -1024 || +zoneAt(s.seed, n.gridX, n.gridY) !== 5 || zoneAt.pvp(s.seed, n.gridX, n.gridY)) continue;
    if (veil(s, i)) k++;
  }
  return k;
}

// Le héros le reconnaît-il ? (lu quand on lui parle : masters.js). Vrai une fois pour toutes dès qu'il l'a percé à jour.
export function seesMaster(s, m) {
  const e = s.ext[m]; if (!e || !e.hm) return true; if (e.hm === 2) return true;
  const d = secretOf(s.seed, m), p = s.playerIdx;
  if (!(e.follow || (e.op | 0) >= MASTER.trust || (p >= 0 && d >= 0 && discLevel(s, p, d) >= MASTER.eye))) return false;
  e.hm = 2; s.events.push({ t: 'master_seen', idx: m, d, tick: s.tick }); return true;
}
// Ce qu'il dit de lui tant qu'on ne l'a pas reconnu : rien, mais un œil attentif y trouve à redire.
const PLAIN = [' Moi ? Je ramasse du bois, je regarde la neige.', ' Je ne suis personne. Va, la route est longue.', ' J\'ai fait un peu de tout, il y a longtemps. Mal, surtout.'];
const TELL = ['Il se tient comme quelqu\'un que rien ne surprend.', 'Il a compté tes pas avant de lever les yeux.', 'Ses mains sont calmes. Trop calmes.', 'Il lisait ta piste bien avant ton arrivée.', 'Le feu se penche vers lui quand il parle.'];
export const plainLine = (s, m) => { const d = secretOf(s.seed, m); return `${PLAIN[draw(s.seed, m) % PLAIN.length]} (${TELL[Math.max(0, D0.indexOf(d))]})`; };
seesMaster.word = (s, m) => (s.ext[m] && s.ext[m].hm === 2 ? `Tu as l'œil. Bien. En ${DISC[secretOf(s.seed, m)].fr.toLowerCase()}, je peux encore te montrer deux ou trois choses.` : '');
