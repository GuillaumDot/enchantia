// www/src/thirst_road.js — La gourde de ceux qui vivent dehors (pur, 0 DOM/Three/aléa). Héros et habitants, même loi : qui part loin
// de son puits emporte de l'eau dans une gourde en peau, y boit une gorgée quand la gorge se serre, la remplit à la rivière ou au puits.
// Les gens de route (rouliers, soldats, éclaireurs, chasseurs, bûcherons, pêcheurs, gens des lieux isolés, brigands, compagnons) ont
// la leur, déduite de leur vie comme leur tenue de métier ; son niveau est transitoire (s.wt.sk, pleine au premier regard, comme les
// cruches), une gourde achetée ou ramassée vit dans le sac (waterskin_N, surv_items.js). Gourde vide et gorge sèche : au camp, on boit
// au tonneau ; le roulier fait le détour par la source proche ; les autres y marchent (but « trek », geste « well » de water_goals).
// Qui n'a pas de gourde vit comme avant (réserves). À sa mort, sa gourde reste sur lui : on la trouve en fouillant la dépouille.
//   skinOf(s, i) -> { n, water, kit } ; sipSkin / refillSkins ; quenchRoad (crochet stepBody.quench) ; stepRoadWater (compagnons).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { transientOf } from './climate.js';
import { tradeOf } from './livelihood.js';
import { SITES } from './settle_sites.js';
import { wellNear, waterNear, drawWater } from './wells.js';
import { HOME, homeOf, atHome } from './water_home.js';
import { SKIN, skinsIn, sipFrom, fillIn, skinKey } from './surv_items.js';

const FL = MATH_CAPS.FLAGS, N = {}, L = {}, E0 = Object.freeze({});
export const ROAD = Object.freeze({ src: 3, detour: 12, camp: 6, lend: 4, well: 0.025 }); // cases : source à portée de main, détour du roulier, tonneau du camp, gourde prêtée ; seau par gorgée
const OUT = /^(hunter|scout|logger|soldier|fisher)$/; // métiers qui passent la journée loin du puits
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const lv = (s) => { const T = transientOf(s); return T.sk || (T.sk = new Map()); };

// A-t-il une gourde de route (déduite de sa vie) ? dead : pour sa dépouille.
export function kitSkin(s, i, n = getNpc(s, i, N), e = s.ext[i], dead = false) {
  const f = n.bitFlags; if (!e || f & (FL.BEAST | FL.PLAYER) || (!dead && !(f & FL.ALIVE)) || (n.ageLife & 7) < 3 || e.tamed) return false;
  return e.cart !== undefined || !!e.go || !!e.follow || e.site !== undefined || e.unit !== undefined || !!(f & FL.HOSTILE) || OUT.test(tradeOf(s, i, n, e));
}
// Ses gourdes : { n, water (gorgées), kit (la gourde de route, sans gourde au sac) }.
export function skinOf(s, i, n = getNpc(s, i, N), e = s.ext[i] || E0) {
  const r = skinsIn(e.inv); if (r.n) return { n: r.n, water: r.water, kit: false };
  if (!kitSkin(s, i, n, e)) return { n: 0, water: 0, kit: false };
  const M = lv(s); return { n: 1, water: M.has(i) ? M.get(i) : SKIN.cap, kit: true };
}
// Une gorgée (gourde du sac d'abord). true si bu ; la soif, c'est à l'appelant.
export function sipSkin(s, i, n = getNpc(s, i, N), e = s.ext[i] || E0) {
  if (sipFrom(e.inv)) return true;
  const k = skinOf(s, i, n, e); if (!k.kit || k.water < 1) return false;
  lv(s).set(i, k.water - 1); return true;
}
// Remplit ses gourdes (au plus max gorgées). Retourne les gorgées versées.
export function refillSkins(s, i, n = getNpc(s, i, N), e = s.ext[i] || E0, max = 1e9) {
  const k = skinOf(s, i, n, e); if (!k.n) return 0;
  if (!k.kit) return fillIn(e.inv, max);
  const g = Math.min(max, SKIN.cap - k.water); if (g > 0) lv(s).set(i, k.water + g); if (k.water + g >= SKIN.cap) lv(s).delete(i);
  return Math.max(0, g);
}
// Une source à r cases de (x, y) : eau vive, ou puits ni vide ni condamné. { w } (puits) ou { w: null } (eau vive), sinon null.
export function sourceNear(s, x, y, r) {
  const w = wellNear(s, x, y, r, 0.5); if (w) return { w };
  return waterNear(s, x, y, r) ? { w: null } : null;
}
function fill(s, i, n, e, src) { // boire tout son soûl et remplir ses gourdes à la source
  const g = refillSkins(s, i, n, e); if (src && src.w && g) drawWater(s, src.w, g * ROAD.well); if (src && !src.w && waterNear.sip) waterNear.sip(s, i, n.gridX, n.gridY, ROAD.src + 2); // l'eau du fleuve souillé
  if (g) s.events.push({ t: 'skin_fill', idx: i, n: g, well: src && src.w ? src.w.id : -1, tick: s.tick });
  return 0;
}
function atCamp(s, i, n, e) { // à son gîte : le tonneau du camp, la réserve de l'ermitage
  const h = e.home || e.den; if (h && cheb(n.gridX, n.gridY, h[0], h[1]) <= ROAD.camp) return true;
  if (e.site === undefined) return false;
  const t = SITES.find((q) => q.key === e.site); return !!t && cheb(n.gridX, n.gridY, Math.round(t.x), Math.round(t.y)) <= ROAD.camp * 2;
}

