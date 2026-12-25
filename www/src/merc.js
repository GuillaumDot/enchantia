// www/src/merc.js — Les compagnies de mercenaires (pur, 0 DOM/Three ; aléa : hachage). Une compagnie est un groupe du registre des causes
// (ext.grp, fiche s.w.cz.g[gid] de nature « merc » : bourse c, vivres f), faite de vrais gens : des vétérans que plus personne ne paie, puis
// des volontaires sans attaches et des déserteurs. Elle n'a ni bourg ni roi : elle campe, compte sa bourse, et se vend au plus offrant selon
// ce qui manque au pays (merc_need.js dit qui a besoin d'épées, merc_bid.js tient les enchères, merc_work.js exécute, merc_life.js fait vivre).
// Sauvegardé : s.w.mc = { d (dernier jour joué), h (dernière heure), g: { gid: compagnie }, u: { zone: jours d'appels sans réponse },
//   b: { bourg: jour } (mauvais payeurs), he: [gid, jour, solde due] (le héros enrôlé) }
// Compagnie : { nm (rang dans BANDS), cap (capitaine), x, y (camp), rp (renom 0..100), id (jours sans contrat), un (jours sans solde),
//   w (trajet en cours, zone_walk.trip), k (contrat, merc_work.js) }
//   mercAt(s) lecture   mercOf(s) création   crewOf(s, gid)   captainOf(s, gid)   bandName(C, forme)   companyOf(s, i)
//   campSpot(s, T, x, y)   pitch(s, gid, x, y)   found(s, o)   enlist(s, i, gid)   discharge(s, i)
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { worldOf } from './climate.js';
import { heightAt } from './relief.js';
import { SETTLEMENTS } from './settlement.js';
import { getCell, checkClearance } from './grid.js';
import { registry, recOf, groupsOf } from './causes.js';
import { settled, roadNear } from './habitat.js';
import { spawnSubject, freeAt } from './crown.js';
import { inView, toCivil } from './cause_acts.js';
import { outfitNpc } from './outfit.js';
import { living, nearTown } from './zone_ledger.js';
import { zoneGraph } from './zone_graph.js';

const FL = MATH_CAPS.FLAGS, N = {}, K = {};
export const MERC = Object.freeze({ max: 5, first: 3, men: 9, low: 3, start: 46, loyal: 110, flat: 1, wage: 2, idle: 1, renown: 45, ring: 3 }); // compagnies au plus ; au départ ; hommes au plus, au moins pour prendre un contrat ; bourse d'un homme au départ ; solde en contrat, au repos ; renom de départ ; cases du feu aux couches ; loyal : la fidélité d'une recrue (fealty.FEAL.start.chief) ; flat : mètres de pente au plus sous un camp, si le pays le permet
// Nom, champ de la cotte, galon : c'est à cela qu'on les reconnaît de loin (npc_look.js, gfx_mercs.js).
export const BANDS = Object.freeze([['les Reîtres Noirs', 0x23232a, 0x9a7a3a], ['la Compagnie Rouge', 0x742020, 0xb0a890], ['les Fers Gris', 0x5d646c, 0x1e1e22], ['les Sans-Bannière', 0x6e5c3e, 0x3a2618],
  ['les Chiens de Fer', 0x2c3a46, 0x8a8468], ['la Lance Brisée', 0x26406a, 0xb0a890], ['la Compagnie du Chardon', 0x54305a, 0x8a9a5a], ['les Écus Fendus', 0x80501f, 0x1e1e22],
  ['les Corbeaux', 0x1a2430, 0x742020], ['la Franche Lance', 0x2f5236, 0x9a7a3a], ['les Loups Borgnes', 0x4a4038, 0xb0a890], ['la Main Gauche', 0x6a2f1c, 0x24304a]]);

export const mercAt = (s) => (s.w && s.w.mc) || null;
export function mercOf(s) { const W = worldOf(s); return W.mc || (W.mc = { d: -1, h: -1, g: {}, u: {}, b: {} }); }
export const companyOf = (s, i) => { const M = mercAt(s), e = s.ext[i]; return M && e && e.job === 'merc' && e.grp !== undefined ? M.g[e.grp] || null : null; };

