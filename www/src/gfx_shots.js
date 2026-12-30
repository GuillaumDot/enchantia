// www/src/gfx_shots.js — Réalisateur : plans de caméra courts à chaque attaque (anticipés par l'annonce de l'IA) et pendant les dialogues
// avec les PNJ (champ, plan à deux, gros plan qui alternent à chaque réplique). La caméra quitte la vue de jeu et y revient par des ressorts
// amortis en coordonnées sphériques (point visé, lacet, élévation, distance, focale) : un mouvement de grue continu, jamais de saut.
// La transition suit l'importance de ce qui arrive et sa perception (cine_shots.transOf) : un regard qui glisse pour une réplique, un
// mouvement sec pour un coup décisif ; hors champ, un temps pour s'en apercevoir puis on s'y tourne ; l'important s'attarde au retour.
// Fluide : la raideur glisse d'un plan à l'autre, un grand tour autour du sujet prend son temps, l'angle suivant reste du côté où l'on
// est déjà, la focale tressaille en un battement (montée puis retombée), sans saut. Mesures : tools/camfeel.mjs.
// Tenue à la main : l'image vit (cam_feel.handheld), l'horizon penche quand ça tourne mal, et le ralenti ne ralentit pas la caméra.
// Scènes (cine_scenes.js, jouées par gfx_scene.js) : arrivée dans un lieu, panorama, vainqueur, mort du héros, caméra contemplative.
// Rien d'ajouté au rendu : la brume existante sert de profondeur de champ, la lucarne du feuillage suit le sujet, bandes cinéma en CSS.
// Réglage s.settings.cine : 0 aucun, 1 sobre (dialogues et coups décisifs), 2 complet (défaut). Un toucher ou le joystick rend la main.
import { getNpc } from './state.js'; import { roomAt } from './interiors.js';
import { GLOBAL_UNIFORMS } from './gfx_materials.js';
import { CINE, FIGHT_SHOTS, shotPose, poseCam, pickAngle, standH, fightCue, transOf, seenOf } from './cine_shots.js';
import { beatOf } from './cine_beats.js'; // temps forts en plusieurs plans : entrée en combat (zoom puis dézoom), répliques et réactions
import { groundSmooth } from './loco.js'; // hauteur d'une case, exacte même hors de la fenêtre du relief
import { KEYS, wrap, ease, smoother, spring, swingOf, poseOf } from './cine_move.js';
import { handheld } from './cam_feel.js';
import { feedFeel } from './gfx_cam_feel.js'; // foudre, éboulement, chute : la caméra encaisse
import { lastFoe } from './cine_scenes.js';
import { sceneDom, sceneClasses, feedScene, stepScene } from './gfx_scene.js';
import { watchTalk } from './gfx_talk_shots.js';

const N = {}, P = {}, C = {}, T = {}, H = {}, Q = {}; // H : la main (cam_feel) ; Q : la case du héros
const PUNCH_S = 0.08, SOFT_MAX = 2.2, K_W = 6, FADE_S = 0.35, CUT = 60; // battement de focale (s) ; départ au plus 2,2 fois plus vif ; raideurs qui glissent ; fondu de sortie (s) ; vue de jeu partie si loin (m) : on coupe
const HAND = { fight: 0.6, talk: 0.45, scene: 0.4, focus: 0.3 }; // main humaine par genre de plan (cam_feel.handheld)
const READ = /^(read|board|pick)$/, IMPACT = ['impact', ...FIGHT_SHOTS], FAR = 5, WALK = { walk: 1 }; // m : au-delà, c'est un tir ou un jet

export const cineMode = (s) => (s && s.settings && s.settings.cine !== undefined ? s.settings.cine | 0 : 2);

function hAt(ctx, wx, wz) { // même échantillonnage que gfx_cam_follow (fenêtre 64x64 cases de 2 m)
  const h = ctx.hmap; if (!h) return 0;
  const v = groundSmooth.cell(h, Math.round(wx / 2), Math.round(wz / 2));
  return v === v ? v : 0;
}

