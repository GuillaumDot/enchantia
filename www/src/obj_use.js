// www/src/obj_use.js — Se servir d'un objet sans le déplacer (pur, 0 DOM/Three/aléa). Un banc, un tronc, une caisse, un tonneau, le
// plateau d'une charrette : on s'y assoit, on s'y allonge pour dormir ; une caisse, un tonneau, une charrette, un étal : on regarde ce
// qu'ils contiennent (ce que le métier de leur gardien y range, dans la limite du stock du bourg : y prendre sans que ce soit à soi est un
// vol, et ce qu'on prend quitte vraiment le stock) ; une lanterne : on la prend dans son sac (elle éclaire, obj_light) ; un brasero : on
// s'y réchauffe ; l'enclume, la table d'alchimie : on y travaille. Même règle pour le héros et les PNJ (useObj). Le bouton Action
// (grip_act) et le bouton du contexte (interact_heft) proposent l'usage AVANT de soulever, saisir, pousser, tirer ou grimper.
// Le lit d'une pièce (bed_life.js) se sert pareil : seatOf.bed(x, y) est son id, seatOf.thing(s, id) le rend.
// État : ext.on = [id de l'objet, 0 assis | 1 couché, x, y] (la case d'où il s'est assis : la quitter, c'est se lever). Une lanterne prise
// reste notée hors place (movables MOVE.GONE) ; au bout de USE.back jours, le bourg en a remis une.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { objInfo } from './heft.js';
import { MOVE, objAt, objById, shift, kgOf } from './movables.js';
import { keeperOf } from './haul.js';
import { townFor, townOf, townTake, marketReport } from './economy.js';
import { commit, placeAt } from './repute.js';
import { barterTrade } from './locations.js';
import { sleepAt } from './camp.js';
import { warmUp } from './rest.js';
import { canLift } from './tote.js';
import { roomAt, furnAt } from './interiors.js';
import { useHeft } from './interact_heft.js'; import { aimAt } from './act_rank.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
// back : jours avant qu'une lanterne prise soit remplacée ; rest : fatigue rendue par minute assis ; near : cases autour du héros où
// les habitants s'assoient ; look : cases où un habitant va chercher un siège ; nap : minutes d'une sieste ; soft : part de vie que rend en plus
// une nuit de 8 h dans un vrai lit.
export const USE = Object.freeze({ back: 7, rest: 0.25, near: 16, look: 3, nap: 180, soft: 0.25 });
const KIND = { int_bench: 'bench', log_fallen_01: 'bench', chair: 'chair', bed: 'bed', prop_crate: 'crate', prop_crate_02: 'crate', prop_barrel: 'barrel',
  prop_barrel_02: 'barrel', prop_cart: 'cart', prop_cart_02: 'cart', market_stall: 'stall', prop_lantern: 'lantern', prop_brazier: 'brazier', brazier_ruin: 'brazier',
  forge_anvil: 'anvil', int_alchemy_table: 'alch', alchemy_table: 'alch', cupboard: 'cupboard' };
const DO = { bench: ['sit', 'sleep'], chair: ['sit'], bed: ['sleep', 'nap', 'lie', 'sit'], crate: ['look', 'sit'], barrel: ['look', 'sit'], cart: ['look', 'sit', 'sleep'], stall: ['look'],
  lantern: ['take'], brazier: ['warm'], anvil: ['forge'], alch: ['alch'], cupboard: ['look'] };
const CAP = { bench: 2, cart: 2 }; // places assises (couché : une seule, et personne d'autre)
export const USE_FR = Object.freeze({ sit: 'S\'asseoir', sleep: 'Dormir', nap: 'Sieste, 3 h', lie: 'S\'allonger', look: 'Regarder dedans', take: 'Prendre', warm: 'Se réchauffer', forge: 'Forger', alch: 'Préparer', up: 'Se lever' });
// Ce qu'on range dedans selon le métier de qui y tient (ligne '*' sinon) : [objet du sac, combien au plus].
const HOLD = {
  crate: { merchant: [['wool', 2], ['bread', 2], ['rope', 1]], smith: [['ingot_iron', 1], ['ore_iron', 2]], farmer: [['wheat', 3], ['cheese', 1]], '*': [['plank', 2], ['rope', 1], ['bread', 1]] },
  barrel: { innkeeper: [['ale', 4]], host: [['ale', 3]], '*': [['ale', 2], ['fish', 1]] },
  cart: { farmer: [['wheat', 3], ['milk', 1]], '*': [['log', 3], ['plank', 2]] },
  stall: { '*': [['bread', 2], ['cheese', 1], ['herb', 2], ['honey', 1]] }, cupboard: { '*': [['bread', 1], ['bandage', 1]] }
};
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const st = (s) => { const W = s.wt || (s.wt = {}); if (W.use) return W.use; const U = W.use = { on: new Map(), box: {}, open: null, day: -1 }; for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.on) U.on.set(i, e.on); } return U; };
export const kindOf = (k) => KIND[k] || null;
const SEAT_LE = { int_pew: 'le banc', int_bench: 'le banc', throne_z5: 'le trône', int_chair_wood: 'la chaise' };
const LIE = /^(sleep|nap|lie)$/, BED0 = 2 ** 33; // ids des lits d'une pièce : au-dessus de tous ceux des objets déplaçables

