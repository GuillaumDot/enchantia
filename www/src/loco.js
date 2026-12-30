// www/src/loco.js — Locomotion visuelle : la position simulée (case de 2 m) est suivie à vitesse réelle, pas par lissage exponentiel.
// Accélération / freinage (inertie), arrivée sans dépassement, rotation lissée, inclinaison en course et en virage,
// pieds collés au sol (surface lissée du relief), cadence du cycle de marche synchronisée à la vitesse.
import { cubic, reliefCell } from './relief.js';
import { GAIT0, turnRate, cornerK, leanStep } from './gait.js';
import { BUMP, bumpTop, clearSpot, steerBy } from './bumps.js';
import { bodyRadius } from './body_col.js';
import { beastGait } from './beast_step.js';
import { TURN, beatOf, calmOf, cruise, paceTo, turnStep } from './body_turn.js'; // l'habitant qui n'est pas pressé : rotation bornée, élan et frein doux, petit pas sans se retourner

const SNAP = 8, SL = [0, 0], BEAST0 = beastGait(60); // m (au-delà : téléportation) ; élan, freinage, virage et buste : la démarche de chacun (gait.js, u.gait)
const WALK_V = { rig: 1.5, proc: 2.6 }; // m/s couverts par le cycle walk à vitesse 1 (rig : 1,0 s, vitesse moyenne du pied d’appui mesurée ; procédural : 0,63 s)
export const LOCO = { vNpc: 2.0, rateMin: 0.45, rateMax: 2.2 };
export function strideK(spd) { return Math.max(1, Math.min(1.45, 1 + (spd - 1.9) * 0.22)); } // foulée du rig : > 1 en course (human_pose.js)
strideK.run = (v) => Math.max(0.5, Math.min(1.4, v * (0.78 - 0.03 * v) / 2.9)); // course : la cadence bouge peu (0,7 s par cycle), c'est la foulée qui s'allonge ; en part des 2,9 m du clip
strideK.pace = (v) => Math.max(0.6, Math.min(1.25, Math.sqrt(Math.max(0, v) / 1.4))); // marche : qui flâne fait de petits pas, qui se presse en fait de plus grands (pas et cadence montent ensemble)

const row = (h, r, x, t) => cubic(h[r | ((x - 1) & 63)], h[r | (x & 63)], h[r | ((x + 1) & 63)], h[r | ((x + 2) & 63)], t);
// Hauteur du sol en un point monde (m) : surface lissée entre les centres de cases (fenêtre 64 x 64 repliée de render3d),
// la même que le maillage du sol (gfx_terrain.js) : les pieds suivent la pente, jamais de marche.
export function groundSmooth(h, wx, wz) {
  const L = h.lv; if (L && wx > L.x0 && wx < L.x1 && wz > L.z0 && wz < L.z1) return L.y; // le plancher de l'étage où est le héros (groundSmooth.level)
  const fx = wx / 2, fz = wz / 2, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz, w = h.win;
  if (w && h.grid && (ix - 1 < w[0] || ix + 2 > w[2] || iz - 1 < w[1] || iz + 2 > w[3])) return cubic(far(h, iz - 1, ix, tx), far(h, iz, ix, tx), far(h, iz + 1, ix, tx), far(h, iz + 2, ix, tx), tz); // hors de la fenêtre remplie : le relief lui-même
  return cubic(row(h, ((iz - 1) & 63) << 6, ix, tx), row(h, (iz & 63) << 6, ix, tx), row(h, ((iz + 1) & 63) << 6, ix, tx), row(h, ((iz + 2) & 63) << 6, ix, tx), tz);
}
// Hauteur d'une case (x, y entiers) dans une fenêtre du rendu (hmap marche, gmap sol nu, wmap eau) : la fenêtre repliée ne vaut que
// pour les cases que gfx_terrain.fillRelief vient d'y écrire (h.win) ; au-delà (bornes et charrettes à 36 cases, ruines à 60, port,
// image qui suit un saut avant syncChunks) l'indice replié tombe sur une autre case : on lit alors le relief (relief.js).
const _R = {}, far = (h, y, x, t) => cubic(base(h, x - 1, y), base(h, x, y), base(h, x + 1, y), base(h, x + 2, y), t);
const base = groundSmooth.base = (h, x, y) => {
  const w = h.win; if (!w || !h.grid || (x >= w[0] && x <= w[2] && y >= w[1] && y <= w[3])) return h[((y & 63) << 6) | (x & 63)];
  reliefCell(h.grid, x, y, _R); return h.foot ? h.foot(h, x, y, _R) : _R[h.pick]; // h.foot : les pieds sont au fond de l'eau, pas dessus (gfx_terrain.js)
};
groundSmooth.cell = (h, x, y) => { const L = h.lv; return L && x * 2 > L.x0 && x * 2 < L.x1 && y * 2 > L.z0 && y * 2 < L.z1 ? L.y : base(h, x, y); };
groundSmooth.level = (h, box) => { h.lv = box; }; // { x0, x1, z0, z1, y } en m : tout ce qui se pose dans cette boîte (corps, meubles, feux, caméra) se pose à y ; null : le relief (gfx_interior.js)
groundSmooth.walls = (h, box) => { h.room = box; }; // même boîte : les murs de la pièce ouverte. Qui est dedans et y a sa case n'en sort pas, même écarté par un meuble ou par quelqu'un
const WALL = 0.25, within = (b, x, z) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1, inner = (v, lo, hi, was) => Math.max(Math.min(lo + WALL, was), Math.min(Math.max(hi - WALL, was), v)); // m entre le milieu d'un corps et un mur ; plus près (il passe la porte) : il ne s'en rapproche pas