function initShots(app) {
  const ctx = app.ctx, z = () => poseOf(CINE.FOV);
  const S = ctx.cine = { app, ctx, on: false, live: false, mode: '', kind: '', a: -1, b: -1, side: 1, t: 0, life: 0, wait: false, punchAt: -1, pk: 0, ord: 0, tord: 0, sc: null, kill: null, win: null, calmN: 0,
    txt: '', hush: false, q: [], beat: '', tp: ctx.time || 0, pt: 99, key: -2, sw: 1, kw: 0, ks: 0, fd: 0, A: { x: 0, y: 0, z: 0, h: 1.6 }, B: { x: 0, y: 0, z: 0, h: 1.6 }, X: z(), V: poseOf(), Y: z(), VY: poseOf(), G: z(), L: z(), body: null, shots: 0, tr: transOf(1, 1) };
  S.begin = (m, a, b) => begin(S, m, a, b); S.choose = (l, k, not) => choose(S, l, k, not); S.feel = (...a) => feel(S, ...a); S.play = (q) => play(S, q); // pour les scènes et les dialogues
  S.X.hk = S.V.hk = 0; ctx.cam.cine = stepShots; sceneDom(S);
  return S;
}

function readBeing(S, idx, out, snap, dt) {
  const s = S.app.state; if (idx < 0 || idx >= s.npcCount) return false; const h = getNpc(s, s.playerIdx, Q), q = getNpc(s, idx, N); if (roomAt.apart(h.gridX, h.gridY, q.gridX, q.gridY)) return false; // à l'étage ou à la cave, on ne filme pas la rue
  const m = S.ctx.entityMeshes && S.ctx.entityMeshes.get(getNpc(s, idx, N).entityId); if (!m || !(m.visible || m.userData.keepVisible)) return false;
  const u = m.userData, k = snap ? 1 : ease(7, dt);
  out.x += (m.position.x - out.x) * k; out.y += (m.position.y - out.y) * k; out.z += (m.position.z - out.z) * k;
  out.h = standH({ beast: u.beast, kind: u.kind, age: u.age, sy: m.scale.y }); if (snap || !S.sc) out.ry = m.rotation.y; // une scène garde l'angle de départ : il peut se tourner, la caméra ne tourne pas avec lui
  return true;
}

const BODIES = [];
function bodies(S) { // les passants qui pourraient se planter devant l'objectif (cine_shots.clearLine) : ni l'acteur ni le sujet
  BODIES.length = 0; const M = S.ctx.entityMeshes; if (!M || !M.values) return BODIES;
  for (const m of M.values()) {
    if (!m.visible || !m.position || BODIES.length > 23) continue; const p = m.position; if (Math.hypot(p.x - S.B.x, p.z - S.B.z) > 14) continue;
    if (Math.hypot(p.x - S.A.x, p.z - S.A.z) < 0.5 || Math.hypot(p.x - S.B.x, p.z - S.B.z) < 0.5) continue;
    BODIES.push({ x: p.x, y: p.y, z: p.z, h: 1.75 * (m.scale ? m.scale.y : 1), r: 0.45 });
  }
  return BODIES;
}

function choose(S, list, start, not) { // not : cadrage à ne pas reprendre tout de suite (la réplique suivante change de plan)
  const s = S.app.state, bl = s.blocked ? (x, y) => s.blocked(x, y) : null, ctx = S.ctx, fresh = not && list.length > 1 ? list.filter((k) => k !== not) : list;
  const inside = ctx.cam.interior > 0, l = inside && S.mode === 'fight' ? ['plongee'] : fresh; // intérieur : murs coupés, seule la grue haute est sûre
  const r = pickAngle(l, start, S.A, S.B, S.live ? S.X.yaw : S.G.yaw, bl, (x, z) => hAt(ctx, x, z), { bodies: bodies(S), swing: S.sc && S.sc.swing, scene: S.sc && !S.sc.dead, calm: S.sc && S.sc.calm, from: S.sc && S.sc.calm ? { ...(S.live ? S.X : S.G), d: Math.exp(S.live ? S.X.ld : S.G.ld) } : null }); // en plan : l'angle suivant reste du côté où l'on est (180° d'un plan à l'autre)
  S.kind = r.k; S.side = r.side; S.t = 0; S.shots++;
  return r;
}

