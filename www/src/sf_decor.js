// www/src/sf_decor.js — Le Souffle, 23 : le décor prend les coups (pur, 0 DOM/Three ; s.rng seulement). Poussé ou soufflé contre un étal, une
// caisse, un banc, on l'emporte avec soi : il bascule et reste là, renversé (MOVE.FELL, gfx_heft.js le couche), jusqu'à ce que quelqu'un le
// remette en place (haul.js). Un brasero verse ses braises, un tonneau son eau. Un coup lourd qui ne trouve personne trouve parfois le décor.
// Son propriétaire a vu : il le prend mal, et vous lui devez la casse (ext[lui].csb = cuivres) ; la payer répare plus que l'objet.
//   crash(s, by, t, x, y)   appelé par combat_env (pousser), combat_blow (recul), sf_core (coup perdu)      Événement : sf_crash { k, x, y, by, d, el, who, c }
import { getNpc, setNpc } from './state.js';
import { getCell } from './grid.js';
import { roomAt } from './interiors.js';
import { MATH_CAPS } from './data_world.js';
import { stun } from './combat_body.js';
import { addElan } from './sf_mods.js';
import { shoveInto } from './combat_env.js';
import { objAt, canRest, shift, displaced, kgOf, MOVE } from './movables.js';
import { objInfo } from './heft.js';
import { keeperOf } from './haul.js';
import { putEl, ignite, EL } from './combat_chem.js';
import { inParty } from './relations.js';
import { emitSound } from './npc_sense.js';
import { memoChoices } from './interact_memo.js';
import { addOpinion } from './npc_bonds.js';
import { commit } from './sf_core.js';
import { say } from './sf_crowd_say.js';

const A = {}, B = {}, FL = MATH_CAPS.FLAGS, LIGHT = /brazier/, WET = /barrel/, TURN = [[1, 0, 0, 1], [0.7, -0.7, 0.7, 0.7], [0.7, 0.7, -0.7, 0.7]];
export const DECOR = Object.freeze({ most: 4, kg: 165, rate: 9, max: 14, wild: 0.4, warm: 7, see: 9, slip: 0.4, side: 0.18, off: 3 }); // objets renversés par combat ; ce qu'un corps emporte ; kg par cuivre dû, au plus ; coup lourd perdu qui trouve le décor ; estime rendue par qui paie ; d'où son maître le voit ; sol glissant : grand coup perdu, esquive, ce que coûte la glissade
const FELL = /crate|barrel|brazier|stall|bench|chair|table|lantern|dummy|barricade|stool|sack|basket/;

