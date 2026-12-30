// tools/lib/fight_page.js — Combat joué dans la page du jeu (texte injecté tel quel par tools/pw/fight.mjs et tools/wk/fight.py).
// Pose window.__fightKit : start() lance une partie depuis le titre (WebKit) ; setup(o) prépare les dés et le rythme ; spawn() met
// une bête au contact du héros avec ses compagnons (recrues : ext.follow) ; play() joue une action du héros quand c'est son tour ;
// pts() donne où toucher l'écran (bête, cases, boutons) pour jouer au doigt (fight.mjs --ui).
// window.__fight : compteurs (combats, coups, critiques, attaques d'opportunité) et journal des dernières actions.
(function () {
  if (window.__fightKit) return;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, ms, what) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('délai dépassé : ' + what); await sleep(250); } };
  const mod = (n) => import('./src/' + n + '.js');
  const W = window.__fight = { n: 0, hit: 0, crit: 0, opp: 0, k: 7, last: [], o: {} };
  const note = (x) => { W.last.push(x); if (W.last.length > 12) W.last.shift(); try { window.webkit.messageHandlers.log.postMessage('ÉTAPE\u0001' + x); } catch (e) { /* Chromium : pas de canal WebKit */ } };
  window.__fightKit = {
    async start() { // titre -> création -> partie (ce que fait tools/pw/lib.openGame, sans Playwright)
      await until(() => document.getElementById('create'), 180000, 'titre'); note('titre');
      window.__app = (await mod('main')).appState;
      await until(() => window.__app.intro, 180000, 'titre branché'); note('titre branché');
      document.getElementById('create').click();
      await until(() => document.getElementById('begin'), 300000, 'création'); note('création');
      const V = await mod('wake_view'); V.WAKEV.d = 0.05; V.WAKEV.wait = 0;
      document.getElementById('begin').click();
      await until(() => window.__app.running && !window.__app.creating && window.__app.ctx, 600000, 'partie'); note('partie'); window.__app.sceneOff = true; // pas de caméra contemplative : personne ne touche l'écran
      for (let k = 0; k < 2; k++) { await sleep(1500); for (let i = 0; i < 900 && V.closeEyes.open(); i++) V.stepWake(window.__app, 0.05); }
      for (let i = 0; i < 3; i++) V.stepWake(window.__app, 60);
      return 'partie lancée';
    },
    async setup(o) {
      const app = window.__app, s = app.state; W.o = o || {};
      if (W.o.crit) { const r0 = s.rng; s.rng = () => { const v = r0(); return v < 0.3 ? v * 0.12 : v; }; } // dés pipés : coups portés et critiques fréquents
      const F = W.F = await mod('combat_flow'); W.S = await mod('state'); for (const k in F.PACE) F.PACE[k] *= W.o.pace || 0.35;
      const push = Array.prototype.push;
      for (const L of [s.events, s.eventsSpare]) L.push = function (...a) { for (const e of a) { if (e.t === 'hit') { W.hit++; if (e.crit) W.crit++; } if (e.t === 'react' && e.k === 'opp') W.opp++; } return push.apply(this, a); };
      if (W.o.at) { const S = await mod('state'); S.setNpc(s, s.playerIdx, { gridX: W.o.at[0], gridY: W.o.at[1] }); app.ctx.needsResync = true; }
      return 'prêt';
    },
    async spawn() { // une bête au contact, deux compagnons (recrues armées) de l'autre côté
      const [S, C, D] = await Promise.all([mod('state'), mod('combat'), mod('data_world')]), s = window.__app.state, FL = D.MATH_CAPS.FLAGS;
      const p = S.getNpc(s, s.playerIdx, {}), sp = (n) => S.dispatchIntent(s, { type: 'spawn', npc: n }), o = W.o;
      W.foe = sp({ gridX: p.gridX + 1, gridY: p.gridY, faction: 3, bitFlags: FL.BEAST | FL.HOSTILE, beastVar: o.beast ?? 2, stage: 1 + (W.n % 2), hp: 160, maxHp: 160, level: 6, ageLife: 3 });
      const arms = ['sword_iron', 'spear_iron', 'axe_iron', 'dagger_iron', 'fists'];
      for (let k = 0; k < (o.allies ?? 2); k++) {
        const a = sp({ gridX: p.gridX - 1, gridY: p.gridY - 1 + 2 * k, faction: 0, level: 5, ageLife: 3 }), e = s.ext[a] || (s.ext[a] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
        e.follow = 1; if (o.known) (await mod('kin_know')).noteTalk(s, a, 'who'); e.gear = e.gear || {}; e.gear.weapon = arms[(W.n + k) % arms.length]; e.inv = e.inv || {}; e.inv.bandage = 1; // known : le héros sait leur nom (recrutés en parlant)
      }
      S.setNpc(s, s.playerIdx, { hp: S.getNpc(s, s.playerIdx, {}).maxHp }); C.enterCombat(s, s.playerIdx); W.n++; note('combat ' + W.n);
      return W.n;
    },
    async play() { // une action du héros à son tour : frapper, coup de pied, s'éloigner (attaque d'opportunité), finir le tour
      const [S, F, C] = await Promise.all([mod('state'), mod('combat_flow'), mod('combat')]), app = window.__app, s = app.state;
      if (!s.combat) return 'fin';
      if (!F.myTurn(app) || !app.cflow || app.cflow.phase !== 'play' || app.cflow.queue || app.cflow.todo) return 'attente';
      const p = S.getNpc(s, s.playerIdx, {}), r = (W.k = (Math.imul(W.k, 1103515245) + 12345) >>> 0) / 4294967296, f = W.foe;
      if (r < 0.3) { F.combatMoveTo(app, p.gridX + (r < 0.15 ? -2 : 2), p.gridY + (r < 0.07 || r > 0.22 ? 1 : -1)); note('pas'); return 'pas'; }
      if (r < 0.8) { F.combatApproach(app, f, { kind: 'attack', targetIdx: f, part: ((r * 60) | 0) % 6 }); note('coup'); return 'coup'; }
      if (r < 0.9) { F.combatApproach(app, f, { kind: 'attack', targetIdx: f, part: 0, limb: 'kick' }); note('pied'); return 'pied'; }
      if (s.combat.sfm) import('./src/sf_flow.js').then((Q) => Q.sfAnswer(app, 'wait')); else C.endTurn(s); note('fin de tour'); return 'fin de tour'; // Le Souffle : il laisse passer
    },
    pts() { // au doigt (tools/pw/fight.mjs --ui) : écran (px CSS) de la bête, des cases autour du héros, des boutons du combat visibles
      const app = window.__app, s = app.state, ctx = app.ctx, S = W.S, c = ctx.canvas.getBoundingClientRect(), out = { turn: 0, foe: null, cells: [], btns: [] };
      const pr = (x, y, z) => { const v = ctx.camera.position.clone().set(x, y, z).project(ctx.camera); return v.z < 1 && Math.abs(v.x) < 0.92 && Math.abs(v.y) < 0.9 ? [Math.round(c.left + (v.x * 0.5 + 0.5) * c.width), Math.round(c.top + (-v.y * 0.5 + 0.5) * c.height)] : null; };
      const F = W.F, p = S.getNpc(s, s.playerIdx, {}), hm = ctx.entityMeshes.get(p.entityId), hy = hm ? hm.position.y : 0;
      out.turn = s.combat && F.myTurn(app) && app.cflow && app.cflow.phase === 'play' && !app.cflow.queue && !app.cflow.todo ? 1 : 0;
      if (W.foe >= 0) { const n = S.getNpc(s, W.foe, {}), m = ctx.entityMeshes.get(n.entityId); if (m && n.bitFlags & 1) out.foe = pr(m.position.x, m.position.y + 0.8, m.position.z); }
      for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) if (dx || dy) { const q = pr((p.gridX + dx) * 2, hy, (p.gridY + dy) * 2); if (q) out.cells.push(q); }
      for (const b of document.querySelectorAll('.hud-cluster button, .hud-wield, .anat button, .sq-panel button, .sq-pick button, [class*="wheel"] button')) {
        const r = b.getBoundingClientRect(); if (!r.width || !r.height || b.disabled || getComputedStyle(b).visibility === 'hidden' || r.right < 0 || r.left > innerWidth || r.bottom < 0 || r.top > innerHeight) continue;
        out.btns.push([((b.classList.contains('hud-wield') ? 'wield ' : '') + (b.textContent || b.className)).trim().slice(0, 24), Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]);
      }
      return JSON.stringify(out);
    },
    async poke() { // le même geste au doigt, joué dans la page (WebKit : pas de vrai toucher) ; fight.mjs --ui touche l'écran pour de bon
      const P = JSON.parse(this.pts()), c = window.__app.ctx.canvas, r = (W.k = (Math.imul(W.k, 1103515245) + 12345) >>> 0) / 4294967296, pick = (a) => a[((r * 7919) % 1) * a.length | 0];
      if (!P.turn) return 'attente'; if (W.seen !== W.n) { W.seen = W.n; note(`doigt : ${P.foe ? 'bête ' + P.foe : 'bête hors écran'}, ${P.cells.length} cases, boutons ${P.btns.map((b) => b[0].slice(0, 8)).join('|')}`); }
      const ev = (type, q) => c.dispatchEvent(new PointerEvent(type, { clientX: q[0], clientY: q[1], pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true }));
      const tap = async (q) => { ev('pointerdown', q); await sleep(60); ev('pointerup', q); }, press = (q) => { const e = document.elementFromPoint(q[0], q[1]); if (e) (e.closest('button') || e).click(); };
      if (r < 0.3 && P.foe) { await tap(P.foe); await sleep(500); await tap(P.foe); note('doigt : viser puis frapper'); return 'viser'; }
      if (r < 0.45 && P.foe) { ev('pointerdown', P.foe); await sleep(800); ev('pointerup', P.foe); await sleep(500); const z = [...document.querySelectorAll('.anat button')]; if (z.length) { const b = pick(z); b.click(); note('doigt : appui long, ' + (b.textContent || '').slice(0, 12)); } else note('doigt : appui long sans silhouette'); return 'appui'; }
      if (r < 0.6 && P.cells.length) { const q = pick(P.cells); await tap(q); await sleep(500); await tap(q); note('doigt : case'); return 'case'; }
      if (!P.btns.length) return 'rien'; const b = r < 0.68 ? P.btns.find((x) => /Fin tour|Finir/.test(x[0])) || pick(P.btns) : pick(P.btns); press([b[1], b[2]]); note('doigt : bouton ' + b[0].slice(0, 16)); return 'bouton';
    },
    wield() { const b = document.querySelector('.hud-wield'); if (!b || b.hidden || !b.getClientRects().length) return 0; b.click(); note('dégainer'); return 1; },
    sum() { return JSON.stringify({ combats: W.n, coups: W.hit, critiques: W.crit, opportunite: W.opp, dernier: W.last.slice(-6) }); }
  };
})();
