// www/src/gfx_layers.js — Pose les couches de layer_fit.js sur un humain riggé : pour chaque maillage du corps et chaque pièce
// d'habit, une géométrie « ajustée » qui partage tout avec l'originale sauf les positions de repos (morphs figés + poussée le long
// du dehors) : même index, aucun triangle ôté. Une fois par tenue (clé : pièces, tuck, morphs arrondis, tablier), la même pour tous
// ceux qui la portent : le rangement rapide tout de suite, le complet au retour du Worker (layer_job.js), sans à-coup.
// Mémoire (iPhone) : la corpulence et l'âge sont figés dans les positions, jamais laissés au dessin (three garderait pour CHAQUE tenue
// une texture de 8 cibles, 128 octets par sommet, en double). Une tenue compte ceux qui la portent : hors d'usage, elle est rendue.
import * as THREE from '../vendor/three.module.min.js';
import { layerOf } from './layer_fit.js';
import { fitJob } from './layer_job.js';
import { capRadii, capClear } from './cloth_caps.js';
import { fuseBody } from './rig_fuse.js';
import { zoneOfBone } from './gfx_marks.js';
import { handBones } from './hand_bones.js';

const CACHE = new Map(), PLAIN = new WeakMap(), JOBS = new Map(); let WK = null, SEQ = 0; // JOBS : calculs complets en cours (layer_job.js en Worker), par numéro
const BODY = /^Mesh_(ArmL|ArmR|LegL|LegR|Torso|Head)$/;
const zoneOf = (n) => (/Head|Neck/.test(n) ? 1 : /Hand/.test(n) ? 4 : /Arm/.test(n) ? 2 : /Leg|Foot/.test(n) ? 3 : 0); // layer_fit.ZONES
const groupOf = (n) => (/Head|Neck/.test(n) ? 1 : /Arm|Hand/.test(n) ? (/_L$/.test(n) ? 2 : 3) : /Leg|Foot/.test(n) ? (/_L$/.test(n) ? 4 : 5) : 0); // tronc, tête, bras G/D, jambe G/D
const q = (v) => Math.round((v || 0) * 10) / 10;
const flat = (a) => { const o = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { o[i * 3] = a.getX(i); o[i * 3 + 1] = a.getY(i); o[i * 3 + 2] = a.getZ(i); } return o; }; // attributs entrelacés du .glb

function morphed(m, g) { // positions de repos avec les morphs (arrondis au dixième) de ce maillage : là où on mesure
  const P = flat(g.attributes.position), M = g.morphAttributes.position, inf = m.morphTargetInfluences;
  if (M && inf) for (let k = 0; k < M.length; k++) { const w = q(inf[k]); if (!w) continue; const D = flat(M[k]); for (let i = 0; i < P.length; i++) P[i] += D[i] * w; }
  return P;
}

function zones(m, g) { // par sommet (os dominant) : Z zone (torse, tête, bras, jambe, main) et G groupe (layer_fit.axisOf)
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = g.attributes.position.count, Z = new Uint8Array(n), G = new Uint8Array(n);
  if (!si || !sw || !m.skeleton) return { Z, G };
  const nm = m.skeleton.bones.map(zoneOfBone.host), zb = nm.map(zoneOf), gb = nm.map(groupOf);
  for (let i = 0; i < n; i++) { let bw = -1, bb = 0; for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c); if (w > bw) { bw = w; bb = si.getComponent(i, c); } } Z[i] = zb[bb] || 0; G[i] = gb[bb] || 0; }
  return { Z, G };
}

function tucked(P, g, tk, gl = 0) { // le rentré du shader (gfx_cloth TUCK), pour mesurer le corps où il est vraiment
  const N = g.attributes.normal, zo = g.attributes._zone, tu = g.attributes._tuck, out = Float32Array.from(P); if (!tk || !N) return out;
  for (let i = 0; i < out.length / 3; i++) {
    const z = zo ? zo.getX(i) : 0, y = P[i * 3 + 1], a = (z < 0.5 ? tk[0] : z < 1.5 ? 0 : z < 3.5 ? (y > 1.15 ? tk[1] : tk[2]) : y > 0.55 ? tk[3] : tk[4]) * (tu ? Math.max(tu.getX(i), gl) : 1);
    out[i * 3] -= N.getX(i) * a; out[i * 3 + 1] -= N.getY(i) * a; out[i * 3 + 2] -= N.getZ(i) * a;
  }
  return out;
}

