// www/src/barracks.js — La vie de caserne (pur, 0 DOM/Three/aléa). Chaque soldat du roi a un grade : recrue (les douze premiers jours),
// soldat, sergent (un pour quatre hommes, le plus aguerri, puis le plus ancien), capitaine (army.js) ; au-dessus, le maire du bourg
// (mayor.js) et le roi. La solde suit le grade. Chaque jour la troupe s'exerce dans la cour de sa caserne (drill.js) : l'exercice
// fait monter le soldat d'un niveau tous les quelques jours, jusqu'au plafond de son grade, et sa main se fait à son arme (knack.js).
// Les miliciens du bourg (ext.guet) s'exercent avec eux. La nuit, chacun a son lit dans le dortoir : ceux de la première et de la
// seconde veille partagent le même (l'un se lève quand l'autre se couche : lits chauds), la garde de jour a les autres.
// Sauvegardé : ext.sgt (sergent), ext.enl (jour d'engagement), ext.drl (séances depuis le dernier niveau), ext.kn (knack.js).
// Transitoire : s.bkb { pièce: { d, m: Map(idx -> case du lit) } }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { roomSpots } from './interiors.js';
import { knackUse, KN } from './knack.js';

const FL = MATH_CAPS.FLAGS, N = {}, K = {};
// green : jours de recrue ; per : hommes par sergent ; step : séances pour un niveau (+ niveau / 4) ; cap : niveau atteint par
// l'exercice selon le grade ; pay : solde du jour selon le grade (recrue, soldat, sergent, capitaine) ; pts : points de main par séance.
export const BARRACKS = Object.freeze({ green: 12, per: 4, step: 2, cap: [7, 11, 13, 15], pay: [2, 3, 4, 6], pts: 4, hp: 5 });
export const GRADE_FR = Object.freeze(['recrue', 'soldat', 'sergent', 'capitaine']);
const BUSY = FL.DEAD | FL.PRISON | FL.CARCASS | FL.GHOST;
const alive = (s, i) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, K).bitFlags & FL.ALIVE) && !(K.bitFlags & BUSY);
const unitOfE = (s, e) => { const R = s.w && s.w.rk; return R && e && e.unit !== undefined ? R.u[e.unit] || null : null; };

// Grade de i : 0 recrue, 1 soldat, 2 sergent, 3 capitaine ; −1 s'il ne sert pas. Un milicien du bourg est soldat (ou sergent du guet).
export function gradeOf(s, i) {
  const e = s.ext[i]; if (!e) return -1;
  const u = unitOfE(s, e);
  if (u) return u.c === i ? 3 : e.sgt ? 2 : e.enl !== undefined && s.day - e.enl < BARRACKS.green ? 0 : 1;
  return e.guet ? (e.sgt ? 2 : 1) : -1;
}
export const gradeName = (s, i) => { const g = gradeOf(s, i), e = s.ext[i] || {}; return g < 0 ? '' : e.guet && g === 1 ? 'milicien' : e.guet && g === 2 ? 'sergent du guet' : g === 3 && e.unit === 0 ? 'capitaine de la Garde' : GRADE_FR[g]; };
export const wageOf = (s, i) => BARRACKS.pay[Math.max(0, gradeOf(s, i))];

// Les hommes d'une caserne : soldats et miliciens qui y logent (même porte), vivants.
export function lodgersOf(s, door) {
  const out = [];
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && (e.unit !== undefined || e.guet) && e.home && e.home[0] === door[0] && e.home[1] === door[1] && alive(s, i)) out.push(i); }
  return out;
}

// Ses chefs : { grade, name, sgt (sergent qui le drille, −1), cap (capitaine, −1) }.
export function chainOf(s, i) {
  const e = s.ext[i] || {}, g = gradeOf(s, i), u = unitOfE(s, e), out = { grade: g, name: gradeName(s, i), sgt: -1, cap: u && alive(s, u.c) && u.c !== i ? u.c : -1 };
  if (g < 0) return out;
  let best = -1;
  for (let j = 0; j < s.npcCount; j++) { const x = s.ext[j]; if (j === i || !x || !x.sgt || !alive(s, j)) continue; if ((u && x.unit === e.unit) || (!u && x.guet && x.town === e.town)) { if (best < 0 || (x.qt === e.qt && s.ext[best].qt !== e.qt)) best = j; } }
  out.sgt = g >= 2 ? -1 : best;
  if (out.cap < 0 && e.guet && e.town !== undefined) { const R = s.w && s.w.rk; const U = R && R.u.find((v) => v && v.t === e.town && !v.r); if (U && alive(s, U.c)) out.cap = U.c; } // le guet obéit au capitaine de la garnison
  return out;
}

