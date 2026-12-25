// www/src/livelihood.js — Métiers et foyers (pur, 0 DOM/Three/aléa). Chaque adulte d'un bourg a un vrai métier, lu dans ce qu'il est
// et là où il vit (paysan, fermier, meunier, forgeron, maçon, pêcheur, bûcheron, mineur, marchand, aubergiste, chasseur, prêtre, mage…),
// et son gage du soir en dépend : il sort de la caisse du bourg et tombe à presque rien quand le métier ne peut pas tourner (forge sans
// minerai, port pris par la glace, champs gelés, étals vides). Le foyer vit sur la marmite de celui qui gagne : enfants et conjoint au
// foyer mangent tant qu'il lui reste un sou. Qui n'a plus rien finit par mendier sur la place, puis perd son toit ; l'aumône vient de la
// bourse des voisins aisés, et il reprend son métier dès qu'il le peut. Le superflu se dépense au bourg : rien ne dort dans les bas de laine.
// Avant : 3 cuivres par jour pour tous, quel que soit le métier, et des familles ruinées sans que rien ne se passe.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { npcRole, deriveNpcLook } from './npc_look.js';
import { worldOf, frozen } from './climate.js';
import { townOf, townWage, townPay } from './economy.js';
import { wearOf, addWear, lotKey, ENTROPY } from './entropy.js';
import { MJ } from './mine_jobs.js';
import { TX, TX_JOBS } from './textile_jobs.js';
import { mineRuns, mineLine } from './mine.js';
import { lawOf } from './zone_law.js';

const FL = MATH_CAPS.FLAGS, N = {}, K = {}, E0 = Object.freeze({});
// Métier : [nom, gage d'été, gage d'hiver] en cuivres par jour (un repas coûte 1 cuivre, trois par jour).
export const TRADES = Object.freeze({ peasant: ['paysan', 4, 2], farmer: ['fermier', 5, 3], miller: ['meunier', 5, 4], smith: ['forgeron', 6, 6], mason: ['maçon', 5, 3],
  fisher: ['pêcheur', 4, 3], logger: ['bûcheron', 4, 5], miner: ['mineur', 5, 5], hunter: ['chasseur', 4, 4], groom: ['palefrenier', 4, 4], merchant: ['marchand', 5, 4],
  innkeeper: ['aubergiste', 5, 5], priest: ['prêtre', 4, 4], herbalist: ['herboriste', 4, 3], mage: ['mage', 4, 4], watch: ['milicien', 4, 4], scout: ['éclaireur', 4, 3],
  home: ['au foyer', 0, 0], beggar: ['mendiant', 0, 0], soldier: ['soldat', 0, 0], child: ['enfant', 0, 0], site: ['', 3, 2], ...MJ,
  mapper: ['cartographe', 4, 4], // il vit surtout de ses cartes (mapper.js)
  mayor: ['maire', 6, 6], court: ['de la cour', 0, 0], ...TX_JOBS,
  merc: ['mercenaire', 0, 0] }); // en dernier : le rang d'un métier est dans les sauvegardes ; sa solde vient de sa compagnie (merc_life.js)
// maire : gage de la caisse du bourg (mayor.js) ; la cour vit de sa bourse royale (royals.js) ; // MJ : piqueur, boiseur, herscheur, trieuse, porion, galibot (mine_jobs.js) // site : hors des bourgs, on vit comme avant de ce que le lieu rapporte
export const POOR = Object.freeze({ beg: 3, evict: 12, comfort: 26, alms: 2, study: 20 });
const LOT = new Map(), FARM = new Set(); // maison -> { T, l } ; maisons de ferme
for (const T of SETTLEMENTS) { for (const l of T.lots || []) LOT.set(lotKey(l), { T, l }); for (const f of T.farms || []) if (f.house) FARM.add(f.house.x * 4096 + f.house.y); }
const INN = /^tavern/, COURT = /^(king|consort|prince|dowager)$/, alive = (s, i) => i != null && i >= 0 && i < s.npcCount && !!(s.dv.getUint32(i * 64 + 32, true) & FL.ALIVE);
const plaza = (T) => [Math.round(T.x), Math.round(T.y) + 1];
export const lvOf = (s) => { const W = worldOf(s); return W.lv || (W.lv = { o: {} }); }; // o : gages restés dus par bourg (la colère vient de là, unrest.js)
const MARKETS = SETTLEMENTS.filter((t) => t.r > 0 && t.kind !== 'hamlet'), MK = new Map();
function market(p) { const k = p[0] * 4096 + p[1]; if (!MK.has(k)) { let b = -1, bd = 1e9; for (const t of MARKETS) { const d = Math.hypot(t.x - p[0], t.y - p[1]); if (d < bd) { bd = d; b = t.id; } } MK.set(k, b); } return MK.get(k); }
const townIdx = (e) => (e.town !== undefined && e.site === undefined && SETTLEMENTS[e.town] && SETTLEMENTS[e.town].r > 0 ? e.town : -1);

