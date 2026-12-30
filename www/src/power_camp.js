// www/src/power_camp.js — Un camp est un acteur (pur, 0 DOM/Three/aléa). Bûcherons, pêcheurs, chasseurs, rouliers et mineurs isolés
// travaillent pour un bourg, leur patron : c'est lui qui paie leur bois ou leur minerai. Quand la faim, les gages dus, une caisse vide ou une réserve
// que personne ne vient chercher font monter la grogne, le camp fait ses comptes : si un bourg voisin paie mieux, il change de patron ; sinon il
// croise les bras. Une grève, c'est une réserve qu'on ne vend plus et une hache qui ne travaille plus : la planche manque au bourg quelques jours plus
// tard, et la chaîne (power_need) le dit. Le patron cède s'il a de quoi (une prime tirée de sa vraie caisse, dans les vraies bourses du camp).
// État : s.w.pw.cm = { lieu: [patron, grogne 0-100, grève jusqu'au jour (0 : non), jours de calme] } ; un camp tranquille n'y figure pas.
import { getNpc, setNpc } from './state.js';
import { townOf, townWage, goodPrice } from './economy.js';
import { nearOf, warm, WHY } from './amity.js';
import { haltsOf } from './cart_halt.js';
import { farmPlaces, haulLeft, workRate } from './farm_haul.js';
import { mineOffer } from './mine_trade.js';
import { goodOf, stepMinesDay } from './mine.js';
import { pwOf, pwCheck, campsOf, campOf, crewOf, mineAt } from './power.js';
import { chainOf, daysOf, lackOf } from './power_need.js';
import { chiefMind } from './chief.js';
import { herald, PN } from './power_lines.js';

const N = {}, clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
export const CAMP = Object.freeze({ boil: 60, strike: 8, bonus: 5, better: 1.25, purse: 60, calm: 4, after: 30, full: 50, thrive: 20, men: 5, wear: 0.02, bare: 0.5 });
const NEED = { lumber: 9, hunt: 9, fisher: 6 }; // ce que le patron fournit : haches, couteaux ; planches pour les barques. Sans cela, on travaille à moitié
export const bareOf = (s, id) => { const c = campOf(id), k = c && !c.mine ? NEED[c.kind] : undefined, t = k === undefined ? null : townOf(s, patronOf(s, id)); return t && t.g[k] < 1 ? [k] : []; };
export const goodsOf = (c) => (c.mine ? [goodOf(mineAt(c.id))] : { lumber: [5, 6], fisher: [3], hunt: [2, 10], nomad: [10, 11] }[c.kind] || []);

// Le bourg patron d'un camp : le plus proche au départ, puis celui qu'il s'est choisi.
const FIRST = {};
const first = (c) => (FIRST[c.id] ??= c.mine ? mineAt(c.id).tutor : (farmPlaces().find((p) => p.key === c.key) || { town: -1 }).town);
export function patronOf(s, id) { const c = campOf(id), m = s.w && s.w.pw && s.w.pw.cm && s.w.pw.cm[id]; return m ? m[0] : c ? first(c) : -1; }
const recOf = (s, c) => { const P = pwOf(s), M = P.cm || (P.cm = {}); return M[c.id] || (M[c.id] = [first(c), 0, 0, 0]); };
export const onStrike = (s, id) => { const m = s.w && s.w.pw && s.w.pw.cm && s.w.pw.cm[id]; return !!m && m[2] >= s.day; };
// Les porteurs suivent le patron du monde s (listes par graine, partagées par tous les mondes : à refaire à l'installation) ; les arrêts des attelages le
// demandent (haltsOf.town) : leur liste se refait dès qu'une route change.
export function applyPatrons(s) {
  for (const c of campsOf()) { const f = first(c), t = patronOf(s, c.id); const p = farmPlaces().find((q) => q.key === c.key); if (p) p.town = t; if (c.mine && f >= 0) mineAt(c.id).tutor = t; }
}

