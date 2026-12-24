// www/src/well_use.js — Le héros se sert du puits comme les habitants (pur, 0 DOM/Three/aléa). Les puits (wells.js) sont de vraies
// sources que les PNJ tirent depuis la PR 137 (water_goals : boire, remplir la cruche, l'auge) ; le héros, lui, n'avait rien à en faire :
// le puits est maçonné (heft fixed), hors du catalogue des objets (obj_use) et posé sur une case de bourg (interact_env ne voit que
// l'eau vive). Ici, la même eau, les mêmes règles : on tourne la manivelle, le seau remonte et le puits baisse vraiment (drawWater) ;
// boire coupe la soif comme chez l'habitant ; un puits condamné (empoisonné) donne le flux de ventre à qui y boit quand même ; à sec,
// le seau remonte vide. On y remplit aussi ses gourdes en peau (surv_items, thirst_road.refillSkins : boire les remplit aussi), on s'y
// lave du sang et de la crasse (wounds, grime) et on y abreuve ses bêtes (domptées, montures ; chez un PNJ, celles dont il est le maître, ext.mst : LINK fil « êtres
// autonomes », npc_tame). Bouton du contexte (gameplay.findInteraction, rang « se servir » d'act_rank), bouton Action (grip_act : un
// appui, le premier geste), tap sur le puits (tap_pick). Pas d'état à soi : le niveau est celui de wells.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { wellsAll, levelOf, fouled, drawWater } from './wells.js';
import { HOME } from './water_home.js';
import { catchIll } from './body.js';
import { marksOf, washMarks } from './wounds.js'; import { grimeAt, washBody, GRIME } from './grime.js';
import { skinsIn } from './surv_items.js'; import { placeOf } from './causes.js'; import { refillSkins, skinOf, ROAD } from './thirst_road.js'; import { WATER, waterAct } from './water_hero.js';

const FL = MATH_CAPS.FLAGS, N = {}, B = {};
// wash : seaux pour se laver ; pet : seaux par bête ; reach : cases où une bête boit au seau ; dry : en dessous, le seau remonte vide ;
// thirsty : soif d'une bête qui la fait boire ; top : hauteur de l'étiquette au-dessus du toit du puits (m). Une gorgée de gourde coûte
// ROAD.well seau (thirst_road.js) ; sous WATER.dry de soif, on remplit d'abord (water_hero.js), comme à la rivière.
export const WUSE = Object.freeze({ wash: 1, pet: 1, reach: 4, dry: 0.2, thirsty: 20, top: 3.1 });
const FR = { drink: 'Boire', both: 'Boire et remplir la gourde', foul: 'Boire quand même', fill: 'Remplir la gourde', wash: 'Se laver', pet: 'Abreuver ta bête', pets: 'Abreuver tes bêtes' };
const dirty = (s, i) => marksOf(s.ext[i]).blood.some((v) => v) || grimeAt(s, i) >= GRIME.wash; // le sang (wounds.js), la crasse (grime.js)
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const nameOf = (w) => (w.name ? 'Puits ' + placeOf(w.name) : 'Puits'); // « Puits des Étançons »

