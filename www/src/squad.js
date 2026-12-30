// www/src/squad.js — Ordres aux recrues (Kenshi / Baldur's Gate), pur (aucun DOM) : sélection, ordres, attitudes, formation,
// déplacement hors combat (petit A* borné) et plan de tour en combat. Données : s.ext[i].order/stance/ax/ay/tgt, s.squad.sel.
import { downOf } from './balance.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js'; import { levelOf } from './fold.js';
import { enterCombat, execAction } from './combat.js'; import { comboAct } from './combo_ai.js';
import { politeStep } from './crowd.js'; import { occupantAt } from './collide.js';
import { aggress, isFeud } from './relations.js'; import { pickFoe, joinLate, MATE } from './mate_fight.js';
import { ranksOf, seatAt, trace, formOf, TRACE } from './formation.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, P = {};
export const ORDERS = [
  { k: 'follow', label: 'Suivre', hint: 'En formation avec toi', ico: 'flank', g: '➜' },
  { k: 'hold', label: 'Tenir', hint: 'Ne bouge plus d\'ici', ico: 'guard', g: '⛨' },
  { k: 'goto', label: 'Aller à…', hint: 'Touche le sol', pick: 'cell', g: '⌖' },
  { k: 'attack', label: 'Attaquer…', hint: 'Touche un ennemi', pick: 'npc', ico: 'attack', g: '⚔' },
  { k: 'defend', label: 'Protéger', hint: 'Colle à toi, frappe tes agresseurs', g: '🛡' },
  { k: 'retreat', label: 'Repli', hint: 'Rompt le combat, revient vers toi', ico: 'retreat', g: '↩' }
];
export const STANCES = [{ k: 'agg', label: 'Agressif', hint: 'Va chercher l\'ennemi' }, { k: 'def', label: 'Défensif', hint: 'Reste près de toi, garde levée' }, { k: 'pas', label: 'Passif', hint: 'Ne fait que rendre les coups' }];
const LINES = { follow: 'Je te suis.', hold: 'Je tiens ici.', goto: 'J\'y vais.', attack: 'À l\'attaque !', defend: 'Je te couvre.', retreat: 'On décroche !' };
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const alive = (s, i) => i >= 0 && i < s.npcCount && (getNpc(s, i, B).bitFlags & FL.ALIVE) && !(getNpc(s, i, B).bitFlags & FL.CARCASS);
const sq = (s) => s.squad || (s.squad = { sel: [], dx: 0, dy: 1 });

export const isMate = (s, i) => { const e = s.ext[i]; return !!e && !!e.follow && i !== s.playerIdx && alive(s, i); };
export function mates(s) { const out = []; for (let i = 0; i < s.ext.length; i++) if (isMate(s, i)) out.push(i); return out; }
// Gens et bêtes à part : la place se compte en gens (mates.MAX), le chien et le cheval ne prennent celle de personne. shown : l'ordre des
// portraits (les gens d'abord, puis les bêtes ; le cheval qu'on monte n'en a pas).
mates.MAX = 4;
mates.men = (s) => mates(s).filter((i) => !(getNpc(s, i, B).bitFlags & FL.BEAST));
mates.full = (s) => mates.men(s).length >= mates.MAX;
mates.shown = (s) => { const m = mates(s), men = mates.men(s); return men.concat(m.filter((i) => !men.includes(i) && s.ext[i].order !== 'ride')); };
export const orderOf = (s, i) => (s.ext[i] && s.ext[i].order) || 'follow';
export const stanceOf = (s, i) => (s.ext[i] && s.ext[i].stance) || 'agg';

// Sélection : vide = toute l'escouade.
const under = (s) => mates(s).filter((i) => s.ext[i].order !== 'ride'); // le cheval monté n'obéit qu'aux rênes : un ordre à tous mettait le héros à pied
export function selected(s) { const m = under(s), sel = sq(s).sel.filter((i) => m.includes(i)); return sel.length ? sel : m; }
export function toggleSelect(s, i) {
  const S = sq(s); if (i < 0) { S.sel = []; return S.sel; }
  const m = under(s); if (!m.includes(i)) return S.sel;
  S.sel = S.sel.filter((j) => m.includes(j));
  S.sel = S.sel.includes(i) ? S.sel.filter((j) => j !== i) : S.sel.concat(i);
  if (S.sel.length === m.length) S.sel = [];
  return S.sel;
}

