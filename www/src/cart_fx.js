// www/src/cart_fx.js — Le roulier et sa charrette rendus visibles (côté rendu et interface) : il est assis sur le banc, les guides en
// main, et suit la caisse dans ses cahots ; la nuit il dort roulé dans la bâche ; quand les roues sont prises il est à la roue et
// pousse ; renversée, il s'arc-boute sous la caisse ; roue cassée, il la taille à la hache ; il graisse, recloue, remonte l'essieu, ou attend
// du secours assis au bord du chemin ; braqué, il lève les mains. Les nouvelles de la route (enlisement, entraide, relève, casse, braquage) font une ligne, un son, une
// réplique du roulier ; le chargement ouvert (cart_jobs.holdOf) s'affiche comme un coffre. seatDriver : gfx_world.js, chaque image,
// après la charrette ; loco.js lit u.seat (position tenue, pas de marche). feedCartFx : world_fx.js.
import * as THREE from '../vendor/three.module.min.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { playAt } from './audio.js';
import { lifeToast } from './life_fx.js';
import { showBark } from './npc_barks.js';
import { openLootWindow } from './ui_loot.js';
import { mountOf } from './riders.js';
import { steedOf } from './steed.js';
import { TACK } from './gfx_harness.js';
import { BODY_DATA } from './body_data.js';
import { workOf } from './gfx_cartwear.js';
import { stake } from './stake.js';

const FL = MATH_CAPS.FLAGS, N = {}, _i = new THREE.Matrix4(), _t = new THREE.Matrix4(), _b = new THREE.Box3(), TOWN = Object.fromEntries(SETTLEMENTS.map((t) => [t.id, t.name]));
const meshOf = (ctx, s, i) => (i >= 0 && i < s.npcCount ? ctx.entityMeshes.get(s.dv.getUint32(i * 64, true)) : null);

function bench(o) { // banc, plancher et flanc de la charrette dans son repère (une fois par modèle) : +z vers le cheval
  const U = o.userData; if (U.bench) return U.bench;
  o.updateMatrixWorld(true); _i.copy(o.matrixWorld).invert(); const B = new THREE.Box3();
  o.traverse((m) => { if (!m.isMesh || m.name === 'CartShaft' || !m.geometry.attributes.position) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); B.union(_b.copy(m.geometry.boundingBox).applyMatrix4(_t.multiplyMatrices(_i, m.matrixWorld))); });
  if (B.isEmpty()) B.set(new THREE.Vector3(-0.7, 0, -1.2), new THREE.Vector3(0.7, 1.2, 2.2));
  const L = B.max.z - B.min.z; // les brancards dépassent loin devant : le banc est au bord avant de la caisse
  return (U.bench = { seat: B.max.y * 0.62, bed: B.max.y * 0.5, z: B.min.z + L * 0.52, back: B.min.z + L * 0.2, tail: B.min.z + 0.1, side: Math.max(0.5, B.max.x) + 0.35 });
}
function put(u, o, lx, ly, lz, yaw) { // tient le meneur en (lx, ly, lz) du repère de la charrette, tourné de yaw par rapport à elle
  const a = o.userData.yaw || 0, c = Math.cos(a), sn = Math.sin(a), p = o.position, st = u.seat || (u.seat = {});
  st.x = p.x + lx * c + lz * sn; st.z = p.z - lx * sn + lz * c; st.y = p.y + ly; st.yaw = a + yaw; const on = yaw === 0 ? 0.6 : 0; st.rx = o.rotation.x * on; st.rz = o.rotation.z * on; // sur son banc, il accompagne la caisse
}