// Métier de l'habitant i, d'après son rôle, sa maison et ce que son bourg exploite. Stable d'un jour à l'autre tant que sa vie ne change pas.
export function tradeOf(s, i, n = getNpc(s, i, N), e = s.ext[i] || E0) {
  if (n.bitFlags & (FL.BEAST | FL.HOSTILE | FL.PLAYER)) return '';
  if (e.mj && MJ[e.mj] && (n.ageLife & 7) >= 2) return e.mj; // le coron : son poste à la mine (galibot dès onze ans)
  if ((n.ageLife & 7) < 3) return 'child';
  if (e.unit !== undefined) return 'soldier';
  const role = npcRole(n, e); if (role === 'beggar') return 'beggar';
  if (e.mp) return 'mapper';
  if (e.jt && TRADES[e.jt]) return e.jt; // commis chez un patron (boss.js) : le métier de son patron
  if (role === 'mayor' || role === 'merc') return role;
  if (COURT.test(role)) return 'court';
  if (e.tx && TRADES[e.tx]) return e.tx; // tisserand, teinturier, tailleur (textile_day.js)
  const tn = townIdx(e); if (tn < 0) return 'site';
  const T = SETTLEMENTS[tn], o = e.house ? LOT.get(e.house[0] * 4096 + e.house[1]) : null, shop = o ? o.l.loc || o.l.shop || '' : '', sp = T.spots || E0;
  if (role === 'smith') return 'smith';
  if (role === 'priest') return shop === 'herbalist' ? 'herbalist' : 'priest';
  if (role === 'scholar') return 'mage';
  if (role === 'hunter') return shop === 'stable' ? 'groom' : 'hunter';
  if (role === 'merchant') return INN.test(shop) ? 'innkeeper' : 'merchant';
  if (role === 'guard') return 'watch';
  if (role !== 'farmer') return role === 'scout' ? 'scout' : 'peasant';
  if (shop === 'mill') return 'miller';
  if (e.house && FARM.has(e.house[0] * 4096 + e.house[1])) return 'farmer';
  if (o && e.work && e.spouse != null && e.work[0] === o.l.door[0] && e.work[1] === o.l.door[1] && alive(s, e.spouse)) return 'home'; // tient la maison tant que l'autre gagne
  const h = hash2D(n.entityId | 0, 53, 9) % 6;
  if (sp.harbor && h < 2) return 'fisher';
  if (sp.lumber && h >= 2 && h < 4) return 'logger';
  if (sp.mine && h >= 2) return 'miner';
  if (T.walls && T.walls.length && h === 5) return 'mason';
  return 'peasant';
}
export const tradeName = (s, i) => (TRADES[tradeOf(s, i)] || TRADES.site)[0];

// Le métier peut-il tourner aujourd'hui dans ce bourg ? 1 = oui, sinon la part du gage qui reste (0 à 0,5).
export function tradeRuns(s, key, tn) {
  const t = townOf(s, tn); if (!t) return 1; const g = t.g;
  if (key === 'smith') return (g[7] >= 2 || g[8] >= 1) && g[5] >= 1 ? 1 : 0.2;
  if (key === 'miller') return g[0] >= 2 ? 1 : 0.2;
  if (key === 'innkeeper') return g[4] >= 1 || g[1] >= 2 ? 1 : 0.4;
  if (key === 'merchant') return g[4] + g[6] + g[9] + g[10] >= 6 && t.want < 2 ? 1 : 0.4;
  if (key === 'fisher') return frozen(s) ? 0 : 1;
  if (MJ[key]) return mineRuns(s, tn);
  if (key === 'tailor' || key === 'dyer') return g[key === 'tailor' ? 10 : 11] >= 1 ? 1 : 0.4; // sans étoffe, sans plantes, l'atelier dort
  if (key === 'mason') return g[6] >= 0.5 && wornLot(s, tn) ? 1 : 0.4;
  return 1;
}
function wornLot(s, tn) { // maison la plus abîmée du bourg qu'on peut encore sauver
  let best = 0, bw = 0;
  for (const [key, o] of LOT) { if (o.T.id !== tn) continue; const w = wearOf(s, key); if (w > bw && w < ENTROPY.ruin) { bw = w; best = key; } }
  return best;
}

