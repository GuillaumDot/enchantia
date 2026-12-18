// www/src/sewing.js — Tendons, fil et aiguille au service du corps (pur, 0 DOM/Three/aléa). Toute bête à peau dépecée donne aussi ses
// tendons (héros et chasseurs du pays : même geste, combat.butcherCarcass) ; on les bat et on les file en fil solide (surv_items.js).
// Avec une aiguille et un brin de fil, on recoud une plaie ouverte : elle se referme d'un cran tout de suite, ne saigne plus et guérit
// ensuite comme pansée ; une aiguille d'os casse parfois. Les accrocs des habits se recousent au fil (wounds.mendMarks, MARK.thread).
//   sinewYield (crochet butcherCarcass.more) ; stitchNeed(s, i) ; stitchWound(s, i, by) ; stepStitch (compagnons, chaque heure).
import { getNpc, setNpc, hash2D } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { marksOf, putMarks, ZONE_FR } from './wounds.js';

const N = {}, FL = MATH_CAPS.FLAGS;
export const SEW = Object.freeze({ snap: 8, pain: 6 }); // une aiguille d'os sur snap casse ; fatigue d'une suture (on serre les dents)
const SKINNED = /^(hide|pelt)$/;

// Crochet combat.butcherCarcass.more : la bête dépecée avait une peau ? ses tendons (2 sur une grande bête). Modifie loot et le sac.
export function sinewYield(s, a, d, loot, e) {
  if (!Object.keys(loot).some((k) => SKINNED.test(k))) return 0;
  const n = (d.stage | 0) >= 2 ? 2 : 1; loot.sinew = n; e.inv.sinew = (e.inv.sinew | 0) + n;
  return n;
}

// La plaie à recoudre sur i : zone de la plus grave plaie ouverte (2 ou plus), -1 sinon.
export function stitchNeed(s, i) {
  const m = marksOf(s.ext[i], {}); let z = -1;
  for (let k = 0; k < 6; k++) if (m.cut[k] >= 2 && (z < 0 || m.cut[k] > m.cut[z])) z = k;
  return z;
}
// by recoud la pire plaie de i (aiguille et fil pris au sac de by). { ok, z, text } ; reason : none | needle | thread.
export function stitchWound(s, i, by = i) {
  const z = stitchNeed(s, i); if (z < 0) return { ok: false, reason: 'none', text: 'Aucune plaie à recoudre.' };
  const inv = (s.ext[by] || {}).inv || {};
  if (!(inv.needle > 0)) return { ok: false, reason: 'needle', text: 'Il te faut une aiguille.' };
  if (!(inv.thread > 0)) return { ok: false, reason: 'thread', text: 'Il te faut du fil.' };
  inv.thread--; if (!inv.thread) delete inv.thread;
  const snap = (hash2D(i * 31 + by, s.tick, s.seed ^ 0x5e3) >>> 0) % SEW.snap === 0; if (snap) { inv.needle--; if (!inv.needle) delete inv.needle; }
  const e = s.ext[i], m = marksOf(e, {}); m.cut[z]--; m.band[z] = 1; putMarks(e, m);
  const n = getNpc(s, i, N); setNpc(s, i, { injuryFlags: n.injuryFlags & ~32, fatigue: Math.min(255, n.fatigue + SEW.pain) });
  s.events.push({ t: 'mark', idx: i, k: 'stitch', z, by, tick: s.tick });
  return { ok: true, z, text: `${by === i ? 'Tu serres les dents et recouds ta plaie' : 'Tu recouds sa plaie'} (${ZONE_FR[z]}).${snap ? ' L\'aiguille casse au dernier point.' : ''}` };
}

// Chaque heure, hors combat : un compagnon qui a aiguille et fil recoud sa pire plaie, sinon celle du héros ou d'un autre compagnon
// à une case (le même geste que le héros, stitchWound). Une suture par heure et par couseur. Retourne le nombre de points posés.
export function stepStitch(s) {
  if (s.combat || s.playerIdx < 0) return 0;
  const P = s.playerIdx, p = getNpc(s, P, {}), mates = []; let k = 0;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.follow && !e.tamed) mates.push(i); }
  for (const i of mates) {
    const v = s.ext[i].inv; if (!v || !(v.needle > 0) || !(v.thread > 0)) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.BEAST) continue;
    const near = (j) => { const o = j === P ? p : getNpc(s, j, {}); return o.bitFlags & FL.ALIVE && Math.max(Math.abs(o.gridX - n.gridX), Math.abs(o.gridY - n.gridY)) <= 1; };
    const t = stitchNeed(s, i) >= 0 ? i : [P, ...mates].find((j) => j !== i && stitchNeed(s, j) >= 0 && near(j));
    if (t !== undefined && stitchWound(s, t, i).ok) k++;
  }
  return k;
}
