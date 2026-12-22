// www/src/squad.js — Ordres aux recrues (Kenshi / Baldur's Gate), pur (aucun DOM) : sélection, ordres, attitudes, formation,
// déplacement hors combat (petit A* borné) et plan de tour en combat. Données : s.ext[i].order/stance/ax/ay/tgt, s.squad.sel.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { enterCombat, execAction } from './combat.js'; import { comboAct } from './combo_ai.js';
import { politeStep } from './crowd.js'; import { occupantAt } from './collide.js';
import { foes, aggress, isFeud } from './relations.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, P = {};
export const ORDERS = [
  { k: 'follow', label: 'Suivre', hint: 'En formation derrière toi', ico: 'flank', g: '➜' },
  { k: 'hold', label: 'Tenir', hint: 'Ne bouge plus d\'ici', ico: 'guard', g: '⛨' },
  { k: 'goto', label: 'Aller à…', hint: 'Touche le sol', pick: 'cell', g: '⌖' },
  { k: 'attack', label: 'Attaquer…', hint: 'Touche un ennemi', pick: 'npc', ico: 'attack', g: '⚔' },
  { k: 'defend', label: 'Protéger', hint: 'Colle à toi, frappe tes agresseurs', g: '🛡' },
  { k: 'retreat', label: 'Repli', hint: 'Rompt le combat, revient vers toi', ico: 'retreat', g: '↩' }
];
export const STANCES = [{ k: 'agg', label: 'Agressif' }, { k: 'def', label: 'Défensif' }, { k: 'pas', label: 'Passif' }];
const LINES = { follow: 'Je te suis.', hold: 'Je tiens ici.', goto: 'J\'y vais.', attack: 'À l\'attaque !', defend: 'Je te couvre.', retreat: 'On décroche !' };
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const alive = (s, i) => i >= 0 && i < s.npcCount && (getNpc(s, i, B).bitFlags & FL.ALIVE) && !(getNpc(s, i, B).bitFlags & FL.CARCASS);
const sq = (s) => s.squad || (s.squad = { sel: [], dx: 0, dy: 1, px: -1, py: -1 });

export const isMate = (s, i) => { const e = s.ext[i]; return !!e && !!e.follow && i !== s.playerIdx && alive(s, i); };
export function mates(s) { const out = []; for (const k in s.ext) if (isMate(s, +k)) out.push(+k); return out.sort((a, b) => a - b); }
export const orderOf = (s, i) => (s.ext[i] && s.ext[i].order) || 'follow';
export const stanceOf = (s, i) => (s.ext[i] && s.ext[i].stance) || 'agg';

// Sélection : vide = toute l'escouade.
export function selected(s) { const m = mates(s), sel = sq(s).sel.filter((i) => m.includes(i)); return sel.length ? sel : m; }
export function toggleSelect(s, i) {
  const S = sq(s); if (i < 0) { S.sel = []; return S.sel; }
  const m = mates(s); if (!m.includes(i)) return S.sel;
  S.sel = S.sel.filter((j) => m.includes(j));
  S.sel = S.sel.includes(i) ? S.sel.filter((j) => j !== i) : S.sel.concat(i);
  if (S.sel.length === m.length) S.sel = [];
  return S.sel;
}

// Une cible est attaquable si elle est hostile ou si c'est une bête sauvage non apprivoisée.
export function canAttack(s, t) {
  if (!alive(s, t) || t === s.playerIdx || isMate(s, t)) return false;
  const n = getNpc(s, t, B), e = s.ext[t];
  return n.faction >= 2 || isFeud(s, t) || !!(n.bitFlags & FL.HOSTILE) || (!!(n.bitFlags & FL.BEAST) && !(e && (e.tamed || e.calm > s.tick)));
}