function wrap(g, P, rim) { // mêmes attributs, même index, aucun morph (même programme pour toutes les pièces) ; positions propres (P)
  const w = new THREE.BufferGeometry(); w.index = g.index;
  for (const k in g.attributes) if (k !== 'position') w.setAttribute(k, g.attributes[k]);
  w.setAttribute('position', P ? new THREE.BufferAttribute(P, 3) : g.attributes.position);
  w.groups = g.groups; w.userData = { fit0: g, rim }; // rim : sommets cachés au repos (le bord de ce qui reste est une couture : tools/pw/clip.mjs)
  return w;
}

const shaped = (m, g) => !!(g.morphAttributes.position && m.morphTargetInfluences && m.morphTargetInfluences.some(q)); // sa corpulence ou son âge déplace ce maillage
function plain(m) { // hors des couches (barbe, corps nu, enfant) : la même géométrie, morphs figés ; une par corpulence, gardée
  const g = m.geometry.userData.fit0 || m.geometry; if (!g.morphAttributes.position) return g;
  const key = shaped(m, g) ? Array.from(m.morphTargetInfluences, q).join() : ''; let B = PLAIN.get(g); if (!B) PLAIN.set(g, B = new Map());
  let w = B.get(key); if (!w) B.set(key, w = wrap(g, key ? morphed(m, g) : null, null)); return w;
}

const _m = new THREE.Matrix4(), _v = new THREE.Vector3();
function skeletonAxis(m) { // segments de repos du squelette (layer_fit.axisOf) : tronc vertical, épaules, bras, bassin, jambes, tête
  const sk = m.skeleton, p = {};
  sk.bones.forEach((b, j) => { if (b) p[b.name] = _v.setFromMatrixPosition(_m.copy(sk.boneInverses[j]).invert()).toArray(); });
  if (!p.Hips || !p.Neck || !p.Head || !p.UpperArm_L) return null;
  const S = [], SG = [], seg = (g, a, b) => { if (a && b) { S.push(...a, ...b); SG.push(g); } }, ext = (a, b, k) => a && b && [b[0] + (b[0] - a[0]) * k, b[1] + (b[1] - a[1]) * k, b[2] + (b[2] - a[2]) * k];
  seg(0, [p.Hips[0], 0.05, p.Hips[2]], p.Hips); seg(0, p.Hips, p.Spine); seg(0, p.Spine, p.Chest); seg(0, p.Chest, p.Neck); seg(1, p.Neck, p.Head); seg(1, p.Head, [p.Head[0], p.Head[1] + 0.2, p.Head[2]]);
  ['L', 'R'].forEach((s, j) => {
    const ua = p['UpperArm_' + s], la = p['LowerArm_' + s], h = p['Hand_' + s], ul = p['UpperLeg_' + s], ll = p['LowerLeg_' + s], f = p['Foot_' + s];
    seg(0, [0, ua[1], 0], ua); seg(2 + j, ua, la); seg(2 + j, la, h); seg(2 + j, h, ext(la, h, 0.35)); seg(4 + j, p.Hips, ul); seg(4 + j, ul, ll); seg(4 + j, ll, f); seg(4 + j, f, f && [f[0], f[1] - 0.04, f[2] + 0.13]);
  });
  return { S: new Float32Array(S), SG: new Uint8Array(SG), yArm: p.UpperArm_L[1], p };
}

function meshesOf(body, pm) { // [{ m, key }] : maillages du corps puis pièces d'habit (os) ; cheveux, barbe et outils à part
  const out = [];
  body.traverse((o) => { if (o.isSkinnedMesh && BODY.test(o.name)) out.push({ m: o, key: 'body' }); });
  for (const k of Object.keys(pm || {}).sort()) if (layerOf(k)) for (const o of pm[k]) if (o.isSkinnedMesh) out.push({ m: o, key: k });
  return out;
}

