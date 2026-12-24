// www/src/river_barge.js — Les barges du Fleuve commun, et la barque du héros (pur, 0 DOM/Three ; aléa = graine). Deux ou trois bourgs riverains arment
// chacun une barge : un vrai batelier du bourg, de vraies cargaisons achetées et vendues comme celles des charrettes (caravan.stepCarts.trade :
// mêmes prix, mêmes caisses, même octroi), au fil du courant vers l'aval, halée de la berge vers l'amont, deux fois moins vite. De nuit elle est
// amarrée où elle se trouve ; prise par la glace (jours 21 à 30), elle ne bouge plus et le batelier rentre chez lui jusqu'au dégel. Loin du héros
// ce n'est qu'un rang le long du tracé (fleuve.js) ; près de lui, le bateau et l'homme sont à leur case (gfx_river.js).
//   s.w.zn.a.bg : [[id, rang du tracé (dixièmes), bourg visé, heure absolue du départ, cuivres, { bien: n }, batelier (-1), bourg armateur], …]
//   s.w.zn.a.bt : la minute absolue jusqu'où elles ont navigué : une heure vécue ou dormie, en un bloc ou en dix, donne le même voyage
//   stepBarges(s, beat, t)   bargesOf(s) -> [{ id, x, y, dx, dy, to, own, g, c, who, iced, moor }]
//   boatMenu, boatAct : assembler une barque, embarquer (bord de l'eau) ; sailTo : un pas sur l'eau (s.sail, state.js), au rivage on débarque
import { MATH_CAPS, WATERCRAFT } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { getCell } from './grid.js';
import { fleuveOf } from './fleuve.js';
import { frozen, iceAt } from './climate.js';
import { townOf } from './economy.js';
import { stepCarts } from './caravan.js';
import { craftWatercraft, navigateWater } from './explore.js';
import { inView } from './cause_acts.js';
import { riverTowns } from './artery_river.js';
import { OUTER } from './settle_strait.js';
import { MASTER } from './settle_master.js';
import { heroKin } from './zone_ledger.js';
import { znOf, BEAT } from './zone_state.js';

const FL = MATH_CAPS.FLAGS, N = {}, r1 = (v) => Math.round(v * 10) / 10, NO = FL.PLAYER | FL.BEAST | FL.HOSTILE | FL.PRISON | FL.PREGNANT | FL.EMPLOYEE | FL.COMBAT | FL.FLEE;
const ID = 0, AT = 1, TO = 2, GO = 3, COIN = 4, G = 5, WHO = 6, OWN = 7; // rangs d'une barge
// near : un bourg à tant de cases de l'eau a son embarcadère (sinon, les plus proches) ; max : barges ; down, up : rangs du tracé (5 cases) par minute ; from, to : heures de route ;
// stay : heures à quai ; haul : cases par heure du charroi entre un embarcadère et son bourg ; tour : jours où une barge vise la même zone, avant la suivante ; purse : cuivres d'une barge neuve ; cost : planches que le bourg met dans une barge ; every : jours avant d'en refaire une ; relay : heure de la relève de nuit, au quai ; board : cases à pied jusqu'à sa barque
export const BARGE = Object.freeze({ near: MASTER.berth, max: 3, down: 0.2, up: 0.1, from: 6, to: 20, stay: 5, haul: 12, tour: 3, purse: 60, cost: 20, every: 6, relay: 2, board: 5 });
const seedOf = (s) => (s.grid ? s.grid.seed : s.seed) >>> 0, listOf = (s) => (s.w && s.w.zn && s.w.zn.a.bg) || [];
let ST = null; // les quais, dans l'ordre du courant : les bourgs riverains, puis l'embarcadère de chaque zone qui n'en a pas (settle_master.js)
export function bargeStops(seed) { if (ST && ST.seed === seed) return ST.L; const L = riverTowns(seed), A = L.filter((q) => q.d <= BARGE.near), B = A.length > 2 ? A : L, Q = seed === OUTER.seed ? OUTER.quays.filter((q) => !B.some((o) => o.T === q.T)) : []; ST = { seed, L: [...B, ...Q].sort((a, b) => a.i - b.i) }; return ST.L; }
const homes = (seed) => bargeStops(seed).filter((q) => q.x === undefined); // un armateur vit au bord de l'eau
const stopOf = (s, id) => bargeStops(seedOf(s)).find((q) => q.T.id === id) || null;

