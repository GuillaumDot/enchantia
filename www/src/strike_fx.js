// www/src/strike_fx.js — Le coup qui se lit sur le corps (rendu ; règles dans fight_read.js) :
//  - flowPlay.warp (anim_flow) : anticipation ralentie, frappe accélérée, récupération rendue (lourde : longue et entière) ;
//  - strikeAt(u, n) : instant réel du contact (fight_fx y cale sang, étincelles, sursaut), attente d'une fin de coup lourd comprise ;
//  - halt(m, k) : hit-stop du corps au contact (les deux corps, gradué selon la force) ;
//  - retouche après le mixer (ANIM_HOOKS.rigPre / rigPost, après anim_touch) : vrille du dos qui arme puis déroule (−0,12 → +0,2),
//    buste qui suit, bassin qui descend sous un coup lourd (−0,06), dos qui se creuse puis plonge sur un coup de haut en bas ;
//    coup manqué : l'arme passe dans le vide et le buste la suit au-delà de sa pose (ressort amorti ζ = 0,4) avant de revenir.
// Retouches défaites à l'image suivante là où le mixer n'a pas réécrit l'os ; seulement près de la caméra (u.lodNear).
import './anim_touch.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { flowPlay } from './anim_flow.js';
import { libInfo } from './anim_lib.js';
import { warpOf, warpT, lockLeft, stopOf, cutOf, HEAVY, READ } from './fight_read.js';
import { addOf, addAxes, addTurn, addDrop, addUndo } from './rig_add.js';

const O = { heavy: false, heft: 0, tire: 0, miss: false, rip: false }, NAMES = ['Hips', 'Spine', 'Chest'], UP = addAxes.UP;
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const hitOf = (I) => { if (!I || !I.ev) return -1; for (const v of I.ev) if (v[1] === 'hit') return v[0]; return -1; };

function opts(u, n) { // u.stkM : 1 coup final de série (lourd), 2 manqué, 4 riposte (fight_fx.strike) ; poids de l'arme pour ce bras (gfx_grip_heft : u.hvRate)
  const m = u.stkM | 0; O.heavy = HEAVY.test(n) || !!(m & 1); O.miss = !!(m & 2); O.rip = !!(m & 4); O.heft = clamp((1 - (u.hvRate || 1)) / 0.28, 0, 1); O.tire = u.tire || 0; return O;
}
flowPlay.warp = (u, n, D) => {
  const W = warpOf(D.d, D.hit, opts(u, n)); if (!W) return null;
  const c = cutOf(n); W.s = (c & 2 ? -1 : 1) * (c & 8 ? -1 : 1); W.v = c & 1; W.p = c & 4 ? 0.5 : 1; return W;
};

// Temps réel (s) d'ici au contact du coup n de u (vitesse du geste à part) ; strikeAt.wait(u) : fin de coup lourd à attendre d'abord.
export function strikeAt(u, n, ev) {
  const I = libInfo(n), h = hitOf(I); if (!(h > 0) || !I) return ev;
  return warpT(h, warpOf(I.d, h, opts(u, n)));
}
strikeAt.wait = (u) => { const F = u && u.rig && u.rig.flow, a = F && F.act; return a && !a.out ? lockLeft(a.W, a.t, a.D.d, a.rate, a.D.out * 0.85) : 0; };

// Hit-stop d'un corps au contact : k = 0 léger, 1 moyen, 2 lourd (fight_read.stopOf).
export function halt(m, k) {
  const F = m && m.parent !== null && m.userData.rig && m.userData.rig.flow; if (!F) return;
  F.hs = Math.max(F.hs || 0, stopOf(k)); F.hsK = READ.rate;
}

function post(R, L, u, dt, mesh) {
  const F = R.flow, a = F && F.act, W = a && a.W, T = L.stk; if (!W && !(T && (T.x || T.v))) return;
  const S = T || Object.assign(addOf(L, 'stk', NAMES), { x: 0, v: 0, t2: -1 }); if (!S.b.Hips) return;
  let tw = 0, lean = 0, dip = 0;
  if (W) {
    const t = a.t, d = a.D.d, w = a.w, h = W.h ? 1.5 : 1, k = W.s * W.p * h * w;
    if (t < W[0]) { const p = sm(t / W[0]); tw = -0.12 * p * k; lean = -0.06 * p * W.v * w; dip = -0.06 * p * (W.h || 0) * w; }
    else if (t < W[2]) { const q = sm((t - W[0]) / (W[2] - W[0])); tw = (-0.12 + 0.32 * q) * k; lean = (-0.06 + 0.18 * q) * W.v * w; dip = -0.06 * (W.h || 0) * w; }
    else { const r = 1 - sm((t - W[2]) / Math.max(0.05, d - W[2])); tw = 0.2 * r * k; lean = 0.12 * r * W.v * w; dip = -0.06 * r * (W.h || 0) * w; }
    if (W.m && S.t2 !== W && t >= W[2]) { S.t2 = W; S.v += 2.4 * W.s * h; } // manqué : rien n'arrête l'arme, le buste file au-delà
  }
  if (S.x || S.v) { const om = 14, z = 0.4; S.v += (-om * om * S.x - 2 * z * om * S.v) * dt; S.x = clamp(S.x + S.v * dt, -0.25, 0.25); if (Math.abs(S.x) < 1e-3 && Math.abs(S.v) < 0.02) S.x = S.v = 0; }
  addAxes(S, mesh);
  addTurn(S, 'Spine', UP, clamp(tw * 0.6, -0.28, 0.28)); addTurn(S, 'Spine', S.ax, clamp(lean, -0.28, 0.28)); addTurn(S, 'Chest', UP, clamp(tw * 0.5 + S.x, -0.42, 0.42)); // le dos tourne, pas le bassin : les pieds restent plantés
  if (dip) addDrop(S, 'Hips', dip * (F.rest ? F.rest.k : 1));
}

const pre = ANIM_HOOKS.rigPre, last = ANIM_HOOKS.rigPost;
ANIM_HOOKS.rigPre = (R, L) => { addUndo(L.stk); if (pre) pre(R, L); };
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); post(R, L, u, dt, mesh); };
