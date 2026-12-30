// www/src/knack.js — L'aisance des gestes (pur, headless, 0 aléa) : chaque arme, chaque outil, et les mains nues, se manient selon un
// rang de pratique, du novice au génie : novice -> débutant -> manieur -> doué -> génie. Le rang ne se donne pas : il se gagne en
// frappant, parant, abattant, forgeant, pansant avec CET objet (events lus par feedKnack, branché par practice.installProgress), et il
// se plafonne par la discipline (disciplines.js) : on devient doué à l'épée en s'en servant, génie seulement si la Mêlée suit.
// Héros = PNJ : un habitant tient son rang de son métier, de son rang et de l'arme qu'il porte (rien à sauvegarder) ; le héros et
// les siens gardent leurs points dans ext.kn { famille: points }. Au combat (ici) : précision, écart des dégâts, critique, parade,
// bouclier, maladresse du novice (−1 PA). Chaque métier a ses effets propres (knack_jobs.js : bois, fonte, alambic, cuisine, pêche,
// pièges, dressage, cercles, marchandage, soins du guérisseur…).
// Ce qui le rend unique : le rang du jour (rankOf) n'est pas le rang appris (trainedOf) : le corps, l'ivresse, l'âge et la rouille
// l'abaissent (knack_body.js) ; la main prend un style selon l'usage (knack_style.js) ; génie exige une épreuve ou la leçon d'un génie
// (knack_trial.js) ; on apprend plus vite sous l'œil d'un génie ; les gestes voisins s'entraident ; un novice ne sait pas jauger un génie.
// Lu par le fil animations (gestes selon le rang) : rankOf(s, idx, key) -> 0..4 ; événements 'knack_up' {idx, f, r} et 'fumble' {idx, f}.
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX } from './data_gear.js';
import { getNpc, hash2D } from './state.js';
import { D, discLevel, DISC } from './disciplines.js';
import { knackBody, leftLearns } from './knack_body.js';
import { styleFeed, styleFx } from './knack_style.js';

const FL = MATH_CAPS.FLAGS, N = {}, K = {};
export const RANK_FR = Object.freeze(['novice', 'débutant', 'manieur', 'doué', 'génie']);
// need : points pour chaque rang ; cap : niveau de discipline exigé pour doué (3) et génie (4) ; trade : niveau qui fait le rang d'un
// habitant pour les objets de son métier (manieur, doué, génie). Puis l'effet de chaque rang, du novice au génie.
export const KN = Object.freeze({
  need: [0, 20, 80, 250, 700], cap: [0, 0, 0, 15, 45], trade: [12, 35, 70], max: 9999,
  acc: [-12, -5, 0, 4, 8], lo: [0.7, 0.85, 1, 1.08, 1.18], hi: [0.95, 1, 1, 1.03, 1.08], crit: [0, 0, 0, 0.03, 0.06],
  parry: [0, 0, 0, 0.04, 0.08], block: [-10, -5, 0, 5, 10], fumble: [30, 10, 0, 0, 0],
  pts: { hit: 2, miss: 1, kill: 3, parry: 2, block: 2, guard: 1, shove: 2, throw: 2, care: 3, tool: 3, craft: 3, rite: 4, tame: 3, tamed: 10, trap: 4, trade: 2 },
  mentor: 1.5, near: 6, sib: 0.5 // sous l'œil d'un génie : ×1,5 (à 6 cases) ; la moitié des points (arrondie en dessous) va aux gestes voisins, jusqu'à manieur
});
// Familles d'objets : [nom, discipline qui plafonne, « à … » pour les phrases].
export const FAM = Object.freeze({
  fists: ['Mains nues', D.MELEE, 'à mains nues'], dagger: ['Dague', D.MELEE, 'à la dague'], sword: ['Épée', D.MELEE, 'à l\'épée'],
  axe: ['Hache de guerre', D.MELEE, 'à la hache'], mace: ['Masse', D.MELEE, 'à la masse'], spear: ['Lance', D.MELEE, 'à la lance'],
  greatsword: ['Espadon', D.MELEE, 'à l\'espadon'], shield: ['Bouclier', D.MELEE, 'au bouclier'], bow: ['Arc', D.TIR, 'à l\'arc'],
  crossbow: ['Arbalète', D.TIR, 'à l\'arbalète'], sling: ['Fronde', D.TIR, 'à la fronde'], throw: ['Lancer', D.TIR, 'au lancer'],
  hatchet: ['Hache de bûcheron', D.TERRE, 'à la cognée'], sickle: ['Serpe', D.TERRE, 'à la serpe'], rod: ['Canne à pêche', D.TERRE, 'à la pêche'],
  pot: ['Cuisine', D.TERRE, 'aux fourneaux'], hammer: ['Marteau de forge', D.FORGE, 'au marteau'], pickaxe: ['Pioche', D.FORGE, 'à la pioche'],
  smelt: ['Fonte', D.FORGE, 'à la fonte'], bandage: ['Bandages', D.REMEDES, 'aux pansements'], mortar: ['Alambic', D.REMEDES, 'à l\'alambic'],
  knife: ['Couteau', D.TRAQUE, 'au couteau'], trap: ['Pièges', D.TRAQUE, 'aux pièges'], tame: ['Dressage', D.TRAQUE, 'au dressage'],
  rite: ['Tracé des cercles', D.CERCLE, 'aux cercles'], haggle: ['Marchandage', -1, 'en affaires'], needle: ['Couture', -1, 'à l\'aiguille'] // marchandage : aucune discipline ne le plafonne
});
const FKEYS = Object.keys(FAM); // rang de chaque famille dans ext.knf (épreuves de génie, un bit chacune)
const SIB = Object.freeze({ sword: ['greatsword', 'dagger'], greatsword: ['sword'], dagger: ['knife', 'sword'], knife: ['dagger'], axe: ['hatchet'], hatchet: ['axe'],
  mace: ['hammer'], hammer: ['mace', 'pickaxe'], pickaxe: ['hammer'], bow: ['crossbow'], crossbow: ['bow'], sling: ['throw'], throw: ['sling'], bandage: ['mortar'],
  mortar: ['bandage'], trap: ['tame'], tame: ['trap'] }); // gestes voisins : l'épéiste n'est pas novice à l'espadon
