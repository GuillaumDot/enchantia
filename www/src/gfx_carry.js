// www/src/gfx_carry.js — Ce que chacun porte se voit sur lui (rendu ; même règle pour le héros et pour chaque habitant). Lit carry.js
// (quoi, où) et wield.js (en main ou rangé) et monte les objets sur les os du modèle riggé : épée dans son fourreau de cuir à la
// hanche gauche, dague devant, hache et masse passées à la ceinture, espadon en travers du dos façon Berserk, lance sanglée la pointe
// haute, arc en bandoulière et carquois, bouclier au dos (sur le sac s'il y en a un), bocle à la hanche, sac selon la charge, bourse,
// gourde, outils, longs objets sanglés au sac, fagot ou peaux dessus, baluchon du vagabond, torche allumée sous sa flamme.
// Tout ce qu'un os porte est fusionné en une géométrie (gfx_carry_kit.bakeKit) : 2 appels de dessin par personne, plus l'arme en main.
// Dégainer : le geste du fil Gestes selon l'emplacement (draw_back, draw_belt, draw_bow, sinon draw), et la lame passe du fourreau
// à la main à l'instant où la main l'atteint. Armes en main : modèle du fil Variété (gfx_arms.armMesh, LINK), sinon .glb, sinon volumes.
import { carryOf, carrySig } from './carry.js';
import { stepGrip } from './gfx_grip.js'; import { slotOf, REACH } from './gfx_reach.js'; import { drawOf } from './clips_draw.js'; import { drawHold } from './gfx_grip_heft.js';
import { wieldOf, wieldWhy } from './wield.js';
import { ask } from './carry_links.js';
import { WEAPON_MATRIX, ARMOR_MATRIX } from './data_gear.js';
import { getAssetSync } from './asset_manifest.js';
import { place, bakeKit, kitMesh, armParts, METAL } from './gfx_carry_kit.js';
import { gearParts } from './gfx_carry_gear.js'; import { gearPack } from './gear_pack.js'; import { GEAR_DATA } from './gear_data.js';
import { stepCarryFx } from './carry_fx.js'; import { stepRegardsFx } from './regards_fx.js';
import { ANIM_HOOKS } from './anim_blend.js';

const PI = Math.PI, C = {}, SCAN = 0.35, FAR2 = 1600;
const GLB = { sword: 'wpn_sword', greatsword: 'wpn_sword', axe: 'wpn_axe', spear: 'wpn_spear', bow: 'wpn_bow' };
const ANIMW = { sword: 'sword', greatsword: 'sword', axe: 'axe', mace: 'mace', spear: 'spear', bow: 'bow', crossbow: 'bow', dagger: 'dagger', sling: 'fists' };
export const GESTURE = Object.freeze({ hip: ['draw', 'sheathe'], small: ['draw_belt', 'sheathe_belt'], belt: ['draw_belt', 'sheathe_belt'], back: ['draw_back', 'sheathe_back'],
  shoulder: ['draw_back', 'sheathe_back'], bowback: ['draw_bow', 'sheathe_bow'], shield: ['draw_bow', 'sheathe_bow'] });
const SWAP = [0.75, 0.9], ARMED = [0.6, 0.3], BAGK = ['', 'satchel', 'pack', 'big', 'basket', 'hidebag'], BAGY = [0, 0, -0.08, -0.02, -0.1, -0.08];
const BAGD = REACH.bag, bagBox = (b) => (b >= 2 ? GEAR_DATA[BAGK[b]].box : null), BAGW = [0, 0, 2, 3, 4, 5].map((b) => (b ? [-bagBox(b)[0], bagBox(b)[3]] : [0, 0])), BAGH = [0, 0, 2, 3, 4, 5].map((b) => (b ? BAGY[b] + bagBox(b)[4] : 0)); // profondeur, demi-largeur, haut du sac : mesurés sur le modèle
const SLOTS = [[-0.15, 0.05, -0.13], [0.15, 0.05, -0.13], [-0.21, 0.05, 0.02], [-0.1, 0.05, 0.15], [0.11, 0.05, 0.14]]; // passants de ceinture (repère des hanches)
let ARMS = null, armsTried = false; // LINK gfx_arms.armMesh (fil Variété), chargé une fois s'il existe
const loadArms = () => { armsTried = true; return import('./gfx_arms.js').then((m) => { if (typeof m.armMesh === 'function') ARMS = m.armMesh; }, () => {}); };
// dress_fx.redressMesh.carry = carryLook est posé par render3d.js (un look rhabillé repasse par ici).

