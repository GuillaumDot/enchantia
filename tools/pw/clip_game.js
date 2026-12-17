// tools/pw/clip_game.js — node tools/pw/clip.mjs --game (servi sous /__clipgame.js) : ce qui se traverse dans la VRAIE chaîne du jeu,
// pas sur une pose de clip posée à la main. gfx_human.buildHumanModel -> human_anim.upgradeHuman (anim_flow, retouches ANIM_HOOKS,
// prises gfx_grip, capsules gfx_caps), objets montés par gfx_carry (show) puis dégainés et rengainés par leur geste (swap ; l'objet
// change de main à l'événement du clip, tick), LOD1 chargé et remonté quand le corps s'éloigne, rangement des habits rendu par le
// Worker en cours de route (le rapide d'abord : étape « rapide »). Chaque étape est mesurée à plusieurs instants : arêtes qui se
// traversent là où ça se voit (clip_core), objet tenu loin de la main, objet porté qui flotte, étoffe étirée.
// Scénario : { t, look, carry: { w, sh, bag, roll, quiv, lit }, steps: [[étape, secondes, mesures]] } ; étapes : repos, marche, course,
// sprint, accroupi, couché, garde, dégainer, rengainer, lod1, lod0, ou un geste de anim_lib (slash_back, sit_down, hoe…).
export const SCEN = [
  { t: 'tunique + cape + épée', look: { over: 'tunic', cloak: 0x3a3430 }, carry: { w: 'sword_iron' },
    steps: [['repos', 1, 2], ['marche', 1.2, 3], ['course', 1, 2], ['dégainer', 1.5, 5], ['garde', 0.8, 2], ['slash_back', 0.9, 3], ['rengainer', 1.5, 5], ['lod1', 1, 1], ['marche', 1, 2], ['lod0', 1, 1]] },
  { t: 'mailles + tabard + cape + espadon au dos', look: { armor: 2, over: 'tabard', cloak: 0x5a2020 }, carry: { w: 'greatsword_iron' },
    steps: [['repos', 1, 2], ['marche', 1.2, 3], ['dégainer', 1.6, 5], ['garde', 0.8, 2], ['rengainer', 1.6, 5], ['accroupi', 1.2, 2]] },
  { t: 'gambison femme + épée + bouclier', look: { sex: 1, armor: 1 }, carry: { w: 'sword_iron', sh: 'shield_wood' },
    steps: [['repos', 1, 2], ['dégainer', 1.6, 5], ['garde', 0.8, 2], ['block', 0.8, 2], ['dodge_back', 0.8, 2], ['rengainer', 1.6, 5]] },
  { t: 'gilet + arc + carquois', look: { over: 'vest', armor: 1 }, carry: { w: 'bow_wood', quiv: 1 }, steps: [['marche', 1.2, 3], ['dégainer', 1.4, 4], ['rengainer', 1.4, 4]] },
  { t: 'robe + cape + sac', look: { over: 'robe', cloak: 0x3a4a30 }, carry: { bag: 2 },
    steps: [['repos', 1, 1], ['sit_down', 2.5, 3], ['repos', 1.5, 1], ['lie_down', 2.5, 2], ['repos', 1.5, 1], ['die_kneel', 2.5, 2]] },
  { t: 'tablier + houe', look: { over: 'apron', tool: 'hoe' }, steps: [['hoe', 1.6, 4], ['dig', 1.6, 3], ['pickup_low', 1.4, 3], ['carry_front', 1.2, 2]] },
  { t: 'gros, haillons + baluchon + bâton', look: { over: 'rags', fat: 240, tool: 'stick' }, carry: { roll: 1 }, steps: [['marche', 1.2, 3], ['sprint', 1.2, 3], ['fall_air', 0.8, 2], ['crouch_walk', 1, 2]] }
];