function feel(S, imp, x, z, heard) { // importance et perception du plan qui part : profil de transition, bandes cinéma
  const c = S.ctx.camera, seen = x === undefined || !S.gOk ? 1 : seenOf(S.G, x, z, c && c.aspect) * (heard ? 0.5 : 1); // vue de jeu pas encore lue : on suppose vu
  transOf(imp, seen, S.tr); S.t = 0;
  if (S.body && S.body.style) { S.body.style.setProperty('--cb', S.tr.bar.toFixed(2)); S.body.style.setProperty('--ct', S.tr.bt.toFixed(2) + 's'); }
}

function begin(S, mode, a, b, sc = null) { // prend les deux êtres à l'écran ; faux si l'un manque ou s'ils sont trop loin l'un de l'autre ; sc : plan d'une scène (sc.at = lieu regardé)
  if (!readBeing(S, b, S.B, true)) return false;
  const A = S.A, B = S.B; B.y0 = S.G.yaw;
  if (sc && sc.at) { A.x = sc.at.x; A.z = sc.at.z; A.y = hAt(S.ctx, A.x, A.z); A.h = 1.6; }
  else if (!readBeing(S, a, A, true)) { if (mode !== 'impact' && !sc) return false; A.x = B.x + Math.sin(S.G.yaw) * 2; A.z = B.z + Math.cos(S.G.yaw) * 2; A.y = B.y; A.h = B.h; }
  if (!sc && Math.hypot(A.x - B.x, A.z - B.z) > (mode === 'talk' ? 30 : 24)) return false;
  S.mode = mode; S.sc = sc; S.a = a; S.b = b; S.on = true; S.wait = false; S.punchAt = -1; S.x0 = 0; S.beat = ''; S.hold = 0;
  return true;
}

function nextBeat(S) { // plan suivant de la file (cine_beats, cine_scenes : ceux-là ont leur raideur w) : la grue glisse d'un plan à l'autre ; faux s'il n'y en a plus
  while (S.q.length) {
    const p = S.q.shift(), sc = p.w > 0 ? p : null; if (!begin(S, sc ? 'scene' : 'fight', p.a, p.b, sc)) continue;
    if (choose(S, [p.k, ...(p.alt || [])], 0).fallback && sc && !sc.dead) { S.on = false; S.sc = null; continue; } // une scène mal cadrée ne se joue pas
    S.beat = p.k; S.hold = p.hold | 0; feel(S, p.imp, sc ? undefined : S.B.x, S.B.z); S.life = p.life; S.punchAt = p.punch;
    if (sc) Object.assign(S.tr, { w: p.w, soft: p.w * 1.5, back: 2.6, bsoft: 4.2, bt: 1.1 }); // une scène prend son temps, à l'aller comme au retour
    return true;
  }
  return false;
}
function play(S, q) { const s = S.app.state; if (!s || !q || !q.length || !free(S, s, 0, q[0])) return false; S.q = q; return nextBeat(S); }