function bargee(s, own, night) { // quelqu'un du bourg, sans emploi de route ni lien avec le héros : le moins riche, sans conjoint ni métier d'abord ; de jour, jamais un homme que le héros a sous les yeux
  let b = -1, bc = 1e9; for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== own || e.cart !== undefined || e.walk || e.ride || heroKin(s, i) || e.site !== undefined || e.unit !== undefined || e.grp !== undefined || e.mp || e.bw || (e.cls | 0) === 0 || !e.home) continue;
    const n = getNpc(s, i, N), st = n.ageLife & 7; if (!(n.bitFlags & FL.ALIVE) || !(n.bitFlags & FL.CIVIL) || n.bitFlags & NO || st < 3 || st > 4 || (!night && inView(s, n.gridX, n.gridY))) continue; const c = n.copper + (e.job ? 300 : 0) + (n.bitFlags & FL.MARRIED ? 600 : 0); if (c < bc) { bc = c; b = i; }
  }
  if (b >= 0) Object.assign(s.ext[b], { cart: 0, afloat: true, bh: [...s.ext[b].home] }); return b;
}
function ashore(s, i) { const e = s.ext[i]; if (!e || !e.bh) return; const h = e.bh; delete e.bh; delete e.afloat; if (e.cart === 0) delete e.cart; e.home = h; const n = getNpc(s, i, N); if (n.bitFlags & FL.ALIVE && !inView(s, n.gridX, n.gridY)) setNpc(s, i, { gridX: h[0], gridY: h[1] }); } // il rentre chez lui
const here = (s, b) => { const P = fleuveOf(seedOf(s)).pts, a = Math.max(0, Math.min(P.length - 1, b[AT])), i = Math.min(P.length - 2, Math.floor(a)), f = a - i; return [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f, P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]]; };

export function bargesOf(s) {
  const ice = frozen(s), h = s.day * 24 + s.minute / 60; return listOf(s).map((b) => { const p = here(s, b), q = stopOf(s, b[TO]), up = q && q.i < b[AT] ? -1 : 1, l = Math.hypot(p[2], p[3]) || 1; return { id: b[ID], x: p[0], y: p[1], dx: p[2] / l * up, dy: p[3] / l * up, to: b[TO], own: b[OWN], g: b[G], c: b[COIN], who: b[WHO], iced: ice, moor: ice || h < b[GO] || s.minute < BARGE.from * 60 || s.minute >= BARGE.to * 60 }; });
}
const near = (s, p) => s.playerIdx >= 0 && Math.max(Math.abs(s.dv.getInt16(s.playerIdx * 64 + 4, true) - p[0]), Math.abs(s.dv.getInt16(s.playerIdx * 64 + 6, true) - p[1])) < 12; // à portée de lanterne du héros
function seat(s, b) { // le batelier est à sa barre ; mort ou parti : la barge attend un homme
  const i = b[WHO]; if (i < 0) return; if (heroKin(s, i)) { if (i !== s.playerIdx) ashore(s, i); b[WHO] = -1; return; } // le héros lui-même (dynasty.js), ou l'un des siens depuis peu : la barre est rendue
  const e = s.ext[i], n = getNpc(s, i, N); if (!e || !(n.bitFlags & FL.ALIVE) || !e.bh || e.follow || n.bitFlags & (FL.HOSTILE | FL.PRISON)) { if (e) { delete e.bh; delete e.afloat; if (e.cart === 0) delete e.cart; } b[WHO] = -1; return; }
  const p = here(s, b), x = Math.round(p[0]), y = Math.round(p[1]); if (n.gridX !== x || n.gridY !== y) setNpc(s, i, { gridX: x, gridY: y }); e.home = [x, y];
}
function berth(s, b, here1, h) { // à quai : on vend, on achète pour la suite, on repart quand c'est chargé ; tous les BARGE.tour jours une autre zone est servie, là où la marge est la meilleure
  const A = bargeStops(seedOf(s)), T = here1.T, want = 1 + (b[ID] * 2 + Math.floor(h / 24 / BARGE.tour)) % 5, W = T.zone === want ? [] : A.filter((q) => q.T.zone === want), L = W.length ? W : A; let best = null, bv = -1;
  for (const q of L) { if (q === here1) continue; let v = 0; for (let k = 0; k < 13; k++) v += Math.max(0, stepCarts.margin(s, T, q.T, k)); v = v / (1 + Math.abs(q.i - here1.i) / 60) + (((b[ID] * 7 + s.day * 3 + q.T.id) % 5) / 50); if (v > bv) { bv = v; best = q; } }
  if (!best) return; const c = { id: -b[ID], g: b[G], c: b[COIN], own: b[OWN], cx: Math.round(T.x), cy: Math.round(T.y), st: 1 }; stepCarts.trade(s, c, T, best.T); b[G] = c.g; b[COIN] = Math.round(c.c); b[TO] = best.T.id; b[GO] = Math.round(h + BARGE.stay + (here1.x === undefined ? 0 : here1.d / BARGE.haul));
  const i = b[WHO]; if (i >= 0) { const n = getNpc(s, i, N), t = townOf(s, T.id), pay = Math.min(4, b[COIN]); b[COIN] -= pay; setNpc(s, i, { copper: n.copper + pay, hunger: 0, thirst: 0 }); if (pay > 1) { t.c += 1; setNpc(s, i, { copper: n.copper + pay - 1 }); } } // sa paie, son repas à l'auberge
  s.events.push({ t: 'barge_in', id: b[ID], town: T.id, to: best.T.id, x: Math.round(T.x), y: Math.round(T.y), tick: s.tick });
}
function sail(s, b, mins, h) {
  if (b[WHO] < 0 || h < b[GO]) return 0; const q = stopOf(s, b[TO]); if (!q) { const L = bargeStops(seedOf(s)); b[TO] = L[0].T.id; return 0; }
  const d = q.i - b[AT]; if (Math.abs(d) < 0.15) { b[AT] = q.i; berth(s, b, q, h); return 0; }
  b[AT] = r1(b[AT] + Math.sign(d) * Math.min(Math.abs(d), Math.max(0.1, mins * (d > 0 ? BARGE.down : BARGE.up)))); return 1;
}
function eat(s, b) { const i = b[WHO]; if (i < 0) return; const n = getNpc(s, i, N); if (n.hunger < 100) return; const k = [1, 3, 2, 0].find((q) => (b[G][q] | 0) >= 1); if (k !== undefined) { b[G][k] -= 1; if (!(b[G][k] > 0)) delete b[G][k]; setNpc(s, i, { hunger: Math.max(0, n.hunger - 90) }); } } // il tape dans le chargement, comme le roulier

