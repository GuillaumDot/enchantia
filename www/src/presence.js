// www/src/presence.js — Ce qu'un être dégage au premier regard (pur, 0 DOM/Three/aléa). Tout se lit sur lui, rien n'est tiré au sort :
// la mise (richesse de l'étoffe, propreté, état : rapiécé, en haillons, déchiré ; ensemble accordé ou dépareillé ; texture : bure, toile,
// laine, drap fin, velours, fourrure, cuir, mailles, plates), l'arme (aucune, un outil, portée, tirée) et sa provenance (de ses mains,
// d'un maître, de tel bourg, du roi, butin de brigand, de bronze ou de bois), le corps (carrure, cicatrices, blessures, sang qui n'est pas
// le sien, âge, cheveux et barbe négligés, ivresse), puis ce qu'il dégage : puissance (judge.seemOf), charisme, savoir, agilité, rang
// dans la société, bonté envers les autres, menace. Même lecture pour le héros et pour chaque habitant : impress.js la juge selon qui
// regarde. Transitoire : s._pz (par être, à l'heure et à la tenue près), jamais sauvegardé.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { deriveNpcLook } from './npc_look.js';
import { looksOf } from './wound_seen.js';
import { seemOf } from './judge.js';
import { traitsOf } from './hero_traits.js';
import { discLevel, D } from './disciplines.js';
import { literacy } from './letters.js';
import { armOf } from './arms.js';
import { wieldOf } from './wield.js';
import { toHsl, hueGap } from './harmony.js';
import { standing, placeAt } from './repute.js';

const FL = MATH_CAPS.FLAGS, N = {}, V = {}, E0 = {};
const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
// Rang que la société donne d'emblée à chaque rôle visible (0 le mendiant … 1 le roi).
export const STATUS = Object.freeze({ king: 1, consort: 0.95, prince: 0.92, dowager: 0.9, mayor: 0.78, warlord: 0.55, priest: 0.55, scholar: 0.5, merchant: 0.45,
  guard: 0.42, smith: 0.4, scout: 0.32, hunter: 0.3, carter: 0.26, farmer: 0.25, wanderer: 0.2, cultist: 0.2, raider_bow: 0.12, bandit: 0.12, child: 0.1, beggar: 0.04 });
const CHARM = { jovial: 0.22, proud: 0.15, bold: 0.14, loyal: 0.1, gentle: 0.1, curious: 0.06, sly: 0.04, hot: 0, dreamy: 0, thrifty: -0.04, stoic: -0.02, wary: -0.06, grim: -0.1, hardy: 0, pious: 0.02, greedy: 0.02 };
const WARM = { gentle: 0.35, jovial: 0.25, loyal: 0.2, pious: 0.15, curious: 0.05, dreamy: 0.05, greedy: 0.05, hardy: 0, stoic: 0, thrifty: -0.05, wary: -0.08, sly: -0.12, proud: -0.12, hot: -0.12, grim: -0.15, bold: 0 };
const LEARNED = /^(scholar|priest|mage|herbalist|mayor|consort|dowager|king|prince|cultist)$/;
const WORN_TOOL = /^(dagger|hammer|staff|stick|hoe|lantern)$/;
const METAL_HEAD = /^(kettle|nasal|horned|coif|bascinet|greathelm)$/;

// Ce que dégage l'être j : un objet { … } (mis en cache à l'heure et à la tenue près). null pour une bête.
export function presenceOf(s, j) {
  const n = getNpc(s, j, N); if (n.bitFlags & FL.BEAST) return null;
  const e = s.ext[j] || E0, g = e.gear || E0, wd = wieldOf(s, j), k = `${s.day | 0}:${(s.minute / 60) | 0}:${g.weapon}|${g.armor}|${g.head}|${g.off}|${wd}|${n.bitFlags & (FL.HOSTILE | FL.CIVIL)}|${n.faction}`;
  const Z = s._pz || (s._pz = new Map()), c = Z.get(j);
  if (c && c.k === k) return c.P;
  const P = read(s, j, n, e, g, wd);
  if (Z.size > 4096) Z.clear();
  Z.set(j, { k, P });
  return P;
}
presenceOf.origin = null; // originOf (origin.js), posé par impress_links.installImpress : la provenance d'une arme (sans cycle d'imports)

