#!/usr/bin/env node
// tools/pose.mjs — Un corps couché ou assis tient-il ses bras ? Sous Node, sur le vrai squelette : hauteur des mains, des coudes et du bassin (cm),
// ce qui passe sous le sol ou dans le corps, l'os le plus vif. Puis de quoi reposer un bras : les angles à écrire dans le clip.
//   node tools/pose.mjs prone,lie_ko [--ref /tmp/ref]          mesure (deux arbres côte à côte)
//   node tools/pose.mjs lie_ko --fit L:1.2 [--aim 0.4,0.05,-0.3/0.5,0.04,-0.5]   le bras gauche à 1,2 s posé au plus bas, ou coude puis main visés (x, y, z en m)
import path from 'path';
import { rigOf } from './lib/clip_rig.mjs';
import { fitter } from './lib/pose_fit.mjs';
import { ROOT } from './lib/repo.mjs';
const argv = process.argv.slice(2), opt = (k) => { const i = argv.indexOf(k); return i < 0 ? null : argv.splice(i, 2)[1]; }, REF = opt('--ref'), FIT = opt('--fit'), AIM = opt('--aim'), names = (argv[0] || 'prone,sleep_curled,lie_ko,lie_hurt').split(',');
const ARMS = ['Hand_L', 'Hand_R', 'LowerArm_L', 'LowerArm_R'], cm = (v) => (v * 100).toFixed(0).padStart(4);
for (const root of [REF && path.resolve(REF), ROOT].filter(Boolean)) {
  const R = await rigOf(root), F = fitter(R); console.log(root);
  if (FIT) { const [side, t] = FIT.split(':'), [C, H] = (AIM || '').split('/').map((q) => (q ? q.split(',').map(Number) : null)); F.load(names[0], +t); const r = F.fit(side, AIM ? { aim: { C, H } } : {}); console.log(F.text(side, r.v), '| coude', r.C.toArray().map(cm).join(), 'main', r.H.toArray().map(cm).join()); continue; }
  for (const n of names) {
    const P = R.play(n); if (!P) { console.log(n.padEnd(15), 'absent'); continue; } const loop = R.info(n).loop, L = loop ? P : [P.at(-1)], hi = (o) => Math.max(...L.map((f) => f.p[o].y)); let lo = 9, lw = '', ins = 0, v = 0, vw = '';
    P.forEach((f, i) => {
      for (const o of [...ARMS, 'Fin_L', 'Fin_R', 'Toe_L', 'Toe_R', 'LowerLeg_L', 'LowerLeg_R']) if (f.p[o].y < lo) { lo = f.p[o].y; lw = `${o} à ${f.t.toFixed(2)} s`; }
      R.set(f); for (const s of 'LR') { const p = F.pts(s); for (const q of [p.C, p.H, p.F]) ins = Math.max(ins, F.inBody(q, 0.02, q === p.C)); }
      if (i) for (let k = 5; k < 17; k++) { const a = 2 * Math.acos(Math.min(1, Math.abs(f.q[k].dot(P[i - 1].q[k])))) / (f.t - P[i - 1].t); if (a > v) { v = a; vw = `${R.OS[k]} à ${f.t.toFixed(2)} s`; } }
    });
    console.log(n.padEnd(15), loop ? 'boucle' : 'fin   ', 'mains', cm(hi('Hand_L')), cm(hi('Hand_R')), 'coudes', cm(hi('LowerArm_L')), cm(hi('LowerArm_R')), 'bassin', cm(hi('Hips')), '| plus bas', cm(lo), lw, '| dans le corps', cm(ins), '| plus vif', v.toFixed(1), 'rad/s', vw);
  }
}
