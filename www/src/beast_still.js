// www/src/beast_still.js — Bêtes .glb sans squelette (beast_quad ne les découpe pas) : poule (bipède) qui picore et sautille,
// wyrm et anguille qui ondulent par le shader grâce à l'attribut de sommet _seg (0 = tête, 1 = bout de queue).
// Même interface de pilote que beast_quad / human_anim : { has, play, update }.
import { GLOBAL_UNIFORMS } from './gfx_materials.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { strikeLen, strikePose } from './mob_pose.js'; // frappe du wyrm : recul en S 0,5 s, détente 0,15 s, retour 0,6 s

const PW = {}, PB = {};
// La poule ne bouge pas la tête en marchant : 70 % du coup de tête, le corps (modèle rigide : la racine) reste en arrière de sa course,
// puis il la rattrape en 30 % ; c : phase du coup de tête (0-1). out.z : retard (m, ≤ 0) ; out.p : bascule en avant au rattrapage (rad).
const STILLB = Object.freeze({ hold: 0.7, lag: 0.05, pitch: 0.14 });
function bob(c, out) { const H = STILLB.hold, q = c < H ? 0 : (c - H) / (1 - H), e = q * q * (3 - 2 * q); out.z = c < H ? -STILLB.lag * (c / H) : -STILLB.lag * (1 - e); out.p = STILLB.pitch * Math.sin(q * Math.PI); return out; }

const WAVE = { wyrm: [0.18, 7, 0.04], eel: [0.12, 9, 0] }; // [amplitude X, phase le long du corps, amplitude Y]

export function patchSegWave(root, kind) { // ondulation GPU : 0 coût CPU, tête quasi fixe (poids _seg²)
  const w = WAVE[kind]; if (!w) return root;
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry.getAttribute('_seg')) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m, i) => {
      if (m.userData.segWave) return;
      const c = m.clone(), prev = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
      c.onBeforeCompile = (sh, r) => {
        if (prev) prev(sh, r);
        sh.uniforms.uSegT = GLOBAL_UNIFORMS.uTime;
        sh.vertexShader = 'attribute float _seg;\nuniform float uSegT;\n' + sh.vertexShader.replace('#include <begin_vertex>',
          `#include <begin_vertex>\nfloat sw = _seg * _seg; transformed.x += sin(uSegT * 2.2 - _seg * ${w[1].toFixed(1)}) * ${w[0]} * sw; transformed.y += sin(uSegT * 1.3 - _seg * 4.) * ${w[2].toFixed(2)} * sw;`);
      };
      c.customProgramCacheKey = () => key + 'seg' + kind;
      c.userData.segWave = true;
      if (Array.isArray(o.material)) o.material[i] = c; else o.material = c;
    });
    o.frustumCulled = false; // la boîte englobante ignore l'ondulation
  });
  return root;
}

export function stillDriver(group, kind) { // pilote procédural d'un modèle rigide
  const R = { act: 'idle', actT: 9, t: 0, ph: 0, dead: 0, peck: 0, sit: 0, flap: 0, y0: group.position.y, yaw: 0 };
  R.has = (n) => /^(idle|walk|graze|rest|sleep|sleep_curled|attack|hit|die|wake)/.test(n);
  R.play = (mesh, name) => { R.act = name; R.actT = 0; };
  R.update = (dt, mesh) => {
    const u = mesh.userData, spd = u.spd || 0, seed = (u.entityId | 0) % 53, t = (R.t += dt) + seed;
    R.actT += dt; if (R.sd === undefined) { R.sd = u.entityId | 0; R.ph = (Math.imul(R.sd + 0x9e37, 0x85ebca6b) >>> 0) % 1000 / 1000; } // poules jamais au pas
    R.dead += ((/^(die|death)/.test(R.act) ? 1 : 0) - R.dead) * Math.min(1, dt * 3);
    const live = 1 - R.dead, sleep = /^(sleep|rest)/.test(R.act) ? 1 : 0, hit = /^(hit|flinch)/.test(R.act) && R.actT < 0.4 ? Math.sin(R.actT / 0.4 * Math.PI) : 0;
    if (kind === 'chicken') { // petits pas, tête qui pompe à chaque pas, picore, gratte le sol, se tasse pour dormir, s'égaille en battant des ailes
      const panic = u.mood === 'flee' ? 1 : 0, mv = Math.min(1, spd * 2);
      R.ph = (R.ph + spd * dt * 4.5) % 1; R.flap += (panic - R.flap) * Math.min(1, dt * 6); R.sit += (sleep - R.sit) * Math.min(1, dt * 2);
      const hop = Math.abs(Math.sin(R.ph * Math.PI * 2)) * (0.05 + R.flap * 0.16) * mv;
      const cyc = Math.sin(t * 0.9), want = spd < 0.15 && !sleep && cyc > 0.2 ? 0.5 + 0.5 * Math.sin(t * 9) : 0; // picore par à-coups à l'arrêt
      const scratch = spd < 0.15 && !sleep && cyc < -0.6 ? Math.sin(t * 11) : 0; // gratte : se dandine d'une patte sur l'autre
      R.peck += (want - R.peck) * Math.min(1, dt * 12);
      const B = bob((R.ph * 2) % 1, PB), k = mv * (1 - R.flap) * live; // tête stabilisée : le corps tient sur place puis rattrape d'un coup (deux fois par foulée)
      group.position.z = B.z * k; group.position.y = R.y0 + (hop + hit * 0.12) * live - R.sit * 0.05;
      group.rotation.x = (R.peck * 0.75 + B.p * k - R.flap * 0.25 + R.sit * 0.1) * live;
      group.rotation.z = R.dead * 1.5 + (scratch * 0.1 + Math.sin(t * 34) * R.flap * 0.22) * live;
      group.rotation.y = (Math.sin(t * 0.6) > 0.7 && spd < 0.15 ? Math.sin(t * 3.1) * 0.5 : 0) * live * (1 - R.sit); // coups de tête de côté
      if (spd > 0.4 && R.ph < 0.08 && u.lodNear && ANIM_HOOKS.footstep && !R.st) ANIM_HOOKS.footstep(mesh);
      R.st = R.ph < 0.08;
    } else { // wyrm / anguille : le corps ondule côté GPU ; ici la respiration, le balancement de guet, le cabré puis la frappe, le recul, la mort
      const W = /^attack/.test(R.act) && R.actT < strikeLen('wyrm') ? strikePose('wyrm', R.actT, PW) : null, rear = W ? W.rear : 0, strike = W ? W.lunge : 0, wary = u.mood === 'growl' || u.mood === 'alert' || u.mood === 'chase' ? 1 : 0;
      R.sit += (wary - R.sit) * Math.min(1, dt * 2.5);
      group.position.z = (W ? W.z : 0) - hit * 0.3; group.position.y = R.y0 + (Math.sin(t * 1.1) * 0.03 + rear * 0.35 + R.sit * 0.08) * live; // seule la translation vise : la tête reste stable (poids _seg²)
      group.rotation.x = (-rear * 0.3 + strike * 0.28 + hit * 0.08 - R.sit * 0.07) * live; group.rotation.y = Math.sin(t * 0.8) * 0.1 * (1 + R.sit) * live;
      group.rotation.z = R.dead * 1.35 + Math.sin(t * 0.5) * 0.03 * live;
    }
  };
  return R;
}
stillDriver.bob = bob; stillDriver.B = STILLB; // pour la suite de tests
