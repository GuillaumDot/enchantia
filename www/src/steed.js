// www/src/steed.js — Le cheval que le héros emmène (pur, 0 DOM/Three ; aléa = graine). Tous les chevaux de l'île sont à quelqu'un :
// attelés à une charrette (au bourg qui l'arme, le roulier en répond), montures d'un cavalier (riders.js), ou sans maître quand
// celui-ci est mort. Le héros en prend un par la bride : pris sous la menace c'est « rançonner », détaché en douce c'est « voler »
// (repute.commit : le maître qui voit, les passants) ; sans maître, il est à qui le prend. Dételé, le cheval laisse la charrette où
// elle est (caravan.js : brancards à terre, le roulier rentre à pied). Il suit alors comme un compagnon (squad.js, attitude passive),
// attend là où on noue sa bride, se monte : en selle le héros va au trot (au galop s'il court), d'autant plus vite que la bête est
// bonne (rosse … percheron), et met pied à terre de lui-même au combat, accroupi, endormi, ou dans une maison. L'éleveur d'un bourg
// à écurie le rachète (la moitié de son prix, moins s'il est volé) et le remet en vente : rien ne sort de nulle part. Un seul cheval
// à la fois. État : cheval ext { follow, order ('ride' = monté), stance, hot (volé) } ; s.wt.steed = son index (-1 : aucun).
// Événement cart_horse { h, how : theft | threat | free (pris) · up | down | auto (selle) · sold, drv (son maître), lv }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { transientOf } from './climate.js';
import { townOf } from './economy.js';
import { cartsOf } from './caravan.js';
import { horsePrice, horseLv, studOf, studs, MAKE, HORSE_FR } from './cart_make.js';
import { rideOf } from './cart_load.js';
import { commit, REP } from './repute.js';
import { roomAt } from './interiors.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, K = {};
export const STEED = Object.freeze({ pace: 0.7, per: 0.05, sell: 0.5, hot: 0.35, guard: 3, wild: 3 }); // s par case au trot = (pace - per x niveau) x le pas à pied ; part du prix à la revente, cheval volé ; cases d'où le maître veille sur sa bête ; camp des bêtes
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const live = (s, h) => h >= 0 && h < s.npcCount && !!s.ext[h] && s.ext[h].kind === 'horse' && !!(getNpc(s, h, K).bitFlags & FL.ALIVE);

// Le cheval que le héros tient par la bride ou monte : son index, -1 s'il n'en a pas.
export function steedOf(s) {
  const T = transientOf(s);
  if (T.steed === undefined) { T.steed = -1; for (let k = 0; k < s.ext.length; k++) { const e = s.ext[k]; if (e && e.kind === 'horse' && e.follow) { T.steed = k; break; } } } // partie reprise : on le retrouve
  return T.steed;
}
steedOf.up = (s) => { const h = steedOf(s); return h >= 0 && s.ext[h] && s.ext[h].order === 'ride' ? h : -1; }; // monté : son index
steedOf.pace = (s) => { const h = steedOf.up(s); if (h < 0) return 1; const p = getNpc(s, s.playerIdx, P); return (STEED.pace - horseLv(s, h) * STEED.per) * rideOf(s, h, s.playerIdx, p.gridX, p.gridY).k; }; // facteur du pas du héros (input_move.js) : le niveau de la bête, puis ce qu'elle porte et le sol qui colle (cart_load.js)

// À qui est le cheval h : { c (sa charrette), own (maître vivant ou -1), owned, town, sees (le maître est là, éveillé) }.
function masterOf(s, h) {
  const he = s.ext[h], hn = getNpc(s, h, K), c = he.cart > 0 ? cartsOf(s).find((q) => q.id === he.cart && q.h === h && q.st < 2) || null : null;
  let own = c ? c.drv : he.rider ?? he.of ?? -1, sees = false;
  if (own >= 0) { const o = getNpc(s, own, N); if (!(o.bitFlags & FL.ALIVE) || (s.ext[own] || {}).follow) own = -1; else sees = !(o.bitFlags & FL.ASLEEP) && cheb(o, hn) <= REP.see; }
  return { c, own, owned: !!c || own >= 0, town: c ? c.own : own >= 0 ? s.ext[own].town ?? -1 : -1, sees };
}