function cruise(s, L) { // de la dernière minute naviguée à maintenant, minute par minute
  const A = s.w.zn.a, now = s.day * 1440 + Math.floor(s.minute); let n = 0; for (let m = Math.max(now - 60, A.bt ?? now - 1) + 1; m <= now; m++) { const h = Math.floor(m / 60), q = h % 24; if (q >= BARGE.from && q < BARGE.to) for (const b of L) n += sail(s, b, 1, h); }
  A.bt = now; return n;
}
export function stepBarges(s, beat, t) {
  const L = listOf(s); if (frozen(s)) { s.w.zn.a.bt = s.day * 1440 + Math.floor(s.minute); for (const b of L) if (b[WHO] >= 0) { ashore(s, b[WHO]); b[WHO] = -1; s.events.push({ t: 'barge_iced', id: b[ID], x: Math.round(here(s, b)[0]), y: Math.round(here(s, b)[1]), tick: s.tick }); } return 0; } // pas d'homme sur une barge prise
  if (beat === BEAT.MIN) { const n = cruise(s, L); for (const b of L) seat(s, b); return n; }
  if (beat === BEAT.HOUR) {
    const n = cruise(s, L), run = t.hour >= BARGE.from && t.hour < BARGE.to; // d'abord l'heure écoulée, puis la relève
    for (const b of L) { if (b[WHO] < 0 && (t.hour === BARGE.from || t.hour === BARGE.relay || (s.day < 2 && run))) { const p = here(s, b), night = t.hour === BARGE.relay; if (!(night ? near(s, p) : inView(s, Math.round(p[0]), Math.round(p[1])))) b[WHO] = bargee(s, b[OWN], night); } if (t.hour === 12 || t.hour === 19) eat(s, b); }
    return n;
  }
  if (L.length < Math.min(BARGE.max, bargeStops(seedOf(s)).length - 1) && s.day % BARGE.every === 0) for (const q of homes(seedOf(s))) { // un chantier de bourg remplace la barge perdue : ses planches, sa caisse
    const w = townOf(s, q.T.id); if (L.some((b) => b[OWN] === q.T.id) || !w || w.g[6] < BARGE.cost || w.c < BARGE.purse * 2) continue; w.g[6] -= BARGE.cost; w.c -= BARGE.purse; launch(s, L, q); break;
  }
  return 0;
}
function launch(s, L, q) { const id = L.reduce((m, b) => Math.max(m, b[ID]), 0) + 1; L.push([id, q.i, q.T.id, s.day * 24 + BARGE.from, BARGE.purse, {}, -1, q.T.id]); return id; }
stepBarges.install = (s, Z) => { if (Z.a.bg) return; Z.a.bg = []; const S = homes(seedOf(s)); if (S.length > 1) for (const q of S.slice(0, Math.min(BARGE.max, S.length - 1))) launch(s, Z.a.bg, q); };

