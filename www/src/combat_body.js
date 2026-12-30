// www/src/combat_body.js — Le corps en combat (pur, 0 DOM/Three) : ce que chaque blessure change, pour le héros comme pour les 600 autres.
// Arme effective (les bêtes mordent avec leurs vrais crocs, un manchot ne tient plus d'arme à deux mains), os brisés (masse, poings,
// coups lourds) et membres tranchés (lames), désarmement quand la main tombe, chute puis boiterie quand la jambe cède, tête tranchée =
// choc de terreur chez les siens, entaille qui saigne à chaque tour jusqu'au garrot, combattant « à terre » que ses alliés ont trois
// tours pour relever, prothèses posées membre par membre (pilon, crochet, articulée). État durable dans ext : bone / boneD / splint
// (fractures, jour de guérison, attelles) et pros (2 bits par membre). État du combat : s.combat.down[idx] = tours restants.
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX, BEAST_TRAITS } from './data_gear.js';
import { armOf as armInfo } from './arms.js'; import { cuts } from './arm_parts.js';
import { getNpc, setNpc } from './state.js';
import { foes } from './relations.js';
import { dropAt } from './ground.js'; import { faunaTraits } from './fauna.js'; import { LGD } from './lgd_data.js'; // crocs du renard, du lynx, de la goule

const C = MATH_CAPS, FL = C.FLAGS, N = {}, D = {}, O = {}, B0 = {};
export const BODY = Object.freeze({ cut: 0.24, bone: 0.15, blunt: 0.1, daze: 0.16, dazeAp: 3, fallAp: 3, bleed: 0.05, boneDays: 6, splintDays: 3,
  terror: 8, awe: 2, down: 3, up: 0.15, stand: 0.1, overkill: 0.35, reviveAp: 2, weak: 10, art: 5, broken: 20, near: 11 });
export const PROS = Object.freeze({ peg: 1, hook: 2, articulated: 3 }); export const LIMB_FR = ['bras gauche', 'bras droit', 'jambe gauche', 'jambe droite'];
const AI = (b) => armInfo(b) || {}, NAT = {}, CUT = { test: cuts }, BLUNT = { test: (b) => AI(b).cut === 'blunt' || b === 'bite' || b === 'hook' }, TWO = { test: (b) => !!AI(b).two }; // taille, choc, deux mains : arms.js
const HOOK = Object.freeze({ base: 'hook', mat: 'iron', dmg: 12, acc: 5, ap: 2, range: 1, pen: 0.05, sever: 0, grams: 0, ammo: null });
const xt = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const bag = (s, i) => { const e = xt(s, i); return e.inv || (e.inv = {}); }, isChild = (s, i) => (s.dv.getUint8(i * 64 + 63) & 7) < 2;
const slotOf = (cb, idx) => { for (let i = 0; i < cb.n; i++) if (cb.slots[i] === idx) return i; return -1; }, fits = (code, i) => (code === 3 || (code === 1 && i >= 2) || (code === 2 && i < 2) ? code : 0);
// Prothèse du membre i (0 aucune, 1 pilon, 2 crochet, 3 articulée) : ext.pros, sinon le code unique des anciennes sauvegardes.
export const prosOf = (e, f, i) => (!((f >> i) & 1) ? 0 : e && e.pros != null ? (e.pros >> (i * 2)) & 3 : fits((f >> 6) & 3, i));

function natural(n, e) { // crocs, défenses, griffes : la table BEAST_TRAITS (jamais lue avant : un ours frappait comme un poing nu)
  const v = n.beastVar % 5, st = Math.min(2, n.stage | 0), T = faunaTraits(e), L = e && e.lgd ? LGD.dmg : 1, k = (T ? e.kind : v) + ':' + st + (L > 1 ? ':l' : '');
  return NAT[k] || (NAT[k] = Object.freeze({ base: 'bite', mat: 'flesh', dmg: (T || Object.values(BEAST_TRAITS)[v]).dmg[st] * L | 0, acc: 5, ap: 4, range: 1, pen: 0, sever: 0, grams: 0, ammo: null, nat: true }));
}

