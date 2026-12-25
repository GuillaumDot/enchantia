// www/src/npc_story.js — L'histoire de chacun, déduite et jamais stockée (pur, 0 DOM/Three/aléa). L'île a un passé commun tiré de la
// graine (une guerre, le Grand Hiver, l'incendie d'un bourg, une disette, la fièvre des marais, l'effondrement de la mine, la chute de
// Vieux-Guet) : tous les anciens se souviennent des mêmes faits, aux mêmes dates, aux mêmes lieux. Chaque habitant y prend sa place selon
// son âge, son métier et son bourg : né ici ou venu d'ailleurs (et pourquoi), ce qu'il faisait avant (origine cohérente avec son
// métier), qui lui a appris, ce qu'il a vécu, ce qu'il veut. Même graine + même état = même histoire ; rien dans la sauvegarde
// (cache transitoire s._sty par numéro d'être). La part vivante (veuvage, enfants, blessures, humeur) se lit à l'appel dans npc_talk.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { ORIGINS, traitsOf } from './hero_traits.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { FIRST, personOf } from './npc_names.js';

const FL = MATH_CAPS.FLAGS, N = {};
const TOWNS = SETTLEMENTS.filter((t) => t.r > 0);
// « de Brumeval », « des Cendres », « du Repaire… », « de la Mine… » ; « à », « aux », « au », « à la » de même.
const ART = [[/^Les /, 'des ', 'aux ', 4], [/^Le /, 'du ', 'au ', 3], [/^(Carrefour|Fort|Repaire|Camp|Relais|Cercle|Pavillon|Champ)\b/, 'du ', 'au ', 0],
  [/^(Autel|Ermitage)\b/, 'de l\'', 'à l\'', 0], [/^(Mine|Tour)\b/, 'de la ', 'à la ', 0], [/^(Cabanes|Ruines)\b/, 'des ', 'aux ', 0]];
const art = (name, k) => { for (const a of ART) if (a[0].test(name)) return a[k] + name.slice(a[3]); return (k === 1 ? 'de ' : 'à ') + name; };
export const placeById = (id) => (id >= 100 ? SITES[id - 100] : SETTLEMENTS[id]) || null;
export const nameOfPlace = (id) => (placeById(id) || { name: 'l\'île' }).name;
export const deP = (id) => (id === -2 ? 'du continent' : art(nameOfPlace(id), 1)); // -2 : d'au-delà de la mer
export const aP = (id) => (id === -2 ? 'sur le continent' : art(nameOfPlace(id), 2));

const W_NAMES = ['la guerre des Marches', 'la guerre du Sel', 'la révolte des Barons', 'la guerre des Deux Rives'];
// Le passé commun de l'île : [{ k, fr, ago (années), town (lieu, -1 partout) }], du plus ancien au plus récent. Tiré de la graine.
export function chronicle(s) {
  if (s._chr && s._chr.seed === s.seed) return s._chr.ev;
  const h = (k) => hash2D(k, 77, s.seed | 0) >>> 0, pick = (L, k) => L[h(k) % L.length].id;
  const small = TOWNS.filter((t) => t.kind !== 'city'), ev = [
    { k: 'fall', fr: 'la chute de Vieux-Guet', ago: 40 + h(1) % 50, town: 106 },
    { k: 'war', fr: W_NAMES[h(2) % W_NAMES.length], ago: 14 + h(3) % 9, town: -1 },
    { k: 'mine', fr: 'l\'effondrement de la Mine du Corbeau', ago: 8 + h(4) % 8, town: 104 },
    { k: 'fever', fr: 'la fièvre des marais', ago: 5 + h(5) % 8, town: 6 },
    { k: 'winter', fr: 'le Grand Hiver', ago: 6 + h(6) % 5, town: -1 },
    { k: 'famine', fr: '', ago: 3 + h(7) % 6, town: pick(small, 8) },
    { k: 'fire', fr: '', ago: 1 + h(9) % 6, town: pick(small.filter((t) => t.id !== pick(small, 8)), 10) }
  ];
  for (const e of ev) if (!e.fr) e.fr = (e.k === 'fire' ? 'l\'incendie ' : 'la disette ') + deP(e.town);
  ev.sort((a, b) => b.ago - a.ago);
  s._chr = { seed: s.seed, ev };
  return ev;
}
export const eventOf = (s, k) => chronicle(s).find((e) => e.k === k) || null;

// Ce qu'on faisait avant son métier : origines plausibles par métier (clés de hero_traits.ORIGINS).
const BEFORE_OK = { smith: 'smith miner lumber deserter orphan', farmer: 'serf shepherd fisher lumber orphan pilgrim herbalist', merchant: 'peddler sailor jester bastard orphan fisher',
  guard: 'serf shepherd lumber miner bastard orphan fisher', hunter: 'poacher shepherd lumber deserter serf', scout: 'poacher deserter orphan sailor shepherd',
  priest: 'novice pilgrim herbalist bastard orphan', scholar: 'novice bastard herbalist pilgrim', beggar: 'serf deserter sailor peddler miner orphan jester',
  outlaw: 'deserter serf poacher orphan miner sailor', wanderer: 'pilgrim peddler sailor jester shepherd lumber herbalist fisher' };