const quit = (u) => { if (u.fitG) u.fitG.use--; u.fitG = null; }; // ce corps ne porte plus cette tenue
export function unfitRig(body) { // rend à chaque maillage sa géométrie d'origine (avant rhabillage et changement de tablier, ou corps rendu : body_reap.js)
  if (body.userData) { body.userData.fitKey = null; quit(body.userData); }
  body.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.userData && o.geometry.userData.fit0) o.geometry = o.geometry.userData.fit0; });
}

function free(w) { // rend une géométrie ajustée sans toucher à ce qu'elle partage (three efface les tampons de tout ce qu'elle cite) ; .fz : le corps fondu de cette tenue (rig_fuse.js)
  const g = w.userData.fit0 || w.userData.base; if (w.userData.fz) free(w.userData.fz);
  for (const k in w.attributes) if (w.attributes[k] === g.attributes[k]) delete w.attributes[k];
  w.index = null; w.dispose();
}
function trim() { // les tenues que plus personne ne porte : les dernières restent prêtes, les autres sont rendues
  let n = 0; for (const G of CACHE.values()) if (!G.use) n++;
  for (const [k, G] of CACHE) { if (n <= fitRig.keep) break; if (G.use || JOBS.has(G.job)) continue; n--; CACHE.delete(k); for (const w of G) if (w) free(w); }
}

// Un habit est lié dans la pose de l'homme (1,80 m) ; la peau de la femme, dans la sienne (17/18) : on mesure tout dans le repère du corps,
// sinon un col monte jusqu'à sa bouche et y enfonce la lèvre. Rend l'échelle habit -> corps.
const hipY = (m) => { const j = m.skeleton ? m.skeleton.bones.findIndex((b) => b && b.name === 'Hips') : -1; return j < 0 ? 0 : _v.setFromMatrixPosition(_m.copy(m.skeleton.boneInverses[j]).invert()).y; };
function scaleOf(e, hip) { const y = e.key === 'body' || !hip ? 0 : hipY(e.m), k = y ? hip / y : 1; return Math.abs(k - 1) < 0.005 ? 1 : k; }
const scaled = (P, k) => { if (k !== 1) for (let i = 0; i < P.length; i++) P[i] *= k; return P; };

function geosOf(list, r, C) { // géométries ajustées d'un résultat de layer_job.fitJob : poussée posée sur la position, morphs compris
  const geos = []; let n = 0; // C : { parts, p (os au repos), R (rayons) } -> écart de repos de chaque sommet d'habit aux capsules (_clr, cloth_caps.js)
  list.forEach((e, j) => {
    const g = e.m.geometry.userData.fit0 || e.m.geometry, U = r.push[j], k = C ? C.k[j] : 1, P = scaled(morphed(e.m, g), k), N = r.D[j], X = r.lane[j], F = C && e.key !== 'body'; let any = shaped(e.m, g);
    for (let i = 0; i < U.length; i++) if (U[i] || (X && X[i])) { any = true; n++; P[i * 3] -= N[i * 3] * U[i] - (X ? X[i] : 0); P[i * 3 + 1] -= N[i * 3 + 1] * U[i]; P[i * 3 + 2] -= N[i * 3 + 2] * U[i]; }
    const clr = F ? capClear(P, C.p, C.R) : null, w = any || r.rim[j] || F || g.morphAttributes.position ? wrap(g, any ? scaled(P, 1 / k) : null, r.rim[j]) : null;
    if (F) w.setAttribute('_clr', new THREE.BufferAttribute(clr, 1));
    geos.push(w);
  });
  geos.n = n; geos.left = r.left; return geos;
}
const put = (body, list, geos) => { const u = body.userData; quit(u); u.fitG = geos; geos.use = (geos.use | 0) + 1; list.forEach((e, j) => { e.m.geometry = geos[j] || e.m.geometry.userData.fit0 || e.m.geometry; }); };