// Ce que le corps permet : { acc: malus de précision, step: PA en plus par pas (0-2), two: arme à deux mains, shield, hook }.
export function bodyOf(s, idx, n = getNpc(s, idx, N), out = {}) {
  const f = n.injuryFlags | 0, e = s.ext[idx], bone = e ? e.bone | 0 : 0, sp = e ? e.splint | 0 : 0, beast = !!(n.bitFlags & FL.BEAST);
  let acc = 0, step = 0, two = true, shield = true, hook = false;
  if (f & 15 || bone) for (let i = 0; i < 4; i++) {
    const lost = (f >> i) & 1, pr = lost ? prosOf(e, f, i) : 0, brk = !lost && (bone >> i) & 1, spl = (sp >> i) & 1;
    if (i >= 2 || beast) { step += lost ? (pr === 3 ? 0 : pr === 1 ? 1 : 2) : brk ? (spl ? 1 : 2) : 0; continue; }
    if ((lost && pr !== 3) || brk) two = false;
    if (pr === 2) hook = true;
    if (i === 0 && ((lost && !pr) || brk)) shield = false; // le bouclier se sangle sur un crochet, pas sur un moignon ni un bras cassé
    if (i === 1) acc += lost ? (pr === 3 ? BODY.art : BODY.weak) : brk ? (spl ? BODY.weak : BODY.broken) : 0; // main faible, bras cassé
  }
  out.acc = acc; out.step = Math.min(2, step); out.two = two; out.shield = shield; out.hook = hook;
  return out;
}

// Arme réellement utilisée : crocs de la bête, arme tenue, sinon crochet ou poings quand le corps ne permet plus de la tenir.
export function armOf(s, idx, n = getNpc(s, idx, N)) { const U = armOf.use; if (U && U.i === idx) return U.w; // coup de pied, genou, coude, pommeau, bouclier (combo.withLimb)
  if (n.bitFlags & FL.BEAST) return natural(n, s.ext[idx]);
  const e = s.ext[idx], w = WEAPON_MATRIX[e && e.gear && e.gear.weapon] || WEAPON_MATRIX.fists;
  if (!(n.injuryFlags & 3) && !(e && e.bone & 3)) return w;
  const b = bodyOf(s, idx, n, B0);
  return w.base !== 'fists' && (b.two || !TWO.test(w.base)) ? w : b.hook ? HOOK : WEAPON_MATRIX.fists;
}
// PA en plus par pas (boiterie) : 0 valide ou prothèse articulée, 1 pilon ou jambe éclissée, 2 jambe perdue ou cassée.
export function limp(s, idx) { const n = getNpc(s, idx, N), e = s.ext[idx]; return n.injuryFlags & 15 || (e && e.bone) ? bodyOf(s, idx, n, B0).step : 0; }

export function stun(s, t, ap) { // à terre, sonné, sidéré : PA perdus au début de son tour (même état que le déséquilibre de combat_env)
  const cb = s.combat, k = cb ? slotOf(cb, t) : -1; if (k < 0) return;
  const E = cb.env || (cb.env = { guard: new Uint8Array(C.BUBBLE_SLOTS), stun: new Uint8Array(C.BUBBLE_SLOTS) });
  E.guard[k] = 0; E.stun[k] = Math.max(E.stun[k], ap);
}

function disarm(s, t, limb) { // la main tombe : l'arme (ou le bouclier) avec elle ; celle d'un PNJ reste au sol, à ramasser
  const e = xt(s, t), g = e.gear || (e.gear = { weapon: 'fists', armor: null }), n = getNpc(s, t, O), w = WEAPON_MATRIX[g.weapon], out = [];
  if (w && g.weapon !== 'fists' && (limb === 1 || TWO.test(w.base))) { out.push(g.weapon); g.weapon = 'fists'; }
  if (limb === 0 && g.off) { out.push(g.off); g.off = null; }
  for (const key of out) {
    s.events.push({ t: 'disarm', idx: t, key, tick: s.tick });
    if ((e.inv && e.inv[key] > 0) || s.items.some((it) => it.owner === t && it.key === key)) continue; // le sien : il retourne au sac
    dropAt(s, n.gridX, n.gridY, { [key]: 1 }); // l'arme gît là où elle est tombée (ground.js)
  }
}

// Tranche le membre (0 bras G, 1 bras D, 2 jambe G, 3 jambe D). Jamais les deux bras d'un survivant. Retourne le bit, ou 0.
export function severLimb(s, t, limb, lethal = false) {
  const d = getNpc(s, t, D), f = d.injuryFlags | 0, bit = 1 << limb;
  if (limb < 0 || limb > 3 || f & bit || isChild(s, t)) return 0;
  if (!lethal && limb < 2 && f & 3) return 0; // SurvivableMutilationCap
  const e = s.ext[t]; if (e && e.bone) { e.bone &= ~bit; e.splint &= ~bit; }
  if (e && e.pros != null) e.pros &= ~(3 << (limb * 2));
  setNpc(s, t, { injuryFlags: f | bit | 32 });
  s.events.push({ t: 'sever', idx: t, limb, tick: s.tick });
  if (lethal) return bit;
  if (limb >= 2 || d.bitFlags & FL.BEAST) { stun(s, t, BODY.fallAp); s.events.push({ t: 'fall', idx: t, tick: s.tick }); } else disarm(s, t, limb);
  return bit;
}