// Donne un ordre aux recrues sélectionnées. o : { x, y } pour goto, { target } pour attack. Retour : { ok, text, n }.
export function giveOrder(s, k, o = {}) {
  const who = selected(s);
  if (!who.length) return { ok: false, text: 'Aucune recrue à commander.', n: 0 };
  if (k === 'attack' && !canAttack(s, o.target)) return { ok: false, text: 'Ce n\'est pas un ennemi.', n: 0 };
  who.forEach((i, r) => {
    const e = s.ext[i], n = getNpc(s, i, B); e.order = k; e.path = null; if (s.react && s.react[i] && s.react[i].act === 'engage') delete s.react[i]; // un nouvel ordre prime sur l'engagement en cours
     e.tgt = k === 'attack' ? o.target : -1;
    if (k === 'hold') { e.ax = n.gridX; e.ay = n.gridY; }
    if (k === 'goto') { const f = spot(s, o.x, o.y, r, i); e.ax = f[0]; e.ay = f[1]; }
  });
  s.events.push({ t: 'squad_order', k, who: who.slice(), tick: s.tick });
  return { ok: true, text: `${who.length > 1 ? who.length + ' recrues' : '1 recrue'} : ${ORDERS.find((x) => x.k === k).label.replace('…', '')}`, n: who.length, line: LINES[k] };
}
export function setStance(s, k) { const who = selected(s); who.forEach((i) => { s.ext[i].stance = k; }); return who.length; }

// Case libre la plus proche de (x, y) en anneaux, décalée par rang pour ne pas s'empiler.
const RING = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]];
function spot(s, x, y, rank, self) {
  for (let r = rank; r < RING.length + rank; r++) { const [dx, dy] = RING[r % RING.length], nx = x + dx, ny = y + dy; if (!busy(s, nx, ny, self)) return [nx, ny]; }
  return [x, y];
}
function busy(s, x, y, self) {
  return !!(s.blocked && s.blocked(x, y, self)) || occupantAt(s, x, y, self) >= 0; // une seule règle d'occupation (collide.js)
}

// Premier pas vers (gx, gy) : direct si possible, sinon A* borné (rayon 14, 600 nœuds) sur les cases libres.
function nextStep(s, i, gx, gy) {
  const n = getNpc(s, i, A), x0 = n.gridX, y0 = n.gridY, sx = Math.sign(gx - x0), sy = Math.sign(gy - y0);
  if (!busy(s, x0 + sx, y0 + sy, i)) return [x0 + sx, y0 + sy];
  const key = (x, y) => (x - x0 + 64) * 256 + (y - y0 + 64), open = [[x0, y0, 0]], from = new Map([[key(x0, y0), -1]]), g = new Map([[key(x0, y0), 0]]);
  let best = null, bh = 1e9;
  for (let it = 0; open.length && it < 600; it++) {
    let bi = 0; for (let j = 1; j < open.length; j++) if (open[j][2] < open[bi][2]) bi = j;
    const [x, y] = open.splice(bi, 1)[0], h = Math.max(Math.abs(gx - x), Math.abs(gy - y));
    if (h < bh) { bh = h; best = [x, y]; } if (h === 0) break;
    for (const [dx, dy] of RING.slice(1, 9)) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny), c = g.get(key(x, y)) + 1;
      if (Math.abs(nx - x0) > 14 || Math.abs(ny - y0) > 14 || g.has(k) && g.get(k) <= c) continue;
      if (busy(s, nx, ny, i) && !(nx === gx && ny === gy)) continue;
      g.set(k, c); from.set(k, key(x, y)); open.push([nx, ny, c + Math.max(Math.abs(gx - nx), Math.abs(gy - ny))]);
    }
  }
  if (!best || (best[0] === x0 && best[1] === y0)) return null;
  let k = key(best[0], best[1]), prev = from.get(k);
  while (prev !== key(x0, y0) && prev !== -1 && prev !== undefined) { k = prev; prev = from.get(k); }
  const x = ((k / 256) | 0) - 64 + x0, y = (k % 256) - 64 + y0;
  return busy(s, x, y, i) ? null : [x, y];
}
function walk(s, i, gx, gy) {
  const st = nextStep(s, i, gx, gy); if (st) { setNpc(s, i, { gridX: st[0], gridY: st[1] }); return true; }
  const n = getNpc(s, i, A), x = n.gridX + Math.sign(gx - n.gridX), y = n.gridY + Math.sign(gy - n.gridY); // coincé dans la foule
  return (x !== n.gridX || y !== n.gridY) && !!politeStep(s, i, x, y, null, null, 1);
}

