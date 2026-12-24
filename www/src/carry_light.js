// www/src/carry_light.js — Éclairer (pur, 0 DOM ni aléa) : personne ne marche à tâtons. Qui doit traverser le noir (rentrer de la place,
// courir voir ce bruit, mener sa charrette) prend de quoi s'éclairer : une torche du bûcher, la lanterne de la maison pour qui en a les
// moyens ; deux voisins qui font route ensemble n'en allument qu'une. Rentré chez soi, au jour, près d'un feu, on la souffle et on la
// range. Qui se cache (stance.js), qui se glisse (infiltrate.js), le brigand à l'affût restent dans le noir. Dans l'escouade, un compagnon
// éclaire le chemin du héros la nuit, et souffle sa flamme dès que le chef se baisse ou allume la sienne.
// La flamme elle-même (usure, pluie, qui la voit) : light.js. s.wt.clt : Map être -> 'torch' | 'lantern' prêtée par le logis, ou 'own'
// (la sienne) ; ext.lq (1 torche, 2 lanterne) garde le prêt dans la sauvegarde : relu, il se rend quand même (kindle.back).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { transientOf } from './climate.js';
import { ambient, lightAt, litOf, lightTorch } from './light.js';
import { fireNear } from './beast_mood.js';
import { isSentryKind, onWatch } from './ward.js';
import { townTake } from './economy.js';
import { npcRole } from './npc_look.js';
import { mates, orderOf } from './squad.js';
import { sneaking } from './perceive.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M;
// dark : sous ce jour-là on s'éclaire ; day : au-dessus, on souffle ; here : la case est sombre ; far : cases à faire pour que ça vaille la
// peine ; share : cases où la flamme du voisin suffit ; most : flammes portées à la fois autour du héros ; wood : bois du bourg pour une torche
export const CARRY = Object.freeze({ dark: 0.4, day: 0.5, here: 0.25, far: 4, share: 3, most: 9, wood: 0.2, mate: 9, wait: 40 });
const WELL_OFF = /^(merchant|priest|mayor|smith|scholar|king|consort|prince)$/;
const LQ = [, 'torch', 'lantern'], lent = (s) => { const T = transientOf(s); return T.clt || (T.clt = new Map()); };
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));

// i allume ce qu'il a ; sinon ce que son logis lui prête (une torche coûte du bois au bourg). Vrai s'il éclaire.
export function kindle(s, i) {
  if (litOf(s, i)) return true; const e = s.ext[i]; if (!e) return false; const inv = e.inv || (e.inv = {}), storm = s.weather === 3;
  if ((inv.lantern | 0) < 1 && ((inv.torch | 0) < 1 || storm)) {
    if (e.follow || (e.town === undefined && e.cart === undefined)) return false;
    const k = WELL_OFF.test(npcRole(getNpc(s, i, N), e)) || e.cart !== undefined ? 'lantern' : 'torch'; if (k === 'torch' && (storm || !townTake(s, e.town, 'wood', CARRY.wood))) return false;
    inv[k] = (inv[k] | 0) + 1; e.lq = LQ.indexOf(k); lent(s).set(i, k);
  } else if (!lent(s).has(i)) lent(s).set(i, 'own');
  return !!((inv.lantern | 0) > 0 && !(e.lo !== undefined && e.lo < 60 && !(inv.oil > 0)) ? lightTorch.lantern(s, i) : lightTorch(s, i)).ok;
}
// Au chargement (sneak_life.js) : qui tient un prêt du logis.
kindle.back = (s) => { let c = 0; s.ext.forEach((e, i) => { if (e && e.lq && !lent(s).has(i)) { lent(s).set(i, LQ[e.lq]); c++; } }); return c; };
// i souffle sa flamme ; ce qu'il tenait du logis y retourne (rien ne pèse sur la sauvegarde).
export function snuff(s, i) {
  const e = s.ext[i]; if (!e) return false; const was = litOf(s, i); if (was) { if (e.lk) lightTorch.lantern(s, i); else lightTorch(s, i); }
  const L = lent(s), k = L.get(i); if (!k) return was; L.delete(i); if (k === 'own') return was; delete e.lq;
  if (e.inv && e.inv[k] > 0 && --e.inv[k] <= 0) delete e.inv[k]; if (k === 'torch') delete e.tl; else delete e.lo;
  return was;
}

