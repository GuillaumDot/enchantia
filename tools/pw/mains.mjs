#!/usr/bin/env node
// tools/pw/mains.mjs — Les mains des habitants, mesurées image par image dans une vraie partie (Chromium) : combien de temps une main est
// levée (au-dessus de la taille) ou écartée du corps, et POURQUOI (clip du buste ou du bras, parole, objet tenu, main tendue, ouvrage).
//   node tools/pw/mains.mjs [--at '44,62;41,57'] [--hour '9;19'] [--secs 40] [--warm 30] [--seed 7] [--root /tmp/base] [--qui] [--tout] [--json f.json] [--shot out.png --dpr 2]
// Rien n'est dessiné pendant le relevé (pleine cadence). --tout : chaque main levée, par clip, drapeaux et activité, quelle qu'en soit la raison.
// --shot : après le relevé, le héros va au milieu du plus gros groupe de corps vus au dernier lieu, et la vue est prise.
// Lecture : « sans raison » = main levée alors que l'être ne parle pas, ne tient rien, n'est ni à l'ouvrage, ni assis, ni couché, ni au
// combat. Bon signe : sans raison sous 3 % du temps debout. Comparer deux arbres (--root), jamais un chiffre seul.
import fs from 'fs';
import { openGame, tp, hour, sleep, openEyes, shot } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const AT = opt('--at', '44,62;41,57').split(';').map((q) => q.split(',').map(Number)), HOURS = String(opt('--hour', '9;19')).split(';').map(Number), SECS = +opt('--secs', 40), WARM = +opt('--warm', 30), WHO = argv.includes('--qui');

// --- dans la page : toutes les 0,1 s et par corps [t, main G (hauteur sur la taille, écart), main D, clips (étage:nom), parle, tient, tendue, assis, vitesse, activité]
const record = async () => {
  const app = window.__app, ctx = app.ctx, S = await import('./src/state.js'), NR = await import('./src/npc_routine.js'), Li = await import('./src/livelihood.js'), T = await import('./vendor/three.module.min.js');
  const E = window.__mains = { on: 0, rec: {}, pos: {}, last: -1, err: '', draw: ctx.renderer.render.bind(ctx.renderer) }, v = new T.Vector3(), w = new T.Vector3(), r2 = (x) => Math.round(x * 100) / 100;
  const frame = () => {
    if (!E.on || ctx.time - E.last < 0.1) return; E.last = ctx.time; const s = app.state, h = ctx.entityMeshes.get(S.getNpc(s, s.playerIdx, {}).entityId);
    for (let i = 0; i < s.npcCount; i++) {
      if (i === s.playerIdx) continue; const m = ctx.entityMeshes.get(s.dv.getUint32(i * 64, true)), u = m && m.userData; if (!u || u.beast || !u.faction || !u.rig || !u.rig.flow || !m.visible || u.hide) continue;
      if (Math.hypot(m.position.x - h.position.x, m.position.z - h.position.z) > 22) continue;
      const root = u.rig.lods[u.rig.cur].root, hips = root.getObjectByName('Hips'), k = m.scale.y || 1; if (!hips) continue; hips.getWorldPosition(w);
      const hand = (nm) => { const b = root.getObjectByName(nm); if (!b) return [0, 0]; b.getWorldPosition(v); return [r2((v.y - w.y) / k), r2(Math.hypot(v.x - w.x, v.z - w.z) / k)]; };
      const cl = []; for (const e of u.rig.flow.ents) if (e.w > 0.35 && e.D) cl.push(e.tier + ':' + e.D.name.split('@')[0]);
      const a = NR.npcActivity(s, i), q = E.rec[i] || (E.rec[i] = { trade: Li.tradeOf(s, i, S.getNpc(s, i, {}), s.ext[i] || {}), fr: [] }), rc = u.reach;
      E.pos[i] = [m.position.x, m.position.z];
      q.fr.push([r2(ctx.time), hand('Hand_L'), hand('Hand_R'), cl.join('+'), u.spk || u.tkT > 0 ? 1 : 0, u.hold || u.tote || u.itS ? 1 : 0, rc ? (u.hnS && u.hnS.how) || 'reach' : '', u.seat ? 1 : 0, r2(u.spd || 0), a ? a.act + (a.arrived ? '*' : '') : '', u.clip || '']);
    }
  };
  ctx.renderer.render = (sc, cam) => { if (!E.on) return E.draw(sc, cam); sc.updateMatrixWorld(); try { frame(); } catch (e) { E.err = String(e && e.stack || e).slice(0, 300); } };
};