// Qui est assis ou couché sur l'objet id : [[idx, comment], …].
export function usersOf(s, id) { const L = []; for (const [i, on] of st(s).on) if (on[0] === id) L.push([i, on[1]]); return L; }
// L'objet où i est assis (ou couché) : ext.on, ou null.
export const seatOf = (s, i) => (s.ext[i] && s.ext[i].on) || null;
seatOf.bed = (x, y) => BED0 + (x & 0xffff) * 65536 + (y & 0xffff);
seatOf.thing = (s, id) => { // l'objet de cet id : déplaçable, meuble bâti, ou lit et siège d'une pièce (it : sa fiche dans la pièce)
  if (!(id >= BED0)) return objById(s, id);
  const v = id - BED0, x = Math.floor(v / 65536) << 16 >> 16, y = (v % 65536) << 16 >> 16, it = furnAt(x, y), r = it && /^(bed|seat)$/.test(it.use) ? roomAt(x, y) : null;
  return r ? { id, k: it.k, bed: it.use === 'bed', seat: it.use === 'seat', x, y, hx: x, hy: y, t: r.town, rec: null, st: null, it, room: r } : null;
};
// Se lever (ou se réveiller du banc) : rend vrai s'il était assis.
export function standUp(s, i) { const e = s.ext[i]; if (!e || !e.on) return false; const on = e.on; delete e.on; st(s).on.delete(i); s.events.push({ t: 'obj_up', idx: i, id: on[0], tick: s.tick }); return true; }

// Ce que i peut faire de l'objet o (vu par objAt / objById), dans l'ordre où le bouton le propose : [{ k, label }].
export function usesOf(s, i, o) {
  const K = o && (o.bed ? 'bed' : o.seat ? 'chair' : kindOf(o.k)); if (!K || (o.rec && o.rec[4] & (MOVE.HELD | MOVE.GONE))) return [];
  const n = getNpc(s, i, N); if (cheb(n.gridX, n.gridY, o.x, o.y) > 1) return [];
  const on = seatOf(s, i), U = usersOf(s, o.id), lying = U.some((u) => u[1] === 1), out = [];
  for (const k of DO[K]) {
    if (on && on[0] === o.id && k === (on[1] ? 'lie' : 'sit')) continue; // il y est déjà ainsi
    if (k === 'sit' && (lying || U.length >= (CAP[K] || 1))) continue;
    if (LIE.test(k) && U.some((u) => u[0] !== i)) continue;
    out.push({ k, label: k === 'look' && K === 'stall' ? (useObj.stall ? useObj.stall.label(s, o) : 'Regarder l\'étal') : USE_FR[k] });
  }
  return out;
}