// Objets du métier, par classe (guerrier, rôdeur, mage, prêtre, forgeron, paysan, chasseur, roublard) : même ordre que npc_look.
const CLASS_FAM = ['sword spear shield', 'bow dagger trap', 'rite', 'bandage mace mortar', 'hammer pickaxe smelt', 'sickle hatchet pot rod', 'bow knife trap tame', 'dagger fists haggle'];
const flags = (s, i) => s.dv.getUint32(i * 64 + 32, true);
const weaponOf = (s, i) => { const e = s.ext[i]; return (e && e.gear && e.gear.weapon) || 'fists'; };
const offOf = (s, i) => { const e = s.ext[i]; return (e && e.gear && e.gear.off) || ''; };
const byPts = (p) => { let r = 0; while (r < 4 && p >= KN.need[r + 1]) r++; return r; };

// Les armes d'arms.js (PR 109) se manient comme leur cousine : la main qui sait l'une sait l'autre (FAM ne bouge pas : bits de ext.knf).
const NEAR = { seax: 'knife', shortsword: 'sword', falchion: 'sword', sabre: 'sword', rapier: 'sword', longsword: 'greatsword', greataxe: 'axe', francisca: 'throw', javelin: 'throw', club: 'mace', morningstar: 'mace', flail: 'mace', warhammer: 'mace', maul: 'mace', warpick: 'mace', staff: 'spear', pike: 'spear', halberd: 'spear', bill: 'spear', pitchfork: 'spear', trident: 'spear', scythe: 'sickle', longbow: 'bow', knuckles: 'fists' };
// Famille d'un objet (clé d'arme, d'outil, d'objet lancé) ; '' si l'objet ne se manie pas.
export function famOf(key) {
  if (!key) return 'fists';
  if (FAM[key]) return key;
  const w = WEAPON_MATRIX[key]; if (w) return FAM[w.base] ? w.base : NEAR[w.base] || '';
  if (/^shield/.test(key)) return 'shield';
  if (/^(bandage|tourniquet)$/.test(key)) return 'bandage';
  if (/^(stone|torch|oil)$/.test(key)) return 'throw';
  const m = /^(hatchet|pickaxe|sickle|scythe|rod|knife|hammer)/.exec(key);
  return m ? (m[1] === 'scythe' ? 'sickle' : m[1]) : ''; // la faux se manie comme la serpe
}

