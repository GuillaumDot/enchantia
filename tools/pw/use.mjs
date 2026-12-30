#!/usr/bin/env node
// tools/pw/use.mjs — Se servir d'un objet comme au doigt, dans une vraie partie : le héros est posé devant une caisse, une enclume, une table
// d'alchimie, un étal tenu…, le bouton est touché pour de vrai (écran tactile), le choix aussi, puis on regarde ce qui reste ouvert 1,5 s après.
//   node tools/pw/use.mjs                              crate barrel stall anvil alch, par le bouton du contexte
//   node tools/pw/use.mjs stall anvil --by ctx,grip      chaque chemin : bouton du contexte, bouton Action (plus d'étiquette au-dessus d'un objet : PR « écran allégé »)
//   node tools/pw/use.mjs tree rock                      sans hache ni pioche : aucun geste, et le bandeau dit ce qui manque
//   node tools/pw/use.mjs crate alch@40,176 anvil@77,-184  chaque sorte à son lieu, dans la même partie (le lancement prend 1 à 3 min)
//   node tools/pw/use.mjs crate --shot /tmp/cap --dpr 2  une capture par objet, avant de toucher (marqueur) et après (fenêtre)
// Sortie : une ligne par essai : sorte, case, écart du marqueur au centre du modèle dessiné (m), ce qui est ouvert après. Code 2 si une fenêtre
// attendue n'est pas restée ouverte, ou si le marqueur est à plus de 0,35 m du modèle.
// Options : --n 2 (objets différents par sorte), --seed 7, --at 40,52 (bourg où chercher, à 40 cases), --root <arbre>, --size 844x390, --all (tous les côtés libres)
import fs from 'fs';
import path from 'path';
import { openGame, sleep, openEyes, shot } from './lib.mjs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; }, flag = (k) => { const i = argv.indexOf(k); if (i >= 0) argv.splice(i, 1); return i >= 0; };
const by = opt('--by', 'ctx').split(','), dir = opt('--shot'), dpr = +opt('--dpr', 1), n = +opt('--n', 2), seed = +opt('--seed', 7), at = opt('--at', '40,52').split(',').map(Number), root = opt('--root'), [w, h] = opt('--size', '844x390').split('x').map(Number), all = flag('--all');
const kinds = argv.length ? argv : ['crate', 'barrel', 'stall', 'anvil', 'alch'], PICK = { crate: 'Regarder dedans', barrel: 'Regarder dedans', cart: 'Regarder dedans', cupboard: 'Regarder dedans', stall: 'Acheter, vendre', anvil: 'Forger', alch: 'Préparer', tree: 'Couper', rock: 'Casser' }, BARE = { tree: 1, rock: 1 };
if (dir) fs.mkdirSync(dir, { recursive: true });
const t0 = Date.now(), say = process.env.DEBUG ? (...a) => console.error(((Date.now() - t0) / 1000).toFixed(0) + ' s', ...a) : () => {}, g = await openGame({ w, h, thin: 0.4, dpr, seed, root: root || undefined }), P = g.page; let bad = 0; say('partie lancée'); // DEBUG=1 : où passe le temps
await P.evaluate(async (AT) => {
  let [ax, ay] = AT;
  const M = {}; for (const k of ['state', 'sim_core', 'movables', 'obj_use', 'thing_at', 'foot', 'stall_keep', 'stall_site', 'combat', 'interact_env', 'work_act', 'gameplay']) M[k] = await import(`./src/${k}.js`);
  const a = window.__app, s = a.state, me = s.playerIdx, near = (x, y) => Math.hypot(x - ax, y - ay), keep = { hunger: 10, thirst: 0, fatigue: 0, cold: 0 };
  const res = (kind, n) => { const L = []; for (let y = ay - 40; y <= ay + 40; y++) for (let x = ax - 40; x <= ax + 40; x++) if (M.interact_env.useEnv.kindAt(s, x, y) === kind) L.push({ id: L.length, x, y }); return L.sort((p, q) => near(p.x, p.y) - near(q.x, q.y)).filter((o, i, A) => !A.slice(0, i).some((q) => Math.hypot(q.x - o.x, q.y - o.y) < 6)).slice(0, n * 3); };
  const list = (kind, n) => { if (kind === 'tree' || kind === 'rock') return res(kind, n); const L = [], seen = new Set(); for (let y = ay - 40; y <= ay + 40; y++) for (let x = ax - 40; x <= ax + 40; x++) { const o = M.movables.objAt(s, x, y); if (!o || seen.has(o.id) || M.obj_use.kindOf(o.k) !== kind) continue; seen.add(o.id); L.push(o); } return L.sort((p, q) => near(p.x, p.y) - near(q.x, q.y)); };
  window.__use = {
    at: (q) => { [ax, ay] = q; },
    find: (kind, n, all) => { // [{ id, x, y, spots }] ; étal : seulement ceux qu'un marchand tient
      let L = list(kind, n);
      if (kind === 'stall') {
        const held = () => L.filter((o) => { const k = M.stall_keep.keeperAt(s, o.id), S = k >= 0 && k !== me && M.stall_site.stallAt(s, o.id); return S && M.stall_keep.tending(s, k, S) === 2; });
        M.state.setNpc(s, me, { ...keep, gridX: ax, gridY: ay }); let k = 0;
        while (k++ < 20000 && !(s.minute > 560 && s.minute < 900 && held().length >= Math.min(n, L.length))) { M.sim_core.simTick(s); s.events.length = 0; if (s.combat) { let q = 0; while (s.combat && q++ < 5000) M.combat.runAiTurn(s, s.combat.slots[s.combat.turn]); s.combat = null; } if (k % 600 === 0) M.state.setNpc(s, me, { ...keep, gridX: ax, gridY: ay }); }
        s.arrest = null; L = held();
      }
      return L.map((o) => { let sp = []; if (kind === 'stall') sp = M.stall_site.stallAt(s, o.id).front.map((f) => (Array.isArray(f) ? [f[0], f[1]] : [f.x, f.y])).filter((q) => !s.blocked(q[0], q[1]) && Math.max(Math.abs(q[0] - o.x), Math.abs(q[1] - o.y)) <= 1); else for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && !s.blocked(o.x + dx, o.y + dy)) sp.push([o.x + dx, o.y + dy]); if (kind === 'tree' || kind === 'rock') sp = sp.filter((q) => { M.state.setNpc(s, me, { gridX: q[0], gridY: q[1] }); const it = M.gameplay.findInteraction(s, {}); return it && it.kind === 'env' && it.x === o.x && it.y === o.y; }); // là où c'est bien lui que le bouton propose
        return { id: o.id, k: o.k, x: o.x, y: o.y, spots: all ? sp : sp.filter((q) => q[0] === o.x || q[1] === o.y).concat(sp).slice(0, 1) }; }).filter((o) => o.spots.length).slice(0, n);
    },
    held: (o) => { const k = M.stall_keep.keeperAt(s, o.id); return k < 0 ? '' : ` ; marchand ${M.stall_keep.tending(s, k) === 2 ? 'à son étal' : 'parti'} à ${s.minute / 60 | 0} h ${s.minute % 60}`; }, // un marchand parti manger : « Regarder l'étal » est le bon choix
    bare: () => { const e = s.ext[me]; for (const k of Object.keys(e.inv)) if (/hatchet|axe|pick/.test(k)) delete e.inv[k]; e.gear.weapon = 'fists'; }, // ni hache ni pioche
    film: () => { const L = a.__film = new Set(), id = setInterval(() => { const m = a.ctx.entityMeshes.get(M.state.getNpc(s, me, {}).entityId); if (m && m.userData.anim) L.add(m.userData.anim); }, 30); setTimeout(() => clearInterval(id), 40000); }, // tous les gestes joués depuis le toucher
    gest: () => { const m = a.ctx.entityMeshes.get(M.state.getNpc(s, me, {}).entityId), u = m && m.userData; return { work: M.work_act.activeWork(s, me) ? 1 : 0, anim: [...(a.__film || [])].join(' ') || (u && u.anim) || '' }; },
    put: (o, sp) => { // les passants à trois cases sont renvoyés (jamais le marchand de l'étal voisin) : sinon le bouton propose de leur parler
      const kp = M.stall_keep.keeperAt(s, o.id); for (let i = 0; i < s.npcCount; i++) { if (i === me || i === kp || M.stall_keep.tending(s, i) === 2) continue; const q = M.state.getNpc(s, i, {}); if (Math.abs(q.gridX - sp[0]) <= 3 && Math.abs(q.gridY - sp[1]) <= 3) M.state.setNpc(s, i, { gridX: q.gridX + 12, gridY: q.gridY + 12 }); }
      M.state.setNpc(s, me, { ...keep, gridX: sp[0], gridY: sp[1], hp: 50 }); s.minute = Math.max(560, Math.min(900, s.minute)); a.ctx.needsResync = true; a.move = null; const m = a.ctx.entityMeshes.get(M.state.getNpc(s, me, {}).entityId); if (m && m.userData.mv) m.userData.mv.yaw = Math.atan2(o.x - sp[0], o.y - sp[1]); },
    mark: (o) => { // écart entre le marqueur et le milieu de l'emprise du modèle dessiné
      const I = a.ia, O = M.movables.objAt(s, o.x, o.y), c = O && O.cat, T = c ? { k: c.k, x: O.x + c.fx - c.hx, y: O.y + c.fy - c.hy, rot: c.rot, sx: c.sx, sz: M.foot.footOf.sz(c.k, c.sx) } : M.thing_at.thingAt(s, o.x, o.y), F = T && M.foot.footOf.any(T.k), it = I && I.it, R = I.mk ? I.mk.ring : I.ring; let gap = -1;
      if (F) { const cx = (F.x0 + F.x1) / 2 * T.sx, cz = (F.z0 + F.z1) / 2 * T.sz, c = Math.cos(T.rot), n = Math.sin(T.rot); gap = +Math.hypot(R.position.x - T.x * 2 - cx * c - cz * n, R.position.z - T.y * 2 + cx * n - cz * c).toFixed(2); }
      return { it: it && [it.kind, it.sub, it.x, it.y, it.label], on: R.visible, gap };
    },
    open: () => { const D = a.dlg, W = document.querySelector('.win-body'), R = W && W.closest('.hidden'); return { dlg: D && D.src ? (D.idx >= 0 ? 'habitant ' + D.src.title : 'menu ' + D.src.title) : '', win: W && !R && W.childElementCount ? (W.innerText || '').replace(/\s+/g, ' ').slice(0, 40) : '', loot: a.lootUi && a.lootUi.box ? a.lootUi.box.title : '', toast: a.hud && a.hud.toast && a.hud.toast.classList.contains('on') ? a.hud.toast.textContent : '' }; },
    shut: () => { return Promise.all([import('./src/ui_dialog.js'), import('./src/ui_menus.js'), import('./src/ui_loot.js')]).then(([D, W, L]) => { D.closeDialog(a); W.openWindow(a, null); if (a.lootUi && a.lootUi.box) L.closeLootWindow(a); }); }
  };
}, at);
const touch = async (sel, text) => { // un vrai doigt : posé et levé au milieu du bouton
  const p = await P.evaluate(([sel, text]) => { const b = [...document.querySelectorAll(sel)].find((x) => x.offsetParent !== null || getComputedStyle(x).position === 'fixed' ? !text || x.textContent.includes(text) : false); if (!b) return null; const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, t = document.elementFromPoint(x, y); return r.width ? [x, y, b === t || b.contains(t) ? '' : (t && (t.className || t.tagName)) + ''] : null; }, [sel, text]);
  if (!p) return 'bouton absent'; if (p[2]) return 'bouton couvert par ' + p[2];
  await P.touchscreen.tap(p[0], p[1]); return '';
};
try {
  for (const K of kinds) {
    const [kind, q] = K.split('@'); await P.evaluate((q) => window.__use.at(q), q ? q.split(',').map(Number) : at);
    const L = await P.evaluate(([k, n, all]) => window.__use.find(k, n, all), [kind, n, all]);
    say(kind, L.length); if (!L.length) { console.log(`${kind} : aucun à 40 cases de ${q || at}`); continue; }
    for (const o of L) for (const sp of o.spots) for (const way of by) {
      await P.evaluate(([o, sp]) => window.__use.shut().then(() => window.__use.put(o, sp)), [o, sp]);
      const name = `${kind}-${o.id}-${sp[0] - o.x}_${sp[1] - o.y}-${way}`; await sleep(3000); await openEyes(P);
      if (BARE[kind]) await P.evaluate(() => window.__use.bare());
      await P.evaluate(([o, sp]) => window.__use.put(o, sp), [o, sp]); await sleep(1200);
      say('devant', o.x, o.y); const m = await P.evaluate((o) => window.__use.mark(o), o), mine = m.it && m.it[2] === o.x && m.it[3] === o.y;
      if (dir) await shot(P, path.join(dir, name + '-1.png'));
      if (BARE[kind]) await P.evaluate(() => window.__use.film());
      const e = [await touch(way === 'tag' ? '.ia-tag' : way === 'grip' ? '.grip-b' : '.joy-act')]; await sleep(900);
      const mid = await P.evaluate(() => window.__use.open());
      if (way !== 'grip' && mid.dlg.startsWith('menu')) { let q = ''; for (let j = 0; j < 8 && (q = await touch('.ch button', PICK[kind])); j++) await sleep(700); if (q) q += ' (choix offerts : ' + await P.evaluate((o) => [...document.querySelectorAll('.ch button')].map((b) => b.textContent.trim()).join(' / ') + window.__use.held(o), o) + ')'; e.push(q); await sleep(1500); } else await sleep(600);
      const r = await P.evaluate(() => window.__use.open()), ok = !!((r.dlg && !r.dlg.startsWith('menu')) || r.win || r.loot);
      if (BARE[kind]) await sleep(2500);
      if (BARE[kind]) { if (dir) await shot(P, path.join(dir, name + '-2.png')); else await sleep(9000); // le geste ne part qu'une fois le héros arrivé au pied de l'arbre
        const q = await P.evaluate(() => window.__use.gest()), clean = !q.work && !/chop|mine|loot|gather|hammer|pick|saw/.test(q.anim), told = /Il te faut/.test(r.toast); if (mine && (!clean || !told || m.gap > 0.35)) bad++; console.log(`${mine && (!clean || !told) ? '✗' : '·'} ${name} case ${o.x},${o.y} marqueur ${m.on ? (m.gap < 0 ? 'sans gabarit' : m.gap + ' m') : 'éteint'}${mine ? '' : ' (cible : ' + (m.it ? m.it.join(' ') : 'rien') + ')'} → geste « ${q.anim} »${q.work ? ', ouvrage en cours' : ''}, bandeau « ${r.toast} »${e.filter(Boolean).length ? ' [' + e.filter(Boolean) + ']' : ''}`); continue; }
      if (dir) await shot(P, path.join(dir, name + '-2.png'));
      if (mine && (!ok || m.gap > 0.35)) bad++;
      console.log(`${mine && !ok ? '✗' : '·'} ${name} case ${o.x},${o.y} marqueur ${m.on ? (m.gap < 0 ? 'sans gabarit' : m.gap + ' m') : 'éteint'}${mine ? '' : ' (cible : ' + (m.it ? m.it.join(' ') : 'rien') + ')'} → ${ok ? 'ouvert' : 'RIEN'} ${JSON.stringify(r)}${e.filter(Boolean).length ? ' [' + e.filter(Boolean) + ']' : ''}`);
    }
  }
} finally { if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.join('\n  ')); await g.close(); }
console.log(`${bad} à revoir, fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(bad || g.errors.length ? 2 : 0);
