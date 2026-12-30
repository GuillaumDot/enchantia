// www/src/gfx_cam_follow.js — Suivi caméra : héros lissé (position du mesh, pas la case), anticipation dans le sens de marche,
// hauteur du sol lissée, cadrage automatique du combat (tous les combattants à l'écran, acteur du tour mis en avant), anti-collision terrain.
// Comme un cadreur : ressorts critiques (la caméra prend son élan et se pose, sans à-coup ni rebond), vitesse du héros filtrée (le
// moindre pas ne la fait pas sursauter), zone morte à l'arrêt (piétiner, se tourner, ramasser : le cadre ne bouge pas), hauteur qui suit
// le relief sans tressauter, léger recul quand il court, dégagement au-dessus d'une colline qui monte vite et redescend en douceur.
import { getNpc } from './state.js';
import { groundSmooth } from './loco.js';

const LEAD_S = 0.1, LEAD_MAX = 3.4, FOLLOW_W = 6.5, SNAP_M = 18, EYE_Y = 0.9, CB_R = 22, CLEAR_M = 1.1;
const DEAD_M = 0.45, VEL_W = 7, LIFT_W = 2.6, LIFT_DEAD = 0.12, RUN_D = 0.07, COL_UP = 7, COL_DN = 2.2, FRAME_W = 3.4;
const _n = {}, ease = (k, dt) => 1 - Math.exp(-k * dt), sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// Ressort critique exact sur o[k] (vitesse o[k + 'V']) vers « to », raideur w : x(t) = cible + (c1 + c2·t)·e^(−wt). Ni à-coup ni rebond.
function spring(o, k, to, w, dt) {
  const v = k + 'V', e = Math.exp(-w * dt), c1 = o[k] - to, c2 = (o[v] || 0) + w * c1;
  o[k] = to + (c1 + c2 * dt) * e; o[v] = (c2 - w * (c1 + c2 * dt)) * e;
}

// Deux ressorts en cascade (visée o[k + 'G'] puis valeur) : la grue s'élance en douceur et se pose, sans départ sec ni arrêt net.
// Une valeur posée d'ailleurs (coupe, doigt) depuis le dernier pas : on repart d'elle, immobile.
function glide(o, k, to, w, dt) {
  const g = k + 'G'; if (o[g] === undefined || Math.abs(o[k] - o[k + 'L']) > 1e-4) { o[g] = o[k]; o[k + 'V'] = o[g + 'V'] = 0; }
  spring(o, g, to, w * 1.7, dt); spring(o, k, o[g], w, dt); o[k + 'L'] = o[k];
}
// Maximum adouci (raccord cubique sur une largeur k) : la grue de combat prend le relais du zoom choisi sans cassure de vitesse.
const smax = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return (a > b ? a : b) + h * h * h * k / 6; };

function hAt(ctx, wx, wz) { // sol lissé sous un point monde (fenêtre 64x64 cases de 2 m, même surface que les pieds : loco.groundSmooth)
  const h = ctx.hmap; if (!h) return 0;
  const v = groundSmooth(h, wx, wz);
  return v === v ? v : 0;
}

function meshOf(ctx, s, idx) {
  if (!s || idx < 0) return null;
  const m = ctx.entityMeshes && ctx.entityMeshes.get(getNpc(s, idx, _n).entityId);
  return m && m.visible ? m : null;
}

