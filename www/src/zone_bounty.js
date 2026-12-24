// www/src/zone_bounty.js — Troc → Mobs (pur, 0 DOM/Three/aléa) : un bourg que l'on saigne met une tête à prix. Quand ses pertes récentes passent
// un seuil et que sa caisse le permet, il affiche une prime contre le groupe qui l'a volé (ou, à défaut de coupable connu, le foyer actif le
// plus proche) : jamais plus que ce que la caisse contient, et c'est elle qui paie (economy.townWage). La demande passe par le tableau des
// besoins (world_quests.registerNeedSource) : le maire la dit, le panneau l'affiche, le héros peut la prendre. S'il ne le fait pas, des
// gens du pays y vont (zone_raid.js). Ligne : s.w.zl.b = [bourg, groupe, foyer, prime, jour, 1 une troupe est en route].
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf } from './economy.js';
import { groupsOf, recOf, whereIs, placeTo } from './causes.js';
import { mayorOf } from './mayor.js';
import { FI, FOYER, znOf } from './zone_state.js';
import { inLand } from './zone_words.js';
import { loopOf, loopAt, homeOf, lossOf } from './zone_ledger.js';
import { holderOf, foyerName } from './foyer.js';

const FL = MATH_CAPS.FLAGS, N = {}, PREY = { band: ['bandit', 'brigands'], hold: ['bandit', 'hors-la-loi'], pack: ['wolf', 'loups'], bear: ['bear', 'ours'] };
export const BOUNTY = Object.freeze({ loss: 90, purse: 60, part: 0.3, head: 11, share: 0.2, min: 18, reach: 170, max: 2, wait: 4 }); // pertes (cuivres) qui font afficher ; caisse au moins ; part de la caisse au plus ; par tête ; part des pertes ; primes à la fois ; jours laissés au héros
const [TN, GID, FY, RW, DAY, OUT] = [0, 1, 2, 3, 4, 5];
export const bountiesOf = (s) => (loopAt(s) ? loopAt(s).b.map((b) => ({ town: b[TN], grp: b[GID], foyer: b[FY], rw: b[RW], day: b[DAY], out: !!b[OUT] })) : []);

function culprit(s, Z, I, T, gid) { // celui qui a frappé, s'il tient un foyer ; sinon le foyer actif le plus proche
  const i = homeOf(s, gid); if (i >= 0 && I.G.has(gid) && PREY[recOf(s, gid).k]) return i; let b = -1, bd = BOUNTY.reach;
  Z.f.forEach((F, j) => { const { g, r } = holderOf(s, j, I), d = Math.hypot(F[FI.X] - T.x, F[FI.Y] - T.y); if (g && r && PREY[r.k] && F[FI.ST] === FOYER.LIVE && d < bd) { bd = d; b = j; } });
  return b;
}

const settled = (Q, b) => { const r = Q.t[b[TN]]; if (r && (r[1] === b[GID] || r[1] < 0)) delete Q.t[b[TN]]; }; // l'affaire est réglée : le bourg n'en veut pas au foyer voisin
export function stepBounties(s, Z, t, I) { // chaque jour : les primes éteintes tombent, celles qui s'imposent s'affichent
  const Q = loopOf(s); let k = 0;
  Q.b = Q.b.filter((b) => { const g = I.G.get(b[GID]); if ((g && g.n) || b[OUT]) return true; znOf.tell(s, 'bounty', Z.f[b[FY]][FI.Z], { on: 0, town: b[TN], grp: b[GID], rw: b[RW] }); settled(Q, b); return false; });
  for (const T of SETTLEMENTS) {
    const v = lossOf(s, T.id); if (!(T.r > 0) || v < BOUNTY.loss || Q.b.length >= BOUNTY.max || Q.b.some((b) => b[TN] === T.id)) continue;
    const e = townOf(s, T.id); if (!e || e.c < BOUNTY.purse) continue; const i = culprit(s, Z, I, T, Q.t[T.id][1]); if (i < 0) continue;
    const g = holderOf(s, i, I).g; if (Q.b.some((b) => b[GID] === g.id)) continue;
    const rw = Math.max(BOUNTY.min, Math.min(Math.floor(e.c * BOUNTY.part), Math.round(g.n * BOUNTY.head + v * BOUNTY.share)));
    Q.b.push([T.id, g.id, i, rw, t.d, 0]); if (s.wt && s.wt.nd) s.wt.nd.d = -1; k++;
    znOf.tell(s, 'bounty', Z.f[i][FI.Z], { on: 1, town: T.id, grp: g.id, rw, i, x: g.x, y: g.y });
  }
  return k;
}
// Une troupe revient avec la preuve : la caisse paie ce qu'elle peut, la prime est décrochée.
export function closeBounty(s, town, gid) { const Q = loopOf(s), j = Q.b.findIndex((b) => b[TN] === town && b[GID] === gid); if (j < 0) return 0; const rw = Q.b[j][RW]; settled(Q, Q.b[j]); Q.b.splice(j, 1); if (s.wt && s.wt.nd) s.wt.nd.d = -1; return rw; }

function voice(s, id) { // qui parle au nom de la caisse : le maire, sinon le notable du lieu
  const m = mayorOf(s, id); if (m >= 0) return m; let best = -1, bv = -1;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town !== id || e.site !== undefined || e.grp !== undefined || e.follow) continue; const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.HOSTILE | FL.BEAST | FL.PLAYER)) !== FL.ALIVE || (n.ageLife & 7) < 3) continue; const v = (e.job === 'innkeeper' ? 400 : e.job === 'merchant' ? 300 : 0) + Math.min(200, n.copper); if (v > bv) { bv = v; best = i; } }
  return best;
}
// Les primes, comme des besoins du bourg (world_quests.needsOf). La troupe partie, il n'y a plus rien à prendre.
export function bountyNeeds(s) {
  const Q = loopAt(s); if (!Q || !Q.b.length) return []; const I = groupsOf(s), out = [];
  for (const b of Q.b) {
    const g = I.G.get(b[GID]), r = recOf(s, b[GID]), p = r && PREY[r.k], giver = b[OUT] || !g || !p ? -1 : voice(s, b[TN]); if (giver < 0) continue;
    const h = homeOf(s, b[GID]), F = s.w.zn.f[h < 0 ? b[FY] : h], lair = h < 0 ? '' : foyerName(s, h), at = whereIs(g.x, g.y).text, T = SETTLEMENTS[b[TN]]; // ils ont pu changer de gîte depuis (zone_move.js)
    out.push({ id: `prime:${b[TN]}:${b[GID]}`, k: r.k === 'pack' ? 'pack' : r.k === 'bear' ? 'bear' : 'band', src: 1, town: b[TN], giver, kind: 'hunt', key: p[0], n: g.n, x: Math.round(g.x), y: Math.round(g.y), rw: b[RW], pay: 'town', ti: `Prime ${placeTo(T.name)}`,
      say: `${g.n > 1 ? `Ces ${g.n} ${p[1]} nous saignent` : 'Il nous saigne'} : ${Math.round(lossOf(s, b[TN]))} cuivres de pertes ces derniers jours. ${h < 0 ? `Dernière trace : ${at}` : `Leur foyer : ${lair}, ${inLand(s, F[FI.Z])}${at.includes(lair) ? '' : ` ; dernière trace ${at}`}`}. La caisse du bourg paie ${b[RW]} cuivres à qui en vient à bout.` });
  }
  return out;
}
