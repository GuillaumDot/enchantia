// www/src/cart_hands.js — Le héros à l'ouvrage sur une charrette (pur, 0 DOM/Three/aléa) : les mêmes réparations que les rouliers et
// les charrons (cart_care.JOB), de ses mains, minute par minute (s.wt.care). Il lui faut les matériaux : ceux de son sac d'abord, puis ceux
// que le roulier éveillé tire de son chargement ; un essieu ou une roue se taille aussi à la hache, un arbre à portée. Il se tient
// contre la charrette et n'en bouge pas ; un compagnon à côté fait gagner la moitié du temps. Le bois n'est pris qu'à la fin : rien de perdu s'il s'en va.
// Le roulier est déjà à l'ouvrage : on lui prête la main, c'est bien plus vite fait. L'ouvrage fini, le roulier paie sur sa bourse et le
// dira chez lui (cart_jobs.thank). Une épave remise en état n'attend plus qu'un cheval : le sien (cart_rescue.hitchCart), ou celui du bourg.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { transientOf } from './climate.js';
import { cartsOf } from './caravan.js';
import { driverOf } from './carter.js';
import { treeNear } from './cart_road.js';
import { WEAR, fixStep } from './cart_wear.js';
import { JOB, wantsOf, doCare } from './cart_care.js';
import { steedOf } from './steed.js';
import { mendCart } from './cart_jobs.js';
import { mates } from './squad.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, GOOD = { plank: 6, log: 5 }, FR = { plank: ['planche', 'planches'], log: ['rondin', 'rondins'] };
const ADJ = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
export const HANDS = Object.freeze({ mate: 0.5, help: 5, late: 14, tired: 235 }); // ce qu'un compagnon ajoute par minute ; minutes gagnées au roulier par minute d'aide ; minutes pour rejoindre la charrette
const cheb = (n, x, y) => Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y));
const awake = (s, c) => { const n = driverOf(s, c, N); return !!n && !(n.bitFlags & (FL.ASLEEP | FL.COMBAT | FL.FLEE)) && c.fl === undefined && c.rob === undefined; };
const list = (o) => Object.keys(o).map((k) => `${o[k]} ${FR[k][o[k] > 1 ? 1 : 0]}`).join(' et ');
export const careOf = (s) => (s.wt && s.wt.care) || null; // l'ouvrage en cours : { id, k, m, need, x, y, hold }

// De quoi faire k ? -> { ok, text, own (tiré du sac), load (tiré du chargement), wood (à la hache) }.
function stuff(s, c, k) {
  const i = s.playerIdx, inv = (s.ext[i] || {}).inv || {}, J = JOB[k], dn = awake(s, c), own = {}, from = {}, miss = {}; if (k === 'mend') return { ok: true };
  if (k === 'grease') return inv.fat > 0 ? { ok: true, own: { fat: 1 } } : (c.pot ?? 1) > 0 && c.st < 2 ? { ok: true, pot: 1 } : { ok: false, text: 'Le pot du bord est vide : il faudrait un peu de graisse.' };
  for (const q of ['plank', 'log']) {
    const a = Math.min(J[q], inv[q] | 0), b = J[q] - a; if (a) own[q] = a; if (!b) continue;
    if (dn && c.g[GOOD[q]] >= b) from[q] = b; else miss[q] = b;
  }
  if (!Object.keys(miss).length) return { ok: true, own, load: from };
  if ((k === 'axle' || k === 'wheel') && mendCart.axe(s, i) && treeNear(s, c.cx, c.cy, WEAR.wood)) return { ok: true, wood: 1 };
  return { ok: false, text: `Il te manque ${list(miss)}${k === 'axle' || k === 'wheel' ? ', ou une hache et un arbre à portée' : ''}.` };
}
function pay(s, c, F) { // l'ouvrage fini, le bois est dans la charrette
  const e = s.ext[s.playerIdx], inv = e.inv || (e.inv = {});
  for (const q in F.own || {}) { inv[q] = (inv[q] | 0) - F.own[q]; if (!(inv[q] > 0)) delete inv[q]; }
  for (const q in F.load || {}) { const g = GOOD[q]; c.g[g] = (c.g[g] || 0) - F.load[q]; if (!(c.g[g] > 0)) delete c.g[g]; }
  if (F.pot) c.pot = Math.max(0, (c.pot ?? 1) - 1);
}