function read(s, j, n, e, g, wd) {
  const L = deriveNpcLook(n, e, s.day, s), v = looksOf(s, j, n, V), me = !!(n.bitFlags & FL.PLAYER), tk = traitsOf(s, j).temper.k, age = n.ageLife & 7;
  const P = { idx: j, role: L.role, trade: L.trade || L.role, town: L.town ?? -1, fem: L.sex | 0, age, me, suit: L.suit || '', sh: (L.sg && L.sg.sh) | 0, band: (L.sg && L.sg.bd) | 0 };
  // La mise : richesse de l'étoffe, propreté, état, accord, texture.
  P.w = L.sg ? +L.sg.w : 0.3;
  P.dirt = cl((L.dirt ?? 0.2) + (v.stain >= 2 ? 0.15 : 0) + (v.fresh ? 0.1 * v.fresh : 0));
  P.wear = cl(Math.max(L.over === 'rags' ? 0.75 : L.pat === 5 ? 0.45 : 0, v.torn >= 2 ? 0.35 + 0.08 * v.torn : 0));
  P.acc = accordOf(L);
  const [tex, fine] = textureOf(L, P.w); P.tex = tex; P.fine = fine;
  // L'arme : aucune, un outil, portée, tirée ; et d'où elle vient.
  const wk = g.weapon && g.weapon !== 'fists' ? g.weapon : '', a = wk ? armOf(wk) : null;
  P.wk = wk; P.wname = a ? armOf.label(wk) : L.weapon ? (L.weapon === 'wpn_bow' ? 'Arc' : L.weapon === 'wpn_spear' ? 'Lance' : L.weapon === 'wpn_axe' ? 'Hache' : 'Épée') : '';
  P.wfam = a ? a.fam : L.weapon ? (L.weapon === 'wpn_bow' ? 'bow' : L.weapon === 'wpn_spear' ? 'pole' : L.weapon === 'wpn_axe' ? 'axe' : 'blade') : '';
  P.arm = wd ? 3 : P.wname ? 2 : L.tool && WORN_TOOL.test(L.tool) ? 1 : 0;
  P.armor = L.armor | 0;
  srcOf(s, j, n, e, P, a);
  // Le corps : carrure, marques, sang, âge, soin de soi, ivresse.
  const fat = n.bodyFat | 0, fit = n.bodyFitness | 0;
  P.build = fat > 170 ? 'fat' : fit > 170 ? 'fit' : fat < 70 ? 'thin' : 'avg';
  P.scar = (v.scars & 2) || L.scar ? 1 : 0;
  P.hurt = v.bleed || v.limp || v.pale || v.wound ? 1 : 0;
  P.blood = v.other || v.fresh >= 2 ? 1 : 0;
  P.unkempt = cl(((L.hd | 0) - 70) / 160) * 0.6 + ((L.bd | 0) > 25 && !L.sex ? 0.35 : 0);
  P.drunk = (n.intox | 0) > 100 ? 1 : 0;
  // Ce qu'il dégage.
  P.might = cl((seemOf(s, j, 0) - 4) / 20);
  const old = age >= 4, child = age < 3, heavy = P.armor >= 3 ? 0.3 : P.armor === 2 ? 0.15 : 0;
  P.agile = cl(0.3 + (fit - 100) / 250 - Math.max(0, fat - 140) / 250 - heavy - (old ? 0.3 : 0) + (child ? 0.1 : 0) + Math.max(discLevel(s, j, D.TIR), discLevel(s, j, D.TRAQUE)) / 300 + (tk === 'hardy' || tk === 'bold' ? 0.05 : 0) - (P.hurt ? 0.15 : 0));
  const lit = child ? 0 : literacy(s, j);
  P.lore = cl(lit * 0.12 + (LEARNED.test(L.role) || LEARNED.test(P.trade) ? 0.3 : 0) + Math.max(discLevel(s, j, D.REMEDES), discLevel(s, j, D.CERCLE)) / 250 + (old ? 0.1 : 0) + (L.stain === 'mage' ? 0.1 : 0));
  P.status = statusOf(s, j, n, e, L, me);
  P.charm = cl(0.35 + (CHARM[tk] || 0) + ((n.esteem | 0) - 60) / 400 + ((n.moral | 0) - 128) / 500 + (0.5 - P.dirt) * 0.2 + (1 - P.unkempt) * 0.05 + (P.acc - 0.6) * 0.1 + P.status * 0.15 - (P.drunk ? 0.1 : 0) - (child ? 0.15 : 0));
  P.warm = Math.max(-1, Math.min(1, (WARM[tk] || 0) + (e.spouse !== undefined || (e.children && e.children.length) ? 0.08 : 0) - ((n.dread | 0) - 40) / 400 + (me ? heroWarm(s, n) : 0) - (n.bitFlags & FL.HOSTILE ? 0.3 : 0)));
  P.dread = cl(((n.dread | 0) / 255) * 0.5 + (L.paint ? 0.2 : 0) + P.blood * 0.25 + P.scar * 0.08 + (n.bitFlags & FL.HOSTILE ? 0.25 : 0) + (wd ? 0.15 : 0));
  return P;
}