// Le bouton du contexte (gameplay.findInteraction) : assis, se lever ; sinon l'objet à servir le plus proche (sa case d'abord) :
// { kind: 'use', sub, label, name, x, y, id, k, dist, menu } ; le menu : ses usages d'abord, puis le bouger (soulever, pousser, tirer).
// name : ce qu'est l'objet (« Banc »), pour l'étiquette au-dessus de lui ; le verbe (label) est sur les boutons, pas une troisième fois.
export function findUseAction(s, p) {
  const i = s.playerIdx, on = seatOf(s, i);
  if (on) { const o = seatOf.thing(s, on[0]); return { kind: 'use', sub: 'up', label: USE_FR.up, name: !o ? '' : o.bed ? 'Lit' : o.seat ? 'Siège' : objInfo(o.k).fr, x: o ? o.x : p.gridX, y: o ? o.y : p.gridY, id: on[0], dist: 0 }; }
  let o = null, L = null, bd = 9;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const q = objAt(s, p.gridX + dx, p.gridY + dy), d = aimAt(p, p.gridX + dx, p.gridY + dy); if (!q || d >= bd) continue; // sa case, puis celui qu'il regarde, puis les côtés, puis les coins (act_rank.js)
    const u = usesOf(s, i, q); if (u.length) { o = q; L = u; bd = d; }
  }
  if (!o) return null; bd = Math.max(Math.abs(o.x - p.gridX), Math.abs(o.y - p.gridY));
  const menu = L.map((u) => ({ k: u.k, label: u.label })); if (canLift(s, i, o).ok) menu.push({ k: 'lift', label: 'Soulever' });
  menu.push({ k: 'push', label: 'Pousser' }, { k: 'pull', label: 'Tirer derrière moi' });
  const kp = keeperOf(s, o), whose = kp.kind === 'self' ? ' À toi.' : kp.kind === 'person' ? ' Quelqu\'un y tient.' : kp.kind === 'town' ? ' Au bourg.' : '';
  return { kind: 'use', sub: L[0].k, label: L[0].label + ' …', name: objInfo(o.k).fr + (findUseAction.tag ? findUseAction.tag(s, o) : ''), x: o.x, y: o.y, id: o.id, k: o.k, dist: bd, menu, text: `${objInfo(o.k).fr} : ${Math.round(kgOf(s, o))} kg.${whose}` };
}
// Exécute un choix du menu (opt, sinon sub) : se lever, un usage (useObj), ou bouger l'objet (interact_heft.useHeft).
export function useAct(s, i, it, opt) {
  const k = opt || it.sub;
  if (k === 'up') return { ok: standUp(s, i), text: '' };
  if (k === 'lift' || k === 'push' || k === 'pull') return useHeft(s, i, { kind: 'heft', sub: 'obj', id: it.id }, k);
  return useObj(s, i, objById(s, it.id), k);
}

// Contenu du moment (le stock du bourg l'a peut-être vidé depuis) : { inv, x, y, id, tid, own } ; gardé pour la journée.
function boxOf(s, i, o, own) { // own : une boîte déjà faite (la marchandise d'un étal)
  const U = st(s); if (U.day !== s.day) { U.box = {}; U.day = s.day; } if (own) return (U.box[o.id] = own);
  let b = U.box[o.id]; if (b) { b.x = o.x; b.y = o.y; return b; }
  const kp = keeperOf(s, o), e = kp.who >= 0 ? s.ext[kp.who] : null, tid = townFor(s, e || { town: o.t >= 0 ? o.t : placeAt(o.hx, o.hy), work: [o.hx, o.hy] }), t = townOf(s, tid);
  const H = HOLD[kindOf(o.k)] || HOLD.crate, L = (e && H[e.job]) || H['*'], inv = {};
  for (const [k, max] of L) { const g = marketReport.item(k), u = marketReport.units(k), n = t && g ? Math.min(max, Math.floor(Math.max(0, stockOf(t, g) - 2) / u)) : 0; if (n > 0) inv[k] = n; }
  return (U.box[o.id] = { inv, x: o.x, y: o.y, id: o.id, k: o.k, tid, own: kp.kind === 'self' || kp.who === i });
}
const GI = { grain: 0, bread: 1, meat: 2, fish: 3, ale: 4, wood: 5, plank: 6, ore: 7, iron: 8, tool: 9, cloth: 10, herb: 11, coal: 12 }; // economy.GOODS
const stockOf = (t, g) => t.g[GI[g]] | 0;