const baseK = (k) => { const w = WEAPON_MATRIX[k] || ARMOR_MATRIX[k]; return (w && w.base) || String(k || '').split('_')[0]; };
const metOf = (k) => { const w = WEAPON_MATRIX[k] || ARMOR_MATRIX[k], m = (w && w.mat) || String(k || '').split('_').pop(); return { met: METAL[m] || METAL.iron, wood: m === 'wood' }; };

// L'arme change de place à l'instant où la main atteint le fourreau (événement « draw » / « sheathe » du clip) ; minuterie en secours.
const prevEv = ANIM_HOOKS.clipEvent;
ANIM_HOOKS.clipEvent = (name, e, m) => {
  if (prevEv) prevEv(name, e, m);
  const S = m && m.userData.carryS; if (S && S.t > 0 && (name === 'draw' || name === 'sheathe')) S.t = 1e-4;
};

// Avant le modèle riggé (render3d.prepEntity) : ce que gfx_carry dessine sort du look (sac, arme, bouclier, dague/masse en outil).
export function carryLook(u) {
  const L = u && u.look; if (!L || L.carried) return false; // un look neuf (rhabillé par dress_fx) est repris
  u.carryOn = L.carried = 1; L.back = 'none'; L.weapon = null; L.off = null; if (L.tool === 'dagger' || L.tool === 'mace') L.tool = null;
  return true;
}

// Ce qu'on porte se pose sur l'habit, pas dans l'habit : profondeur du dos (m derrière l'axe du corps, mesurée sur les pièces) et
// tour de hanches en plus selon la tenue ; sac, bouclier, arc et espadon passent par-dessus la cape (qui ne balance plus : capeHold).
// L'épée pend au ceinturon (gfx_reach.beltSlot) : sur une jupe évasée (robe, tunique, gambison), elle s'écarte de h et le bas du
// fourreau sort de l'étoffe ; le bras qui pend s'en écarte (arm_clear.js).
const BACK = { robe: 0.17, tunic: 0.14, vest: 0.16, tabard: 0.2, rags: 0.17, apron: 0.145, gown: 0.15, surcot: 0.16, coat: 0.18, doublet: 0.16, smock: 0.17, habit: 0.18 }, BACKA = [0, 0.14, 0.135, 0.17], HIP = { robe: 0.08, tunic: 0.07, vest: 0.03, rags: 0.01, gown: 0.07, surcot: 0.06, coat: 0.07, doublet: 0.05, smock: 0.07, habit: 0.08 }, HIPA = [0, 0.07, 0, 0.02];
function carryPad(L) { // look -> { b: recul du dos, h: écart aux hanches, k: clé } (cm entiers : peu de géométries cuites)
  if (!L) return PAD0;
  const fat = Math.max(0, Math.min(1, ((L.fat ?? 100) - 110) / 120)), a = Math.min(3, L.armor | 0), wide = L.over === 'tabard' || L.over === 'vest' ? 0.02 : 0;
  const d = Math.max(BACK[L.over] || 0, BACKA[a], L.cloak ? (L.fur ? 0.31 : 0.3) : 0) + fat * (0.05 + wide), b = Math.round(Math.max(0, d + 0.008 - 0.15) * 100) / 100;
  const h = Math.round((Math.max(HIP[L.over] || 0, HIPA[a]) + fat * 0.06) * 100) / 100;
  return { b, h, k: b * 100 + ':' + h * 100, cape: L.cloak ? 1 : 0 };
}
const PAD0 = Object.freeze({ b: 0, h: 0, k: '0:0', cape: 0 });