// Gage dû ce soir à l'habitant i (cuivres), 0 pour qui ne vit pas d'un gage du bourg (soldat payé par le roi, employé du héros, mendiant…).
export function wageDue(s, i, n, e, tn, winter) {
  if (n.bitFlags & FL.EMPLOYEE) return 0; // payé par son maître (domain.js)
  const key = tradeOf(s, i, n, e), T = TRADES[key]; if (!T || !T[1]) return 0;
  const base = T[winter ? 2 : 1] * tradeRuns(s, key, tn);
  return Math.max(0, Math.round(e.jt ? base * 0.6 : key === 'smith' && n.level < 5 ? base / 2 : base)); // l'apprenti touche demi-gage ; le commis d'un patron, 6 sur 10 (boss.JOB.hand)
}
// Le soir (needs.js) : verse le gage depuis la caisse du bourg ; ce que la caisse n'a pas pu payer reste dû et se sait.
export function wagePay(s, i, n, e, tn, winter) {
  const due = wageDue(s, i, n, e, tn, winter), paid = due > 0 ? townWage(s, tn, due) : 0;
  if (paid < due) { const o = lvOf(s).o; o[tn] = (o[tn] || 0) + due - paid; }
  return paid;
}
// Qui tient la marmite de l'habitant i ? L'enfant dépend d'un parent vivant, le conjoint au foyer de l'autre. -1 = personne.
export function providerOf(s, i, n, e) {
  if ((n.ageLife & 7) < 3) { for (const j of e.parents || [e.kin]) if (alive(s, j)) return j; return -1; }
  return e.spouse != null && alive(s, e.spouse) && tradeOf(s, i, n, e) === 'home' ? e.spouse : -1;
}
// Marmite du foyer (needs.js) : celui qui gagne nourrit ses personnes à charge, un cuivre par jour et par bouche au lieu de trois
// repas d'auberge. Retourne son index tant qu'il lui reste un sou, sinon -1 (chacun se débrouille).
export function potOf(s, i, n, e) { const p = providerOf(s, i, n, e); return p >= 0 && getNpc(s, p, K).copper >= 1 ? p : -1; }

function ruin(s, i, n, e, T) { // plus un sou depuis des jours : il va tendre la main sur la place
  e.w0 = e.work || null; e.j0 = e.job || ''; e.job = 'beggar'; if (s.rt) s.rt[i] = null;
  const p = plaza(T), a = (hash2D(i, 71, s.seed) >>> 0) % 8; e.work = [p[0] + [2, 2, 0, -2, -2, -2, 0, 2][a], p[1] + [0, 2, 2, 2, 0, -2, -2, -2][a]]; e.wf = p;
  s.events.push({ t: 'ruin', idx: i, town: T.id, tick: s.tick });
}
// Le mendiant i retrouve une place : son ancien métier, ou celui qu'on lui donne (`job`, `work`).
export function recover(s, i, job, work) {
  const e = s.ext[i]; if (!e || e.job !== 'beggar') return false;
  if (job !== undefined) e.job = job; else if (e.j0) e.job = e.j0; else delete e.job;
  e.work = work || e.w0 || e.work; delete e.w0; delete e.j0; delete e.poor; if (s.rt) s.rt[i] = null;
  s.events.push({ t: 'recover', idx: i, town: e.town, tick: s.tick });
  return true;
}
function evict(s, i, e, T) { // il n'a plus de toit : la maison reste vide, lui et les siens dorment près du feu de la place
  const k = e.house[0] * 4096 + e.house[1], p = plaza(T);
  for (let j = 0; j < s.npcCount; j++) { const x = s.ext[j]; if (!x || !x.house || x.house[0] * 4096 + x.house[1] !== k || !alive(s, j)) continue; delete x.house; x.home = [p[0] + (j % 3) - 1, p[1] + 2 + (j % 2)]; if (s.rt && s.rt[j]) s.rt[j] = null; }
  s.events.push({ t: 'evict', idx: i, town: T.id, x: k >> 12, y: k & 4095, tick: s.tick });
}