// Rang tiré du métier, du rang et de ce qu'il porte (habitant sans mémoire, ou point de départ du héros).
function base(s, i, f) {
  const n = getNpc(s, i, N), e = s.ext[i] || {};
  if (((n.ageLife ?? 3) & 7) < 3) return f === 'fists' ? 1 : 0; // un enfant se bat comme un enfant
  const L = levelIn(s, i, f, n), T = KN.trade, r = L >= T[2] ? 4 : L >= T[1] ? 3 : L >= T[0] ? 2 : 1;
  const mine = (i !== s.playerIdx && (famOf(weaponOf(s, i)) === f || (f === 'shield' && /^shield/.test(offOf(s, i))))) || // l'arme d'un habitant vient de son métier ; celle du héros, de sa main
    CLASS_FAM[((e.cls ?? n.primaryDisc) | 0) % 8].split(' ').includes(f);
  const k = e.kin, heir = !mine && k >= 0 && k < s.npcCount && k !== i && CLASS_FAM[(((s.ext[k] || {}).cls ?? getNpc(s, k, K).primaryDisc) | 0) % 8].split(' ').includes(f);
  return mine ? r : Math.max(f === 'fists' ? 1 : 0, r - (heir ? 1 : 2)); // hors de son métier : deux rangs plus bas ; un seul si c'est celui d'un parent
}

// Plus haut rang que la discipline permet aujourd'hui (la pratique seule mène jusqu'à manieur).
function capOf(s, i, f) { if (FAM[f][1] < 0) return 4; const L = discLevel(s, i, FAM[f][1]); return L >= KN.cap[4] ? 4 : L >= KN.cap[3] ? 3 : 2; }
// Niveau qui fait le rang d'un habitant : sa discipline ; pour le marchandage, son rang de vie (7 par rang, comme les disciplines).
function levelIn(s, i, f, n) { return FAM[f][1] < 0 ? Math.min(100, 7 * (n.level | 0)) : discLevel(s, i, FAM[f][1]); }

const grows = (s, i) => { const e = s.ext[i], f = flags(s, i); return !!(f & FL.ALIVE) && !(f & FL.BEAST) && (i === s.playerIdx || !!(e && (e.follow || e.dx || e.kn))); };

// Épreuve du génie passée pour f (exploit ou leçon d'un génie : knack_trial.js) ; sans elle, les points s'arrêtent à doué.
export const trialDone = (e, f) => !!(e && (e.knf >>> FKEYS.indexOf(f)) & 1);
export function trialMark(s, i, f, how) { // how : 'feat' (exploit) ou 'lesson' (leçon d'un génie) ; seuls ceux qui gardent des points
  const e = s.ext[i]; if (!FAM[f] || !e || !e.kn || trialDone(e, f)) return false;
  e.knf = (e.knf | 0) | (1 << FKEYS.indexOf(f)); s.events.push({ t: 'knack_trial', idx: i, f, how, tick: s.tick }); announce(s, i, f); return true;
}
// Rang appris 0..4 (métier, points, discipline, épreuve), sans le corps du jour. Bête ou objet inconnu : 2.
export function trainedOf(s, i, key) {
  if (!(i >= 0 && i < s.npcCount)) return 2;
  const f = famOf(key === undefined ? weaponOf(s, i) : key);
  if (!FAM[f] || flags(s, i) & FL.BEAST) return 2;
  const b = base(s, i, f), e = s.ext[i], p = e && e.kn ? e.kn[f] : undefined;
  return Math.min(4, (p === undefined ? b : Math.max(b, Math.min(byPts(p), capOf(s, i, f), trialDone(e, f) ? 4 : 3))) + (trainedOf.gift ? trainedOf.gift(s, i, f) : 0)); // un prodige apprend un rang plus haut (prodigy.js)
}
// Rang du jour 0..4 de i avec l'objet key (clé ou famille ; sans clé : l'arme tenue) : le rang appris moins ce que le corps retire.
export function rankOf(s, i, key) {
  const f = famOf(key === undefined && i >= 0 && i < s.npcCount ? weaponOf(s, i) : key), tr = trainedOf(s, i, f);
  return !FAM[f] || !(i >= 0 && i < s.npcCount) || flags(s, i) & FL.BEAST ? tr : Math.max(0, tr - knackBody(s, i, f, tr));
}