function fracture(s, t, limb, beast) {
  const e = xt(s, t), bit = 1 << limb; e.bone = (e.bone | 0) | bit; e.boneD = s.day + BODY.boneDays; e.splint = (e.splint | 0) & ~bit;
  s.events.push({ t: 'fracture', idx: t, limb, tick: s.tick });
  if (limb >= 2 || beast) { stun(s, t, BODY.fallAp); s.events.push({ t: 'fall', idx: t, tick: s.tick }); }
  return 64 << limb;
}

// La tête tombe : ceux de son camp qui le voient (8 cases) lâchent pied s'ils sont moins aguerris que le tueur ou déjà amochés, les
// autres restent sidérés un instant. Chefs, fauves adultes et monstres ne bronchent pas ; le héros et ses recrues ne fuient jamais seuls.
export function terror(s, by, of) {
  const cb = s.combat; if (!cb) return 0;
  const v = getNpc(s, of, D), vx = v.gridX, vy = v.gridY, kl = getNpc(s, by, O).level; let n = 0;
  for (let k = 0; k < cb.n; k++) {
    const i = cb.slots[k]; if (i === by || i === of || !foes(s, by, i) || foes(s, of, i)) continue; // les siens seulement
    const m = getNpc(s, i, N), e = xt(s, i), beast = m.bitFlags & FL.BEAST;
    if (!(m.bitFlags & FL.ALIVE) || Math.max(Math.abs(m.gridX - vx), Math.abs(m.gridY - vy)) > BODY.terror || e.boss || (beast && ((m.stage | 0) >= 2 || (m.beastVar & 3) === 2))) continue;
    n++;
    if (i !== s.playerIdx && !e.follow && !e.tamed && (m.faction >= 2 || beast) && (m.level < kl || m.hp < m.maxHp * 0.5)) {
      setNpc(s, i, { bitFlags: m.bitFlags | FL.FLEE }); e.calm = s.tick + 1800; s.events.push({ t: 'rout', idx: i, tick: s.tick });
    } else stun(s, i, BODY.awe);
  }
  s.events.push({ t: 'terror', by, of, n, tick: s.tick });
  return n;
}

// Suites d'un coup au but de a sur t (dégâts déjà retirés) : tête, torse, membre. Appelé par combat.execAction avant la mise à mort.
export function wound(s, a, t, part, dmg, crit, lethal) {
  if (!(dmg > 0) || isChild(s, t)) return 0;
  const d = getNpc(s, t, D), w = armOf(s, a), k = dmg / Math.max(1, d.maxHp), cut = CUT.test(w.base, w, a, t, s.tick), f = d.injuryFlags | 0, beast = !!(d.bitFlags & FL.BEAST);
  if (part === 1) {
    if (lethal && cut && dmg >= 30 && !beast) { setNpc(s, t, { injuryFlags: f | 16 }); s.events.push({ t: 'behead', idx: t, by: a, tick: s.tick }); terror(s, a, t); return 16; }
    if (!lethal && k >= BODY.daze) { stun(s, t, BODY.dazeAp); s.events.push({ t: 'daze', idx: t, tick: s.tick }); }
    return 0;
  }
  if (part < 2) { if (!lethal && crit && (cut || w.nat) && !(f & 32)) { setNpc(s, t, { injuryFlags: f | 32 }); if (s.combat) (s.combat.downBy || (s.combat.downBy = {}))[t] = a; s.events.push({ t: 'gash', idx: t, tick: s.tick }); return 32; } return 0; }
  const limb = part - 2, bit = 1 << limb; if (limb > 3 || f & bit) return 0;
  if (cut && k >= BODY.cut - w.sever * 0.5) return severLimb(s, t, limb, lethal);
  if (!lethal && !((s.ext[t] || B0).bone & bit) && k >= (BLUNT.test(w.base) ? BODY.blunt : BODY.bone)) return fracture(s, t, limb, beast);
  return 0;
}