toggleSelect.only = (s, i) => { sq(s).sel = under(s).includes(i) ? [i] : []; return sq(s).sel; }; // lui seul (portrait ou compagnon touché)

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
  if (!ORDERS.some((x) => x.k === k)) return { ok: false, text: 'Ordre inconnu.', n: 0 };
  if (k === 'attack' && !canAttack(s, o.target)) return { ok: false, text: 'Ce n\'est pas un ennemi.', n: 0 };
  if (giveOrder.rouse) giveOrder.rouse(s, who, k); // qui dormait se lève, le camp se plie (mate_order.js)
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

const wall = (s, x, y, i) => !!(s.blocked && s.blocked(x, y)) && !(s.ford && s.ford(x, y, i)); // décor seul : le coin se juge depuis la case du chemin, pas depuis celle de la recrue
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
      if (dx && dy && (wall(s, nx, y, i) || wall(s, x, ny, i))) continue;
      if ((wall(s, nx, ny, i) || occupantAt(s, nx, ny, i) >= 0) && !(nx === gx && ny === gy)) continue;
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
stepSquad.heard = (s) => { const L = s._ls; return L && L.busy >= 0 && s.tick - L.at <= 30 ? L.busy : -1; }; // à qui le héros parle (dialogue ouvert, listen.lendEar), ou -1 : il ne s'en va pas au milieu d'une phrase

// Par pas de simulation, hors combat : chaque recrue applique son ordre. Retourne le nombre de pas faits.
export function stepSquad(s, L = null) { // L : les compagnons vivants, quand l'appelant vient de les relever (interact_beast.stepCompanions)
  if (s.playerIdx < 0) return 0; if (s.combat) return joinLate(s); // la mêlée a commencé sans eux : ils accourent (mate_fight.js)
  const p = getNpc(s, s.playerIdx, P), S = sq(s), list = L || mates(s), go = s.wt && s.wt.mate && s.wt.mate.go, stay = s.wt && s.wt.mate && s.wt.mate.stay, talk = stepSquad.heard(s), cp = s.wt && s.wt.wait && s.wt.wait.ask ? s.wt.wait : null; let moved = 0;
  const z = S.tr && S.tr[S.tr.length - 1]; if (z && (p.gridX !== z[0] || p.gridY !== z[1])) { S.dx = Math.sign(p.gridX - z[0]); S.dy = Math.sign(p.gridY - z[1]); S.pas = {}; } // le sens de sa marche, aussi dans l'ouest du monde (x < 0)
  const tr = trace(S, p.gridX, p.gridY), form = formOf(s), walk4 = list.filter((i) => !/^(hold|goto|attack|ride)$/.test(s.ext[i].order || '')), fk = form === 'file' ? `${p.gridX},${p.gridY}:${walk4}` : ''; // en file, le rang se garde tant que le héros ne bouge pas
  const pas = S.pas || (S.pas = {}), rk = fk && S.fk === fk ? S.rk : (S.rk = ranksOf(s, walk4, form)); S.fk = fk;
  list.forEach((i, r0) => {
    const e = s.ext[i], n = getNpc(s, i, B), o = e.order || 'follow', d = cheb(n, p), rank = rk[i] ?? r0, rc = s.react && s.react[i]; if (levelOf(n.gridX) !== null || (n.bitFlags & FL.ASLEEP && o !== 'ride')) return; // resté à un autre étage : levels.js le ramène ; endormi : il dort
    if (o === 'ride') { if (n.gridX !== p.gridX || n.gridY !== p.gridY) { setNpc(s, i, { gridX: p.gridX, gridY: p.gridY }); moved++; } return; } // le cheval que monte le héros reste sous lui (steed.js)
    if (downOf(s, i)) return; // tombé : il se relève, puis rattrape le groupe
    if (rc && rc.act === 'engage' && rc.t > s.tick) return; // au contact d'une menace (npc_react.js) : pas de tiraillement avec la formation
    if (i === talk || (go && go[i]) || (stay && stay[i] > s.tick && d <= 9)) return; // en course (mate_go.js) : il revient de lui-même ; ou il finit sa phrase avec quelqu'un du bourg (mate_town.js)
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
    if (cp && o === 'follow') { if (Math.max(Math.abs(n.gridX - cp.x), Math.abs(n.gridY - cp.y)) > 4 && (s.tick + i) % 4 === 0 && walk(s, i, cp.x, cp.y)) moved++; return; } // le camp que le héros a fait monter : chacun y reste pendant qu'il va et vient autour
    if (o === 'retreat' && d <= 2) e.order = 'follow';
    if (d > 24) { const c = tr[Math.max(0, tr.length - 1 - TRACE.back)], f = spot(s, c[0], c[1], rank, i); setNpc(s, i, { gridX: f[0], gridY: f[1] }); moved++; return; } // perdu : il reparaît sur la trace du héros
    const [gx, gy] = seatAt(s, S, rank, walk4.length, o === 'defend', form), dg = Math.max(Math.abs(n.gridX - gx), Math.abs(n.gridY - gy)), ds = Math.max(Math.abs(gx - p.gridX), Math.abs(gy - p.gridY)), near = dg <= 1 && d <= (o === 'defend' ? 1 : Math.max(2, ds)); // ds : sa place à elle peut être loin du héros (bout de file)
    if (dg === 0 || (o !== 'defend' && (pas[i] | 0) > 24 && d <= Math.max(2, ds) + 1) || (near && (form === 'back' || o === 'defend' || busy(s, gx, gy, i))) || (s.tick + i) % ((d > 6 ? 2 : 4) + ((n.posture | 0) % 3 ? 2 : 0))) return; // baissé : il avance à pas comptés (squad_sense.js)
    if (d > Math.max(TRACE.far, ds) && dg > 2) { const q = trace.next(tr, n.gridX, n.gridY); if (q && walk(s, i, q[0], q[1])) { moved++; return; } const f = q && trace.next(tr, n.gridX, n.gridY, (x, y) => occupantAt(s, x, y, i) >= 0); if (f && f !== q && walk(s, i, f[0], f[1])) { moved++; return; } } // distancé : par où le héros est passé
    if (walk(s, i, gx, gy)) { moved++; pas[i] = (pas[i] | 0) + 1; } // pas faits depuis que le héros s'est arrêté : sa place est murée par les autres, il finit par se poser
  });
  return moved;
}

