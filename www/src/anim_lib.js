// www/src/anim_lib.js — Clips écrits à la main pour le squelette humain à 17 os : aucun fichier d'animation à livrer. Un clip est une
// suite de poses clés « t|os:x,y,z os:… » séparées par « ; ». Angles en radians dans les axes du modèle, relatifs à l'os parent au
// repos : x = fléchir (tronc : + vers l'avant ; membre : − vers l'avant, + vers l'arrière ; genou : + plié), y = vrille, z = écarter
// du corps. Un code sans côté (ua bras, fa avant-bras, ha main, th cuisse, sh tibia, ft pied) vaut pour les deux côtés en miroir ;
// suffixe L ou R pour un seul. hp (bassin) porte aussi son déplacement en mètres : hp:rx,ry,rz,px,py,pz. Les poses sont reliées par
// des courbes de Hermite à tangente nulle aux extrêmes (départs et arrivées amortis, pas de dépassement), cuites à 30 poses par
// seconde. Chaque clip sort en quatre morceaux (bas du corps, buste et tête, bras gauche, bras droit) que anim_flow.js mélange
// séparément : on salue en marchant, on mange assis, un bras porte pendant que l'autre balance.
import * as THREE from '../vendor/three.module.min.js';
import { MOVE } from './clips_move.js';
import { LIFE } from './clips_life.js';
import { WORK } from './clips_work.js';
import { ACTS } from './clips_act.js';
import { FIGHT } from './clips_fight.js';
import { HURT } from './clips_hurt.js';
import { SIM } from './clips_sim.js';
import { TASK } from './clips_task.js';
import { FLOW } from './clips_flow.js';
import { DEF } from './clips_def.js'; // gardes, coups par zone, défenses (fight_style.js)
import { TOTE_CLIPS } from './clips_tote.js'; // soulever, porter à bras, poser (tote.js, gfx_tote.js)
import { COMBO_CLIPS } from './clips_combo.js'; // enchaînements, coups du corps, jeu de jambes (combo.js)
import { VARY_CLIPS } from './clips_vary.js'; // variantes des gestes du quotidien (gest_vary.js)
import { TRADE_CLIPS } from './clips_trade.js'; // gestes de chaque métier (gest_trade.js)
import { DRAW_CLIPS } from './clips_draw.js'; // sortir et ranger chaque objet : bouclier, grande arme, hampe, torche
import { GUARD_CLIPS } from './clips_guard.js'; // gardes tournées vers la menace : haut, gauche, droite (fight_read.guardClip)
import { FALL_CLIPS } from './clips_fall.js'; // assommé, se relever vite ou blessé, hors d'haleine (hit_read, fight_tire)
import { PNJ_CLIPS } from './clips_pnj.js'; // pied qui se replace, frappe de forge (idle_vary, work_fx)
import { P2_CLIPS } from './clips_p2.js'; // souffler dans ses mains, sidéré, se tourner en dormant, main sur l'épaule, mains sur les genoux (lot P2)
import { BREATH_CLIPS } from './clips_breath.js'; // souffler en travaillant, parler l'outil en main (work_live.js)
import { TALK_CLIPS } from './clips_talk.js'; // parler, écouter, gestes d'une phrase (body_lang.speechGesture)
import { FIGHT2_CLIPS } from './clips_fight2.js'; // roulade, garde à terre, coup de pied d'en bas, ramper, achever par arme (lot P2)
import { CROWD_CLIPS } from './clips_crowd.js'; // de profil dans la foule, écarter, main brûlée, relever quelqu'un, s'épousseter
import { BASE_CLIPS } from './clips_base.js'; // gestes de base (coups d'arme, garde, repos, assis, chutes) : passent avant ceux du .glb