function worker() { // faux sans Worker de module (tests sous Node, vieux navigateur) : le calcul complet se fait alors sur place
  if (WK !== null || fitRig.sync) return fitRig.sync ? false : WK;
  try {
    WK = new Worker(new URL('./layer_job.js', import.meta.url), { type: 'module' });
    WK.onmessage = (e) => { // le rangement complet remplace le rapide, sur tous ceux qui portent encore cette tenue
      const J = JOBS.get(e.data.id); JOBS.delete(e.data.id); if (!J || e.data.error) return;
      const geos = geosOf(J.who[0].list, e.data, J.C), old = CACHE.get(J.key); geos.capR = J.C.R; CACHE.set(J.key, geos); fitRig.left = geos.left;
      for (const w of J.who) if (w.body.userData.fitG === old) { put(w.body, w.list, geos); fuseBody(w.body); }
      if (old && !old.use) for (const w of old) if (w) free(w); // le rangement rapide a fait son temps
      trim();
    };
    WK.onerror = () => { WK = false; JOBS.clear(); };
  } catch (e) { WK = false; }
  return WK;
}

// Ajuste les couches d'un humain riggé (build ou rhabillage). L : look (tk, apron) ; renvoie le nombre de sommets poussés.
export function fitRig(body, L) {
  const u = body.userData || {}, list = meshesOf(body, u.pm); fitRig.plain(body);
  if (!list.some((e) => e.key !== 'body')) return 0;
  const tor = list.find((e) => e.key === 'body' && /Torso/.test(e.m.name)), inf = tor && tor.m.morphTargetInfluences ? Array.from(tor.m.morphTargetInfluences, q).join() : '';
  const key = [u.lod | 0, L.sex ? 1 : 0, list.map((e) => e.key + ':' + e.m.name).join(','), (L.tk || []).map((v) => v.toFixed(3)).join(), inf, L.apron | 0].join('|');
  let geos = CACHE.get(key);
  if (geos) { CACHE.delete(key); CACHE.set(key, geos); } // la plus récente en dernier (trim)
  else {
    const A = skeletonAxis(list[0].m); if (!A) return 0;
    const hip = hipY(list[0].m), k = list.map((e) => scaleOf(e, hip)), parts = list.map((e, j) => { const g = e.m.geometry.userData.fit0 || e.m.geometry, P0 = morphed(e.m, g), P = e.key === 'body' ? tucked(P0, g, L.tk, handBones.glove.in(L)) : scaled(P0, k[j]), zg = zones(e.m, g); return { key: e.key, P, I: g.index ? g.index.array : null, Z: zg.Z, G: zg.G }; });
    const job = { parts, S: A.S, SG: A.SG, yArm: A.yArm, id: ++SEQ }, w = worker(), C = { parts, k, p: A.p, R: capRadii(parts.filter((e) => e.key === 'body'), A.p) }; // capsules des os (gfx_caps.js)
    if (w) { JOBS.set(job.id, { key, who: [], C }); w.postMessage(job); } // copie envoyée avant que le rangement rapide ne touche aux positions
    geos = geosOf(list, fitJob({ ...job, quick: w ? 1 : 0 }), C); geos.job = w ? job.id : 0; geos.capR = C.R; CACHE.set(key, geos);
  }
  const J = geos.job && JOBS.get(geos.job); if (J) { J.who = J.who.filter((w) => w.body !== body); J.who.push({ body, list }); } // même tenue encore en calcul : ce corps recevra le résultat
  u.fitKey = key; u.capR = geos.capR; put(body, list, geos); trim();
  fitRig.left = geos.left; return geos.n;
}
fitRig.cache = CACHE; fitRig.scaleOf = (m, body) => scaleOf({ key: '', m }, hipY(body));
fitRig.keep = 24; // tenues hors d'usage gardées prêtes (qui revient ou s'habille pareil ne refait pas le calcul)
fitRig.plain = (body) => { unfitRig(body); body.traverse((o) => { if (o.isSkinnedMesh && !o.userData.fused) o.geometry = plain(o); }); }; // enfant, corps nu : morphs figés, sans couches
fitRig.sync = false; // vrai : tout sur place, sans Worker (outils de mesure : tools/pw/clip.mjs, rig.mjs)
fitRig.idle = () => new Promise((ok) => { const t = () => (JOBS.size ? setTimeout(t, 8) : ok()); t(); }); // plus aucun calcul en cours
