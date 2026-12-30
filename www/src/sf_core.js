// www/src/sf_core.js — Le Souffle, 5 : un souffle entier (pur, 0 DOM/Three ; s.rng seulement). openBreath : le temps se suspend, chacun a choisi
// (sf_mind.js), le héros lit les corps (sf_read.js). commit : le héros répond. advance : tout part ensemble, chacun marche puis porte son
// geste à son heure (tempo du geste, arme, élan, vivacité) ; le plus vif coupe le plus lent, deux coups égaux se croisent, la garde riposte,
// l'esquive prend le flanc. closeBreath : réactions rendues, plaies, fin du combat s'il n'y a plus personne. runBreath joue tout d'un trait.
// Le moteur (combat.js) garde la main sur les coups : armes, armures, anatomie, blessures, reddition. Rien n'est sauvegardé (s.combat.br).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { previewAction, execAction, endTurn, getMasteryModifiers } from './combat.js';
import { aiAct, walkToward, rescue } from './combat_ai.js';
import { fightPlan } from './fight_ai.js';
import { turnEnv, guarding } from './combat_env.js';
import { turnStart, face } from './combat_react.js';
import { initOf, INIT } from './initiative.js';
import { koSkip } from './afflict.js';
import { armOf, stun } from './combat_body.js';
import { comboAct } from './combo_ai.js';
import { famOf } from './fight_style.js';
import { rankOf } from './knack.js';
import { foes, inParty, stillFighting } from './relations.js';
import { occupied } from './npc_path.js';
import { MOVES, ATT, CUTS, meet } from './sf_moves.js';
import { addElan, elanOf, habit, canAct, ELAN } from './sf_mods.js';
import { readOf } from './sf_read.js';
import { intend, targetOf } from './sf_mind.js';
import { bandPlan, pairUp, fallen } from './sf_band.js';
import './sf_height.js'; import { drawArms, SWAP } from './sf_swap.js';
import { GROUND, GR, heroDown, groundPlay, groundClose, groundMind } from './sf_ground.js';
import { worldBreath, worldOpen } from './sf_world.js';
import { stride, chase, quitClose } from './sf_quit.js';

const C = MATH_CAPS, FL = C.FLAGS, A = {}, B = {}, O = {}, OUT = Math.ceil(C.BUBBLE_OUT_M / C.CELL_M);
export const SF = Object.freeze({ step: 0.26, lead: 0.45, beat: 0.14, late: 0.12, gap: 0.24, clash: 0.1, sur: 3, cut: 0.85, rip: 0.55, dodgeAp: 2, max: 60, steps: 14 });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const alive = (s, i) => i >= 0 && (getNpc(s, i, O).bitFlags & FL.ALIVE) !== 0, ev = (s, t, x) => s.events.push(Object.assign({ t, tick: s.tick }, x));
const slotOf = (cb, i) => { for (let k = 0; k < cb.n; k++) if (cb.slots[k] === i) return k; return -1; };
const PLAY = { attack: 1, shove: 1 };

// Le temps se suspend : chacun choisit, le héros lit.
export function openBreath(s) {
  const cb = s.combat; if (!cb) return null; const br = cb.br || (cb.br = { n: 0 }), me = s.playerIdx, sn = cb.sn || (cb.sn = {});
  fallen(s); br.n++; br.ph = 'read'; br.t = 0; br.A = {}; br.rd = {}; const late = br.late = cb.sur ? Object.keys(cb.sur).map(Number) : [], seen = br.seen || (br.seen = {});
  for (let k = 0; k < cb.n; k++) {
    const i = cb.slots[k]; if (!seen[i]) { seen[i] = 1; if (!cb.ap[k]) cb.ap[k] = C.AP_TURN; } // accouru en cours de combat (relations.draft)
    if (late.includes(i)) { cb.ap[k] = Math.ceil(C.AP_TURN * INIT.surAp); delete cb.sur[i]; } if (!canAct(s, i)) continue; if (i === me) { cb.turn = k; continue; }
    const a = br.A[i] = intend(s, i); if (late.includes(i)) a.late = 1; // pris au dépourvu : son geste part en retard
  }
  bandPlan(s); for (const id in br.A) { const i = +id, a = br.A[i], mate = inParty(s, i); br.rd[i] = mate ? { lvl: 3, k: a.k, fam: MOVES[a.k].fam, fr: MOVES[a.k].fr, on: a.t, c: 100, mate: 1, tell: '' } : late.includes(me) ? { lvl: 0, k: a.k, fam: MOVES[a.k].fam, fr: '?', on: -1, c: 0, tell: '' } : readOf(s, me, i, a); if (!mate) sn[me + '>' + i] = (sn[me + '>' + i] | 0) + 1; }
  ev(s, 'sf_open', { n: br.n, idx: me }); if (br.n === 1) worldOpen(s); return br;
}
export const heroIn = (s) => { const cb = s.combat; return !!cb && slotOf(cb, s.playerIdx) >= 0 && (canAct(s, s.playerIdx) || heroDown(s)) && !(cb.out && cb.out.has(s.playerIdx)) && !(cb.aw && cb.aw[s.playerIdx]); };

