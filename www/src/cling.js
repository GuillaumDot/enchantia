// www/src/cling.js — S'accrocher à la wyrm (pur, headless ; P3 climb_monster, à la Dragon's Dogma). En combat, au contact de la wyrm,
// un grimpeur (Grimpe 20 au moins, deux bras sains, pas sous un sac trop lourd) saute à son cou pour 4 PA : jet de Grimpe. Accroché,
// il frappe depuis le dos (+25 au toucher) et elle le mord mal (−20). À chaque tour de la bête, elle se démène : 20 % de chances de le
// jeter, 15 % de plus par tour tenu, 1 % de moins par niveau de Grimpe au-delà de 20 ; au 4e tour, il lâche de toute façon. Jeté :
// 2 à 5 de dégâts, une case plus loin, déséquilibré 2 PA. Lâcher coûte 1 PA (le même geste). La wyrm qui bouge l'emporte d'une case ;
// lui qui s'éloigne, ou l'un des deux mort, et c'est fini. État dans le combat (s.combat.cling[i] = { b, n, x, y, bx, by }), jamais
// sauvé. combat_env.js appelle clingPreview / clingExec (geste 'cling'), clingTurn (début de tour), clingBack (toucher) ; combat_ai.js
// clingAi ; le rendu (cling_fx.js) lit clingOf et les événements cling, cling_shake, cling_off.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { loadOf } from './body.js';
import { beastKind } from './herd.js';
import { climbLevel } from './climb.js';
import { harm } from './combat_body.js';

const C = MATH_CAPS, FL = C.FLAGS, A = {}, B = {};
export const CLING = Object.freeze({ ap: 4, letAp: 1, lvl: 20, hit: 40, perLvl: 1.5, back: 25, neck: 20, hold: 3, shake: 20, perTurn: 15, perLvlOff: 1, dmg: [2, 5], stun: 2, ai: 0.5 });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const clamp = (lo, hi, v) => (v < lo ? lo : v > hi ? hi : v);
const slotOf = (cb, i) => { for (let k = 0; k < cb.n; k++) if (cb.slots[k] === i) return k; return -1; };

// L'accroche de i ({ b : la bête, n : ses tours déjà secoués, x, y, bx, by : cases au dernier relevé }), ou null.
export const clingOf = (s, i) => { const g = s.combat && s.combat.cling; return (g && g[i]) || null; };

// t est-il une bête où s'accrocher (la wyrm, vivante) ?
export function clingTarget(s, t) {
  if (t == null || t < 0 || t >= s.npcCount) return false; const n = getNpc(s, t, B);
  return !!(n.bitFlags & FL.ALIVE) && !!(n.bitFlags & FL.BEAST) && beastKind(n, s.ext[t]) === 'wyrm';
}

// Aperçu du geste (combat_env.envPreview) : res.ap, res.hit, res.let (lâcher), res.reason.
export function clingPreview(s, idx, act, apLeft, res) {
  const t = act.targetIdx, c = clingOf(s, idx); res.notes = res.notes || [];
  if (c && c.b === t) { res.ap = CLING.letAp; res.let = 1; res.ok = apLeft >= res.ap; res.reason = res.ok ? '' : 'ap'; return res; } // lâcher prise
  if (!s.combat || c || !clingTarget(s, t)) { res.reason = 'target'; return res; }
  const a = getNpc(s, idx, A), e = s.ext[idx]; if (a.bitFlags & FL.BEAST || t === idx) { res.reason = 'target'; return res; }
  const lvl = climbLevel(s, idx, a); if (lvl < CLING.lvl) { res.reason = 'climb'; return res; }
  if (((a.injuryFlags | 0) | ((e && e.bone) | 0)) & 3 || loadOf(a).lvl >= 2) { res.reason = 'arms'; return res; } // deux bras, pas de sac trop lourd
  if (cheb(a, getNpc(s, t, B)) > 1) { res.reason = 'range'; return res; }
  res.ap = CLING.ap; res.hit = clamp(10, 90, Math.round(CLING.hit + (lvl - CLING.lvl) * CLING.perLvl + ((a.bodyFitness | 0) - 100) / 10)); res.notes.push(`Grimpe ${lvl}`);
  res.ok = apLeft >= res.ap; if (!res.ok) res.reason = 'ap'; return res;
}

function off(s, cb, i, why) { const c = cb.cling[i]; delete cb.cling[i]; s.events.push({ t: 'cling_off', a: i, d: c.b, why, tick: s.tick }); }

