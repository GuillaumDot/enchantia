#!/usr/bin/env node
// tools/pw/clip.mjs — Ce qui se traverse sur un humain riggé habillé et chargé (cape, robe, tablier, tabard, sacs, bretelles, armes
// portées, outils en main), en mouvement : pose chaque tenue dans plusieurs instants de clips (repos, marche, course, travail, assis…),
// avec la cape balancée comme en jeu (human_anim.capeSway), le corps rentré sous l'étoffe (uTk de gfx_cloth) et l'étoffe ressortie
// des capsules des os (cloth_caps.js, comme le shader), puis compte les arêtes d'une pièce qui percent les triangles d'une autre LÀ OÙ
// ÇA SE VOIT (layer_cut.seenAt). Ce qui se croise sous une étoffe fermée, un membre qui sort par le bout d'une pièce (layer_cut.capsOf),
// la couture de ce que gfx_layers ne dessine plus (peau sous l'habit fermé) ne comptent pas. Rien n'est rendu : tout est mesuré
// (tools/pw/clip_core.js). Les DEUX LOD, l'ajustement fini rendu par le Worker (layer_job.js) comme en jeu.
//   node tools/pw/clip.mjs                          tenues par défaut, LOD0 et LOD1, une ligne par paire qui se traverse
//   node tools/pw/clip.mjs --game [--only épée]      la vraie chaîne du jeu, scénarios (dégainer, rengainer, LOD1, Worker) : clip_game.js ; --noarm
//                                                   sans arm_clear (avant/après)
//   node tools/pw/clip.mjs --json out.json          résultats bruts (avant/après : --root /tmp/base)
//   node tools/pw/clip.mjs --looks looks.json       [{ "t": "titre", "over": "robe", "cloak": 1, "tool": "staff", "carry": { "bag": 2 }, … }]
//   node tools/pw/clip.mjs --only 'robe' --min 3     filtre sur le titre ; n'affiche que les paires d'au moins 3 arêtes
//   --lod 0 | 1 | 01 (défaut 01) ; --set full : tous les clips du mixer (accroupi, assis, couché, attaques, parade, ramasser, porter,
//   forge, chute, mort…) ; --pose 'idle|walk' instants choisis (bind = pose de liaison) ; --morphs : chaque tenue aussi grosse, maigre,
//   âgée, femme ; --sync : ajustement sur place (sans Worker) ; --quick : le rangement rapide, celui qu'on voit avant le retour du
//   Worker (--lod 0 pour qu'il soit sûr : sans rendre la main entre la fabrication et la mesure) ;
//   --hair : cheveux et barbe comptés (exclus par défaut) ; --nocaps : sans les capsules (avant/après) ; --where où (hauteur, devant/dos, côté) ; --all compte aussi les traversées cachées
//   et les sorties par les bouts ; --seams compte aussi les coutures (bord de ce qu'un habit fermé couvre).
// carry = spécification de carry.carryOf (bag 1-5, roll, quiv, wk/w/at, sh/shAt, belt, long, top) montée par gfx_carry (layout).
// Aussi : écart LOD0/LOD1 de chaque pièce dans la même pose (boîte englobante, cm) et poussée des capsules au repos (gonflement, mm).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { launch, serve } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; }, flag = (k) => (argv.includes(k) ? (argv.splice(argv.indexOf(k), 1), 1) : 0);
const HAIR = flag('--hair'), ALL = flag('--all'), SEAMS = flag('--seams'), WHERE = flag('--where'), SYNC = flag('--sync'), QUICK = flag('--quick'), NOCAPS = flag('--nocaps'), MORPHS = flag('--morphs'), GAME = flag('--game'), NOARM = flag('--noarm');
const ROOT = opt('--root'), LOOKS = opt('--looks'), JSONOUT = opt('--json'), ONLY = opt('--only', ''), MIN = +opt('--min', 1), POSE = opt('--pose', ''), LOD = opt('--lod', '01'), SET = opt('--set', 'base');
const HERE = path.dirname(fileURLToPath(import.meta.url)), SW = { wk: 'sword_iron', w: 'sword', at: 'hip', sheath: 1 }, BOW = { wk: 'bow_wood', w: 'bow', at: 'bowback', quiv: 1 }, GS = { wk: 'greatsword_iron', w: 'greatsword', at: 'back', two: 1 };
export const DEF = [
  { t: 'robe + cape', over: 'robe', cloak: 0x3a3430 }, { t: 'robe + bâton', over: 'robe', tool: 'staff' }, { t: 'robe femme + cape + lanterne', sex: 1, over: 'robe', cloak: 0x3a3430, tool: 'lantern' },
  { t: 'gros, robe + cape', fat: 240, over: 'robe', cloak: 0x3a3430 }, { t: 'tablier + houe', over: 'apron', tool: 'hoe' }, { t: 'tablier + marteau', over: 'apron', tool: 'hammer', bare: 1 },
  { t: 'gros, tablier + houe', fat: 240, over: 'apron', tool: 'hoe' }, { t: 'tabard mailles + cape', armor: 2, over: 'tabard', cloak: 0x5a2020 }, { t: 'tabard plates + cape', armor: 3, over: 'tabard', cloak: 0x5a2020 },
  { t: 'tunique + cape + sac', over: 'tunic', cloak: 0x3a4a30, carry: { bag: 2 } }, { t: 'gilet + cape + ballot', over: 'vest', cloak: 0x3a4a30, carry: { bag: 3, roll: 1 } },
  { t: 'haillons + sac en peau', over: 'rags', carry: { bag: 5 } }, { t: 'tunique + cape + sac en peau', over: 'tunic', cloak: 0x3a4a30, carry: { bag: 5, roll: 1 } }, { t: 'robe + sac en peau', over: 'robe', carry: { bag: 5 } },
  { t: 'tablier + hotte', over: 'apron', carry: { bag: 4 } }, { t: 'robe + besace', over: 'robe', carry: { bag: 1 } }, { t: 'cape + arc + carquois', over: 'vest', armor: 1, cloak: 0x3a4a30, carry: BOW },
  { t: 'cape fourrure + carquois', over: 'vest', armor: 1, cloak: 0x4a3a2c, fur: 1, carry: BOW }, { t: 'espadon au dos + cape', armor: 2, over: 'tabard', cloak: 0x3a3430, carry: GS },
  { t: 'bouclier au dos + cape', armor: 1, cloak: 0x3a3430, carry: { sh: 'shield_wood', shAt: 'back' } }, { t: 'haillons + baluchon + bâton', over: 'rags', tool: 'stick', carry: { roll: 1 } },
  { t: 'épée à la hanche + robe', over: 'robe', carry: SW }, { t: 'épée à la hanche + tunique + cape', over: 'tunic', cloak: 0x3a3430, carry: SW }, { t: 'gilet + lanterne + cape', over: 'vest', tool: 'lantern', cloak: 0x3a3430 },
  { t: 'gros, tunique + sac', fat: 240, over: 'tunic', carry: { bag: 2 } }, { t: 'tabard + sac', armor: 2, over: 'tabard', carry: { bag: 2 } }, { t: 'robe + sac', over: 'robe', carry: { bag: 2 } },
  { t: 'gambison femme + épée', sex: 1, armor: 1, carry: SW }, { t: 'mailles femme + tabard', sex: 1, armor: 2, over: 'tabard' },
  { t: 'cheveux longs + gambison femme', sex: 1, armor: 1, hair: { style: 'long', color: 0x5a3a20 } }, { t: 'queue + cape', sex: 1, over: 'tunic', cloak: 0x3a4a30, hair: { style: 'pony', color: 0x2a2018 } },
  { t: 'hirsute + cape fourrure', over: 'vest', cloak: 0x4a3a2c, fur: 1, hair: { style: 'wild', color: 0x3a2a1a } }, { t: 'cheveux longs + mailles + tabard', armor: 2, over: 'tabard', hair: { style: 'long', color: 0x2a2018 } }
];
const MORPH = [['gros', { fat: 240 }], ['maigre', { fat: 50 }], ['âgé', { old: 1 }], ['femme', { sex: 1 }]];
// [clip, instant (0-1), balancement de la cape] ; walk@0.35 cape à 0.55 : la course (même clip, plus vite)
const BASE = [['bind', 0, 0], ['idle', 0.3, 0.05], ['walk', 0.1, 0.32], ['walk', 0.6, 0.32], ['walk', 0.35, 0.55], ['work_homemaker', 0.4, 0.05], ['talk', 0.5, 0.05], ['sit_ground', 0.5, 0.35]];
const FULL = BASE.concat([['crouch', 0.5, 0.05], ['sit_tavern', 0.5, 0.35], ['sleep_curled', 0.5, 0.05], ['prone', 0.5, 0.05], ['attack_sword', 0.45, 0.2], ['attack_axe', 0.5, 0.2], ['attack_spear', 0.5, 0.2],
  ['parry', 0.5, 0.1], ['guard', 0.5, 0.05], ['swing', 0.5, 0.2], ['loot_chest', 0.5, 0.05], ['carry_wounded', 0.5, 0.2], ['forge_hammer', 0.5, 0.05], ['interact_door', 0.5, 0.05], ['flinch_back', 0.5, 0.2],
  ['flee_cower', 0.5, 0.05], ['hold_lantern', 0.5, 0.05], ['cast_spell', 0.5, 0.1], ['death_fall_1', 0.9, 0.05], ['wake', 0.3, 0.05]]);
