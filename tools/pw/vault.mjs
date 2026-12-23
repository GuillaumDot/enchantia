#!/usr/bin/env node
// tools/pw/vault.mjs — Le héros face à un obstacle mi-haut (barrière, étal, tas de bois, muret, souche…), dans une vraie partie, image par
// image à 60 i/s d'horloge tenue : passe-t-il, en combien de temps, garde-t-il son élan, ses pieds et ses mains touchent-ils ce qu'il faut ?
//   node tools/pw/vault.mjs --what fence_wood [--n 4] [--walk] [--diag] [--at 40,52] [--seed 7] [--root /tmp/base] [--raw releve.json]
//   --what : modèle(s) (expression) ; --dir dx,dy : seulement ce sens ; --film planche.png [--dpr 2] [--shots 10] [--side 1] : la première
//   traversée en vignettes, vue de côté, du côté dégagé (--side -1 : l'autre d'abord ; --near : serré sur le passage ; --back : de derrière) ; --set '{"injuryFlags":4}' :
//   champs de l'être ; --time : où part le temps ; --live dossier : l'atelier (voir plus bas) ; --ext '{"age":70}' : sa fiche ; --npc : un habitant suit le héros en recrue et franchit derrière lui (c'est lui qu'on mesure).
// Colonnes : passe (oui, contourne, glisse le long, bute), temps d'un mètre et demi devant à un mètre et demi derrière, vitesse la plus basse en route,
// écart de côté, montée du bassin, pointe de vitesse du corps, geste joué ; puis, sur le vrai modèle : la main posée à combien de l'appui, le dessous
// des pieds au plus bas au-dessus de l'obstacle (négatif : il le traverse), le plus grand à-coup du bassin (m/s d'une image à l'autre). --root : autre arbre.
import fs from 'fs';
import path from 'path';
import { ROOT } from '../lib/repo.mjs';
import { openGame, tp, hour, sleep, openEyes } from './lib.mjs';

let argv = process.argv.slice(2); const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, has = (k) => argv.includes(k), LIVE = opt('--live');
const T0 = Date.now(), lap = (t) => { if (has('--time')) console.log(`  ${((Date.now() - T0) / 1000).toFixed(0)} s : ${t}`); };
const g = await openGame({ w: LIVE || opt('--film') ? 960 : 640, h: LIVE || opt('--film') ? 540 : 360, dpr: +opt('--dpr', 1), seed: +opt('--seed', 7), root: opt('--root') || undefined }), ev = (f, a) => g.page.evaluate(f, a);