// Dégâts qu'il faut à a pour trancher (cut), briser (bone), sonner (daze) ou décapiter (head) t à cet endroit ; 0 = impossible. Sert la roue anatomique.
export function woundNeed(s, a, t, part, out = {}) {
  const d = getNpc(s, t, D), w = armOf(s, a), hp = Math.max(1, d.maxHp), f = d.injuryFlags | 0, limb = part - 2, free = part >= 2 && !((f >> limb) & 1), cut = CUT.test(w.base, w);
  out.cut = free && cut && !(limb < 2 && f & 3) ? Math.ceil((BODY.cut - w.sever * 0.5) * hp) : 0;
  out.bone = free && !(((s.ext[t] || B0).bone >> limb) & 1) ? Math.ceil((BLUNT.test(w.base) ? BODY.blunt : BODY.bone) * hp) : 0;
  out.daze = part === 1 ? Math.ceil(BODY.daze * hp) : 0; out.head = part === 1 && cut && !(d.bitFlags & FL.BEAST) ? 30 : 0; out.gash = part === 0 && (cut || !!w.nat);
  return out;
}
export const isDown = (s, idx) => !!(s.combat && s.combat.down && s.combat.down[idx] > 0);
function mate(s, cb, t, firm) { // un allié encore debout ; firm (fin du combat) : resté sur place, pas en fuite
  const me = firm ? getNpc(s, t, N) : null;
  for (let k = 0; k < cb.n; k++) {
    const i = cb.slots[k]; if (i === t) continue; const n = getNpc(s, i, O);
    if (n.bitFlags & FL.ALIVE && !foes(s, t, i) && !(firm && (n.bitFlags & FL.FLEE || Math.max(Math.abs(n.gridX - me.gridX), Math.abs(n.gridY - me.gridY)) > BODY.near))) return true;
  }
  return false;
}

// t tombe à 0 PV : « à terre » (humain adulte, coup non démesuré, tête en place, un allié encore debout) ou mort. Retourne 1 ou 2.
export function fall(s, by, t, dmg = 0, final = false) {
  const n = getNpc(s, t, D), f = n.bitFlags, cb = s.combat, beast = f & FL.BEAST; if (fall.spare && fall.spare(s, by, t, dmg, final)) return 1; // évanoui, pas mort (sf_catch.js)
  const down = cb && !beast && !(n.injuryFlags & 16) && slotOf(cb, t) >= 0 && ((t === s.playerIdx && fall.hero && fall.hero(s, by, t, dmg)) || (!final && dmg < n.maxHp * BODY.overkill && mate(s, cb, t))); // fall.hero : le héros tombe sans mourir (sf_ground.js)
  setNpc(s, t, { hp: 0, bitFlags: (f & ~(FL.ALIVE | FL.COMBAT | FL.FLEE)) | FL.DEAD | (beast ? FL.CARCASS : 0), actionAnim: 4, stateTimer: 0 });
  if (down) { (cb.down || (cb.down = {}))[t] = BODY.down; (cb.downBy || (cb.downBy = {}))[t] = by; s.events.push({ t: 'down', idx: t, by, tick: s.tick }); return 1; }
  if (cb && cb.down) delete cb.down[t];
  s.events.push({ t: 'death', idx: t, by, tick: s.tick });
  return 2;
}

// Dégâts hors coup d'arme (brûlure, saignement, explosion) : jamais un enfant. by < 0 : personne ne frappe ; blame : à qui la mort revient. true si t tombe.
export function harm(s, by, t, dmg, why, blame = by) {
  const n = getNpc(s, t, D); if (!(n.bitFlags & FL.ALIVE) || isChild(s, t) || !(dmg > 0)) return false;
  const hp = Math.max(0, n.hp - dmg);
  s.events.push(by >= 0 ? { t: 'hit', a: by, d: t, dmg, crit: false, part: 0, env: why, tick: s.tick } : { t: 'pain', idx: t, dmg, why, tick: s.tick });
  if (hp) { setNpc(s, t, { hp, actionAnim: 3 }); return false; }
  fall(s, blame, t, dmg, why === 'bleed'); return true;
} harm.bone = fracture; fall.mate = mate; fall.rise = (s, t, k, by) => rise(s, t, k, by); // os brisé hors d'un coup d'arme (chute : climb.js)

function rise(s, t, k, by) { const n = getNpc(s, t, D), cb = s.combat, inFight = cb && slotOf(cb, t) >= 0;
  setNpc(s, t, { hp: Math.max(1, Math.round(n.maxHp * k)), bitFlags: ((n.bitFlags & ~(FL.DEAD | FL.FLEE)) | FL.ALIVE | (inFight ? FL.COMBAT : 0)) >>> 0, actionAnim: 0, injuryFlags: by >= 0 ? n.injuryFlags & ~32 : n.injuryFlags | 32 });
  s.events.push({ t: 'revive', idx: t, by, tick: s.tick });
}

