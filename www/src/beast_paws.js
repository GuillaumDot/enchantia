// www/src/beast_paws.js — Pose les pattes des bêtes .glb sur le vrai sol (les pas sont décidés par beast_step.js), après toutes les
// autres retouches de la pose (ANIM_HOOKS.beastLast, appelé par beast_gait) : le tronc descend juste assez pour que les pattes portent,
// l'épaule et la hanche glissent avec la patte, puis chaque patte se plie pour atteindre son point. Une patte occupée à autre chose
// (couchée, assise, cabrée, qui gratte, qui frappe, en plein bond) garde sa pose : l'écart à la pose de marche (l.gh, l.gk posés par
// beast_gait) la rend au geste, en douceur. Près de la caméra seulement (u.lodNear) ; loin, la pose de beast_gait. État : u.pawS.
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { PAWS, pawsNew, pawsStep, legOf, legSolve, reachDrop } from './beast_step.js';
import { groundUnder } from './foot_plant.js';

const V = new THREE.Vector3(), I = new THREE.Matrix4(), O = {}, W = [0, 0, 0, 0];
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), s01 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function measure(R) { // pattes au repos, dans le repère du modèle (beast_quad : os sans rotation de repos, quad.paw = bout de chaque patte)
  const P = R.P, at = (b) => R.rest.get(b), r = at(P.root), sp = at(P.spine);
  return P.legs.map((l, i) => { const h = at(l.hip), k = at(l.knee), w = R.info.paw[i], j = [r.x + sp.x + h.x, r.y + sp.y + h.y, r.z + sp.z + h.z];
    return { L: legOf([k.x, k.y, k.z], [w[0] - j[0] - k.x, w[1] - j[1] - k.y, w[2] - j[2] - k.z], l.front), h, home: [w[0], w[2]], dz: w[2] - j[2] }; }); // dz : bout de la patte devant (+) ou derrière l'épaule, au repos
}

