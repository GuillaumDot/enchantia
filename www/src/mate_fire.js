// www/src/mate_fire.js — Le feu demandé se fait (pur, 0 DOM/Three/aléa). « Fais-nous un feu » : le feu du sac, sinon le bois que porte la
// troupe (bois mort, planches, bûches), sinon il va au bois et y retourne autant qu'il faut (FIRE.tries), un camarade part de l'autre côté ; de
// retour, il monte le foyer près du héros et l'allume. S'il ne peut pas, il dit pourquoi : pas un arbre, pas assez de bois, trop de pluie, pas de
// place. Le même chemin sert au camp qui s'installe tout seul (camp_set.makeFire). Un feu demandé reste allumé tant que le héros reste dans les
// parages (npc_wait, w.fire.ask). État transitoire mateState(s).fire = { by, n, ask }, jamais sauvé.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { mates } from './squad.js';
import { mateState, sendOn, nearKind, goOf } from './mate_go.js';
import { hearthLit, relight } from './hearth.js';
import { deadwoodAt } from './deadwood.js';
import { placeCampfire } from './camp.js';
import { waitState, CAMPSET } from './camp_set.js';
import { useEnv } from './interact_env.js';
import { RECIPES } from './data_gear.js';
import { koNow } from './afflict.js';
import { bedDown } from './mate_bed.js';
import { orderSay } from './mate_order_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const FIRE = Object.freeze({ reach: 14, tries: 4, leash: 24, near: 3, share: 12, life: 60 }); // cases ; courses ; cases ; cases ; cases ; minutes
const bag = (s, i) => (s.ext[i] || (s.ext[i] = { inv: {} })).inv || (s.ext[i].inv = {});
const cheb = (n, x, y) => Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y));
const say = (s, i, k) => { const text = orderSay(s, i, k); if (text) s.events.push({ t: 'mate_say', idx: i, k: 'fire', text, tick: s.tick }); };
const able = (s, i) => { const n = getNpc(s, i, N); return (n.bitFlags & (FL.ALIVE | FL.BEAST | FL.ASLEEP | FL.COMBAT)) === FL.ALIVE && !koNow(s, i); };
const WAYS = [RECIPES.campfire.inp, { plank: 2, stone: 2 }, { log: 2, stone: 2 }, { plank: 2 }, { log: 2 }]; // le bois mort d'abord ; le bois de charpente se partage entre compagnons, jamais dans le sac du héros

// Les sacs où l'on puise : le sien, ceux des compagnons proches, puis (petit bois, feu tout prêt) celui du héros.
function bags(s, i, hero) { const n = getNpc(s, i, P), L = [i]; for (const j of mates(s)) if (j !== i && !(getNpc(s, j, N).bitFlags & FL.BEAST) && cheb(getNpc(s, j, N), n.gridX, n.gridY) <= FIRE.share) L.push(j); if (hero && s.playerIdx >= 0) L.push(s.playerIdx); return L; }
function woodFor(s, i) { for (const need of WAYS) { const L = bags(s, i, need === WAYS[0]); if (Object.keys(need).every((k) => L.reduce((q, j) => q + (bag(s, j)[k] | 0), 0) >= need[k])) return { need, L }; } return null; }
function pay(s, w) { const out = []; for (const k in w.need) { let q = w.need[k]; for (const j of w.L) { const v = bag(s, j), t = Math.min(q, v[k] | 0); if (!t) continue; v[k] -= t; if (!v[k]) delete v[k]; out.push([j, k, t]); q -= t; } } return out; }

