// www/src/well_use.js — Le héros se sert du puits comme les habitants (pur, 0 DOM/Three/aléa). Les puits (wells.js) sont de vraies
// sources que les PNJ tirent depuis la PR 137 (water_goals : boire, remplir la cruche, l'auge) ; le héros, lui, n'avait rien à en faire :
// le puits est maçonné (heft fixed), hors du catalogue des objets (obj_use) et posé sur une case de bourg (interact_env ne voit que
// l'eau vive). Ici, la même eau, les mêmes règles : on tourne la manivelle, le seau remonte et le puits baisse vraiment (drawWater) ;
// boire coupe la soif comme chez l'habitant ; un puits condamné (empoisonné) donne le flux de ventre à qui y boit quand même ; à sec,
// le seau remonte vide. On y remplit aussi une outre (inv.water : on la boit en route, on la jette sur un feu), on y lave le sang de ses
// habits et on y abreuve ses bêtes (domptées, montures ; chez un PNJ, celles dont il est le maître, ext.mst : LINK fil « êtres
// autonomes », npc_tame). Bouton du contexte (gameplay.findInteraction, rang « se servir » d'act_rank), bouton Action (grip_act : un
// appui, le premier geste), tap sur le puits (tap_pick). Pas d'état à soi : le niveau est celui de wells.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { wellsAll, levelOf, fouled, drawWater } from './wells.js';
import { HOME } from './water_home.js';
import { catchIll } from './body.js';
import { marksOf, washMarks } from './wounds.js';

const FL = MATH_CAPS.FLAGS, N = {}, B = {};
// skin : outres qu'on emporte au plus ; fill : seaux d'une outre ; wash : seaux pour laver ses habits ; pet : seaux par bête ;
// reach : cases où une bête boit au seau ; dry : en dessous, le seau remonte vide ; thirsty : soif d'une bête qui la fait boire ;
// top : hauteur de l'étiquette au-dessus du toit du puits (m)
export const WUSE = Object.freeze({ skin: 2, fill: 0.25, wash: 1, pet: 1, reach: 4, dry: 0.2, thirsty: 20, top: 3.1 });
const FR = { drink: 'Boire', foul: 'Boire quand même', fill: 'Remplir une outre', wash: 'Laver ses habits', pet: 'Abreuver ta bête', pets: 'Abreuver tes bêtes' };
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const nameOf = (w) => (w.name ? (/^[aeiouhéèêîôAEIOUHÉÈÊÎÔ]/.test(w.name) ? 'Puits d\'' : 'Puits de ') + w.name : 'Puits');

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

// Ce que i peut faire au puits w, dans l'ordre du bouton : [{ k, label }]. Boire d'abord (c'est pour ça qu'on y vient).
function menuOf(s, i, w) {
  const e = s.ext[i] || {}, bad = fouled(s, w), out = [{ k: 'drink', label: bad ? FR.foul : FR.drink }];
  if (!bad && ((e.inv && e.inv.water) | 0) < WUSE.skin) out.push({ k: 'fill', label: FR.fill });
  if (marksOf(e).blood.some((v) => v)) out.push({ k: 'wash', label: FR.wash });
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
  for (const w of wellsAll()) { const d = cheb(p.gridX, p.gridY, w.x, w.y); if (d < bd) { bd = d; best = w; } }
  return best && s.playerIdx >= 0 ? itemOf(s, s.playerIdx, best) : null;
}
// Le puits id vu par i, à toute distance (le tap le désigne de loin ; le menu se fait à l'arrivée).
findWellAction.of = (s, i, id) => { const w = wellsAll()[id]; return w ? itemOf(s, i, w) : null; };

// i se sert du puits (it.id) : opt = drink | fill | wash | pet (défaut : le premier du menu). { ok, text, clip }.
export function useWell(s, i, it, opt) {
  const w = it && wellsAll()[it.id], n = getNpc(s, i, N);
  if (!w || cheb(n.gridX, n.gridY, w.x, w.y) > 1) return { ok: false, text: 'Trop loin du puits.' };
  if (s.combat) return { ok: false, text: 'Pas le moment !' };
  const k = opt || (menuOf(s, i, w)[0] || {}).k, bad = fouled(s, w);
  if (levelOf(s, w) < WUSE.dry) return { ok: false, text: 'Le seau remonte vide : le puits est à sec.', clip: 'crank' };
  const draw = (q) => { const got = drawWater(s, w, q); s.events.push({ t: 'water_draw', idx: i, k: 'well', n: Math.round(got * 10) / 10, well: w.id, x: w.x, y: w.y, by: k, tick: s.tick }); return got; };
  if (k === 'drink') {
    draw(HOME.sip); setNpc(s, i, { thirst: 0 });
    if (bad) { catchIll(s, i, 2, 2); return { ok: true, text: 'L\'eau a un goût de vase… Ton ventre se tord.', clip: 'crank' }; } // comme l'habitant (water_goals) : le flux de ventre
    return { ok: true, text: n.thirst > 30 ? 'L\'eau du puits est fraîche : ta soif s\'apaise.' : 'Tu bois une gorgée d\'eau fraîche.', clip: 'crank' };
  }
  if (k === 'fill') {
    const e = s.ext[i] || (s.ext[i] = {}), inv = e.inv || (e.inv = {});
    if (bad) return { ok: false, text: 'Le puits est condamné : pas d\'eau à emporter.' };
    if ((inv.water | 0) >= WUSE.skin) return { ok: false, text: 'Tes outres sont déjà pleines.' };
    draw(WUSE.fill); inv.water = (inv.water | 0) + 1;
    return { ok: true, text: `Tu remplis une outre (${inv.water}/${WUSE.skin}).`, clip: 'crank', loot: { water: 1 } };
  }
  if (k === 'wash') {
    draw(WUSE.wash); if (!washMarks(s, i)) return { ok: false, text: 'Rien à laver.' };
    setNpc(s, i, { cold: Math.min(255, n.cold + 25) });
    return { ok: true, text: marksOf(s.ext[i]).blood.some((v) => v) ? 'Le sang séché résiste : il en reste.' : 'Tes habits sont propres, et trempés.', clip: 'crank' };
  }
  if (k === 'pet') {
    const P = petsOf(s, i, w); if (!P.length) return { ok: false, text: 'Tes bêtes n\'ont pas soif.' };
    for (const j of P) { draw(WUSE.pet); setNpc(s, j, { thirst: 0 }); }
    return { ok: true, text: P.length > 1 ? 'Tes bêtes boivent au seau.' : 'Ta bête boit au seau, à grands coups de langue.', clip: 'crank' };
  }
  return { ok: false, text: '' };
}