// Le héros prend le cheval h. how : 'theft' (détaché sans rien demander), 'threat' (cédé sous la menace). -> { ok, text, theft, seen }.
export function takeHorse(s, h, how = 'theft') {
  if (!live(s, h)) return { ok: false, text: 'Il n\'y a pas de cheval à prendre.' };
  const he = s.ext[h], hn = getNpc(s, h, K), x = hn.gridX, y = hn.gridY, lv = horseLv(s, h);
  if (he.follow) return { ok: false, text: 'Tu le tiens déjà.' };
  if (steedOf(s) >= 0) return { ok: false, text: 'Tu tiens déjà un cheval par la bride : lâche-le d\'abord.' };
  const m = masterOf(s, h);
  if (m.own >= 0 && s.ext[m.own].mount === h) delete s.ext[m.own].mount; // son cavalier ira à pied (riders.js)
  delete he.cart; delete he.rider; delete he.of; Object.assign(he, { follow: 1, order: 'follow', stance: 'pas' }); if (m.owned) he.hot = 1;
  setNpc(s, h, { faction: 0, bitFlags: hn.bitFlags & ~(FL.FLEE | FL.ASLEEP) }); transientOf(s).steed = h;
  const r = m.owned ? commit(s, how === 'threat' ? 'extort' : 'theft', x, y, { victim: m.own, wit: m.sees ? [m.own] : [], value: horsePrice(lv), town: m.town >= 0 ? m.town : undefined }) : null;
  s.events.push({ t: 'cart_horse', h, drv: m.own, id: m.c ? m.c.id : 0, x, y, how: m.owned ? how : 'free', lv, tick: s.tick });
  const name = HORSE_FR[lv] || 'un cheval';
  return { ok: true, theft: m.owned, seen: r ? r.n : 0, text: !m.owned ? `Tu prends par la bride ${name} qui n'est plus à personne.` : `Tu ${m.c ? 'défais les traits et emmènes' : 'détaches et emmènes'} ${name}${m.c ? ' : la charrette reste là, brancards à terre' : ''}.${r && r.n ? ' On t\'a vu.' : ''}` };
}

// Mettre pied à terre (de lui-même, ou jeté bas par les circonstances). Retourne true s'il était en selle.
function dismount(s, why = '') {
  const h = steedOf.up(s); if (h < 0) return false;
  const n = getNpc(s, h, K); s.ext[h].order = 'follow'; s.events.push({ t: 'cart_horse', h, drv: -1, how: why || 'down', x: n.gridX, y: n.gridY, tick: s.tick }); return true;
}
function release(s, h) { // bride lâchée, ou cheval vendu : il n'est plus au héros
  const he = s.ext[h], n = getNpc(s, h, K); if (he) { delete he.follow; delete he.order; delete he.stance; delete he.ax; delete he.ay; he.home = [n.gridX, n.gridY]; }
  setNpc(s, h, { faction: STEED.wild }); transientOf(s).steed = -1;
}
takeHorse.release = release; // il l'attelle à une charrette (cart_rescue.js)
// L'éleveur chez qui le héros se trouve (bourg à écurie), et ce qu'il donne du cheval h.
const studAt = (s) => { const p = getNpc(s, s.playerIdx, P); return SETTLEMENTS.find((T) => studOf(T) && Math.hypot(T.x - p.gridX, T.y - p.gridY) <= T.r + 4) || null; };
const offer = (s, h, T) => Math.max(0, Math.min(Math.round(horsePrice(horseLv(s, h)) * (s.ext[h].hot ? STEED.hot : STEED.sell)), Math.floor(townOf(s, T.id).c)));