// Ce que l'équipe a sur le cœur : [points, raison]. La raison se dit telle quelle.
export function gripeOf(s, c, crew = crewOf(s, c.id)) {
  if (crew.length < 2) return [-CAMP.calm, '']; let hun = 0, owed = 0; for (const i of crew) { hun += getNpc(s, i, N).hunger; owed += (s.ext[i].owed | 0); }
  const T = townOf(s, patronOf(s, c.id)), k = goodsOf(c)[0]; hun /= crew.length;
  if (hun > 130) return [9, 'on a faim']; if (owed > crew.length * 4) return [7, 'on nous doit nos gages'];
  const bare = bareOf(s, c.id)[0]; if (bare !== undefined) return [4, bare === 6 ? 'on nous laisse sortir sur des barques percées' : 'on nous laisse travailler avec des manches cassés'];
  if (T && T.c < 12) return [6, 'la caisse du bourg est vide']; if (!c.mine && haulLeft(s, c.site, k) >= CAMP.full && haulLeft(s, c.site, k) < 1e6) return [4, 'personne ne vient chercher ce qu\'on fait'];
  if (T && goodPrice(s, patronOf(s, c.id), k) < goodPrice.base(k) * 0.6) return [3, 'on nous paie trois fois rien'];
  return [-CAMP.calm, ''];
}
function bidder(s, c, now, m) { // un bourg voisin du patron qui paie mieux, et qui a de quoi ; l'avare part pour trois fois rien, l'homme de parole pour une vraie différence
  const k = goodsOf(c)[0], p0 = goodPrice(s, now, k); let best = -1, bp = p0 * (CAMP.better + (m.purse >= 2 ? -0.13 : 0) + (m.word >= 3 ? 0.2 : 0));
  for (const b of nearOf(now)) { const t = townOf(s, b), p = goodPrice(s, b, k); if (t && t.c >= CAMP.purse && p > bp && !(bidder.no && bidder.no(s, b, c.id))) { bp = p; best = b; } } return best;
}
// Le camp passe au bourg b : ses arrêts, ses porteurs, son mulet changent de porte.
export function swear(s, id, b, gift = 0) {
  const c = campOf(id), m = c && recOf(s, c); if (!m || m[0] === b || !townOf(s, b)) return false; const a = m[0]; m[0] = b; m[1] = 20; m[2] = 0; m[3] = 0; applyPatrons(s);
  if (a >= 0) warm(s, a, b, gift ? -12 : -6, WHY.rival); if (swear.on && a >= 0) swear.on(s, id, a, b); herald(s, PN.patron, [id, b, a], b, 1); s.events.push({ t: 'camp', k: 'patron', camp: id, from: a, to: b, tick: s.tick }); return true;
}
// Verser une prime au camp, tirée de la caisse du bourg t : la grogne retombe. Rend ce qui a été payé.
export function bonus(s, id, t, coins) { const L = crewOf(s, id); if (!L.length) return 0; const paid = t >= 0 ? townWage(s, t, coins) : coins, each = Math.floor(paid / L.length); for (const i of L) setNpc(s, i, { copper: getNpc(s, i, N).copper + each }); return paid; }

