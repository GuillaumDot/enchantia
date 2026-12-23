// www/src/cart_rescue.js — Le charron sur les routes (pur, 0 DOM/Three/aléa). Un attelage à terre, essieu rompu, que personne n'a pu
// remonter : au bout d'une heure la nouvelle arrive au bourg à charrons le plus proche, qui envoie un homme À PIED par les routes
// (carter.js : les mêmes marcheurs que les relèves), planches du bourg sur l'épaule ; il répare au bord du chemin, se fait payer sur la
// bourse de la charrette et rentre. Personne en deux jours : la charrette est abandonnée. UNE ÉPAVE encore saine vaut mieux
// qu'une charrette neuve : quand les attelages manquent, le bourg y envoie un homme avec un cheval acheté à l'éleveur, mené par la
// longe ; il la remet en état sur place, attelle et prend les guides. Remise en état par le héros (c.ok), il ne lui manque qu'un cheval : le sien s'il
// l'attelle (hitchCart), sinon celui du bourg. État : c.cw (celui qui vient) ; sur lui : e.goal (la charrette), e.fx (1 essieu,
// 2 épave), e.fm (minutes d'ouvrage faites), e.nag (le cheval mené).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf } from './economy.js';
import { addRepute } from './repute.js';
import { wrightOf, horseFor, buyHorse, spawnHorse, horseLv, studs, MAKE } from './cart_make.js';
import { stepWalkers, relieve } from './carter.js';
import { cartsOf, stepCarts } from './caravan.js';
import { steedOf, takeHorse } from './steed.js';
import { roadLen } from './cart_road.js';
import { careStep, doCare, JOB, CARE } from './cart_care.js';

const FL = MATH_CAPS.FLAGS, N = {}, H = {}, PLANK = 6, LOG = 5;
export const RESCUE = Object.freeze({ call: 60, again: 180, lost: 2880, axle: 60, wreck: 120, ok: 20, keep: 20, rep: 4, far: 260 });
// minutes avant que le bourg le sache, avant de redemander, avant d'abandonner ; minutes d'ouvrage du charron : essieu, épave, épave déjà
// remise en état ; caisse gardée par le bourg ; estime rendue au héros qui donne un cheval ; cases au plus du bourg à la charrette.
const alive = (s, i, id) => i >= 0 && i < s.npcCount && !!s.ext[i] && s.ext[i].goal === id && !!s.ext[i].walk && !!(getNpc(s, i, N).bitFlags & FL.ALIVE);

function wrightNear(s, c, pl, lg, coin = 0) { // le bourg à charrons le plus proche qui a de quoi
  let best = null, bd = RESCUE.far;
  for (const T of SETTLEMENTS) { if (!wrightOf(T)) continue; const t = townOf(s, T.id), d = Math.hypot(T.x - c.cx, T.y - c.cy); if (d < bd && t && t.g[PLANK] >= pl && t.g[LOG] >= lg && t.c >= coin) { bd = d; best = T; } }
  return best;
}
// Le bourg envoie un homme à la charrette c. fx : 1 essieu rompu, 2 épave à remettre en route (avec un cheval). Retourne son index ou -1.
export function callWright(s, c, fx = 1) {
  if (alive(s, c.cw, c.id)) return c.cw; delete c.cw;
  const J = JOB[fx > 1 ? 'wreck' : 'axle'], pl = c.ok ? 0 : J.plank, lg = c.ok ? 0 : J.log, T = wrightNear(s, c, pl, lg, fx > 1 ? RESCUE.keep : 0); if (!T) return -1;
  const t = townOf(s, T.id), o = fx > 1 ? horseFor(s, T.x, T.y, t.c - RESCUE.keep) : null; if (fx > 1 && !o) return -1;
  const i = relieve.send(s, T, c, { fx }); if (i < 0) return -1;
  t.g[PLANK] -= pl; t.g[LOG] -= lg; c.cw = i;
  if (o) { buyHorse(s, o); t.c -= o.price; const n = getNpc(s, i, N), h = spawnHorse(s, n.gridX, n.gridY, o.lv, { of: i }); if (h >= 0) s.ext[i].nag = h; }
  s.events.push({ t: 'cart_call', idx: i, id: c.id, fx, town: T.id, x: c.cx, y: c.cy, tick: s.tick });
  return i;
}
// Une minute d'un attelage à terre (cart_care.careStep). Retourne vrai quand il faut l'abandonner.
careStep.wait = (s, c) => {
  if (c.jb) return false;
  if (c.bk === RESCUE.call || (c.bk > RESCUE.call && c.bk % RESCUE.again === 0)) callWright(s, c, 1);
  return c.bk > RESCUE.lost && !alive(s, c.cw, c.id);
};