const OUT = new Set(['bandit', 'raider_bow', 'cultist', 'warlord']);
const STAY = { city: 35, town: 50, village: 68, hamlet: 75 }; // sur cent, combien sont nés là : la ville attire, on quitte peu le hameau (jamais selon le métier : un paysan ruiné ne change pas de pays natal)
// Pourquoi l'on est venu ici quand on n'y est pas né.
const CAME = { smith: ['master', 'ore'], farmer: ['land', 'wed'], merchant: ['trade', 'trade'], guard: ['enlist', 'enlist'], hunter: ['game', 'game'], scout: ['enlist', 'game'],
  priest: ['sent', 'sent'], scholar: ['ruins', 'ruins'], beggar: ['ruined', 'ruined'], wanderer: ['road', 'trade'], outlaw: ['outlaw', 'outlaw'] };
const AMB = { // ambitions : [clé, texte à la 1re personne]. {T} = un bourg plus grand, {R} = un lieu-dit lié.
  smith: [['star', 'forger une lame d\'acier d\'étoile'], ['mark', 'voir ma marque sur l\'épée d\'un capitaine'], ['own', 'tenir ma propre forge {T}']],
  farmer: [['field', 'racheter le champ voisin'], ['granary', 'avoir assez de grain pour passer deux hivers'], ['ox', 'acheter un bœuf de labour']],
  merchant: [['post', 'ouvrir un comptoir {T}'], ['salt', 'faire venir le sel du continent'], ['debt', 'rembourser ce que je dois au marché noir']],
  guard: [['sergeant', 'passer sergent'], ['retire', 'me retirer sur une terre à moi'], ['avenge', 'retrouver ceux qui ont tué mon frère d\'armes']],
  hunter: [['apex', 'abattre la grande bête du repaire'], ['bear', 'rapporter une peau d\'ours'], ['lodge', 'être reçu{e} au Pavillon de chasse']],
  scout: [['map', 'tracer la carte de l\'île entière'], ['lodge', 'être reçu{e} au Pavillon de chasse']],
  priest: [['altar', 'relever l\'Autel des Brumes'], ['fever', 'que plus personne ne meure de la fièvre'], ['steles', 'nommer chaque tombe du Champ des Stèles']],
  scholar: [['circle', 'percer le secret du Cercle des Anciens'], ['guet', 'lire les pierres de Vieux-Guet'], ['magic', 'trouver un élève digne de ce que je sais']],
  beggar: [['land', 'retrouver un bout de terre'], ['roof', 'avoir un toit avant l\'hiver'], ['child', 'revoir ma fille, partie {T}']],
  outlaw: [['gold', 'amasser de quoi quitter l\'île'], ['bailiff', 'faire payer le bailli qui nous a chassés'], ['road', 'tenir la route jusqu\'à ce qu\'ils paient']],
  wanderer: [['road', 'voir chaque bourg de l\'île'], ['pray', 'prier aux Stèles avant de mourir'], ['inn', 'que le relais ne manque jamais de bière']],
  child: [['trade', 'faire le métier de {P}'], ['sea', 'voir la mer'], ['sword', 'avoir une vraie épée']]
};
const parentOf = (s, e) => { const p = e.kin != null ? e.kin : e.parents && e.parents[0]; return p == null || !s.ext[p] ? 'mes parents' : s.ext[p].sex === 1 ? 'ma mère' : 'mon père'; };
const familyOf = (role) => (OUT.has(role) ? 'outlaw' : BEFORE_OK[role] || role === 'child' ? role : 'wanderer');

function bigger(s, home, h) { // un bourg plus grand où l'on rêve d'aller (jamais le sien)
  const L = TOWNS.filter((t) => t.id !== home && (t.kind === 'city' || t.kind === 'town')); return L[h % L.length].id;
}