// Effet du rang pour l'objet key : KN[what][rang] (acc, crit, lo, hi, parry, block, fumble), plus le style de la main dès doué.
export function knackFx(s, i, key, what) {
  const f = famOf(key === undefined && i >= 0 && i < s.npcCount ? weaponOf(s, i) : key), e = s.ext[i];
  return KN[what][rankOf(s, i, f)] + (e && e.kst ? styleFx(e, f, what, trainedOf(s, i, f)) : 0);
}

// Un génie de f à portée de vue de i (habitant ou héros), cherché une fois par heure (s.knm, jamais sauvegardé) : son indice ou −1.
export function mentorOf(s, i, f) {
  const M = s.knm || (s.knm = {}), id = i + ':' + f, h = s.day * 24 + ((s.minute / 60) | 0), c = M[id];
  if (c && c[0] === h) return c[1];
  const me = getNpc(s, i, {}), x = me.gridX, y = me.gridY; let m = -1;
  for (let j = 0; j < s.npcCount && m < 0; j++) {
    if (j === i || !(flags(s, j) & FL.ALIVE) || flags(s, j) & (FL.BEAST | FL.HOSTILE)) continue;
    const n = getNpc(s, j, N); if (Math.abs(n.gridX - x) > KN.near || Math.abs(n.gridY - y) > KN.near) continue;
    if (rankOf(s, j, f) >= 4) m = j;
  }
  M[id] = [h, m]; return m;
}

// Un geste accompli par i avec key : amt points (top = plafond de points, ex. mannequin). Retourne le rang après le geste.
export function knackUse(s, i, key, amt, top = KN.max) {
  const f = famOf(key); if (!FAM[f] || !(amt > 0) || !(i >= 0 && i < s.npcCount) || !grows(s, i)) return -1;
  const e = s.ext[i], k = (typeof e.kn === 'object' && e.kn) || (e.kn = {}), M = s.knr || (s.knr = {}), id = i + ':' + f; // s.knr : dernier rang annoncé (jamais sauvegardé)
  if (M[id] === undefined) M[id] = trainedOf(s, i, f);
  if (k[f] === undefined) k[f] = KN.need[base(s, i, f)];
  if (mentorOf(s, i, f) >= 0) amt *= KN.mentor; // sous l'œil d'un génie, la main apprend plus vite
  if (k[f] < top) k[f] = Math.min(top, KN.max, k[f] + Math.round(amt));
  (e.knd || (e.knd = {}))[f] = s.day; if (leftLearns(s, i)) e.kgl = Math.min(KN.max, (e.kgl | 0) + Math.round(amt)); // rouille effacée ; main gauche
  for (const g of SIB[f] || []) { if (k[g] === undefined) k[g] = KN.need[base(s, i, g)]; if (k[g] < KN.need[2]) k[g] = Math.min(KN.need[2], k[g] + Math.floor(amt * KN.sib)); }
  return announce(s, i, f);
}
// Annonce le passage d'un rang appris (knack_up), une seule fois par rang.
export function announce(s, i, f) {
  const M = s.knr || (s.knr = {}), id = i + ':' + f, r = trainedOf(s, i, f);
  if (M[id] !== undefined && r > M[id]) s.events.push({ t: 'knack_up', idx: i, f, r, tick: s.tick });
  M[id] = r; return r;
}
const sty = (s, i, key, a, n) => { if (i >= 0 && i < s.npcCount && grows(s, i)) styleFeed(s.ext[i], famOf(key), a, n); }; // assaut, garde, achève, ruse

// Maladresse : le novice (30 %) ou le débutant (10 %) qui rate son coup, à son tour, perd l'équilibre : 1 PA de moins.
function fumble(s, a) {
  const cb = s.combat, k = cb && cb.br ? cb.slots.indexOf(a) : cb ? cb.turn : -1; if (!cb || cb.over || k < 0 || cb.slots[k] !== a) return; // Le Souffle (sf_core.js) : tous jouent ensemble
  const r = rankOf(s, a), ch = KN.fumble[r]; if (!ch || ((hash2D(a, s.tick, s.seed ^ 0xF0B1) >>> 0) % 100) >= ch) return;
  if (cb.ap[k] > 0) cb.ap[k]--;
  s.events.push({ t: 'fumble', idx: a, f: famOf(weaponOf(s, a)), r, tick: s.tick });
}

