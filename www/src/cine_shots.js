// www/src/cine_shots.js — Grammaire des plans de caméra (pur : ni moteur 3D ni page) : plans d'attaque (épaule, contre-plongée, plongée,
// travelling latéral, impact) et de dialogue (champ, plan à deux, gros plan). Un plan = point visé + lacet + élévation + distance + focale,
// penché (roll : une pointe de déséquilibre quand ça tourne mal), qui glissent un peu pendant sa durée (travelling). Scènes : arrivée dans un
// lieu, panorama d'un sommet, vainqueur, mort du héros, caméra contemplative (cine_scenes.js les choisit). Règle des 180° : on reste du côté de l'axe le plus proche de la vue de jeu.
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
  champ: 'champ', etal: 'le marchand derrière sa marchandise', deux: 'plan à deux', proche: 'gros plan', read: 'lecture', pick: 'crochetage', large: 'dézoom sur la mêlée',
  ecoute: 'contre-champ', menace: 'gros plan en contre-plongée', aparte: 'très gros plan', tir: 'dans l\'axe du tir', orbite: 'tour du coup décisif', ronde: 'ronde lente', vainqueur: 'le vainqueur debout', gisant: 'la grue s\'élève au-dessus du mort',
  arrivee: 'arrivée', pano: 'panorama', flane: 'à hauteur d\'homme', loin: 'plan d\'ensemble', aplomb: 'à l\'aplomb', voisin: 'un voisin' });
export const FIGHT_SHOTS = Object.freeze(['epaule', 'contre', 'plongee', 'profil']);
export const TALK_SHOTS = Object.freeze(['champ', 'deux', 'proche']);