// À l'ouvrage k : ses gestes, et sa place autour de la charrette (x du flanc, z du long), du côté sg.
const HANDS = { grease: ['rummage'], nail: ['build'], mend: ['chop', 'build'], wheel: ['saw', 'build', 'lay_stone'], axle: ['saw', 'build', 'lay_stone'] };
function toil(ctx, u, o, c, k, B) {
  const C = o.userData.cart, az = C && C.axle ? C.axle.position.z : B.back, ws = c.ws || 1, sg = k === 'mend' || k === 'wheel' ? ws : k === 'axle' ? 1 : (c.id & 1) * 2 - 1, L = HANDS[k] || HANDS.nail;
  put(u, o, k === 'axle' ? B.side + 0.1 : (B.side + (k === 'grease' ? 0.05 : 0.25)) * sg, 0, k === 'nail' ? B.back : k === 'axle' ? az - 0.75 : az, -sg * Math.PI / 2); u.act = L[Math.floor((ctx.time + c.id) / 5) % L.length];
}
// Une image : le meneur de c suit sa charrette (o). Retourne le maillage tenu (ou null). G.drv : meneurs tenus à l'image d'avant.
export function seatDriver(ctx, s, o, c, G) {
  const i = c.drv, m = c.st < 2 ? meshOf(ctx, s, i) : null; if (!m || !m.visible) return null;
  const n = getNpc(s, i, N), f = n.bitFlags, e = s.ext[i];
  if (!(f & FL.ALIVE) || f & (FL.COMBAT | FL.FLEE) || !e || e.cart !== c.id || n.gridX !== c.cx || n.gridY !== c.cy) return null;
  const u = m.userData, B = bench(o);
  if (c.rob !== undefined) { // braqué : descendu du côté du héros, les mains levées
    const h = meshOf(ctx, s, s.playerIdx), a = o.userData.yaw || 0, sg = h && (h.position.x - o.position.x) * Math.cos(a) - (h.position.z - o.position.z) * Math.sin(a) < 0 ? -1 : 1;
    put(u, o, B.side * sg, 0, B.z, sg * Math.PI / 2); u.act = 'surrender';
  }
  else if (c.tip > 0 && !(f & FL.ASLEEP)) { put(u, o, B.side + 0.55, -0.6, (B.z + B.back) / 2, -Math.PI / 2); u.act = (ctx.time + c.id) % 2.4 < 1.8 ? 'push' : 'idle_breath'; } // sous la caisse couchée
  else if ((c.fix > 0 || c.jb) && !(f & FL.ASLEEP)) toil(ctx, u, o, c, c.fix > 0 ? 'mend' : c.jb[0], B); // à la roue, la hache à la main ; à l'essieu, au marteau
  else if ((c.sh || workOf(s, c)) && !(f & FL.ASLEEP)) { const h = meshOf(ctx, s, s.playerIdx), a = o.userData.yaw || 0, sg = !c.sh && h && (h.position.x - o.position.x) * Math.cos(a) - (h.position.z - o.position.z) * Math.sin(a) > 0 ? -1 : 1; put(u, o, (B.side + 0.35) * sg, 0, B.z, -sg * Math.PI / 2); u.act = (ctx.time + c.id) % 16 < 10 ? 'arms_crossed' : 'idle_breath'; } // il regarde faire le charron, ou le héros
  else if (c.bk > 0 && !(f & FL.ASLEEP)) { put(u, o, -B.side - 0.5, 0, B.back, -Math.PI / 2); u.act = (ctx.time + c.id) % 40 < 30 ? 'sit_ground' : 'arms_crossed'; } // assis au bord du chemin, il attend qu'on passe
  else if (c.bog > 0 && !(f & FL.ASLEEP)) { const sg = (c.id & 1) * 2 - 1; put(u, o, (B.side - 0.15) * sg, 0, B.back, -sg * Math.PI / 2); u.act = (ctx.time + c.id) % 2.4 < 1.8 ? 'push' : 'idle_breath'; } // à la roue, coup d'épaule après coup d'épaule
  else if (f & FL.ASLEEP) { put(u, o, 0, B.bed, B.back, Math.PI / 2); u.act = 'sleep_curled'; } // roulé dans la bâche
  else { put(u, o, c.ps && c.ps.length ? -seatDriver.SIDE : 0, B.seat - 0.45, B.z, 0); u.act = 'sit_tavern'; } // sur le banc, où il fait de la place au voyageur (cart_flag_fx.seatLift)
  u.faceT = undefined; G.drv.add(m);
  return m;
}
Object.assign(seatDriver, { put, bench, meshOf, SIDE: 0.31 });
const beastSaddle = (k) => (k === 'horse' || !BODY_DATA[k] ? TACK.seat : BODY_DATA[k].h * 0.72); // autre monture : aux trois quarts de sa hauteur
// Une image : les cavaliers en selle, assis sur le dos de leur bête (riders.js) ; à la porte où ils attendent, la nuit, ils mettent pied à terre.
function astride(ctx, s, i, h, G) { // l'être i assis sur le dos de la bête h
  const m = meshOf(ctx, s, i), hm = h >= 0 ? meshOf(ctx, s, h) : null; if (!m || !hm || !m.visible || !hm.visible) return;
  const U = hm.userData; if (U.back === undefined) U.back = beastSaddle(U.kind) * hm.scale.x; // le creux du dos de la bête (gfx_harness.js)
  const u = m.userData, st = u.seat || (u.seat = {}); st.x = hm.position.x; st.y = hm.position.y + U.back - 0.42; st.z = hm.position.z; st.yaw = hm.rotation.y;
  u.act = 'ride'; u.faceT = undefined; G.drv.add(m); G.held.add(m);
}
export function seatRiders(ctx, s, G) {
  const L = (s.w && s.w.rid) || [], hour = s.minute / 60, up = steedOf.up(s); if (up >= 0) astride(ctx, s, s.playerIdx, up, G); // le héros sur le cheval qu'il a pris (steed.js)
  if (hour < 6 || hour >= 19) return;
  for (const i of L) {
    const e = s.ext[i]; if (!e || e.rw > s.day || getNpc(s, i, N).bitFlags & (FL.ASLEEP | FL.COMBAT | FL.FLEE)) continue;
    astride(ctx, s, i, mountOf(s, i), G);
  }
}
// Fin d'image : ceux qui ne sont plus tenus retrouvent la marche.
export function releaseDrivers(G, held) { for (const m of G.drv) if (!held.has(m)) { delete m.userData.seat; G.drv.delete(m); } }