// Crochet body.human (stepBody.quench), posé par-dessus celui du foyer (water_home.quench) : la soif d'un habitant après une heure.
export function quenchRoad(s, i, n, e, t) {
  const prev = quenchRoad.prev, H = homeOf(s, i, e), old = () => (prev ? prev(s, i, n, e, t) : t >= 96 ? 0 : t);
  if (H && atHome(s, i, n, e)) return old(); // chez lui : la cruche
  const k = skinOf(s, i, n, e); if (!k.n) return old(); // sans gourde : comme avant (le foyer, sinon ses réserves)
  if (t >= SKIN.sip) { const src = sourceNear(s, n.gridX, n.gridY, ROAD.src); if (src) return fill(s, i, n, e, src); } // à deux pas de l'eau : il boit et remplit
  if (t >= SKIN.sip && sipSkin(s, i, n, e)) { t = Math.max(0, t - SKIN.gulp); s.events.push({ t: 'skin_sip', idx: i, tick: s.tick }); }
  if (!H && t >= HOME.thirsty && skinOf(s, i, n, e).water < 1) {
    if (atCamp(s, i, n, e)) return fill(s, i, n, e, null); // au camp : le tonneau
    if (e.cart !== undefined) { const src = sourceNear(s, n.gridX, n.gridY, ROAD.detour); if (src) return fill(s, i, n, e, src); } // le roulier fait le détour
  }
  return Math.min(HOME.cap, t); // le reste : il marche jusqu'à l'eau (trek), ou il endure
}

// But (chooseGoal.more) : gourde vide, gorge sèche, ni foyer ni cruche : aller boire et remplir à la source la plus proche.
export function trekGoal(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i]; if (!e || n.thirst < HOME.thirsty || homeOf(s, i, e)) return null;
  const k = skinOf(s, i, n, e); if (!k.n || k.water >= 1) return null;
  return { k: 'trek', sc: 52 + (n.thirst - HOME.thirsty) / 2, S: [{ k: 'well', n: 0 }] };
}
// Geste « well » (runStep.more), par-dessus celui de water_goals : qui a puisé ou bu remplit aussi ses gourdes.
export function wellFill(s, i, m, st, now, n, e, near) {
  const r = wellFill.prev(s, i, m, st, now, n, e, near);
  if (r === 1) fill(s, i, getNpc(s, i, L), s.ext[i] || E0, null); // le seau vient d'être tiré : de quoi remplir aussi la gourde
  return r;
}
export const trekLine = (m) => (m.k === 'trek' ? 'Ma gourde est à sec : je vais à l\'eau.' : '');

// Chaque heure : les compagnons boivent à leur gourde, sinon à celle du chef s'il est à deux pas ; à l'eau, ils remplissent.
export function stepRoadWater(s) {
  let k = 0; const P = s.playerIdx;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !e.follow || e.tamed) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.BEAST) continue;
    const src = sourceNear(s, n.gridX, n.gridY, ROAD.src);
    if (src) { if (skinOf(s, i, n, e).water < SKIN.cap) { fill(s, i, n, e, src); k++; } continue; }
    if (n.thirst < SKIN.sip) continue;
    if (sipSkin(s, i, n, e)) { setNpc(s, i, { thirst: Math.max(0, n.thirst - SKIN.gulp) }); s.events.push({ t: 'skin_sip', idx: i, tick: s.tick }); k++; continue; }
    const p = P >= 0 ? getNpc(s, P, L) : null, pe = P >= 0 ? s.ext[P] : null;
    if (p && pe && cheb(p.gridX, p.gridY, n.gridX, n.gridY) <= ROAD.lend && sipFrom(pe.inv)) { setNpc(s, i, { thirst: Math.max(0, n.thirst - SKIN.gulp) }); s.events.push({ t: 'skin_share', idx: i, from: P, tick: s.tick }); k++; }
  }
  return k;
}

// Sa gourde de route sur sa dépouille (ground.stripCorpse.keys) : { waterskin_N: 1 } ou {}.
export function corpseSkin(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i]; if (!e || skinsIn(e.inv).n || !kitSkin(s, i, n, e, true)) return {};
  const M = lv(s), w = M.has(i) ? M.get(i) : SKIN.cap; M.delete(i);
  return { [skinKey(w)]: 1 };
}
// Se voit-elle à sa hanche ? (carry.carryOf.more)
export const beltSkin = (s, i, n, e) => !(n.bitFlags & FL.PLAYER) && !skinsIn(e && e.inv).n && kitSkin(s, i, n, e);