const TALK_K = { champ: 1, etal: 1, deux: 1, proche: 1, ecoute: 1, menace: 1, aparte: 1 }; // plans de dialogue : le bandeau couvre le bas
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
  let tx = b.x, tz = b.z, ty = b.y + b.h * 0.8, yaw = yAB + PI, el = 0.2, d = 5, fov = 36, low = 0, roll = 0;
  switch (k) {
    case 'epaule': // derrière l'épaule de l'attaquant, on voit la cible encaisser
      yaw = yAB + PI + sd * 0.32; d = gap + 2.4 - 0.4 * e; el = 0.24 - 0.06 * e; fov = 38; break;
    case 'contre': // au ras du sol derrière la cible, on lève les yeux vers l'attaquant qui frappe
      tx = a.x; tz = a.z; ty = a.y + a.h * 0.82; yaw = yAB + sd * 0.78; d = Math.max(3.6, gap + 2 - 0.3 * e); low = 0.45 + 0.25 * e; fov = 46; roll = sd * 0.05; break;
    case 'plongee': // grue haute qui tourne lentement au-dessus du duel
      tx = mx; tz = mz; ty = my + 0.9; yaw = yAB + sd * (HALF - 0.5 + 0.45 * e); d = 5.4 + gap * 0.7 - 0.8 * e; el = 0.94 + 0.16 * e; fov = 38; break;
    case 'profil': // travelling latéral, les deux de profil
      tx = mx; tz = mz; ty = my + (a.h + b.h) * 0.4; yaw = yAB + sd * (HALF - 0.2 + 0.38 * e); d = gap * 1.15 + 4.6; el = 0.13 + 0.03 * e; fov = 34; break;
    case 'large': // dézoom d'entrée en combat : grue qui recule et monte au-dessus de toute la mêlée (a, b = les deux combattants les plus éloignés)
      tx = mx; tz = mz; ty = my + 0.6; yaw = yAB + sd * HALF; d = gap * 1.2 + 6 + 3.5 * e; el = 0.6 + 0.16 * e; fov = 40; break;
    case 'ronde': // Le Souffle : le monde retient son souffle, la caméra tourne lentement derrière l'épaule du héros (a), l'adversaire (b) en face
      tx = a.x + ax * 0.55; tz = a.z + az * 0.55; ty = my + 0.95; yaw = yAB + PI + sd * (0.5 + 0.5 * u); d = gap * 1.1 + 5.4; el = 0.5; fov = 40; break;
    case 'impact': // plan serré sur celui qui tombe, poussée vers lui
      ty = b.y + b.h * 0.55; yaw = yAB + PI + sd * 0.95; d = 4.3 - 0.9 * e; el = 0.4 + 0.1 * e; fov = 40; roll = -sd * (0.03 + 0.03 * e); break;
    case 'tir': // tir ou jet : derrière le tireur, puis on file le long de la trajectoire jusqu'à la cible
      tx = a.x + ax * (0.5 + 0.5 * e); tz = a.z + az * (0.5 + 0.5 * e); ty = a.y + a.h * 0.85 + (b.y + b.h * 0.75 - a.y - a.h * 0.85) * (0.5 + 0.5 * e); yaw = yAB + PI + sd * (0.2 + 0.16 * e); d = gap * 0.5 + 2.8 - (gap * 0.5 - 1.6) * e; el = 0.15; fov = 40; break;
    case 'orbite': // coup qui achève : la caméra tourne autour de celui qui tombe, bas et penchée
      ty = b.y + b.h * 0.6; yaw = yAB + PI + sd * (0.5 + 1.1 * e); d = 4.8 - 0.7 * e; el = 0.2 + 0.12 * e; fov = 40; roll = -sd * 0.06 * (1 - 0.5 * e); break;
    case 'vainqueur': // depuis celui qui gît (a), au ras du sol : le vainqueur (b) debout, la caméra glisse et s'éloigne
      ty = b.y + b.h * 0.72; yaw = yAB + PI + sd * (0.3 + 0.4 * u); d = 3.7 + 1.1 * u; low = 0.5 + 0.3 * u; fov = 42; break;
    case 'gisant': // le héros est mort : la grue s'élève au-dessus de lui en tournant, le monde s'agrandit autour
      ty = b.y + 0.3; yaw = (b.y0 || 0) + sd * 0.7 * u; d = 4.2 + 9 * e; el = 0.7 + 0.62 * e; fov = 36; break;
    case 'arrivee': // dans le dos du héros (b), tourné vers le lieu (a) : la caméra part de ses épaules, s'élève et découvre l'endroit
      tx = b.x + ax / -gap * 2.6; tz = b.z + az / -gap * 2.6; ty = b.y + 1.5 + 1.3 * e; yaw = yAB + sd * 0.16; d = 6.2 + 6.2 * e; el = 0.1 + 0.2 * e; fov = 42; break;
    case 'pano': // un sommet : autour de lui, le regard balaie le pays (b.y0 : lacet de la vue de jeu)
      ty = b.y + b.h + 0.5; yaw = (b.y0 || 0) + sd * (1.5 * u - 0.5); d = 6.6 + 1.6 * u; el = 0.09 + 0.07 * u; fov = 46; break;
    case 'flane': // caméra contemplative : de trois quarts face, à hauteur de hanche ; b.ry = lacet du sujet
      ty = b.y + b.h * 0.72; yaw = (b.ry || 0) + sd * (0.95 - 0.35 * u); d = 4.6 - 0.8 * u; el = 0.02 + 0.05 * u; fov = 34; break;
    case 'loin': // plan d'ensemble : tout petit dans le paysage
      ty = b.y + 1.9; yaw = (b.ry || 0) + PI + sd * (0.5 + 0.35 * u); d = 15 + 3 * u; el = 0.13 + 0.05 * u; fov = 36; break;
    case 'aplomb': // presque à la verticale, la terre tourne lentement
      ty = b.y + 0.6; yaw = (b.y0 || 0) + sd * (0.4 + 0.6 * u); d = 12 - 2 * u; el = 1.12; fov = 34; break;
    case 'voisin': // quelqu'un d'autre à l'ouvrage : on s'arrête un moment sur sa vie
      ty = b.y + b.h * 0.7; yaw = (b.ry || 0) + sd * (0.7 + 0.25 * u); d = Math.max(3, b.h * 2.6) - 0.5 * u; el = 0.08 + 0.04 * u; fov = 34; break;
    case 'champ': // par-dessus l'épaule du héros : le visage du PNJ au-dessus du bandeau de dialogue
      ty = b.y + b.h; yaw = yAB + PI + sd * 0.52; d = gap + 2.1 - 0.3 * e; el = 0.1 + 0.03 * e; fov = gap > 6 ? Math.max(12, 34 * 8 / (gap + 2)) : 34; break;
    case 'etal': // on fait affaire : le visage du marchand entre la marchandise empilée (vers 1,5 m) et l'auvent, qui le coupe dès 0,15 de pente (0,42 de demi-hauteur ôté plus bas) ; le cadre ne bouge pas
      yaw = yAB + PI + sd * 0.42; d = gap + 1.7; el = 0.2; fov = gap > 6 ? Math.max(12, 34 * 8 / (gap + 2)) : 27; ty = b.y + b.h - 0.13 * d * Math.tan(fov * PI / 360); break; // encore un peu plus haut : la quantité à choisir s'ouvre sous son menton
    case 'deux': // plan à deux, de profil, qui glisse doucement
      tx = mx; tz = mz; ty = my + Math.max(a.h, b.h) * 0.92; yaw = yAB + sd * (HALF - 0.3 + 0.14 * e); d = gap * 1.05 + 2.2; el = 0.14; fov = 36; break;
    case 'proche': // gros plan, très légère contre-plongée
      ty = b.y + b.h; yaw = yAB + PI + sd * 0.75; d = 2.6 - 0.25 * e; el = -0.04 + 0.02 * e; fov = 36; break;
    case 'ecoute': // contre-champ : par-dessus l'épaule du PNJ, le héros qui écoute ou qui va répondre
      tx = a.x; tz = a.z; ty = a.y + a.h; yaw = yAB + sd * 0.5; d = gap + 1.9 - 0.25 * e; el = 0.08 + 0.02 * e; fov = gap > 6 ? Math.max(12, 34 * 8 / (gap + 2)) : 34; break;
    case 'menace': // il gronde : visage pris d'en dessous, horizon penché
      ty = b.y + b.h; yaw = yAB + PI + sd * 0.55; d = 2.75 - 0.35 * e; el = -0.16 + 0.03 * e; fov = 38; roll = sd * (0.035 + 0.02 * e); break;
    case 'aparte': // confidence : très près, longue focale, on se penche avec lui
      ty = b.y + b.h; yaw = yAB + PI + sd * 0.62; d = 2.5 - 0.4 * e; el = 0.03; fov = 27; break;
    case 'board': // par-dessus l'épaule du lecteur, un peu haut, on s'approche du panneau d'affichage (ui_board.js) ; b.h = milieu des planches
      ty = b.y + b.h; yaw = yAB + PI + sd * 0.36; d = gap + 2.3 - 0.6 * e; el = 0.36 - 0.1 * e; fov = 40; break;
    case 'pick': // serré, par-dessus l'épaule de qui crochète (a), sur la serrure (b.h) ; b.up : part de l'écran dont elle remonte (panneau du mini-jeu en bas)
      ty = b.y + b.h; yaw = yAB + PI + sd * 0.62; d = gap + 2.5 - 0.5 * e; el = 0.42 - 0.08 * e; fov = 36; ty -= (b.up || 0) * d * Math.tan(fov * PI / 360); break;
    case 'read': { // plongée serrée côté gauche (+x du modèle), un peu en arrière, sur l'écrit tenu à hauteur de poitrine ; b.ry = lacet du lecteur
      const ry = b.ry || 0; tx = b.x + Math.sin(ry) * 0.35; tz = b.z + Math.cos(ry) * 0.35; ty = b.y + b.h * 0.62; yaw = ry + PI - 1.25; d = 1.95 - 0.3 * e; el = 0.85 + 0.1 * e; fov = 40; break; }
    default: return null;
  }
  if (low) el = Math.asin(Math.max(-0.6, Math.min(0.6, (Math.min(a.y, b.y) + low - ty) / d))); // caméra à hauteur de genou
  if (TALK_K[k]) ty -= 0.42 * d * Math.tan(fov * PI / 360); // visage dans le tiers haut : le bandeau couvre le bas
  return Object.assign(out, { k, tx, ty, tz, yaw: wrap(yaw), el, d, fov, roll });
}