const LINE = { cart_bog: ['Hue ! Tire, mon gros, tire !', 'Allons bon, les moyeux…', 'Saleté de fondrière !'], cart_free: ['Ça y est, elle roule !', 'Merci, l\'ami !', 'Hue !'], cart_aid: ['Tiens bon, j\'attelle mon cheval au tien !', 'On va te sortir de là !'],
  cart_rob: ['Pitié…', 'Prends, mais laisse-moi la vie !'], cart_flee: ['Au voleur ! Au voleur !', 'À l\'aide ! On me dépouille !', 'Hue ! Hue !'], cart_pull: ['Lâche-moi !', 'Bas les pattes !'], cart_drv: ['Me voilà, la belle. On repart.'], carter_eat: ['Faut bien manger…'], cart_blow: ['Ho… souffle un peu, mon gros.', 'Là, là. On reprend haleine.', 'Doucement. T\'es en nage.'],
  cart_break: ['Crénom, la roue !', 'Elle a lâché…', 'Manquait plus que ça !'], cart_tip: ['Ho ! Ho ! Elle verse !', 'Ma charge !', 'Aïe… mes reins.'], cart_fix: ['Un bon bois fera l\'affaire.', 'Je vais te tailler ça.'],
  cart_snap: ['L\'essieu ! Il a claqué net !', 'Ho ! Ho ! Tout s\'effondre !', 'Je l\'entendais crier depuis une lieue…'], cart_call: ['Tiens bon, j\'arrive avec mes outils.'], cart_back: ['Elle roule ! Allez, on rentre.'],
  ride_out: ['En selle !', 'Hue ! On part au trot.'], cart_fixed: ['Ça tiendra jusqu\'au charron.', 'Hue ! Doucement…'], cart_right: ['Hop ! Sur ses roues !', 'Rechargeons.'], cart_collapse: ['C\'est fini, elle ne roulera plus.', 'L\'essieu… tout est perdu.'] };
