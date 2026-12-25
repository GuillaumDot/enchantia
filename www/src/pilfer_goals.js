// www/src/pilfer_goals.js — Le but « voler » du cerveau des habitants (pur, 0 DOM ni aléa) : mind_goals le propose à qui la tentation gagne
// (pilfer.temptOf), mind_verbs le mène. Près du héros, on le voit faire : il s'approche l'air de rien, ou, la nuit et à l'écart, se glisse
// d'ombre en ombre (infiltrate.js) ; il se tient dans le dos de sa victime, attend que les regards se détournent, renonce si l'on ne cesse
// de l'observer. Au loin, le même vol se règle en un calcul : le guet du bourg, l'adresse du voleur. La nuit, un voisin sans scrupule
// force la porte d'une maison (burglary.js : stepBurglary.local).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { chooseGoal } from './mind_goals.js';
import { runStep } from './mind_verbs.js';
import { isDark } from './light.js';
import { discLevel, D } from './disciplines.js';
import { wardStrength } from './ward.js';
import { townPay } from './economy.js';
import { traitsOf } from './hero_traits.js';
import { remember } from './memo.js';
import { npcCaught } from './theft_law.js';
import { wary } from './stealth.js';
import { eyesAround } from './cover.js';
import { send, creepOf, drop, backOf } from './infiltrate.js';
import { PILFER, temptOf, markFor, roomFor, handSeen, lift, stain } from './pilfer.js';
import { aftermath } from './pilfer_run.js';
import { thiefRec } from './guild.js';

const FL = MATH_CAPS.FLAGS, N = {}, J = {}, V = {}, RASH = /^(hot|bold|dreamy)$/;
// wait : minutes à guetter le moment ; near : d'où part l'approche ; aware : cases où il remarque qu'on le regarde ; dare : minutes d'attente après quoi il risque un seul regard ; lone : à si peu d'yeux, il se glisse au lieu de marcher ; far : % de prise au loin
export const STEAL = Object.freeze({ wait: 25, near: 6, aware: 5, dare: 10, lone: 2, far: 10, nightMin: 55, gap: 5, pick: 6, gang: 3, trade: 25 }); // gang : jours entre deux maisons forcées quand le bourg a sa faction ; trade : ce que le métier ajoute à la tentation d'un des siens
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

export function stealGoal(s, i, act) {
  const M = chooseGoal.mem(s, i), e = s.ext[i] || {}; if (s.day - (M.steal ?? -9) < (getNpc(s, i, N).hunger >= 190 ? 1 : PILFER.rest) || act === 'work' && (s.minute + i) % 3) return null; // pas deux jours de suite ; à l'ouvrage, on y songe moins
  const t = temptOf(s, i); if (t < PILFER.min || !roomFor(s, e.town)) return null;
  const m = markFor(s, i), v = m ? t + Math.min(40, m.sc) * 0.6 : 0; if (v < PILFER.act) return null; // l'occasion fait le larron
  return { k: 'steal', sc: 36 + v * 0.6, S: [{ k: 'steal', to: m.j, what: m.what, key: m.key }].concat(m.what === 'food' ? [{ k: 'eat', key: m.key }] : []), o: { mem: 'steal' } };
}