export function crash(s, by, t, x, y) {
  const cb = s.combat; if (!cb || (cb.brk | 0) >= DECOR.most || !(s.settings && s.settings.souffle)) return null; const o = objAt(s, x, y); if (!o || objInfo(o.k).fixed || kgOf(s, o) > DECOR.kg || (!o.rec && displaced(s).length >= MOVE.cap)) return null;
  const n = getNpc(s, t >= 0 ? t : by, A), dx = Math.sign(x - n.gridX), dy = Math.sign(y - n.gridY); let c = null; if (!dx && !dy) return null;
  for (const [a, b, d, e] of TURN) { const px = Math.round(dx * a + dy * b), py = Math.round(dx * d + dy * e); if ((px || py) && canRest(s, o, x + px, y + py) === '') { c = [x + px, y + py]; break; } } if (!c) return null;
  const inf = objInfo(o.k), K = o.st ? null : keeperOf(s, o), w = K && K.kind === 'person' ? K.who : -1, away = o.away; shift(s, o, c[0], c[1], by); if (o.rec && FELL.test(o.k)) o.rec[4] |= MOVE.FELL; cb.brk = (cb.brk | 0) + 1;
  let el = ''; if (LIGHT.test(o.k)) { ignite(s, by, c[0], c[1]); el = 'fire'; } else if (WET.test(o.k)) { putEl(s, x, y, EL.WATER, 30, by); putEl(s, c[0], c[1], EL.WATER, 30, by); el = 'water'; }
  let due = 0; const seen = w >= 0 && w !== t && Math.max(Math.abs(getNpc(s, w, B).gridX - x), Math.abs(B.gridY - y)) <= DECOR.see; if (w >= 0 && by >= 0 && inParty(s, by) && !away && w !== s.playerIdx) { due = Math.min(DECOR.max, Math.ceil(kgOf(s, o) / DECOR.rate)); const e = s.ext[w]; if (e) e.csb = Math.min(40, (e.csb | 0) + due); }
  if (seen) say(s, w, by, 'warn', o.k === 'market_stall' ? 'Mon étal !' : `${inf.le ? inf.le[0].toUpperCase() + inf.le.slice(1) : 'Mes affaires'} ! Vous me paierez ça !`);
  emitSound(s, x, y, 12, 'noise', by); s.events.push({ t: 'sf_crash', k: o.k, le: inf.le || '', x: c[0], y: c[1], by, d: t, el, who: w, c: due, tick: s.tick }); return { o, el, due, w };
}
shoveInto.crash = crash;
// Un coup lourd parti dans le vide : ce qui se trouve derrière, ou à côté, le reçoit.
commit.wild = (s, i, t) => {
  if (s.rng() >= DECOR.wild) return null; const a = Object.assign({}, getNpc(s, i, A)), d = Object.assign({}, getNpc(s, t, B)), dx = Math.sign(d.gridX - a.gridX), dy = Math.sign(d.gridY - a.gridY); for (const [x, y] of [[d.gridX + dx, d.gridY + dy], [a.gridX + (dx ? 0 : 1), a.gridY + (dy ? 0 : 1)], [a.gridX - (dx ? 0 : 1), a.gridY - (dy ? 0 : 1)]]) { const r = crash(s, i, -1, x, y); if (r) return r; } return null;
};

// La terre détrempée, le marais, la neige : un grand coup perdu et une esquive y glissent. Rend 'mud', 'snow' ou ''.
export const slickAt = (s, x, y) => { const g = getCell(s.grid, x, y) & 15; return g === 7 ? 'snow' : g === 5 || (g < 2 && (s.weather === 2 || s.weather === 3) && !roomAt(x, y)) ? 'mud' : ''; };
commit.slip = (s, i, k) => { const n = getNpc(s, i, A), on = n.bitFlags & FL.BEAST ? '' : slickAt(s, n.gridX, n.gridY); if (!on || s.rng() >= DECOR[k]) return false; stun(s, i, DECOR.off); addElan(s, i, -1, 'glissade'); s.events.push({ t: 'slip', idx: i, on, tick: s.tick }); return true; };

// Payer la casse : le premier mot qu'on lui dit, tant qu'on la lui doit.
export function dueChoices(s, i) { const e = s.ext[i], c = e && e.csb | 0; return c > 0 ? [{ k: 'csb:pay', label: `Pour la casse : ${c} cuivres.`, off: (getNpc(s, s.playerIdx, A).copper | 0) < c }] : null; }
export function dueChoose(s, i, k) {
  if (k !== 'csb:pay') return null; const e = s.ext[i], c = e && e.csb | 0, p = getNpc(s, s.playerIdx, A); if (!c || (p.copper | 0) < c) return { text: 'Reviens quand tu auras de quoi.' };
  setNpc(s, s.playerIdx, { copper: (p.copper | 0) - c }); setNpc(s, i, { copper: Math.min(65535, (getNpc(s, i, B).copper | 0) + c) }); delete e.csb; addOpinion(s, i, DECOR.warm); return { text: 'Tu es revenu payer ? … Bon. On n\'en parle plus.' };
}
memoChoices.more.unshift(dueChoices); memoChoices.more.choose.unshift(dueChoose);
