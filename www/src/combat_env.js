// www/src/combat_env.js — Le terrain compte en combat (pur, 0 DOM/Three) : contact obligatoire au corps à corps (cases voisines, jamais
// à travers un angle de mur), ligne de vue des tireurs (murs, maisons, rochers, portes closes ; les arbres gênent), couvert, nuit, tireur
// gêné par un ennemi collé à lui, pas plus chers en montée et dans la neige. Trois gestes : Pousser (contre un mur, un arbre, dans le feu,
// sur un autre combattant), Parade (jusqu'à son prochain tour, meilleure adossé à un abri), Pierre (ramassée sur un sol caillouteux).
// État transitoire dans s.combat.env = { guard, stun } par emplacement de la bulle. Appelé par combat.js (preview / exec / endTurn).
import { MATH_CAPS } from './data_world.js'; import { knackFx } from './knack.js';
import { getNpc, setNpc } from './state.js';
import { getCell, getCover } from './grid.js';
import { foes } from './relations.js'; import { furnAt } from './interiors.js';
import { leave, flankMods, watchPreview, watchExec } from './combat_react.js';
import { bodyOf, limp, harm, revivePreview, reviveExec } from './combat_body.js';
import { weatherMods, lobPreview, lobExec, bashPreview, bashExec } from './combat_chem.js';
import { talkPreview, talkExec } from './combat_talk.js';
import { guardUp } from './guard_up.js';
import { loadOf } from './body.js'; import { afflictTurn } from './afflict.js';
import { clingPreview, clingExec, clingTurn, clingBack } from './cling.js'; // s'accrocher à la wyrm

const C = MATH_CAPS, FL = C.FLAGS, O = {}, T = {}, BO = {};
export const ENV = { shoveAp: 3, guardAp: 2, throwAp: 2, throwR: 6, cover: 20, guard: 20, guardCover: 35, pinned: 25, tree: 15, night: 15, stun: 3, hard: 2 };
const FAR = C.BUBBLE_OUT_M / C.CELL_M;
const KIND = { shove: 1, guard: 1, throw: 1, watch: 2, lob: 2, revive: 2, bash: 2, cling: 2, reason: 3, mock: 3, trick: 3, bluff: 3, yield: 3 }; // 2 : gestes des modules voisins (vigilance, lancer, relever, briser) ; 3 : parler (combat_talk.js)
const clamp = (lo, hi, v) => (v < lo ? lo : v > hi ? hi : v);
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const cell = (s, x, y) => (s.cellAt ? s.cellAt(x, y) : getCell(s.grid, x, y));
const solid = (s, x, y) => (s.blocked ? !!s.blocked(x, y) : ((cell(s, x, y) >> 20) & 1) === 1);
const env = (cb) => cb.env || (cb.env = { guard: new Uint8Array(C.BUBBLE_SLOTS), stun: new Uint8Array(C.BUBBLE_SLOTS) });
const slotOf = (cb, idx) => { for (let i = 0; i < cb.n; i++) if (cb.slots[i] === idx) return i; return -1; };

export const isEnvAct = (act) => KIND[act.kind] > 0;
export function guarding(s, idx) { const cb = s.combat, k = cb && cb.env ? slotOf(cb, idx) : -1; return k >= 0 && cb.env.guard[k] === 1; }
export function staggered(s, idx) { const cb = s.combat, k = cb && cb.env ? slotOf(cb, idx) : -1; return k >= 0 ? cb.env.stun[k] : 0; }

function structAt(s, x, y) { const v = cell(s, x, y), i = getCell.sidx(v); return i && (v >> 20) & 3 && s.structures ? s.structures[i - 1] || null : null; }
// Feu allumé sur la case (feu de camp posé) : on s'y brûle si on y est poussé.
export function fireAt(s, x, y) { const st = structAt(s, x, y); return !!st && st.kind === 'campfire' && !st.broken && !st.taken && !st.out; }
function fireNear(s, x, y, r) { for (const m of s.structures || []) if (m.kind === 'campfire' && !m.broken && !m.taken && !m.out && Math.abs(m.x - x) <= r && Math.abs(m.y - y) <= r) return true; return false; }