// i se sert de o : k = sit | sleep | look | take | warm | forge | alch. { ok, text, box?, win?, clip?, sleep? }.
export function useObj(s, i, o, k) {
  if (!o || !usesOf(s, i, o).some((u) => u.k === k)) return { ok: false, text: o ? 'Pas d\'ici.' : 'Plus rien ici.' };
  if (s.combat && k !== 'take') return { ok: false, text: 'Pas le moment !' };
  const n = getNpc(s, i, N), K = o.bed ? 'bed' : o.seat ? 'chair' : kindOf(o.k), le = o.bed ? 'le lit' : o.seat ? (SEAT_LE[o.k] || 'le siège') : objInfo(o.k).le || 'ça';
  if (k === 'sit' || LIE.test(k)) {
    standUp(s, i); const on = [o.id, k === 'sit' ? 0 : 1, n.gridX, n.gridY], e = s.ext[i] || (s.ext[i] = {}); e.on = on; st(s).on.set(i, on);
    s.events.push({ t: 'obj_sit', idx: i, id: o.id, k: o.k, how: on[1], x: o.x, y: o.y, tick: s.tick });
    if (LIE.test(k) && k !== 'lie' && sleepAt.slow.of(s, i)) return sleepAt.slow(s, i); // invité d'une île ouverte (camp.js)
    if (k === 'sit' || k === 'lie' || i !== s.playerIdx) return { ok: true, text: i === s.playerIdx ? `Tu ${k === 'lie' ? 't\'allonges' : 't\'assois'} sur ${le}. Un pas, ou Action : tu te lèves.` : '' };
    const r = sleepAt(s, i, null, k === 'nap' ? USE.nap : undefined, K === 'bed' ? USE.soft : 0); standUp(s, i); return r; // le héros : la nuit passe d'un coup (camp.js), allongé sur le banc ou dans la charrette
  }
  if (k === 'look') {
    const sh = K === 'stall' && useObj.stall ? useObj.stall(s, i, o) : null; if (sh && !sh.box) return sh; // quelqu'un y sert, ou rien n'y est (stall_hero.js)
    const b = boxOf(s, i, o, sh && sh.box); st(s).open = { id: o.id, x: b.x, y: b.y, idx: i, t: s.tick };
    s.events.push({ t: 'obj_look', idx: i, id: o.id, k: o.k, x: o.x, y: o.y, tick: s.tick });
    return Object.keys(b.inv).length ? { ok: true, text: '', box: b, clip: 'loot_chest' } : { ok: false, text: K === 'stall' ? 'L\'étal est vide.' : `${cap(le)} est vide.`, clip: 'loot_chest' };
  }
  if (k === 'take') return pocket(s, i, o);
  if (k === 'warm') { const cold = n.cold; warmUp(s, i); return { ok: true, text: cold > 20 ? 'La chaleur du brasero chasse le froid.' : 'Tu te réchauffes au brasero.', clip: 'sit_warm' }; }
  return { ok: true, text: '', win: k === 'forge' ? 'forge' : 'alchemy' }; // l'enclume, la table d'alchimie : la page de l'Atelier qui leur correspond
}
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// La lanterne quitte le monde pour le sac de i (fiche MOVE.GONE, sa case rendue) ; prise sans être à soi : un vol.
function pocket(s, i, o) {
  const n = getNpc(s, i, N), kp = keeperOf(s, o), X = shift.raw, I = X.index(s);
  if (!o.rec) o = shift(s, o, n.gridX, n.gridY, i);
  const r = o.rec, key = X.key(r[1], r[2]); if (I.at.get(key) === r) I.at.delete(key); X.free(s, r[1], r[2], r.pv); r.pv = -1;
  r[4] |= MOVE.GONE; r.length = 6; r[6] = i; r[3] = s.day;
  const e = s.ext[i] || (s.ext[i] = {}), inv = e.inv || (e.inv = {}); inv.lantern = (inv.lantern | 0) + 1; delete e.lo; // pleine d'huile
  s.events.push({ t: 'obj_take', idx: i, id: o.id, k: o.k, x: o.x, y: o.y, tick: s.tick });
  if (kp.kind !== 'self' && kp.who !== i && i === s.playerIdx) commit(s, 'theft', n.gridX, n.gridY, { value: barterTrade.valueOf('torch') * 6, town: placeAt(o.hx, o.hy) });
  return { ok: true, text: 'Tu décroches la lanterne : elle est dans ton sac.', clip: 'loot_chest' };
}

// Ce qu'on a pris dans une caisse, un tonneau, un étal (événement loot de loot.takeLoot) quitte le stock du bourg ; pas à soi : vol.
export function feedUse(s, evs) {
  const U = s.wt && s.wt.use, O = U && U.open; if (!O) return;
  for (const e of evs) {
    if (e.t !== 'loot' || e.idx !== O.idx || e.x !== O.x || e.y !== O.y) continue;
    const b = U.box[O.id]; if (!b) continue; let v = 0;
    if (b.who !== undefined && useObj.stall) useObj.stall.taken(s, b, e.got);
    for (const k in e.got) { const g = b.who === undefined && marketReport.item(k); if (g) townTake(s, b.tid, g, Math.min(e.got[k] * marketReport.units(k), stockOf(townOf(s, b.tid) || { g: [] }, g))); v += barterTrade.valueOf(k) * e.got[k]; }
    if (!b.own && v > 0 && e.idx === s.playerIdx) { const p = getNpc(s, e.idx, P); commit(s, 'theft', p.gridX, p.gridY, { value: v, town: b.tid }); }
  }
}