// Lot d'événements (fx_router) : annonce d'attaque, coup, coup décisif -> plan ; fin de combat sans coup décisif -> retour au jeu.
export function feedShots(app, ev) {
  const ctx = app && app.ctx, s = app && app.state; if (!ctx || !ctx.camera || !ctx.cam || !s) return null;
  const S = ctx.cine || initShots(app); if (!ev || !ev.length) return null;
  feedFeel(app, ev); if (feedScene(S, s, ev, cineMode(s))) return S.kind; // mort du héros, panorama : la scène prend l'image ; la victoire attend son tour (S.win)
  if (!free(S, s)) { S.win = null; for (const e of ev) if (e.t === 'cine_focus' && e.read) focusOn(app, e.idx >= 0 ? e.idx : { x: e.x, y: e.y }, e.k, e.sec, e); return S.on ? S.kind : null; } // réglage Aucun : seule la lecture zoome
  for (const e of ev) { // demandé par le cœur pur : focus explicite, nouvelle entendue « importante » (fil dialogues, lvl 2)
    if (e.t === 'cine_focus') focusOn(app, e.idx >= 0 ? e.idx : { x: e.x, y: e.y }, e.k, e.sec, e); else if (e.t === 'heard' && e.lvl >= 2 && e.by >= 0) focusOn(app, e.by, e.lvl, 1.6, { heard: 1 }); }
  const cue = fightCue(ev, cineMode(s), s.playerIdx);
  if (!cue) {
    if (S.on && S.mode === 'fight' && ev.some((e) => e.t === 'combat_end')) { S.life = Math.min(S.life, S.t + 0.6); S.q.length = 0; }
    if (S.win) { const w = S.win; S.win = null; if (S.on && S.mode === 'fight') S.q = w; else play(S, w); return S.on ? S.kind : null; } // debout, seul : après le dernier coup
    const q = !(S.on && S.mode === 'fight' && (!S.beat || S.hold > 1)) && beatOf(ev, s, cineMode(s)); // un plan d'action en cours n'est pas coupé par une parole
    if (q) { S.q = q; nextBeat(S); }
    return S.on ? S.kind : null;
  }
  if (s.combat && s.combat.sfm && (S.on && S.hold > 1 ? cue.imp < 2.6 : cue.kind !== 'impact')) return S.on ? S.kind : null; // Le Souffle : un seul plan par échange (sf_stage.js), sauf le coup qui achève
  if (S.on && S.hold && cue.kind === 'intent') return S.kind; // l'ouverture du combat va au bout de son dézoom, sauf si un coup tombe
  S.q.length = 0; // l'action passe avant les temps forts parlés
  const same = S.on && S.mode === 'fight' && !S.beat && S.a === cue.a && S.b === cue.b, me = s.playerIdx;
  if (cue.kind === 'intent') { if (!same && begin(S, 'fight', cue.a, cue.b)) { choose(S, FIGHT_SHOTS, S.ord++); feel(S, cue.imp, S.A.x, S.A.z); S.life = CINE.WAIT; S.wait = true; } } // qui attaque : vu ou pris à revers
  else if (same && cue.kind === 'hit') { S.life = S.t + CINE.HOLD; S.punchAt = S.t + 0.06; S.wait = false; if (S.tr.imp < cue.imp) transOf(cue.imp, S.tr.seen, S.tr); } // le coup annoncé tombe : on reste, la focale tressaille
  else if (cue.kind === 'impact' && (same || begin(S, 'impact', cue.a, cue.b))) {
    const end = cue.imp >= 2.6 && lastFoe(s, cue.b); S.mode = 'fight'; choose(S, end ? ['orbite', ...IMPACT] : IMPACT, 0); feel(S, cue.imp, S.B.x, S.B.z); S.life = CINE.HOLD + (end ? 1.3 : 0.55); S.punchAt = 0.12; S.wait = false; // le dernier ennemi : la caméra tourne autour de lui
    if (end) app.slow = Math.max(app.slow || 0, 0.8);
  }
  else if (!same && begin(S, 'fight', cue.a, cue.b)) { const far = Math.hypot(S.A.x - S.B.x, S.A.z - S.B.z) > FAR; choose(S, far ? ['tir', ...FIGHT_SHOTS] : FIGHT_SHOTS, far ? 0 : S.ord++); feel(S, cue.imp, cue.a === me ? undefined : S.A.x, S.A.z); S.life = CINE.SOLO + (far ? 0.25 : 0); S.punchAt = far ? 0.7 : 0.3; } // son propre coup : le héros le voit toujours ; de loin, on suit le trait
  if (S.win) { if (S.on) S.q = S.win; S.win = null; }
  return S.on ? S.kind : null;
}