// Une case arrête le regard : mur, maison, rocher, meuble (couvert 3 + occupé), porte fermée, mur bâti.
function opaque(s, x, y) {
  const st = structAt(s, x, y), v = cell(s, x, y);
  if (st) return !st.broken && (st.kind === 'door_wood' ? !st.open : /^wall/.test(st.kind));
  return ((v >> 4) & 7) === 6 || (((v >> 20) & 1) === 1 && ((v >> 10) & 3) === 3); // la vapeur bouche la vue
}

// Ligne de vue entre deux cases : { clear, trees } (arbres traversés, extrémités exclues).
export function sight(s, x0, y0, x1, y1, out = {}) {
  const dx = x1 - x0, dy = y1 - y0, n = Math.max(Math.abs(dx), Math.abs(dy)); out.clear = !furnAt.cut.line(x0, y0, x1, y1); out.trees = 0; if (!out.clear) return out;
  for (let i = 1; i < n; i++) {
    const x = Math.round(x0 + dx * i / n), y = Math.round(y0 + dy * i / n);
    if (opaque(s, x, y)) { out.clear = false; return out; }
    const v = cell(s, x, y); if ((v >> 20) & 1 && ((v >> 10) & 3) === 2) out.trees++;
  }
  return out;
}

// Peut-on frapper ? '' oui | 'range' trop loin | 'sight' obstacle entre les deux.
export function reach(s, a, d, w) {
  const dist = cheb(a, d); if (dist === 1 && furnAt.cut(a.gridX, a.gridY, d.gridX, d.gridY)) return 'sight'; // une cloison entre eux
  if (!w.ammo) { // corps à corps : côte à côte, ou à deux cases pour une arme d'allonge (pique, fouet : range 2 sans munition)
    if (dist > 1) return dist > Math.min(2, w.range | 0) ? 'range' : sight(s, a.gridX, a.gridY, d.gridX, d.gridY, T).clear ? '' : 'sight';
    return a.gridX !== d.gridX && a.gridY !== d.gridY && solid(s, a.gridX, d.gridY) && solid(s, d.gridX, a.gridY) ? 'sight' : '';
  }
  if (dist > (s.combat ? Math.min(w.range, FAR) : w.range)) return 'range'; // au-delà de la bulle, il n'y a plus de combat
  return sight(s, a.gridX, a.gridY, d.gridX, d.gridY, T).clear ? '' : 'sight';
}

function pinned(s, idx, a) { // un ennemi vivant sur une case voisine
  const cb = s.combat; if (!cb) return false;
  for (let i = 0; i < cb.n; i++) { const o = cb.slots[i]; if (o === idx) continue; const n = getNpc(s, o, O); if (n.bitFlags & FL.ALIVE && cheb(n, a) === 1 && foes(s, idx, o)) return true; }
  return false;
}
function covered(s, ti, d) { // un compagnon à l'ordre « Protéger », debout et d'aplomb, sur une case voisine
  const cb = s.combat; if (!cb) return false;
  for (let i = 0; i < cb.n; i++) { const o = cb.slots[i], e = s.ext[o]; if (o === ti || !e || !e.follow || e.order !== 'defend') continue; const n = getNpc(s, o, O); if (n.bitFlags & FL.ALIVE && cheb(n, d) === 1 && !staggered(s, o)) return true; }
  return false;
}
const backed = (s, d, a) => getCover(s.grid, d.gridX, d.gridY, a.gridX, a.gridY) >= 50 || getCover(s.grid, d.gridX, d.gridY) >= 50;