const SAY = { ride_out: (e) => `Un cavalier part au trot pour ${TOWN[e.to] || 'un autre bourg'}.`, cart_bog: (e) => 'Une charrette s\'enlise dans la boue.', cart_aid: () => 'Un attelage s\'arrête pour tirer l\'autre de l\'ornière.', cart_lone: () => 'Un attelage reste planté sur la route : plus personne pour le mener.',
  carter_hired: (e) => `${TOWN[e.town] || 'Le bourg'} engage un roulier pour l'attelage resté en route.`, cart_drv: () => 'Le nouveau roulier prend les guides.', cart_left: () => 'Faute de roulier, on a dételé la charrette restée en route.',
  cart_turn: () => 'Route barrée : l\'attelage fait demi-tour et prendra un autre chemin.', cart_blow: () => 'Le cheval est hors d\'haleine : le roulier l\'arrête souffler.',
  cart_flee: (e) => (e.rider ? 'Le cavalier pique des deux et file au galop.' : 'Le roulier saute de son siège et détale.'), cart_horse: (e) => (e.how === 'auto' ? 'Tu mets pied à terre.' : ''),
  cart_break: (e) => (e.axe ? 'Une roue cède : le roulier cherche du bois pour en tailler une.' : 'Une roue cède : sans hache, le roulier traîne sa charrette sur le moyeu.'),
  cart_tip: (e) => (e.lost ? 'Une charrette verse : son chargement part au fil de l\'eau.' : e.n ? 'Une charrette verse dans le fossé, son chargement se répand.' : 'Une charrette verse dans le fossé.'),
  cart_fixed: (e) => (e.by === 'hero' ? '' : 'Roue de fortune posée : l\'attelage repart, au pas.'), cart_right: (e) => (e.by === 'hero' ? '' : 'La charrette est remise sur ses roues.'),
  cart_collapse: (e) => (e.why === 'wear' ? 'Traînée trop loin, la charrette rend l\'âme : l\'essieu cède.' : 'La vieille caisse s\'est fendue en versant : la charrette est perdue.'), carter_off: (e) => (e.why === 'unpaid' ? 'Trois jours sans gages : le roulier rend les guides.' : '') };
// Les ouvrages (cart_care.js) : ce que dit celui qui s'y met, puis quand c'est fait.
const DO = { grease: ['Un peu de graisse, et tu te tairas.', 'Elle crie, la vieille. Attends voir.'], nail: ['Encore une planche qui baye…', 'Deux clous et ça tiendra.'], axle: ['Allez, on remonte cet essieu.', 'Tenez-la bien, je glisse le bois neuf.'], wheel: ['Une roue neuve, ça se mérite.'], wreck: ['Elle a encore du bon bois, celle-là.', 'Voyons ce qu\'on peut en sauver.'] },
  DONE = { grease: ['Voilà. Plus un bruit.'], nail: ['Ça ne bougera plus.'], axle: ['L\'essieu tient ! En route.'], wheel: ['Elle tourne rond.'], wreck: ['Debout, ma vieille !'], body: ['Du bon travail, maître charron.', 'La voilà comme neuve.'] }, AID = ['Attends, j\'ai du bois à bord. À deux on y arrivera.', 'On ne laisse pas un roulier sur la route.'];
const say2 = SAY.cart_aid; SAY.cart_aid = (e) => (e.k === 'axle' ? 'Un attelage s\'arrête : son roulier donne une planche et un coup de main.' : say2(e));
SAY.cart_snap = () => 'Un essieu se rompt : la charrette s\'affaisse au milieu de la route.'; SAY.cart_back = () => 'Une épave remise en état reprend la route.';
SAY.cart_call = (e) => `Le charron${TOWN[e.town] ? ' de ' + TOWN[e.town] : ''} se met en route ${e.fx > 1 ? 'pour relever l\'épave' : 'vers l\'attelage en panne'}.`;
SAY.cart_care = (e) => (e.by === 'hero' ? '' : e.k === 'axle' ? 'L\'essieu est remonté : l\'attelage repart.' : e.k === 'wreck' ? 'L\'épave tient de nouveau sur ses roues.' : '');
const CAMP = { pitch: ['Ho ! On s\'arrête là pour la nuit.', 'Assez roulé pour aujourd\'hui.', 'On campe ici, mon gros.'], nap: ['Je pique du nez… un petit somme.', 'Mes yeux se ferment tout seuls.'], wood: ['Un peu de bois mort, et on sera bien.', 'Voyons ce que le vent a fait tomber.'],
  load: ['Tant pis, je défais un fagot de la charge.'], fire: ['Ah, ça réchauffe.', 'Voilà une bonne flambée.'], cold: ['Pas de quoi faire du feu… je me roulerai dans la couverture.'], pack: ['Debout ! La route attend.', 'Allez, on lève le camp.'] }; // le bivouac (cart_camp.js)