export const LIB = Object.assign({}, MOVE, LIFE, WORK, ACTS, FIGHT, HURT, SIM, TASK, FLOW, DEF, TOTE_CLIPS, COMBO_CLIPS, VARY_CLIPS, TRADE_CLIPS, DRAW_CLIPS, GUARD_CLIPS, FALL_CLIPS, PNJ_CLIPS, P2_CLIPS, CROWD_CLIPS, FIGHT2_CLIPS, BREATH_CLIPS, TALK_CLIPS, BASE_CLIPS);
export const PARTS = ['lo', 'to', 'al', 'ar'];
const CODE = { hp: 'Hips', sp: 'Spine', ch: 'Chest', nk: 'Neck', hd: 'Head', ua: 'UpperArm', fa: 'LowerArm', ha: 'Hand', th: 'UpperLeg', sh: 'LowerLeg', ft: 'Foot' };
const BONES = { lo: ['Hips', 'Spine', 'UpperLeg_L', 'LowerLeg_L', 'Foot_L', 'UpperLeg_R', 'LowerLeg_R', 'Foot_R'], to: ['Chest', 'Neck', 'Head'], al: ['UpperArm_L', 'LowerArm_L', 'Hand_L'], ar: ['UpperArm_R', 'LowerArm_R', 'Hand_R'] };
const PART_OF = {}; for (const p of PARTS) for (const b of BONES[p]) PART_OF[b] = p;
const FPS = 30, HIP_Y = 0.95, ZERO = [0, 0, 0, 0, 0, 0];
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), CACHE = new Map(), SPLIT = new WeakMap(), INFO = new Map();

export const partOf = (bone) => PART_OF[bone] || null;

function parse(k) { // texte -> Map os -> [[t, valeurs]]
  const tr = new Map(), add = (b, t, v) => { let a = tr.get(b); if (!a) tr.set(b, (a = [])); const l = a[a.length - 1]; if (l && l[0] === t) l[1] = v; else a.push([t, v]); }; // un os nommé deux fois au même instant (pose de base puis retouche) : la dernière valeur l'emporte, sinon la clé suivante repartait de la base
  for (const key of k.split(';')) {
    const cut = key.indexOf('|'), t = +key.slice(0, cut);
    for (const tok of key.slice(cut + 1).trim().split(/\s+/)) {
      if (!tok) continue;
      const i = tok.indexOf(':'), c = i < 0 ? tok : tok.slice(0, i), v = i < 0 ? [] : tok.slice(i + 1).split(',').map(Number), base = CODE[c.slice(0, 2)], side = c[2];
      if (!base) throw new Error('os inconnu : ' + tok);
      if (base.length < 6 && base !== 'Foot' && base !== 'Hand') add(base, t, v); // Hips, Spine, Chest, Neck, Head
      else for (const sd of side ? [side] : ['L', 'R']) add(base + '_' + sd, t, v);
    }
  }
  for (const a of tr.values()) a.sort((p, q) => p[0] - q[0]);
  return tr;
}

function mirror(tr) { // gauche <-> droite ; os du milieu : vrille et roulis inversés, bassin déporté de l'autre côté
  const out = new Map();
  for (const [b, a] of tr) {
    if (/_L$/.test(b)) out.set(b.replace(/_L$/, '_R'), a); else if (/_R$/.test(b)) out.set(b.replace(/_R$/, '_L'), a);
    else out.set(b, a.map(([t, v]) => [t, [v[0] || 0, -(v[1] || 0), -(v[2] || 0), -(v[3] || 0), v[4] || 0, v[5] || 0]]));
  }
  return out;
}

function tangents(K) { // pentes de Hermite : nulles aux extrêmes locaux et aux deux bouts, moyenne bornée ailleurs
  const n = K.length, m = K.map(() => [0, 0, 0, 0, 0, 0]);
  for (let i = 1; i < n - 1; i++) for (let c = 0; c < 6; c++) {
    const a = ((K[i][1][c] || 0) - (K[i - 1][1][c] || 0)) / (K[i][0] - K[i - 1][0]), b = ((K[i + 1][1][c] || 0) - (K[i][1][c] || 0)) / (K[i + 1][0] - K[i][0]);
    if (a * b > 0) { const s = (a + b) / 2, lim = 3 * Math.min(Math.abs(a), Math.abs(b)); m[i][c] = Math.max(-lim, Math.min(lim, s)); }
  }
  return m;
}