// Malus de précision dû au terrain (négatif = bonus : cible déséquilibrée), raisons lisibles ajoutées à res.notes. Remplace l'ancien calcul de couvert de combat.js.
export function envMods(s, ai, a, ti, d, w, res) {
  const notes = res.notes || (res.notes = []), ranged = !!w.ammo; let pen = 0;
  if (ranged) {
    const cov = Math.max(getCover(s.grid, d.gridX, d.gridY, a.gridX, a.gridY), Math.min(2, sight(s, a.gridX, a.gridY, d.gridX, d.gridY, T).trees) * ENV.tree);
    if (cov) { pen += cov; notes.push(`Cible à couvert −${cov}`); }
    if (pinned(s, ai, a)) { pen += ENV.pinned; notes.push(`Ennemi au contact −${ENV.pinned}`); }
    if ((s.minute < 300 || s.minute >= 1260) && cheb(a, d) > 3 && !fireNear(s, d.gridX, d.gridY, 3)) { pen += ENV.night; notes.push(`Nuit −${ENV.night}`); }
  }
  if (guarding(s, ti)) { const gu = guardUp(s, ti), cov = ranged && backed(s, d, a), g = cov ? Math.max(ENV.guardCover, gu.pen) : gu.pen; pen += g; notes.push(`${cov ? 'Abrité' : gu.word} −${g}`); } // bouclier, lame ou esquive (guard_up.js)
  if (ti === s.playerIdx && covered(s, ti, d)) { pen += ENV.cover; notes.push(`Couvert −${ENV.cover}`); } // un compagnon chargé de le protéger se tient contre lui
  if (staggered(s, ti)) { pen -= 10; notes.push('Cible déséquilibrée +10'); }
  pen -= flankMods(s, a, d, ti, notes) + clingBack(s, ai, ti, notes); if (ranged) pen += weatherMods(s, a, d, w, notes); // de flanc, dans le dos ; vent de travers, brouillard
  const hurtArm = bodyOf(s, ai, a, BO).acc; if (hurtArm) { pen += hurtArm; notes.push(`Bras blessé −${hurtArm}`); }
  const ha = (cell(s, a.gridX, a.gridY) >> 12) & 3, hd = (cell(s, d.gridX, d.gridY) >> 12) & 3;
  if (ha > hd || (envMods.high && envMods.high(s, ai, ti, ranged))) notes.push(`Hauteur +${C.HEIGHT}`);
  return pen;
}

// Coût d'un pas en PA : 2 en montée, dans la neige ou dans l'eau, 1 sinon ; un boiteux (idx) paie 1 ou 2 de plus.
export function moveCost(s, x0, y0, x, y, idx = -1) {
  const v = cell(s, x, y);
  return ((v & 15) === 7 || (v & 15) === 4 || ((v >> 12) & 3) > ((cell(s, x0, y0) >> 12) & 3) ? ENV.hard : C.AP_FLOOR_STEP) + (idx >= 0 ? limp(s, idx) + (loadOf(getNpc(s, idx, {})).lvl >= 2 ? 1 : 0) : 0); // surchargé : un PA de plus par pas
}

// Y a-t-il une pierre à lancer ? Dans le sac, sinon sous les pieds (roche, minerai, terre battue, route).
export function stoneAt(s, idx, a) {
  const e = s.ext[idx]; if (e && e.inv && (e.inv.stone | 0) > 0) return 2;
  const sf = cell(s, a.gridX, a.gridY) & 15; return sf === 1 || sf === 2 || sf === 3 || sf === 6 ? 1 : 0;
}

// Où finirait la cible poussée : { x, y, into: '' libre | fire | water | wall | body, other }.
export function shoveInto(s, a, d, ti, out = {}) {
  const x = d.gridX + Math.sign(d.gridX - a.gridX), y = d.gridY + Math.sign(d.gridY - a.gridY); out.x = x; out.y = y; out.other = -1;
  if (fireAt(s, x, y)) out.into = 'fire';
  else if ((cell(s, x, y) & 15) === 4 && ((cell(s, x, y) >> 10) & 3) !== 3) out.into = 'water';
  else if (solid(s, x, y)) out.into = 'wall';
  else {
    out.into = s.blocked && s.blocked(x, y, ti) ? 'wall' : '';
    for (let j = 0; j < s.npcCount; j++) { if (j === ti) continue; const n = getNpc(s, j, O); if (n.gridX === x && n.gridY === y && n.bitFlags & FL.ALIVE) { out.into = 'body'; out.other = j; break; } }
    if (!out.into && shoveInto.drop && shoveInto.drop(s, d, x, y, ti)) out.into = 'drop'; // le bord d'une pente, le haut d'un rempart (sf_height.js)
  }
  return out;
}

