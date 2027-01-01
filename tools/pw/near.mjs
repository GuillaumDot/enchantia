#!/usr/bin/env node
// tools/pw/near.mjs — Gros plans d'êtres dans une vraie partie : le jeu tourne, le héros est posé à côté, une caméra à part cadre l'être
// (l'attelage et son harnais, un cavalier en selle, une bête, un habitant), sans l'interface. Une seule partie pour toutes les vues.
//   node tools/pw/near.mjs /tmp/cap cart mount hero        attelage au plus près, héros en selle, héros
//   node tools/pw/near.mjs /tmp/cap wolf cow human guard@12  bête la plus proche de cette espèce ; human : habitant dehors ; n° d'être après @
//   node tools/pw/near.mjs /tmp/cap stag wolf boar --hit    le héros le frappe d'abord par le vrai bouton (ui_attack.doAttack, fin de tour quand les PA manquent ;
//                                                           --hit 3 : trois impacts vus à l'écran), puis un impact de plus aux mêmes blessures (le coup suivant
//                                                           sans blessure neuve). Ce qui se voit en trop sur le corps est signalé, code 2 : boîte du corps de
//                                                           repli rallumée sur une bête (tête-cube), pièces dessinées en double sur un humain. Code 2 aussi si
//                                                           les n coups n'ont pas porté sur une cible encore debout, ou si rien n'a pu être vérifié.
// Options : --at 40,52 (départ), --hour 11, --seed 7, --dpr 1, --size 640x480, --dist 1 (facteur de recul), --wait 9 (s après la pose), --root <arbre>, --clip cheer@0.6
// (l'être joue ce geste, vu à cet instant en s : bras levés…)
import fs from 'fs';
import path from 'path';
import { openGame, tp, hour, sleep, openEyes } from './lib.mjs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const at = opt('--at', '40,52').split(',').map(Number), H = +opt('--hour', 11), seed = +opt('--seed', 7), dpr = +opt('--dpr', 1), [w, h] = opt('--size', '640x480').split('x').map(Number), dist = +opt('--dist', 1), wait = +opt('--wait', 9), root = opt('--root'), [clip, clipT = 0.6] = opt('--clip', '').split('@');
const hi = argv.indexOf('--hit'), hn = hi >= 0 && /^\d+$/.test(argv[hi + 1] || ''), hit = hi < 0 ? 0 : hn ? +argv[hi + 1] : 1; if (hi >= 0) argv.splice(hi, hn ? 2 : 1); // --hit [n] : n coups portés avant la vue (1 par défaut, 0 : aucun)
const [dir, ...who] = argv; if (!dir || !who.length) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 12).join('\n')); process.exit(1); }
fs.mkdirSync(dir, { recursive: true });
const t0 = Date.now(), g = await openGame({ w, h, dpr, root, seed }), P = g.page; let bad = 0;
const find = (k) => P.evaluate(async (k) => { // indice de l'être visé (et la pose qu'il faut), héros posé à deux cases
  const S = await import('./src/state.js'), C = await import('./src/caravan.js'), St = await import('./src/steed.js'), a = window.__app, s = a.state, A = {}, me = S.getNpc(s, s.playerIdx, {}), ALIVE = 1;
  const near = (L) => L.map((i) => [i, S.getNpc(s, i, A) && Math.hypot(A.gridX - me.gridX, A.gridY - me.gridY)]).sort((p, q) => p[1] - q[1]).map((e) => e[0])[0] ?? -1, all = Array.from({ length: s.npcCount }, (_, i) => i).filter((i) => i !== s.playerIdx && S.getNpc(s, i, A).hp > 0);
  let i = -1; const [kind, n] = k.split('@');
  if (n !== undefined) i = +n; else if (kind === 'hero') return s.playerIdx;
  else if (kind === 'cart') i = near(C.cartsOf(s).filter((c) => c.h >= 0 && c.st < 2).map((c) => c.h));
  else if (kind === 'mount') { i = near(all.filter((q) => s.ext[q] && s.ext[q].kind === 'horse')); const c = i >= 0 && S.getNpc(s, i, {}); if (c) { S.setNpc(s, s.playerIdx, { gridX: c.gridX + 1, gridY: c.gridY }); St.takeHorse(s, i); St.steedUse(s, i, 'up'); a.ctx.needsResync = true; } return i; }
  else if (kind === 'human') i = near(all.filter((q) => { const n = S.getNpc(s, q, A); return !(n.bitFlags & 6402) && (n.ageLife & 7) >= 3 && n.faction === 1 && !(s.rt && s.rt[q] && s.rt[q].in); })); // habitant adulte dehors, le plus proche
  else { const H = await import('./src/herd.js'); i = near(all.filter((q) => (s.ext[q] && s.ext[q].kind === kind) || (S.getNpc(s, q, A).bitFlags & 256 && H.beastKind(A, s.ext[q]) === kind))); } // loup, sanglier, ours, cerf : l'espèce vient de beastVar
  if (i >= 0) { const c = S.getNpc(s, i, {}); for (const [dx, dy] of [[2, 1], [-2, 1], [1, 2], [1, -2], [3, 0]]) if (!s.blocked(c.gridX + dx, c.gridY + dy)) { S.setNpc(s, s.playerIdx, { gridX: c.gridX + dx, gridY: c.gridY + dy }); break; } a.ctx.needsResync = true; }
  return i;
}, k);
const view = (i, dist, side) => P.evaluate(async ([i, dist, side]) => {
  const T = await import('./vendor/three.module.min.js'), x = window.__app.ctx, m = x.entityMeshes.get(i + 1); if (!m || !m.visible) return null;
  const b = new T.Box3(), v = new T.Vector3(); m.updateMatrixWorld(true); m.traverseVisible((o) => { if (o.isMesh) { v.setFromMatrixPosition(o.matrixWorld); b.expandByPoint(v); } });
  const R = Math.max(1.5, m.userData.kind ? 2 : 1.5), a = m.rotation.y + side, c = new T.PerspectiveCamera(38, x.renderer.domElement.width / x.renderer.domElement.height, 0.1, 200); c.position.set(m.position.x + Math.sin(a) * R * 2.4 * dist, m.position.y + R * 1.1, m.position.z + Math.cos(a) * R * 2.4 * dist); c.lookAt(m.position.x, m.position.y + R * 0.42, m.position.z); c.updateMatrixWorld();
  const dust = []; x.scene.traverse((o) => { const u = o.material && o.material.uniforms; if (u && u.uDens && u.uSwirl && o.visible) { o.visible = false; dust.push(o); } }); // poussière d'atmosphère : de gros ronds devant un objectif si proche
  x.renderer.setRenderTarget(null); x.renderer.clear(); x.renderer.render(x.scene, c); for (const o of dust) o.visible = true; return x.renderer.domElement.toDataURL('image/png');
}, [i, dist, side]);
const strike = (i, hits) => P.evaluate(async ([i, hits]) => { // le vrai bouton Frapper jusqu'à n impacts à l'écran, puis ce qui se voit en trop sur le corps : pièces du repli (boîtes Mesh_*) d'une bête modelée, pièces en double d'un humain d'un seul dessin
  const [S, C, F, U, A3, R] = await Promise.all(['state', 'combat', 'combat_flow', 'ui_attack', 'anim3d', 'relations'].map((m) => import('./src/' + m + '.js'))), a = window.__app, s = a.state, nap = (ms) => new Promise((r) => setTimeout(r, ms)), hp = () => S.getNpc(s, i, {}).hp, mesh = () => a.ctx.entityMeshes.get(i + 1);
  for (let k = 0; k < 40 && s.combat; k++) await nap(250);
  if (s.combat) { s.combat.over = true; s.combat = null; s.events.push({ t: 'combat_end', rounds: 0, tick: s.tick }); await nap(500); } // combat de l'être d'avant, resté ouvert alors que le héros est déjà ailleurs : refermé (comme dynasty.js)
  const m = mesh(), u = m ? m.userData : {}; let got = 0, fx = 0, v = u.injury; Object.defineProperty(u, 'injury', { get: () => v, set: (x) => { v = x; fx++; }, configurable: true, enumerable: true }); // chaque impact à l'écran passe par anim3d.applyDismembermentVisual
  const free = () => !s.combat || (F.myTurn(a) && a.cflow && a.cflow.phase === 'play' && !a.cflow.queue && !a.cflow.todo), act = { kind: 'attack', targetIdx: i, part: 0 };
  if (!(S.getNpc(s, i, {}).bitFlags & 256) && !R.foes(s, s.playerIdx, i)) { R.provoke(s, i, true); C.enterCombat(s, s.playerIdx); } // habitant paisible : le bouton ne le vise pas, on l'attaque comme au dialogue (interact_social, s_fight)
  for (let h = 0; h < hits && hp() > 0; h++) { const hp0 = hp(), fx0 = fx, done = () => hp() < hp0 && fx > fx0; // un coup compte quand les PV ont baissé ET que l'impact s'est vu (fight_fx.fightLate le retarde ; une hémorragie seule ne compte pas)
    for (let k = 0; k < 360 && !done(); k++) { if (hp() >= hp0 && free()) { if (a.cflow) a.cflow.aim = i; if (s.combat && !s.combat.sfm && C.previewAction(s, s.playerIdx, act).reason === 'ap') C.endTurn(s); else U.doAttack(a, false, i); } await nap(250); } // PA épuisés : fin de tour, comme le bouton
    if (!done()) break; got++; }
  await nap(900); const seen = () => { const mm = mesh(), g = mm && (mm.getObjectByName('GlbBeast') || mm.getObjectByName('RigHolder')), out = []; let whole = !!(mm && mm.getObjectByName('GlbBeast'));
    if (g) { mm.traverseVisible((o) => { if (o.isMesh && o.name === 'Mesh_Corps') whole = true; }); if (whole) mm.traverseVisible((o) => { if (o.isMesh && /^(Proc)?Mesh_(Torso|Head|ArmL|ArmR|LegL|LegR)$/.test(o.name)) out.push(o.name); }); }
    return { model: !!g, whole, out }; };
  const r = seen(), mm = mesh(); if (mm && r.whole) { A3.applyDismembermentVisual(mm, mm.userData.injury | 0, null); await nap(600); for (const n of seen().out) if (!r.out.includes(n)) r.out.push(n); } // le coup suivant sans blessure neuve : mêmes drapeaux, le rig ne se répare plus tout seul (human_anim.injure sort tôt)
  const n = S.getNpc(s, i, {}), p = S.getNpc(s, s.playerIdx, {}), why = got ? '' : ` (${s.combat ? 'combat, ' + (F.myTurn(a) ? 'tour du héros, coup ' + (C.previewAction(s, s.playerIdx, act).reason || 'possible') : 'tour d\'un autre') + (s.combat.slots.includes(i) ? '' : ', cible hors du combat') : 'pas de combat'}, à ${Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY))} cases)`;
  return { got, dead: hp() <= 0, swapped: mm !== m, stuck: why, ...r };
}, [i, hits]);
try {
  await tp(P, ...at); await hour(P, H, 900); await sleep(8000); await openEyes(P);
  for (const k of who) {
    const i = await find(k); if (i < 0) { console.log('✗ ' + k + ' : personne'); bad++; continue; }
    await sleep(wait * 1000); await openEyes(P);
    if (hit) { const r = await strike(i, hit); await openEyes(P); const why = !r.got ? 'aucun coup porté' + r.stuck : !r.model ? 'modèle pas arrivé' : !r.whole ? 'corps d\'un seul dessin absent, rien de vérifié' : r.out.length ? 'en trop après le coup : ' + r.out.join(' ') : r.got < hit && !r.dead ? `${r.got} coup(s) porté(s) sur ${hit}, rien en trop jusque-là` : '';
      if (why) { console.log(`✗ ${k} : ${why}`); bad++; } else console.log(`✓ ${k} : ${r.got} coup(s) porté(s)${r.dead ? ', mort' : ''}${r.swapped ? ', corps remplacé' : ''}, rien en trop sur le corps`); }
    for (const [n, a] of [['a', 0.7], ['b', 1.75]]) { if (clip) await P.evaluate(async ([i, c, t]) => { (await import('./src/anim3d.js')).playAction(window.__app.ctx.entityMeshes.get(i + 1), c); await new Promise((r) => setTimeout(r, t * 1000)); }, [i, clip, +clipT]);
      const d = await view(i, dist, a), f = path.join(dir, `${k.replace('@', '_')}_${n}.png`); if (!d) { console.log('✗ ' + k + ' : pas à l\'écran'); bad++; break; } fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); console.log(f); }
  }
} finally { if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.slice(0, 6).join('\n  ')); await g.close(); }
console.log(`fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(g.errors.length || bad ? 2 : 0);
