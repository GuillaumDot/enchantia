// www/src/textile_life.js — Les clients du tailleur, vus dans la rue (pur) : celui dont l'habit a fait son temps va à l'atelier dire ce qu'il
// veut et se faire mesurer ; quand c'est cousu, il revient, paie, l'enfile, et on le reconnaît à peine. Buts et gestes du cerveau commun
// (mind_goals.chooseGoal.more, mind_verbs.runStep.more), paroles par npc_cross.cross.say, objets de main en main par l'événement npc_trade
// (duo.js). Loin du héros, tout se fait pareil ; ce que la journée n'a pas permis se règle à minuit (textile_day.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { chooseGoal } from './mind_goals.js';
import { runStep } from './mind_verbs.js';
import { mindLine } from './mind.js';
import { cross } from './npc_cross.js';
import { rankOf } from './knack.js';
import { garb } from './textile.js';
import { rollCall, makersOf, order, deliver, stepTextileDay, shopOf } from './textile_day.js';
import { askLines, getLines, goLine } from './textile_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, FREE = /^(work|wander|social|eat)$/;
// open, close : heures de l'atelier ; min : minutes des mesures, de l'essayage ; far : cases entre un client et son tailleur ; save : chance (%) d'épargner l'étoffe, par rang de couture
export const TXL = Object.freeze({ open: 8, close: 18.5, min: 4, far: 90, save: [0, 0, 0, 20, 40] });
const hh = (s, a, b) => hash2D(a * 977 + b, s.day * 1440 + (s.minute | 0), s.seed | 0) >>> 0;

function garbGoal(s, i, act) { // la course du jour : commander, ou prendre
  const g = FREE.test(act) && rollCall(s).go.get(i), h = s.minute / 60; if (!g || g.done || h < TXL.open || h > TXL.close - 1) return null;
  const to = makersOf(s, g.id).find((j) => j !== i); if (to === undefined) return null;
  const n = getNpc(s, i, N), x = n.gridX, y = n.gridY, w = s.ext[to].work || [getNpc(s, to, N).gridX, N.gridY]; if (Math.max(Math.abs(w[0] - x), Math.abs(w[1] - y)) > TXL.far) return null;
  return { k: 'garb', sc: (g.k === 'get' ? 60 : 50) + ((hash2D(i, s.day, 0xc13) >>> 0) % 8), S: [{ k: 'garb', to }], o: { mem: 'garb' } };
}
function visit(s, i, m, st, now) { // à l'atelier : les mesures, ou l'essayage
  const g = rollCall(s).go.get(i), j = st.to, R = runStep; if (!g || g.done || !(getNpc(s, j, N).bitFlags & FL.ALIVE)) return -1;
  const [x, y] = R.spot(s, j), a = R.reach(s, i, m, x, y, 1); if (a <= 0) return a;
  if (R.busy(m, now, TXL.min)) return 0;
  const h = hh(s, i, j); g.done = 1;
  if (g.k === 'ask') {
    const o = order(s, g.id, g.i, g.code, g.price); if (!o) return -1;
    cross.say(s, i, j, { k: 'garb', ...askLines(s, i, j, g.i, g.code, g.price, o[2], h) }, h); s.events.push({ t: 'measured', idx: i, by: j, code: g.code, tick: s.tick }); return 1;
  }
  const o = shopOf(s, g.id).o.find((q) => q[0] === g.i && q[1] === g.code && q[2] <= 0); if (!o) return -1;
  const c = Math.min(o[4], getNpc(s, i, N).copper | 0); if (!deliver(s, g.id, o)) return -1;
  s.events.push({ t: 'npc_trade', idx: j, from: i, c, item: garb(g.code).key, n: 1, tick: s.tick });
  cross.say(s, j, i, { k: 'garb', ...getLines(s, j, i, g.i, g.code, h) }, h); return 1;
}
function line(s, i, m) { const g = m.k === 'garb' && rollCall(s).go.get(i); return g ? goLine(s, { ...g, who: i }) : line.prev ? line.prev(s, i, m) : ''; }

// Le héros qui coud (Atelier, craft_book) : une main exercée coupe sans perte, il lui reste de l'étoffe.
function spare(s, ev) {
  for (const e of ev) {
    if (e.t !== 'crafted' || !/^cl_/.test(e.out || '') || e.idx !== s.playerIdx || (hh(s, e.idx, s.tick) % 100) >= TXL.save[rankOf(s, e.idx, 'needle')]) continue;
    const v = s.ext[e.idx].inv, k = e.out[4] === '0' ? 'flax' : 'wool'; v[k] = (v[k] | 0) + 1; (s.qnews || (s.qnews = [])).push(`Coupe sans perte : il te reste ${k === 'flax' ? 'une botte de lin' : 'un ballot de laine'}`);
  }
}
// Une fois par monde (sim_core.installSim, après installBarter) : crochets idempotents ; une partie relue retrouve ses places et ses courses.
export function installTextile(s) {
  if (!chooseGoal.more.includes(garbGoal)) chooseGoal.more.push(garbGoal);
  runStep.more.garb = visit; if (mindLine.more !== line && line.prev === undefined) { line.prev = mindLine.more; mindLine.more = line; }
  if (s.taps && !s.taps.includes(spare)) s.taps.push(spare);
  if (SETTLEMENTS.length && s.npcCount > 1) stepTextileDay.wake(s);
  return s;
}
