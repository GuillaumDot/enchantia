// www/src/army.js — L'armée du roi (pur, 0 DOM/Three/aléa). Chaque soldat appartient à une unité (ext.unit) : la Garde royale au
// manoir de Brumeval, puis une garnison par bourg ou poste où des gardes tenaient déjà la porte. Le trésor (crown.js) les paie chaque
// matin ; sans solde, la troupe gronde (mutinerie, unrest.js), puis déserte un homme par jour : le déserteur prend la route en brigand,
// à quelques portées d'arbalète de son ancien poste. Quand le trésor déborde, le conseil comble les rangs avec les mendiants et les
// fauchés du bourg : le sans-abri s'engage. Une menace près d'un bourg gardé (meute, bande) : la garnison va se poster face à elle.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { CROWN, alive, chronicle, crownPay, spawnSubject, manor, freeAt } from './crown.js';
import { outfitNpc } from './outfit.js';
import { wageOf } from './barracks.js';

const FL = MATH_CAPS.FLAGS, N = {}, K = {};
// pay / cap : solde du soldat et du capitaine (cuivres par jour ; la solde suit le grade : barracks.js BARRACKS.pay) ; mutiny / desert : jours sans solde avant la colère et les départs.
export const ARMY = Object.freeze({ pay: 3, cap: 6, mutiny: 4, desert: 6, post: 3, reach: 70 });
const place = (id) => (id >= 100 ? SITES[id - 100] : SETTLEMENTS[id]) || null;
const of = (id) => { const n = (place(id) || {}).name || 'la campagne'; return n.startsWith('Les ') ? 'des ' + n.slice(4) : n.startsWith('Le ') ? 'du ' + n.slice(3) : 'de ' + n; };
export const unitName = (R, uid) => { const u = R.u[uid]; return !u ? '' : u.r ? 'Garde royale' : (place(u.t) || {}).kind === 'city' ? 'Guet ' + of(u.t) : 'Garnison ' + of(u.t); };
const guardLike = (n, e) => e && ((e.cls | 0) & 7) === 0 && n.faction === 1 && !(n.bitFlags & (FL.HOSTILE | FL.BEAST | FL.PLAYER)) && (n.ageLife & 7) >= 3 && !e.follow && !e.hos && e.ost === undefined && e.job !== 'king' && !e.guet; // milicien du bourg (town_life) : payé par la caisse, pas par le roi

// Monde neuf : la Garde royale naît au manoir ; les gardes déjà postés forment les garnisons de leur lieu. Sans effet la seconde fois.
export function installArmy(s, R) {
  if (R.u.length) return R.u;
  const T = SETTLEMENTS[CROWN.seat], bar = T.lots.find((q) => q.loc === 'barracks'), plaza = [Math.round(T.x), Math.round(T.y) + 1];
  R.u.push({ t: CROWN.seat, c: -1, o: 0, n: 0, m: 0, b: 2, r: 1 });
  for (let k = 0; k < 2; k++) {
    const { work: post, wf } = manor.posts()[k];
    const i = spawnSubject(s, post[0], post[1], { level: 11 - k, weapon: 'spear_steel', armor: 'mail_steel',
      ext: { town: T.id, unit: 0, house: bar ? [Math.round(bar.x), Math.round(bar.y)] : undefined, home: bar ? bar.door : post, work: post, wf, hearth: plaza, age: 30 + k * 7 } });
    if (i >= 0 && R.u[0].c < 0) { R.u[0].c = i; s.ext[i].rank = 1; }
  }
  const by = {};
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i], n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || e === undefined || e.unit !== undefined || !guardLike(n, e) || e.town === undefined) continue; (by[e.town] || (by[e.town] = [])).push(i); }
  for (const t of Object.keys(by).map(Number).sort((a, b) => a - b)) {
    const uid = R.u.length, list = by[t]; let cap = list[0];
    for (const i of list) { s.ext[i].unit = uid; if (getNpc(s, i, N).level > getNpc(s, cap, K).level) cap = i; }
    s.ext[cap].rank = 1; R.u.push({ t, c: cap, o: 0, n: 0, m: 0, b: list.length });
  }
  return R.u;
}