// Chaque aube, après l'économie des bourgs : dépenses du superflu, misère et aumône, ouvrage du maçon, étude des mages. Retourne
// le compte du jour { poor, beggars, homeless } par bourg : { id: [fauchés, mendiants, sans-toit] }.
export function stepLivelihoodDay(s) {
  const out = {}, rich = {}, beg = [], masters = {}, o = lvOf(s).o, mouths = {}, up = {}, gone = {};
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || !alive(s, i)) continue; const p = providerOf(s, i, getNpc(s, i, K), e); if (p >= 0) mouths[p] = (mouths[p] | 0) + 1; }
  for (const k in o) { o[k] = Math.round(o[k] * 0.6); if (!o[k]) delete o[k]; } // une dette de gages s'oublie en quelques jours une fois payée
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || i === s.playerIdx || e.follow) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.HOSTILE) || (n.ageLife & 7) < 3) continue;
    const key = tradeOf(s, i, n, e);
    if (key === 'mage') study(s, i, n, e, masters);
    const tn = townIdx(e), ease = POOR.comfort + 8 * (mouths[i] | 0); // de quoi passer l'hiver avec les siens ; au-delà, le superflu se dépense (taverne, étoffes, chandelles)
    if (n.copper > ease) { const sp = Math.max(1, (n.copper - ease) >> 2), at = tn >= 0 ? tn : market(e.work || [n.gridX, n.gridY]); if (at >= 0) { setNpc(s, i, { copper: n.copper - sp }); townPay(s, at, sp); n.copper -= sp; } } // hors des bourgs : on achète au marché le plus proche
    if (tn < 0) continue;
    const T = SETTLEMENTS[tn], c = out[tn] || (out[tn] = [0, 0, 0]), dep = providerOf(s, i, n, e) >= 0;
    if (key === 'mason' && tradeRuns(s, key, tn) === 1) { const lot = wornLot(s, tn), t = townOf(s, tn); if (lot) { t.g[6] = Math.round((t.g[6] - 0.5) * 10) / 10; addWear(s, lot, -ENTROPY.mend - 1); } }
    if (!rich[tn] || n.copper > rich[tn][1]) { if (key !== 'beggar') rich[tn] = [i, n.copper]; }
    if (key === 'beggar') { beg.push(i); c[1]++; if (!e.house) c[2]++; }
    if (key === 'home' && dep && getNpc(s, e.spouse, K).copper < POOR.beg * 2) { e.work = T.farms && T.farms.length ? [Math.round(T.farms[i % T.farms.length].x), Math.round(T.farms[i % T.farms.length].y)] : plaza(T); e.hw = 1; if (s.rt) s.rt[i] = null; s.events.push({ t: 'towork', idx: i, town: tn, tick: s.tick }); continue; } // la bourse du foyer se vide : l'autre part aux champs
    if (e.hw && e.house && alive(s, e.spouse) && getNpc(s, e.spouse, K).copper > POOR.comfort * 2) { e.work = LOT.get(e.house[0] * 4096 + e.house[1]).l.door; delete e.hw; if (s.rt) s.rt[i] = null; } // l'aisance revenue, on retourne tenir la maison
    if (dep || key === 'soldier') continue;
    if (n.copper < 1 && n.hunger > 110) { e.poor = (e.poor | 0) + 1; c[0]++; } else if (e.poor && key !== 'beggar' && n.copper >= 3) delete e.poor;
    if (key !== 'beggar' && (e.poor | 0) >= POOR.beg && !(n.bitFlags & FL.EMPLOYEE)) { ruin(s, i, n, e, T); beg.push(i); c[1]++; }
  }
  for (const i of beg) { // l'aumône : le plus aisé du bourg donne de sa bourse ; à la longue, plus de toit ; un métier qui reprend le relève
    const e = s.ext[i], n = getNpc(s, i, N), tn = e.town, T = SETTLEMENTS[tn], r = rich[tn];
    if (r && r[1] > POOR.comfort / 2 + POOR.alms) { r[1] -= POOR.alms; setNpc(s, r[0], { copper: r[1] }); setNpc(s, i, { copper: n.copper + POOR.alms }); n.copper += POOR.alms; }
    e.poor = Math.min(99, (e.poor | 0) + 1);
    if (e.house && e.poor >= POOR.evict) evict(s, i, e, T);
    else if (!e.house && e.poor >= POOR.evict + 6 && !gone[tn] && T.kind !== 'city' && T.kind !== 'town') { const D = exodus(s, T); if (D) { gone[tn] = 1; e.nat ??= tn; e.town = D.id; delete e.w0; e.j0 = ''; const p = plaza(D); e.hearth = p; e.wf = p; e.work = [p[0] + (i % 5) - 2, p[1] + 3]; e.home = [p[0] + (i % 3) - 1, p[1] + 4]; if (s.rt) s.rt[i] = null; s.events.push({ t: 'exodus', idx: i, from: tn, town: D.id, tick: s.tick }); continue; } } // sans toit ni travail au village : il part tendre la main à la ville
    const old = e.j0 === 'merchant' ? 'merchant' : tradeOf(s, i, n, { ...e, job: e.j0 || undefined, work: e.w0 || e.work }), t = townOf(s, tn), pay = TRADES[old] ? TRADES[old][s.season === 1 ? 2 : 1] : 0;
    if (e.poor >= POOR.beg + 2 && tradeRuns(s, old, tn) === 1 && pay >= 3 && t && t.c >= pay * 10 && !up[tn]) { up[tn] = 1; recover(s, i); } // un métier qui reprend et une caisse qui paie : il retourne au travail (un par bourg et par jour)
  }
  return out;
}