function steal(s, i, m, st, now, n, e, near) {
  const j = st.to, q = getNpc(s, j, J), town = e.town ?? -1; if (!(q.bitFlags & FL.ALIVE) || q.bitFlags & FL.COMBAT || (s.rt && s.rt[j] && s.rt[j].in)) { drop(s, i); return -1; }
  if (!near) { const g = runStep.reach(s, i, m, q.gridX, q.gridY, 2); if (g <= 0) return g; return farSteal(s, i, j, st, town); }
  m.tg = j; if (m.sw === undefined) m.sw = now;
  const c = creepOf(s, i);
  if (c) { // il se glisse : on attend de voir
    if (c.st === 'seen' || c.st === 'late') { drop(s, i); s.events.push({ t: 'pilfer_balk', idx: i, by: c.by, of: j, tick: s.tick }); return -1; }
    if (c.st !== 'there' && cheb(n, q) > 1) return 0;
  } else {
    const g = runStep.reach(s, i, m, q.gridX, q.gridY, STEAL.near); if (g <= 0) return g;
    if (cheb(n, q) > 1 && !m.walk) { const E = eyesAround(s, i, 9, j); if (E.length <= STEAL.lone && (isDark(s) || E.length === 0)) { send(s, i, q.gridX, q.gridY, { tg: j, r: 0, time: 700, why: 'thief', bold: RASH.test(traitsOf(s, i).temper.k) ? 1 : 0 }); return 0; } m.walk = 1; }
    if (cheb(n, q) > 1 || !m.back) { const b = backOf(s, i, j); m.tx = b[0]; m.ty = b[1]; m.tr = 0; if (now - m.sw > STEAL.wait * 2) return -1; if (n.gridX !== b[0] || n.gridY !== b[1]) { if (cheb(n, q) > 1 || (m.bt = (m.bt | 0) + 1) < 6) return 0; } m.back = 1; } // dans son dos, l'air de rien
  }
  const H = handSeen(s, i, j), k = traitsOf(s, i).temper.k, rash = RASH.test(k) || n.hunger >= 190, me = getNpc(s, i, V); // il ne connaît que les regards qu'il remarque : les proches ; le rusé sent aussi une bourse bien gardée
  const sees = (w) => cheb(getNpc(s, w, J), me) <= STEAL.aware, eyes = H.seen.filter(sees).length + (H.seen.hero && sees(s.playerIdx) ? 1 : 0) + (H.seen.mate !== undefined ? 1 : 0) + (H.felt && k === 'sly' ? 2 : 0);
  if (eyes > (now - m.sw > STEAL.dare ? 1 : 0) && !(rash && now - m.sw > 8)) { if (now - m.sw < STEAL.wait) return 0; drop(s, i); s.events.push({ t: 'pilfer_balk', idx: i, by: H.seen[0] ?? -1, of: j, tick: s.tick }); return -1; } // trop d'yeux : il attend, puis renonce
  roomFor(s, town, true); s.events.push({ t: 'npc_act', idx: i, kind: 'steal', o: 'steal', sub: st.what, x: q.gridX, y: q.gridY, tick: s.tick });
  const L = H.felt && j === s.playerIdx ? null : lift(s, i, j, st.what, st.key); drop(s, i); if (e.sneak) delete e.sneak; m.tx = undefined;
  if (!L && !H.felt) return -1; aftermath(s, i, j, L, H, town); return L && !H.felt ? 1 : -1;
}
// Au loin : le guet, l'œil de la victime, l'adresse du voleur. Pris, il rend tout et paie.
function farSteal(s, i, j, st, town) {
  const h = hash2D(i, s.day * 24 + j, s.seed ^ 0x57e) >>> 0, g = town >= 0 ? wardStrength(s, town) : 0, p = STEAL.far + g * 3 - discLevel(s, i, D.TRAQUE) / 4; roomFor(s, town, true);
  if (h % 100 < p) { remember(s, 'theft', i, j, { noWit: true }); if (town >= 0 && town < 100) npcCaught(s, i, town); s.events.push({ t: 'pilfer', idx: i, of: j, n: 0, item: '', felt: 1, seen: 0, by: j, far: 1, tick: s.tick }); return -1; }
  const L = lift(s, i, j, st.what, st.key); if (!L) return -1; stain(s, i, j, town); wary(s, j, -1);
  s.events.push({ t: 'pilfer', idx: i, of: j, n: L.n, item: L.item, felt: 0, seen: 0, by: -1, far: 1, tick: s.tick }); return 1;
}

// La nuit (burglary.stepBurglary, une fois par heure) : les voisins qui forcent une porte. -> [[voleur, bourg]], un par bourg au plus, à plusieurs jours d'écart.
export function nightThieves(s, key, last, chance) {
  const best = {}, out = [];
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !(e.town >= 0 && e.town < 100) || e.follow || e.go || e.cart !== undefined) continue; const own = e.grp !== undefined && thiefRec(s, i); if (s.day - (last['t' + e.town] ?? -99) < (own ? STEAL.gang : STEAL.gap) || (own && own.lay > s.day)) continue; // la faction du bourg sort plus souvent qu'un voisin (guild.js)
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.CIVIL) || ((e.inv || {}).lockpick | 0) < 1 && (n.copper | 0) < STEAL.pick) continue;
    const t = temptOf(s, i) + (own ? STEAL.trade : 0); if (t >= STEAL.nightMin && (!best[e.town] || t > best[e.town][1])) best[e.town] = [i, t];
  }
  for (const k in best) {
    if ((hash2D(+k, key, s.seed ^ 0x2b7) >>> 0) % 100 >= chance) continue; const i = best[k][0], e = s.ext[i], inv = e.inv || (e.inv = {});
    if (!(inv.lockpick > 0)) { setNpc(s, i, { copper: (getNpc(s, i, N).copper | 0) - STEAL.pick }); townPay(s, +k, STEAL.pick); inv.lockpick = 1; } // un crochet du forgeron
    last['t' + k] = s.day; out.push([i, +k]);
  }
  return out;
}

export function installPilfer(mindLine) { // une fois par monde ; sans effet la deuxième
  if (!chooseGoal.more.includes(stealGoal)) chooseGoal.more.push(stealGoal); runStep.more.steal = steal;
  mindLine.chain(line);
}
// À « Que fais-tu ? », il ment.
const LIES = ['Moi ? Rien. Je prends l\'air.', 'J\'attends quelqu\'un.', 'Je regarde les gens passer. C\'est interdit ?'];
function line(s, i, m) { return m.k === 'steal' ? LIES[(i + s.day) % LIES.length] : line.prev ? line.prev(s, i, m) : ''; }
