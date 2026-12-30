#!/usr/bin/env node
// tools/camfeel.mjs — Fluidité de la caméra, sous Node (sans navigateur) : la vraie caméra du jeu (gfx_camera, gfx_cam_follow, gfx_shots)
// sur un sol plat, êtres posés, 60 images/s, rejoue des scénarios (combat, plans, dialogue, zoom) et mesure ce que l'œil ressent :
// accélération et à-coup (dérivée de l'accélération) de la position de la caméra, de son regard et de la focale. Un à-coup élevé = un
// démarrage sec, un arrêt net ou un saut de focale ; une grue fluide garde des à-coups bas.
//   node tools/camfeel.mjs                       tous les scénarios
//   node tools/camfeel.mjs --base /tmp/base      avant (arbre de main : git worktree add /tmp/base origin/main) / après, côte à côte
// --plot rendu.png : vitesse de la caméra (m/s) au fil de chaque scénario, avant/après (Chromium, DPR 2) : un à-coup = une marche verticale.
// Options : --only 'cadrage|coups', --root <arbre> (au lieu de ce dépôt), --trace <scénario> (une ligne toutes les 0,1 s ; avec --at t :
// accélération et à-coup image par image autour de t).
// Scénarios : cadrage (combat sans plans : entrée, tours, attaques ennemies, sortie), entree (zoom puis dézoom d'entrée en combat),
// coups (annonce, coup, riposte sous un autre angle, coup décisif, mort, fin), parole (intimider puis la riposte), dialogue (répliques,
// fermeture), focus (nouvelle importante, regard sur un objet), zoom (paliers de zoom, entrée dans une maison puis sortie) ; scènes :
// arrivee (dans un lieu, puis il se met à marcher), panorama, victoire (dernier ennemi, vainqueur), mort, calme (téléphone posé, puis touché),
// souffle (lire, tout part, quatre souffles, la fin : sf_stage.js) ;
// contrechamp (longue tirade, question, attente). Un arbre d'avant ces scènes (--base) les saute.
import { pathToFileURL } from 'url';
import { srcDir, ROOT } from './lib/repo.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const only = new RegExp(opt('--only', '.')), trace = opt('--trace', ''), FPS = 60, DT = 1 / FPS;
globalThis.ENCHANTIA_SEED = 7;

async function load(root) {
  const src = srcDir(root), imp = (m) => import(pathToFileURL(src + '/' + m + '.js').href);
  const [THREE, S, D, CAM, GS] = await Promise.all([import(pathToFileURL(src + '/../vendor/three.module.min.js').href), imp('state'), imp('data_world'), imp('gfx_camera'), imp('gfx_shots')]), SC = await imp('cine_scenes').catch(() => null), SG = await imp('sf_stage').catch(() => null);
  return { THREE, S, FL: D.MATH_CAPS.FLAGS, CAM, GS, SC, SG };
}

