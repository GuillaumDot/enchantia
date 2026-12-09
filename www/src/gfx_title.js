// www/src/gfx_title.js — Écran titre : diorama 3D temps réel (feu de camp au carrefour Z1, crépuscule, pluie) derrière le menu.
import * as THREE from '../vendor/three.module.min.js';
import { GLOBAL_UNIFORMS, patchDarkDioramaMaterial } from './gfx_materials.js';
import { getSemiPbr } from './gfx_textures.js';

const RAIN = 360;

function semi(kind) {
  const t = getSemiPbr(kind);
  return patchDarkDioramaMaterial(new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bumpMap, bumpScale: 0.6, roughnessMap: t.roughnessMap, color: 0x8c8c8c, roughness: 0.88, metalness: 0.02 }));
}

function rainMesh() { // segments de pluie animés entièrement dans le vertex shader (0 coût CPU)
  const pos = new Float32Array(RAIN * 6), seed = new Float32Array(RAIN * 2);
  for (let i = 0; i < RAIN; i++) {
    const a = (i * 2654435761 >>> 0) / 4294967296, b = (i * 2246822519 >>> 0) / 4294967296, c = (i * 3266489917 >>> 0) / 4294967296;
    const x = (a - 0.5) * 26, z = (b - 0.5) * 26;
    pos.set([x, 0, z, x + 0.05, -0.55, z + 0.02], i * 6); seed[i * 2] = seed[i * 2 + 1] = c;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: GLOBAL_UNIFORMS.uTime }, transparent: true, depthWrite: false,
    vertexShader: 'attribute float aSeed; uniform float uTime; varying float vA; void main() { vec3 p = position; p.y += 14. - mod(uTime * 13. + aSeed * 14., 14.); vA = .25 + aSeed * .2; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
    fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(.62, .68, .78, vA); }'
  });
  const l = new THREE.LineSegments(g, m); l.frustumCulled = false;
  return l;
}

function buildScene(scene) {
  const tile = new THREE.BoxGeometry(2, 0.4, 2), grass = semi('grass'), mud = semi('mud'), cob = semi('cobble');
  for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) {
    if (x * x + z * z > 40) continue;
    const road = x === 0 || z === 0, m = new THREE.Mesh(tile, road ? cob : (x * 7 + z * 3) % 5 === 0 ? mud : grass);
    m.position.set(x * 2, -0.2 - ((x * 13 + z * 7) & 3) * 0.02, z * 2); m.receiveShadow = true; scene.add(m);
  }
  const bark = semi('wood'), leaf = patchDarkDioramaMaterial(new THREE.MeshStandardMaterial({ color: 0x1f2c1c, roughness: 0.95 }), { sway: true });
  const cone = new THREE.ConeGeometry(1.1, 3, 7), trunk = new THREE.CylinderGeometry(0.15, 0.22, 1.2, 6);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, r = 6 + (i % 3) * 1.8, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 1.4 || Math.abs(z) < 1.4) continue;
    const t = new THREE.Mesh(trunk, bark); t.position.set(x, 0.6, z); t.castShadow = true; scene.add(t);
    const c = new THREE.Mesh(cone, leaf); c.position.set(x, 2.4, z); c.scale.setScalar(0.8 + (i % 4) * 0.15); c.castShadow = true; scene.add(c);
  }
  const stone = semi('stone'), rock = new THREE.DodecahedronGeometry(0.22, 0);
  for (let i = 0; i < 9; i++) { const r = new THREE.Mesh(rock, stone); r.position.set(2.4 + Math.cos(i * 0.7) * 0.75, 0.1, 2.4 + Math.sin(i * 0.7) * 0.75); scene.add(r); }
  const log = new THREE.CylinderGeometry(0.09, 0.09, 1, 5);
  for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(log, bark); l.position.set(2.4, 0.12, 2.4); l.rotation.set(Math.PI / 2, i * 0.8, 0); scene.add(l); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.8, 6), new THREE.MeshBasicMaterial({ color: 0xffa040, toneMapped: false }));
  flame.position.set(2.4, 0.5, 2.4); scene.add(flame);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.2, 0.15), bark); post.position.set(-1.3, 1.1, -1.3); post.castShadow = true; scene.add(post);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 0.06), bark); sign.position.set(-1.0, 1.85, -1.3); sign.rotation.y = 0.3; scene.add(sign);
  return flame;
}

export function startTitleDiorama(host) {
  if (typeof document === 'undefined') return { stop() {} };
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;display:block;z-index:0';
  host.prepend(canvas);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
  catch (e) { canvas.remove(); return { stop() {} }; }
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1; renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, 0.5, 120);
  scene.fog = new THREE.FogExp2(0x2a2230, 0.045); renderer.setClearColor(0x2a2230);
  scene.add(new THREE.HemisphereLight(0x6a5a78, 0x1a120c, 0.55));
  const dusk = new THREE.DirectionalLight(0xff9a5c, 0.9); dusk.position.set(-14, 8, -10); dusk.castShadow = true; dusk.shadow.mapSize.set(1024, 1024);
  const sc = dusk.shadow.camera; sc.left = sc.bottom = -14; sc.right = sc.top = 14; scene.add(dusk);
  const fire = new THREE.PointLight(0xff8a30, 6, 16, 1.6); fire.position.set(2.4, 1.1, 2.4); fire.castShadow = false; scene.add(fire);
  const flame = buildScene(scene); scene.add(rainMesh());
  const U = GLOBAL_UNIFORMS; U.uMoisture.value = 0.85; U.uNightFactor.value = 0.6; U.uWindowGlow.value = 1;
  let raf = 0, last = performance.now(), t = 0, alive = true;
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix(); };
  resize(); addEventListener('resize', resize);
  const loop = (now) => {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt; U.uTime.value += dt;
    U.uWindVec.value.set(Math.cos(t * 0.1) * 0.5, 0.15);
    const a = t * 0.06; // glissement lent autour du feu
    cam.position.set(2.4 + Math.cos(a) * 15, 6.5 + Math.sin(t * 0.13) * 0.6, 2.4 + Math.sin(a) * 15); cam.lookAt(1.2, 0.6, 1.2);
    const fl = 1 + 0.12 * (Math.sin(t * 8.3) * 0.6 + Math.sin(t * 21.7) * 0.4);
    fire.intensity = 6 * fl; flame.scale.set(1, fl, 1);
    renderer.render(scene, cam);
  };
  raf = requestAnimationFrame(loop);
  return {
    stop() {
      alive = false; cancelAnimationFrame(raf); removeEventListener('resize', resize);
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
      U.uMoisture.value = 0; U.uWindowGlow.value = 0;
    }
  };
}