// Plan de tour en combat pour une recrue : null si ce n'est pas une recrue (IA normale). mate : même sans cible elle joue (mate_fight.regroup).
// { target, hold (ne se déplace pas), flee (rejoint le héros), leash (cases max autour du héros), near (où elle se tient), pas (passive) }.
export function squadPlan(s, idx) {
  if (!isMate(s, idx) || !s.combat) return null;
  const e = s.ext[idx], o = e.order || 'follow', st = e.stance || 'agg', tight = o === 'defend' || st === 'def';
  if (o === 'retreat') return { target: -1, flee: true, near: MATE.near, mate: 1 };
  if (o === 'attack' && alive(s, e.tgt) && s.combat.slots.includes(e.tgt)) return { target: e.tgt, near: MATE.near, mate: 1 };
  return { target: pickFoe(s, idx, o, st), hold: o === 'hold', leash: tight ? MATE.leash : 0, near: o === 'defend' ? 1 : MATE.near, pas: st === 'pas', mate: 1 };
}

// Une action de recrue en combat : 'attack' | 'move' | 'done'.
squadPlan.step = function (s, idx, plan) {
  if (!alive(s, plan.target)) return 'done';
  const r = execAction(s, idx, comboAct(s, idx, plan.target)); // son enchaînement : zone, pied, coude, bouclier (combo_ai.js)
  if (r.ok) return 'attack';
  if (r.reason !== 'range' || plan.hold) return 'done';
  const me = getNpc(s, idx, A), t = getNpc(s, plan.target, B), p = getNpc(s, s.playerIdx, P), x0 = me.gridX, y0 = me.gridY, nx = x0 + Math.sign(t.gridX - x0), ny = y0 + Math.sign(t.gridY - y0);
  const far = plan.leash ? Math.max(plan.leash, cheb(me, p) - 1) : 0; // hors laisse, un pas qui rapproche du héros reste permis
  for (const [x, y] of [[nx, ny], [nx, y0], [x0, ny]]) {
    if ((x === x0 && y === y0) || (far && Math.max(Math.abs(x - p.gridX), Math.abs(y - p.gridY)) > far)) continue;
    if (execAction(s, idx, { kind: 'move', x, y }).ok) return 'move';
  }
  return 'done';
};