// Position de la caméra d'une pose.
export function poseCam(P, out = {}) {
  const hz = Math.cos(P.el) * P.d;
  out.x = P.tx + Math.sin(P.yaw) * hz; out.y = P.ty + Math.sin(P.el) * P.d; out.z = P.tz + Math.cos(P.yaw) * hz;
  return out;
}

// Vue dégagée : ni décor solide (murs, troncs) ni relief entre la caméra et ~75 % du chemin vers le point visé (cases de 2 m).
export function clearLine(blocked, height, cx, cy, cz, tx, ty, tz, bodies, m, top) { // m : marge de chaque côté (m), pas serré, jusqu'aux pieds du sujet (scènes) ; top : hauteur au-delà de laquelle on passe par-dessus le décor
  if (bodies) for (const o of bodies) { // un passant planté devant l'objectif : { x, y, z, h, r }
    const dx = tx - cx, dz = tz - cz, l2 = dx * dx + dz * dz || 1, t = ((o.x - cx) * dx + (o.z - cz) * dz) / l2; if (t < -0.05 || t > 0.86) continue;
    if (Math.hypot(cx + dx * t - o.x, cz + dz * t - o.z) > (o.r || 0.45) + 0.12 * (1 - t)) continue;
    const y = cy + (ty - cy) * t; if (y > o.y - 0.2 && y < o.y + o.h * 1.15) return false;
  }
  const L = Math.hypot(tx - cx, tz - cz) || 1, n = m || top ? Math.ceil(L) : 8, end = m ? 1 - 1.6 / L : 0.75, px = (tz - cz) / L * (m || 0), pz = (cx - tx) / L * (m || 0);
  for (let i = 0; i / n <= end; i++) {
    const t = i / n, x = cx + (tx - cx) * t, y = cy + (ty - cy) * t, z = cz + (tz - cz) * t, g = height ? height(x, z) : 0;
    if (blocked && !(top && y > g + top) && (blocked(Math.round(x / 2), Math.round(z / 2)) || (m && (blocked(Math.round((x + px) / 2), Math.round((z + pz) / 2)) || blocked(Math.round((x - px) / 2), Math.round((z - pz) / 2)))))) return false;
    if (height && g + 0.2 > y) return false;
  }
  return true;
}

