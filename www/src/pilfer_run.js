// www/src/pilfer_run.js — « Au voleur ! » (pur, 0 DOM ni aléa) : ce qui suit un vol. Senti ou vu, le voleur file ; un garde proche, à défaut
// la victime si elle a du cran, court après lui par les rues. Rattrapé : il rend ce qu'il a pris, et le guet applique l'échelle du bourg
// (theft_law.npcCaught) ; échappé, il se cache, mais ceux qui l'ont vu s'en souviennent. Ni vu ni senti : la victime s'en aperçoit plus
// tard, fouille ses poches, se méfie le reste du jour. Le héros qui a vu le geste peut lui parler (pilfer_talk.js).
// Transitoire : s.wt.pfr (poursuites), s.wt.pfm (pas encore découverts), s.wt.pfk (voleur -> ce que le héros sait : { of, L, t }).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { remember } from './memo.js';
import { wary } from './stealth.js';
import { noticed } from './perceive.js';
import { npcCaught } from './theft_law.js';
import { npcRole } from './npc_look.js';
import { willOf } from './mind_will.js';
import { hearNoise } from './patrol.js';
import { wd } from './ward.js';
import { hideNear } from './cover.js';
import { roomAt } from './interiors.js';
import { stoop } from './stance.js';
import { lift, stain } from './pilfer.js';

const FL = MATH_CAPS.FLAGS, N = {}, C = {}, T = {};
// guard : un garde à moins de tant de cases accourt ; brave : cran qu'il faut à la victime pour courir après ; time : pas de poursuite ;
// lose : cases d'avance qui la font abandonner ; late : [pas au moins, étalés sur] avant que la victime s'en aperçoive ; know : pas où le héros s'en souvient
export const RUN = Object.freeze({ guard: 18, brave: 0.5, time: 600, lose: 16, late: [150, 900], know: 14400 });
const st = (s) => { const W = transientOf(s); return W.pfr || (W.pfr = new Map()); };
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const up = (n) => (n.bitFlags & (FL.ALIVE | FL.ASLEEP | FL.COMBAT | FL.PRISON)) === FL.ALIVE;
const knows = (s, i, j, L) => { const W = transientOf(s); (W.pfk || (W.pfk = new Map())).set(i, { of: j, L, t: s.tick }); };
// Ce que le héros sait du voleur i ({ of, L }), ou null.
export function heroKnows(s, i) { const K = s.wt && s.wt.pfk, k = K && K.get(i); if (!k) return null; if (s.tick - k.t > RUN.know) { K.delete(i); return null; } return k; }
heroKnows.drop = (s, i) => { const K = s.wt && s.wt.pfk; if (K) K.delete(i); };

// Le vol a eu lieu (L : ce qui est pris) ou la main a été sentie avant (L null). H : pilfer.handSeen. Tout ce qui s'ensuit.
export function aftermath(s, i, j, L, H, town) {
  const n = getNpc(s, i, N), hero = j === s.playerIdx, x = n.gridX, y = n.gridY, w = H.felt ? j : H.seen.mate ?? (H.seen.length ? H.seen[0] : -1);
  s.events.push({ t: 'pilfer', idx: i, of: j, n: L ? L.n : 0, item: L ? L.item : '', felt: H.felt || H.seen.mate !== undefined ? 1 : 0, seen: H.seen.length, by: w, hero: hero || H.seen.hero ? 1 : 0, x, y, tick: s.tick });
  if (L) stain(s, i, j, town); if (hero) transientOf(s).pfh = s.day; // même manqué, on le laisse tranquille quelques jours
  if (H.seen.hero || (hero && w >= 0)) knows(s, i, j, L);
  if (w >= 0) return cryThief(s, w, i, j, L, town, H.seen);
  if (L) { const W = transientOf(s), h = hash2D(j, s.tick, 0x9f1) >>> 0; (W.pfm || (W.pfm = [])).push({ j, i, L, t: s.tick + RUN.late[0] + h % RUN.late[1] }); }
  return false;
}
// w crie : ceux qui l'ont vu retiennent son visage, quelqu'un court après lui, il détale.
export function cryThief(s, w, i, j, L, town, seen = []) {
  const n = getNpc(s, i, N), x = n.gridX, y = n.gridY;
  if (w !== s.playerIdx) s.events.push({ t: 'pilfer_cry', idx: w, by: i, of: j, x, y, tick: s.tick });
  remember(s, 'theft', i, j, { wit: [w, ...seen].filter((k) => k !== i && k !== j).slice(0, 4), noWit: true }); hearNoise(s, x, y, 12); if (j !== s.playerIdx) wary(s, j, i);
  let c = -1, bd = RUN.guard + 1; for (let k = 0; k < s.npcCount; k++) {
    if (k === i || k === s.playerIdx || !s.ext[k]) continue; const q = getNpc(s, k, C), d = cheb(q, n); if (d >= bd || !up(q) || q.bitFlags & (FL.BEAST | FL.HOSTILE) || (s.rt && s.rt[k] && s.rt[k].in) || npcRole(q, s.ext[k]) !== 'guard' || roomAt.apart(q.gridX, q.gridY, x, y)) continue; bd = d; c = k;
  }
  if (c < 0 && j !== s.playerIdx && up(getNpc(s, j, C)) && willOf(s, j).brave >= RUN.brave) c = j;
  flee(s, i, c, j, L, town); return true;
}
function flee(s, i, c, j, L, town) {
  const n = getNpc(s, i, N), q = getNpc(s, c >= 0 ? c : j, C), a = Math.atan2(n.gridY - q.gridY || 0.01, n.gridX - q.gridX || 0.01), fx = n.gridX + Math.round(Math.cos(a) * 10), fy = n.gridY + Math.round(Math.sin(a) * 10);
  const h = hideNear(s, i, fx, fy, [{ x: q.gridX, y: q.gridY }], { r: 7, min: 6, near: 0, lazy: 0.1 }), e = s.ext[i]; if (e) { delete e.go; delete e.sneak; } if (s.react) delete s.react[i];
  const m = chaseThief.hole ? chaseThief.hole(s, i, q.gridX, q.gridY) : null; if (m) { st(s).set(i, { c, j, L, town, x: m.x, y: m.y, low: 0, hole: m, alt: h || { x: fx, y: fy, low: 0 }, end: s.tick + RUN.time, t0: s.tick }); return; } // une bouche d'égout tout près : il y plonge (drain_crew.js)
  st(s).set(i, { c, j, L, town, x: h ? h.x : fx, y: h ? h.y : fy, low: h ? h.low : 0, end: s.tick + RUN.time, t0: s.tick });
}
// Le héros a montré le voleur du doigt : le garde c se lance. .stop : il a rendu de lui-même, on le laisse.
export function chaseThief(s, i, c, j, L, town) { flee(s, i, c, j, L, town); }
chaseThief.hole = chaseThief.dive = null; // la bouche où plonger, et le plongeon (drain_crew.js)
chaseThief.stop = (s, i) => { const r = runOf(s, i); if (r) over(s, i, r, 'back'); };
export const runOf = (s, i) => (s.wt && s.wt.pfr && s.wt.pfr.get(i)) || null;
// mind.driveNpc.more : le voleur court vers sa cachette.
export function runDrive(s, i) { const r = runOf(s, i); return r ? { act: 'play', tx: r.x, ty: r.y } : null; }

