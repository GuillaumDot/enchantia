// www/src/beast_still.js — Bêtes .glb sans squelette (beast_quad ne les découpe pas) : poule (bipède) qui picore et sautille,
// wyrm et anguille qui ondulent par le shader grâce à l'attribut de sommet _seg (0 = tête, 1 = bout de queue).
// Même interface de pilote que beast_quad / human_anim : { has, play, update }.
import { GLOBAL_UNIFORMS } from './gfx_materials.js';
import { ANIM_HOOKS } from './anim_blend.js';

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
  const R = { act: 'idle', actT: 9, t: 0, ph: 0, dead: 0, peck: 0, y0: group.position.y };
  R.has = (n) => /^(idle|walk|graze|rest|sleep|sleep_curled|attack|hit|die)/.test(n);
  R.play = (mesh, name) => { R.act = name; R.actT = 0; };
  R.update = (dt, mesh) => {
    const u = mesh.userData, spd = u.spd || 0, seed = (u.entityId | 0) % 53;
    R.t += dt; R.actT += dt;
    R.dead += ((/^(die|death)/.test(R.act) ? 1 : 0) - R.dead) * Math.min(1, dt * 3);
    const live = 1 - R.dead, sleep = /^(sleep|rest)/.test(R.act) ? 1 : 0;
    if (kind === 'chicken') {
      R.ph = (R.ph + spd * dt * 4.5) % 1; // petits pas rapides
      const hop = Math.abs(Math.sin(R.ph * Math.PI * 2)) * 0.05 * Math.min(1, spd * 2);
      const want = spd < 0.15 && !sleep && Math.sin(R.t * 0.9 + seed) > 0.2 ? 0.5 + 0.5 * Math.sin(R.t * 9 + seed) : 0; // picore par à-coups à l'arrêt
      R.peck += (want - R.peck) * Math.min(1, dt * 12);
      group.position.y = R.y0 + hop * live - sleep * 0.04;
      group.rotation.x = R.peck * 0.75 * live; group.rotation.z = R.dead * 1.5;
      if (spd > 0.4 && R.ph < 0.08 && u.lodNear && ANIM_HOOKS.footstep && !R.st) ANIM_HOOKS.footstep(mesh);
      R.st = R.ph < 0.08;
    } else { // wyrm / anguille : le corps ondule côté GPU ; ici l'élan d'attaque, le recul et la mort
      const atk = /^attack/.test(R.act) && R.actT < 0.7 ? Math.sin(R.actT / 0.7 * Math.PI) : 0, hit = /^(hit|flinch)/.test(R.act) && R.actT < 0.4 ? Math.sin(R.actT / 0.4 * Math.PI) : 0;
      group.position.z = atk * 0.9 - hit * 0.3; group.position.y = R.y0 + Math.sin(R.t * 1.1 + seed) * 0.03 * live;
      group.rotation.x = -atk * 0.18 + hit * 0.08; group.rotation.z = R.dead * 1.35;
    }
  };
  return R;
}