// Ce que le héros peut faire de c, pour les menus : [{ k: 'do:…', label }].
export function careMenu(s, c) {
  const L = []; if (c.sh || careOf(s)) return L;
  if (c.jb && JOB[c.jb[0]]) return [{ k: 'do:' + c.jb[0], label: c.jb[0] === 'axle' ? 'L\'aider à remonter l\'essieu' : 'Lui prêter la main' }];
  for (const k of wantsOf(c)) { if (k === 'mend') continue; const J = JOB[k], n = {}; for (const q of ['plank', 'log']) if (J[q]) n[q] = J[q]; L.push({ k: 'do:' + k, label: J.fr + (Object.keys(n).length ? ` (${list(n)})` : '') }); }
  if (c.st === 2 && c.ok && steedOf(s) >= 0) L.push({ k: 'hitch', label: 'Y atteler ton cheval' });
  return L;
}

// Où se tenir : devant la roue à reprendre (c.ws), ou un pas derrière elle si le roulier y est déjà ; null : n'importe où contre la caisse.
function sideOf(s, c, k, hold) {
  const dx = Math.sign(c.x - c.cx), dy = Math.sign(c.y - c.cy), sg = k === 'axle' ? 1 : k === 'mend' || k === 'wheel' ? c.ws || 1 : 0; if (!sg || c.st === 2 || (!dx && !dy)) return null;
  const x = c.cx + Math.sign(sg * dy - (hold ? dx : 0)), y = c.cy + Math.sign(-sg * dx - (hold ? dy : 0)); return s.blocked && s.blocked(x, y, s.playerIdx) ? null : [x, y];
}
// Le héros se met à l'ouvrage k sur c. -> { ok, text }.
export function startCare(s, c, k) {
  const i = s.playerIdx, p = getNpc(s, i, P), hold = k === 'mend' ? c.fix > 0 : !!(c.jb && c.jb[0] === k); if (careOf(s)) stopCare(s, 'other');
  if (!JOB[k] || c.sh || !(hold || wantsOf(c).includes(k))) return { ok: false, text: 'Il n\'y a plus rien à y faire.' };
  if (p.fatigue > HANDS.tired) return { ok: false, text: 'Tes bras ne suivent plus : il faut souffler.' };
  if (cheb(p, c.cx, c.cy) > 3) return { ok: false, text: 'Approche-toi de la charrette.' };
  if (k === 'mend' && !hold) { const r = mendCart.need(s, c); if (r) return { ok: false, text: r }; }
  const F = hold ? { ok: true } : stuff(s, c, k); if (!F.ok) return F;
  let at = null, bd = 1e9; for (const [dx, dy] of ADJ) { const x = c.cx + dx, y = c.cy + dy, d = Math.hypot(x - p.gridX, y - p.gridY) + (x === c.x && y === c.y ? 9 : 0); if (d < bd && !(s.blocked && s.blocked(x, y, i))) { bd = d; at = [x, y]; } }
  const w = sideOf(s, c, k, hold); if (cheb(p, c.cx, c.cy) === 1) at = [p.gridX, p.gridY]; if (w) at = w; if (!at) return { ok: false, text: 'Pas la place de travailler autour.' };
  transientOf(s).care = { id: c.id, k, m: 0, need: JOB[k].go * (F.wood ? 1.5 : 1), x: at[0], y: at[1], t: 0, on: 0, hold: hold ? 1 : 0, tire: (k === 'mend' ? 0 : JOB[k].tire) * (F.wood ? 1.5 : 1) };
  s.events.push({ t: 'cart_work', id: c.id, k, on: 1, x: c.cx, y: c.cy, tick: s.tick });
  return { ok: true, text: hold ? 'Tu lui prêtes la main.' : F.wood ? 'Tu équarris le bois à la hache.' : F.load && Object.keys(F.load).length ? '« Sers-toi dans la charge ! » Tu te mets à l\'ouvrage.' : 'Tu te mets à l\'ouvrage.' };
}
// Il s'arrête avant la fin : l'ouvrage est à refaire, le bois est toujours là.
export function stopCare(s, why = 'left') {
  const W = careOf(s); if (!W) return false; delete s.wt.care;
  s.events.push({ t: 'cart_work', id: W.id, k: W.k, on: 0, why, text: why === 'left' ? 'Tu laisses l\'ouvrage.' : why === 'late' ? 'Tu n\'as pas pu rejoindre la charrette.' : '', x: W.x, y: W.y, tick: s.tick }); return true;
}