// Un monde minimal : héros au centre, trois adversaires à 6-10 m, un allié ; caméra au repos depuis 2 s avant la mesure.
function world(L, cine) {
  const { THREE, S, FL, CAM, GS } = L, s = S.createWorldState(5); s.blocked = () => false; s.settings.cine = cine;
  const sp = (gx, gy, f) => S.dispatchIntent(s, { type: 'spawn', npc: { gridX: gx, gridY: gy, hp: 60, maxHp: 60, ...f } });
  const me = sp(20, 20, { bitFlags: FL.PLAYER }), foes = [[23, 20], [17, 24], [22, 25]].map(([x, y]) => sp(x, y, { bitFlags: FL.HOSTILE, faction: 3 })), pal = sp(19, 21, {});
  s.playerIdx = me;
  const ctx = { canvas: { addEventListener() {}, clientHeight: 390, clientWidth: 844 }, camera: new THREE.PerspectiveCamera(30, 844 / 390, 0.5, 260), focus: new THREE.Vector3(), time: 0, hmap: new Float32Array(4096), rot: 0, entityMeshes: new Map() };
  for (const i of [me, pal, ...foes]) { const n = S.getNpc(s, i, {}), m = new THREE.Object3D(); m.position.set(n.gridX * 2, 0, n.gridY * 2); m.userData = { age: 4 }; m.visible = true; ctx.entityMeshes.set(n.entityId, m); }
  CAM.createCameraRig(ctx); const app = { ctx, state: s, shake: 0 }; GS.feedShots(app, []);
  const p = S.getNpc(s, me, {}), at = (i) => ctx.entityMeshes.get(S.getNpc(s, i, {}).entityId).position;
  const fight = (turn = 0) => { s.combat = { n: 5, slots: Int32Array.from([me, foes[0], foes[1], foes[2], pal]), turn }; };
  let interior = 0;
  const frame = () => { ctx.time += DT; if (app.dlg && app.dlg.src && app.dlg.shown < app.dlg.full.length) app.dlg.shown += 28 * DT; if (L.SG) L.SG.stepStage(app, DT); CAM.updateCamera.frame(ctx, s, p); CAM.updateCamera(ctx, p.gridX * 2, p.gridY * 2, DT, 0); CAM.trackTransitions(ctx, 1, interior); CAM.updateCamera.place(ctx, ctx.rotA); };
  return { ...L, s, ctx, app, me, foes, pal, at, fight, frame, feed: (ev) => GS.feedShots(app, ev), clear: () => { for (const f of foes) S.setNpc(s, f, { hp: 0, bitFlags: 0 }); }, inside: (v) => { interior = v; } };
}

// [cine, durée (s), { t: action }] ; chaque action reçoit le monde W.
const SCN = {
  cadrage: [0, 11, { 1: (W) => { W.fight(0); W.feed([{ t: 'combat_start', n: 5 }]); }, 2.5: (W) => { W.s.combat.turn = 1; W.CAM.recenterOn(W.ctx, W.at(W.foes[0]).x, W.at(W.foes[0]).z); },
    4: (W) => { W.s.combat.turn = 2; W.CAM.recenterOn(W.ctx, W.at(W.foes[1]).x, W.at(W.foes[1]).z); }, 5.5: (W) => { W.s.combat.turn = 0; }, 7: (W) => { W.feed([{ t: 'combat_end' }]); W.s.combat = null; } }],
  entree: [2, 8, { 1: (W) => { W.fight(0); W.feed([{ t: 'combat_start', n: 5 }]); } }],
  coups: [2, 15, { 0: (W) => W.fight(1), 3: (W) => W.feed([{ t: 'intent_ai', a: W.foes[0], d: W.me, kind: 'attack' }]), 3.6: (W) => W.feed([{ t: 'hit', a: W.foes[0], d: W.me, dmg: 4 }]),
    5.5: (W) => W.feed([{ t: 'hit', a: W.me, d: W.foes[0], dmg: 5 }]), 7.5: (W) => W.feed([{ t: 'hit', a: W.foes[1], d: W.me, dmg: 9, crit: true }]),
    9.5: (W) => W.feed([{ t: 'hit', a: W.me, d: W.foes[0], dmg: 30 }, { t: 'death', idx: W.foes[0], by: W.me }]), 11: (W) => { W.feed([{ t: 'combat_end' }]); W.s.combat = null; } }],
  parole: [2, 10, { 0: (W) => W.fight(0), 3: (W) => W.feed([{ t: 'talk', k: 'bluff', a: W.me, d: W.foes[0], ok: false, line: 'Recule, ou je t\'ouvre en deux !', tick: 3 }]) }],
  dialogue: [2, 12, { 1: (W) => { W.app.talkIdx = W.pal; W.app.dlg = { src: {}, full: 'Bien le bonjour, voyageur.' }; }, 3.5: (W) => { W.app.dlg.full = 'Le loup rôde au nord, prends garde.'; },
    6: (W) => { W.app.dlg.full = 'Va-t\'en !'; }, 8.5: (W) => { W.app.talkIdx = -1; W.app.dlg.src = null; } }],
  focus: [2, 9, { 1: (W) => W.feed([{ t: 'cine_focus', idx: W.foes[1], k: 3 }]), 5: (W) => W.GS.focusOn(W.app, { x: 24, y: 17 }, 2) }],
  zoom: [2, 12, { 1: (W) => W.CAM.setZoomTier(W.ctx, 2), 3: (W) => W.CAM.setZoomTier(W.ctx, 0), 5: (W) => W.CAM.setZoomTier(W.ctx, 1), 7: (W) => W.inside(1), 9.5: (W) => W.inside(0) }],
  arrivee: [2, 11, { 1: (W) => W.ctx.cine.play(W.SC.arrivalPlan(W.s, { x: 20, y: 2, name: 'Brumeval' }).q), 3: (W) => { W.app.joy = { touch: 1 }; } }, 1],
  panorama: [2, 12, { 1: (W) => W.feed([{ t: 'mark', k: 1, x: 20, y: 20, n: 1 }]) }, 1],
  victoire: [2, 9, { 0: (W) => { W.fight(0); for (const f of W.foes.slice(1)) W.S.setNpc(W.s, f, { hp: 0 }); }, 1: (W) => W.feed([{ t: 'hit', a: W.me, d: W.foes[0], dmg: 30 }, { t: 'death', idx: W.foes[0], by: W.me }]), 1.4: (W) => { W.s.combat = null; W.feed([{ t: 'combat_end', rounds: 3 }]); } }, 1],
  mort: [2, 14, { 0: (W) => W.fight(1), 3: (W) => { W.app.dead = true; W.feed([{ t: 'hit', a: W.foes[0], d: W.me, dmg: 30 }, { t: 'death', idx: W.me, by: W.foes[0] }]); } }, 1],
  calme: [2, 40, { 1: (W) => { W.clear(); W.s.idleIn = 30; }, 36: (W) => { W.s.idleIn = 0; } }, 1],
  contrechamp: [2, 26, { 1: (W) => { W.app.talkIdx = W.pal; W.app.dlg = { src: {}, full: 'Bien le bonjour, voyageur.', shown: 0 }; }, 4: (W) => { W.app.dlg.full = 'La route du nord est coupée depuis trois jours. '.repeat(5); W.app.dlg.shown = 0; },
    16: (W) => { W.app.dlg.full = 'Tu pars seul ?'; W.app.dlg.shown = 0; }, 24: (W) => { W.app.talkIdx = -1; W.app.dlg.src = null; } }, 1]
};