// Met à jour cam.focusX/Z (lissés + anticipation), cam.fy, et en combat cam.offX/offZ (décalage), cam.fitD (recul ajouté au zoom), cam.pMin (plongée).
export function stepFollow(ctx, px, pz, dt) {
  const cam = ctx.cam, s = cam.s, p = cam.p;
  const pm = p && ctx.entityMeshes ? ctx.entityMeshes.get(p.entityId) : null;
  const tx = pm ? pm.position.x : px, tz = pm ? pm.position.z : pz;
  if (cam.tx === undefined || Math.hypot(tx - cam.tx, tz - cam.tz) > SNAP_M) { // 1re frame ou téléportation : coupe franche
    cam.tx = cam.focusX = cam.gx = tx; cam.tz = cam.focusZ = cam.gz = tz; cam.leadX = cam.leadZ = cam.hvx = cam.hvz = 0; cam.fy = cam.gy = hAt(ctx, tx, tz) + EYE_Y + (ctx.camLift || 0);
    cam.offX = cam.offZ = cam.fitD = cam.pMin = cam.cw = cam.run = 0; cam.dK = 1; cam.kg = 3; cam.rest = false; cam.br = cam.br || 0;
    for (const k of ['focusX', 'focusZ', 'fy', 'leadX', 'leadZ', 'offX', 'offZ', 'fitD', 'pMin', 'dK', 'br']) cam[k + 'V'] = 0;
    for (const k of ['offX', 'offZ', 'fitD', 'pMin']) cam[k + 'G'] = undefined; // les grues de combat repartent de zéro
  }
  if (!(dt > 0)) return;
  const rvx = (tx - cam.tx) / dt, rvz = (tz - cam.tz) / dt, kv = ease(VEL_W, dt); cam.tx = tx; cam.tz = tz;
  cam.hvx += (rvx - cam.hvx) * kv; cam.hvz += (rvz - cam.hvz) * kv; // vitesse filtrée : un pas de travers ne fait pas sursauter le cadre
  const sp = Math.hypot(cam.hvx, cam.hvz), inCb = !!(s && s.combat), go = inCb ? 0 : sm((sp - 0.35) / 0.9); // pas d'anticipation en combat (tour par tour)
  const zk = Math.min(1.2, 1.1 / (cam.zoomV || 1.1)), ls = (LEAD_S * zk + 0.7 * (2 / FOLLOW_W + 1 / 9)) * go; // de l'espace devant lui (en part d'écran) + le retard des ressorts compensé
  let lx = cam.hvx * ls, lz = cam.hvz * ls; const ll = Math.hypot(lx, lz);
  if (ll > LEAD_MAX) { lx *= LEAD_MAX / ll; lz *= LEAD_MAX / ll; }
  const lw = ll > Math.hypot(cam.leadX, cam.leadZ) ? 3 : 2.2; spring(cam, 'leadX', lx, lw, dt); spring(cam, 'leadZ', lz, lw, dt); // il part : on regarde devant ; il s'arrête : le regard revient sans hâte
  const ax = tx + cam.leadX, az = tz + cam.leadZ;
  const off = Math.hypot(ax - cam.gx, az - cam.gz); // zone morte : une fois posé, piétiner ou se tourner ne bouge pas le cadre ; il repart quand le héros s'en éloigne
  if (cam.rest) { if (off > DEAD_M || sp > 0.8) cam.rest = false; } else if (sp < 0.3 && off < 0.05 && Math.hypot(cam.leadX, cam.leadZ) < 0.05) cam.rest = true;
  cam.kg += ((cam.rest ? 0.3 : sp > 0.3 ? 9 : 3) - cam.kg) * ease(6, dt); // la raideur elle-même change en douceur : pas d'à-coup au départ
  const kg = ease(cam.kg, dt); cam.gx += (ax - cam.gx) * kg; cam.gz += (az - cam.gz) * kg;
  spring(cam, 'focusX', cam.gx, FOLLOW_W, dt); spring(cam, 'focusZ', cam.gz, FOLLOW_W, dt);
  const gy = hAt(ctx, tx, tz) * 0.6 + hAt(ctx, ax, az) * 0.4 + EYE_Y + (ctx.camLift || 0); // sol sous lui et un peu devant ; camLift : sur le rempart (ward_fx.js)
  const dy = gy - cam.gy; // petites bosses ignorées en marche : la cible ne bouge que de ce qui dépasse la bande (jeu mécanique, sans saut)
  if (sp < 0.3) cam.gy += dy * ease(3, dt); else if (Math.abs(dy) > LIFT_DEAD) cam.gy += dy - Math.sign(dy) * LIFT_DEAD;
  spring(cam, 'fy', cam.gy, LIFT_W, dt);
  cam.run += (sm((sp - 2.4) / 1.4) - cam.run) * ease(1.6, dt); spring(cam, 'dK', 1 + RUN_D * cam.run, 2.5, dt); // il court : un peu de recul pour voir venir
  const calm = cam.n === 0 && cam.idle > 4 && sp < 0.1 && !(s && (s.combat || (s.settings && s.settings.shake === false)));
  spring(cam, 'br', calm ? 1 : 0, calm ? 1.2 : 4, dt); if (cam.br < 0) cam.br = cam.brV = 0; // au repos, la caméra respire (gfx_camera.place) ; elle s'arrête en douceur dès qu'il bouge ou qu'on touche
  frameCombat(ctx, cam, s, tx, tz, inCb, dt);
}

