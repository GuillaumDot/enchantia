// www/src/clans.js — Dans un bourg, cinq clans (pur, 0 DOM/Three/aléa) : les marchands (et leurs ateliers), les paysans, le temple, la garde, le
// petit peuple. Chacun a de 0 à 100 d'humeur envers le maire, qui glisse chaque jour vers ce que lui vaut l'état réel du bourg : ventres, bourses,
// charrettes, champs, corvées, gages, routes, guerre. Un clan fâché agit : les marchands détournent leurs charrettes, les paysans travaillent moins,
// le temple prêche contre le maire et le peuple gronde (colère du bourg, unrest.js), la garde ferme les yeux (contrebande, espions). Chacun a un
// meneur vivant, qui dit ce qu'il veut et demande un décret (decree.js). État : s.w.pw.cl = { bourg: [marchands, paysans, temple, garde, peuple] }.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { townOf, goodPrice, stepEconomyDay } from './economy.js';
import { tradeOf, lvOf } from './livelihood.js';
import { stepCarts } from './caravan.js';
import { grievances } from './unrest.js';
import { townPlight } from './causes.js';
import { townIds, tiesWith } from './amity.js';
import { transientOf } from './climate.js';
import { pwOf, pwCheck } from './power.js';
import { daysOf } from './power_need.js';

const FL = MATH_CAPS.FLAGS, N = {}, clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
export const CLAN = Object.freeze({ base: 55, ease: 6, angry: 30, warm: 70, slack: 0.85, shun: 0.65, preach: 5, growl: 7 }); // fond, part du chemin faite en un jour, seuils, champs mal tenus, charrettes détournées, poids dans la colère du bourg
export const CLAN_FR = Object.freeze(['les marchands', 'les paysans', 'le temple', 'la garde', 'le petit peuple']);
const OF = { merchant: 0, innkeeper: 0, smith: 0, farmer: 1, peasant: 1, miller: 1, fisher: 1, hunter: 1, groom: 1, logger: 1, priest: 2, herbalist: 2, mage: 2, watch: 3, soldier: 3, scout: 3 };
export function clanOf(s, i) { const e = s.ext[i] || {}, t = tradeOf(s, i); return !t || t === 'child' || t === 'mayor' || t === 'court' || e.site !== undefined ? -1 : OF[t] ?? (e.tx ? 0 : 4); }

// Les clans du bourg id ce jour : [{ n (membres), lead (meneur : le plus écouté) } × 5], recensés une fois par jour. Un carrefour (r 0) a des gardes
// et des marchands mais ni maire ni clans : cinq clans vides, jamais une liste vide (le garde du Carrefour des Pendus plantait le dialogue).
const NONE = Object.freeze(CLAN_FR.map(() => Object.freeze({ n: 0, lead: -1, v: -1 })));
export function clansIn(s, id) {
  const W = transientOf(s); if (!W.cln || W.cln.d !== s.day) {
    const M = {}; for (const t of townIds()) M[t] = CLAN_FR.map(() => ({ n: 0, lead: -1, v: -1 }));
    for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || !M[e.town] || i === s.playerIdx || e.follow) continue; const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.PRISON | FL.HOSTILE)) continue; const c = clanOf(s, i); if (c < 0) continue; const q = M[e.town][c], v = n.esteem * 2 + n.level * 5 + Math.min(40, n.copper / 4) + (n.ageLife & 7) * 6; q.n++; if (v > q.v) { q.v = v; q.lead = i; } }
    W.cln = { d: s.day, M };
  }
  return W.cln.M[id] || NONE;
}
export const moodsOf = (s, id) => (s.w && s.w.pw && s.w.pw.cl && s.w.pw.cl[id]) || CLAN_FR.map(() => CLAN.base);