// Aperçu d'un geste de terrain (même forme que previewAction) : res = { ok, hit, min, max, ap, reason, notes }.
export function envPreview(s, idx, act, apLeft, res) {
  const k = act.kind, t = act.targetIdx; res.notes = res.notes || [];
  if (KIND[k] === 3) return talkPreview(s, idx, act, apLeft, res);
  if (KIND[k] === 2) return (k === 'watch' ? watchPreview : k === 'lob' ? lobPreview : k === 'revive' ? revivePreview : k === 'cling' ? clingPreview : bashPreview)(s, idx, act, apLeft, res);
  const a = getNpc(s, idx, {});
  if (act.kind === 'guard') { res.ap = ENV.guardAp; res.ok = !!s.combat && apLeft >= res.ap && !guarding(s, idx); res.reason = res.ok ? '' : !s.combat ? 'target' : apLeft < res.ap ? 'ap' : 'done'; return res; }
  if (t == null || t < 0 || t >= s.npcCount || t === idx || (s.dv.getUint8(t * 64 + 63) & 7) < 2) { res.reason = 'target'; return res; }
  const d = getNpc(s, t, {}); if (!(d.bitFlags & FL.ALIVE)) { res.reason = 'target'; return res; }
  const dist = cheb(a, d), big = (d.bitFlags & FL.BEAST && (d.stage | 0) >= 2) || (s.ext[t] && s.ext[t].boss);
  if (act.kind === 'shove') {
    res.ap = ENV.shoveAp; res.reason = reach(s, a, d, { ammo: null }); if (res.reason) return res;
    res.hit = clamp(10, 90, Math.round(55 + (a.bodyFitness - d.bodyFitness) / 5 + (a.level - d.level) * 2 - (guarding(s, t) ? 15 : 0) + (staggered(s, t) ? 15 : 0) - (big ? 30 : 0) + knackFx(s, idx, 'fists', 'acc'))); // bousculer : la main nue d'un novice ou d'un génie (knack.js)
    const to = shoveInto(s, a, d, t); res.into = to.into; res.min = to.into === 'fire' ? 10 : to.into === 'drop' ? 3 : to.into === 'wall' ? 6 : to.into === 'body' ? 3 : 0; res.max = to.into === 'fire' ? 17 : to.into === 'drop' ? 12 : to.into === 'wall' ? 11 : to.into === 'body' ? 5 : 0;
    res.notes.push({ fire: 'Dans le feu : brûlure', water: 'Vers l\'eau : déséquilibré', wall: 'Contre l\'obstacle : choc', body: 'Sur un autre combattant', drop: 'Au bord de la pente : la chute' }[to.into] || 'Recule d\'une case');
  } else {
    res.ap = ENV.throwAp;
    if (dist > ENV.throwR) { res.reason = 'range'; return res; }
    if (!sight(s, a.gridX, a.gridY, d.gridX, d.gridY, T).clear) { res.reason = 'sight'; return res; }
    if (!stoneAt(s, idx, a)) { res.reason = 'stone'; return res; }
    res.hit = clamp(C.ACC_MIN, 90, Math.round(62 + a.level - dist * 4 - envMods(s, idx, a, t, d, { ammo: 'stone' }, res) + knackFx(s, idx, 'throw', 'acc'))); // rang au lancer (knack.js)
    res.min = 4; res.max = 8 + (a.bodyFitness > 150 ? 2 : 0);
  }
  res.ok = apLeft >= res.ap; if (!res.ok) res.reason = 'ap';
  return res;
}

// Dégâts de terrain (choc, brûlure, pierre) : même événement 'hit' que les armes.
function hurt(s, a, d, dmg, why) { s.events.push({ t: 'haptic', style: 'light', tick: s.tick }); return harm(s, a, d, dmg, why); } // à terre ou mort : combat_body.fall

