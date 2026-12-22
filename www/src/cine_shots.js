// www/src/cine_shots.js — Grammaire des plans de caméra (pur : ni moteur 3D ni page) : plans d'attaque (épaule, contre-plongée, plongée,
// travelling latéral, impact) et de dialogue (champ, plan à deux, gros plan). Un plan = point visé + lacet + élévation + distance + focale,
// qui glissent un peu pendant sa durée (travelling). Règle des 180° : on reste du côté de l'axe le plus proche de la vue de jeu.
// Repère : la caméra est en (tx + sin(yaw)·cos(el)·d, ty + sin(el)·d, tz + cos(yaw)·cos(el)·d) et regarde (tx, ty, tz), comme gfx_camera.

import { BODY_DATA } from './body_data.js';

export const CINE = Object.freeze({
  FOV: 30, // focale de la vue de jeu (render3d)
  HOLD: 0.95, // tenue après le coup (s)
  WAIT: 2.6, // plan d'anticipation : attente maximale du coup annoncé
  SOLO: 1.25, // plan sans anticipation (coup du héros, riposte)
  TALK_U: 9, // durée du lent travelling avant d'un plan de dialogue (s)
  MAX_SWING: 2.3, // rotation maximale autour du sujet pour entrer dans un plan (rad)
  FOG_MIN: 12 // brume existante utilisée comme profondeur : premier plan net, fond qui s'efface
});
export const SHOT_FR = Object.freeze({ epaule: 'par-dessus l\'épaule', contre: 'contre-plongée', plongee: 'plongée', profil: 'travelling latéral', impact: 'plan serré d\'impact',
  champ: 'champ', deux: 'plan à deux', proche: 'gros plan', read: 'lecture', pick: 'crochetage', large: 'dézoom sur la mêlée' });
export const FIGHT_SHOTS = Object.freeze(['epaule', 'contre', 'plongee', 'profil']);
export const TALK_SHOTS = Object.freeze(['champ', 'deux', 'proche']);

const PI = Math.PI, HALF = PI / 2;
const sm = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Hauteur des yeux d'un être (m) : adulte, enfant, bête ; o = { beast, kind, age, sy }.
export function standH(o) {
  const k = o && o.beast ? (BODY_DATA[o.kind] || BODY_DATA.wolf).eye : o && (o.age | 0) < 2 && o.age !== undefined ? BODY_DATA.child.eye : 1.62;
  return k * (o && o.sy > 0 ? o.sy : 1);
}

