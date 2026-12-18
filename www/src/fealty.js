// www/src/fealty.js — La fidélité de chaque être (pur, 0 DOM/Three/aléa). Tout être sert quelqu'un ou tient à quelqu'un : la recrue et la
// bête apprivoisée au héros, la bête d'un PNJ à son maître, l'ouvrier à son patron, le brigand au chef de sa bande, le loup au meneur de sa
// meute, le soldat à son sergent ou à son capitaine, l'habitant à son maire, le maire et la Garde royale au roi ; et, de cœur, l'époux à
// l'épouse, l'enfant à ses parents. La fidélité envers celui qu'il sert (son suzerain, liegeOf) est l'octet loyalty du PNJ (0..255,
// sauvegardé avec lui, déjà lu par body.js, domain.js, family.js, dynasty.js) : elle monte et baisse avec ce qu'il vit (fealty_feed.js),
// selon son tempérament (le cupide compte ses sous, le pieux juge les crimes, le fier les affronts), et décide s'il reste, défend, trahit
// ou part (fealty_acts.js). Envers ses autres liens, elle se lit dans ce qu'il garde en mémoire (memo.feelOf). Transitoire : s.wt.fy
// (raisons récentes, suzerain connu de chacun pour voir qu'il change), s._fyc (cache du suzerain, un pas). Héros = PNJ : mêmes règles.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { traitsOf } from './hero_traits.js';
import { feelOf } from './memo.js';
import { chainUp } from './kingdom.js';
import { personOf } from './npc_names.js';
import { gradeName } from './barracks.js';
import { unrestOf } from './unrest.js';
import { fy } from './fealty_links.js';

const FL = MATH_CAPS.FLAGS, N = {}, J = {};
// Paliers de l'octet : dévoué (il mourrait pour lui), fidèle, hésitant, prêt à partir ; sous leave, il agit (part, trahit, déserte).
// start : ce qu'il donne à un nouveau suzerain (un chef qui succède, un capitaine nommé), avant ce qu'il en pense (feelOf).
export const FEAL = Object.freeze({ devoted: 180, faithful: 115, wavering: 70, leave: 40, keep: 3, recent: 4,
  start: Object.freeze({ master: 150, patron: 130, chief: 110, pack: 128, officer: 130, mayor: 128, king: 128, parent: 170 }) });
export const STANDS = Object.freeze(['leaving', 'wavering', 'faithful', 'devoted']);
export const STAND_FR = Object.freeze({ devoted: ['dévoué', 'dévouée'], faithful: ['fidèle', 'fidèle'], wavering: ['hésitant', 'hésitante'], leaving: ['prêt à partir', 'prête à partir'] });
export const standOf = (v) => (v >= FEAL.devoted ? 'devoted' : v >= FEAL.faithful ? 'faithful' : v >= FEAL.wavering ? 'wavering' : 'leaving');
export const standWord = (v, fem = false) => STAND_FR[standOf(v)][fem ? 1 : 0];
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
export const alive = (s, i) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, J).bitFlags & FL.ALIVE);
const eid = (s, i) => getNpc(s, i, J).entityId;

// Ce que chaque tempérament pèse le plus (multiplie le changement selon sa famille, WHY) ; pos / neg : tout ce qui monte, tout ce qui baisse.
const TASTE = Object.freeze({
  loyal: { neg: 0.5, time: 2 }, stoic: { neg: 0.7, body: 0.6 }, pious: { cruel: 2, word: 1.5 }, gentle: { cruel: 1.6, pride: 0.6, care: 1.3 },
  greedy: { pay: 2, gift: 1.5, pos: 0.9 }, thrifty: { pay: 1.5 }, proud: { pride: 1.8, brave: 1.4 }, hot: { all: 1.3, pride: 1.5 },
  bold: { brave: 1.8 }, sly: { pos: 0.7, pay: 1.4 }, grim: { pos: 0.8, blood: 1.5 }, wary: { neg: 1.2 }, jovial: { pos: 1.3 },
  hardy: { body: 0.5 }, dreamy: { time: 0.5 }, curious: { care: 1.2 }
});
// Famille de chaque raison (ce qui fait monter ou baisser) : le mot-clé reste dans s.wt.fy pour le dire (fealty_lines.WHY_FR).
export const WHY = Object.freeze({ won: 'brave', brave: 'brave', saved: 'care', cared: 'care', kin_saved: 'care', helped: 'care', gift: 'gift', taught: 'care',
  paid: 'pay', unpaid: 'pay', share: 'pay', robbed: 'pay', hungry: 'body', fed: 'body', beaten: 'pride', weak: 'pride', strong: 'pride', trust: 'pride',
  broke: 'word', kept: 'word', lied: 'word', kin_killed: 'blood', fell: 'blood', cruel: 'cruel', angry: 'town', content: 'town', served: 'time', regret: 'time',
  bond: 'time', spared: 'care', shirk: 'pride', mourn: 'blood', denied: 'pride' });