function exodus(s, T) { // la ville la plus proche dont la caisse paie encore ses gens (la capitale à défaut) ; un pays gâté ou aux mains des bandes paraît plus loin (zone_law.js)
  let D = null, bd = 1e9;
  for (const U of SETTLEMENTS) { if (U.id === T.id || !(U.kind === 'city' || U.kind === 'town')) continue; const t = townOf(s, U.id), d = Math.hypot(U.x - T.x, U.y - T.y) / lawOf.at(s, U.zone).way; if (t && t.c > t.pop * 8 && d < bd) { bd = d; D = U; } }
  return D || (T.id ? SETTLEMENTS[0] : null);
}

// Le mage apprend : en ville auprès d'un maître plus savant (il lui paie l'écolage, et progresse deux fois plus vite, jusqu'au niveau
// du maître) ; à l'écart du monde, seul et sans le sou, il va plus lentement mais plus loin.
function study(s, i, n, e, masters) {
  const tn = townIdx(e), k = tn < 0 ? 's' + (e.site || '') : tn, m = masters[k];
  if (!m || n.level > m[1]) masters[k] = [i, n.level];
  const taught = tn >= 0 && m && m[1] > n.level && alive(s, m[0]), cap = tn < 0 ? 16 : taught ? m[1] : 9;
  if (taught && n.copper >= 1) { setNpc(s, i, { copper: n.copper - 1 }); setNpc(s, m[0], { copper: getNpc(s, m[0], K).copper + 1 }); }
  e.st = (e.st | 0) + (taught ? 2 : 1);
  if (e.st >= POOR.study) { e.st = 0; if (n.level < cap) { setNpc(s, i, { level: n.level + 1 }); s.events.push({ t: 'study', idx: i, level: n.level + 1, tick: s.tick }); } }
}

// Ce qu'un habitant dit de sa vie : métier, gage du jour, et ce qui l'empêche de travailler.
export function tradeLine(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || E0, key = tradeOf(s, i, n, e), T = TRADES[key], tn = townIdx(e); if (!T || !T[0]) return '';
  if (key === 'beggar') return e.house ? 'Je n\'ai plus un sou. Je tends la main en attendant mieux.' : 'Je n\'ai plus ni sou ni toit. Je dors près du feu de la place.';
  if (key === 'home') { const j = e.spouse, q = j != null ? getNpc(s, j, {}) : null; return `Je tiens la maison : on vit sur ce que rapporte ${!q ? 'la famille' : deriveNpcLook.sexOf(q, s.ext[j]) ? 'ma femme' : 'mon mari'}.`; }
  if (MJ[key]) return mineLine(s, i); // le poste à la mine, et ce qui ne va pas au carreau (mine.js)
  if (key === 'soldier' || key === 'child' || tn < 0) return '';
  const due = wageDue(s, i, n, e, tn, s.season === 1), runs = tradeRuns(s, key, tn);
  const why = { smith: 'la forge n\'a plus de minerai ni de charbon', miller: 'le grenier est vide', innkeeper: 'plus rien à servir', merchant: 'les étals sont vides', fisher: 'le port est pris par la glace', mason: 'pas de planches, pas de chantier', ...TX.why }[key];
  return `Je suis ${T[0]}. ` + (runs < 1 ? `Je ne gagne presque rien : ${why}.` : `Ça me fait ${due} cuivre${due > 1 ? 's' : ''} par jour${(lvOf(s).o[tn] | 0) > 4 ? ', quand la caisse du bourg peut payer' : ''}.`);
}