// Pose du plan k à l'instant u (0..1) ; a = acteur (attaquant, héros), b = sujet (cible, PNJ) : { x, y (sol), z, h (yeux) }.
export function shotPose(k, a, b, side, u, out = {}) {
  const ax = b.x - a.x, az = b.z - a.z, gap = Math.max(0.6, Math.hypot(ax, az)), yAB = Math.atan2(ax, az), e = sm(u), sd = side < 0 ? -1 : 1;
  const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, my = (a.y + b.y) / 2;
  let tx = b.x, tz = b.z, ty = b.y + b.h * 0.8, yaw = yAB + PI, el = 0.2, d = 5, fov = 36, low = 0;
  switch (k) {
    case 'epaule': // derrière l'épaule de l'attaquant, on voit la cible encaisser
      yaw = yAB + PI + sd * 0.32; d = gap + 2.4 - 0.4 * e; el = 0.24 - 0.06 * e; fov = 38; break;
    case 'contre': // au ras du sol derrière la cible, on lève les yeux vers l'attaquant qui frappe
      tx = a.x; tz = a.z; ty = a.y + a.h * 0.82; yaw = yAB + sd * 0.78; d = Math.max(3.6, gap + 2 - 0.3 * e); low = 0.45 + 0.25 * e; fov = 46; break;
    case 'plongee': // grue haute qui tourne lentement au-dessus du duel
      tx = mx; tz = mz; ty = my + 0.9; yaw = yAB + sd * (HALF - 0.5 + 0.45 * e); d = 5.4 + gap * 0.7 - 0.8 * e; el = 0.94 + 0.16 * e; fov = 38; break;
    case 'profil': // travelling latéral, les deux de profil
      tx = mx; tz = mz; ty = my + (a.h + b.h) * 0.4; yaw = yAB + sd * (HALF - 0.2 + 0.38 * e); d = gap * 1.15 + 4.6; el = 0.13 + 0.03 * e; fov = 34; break;
    case 'large': // dézoom d'entrée en combat : grue qui recule et monte au-dessus de toute la mêlée (a, b = les deux combattants les plus éloignés)
      tx = mx; tz = mz; ty = my + 0.6; yaw = yAB + sd * HALF; d = gap * 1.2 + 6 + 3.5 * e; el = 0.6 + 0.16 * e; fov = 40; break;
    case 'impact': // plan serré sur celui qui tombe, poussée vers lui
      ty = b.y + b.h * 0.55; yaw = yAB + PI + sd * 0.95; d = 4.3 - 0.9 * e; el = 0.4 + 0.1 * e; fov = 40; break;
    case 'champ': // par-dessus l'épaule du héros : le visage du PNJ au-dessus du bandeau de dialogue
      ty = b.y + b.h; yaw = yAB + PI + sd * 0.52; d = gap + 2.1 - 0.3 * e; el = 0.1 + 0.03 * e; fov = gap > 6 ? Math.max(12, 34 * 8 / (gap + 2)) : 34; break;
    case 'deux': // plan à deux, de profil, qui glisse doucement
      tx = mx; tz = mz; ty = my + Math.max(a.h, b.h) * 0.92; yaw = yAB + sd * (HALF - 0.3 + 0.14 * e); d = gap * 1.05 + 2.2; el = 0.14; fov = 36; break;
    case 'proche': // gros plan, très légère contre-plongée
      ty = b.y + b.h; yaw = yAB + PI + sd * 0.75; d = 2.6 - 0.25 * e; el = -0.04 + 0.02 * e; fov = 36; break;
    case 'board': // par-dessus l'épaule du lecteur, un peu haut, on s'approche du panneau d'affichage (ui_board.js) ; b.h = milieu des planches
      ty = b.y + b.h; yaw = yAB + PI + sd * 0.36; d = gap + 2.3 - 0.6 * e; el = 0.36 - 0.1 * e; fov = 40; break;
    case 'pick': // serré, par-dessus l'épaule de qui crochète (a), sur la serrure (b.h) ; b.up : part de l'écran dont elle remonte (panneau du mini-jeu en bas)
      ty = b.y + b.h; yaw = yAB + PI + sd * 0.62; d = gap + 2.5 - 0.5 * e; el = 0.42 - 0.08 * e; fov = 36; ty -= (b.up || 0) * d * Math.tan(fov * PI / 360); break;
    case 'read': { // plongée serrée côté gauche (+x du modèle), un peu en arrière, sur l'écrit tenu à hauteur de poitrine ; b.ry = lacet du lecteur
      const ry = b.ry || 0; tx = b.x + Math.sin(ry) * 0.35; tz = b.z + Math.cos(ry) * 0.35; ty = b.y + b.h * 0.62; yaw = ry + PI - 1.25; d = 1.95 - 0.3 * e; el = 0.85 + 0.1 * e; fov = 40; break; }
    default: return null;
  }
  if (low) el = Math.asin(Math.max(-0.6, Math.min(0.6, (Math.min(a.y, b.y) + low - ty) / d))); // caméra à hauteur de genou
  if (k === 'champ' || k === 'deux' || k === 'proche') ty -= 0.42 * d * Math.tan(fov * PI / 360); // visage dans le tiers haut : le bandeau couvre le bas
  return Object.assign(out, { k, tx, ty, tz, yaw: wrap(yaw), el, d, fov });
}

// Position de la caméra d'une pose.
export function poseCam(P, out = {}) {
  const hz = Math.cos(P.el) * P.d;
  out.x = P.tx + Math.sin(P.yaw) * hz; out.y = P.ty + Math.sin(P.el) * P.d; out.z = P.tz + Math.cos(P.yaw) * hz;
  return out;
}

// Vue dégagée : ni décor solide (murs, troncs) ni relief entre la caméra et ~75 % du chemin vers le point visé (cases de 2 m).
export function clearLine(blocked, height, cx, cy, cz, tx, ty, tz) {
  for (let i = 0; i <= 6; i++) {
    const t = i * 0.125, x = cx + (tx - cx) * t, y = cy + (ty - cy) * t, z = cz + (tz - cz) * t;
    if (blocked && blocked(Math.round(x / 2), Math.round(z / 2))) return false;
    if (height && height(x, z) + 0.2 > y) return false;
  }
  return true;
}

