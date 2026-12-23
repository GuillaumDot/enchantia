// www/src/lgd_trail.js — La traque du héros (pur, 0 DOM/Three/aléa). On ne trouve pas une bête légendaire sur la carte : on resserre une
// zone. Une rumeur l'ouvre, large (open) ; chaque signe examiné la recentre et la réduit (readSign), d'autant plus vite que le héros sait
// lire (discipline Traque) ; un gîte vide renvoie vers le suivant ; une vieille trace ne dit plus rien. La zone est rangée sur la fiche de
// la bête : z = [x, y, cran, jour, espèce connue], et la suit dans les mortes tant que le héros ignore sa fin (il l'apprend, ou ne trouve
// plus rien de frais). Même zone pour la carte, la boussole, le Livre et la quête « stalk ».
import { getNpc, hash2D } from './state.js';
import { D, discLevel, gainXp } from './disciplines.js';
import { FAUNA } from './fauna.js';
import { legendsOf, legendDen, legendRec, SIGN } from './lgd_life.js';
import { LEGENDS, lgdDe, lgdCap, lgdName } from './lgd_data.js';
import { surfX } from './under.js';

const N = {}, P = {};
// r : rayon de chaque cran (cases) · see : on voit un signe · touch : on l'examine · far : au-delà, le signe n'est pas de ce gîte-ci ·
// lost : jours sans rien de frais avant de comprendre que la bête n'est plus · skill : paliers de Traque (espèce, cap, distance).
export const TRAIL = Object.freeze({ r: [60, 36, 22, 13, 8], see: 15, touch: 2.5, far: 45, near: 11, xp: 14, lost: 6, skill: [20, 40, 60] });
const DIR = ['l\'est', 'le sud-est', 'le sud', 'le sud-ouest', 'l\'ouest', 'le nord-ouest', 'le nord', 'le nord-est'];
const dirTo = (x, y, a, b) => DIR[(Math.round(Math.atan2(b - y, a - x) / (Math.PI / 4)) + 8) % 8], nowH = (s) => s.day * 24 + Math.floor(s.minute / 60);
const dead = (s) => (s.w && s.w.lgd ? s.w.lgd.K : []), named = (s, q) => q.nm || ((s.ext[q.i] || {}).lgd | 0) > 1;

// Toutes les pistes que suit le héros : bêtes vivantes, et mortes dont il ignore la fin.
export const trailsOf = (s) => trailsOf.all(s).filter((q) => q.z);
trailsOf.all = (s) => [...legendsOf(s), ...dead(s)]; // toutes, celles dont il reste des signes au sol comprises (gfx_lgd.js)
export const trailName = (s, q) => (named(s, q) ? lgdCap(q.k) : q.z && q.z[4] ? `${lgdName.base(q.k)} hors d'âge` : 'Grosse bête');
const cap = (t) => t[0].toUpperCase() + t.slice(1);
const whoIs = (s, q, of) => (named(s, q) ? (of ? lgdDe(q.k) : LEGENDS[q.k].fr) : `${of ? 'd\'' : ''}un${FAUNA[q.k] && FAUNA[q.k].fem ? 'e' : ''} ${lgdName.base(q.k).toLowerCase()} hors d'âge`);

// On parle de la bête q au héros : un signe vu en (x, y), le jour day. La zone s'ouvre, ou se corrige si c'est plus précis ou plus frais.
export function openTrail(s, q, x, y, step, day = s.day) {
  const z = q.z, e = s.ext[q.i]; if (e && e.lgd === 1 && !dead(s).includes(q)) e.lgd = 2; else if (dead(s).includes(q)) q.nm = 1;
  if (z && step <= z[2] && day <= z[3] + 3) { z[4] = 1; return false; }
  q.z = [Math.round(x), Math.round(y), step, day, 1]; return !z;
}

// Le signe le plus proche de (x, y) à r cases : { q, r: signe } ou null.
export function signNear(s, x, y, r = TRAIL.touch) {
  let best = null, bd = r + 1e-6;
  for (const q of trailsOf.all(s)) for (const g of q.g || []) { const d = Math.hypot(g[0] - x, g[1] - y); if (d <= bd) { bd = d; best = { q, r: g }; } }
  return best;
}