// Ce qui pèse sur l'humeur d'un clan : [[points, raison]…]. clanWhy.more : décrets, guerres, parjures (f(s, id, c, add)).
export function clanWhy(s, id, c) {
  const L = [], add = (v, w) => { if (v) L.push([v, w]); }, t = townOf(s, id); if (!t) return L; const pop = Math.max(1, t.pop | 0), owed = (lvOf(s).o || {})[id] | 0;
  if (c === 0) { const W = tiesWith(s, id), vol = W.reduce((a, x) => a + x.vol, 0); add(Math.min(18, Math.round(vol / pop / 6)), 'les affaires marchent'); add(vol < pop * 4 ? -10 : 0, 'les charrettes se font rares'); add(-8 * W.filter((x) => x.ban).length, 'des marchés nous sont fermés'); add(t.c < 10 ? -6 : 0, 'la caisse est vide'); }
  if (c === 1) { add((t.y ?? 1) < 0.7 && s.season !== 1 ? -12 : 0, 'les champs sont mal tenus'); add(t.g[9] < 1 ? -12 : 0, 'il n\'y a plus d\'outils'); add(goodPrice(s, id, 0) < goodPrice.base(0) * 0.65 ? -6 : 0, 'le grain ne vaut plus rien'); add(t.g[0] > pop * 4 ? 8 : 0, 'le grenier est plein'); }
  if (c === 2) { add(t.want >= 2 ? -8 : 0, 'des ventres vides à la porte du temple'); add(t.want ? 0 : 5, 'chacun mange'); }
  if (c === 3) { const p = townPlight(s, id).filter((x) => x.kind === 'band' || x.kind === 'gang').length; add(owed > pop / 2 ? -14 : 0, 'les gages ne sont pas payés'); add(-5 * Math.min(2, p), 'on nous envoie seuls contre des bandes'); add(t.c > pop * 15 ? 6 : 0, 'la solde tombe'); }
  if (c === 4) { add(t.want >= 4 ? -20 : t.want >= 2 ? -11 : 0, 'on a faim'); add(t.cold >= 2 ? -12 : 0, 'on a froid'); add(owed > pop ? -8 : 0, 'on nous doit nos gages'); add(goodPrice(s, id, 1) > goodPrice.base(1) * 2 ? -8 : 0, 'le pain est hors de prix'); add(daysOf(s, id) > 8 ? 8 : 0, 'le pain ne manque pas'); }
  for (const f of clanWhy.more) f(s, id, c, add); return L;
}
clanWhy.more = [];
// Le plus lourd grief du clan c (texte), '' s'il n'en a pas.
export const gripe = (s, id, c) => { const L = clanWhy(s, id, c).filter((x) => x[0] < 0).sort((a, b) => a[0] - b[0]); return L.length ? L[0][1] : ''; };

// Un jour passe : chaque humeur fait un pas vers son fond du jour. Rend les clans qui viennent de basculer : [[bourg, clan, 1 fâché | 0 calmé]].
export function clansDay(s) {
  const P = pwOf(s), C = P.cl || (P.cl = {}), out = [];
  for (const id of townIds()) {
    const m = C[id] || (C[id] = CLAN_FR.map(() => CLAN.base)), K = clansIn(s, id);
    for (let c = 0; c < 5; c++) { if (!K[c].n) { m[c] = CLAN.base; continue; } const to = clamp(CLAN.base + clanWhy(s, id, c).reduce((a, x) => a + x[0], 0)), v0 = m[c], d = to - v0; m[c] = clamp(v0 + Math.sign(d) * Math.max(d ? 1 : 0, Math.round(Math.abs(d) / CLAN.ease))); if (v0 >= CLAN.angry && m[c] < CLAN.angry) out.push([id, c, 1]); else if (v0 < CLAN.angry && m[c] >= CLAN.angry) out.push([id, c, 0]); }
  }
  for (const [id, c, bad] of out) if (bad) s.events.push({ t: 'clan', k: 'angry', town: id, clan: c, tick: s.tick }); return out;
}
export const nudge = (s, id, c, d) => { const P = pwOf(s), m = P.cl && P.cl[id]; if (m) m[c] = clamp(m[c] + d); return m ? m[c] : 0; }; // un geste (décret, don du héros) compte tout de suite
export const sour = (s, id, c) => moodsOf(s, id)[c] < CLAN.angry;

// Crochets : ce que fait un clan fâché.
export function installClans() {
  if (!(stepCarts.bias || {}).clan) { const f0 = stepCarts.bias, f = (s, c, T, U) => (f0 ? f0(s, c, T, U) : 1) * (sour(s, U.id, 0) ? CLAN.shun : 1); f.clan = 1; f.base = f0; stepCarts.bias = f; }
  if (!(stepEconomyDay.yield || {}).clan) { const y0 = stepEconomyDay.yield, y = (s, t, i) => (y0 ? y0(s, t, i) : 1) * (sour(s, t, 1) ? CLAN.slack : 1) * (stepEconomyDay.yield.law ? stepEconomyDay.yield.law(s, t) : 1); y.clan = 1; stepEconomyDay.yield = y; }
  if (!(grievances.feud || {}).clan) { const g0 = grievances.feud, g = (s, id) => (g0 ? g0(s, id) : 0) + (sour(s, id, 2) ? CLAN.preach : 0) + (sour(s, id, 4) ? CLAN.growl : 0); g.clan = 1; grievances.feud = g; }
}
(pwCheck.more || (pwCheck.more = [])).push((s, P) => { for (const id in P.cl || {}) { const m = P.cl[id]; if (m.length !== 5 || m.some((v) => !(v >= 0 && v <= 100))) return 'clans mal formés : ' + id + ' ' + JSON.stringify(m); } return ''; });