// Le geste (combat_env.envExec ; les PA sont déjà débités).
export function clingExec(s, cb, slot, idx, act, pv) {
  const t = act.targetIdx, g = cb.cling || (cb.cling = {});
  if (pv.let) { off(s, cb, idx, 'let'); return { ok: true, kind: 'cling', let: 1 }; }
  setNpc(s, idx, { actionAnim: 2, targetId: t + 1 });
  if (s.rng() * 100 >= pv.hit) { s.events.push({ t: 'cling', a: idx, d: t, ok: false, tick: s.tick }); return { ok: true, hit: false, kind: 'cling' }; }
  const a = getNpc(s, idx, A), d = getNpc(s, t, B); g[idx] = { b: t, n: 0, x: a.gridX, y: a.gridY, bx: d.gridX, by: d.gridY };
  s.events.push({ t: 'cling', a: idx, d: t, ok: true, tick: s.tick }); return { ok: true, hit: true, kind: 'cling' };
}

// Toucher (combat_env.envMods) : + du dos pour l'accroché qui frappe sa bête, − pour la bête qui le cherche sur son cou. Rend le bonus.
export function clingBack(s, ai, ti, notes) {
  const c = clingOf(s, ai), o = clingOf(s, ti);
  if (c && c.b === ti) { notes.push(`Accroché à son cou +${CLING.back}`); return CLING.back; }
  if (o && o.b === ai) { notes.push(`Sur son cou −${CLING.neck}`); return -CLING.neck; }
  return 0;
}

function freeNear(s, i, cx, cy, fx, fy, out) { // case libre voisine de (cx, cy), la plus proche de (fx, fy)
  let bd = 1e9; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = cx + dx, y = cy + dy, d = Math.hypot(x - fx, y - fy); if ((!dx && !dy) || d >= bd || (s.blocked && s.blocked(x, y, i))) continue; bd = d; out[0] = x; out[1] = y;
  }
  return bd < 1e9;
}

// Les accroches tiennent-elles encore ? La bête qui a bougé emporte son grimpeur ; lui qui s'est éloigné a lâché.
export function clingKeep(s, cb) {
  const g = cb.cling; if (!g) return; const P = [0, 0];
  for (const k in g) {
    const i = +k, c = g[k], a = getNpc(s, i, A), d = getNpc(s, c.b, B);
    if (!(a.bitFlags & FL.ALIVE) || !(d.bitFlags & FL.ALIVE) || slotOf(cb, i) < 0) { off(s, cb, i, 'end'); continue; }
    const moved = a.gridX !== c.x || a.gridY !== c.y, carried = d.gridX !== c.bx || d.gridY !== c.by;
    if (moved && !carried && cheb(a, d) > 0) { off(s, cb, i, 'let'); continue; }
    if (cheb(a, d) > 1) { if (!freeNear(s, i, d.gridX, d.gridY, a.gridX, a.gridY, P)) { off(s, cb, i, 'drop'); continue; } setNpc(s, i, { gridX: P[0], gridY: P[1] }); }
    const n = getNpc(s, i, A); c.x = n.gridX; c.y = n.gridY; c.bx = d.gridX; c.by = d.gridY;
  }
}

// Début de tour (combat_env.turnEnv) : les accroches relues, puis la bête dont c'est le tour se démène. Rend le nombre de jetés.
export function clingTurn(s, cb) {
  const g = cb.cling; if (!g) return 0; clingKeep(s, cb); const b = cb.slots[cb.turn]; let k = 0;
  for (const key in g) {
    const i = +key, c = g[key]; if (c.b !== b) continue; c.n++;
    const p = clamp(5, 95, CLING.shake + CLING.perTurn * (c.n - 1) - (climbLevel(s, i) - CLING.lvl) * CLING.perLvlOff);
    if (c.n <= CLING.hold && s.rng() * 100 >= p) { s.events.push({ t: 'cling_shake', a: i, d: b, n: c.n, tick: s.tick }); continue; }
    const a = getNpc(s, i, A), d = getNpc(s, b, B), x = a.gridX + Math.sign(a.gridX - d.gridX), y = a.gridY + Math.sign(a.gridY - d.gridY); k++;
    off(s, cb, i, c.n > CLING.hold ? 'spent' : 'thrown'); if (!(s.blocked && s.blocked(x, y, i))) setNpc(s, i, { gridX: x, gridY: y }); // jeté une case plus loin
    const st = slotOf(cb, i); if (st >= 0) { const E = cb.env || (cb.env = { guard: new Uint8Array(C.BUBBLE_SLOTS), stun: new Uint8Array(C.BUBBLE_SLOTS) }); E.stun[st] = CLING.stun; E.guard[st] = 0; }
    harm(s, b, i, CLING.dmg[0] + Math.floor(s.rng() * (CLING.dmg[1] - CLING.dmg[0] + 1)), 'thrown');
  }
  return k;
}

// L'IA (combat_ai.js) : au contact de la wyrm, un grimpeur qui le peut s'y accroche une fois sur deux. Rend vrai s'il le tente.
export function clingAi(s, idx, t, ap) {
  if (clingOf(s, idx) || !clingTarget(s, t)) return false; const pv = clingPreview(s, idx, { targetIdx: t }, ap, {});
  return pv.ok && pv.hit >= 35 && s.rng() < CLING.ai;
}
