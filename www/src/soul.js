// www/src/soul.js — Le bien et le mal (pur, 0 DOM/Three/aléa). La loi dit ce qui est permis ici (laws.js) ; l'âme dit ce que l'on est,
// que quelqu'un l'ait vu ou non. Chaque être, héros compris, a une âme de -100 (âme noire) à +100 (cœur pur) : un fond tiré de son
// tempérament et de son passé (hero_traits.js, rien dans la sauvegarde), puis ce qu'il a fait (ext.am). Tuer un innocent, achever qui
// s'est rendu, détrousser, trahir noircissent ; épargner, soigner un inconnu, donner, rendre service éclairent. Le contexte compte :
// voler quand on meurt de faim pèse moins, tuer un scélérat aussi, frapper un enfant davantage. Un bon cœur qui fait le mal a des
// remords (moral en berne, ext.rm = [jour, gravité, lieu, acte]) : le PNJ finit parfois par se dénoncer (law_npc.js), le héros peut se
// confesser au prêtre (law_talk.js). L'âme ne se voit pas : elle se lit dans ce qu'on fait des lois (témoins, gardes, seigneurs).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';

const FL = MATH_CAPS.FLAGS, N = {}, V = {};
// good / bad : seuils d'un cœur droit, d'un cœur mauvais ; remorse : âme au-dessus de laquelle le mal fait souffrir ; outlaw : fond d'un hors-la-loi.
export const SOUL = Object.freeze({ good: 20, just: 40, bad: -20, cruel: -40, remorse: 20, outlaw: -30, rmDays: 7, starving: 190 });
// Acte -> [poids sur l'âme, gravité morale 0..3 (pour les remords)]. Ce qui n'est qu'interdit (couvre-feu, braconnage) n'est pas ici.
export const ACTS = Object.freeze({
  murder: [-35, 3], cruel: [-25, 3], kill_guard: [-25, 3], order_murder: [-25, 3], betray: [-18, 2], rob: [-12, 2], extort: [-12, 2], arson: [-25, 3],
  theft: [-8, 2], break_in: [-4, 1], assault: [-8, 2], brawl: [-2, 1], sacrilege: [-10, 2], bribe_take: [-4, 1], bribe_give: [-2, 0],
  slay_evil: [2, 0], spare: [8, 0], care: [5, 0], help: [6, 0], gift: [3, 0], alms: [4, 0], teach: [2, 0], feast: [2, 0], confess: [5, 0], penance: [4, 0], dark: [-2, 0] // un sort de la Nuit (mage_order.js)
});
const TEMPER = { pious: 25, gentle: 20, loyal: 15, jovial: 10, stoic: 5, dreamy: 5, curious: 0, hardy: 0, thrifty: 0, bold: 0, proud: -5, wary: -5, grim: -5, hot: -10, sly: -15, greedy: -15 };
const ORIGIN = { novice: 15, pilgrim: 15, herbalist: 5, shepherd: 5, peddler: -5, orphan: -5, bastard: -5, poacher: -5, deserter: -10 };
export const SOUL_FR = Object.freeze({ pure: 'Cœur pur', good: 'Bon cœur', even: 'Ni saint ni démon', bad: 'Mauvais cœur', black: 'Âme noire' });
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const human = (n) => !(n.bitFlags & FL.BEAST);

// Fond de l'âme de i (sans ses actes) : tempérament, passé, une part de hasard fixée par la graine ; les hors-la-loi partent plus bas.
export function soulBase(s, i) {
  const n = getNpc(s, i, N); if (!human(n)) return 0;
  const t = traitsOf(s, i), j = ((hash2D(i, s.seed >>> 0, 0x50a1) >>> 0) % 21) - 10;
  const out = n.bitFlags & FL.HOSTILE || n.faction >= 2 ? SOUL.outlaw : 0;
  return (TEMPER[t.temper.k] | 0) + (ORIGIN[t.origin.k] | 0) + (i === s.playerIdx ? 0 : j) + out;
}
// Âme de i : -100..100.
export function soulOf(s, i) { const e = s.ext && s.ext[i]; return clamp(soulBase(s, i) + ((e && e.am) | 0), -100, 100); }
export const soulStand = (v) => (v >= 60 ? 'pure' : v >= SOUL.good ? 'good' : v > SOUL.bad ? 'even' : v > -60 ? 'bad' : 'black');
export const soulWord = (v) => SOUL_FR[soulStand(v)];