function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

// L'état de marche d'un corps (vitesse, cap, penchés) : créé ICI seulement, et réparé s'il arrive incomplet ou non fini. Un module qui
// posait `u.mv = {}` avant le premier pas (garde déjà sur le rempart quand le héros était loin) donnait une vitesse NaN : corps sans
// position pour de bon, invisible, et son d'alerte qui levait une exception. stepLocomotion.mv(mesh) pour qui en a besoin avant la marche.
function mvOf(mesh) {
  const u = mesh.userData, m = u.mv; if (m && Number.isFinite(m.vx + m.vz + m.yaw + m.lean + m.bank)) return m;
  if (!Number.isFinite(mesh.rotation.y)) mesh.rotation.y = 0;
  return (u.mv = Object.assign(m || {}, { vx: 0, vz: 0, yaw: mesh.rotation.y, lean: 0, bank: 0 }));
}

// Se tourner vers un point (x, z monde) : l'orientation tient à l'arrêt, la marche la reprend ensuite.
export function faceToward(mesh, x, z) {
  if (!mesh || !Number.isFinite(x) || !Number.isFinite(z)) return;
  const u = mesh.userData, mv = mvOf(mesh);
  if (!(Math.hypot(x - mesh.position.x, z - mesh.position.z) > 0.05)) return;
  mv.yaw = Math.atan2(x - mesh.position.x, z - mesh.position.z);
  if (u.faction !== 0 && !u.fight && !u.beast) { const f = u.fcY || (u.fcY = { yaw: 0, t: 0 }); f.yaw = mv.yaw; f.t = TURN.hold; } // un habitant : ce cap tient (npc_life.npcPost le lit), sa routine ne le reprend pas aussitôt
}
// Angle (rad, positif) qui le sépare du cap demandé ; le cap demandé tant qu'il tient (undefined ensuite ; une fois par image) ; est-il
// presque tourné, donc prêt pour son geste ? (q.tw : l'attente, 0,8 s au plus ; o : l'autre, qui doit lui faire face aussi). Héros, combat, bête, marche : toujours prêt.
faceToward.left = (mesh) => { const u = mesh.userData, f = u.fcY; return u.mv ? Math.abs(wrap((f && f.t > 0 ? f.yaw : u.mv.yaw) - mesh.rotation.y)) : 0; };
faceToward.held = (u) => { const f = u.fcY; return f && f.t > 0 && !u.fight ? f.yaw : undefined; }; // le temps s'écoule dans stepLocomotion : aussi pour un corps trop loin pour être animé (sinon il se tournait une minute après vers un point vide)
faceToward.ready = (mesh, q, dt, o) => {
  const u = mesh.userData; if (!u.mv || !calmOf(u, u.mv) || u.spd > 0.25) return true;
  q.tw = (q.tw ?? TURN.wait) - dt; return q.tw <= 0 || (faceToward.left(mesh) < TURN.left && (!o || Math.abs(wrap(Math.atan2(mesh.position.x - o.position.x, mesh.position.z - o.position.z) - o.rotation.y)) < 2 * TURN.left));
};