// Soldats vivants par unité (un passage sur la population). -> [[idx…], …]
export function rosters(s, R) {
  const out = R.u.map(() => []);
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.unit !== undefined && out[e.unit] && alive(s, i)) out[e.unit].push(i); }
  return out;
}
// Bourgs que le roi protège : { id: soldats à moins d'une demi-journée de marche }. Une garnison couvre son bourg et les hameaux
// alentour (Fort Gardebrume veille sur les Ruchers) ; un bourg hors de portée de toute troupe ne doit rien au roi.
export function heldTowns(R, ro) {
  const h = {};
  R.u.forEach((u, k) => { const G = place(u.t); if (!ro[k].length || !G) return; for (const T of SETTLEMENTS) if (T.r > 0 && Math.hypot(T.x - G.x, T.y - G.y) <= (T.id === u.t ? 1 : ARMY.reach)) h[T.id] = (h[T.id] | 0) + ro[k].length; });
  return h;
}
export const armyCost = (R, ro, s = null) => ro.reduce((a, l, k) => a + (s ? l.reduce((b, i) => b + wageOf(s, i), 0) : l.length * ARMY.pay + (l.length && alive0(R, k, l) ? ARMY.cap - ARMY.pay : 0)), 0); // s : solde selon le grade
const alive0 = (R, k, l) => l.includes(R.u[k].c);

// Solde du matin, unité par unité (la Garde royale d'abord) : une unité est payée entière ou pas du tout ; l'arriéré se paie dès que
// le trésor le peut. Retourne ce qui a été versé et ce qui reste dû.
export function payArmy(s, R, ro) {
  let paid = 0, owed = 0;
  R.u.forEach((u, k) => {
    const l = ro[k]; if (!l.length) { u.o = 0; u.n = 0; return; }
    const due = l.reduce((a, i) => a + wageOf(s, i), 0); // recrue, soldat, sergent, capitaine (barracks.js)
    if (R.c >= due) {
      crownPay(s, R, due); paid += due;
      for (const i of l) setNpc(s, i, { copper: getNpc(s, i, N).copper + wageOf(s, i) });
      if (u.o && R.c >= u.o + due * CROWN.reserve) { const each = Math.floor(u.o / l.length); for (const i of l) setNpc(s, i, { copper: getNpc(s, i, N).copper + each }); crownPay(s, R, u.o); paid += u.o; u.o = 0; u.n = 0; chronicle(s, R, 'arrears', u.t); }
      else if (!u.o) u.n = 0;
    } else { u.o += due; u.n++; for (const i of l) { const n = getNpc(s, i, N); setNpc(s, i, { moral: Math.max(0, n.moral - 12) }); } }
    owed += u.o;
  });
  return { paid, owed };
}

// Le déserteur i quitte son unité : il prend la route en brigand, à l'écart de son ancien poste. Retourne sa tanière.
export function desert(s, R, i) {
  const e = s.ext[i], u = R.u[e.unit], T = place(u ? u.t : e.town) || SETTLEMENTS[0], a = (hash2D(i, s.day, 41) % 628) / 100, d = (T.r || 6) + 16;
  const den = freeAt(s, Math.round(T.x + Math.cos(a) * d), Math.round(T.y + Math.sin(a) * d)), n = getNpc(s, i, N);
  if (u && u.c === i) u.c = -1;
  delete e.unit; delete e.rank; delete e.house; delete e.m0; delete e.sgt; delete e.enl; delete e.drl;
  Object.assign(e, { was: 'soldier', den, work: den, home: den, hearth: den, wf: den });
  setNpc(s, i, { faction: 2, bitFlags: (n.bitFlags & ~FL.CIVIL) | FL.HOSTILE });
  if (s.rt) s.rt[i] = null;
  s.events.push({ t: 'desert', idx: i, town: T.id, x: den[0], y: den[1], tick: s.tick });
  return den;
}

// Le roi engage i dans l'unité uid (mendiant, fauché) : il quitte ses haillons pour la lance, et prend un poste.
export function recruit(s, R, uid, i) {
  const e = s.ext[i], u = R.u[uid], T = place(u.t), n = getNpc(s, i, N), cap = alive(s, u.c) ? s.ext[u.c] : null;
  const bar = T && T.lots ? T.lots.find((q) => q.loc === 'barracks') : null, post = cap && cap.work ? [cap.work[0] + 1, cap.work[1]] : e.work;
  delete e.job; delete e.poor; delete e.w0; delete e.j0;
  Object.assign(e, { cls: 0, unit: uid, work: post, wf: cap ? cap.wf : e.wf, enl: s.day }); // recrue jusqu'à ce qu'il ait fait ses classes (barracks.js)
  if (bar) { e.house = [Math.round(bar.x), Math.round(bar.y)]; e.home = bar.door; }
  setNpc(s, i, { primaryDisc: 0, level: Math.max(n.level, 4), moral: Math.min(255, n.moral + 40) });
  outfitNpc(s, i); // lance, écu, gambison et casque de la garde (outfit.js)
  if (s.rt) s.rt[i] = null;
  s.events.push({ t: 'recruit', idx: i, unit: uid, town: u.t, tick: s.tick });
  return i;
}