const dummy = (s, t) => t >= 0 && t < s.npcCount && !!(flags(s, t) & FL.DUMMY);
// Écoute des événements de la simulation (s.taps, comme practice.feedPractice).
export function feedKnack(s, ev) {
  const P = KN.pts, M = s.knr || (s.knr = {}), wk = (e) => (e.limb ? (e.limb === 'bash' ? 'shield' : 'fists') : weaponOf(s, e.a)); // pied, coude… : la main nue (combo.js)
  for (const e of ev) {
    const t = e.t;
    if (t === 'hit' && !e.env && e.a >= 0) { knackUse(s, e.a, wk(e), P.hit, dummy(s, e.d) ? KN.need[3] - 1 : KN.max); sty(s, e.a, wk(e), e.crit || e.part > 0 ? 3 : 0, 1); } // on ne devient pas doué contre un mannequin
    else if (t === 'miss' && e.a >= 0) { knackUse(s, e.a, wk(e), P.miss, dummy(s, e.d) ? KN.need[3] - 1 : KN.max); fumble(s, e.a); }
    else if ((t === 'death' || t === 'down') && e.by >= 0 && !dummy(s, e.idx)) { knackUse(s, e.by, weaponOf(s, e.by), P.kill); sty(s, e.by, weaponOf(s, e.by), 2, 2); }
    else if (t === 'react' && e.k === 'parry') { knackUse(s, e.a, weaponOf(s, e.a), P.parry); sty(s, e.a, weaponOf(s, e.a), 1, 2); }
    else if (t === 'block' && e.by === 'shield') { knackUse(s, e.d, offOf(s, e.d) || 'shield', P.block); sty(s, e.d, 'shield', 1, 2); }
    else if (t === 'guard') { const g = /^shield/.test(offOf(s, e.idx)) ? offOf(s, e.idx) : weaponOf(s, e.idx); knackUse(s, e.idx, g, P.guard); sty(s, e.idx, g, 1, 1); }
    else if (t === 'shove') { knackUse(s, e.a, 'fists', e.ok ? P.shove : P.miss); sty(s, e.a, 'fists', 3, 1); }
    else if (t === 'throw' || t === 'lob') { knackUse(s, e.a, 'throw', P.throw); sty(s, e.a, 'throw', 3, 1); }
    else if (t === 'care' || (t === 'use' && /^(bandage|tourniquet)$/.test(e.key))) { // un pansement compte une fois, même raconté deux fois
      const a = t === 'care' ? e.a : e.idx, id = a + '@' + s.tick; if (a == null || M.care === id) continue; M.care = id; knackUse(s, a, 'bandage', P.care);
    } else if (t === 'crafted') { const c = e.cat || '', n = P.craft * Math.min(5, Math.max(1, e.n | 0)), f = /^ingot_/.test(e.out || '') ? 'smelt' : /^cl_/.test(e.out || '') ? 'needle' : /^(weapon|armor|material|tool)$/.test(c) ? 'hammer' : c === 'potion' ? 'mortar' : c === 'food' ? 'pot' : ''; if (f) knackUse(s, e.idx, f, n); }
    else if (t === 'ritual') knackUse(s, e.idx, 'rite', e.ok ? P.rite : P.rite >> 1);
    else if (t === 'trap' && e.by >= 0 && e.by !== e.idx) knackUse(s, e.by, 'trap', P.trap); // le piège a pris : la main du trappeur
    else if (t === 'tamed' && s.playerIdx >= 0) knackUse(s, e.by >= 0 ? e.by : s.playerIdx, 'tame', P.tamed);
  }
}