// L'histoire figée de l'être i : { role, fam (famille de métier), age, home, born, came (années), why, before (clé ORIGINS), years (dans
// le métier), mentor { name, of }, marks [{ k, fr, ago, how }], amb { k, text } }. null pour les bêtes et le héros.
export function storyOf(s, i) {
  const n = getNpc(s, i, N); if (n.bitFlags & (FL.BEAST | FL.PLAYER)) return null;
  const C = s._sty && s._sty.seed === s.seed ? s._sty : (s._sty = { seed: s.seed, m: new Map() });
  const got = C.m.get(n.entityId); if (got) return got;
  const e = s.ext[i] || {}, role = npcRole(n, e), F = familyOf(role), h = (k) => hash2D(n.entityId | 0, k, s.seed | 0) >>> 0;
  const child = role === 'child', age = e.age || (child ? 9 : 25 + h(1) % 25), home = e.town !== undefined ? e.town : -1;
  // Le pays natal ne se lit que dans ce qui ne change pas : son premier bourg (e.nat, posé par qui le fait déménager ; e.was : sa vie d'avant la bande), ses parents. Ni mariage ni enfants : l'histoire se recalcule à chaque reprise.
  const nat = e.nat ?? (e.was ? e.was[0] : e.town) ?? -1, here = STAY[(TOWNS.find((t) => t.id === nat) || {}).kind] || 40, rooted = child || e.parents || e.kin != null || e.born != null; // enfant du bourg : il y est né
  let born = nat, came = 0, why = '';
  if (nat >= 0 && nat !== home && (rooted || h(2) % 100 < here)) { came = Math.max(1, Math.min(age - 14, 1)); why = 'road'; } // né dans un bourg, il vit dans un autre
  else if (nat < 0 || (!rooted && h(2) % 100 >= here)) {
    const o = TOWNS.filter((t) => t.id !== nat); born = h(3) % 5 === 0 ? -2 : o[h(4) % o.length].id;
    came = Math.max(1, Math.min(age - 14, 1 + h(5) % Math.max(1, age - 15)));
    why = e.spouse !== undefined && e.sex && F === 'farmer' ? 'wed' : CAME[F] ? CAME[F][h(6) & 1] : 'road';
    if (born >= 0 && born === home) { came = 0; why = ''; } // revenu vivre où il est né
  }
  const ok = (BEFORE_OK[F] || BEFORE_OK.wanderer).split(' '), tOri = traitsOf(s, i).origin.k;
  const before = child ? '' : ok.includes(tOri) ? tOri : ok[h(7) % ok.length];
  const years = child ? 0 : why === 'master' ? came : Math.max(1, Math.min(age - 14, came || age - 15) - (h(8) % 4)); // venu apprendre : il pratique depuis son arrivée
  const marks = [];
  if (!child) for (const ev of chronicle(s)) {
    const then = age - ev.ago; if (then < 6 || (born === -2 && came < ev.ago)) continue; // trop jeune pour s'en souvenir (ou pas né)
    const here = ev.town === -1 || ev.town === (came && came < ev.ago ? born : home) || (ev.town === 104 && (home === 7 || born === 7)) || ev.k === 'fall'; // la chute de Vieux-Guet : toute l'île l'a vue brûler
    if (!here) continue;
    let how = '';
    if (ev.k === 'war' && then >= 16) how = before === 'deserter' ? 'deserted' : F === 'guard' || F === 'outlaw' || (F === 'hunter' && h(9) & 1) ? 'fought' : F === 'beggar' ? 'lost' : '';
    else if (ev.k === 'fire') how = F === 'beggar' ? 'ruined' : 'rebuilt';
    else if (ev.k === 'famine') how = F === 'beggar' || F === 'outlaw' ? 'ruined' : F === 'farmer' ? 'starved' : '';
    else if (ev.k === 'winter') how = then >= 30 ? 'lost' : h(10) % 3 ? '' : 'cold';
    else if (ev.k === 'mine') how = F === 'smith' || before === 'miner' ? 'lost' : '';
    else if (ev.k === 'fever') how = F === 'priest' ? 'nursed' : born === 6 || home === 6 ? 'lost' : '';
    else if (ev.k === 'fall') how = then < 16 ? 'saw' : 'near'; // gamin ou adulte quand Vieux-Guet a brûlé
    if (how) marks.push({ k: ev.k, fr: ev.fr, ago: ev.ago, how });
  }
  if (F === 'beggar' && !marks.some((m) => m.how === 'ruined' || m.how === 'lost')) { const ev = eventOf(s, h(11) & 1 ? 'famine' : 'winter'); marks.push({ k: ev.k, fr: ev.fr, ago: Math.min(ev.ago, age - 16), how: 'ruined' }); } // un mendiant a toujours une raison
  const ms = h(12) & 1, mk = h(13) % 64, mn = FIRST[ms][mk] === personOf(s, i).first ? FIRST[ms][(mk + 1) % 64] : FIRST[ms][mk]; // jamais son propre prénom
  const M = /^(smith|priest|scholar|hunter|guard)$/.test(role) ? { name: mn, of: why === 'master' && home >= 0 ? home : h(14) % 3 ? born : home, dead: !!(h(15) & 1) } : null;
  const A = AMB[F] || AMB.wanderer, a = A[h(16) % A.length];
  const st = { role, fam: F, age, home, born, came, why, before, years, mentor: M, marks, amb: { k: a[0], text: a[1].replace('{T}', aP(bigger(s, home, h(17)))).replace('{P}', parentOf(s, e)).replace('{e}', personOf(s, i).sex ? 'e' : '') } };
  C.m.set(n.entityId, st);
  return st;
}
storyOf.BEFORE_OK = BEFORE_OK; storyOf.ORIGINS = ORIGINS;
