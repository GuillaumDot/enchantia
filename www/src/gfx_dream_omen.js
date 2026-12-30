// www/src/gfx_dream_omen.js — Les images du rêve : les vrais objets du jeu (lame, porte, feu, arbre mort, quelqu'un qui tend la main), posés
// seuls dans la brume (gfx_dream.js). Chaque image se tient debout, centrée sur l'origine, haute de 1 à 2 m ; ses pièces mobiles
// (flammes, flocons, celui qui tend la main) vivent par tick(dt, t).
//   await omenMesh(clé, sel) -> { group, tick, warm (0..1 : la lumière qu'elle jette), dispose }
import * as THREE from '../vendor/three.module.min.js';
import { loadAsset } from './asset_manifest.js';
import { buildEntityMesh } from './anim3d.js';
import { upgradeHuman } from './human_anim.js';
import { freeBody } from './body_reap.js';

// clé -> [modèle, hauteur voulue (m), tour (rad), penché (rad)]
const PROP = { sword: ['wpn_sword', 1.25, 0.5, Math.PI], axe: ['wpn_axe', 1.3, 1.2, 0.2], spear: ['wpn_spear', 1.75, 0.3, 0.12], wheat: ['crop_stage3', 1.05, 0.2, 0], sacks: ['int_sacks', 0.85, 0.5, 0],
  door: ['prop_door_wood', 1.9, 0, 0], grille: ['prop_portcullis', 1.9, 0, 0], wall: ['ruin_wall_01', 1.5, 0.35, 0], fire: ['campfire_01', 0.42, 0.4, 0], hearth: ['int_hearth', 1.5, -0.35, 0], torch: ['torch_wall', 0.9, -0.4, 0],
  snow: ['stump_01', 0.5, 0.3, 0], pine: ['tree_pine_02', 2.5, 0.3, 0], dead: ['tree_dead_01', 2.2, 0.6, 0] };
const FLAME = { fire: [0, 0.3, 0, 0.62], hearth: [0, 0.38, 0.16, 0.42], torch: [-0.13, 0.76, 0.1, 0.36] }, SNOW = { snow: 1, pine: 1, dead: 1 }, FOLK = { hand: 'give', call: 'beckon', mother: 'hand_heart' };
const VSF = 'uniform float uT, uS; attribute float aK; varying float vA; varying vec2 vU; void main() { vU = uv; vA = aK; vec3 p = position; p.x += sin(uT * 5. + p.y * 7. + aK * 9.) * .06 * p.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p * uS, 1.); }';
const FSF = 'uniform float uT; varying float vA; varying vec2 vU; void main() { float y = vU.y, w = (1. - y) * (.62 + .2 * sin(uT * 9. + y * 8. + vA * 6.)); float d = smoothstep(w, w * .15, abs(vU.x - .5) * 1.5); float a = d * smoothstep(0., .12, y) * (1. - y * .75); gl_FragColor = vec4(mix(vec3(1., .78, .36), vec3(.95, .26, .05), y + .2 - d * .3) * a, a * .55); }';
const VSS = 'uniform float uT; attribute float aK; varying float vA; void main() { vec3 p = position; float f = mod(uT * (.22 + aK * .2) + aK * 7., 1.); p.y += 2.5 * (1. - f); p.x += sin(uT * .8 + aK * 20.) * .16; vA = smoothstep(0., .15, f) * smoothstep(1., .8, f); vec4 q = modelViewMatrix * vec4(p, 1.); gl_PointSize = (5. + aK * 7.) * 3. / -q.z; gl_Position = projectionMatrix * q; }';
const FSS = 'varying float vA; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(.93, .96, 1., smoothstep(.5, .1, d) * vA * .85); }';
const u = (k, a) => ((Math.imul(k + 1, 2654435761) ^ Math.imul(a + 7, 2246822519)) >>> 0) / 4294967296;