// Cheval attelé : le conducteur (cart_drive.js) l'a déjà placé pour cette image ; ici le corps : l'encolure vers le virage, l'échine sur la pente, la cadence des jambes.
function led(mesh, u, mv, dr, dt, hmap) {
  const p = mesh.position, sh = u.shaft, base = sh && sh[1]-- > 0 ? sh[0] : dr.yaw, dy = wrap(base + Math.max(-0.24, Math.min(0.24, wrap(dr.yaw - base))) - mesh.rotation.y), turn = dy * Math.min(1, dt * 10);
  p.x = dr.x; p.z = dr.z; mesh.rotation.y = wrap(mesh.rotation.y + turn); mv.yaw = mv.hd = mesh.rotation.y; mv.tw = 0; mv.lean = 0; mv.bank += (Math.max(-0.05, Math.min(0.05, -dr.k * dr.v * dr.v * 0.02)) - mv.bank) * Math.min(1, dt * 5);
  if (hmap) { const ax = Math.sin(mesh.rotation.y) * 0.7, az = Math.cos(mesh.rotation.y) * 0.7, pit = Math.atan((groundSmooth(hmap, p.x + ax, p.z + az) - groundSmooth(hmap, p.x - ax, p.z - az)) / 1.4); p.y = groundSmooth(hmap, p.x, p.z); mv.pit = (mv.pit || 0) + (Math.max(-0.5, Math.min(0.5, pit)) - (mv.pit || 0)) * Math.min(1, dt * 6); }
  const v = Math.abs(dr.v); mesh.rotation.x = (u.strain || 0) - (mv.pit || 0); mesh.rotation.z = mv.bank; u.spd = v; u.rate = Math.max(LOCO.rateMin, Math.min(LOCO.rateMax, v / (u.rig ? WALK_V.rig * strideK(v) : WALK_V.proc))); return v; // à reculons : le même pas
}