const POSED = (SET === 'full' ? FULL : BASE).filter((p) => (POSE ? new RegExp(POSE).test(p[0] + '@' + p[1]) : p[0] !== 'bind'));
let looks = (LOOKS ? JSON.parse(fs.readFileSync(LOOKS, 'utf8')) : DEF).filter((o) => !ONLY || new RegExp(ONLY).test(o.t));
if (MORPHS) looks = looks.flatMap((o) => [o, ...MORPH.map(([n, m]) => ({ ...o, ...m, t: n + ' · ' + o.t }))]);
const g = await launch({ w: 200, h: 200, touch: false });
const file = (f) => fs.readFileSync(path.join(HERE, f), 'utf8'), CUT = fs.readFileSync(path.join(HERE, '../../www/src/layer_cut.js'), 'utf8'); // la mesure de CE dépôt, même avec --root
await serve(g.page, ROOT, (p) => (p === '/__clip.html' ? { body: '<!doctype html><meta charset="utf-8"><body></body>' } : p === '/__cut.js' ? { type: 'text/javascript', body: CUT }
  : p === '/__clipcore.js' ? { type: 'text/javascript', body: file('clip_core.js') } : p === '/__clipgame.js' ? { type: 'text/javascript', body: file('clip_game.js') } : null));
await g.page.goto('http://g/__clip.html');
const O = { looks, POSES: POSED, WHERE, ALL, SEAMS, HAIR, NOARM, SYNC, QUICK, NOCAPS, LODS: [...LOD].map(Number) };
const res = GAME ? await g.page.evaluate(async (O) => (await import('/__clipgame.js')).run(O), { ...O, ONLY }) : await g.page.evaluate(async ({ looks, POSES, WHERE, ALL, SEAMS, HAIR, SYNC, QUICK, NOCAPS, LODS }) => {
  const THREE = await import('./vendor/three.module.min.js'), H = await import('./src/human_rig.js'), NL = await import('./src/npc_look.js'), W8 = await import('./src/wear.js'), CC = await import('/__clipcore.js');
  const GLs = await import('./src/gfx_layers.js').catch(() => null), CP = NOCAPS ? null : await import('./src/gfx_caps.js').catch(() => null), CK = CP && await import('./src/cloth_caps.js');
  if (GLs) GLs.fitRig.sync = !!SYNC; // défaut : le Worker, comme en jeu ; on attend son retour (fitRig.idle)
  const GC = await import('./src/gfx_carry.js'), K = await import('./src/gfx_carry_kit.js'), CUT = await import('/__cut.js');
  const base = (sex) => NL.deriveNpcLook({ entityId: 11 + sex, bitFlags: 512, faction: 1, level: 3, ageLife: 3 }, { cls: 5, town: 0, sex });
  const push = CK ? CC.makePush(CK) : null;
  const core = CC.makeCore(THREE, CUT, { ALL, SEAMS, HAIR, push }), out = [];
  let clipNames = null;
  for (const o of looks) {
    const L = { ...base(o.sex | 0), head: 'none', over: 'none', back: 'none', tool: null, cloak: 0, armor: 0, gloves: 0, beard: 'none', hair: { style: 'short', color: 0x4a3020 }, sex: o.sex | 0, ...o };
    W8.wearLook(L); if (o.carry) { L.back = 'none'; L.weapon = null; L.off = null; }
    const rig = {}, t0 = performance.now(); for (const lod of LODS) rig[lod] = await H.buildRiggedHuman(L, lod); const ms = performance.now() - t0; // rangement rapide compris (--sync : complet)
    if (GLs && !SYNC && !QUICK) await GLs.fitRig.idle(); // --quick : mesuré tout de suite, sans rendre la main (le retour du Worker ne peut pas passer avant)
    const row = { t: o.t, lod: {}, gap: 0, lift: 0, ms };
    for (const lod of LODS) {
      const root = rig[lod]; if (!root) { row.lod[lod] = { err: 'pas de modèle' }; continue; }
      const clips = root.userData.clips || (rig[0] && rig[0].userData.clips) || []; clipNames = clipNames || clips.map((c) => c.name);
      const pm = root.userData.pm, cape = root.userData.cape, groups = { corps: [] };
      root.traverse((m) => { if (m.isMesh && !m.userData.fused && m.geometry.attributes._tuck && m.geometry.attributes._tuck.getX(0) > 0.5) groups.corps.push(m); });
      for (const k in pm) { const l = []; for (const x of pm[k]) if (x.traverse) x.traverse((m) => { if (m.isMesh) l.push(m); }); if (l.length) groups[k.replace(/^hm_/, '')] = l; }
      let hold = 0;
      if (o.carry) {
        const c = { belt: [], long: [], ...o.carry }, pad = GC.carryLook.pad ? GC.carryLook.pad(L) : undefined, th = L.tool ? (L.tool === 'lantern' ? 'L' : 'R') : '', O = GC.carryLook.layout(c, 0, th, pad);
        hold = pad && pad.cape && O.chest.length ? 1 : 0; // comme gfx_carry.mount : la cape ne balance pas sous un sac
        const sg = JSON.stringify(c) + '|' + (pad ? pad.k : '') + '|' + th; // comme gfx_carry : la place dépend de l'habit (pad.k), pas seulement de ce qu'on porte
        const bake = (list, key) => { if (!list.length) return null; const all = []; for (const it of list) K.place(all, it[0], it[1], it[2], it[3], it[4], it[5], it[6], it[7]); return K.kitMesh(K.bakeKit(key, all)); };
        const ch = bake(O.chest, 'clipC' + sg), hp = bake(O.hips, 'clipH' + sg);
        if (ch) { root.getObjectByName('Chest').add(ch); groups['porté dos'] = [ch]; } if (hp) { root.getObjectByName('Hips').add(hp); groups['porté hanches'] = [hp]; }
      }
      const mixer = new THREE.AnimationMixer(root), R = row.lod[lod] = { pairs: {}, sum: 0 };
      for (const [cn, ft, capeA] of POSES) {
        const c = clips.find((x) => x.name === cn); if (!c && cn !== 'bind') continue;
        mixer.stopAllAction(); if (c) { const a = mixer.clipAction(c); a.reset().play(); mixer.setTime(ft * c.duration); } else root.traverse((m) => { if (m.isSkinnedMesh && /^Mesh_Torso/.test(m.name)) m.skeleton.pose(); });
        const ao = root.userData.armOut; if (ao && lod === 0) for (const [n, sg] of [['UpperArm_L', -1], ['UpperArm_R', 1]]) root.getObjectByName(n).quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sg * ao)); // gros : bras écartés (human_pose.postPose, proches)
        if (cape) { cape.rotation.x = cape.userData.rest + (hold ? Math.min(capeA, 0.08) : capeA); cape.rotation.z = 0; }
        root.updateMatrixWorld(true); if (CP && lod === 0) CP.capsFrame.one(root); // capsules : proches seulement (LOD0), comme en jeu
        if (push && cn === 'idle') { push.rest = 1; push.lift = push.n = 0; Object.values(groups).flat().forEach((m) => m.isSkinnedMesh && core.world(m, null)); push.rest = 0; row.lift = Math.max(row.lift, push.n ? push.lift / push.n : 0); } // gonflement au repos
        const P = core.measure(groups, L.tk, root, WHERE);
        for (const k in P) { const n = P[k].n, p = R.pairs[k] || (R.pairs[k] = { max: 0, at: '', by: {} }); p.by[cn.slice(0, 4) + ft + (capeA > 0.5 ? 'r' : '')] = n; if (n > p.max) { p.max = n; p.at = cn + '@' + ft; p.h = P[k].h; } }
      }
      R.sum = Object.values(R.pairs).reduce((a, p) => a + p.max, 0);
      mixer.stopAllAction();
    }
    if (rig[0] && rig[1]) { // écart LOD0/LOD1 : chaque pièce dans la même pose (marche), boîte englobante
      const box = (root) => { const m = new THREE.AnimationMixer(root), c = (root.userData.clips || rig[0].userData.clips).find((x) => x.name === 'walk'); if (c) { m.clipAction(c).play(); m.setTime(0.3 * c.duration); } root.updateMatrixWorld(true); const B = {};
        for (const k in root.userData.pm) { const b = new THREE.Box3(); for (const x of root.userData.pm[k]) x.traverse((mm) => { if (mm.isMesh) { const W = core.world(mm, null); for (let i = 0; i < W.length; i += 3) b.expandByPoint(new THREE.Vector3(W[i], W[i + 1], W[i + 2])); } }); B[k] = b; } m.stopAllAction(); return B; };
      const b0 = box(rig[0]), b1 = box(rig[1]); for (const k in b0) if (b1[k] && !b0[k].isEmpty()) row.gap = Math.max(row.gap, b0[k].min.distanceTo(b1[k].min), b0[k].max.distanceTo(b1[k].max));
    }
    out.push(row);
  }
  if (GLs && QUICK) await GLs.fitRig.idle();
  return { out, clipNames };
}, O);
if (res.game) { // --game : une ligne par étape (traversées au pire instant, main-objet, objet porté qui flotte, étoffe étirée)
  let T = 0;
  for (const r of res.out) {
    if (r.err) { console.log(`${r.t} : ${r.err}`); continue; } console.log(r.t);
    for (const st of r.steps) {
      const ps = Object.entries(st.pairs).filter(([, p]) => p.n >= MIN).sort((a, b) => b[1].n - a[1].n), n = ps.reduce((a, [, p]) => a + p.n, 0); T += n;
      console.log(`  ${st.s} [LOD${st.lod}] : ${n}${st.err ? ' (' + st.err + ')' : ''}` + (st.grip ? ` · main-objet ${(st.grip * 100).toFixed(1)} cm` : '') + (st.float ? ` · porté-corps ${st.float > 8 ? '> 4' : (st.float * 100).toFixed(1)} cm` : '') + (st.near < 9 ? ` · avant-bras–hanche ${(st.near * 100).toFixed(1)} cm` + (st.arm ? ` (écarté ${st.arm.toFixed(2)} rad)` : '') : '') + (st.stretch > 1.25 ? ` · étirée ×${st.stretch.toFixed(2)} (${st.sk})` : '')
        + (ps.length ? ' · ' + ps.slice(0, 4).map(([k, p]) => `${k} ${p.n}` + (p.h ? ' (' + Object.entries(p.h).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([w, c]) => w + ' ' + c).join(', ') + ')' : '')).join(' · ') : ''));
    }
  }
  console.log(`total ${T} arêtes qui traversent (somme des étapes, pire instant de chacune)`);
} else {
const tot = {}, mss = res.out.slice(1).map((r) => r.ms).sort((a, b) => a - b); let lift = 0, gap = 0; // la 1re tenue charge les modèles : hors mesure
for (const r of res.out) {
  for (const lod of Object.keys(r.lod)) {
    const R = r.lod[lod]; if (R.err) { console.log(`${r.t} [LOD${lod}] : ${R.err}`); continue; }
    const ps = Object.entries(R.pairs).filter(([, p]) => p.max >= MIN).sort((a, b) => b[1].max - a[1].max), sum = ps.reduce((a, [, p]) => a + p.max, 0); tot[lod] = (tot[lod] || 0) + sum;
    console.log(`${r.t} [LOD${lod}] : ${sum}` + (ps.length ? '\n' + ps.map(([k, p]) => `    ${k} ${p.max} (${p.at})` + (WHERE ? ' · ' + Object.entries(p.by).map(([a, b]) => a + ':' + b).join(' ') : '') + (p.h ? '\n      ' + Object.entries(p.h).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w, c]) => w + ' ' + c).join(' · ') : '')).join('\n') : ''));
  }
  if (r.extra) console.log('    ' + r.extra);
  lift = Math.max(lift, r.lift || 0); gap = Math.max(gap, r.gap || 0);
}
console.log(`total ${Object.entries(tot).map(([l, n]) => `LOD${l} ${n}`).join(' · ')} arêtes qui traversent · gonflement au repos ${(lift * 1000).toFixed(1)} mm (moyenne des sommets poussés) · écart LOD0/LOD1 ${(gap * 100).toFixed(1)} cm · construction ${mss.length ? mss[mss.length >> 1].toFixed(0) + ' ms (médiane, ' + LOD.length + ' LOD' + (SYNC ? ', rangement complet' : ', rangement rapide') + ')' : '?'}` + ` · clips : ${(res.clipNames || []).join(' ')}` + (g.errors.length ? '\nerreurs : ' + g.errors.join(' | ') : ''));
}
if (JSONOUT) fs.writeFileSync(JSONOUT, JSON.stringify(res.out, null, 1));
await g.close();