const _P = {}, _Q = {}, _C = {};
// Premier plan dégagé dans l'ordre donné (à partir de start), côté le plus proche du lacet de jeu ; repli : plongée.
// o = { bodies (passants, voir clearLine ; ignorés s'ils bouchent tous les angles), swing (rotation permise, rad), scene (large : rien de proche de l'axe,
// sinon tant pis), calm (pareil, sans concession, et d'où l'on part, from = { tx, ty, tz, yaw, el, d }, à l'arrivée on ne le perd pas derrière un toit) }.
const MARGIN = 0.9, ROOF = 6.5; // m
export function pickAngle(list, start, a, b, gameYaw, blocked, height, o) {
  const n = list.length, max = (o && o.swing) || CINE.MAX_SWING, B = o && o.bodies && o.bodies.length ? o.bodies : null, wide = !!(o && (o.scene || o.calm)), from = o && o.calm && o.from && (poseCam(o.from, _C), clearLine(blocked, height, _C.x, _C.y, _C.z, o.from.tx, o.from.ty, o.from.tz, null, 0, ROOF)) ? o.from : null; // déjà caché au départ : le trajet ne peut qu'arranger les choses
  for (const m of wide ? (o.calm ? [MARGIN, 0.35] : [MARGIN, 0]) : [0]) for (const bodies of B ? [B, null] : [null]) for (let j = 0; j < n; j++) {
    const k = list[(start + j) % n];
    const deal = k === 'etal' ? a : null; // on fait affaire : entre les deux il n'y a que le comptoir ; dégagé jusqu'au client suffit, et l'écran couvert permet de passer derrière lui
    shotPose(k, a, b, 1, 0, _P); shotPose(k, a, b, -1, 0, _Q);
    const first = Math.abs(wrap(_P.yaw - gameYaw)) <= Math.abs(wrap(_Q.yaw - gameYaw)) ? 1 : -1;
    for (const side of [first, -first]) {
      const P = shotPose(k, a, b, side, 0, _P);
      if (!deal && Math.abs(wrap(P.yaw - gameYaw)) > max) continue; // pas de demi-tour brutal autour du sujet
      let ok = true;
      for (const u of [0, 1]) { shotPose(k, a, b, side, u, _Q); poseCam(_Q, _C); if (!(deal ? clearLine(blocked, height, _C.x, _C.y, _C.z, a.x, a.y + a.h, a.z, bodies, 0, 0) : clearLine(blocked, height, _C.x, _C.y, _C.z, _Q.tx, _Q.ty, _Q.tz, bodies, m, wide ? ROOF : 0))) { ok = false; break; } }
      if (ok && from) for (const f of [0.4, 0.65, 0.85]) { // le trajet de la grue
        const g = (x, y) => x + (y - x) * f; _Q.tx = g(from.tx, P.tx); _Q.ty = g(from.ty, P.ty); _Q.tz = g(from.tz, P.tz); _Q.el = g(from.el, P.el); _Q.yaw = from.yaw + wrap(P.yaw - from.yaw) * f; _Q.d = Math.exp(g(Math.log(from.d), Math.log(P.d))); poseCam(_Q, _C);
        if (!clearLine(blocked, height, _C.x, _C.y, _C.z, _Q.tx, _Q.ty, _Q.tz, null, 0, ROOF)) { ok = false; break; } }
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
    if (e.cause === 'war' && e.idx !== me && e.by !== me) continue; // une mêlée n'est pas une suite de plans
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