function sampler(keys, d, loop, hold) { // -> f(t, out[6])
  let K = keys.slice();
  if (loop) { // période d : la courbe se referme sans à-coup (une clé de fermeture en t = d est ignorée)
    const B = K.length > 1 && K[K.length - 1][0] >= d ? K.slice(0, -1) : K, n = B.length;
    K = []; if (n === 1) K.push([0, B[0][1]], [d, B[0][1]]);
    else for (let i = -2; i < n + 2; i++) { const j = ((i % n) + n) % n; K.push([B[j][0] + Math.floor(i / n) * d, B[j][1]]); }
  } else {
    if (K[0][0] > 0) K.unshift([0, ZERO]);
    if (K[K.length - 1][0] < d) K.push([d, hold ? K[K.length - 1][1] : ZERO]);
  }
  const M = tangents(K);
  return (t, out) => {
    let i = 0; while (i < K.length - 2 && K[i + 1][0] <= t) i++;
    const a = K[i], b = K[i + 1], h = b[0] - a[0] || 1, u = Math.max(0, Math.min(1, (t - a[0]) / h)), u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    for (let c = 0; c < 6; c++) out[c] = h00 * (a[1][c] || 0) + h10 * h * M[i][c] + h01 * (b[1][c] || 0) + h11 * h * M[i + 1][c];
    return out;
  };
}

// Pose de repos d'un squelette pas encore animé : par os, rotation locale, rotation monde du parent (relative à la racine), position.
export function restOf(root) {
  const R = new Map(), rw = root.getWorldQuaternion(new THREE.Quaternion()).invert();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!PART_OF[o.name]) return;
    const p = o.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(rw);
    R.set(o.name, { inv: p.clone().invert(), post: p.clone().multiply(o.quaternion), pos: o.position.clone() });
  });
  R.k = (R.get('Hips') ? R.get('Hips').pos.y : HIP_Y) / HIP_Y; // enfant : bassin plus bas, déplacements à son échelle
  return R;
}

// Variante « nom@f » de tout clip de la bibliothèque, pour un être (gest_vary.js) : l = gaucher (miroir), a = ample, r = retenu. L'ampleur
// ne touche que le buste et la tête (bassin, jambes et bras gardent leurs appuis, leurs prises d'outil) ; les instants restent les mêmes.
const AMP = { a: 1.25, r: 0.75 }, TRUNK = /^(Spine|Chest|Neck|Head)$/;
function varied(B, name, f) {
  if (!B) return null;
  let tr = f.includes('l') ? mirror(B.tr) : B.tr; const k = AMP[f.replace('l', '')] || 1;
  if (k !== 1) { const o = new Map(); for (const [b, a] of tr) o.set(b, TRUNK.test(b) ? a.map(([t, v]) => [t, v.map((x) => x * k)]) : a); tr = o; }
  const P = B.parts, parts = f.includes('l') ? Object.assign({}, P, { al: P.ar, ar: P.al }) : P; // en miroir, l'autre bras : sans cela le gaucher ne levait aucune main
  return { name, d: B.d, loop: B.loop, hold: B.hold, tr, parts, ev: B.ev, src: Object.assign({}, B.src, { mir: B.src.mir || B.name }) }; // mir : le bruitage du geste d'origine
}

function specOf(name) {
  let S = INFO.get(name); if (S) return S;
  const at = name.indexOf('@'); if (at > 0) { S = varied(specOf(name.slice(0, at)), name, name.slice(at + 1)); if (S) INFO.set(name, S); return S; }
  const c = LIB[name]; if (!c) return null;
  const src = c.mir ? LIB[c.mir] : c, tr = c.mir ? mirror(parse(src.k)) : parse(src.k), parts = {};
  for (const b of tr.keys()) parts[PART_OF[b]] = true;
  const ev = (c.ev || src.ev || '').split(/\s+/).filter(Boolean).map((e) => { const i = e.indexOf(':'); return [+e.slice(0, i), e.slice(i + 1)]; });
  S = { name, d: src.d, loop: !!src.loop, hold: !!src.hold, tr, parts, ev, src: c.mir ? Object.assign({}, src, c) : c };
  INFO.set(name, S); return S;
}