// L'arbre au bois mort, ou à couper s'il a une hache, le plus proche de i ou du héros : { k, x, y } ou null. skip : la case d'un camarade.
export function woodAt(s, i, skip = '') {
  const n = getNpc(s, i, N), p = getNpc(s, s.playerIdx, P), x0 = n.gridX, y0 = n.gridY;
  for (let d = 1; d <= FIRE.reach; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue; const x = x0 + dx, y = y0 + dy;
    if (`${x},${y}` !== skip && deadwoodAt(s, x, y) && cheb(p, x, y) <= FIRE.leash - 4) return { k: 'deadwood', x, y };
  }
  const t = useEnv.toolFor(s, i, 'chop') !== null && nearKind(s, x0, y0, 'tree', FIRE.reach); return t ? { k: 'chop', x: t[0], y: t[1] } : null;
}

// Il pose le foyer à côté de lui et l'allume. Rend '' (c'est fait) ou la clé de ce qui l'empêche.
function light(s, i, ask) {
  const w = waitState(s), old = hearthLit.own(s, w), v = bag(s, i);
  if (old && old.out) { for (const j of bags(s, i, true)) { const r = relight(s, j, old); if (r.ok) { if (ask) w.fire.ask = 1; return ''; } if (/pluie|noyé/.test(r.text)) return 'fire_wet'; } }
  if ((s.structures || []).length >= CAMPSET.room) return 'fire_room';
  const own = bags(s, i, true).find((j) => (bag(s, j).campfire | 0) > 0), wood = own === undefined ? woodFor(s, i) : null; if (own === undefined && !wood) return 'wood';
  const paid = wood ? pay(s, wood) : []; if (own !== undefined && own !== i) { const o = bag(s, own); if (!--o.campfire) delete o.campfire; v.campfire = (v.campfire | 0) + 1; } else if (wood) v.campfire = (v.campfire | 0) + 1;
  const r = placeCampfire(s, i);
  if (!r.ok) { if (wood) { if (!--v.campfire) delete v.campfire; for (const [j, k, q] of paid) bag(s, j)[k] = (bag(s, j)[k] | 0) + q; } return 'fire_room'; } // pas de place : le bois retourne au sac
  const st = s.structures[r.sidx - 1]; w.fire = { by: i, uid: st ? st.uid : 0, x: r.x, y: r.y }; if (ask) w.fire.ask = 1;
  if (wood) s.events.push({ t: 'crafted', idx: i, out: 'campfire', cat: 'build', n: 1, tick: s.tick });
  s.events.push({ t: 'wait_fire', idx: i, x: r.x, y: r.y, k: 'fire', quiet: 1, tick: s.tick });
  return '';
}

function end(s, i, k) { const M = mateState(s), J = M.fire; if (J && J.by === i) M.fire = null; if (k) say(s, i, k); if (J && J.by === i && J.bed && k) bedDown(s, i); }
// Le bois est là : il revient près du héros et monte le feu.
function build(s, i) {
  const p = getNpc(s, s.playerIdx, P), J = mateState(s).fire, put = (st, a) => { const why = light(st, a, J && J.ask); end(st, a, why === 'wood' ? 'fire_short' : why || 'fire_done'); return { ok: !why }; };
  if (cheb(getNpc(s, i, N), p.gridX, p.gridY) <= FIRE.near) return put(s, i);
  return sendOn(s, i, 'fire', p.gridX, p.gridY, { d: s.playerIdx, life: 30, act: put, lost: (st, a, why) => (why === 'off' ? end(st, a, '') : put(st, a)) }); // coincé : il le fait là où il est
}
// Une course au bois ; au retour : assez ? il monte le feu ; sinon l'arbre suivant.
function goWood(s, i) {
  const J = mateState(s).fire, t = J && J.n < FIRE.tries ? woodAt(s, i, J.skip) : null; if (!t) return '';
  J.n++; const go = (st, a) => { const Q = mateState(st).fire; if (!Q || Q.by !== a) return; if (light.ready(st, a)) build(st, a); else if (goWood(st, a)) say(st, a, 'fire_more'); else end(st, a, 'fire_short'); };
  return sendOn(s, i, t.k, t.x, t.y, { leash: FIRE.leash, then: go, lost: (st, a, why) => (why === 'off' ? end(st, a, '') : go(st, a)), line: J.n === 1 && !J.ask ? orderSay(s, i, 'fire_go') : '' }) ? t.k : ''; // demandé : il vient de le dire en réponse
}
light.ready = (s, i) => bags(s, i, true).some((j) => (bag(s, j).campfire | 0) > 0) || !!woodFor(s, i);

