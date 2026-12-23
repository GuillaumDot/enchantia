// www/src/beast_gait.js — Pilote d'animation des quadrupèdes (squelette de beast_quad.js ou pivots du repli procédural).
// Allures pas / trot / galop calées sur la vitesse réelle (u.spd, loco.js), piétinement quand la bête tourne sur place, caractère par
// espèce (ours qui roule des épaules, cerf tête haute, sanglier le groin au sol), humeurs lues dans u.mood (life_anim.js) : traque
// ventre à terre, fuite, curée, grognement, alerte, joie du compagnon, jeux des petits, hurlement ; idle vivant (souffle, halètement
// après la course, regards, flair, s'ébroue, s'assoit), broute en levant la tête, s'étire au réveil, attaque propre à l'espèce,
// coup reçu du côté du coup, mort en deux temps (les pattes cèdent, puis le flanc). Gestes posés par le jeu (anim_live.js) : caresse
// (elle tend la tête et remue la queue), mange dans la main, boit, sursaut, menace propre à l'espèce (gratte le sol, se cabre, se
// ramasse) ; u.pull : attelée (cart_rig.js), elle tire, encolure basse et genoux hauts. 0 allocation par image.
import { ANIM_HOOKS } from './anim_blend.js';
import { BGAIT, BPH, gaitMix, legAt, gaitRate, clampHip, clampKnee } from './beast_phase.js'; // allures sans cassure, bornes du rig
import { strideOf, gaitWant, dutyOf } from './beast_step.js'; // foulée et allure selon la taille ; les pattes posées sur le sol : beast_paws.js (beastLast)
import { MOBP, strikeLen, strikePose } from './mob_pose.js'; // attaques en trois temps propres à l'anatomie
import { FAUNA, FAUNA_KINDS } from './fauna.js';

const TAU = Math.PI * 2;
const HAS = /^(idle|walk|limp|limp_injured|attack.*|hit|flinch.*|die|death.*|sleep_curled|wake|graze|rest|cast.*|pet|feed|drink|startle|threat)$/;
// Caractère : head = port de tête au repos (+ bas), sway = roulis d'épaules, nod = hochement au pas, wag = queue, atk = style d'attaque, sit = s'assoit à l'arrêt
const DEF = { head: 0, sway: 0.02, nod: 1, wag: 1, atk: 'bite', sit: 0, watch: 0.3 };
export const SPECIES = {
  wolf: { head: 0.12, sway: 0.025, nod: 1, wag: 1, atk: 'bite', sit: 1, watch: 0.3 }, hound: { head: 0, sway: 0.03, nod: 1.2, wag: 1.8, atk: 'bite', sit: 1, watch: 0.2 },
  bear: { head: 0.2, sway: 0.075, nod: 0.6, wag: 0.1, atk: 'rear', sit: 0, watch: 0.2 }, boar: { head: 0.3, sway: 0.04, nod: 1.4, wag: 1.4, atk: 'ram', sit: 0, watch: 0.2 },
  stag: { head: -0.22, sway: 0.015, nod: 0.8, wag: 0.5, atk: 'toss', sit: 0, watch: 1 }, goat: { head: -0.1, sway: 0.02, nod: 1.3, wag: 1.2, atk: 'toss', sit: 0, watch: 0.6 },
  cow: { head: 0.1, sway: 0.05, nod: 0.7, wag: 1.5, atk: 'toss', sit: 0, watch: 0.3, gal: 0.3 }, horse: { head: -0.25, sway: 0.02, nod: 1.5, wag: 1.6, atk: 'rear', sit: 0, watch: 0.6 },
  sheep: { head: 0, sway: 0.03, nod: 1, wag: 0.6, atk: 'ram', sit: 0, watch: 0.8 }, pig: { head: 0.25, sway: 0.045, nod: 1.3, wag: 1.6, atk: 'ram', sit: 0, watch: 0.2, gal: 0.6 },
  fox: { head: 0.05, sway: 0.02, nod: 1.2, wag: 1.1, atk: 'bite', sit: 1, watch: 0.6 }, lynx: { head: 0.1, sway: 0.02, nod: 0.7, wag: 0.3, atk: 'bite', sit: 1, watch: 0.8 }, // faune (fauna.js)
  chamois: { head: -0.15, sway: 0.015, nod: 1.3, wag: 0.5, atk: 'toss', sit: 0, watch: 1 }, roe: { head: -0.2, sway: 0.012, nod: 1.4, wag: 0.3, atk: 'toss', sit: 0, watch: 1 }, ghoul: { head: 0.35, sway: 0.07, nod: 0.6, wag: 0, atk: 'bite', sit: 0, watch: 0.2 }
};
for (const k of FAUNA_KINDS) if (FAUNA[k].look && !SPECIES[k]) SPECIES[k] = FAUNA[k].look.gait; // les espèces venues après portent leur allure dans leur fiche (fauna.js)
// Humeur -> [ventre à terre, tête basse, queue raide, tremblement, remue la queue, sautille]
const MOODS = { stalk: [0.4, 0.3, 1, 0, 0, 0], growl: [0.16, 0.28, 1, 1, 0, 0], chase: [0.05, 0.14, 0.8, 0, 0, 0], flee: [0, -0.2, 0.6, 0, 0, 0], eat: [0.1, 0.95, 0, 0, 0.3, 0],
  alert: [0, -0.32, 1, 0, 0, 0], happy: [0, -0.08, 0, 0, 1, 0.35], play: [0, 0, 0, 0, 0.7, 1], hurt: [0.08, 0.3, 0, 0, 0, 0],
  cower: [0.32, 0.5, 0, 1, 0, 0], proud: [0, -0.4, 1, 0, 0.12, 0] }; // tapie et tremblante, tête haute (beast_heart.js)