// Durée, boucle, tenue de la dernière pose, morceaux touchés, événements [t, nom] et réglages de fondu d'un clip de la bibliothèque.
export function libInfo(name) { const S = specOf(name); return S ? { d: S.d, loop: S.loop, hold: S.hold, parts: S.parts, ev: S.ev, src: S.src } : null; }
// Ce que le clip demande aux jambes et au bassin (rad ; un déplacement du bassin compte quatre fois) : presque rien, elles peuvent marcher pendant le geste.
libInfo.legs = (name) => { const S = specOf(name); let a = 0; if (S) for (const [b, K] of S.tr) if (/^(Hips|UpperLeg|LowerLeg|Foot)/.test(b)) for (const [, v] of K) for (let c = 0; c < 6; c++) a = Math.max(a, Math.abs(v[c] || 0) * (c > 2 ? 4 : 1)); return a; };

function bake(S, part, rest) { // un morceau -> AnimationClip (tous les os du morceau : ceux que le clip ne cite pas restent au repos)
  const n = Math.max(2, Math.ceil(S.d * FPS) + 1), times = new Float32Array(n), tracks = [], v = [0, 0, 0, 0, 0, 0];
  for (let j = 0; j < n; j++) times[j] = Math.min(S.d, j / FPS);
  times[n - 1] = S.d;
  for (const bone of BONES[part]) {
    const r = rest.get(bone); if (!r) continue;
    const keys = S.tr.get(bone), f = keys ? sampler(keys, S.d, S.loop, S.hold) : null, q = new Float32Array(n * 4), sg = /_R$/.test(bone) ? -1 : 1;
    const hips = bone === 'Hips', p = hips ? new Float32Array(n * 3) : null;
    for (let j = 0; j < n; j++) {
      if (f) f(S.loop && j === n - 1 ? 0 : times[j], v); else v.fill(0);
      _q.setFromEuler(_e.set(v[0], v[1] * sg, v[2] * sg, 'XZY')).premultiply(r.inv).multiply(r.post).toArray(q, j * 4);
      if (p) { p[j * 3] = r.pos.x + v[3] * rest.k; p[j * 3 + 1] = r.pos.y + v[4] * rest.k; p[j * 3 + 2] = r.pos.z + v[5] * rest.k; }
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(bone + '.quaternion', times, q));
    if (p) tracks.push(new THREE.VectorKeyframeTrack('Hips.position', times, p));
  }
  return new THREE.AnimationClip(S.name + '~' + part, S.d, tracks);
}

// Morceau « part » du clip de bibliothèque « name » pour le squelette de repos « rest » (cuit à la demande, gardé en cache), ou null.
export function libPart(name, part, rest) {
  const S = specOf(name); if (!S || !S.parts[part]) return null;
  let C = CACHE.get(rest); if (!C) CACHE.set(rest, (C = new Map()));
  const key = name + '~' + part; let clip = C.get(key);
  if (!clip) C.set(key, (clip = bake(S, part, rest)));
  return clip;
}

// Clip livré avec le modèle (.glb) découpé selon les mêmes quatre morceaux : { lo, to, al, ar } (absent si le clip n'y touche pas).
export function splitParts(clip) {
  let P = SPLIT.get(clip); if (P) return P;
  const by = {}; P = {};
  for (const t of clip.tracks) { const p = PART_OF[t.name.split('.')[0]]; if (p) (by[p] || (by[p] = [])).push(t); }
  for (const p in by) P[p] = new THREE.AnimationClip(clip.name + '~' + p, clip.duration, by[p]);
  SPLIT.set(clip, P); return P;
}