const LOW = /sit|chair|sleep|lie|bed|kneel|crouch|prone|ko|down|fall|climb|vault|swim/, FIGHT = /atk|strike|guard|parry|dodge|hit_|flinch|sf_|draw|sheath|aim|bow/;
function measure(R) {
  const O = { n: 0, up: 0, wide: 0, why: {}, bare: {}, who: {}, all: {}, std: 0 }, add = (o, k, d = 1) => { o[k] = (o[k] || 0) + d; };
  for (const i in R) for (const f of R[i].fr) {
    const [, L, Rg, cl, spk, held, rch, seat, spd, act, base] = f, all = cl + ' ' + base; if (seat || LOW.test(all)) continue; O.n++; O.std++;
    const up = Math.max(L[0], Rg[0]) > 0.12, wide = Math.max(L[1], Rg[1]) > 0.5 && !up; if (!up && !wide) continue; add(O, up ? 'up' : 'wide');
    const top = cl.split('+').filter(Boolean).sort().pop() || (base ? '0:' + base : '(aucun clip)');
    const why = FIGHT.test(all) ? 'combat' : spk ? 'parole' : held ? 'objet tenu' : rch ? 'main tendue (' + rch + ')' : /\*$/.test(act) && !/^(idle|wander|home|rest|stroll|walk|go)/.test(act) ? 'ouvrage (' + act + ')' : '';
    add(O.all, top + (spd > 0.3 ? ' [marche]' : '') + (spk ? ' [parle]' : '') + (held ? ' [tient]' : '') + (rch ? ' [' + rch + ']' : '') + ' · ' + (act || '-'));
    add(O.why, why || 'SANS RAISON'); if (!why) { add(O.bare, top + (spd > 0.3 ? ' [marche]' : '') + ' · ' + (act || '-')); add(O.who, `#${i} ${R[i].trade || '?'}`); }
    else add(O.why, '  ' + why + ' ← ' + top);
  }
  return O;
}

const g = await openGame({ w: 844, h: 390, dpr: +opt('--dpr', 1), seed: +opt('--seed', 7), root: opt('--root', undefined), thin: 0.4 }), t0 = Date.now(), ALL = {};
try {
  await openEyes(g.page); await g.page.evaluate(record);
  for (const at of AT) for (const hr of HOURS) {
    await tp(g.page, at[0], at[1]); await hour(g.page, hr, 300); await sleep(WARM * 1000);
    await g.page.evaluate(() => { window.__mains.on = 1; }); await sleep(SECS * 1000);
    const R = await g.page.evaluate(() => { const E = window.__mains; E.on = 0; const r = E.rec; E.rec = {}; return { r, err: E.err }; }), last = at === AT[AT.length - 1] && hr === HOURS[HOURS.length - 1];
    if (!last) await g.page.evaluate(() => { window.__mains.pos = {}; });
    if (R.err) console.log('✗ erreur dans la page : ' + R.err);
    for (const i in R.r) ALL[at + '@' + hr + '#' + i] = R.r[i];
  }
  if (opt('--shot')) { // au milieu du plus gros groupe : la case voisine du corps le plus entouré (2 m par case)
    const c = await g.page.evaluate(() => { const P = Object.values(window.__mains.pos); let best = null, n = -1; for (const a of P) { const k = P.filter((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 7).length; if (k > n) { n = k; best = a; } } return best && [Math.round(best[0] / 2) + 1, Math.round(best[1] / 2) + 1, n]; });
    if (c) { await tp(g.page, c[0], c[1]); await sleep(20000); for (let i = 0; i < 3; i++) { await g.page.mouse.move(422, 195); await g.page.mouse.wheel(0, -400); await sleep(300); } console.log(`capture (${c[2]} corps à 7 m) : ` + await shot(g.page, opt('--shot'))); }
  }
} finally { await g.close(); }
const O = measure(ALL), pc = (a) => (O.std ? (100 * a / O.std).toFixed(1) + ' %' : '0'), top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
console.log(`Mains des habitants — ${Object.keys(ALL).length} corps, ${(O.std / 10).toFixed(0)} s debout relevées, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log(`  main levée ${pc(O.up)} · main écartée ${pc(O.wide)} · SANS RAISON ${pc(O.why['SANS RAISON'] || 0)}`);
for (const [k, n] of Object.entries(O.why).sort((a, b) => (a[0].trim() < b[0].trim() ? -1 : 1)).filter(([k, n]) => k[0] !== ' ' || n > O.std * 0.004)) console.log(`  ${k.padEnd(58)} ${pc(n)}`);
console.log('  sans raison, par clip du haut du corps · activité :'); for (const [k, n] of top(O.bare, 14)) console.log(`    ${k.padEnd(56)} ${pc(n)}`);
if (argv.includes('--tout')) { console.log('  toutes les mains levées ou écartées :'); for (const [k, n] of top(O.all, 40)) console.log(`    ${k.padEnd(64)} ${pc(n)}`); }
if (WHO) for (const [k, n] of top(O.who, 8)) console.log(`    ${k.padEnd(56)} ${(n / 10).toFixed(1)} s`);
if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(ALL));