stepSquad.walk = walk; // un pas vers (gx, gy) : courses des compagnons (mate_go.js)

// Formation derrière le héros selon sa dernière direction de marche (rang 0 derrière, puis flancs arrière).
function slot(s, rank, tight) {
  const p = getNpc(s, s.playerIdx, P), S = sq(s), bx = -S.dx, by = -S.dy, qx = -by, qy = bx, c = (v) => Math.max(-2, Math.min(2, v));
  const off = (tight ? [[bx, by], [qx, qy], [-qx, -qy], [bx + qx, by + qy]] : [[2 * bx, 2 * by], [bx + qx, by + qy], [bx - qx, by - qy], [2 * bx + qx, 2 * by + qy]])[rank % 4];
  return [p.gridX + c(off[0]), p.gridY + c(off[1])];
}

// Par pas de simulation, hors combat : chaque recrue applique son ordre. Retourne le nombre de pas faits.
export function stepSquad(s) {
  if (s.combat || s.playerIdx < 0) return 0;
  const p = getNpc(s, s.playerIdx, P), S = sq(s), list = mates(s), go = s.wt && s.wt.mate && s.wt.mate.go; let moved = 0;
  if (S.px >= 0 && (p.gridX !== S.px || p.gridY !== S.py)) { S.dx = Math.sign(p.gridX - S.px); S.dy = Math.sign(p.gridY - S.py); }
  S.px = p.gridX; S.py = p.gridY;
  list.forEach((i, rank) => {
    const e = s.ext[i], n = getNpc(s, i, B), o = e.order || 'follow', d = cheb(n, p), rc = s.react && s.react[i];
    if (o === 'ride') { if (n.gridX !== p.gridX || n.gridY !== p.gridY) { setNpc(s, i, { gridX: p.gridX, gridY: p.gridY }); moved++; } return; } // le cheval que monte le héros reste sous lui (steed.js)
    if (rc && rc.act === 'engage' && rc.t > s.tick) return; // au contact d'une menace (npc_react.js) : pas de tiraillement avec la formation
    if (go && go[i]) return; // en course (mate_go.js) : il revient de lui-même
    if (o === 'hold' || o === 'goto') {
      if (e.ax === undefined) { e.ax = n.gridX; e.ay = n.gridY; }
      const da = Math.max(Math.abs(n.gridX - e.ax), Math.abs(n.gridY - e.ay));
      if (da === 0) { if (o === 'goto') { e.order = 'hold'; s.events.push({ t: 'squad_arrive', idx: i, tick: s.tick }); } return; }
      if ((s.tick + i) % (da > 6 ? 2 : 4)) return;
      if (walk(s, i, e.ax, e.ay)) moved++; else if (o === 'goto' && da <= 1) e.order = 'hold';
      return;
    }
    if (o === 'attack') {
      if (!canAttack(s, e.tgt)) { e.order = 'follow'; e.tgt = -1; return; }
      const t = getNpc(s, e.tgt, A);
      if (cheb(n, t) <= 1) { aggress(s, e.tgt, i); enterCombat(s, cheb(n, p) <= 7 ? s.playerIdx : i); return; }
      if ((s.tick + i) % 2 === 0 && walk(s, i, t.gridX, t.gridY)) moved++;
      return;
    }
    if (o === 'follow' && d <= 3 && s.rt && s.rt[i] && s.rt[i].gvT > s.tick) return; // engagé à l'instant : la poignée de main d'abord (interact_npc.js)
    if (o === 'retreat' && d <= 2) e.order = 'follow';
    if (d > 24) { const f = spot(s, ...slot(s, rank, false), rank, i); setNpc(s, i, { gridX: f[0], gridY: f[1] }); moved++; return; } // trop loin : rejoint
    const [gx, gy] = slot(s, rank, o === 'defend'), dg = Math.max(Math.abs(n.gridX - gx), Math.abs(n.gridY - gy));
    if (dg === 0 || (d <= (o === 'defend' ? 1 : 2) && dg <= 1) || (s.tick + i) % ((d > 6 ? 2 : 4) + ((n.posture | 0) % 3 ? 2 : 0))) return; // baissé : il avance à pas comptés (squad_sense.js)
    if (walk(s, i, gx, gy)) moved++;
  });
  return moved;
}