export function revivePreview(s, idx, act, apLeft, res) { // relever un allié à terre (case voisine, 1 bandage), au format des gestes de combat_env
  const t = act.targetIdx, a = getNpc(s, idx, N), d = t >= 0 && t < s.npcCount ? getNpc(s, t, D) : null; res.ap = BODY.reviveAp;
  res.reason = !d || !isDown(s, t) || foes(s, idx, t) ? 'target' : Math.max(Math.abs(a.gridX - d.gridX), Math.abs(a.gridY - d.gridY)) > 1 ? 'range' : !((bag(s, idx).bandage | 0) + (bag(s, t).bandage | 0) > 0) ? 'supplies' : apLeft < res.ap ? 'ap' : '';
  res.ok = !res.reason; return res;
}
export function reviveExec(s, idx, act) { const inv = bag(s, idx).bandage > 0 ? bag(s, idx) : bag(s, act.targetIdx); inv.bandage--; delete s.combat.down[act.targetIdx]; rise(s, act.targetIdx, BODY.up, idx); // son bandage, sinon celui du blessé
  return { ok: true, kind: 'revive' };
}

// Début du tour d'un combattant (combat.endTurn) : l'hémorragie le vide, et à chaque nouveau tour de table ceux qui sont à terre
// perdent un tour de sursis. over = fin du combat : les tombés du camp resté maître du terrain se relèvent (en sang), les autres meurent.
export function bodyTurn(s, cb, over = false) {
  const dn = cb.down;
  if (dn && (over || cb.round !== cb.downR)) for (const k in dn) {
    const t = +k; if (over ? !mate(s, cb, t, true) : --dn[k] <= 0) { delete dn[k]; s.events.push({ t: 'death', idx: t, by: cb.downBy[t] ?? -1, late: true, tick: s.tick }); } // personne ne l'a relevé : le coup qui l'a couché l'a tué
    else if (over) { delete dn[k]; rise(s, t, BODY.stand, -1); }
  }
  cb.downR = cb.round; if (over) return 0;
  const i = cb.slots[cb.turn], n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || !(n.injuryFlags & 32)) return 0;
  const dmg = Math.max(2, Math.round(n.maxHp * BODY.bleed)); harm(s, -1, i, dmg, 'bleed', (cb.downBy && cb.downBy[i]) ?? -1); // qui a ouvert la plaie répond de la mort
  return dmg;
}

export function splint(s, idx) { // attelle de fortune (bandage) : marche et bras reprennent à moitié, guérison en 3 jours au lieu de 6
  const e = s.ext[idx]; if (!e || !e.bone || e.splint === e.bone) return false;
  e.splint = e.bone; e.boneD = Math.min(e.boneD | 0 || 1e9, s.day + BODY.splintDays); s.events.push({ t: 'splint', idx, tick: s.tick });
  return true;
}
export function healBodies(s) { // chaque matin (main.newDay) : les os ressoudés ; retourne le nombre de guéris
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.bone && s.day >= (e.boneD | 0)) { delete e.bone; delete e.boneD; delete e.splint; k++; s.events.push({ t: 'mended', idx: i, tick: s.tick }); } }
  return k;
}

// Poser une prothèse du sac de idx sur le premier membre perdu de patient qui lui convient (pilon : jambe, crochet : bras, articulée : tout).
export function fitProsthesis(s, idx, type, patient = idx) {
  const code = PROS[type], n = getNpc(s, patient, D), f = n.injuryFlags | 0, inv = bag(s, idx), pe = xt(s, patient);
  if (!code) return { ok: false, reason: 'type' };
  if (f & 32) return { ok: false, reason: 'bleeding' };
  const limb = (code === 1 ? [2, 3] : code === 2 ? [1, 0] : [1, 0, 2, 3]).find((i) => (f >> i) & 1 && prosOf(pe, f, i) < code);
  if (limb === undefined) return { ok: false, reason: 'no_limb' };
  if (!((inv[type] | 0) > 0)) return { ok: false, reason: 'missing' };
  if (pe.pros == null) { pe.pros = 0; for (let i = 0; i < 4; i++) pe.pros |= prosOf(null, f, i) << (i * 2); }
  inv[type]--; pe.pros = (pe.pros & ~(3 << (limb * 2))) | (code << (limb * 2));
  setNpc(s, patient, { injuryFlags: (f & 0x3f) | (Math.max(code, (f >> 6) & 3) << 6) });
  s.events.push({ t: 'prosthetic', idx: patient, type, limb, tick: s.tick });
  return { ok: true, limb, code, key: type };
}