// Le Souffle : on lit (la caméra tourne derrière l'épaule), tout part (un plan sur l'échange), quatre souffles de suite, puis la fin.
if (!argv.includes('--base')) {
  const read = (W) => { const cb = W.s.combat; cb.sfm = 1; cb.round = (cb.round | 0) + 1; cb.br = { n: cb.round, ph: 'read', t: 0, A: {}, rd: Object.fromEntries(W.foes.map((f) => [f, { on: W.me, lvl: 1, k: 'strike', fam: 'att' }])) }; W.SG.feedStage(W.app, [{ t: 'sf_open' }]); };
  const go = (k, j = 0) => (W) => { const br = W.s.combat.br; br.ph = 'play'; br.A = { [W.me]: { k, t: W.foes[j], sp: 'spark' } }; W.SG.feedStage(W.app, [{ t: 'sf_go' }]); }, hit = (j = 0) => (W) => W.feed([{ t: 'hit', a: W.me, d: W.foes[j], dmg: 20 }]);
  SCN.souffle = [2, 24, { 1: (W) => { W.fight(0); W.feed([{ t: 'combat_start', n: 5 }]); read(W); }, 4: go('strike'), 5.2: hit(), 6: read, 9: go('heavy', 1), 10.4: hit(1), 11.2: read, 13: go('cast', 2), 14.6: hit(2), 15.4: read, 17.5: go('final'), 19: hit(), 20: (W) => { W.feed([{ t: 'combat_end' }]); W.SG.feedStage(W.app, [{ t: 'combat_end', rounds: 4 }]); W.s.combat = null; } }, 1];
}