const NONE = [0, 0, 0, 0, 0, 0], MX = {}, LG = {}, PO = {}; // allure mêlée et pose de patte (beast_phase), réutilisées

const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wave = (t) => Math.sin(t * 1.7) * 0.6 + Math.sin(t * 0.63 + 1.3) * 0.4; // bruit lisse déterministe
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const bump = (x) => (x > 0 && x < 1 ? Math.sin(x * Math.PI) : 0);

export function makeDriver(P, info) {
  const objs = [P.root, P.spine, P.head, P.tail, ...P.legs.flatMap((l) => [l.hip, l.knee])].filter(Boolean);
  const rest = new Map(objs.map((o) => [o, o.position.clone()]));
  const R = { P, info, ph: 0, gw: [1, 0, 0], amp: 0, t: 0, act: 'idle', actT: 9, lie: 0, sleep: 0, graze: 0, dead: 0, side: 1, look: 0, sniff: 0, stepPh: 0,
    m: [0, 0, 0, 0, 0, 0], want: [1, 0, 0], sit: 0, pant: 0, tailY: 0, yaw0: NaN, howl: 0, shuf: 0, hitS: 0, pull: 0, wu: 0, drD: 3, air: 0 };
  R.has = (n) => HAS.test(n);
  R.play = (mesh, name, dir) => {
    R.act = name; R.actT = 0;
    if (/^(die|death)/.test(name)) R.side = dir !== undefined && dir < 0 ? -1 : 1;
    else if (/^(hit|flinch)/.test(name)) R.hitS = dir === undefined ? 0 : Math.sin(dir); // côté d'où vient le coup
    else if (name === 'drink') R.drD = 3 + 3 * ((Math.imul(((mesh && mesh.userData.entityId) | 0) * 7 + (R.nd = (R.nd | 0) + 1), 0x9e3779b1) >>> 0) % 1000) / 1000; // boit 3 à 6 s
  };
  R.rest = rest;
  R.update = (dt, mesh) => { const d = R.hs > 0 ? (R.hs -= dt, 0) : dt; step(R, rest, d, mesh); if (ANIM_HOOKS.beastPost) ANIM_HOOKS.beastPost(R, d, mesh); if (ANIM_HOOKS.beastLast) ANIM_HOOKS.beastLast(R, d, mesh); }; // R.hs : arrêt sur l'impact ; retouches : alerte, brouter, fuite, bond, menace (beast_acts…)
  return R;
}

function setR(o, x, y, z) { if (o) o.rotation.set(x, y, z); }