const lv = (s, i) => getNpc(s, i, N).level;
const better = (s, a, b) => lv(s, a) - lv(s, b) || ((s.ext[b].enl ?? -1e4) - (s.ext[a].enl ?? -1e4)) || b - a; // le plus aguerri, puis le plus ancien
// Galons d'une troupe (liste d'hommes vivants, chef exclu) : un sergent pour quatre hommes, dès trois. Rend les promus.
function stripes(s, list, chief, unit, town) {
  const men = list.filter((i) => i !== chief), want = men.length >= 3 ? Math.max(1, Math.floor(men.length / BARRACKS.per)) : 0, up = [];
  if (chief >= 0 && s.ext[chief] && s.ext[chief].sgt) delete s.ext[chief].sgt; // le capitaine n'est plus sergent
  let have = men.filter((i) => s.ext[i].sgt);
  while (have.length > want) { const w = have.sort((a, b) => better(s, a, b))[0]; delete s.ext[w].sgt; have = have.filter((i) => i !== w); }
  const pool = men.filter((i) => !s.ext[i].sgt && gradeOf(s, i) >= 1).sort((a, b) => better(s, b, a));
  while (have.length < want && pool.length) { const i = pool.shift(); s.ext[i].sgt = 1; have.push(i); up.push(i); s.events.push({ t: 'promote', idx: i, grade: 2, unit, town, tick: s.tick }); }
  return up;
}

// L'exercice du jour d'un homme (realm.js, une fois par jour, qu'il soit près du héros ou non) : rend true s'il a pris un niveau.
export function drillDay(s, i, cap) {
  const e = s.ext[i], n = getNpc(s, i, N); if (!e || !(n.bitFlags & FL.ALIVE) || n.bitFlags & BUSY) return false;
  if (!e.kn) e.kn = {};
  knackUse(s, i, (e.gear && e.gear.weapon) || 'fists', BARRACKS.pts, KN.need[3]); // la main se fait à l'arme, jusqu'à « doué » sans maître
  if (n.level >= cap) { delete e.drl; return false; }
  e.drl = (e.drl | 0) + 1;
  if (e.drl < BARRACKS.step + (n.level >> 2)) return false;
  delete e.drl; setNpc(s, i, { level: n.level + 1, maxHp: n.maxHp + BARRACKS.hp, hp: Math.min(n.hp + BARRACKS.hp, n.maxHp + BARRACKS.hp) });
  s.events.push({ t: 'drilled', idx: i, lvl: n.level + 1, tick: s.tick });
  return true;
}

// Le jour de la caserne (realm.js, après l'armée) : galons, exercice des soldats et des miliciens. ro = rosters (army.js). -> { up, lv }.
export function stepBarracksDay(s, R, ro) {
  let up = 0, lvl = 0;
  R.u.forEach((u, k) => { const l = ro[k] || []; up += stripes(s, l, u.c, k, u.t).length; if (u.m) return; for (const i of l) if (drillDay(s, i, BARRACKS.cap[Math.max(0, gradeOf(s, i))])) lvl++; }); // une troupe partie se poster ne s'exerce pas
  const guet = {};
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.guet && e.unit === undefined && e.town !== undefined && alive(s, i)) (guet[e.town] || (guet[e.town] = [])).push(i); }
  for (const t in guet) { up += stripes(s, guet[t], -1, -1, +t).length; for (const i of guet[t]) if (drillDay(s, i, BARRACKS.cap[Math.max(0, gradeOf(s, i))])) lvl++; }
  return { up, lv: lvl };
}

// Le lit de i dans le dortoir rm (npc_routine.goInside) : première et seconde veille partagent un lit, la garde de jour a les siens.
export function bunkFor(s, i, rm) {
  const e = s.ext[i]; if (!e || (e.unit === undefined && !e.guet) || !rm || (rm.type !== 'barracks' && rm.type !== 'prison')) return null;
  const B = s.bkb || (s.bkb = {}); let c = B[rm.id];
  if (!c || c.d !== s.day) {
    const beds = rm.type === 'prison' ? roomSpots(rm, 'bed') : roomSpots.all(rm, 'bed'), L = lodgersOf(s, e.home), A = L.filter((j) => s.ext[j].qt === 0), Bq = L.filter((j) => s.ext[j].qt === 1), C = L.filter((j) => !(s.ext[j].qt === 0 || s.ext[j].qt === 1));
    const m = new Map(), w = Math.max(A.length, Bq.length);
    if (beds.length) { A.forEach((j, k) => m.set(j, beds[k % beds.length])); Bq.forEach((j, k) => m.set(j, beds[k % beds.length])); C.forEach((j, k) => m.set(j, beds[(w + k) % beds.length])); }
    c = B[rm.id] = { d: s.day, m };
  }
  return c.m.get(i) || null;
}

// Ce que dit un soldat de sa caserne : son grade, qui le drille, qui commande.
export function barracksLine(s, i, nameOf) {
  const c = chainOf(s, i); if (c.grade < 0) return '';
  const who = (j) => (j >= 0 ? nameOf(j) : '');
  if (c.grade === 3) return `Je commande ${s.ext[i].unit === 0 ? 'la Garde royale' : 'la garnison'}. Exercice chaque jour dans la cour, et gare à qui s'endort au poste.`;
  if (c.grade === 2) return `Sergent. Je mène l'exercice de mes hommes ; ${c.cap >= 0 ? `je réponds au capitaine ${who(c.cap)}` : 'le capitaine est tombé, je tiens la troupe'}.`;
  const head = c.sgt >= 0 ? `Le sergent ${who(c.sgt)} nous fait suer à l'exercice` : 'On s\'exerce dans la cour', cap = c.cap >= 0 ? `, et le capitaine ${who(c.cap)} commande` : '';
  return c.grade === 0 ? `Je suis encore une recrue. ${head}${cap}.` : `${c.name[0].toUpperCase() + c.name.slice(1)}, et fier de l'être. ${head}${cap}.`;
}