// La charrette c, remise en état, reprend la route derrière le cheval h, menée par i (-1 : le bourg enverra un roulier). Faux : la voie est prise.
export function reviveCart(s, c, h, i = -1) {
  const x = c.cx, y = c.cy, x0 = c.x, y0 = c.y, n = roadLen(c.r); for (const k of ['by', 'kb', 'hs', 'hb', 'hn', 'hv', 'pk', 'bog', 'stuck', 'fl', 'rob', 'tw']) delete c[k];
  c.k = Math.max(1, Math.min(n - 2, c.k)); stepCarts.place(s, c); const A = s.wt && s.wt.cartAt, o = A && [A.get(c.x * 4096 + c.y), A.get(c.cx * 4096 + c.cy)].find((q) => q && q !== c);
  if (o) { c.cx = x; c.cy = y; c.x = x0; c.y = y0; return false; }
  Object.assign(c, { st: 1, w: 0, h, rot: 0, t: 0, g: {}, c: Math.max(c.c || 0, 15), drv: -1, idle: 0 }); delete c.ok; delete c.off; delete c.cw;
  const he = s.ext[h]; for (const k of ['of', 'rider', 'hot']) delete he[k]; he.cart = c.id; he.home = [c.x, c.y]; setNpc(s, h, { gridX: c.x, gridY: c.y, faction: 3 });
  if (i >= 0) relieve.take(s, c, i); else relieve(s, c);
  stepCarts.index(s); s.events.push({ t: 'cart_back', id: c.id, drv: c.drv, x: c.cx, y: c.cy, tick: s.tick });
  return true;
}
// Le héros attelle le cheval qu'il tient à l'épave remise en état. -> { ok, text }.
export function hitchCart(s, c) {
  const h = steedOf(s); if (!c.ok || c.st !== 2) return { ok: false, text: 'Il faut d\'abord la remettre en état.' }; if (h < 0) return { ok: false, text: 'Il te faudrait un cheval à atteler.' };
  if (steedOf.up(s) >= 0) return { ok: false, text: 'Mets d\'abord pied à terre.' };
  const keep = { ...s.ext[h] }, fac = getNpc(s, h, H).faction; takeHorse.release(s, h); if (!reviveCart(s, c, h)) { s.ext[h] = keep; s.wt.steed = h; setNpc(s, h, { faction: fac }); return { ok: false, text: 'Un attelage occupe la route : attends qu\'il passe.' }; }
  const T = SETTLEMENTS.find((q) => q.id === c.own); if (T) addRepute(s, T.id, RESCUE.rep, 0);
  return { ok: true, text: `Le cheval est dans les brancards.${T ? ` ${T.name} ${c.drv >= 0 ? 'a trouvé un roulier' : 'enverra un roulier'} : on saura à qui l'on doit cet attelage.` : ''}` };
}

// Une minute du charron en route (carter.stepWalkers), arrivé à la charrette c : vrai tant qu'il y travaille ; faux : il rentre.
stepWalkers.fix = (s, i, e, c) => {
  const need = e.fx > 1 ? (c.ok ? RESCUE.ok : RESCUE.wreck) : RESCUE.axle, lead = e.nag; e.fm = (e.fm | 0) + 1;
  if (e.fm === 1) { const p = beside(s, c, i); if (p) { setNpc(s, i, { gridX: p[0], gridY: p[1] }); e.home = p; } s.events.push({ t: 'cart_fix', id: c.id, k: e.fx > 1 ? 'wreck' : 'axle', drv: i, x: c.cx, y: c.cy, tick: s.tick }); }
  if (e.fm % 3 === 1) s.events.push({ t: 'npc_act', idx: i, kind: 'job', o: 'job', sub: e.fm % 9 === 1 ? 'saw' : e.fm % 9 === 4 ? 'lay_stone' : 'build', x: c.cx, y: c.cy, tick: s.tick });
  if (e.fm < need) return true;
  if (e.fx > 1) {
    if (!c.ok) doCare(s, c, 'wreck', 'wright'); if (!(lead >= 0 && s.ext[lead] && getNpc(s, lead, N).bitFlags & FL.ALIVE)) return false; // son cheval est mort en route
    if (!reviveCart(s, c, lead, i)) return true; delete e.nag; return false;
  }
  doCare(s, c, 'axle', 'wright'); delete c.cw; const due = Math.min(JOB.axle.pay, Math.floor(c.c)); c.c -= due; if (townOf(s, e.town)) townOf(s, e.town).c += due;
  return false;
};
stepWalkers.wants = (c, e, i) => c.cw === i && (e.fx > 1 ? c.st === 2 && c.rot < 99 : c.st < 2 && c.bk > 0); // a-t-on encore besoin de lui ?
stepWalkers.lead = (s, e, n) => { const h = e.nag, he = s.ext[h]; if (!he || he.of === undefined || !(getNpc(s, h, H).bitFlags & FL.ALIVE)) { delete e.nag; return; } he.home[0] = n.gridX; he.home[1] = n.gridY; setNpc(s, h, { gridX: n.gridX, gridY: n.gridY }); }; // un pas derrière lui
stepWalkers.home = (s, e) => { // le voyage n'a servi à rien : le cheval retourne à l'écurie d'un éleveur
  const h = e.nag, S = studs(s), he = s.ext[h]; delete e.nag; if (!he || !(getNpc(s, h, H).bitFlags & FL.ALIVE)) return;
  const id = Object.keys(S).find((k) => S[k].length < MAKE.stud); if (id === undefined) { delete he.of; return; }
  S[id].push(horseLv(s, h)); setNpc(s, h, { hp: 0, stateTimer: 0, gridX: 0, gridY: 0, bitFlags: FL.BEAST }); delete s.ext[h];
};
function beside(s, c, i) { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (!(s.blocked && s.blocked(c.cx + dx, c.cy + dy, i))) return [c.cx + dx, c.cy + dy]; return null; }

// Un jour (caravan.stepCartsDay) : une épave encore saine à remettre en route plutôt qu'une charrette à construire. Retourne vrai si quelqu'un y va.
export function salvageDay(s, few) {
  let go = false;
  for (const c of cartsOf(s)) {
    if (c.st !== 2 || c.rot >= 99) continue; const on = alive(s, c.cw, c.id); if (!on) delete c.cw; else { go = true; continue; }
    if (few && !go && (c.ok || c.rot <= CARE.sound - 1) && callWright(s, c, 2) >= 0) go = true;
  }
  return go;
}