function finish(s, c, W) { // l'ouvrage est fait : la charrette change, le roulier remercie
  delete s.wt.care; let r; const F = W.hold ? { ok: true } : stuff(s, c, W.k); if (!F.ok) { s.events.push({ t: 'cart_work', id: c.id, k: W.k, on: 0, why: 'cut', text: F.text, x: c.cx, y: c.cy, tick: s.tick }); return false; } // le bois est parti entre-temps
  pay(s, c, F);
  if (W.k === 'mend' && !W.hold) r = mendCart(s, c).text;
  else {
    if (W.k !== 'mend') { delete c.jb; doCare(s, c, W.k, 'hero'); }
    const dn = awake(s, c), n = dn ? Math.max(0, Math.min(W.k === 'mend' ? 6 : Math.round(JOB[W.k].pay * (W.hold ? 0.5 : 1)) + Object.values(F.own || {}).reduce((a, v) => a + v * 2, 0), Math.floor(c.c / 2))) : 0; if (dn) mendCart.thank(s, c, n);
    r = DONE[W.k] + (dn ? ` « ${WORD[W.k]} ${n ? `Tiens, ${n} cuivre${n > 1 ? 's' : ''}.` : 'Je m\'en souviendrai.'} »` : W.k === 'wreck' ? ' Il ne lui manque qu\'un cheval.' : '');
  }
  s.events.push({ t: 'cart_work', id: c.id, k: W.k, on: 0, why: 'done', text: r, x: c.cx, y: c.cy, tick: s.tick }); return true;
}
const DONE = { grease: 'L\'essieu ne crie plus.', nail: 'La caisse est reclouée.', mend: 'Roue de fortune posée.', wheel: 'La roue est comme neuve.', axle: 'L\'essieu est remonté.', wreck: 'La charrette tient de nouveau sur ses roues.' };
const WORD = { grease: 'Écoute-moi ça : plus un bruit !', nail: 'Elle ne perdra plus ma charge.', mend: 'À deux, on va plus vite.', wheel: 'Le charron n\'aurait pas fait mieux.', axle: 'Sans toi, j\'y passais la semaine.', wreck: '' };

// Une minute de l'ouvrage (cart_jobs.stepCartJobs). Retourne 1 tant qu'il dure.
export function stepCare(s) {
  const W = careOf(s); if (!W) return 0;
  const c = cartsOf(s).find((q) => q.id === W.id), i = s.playerIdx, p = getNpc(s, i, P); W.t++;
  if (!c || !(p.bitFlags & FL.ALIVE) || p.bitFlags & FL.ASLEEP || s.combat || c.tip > 0) { stopCare(s, 'cut'); return 0; }
  if (W.hold ? !(W.k === 'mend' ? c.fix > 0 : c.jb) : !wantsOf(c).includes(W.k)) { stopCare(s, 'other'); return 0; } // un autre l'a fait
  if (cheb(p, c.cx, c.cy) > 1) { if (W.on || W.t > HANDS.late) { stopCare(s, W.on ? 'left' : 'late'); return 0; } return 1; } // pas encore à la charrette
  W.on = 1; const n = mates(s).filter((j) => cheb(getNpc(s, j, N), c.cx, c.cy) <= 2).length, k = 1 + Math.min(2, n) * HANDS.mate;
  if (W.tire) setNpc(s, i, { fatigue: Math.min(255, p.fatigue + Math.max(1, Math.round(W.tire / W.need))) });
  if (W.hold) {
    if (W.k === 'mend') { if (fixStep(s, c, HANDS.help * k, 'hero')) finish(s, c, W); return 1; }
    c.jb[1] -= HANDS.help * k; if (c.jb[1] <= 0) finish(s, c, W); return 1;
  }
  W.m += k; if (W.m >= W.need) finish(s, c, W);
  return 1;
}