// Petit plan de focus, léger (autres modules) : idx = l'être à regarder ; k 1 = simple bulle (rien), 2 = un peu important, 3 = important.
// Jamais en combat, ni par-dessus un plan de combat ou de dialogue ; réglage Aucun respecté. Renvoie vrai si le plan part.
// who = index d'un être, ou { x, y } case d'un objet ; opt.read = plongée sur l'écrit tenu par who (être) ou sur le panneau lu par le héros
// ({ x, y }, opt.h = hauteur des planches) ; opt.hold = tenu jusqu'au focusOn(app, who, 1).
export function focusOn(app, who, k = 2, sec = 1.7, opt = {}) {
  const ctx = app && app.ctx, s = app && app.state; if (!ctx || !ctx.cam || !s) return false;
  const S = ctx.cine || initShots(app), idx = typeof who === 'number' ? who : -1;
  if (!(k >= 2)) { if (S.on && S.mode === 'focus' && (idx < 0 || S.b === idx || S.b < 0)) S.on = false; return false; } // k 1 : simple bulle, ou fin du focus tenu
  if (s.combat || !free(S, s, opt.read || opt.pick) || (S.on && S.mode !== 'focus' && !(S.mode === 'scene' && (opt.read || opt.pick)))) return false; // un écrit ou une serrure passe avant une arrivée
  if (idx >= 0) { if (!readBeing(S, idx, S.B, true)) return false; }
  else if (who && who.x >= 0) { const B = S.B; B.x = who.x * 2; B.z = who.y * 2; B.y = hAt(ctx, B.x, B.z); B.h = opt.h || 0.7; B.up = +opt.up || 0; } else return false;
  const kind = opt.pick ? 'pick' : opt.read ? (idx >= 0 ? 'read' : 'board') : 'focus', a = kind === 'pick' ? opt.by ?? s.playerIdx : kind === 'board' ? s.playerIdx : -1; // lire un panneau : le héros devant la chose lue ; crocheter (pick_fx.js) : opt.by devant la serrure
  if (a >= 0 && !readBeing(S, a, S.A, true)) return false;
  S.q.length = 0; Object.assign(S, { mode: 'focus', sc: null, kind, a, b: idx, on: true, t: 0, life: opt.hold ? 120 : Math.max(0.8, sec || 1.7), w: k >= 3 ? 1 : 0, x0: Math.max(-0.8, Math.min(0.8, +opt.x0 || 0)), up: idx >= 0 ? +opt.up || 0 : 0, punchAt: -1, side: S.shots++ & 1 ? 1 : -1 });
  if (kind === 'pick') { shotPose(kind, S.A, S.B, 1, 0, P); shotPose(kind, S.A, S.B, -1, 0, T); S.side = Math.abs(wrap(P.yaw - S.G.yaw)) <= Math.abs(wrap(T.yaw - S.G.yaw)) ? 1 : -1; } // l'épaule du côté de la vue de jeu
  if (opt.read || opt.pick) feel(S, 2); else feel(S, k >= 3 ? 2.2 : 1.4, S.B.x, S.B.z, opt.heard); // l'écrit qu'on ouvre se voit toujours ; une nouvelle entendue de dos : on tend l'oreille, puis on se tourne
  return true;
}

const joyOn = (app) => { const j = app.joy; return !!(j && (j.touch >= 0 || (j.keys && j.keys.size))); };
function free(S, s, read, sc) { // la main reste au joueur : réglage (sauf lecture : le zoom sur l'écrit reste), création, mort, photo, joystick (sauf arrivée et panorama, qui se regardent en marchant)
  const app = S.app; return (cineMode(s) > 0 || read) && !app.creating && (!app.dead || (sc && sc.dead)) && !(app.hud && app.hud.photo) && ((sc && sc.walk) || !joyOn(app));
}

