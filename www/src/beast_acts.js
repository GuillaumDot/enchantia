// www/src/beast_acts.js — Les gestes qui vendent la faune (rendu, retouche après beast_gait et herd_fx ; Euler, 0 allocation).
// Alerte : figée en 0,15 s, tête haute tournée vers la source (u.srcX/Z, au plus 0,9 rad), avant relevé de 0,1, souffle visible à
// 1 Hz, et chez le cerf, le cheval, le chien, le chamois une patte avant levée ; elle coupe brouter et boire (priorité alerte > boire >
// brouter). Brouter : le museau va au sol (la hauteur réelle de la pointe de la tête, lue sur l'image d'avant, corrige le cou, puis
// l'avant s'abaisse si le cou ne suffit pas), une petite secousse quand elle arrache l'herbe toutes les 2 à 4 s. Boire : le museau à
// l'eau, lapé à 4 Hz chez le loup, le chien, le renard, le lynx ; aspiré sans lapement chez les autres, antérieurs écartés chez le
// cheval, le cerf, la vache, le chamois. LOD : seulement près (u.lodNear) ; loin, la pose de base de beast_gait.
import './herd_fx.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { SPECIES } from './beast_gait.js';
import { srcYaw } from './herd_fx.js';
import { FAUNA, FAUNA_KINDS } from './fauna.js';

export const ACTS = Object.freeze({ in: 1 / 0.15, out: 3, head: -0.45, yaw: 0.9, pitch: -0.1, breath: 0.008, paw: 0.6, pawHip: 0.2, neck: 0.45, drop: 0.22, gain: 4,
  tear: [2, 4], tearA: 0.15, lap: 4, lapA: 0.05, sip: 0.8, sipA: 0.015, spread: 0.3, lim: [-0.3, 0.8] });
const more = (f) => FAUNA_KINDS.filter((k) => FAUNA[k].look && FAUNA[k].look[f]).map((k) => '|' + k).join(''); // gestes portés par la fiche (fauna.js)
const PAW = new RegExp('^(stag|horse|hound|chamois' + more('paw') + ')$'), LAP = /^(wolf|hound|fox|lynx|rat)$/, SPREAD = new RegExp('^(horse|stag|cow|chamois' + more('spread') + ')$');
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x) => (x > 0 && x < 1 ? Math.sin(x * Math.PI) : 0);
const TAU = Math.PI * 2;

function muzzleY(R, mesh) { // hauteur monde de la pointe de la tête (matrice de l'image d'avant), ou NaN
  const q = R.info.muz, M = R.P.head && R.P.head.matrixWorld; if (!q || !M || !M.elements) return NaN;
  const e = M.elements; return e[5] * q[0] + e[9] * q[1] + e[13];
}

function acts(R, dt, mesh) {
  const u = mesh.userData, P = R.P, hd = P.head, sp = P.spine || P.root, H = R.info.hipH, S = SPECIES[u.kind] || {};
  if (!hd || u.lodNear === false) return;
  const A = R.ba || (R.ba = { al: 0, gz: 0, tn: 2, tt: 9, k: 0 }), t = R.t, spd = u.spd || 0;
  const dk = R.act === 'drink' && R.actT < R.drD ? sm(0, 0.5, R.actT) * (1 - sm(R.drD - 0.5, R.drD, R.actT)) : 0;
  // l'alerte coupe tout : la tête se lève en 0,15 s
  const on = u.mood === 'alert' && !/^(die|death|sleep|rest)/.test(R.act);
  A.al += ((on ? 1 : 0) - A.al) * Math.min(1, dt * (on ? ACTS.in : ACTS.out));
  // brouter / boire : le museau au sol (rétroaction sur la hauteur réelle, image d'avant)
  const down = Math.max(dk, R.graze * (1 - R.wu * (S.watch || 0.3))) * (1 - A.al);
  if (down > 0.7 && mesh.position) {
    const y = muzzleY(R, mesh), g = mesh.position.y + 0.03 * (mesh.scale.y || 1);
    if (y === y) A.gz = Math.max(ACTS.lim[0], Math.min(ACTS.lim[1], A.gz + (y - g) / Math.max(0.2, H) * ACTS.gain * dt));
  } else A.gz -= A.gz * Math.min(1, dt * 3);
  const neck = Math.min(A.gz, ACTS.neck), drop = Math.max(0, A.gz - ACTS.neck) * 0.5;
  hd.rotation.x += neck * down;
  if (sp && drop) { sp.position.y -= Math.min(ACTS.drop, drop) * H * down; sp.rotation.x += Math.min(0.28, drop) * 0.5 * down; }
  if (R.graze > 0.7 && !dk) { // arrache une bouchée : petite secousse du cou
    A.tt += dt; if (A.tt > A.tn) { A.tt = 0; A.tn = ACTS.tear[0] + ((Math.imul((u.entityId | 0) * 13 + ++A.k, 0x9e3779b1) >>> 0) % 1000) / 1000 * (ACTS.tear[1] - ACTS.tear[0]); }
    hd.rotation.x -= ACTS.tearA * bump(A.tt / 0.18) * down;
  }
  if (dk) {
    if (LAP.test(u.kind)) hd.rotation.x += Math.sin(t * TAU * ACTS.lap) * ACTS.lapA * dk; // lape
    else hd.rotation.x += Math.sin(t * TAU * ACTS.sip) * ACTS.sipA * dk; // aspire
    if (SPREAD.test(u.kind)) for (let i = 0; i < 2; i++) { const l = P.legs[i]; if (l && l.hip) l.hip.rotation.z += (i ? -1 : 1) * ACTS.spread * dk; } // antérieurs écartés
  }
  if (A.al < 0.01) return;
  // alerte : tête haute vers la source, avant relevé, souffle, patte levée
  const w = A.al, a = srcYaw(mesh), yaw = Math.max(-ACTS.yaw, Math.min(ACTS.yaw, a));
  hd.rotation.x += (ACTS.head - hd.rotation.x) * w; hd.rotation.y += (yaw - hd.rotation.y) * w;
  if (sp) { sp.rotation.x += ACTS.pitch * w; sp.position.y += Math.sin(t * TAU) * ACTS.breath * H * w; }
  if (PAW.test(u.kind) && spd < 0.3 && P.legs[0] && P.legs[0].knee) { P.legs[0].knee.rotation.x += ACTS.paw * w; P.legs[0].hip.rotation.x -= ACTS.pawHip * w; }
}

const last = ANIM_HOOKS.beastPost;
ANIM_HOOKS.beastPost = (R, dt, mesh) => { if (last) last(R, dt, mesh); acts(R, dt, mesh); };