// Plan de tour en combat pour une recrue : null si ce n'est pas une recrue (IA normale).
// { target, hold (ne se déplace pas), flee (s'éloigne de l'ennemi), leash (cases max autour du héros) }.
export function squadPlan(s, idx) {
  if (!isMate(s, idx) || !s.combat) return null;
  const e = s.ext[idx], o = e.order || 'follow', st = e.stance || 'agg', cb = s.combat, me = getNpc(s, idx, A), p = getNpc(s, s.playerIdx, P);
  if (o === 'retreat') return { target: -1, flee: true };
  if (o === 'attack' && alive(s, e.tgt) && cb.slots.includes(e.tgt)) return { target: e.tgt };
  if (st === 'pas') return { target: -1, hold: o === 'hold' };
  const ref = o === 'defend' ? p : me; let best = -1, bd = 1e9;
  for (let j = 0; j < cb.n; j++) {
    const t = cb.slots[j]; if (t === idx || !alive(s, t)) continue;
    const n = getNpc(s, t, B); if (!foes(s, idx, t)) continue;
    const d = cheb(n, ref) - (s.memory && s.memory.get(t) > s.tick ? 2 : 0);
    if ((st === 'def' || o === 'defend') && cheb(n, p) > 4 && cheb(n, me) > 1) continue; // défensif : ne part pas loin du héros
    if (d < bd) { bd = d; best = t; }
  }
  return { target: best, hold: o === 'hold', leash: o === 'defend' || st === 'def' ? 3 : 0 };
}

// Une action de recrue en combat : 'attack' | 'move' | 'done'.
squadPlan.step = function (s, idx, plan) {
  const me = getNpc(s, idx, A);
  if (plan.flee) {
    let foe = null, fd = 1e9; for (let j = 0; j < s.combat.n; j++) { const t = s.combat.slots[j]; if (!alive(s, t)) continue; const n = getNpc(s, t, B); if (foes(s, idx, t) && cheb(n, me) < fd) { fd = cheb(n, me); foe = { x: n.gridX, y: n.gridY }; } }
    if (!foe || fd > 6) return 'done';
    const x = me.gridX + Math.sign(me.gridX - foe.x), y = me.gridY + Math.sign(me.gridY - foe.y);
    return execAction(s, idx, { kind: 'move', x, y }).ok || execAction(s, idx, { kind: 'move', x, y: me.gridY }).ok || execAction(s, idx, { kind: 'move', x: me.gridX, y }).ok ? 'move' : 'done';
  }
  if (!alive(s, plan.target)) return 'done';
  const r = execAction(s, idx, comboAct(s, idx, plan.target)); // son enchaînement : zone, pied, coude, bouclier (combo_ai.js)
  if (r.ok) return 'attack';
  if (r.reason !== 'range' || plan.hold) return 'done';
  const t = getNpc(s, plan.target, B), p = getNpc(s, s.playerIdx, P), x0 = me.gridX, y0 = me.gridY, nx = x0 + Math.sign(t.gridX - x0), ny = y0 + Math.sign(t.gridY - y0);
  for (const [x, y] of [[nx, ny], [nx, y0], [x0, ny]]) {
    if ((x === x0 && y === y0) || (plan.leash && Math.max(Math.abs(x - p.gridX), Math.abs(y - p.gridY)) > plan.leash)) continue;
    if (execAction(s, idx, { kind: 'move', x, y }).ok) return 'move';
  }
  return 'done';
};
