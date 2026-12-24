// www/src/work_fx.js — L'effort qui se lit sur les gestes de métier (rendu, retouche après le mixer, près de la caméra). À l'instant où
// l'outil frappe (événement du clip : impact, coupe, raclement, cognée), le buste encaisse le recul, la tête suit, le bassin plie d'un
// centimètre, et l'outil vibre dans les avant-bras (ressort amorti à 10 Hz) selon ce qu'il frappe : la pierre fait trembler une fois et
// demie, le bois un peu moins, la terre pas du tout ; le novice tremble plus. Le marteau du forgeron rebondit sur l'acier (forge_strike,
// clips_pnj.js). Fatigué, on travaille plus lentement (anim_sim : flowPlay.rate x workRate).
import './talk_body.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { addOf, addAxes, addTurn, addMove, addUndo } from './rig_add.js';
import { spring, kick } from './hit_read.js';

// clip -> [vibration (pierre 1,5, bois 0,8, terre 0), recul, rebond du marteau]
export const WORKS = Object.freeze({ chop: [0.8, 1, 0], mine: [1.5, 1.2, 0], pick_low: [1.5, 1, 0], hoe: [0, 0.8, 0], dig: [0, 1, 0], harvest: [0.3, 0.4, 0], sharpen: [0.5, 0.2, 0],
  build: [0.8, 0.6, 0], saw: [0.6, 0.3, 0], gut_fish: [0.2, 0.3, 0], skin_hide: [0.3, 0.3, 0], stack_logs: [0.3, 0.8, 0], forge_strike: [1.2, 0.8, 1], forge_hammer: [1, 0.7, 0.7] });
export const WORKFX = Object.freeze({ rec: [9, 0.6, 0.06], vib: [62.8, 0.35, 0.03], reb: [14, 0.5, 0.14], novice: 1.4, tire: 0.25 });
const HIT = /^(impact|cut|scrape|knock|thud)$/, NAMES = ['Hips', 'Chest', 'Neck', 'UpperArm_R', 'LowerArm_R', 'LowerArm_L'];
const KR = kick(WORKFX.rec[0], WORKFX.rec[1]), KV = kick(WORKFX.vib[0], WORKFX.vib[1]), KB = kick(WORKFX.reb[0], WORKFX.reb[1]);
const base = (n) => { const i = n.indexOf('@'); return i > 0 ? n.slice(0, i) : n; };

// Vitesse d'un geste de métier selon la fatigue (anim_sim.js la multiplie à la maîtrise et au port).
export function workRate(u, n) { return u && u.bodyK && WORKS[base(n || '')] ? 1 - WORKFX.tire * u.bodyK.tire : 1; }

function hit(name, e, mesh) { // l'outil frappe : les ressorts reçoivent leur élan
  const u = mesh.userData, W = HIT.test(name) && e && e.D ? WORKS[base(e.D.name)] : null; if (!W || !u.rig || u.lodNear === false) return;
  const S = u.wkS || (u.wkS = new Float32Array(6)), k = u.rkC && u.rkC.v < 0.9 ? WORKFX.novice : 1;
  S[1] += KR * W[1]; S[3] += KV * W[0] * k; S[5] += KB * W[2] * (k > 1 ? 0.85 + 0.3 * (Math.abs(S[5] * 7) % 1) : 1); // l'apprenti : rebond irrégulier
}

function post(R, L, u, dt, mesh) {
  const S = u.wkS; if (!S) return;
  const r = spring(S, WORKFX.rec[0], WORKFX.rec[1], dt, 0), v = spring(S, WORKFX.vib[0], WORKFX.vib[1], dt, 2), b = spring(S, WORKFX.reb[0], WORKFX.reb[1], dt, 4);
  if (Math.abs(r) + Math.abs(v) + Math.abs(b) < 0.003) return;
  const T = addAxes(addOf(L, 'wkT', NAMES), mesh);
  addTurn(T, 'Chest', T.ax, -WORKFX.rec[2] * r); addTurn(T, 'Neck', T.ax, WORKFX.rec[2] * 0.5 * r); addMove(T, 'Hips', 0, -0.01 * r, 0); // le recul
  addTurn(T, 'LowerArm_R', T.ax, WORKFX.vib[2] * v); addTurn(T, 'LowerArm_L', T.ax, WORKFX.vib[2] * 0.6 * v); // l'outil vibre
  if (Math.abs(b) > 0.003) { addTurn(T, 'UpperArm_R', T.ax, -WORKFX.reb[2] * b); addTurn(T, 'LowerArm_R', T.ax, -WORKFX.reb[2] * 0.7 * b); } // le marteau rebondit
}

const pre = ANIM_HOOKS.rigPre, last = ANIM_HOOKS.rigPost, ev = ANIM_HOOKS.clipEvent;
ANIM_HOOKS.rigPre = (R, L) => { addUndo(L.wkT); if (pre) pre(R, L); };
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); post(R, L, u, dt, mesh); };
ANIM_HOOKS.clipEvent = (name, e, mesh) => { if (ev) ev(name, e, mesh); hit(name, e, mesh); };