// Le gîte est quelque part dans la zone, jamais en son centre.
function around(s, q, step) {
  const c = legendDen(s, q), h = hash2D(q.i * 8 + step, q.m, s.seed ^ 0x7a11) >>> 0, a = (h % 628) / 100, d = TRAIL.r[step] * (0.25 + ((h >>> 10) % 40) / 100);
  return [Math.round(c[0] + Math.cos(a) * d), Math.round(c[1] + Math.sin(a) * d)];
}
// Ce que vaut le signe r de la bête q : 'warm' il est de ce gîte-ci, 'left' il mène au suivant, 'cold' il ne dit plus rien, 'dead' elle n'est plus.
export function signState(s, q, r) {
  if (legendRec(s, q.i) !== q) return 'dead'; const c = legendDen(s, q);
  return r[3] === SIGN.den ? 'left' : Math.hypot(c[0] - r[0], c[1] - r[1]) <= TRAIL.far ? 'warm' : r[2] >= q.m * 24 ? 'left' : 'cold';
}
const ageFr = (h) => (h < 4 ? 'C\'est tout frais' : h < 16 ? 'C\'est de quelques heures' : h < 40 ? 'C\'est d\'hier' : `C'est vieux de ${Math.round(h / 24)} jours`);
const WHAT = ['', 'Une proie tuée net, à peine entamée', 'Du sang et du poil, une prise traînée jusqu\'ici', 'Quelqu\'un est tombé ici, et n\'a pas eu le temps de courir', 'Un gîte vide, la terre tassée par un grand corps'];

// Le héros idx examine le signe au plus près de (x, y). -> { ok, text, step? }
export function readSign(s, idx, x, y) {
  const f = signNear(s, x, y); if (!f) return { ok: false, text: 'La pluie a tout effacé.' };
  const { q, r } = f, lv = discLevel(s, idx, D.TRAQUE), sk = TRAIL.skill, st = signState(s, q, r), k = q.k, again = r[4] === 1, z0 = q.z, know = named(s, q) || (z0 && z0[4]) || lv >= sk[0] ? 1 : 0;
  const L = [know ? `${WHAT[r[3]] || LEGENDS[k].trace}. ${cap(`${r[3] === SIGN.den ? 'celui ' : ''}${whoIs(s, q, r[3] === SIGN.den)}`)}.` : 'Une grosse bête est passée ici.']; r[4] = 1;
  if (st === 'dead' || st === 'cold') {
    const old = Math.round((nowH(s) - r[2]) / 24); L.push(old > 0 ? `Piste froide : rien de neuf ici depuis ${old} jour${old > 1 ? 's' : ''}.` : 'La piste s\'arrête net.');
    if (st === 'dead' && s.day - q.d >= TRAIL.lost) { delete q.z; delete q.g; L.push('Plus un signe frais dans tout le pays : la bête est morte, ou loin.'); }
    if (!again) gainXp(s, idx, D.TRAQUE, TRAIL.xp >> 2); return { ok: true, text: L.join(' ') };
  }
  const c = legendDen(s, q);
  if (lv >= sk[1]) L.push(`${ageFr(nowH(s) - r[2])}. La piste part vers ${dirTo(r[0], r[1], c[0], c[1])}${lv >= sk[2] ? `, à ${Math.max(20, Math.round(Math.hypot(c[0] - r[0], c[1] - r[1]) / 5) * 10)} m environ` : ''}.${lv >= sk[2] && FAUNA[k] && FAUNA[k].night ? ' La bête ne sort que la nuit.' : ''}`);
  if (again) { if (z0) z0[4] |= know; return { ok: true, text: L.join(' ') }; }
  const was = z0 ? z0[2] : -1, more = lv >= sk[1] ? 1 : 0, left = r[3] === SIGN.den, step = left ? 1 + more : Math.min(TRAIL.r.length - 1, Math.max(was, 0) + 1 + more), at = around(s, q, step);
  q.z = [at[0], at[1], step, s.day, know]; gainXp(s, idx, D.TRAQUE, TRAIL.xp);
  L.push(left && was >= step ? 'La bête a changé de gîte : ta carte se corrige.' : step === was ? (Math.hypot(c[0] - r[0], c[1] - r[1]) <= TRAIL.r[2] ? 'Son gîte est tout près.' : 'La piste ramène au même gîte.') : `La traque se resserre : ${TRAIL.r[step] * 2} m à la ronde${z0 ? '' : ', c\'est marqué sur ta carte'}.`);
  return { ok: true, text: L.join(' '), step };
}