function over(s, i, r, how) {
  st(s).delete(i); if (r.c >= 0) { const W = wd(s); delete W.rally[r.c]; }
  s.events.push({ t: 'pilfer_end', idx: i, by: r.c, of: r.j, how, x: getNpc(s, i, N).gridX, y: N.gridY, tick: s.tick });
}
// Une fois par seconde (sneak_life.js) : les poursuites, puis ceux qui s'aperçoivent qu'on les a volés. Rend le nombre de poursuites.
export function stepRuns(s) {
  const W = s.wt; if (s.tick % 10 || !W || s.combat) return 0; const R = W.pfr;
  if (R && R.size) for (const [i, r] of R) {
    const n = getNpc(s, i, N); if (!up(n) || !(s.rt && s.rt[i])) { over(s, i, r, 'gone'); continue; }
    if (r.hole && chaseThief.dive && chaseThief.dive(s, i, r.hole)) { over(s, i, r, 'away'); continue; } if (r.hole && cheb(n, { gridX: r.x, gridY: r.y }) <= 1) { r.hole = null; r.x = r.alt.x; r.y = r.alt.y; r.low = r.alt.low; } // plus de place en bas : il file se cacher ailleurs
    if (n.gridX === r.x && n.gridY === r.y) stoop(s, i, r.low ? 2 : 1, 40, 'thief'); // tapi dans sa cachette
    const c = r.c >= 0 ? getNpc(s, r.c, C) : null, d = c ? (roomAt.apart(n.gridX, n.gridY, c.gridX, c.gridY) ? 9 : cheb(n, c)) : 99; if (c && !up(c)) { over(s, i, r, 'away'); continue; }
    if (c && d <= 1) { lift.back(s, i, r.j, r.L); const law = npcRole(c, s.ext[r.c]) === 'guard' && r.town >= 0 && r.town < 100; heroKnows.drop(s, i); over(s, i, r, 'caught'); if (law) npcCaught(s, i, r.town); continue; } // la main au collet
    if (s.tick > r.end || (c ? d >= RUN.lose || (s.tick - r.t0 > 150 && d >= 6 && (n.posture | 0) % 3 && !noticed(s, r.c, i)) : s.tick - r.t0 > 200)) { over(s, i, r, 'away'); continue; }
    if (c) { const A = wd(s).rally, o = A[r.c], q = s.rt[r.c]; if (!o || o.x !== n.gridX || o.y !== n.gridY) { A[r.c] = { x: n.gridX, y: n.gridY, t: s.tick + 25 }; if (q) q.act = ''; } else o.t = s.tick + 25; } // il court là où il le voit
  }
  if (W.pfm && W.pfm.length) for (let k = W.pfm.length - 1; k >= 0; k--) {
    const m = W.pfm[k]; if (m.t > s.tick) continue; W.pfm.splice(k, 1); const q = getNpc(s, m.j, T); if (!(q.bitFlags & FL.ALIVE)) continue;
    if (q.bitFlags & FL.ASLEEP) { m.t = s.tick + 600; W.pfm.push(m); continue; } // il dort : au réveil
    if (m.j !== s.playerIdx) wary(s, m.j, -1); s.events.push({ t: 'pilfer_miss', idx: m.j, n: m.L.n, item: m.L.item, x: q.gridX, y: q.gridY, tick: s.tick });
  }
  return R ? R.size : 0;
}