export async function run({ WHERE, ALL, SEAMS, HAIR, SYNC, NOCAPS, NOARM, ONLY = '' }) {
  const im = (p) => import(p), [THREE, GH, HA, NL, W8, GC, CA, CL, GG, CC, CUT, GL] = await Promise.all(['./vendor/three.module.min.js', './src/gfx_human.js', './src/human_anim.js',
    './src/npc_look.js', './src/wear.js', './src/gfx_carry.js', './src/carry.js', './src/carry_links.js', './src/gfx_grip.js', '/__clipcore.js', '/__cut.js', './src/gfx_layers.js'].map(im));
  await im('./src/anim_touch.js'); await im('./src/anim_inert.js'); if (!NOARM) await im('./src/arm_clear.js'); CL.linkCarry('arms', await im('./src/arms.js'));
  const CP = NOCAPS ? null : await im('./src/gfx_caps.js'), CK = CP && await im('./src/cloth_caps.js'), core = CC.makeCore(THREE, CUT, { ALL, SEAMS, HAIR, push: CK ? CC.makePush(CK) : null });
  GL.fitRig.sync = !!SYNC;
  const scene = new THREE.Scene(), dt = 1 / 30, out = [], wait = () => new Promise((r) => setTimeout(r, 15));
  const MOVE = { repos: [0, 0], marche: [1.4, 0], course: [4, 0], sprint: [6, 0], accroupi: [0, 1], couché: [0, 2] };
  for (const o of SCEN.filter((x) => !ONLY || new RegExp(ONLY).test(x.t))) {
    const k = out.length, L = { ...NL.deriveNpcLook({ entityId: 31 + k, bitFlags: 512, faction: 1, level: 3, ageLife: 3 }, { cls: 5, town: 0, sex: (o.look && o.look.sex) | 0 }),
      head: 'none', back: 'none', tool: null, weapon: null, off: null, cloak: 0, armor: 0, over: 'none', ...o.look };
    W8.wearLook(L); if (o.carry) { L.back = 'none'; L.weapon = null; L.off = null; }
    const mesh = GH.buildHumanModel(L), u = mesh.userData; u.look = L; u.entityId = 31 + k; u.lodNear = true; u.age = 3; scene.add(mesh);
    if (!(await HA.upgradeHuman(mesh))) { out.push({ t: o.t, err: 'pas de modèle' }); continue; }
    const cy = o.carry || {}, A = cy.w ? CA.armInfo(cy.w) : null, S = cy.sh ? CA.shieldInfo(cy.sh) : null;
    const c = { kid: 0, wk: A ? cy.w : '', w: A ? A.base : '', at: A ? A.at : '', two: A ? A.two : false, sheath: A ? A.sheath : 0, len: A ? A.len : 0, sh: S ? cy.sh : '', shAt: S ? S.at : '',
      lit: cy.lit | 0, bag: cy.bag | 0, roll: cy.roll | 0, quiv: cy.quiv | 0, belt: [], long: [], top: '', kg: 0 };
    if (o.carry) await GC.stepCarryGfx.show(mesh, c, 0);
    const R = u.rig, row = { t: o.t, steps: [] };
    const frame = async () => {
      R.update(dt, mesh); if (GG.stepGrip.one) GG.stepGrip.one(mesh, dt); GC.stepCarryGfx.tick(mesh, dt);
      while (R.loading) { await wait(); } // LOD1 en route (human_anim.loadLod)
      mesh.updateMatrixWorld(true); if (CP) CP.capsFrame();
    };
    const measure = (st) => {
      const Lk = R.lods[R.cur], root = Lk.root, pm = root.userData.pm || {}, G = { corps: [] }, seen = new Set(), vis = (m) => { for (let x = m; x; x = x.parent) if (!x.visible) return false; return true; };
      root.traverse((m) => { if (m.isMesh && vis(m) && m.geometry.attributes._tuck && m.geometry.attributes._tuck.getX(0) > 0.5) G.corps.push(m); });
      for (const key in pm) { const l = []; for (const x of pm[key]) if (x.traverse) x.traverse((m) => { if (m.isMesh && vis(m)) { l.push(m); seen.add(m); } }); if (l.length) G[key.replace(/^hm_/, '')] = l; }
      const put = (key, obj) => obj.traverse((m) => { if (m.isMesh && vis(m) && !seen.has(m)) { seen.add(m); (G[key] = G[key] || []).push(m); } });
      for (const nm of ['Socket_HandR', 'Socket_HandL']) if (Lk.sock[nm]) put('porté main', Lk.sock[nm]);
      for (const ob of (u.carryS && u.carryS.objs) || []) put(ob.parent && /Hips/.test(ob.parent.name) ? 'porté hanches' : 'porté dos', ob);
      const P = core.measure(G, L.tk, root, WHERE), cloth = Object.keys(G).filter((x) => !/^corps|^porté|^tool_/.test(x)).flatMap((x) => G[x]);
      if (/gainer/.test(st.s)) for (const key in P) if (/corps:main/.test(key) && /porté (hanches|dos)/.test(key)) delete P[key]; // la main sur l'objet rangé : contact voulu
      for (const key in P) { const q = st.pairs[key] || (st.pairs[key] = { n: 0, h: null }); if (P[key].n > q.n) { q.n = P[key].n; q.h = P[key].h; } }
      if (G['porté main']) st.grip = Math.max(st.grip, core.gapTo(G['porté main'], G.corps, L.tk));
      for (const key of ['porté dos', 'porté hanches']) if (G[key]) st.float = Math.max(st.float, core.gapTo(G[key], G.corps.concat(cloth), L.tk));
      if (G['porté hanches'] && !/gainer/.test(st.s)) { const bo = (n) => Lk.root.getObjectByName(n).getWorldPosition(new THREE.Vector3()), W = G['porté hanches'].map((m) => core.world(m, null)); // bras le plus près de ce qui pend à la hanche (arm_clear)
        for (const sd of ['L', 'R']) { const e = bo('LowerArm_' + sd), h = bo('Hand_' + sd), ab = h.clone().sub(e), l2 = ab.lengthSq(); for (const w of W) for (let i = 0; i < w.length; i += 3) { const p = new THREE.Vector3(w[i], w[i + 1], w[i + 2]), t = Math.max(0, Math.min(1, p.clone().sub(e).dot(ab) / l2)); st.near = Math.min(st.near, p.distanceTo(e.clone().addScaledVector(ab, t))); } }
        st.arm = Math.max(st.arm, (u.armClr && Math.max(u.armClr.L, u.armClr.R)) || 0); }
      for (const key of Object.keys(G)) if (!/^corps|^porté|^tool_/.test(key)) { const x = core.stretch(G[key], L.tk); if (x > st.stretch) { st.stretch = x; st.sk = key; } }
    };
    const quick = { s: 'rapide', pairs: {}, grip: 0, float: 0, stretch: 1, lod: R.cur, near: 9, arm: 0 }; for (let f = 0; f < 4; f++) await frame(); measure(quick); row.steps.push(quick); // avant le retour du Worker
    await GL.fitRig.idle();
    for (const [s, sec, n] of o.steps) {
      const st = { s, pairs: {}, grip: 0, float: 0, stretch: 1, lod: 0, near: 9, arm: 0 }, mv = MOVE[s];
      if (mv) { u.spd = mv[0]; u.post = mv[1]; u.fight = 0; u.guard = null; } else if (s === 'garde') { u.spd = 0; u.fight = 1; u.guard = /great/.test(c.w) ? 'guard_heavy' : 'guard_blade'; }
      else if (s === 'dégainer' || s === 'rengainer') GC.stepCarryGfx.swap(mesh, s === 'dégainer' ? 1 : 0); else if (s === 'lod1' || s === 'lod0') u.lodNear = s === 'lod0';
      else { u.spd = 0; u.fight = 0; u.guard = null; if (R.has(s)) R.play(mesh, s); else st.err = 'geste absent'; }
      const N = Math.round(sec / dt), at = new Set(Array.from({ length: n }, (_, j) => Math.round(((j + 1) * N) / (n + 1))));
      for (let f = 1; f <= N; f++) { await frame(); if (at.has(f)) measure(st); }
      if (s === 'lod1' || s === 'lod0') { await GL.fitRig.idle(); await frame(); measure(st); }
      st.lod = R.cur; row.steps.push(st);
    }
    scene.remove(mesh); out.push(row);
  }
  return { out, game: 1 };
}