// Le nom d'une compagnie : 0 « les Corbeaux », 1 « des Corbeaux », 2 « aux Corbeaux », 3 « Les Corbeaux » en tête de phrase.
export function bandName(C, k = 0) {
  const n = (BANDS[C && C.nm !== undefined ? C.nm : C] || BANDS[0])[0], pl = n.startsWith('les '), r = n.slice(pl ? 4 : 3);
  return k === 0 ? n : k === 3 ? n[0].toUpperCase() + n.slice(1) : (pl ? (k === 1 ? 'des ' : 'aux ') : k === 1 ? 'de la ' : 'à la ') + r;
}
bandName.pl = (C) => (BANDS[C && C.nm !== undefined ? C.nm : C] || BANDS[0])[0].startsWith('les ');

// Les hommes de la compagnie gid ; ceux que le héros a pris à ses côtés (ext.follow) n'en sont pas le temps de leur engagement.
export function crewOf(s, gid) { const g = groupsOf(s).G.get(+gid); return g ? g.ids.filter((i) => living(s, i) && s.ext[i].grp === +gid && !s.ext[i].follow && s.ext[i].jl === undefined && i !== s.playerIdx) : []; }
const best = (s, L) => L.reduce((b, i) => { const v = getNpc(s, i, N).level * 4 + ((hash2D(i, 0x3c4, s.seed) >>> 0) % 4); return v > b[0] ? [v, i] : b; }, [-1, -1])[1];
// Son capitaine ; mort ou parti, le plus aguerri prend sa place et les autres le suivent.
export function captainOf(s, gid) {
  const C = mercAt(s) && mercAt(s).g[gid]; if (!C) return -1; const e = s.ext[C.cap]; if (C.cap !== s.playerIdx && living(s, C.cap) && e && e.grp === +gid && !e.follow && e.jl === undefined) return C.cap;
  C.cap = best(s, crewOf(s, gid)); lead(s, gid, C.cap); return C.cap;
}
const mates = (s, gid) => { const g = groupsOf(s).G.get(+gid); return g ? g.ids.filter((i) => s.ext[i] && s.ext[i].grp === +gid) : []; }; // ceux qui dorment en geôle aussi
function lead(s, gid, cap) { for (const i of mates(s, gid)) s.ext[i].lead = i === cap ? -1 : cap; }

// Une place de camp près du bourg T, du côté de (x, y) : à l'écart des maisons et de la chaussée, sol dégagé ; null s'il n'y en a pas.
export function campSpot(s, T, x, y, seed = 0) {
  const was = s.grid.sparse, a0 = Math.hypot(x - T.x, y - T.y) > 4 ? Math.atan2(y - T.y, x - T.x) : (hash2D(T.id, seed, s.seed ^ 0x3e2c) >>> 0) % 628 / 100; let out = null, bd = 1e9; if (!was) getCell.sparse(s.grid, true);
  for (let r = T.r + 13; r <= T.r + 40 && bd > MERC.flat; r += 5) for (let k = 0; k < 17 && bd > MERC.flat; k++) {
    const a = a0 + ((k + 1) >> 1) * (k & 1 ? 0.35 : -0.35), cx = Math.round(T.x + Math.cos(a) * r), cy = Math.round(T.y + Math.sin(a) * r);
    if (settled(cx, cy, 5) || !checkClearance(s.grid, cx, cy, 4) || Object.values((mercAt(s) || { g: {} }).g).some((C) => Math.hypot(C.x - cx, C.y - cy) < 18 || (C.w && Math.hypot(C.w.b[0] - cx, C.w.b[1] - cy) < 18)) || roadNear(cx, cy).d < 6) continue;
    let lo = 1e9, hi = -1e9; for (let m = 0; m < 9; m++) { const [px, py] = m ? campSpot.bed({ x: cx, y: cy }, m - 1) : [cx, cy], h = heightAt(s.grid, px, py); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo < bd) { bd = hi - lo; out = [cx, cy]; } // le premier sol plat venu, sinon le moins pentu
  }
  if (!was) getCell.sparse(s.grid, false); return out;
}
// Les couches autour du feu : une par homme, à MERC.ring cases (gfx_mercs.js y tend les bâches).
const RING = [6, 0, 4, 7, 5, 3, 1, 2]; // le nord d'abord, le sud en dernier : le cercle s'ouvre au sud, on voit le feu en arrivant
campSpot.bed = (C, m) => { const a = RING[m & 7] * Math.PI / 4 + (m > 7 ? 0.4 : 0), r = m > 7 ? MERC.ring + 2 : MERC.ring; return [C.x + Math.round(Math.cos(a) * r), C.y + Math.round(Math.sin(a) * r)]; };