// --- La barque du héros ---
const CRAFT = WATERCRAFT.find((q) => q.key === 'barque'), NEED = { plank: 4 + CRAFT.cap * 3, rope: CRAFT.cap }; // le prix d'explore.craftWatercraft
const boatNear = (e, x, y) => !!e.boat && (e.boat.x === undefined || Math.max(Math.abs(e.boat.x - x), Math.abs(e.boat.y - y)) <= BARGE.board);
export function boatMenu(s, idx, k, m, x, y) {
  if (k !== 'water' || x < -1024) return; const e = s.ext[idx] || {}, v = getCell(s.grid, x, y); if (e.afloat || iceAt(s, x, y, v)) return;
  if (boatNear(e, x, y)) m.push({ k: 'boat_go', label: 'Embarquer' }); else if (!e.boat) { const ok = Object.keys(NEED).every((q) => ((e.inv || {})[q] | 0) >= NEED[q]); m.push({ k: 'boat_make', label: 'Assembler une barque' + (ok ? '' : ` : ${NEED.plank} planches, ${NEED.rope} cordes`), ...(ok ? {} : { need: 'de quoi l\'assembler', off: true }) }); } // sans le bois, la ligne reste : c'est ainsi qu'on apprend qu'une barque se fait, et de quoi
}
export function boatAct(s, idx, it, o) {
  if (o !== 'boat_go' && o !== 'boat_make' && o !== 'boat_land') return null; const e = s.ext[idx], n = getNpc(s, idx, N);
  if (o === 'boat_land') { const r = sailTo(s, { idx, x: it.x, y: it.y }); return r && r.t === 'move' && !e.afloat ? { ok: true, text: 'Tu tires la barque contre la berge.' } : { ok: false, text: 'Pas moyen d\'accoster ici.' }; }
  if (o === 'boat_make') { const r = craftWatercraft(s, idx, CRAFT.key); if (r.ok) { e.boat.x = it.x; e.boat.y = it.y; } return r.ok ? { ok: true, text: 'Ta barque est prête, contre la berge.', clip: 'forge_hammer' } : { ok: false, text: `Il te faut ${NEED.plank} planches et ${NEED.rope} cordes.` }; }
  if (!boatNear(e, it.x, it.y)) return { ok: false, text: 'Ta barque est restée plus loin.' }; if ((getCell(s.grid, it.x, it.y) & 15) !== 4) return { ok: false, text: 'Approche-toi de l\'eau.' }; const r = navigateWater(s, idx, it.x - n.gridX, it.y - n.gridY);
  return r.ok ? { ok: true, text: 'Tu pousses la barque et tu prends les rames.' } : { ok: false, text: navigateWater.why[r.reason] || 'Pas moyen d\'embarquer ici.' };
}
export function sailTo(s, it) { // le pas d'un être à flot : rame sur l'eau, ou échouage ; undefined : pas à flot
  const e = s.ext[it.idx]; if (!e || !e.afloat || !e.boat) return undefined; const n = getNpc(s, it.idx, N), dx = it.x !== undefined ? it.x - n.gridX : it.dx | 0, dy = it.y !== undefined ? it.y - n.gridY : it.dy | 0; if (!dx && !dy) return undefined;
  const nx = n.gridX + Math.sign(dx), ny = n.gridY + Math.sign(dy); if ((getCell(s.grid, nx, ny) & 15) !== 4 && s.blocked && s.blocked(nx, ny) && !navigateWater.under(s, nx, ny, Math.sign(dx), Math.sign(dy))) return { t: 'reject', reason: 'blocked', idx: it.idx }; // un mur, une pile
  const from = [n.gridX, n.gridY], r = navigateWater(s, it.idx, dx, dy); if (!r.ok) return { t: 'reject', reason: 'blocked', why: r.reason, idx: it.idx }; if (r.beached) { e.boat.x = from[0]; e.boat.y = from[1]; delete e.afloat; } const q = getNpc(s, it.idx, N); return { t: 'move', idx: it.idx, x: q.gridX, y: q.gridY }; // sous un pont, elle ressort plus loin
}