// La réponse du héros : { k, t, act (acte du moteur), path, to }. Sans argument : il souffle.
const KINDS = { guard: 'guard', shove: 'shove', throw: 'shoot', lob: 'shoot', watch: 'wait', revive: 'care', heal: 'care', tourniquet: 'care', bash: 'move', cling: 'strike', move: 'move', cast: 'cast' };
export function answer(s, act, x = {}) {
  if (!act) return Object.assign({ k: x.path || x.to >= 0 ? 'move' : 'wait', t: -1, via: '' }, x);
  const t = act.targetIdx ?? -1, k = act.kind === 'attack' ? act.sf || (armOf(s, s.playerIdx).ammo && !act.limb ? 'shoot' : 'strike') : act.kind === 'sf' ? act.sf : KINDS[act.kind] || 'talk';
  return Object.assign({ k, t, via: '', act: act.kind === 'sf' ? null : act }, x);
}
export function commit(s, a) {
  const cb = s.combat, br = cb && cb.br; if (!br || br.ph !== 'read') return false; const me = s.playerIdx;
  if (heroIn(s)) br.A[me] = a || answer(s, null); if (br.A[me] && br.late.includes(me)) br.A[me].late = 1; pairUp(s);
  if (br.A[me] && br.A[me].k === 'flee') for (const id in br.A) if (+id !== me && inParty(s, +id)) br.A[id] = { k: 'flee', t: -1, via: '' }; // les siens le suivent
  if (commit.drop) commit.drop(s); br.ph = 'play'; br.t = 0; ev(s, 'sf_go', { n: br.n, k: br.A[me] ? br.A[me].k : '', idx: me });
  for (const id in br.A) { const i = +id, f = br.A[i]; f.at = i === me ? 0 : 0.02 + (i % 5) * 0.03; f.st = 'go'; f.n = 0; habit(s, i, f.k); }
  return true;
}

commit.plays = {}; commit.run = () => 'done'; // gestes ajoutés (sf_catch.js, spell_cast.js) : { r portée ou far, dead, f } ; commit.broke : un sort coupé, commit.drop : un sort lâché

// Quand part le geste de i : son tempo, son arme, son élan, sa vivacité, ses blessures.
export function beatOf(s, i, k) {
  const n = getNpc(s, i, A), w = armOf(s, i, n), a = s.combat.br.A[i] || {};
  const v = MOVES[k].tempo + (w.ap - 3) * 0.7 - elanOf(s, i) * 0.2 - Math.max(-1.5, Math.min(1.5, (initOf(s, i) - 11) / 5)) + (n.injuryFlags & 12 ? 1 : 0) + (n.fatigue > 160 ? 1 : 0) + (a.late ? SF.sur : 0) - (a.press ? 0.3 : 0) + (a.add || 0);
  return SF.lead + Math.max(0.5, v) * SF.beat;
}
const actOf = (s, i, a) => a.act || (a.k === 'shove' ? { kind: 'shove', targetIdx: a.t } : { kind: 'attack', targetIdx: a.t, part: 0, sf: a.k });
const far = (s, i, a) => { const P = commit.plays[a.k]; if (P) return P.far ? P.far(s, i, a) : P.r > 0 && cheb(getNpc(s, i, A), getNpc(s, a.t, B)) > P.r; const r = previewAction(s, i, actOf(s, i, a)).reason; return r === 'range' || r === 'sight' || r === 'supplies_or_range'; };
const end = (a, did) => { a.st = 'done'; a.at = 1e9; if (did) a.did = 1; return a; };