// « Fais-nous un feu » (who : qui est là ; le premier est celui à qui l'on parle). Rend { ok, k, by, text } ; k : 'lit', 'built', 'deadwood', 'chop', ''.
export function askFire(s, who, ask = true) {
  const w = waitState(s), p = getNpc(s, s.playerIdx, P), M = mateState(s), up = who.filter((i) => able(s, i)), i = up[0], no = (k) => ({ ok: false, k: '', by: i, text: orderSay(s, i, k) });
  if (i === undefined) return { ok: false, k: '', by: -1, text: '' }; if (s.combat) return no('fight');
  if (hearthLit.at(s, p.gridX, p.gridY, CAMPSET.warm)) return no('fire_lit');
  if (M.fire && goOf(s, M.fire.by)) return { ok: true, k: 'busy', by: M.fire.by, text: orderSay(s, M.fire.by, 'fire_busy') };
  if (!w.m && !w.ask) { w.x = p.gridX; w.y = p.gridY; }
  if (ask) sendOn.drop(s, i); else if (goOf(s, i)) return no(''); M.fire = { by: i, n: 0, ask };
  if (light.ready(s, i) || (hearthLit.own(s, w) && hearthLit.own(s, w).out)) {
    if (cheb(getNpc(s, i, N), p.gridX, p.gridY) > FIRE.near) { build(s, i); return { ok: true, k: 'built', by: i, text: orderSay(s, i, 'fire_go') }; }
    const why = light(s, i, ask); if (why !== 'wood') { M.fire = null; return why ? no(why) : { ok: true, k: 'built', by: i, text: orderSay(s, i, 'fire_done') }; }
  }
  const k = goWood(s, i); if (!k) { M.fire = null; return no('fire_nowood'); }
  const j = up.find((a) => a !== i && !goOf(s, a)), g = goOf(s, i), t = j === undefined || k !== 'deadwood' ? null : woodAt(s, j, `${g.x},${g.y}`); // un camarade part de l'autre côté
  if (t && t.k === 'deadwood' && sendOn(s, j, 'deadwood', t.x, t.y, { leash: FIRE.leash, line: orderSay(s, j, 'fire_help') })) M.fire.skip = `${t.x},${t.y}`;
  return { ok: true, k, by: i, text: orderSay(s, i, 'fire_go') };
}
// Comment i s'y prendrait : 'bag' (un feu au sac), 'build' (la troupe a le bois), 'dead' (bois mort tout près), 'chop' (sa hache) ; ''.
askFire.way = (s, i) => {
  if (getNpc(s, i, N).bitFlags & FL.BEAST) return ''; if ((bag(s, i).campfire | 0) > 0) return 'bag'; if (light.ready(s, i)) return 'build';
  const t = woodAt(s, i); return !t ? '' : t.k === 'chop' ? 'chop' : 'dead';
};
askFire.has = (s, i) => (bag(s, i).campfire | 0) > 0 || Object.keys(WAYS[0]).every((k) => (bag(s, i)[k] | 0) >= WAYS[0][k]); // de quoi faire un feu tout de suite, rien que dans son sac
askFire.busy = (s) => { const J = s.wt && s.wt.mate && s.wt.mate.fire; return J && goOf(s, J.by) ? J.by : -1; }; // qui est parti au bois, ou -1
askFire.bed = (s, i) => { const b = askFire.busy(s) === i; if (b) s.wt.mate.fire.bed = 1; return b; }; // le feu d'abord, puis il ira dormir