// Une frame pour une entité : suit la cible (tx, tz), oriente, colle au sol, fixe u.spd (m/s) et u.rate (cadence d'anim).
export function stepLocomotion(mesh, tx, tz, dt, hmap) {
  const u = mesh.userData, p = mesh.position;
  const mv = mvOf(mesh);
  if (mesh.rotation.order !== 'YXZ') mesh.rotation.order = 'YXZ'; if (Math.abs(tx - p.x) > 2048 && stepLocomotion.band) stepLocomotion.band(mesh, mv, tx, hmap); // entré dans une mine ou sorti : il change de repère sans changer de place (gfx_twin.js)
  if (mv.cx || mv.cz) { p.x -= mv.cx; p.z -= mv.cz; mv.cx = mv.cz = 0; } if (mv.qx || mv.qz) { p.x -= mv.qx; p.z -= mv.qz; mv.qx = mv.qz = 0; } // l'écart au décor et aux autres corps (body_sep.js) de l'image d'avant est rendu : le pas se calcule sur la vraie route
  if (u.vlt && u.vlt.step(mesh, tx, tz, dt, hmap)) return u.spd || 0; // il franchit un obstacle : vault_fx.js tient le corps
  const fc = u.fcY; if (fc && fc.t > 0 && dt > 0) fc.t = u.fight ? 0 : fc.t - dt;
  const st = u.seat; // tenu par ce qui le porte (roulier sur son banc : cart_fx.js) : ni pas ni inertie
  if (u.spot && u.spot.talk && (st || u.off || u.lift || u.fight)) u.spot = null; // le pas de causerie (talk_body.js) s'efface devant tout ce qui tient le corps
  if (st && Number.isFinite(st.x)) { p.set(st.x, st.y, st.z); mesh.rotation.set(st.rx || 0, st.yaw, st.rz || 0); mv.vx = mv.vz = 0; mv.yaw = st.yaw; mv.tx = tx; mv.tz = tz; mv.lt = 0; u.spd = 0; u.rate = 1; return 0; }
  const dr = u.drive; if (dr && dr.on > 0 && dt > 0 && dt < 1) { dr.on--; mv.tx = tx; mv.tz = tz; mv.lt = 0; return led(mesh, u, mv, dr, dt, hmap); } // cheval attelé, mené par son conducteur (cart_drive.js)
  const so = u.spot; // pas fait vers la chose qu'on touche (anim_live.js) : tenu tant que la case simulée ne change pas
  if (so) { if (so.tx === undefined) { so.tx = tx; so.tz = tz; } if (so.tx !== tx || so.tz !== tz) u.spot = null; else { tx = so.x; tz = so.z; } }
  if (u.off) { tx += u.off[0]; tz += u.off[1]; } // contre la paroi qu'il grimpe, ou sur le faîte (climb_fx.js)
  const sg = u.stg; if (sg) { tx += sg[0]; tz += sg[1]; } // titubation (stagger_fx.js) : de vrais pas loin du coup, face à lui, puis retour
  const B = hmap && hmap.bumps, blim = !B || u.off || u.lift ? 99 : u.agile ? BUMP.mantle : BUMP.step; u.gh = hmap; // bosses franchies sans détour (bumps.js) ; u.gh : le sol pour les pieds (foot_plant.js)
  const rad = Math.min(BUMP.reg, bodyRadius.fromMesh(mesh)); // jamais plus que la marge où les obstacles sont inscrits (sinon il entre dedans, puis saute)
  if (mv.jm > 0.6 && Math.hypot(tx - p.x, tz - p.z) < (u.enR === 0 ? 0.3 : 2.2)) { if (B && u.enR !== 0) clearSpot.hard(B, p.x, p.z, p.x, p.z, rad, SL); if (!B || u.enR === 0 || Math.hypot(SL[0] - p.x, SL[1] - p.z) < 0.02) mv.jm = 0; } // il a rattrapé sa case et n'est plus dans la pièce : il contourne de nouveau
  const hlim = mv.jm > 0.6 || (u.spot && !u.spot.talk) ? BUMP.hard : blim; // qui vient au contact d'un objet exprès (u.spot : pousser, s'adosser) s'en approche ; les autres contournent ses boîtes dures
  const rb = hmap && hmap.room, hold = !!rb && blim < 99 && within(rb, tx, tz) && within(rb, p.x, p.z), hx = p.x, hz = p.z, ax0 = tx, az0 = tz;
  if (blim < 99) { const c = mv.cs || (mv.cs = [0, 0, NaN, NaN, -1]); if (c[2] !== tx || c[3] !== tz || c[4] !== B.n || c[5] !== hlim || (mv.be && mv.lt > 1.5)) { clearSpot(B, tx, tz, p.x, p.z, hlim, rad, c); c[2] = tx; c[3] = tz; c[4] = B.n; c[5] = hlim; } tx = c[0]; tz = c[1]; if (hold) { tx = inner(tx, rb.x0, rb.x1, ax0); tz = inner(tz, rb.z0, rb.z1, az0); } } // pas debout dans un rocher ni dans une caisse, ni de l'autre côté du mur
  if (mv.lx || mv.lz) { p.x -= mv.lx; p.z -= mv.lz; mv.lx = mv.lz = 0; } // fente du coup (fight_fx.js) : ôtée avant le pas, remise après
  let dx = tx - p.x, dz = tz - p.z, dist = Math.hypot(dx, dz);
  if (!(dist <= SNAP)) { p.x = tx; p.z = tz; mv.vx = mv.vz = 0; dist = 0; dx = dz = 0; } // apparition / téléportation (ou position NaN)
  if (!(dt > 0) || !(dt < 1)) { if (hmap) p.y = groundSmooth(hmap, p.x, p.z); return u.spd || 0; } // 1re frame / onglet réveillé : dt invalide
  // PNJ : la simulation avance par cases à sa propre cadence (broute 1,8 s, fuite 0,5 s) -> croisière = reste à parcourir / cadence mesurée
  mv.lt = (mv.lt || 0) + dt; const qi = calmOf(u, mv), cm = dist > 4.2 ? 0 : qi, G = u.gait || (u.beast ? BEAST0 : GAIT0); // cm : 2 au pas, 1 il court, 0 réponse vive ; une bête trop loin pour avoir sa fiche (gait_feed) vire comme une bête moyenne
  if (tx !== mv.tx || tz !== mv.tz) {
    if (mv.tx !== undefined && mv.lt > 0.12) mv.iv = mv.lt > 2.6 ? u.pace || mv.iv || 1 : mv.iv ? mv.iv + (mv.lt - mv.iv) * 0.6 : mv.lt;
    mv.tx = tx; mv.tz = tz; mv.lt = 0; mv.sx = p.x; mv.sz = p.z; mv.cv = Math.max(0.8, Math.min(7.5, (dist / Math.max(0.25, mv.iv || u.pace || 1)) * 0.97)); // 3 % de retard : jamais d'arrêt entre deux cases ; sx, sz : d'où part ce pas (il finit d'aplomb dans ce sens)
    if (cm === 2) mv.cv = cruise(dist, beatOf(u, mv));
  }
  mv.bk = cm && dist > 1e-3 && dist < TURN.step && (mv.bk || (u.spd || 0) < TURN.rest) ? 1 : 0; // moins d'un pas à faire, à l'arrêt : de côté ou à reculons, sans se retourner
  if (u.push > 0) u.push -= dt; const direct = u.faceLock || u.push > 0 || !!sg || !!(cm && mv.bk), wk = cm && !direct; // porté contre une paroi, projeté par un coup (anim_blow.js) : il glisse droit, sans virage
  const tc = cm === 2 ? beatOf(u, mv) : 0, vmax = (u.push > 0 ? 6 : sg ? sg[2] : u.vmax || mv.cv || LOCO.vNpc) + Math.max(0, dist - (cm === 2 ? 4.2 : 3.2)) * 1.5; // rattrapage seulement si la simulation a pris > 1,5 case d’avance
  const want0 = dist > 1e-3 && !u.lock ? Math.min(vmax, cm === 2 ? paceTo(G, mv, dist, !u.spot && u.enR !== 0, tc) : Math.sqrt(2 * G.dec * dist)) : 0; // freinage pour s'arrêter pile sur la case ; u.lock : il se relève d'abord (anim_flow.js)
  const y0 = mesh.rotation.y, sp0 = wk ? Math.max(0, mv.vx * Math.sin(y0) + mv.vz * Math.cos(y0)) : Math.hypot(mv.vx, mv.vz), near = wk && dist <= TURN.near; if (wk) mv.hd = y0; if (!Number.isFinite(mv.hd)) mv.hd = sp0 > 0.05 ? Math.atan2(mv.vx, mv.vz) : mesh.rotation.y;
  const ht = dist > 1e-3 ? (blim < 99 && dist > 0.3 ? steerBy(B, p.x, p.z, tx, tz, Math.atan2(dx, dz), hlim, mv, rad) : Math.atan2(dx, dz)) : mv.hd, da = wrap(ht - mv.hd), tr = (direct ? 99 : u.fight ? turnRate(G, sp0) * 2 : Math.min(TURN.live, turnRate(G, sp0))) * dt; mv.ah = ht; // cap voulu (la tête le devance : npc_life.npcPost)
  if (wk) { if (want0 > 0 && !near) mv.yaw = ht; } else mv.hd = wrap(mv.hd + (da > tr ? tr : da < -tr ? -tr : da)); // au pas, il va où son corps regarde, et le corps se tourne ; le cap tourne à sa vitesse : un arc en marche, un pivot à l'arrêt
  const ck = direct ? 1 : near ? (Math.cos(da) > 0 ? 1 : 0) : cornerK(wrap(ht - mv.hd)), want = want0 * (sp0 < 0.6 ? ck * ck * ck : ck) * (mv.bu ? 0.4 : 1), lim = (u.push > 0 ? 40 : want > sp0 ? (cm === 2 ? G.wa : G.acc) : cm === 2 ? (ck < 0.9 || mv.lt > tc ? TURN.late + 1 : G.wd * 1.2) : G.dec) * dt; // il ralentit avant un virage serré ; à l'arrêt il pivote d'abord, puis part
  const sp1 = want > sp0 ? Math.min(want, sp0 + lim) : Math.max(want, sp0 - lim);
  mv.vx = Math.sin(mv.hd) * sp1; mv.vz = Math.cos(mv.hd) * sp1;
  let nx = p.x + mv.vx * dt, nz = p.z + mv.vz * dt, hit = false;
  if (blim < 99 && hlim < BUMP.hard) { clearSpot.hard(B, nx, nz, p.x, p.z, rad, SL); nx = SL[0]; nz = SL[1]; const jam = (qi || (!u.gait && !u.beast)) && sp1 > 0.3 && Math.hypot(nx - p.x, nz - p.z) < sp1 * dt * 0.4; mv.jm = jam ? (mv.jm || 0) + dt : Math.max(0, (mv.jm || 0) - dt * 0.2); hit = !!jam && sp1 > TURN.push; if (hit && cm) { mv.vx *= TURN.push / sp1; mv.vz *= TURN.push / sp1; } } // arrêté par une pièce dure : il pousse à petits pas, il ne court pas sur place
  if (dist <= sp1 * dt + 1e-3 || (Math.hypot(tx - nx, tz - nz) < (cm === 2 ? 0.012 : 0.05) && sp1 < 0.6)) { nx = tx; nz = tz; mv.vx = mv.vz = 0; if (!direct && !wk && sp0 > 0.25) { const fx = tx - (mv.sx ?? p.x), fz = tz - (mv.sz ?? p.z); mv.yaw = mv.hd = Math.hypot(fx, fz) > 0.3 ? Math.atan2(fx, fz) : ht; } } // arrivé : posé sur sa case, d'aplomb dans le sens de sa marche
  else if (want0 > 0) { const ex = tx - nx, ez = tz - nz, el = Math.hypot(ex, ez), lat = (ex * mv.vz - ez * mv.vx) / Math.max(0.2, sp1); if (el < 1.2 && Math.abs(lat) > 0.02) { nx += (ex / el) * Math.min(el, 0.6 * dt); nz += (ez / el) * Math.min(el, 0.6 * dt); } } // près du but, l'arc se resserre : jamais d'orbite autour de la case
  const cl = u.clr; if (cl && (cl[0] || cl[1])) { mv.cx = cl[0]; mv.cz = cl[1]; } // écarté du décor qu'il frôle (body_clear.js) : un pas de côté posé par-dessus la route, sans virage ni retard
  const sq = u.sepS; if (sq) { if (sq.on-- <= 0) { const k = Math.exp(-dt * 4); sq.x *= k; sq.z *= k; sq.qx *= k; sq.qz *= k; sq.vx = sq.vz = 0; } mv.qx = sq.qx; mv.qz = sq.qz; } // il se range devant un autre corps
  p.x = nx + (mv.cx || 0) + (mv.qx || 0); p.z = nz + (mv.cz || 0) + (mv.qz || 0); const lg = u.lng; if (lg && (lg[0] || lg[1])) { p.x += (mv.lx = lg[0]); p.z += (mv.lz = lg[1]); } // il se fend jusqu'à la cible puis revient sur sa case
  if (hold) { const wx = inner(p.x, rb.x0, rb.x1, hx), wz = inner(p.z, rb.z0, rb.z1, hz); mv.cx = (mv.cx || 0) + wx - p.x; mv.cz = (mv.cz || 0) + wz - p.z; p.x = wx; p.z = wz; } // les murs de la pièce
  mv.lift = (mv.lift || 0) + ((u.lift || 0) - (mv.lift || 0)) * Math.min(1, dt * 4); // lift : couché sur un lit (gfx_interior), assis sur un siège : on y monte, on n'y saute pas
  const top = blim < 99 ? bumpTop(B, p.x, p.z) : 0, bt = top > blim ? 0 : top < BUMP.step ? top * 0.7 : top, bl = mv.bl || 0; // sur la bosse : un pas posé dessus, ou il se hisse
  mv.bu = bt - bl > 0.3; if (mv.bu && !mv.bm && bt > BUMP.step) mv.bm = bt; // mv.bm : il se hisse (walk_fx.js joue le geste)
  mv.bl = bl + (bt - bl) * Math.min(1, dt * (mv.bu ? 3.2 : 9));
  if (hmap) p.y = groundSmooth(hmap, p.x, p.z) + mv.lift + mv.bl;
  const sp = Math.hypot(mv.vx, mv.vz), ss = hit ? Math.min(sp, TURN.push) : sp;
  if (sp > 0.25 && !direct && !wk) mv.yaw = Math.atan2(mv.vx, mv.vz);
  const sh = u.shaft, held = !!sh && sh[1]-- > 0; if (held) mv.yaw = sh[0]; // cheval entre ses brancards (cart_rig.js) : le corps garde le cap de l'attelage, quel que soit son pas
  const dy = wrap(mv.yaw - mesh.rotation.y), turn = held ? (mv.tw = 0, dy * Math.min(1, dt * 12)) : turnStep(G, mv, dy, sp, dt, cm || (G.beast ? 1 : 0), u.fight);
  mesh.rotation.y = wrap(mesh.rotation.y + turn);
  const yawRate = dt > 0 ? turn / dt : 0, accel = dt > 0 ? (ss - (u.spd || 0)) / dt : 0;
  mv.lean = leanStep(mv, Math.min(0.15, sp * G.lean + Math.max(-0.06, Math.min(0.07, accel * 0.012))), G.settle, dt); // buste en avant en course ; à l'arrêt il continue sur sa lancée puis revient
  mv.bank += (Math.max(-0.1, Math.min(0.1, -yawRate * sp * 0.012)) - mv.bank) * Math.min(1, dt * 8); // penche dans le virage
  if (hmap && !u.beast) { const ax = Math.sin(mesh.rotation.y) * 0.6, az = Math.cos(mesh.rotation.y) * 0.6, g = (groundSmooth(hmap, p.x + ax, p.z + az) - groundSmooth(hmap, p.x - ax, p.z - az)) / 1.2; mv.sl = (mv.sl || 0) + ((sp > 0.3 && !u.lift ? Math.max(-0.07, Math.min(0.13, g * 0.32)) : 0) - (mv.sl || 0)) * Math.min(1, dt * 4); } // penché dans la montée, retenu dans la descente
  mesh.rotation.x = (/^(walk|limp|idle)/.test(u.anim) ? mv.lean + (mv.sl || 0) : 0) + (u.strain || 0); mesh.rotation.z = mv.bank; // u.strain : arc-bouté contre un objet (gfx_heft.js)
  if (hmap && u.beast) { // quadrupède : l'échine suit la pente (avant-main plus haute en montée)
    const ax = Math.sin(mesh.rotation.y) * 0.7, az = Math.cos(mesh.rotation.y) * 0.7, pit = Math.atan((groundSmooth(hmap, p.x + ax, p.z + az) - groundSmooth(hmap, p.x - ax, p.z - az)) / 1.4);
    mv.pit = (mv.pit || 0) + (Math.max(-0.5, Math.min(0.5, pit)) - (mv.pit || 0)) * Math.min(1, dt * 6); mesh.rotation.x -= mv.pit;
  }
  u.spd = ss + (u.spdX || 0); // u.spdX : un pas posé hors de la case (work_more.js : le paysan avance le long du sillon)
  u.rate = Math.max(LOCO.rateMin, Math.min(LOCO.rateMax, ss / (u.rig ? WALK_V.rig * strideK(ss) : WALK_V.proc)));
  return sp;
}

// Le corps reste-t-il montré ? Un coup mortel se résout après la lecture des événements : une image se dessine avant l'annonce de la mort (fx_router pose
// alors keepVisible). Sans ce délai de trois images, il s'éteignait un instant et le plan du coup décisif n'avait plus de sujet. Mort dès l'arrivée : jamais.
stepLocomotion.stays = (u, alive) => { u.staysN = alive ? 3 : Math.max(0, (u.staysN | 0) - 1); return u.staysN > 0; };
stepLocomotion.mv = mvOf;