// Un pas, ou le départ du geste.
function go(s, i, a) {
  const br = s.combat.br, me = i === s.playerIdx; if (a.n++ > SF.steps) return end(a);
  if ((a.via === 'plan' || !a.via && !ATT[a.k]) && !me && !a.fd && a.t >= 0 && br.A[a.t] && br.A[a.t].k === 'flee' && !br.A[a.t].via && getNpc(s, i, A).bitFlags & FL.BEAST) { a.fd = 1; if (chase(s, i, a.t, a)) { a.via = ''; return a; } } // elle bluffait, elle esquivait : qui court devant une bête la décide
  if (a.via) { // consigne, fuite, soin, tir : le cerveau d'avant, un geste à la fois
    const r = a.via === 'plan' ? (!(a.plan.run || a.plan.flee) && rescue(s, i)) || fightPlan.step(s, i, a.plan) : aiAct(s, i, a.t); if (r === 'done') return end(a);
    a.did = 1; if (r === 'move') { a.at += SF.step; return a; } if (a.k === 'talk' && r === 'attack' && !a.said) { a.said = 1; a.at += SF.gap * 2; return a; } return end(a, 1);
  }
  if (a.k === 'swap') { const r = drawArms(s, i, a.set); if (!r.ok) { ev(s, 'sf_void', { idx: i, k: 'swap', why: r.why }); return end(a, 1); } (s.combat.swp || (s.combat.swp = {}))[i] = s.combat.round; ev(s, 'sf_swap', { idx: i, w: a.set }); if (a.t >= 0 && alive(s, a.t) && rankOf(s, i) >= SWAP.skill && !armOf(s, i).ammo && !far(s, i, { k: 'quick', t: a.t })) free(s, i, a.t, 'draw'); return end(a, 1); } // dégainer, et frapper du même geste
  if (a.k === 'flee' && !a.via) { if (commit.run(s, i, a) !== 'move') return end(a, 1); a.did = 1; a.n = 1; a.at += SF.step * 0.9 * stride(s, i); return a; } // le dos tourné, sans se retourner
  if (a.k === 'guard') { execAction(s, i, { kind: 'guard' }); return end(a, 1); }
  if (a.k === 'dodge') { const k = slotOf(s.combat, i); s.combat.ap[k] = Math.max(0, s.combat.ap[k] - SF.dodgeAp); return end(a, 1); }
  if (a.k === 'wait') { if (a.act) execAction(s, i, a.act); else { if (elanOf(s, i) < 3) addElan(s, i, 1, 'souffle'); (s.combat.calm || (s.combat.calm = {}))[i] = s.combat.round + 1; } return end(a, 1); }
  if (a.k === 'move' || (a.path && a.path.length && !(a.t >= 0 && a.act && !far(s, i, a)))) { // le trajet annoncé, case par case
    const c = a.path && a.path.length ? a.path.shift() : null; if (c ? execAction(s, i, { kind: 'move', x: c[0], y: c[1] }).ok : a.to >= 0 && cheb(getNpc(s, i, A), getNpc(s, a.to, B)) > 1 && walkToward(s, i, B.gridX, B.gridY)) { a.did = 1; a.at += SF.step; return a; }
    if (a.k === 'move') { if (a.act) execAction(s, i, a.act); return end(a, 1); } a.path = null;
  }
  if (a.t >= 0 && a.t !== i && !alive(s, a.t) && !(a.act && a.act.kind === 'revive') && !(commit.plays[a.k] && commit.plays[a.k].dead)) { const t = ATT[a.k] || a.k === 'cast' ? targetOf(s, i) : -1; if (t < 0 || (me && a.k !== 'cast' && !(cheb(getNpc(s, i, A), getNpc(s, t, B)) <= 1))) return end(a); a.t = t; if (a.act) a.act = Object.assign({}, a.act, { targetIdx: t, part: 0 }); } // sa cible est tombée : au suivant
  if (a.t >= 0 && a.t !== i && far(s, i, a)) {
    const T = br.A[a.t]; if (ATT[a.k] && T && T.k === 'flee' && !T.via && !a.ch && !me) return chase(s, i, a.t, a) ? a : end(a, 1); // il court après, ou le regarde filer
    const r = me ? (walkToward(s, i, getNpc(s, a.t, B).gridX, B.gridY) ? 'move' : 'done') : aiAct.close(s, i, a.t);
    if (r === 'move' || r === 'door') { a.did = 1; a.at += SF.step * (a.ch ? stride(s, i) : 1); return a; } return end(a, r !== 'done');
  }
  if (a.syn !== undefined && br.A[a.syn] && br.A[a.syn].st === 'go' && a.n < SF.steps) { a.at = br.t + 0.08; return a; } // il attend le coup de l'autre
  const y = a.syn !== undefined ? pairUp.at(s, i, a) : 0, b = Math.max(y, beatOf(s, i, a.k)); a.at = br.t < b ? b : br.t + SF.late + MOVES[a.k].tempo * SF.beat * 0.4; a.st = 'blow'; if (a.t >= 0 && a.t !== i) face(s, i, a.t); return a;
}