// La garnison uid va se poster face à une menace (x, y) pour quelques jours, le capitaine reste au bourg. Retourne le nombre d'hommes partis.
export function guardFrom(s, R, uid, x, y, days, ro) {
  const u = R.u[uid], T = place(u.t); if (!T || u.m) return 0;
  const dx = x - T.x, dy = y - T.y, d = Math.hypot(dx, dy) || 1, k = ((T.r || 4) + 4) / d, px = Math.round(T.x + dx * k), py = Math.round(T.y + dy * k);
  let sent = 0;
  for (const i of ro[uid]) {
    if (i === u.c || sent >= Math.max(1, ro[uid].length >> 1)) continue;
    const e = s.ext[i]; e.m0 = e.work; e.work = freeAt(s, px + (sent % 3) - 1, py + (sent > 2 ? 1 : 0)); e.wf = [x, y]; if (s.rt) s.rt[i] = null; sent++;
  }
  if (sent) { u.m = [px, py, s.day + days]; s.events.push({ t: 'march', unit: uid, town: u.t, x: px, y: py, tick: s.tick }); }
  return sent;
}

// Le jour de l'armée (realm.js, après la paie) : capitaines remplacés, retour des postes, colère et désertions de la troupe impayée,
// recrues quand le trésor le permet (recruits = { uid: [candidats] }). Retourne { deserted, recruited }.
export function stepArmyDay(s, R, ro, flush, recruits = {}) {
  let deserted = 0, recruited = 0;
  R.u.forEach((u, k) => {
    const l = ro[k];
    if (l.length && !l.includes(u.c)) { let c = l[0]; for (const i of l) if (getNpc(s, i, N).level > getNpc(s, c, K).level || (s.ext[i].sgt && !s.ext[c].sgt && getNpc(s, i, N).level >= getNpc(s, c, K).level)) c = i; u.c = c; s.ext[c].rank = 1; delete s.ext[c].sgt; s.events.push({ t: 'promote', idx: c, grade: 3, unit: k, town: u.t, tick: s.tick }); } // un sergent prend la tête à niveau égal
    if (u.m && s.day >= u.m[2]) { for (const i of l) { const e = s.ext[i]; if (e.m0) { e.work = e.m0; delete e.m0; if (s.rt) s.rt[i] = null; } } u.m = 0; }
    if (u.n >= ARMY.desert && l.length > 1) { let w = -1; for (const i of l) if (i !== u.c && (w < 0 || getNpc(s, i, N).level < getNpc(s, w, K).level)) w = i; if (w >= 0) { desert(s, R, w); deserted++; } }
    if (flush && l.length < u.b && recruits[k] && recruits[k].length) { recruit(s, R, k, recruits[k].shift()); recruited++; }
  });
  return { deserted, recruited };
}

// Combien de soldats du roi à moins de r cases de (x, y) (pour les autres domaines : une bande hésite devant une garnison).
export function armyAt(s, x, y, r = 12) {
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.unit === undefined || !alive(s, i)) continue; const n = getNpc(s, i, N); if (Math.abs(n.gridX - x) <= r && Math.abs(n.gridY - y) <= r) k++; }
  return k + (armyAt.more ? armyAt.more(s, x, y, r) : 0); // les épées louées comptent comme la garnison (merc_work.guardsAt)
}
// L'unité du soldat i, pour les dialogues et la fiche : { id, name, cap, n, owed, unpaid, post } ou null.
export function unitOf(s, i) {
  const e = s.ext[i], R = s.w && s.w.rk; if (!e || e.unit === undefined || !R || !R.u[e.unit]) return null;
  const u = R.u[e.unit]; let n = 0; for (let j = 0; j < s.npcCount; j++) { const x = s.ext[j]; if (x && x.unit === e.unit && alive(s, j)) n++; }
  return { id: e.unit, name: unitName(R, e.unit), cap: u.c, n, owed: u.o, unpaid: u.n, post: u.m ? [u.m[0], u.m[1]] : null, captain: u.c === i };
}