// Joue un scénario ; mesure : position (m), regard (rad), focale (°) ; accélération = 2e différence, à-coup = 3e (×60², ×60³).
function play(L, name) {
  const [cine, sec, at] = SCN[name], W = world(L, cine), { THREE } = L, P = [], R = [], F = [], keys = Object.keys(at).map(Number).sort((a, b) => a - b);
  for (let k = 0; k < 2 * FPS; k++) W.frame(); // la caméra se pose
  const v = new THREE.Vector3();
  for (let k = 0, j = 0; k < sec * FPS; k++) {
    const t = k * DT; while (j < keys.length && keys[j] <= t + 1e-9) at[keys[j++]](W);
    W.frame(); const c = W.ctx.camera; P.push(c.position.clone()); v.set(0, 0, -1).applyQuaternion(c.quaternion); R.push(v.clone()); F.push(c.fov);
    if (trace === name && k % 6 === 0) { const S = W.ctx.cine; console.log(t.toFixed(1).padStart(5), c.position.toArray().map((x) => x.toFixed(2)).join(' '), 'fov', c.fov.toFixed(1), S && S.on ? S.mode + ':' + S.kind : '-', S && S.live ? 'live' : ''); }
  }
  const d2 = (A, i, s) => s(A[i], A[i - 1], A[i - 2], 1, -2, 1), d3 = (A, i, s) => s(A[i], A[i - 1], A[i - 2], A[i - 3], 1, -3, 3, -1);
  const vec = (...a) => { const n = a.length / 2; let x = 0, y = 0, z = 0; for (let q = 0; q < n; q++) { x += a[q].x * a[n + q]; y += a[q].y * a[n + q]; z += a[q].z * a[n + q]; } return Math.hypot(x, y, z); };
  const num = (...a) => { const n = a.length / 2; let x = 0; for (let q = 0; q < n; q++) x += a[q] * a[n + q]; return Math.abs(x); };
  const A = [], J = [], RA = [], RJ = [], FA = [], out = { speed: P.map((q, i) => (i ? q.distanceTo(P[i - 1]) * FPS : 0)), acc: 0, jerk: 0, tj: 0, racc: 0, rjerk: 0, trj: 0, facc: 0, spikes: 0, at: [] };
  for (let i = 3; i < P.length; i++) { A[i] = d2(P, i, vec) * FPS * FPS; J[i] = d3(P, i, vec) * FPS ** 3; RA[i] = d2(R, i, vec) * FPS * FPS; RJ[i] = d3(R, i, vec) * FPS ** 3; FA[i] = d2(F, i, num) * FPS * FPS; }
  const spike = (X, i, floor) => X[i] > floor && X[i] > 3 * Math.max(X[i - 2] || 0, X[i + 2] || 0); // pic isolé d'une image : la vitesse ou l'accélération a sauté
  const near = trace === name && opt('--at') ? Math.round(+opt('--at') * FPS) : -99; // --trace x --at t : les dérivées image par image autour de t
  for (let i = Math.max(3, near - 6); i < Math.min(P.length, near + 7); i++) console.log((i * DT).toFixed(3), 'acc', A[i].toFixed(1), 'à-coup', J[i].toFixed(0), 'regard', RA[i].toFixed(2), RJ[i].toFixed(1), 'focale', FA[i].toFixed(1));
  for (let i = 3; i < P.length; i++) {
    if (A[i] > out.acc) out.acc = A[i]; if (J[i] > out.jerk) { out.jerk = J[i]; out.tj = i * DT; } if (RA[i] > out.racc) out.racc = RA[i]; if (RJ[i] > out.rjerk) { out.rjerk = RJ[i]; out.trj = i * DT; } if (FA[i] > out.facc) out.facc = FA[i];
    if (i + 2 < P.length && (spike(J, i, 400) || spike(RJ, i, 15) || spike(FA, i, 60))) { out.spikes++; out.at.push((i * DT).toFixed(2)); } // à-coup qu'on voit : départ sec, arrêt net, saut de focale
  }
  return out;
}