// Le geste porte.
function blow(s, i, a) {
  const cb = s.combat, br = cb.br, t = a.t, T = br.A[t], k = a.k; a.st = 'done'; a.at = 1e9; a.did = 1;
  if (!ATT[k]) { if (commit.plays[k]) { commit.plays[k].f(s, i, a); return; } if (!a.act) return; const r = execAction(s, i, a.act); if (!r.ok) ev(s, 'sf_void', { idx: i, k, why: r.reason }); return; }
  if (!alive(s, t)) return; if (far(s, i, a) && !(a.ch && T && T.k === 'flee' && aiAct.close(s, i, t) === 'move' && !far(s, i, a))) { if (T && T.k === 'flee' && chase(s, i, t, a)) return; ev(s, 'miss', { a: i, d: t, part: 0, sf: k, far: 1 }); if (!armOf(s, i).ammo) addElan(s, i, -1, 'vide'); return; } // il n'est plus là
  const rep = T && !T.cut ? T.k : T ? 'wait' : '', melee = !armOf(s, i).ammo && k !== 'shoot', mr = meet(k, rep);
  if (melee && T && T.t === i && T.st === 'blow' && PLAY[actOf(s, t, T).kind] && Math.abs(T.at - br.t) <= SF.clash && !armOf(s, t).ammo && k !== 'shove' && T.k !== 'shove' && crossed(s, i, t)) return;
  if (rep === 'guard' && guarding(s, t) && k !== 'quick' && k !== 'strike' && k !== 'shoot') { (cb.rx || (cb.rx = { face: {}, used: {}, watch: {} })).used[t] = 1; ev(s, 'sf_break', { a: i, d: t, k }); } // la garde ne tient pas contre ce geste-là
  const pair = !a.late && pairOf(s, i, t), act = i === s.playerIdx || k === 'shove' ? actOf(s, i, a) : Object.assign(comboAct(s, i, t), { sf: k }); if (pair) a.press = Math.max(a.press | 0, 1);
  let r = execAction(s, i, act); if (!r.ok && act.limb) r = execAction(s, i, { kind: 'attack', targetIdx: t, part: 0, sf: k }); if (!r.ok) { ev(s, 'sf_void', { idx: i, k, why: r.reason }); return; }
  a.hit = r.hit; br.last = { i, t, at: br.t }; if (k === 'final') addElan(s, i, -ELAN.max, 'décisif'); if (pair) ev(s, 'sf_pair', { a: i, b: pair - 1, d: t });
  if (r.hit) after(s, i, t, k, mr, T, r); else missed(s, i, t, k, mr, T, rep);
  if (r.hit && alive(s, i)) more(s, i, t, k, a); if (rep === 'guard' && T && !T.rip && alive(s, t) && alive(s, i) && (!r.hit || k === 'quick' || k === 'strike')) riposte(s, t, i, T);
}
function after(s, i, t, k, mr, T, r) { // le coup a touché
  if (k !== 'final' || r.lethal) addElan(s, i, Math.max(k === 'final' ? 2 : mr.a, 0) + (r.crit ? 1 : 0) + (r.lethal ? 1 : 0), mr.w || 'touche'); if (!r.lethal) addElan(s, t, Math.min(mr.d, 0) - (r.crit ? 1 : 0), mr.w || 'touché');
  if (T && T.st === 'blow' && CUTS[T.k] && !r.lethal && r.dmg !== 0) { const n = getNpc(s, t, B), big = n.bitFlags & FL.BEAST && (n.stage | 0) >= 2, p = SF.cut - (big ? 0.5 : 0) - Math.max(0, elanOf(s, t)) * 0.06 + (k === 'heavy' ? 0.15 : 0); if (s.rng() < p) { T.cut = 1; end(T, 1); ev(s, 'sf_cut', { a: i, d: t, k: T.k, sp: T.sp }); if (T.k === 'cast' && commit.broke) commit.broke(s, i, t, T); } }
  if (r.lethal || !alive(s, t)) for (const id in s.combat.br.A) { const j = +id; if (j !== i && j !== t && alive(s, j) && cheb(getNpc(s, j, A), getNpc(s, t, B)) <= 6) addElan(s, j, foes(s, j, t) ? 1 : foes(s, j, i) ? -1 : 0, 'tombé'); }
}
function missed(s, i, t, k, mr, T, rep) { // il a paré, esquivé, ou le coup s'est perdu
  if (k !== 'final') addElan(s, i, mr.a < 0 ? mr.a : -1, mr.w || 'manqué'); addElan(s, t, rep === 'guard' || rep === 'dodge' ? Math.max(1, mr.d) : 0, rep === 'dodge' ? 'esquive' : 'parade');
  if ((k === 'heavy' || k === 'final') && commit.wild && !commit.wild(s, i, t)) commit.slip(s, i, 'slip'); if (rep !== 'dodge' || !T || T.dg) return; T.dg = 1; const c = aside(s, t, i); ev(s, 'sf_dodge', { idx: t, a: i, k, x: c ? c[0] : -1, y: c ? c[1] : -1 });
  if (c) { setNpc(s, t, { gridX: c[0], gridY: c[1], actionAnim: 1 }); face(s, t, i); } if (k === 'heavy' || k === 'shove' || k === 'final') stun(s, i, 3); if (commit.slip) commit.slip(s, t, 'side'); // emporté par son élan ; la boue trahit parfois l'esquive
}
// Où l'esquive mène : la case libre qui reste au contact de l'assaillant, la plus proche de son dos.
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
export function aside(s, t, i) {
  const d = getNpc(s, t, A), a = getNpc(s, i, B), vx = d.gridX - a.gridX, vy = d.gridY - a.gridY; let best = null, bv = 1e9;
  for (const [dx, dy] of D8) { const x = d.gridX + dx, y = d.gridY + dy, ax = x - a.gridX, ay = y - a.gridY; if (Math.max(Math.abs(ax), Math.abs(ay)) !== 1 || (s.blocked && s.blocked(x, y, t)) || occupied(s, x, y, t)) continue; const v = (ax * vx + ay * vy) / Math.hypot(ax, ay); if (v < bv) { bv = v; best = [x, y]; } }
  return best;
}
// Deux coups au même instant : les fers se croisent, le plus fort en élan et en main passe, l'autre recule d'un cran.
function crossed(s, i, t) {
  if ((getNpc(s, i, A).bitFlags | getNpc(s, t, B).bitFlags) & FL.BEAST) return false; const br = s.combat.br, f = (j, n) => elanOf(s, j) * 1.5 + rankOf(s, j) * 2 + (n.bodyFitness | 0) / 40 + s.rng() * 8, w = f(i, A) >= f(t, B) ? i : t, l = w === i ? t : i;
  addElan(s, w, 1, 'fers croisés'); addElan(s, l, -1, 'fers croisés'); ev(s, 'sf_clash', { a: w, d: l }); br.A[l].cut = 1; end(br.A[l], 1); const W = br.A[w]; W.st = 'blow'; W.at = br.t + SF.gap; W.x = 1; return true;
}
function riposte(s, t, i, T) { // qui a tenu sa garde rend le coup
  if (armOf(s, t).ammo || cheb(getNpc(s, t, A), getNpc(s, i, B)) > 1 || s.rng() > SF.rip + rankOf(s, t) * 0.1 + elanOf(s, t) * 0.04 + (T.press | 0) * 0.3) return; T.rip = 1; ev(s, 'sf_rip', { a: t, d: i }); free(s, t, i, 'rip');
}
function free(s, i, t, react) { const cb = s.combat, k = slotOf(cb, i), ap = cb.ap[k]; cb.ap[k] = 20; const r = execAction(s, i, { kind: 'attack', targetIdx: t, part: 0, react }); cb.ap[k] = ap; return r; }
// Le geste ample : une arme vive frappe deux fois, une arme longue ou lourde prend celui d'à côté.
function more(s, i, t, k, a) {
  const cb = s.combat, w = armOf(s, i), f = famOf(w.base), n = getNpc(s, i, A), beast = n.bitFlags & FL.BEAST; if (w.ammo || a.act && a.act.limb) return;
  if (!beast && w.ap <= 2 && (k === 'quick' || k === 'strike') && alive(s, t)) { free(s, i, t, 'two'); return; }
  if (!((k === 'heavy' || k === 'final') && (f === 'heavy' || f === 'pole' || f === 'blade' || (beast && (n.beastVar & 3) === 2)))) return; let left = f === 'blade' ? 1 : 2;
  for (let j = 0; j < cb.n && left; j++) { const o = cb.slots[j]; if (o === t || o === i || !alive(s, o) || !foes(s, i, o) || stillFighting.spared(cb, i, o) || cheb(getNpc(s, o, B), n) > 1 || cheb(getNpc(s, o, B), getNpc(s, t, O)) > 1) continue; left--; ev(s, 'sf_sweep', { a: i, d: o }); free(s, i, o, 'swp'); }
}
function pairOf(s, i, t) { const l = s.combat.br.last; return l && l.t === t && l.i !== i && l.i !== t && s.combat.br.t - l.at <= 0.5 && s.combat.br.A[l.i] && s.combat.br.A[l.i].hit && !foes(s, i, l.i) ? l.i + 1 : 0; } // un des siens vient de l'ouvrir