const install = async () => { // l'horloge du jeu passe à la main ; rien n'est dessiné, sauf une vignette demandée
  const app = window.__app, ctx = app.ctx, V = window.__V = { q: [], clock: performance.now(), draw: ctx.renderer.render.bind(ctx.renderer) };
  window.requestAnimationFrame = (f) => { V.q.push(f); return V.q.length; };
  ctx.renderer.render = (sc, cam) => { sc.updateMatrixWorld(); if (cam) cam.updateMatrixWorld(); };
  V.S = await import('./src/state.js'); V.CS = await import('./src/climb_site.js'); V.T = await import('./vendor/three.module.min.js'); V.G = await import('./src/climb_grip.js'); V.F = await import('./src/foot.js'); V.TA = await import('./src/thing_at.js');
  V.step = (n, each) => { for (let i = 0; i < n; i++) { V.clock += 1000 / 60; const q = V.q; V.q = []; if (each) each(i); for (const f of q) f(V.clock); app.last = V.clock; } };
  V.swap = (u) => { const L = u.vlt, s = app.state; if (V.fx && L && !L.hot && L.ph <= 0) { s.up.vq = [L.e]; V.fx.stepVaultFx(app); u.vlt.hot = 1; } }; // le geste relu du disque remplace celui du chargement
  app.last = V.clock; app.state.weather = 0;
};
const find = ({ WHAT, N, AT, DIR, diag }) => { // des obstacles qu'on peut aborder et derrière lesquels on peut retomber
  const V = window.__V, s = window.__app.state, re = new RegExp('^(' + WHAT + ')$'), out = [], me = s.playerIdx, free = (x, y) => !s.blocked(x, y) && !V.CS.siteAt(s, x, y);
  const D = DIR ? [DIR] : diag ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : [[1, 0], [0, 1], [-1, 0], [0, -1]], L = [];
  for (let y = AT[1] - 40; y <= AT[1] + 40; y++) for (let x = AT[0] - 40; x <= AT[0] + 40; x++) { const o = V.CS.siteAt(s, x, y); if (o && re.test(o.m)) L.push([Math.hypot(x - AT[0], y - AT[1]), x, y, o.top, o.m]); }
  L.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  for (const [, x, y, top, m] of L) for (const [dx, dy] of D) {
    if (out.length >= N) return out; if (out.some((q) => Math.hypot(q.x - x, q.y - y) < 3)) continue;
    const t = V.TA.thingAt(s, x, y), r = V.TA.thingAt.rot ? t && t.rot : t && t.rot; if (!DIR && t && /fence|ruin_wall|market|woodpile|bench/.test(m) && Math.abs(Math.sin(r) * dx + Math.cos(r) * dy) < 0.6) continue; // de face, pas par le bout
    let ok = true; for (let k = 1; k <= 4 && ok; k++) ok = free(x - dx * k, y - dy * k); for (let k = 1; k <= 3 && ok; k++) ok = free(x + dx * k, y + dy * k);
    if (ok) out.push({ x, y, dx, dy, top, m });
  }
  return out;
};
const ready = async (q) => { // le monde se charge autour, puis le héros se place quatre cases avant
  await tp(g.page, q.x - q.dx * 4, q.y - q.dy * 4); await hour(g.page, 12, 0);
  for (let k = 0; k < 9; k++) { await ev(() => window.__V.step(12)); await sleep(260); } await openEyes(g.page);
  await ev(({ q, set, ext }) => { const V = window.__V, s = window.__app.state; for (let i = 0; i < s.npcCount; i++) { if (i === s.playerIdx) continue; const n = V.S.getNpc(s, i, {}); if (Math.hypot(n.gridX - q.x, n.gridY - q.y) < 9) V.S.setNpc(s, i, { gridX: n.gridX > q.x ? q.x + 30 : q.x - 30, gridY: n.gridY }); } V.S.setNpc(s, s.playerIdx, Object.assign({ gridX: q.x - q.dx * 4, gridY: q.y - q.dy * 4, fatigue: 0, posture: 0 }, set || {})); if (ext) Object.assign(s.ext[s.playerIdx], ext); window.__app.ctx.needsResync = true; V.step(20); }, { q, set: opt('--set') ? JSON.parse(opt('--set')) : null, ext: opt('--ext') ? JSON.parse(opt('--ext')) : null });
};
const run = async ({ q, walk, film, SHOTS, side, npc, near, back }) => { // il court dessus : une ligne par image
  const V = window.__V, app = window.__app, s = app.state, ctx = app.ctx, hero = s.playerIdx; let me = hero, K = null, was = null; try { K = await import('./src/vault_prof.js'); } catch (e) { K = null; }
  if (npc) { for (let i = 0; i < s.npcCount && me === hero; i++) { const n = V.S.getNpc(s, i, {}), e = ctx.entityMeshes.get(n.entityId); if (i !== hero && e && e.visible && e.userData.rig && e.userData.lodNear !== false && !e.userData.beast && !e.userData.seat && (n.bitFlags & 1) && (n.ageLife & 7) === 3) me = i; } const o = V.S.getNpc(s, me, {}); was = [o.gridX, o.gridY, s.ext[me].follow]; s.ext[me].follow = 1; V.S.setNpc(s, me, { gridX: q.x - q.dx * 6, gridY: q.y - q.dy * 6 }); ctx.needsResync = true; V.step(30); } // une recrue : elle suit le héros, qui franchit devant elle
  const p0 = V.S.getNpc(s, me, {}), m = ctx.entityMeshes.get(p0.entityId), u = m.userData, l = Math.hypot(q.dx, q.dy), ux = q.dx / l, uz = q.dy / l, R = [], J = app.joy, W = new V.T.Vector3();
  const amp = walk ? 0.72 : 1, BN = {}, bone = (n) => { if (BN[n]) return BN[n]; let b = null; m.traverse((o) => { if (!b && o.isBone && o.name === n) b = o; }); if (b) BN[n] = b; return b; };
  let eye = 0, cam = null, cv = null, C2 = null; const tw = 320, th = 300, shots = [];
  if (film) { cam = new V.T.PerspectiveCamera(34, tw / th, 0.05, 300); cv = document.createElement('canvas'); C2 = cv.getContext('2d'); }
  const along = () => (m.position.x - q.x * 2) * ux + (m.position.z - q.y * 2) * uz, across = () => -(m.position.x - q.x * 2) * uz + (m.position.z - q.y * 2) * ux;
  const grab = () => { const a = along(), sx = -uz * side, sz = ux * side, c = ctx.renderer.domElement; const D = near ? 3.4 : 5; if (!eye) { const o = new V.T.Vector3(q.x * 2 - ux, m.position.y + 1.4, q.y * 2 - uz), RC = new V.T.Raycaster(), see = (x, y, z) => { const d = new V.T.Vector3(x, y, z), l = d.length(); RC.set(o, d.normalize()); RC.camera = cam; RC.near = 0.6; RC.far = l + 0.3; let hit = 0; V.G.eachSolid(ctx, new V.T.Box3().setFromPoints([o, o.clone().addScaledVector(d, l)]), (g, M) => { V.G.trisOf(g, M, new V.T.Box3().setFromPoints([o, o.clone().addScaledVector(d, l)]), (a, b, c) => { const p = RC.ray.intersectTriangle(a, b, c, false, new V.T.Vector3()); if (p && p.distanceTo(o) < l + 0.3 && p.distanceTo(o) > 0.6) { hit = 1; return false; } }); return !hit; }, false); return !hit; }; eye = back ? 'back' : see(sx * D, 0.1, sz * D) ? 1 : see(-sx * D, 0.1, -sz * D) ? -1 : 'back'; }
    if (eye === 'back') cam.position.set(q.x * 2 - ux * 4.2 + sx * 1.6, m.position.y + 1.9, q.y * 2 - uz * 4.2 + sz * 1.6); else cam.position.set(m.position.x + sx * eye * D - ux * 0.6, m.position.y + 1.4, m.position.z + sz * eye * D - uz * 0.6); cam.lookAt(m.position.x, m.position.y + (near ? 1 : 0.85), m.position.z); cam.updateMatrixWorld(); const r = c.width / c.height, was = cam.aspect; cam.aspect = r; cam.updateProjectionMatrix(); V.draw(ctx.scene, cam); cam.aspect = was; const t = document.createElement('canvas'), k = c.height / th; t.width = tw * (c.height / 540 | 0 || 1); t.height = th * (c.height / 540 | 0 || 1); const w = c.height * tw / th; t.getContext('2d').drawImage(c, (c.width - w) / 2, 0, w, c.height, 0, 0, t.width, t.height); shots.push([a, t]); };
  let next = near ? -1.15 : -1.9; const span = near ? 2.5 : 3.8;
  const hm = ctx.entityMeshes.get(V.S.getNpc(s, hero, {}).entityId), lead = () => (hm.position.x - q.x * 2) * ux + (hm.position.z - q.y * 2) * uz;
  V.step((walk ? 560 : 320) + (npc ? 120 : 0), (i) => {
    V.swap(u); if (i) { const F = u.rig && u.rig.flow, low = ['Foot_L', 'Foot_R'].map((n) => { const b = bone(n); return b ? b.getWorldPosition(W).y : 0; }), hd = ['Hand_L', 'Hand_R'].map((n) => { const b = bone(n); return b ? [b.getWorldPosition(W).x, W.y, W.z] : null; }); const hip = bone('Hips'); let top = null; for (const e of (F ? F.ents : [])) if (e.w > 0.4 && (!top || e.tier >= top.tier)) top = e;
      const n = V.S.getNpc(s, me, {}); R.push([+(i / 60).toFixed(3), +along().toFixed(3), +across().toFixed(3), +m.position.y.toFixed(3), +(hip ? hip.getWorldPosition(W).y : 0).toFixed(3), low.map((v) => +v.toFixed(3)), top ? top.D.name : '', n.gridX, n.gridY, +(u.spd || 0).toFixed(2), +m.rotation.y.toFixed(3), hd.map((h) => (h ? h.map((v) => +v.toFixed(3)) : null))]);
      if (film && shots.length < SHOTS && along() >= next) { grab(); next = along() + span / SHOTS; }
      const L = u.vlt; let hand = null, foot = null; if (L && L.ph === 1 && K) { for (const h of L.P.hands) if (L['w' + (L.mir ? 1 - h[0] : h[0])] > 0.95) { const sd = L.mir ? 1 - h[0] : h[0], t = L['h' + sd], b = bone(sd ? 'Hand_R' : 'Hand_L').getWorldPosition(W), a = (b.x - L.O.x) * L.ux + (b.z - L.O.z) * L.uz; hand = Math.max(hand || 0, Math.hypot(a - t[0], b.y - L.y0 - t[1] - 0.075)); }
        for (const n of ['Foot_L', 'Foot_R']) { const b = bone(n).getWorldPosition(W), dx = b.x - L.O.x, dz = b.z - L.O.z, t = K.profOver(L, dx * L.ux + dz * L.uz, dx * L.nx + dz * L.nz, 0.05); if (t > 0.05) foot = Math.min(foot ?? 9, b.y - L.y0 - t - 0.08); } } R[R.length - 1].push(hand, foot); }
    const far = (npc ? lead() > 9 : along() > 2.4), c = Math.cos(ctx.rotA), n = Math.sin(ctx.rotA); J.touch = far ? -1 : 77; J.x = far ? 0 : (ux * c - uz * n) * amp; J.y = far ? 0 : (ux * n + uz * c) * amp;
  });
  J.touch = -1; J.x = J.y = 0; let png = null; if (was) { if (was[2] === undefined) delete s.ext[me].follow; else s.ext[me].follow = was[2]; V.S.setNpc(s, me, { gridX: was[0], gridY: was[1] }); }
  if (film && shots.length) { const w = shots[0][1].width, h = shots[0][1].height, cols = Math.min(5, shots.length); cv.width = w * cols; cv.height = h * Math.ceil(shots.length / cols); shots.forEach(([, t], i) => C2.drawImage(t, (i % cols) * w, Math.floor(i / cols) * h)); png = cv.toDataURL('image/png'); }
  return { R, png };
};
const read = (q, R) => { // ce que dit le relevé
  const a = R.find((r) => r[1] >= -1.5), b = R.find((r) => r[1] >= 1.5), w = R.filter((r) => r[1] > -1.5 && r[1] < 1.5), V = []; const hp = R.map((r) => r[4]); let kick = 0; for (let i = 2; i < R.length; i++) if (R[i][1] > -2.2 && R[i][1] < 2.6) kick = Math.max(kick, Math.abs(hp[i] - 2 * hp[i - 1] + hp[i - 2]) * 60); const H = R.map((r) => r[12]).filter((v) => v !== null && v !== undefined), Q = R.map((r) => r[13]).filter((v) => v !== null && v !== undefined);
  for (let i = 3; i < R.length; i++) if (R[i][1] > -1.5 && R[i][1] < 1.5) V.push(Math.hypot(R[i][1] - R[i - 3][1], R[i][2] - R[i - 3][2]) * 20);
  const over = R.filter((r) => Math.abs(r[1]) < 0.12), side = Math.max(0, ...w.map((r) => Math.abs(r[2]))), clips = [...new Set(w.map((r) => r[6]).filter(Boolean))], jerk = Math.max(0, ...R.slice(1).map((r, i) => Math.hypot(r[1] - R[i][1], r[2] - R[i][2], r[3] - R[i][3]) * 60));
  return { ok: b ? (side > 1.2 ? 'contourne' : 'oui') : (Math.max(...R.map((r) => Math.abs(r[2]))) > 1.2 ? 'glisse' : 'bute'), t: a && b ? +(b[0] - a[0]).toFixed(2) : null, vmin: V.length ? +Math.min(...V).toFixed(2) : null, side: +side.toFixed(2), rise: +(Math.max(...w.map((r) => r[4])) - (R[0] || [])[4]).toFixed(2), vmax: +jerk.toFixed(1), clips, hand: H.length ? +Math.max(...H).toFixed(2) : null, foot: Q.length ? +Math.min(...Q).toFixed(2) : null, kick: +kick.toFixed(2) };
};
const job = async (log) => { // une demande : chercher, courir, dire
  const FILM = opt('--film'), AT = opt('--at', '40,52').split(',').map(Number), DIR = opt('--dir') ? opt('--dir').split(',').map(Number) : null, WHAT = opt('--what', 'fence_wood');
  await tp(g.page, AT[0], AT[1]); for (let k = 0; k < 5; k++) { await ev(() => window.__V.step(10)); await sleep(300); }
  const L = await ev(find, { WHAT, N: +opt('--n', 4), AT, DIR, diag: has('--diag') }), raw = []; let filmed = false; log(`${L.length} obstacle(s) ${WHAT}, ${has('--walk') ? 'au pas' : 'en courant'}${has('--diag') ? ', de biais' : ''}`);
  for (const q of L) {
    await ready(q); const film = FILM && !filmed, r = await ev(run, { q, walk: has('--walk'), film: !!film, SHOTS: +opt('--shots', 10), side: +opt('--side', 1), npc: has('--npc'), near: has('--near'), back: has('--back') }), o = read(q, r.R); raw.push({ q, o, R: r.R });
    log(`${q.m} ${q.x},${q.y} sens ${q.dx},${q.dy} haut ${q.top} m : ${o.ok}${o.t ? `, ${o.t} s` : ''}, au plus lent ${o.vmin} m/s, écart ${o.side} m, bassin +${o.rise} m, pointe ${o.vmax} m/s, ${o.clips.join(' ')}${o.hand !== null ? `, main à ${o.hand} m` : ''}${o.foot !== null ? `, pieds ${o.foot} m` : ''}, à-coup ${o.kick}`);
    if (film && r.png) { fs.writeFileSync(FILM, Buffer.from(r.png.split(',')[1], 'base64')); log('planche : ' + FILM); filmed = true; }
  }
  if (opt('--raw')) fs.writeFileSync(opt('--raw'), JSON.stringify(raw)); if (g.errors.length) log('erreurs de la page :\n  ' + [...new Set(g.errors.splice(0))].slice(0, 6).join('\n  '));
};
// L'atelier (--live dossier) : le jeu reste ouvert (90 s de chargement une seule fois). Écrire les options dans dossier/ask ; la réponse vient dans
// dossier/out, « fini » en dernière ligne ; « stop » ferme. Les modules du geste sont relus à chaque demande, tels qu'ils sont sur le disque.
const HOT = /^(vault_path|vault_prof|vault_fx|vault_ik|clips_vault)$/, SRC = path.join(opt('--root') || ROOT, 'www/src'); let hot = 0;
const reload = async () => {
  if (!hot++) await g.page.route(/^https?:\/\/g\/hot\d+\//, (route) => { const [, n, f] = /hot(\d+)\/([\w]+)\.js/.exec(route.request().url()); route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(SRC, f + '.js'), 'utf8').replace(/from '\.\/(\w+)\.js'/g, (m, k) => (HOT.test(k) ? m : `from '/src/${k}.js'`)).replace(/from '\.\.\/vendor/g, "from '/vendor").replace(/\bvt_/g, `vt${n}_`) }); });
  await ev(async (n) => { const V = window.__V, H = (await import('./src/anim_blend.js')).ANIM_HOOKS; V.base = V.base || H.climbPost.base; H.climbPost = V.base; V.fx = await import(`/hot${n}/vault_fx.js`); }, hot);
};
let bad = 0;
try {
  lap('jeu ouvert'); await ev(install);
  if (!LIVE) { await job((t) => { console.log(t); bad += /^erreurs/.test(t) ? 1 : 0; }); lap('fini'); }
  else for (const ask = path.join(LIVE, 'ask'), out = path.join(LIVE, 'out'), t0 = Date.now(); Date.now() - t0 < 5400e3; await sleep(300)) {
    if (!fs.existsSync(ask)) continue; argv = fs.readFileSync(ask, 'utf8').trim().split(/\s+/); fs.unlinkSync(ask); if (argv[0] === 'stop') break;
    const t = []; try { await reload(); await job((l) => t.push(l)); } catch (e) { t.push('raté : ' + String(e && e.stack || e).slice(0, 600)); } fs.writeFileSync(out, t.join('\n') + '\nfini\n');
  }
} finally { await g.close(); }
process.exit(bad ? 2 : 0);