const bedAt = (s, C, m) => { const b = campSpot.bed(C, m); return m > 7 ? freeAt(s, b[0], b[1]) : b; }; // la neuvième sort du terrain que campSpot a sondé : au sec
// Sa couche au camp : à bord d'une charrette, ext.home suit la charrette et la couche attend dans ext.lift (cart_lift.js).
campSpot.of = (e) => (e.lift ? [e.lift[3], e.lift[4]] : e.home);
// La première couche que personne n'occupe : une recrue, un homme loué qui rentre.
campSpot.free = (s, gid, i) => { const C = mercAt(s).g[gid], T = new Set(mates(s, gid).filter((j) => j !== i).map((j) => String(campSpot.of(s.ext[j])))); for (let m = 0; m < MERC.men; m++) { const b = bedAt(s, C, m); if (!T.has(String(b))) return b; } return campSpot.bed(C, 0); };
// Les feux des camps plantés, [x, y, x, y…] : on ne marche pas dedans (merc_tick.installMercs). Refait quand un camp se plante ou se lève.
const FIRES = new WeakMap(); // monde -> { F } : lu à chaque pas de chacun, d'où la boîte plutôt qu'un champ de l'état
campSpot.fires = (s) => { let q = FIRES.get(s); if (!q) FIRES.set(s, q = { F: null }); if (!q.F) { const M = mercAt(s); q.F = []; if (M) for (const g in M.g) if (!M.g[g].w) q.F.push(M.g[g].x, M.g[g].y); } return q; };
let W0 = null, Q0 = null; // le dernier monde lu, pour ne pas le rechercher à chaque pas
campSpot.burns = (s, x, y) => { if (s !== W0) { W0 = s; Q0 = campSpot.fires(s); } const F = Q0.F || campSpot.fires(s).F; for (let k = 0; k < F.length; k += 2) if (F[k] === x && F[k + 1] === y) return true; return false; };
campSpot.moved = (s) => { const q = FIRES.get(s); if (q) q.F = null; };

// La compagnie plante son camp en (x, y) : feu au milieu, chacun sa couche. Qui est loin et hors de la vue y est déjà.
export function pitch(s, gid, x, y) {
  const C = mercOf(s).g[gid], r = recOf(s, gid); C.x = x; C.y = y; C.w = null; if (r) r.p = [x, y]; campSpot.moved(s);
  crewOf(s, gid).forEach((i, m) => {
    const e = s.ext[i], b = bedAt(s, C, m), n = getNpc(s, i, N), L = e.lift; if (L) { L[3] = b[0]; L[4] = b[1]; } Object.assign(e, { den: [x, y], hearth: [x, y], home: L ? e.home : b, work: [x + Math.sign(b[0] - x) * 5, y + Math.sign(b[1] - y) * 5], wf: [x + (b[0] - x) * 4, y + (b[1] - y) * 4] });
    if (L) return; if (s.rt) s.rt[i] = null; if (!inView(s, n.gridX, n.gridY) && !inView(s, b[0], b[1]) && Math.hypot(n.gridX - x, n.gridY - y) > 6) { setNpc(s, i, { gridX: b[0], gridY: b[1] }); zoneGraph.stamp(s, i); }
  });
  const g = groupsOf(s).G.get(+gid); if (g) { g.x = x; g.y = y; } return C;
}