// Marche-t-il dans le noir, dehors ? (r : sa routine) Le guetteur de faction a déjà sa lanterne (ward_watch.js).
function needs(s, i, n, e, r) {
  if (e.lg && r && r.in) return false; // couché à l'auberge
  if (e.cart !== undefined && e.cart > 0) return true; // le roulier de nuit
  if (!r || s.tick - (r.seen | 0) > 20 || r.in || r.act === 'sleep' || isSentryKind(r.kind) || onWatch(s, i, n)) return false;
  const left = cheb(n, r.tx, r.ty); return left >= (litOf(s, i) ? 1 : CARRY.far);
}
function squadLight(s, p, dark) { // un compagnon ouvre la marche avec la lumière
  const T = transientOf(s), m = T.cml, low = (p.posture | 0) % 3 > 0 || sneaking(s, s.playerIdx), want = dark && !low && !s.combat && !litOf(s, s.playerIdx);
  if (m !== undefined) {
    if (!litOf(s, m) || !(s.ext[m] && s.ext[m].follow)) { delete T.cml; T.cmt = s.tick + CARRY.wait; } // éteinte, ou parti
    else if (!want && !s.combat) { snuff(s, m); delete T.cml; T.cmt = s.tick + CARRY.wait; s.events.push({ t: 'mate_light', idx: m, on: 0, why: low ? 'hide' : litOf(s, s.playerIdx) ? 'hero' : 'day', tick: s.tick }); }
    return;
  }
  if (!want || (T.cmt | 0) > s.tick) return;
  const M = mates(s); if (M.some((i) => litOf(s, i))) return;
  for (const i of M) {
    const n = getNpc(s, i, N), inv = s.ext[i].inv || {}, o = orderOf(s, i); if (n.bitFlags & (FL.BEAST | FL.ASLEEP | FL.COMBAT) || (o !== 'follow' && o !== 'defend') || cheb(n, p.gridX, p.gridY) > CARRY.mate || !(inv.torch > 0 || inv.lantern > 0)) continue;
    if (kindle(s, i)) { T.cml = i; s.events.push({ t: 'mate_light', idx: i, on: 1, why: '', tick: s.tick }); return; }
  }
  T.cmt = s.tick + 300; // personne n'a de quoi : on redemandera plus tard
}

// Une fois par seconde (sneak_life.js), autour du héros. Rend le nombre de flammes portées par des passants.
export function stepCarry(s) {
  if (s.tick % 10 || s.playerIdx < 0) return 0;
  const sky = ambient(s), p = getNpc(s, s.playerIdx, P), px = p.gridX, py = p.gridY; squadLight(s, p, sky < CARRY.dark && lightAt(s, px, py) < CARRY.here);
  const L = lent(s); if (sky >= CARRY.day) { for (const i of [...L.keys()]) snuff(s, i); return 0; }
  const lit = [], d = s.dv; let c = 0;
  for (const i of [...L.keys()]) { const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || cheb(n, px, py) > NEAR + 6) snuff(s, i); }
  for (let i = 0, b = 0; i < s.npcCount; i++, b += 64) {
    if (i === s.playerIdx || Math.abs(d.getInt16(b + 6, true) - py) > NEAR || Math.abs(d.getInt16(b + 4, true) - px) > NEAR) continue;
    const e = s.ext[i]; if (!e || e.follow || e.tamed) continue; const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.BEAST | FL.HOSTILE | FL.ASLEEP | FL.COMBAT)) !== FL.ALIVE || (n.ageLife & 7) < 3) continue;
    const r = s.rt && s.rt[i], hid = (n.posture | 0) % 3 > 0 || sneaking(s, i) || (s.react && s.react[i] && s.react[i].act === 'hide'), on = litOf(s, i), go = !hid && needs(s, i, n, e, r);
    if (on) {
      if (hid || !go) { const t = (r && r.lz) | 0; if (hid || !r || r.in || (t && s.tick - t > CARRY.wait && (fireNear(s, n.gridX, n.gridY) || cheb(n, r.hx, r.hy) <= 1))) { snuff(s, i); if (r) r.lz = 0; continue; } if (r && !t) r.lz = s.tick; } else if (r) r.lz = 0;
      lit.push([n.gridX, n.gridY]); c++; continue;
    }
    if (!go || sky >= CARRY.dark || c >= CARRY.most || lit.some((q) => cheb(n, q[0], q[1]) <= CARRY.share) || lightAt(s, n.gridX, n.gridY) >= CARRY.here || fireNear(s, n.gridX, n.gridY)) continue;
    if (kindle(s, i)) { lit.push([n.gridX, n.gridY]); c++; }
  }
  return c;
}