const fmt = (o) => [o.acc.toFixed(0).padStart(6), (o.jerk.toFixed(0) + ' @' + o.tj.toFixed(1)).padStart(13), o.racc.toFixed(1).padStart(7), (o.rjerk.toFixed(0) + ' @' + o.trj.toFixed(1)).padStart(11), o.facc.toFixed(0).padStart(6), String(o.spikes).padStart(4) + (o.at.length ? '  ' + o.at.slice(0, 8).join(' ') : '')].join(' ');
const roots = argv.includes('--base') ? [['avant', opt('--base')], ['après', opt('--root', ROOT)]] : [['', opt('--root', ROOT)]];
const libs = []; for (const [k, r] of roots) libs.push([k, await load(r)]);
console.log('scénario    quand  acc m/s²  à-coup m/s³    regard rad/s²  à-coup rad/s³  focale °/s²  à-coups');
const runs = [];
for (const name of Object.keys(SCN)) if (only.test(name)) for (const [k, L] of libs) { if (SCN[name][3] && !L.SC) continue; const o = play(L, name); runs.push([name, k, o]); console.log(name.padEnd(11), k.padEnd(6), fmt(o)); }
if (opt('--plot')) await plot(opt('--plot'), runs);

// Petits multiples : un panneau par scénario, vitesse de la caméra (m/s) ; avant en orange, après en bleu (palette validée, ordre fixe).
async function plot(file, runs) {
  const names = [...new Set(runs.map((r) => r[0]))], W = 420, H = 150, M = { l: 40, r: 14, t: 26, b: 26 }, cols = 2, col = { avant: '#f47230', après: '#257de0', '': '#257de0' };
  const panel = (name, i) => {
    const rs = runs.filter((r) => r[0] === name), n = Math.max(...rs.map((r) => r[2].speed.length)), top = Math.max(1, ...rs.map((r) => Math.max(...r[2].speed))) * 1.08;
    const x = (k) => M.l + (k / (n - 1)) * (W - M.l - M.r), y = (v) => H - M.b - (v / top) * (H - M.t - M.b), ox = (i % cols) * W, oy = Math.floor(i / cols) * H;
    const grid = [0, 0.5, 1].map((f) => `<line x1="${M.l}" x2="${W - M.r}" y1="${y(top * f / 1.08)}" y2="${y(top * f / 1.08)}" stroke="#e4e4e4"/><text x="${M.l - 6}" y="${y(top * f / 1.08) + 4}" text-anchor="end">${(top * f / 1.08).toFixed(0)}</text>`).join('');
    const ticks = Array.from({ length: Math.floor(n / FPS / 2) + 1 }, (_, q) => `<text x="${x(q * 2 * FPS)}" y="${H - 8}" text-anchor="middle">${q * 2} s</text>`).join('');
    const lines = rs.map(([, k, o]) => `<polyline fill="none" stroke="${col[k]}" stroke-width="2" stroke-linejoin="round" points="${o.speed.map((v, j) => x(j).toFixed(1) + ',' + y(v).toFixed(1)).join(' ')}"/>`).join('');
    const tags = rs.map(([, k, o], j) => { const tx = W - M.r - (rs.length - 1 - j) * 118; return `<rect x="${tx - 106}" y="6" width="8" height="8" rx="2" fill="${col[k]}"/><text x="${tx - 94}" y="14" fill="#191919">${k ? k + ' : ' : ''}${o.spikes} à-coup${o.spikes > 1 ? 's' : ''}</text>`; }).join('');
    return `<g transform="translate(${ox},${oy})"><text x="${M.l}" y="14" font-weight="600" fill="#191919">${name}</text>${tags}${grid}${ticks}${lines}</g>`;
  };
  const rows = Math.ceil(names.length / cols), hh = H * rows + 30, svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * cols}" height="${hh}" font-family="system-ui,sans-serif" font-size="11" fill="#666"><rect width="100%" height="100%" fill="#fff"/>
<text x="12" y="${hh - 10}">Vitesse de la caméra (m/s), 60 images/s ; une marche verticale = un départ sec ou un arrêt net (tools/camfeel.mjs).</text>${names.map(panel).join('')}</svg>`;
  const { chromium } = await (await import('./pw/lib.mjs')).playwright(), b = await chromium.launch(), pg = await b.newPage({ viewport: { width: W * cols, height: hh }, deviceScaleFactor: 2 });
  await pg.setContent(`<body style="margin:0">${svg}</body>`); await pg.screenshot({ path: file }); await b.close(); console.log('graphique : ' + file);
}