function flames(at) { // cinq langues de feu croisées, tout dans le shader
  const g = new THREE.Group(), geo = new THREE.PlaneGeometry(0.7, 1).translate(0, 0.5, 0), mat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uS: { value: at[3] } }, vertexShader: VSF, fragmentShader: FSF, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  for (let i = 0; i < 5; i++) { const q = geo.clone(); q.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(4).fill(i / 5), 1)); const m = new THREE.Mesh(q, mat); m.rotation.y = i * 0.63; m.scale.setScalar(0.75 + u(i, 3) * 0.45); m.renderOrder = 5; g.add(m); }
  geo.dispose(); g.position.set(at[0], at[1], at[2]); g.userData.mat = mat; return g;
}
function flakes(n = 70) {
  const p = new Float32Array(n * 3), k = new Float32Array(n), g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { p[i * 3] = (u(i, 1) - 0.5) * 2.1; p[i * 3 + 1] = -0.1; p[i * 3 + 2] = (u(i, 2) - 0.5) * 1.6; k[i] = u(i, 4); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aK', new THREE.BufferAttribute(k, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, vertexShader: VSS, fragmentShader: FSS, transparent: true, depthWrite: false })); m.frustumCulled = false; m.renderOrder = 6; m.userData.mat = m.material; return m;
}
function loaves() { // trois miches entamées à la croûte dorée
  const g = new THREE.Group(), crust = new THREE.MeshStandardMaterial({ color: 0xa8692c, roughness: 0.8 }), cut = new THREE.MeshStandardMaterial({ color: 0xe0b47a, roughness: 0.9 }), S = new THREE.SphereGeometry(1, 20, 12), B = new THREE.SphereGeometry(0.5, 10, 6);
  for (const [x, y, z, r] of [[-0.3, 0.16, 0, 0.3], [0.32, 0.16, 0.06, -0.4], [0, 0.44, 0.02, 0.1]]) { const o = new THREE.Group(), m = new THREE.Mesh(S, crust); m.scale.set(0.38, 0.19, 0.24); o.add(m); for (const i of [-1, 0, 1]) { const c = new THREE.Mesh(B, cut); c.scale.set(0.045, 0.05, 0.3); c.position.set(i * 0.13, 0.172 - Math.abs(i) * 0.018, 0); c.rotation.y = 0.45; o.add(c); } o.position.set(x, y, z); o.rotation.y = r; g.add(o); }
  g.userData.own = [crust, cut, S, B]; return g;
}

export async function omenMesh(key, salt = 0) {
  const group = new THREE.Group(), live = [], own = [], fl = FLAME[key]; let body = null, inner = null;
  if (FOLK[key]) { // quelqu'un : un habitant comme les autres, sans visage connu
    const id = 40000 + (salt % 900) * 7 + (key === 'mother' ? 3 : 0);
    body = buildEntityMesh({ entityId: id, bitFlags: 512, faction: 1, primaryDisc: 7, bodyFat: 100, bodyFitness: 100, ageLife: 3, level: 1 }, { beast: false, ext: { sex: key === 'mother' ? 1 : salt & 1, nosac: 1, inv: {}, age: key === 'mother' ? 44 : 30, gear: { weapon: 'fists', armor: null } } });
    Object.assign(body.userData, { auto: false, lodNear: true }); group.add(body); await upgradeHuman(body).catch(() => false); if (body.userData.tool) body.userData.tool.visible = false;
    let t = 9; live.push((dt) => { t += dt; const U = body.userData; if (U.rig && t > 2.6) { t = 0; U.rig.play(body, FOLK[key]); } if (U.tick) U.tick(dt, body); body.position.set(0, 0, 0); });
  } else if (key === 'bread') { inner = loaves(); own.push(...inner.userData.own); group.add(inner); } else {
    const [k, tall, yaw, lean] = PROP[key]; inner = await loadAsset(k); if (!inner) return null; const hold = new THREE.Group(); hold.add(inner); inner.rotation.z = lean; hold.rotation.y = yaw;
    const b = new THREE.Box3().setFromObject(inner), h = Math.max(0.01, b.max.y - b.min.y), q = tall / h; inner.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); hold.scale.setScalar(q); group.add(hold);
    inner.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = false; if (/^(sword|axe|spear|grille)$/.test(key)) { const m = o.material = [].concat(o.material)[0].clone(); m.metalness = 0.15; m.roughness = 0.55; own.push(m); } }); // sans ciel à refléter, un métal serait noir
  }
  for (const f of [fl && flames(fl), SNOW[key] && flakes()]) if (f) { group.add(f); own.push(f.userData.mat); f.traverse((o) => o.geometry && own.push(o.geometry)); live.push((dt, t) => { f.userData.mat.uniforms.uT.value = t; }); }
  if (/^(sword|axe|spear|bread|wheat|sacks)$/.test(key)) live.push((dt, t) => { group.children[0].position.y = 0.25 + Math.sin(t * 0.9 + salt) * 0.05; group.children[0].rotation.y += dt * 0.22; }); // ce qui tient dans la main flotte et tourne
  return { group, key, warm: fl ? 1 : 0, cold: SNOW[key] ? 1 : 0, tick: (dt, t) => { for (const f of live) f(dt, t); }, dispose: () => { group.removeFromParent(); for (const o of own) o.dispose(); if (body) freeBody(body); } };
}