// Chaque minute : la bête elle-même, aperçue de près, remet la piste à jour.
export function glimpse(s) {
  const L = legendsOf(s); if (!L.length || s.playerIdx < 0) return 0; const p = getNpc(s, s.playerIdx, P); let k = 0;
  for (const q of L) { const n = getNpc(s, q.i, N); if (Math.hypot(n.gridX - p.gridX, n.gridY - p.gridY) > TRAIL.near) continue; q.z = [surfX(n.gridX), n.gridY, TRAIL.r.length - 1, s.day, 1]; k++; }
  return k;
}

// Carte et boussole (map_data.knownPlaces.more) : le cercle de chaque piste. ring : rayon en cases.
export function trailPlaces(s, out) {
  for (const q of trailsOf(s)) out.push({ x: q.z[0], y: q.z[1], kind: 'trail', name: trailName(s, q).slice(0, 24), icon: '◎', ring: TRAIL.r[q.z[2]] });
  return out;
}

// Quête « stalk » (q.key : espèce, q.tg : la bête). 0 en cours · 1 le héros l'a eue · 2 il sait qu'elle n'est plus, tuée par un autre.
export function stalkState(s, q) {
  if (legendRec(s, q.tg)) return 0; const T = dead(s).find((t) => t.i === q.tg);
  return !T ? 2 : T.h ? 1 : T.z ? 0 : 2;
}
// Le centre de la zone pour la boussole ; rien à suivre tant qu'on n'a pas de piste.
export function stalkAim(s, q) {
  const L = legendRec(s, q.tg), r = L || dead(s).find((t) => t.i === q.tg); if (L && !L.z && q.x !== undefined) openTrail(s, L, q.x, q.y, 1, q.day); // l'avis dit où sont les dernières traces
  const z = r && r.z; if (!z) return null;
  q.r = TRAIL.r[z[2]]; return { x: z[0], y: z[1], name: 'Traque : ' + trailName(s, r) };
}
export const stalkHint = (q) => (q.r ? `Le cercle de la carte : ${q.r * 2} m. Examine les signes, chaque trace fraîche le resserre.` : 'Demande autour de toi qui a vu ses traces.');
// Le héros apprend la fin de la bête d'espèce k (nouvelle, panneau) : sa piste s'éteint.
export function trailOver(s, k) { let n = 0; for (const T of dead(s)) if (T.k === k && !T.h) { T.kn = 1; if (T.z || T.g) { delete T.z; delete T.g; n++; } } return n; }
// Livre, page Légendes : ce que le héros sait des grandes bêtes, ses pistes d'abord, puis celles dont il connaît la fin. -> [{ t, end }]
export function beastLines(s) {
  const out = trailsOf(s).map((q) => ({ t: `${trailName(s, q)} : piste ouverte, ${TRAIL.r[q.z[2]] * 2} m à la ronde. ${q.z[4] ? cap(LEGENDS[q.k].look) + '.' : 'Tu ne sais pas encore ce que c\'est.'}`, end: 0 }));
  for (const T of dead(s).slice().reverse()) if (T.h || T.kn) { const e = LEGENDS[T.k].f ? 'e' : ''; out.push({ t: `${lgdCap(T.k)} : ${T.how === 'tame' ? 'dompté' + e : T.by < 0 ? 'mort' + e + ' sans chasseur' : `abattu${e} ${T.h ? 'sous tes yeux' : 'par d\'autres'}`}, jour ${T.d}${T.n ? `, après ${T.n} mort${T.n > 1 ? 's' : ''}` : ''}.`, end: 1 }); }
  return out;
}