// Geste proposé sur le cheval h à d cases du héros (interact_beast.findBeastAction) : { sub: 'steed', label, menu } ou null.
export function steedMenu(s, h, d) {
  const he = s.ext[h]; if (!he || he.kind !== 'horse' || d > (he.follow ? 2 : 1)) return null; // le sien : il suit à deux pas
  if (he.follow) {
    if (he.order === 'ride') return { sub: 'steed', label: 'Pied à terre', top: 0.9, menu: [{ k: 'down', label: 'Mettre pied à terre' }] }; // top : l'étiquette au-dessus du cavalier (interact_fx.js)
    const T = studAt(s), menu = [{ k: 'up', label: 'Monter en selle' }, he.order === 'hold' ? { k: 'come', label: 'Reprendre la bride' } : { k: 'stay', label: 'Nouer la bride ici' }];
    if (T) menu.push({ k: 'sell', label: `Vendre à l'éleveur (${offer(s, h, T)} c)`, off: offer(s, h, T) < 1 });
    return { sub: 'steed', label: 'Cheval …', menu: menu.concat({ k: 'free', label: 'Lâcher la bride' }) };
  }
  if (he.cart > 0 || steedOf(s) >= 0) return null; // attelé : par la charrette (cart_jobs.cartLook) ; on ne mène qu'un cheval
  const m = masterOf(s, h); if (m.sees && cheb(getNpc(s, m.own, N), getNpc(s, h, K)) <= STEED.guard) return null; // son maître veille : le menacer ou le jeter bas d'abord (cart_heist.js)
  return { sub: 'steed', label: 'Prendre le cheval', menu: [{ k: 'take', label: m.owned ? 'Détacher le cheval et l\'emmener' : 'Prendre le cheval par la bride' }] };
}

// Le héros fait k du cheval h (interact_beast.useBeast). -> { ok, text }.
export function steedUse(s, h, k) {
  if (k === 'take') return takeHorse(s, h);
  const he = s.ext[h], i = s.playerIdx; if (!live(s, h) || !he.follow) return { ok: false, text: 'Il n\'est plus là.' };
  const p = getNpc(s, i, P), n = getNpc(s, h, K), lv = horseLv(s, h);
  if (k === 'up') {
    if (s.combat || p.posture % 3) return { ok: false, text: 'Redresse-toi d\'abord.' };
    he.order = 'ride'; delete he.ax; delete he.ay; setNpc(s, h, { gridX: p.gridX, gridY: p.gridY }); s.events.push({ t: 'cart_horse', h, drv: -1, how: 'up', lv, x: p.gridX, y: p.gridY, tick: s.tick });
    return { ok: true, text: `En selle sur ${HORSE_FR[lv] || 'ton cheval'} : pousse le pas pour le mettre au galop.` };
  }
  if (k === 'down') return { ok: dismount(s), text: 'Pied à terre.' };
  if (k === 'stay') { he.order = 'hold'; he.ax = n.gridX; he.ay = n.gridY; return { ok: true, text: 'Tu noues la bride : il t\'attend là.' }; }
  if (k === 'come') { he.order = 'follow'; delete he.ax; delete he.ay; return { ok: true, text: 'Il te suit par la bride.' }; }
  if (k === 'free') { release(s, h); return { ok: true, text: 'Tu lâches la bride : le cheval s\'éloigne au pas.' }; }
  if (k !== 'sell') return { ok: false, text: '' };
  const T = studAt(s), pay = T ? offer(s, h, T) : 0; if (pay < 1) return { ok: false, text: T ? 'L\'éleveur n\'a pas un cuivre à en donner.' : 'Pas d\'éleveur ici.' };
  const L = studs(s)[T.id], hot = !!he.hot; townOf(s, T.id).c -= pay; setNpc(s, i, { copper: p.copper + pay }); if (L && L.length < MAKE.stud) L.push(lv); // il repart à l'écurie, à vendre
  release(s, h); setNpc(s, h, { hp: 0, stateTimer: 0, gridX: 0, gridY: 0, bitFlags: FL.BEAST }); delete s.ext[h];
  s.events.push({ t: 'cart_horse', h, drv: -1, how: 'sold', lv, town: T.id, price: pay, x: p.gridX, y: p.gridY, tick: s.tick });
  return { ok: true, text: `L'éleveur de ${T.name} tâte les jarrets et compte ${pay} cuivres${hot ? ', sans demander d\'où il vient' : ''}.` };
}

// Une minute : le cheval du héros est-il toujours là ? En selle, on met pied à terre quand il le faut. Retourne son index ou -1.
export function stepSteed(s) {
  const h = steedOf(s); if (h < 0 || s.playerIdx < 0) return -1;
  const he = s.ext[h]; if (!live(s, h) || !he.follow) { transientOf(s).steed = -1; return -1; }
  if (he.order !== 'ride') return h;
  const p = getNpc(s, s.playerIdx, P), rm = roomAt(p.gridX, p.gridY);
  if (s.combat || p.posture % 3 || !(p.bitFlags & FL.ALIVE) || p.bitFlags & FL.ASLEEP || (rm && rm.in)) dismount(s, 'auto');
  return h;
}