// Une compagnie se lève : o = { x, y, ids (ceux qui s'enrôlent) ou n et lv (vétérans venus d'ailleurs), c (bourse) }. Rend son numéro, ou -1.
export function found(s, o) {
  const M = mercOf(s), R = registry(s), used = Object.values(M.g).map((C) => C.nm), free = BANDS.map((_, k) => k).filter((k) => !used.includes(k)), gid = R.n++;
  R.g[gid] = { k: 'merc', st: 'camp', d: s.day, f: 0, c: Math.floor(o.c || 0), p: [o.x, o.y] };
  const C = M.g[gid] = { nm: free[(hash2D(gid, s.day, s.seed ^ 0x517c) >>> 0) % free.length], cap: -1, x: o.x, y: o.y, rp: MERC.renown, id: 0, un: 0, w: null, k: null };
  if (o.ids) for (const i of o.ids) enlist(s, i, gid);
  else for (let m = 0; m < o.n; m++) { const b = campSpot.bed(C, m), h = hash2D(gid, m, s.seed ^ 0x7e1) >>> 0; const i = spawnSubject(s, b[0], b[1], { level: o.lv + (m ? h % 3 : 4), cls: h % 5 === 0 ? 1 : 0, copper: 12 + h % 20, ext: { job: 'merc', grp: gid, den: [o.x, o.y], home: b, hearth: [o.x, o.y] } }); if (i >= 0) zoneGraph.stamp(s, i); }
  groupsOf(s, true); if (!crewOf(s, gid).length) { delete M.g[gid]; delete R.g[gid]; return -1; }
  C.cap = -1; captainOf(s, gid); pitch(s, gid, o.x, o.y); return gid;
}

// i quitte sa vie pour la compagnie gid ; elle se retrouve le jour où il raccroche (ext.was, comme les brigands : cause_acts.toCivil).
export function enlist(s, i, gid) {
  const e = s.ext[i], n = getNpc(s, i, K), C = mercOf(s).g[gid]; if (!e || !C || !living(s, i)) return false;
  if (e.town !== undefined) e.was = [e.town ?? -1, e.house || null, e.work || null, e.cls | 0, e.job || '']; else if (!Array.isArray(e.was)) delete e.was; // un déserteur n'a plus de chez-lui
  for (const k of ['town', 'house', 'wf', 'job', 'site', 'guet', 'poor']) delete e[k];
  Object.assign(e, { job: 'merc', cls: (e.cls | 0) === 1 ? 1 : 0, grp: +gid, lead: C.cap, den: [C.x, C.y], hearth: [C.x, C.y], home: campSpot.free(s, gid, i), work: [C.x + 4, C.y] });
  setNpc(s, i, { faction: 1, loyalty: Math.max(n.loyalty, MERC.loyal), bitFlags: (n.bitFlags & ~(FL.HOSTILE | FL.EMPLOYEE)) | FL.CIVIL }); outfitNpc(s, i); if (s.rt) s.rt[i] = null; if (s.mind && s.mind[i]) s.mind[i].born = -1e9; // son but d'avant s'éteint à la minute suivante (mind.advance le range lui-même)
  const g = groupsOf(s).G.get(+gid); if (g && !g.ids.includes(i)) { g.ids.push(i); g.n++; g.ad++; } return true;
}
// i raccroche : il retrouve sa maison et son métier, ou mendie au bourg le plus proche (le roi y recrute : la boucle se ferme).
export function discharge(s, i) {
  const e = s.ext[i], gid = e.grp, n = getNpc(s, i, K), g = groupsOf(s).G.get(gid); delete e.job; delete e.wf; delete e.mcTo; const T = toCivil(s, i, n.gridX, n.gridY); if (e.lift && e.home) { e.lift[3] = e.home[0]; e.lift[4] = e.home[1]; } outfitNpc(s, i);
  if (g) { g.ids = g.ids.filter((j) => j !== i); g.n = g.ids.length; } if (s.rt) s.rt[i] = null; return T;
}
export const landOf = (x, y) => (SETTLEMENTS[nearTown(x, y)].zone >= 4 ? 1 : 0); // les deux îles : on ne va pas chercher un contrat de l'autre côté du détroit