function paws(R, dt, mesh) {
  const u = mesh.userData, P = R.P, info = R.info; if (!info.paw || !P.spine || P.legs.length !== 4 || !P.legs[0].knee) return;
  const S = u.pawS || (u.pawS = { G: pawsNew(), M: null, B: { home: [[0, 0], [0, 0], [0, 0], [0, 0]], gw: null, limp: -1, k: 1 }, w: [0, 0, 0, 0], x: NaN, z: NaN, vx: 0, vz: 0, yaw: 0, yr: 0, dr: [0, 0], dv: [0, 0], f: 0 }), G = S.G;
  if (u.lodNear === false || !u.gh || u.off || u.seat || u.lift > 0.02) { if (G.on && S.M) for (let i = 0; i < 4; i++) P.legs[i].hip.position.copy(S.M[i].h); G.on = false; S.x = NaN; S.w.fill(0); S.dr[0] = S.dr[1] = S.dv[0] = S.dv[1] = 0; return; } // l'épaule glissée revient à sa place : loin, plus rien ne la remet
  const M = S.M || (S.M = measure(R)), sc = mesh.scale.x || 1, p = mesh.position, yaw = mesh.rotation.y, B = S.B, H = info.hipH * sc, gh = u.gh, ground = (x, z) => groundUnder(gh, x, z);
  // combien chaque patte appartient à la marche : la pose rendue par les gestes, comparée à celle de la marche seule
  const r0 = R.rest.get(P.spine), far = Math.max(Math.abs(P.spine.position.z - r0.z) / 0.5, (P.spine.position.y - r0.y) / 0.22) / info.hipH, own = (R.pawW === undefined ? 1 : R.pawW) * (1 - s01(0.5, 1, far)); // tronc lancé loin de ses pattes (morsure, bond, saut de joie) : elles le suivent
  let any = 0; for (let i = 0; i < 4; i++) {
    const l = P.legs[i], e = Math.abs(l.hip.rotation.x - l.gh) + 0.6 * Math.abs(l.knee.rotation.x - l.gk) + Math.abs(l.hip.rotation.z) * 0.5, t = own * (i === B.limp ? 1 : 1 - s01(0.14, 0.4, e));
    S.w[i] = t < S.w[i] ? Math.max(t, S.w[i] - dt * 9) : Math.min(t, S.w[i] + dt * 4); W[i] = S.w[i] * S.w[i] * (3 - 2 * S.w[i]); any = Math.max(any, W[i]);
  }
  // le corps : vitesse et virage mesurés sur la position montrée
  if (dt > 0) {
    if (Number.isFinite(S.x) && Math.hypot(p.x - S.x, p.z - S.z) > Math.max(0.6, 14 * dt)) { S.x = NaN; G.on = false; }
    const ix = Number.isFinite(S.x) ? (p.x - S.x) / dt : 0, iz = Number.isFinite(S.x) ? (p.z - S.z) / dt : 0, kv = Math.min(1, dt * 14); if (!Number.isFinite(S.x)) { S.vx = S.vz = 0; S.yaw = yaw; }
    S.vx += (ix - S.vx) * kv; S.vz += (iz - S.vz) * kv; S.yr += (wrap(yaw - S.yaw) / dt - S.yr) * Math.min(1, dt * 10); S.x = p.x; S.z = p.z; S.yaw = yaw;
  }
  if (any < 0.004) { G.on = false; S.dr[0] = S.dr[1] = S.dv[0] = S.dv[1] = 0; return; }
  const m = R.m; B.x = p.x; B.z = p.z; B.vx = S.vx; B.vz = S.vz; B.yaw = yaw; B.yr = S.yr; B.h = H; B.gw = R.gw; B.stride = R.stride; B.ph = R.back ? 1 - R.ph : R.ph; B.limp = u.limpL >= 0 && !R.dead ? u.limpL : -1; B.k = (1 - 0.45 * m[0]) * (1 + 0.35 * R.pull);
  for (let i = 0; i < 4; i++) { B.home[i][0] = M[i].home[0] * sc; B.home[i][1] = M[i].home[1] * sc; }
  pawsStep(G, B, dt, ground);
  // le tronc : hauteur que permettent les pattes de devant, puis de derrière ; il descend et bascule d'autant (jamais de cassure)
  const sp = P.spine, mid = Math.max(G.trav / 2 * (1 - PAWS.glide), G.trav / 2 - PAWS.gMax * H), lx = S.vx * PAWS.lead, lz = S.vz * PAWS.lead, wo = PAWS.w; sp.updateWorldMatrix(true, false); // lx, lz : un temps d'avance, le retard du ressort est rattrapé
  for (let g = 0; g < 2; g++) {
    let need = 0; for (let i = g * 2; i < g * 2 + 2; i++) { const L = M[i].L, RR = (L.l1 + L.l2) * PAWS.reach * sc; V.copy(M[i].h).applyMatrix4(sp.matrixWorld); V.x += lx; V.z += lz; const c = clamp((G.p[i].x - V.x) * Math.sin(yaw) + (G.p[i].z - V.z) * Math.cos(yaw), -PAWS.gMax * H / PAWS.glide, PAWS.gMax * H / PAWS.glide) * PAWS.glide; need = Math.max(need, reachDrop(G.p[i], V.x + Math.sin(yaw) * c, V.y, V.z + Math.cos(yaw) * c, RR, mid) * W[i]); }
    const RR = (M[g * 2].L.l1 + M[g * 2].L.l2) * PAWS.reach * sc, base = (RR - Math.sqrt(RR * RR - Math.min(mid, RR * 0.8) ** 2)) * PAWS.low * (W[g * 2] + W[g * 2 + 1]) / 2, T = clamp(Math.max(need, base), 0, 0.4 * H), n = Math.max(1, Math.ceil(dt / 0.012)), k = dt / n; for (let q = 0; q < n; q++) { S.dv[g] += (wo * wo * (T - S.dr[g]) - 2 * wo * S.dv[g]) * k; S.dr[g] += S.dv[g] * k; }
  }
  const zf = (M[0].h.z + M[1].h.z) / 2, zh = (M[2].h.z + M[3].h.z) / 2; sp.position.y -= (S.dr[0] * -zh + S.dr[1] * zf) / (zf - zh) / sc; sp.rotation.x += Math.atan((S.dr[0] - S.dr[1]) / ((zf - zh) * sc)); sp.updateWorldMatrix(false, false); I.copy(sp.matrixWorld).invert();
  for (let i = 0; i < 4; i++) {
    const l = P.legs[i], L = M[i], w = W[i], q = G.p[i]; l.hip.position.copy(L.h); if (w < 0.004) continue;
    V.set(q.x, q.y, q.z).applyMatrix4(I); const gl = clamp((V.z - L.h.z - L.dz) * PAWS.glide, -PAWS.gMax * info.hipH, PAWS.gMax * info.hipH) * w; l.hip.position.z += gl;
    legSolve(L.L, V.x - L.h.x, V.y - L.h.y, V.z - L.h.z - gl, O); const a = l.hip.rotation, b = l.knee.rotation; a.set(a.x + (O.h - a.x) * w, a.y, a.z + (O.z - a.z) * w); b.set(b.x + (O.k - b.x) * w, b.y, b.z);
  }
}
ANIM_HOOKS.beastLast = paws;