// Accord de la mise (0 dépareillée … 1 un ensemble) : couleurs fortes qui se heurtent, pièces de rangs trop différents (plates sur haillons).
function accordOf(L) {
  if (L.suit) return 1;
  const C = [], add = (c) => { if (!c) return; const [h, sat, l] = toHsl(c); if (sat > 0.3 && l > 0.12 && l < 0.85) C.push(h); };
  if (L.over && L.over !== 'none' && L.over !== 'rags') add(L.overCol); add(L.cloak); add(L.headCol); add(L.pants); add(L.shirt);
  let clash = 0; for (let a = 0; a < C.length; a++) for (let b = a + 1; b < C.length; b++) { const d = hueGap(C[a], C[b]); if (d > 45 && d < 150) clash = Math.max(clash, d < 90 ? 0.6 : 1); }
  let v = 1 - 0.35 * clash - Math.max(0, C.length - 2) * 0.08;
  if (L.over === 'rags' && L.armor >= 2) v -= 0.4; else if (L.over === 'rags' && METAL_HEAD.test(L.head || '')) v -= 0.25;
  if (L.poor && L.cloak && L.fur) v -= 0.15;
  return cl(v);
}
// Texture qu'on voit de loin : [mot, finesse 0..1].
function textureOf(L, w) {
  if (L.armor >= 3) return ['plates', 0.8];
  if (L.armor === 2) return ['mailles', 0.6];
  if (L.over === 'rags') return ['toile grossière', 0.05];
  if (L.fur && w >= 0.55) return ['fourrure', 0.8];
  if (w >= 0.8) return ['velours', 0.95];
  if (w >= 0.6) return ['drap fin', 0.7];
  if (L.armor === 1) return ['cuir', 0.4];
  if (L.over === 'doublet' || L.over === 'coat') return ['drap', 0.6];
  if (L.over === 'robe' || L.over === 'habit') return [w >= 0.45 ? 'laine fine' : 'bure', w >= 0.45 ? 0.55 : 0.2];
  return w < 0.3 ? ['bure', 0.2] : ['laine', 0.4];
}
// D'où vient l'arme : self (de ses mains), master (d'un maître), royal (arsenal du roi), spoil (butin), town (P.wtown), crude (bronze, bois).
function srcOf(s, j, n, e, P, a) {
  P.wsrc = ''; P.wtown = -1; P.wmk = -1;
  if (!P.arm || P.arm === 1) return;
  if (e.unit !== undefined) { P.wsrc = 'royal'; return; }
  const O = P.wk && presenceOf.origin ? presenceOf.origin(s, { idx: j, key: P.wk }) : null;
  if (O) { P.wmk = O.maker; P.wtown = O.town >= 0 && O.town < 100 ? O.town : -1; }
  if (O && O.maker === j && j >= 0) P.wsrc = 'self';
  else if (O && O.spoil) P.wsrc = 'spoil';
  else if (O && O.maker >= 0 && discLevel(s, O.maker, D.FORGE) >= 75) P.wsrc = 'master';
  else if (a && (a.mat === 'bronze' || a.mat === 'wood')) P.wsrc = 'crude';
  else if (a && (a.mat === 'steel' || a.mat === 'starsteel' || a.mat === 'silver')) P.wsrc = 'fine';
  else if (P.wtown >= 0) P.wsrc = 'town';
}
// Rang social lu : rôle, grade, estime, signes portés ; le héros, sa renommée là où il se tient.
function statusOf(s, j, n, e, L, me) {
  let v = STATUS[L.role] ?? 0.2;
  if (e.rank) v += 0.25; else if (e.sgt) v += 0.12;
  if (L.sg && L.sg.fl & 4) v += 0.08; if (L.sg && L.sg.fl & 8) v += 0.05;
  v += ((n.esteem | 0) - 60) / 400;
  if (me) { const t = placeAt(n.gridX, n.gridY), st = t >= 0 ? standing(s, t) : ''; v += st === 'honored' ? 0.25 : st === 'liked' ? 0.1 : st === 'feared' ? 0.05 : st === 'hated' || st === 'disliked' ? -0.08 : 0; v += Math.min(0.15, (n.level | 0) / 120); }
  return cl(v);
}
function heroWarm(s, n) { const t = placeAt(n.gridX, n.gridY), st = t >= 0 ? standing(s, t) : ''; return st === 'honored' ? 0.25 : st === 'liked' ? 0.15 : st === 'hated' ? -0.3 : st === 'disliked' ? -0.15 : 0; }

// Les traits marquants de P (pour la fiche du regard, les causeries) : [[code, valeur]] du plus fort au plus faible.
export function marksOfP(P, min = 0.6) {
  if (!P) return [];
  const out = [['might', P.might], ['charm', P.charm], ['lore', P.lore], ['agile', P.agile], ['status', P.status], ['warm', P.warm], ['dread', P.dread]];
  return out.filter((x) => x[1] >= min).sort((a, b) => b[1] - a[1]);
}