// Ce que porte chaque os : listes de [pièces, x, y, z, rx, ry, rz, échelle] ; mains : { w | sh, key }.
function layout(c, drawn, toolHand, pad = PAD0) {
  const chest = [], hips = [], O = { chest, hips, R: null, L: null }, D = BAGD[c.bag] || 0, two = c.two || c.w === 'bow', zf = -0.15 - pad.b;
  let zb = zf - D;
  const P = (to, parts, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => { // aux hanches : écarté de l'habit, mais jamais dans le couloir du bras (|x| > 21 cm) : le reste part devant ou derrière
    if (!parts) return;
    if (to === hips && pad.h) { const r = Math.hypot(x, z) || 1; x += (x / r) * pad.h; z += (z / r) * pad.h; const e = Math.abs(x) - 0.215; if (e > 0) { x = Math.sign(x) * 0.215; z += (z < 0 ? -1.5 : 1.5) * e; } }
    to.push([parts, x, y, z, rx, ry, rz, s]);
  };
  if (c.bag === 1) P(hips, gearParts('satchel'), -0.2, -0.04, -0.13, 0, 1, 0);
  else if (c.bag) P(chest, gearParts(BAGK[c.bag]), 0, BAGY[c.bag], zf - D / 2);
  let top = BAGH[c.bag] || 0;
  if (c.roll && c.bag !== 3) { if (c.bag >= 2) { P(chest, gearParts('roll'), 0, top + 0.08, zf - D / 2); top += 0.17; } else { P(chest, gearParts('roll', { long: 1 }), 0, 0.02, zf - REACH.roll / 2, 0, 0, 0.85); zb = zf - REACH.roll; } } // sans sac, la couverture roulée touche le dos : bouclier, espadon, arc passent derrière elle
  if (c.top) P(chest, gearParts(c.top), 0, top, zf - D / 2);
  c.long.forEach((k, j) => { // outil ou grande arme de rechange, sanglé au sac ou en travers du dos ; le fer passe derrière la tête, jamais sur le côté
    const sd = j ? -1 : 1, b = WEAPON_MATRIX[k] && baseK(k), W = b ? (armParts.has(b) && GEAR_DATA[b] ? gearParts.mid(armParts(b, { ...metOf(k), sh: 1 }), b) : null) : gearParts(k), ry = sd > 0 ? PI : 0;
    if (c.bag >= 2) P(chest, W, sd * (BAGW[c.bag][j ? 1 : 0] + 0.03), BAGY[c.bag] + 0.1, zf - D / 2, 0, ry, 0.1); else P(chest, W, 0, -0.05, zb - 0.03 - j * 0.03, 0, ry, -0.55);
  });
  if (c.quiv) P(chest, armParts('quiver', { bolt: c.quiv === 2 }), -0.13, -0.16, zb - 0.02, 0, 0, 0.35);
  if (c.sh && (!drawn || two || c.lit)) { // une torche allumée prend la main du bouclier : il reste au dos
    const m = metOf(c.sh), sb = c.sh.split('_')[0], sk = gearPack.has(sb) ? sb : 'shield'; // rond, bocle, écu, pavois : chacun le sien
    if (c.shAt === 'belt') P(hips, armParts(sk, m), 0.22, -0.08, -0.12, 0, PI / 2, 0, sk === 'shield' ? 0.62 : 1); else { P(chest, armParts(sk, m), 0, 0, zb - 0.03, 0, PI, 0); zb -= REACH.over; }
  } else if (c.sh) O.L = { sh: c.sh };
  if (c.wk) {
    const m = metOf(c.wk), w = c.w, at = c.at, o = { ...m, sh: c.sheath };
    if (drawn) { if (w === 'bow') O.L = { w: c.wk }; else O.R = { w: c.wk }; }
    if (at === 'hip') { const s = slotOf.hip(pad.h, [], w); hips.push([armParts(armParts.has(w) ? w : 'sword', drawn ? { ...o, empty: 1 } : o), s[0], s[1], s[2], s[3], s[4], s[5], 1]); } // pendue au ceinturon, couchée vers l'arrière (gfx_reach.beltSlot)
    else if (at === 'small' && (!drawn || c.sheath)) P(hips, armParts(armParts.has(w) ? w : 'dagger', drawn ? { ...o, empty: 1 } : o), -0.1, 0.12, 0.15, -2.89, 0, 0);
    else if (!drawn && at === 'belt') P(hips, armParts(armParts.has(w) ? w : 'mace', o), -0.21, slotOf.hang(at, w)[0], 0.03, 0.1, -PI / 2, 0); // à plat contre la hanche, tranchant devant
    else if (!drawn && at === 'shoulder') P(chest, armParts(armParts.has(w) ? w : 'spear', o), -0.1, slotOf.hang(at, w)[0], zb - 0.02, 0, 0, -0.18);
    else if (!drawn && at === 'bowback') P(chest, armParts(armParts.has(w) ? w : 'bow', o), 0, 0, zb - 0.02, 0, 0, 0.6);
    else if (!drawn && w === 'crossbow') P(chest, armParts('crossbow', o), 0, -0.3, zb - 0.07, 0, 0, 0.15);
    else if (!drawn) P(chest, armParts(armParts.has(w) ? w : 'greatsword', o), -0.24, 0.36, zb - 0.04, 0, 0, -2.56);
  }
  const free = SLOTS.filter((q, j) => !(j === 0 && c.bag === 1) && !(j === 2 && c.at === 'belt') && !(j === 3 && c.at === 'small') && !(j === 4 && c.at === 'hip'));
  c.belt.filter((k) => !(k === 'torch' && c.lit)).forEach((k, j) => { // arme de rechange : lame au fourreau pointe en bas, hache et masse le fer en haut
    const q = free[j], b = WEAPON_MATRIX[k] && WEAPON_MATRIX[k].base, W = b ? armParts(armParts.has(b) ? b : 'dagger', { ...metOf(k), sh: 1 }) : gearParts(k), down = !!b && (b === 'sling' || !!(GEAR_DATA[b] && GEAR_DATA[b].sh));
    if (q && W) P(hips, W, q[0], b && !down ? slotOf.hang('belt', b)[0] - 0.05 : q[1], q[2], down ? PI : 0, Math.atan2(q[0], q[2]), 0);
  });
  if (c.lit && c.up) P(chest, gearParts(c.lit === 2 ? 'lantern' : 'torch'), 0.13, -0.08, zb - 0.07, 0, 0, c.lit === 2 ? 0 : 0.5); // en grimpe : les mains aux prises, la lumière pend au dos
  else if (c.lit === 2) { if (!O.L && !(drawn && c.w === 'bow')) O.T = 'L'; else if (!O.R) O.T = 'R'; else P(hips, gearParts('lantern'), -0.2, 0, 0.12, 0, 0, 0); } // la lanterne pend à la main gauche, sinon à la droite, sinon à la ceinture
  else if (c.lit) { if (!O.R && !(drawn && c.w === 'bow')) O.T = 'R'; else if (!O.L) O.T = 'L'; else P(chest, gearParts('torch'), -0.32, 0.02, 0.22, 0, 0, 0.1); } // la torche se tient : main droite, la gauche si l'arme est tirée (arc bandé : elle reste au côté)
  if (toolHand && (c.up || O[toolHand] || O.T === toolHand)) O.hideTool = 1;
  return O;
}

carryLook.layout = (c, drawn = 0, toolHand = '', pad = PAD0) => layout(c, drawn, toolHand, pad); // pour tools/pw/clip.mjs et les tests : ce que chaque os porte
carryLook.pad = carryPad;
const sigOf = (c, drawn, pad) => carrySig(c, drawn) + (c.up ? '^' : '') + '|' + pad.k + '|' + gearPack.rev; // rev : les objets modelés arrivent, on remonte

function handMesh(spec) {
  const key = spec.w || spec.sh, link = ARMS ? (() => { try { return ARMS(key); } catch (e) { return null; } })() : null;
  if (link) return link; // à taille réelle : l'orientation dans la main et le rendu de près sont l'affaire de la prise (gfx_grip, fil combat)
  const W = WEAPON_MATRIX[key], base = W ? W.base : 'shield', g = spec.sh ? 'wpn_shield' : GLB[base];
  const small = spec.sh && /^(buckler|bocle|targe)/.test(key);
  const a = g ? getAssetSync(g) : null;
  if (a) { a.rotation.set(0, 0, 0); if (base === 'greatsword') a.scale.setScalar(1.45); if (small) a.scale.setScalar(0.62); a.userData.carry = 1; return a; }
  const m = metOf(key), parts = place([], armParts(spec.sh ? 'shield' : base, m), 0, 0, 0, 0, 0, 0, small ? 0.62 : 1);
  return kitMesh(bakeKit('hand|' + key, parts), 'CarryHand');
}

function bake(list, sigKey) { if (!list.length) return null; const out = []; for (const it of list) place(out, it[0], it[1], it[2], it[3], it[4], it[5], it[6], it[7]); return kitMesh(bakeKit(sigKey, out)); }

// Armes posées dans les mains par un autre (attachGear, dress_fx du fil armes) : une seule main montée à la fois, la nôtre.
function stray(L, cut) {
  let n = 0;
  for (const k of [L.sock.Socket_HandR, L.sock.Socket_HandL]) if (k) for (let j = k.children.length - 1; j >= 0; j--) { const o = k.children[j]; if (o.userData && /^wpn_/.test(o.userData.key || '') && !o.userData.carry) { n++; if (cut) k.remove(o); } }
  return n;
}

function mount(mesh, S, c, drawn) {
  const u = mesh.userData, R = u.rig, L = R.lods[R.cur], A = L.cAnch || (L.cAnch = { chest: L.root.getObjectByName('Chest'), hips: L.root.getObjectByName('Hips') });
  for (const o of S.objs) if (o.parent) o.parent.remove(o);
  S.objs.length = 0;
  stray(L, 1); // armes d'avant (attachGear), passées aux mains du modèle riggé
  const th = u.look && u.look.tool ? (u.look.tool === 'lantern' ? 'L' : 'R') : '', pad = carryPad(u.look), O = layout(c, drawn, th, pad), sg = sigOf(c, drawn, pad);
  u.capeHold = pad.cape && O.chest.length ? 1 : 0; S.pad = pad; // la cape reste sous ce qui est sanglé au dos (human_anim.capeSway) ; la main qui dégaine vise la place sur l'habit (gfx_reach.aim)
  const add = (o, at) => { if (o && at) { at.add(o); S.objs.push(o); } };
  add(bake(O.chest, 'C|' + sg), A.chest); add(bake(O.hips, 'H|' + sg), A.hips);
  if (O.R) add(handMesh(O.R), L.sock.Socket_HandR); if (O.L) add(handMesh(O.L), L.sock.Socket_HandL);
  if (O.T) { const k = c.lit === 2 ? 'lantern' : 'torch', t = kitMesh(bakeKit('hand|' + k, place([], gearParts(k), 0, 0, 0)), 'CarryHand'); t.userData.grip = k; add(t, L.sock['Socket_Hand' + O.T]); } // torche tenue haute (holdTorch), lanterne pendue (hang)
  const tm = L.root.getObjectByName('ToolMount'); if (tm) tm.visible = !O.hideTool;
  u.weapon = c.w ? (ask('armOf', c.wk) || {}).anim || ANIMW[c.w] || 'sword' : null; // clip d'attaque (anim_graph)
  S.lod = R.cur; S.sig = sg; stepGrip.fresh(mesh); // prise en main posée dans l'image même (gfx_grip.js)
}

function gesture(mesh, c, on) {
  const u = mesh.userData, R = u.rig, n = R && R.has ? drawOf(c, on, (k) => R.has(k)) : ''; // chaque objet a son geste (clips_draw.js) : bouclier, bocle, grande arme, hampe, arme + bouclier
  if (!n || !R.has(n)) return false;
  R.play(mesh, n); u.carryS.hold = drawHold(u, n); return true; // l'objet change de place quand la main y est
}

// Par image (render3d.renderFrame.world) : chaque humain riggé proche est relu ~3 fois par seconde ; le montage n'est refait que si
// ce qui se voit change (empreinte), ou au changement de LOD.
export function stepCarryGfx(ctx, s, p, dt) {
  if (!ctx || !ctx.entityMeshes || !s) return 0;
  if (!armsTried) loadArms();
  stepCarryFx(ctx, s, dt); stepRegardsFx(ctx, s, dt); stepGrip(ctx, s, dt); // répliques et regards des témoins, cercles qui attendent, bouton Dégainer (carry_fx.js) ; prises en main (gfx_grip.js)
  const fx = ctx.cam ? ctx.cam.focusX : p.gridX * 2, fz = ctx.cam ? ctx.cam.focusZ : p.gridY * 2; let n = 0;
  C.t = (C.t || 0) + dt;
  for (const [id, mesh] of ctx.seen || ctx.entityMeshes) {
    const u = mesh.userData; if (!u.rig || !u.carryOn || !mesh.visible) continue;
    const S = u.carryS || (u.carryS = { objs: [], next: (id % 7) * 0.05, want: -1, shown: 0, t: 0, sig: '', lod: -1 });
    if (!u.look.carried || (S.objs.length && S.objs.some((o) => !o.parent))) { carryLook(u); S.sig = '-'; S.next = 0; } // rhabillé ou mains vidées par un autre module
    if (S.t > 0 && (S.t -= dt) <= 0) { S.shown = S.want; S.next = 0; }
    if (C.t < S.next && S.lod === u.rig.cur && id - 1 !== s.playerIdx) continue; // le héros est relu à chaque image : le geste part au toucher
    const dx = mesh.position.x - fx, dz = mesh.position.z - fz; if (dx * dx + dz * dz > FAR2 && S.sig) { S.next = C.t + 1; continue; }
    S.next = C.t + SCAN;
    const i = id - 1, c = carryOf(s, i, S.c || (S.c = {})), want = wieldOf(s, i);
    if (S.want < 0) { S.want = S.shown = want; } else if (want !== S.want) {
      S.want = want; const hero = i === s.playerIdx && wieldWhy(s, i) === 'fight'; // le geste de début de combat est joué par anim_live
      S.hold = 0; S.t = hero || gesture(mesh, c, want) ? S.hold || SWAP[want ? 0 : 1] : 0.05;
    }
    c.up = u.cbR !== undefined ? 1 : 0; // en grimpe (climb_fx.js) : lumière au dos, outil rangé
    if (sigOf(c, S.shown, carryPad(u.look)) !== S.sig || S.lod !== u.rig.cur || stray(u.rig.lods[u.rig.cur], 0)) { mount(mesh, S, c, S.shown); n++; }
    u.armed = S.shown && c.w && c.w !== 'bow' && c.w !== 'crossbow' ? ARMED[wieldWhy(s, i) === 'duty' ? 1 : 0] : 0; // lame tirée hors combat : en garde basse (anim_flow, fight_idle)
  }
  return n;
}
// Planches et tests (tools/pw/grip.mjs) : monte ce que décrit c (forme de carry.carryOf) sur un humain riggé, arme en main si drawn.
stepCarryGfx.show = (mesh, c, drawn) => Promise.all([loadArms(), gearPack.load()]).then(() => { const u = mesh.userData, S = u.carryS || (u.carryS = { objs: [], next: 0, want: drawn, shown: drawn, t: 0, sig: '', lod: -1 }); u.carryOn = 1; S.c = c; S.shown = drawn; mount(mesh, S, c, drawn); return S; });
// Outils (tools/pw/clip.mjs --game) : un corps monté par show dégaine ou rengaine par son geste (swap), puis chaque image (tick) l'objet
// change de main à l'événement du clip et se remonte au changement de LOD, comme dans stepCarryGfx.
stepCarryGfx.swap = (mesh, on) => { const S = mesh.userData.carryS; if (!S || S.want === on) return 0; S.want = on; S.hold = 0; return (S.t = gesture(mesh, S.c, on) ? S.hold || SWAP[on ? 0 : 1] : 0.05); };
stepCarryGfx.tick = (mesh, dt) => {
  const u = mesh.userData, S = u.carryS; if (!S) return 0; if (S.t > 0 && (S.t -= dt) <= 0) S.shown = S.want;
  u.armed = S.shown && S.c.w && S.c.w !== 'bow' && S.c.w !== 'crossbow' ? ARMED[0] : 0;
  if (sigOf(S.c, S.shown, carryPad(u.look)) === S.sig && S.lod === u.rig.cur) return 0; mount(mesh, S, S.c, S.shown); return 1;
};