const _P = {}, _Q = {}, _C = {};
// Premier plan dégagé dans l'ordre donné (à partir de start), côté le plus proche du lacet de jeu ; repli : plongée.
export function pickAngle(list, start, a, b, gameYaw, blocked, height) {
  const n = list.length;
  for (let j = 0; j < n; j++) {
    const k = list[(start + j) % n];
    shotPose(k, a, b, 1, 0, _P); shotPose(k, a, b, -1, 0, _Q);
    const first = Math.abs(wrap(_P.yaw - gameYaw)) <= Math.abs(wrap(_Q.yaw - gameYaw)) ? 1 : -1;
    for (const side of [first, -first]) {
      const P = shotPose(k, a, b, side, 0, _P);
      if (Math.abs(wrap(P.yaw - gameYaw)) > CINE.MAX_SWING) continue; // pas de demi-tour brutal autour du sujet
      let ok = true;
      for (const u of [0, 1]) { shotPose(k, a, b, side, u, _Q); poseCam(_Q, _C); if (!clearLine(blocked, height, _C.x, _C.y, _C.z, _Q.tx, _Q.ty, _Q.tz)) { ok = false; break; } }
      if (ok) return { k, side };
    }
  }
  shotPose('plongee', a, b, 1, 0, _P); shotPose('plongee', a, b, -1, 0, _Q);
  return { k: 'plongee', side: Math.abs(wrap(_P.yaw - gameYaw)) <= Math.abs(wrap(_Q.yaw - gameYaw)) ? 1 : -1, fallback: true };
}

// Faut-il un plan pour ce lot d'événements ? mode 0 aucun, 1 sobre (coups décisifs), 2 complet (chaque attaque).
// Renvoie { a, b, kind: 'intent' | 'hit' | 'impact' } ou null ; me = index du héros.
export function fightCue(ev, mode, me) {
  if (!(mode > 0) || !ev || !ev.length) return null;
  let cue = null;
  for (const e of ev) {
    if ((e.t === 'death' && !e.late) || e.t === 'down' || e.t === 'behead' || e.t === 'sever') { const b = e.idx, a = e.by !== undefined && e.by >= 0 ? e.by : cue ? cue.a : -1; if (a >= 0 && a !== b) return { a, b, kind: 'impact', imp: e.t === 'down' ? 2.6 : 3 }; }
    else if ((e.t === 'hit' || e.t === 'miss') && e.a >= 0 && e.d >= 0 && e.a !== e.d) { if (e.crit) cue = { a: e.a, b: e.d, kind: 'impact', imp: 2.4 }; else if (!cue && mode > 1) cue = { a: e.a, b: e.d, kind: 'hit', me: e.a === me, imp: e.d === me ? 1.4 : 1 }; }
    else if (e.t === 'intent_ai' && e.kind === 'attack' && mode > 1 && !cue && e.a >= 0 && e.d >= 0) cue = { a: e.a, b: e.d, kind: 'intent', imp: e.d === me ? 1.5 : 1.2 };
  }
  return cue;
}

// Transition vers un plan selon son importance (imp 0 anodin … 3 décisif) et sa perception (seen 1 vu, 0 hors champ ou seulement entendu) :
// w = raideur du mouvement, soft = raideur du départ (deux ressorts en cascade : le mouvement s'amorce en douceur, plus sec quand ça compte),
// lag = temps de s'apercevoir de ce qui arrive hors champ (puis on s'y tourne plus vite), back/bsoft = retour à la vue de jeu (l'important
// laisse une trace, l'anodin rend la main tout de suite), bar = hauteur des bandes cinéma (0..1), bt = leur durée d'entrée (s).
export function transOf(imp, seen, out = {}) {
  const i = Math.max(0, Math.min(3, +imp || 0)), u = 1 - Math.max(0, Math.min(1, seen === undefined ? 1 : +seen));
  out.imp = i; out.seen = 1 - u;
  out.w = (4.2 + 2.4 * i) * (1 + 0.35 * u); out.soft = out.w * (1.3 + 0.75 * i); out.lag = u * (0.24 - 0.04 * i);
  out.back = 8.4 - 1.5 * i; out.bsoft = out.back * 2.2; out.bar = Math.min(1, 0.45 + 0.2 * i); out.bt = 0.6 - 0.13 * i;
  return out;
}

// Ce que la vue de jeu G { tx, tz, yaw, fov } laisse voir du point (x, z) : 1 dans le cadre, 0 derrière ou loin sur le côté, moins si loin.
export function seenOf(G, x, z, aspect) {
  const hz = Math.cos(G.el || 0) * Math.exp(G.ld || 0), cx = G.tx + Math.sin(G.yaw) * hz, cz = G.tz + Math.cos(G.yaw) * hz;
  const hf = Math.atan(Math.tan((G.fov || CINE.FOV) * PI / 360) * (aspect || 1.6)), da = Math.abs(wrap(Math.atan2(x - cx, z - cz) - G.yaw - PI));
  const far = Math.hypot(x - G.tx, z - G.tz);
  return (1 - sm((da - 0.8 * hf) / (0.6 * hf))) * (1 - 0.5 * sm((far - 14) / 16));
}