// Poids d'un acte selon le contexte : o = { victim, need (faim de l'auteur), value }.
export function weigh(s, i, act, o = {}) {
  const a = ACTS[act]; if (!a) return 0;
  let d = a[0]; const v = o.victim;
  if (d < 0 && v >= 0 && v < s.npcCount) {
    const n = getNpc(s, v, V);
    if (human(n)) {
      const sv = soulOf(s, v);
      if (sv <= SOUL.cruel && act !== 'cruel') d *= 0.4; // un scélérat : le mal fait à un méchant pèse moins
      if ((n.ageLife & 7) < 2) d *= 1.5; // un enfant
      if ((act === 'theft' || act === 'rob' || act === 'extort') && (n.copper | 0) < 15) d *= 1.5; // un pauvre
    }
  }
  if (d < 0 && (act === 'theft' || act === 'break_in') && getNpc(s, i, N).hunger >= SOUL.starving) d *= 0.3; // voler pour ne pas mourir de faim
  return Math.round(d) || Math.sign(a[0]);
}

// i fait l'acte : son âme bouge ; un bon cœur qui fait le mal a des remords. Retourne le poids appliqué (0 : bête, acte inconnu).
export function sway(s, i, act, o = {}) {
  if (!(i >= 0) || i >= s.npcCount) return 0;
  const n = getNpc(s, i, N); if (!human(n) || (!(n.bitFlags & FL.ALIVE) && !o.dead)) return 0;
  const d = weigh(s, i, act, o); if (!d) return 0;
  const before = soulOf(s, i), e = s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
  e.am = clamp(((e.am | 0) + d), -200, 200); if (!e.am) delete e.am;
  const g = ACTS[act][1];
  if (d < 0 && g >= 1 && before >= SOUL.remorse) { // le remords : un bon cœur ne fait pas le mal impunément, même sans témoin
    setNpc(s, i, { moral: clamp(n.moral - Math.min(40, -d * 2), 0, 255) });
    e.rm = [s.day, Math.max(g, ((e.rm || [])[1]) | 0), o.town ?? -1, g >= ((e.rm || [])[1] | 0) ? act : e.rm[3]];
    s.events.push({ t: 'remorse', idx: i, act, g, tick: s.tick });
  }
  const a = soulStand(before), b = soulStand(soulOf(s, i));
  if (a !== b) s.events.push({ t: 'soul', idx: i, k: b, was: a, act, tick: s.tick });
  return d;
}

// Le remords s'efface avec les jours, ou par la confession (law_talk.js). Retourne la gravité encore sur le cœur (0 : rien).
export function remorseOf(s, i) {
  const e = s.ext && s.ext[i], r = e && e.rm; if (!r) return 0;
  if (s.day - r[0] > SOUL.rmDays) { delete e.rm; return 0; }
  return r[1] | 0;
}
// Le cœur se décharge : confession au prêtre, aveu au garde. Rend la gravité effacée.
export function unburden(s, i, act = 'confess') {
  const g = remorseOf(s, i); if (!g) return 0;
  delete s.ext[i].rm; sway(s, i, act); setNpc(s, i, { moral: clamp(getNpc(s, i, N).moral + 20 * g, 0, 255) });
  return g;
}

// Ce que l'âme du héros lui dit (page Renommée) : une phrase, sans chiffre.
export function soulLine(s, i = s.playerIdx) {
  const v = soulOf(s, i), st = soulStand(v), r = remorseOf(s, i);
  const say = { pure: 'Tu n\'as rien à cacher, pas même à toi-même.', good: 'Tu dors en paix, la plupart des nuits.', even: 'Ni pire ni meilleur qu\'un autre.',
    bad: 'Il y a des choses que tu préfères ne pas regarder en face.', black: 'Tu as cessé de compter ce que tu as fait.' }[st];
  return `${SOUL_FR[st]}. ${say}${r ? ' Le remords te ronge.' : ''}`;
}