// Un jour dans les camps : la grogne monte ou retombe ; à bout, on change de patron, sinon on s'arrête ; le patron cède s'il le peut.
export function campDay(s) {
  const out = []; if (!s.w || !s.w.eco) return out;
  for (const c of campsOf()) {
    const crew = crewOf(s, c.id), use = NEED[c.kind], P = use === undefined || c.mine ? null : townOf(s, patronOf(s, c.id)); if (P && crew.length) P.g[use] = Math.max(0, Math.round((P.g[use] - crew.length * CAMP.wear) * 100) / 100); const [d, why] = gripeOf(s, c, crew), old = pwOf(s).cm && pwOf(s).cm[c.id]; if (d <= 0 && !old) continue; if (!(patronOf(s, c.id) >= 0)) continue;
    const m = recOf(s, c), q = chiefMind(s, c.id), boil = CAMP.boil + (q.word >= 3 ? 12 : 0) - q.war * 5; m[1] = clamp(m[1] + d); m[3] = d > 0 ? 0 : Math.min(99, m[3] + 1); // le meneur loyal retient ses hommes, l'âpre les pousse
    if (m[2] >= s.day) { // en grève : le patron paie, ou l'on tient jusqu'au bout
      const T = townOf(s, m[0]), ask = crew.length * CAMP.bonus; if (T && T.c >= ask * 2.5 && (campDay.yield ? campDay.yield(s, m[0], c.id) : true)) { bonus(s, c.id, m[0], ask); m[2] = 0; m[1] = 10; herald(s, PN.settle, [c.id, m[0]], m[0], 0); s.events.push({ t: 'camp', k: 'settle', camp: c.id, to: m[0], c: ask, tick: s.tick }); out.push([c.id, 'settle']); } else if (m[2] === s.day) { m[2] = 0; m[1] = CAMP.after; }
    } else if (m[1] >= boil && crew.length >= 2) {
      const b = bidder(s, c, m[0], q); if (b >= 0) { swear(s, c.id, b); out.push([c.id, 'patron', b]); } else { m[2] = s.day + CAMP.strike; herald(s, PN.strike, [c.id, m[0]], m[0], 1); s.events.push({ t: 'camp', k: 'strike', camp: c.id, to: m[0], why, tick: s.tick }); out.push([c.id, 'strike']); }
    }
    if (!m[1] && !m[2] && m[0] === first(c) && m[3] > CAMP.thrive) delete pwOf(s).cm[c.id]; // tranquille depuis longtemps : rien à retenir
  }
  if (pwOf(s).cm && !Object.keys(pwOf(s).cm).length) delete pwOf(s).cm; return out;
}
// Un camp nourri, calme et nombreux veut devenir un village : le chantier le lit (fil construction : LINK). -> true quand il est mûr.
export const thrives = (s, id) => { const c = campOf(id), m = s.w && s.w.pw && s.w.pw.cm && s.w.pw.cm[id]; return !!c && crewOf(s, id).length >= CAMP.men && !(m && (m[1] > 10 || m[2] >= s.day)) && daysOf(s, patronOf(s, id)) >= 6; };

// Crochets : une grève arrête le travail et ferme la réserve ; elle se lit dans la chaîne des pénuries.
export function installCamps(s) {
  haltsOf.town = (s2, st) => { const t = patronOf(s2, 100 + st.i); return t >= 0 ? t : st.town; }; haulLeft.shut = onStrike; mineOffer.shut = onStrike; stepMinesDay.halt = onStrike; workRate.halt = (s2, key) => { const c = key[0] === 's' ? campOf(100 + +key.slice(1)) : null; return !!c && onStrike(s2, c.id); };
  workRate.tools = (s2, j) => (bareOf(s2, 100 + j).length ? CAMP.bare : 1); lackOf.camp = bareOf; if (!chainOf.local.includes(strikeLink)) chainOf.local.push(strikeLink, bareLink); applyPatrons(s);
}
function bareLink(s, id, k) { const b = bareOf(s, id)[0]; return b !== undefined && b !== k ? ['tools', id, b, patronOf(s, id)] : null; }
function strikeLink(s, id) { return onStrike(s, id) ? ['strike', id] : null; }
(pwCheck.more || (pwCheck.more = [])).push((s, P) => { for (const k in P.cm || {}) { const m = P.cm[k]; if (!campOf(+k) || m.length !== 4 || !(m[1] >= 0 && m[1] <= 100) || !(m[0] >= 0 && m[0] < 100)) return 'camp mal formé : ' + k + ' ' + JSON.stringify(m); } return ''; });