// Les bêtes de i à portée du puits qui ont soif : le héros, ses bêtes domptées et montures ; un PNJ, celles dont il est le maître.
function petsOf(s, i, w) {
  const L = [];
  for (let j = 0; j < s.npcCount; j++) {
    const e = s.ext[j]; if (j === i || !e) continue;
    const mine = i === s.playerIdx ? (e.tamed || e.follow) && (e.mst === undefined || e.mst === i) : e.mst === i; if (!mine) continue;
    const n = getNpc(s, j, B); if (!(n.bitFlags & FL.BEAST) || !(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.DEAD) continue;
    if (cheb(n.gridX, n.gridY, w.x, w.y) <= WUSE.reach && n.thirst > WUSE.thirsty) L.push(j);
  }
  return L;
}

// Ce qu'on voit en se penchant sur la margelle.
function looks(s, w) {
  const a = levelOf(s, w);
  if (fouled(s, w)) return 'Une planche barre la margelle : le puits est condamné.';
  if (a < WUSE.dry) return 'Le seau remonte vide : le puits est à sec.';
  if (a < 8) return 'Le seau racle le fond : il reste peu d\'eau.';
  return a >= w.cap * 0.66 ? 'L\'eau est haute et fraîche.' : 'La corde descend loin avant l\'eau.';
}

// Ce que i peut faire au puits w, dans l'ordre du bouton : [{ k, label }]. Boire d'abord (c'est pour ça qu'on y vient), et la gourde
// se remplit du même seau ; sans soif, remplir la gourde passe devant. Condamné : rien pour la gourde.
function menuOf(s, i, w) {
  const e = s.ext[i] || {}, bad = fouled(s, w), room = !bad && skinsIn(e.inv).room > 0, dry = getNpc(s, i, B).thirst > WATER.dry, out = [];
  if (room && !dry) out.push({ k: 'fill', label: FR.fill });
  out.push({ k: 'drink', label: bad ? FR.foul : room && dry ? FR.both : FR.drink });
  if (dirty(s, i)) out.push({ k: 'wash', label: FR.wash });
  const P = petsOf(s, i, w); if (P.length) out.push({ k: 'pet', label: P.length > 1 ? FR.pets : FR.pet });
  return out;
}

// L'action du puits w pour i : { kind: 'well', sub, label, name, x, y, id, dist, menu, text, top }.
function itemOf(s, i, w) {
  const n = getNpc(s, i, N), menu = menuOf(s, i, w);
  return { kind: 'well', sub: menu[0].k, label: menu[0].label + (menu.length > 1 ? ' …' : ''), name: nameOf(w), x: w.x, y: w.y, id: w.id,
    dist: cheb(n.gridX, n.gridY, w.x, w.y), menu, text: looks(s, w), top: WUSE.top };
}

// Le bouton du contexte : le puits contre lequel se tient le héros (p = sa fiche), sinon null.
export function findWellAction(s, p) {
  let best = null, bd = 2;
  for (const w of wellsAll(s)) { if (w.dead) continue; const d = cheb(p.gridX, p.gridY, w.x, w.y); if (d < bd) { bd = d; best = w; } }
  return best && s.playerIdx >= 0 ? itemOf(s, s.playerIdx, best) : null;
}
// Le puits id vu par i, à toute distance (le tap le désigne de loin ; le menu se fait à l'arrivée).
findWellAction.of = (s, i, id) => { const w = wellsAll(s)[id]; return w && !w.dead ? itemOf(s, i, w) : null; };

// i se sert du puits (it.id) : opt = drink | fill | wash | pet (défaut : le premier du menu). { ok, text, clip }.
export function useWell(s, i, it, opt) {
  const w = it && wellsAll(s)[it.id], n = getNpc(s, i, N);
  if (!w || cheb(n.gridX, n.gridY, w.x, w.y) > 1) return { ok: false, text: 'Trop loin du puits.' };
  if (s.combat) return { ok: false, text: 'Pas le moment !' };
  const k = opt || (menuOf(s, i, w)[0] || {}).k, bad = fouled(s, w);
  if (levelOf(s, w) < WUSE.dry) return { ok: false, text: 'Le seau remonte vide : le puits est à sec.', clip: 'crank' };
  const draw = (q) => { const got = drawWater(s, w, q); s.events.push({ t: 'water_draw', idx: i, k: 'well', n: Math.round(got * 10) / 10, well: w.id, x: w.x, y: w.y, by: k, tick: s.tick }); return got; };
  const skins = () => { const g = bad ? 0 : refillSkins(s, i, n); if (g) { drawWater(s, w, g * ROAD.well); s.events.push({ t: 'skin_fill', idx: i, n: g, well: w.id, tick: s.tick }); } return g; }; // les gourdes du sac, du même seau
  if (k === 'drink') {
    draw(HOME.sip); const g = skins(); setNpc(s, i, { thirst: 0 });
    if (bad) { catchIll(s, i, 2, 2); return { ok: true, text: 'L\'eau a un goût de vase… Ton ventre se tord.', clip: 'crank' }; } // comme l'habitant (water_goals) : le flux de ventre
    return { ok: true, text: (n.thirst > 30 ? 'L\'eau du puits est fraîche : ta soif s\'apaise.' : 'Tu bois une gorgée d\'eau fraîche.') + waterAct.full(s, i, g), clip: 'crank' };
  }
  if (k === 'fill') {
    if (bad) return { ok: false, text: 'Le puits est condamné : pas dans ta gourde.' };
    const g = skins(); if (!g) return { ok: false, text: skinOf(s, i, n).n ? 'Ta gourde est déjà pleine.' : 'Tu n\'as pas de gourde.' };
    return { ok: true, text: 'La corde grince, le seau remonte : tu remplis ta gourde.' + waterAct.full(s, i, g), clip: 'crank' };
  }
  if (k === 'wash') {
    if (!dirty(s, i)) return { ok: false, text: 'Rien à laver.' };
    draw(WUSE.wash); const m = washMarks(s, i); washBody(s, i); setNpc(s, i, { cold: Math.min(255, n.cold + 25) });
    return { ok: true, text: marksOf(s.ext[i]).blood.some((v) => v) ? 'Le sang séché résiste : il en reste.' : m ? 'Tes habits sont propres, et trempés.' : 'La crasse s\'en va à l\'eau froide. Te voilà propre comme un sou neuf.', clip: 'crank' };
  }
  if (k === 'pet') {
    const P = petsOf(s, i, w); if (!P.length) return { ok: false, text: 'Tes bêtes n\'ont pas soif.' };
    for (const j of P) { draw(WUSE.pet); setNpc(s, j, { thirst: 0 }); }
    return { ok: true, text: P.length > 1 ? 'Tes bêtes boivent au seau.' : 'Ta bête boit au seau, à grands coups de langue.', clip: 'crank' };
  }
  return { ok: false, text: '' };
}