// Ce que le rang change au coup (combat.previewAction, via mastery.duelMods) : écart des dégâts et note lisible.
export function knackDuel(s, a, t, res) {
  if (flags(s, a) & FL.BEAST) return res;
  const r = rankOf(s, a), f = famOf(weaponOf(s, a)), e = s.ext[a], hi = KN.hi[r] + (e && e.kst ? styleFx(e, f, 'hi', trainedOf(s, a, f)) : 0);
  res.min = Math.max(1, Math.floor(res.min * KN.lo[r])); res.max = Math.max(res.min, Math.round(res.max * hi));
  if (res.notes && FAM[f] && r !== 2) res.notes.push(`${FAM[f][0]} : ${RANK_FR[r]}`); // manieur = sans effet, sans note
  if (a === s.playerIdx && t >= 0 && t < s.npcCount && !(flags(s, t) & FL.BEAST)) { const rt = knackRead(s, a, t), g = famOf(weaponOf(s, t)); // res.read : ligne à part (ui_combat)
    res.read = rt < 0 ? 'En face : impossible à jauger' : `En face : ${RANK_FR[rt]} ${FAM[g] ? FAM[g][2] : ''}`.trim(); }
  return res;
}

// Ce que viewer lit de la main de target : son rang du jour, ou −1 si viewer est trop novice pour le jauger (deux rangs d'écart).
export function knackRead(s, viewer, target) {
  const rt = rankOf(s, target), rv = Math.max(rankOf(s, viewer), rankOf(s, viewer, weaponOf(s, target)));
  return rv >= rt - 1 ? rt : -1;
}

// Points et rangs pour l'interface : { f, fr, r, rank, pts, next, need, cap, capL, disc }.
export function knackRow(s, i, f) {
  const tr = trainedOf(s, i, f), why = [], r = Math.max(0, tr - knackBody(s, i, f, tr, why)), k = s.ext[i] && s.ext[i].kn, pts = k && k[f] !== undefined ? k[f] : KN.need[tr], cap = capOf(s, i, f);
  return { f, fr: FAM[f][0], at: FAM[f][2], r, tr, why, rank: RANK_FR[r], pts, need: KN.need[Math.min(4, tr + 1)], next: tr < 4 ? RANK_FR[tr + 1] : '',
    cap, capL: tr >= cap && tr < 4 ? KN.cap[tr + 1] : 0, disc: FAM[f][1] < 0 ? '' : DISC[FAM[f][1]].fr, trial: tr === 3 && !trialDone(s.ext[i], f) };
}
// Les familles d'une discipline (ou toutes si d < 0), les plus pratiquées d'abord.
export function knackRows(s, i, d = null) { // d : discipline ; −1 : métiers sans discipline (marchandage) ; null : tout
  const out = []; for (const f in FAM) if (d === null || FAM[f][1] === d) out.push(knackRow(s, i, f));
  return out.sort((a, b) => b.tr - a.tr || b.pts - a.pts);
}

// Une ligne pour la fiche d'un objet (Sac) : '' si l'objet ne se manie pas.
export function knackLine(s, i, key) {
  const f = famOf(key); if (!FAM[f] || !s.ext || i < 0) return '';
  const w = knackRow(s, i, f);
  return `Aisance : ${RANK_FR[w.tr]}` + (w.r < w.tr ? ` (${w.rank} aujourd'hui)` : '') + (w.tr >= 4 ? ' (sommet)' : ` · ${Math.min(w.pts, w.need)} / ${w.need} vers ${w.next}` + (w.capL ? `, ${w.disc} ${w.capL} exigée` : ''));
}

// Ce qu'un habitant dit de sa main (« Qui es-tu ? ») : son meilleur objet, s'il en tire quelque fierté. Sans accord de genre.
export function knackSay(s, i) {
  let best = null; const e = s.ext[i] || {}, mine = [famOf(weaponOf(s, i)), ...CLASS_FAM[((e.cls ?? getNpc(s, i, N).primaryDisc) | 0) % 8].split(' ')]; // à rang égal, l'objet de son métier
  for (const f of mine.concat(Object.keys(FAM))) { const r = FAM[f] ? rankOf(s, i, f) : 0; if (r >= 2 && (!best || r > best[1])) best = [f, r]; }
  if (!best) return '';
  const at = FAM[best[0]][2];
  return best[1] >= 4 ? ` ${at[0].toUpperCase() + at.slice(1)}, on dit que j'ai du génie.` : best[1] === 3 ? ` ${at[0].toUpperCase() + at.slice(1)}, peu me tiennent tête.` : ` Je me débrouille ${at}.`;
}