const GREASE = ['fol_creak', 0.35], CSND = { fire: ['syn_ignite', 0.6], pack: ['syn_equip_cloth', 0.5], wood: ['syn_equip_cloth', 0.4] };
SAY.cart_camp = (e) => (e.k !== 'pitch' ? '' : e.nap ? 'Tombant de sommeil, un roulier s\'arrête faire un somme au bord de la route.' : 'La nuit tombe : un roulier monte son camp au bord de la route.');
const SND = { ride_out: ['syn_hoof', 0.7], cart_break: ['wood_break', 0.8], cart_snap: ['wood_shatter', 0.8], cart_care: ['syn_hammer', 0.45], cart_back: ['syn_hoof', 0.7], cart_tip: ['wood_shatter', 0.9], cart_fix: ['syn_chop', 0.6], cart_fixed: ['syn_hammer', 0.7], cart_right: ['syn_thud', 0.8], cart_collapse: ['wood_shatter', 1], cart_mend: ['syn_hammer', 0.6], cart_bog: ['syn_splash', 0.5], cart_heave: ['syn_thud', 0.55], cart_free: ['syn_hoof', 0.8], cart_aid: ['syn_hoof', 0.6], cart_rob: ['syn_sting', 0.7], cart_flee: ['syn_hoof', 0.7], cart_pull: ['syn_thud', 0.9], cart_horse: ['syn_hoof', 0.6], cart_drv: ['syn_hoof', 0.6] };

// Un événement des attelages (world_fx.feedWorldFx). Retourne 1 si une ligne a été dite.
export function feedCartFx(app, e, near) {
  const s = app.state, ctx = app.ctx; if (!ctx || !/^cart|^carter|^ride_out/.test(e.t)) return 0;
  if (e.t === 'cart_open') { const H = s.wt && s.wt.hold; if (H && H.id === e.id) openLootWindow(app, { title: H.mode === 'rob' ? 'Chargement braqué' : 'Sous la bâche', ref: H, x: H.x, y: H.y }); return 0; }
  if (!near) return 0;
  const camp = e.t === 'cart_camp', sn = camp ? CSND[e.k] : e.k === 'grease' ? GREASE : SND[e.t]; if (sn && e.x !== undefined) playAt(sn[0], e.x * 2, 1, e.y * 2, sn[1]);
  const c = ((s.w && s.w.carts) || []).find((q) => q.id === e.id), i = /^(cart_drv|carter_eat|ride_out|cart_call)$/.test(e.t) ? e.idx : e.drv >= 0 ? e.drv : c ? c.drv : -1, L = camp ? CAMP[e.nap ? 'nap' : e.k] : e.t === 'cart_care' ? DONE[e.k] : e.t === 'cart_fix' && e.k ? DO[e.k] : e.t === 'cart_aid' && e.k === 'axle' ? AID : LINE[e.t];
  if (L && ctx.npcLife && i >= 0 && !(e.by === 'hero' && /free|right|fixed|care/.test(e.t))) showBark(ctx.npcLife.b, meshOf(ctx, s, i), L[(e.tick + (e.id | 0)) % L.length]);
  const p = getNpc(s, s.playerIdx, N), close = e.x === undefined || Math.max(Math.abs(e.x - p.gridX), Math.abs(e.y - p.gridY)) < 30, say = SAY[e.t];
  return say && close && stake(s, e) && lifeToast(app, say(e)) ? 1 : 0;
}