export function tasteOf(s, i, why, d) {
  if (!why || getNpc(s, i, J).bitFlags & FL.BEAST) return 1;
  const T = TASTE[traitsOf(s, i).temper.k] || {}, c = WHY[why] || '';
  return (T.all || 1) * ((c && T[c]) || 1) * ((d > 0 ? T.pos : T.neg) || 1) * (tasteOf.soul ? tasteOf.soul(s, i, c, d) : 1); // un mauvais cœur ne s'offusque pas de la cruauté (law_tick.js)
}

// Le suzerain de i : { j, k } (k : 'hero', 'spouse', 'master', 'patron', 'chief', 'pack', 'officer', 'mayor', 'king', 'parent'), ou null. Mis en cache un pas.
export function liegeOf(s, i) {
  const C = s._fyc || (s._fyc = { t: -1, m: new Map() }); if (C.t !== s.tick) { C.t = s.tick; C.m.clear(); }
  if (C.m.has(i)) return C.m.get(i);
  const L = read(s, i); C.m.set(i, L); return L;
}
function read(s, i) {
  if (i === s.playerIdx || !alive(s, i)) return null;
  const n = getNpc(s, i, N), e = s.ext[i] || {}, me = s.playerIdx, beast = !!(n.bitFlags & FL.BEAST);
  if ((e.follow || e.tamed) && alive(s, me)) return { j: me, k: 'hero' };
  if (e.spouse === me && alive(s, me)) return { j: me, k: 'spouse' }; // le conjoint du héros : household.js tient l'octet (le cœur du foyer)
  const m = fy('npc_tame', 'petOwner', s, i); if (m !== null && m >= 0 && m !== i) return { j: m, k: 'master' }; // LINK fil « êtres autonomes » (PR 152)
  if (beast) return e.grp !== undefined && e.lead >= 0 && e.lead !== i && alive(s, e.lead) ? { j: e.lead, k: 'pack' } : null;
  const h = fy('boss', 'handOf', s, i); if (h && alive(s, h[2]) && h[2] !== i) return { j: h[2], k: 'patron' }; // LINK fil « patrons » (PR 153)
  if (n.bitFlags & FL.EMPLOYEE && n.domainId) { const d = (s.domains || []).find((q) => q.id === n.domainId); if (d && d.owner !== i && alive(s, d.owner)) return { j: d.owner, k: 'patron' }; }
  if (e.grp !== undefined) return e.lead >= 0 && e.lead !== i && alive(s, e.lead) ? { j: e.lead, k: 'chief' } : null; // le chef ne sert personne
  if ((n.ageLife & 7) < 3) { const p = (e.parents || []).find((q) => alive(s, q)); if (p !== undefined) return { j: p, k: 'parent' }; }
  if (n.bitFlags & FL.HOSTILE) return null;
  const up = chainUp(s, i)[0]; if (!up || !alive(s, up.idx)) return null;
  return { j: up.idx, k: up.what === 'maire' ? 'mayor' : (s.w && s.w.rk && s.w.rk.k === up.idx) ? 'king' : 'officer' };
}

// Ses liens de cœur et de service : [{ j, k }], le suzerain d'abord, puis l'époux, les parents, le maire, le roi (sans doublon).
export function bondsOf(s, i) {
  const out = [], L = liegeOf(s, i), e = s.ext[i] || {}, add = (j, k) => { if (j != null && j >= 0 && j !== i && alive(s, j) && !out.some((b) => b.j === j)) out.push({ j, k }); };
  if (L) add(L.j, L.k);
  add(e.spouse, 'spouse'); for (const p of e.parents || []) add(p, 'parent');
  if (!(getNpc(s, i, N).bitFlags & (FL.BEAST | FL.HOSTILE))) for (const u of chainUp(s, i)) add(u.idx, u.what === 'maire' ? 'mayor' : s.w && s.w.rk && s.w.rk.k === u.idx ? 'king' : 'officer');
  return out;
}