// Avance la scène jusqu'à l'instant to ; ready(i) : son corps est-il arrivé sur sa case ? Rend true quand tout le monde a joué.
export function advance(s, to, ready = null) {
  const cb = s.combat, br = cb && cb.br; if (!br || br.ph !== 'play') return true;
  for (let g = 0; g < 400; g++) {
    let i = -1, at = 1e9; for (const id in br.A) { const a = br.A[id]; if (a.at < at - 1e-6) { at = a.at; i = +id; } }
    if (i < 0 || at >= 1e8) return true; if (at > to) { br.t = Math.max(br.t, to); return false; } const a = br.A[i]; br.t = Math.max(br.t, at);
    if (!canAct(s, i)) { if (GROUND[a.k] && !a.n && heroDown(s)) { a.n = 1; a.at = br.t + GR.beat; continue; } if (GROUND[a.k] && a.st === 'go') groundPlay(s, i, a); end(a); continue; } if (ready && a.st === 'blow' && !ready(i) && (a.w = (a.w | 0) + 1) < SF.max) { a.at = br.t + 0.05; continue; }
    if (a.st === 'go') go(s, i, a); else blow(s, i, a); if (s.combat !== cb) return true;
  }
  return true;
}

// Les corps reprennent haleine : réactions rendues, plaies, déséquilibres ; le combat s'arrête quand un camp n'a plus personne.
export function closeBreath(s) {
  const cb = s.combat; if (!cb || !cb.br) return null; const br = cb.br, A0 = br.A;
  for (const id in A0) { const i = +id, a = A0[i]; if (i !== s.playerIdx && alive(s, i)) fightPlan.idle(s, i, !!a.did, a.t); }
  br.ph = 'end'; ev(s, 'sf_close', { n: br.n }); worldBreath(s); groundClose(s); quitClose(s);
  if (!stillFighting(s, cb, OUT) || cb.round > 200) return endTurn(s);
  cb.round++; cb.undo = null; for (let k = 0; k < cb.n; k++) { const i = cb.slots[k]; if (!alive(s, i) || koSkip(s, cb, i)) continue; cb.turn = k; cb.ap[k] = Math.min(C.AP_TURN + C.AP_BANK_PERK, C.AP_TURN + Math.min(getMasteryModifiers(s, i, 'fists').bank, cb.ap[k])); turnEnv(s, cb); turnStart(s, cb); }
  const h = slotOf(cb, s.playerIdx); if (h >= 0) cb.turn = h; if (!stillFighting(s, cb, OUT)) return endTurn(s); return cb;
}
// Un souffle d'un trait (essais, combats lointains) : hero, sa réponse ; sans elle, il se bat comme les autres.
export function runBreath(s, hero = null) { if (!openBreath(s)) return null; commit(s, hero || (heroDown(s) ? groundMind(s) : heroIn(s) ? intend(s, s.playerIdx) : null)); while (s.combat && !advance(s, 1e6)); return s.combat ? closeBreath(s) : null; }