function frameCombat(ctx, cam, s, tx, tz, inCb, dt) {
  let ox = 0, oz = 0, fit = 0, pmin = 0;
  if (inCb) {
    const cb = s.combat; let x0 = tx, x1 = tx, z0 = tz, z1 = tz, ax = tx, az = tz;
    for (let i = 0; i < cb.n; i++) {
      const m = meshOf(ctx, s, cb.slots[i]); if (!m || m.userData.anim === 'die') continue;
      const mx = m.position.x, mz = m.position.z; if (Math.hypot(mx - tx, mz - tz) > CB_R) continue;
      if (mx < x0) x0 = mx; if (mx > x1) x1 = mx; if (mz < z0) z0 = mz; if (mz > z1) z1 = mz;
      if (i === cb.turn) { ax = mx; az = mz; }
    }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = Math.hypot(x1 - x0, z1 - z0) / 2 + 3;
    ox = (cx - tx) * 0.7 + (ax - cx) * 0.25; oz = (cz - tz) * 0.7 + (az - cz) * 0.25; // centre du combat, penché vers l'acteur du tour
    const half = Math.tan(15 * Math.PI / 180) * Math.min(1, ctx.camera.aspect || 1); // focale de jeu (30°), jamais celle du plan en cours : le cadre ne respire pas à chaque gros plan
    fit = Math.max(0, Math.min(52, r / Math.max(0.1, half)) - (cam.dU || 0)); pmin = 0.86; // recul en plus du zoom choisi (cam.dU, gfx_camera) : la grue se pose d'elle-même ; plongée tactique ~50°
  }
  const w = inCb ? FRAME_W : FRAME_W * 0.7; // le cadre s'élargit et se penche sur le combat comme une grue (élan puis pose), puis revient
  glide(cam, 'offX', ox, w, dt); glide(cam, 'offZ', oz, w, dt); glide(cam, 'fitD', fit, w, dt); glide(cam, 'pMin', pmin, w, dt);
}
stepFollow.glide = glide; stepFollow.spring = spring; stepFollow.smax = smax; // pour gfx_camera (exports figés)

// Anti-collision : si une colline coupe le segment héros -> caméra, on relève l'inclinaison (montée rapide, retour lent).
export function clearTerrain(ctx, yaw, pitch, dist, colP, dt) {
  const f = ctx.focus, sy = Math.sin(yaw), cy = Math.cos(yaw), fy = Math.max(f.y, hAt(ctx, f.x, f.z) + 0.5); // fy : dans l'escalier, le regard est un instant sous le plancher du dessus (stair_walk.js)
  const T = ctx.twin && ctx.twin.on && ctx.twin.k > 0.02 ? ctx.twin : null; let need = 0; // T : à la bouche d'une mine, la colline du dehors compte encore, de moins en moins (gfx_twin.js)
  for (let i = 2; i <= 10; i++) {
    const t = i / 10, hz = Math.cos(pitch) * dist * t, x = f.x + sy * hz, z = f.z + cy * hz;
    const h = hAt(ctx, x, z) + CLEAR_M - fy, req = Math.atan2(h, Math.max(0.5, hz));
    if (req - pitch > need) need = req - pitch;
    if (T) { const w = (Math.atan2(hAt(ctx, x + T.dx, z) - T.dy + CLEAR_M - fy, Math.max(0.5, hz)) - pitch) * T.k; if (w > need) need = w; }
  }
  const cam = ctx.cam, to = Math.min(0.6, need);
  if (!cam) return colP + (to - colP) * ease(to > colP ? 10 : 1.5, dt);
  cam.colP = colP; spring(cam, 'colP', to, to > colP ? COL_UP * (to - colP > 0.06 ? 1.6 : 1) : COL_DN, dt); // monte vite au-dessus de la colline (plus vite s'il prend du retard), redescend en douceur
  return cam.colP;
}