// Fidélité de i envers j (0..255) : l'octet loyalty si j est son suzerain ; sinon ce que le lien de cœur donne, plus ce qu'il garde de j
// (souvenirs), moins la colère de son bourg pour le maire et le roi. j omis : son suzerain (-1 s'il n'en a pas).
export function fealtyOf(s, i, j) {
  const L = liegeOf(s, i); if (j === undefined) { if (!L) return -1; j = L.j; }
  if (j < 0 || !alive(s, i)) return -1;
  if (L && L.j === j) return getNpc(s, i, N).loyalty;
  const e = s.ext[i] || {}, f = feelOf(s, i, j) * 0.9, ej = s.ext[j] || {};
  if (e.spouse === j) return clamp(Math.round(150 + f));
  if ((e.parents || []).includes(j)) return clamp(Math.round(165 + f));
  if ((ej.parents || []).includes(i)) return clamp(Math.round(185 + f));
  const town = e.town !== undefined ? unrestOf(s, e.town).a : 0, top = chainUp(s, i).some((u) => u.idx === j);
  return clamp(Math.round((top ? 140 - town * 1.2 : 110) + f));
}
export const standTo = (s, i, j) => { const v = fealtyOf(s, i, j); return v < 0 ? '' : standOf(v); };

// La raison retenue (pourquoi il a changé), gardée quelques jours : s.wt.fy.w = Map(i -> [[raison, écart, jour], …]) (FEAL.keep au plus).
export function fyOf(s) { const w = s.wt || (s.wt = {}); return w.fy || (w.fy = { w: new Map(), lg: new Map(), done: new Map(), cb: null }); }
export function noteWhy(s, i, why, d) {
  const W = fyOf(s).w, L = W.get(i) || []; const k = L.findIndex((r) => r[0] === why);
  if (k >= 0) { L[k][1] += d; L[k][2] = s.day; } else L.push([why, d, s.day]);
  L.sort((a, b) => b[2] - a[2] || Math.abs(b[1]) - Math.abs(a[1])); if (L.length > FEAL.keep) L.length = FEAL.keep; W.set(i, L);
}
// La raison qui pèse le plus ces derniers jours (signe voulu : -1 ce qui l'éloigne, +1 ce qui l'attache, 0 les deux), ou ''.
export function whyOf(s, i, sign = 0) {
  const L = (fyOf(s).w.get(i) || []).filter((r) => s.day - r[2] <= FEAL.recent && (!sign || Math.sign(r[1]) === sign));
  return L.length ? L.reduce((a, r) => (Math.abs(r[1]) > Math.abs(a[1]) ? r : a))[0] : '';
}

// Change la fidélité de i envers son suzerain de d (avant le goût de son tempérament), pour la raison why. Franchir un palier émet
// { t: 'fealty', idx, to, k, was, bond, why } (fealty_fx : bulle, toast ; fealty_acts : le départ se décide à l'heure). -> écart réel.
export function sway(s, i, d, why = '', L = liegeOf(s, i)) {
  if (!L || !d) return 0;
  const n = getNpc(s, i, N), v0 = n.loyalty, v = clamp(Math.round(v0 + d * tasteOf(s, i, why, d)));
  if (v === v0) return 0;
  setNpc(s, i, { loyalty: v }); if (why) noteWhy(s, i, why, v - v0);
  const a = standOf(v0), b = standOf(v);
  if (a !== b) s.events.push({ t: 'fealty', idx: i, to: L.j, k: b, was: a, bond: L.k, why, tick: s.tick });
  return v - v0;
}

// Un nouveau suzerain (fils d'une succession, nouvelle bande, capitaine nommé) : il part de FEAL.start, plus ce qu'il pense de lui.
export function bindTo(s, i, L) {
  const v = clamp(Math.round((FEAL.start[L.k] ?? 128) + feelOf(s, i, L.j) * 0.6));
  setNpc(s, i, { loyalty: v }); fyOf(s).lg.set(i, eid(s, L.j)); return v;
}
// Le suzerain a-t-il changé depuis la dernière fois qu'on l'a vu ? (il est noté dans tous les cas) -> true si nouveau.
export function seenLiege(s, i, L) {
  const G = fyOf(s).lg, was = G.get(i), now = L ? eid(s, L.j) : 0; G.set(i, now);
  return was !== undefined && was !== now && !!L;
}

// Comment i nomme son suzerain j : « son chef », « sa patronne », « le capitaine », « toi »… (pour les dialogues et les bulles).
export function lordWord(s, i, j, k, you = true) {
  if (j === s.playerIdx) return you ? 'toi' : 'le héros';
  const f = personOf(s, j).sex === 1, W = { master: ['son maître', 'sa maîtresse'], patron: ['son patron', 'sa patronne'], chief: ['son chef', 'sa cheffe'], pack: ['le meneur', 'la meneuse'],
    mayor: ['le maire', 'la maire'], king: ['le roi', 'la reine'], spouse: ['son mari', 'sa femme'], parent: ['son père', 'sa mère'] };
  if (k === 'officer') return 'le ' + (gradeName(s, j) || 'sergent');
  return (W[k] || ['lui', 'elle'])[f ? 1 : 0];
}