// Par image, depuis updateCamera.place (gfx_camera) après la pose de jeu : (yaw, el, d) = vue de jeu autour de ctx.focus.
export function stepShots(ctx, gyaw, gel, gd) {
  const S = ctx.cine, s = S && S.app.state; if (!s) return false;
  const dt = Math.min(0.1, Math.max(0, (ctx.time || 0) - S.tp) / (S.app.tk || 1)), G = S.G, X = S.X, V = S.V, L = S.L; S.tp = ctx.time || 0; for (const k of KEYS) L[k] = G[k];
  G.tx = ctx.focus.x; G.ty = ctx.focus.y; G.tz = ctx.focus.z; G.yaw = gyaw; G.el = gel; G.ld = Math.log(Math.max(1, gd)); G.fov = CINE.FOV + (ctx.cam.fl ? ctx.cam.fl.fov : 0); G.roll = 0; S.gOk = true; // app.tk : ralenti (main.js), la caméra garde son temps à elle
  const sc = S.on ? S.sc : null, ok = free(S, s);
  if (ok) watchTalk(S, s, dt); else if (S.on && !free(S, s, READ.test(S.kind), sc)) { S.on = false; S.hush = S.mode === 'talk'; }
  if (sc && !sc.dead && s.combat && S.sc === sc) S.on = false; // on l'attaque : fini de flâner
  const heir = !!(sc && sc.dead && S.t > 2 && !S.app.dead); if (heir) S.on = false; // l'héritier a pris la suite, écran au noir : on coupe
  if (S.on) { S.t += dt; if (S.mode !== 'talk' && S.t > S.life && !(S.sc && (S.sc.calm || (S.sc.dead && S.app.dead))) && !nextBeat(S)) S.on = false; }
  if (ok || free(S, s, 0, WALK)) stepScene(S, s, cineMode(s), ok); // on arrive quelque part (même au joystick), ou le téléphone est posé
  if (S.on && S.a >= 0 && !readBeing(S, S.a, S.A, false, dt) && S.mode !== 'fight' && S.mode !== 'scene') S.on = false; // l'attaquant peut sortir du champ, pas l'interlocuteur
  if (S.on && S.b >= 0 && !readBeing(S, S.b, S.B, false, dt)) S.on = false;
  sceneClasses(S, dt); if (!S.on) S.q.length = 0; // la main est rendue : les plans en attente s'oublient
  if (!S.on && (!S.live || heir || Math.hypot(S.X.tx - G.tx, S.X.tz - G.tz) > CUT)) return S.live ? release(S) : false; // héros ailleurs (voyage) : pas de survol du pays
  const Y = S.Y, VY = S.VY, tr = S.tr;
  if (!S.live) { S.live = true; const still = !(dt > 0) || Math.hypot(G.tx - L.tx, G.tz - L.tz) > 2; for (const k of KEYS) { X[k] = Y[k] = still ? G[k] : L[k]; V[k] = VY[k] = still ? 0 : (k === 'yaw' ? wrap(G[k] - L[k]) : G[k] - L[k]) / dt; } } // le plan part de l'image d'avant, avec l'élan de la vue de jeu
  if (S.on && S.kind === 'focus') { const u = Math.min(1, S.t / S.life), k = 0.55 + 0.15 * S.w; // regard léger : même côté, on s'approche du sujet sans tourner autour
    T.tx = G.tx + (S.B.x - G.tx) * k; T.tz = G.tz + (S.B.z - G.tz) * k; T.ty = G.ty + (S.B.y + S.B.h * 0.75 - G.ty) * k; T.yaw = G.yaw + 0.06 * u * S.side; T.el = Math.max(0.36, G.el - 0.1 * S.w); T.ld = G.ld + Math.log(0.62 - 0.1 * S.w); T.fov = CINE.FOV - 2 * S.w; T.roll = 0; T.ty -= S.up * Math.exp(T.ld) * Math.tan(T.fov * Math.PI / 360); } // S.up : le sujet remonte de cette part de l'écran (feuille de réponses en bas : pick_fx.js)
  else if (S.on) { const u = S.mode === 'talk' ? S.t / CINE.TALK_U : READ.test(S.kind) ? S.t / 6 : S.t / Math.max(1.1, S.life); shotPose(S.kind, S.A, S.B, S.side, u > 1 ? 1 : u, P); T.tx = P.tx; T.ty = P.ty; T.tz = P.tz; T.yaw = P.yaw; T.el = P.el; T.ld = Math.log(P.d); T.fov = P.fov; T.roll = P.roll;
    if (S.sc && S.sc.walk) { const y = wrap(T.yaw - G.yaw), m = joyOn(S.app) ? 0.3 : CINE.MAX_SWING; if (Math.abs(y) > m) T.yaw = G.yaw + (y > 0 ? m : -m); } } // il marche : le joystick garde son sens
  if (S.on && S.x0) { const off = -S.x0 * Math.exp(T.ld) * Math.tan(T.fov * Math.PI / 360) * (ctx.camera.aspect || 1); T.tx += Math.cos(T.yaw) * off; T.tz -= Math.sin(T.yaw) * off; } // sujet placé à x0 (NDC) : la page de lecture occupe l'autre côté
  const tg = S.on ? T : G, key = S.on ? S.shots : -1, hold = S.on && S.t < tr.lag, mixG = (k, f) => X[k] + (k === 'yaw' ? wrap(G[k] - X[k]) : G[k] - X[k]) * f; // hors champ : la visée attend qu'on l'ait perçu
  if (S.on && S.fd > 0) { const f = smoother(S.fd); for (const k of KEYS) X[k] = mixG(k, f); S.fd = 0; } // un plan repart pendant le fondu de sortie : de là où l'on est
  const turn = key !== S.key; if (turn) { S.key = key; S.sw = swingOf(X, tg); } // nouveau plan, ou retour au jeu : un grand tour autour du sujet prend son temps
  const tw = (S.on ? tr.w : tr.back) * S.sw, ts = Math.min((S.on ? tr.soft : tr.bsoft) * S.sw, tw * SOFT_MAX), kk = 1 - Math.exp(-K_W * dt);
  if (S.kw > 0) { if (turn && S.ks > ts) S.ks = ts; S.kw += (tw - S.kw) * kk; S.ks += (ts - S.ks) * kk; } else { S.kw = tw; S.ks = ts; } // la raideur glisse : pas de saut d'accélération entre deux plans ; un plan calme part calmement, même après un coup
  const w = S.kw, ws = S.ks;
  let far = 0; const gm = 1 / Math.max(2, Math.exp(G.ld));
  for (const k of KEYS) { // deux ressorts critiques exacts en cascade (visée Y vers la cible, caméra X vers Y) : départ en douceur, arrivée sans rebond
    if (!hold) spring(Y, VY, k, tg[k], ws, dt);
    const c = spring(X, V, k, Y[k], w, dt), g = k === 'yaw' ? wrap(Y[k] - tg[k]) : Y[k] - tg[k];
    const m = k === 'tx' || k === 'ty' || k === 'tz' ? gm : k === 'fov' ? 0.0175 : 1; // écart vu de la caméra (rad) : un pas du point visé pèse 1/distance
    far = Math.max(far, (Math.abs(c) + Math.abs(g)) * m, (Math.abs(V[k]) + Math.abs(VY[k])) * 0.03 * m);
  }
  if (!S.on && (far < 3e-3 || S.fd > 0)) S.fd += dt / FADE_S; // presque revenu (2 px) : fondu C2 vers la vue de jeu exacte, puis on rend la main sans saut
  if (S.fd >= 1) return release(S);
  const f = S.fd > 0 ? smoother(S.fd) : 0;
  if (S.punchAt >= 0 && S.t >= S.punchAt) { S.punchAt = -1; S.pt = 0; }
  S.pt += dt; const pu = S.pt / PUNCH_S; S.pk = pu < 8 ? pu * pu * Math.exp(2 - 2 * pu) : 0; // la focale tressaille : montée en 80 ms, retombée, sans saut
  spring(X, V, 'hk', S.on && s.settings.shake !== false && !READ.test(S.kind) ? (HAND[S.mode] || 0) * (0.8 + 0.2 * tr.imp) : 0, 3, dt); // main humaine : plus nerveuse quand ça compte, trépied pour lire
  P.tx = mixG('tx', f); P.ty = mixG('ty', f); P.tz = mixG('tz', f); P.yaw = mixG('yaw', f); P.el = mixG('el', f); P.d = Math.exp(mixG('ld', f)); poseCam(P, C);
  const floor = hAt(ctx, C.x, C.z) + 0.35; if (C.y < floor) C.y = floor; // jamais sous le relief
  const c = ctx.camera, fov = mixG('fov', f) * (1 - 0.07 * S.pk);
  c.position.set(C.x, C.y, C.z); c.lookAt(P.tx, P.ty, P.tz); handheld(S.ht = (S.ht || 0) + dt, X.hk * (1 - f), H);
  if (H.yaw || H.el) { c.rotateY(H.yaw); c.rotateX(H.el); } const roll = mixG('roll', f) + H.roll; if (roll) c.rotateZ(roll);
  if (Math.abs(c.fov - fov) > 1e-3) { c.fov = fov; c.updateProjectionMatrix(); }
  GLOBAL_UNIFORMS.uFocus.value.set(P.tx, P.ty - 1, P.tz); ctx.xrayCount = 0; // lucarne du feuillage et des murs ouverte sur le sujet ; de près, pas de silhouettes X-Ray (passes en moins)
  ctx.camDist = Math.min(gd, Math.max(CINE.FOG_MIN, (P.d + 4) / 0.85)); // brume (gfx_lighting) : sujet net, fond qui s'efface
  return true;
}

function release(S) {
  const c = S.ctx.camera; S.live = false; S.mode = S.on ? S.mode : ''; S.pk = 0; S.pt = 99; S.kw = 0; S.fd = 0; S.X.hk = S.V.hk = 0; if (!S.on) S.sc = null;
  if (c.fov !== S.G.fov) { c.fov = S.G.fov; c.updateProjectionMatrix(); }
  return false;
}
stepShots.state = (ctx) => ctx.cine || null; // pour les tests et le diagnostic