// Exécute un geste de terrain ; les PA sont déjà débités par combat.execAction.
export function envExec(s, cb, slot, idx, act, pv) {
  const E = cb ? env(cb) : null, t = act.targetIdx, k = act.kind;
  if (KIND[k] === 3) return talkExec(s, cb, slot, idx, act, pv);
  if (KIND[k] === 2) return k === 'watch' ? watchExec(s, idx) : k === 'lob' ? lobExec(s, idx, act, pv) : k === 'revive' ? reviveExec(s, idx, act) : k === 'cling' ? clingExec(s, cb, slot, idx, act, pv) : bashExec(s, idx, act);
  if (act.kind === 'guard') { E.guard[slot] = 1; s.events.push({ t: 'guard', idx, tick: s.tick }); return { ok: true, kind: 'guard' }; }
  const a = getNpc(s, idx, {}), d = getNpc(s, t, {}), ts = cb ? slotOf(cb, t) : -1, roll = (lo, hi) => Math.floor(lo + s.rng() * (hi - lo + 1));
  setNpc(s, idx, { actionAnim: 2, targetId: t + 1 }); if (cb) { s.memory.set(t, s.tick + C.COMBAT_MEMORY_S); (cb.hitBy || (cb.hitBy = {}))[t] = idx; }
  if (act.kind === 'throw') { const e = s.ext[idx]; if (e && e.inv && (e.inv.stone | 0) > 0) e.inv.stone--; } // la pierre du sac part, touchée ou non
  if (s.rng() * 100 >= pv.hit) { s.events.push({ t: act.kind === 'shove' ? 'shove' : 'miss', a: idx, d: t, ok: false, tick: s.tick }); return { ok: true, hit: false, kind: act.kind }; }
  if (act.kind === 'throw') {
    if (ts >= 0) E.guard[ts] = 0; // la pierre fait baisser la garde
    s.events.push({ t: 'throw', a: idx, d: t, tick: s.tick });
    return { ok: true, hit: true, kind: 'throw', lethal: hurt(s, idx, t, roll(pv.min, pv.max), 'stone') };
  }
  const to = shoveInto(s, a, d, t); let lethal = false;
  if (ts >= 0) { E.guard[ts] = 0; E.stun[ts] = to.into ? ENV.stun : ENV.stun - 1; }
  s.events.push({ t: 'shove', a: idx, d: t, ok: true, into: to.into, tick: s.tick }); if (to.into === 'wall' && shoveInto.crash) shoveInto.crash(s, idx, t, to.x, to.y); // l'étal, la caisse, le banc (sf_decor.js)
  if (!to.into) { if (cb && !leave(s, cb, t, to.x, to.y, idx)) return { ok: true, hit: true, kind: 'shove', into: '', lethal: true }; setNpc(s, t, { gridX: to.x, gridY: to.y, actionAnim: 3 }); } // arraché au contact des autres : chacun a son coup gratuit
  if (to.into === 'drop') { if (cb && !leave(s, cb, t, to.x, to.y, idx)) return { ok: true, hit: true, kind: 'shove', into: 'drop', lethal: true }; shoveInto.tumble(s, t, to.x, to.y, idx); lethal = !(getNpc(s, t, O).bitFlags & FL.ALIVE); }
  else if (pv.max) lethal = hurt(s, idx, t, roll(pv.min, pv.max), to.into);
  if (to.into === 'body' && to.other >= 0) hurt(s, idx, to.other, roll(2, 4), 'body');
  return { ok: true, hit: true, kind: 'shove', into: to.into, lethal };
}

// Début du tour d'un combattant (combat.endTurn) : la parade tombe, le déséquilibre coûte des PA.
export function turnEnv(s, cb) {
  afflictTurn(s, cb, cb.slots[cb.turn]); clingTurn(s, cb); if (!cb.env) return 0; // la wyrm se démène sous son grimpeur (cling.js) // le poison mord à chaque tour (afflict.js)
  const k = cb.turn, st = cb.env.stun[k]; cb.env.guard[k] = 0; cb.env.stun[k] = 0;
  if (st) { cb.ap[k] = Math.max(0, cb.ap[k] - st); s.events.push({ t: 'stagger', idx: cb.slots[k], ap: st, tick: s.tick }); }
  return st;
}