// À chaque pas (sim_core) : qui quitte sa case, se bat ou meurt se lève ; l'objet poussé ou pris fait lever ceux qui y sont. Chaque minute :
// assis, on souffle ; les habitants s'assoient sur les bancs, caisses et charrettes de leur place aux heures du repas et de la veillée.
// Chaque jour : une lanterne prise depuis USE.back jours est remplacée. Retourne le nombre d'êtres assis.
export function stepUse(s, clk) {
  const U = st(s);
  for (const [i, on] of U.on) {
    const n = getNpc(s, i, N), o = seatOf.thing(s, on[0]);
    if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.DEAD | FL.COMBAT | FL.FLEE) || n.gridX !== on[2] || n.gridY !== on[3] || !o || (o.rec && o.rec[4] & (MOVE.HELD | MOVE.GONE)) || cheb(n.gridX, n.gridY, o.x, o.y) > 1) standUp(s, i);
    else if (clk && n.fatigue > 0) setNpc(s, i, { fatigue: Math.max(0, n.fatigue - USE.rest) });
  }
  if (clk === 2 && s.w && s.w.mv) for (const r of [...s.w.mv]) if (r[4] & MOVE.GONE && s.day - r[3] >= USE.back) { const o = objById(s, r[0]); if (o) { r[4] &= ~MOVE.GONE; const X = shift.raw, I = X.index(s), k = X.key(o.x, o.y), a = I.at.get(k); shift(s, o, o.hx, o.hy, -1, 1); if (a && a !== r) I.at.set(k, a); } } // la case du sac garde l'objet posé depuis
  if (clk && !s.combat && s.playerIdx >= 0) settle(s, U);
  return U.on.size;
}
const SIT = /^(eat|social)$/;
function settle(s, U) { // une fois par minute : un habitant arrivé à sa place de repas ou de veillée va au siège libre le plus proche, puis s'y assoit
  const p = getNpc(s, s.playerIdx, P);
  for (let i = 0; i < s.npcCount; i++) {
    const r = s.rt && s.rt[i], e = s.ext[i]; if (i === s.playerIdx || !r || !e || U.on.has(i) || r.in || !SIT.test(r.act) || e.follow || e.cart !== undefined) continue;
    const n = getNpc(s, i, N); if (cheb(n.gridX, n.gridY, p.gridX, p.gridY) > USE.near || n.bitFlags & (FL.BEAST | FL.ASLEEP | FL.COMBAT | FL.PRISON) || !(n.bitFlags & FL.CIVIL)) continue;
    const here = seatNear(s, i, n, 1); if (here) { useObj(s, i, here, 'sit'); continue; }
    if (n.gridX !== r.tx || n.gridY !== r.ty || r.sk === s.day * 1440 + s.minute) continue; // il marche encore vers sa place
    const far = seatNear(s, i, n, USE.look); if (!far) continue;
    let best = null, bd = 99; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = far.x + dx, y = far.y + dy, d = cheb(x, y, n.gridX, n.gridY); if (!s.blocked(x, y, i) && d < bd) { bd = d; best = [x, y]; } }
    if (best) { r.tx = best[0]; r.ty = best[1]; r.path = null; r.stuck = 0; r.sk = s.day * 1440 + s.minute; } // npc_routine l'y mène
  }
}
function seatNear(s, i, n, R) { // le siège libre le plus proche à R cases au plus (à côté : où il peut s'asseoir tout de suite)
  let best = null, bd = 99;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const o = objAt(s, n.gridX + dx, n.gridY + dy), d = Math.max(Math.abs(dx), Math.abs(dy)); if (!o || d >= bd) continue;
    const K = kindOf(o.k), ok = R === 1 ? usesOf(s, i, o).some((u) => u.k === 'sit') : K && DO[K].includes('sit') && usersOf(s, o.id).length < (CAP[K] || 1);
    if (ok) { bd = d; best = o; }
  }
  return best;
}
// npc_routine (stepNpcRoutines.seated) : l'habitant assis ne marche pas ; vrai s'il reste assis (le repas ou la veillée durent).
export function seatedStill(s, i, act) { if (!seatOf(s, i)) return false; if (SIT.test(act)) return true; standUp(s, i); return false; }

// À poser une fois (sim_core.installSim) : l'écoute des fouilles.
export function installUse(s) { if (s.taps && !s.taps.includes(feedUse)) s.taps.push(feedUse); return s; }