function step(R, rest, dt, mesh) {
  const u = mesh.userData, P = R.P, sc = mesh.scale.x || 1, H = R.info.hipH, L = H * sc, sv = (u.spd || 0) + (u.spdB || 0), spd = Math.abs(sv), a = R.act, S = SPECIES[u.kind] || DEF; // u.spdB : course de la fausse charge (mob_fx)
  R.t += dt; R.actT += dt;
  if (R.sd === undefined) { R.sd = u.entityId | 0; R.ph = (Math.imul(R.sd + 0x9e37, 0x85ebca6b) >>> 0) % 1000 / 1000; } // phase de pas propre à chaque bête : un troupeau ne marche jamais au pas
  const seed = (u.entityId | 0) % 97, t = R.t + seed, k = Math.min(1, dt * 5);
  // allure : poids pas/trot/galop selon la vitesse rapportée à la taille (beast_step : nombre de Froude) ; en fuite, elle bondit (galop) plus tôt ; la vache ne galope guère
  const want = gaitWant(spd, Math.max(0.2, L), u.mood === 'flee', S.gal === undefined ? 1 : S.gal, R.want);
  const gk = gaitRate(want[1] + 2 * want[2], R.gw[1] + 2 * R.gw[2], dt); // on monte d'allure vite, on freine en 0,6 s
  for (let i = 0; i < 3; i++) R.gw[i] += (want[i] - R.gw[i]) * gk;
  const gs = R.gw[0] + R.gw[1] + R.gw[2] || 1, stride = R.stride = strideOf(spd, L); R.back = sv < 0;
  // tourne sur place : les pattes piétinent au lieu de pivoter d'un bloc
  const yawRate = Number.isFinite(R.yaw0) && dt > 0 ? wrap(mesh.rotation.y - R.yaw0) / dt : 0; R.yaw0 = mesh.rotation.y;
  R.shuf += ((spd < 0.3 ? sm(0.5, 2.5, Math.abs(yawRate)) : 0) - R.shuf) * k;
  R.ph = (R.ph + (sv / Math.max(0.1, stride) + R.shuf * 1.6) * dt + 1) % 1; // à reculons : le pas se déroule à l'envers
  R.amp += (Math.max(sm(0.08, 0.6, spd), R.shuf * 0.45) - R.amp) * Math.min(1, dt * 6);
  R.pant += ((R.gw[2] > 0.5 ? 1 : 0) - R.pant) * Math.min(1, dt * (R.gw[2] > 0.5 ? 0.5 : 0.12)); // essoufflement : monte au galop, retombe en 8 s
  // états posés : couché / dort / broute (transitions lissées) ; mort en deux temps (les pattes cèdent, puis le flanc)
  const isDead = /^(die|death)/.test(a), lie = /^(rest|sleep)/.test(a) ? 1 : 0, graze = a === 'graze' ? 1 : 0;
  R.lie += (lie - R.lie) * Math.min(1, dt * 1.6); R.sleep += ((a === 'sleep_curled' ? 1 : 0) - R.sleep) * Math.min(1, dt * 1.2);
  R.graze += (graze - R.graze) * Math.min(1, dt * 2.5);
  R.dead = isDead ? sm(0.18, 0.7, R.actT) : R.dead + (0 - R.dead) * Math.min(1, dt * 3.2);
  const buckle = isDead ? sm(0, 0.3, R.actT) * (1 - R.dead) : 0, thud = isDead ? bump((R.actT - 0.62) / 0.3) * 0.05 : 0;
  const atk = /^attack/.test(a) && R.actT < strikeLen(S.atk) ? strikePose(S.atk, R.actT, PO) : null, hit = /^(hit|flinch)/.test(a) && R.actT < 0.45 ? R.actT / 0.45 : -1;
  const wake = a === 'wake' ? bump(R.actT / 1.7) : 0, shakeOff = a === 'wake' ? bump((R.actT - 1.7) / 0.7) : 0; // s'étire puis s'ébroue
  const env = (n, d) => (a === n && R.actT < d ? bump(R.actT / d) : 0), pet = env('pet', 2.2), feed = env('feed', 1.8), startle = env('startle', 0.55); // gestes posés par le jeu
  const drink = a === 'drink' && R.actT < R.drD ? sm(0, 0.5, R.actT) * (1 - sm(R.drD - 0.5, R.drD, R.actT)) : 0, thr = a === 'threat' && R.actT < 1.7 ? sm(0, 0.3, R.actT) * (1 - sm(1.3, 1.7, R.actT)) : 0;
  R.pull += ((u.pull > 0 ? u.pullK || 1 : 0) - R.pull) * Math.min(1, dt * 3); if (u.pull > 0) u.pull--; const pull = R.pull * R.amp; // attelée : cart_rig.js le redit à chaque image
  // humeur (u.mood, life_anim.js) : canaux lissés
  const M = (!isDead && !lie && MOODS[u.mood]) || NONE, m = R.m;
  for (let i = 0; i < 6; i++) m[i] += (M[i] - m[i]) * Math.min(1, dt * 4);
  if (u.howl > 0) { u.howl -= dt; R.howl += (1 - R.howl) * Math.min(1, dt * 5); } else R.howl += (0 - R.howl) * Math.min(1, dt * 3);
  const still = (1 - R.amp) * (1 - R.dead), calm = !u.mood && !lie && !graze && !isDead && !atk;
  R.sit += ((S.sit && calm && spd < 0.1 && Math.sin(t * 0.09 + seed) > 0.25 ? 1 : 0) - R.sit) * Math.min(1, dt * 2.2);
  const idleShake = calm && still > 0.8 ? bump(((t * 0.07 + seed * 0.37) % 1) * 14) : 0, shake = Math.max(shakeOff, idleShake); // s'ébroue de temps en temps
  // regards d'idle : tourne la tête, flaire le sol, jamais figé ; en broutant, relève la tête pour guetter
  R.look += ((still > 0.5 && u.mood !== 'alert' && u.mood !== 'growl' ? wave(t * 0.35) * 0.45 : 0) - R.look) * Math.min(1, dt * 2);
  R.sniff += ((still > 0.5 && calm && Math.sin(t * 0.21 + seed) > 0.75 ? 1 : 0) - R.sniff) * Math.min(1, dt * 2);
  R.wu += ((u.watchUp !== undefined ? +u.watchUp : sm(0.72, 0.8, Math.sin(t * 0.55 + seed * 1.3))) - R.wu) * Math.min(1, dt * 4); // guette : au même instant que la simulation (beast_phase.watchUp)
  const vigil = R.graze * R.wu * S.watch;
  // attaque selon l'espèce, en trois temps (mob_pose) : morsure en bond, ours dressé qui abat la patte et retombe, coup de boutoir, coup de bois
  let lunge = 0, rear = 0, hdAtk = 0, f0 = 0, f1 = 0, crouch = 0, land = 0, shk = 0, zA = 0, scrape = 0;
  if (atk) { lunge = PO.lunge; rear = PO.rear; hdAtk = PO.hd; f0 = PO.f0; f1 = PO.f1; crouch = PO.crouch; land = PO.land; shk = PO.shake; zA = PO.z; }
  if (thr > 0) { // menace : l'ours et le cheval se cabrent en battant des antérieurs, le loup se ramasse et feinte, les autres baissent la tête et grattent le sol
    if (S.atk === 'rear') { rear = thr * 0.7; f0 = -thr * 0.8 * (1.1 + Math.sin(t * 14) * 0.25); f1 = -thr * 0.8 * (1.1 + Math.sin(t * 14 + 3) * 0.25); hdAtk = -thr * 0.15; }
    else if (S.atk === 'bite') { crouch = thr * 0.4; hdAtk = thr * 0.3; lunge = bump((R.actT - 1.1) / 0.35) * 0.45; zA = lunge * 0.22 * L; } else { hdAtk = thr * 0.55; scrape = thr; }
  }
  const flin = hit >= 0 ? Math.sin(hit * Math.PI) : 0, bounce = m[5] * Math.abs(Math.sin(t * 5.2)) * (0.4 + 0.6 * still);
  // pattes
  const up = (1 - R.lie) * (1 - R.dead), act = R.amp * up;
  let stepNow = false, air = 1; R.pawW = up * (1 - R.sit) * (1 - sm(0.02, 0.12, rear)) * (1 - sm(0.25, 0.6, m[5] * still)); // les pattes tiennent au sol, sauf couchée, assise, cabrée ou qui sautille
  for (let i = 0; i < P.legs.length; i++) {
    const l = P.legs[i], G = legAt(R.ph, gaitMix(R.gw, i, MX), LG), fit = spd > 0.1 ? Math.min(1.5, Math.asin(Math.min(0.72, dutyOf(MX.duty, stride, L) * stride / (2 * L))) / MX.amp) : 1; air *= 1 - G.st; // une seule phase par patte, l'allure glisse d'un patron à l'autre
    let hip = clampHip(G.h * act * fit * (1 - m[0] * 0.3)), knee = clampKnee(G.k * act * (1 + m[0] * 0.5 + pull * 0.4)); // traque : petits pas, pattes fléchies ; attelée : genoux hauts
    if (i === 0) { const ps = R.ph < 0.5 ? 0 : 1; if (ps !== R.stepPh) { R.stepPh = ps; stepNow = act > 0.3 && spd > 0.3; } }
    knee *= l.front ? 1 : -0.8; // marche : genou antérieur vers l'arrière, jarret postérieur vers l'avant
    const bend = (m[0] * 0.5 + crouch + buckle * 0.9 + (l.front ? wake * 0.2 + drink * 0.3 : R.sit * 1.5)) * up; // ventre à terre, pattes qui cèdent, assis
    const bw = (m[0] * 0.5 + crouch + buckle * 0.9 + (l.front ? drink * 0.3 : 0)) * up; l.gh = hip * up - bw * (l.front ? 0.45 : 0.5); l.gk = knee * up + bw * (l.front ? 0.9 : 1.05); // la pose de marche seule : beast_paws y compare la pose finie
    // couché : antérieurs allongés devant, postérieurs repliés sous le corps ; mort : pattes raides
    const lieH = l.front ? -1.35 : -1.1, lieK = l.front ? 0.2 : 1.9;
    hip = hip * up + lieH * R.lie * (1 - R.dead) + (l.front ? -0.25 : 0.25) * R.dead + (l.front ? -bend * 0.45 - wake * 0.55 + R.sit * 0.36 : -bend * 0.5 + rear * MOBP.rearP) * up; // dressé : les postérieurs restent d'aplomb
    knee = knee * up + lieK * R.lie * (1 - R.dead) + (l.front ? bend * 0.9 : bend * 1.05) * up;
    if (l.front) { hip -= bounce * 0.3 + (i === 0 ? scrape * 0.55 * Math.max(0, Math.sin(R.actT * 9)) : 0); if (f0 || f1) hip = Math.max(-MOBP.paw, hip + (i === 0 ? f0 : f1)); } // patte en arc : 0,75 au plus
    if (i === 0 && scrape) knee += scrape * 0.7 * Math.max(0, Math.sin(R.actT * 9 + 1.2)); // gratte le sol d'un antérieur
    setR(l.hip, hip, 0, 0); if (l.knee) setR(l.knee, knee, 0, 0); else if (l.hip) l.hip.rotation.x += Math.abs(knee) * 0.15;
  }
  if (stepNow && u.lodNear && ANIM_HOOKS.footstep) ANIM_HOOKS.footstep(mesh);
  if (u.lodNear && ANIM_HOOKS.beastFx) ANIM_HOOKS.beastFx(mesh, R, a, shake, thr); // brouter, laper, s'ébrouer, flairer, gratter (audio_clips.js)
  // tronc : rebond, tangage au galop, roulis d'épaules, souffle / halètement, élan, recul, ventre à terre, assis, cabré
  const bob = (R.gw[0] * BGAIT[0].bob + R.gw[1] * BGAIT[1].bob + R.gw[2] * BGAIT[2].bob) / gs * H * act;
  R.air += ((P.legs.length === 4 ? air : 0) * R.gw[2] / gs - R.air) * Math.min(1, dt * 20); // suspension du galop : le tronc s'envole
  const gal = Math.sin(R.ph * TAU) * 0.12 * R.gw[2] * act, bs = R.sleep > 0.5 ? 1.4 : 2.6 + R.pant * 5;
  const breath = Math.sin(t * bs) * (0.006 + R.pant * 0.012 + R.sleep * 0.01) * H, trem = (m[3] + (atk ? 0 : crouch * 2)) * Math.sin(t * 38) * 0.004 * H;
  const sp = P.spine || P.root, r0 = rest.get(sp), low = (m[0] * 0.3 + crouch * 0.3 + buckle * 0.5 + R.sit * 0.12 + pull * 0.04) * up;
  if (sp) {
    sp.position.copy(r0);
    sp.position.y += -Math.abs(Math.sin(R.ph * TAU * 2)) * bob + R.air * BPH.lift * H * act + breath + trem - R.lie * H * 0.62 - low * H + (bounce * 0.16 + rear * 0.18 + land - thud + startle * 0.14) * H;
    sp.position.z += (-flin * 0.12 - rear * 0.1 - wake * 0.12 - startle * 0.3 + feed * 0.08) * H + zA / sc;
    sp.position.x = r0.x + flin * R.hitS * -0.1 * H;
    const pitch = gal + lunge * 0.12 - flin * 0.1 + R.lie * 0.04 + (m[3] * 0.09 + wake * 0.2 - R.sit * 0.42 - rear * MOBP.rearP - bounce * 0.12 + drink * 0.12 + pull * 0.07 - startle * 0.14) * up;
    const roll = Math.sin(R.ph * TAU) * S.sway * act * (1 - R.gw[2]) + Math.sin(t * 30) * shake * 0.07 + flin * 0.09 * R.hitS + Math.sin(t * 0.31 + seed) * 0.012 * still + Math.sin(t * 2.6) * pet * 0.035;
    setR(sp, pitch, Math.sin(R.ph * TAU) * 0.035 * act + Math.sin(t * 27) * shake * 0.04, roll + (P.spine ? 0 : R.dead * 1.45 * R.side));
    if (!P.spine) sp.position.y += R.dead * R.info.halfW;
  }
  if (P.root && P.spine) { // mort : sur le flanc
    P.root.position.copy(rest.get(P.root)); P.root.position.y += R.dead * R.info.halfW; P.root.position.x += R.dead * R.info.halfW * 0.3 * R.side;
    setR(P.root, 0, 0, R.dead * 1.45 * R.side);
  }
  // tête : hoche avec le pas, devance le virage, broute en mâchant, hurle, se pose au sommeil (la curée : mob_life_fx.js)
  const yawTurn = u.mv ? wrap(u.mv.yaw - mesh.rotation.y) : 0;
  const nod = Math.sin(R.ph * TAU * 2) * 0.06 * act * S.nod - gal * 0.7, chew = R.graze * (1 - vigil) * (0.95 + Math.sin(t * 5) * 0.06);
  const down0 = Math.max(chew, R.sniff * 0.35 * still, R.sleep * 0.55, m[1] > 0 ? m[1] : 0);
  const down = (S.head * (1 - R.graze) * (1 - R.sleep) + down0 + Math.min(0, m[1]) - vigil * 0.3 + hdAtk + flin * 0.3 - R.howl * (0.95 + S.head) + R.sit * 0.3 + rear * 0.5 + wake * -0.3 + Math.sin(t * bs) * R.pant * 0.03
    - pet * 0.24 + feed * (0.16 + Math.sin(t * 12) * 0.07) + drink * (0.95 - S.head) - startle * 0.35 + pull * 0.22) * (1 - R.dead); // caresse : tête tendue ; boit : museau à l'eau
  const hy = Math.sin(t * 25) * shk * 0.25 + (Math.max(-0.5, Math.min(0.5, yawTurn * 0.6)) * R.amp + R.look * still * (1 - R.graze * (1 - vigil)) + vigil * wave(t * 0.5) * 0.5 + Math.sin(t * 5) * R.graze * (1 - vigil) * 0.05) * (1 - R.sleep) + R.sleep * 0.5;
  setR(P.head, down + nod - R.lie * 0.1 + buckle * 0.3, hy + Math.sin(t * 30) * shake * 0.12, R.dead * 0.2 * R.side + Math.sin(t * 5) * pet * 0.14);
  // queue : suit le corps avec retard, balance au pas, remue (joie), se raidit (traque, menace), se dresse (fuite du cerf)
  R.tailY += (Math.max(-0.7, Math.min(0.7, -yawRate * 0.25)) - R.tailY) * Math.min(1, dt * 6);
  const wag = Math.sin(t * (9 + m[4] * 5)) * m[4] * 0.55 * S.wag + Math.sin(t * 13) * Math.max(pet, feed * 0.6) * 0.5 * S.wag + wave(t * 1.3) * 0.18 * S.wag * still * (1 - R.sleep) * (1 - m[2]);
  setR(P.tail, -0.25 * act * (1 - m[2]) + R.lie * 0.3 + Math.sin(R.ph * TAU * 2) * 0.12 * act + (u.mood === 'flee' ? -0.7 : 0.12) * m[2] - R.sit * 0.3, Math.sin(R.ph * TAU) * 0.25 * act * (1 - m[2] * 0.7) + wag + R.tailY, 0);
}
