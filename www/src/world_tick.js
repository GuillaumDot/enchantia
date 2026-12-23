// www/src/world_tick.js — L'horloge du monde vivant (pur, 0 DOM/Three ; aléa = graine) : un seul appel par pas de simulation
// (main.simStep) fait tourner le climat, les traces, les attelages, l'économie des bourgs, le feu et l'entropie, chacun à son rythme
// (pas, minute, heure, jour), et rattrape les heures sautées (nuit dormie au feu de camp). Les crises du journal (life.stepEvents)
// deviennent des faits : incendie réel, récolte perdue, grenier pillé. installWorld(s) se pose une fois après installCollide.
// Ce que lisent les autres domaines : feltTemp (survie), worldBrief (almanach), s.w (sauvegardé), s.wt (transitoire).
import { LOCATIONS } from './data_world.js';
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { worldOf, transientOf, airTemp, tempAt, windOf, seasonPhase, stepClimateHour, stepClimateDay, CLIMATE } from './climate.js';
import { stepFooting, stepTrackers } from './tracks.js';
import { townOf, stepEconomyDay, stepEconomyEvening, marketReport } from './economy.js';
import { populateCarts, stepCarts, stepCartsDay, cartsOf } from './caravan.js';
import { stepFire, stepFireHour, crisisFire, blazeNear } from './fire.js';
import { stepEntropyDay, addWear, lotKey, buildRule } from './entropy.js';
import { jingles } from './money.js';
import { stepCartJobs } from './cart_jobs.js';
import { stepHeist } from './cart_heist.js';
import { clearRigs } from './cart_clear.js';
import { stepRiders, stepRidersDay } from './riders.js';
import { stepMinesDay } from './mine.js'; import { stepFoundDay } from './mine_found.js';
import { stepZones } from './zone_tick.js';

const N = {}, TOWNS = SETTLEMENTS.filter((t) => t.r > 0), LOC = Object.fromEntries(LOCATIONS.map((l) => [l.key, l]));
const CROPS = /^(drought|blight|locusts|hailstorm|frost)$/, LARDER = /^(rats|theft|smuggling)$/;
const nearestTown = (x, y, max = 1e9) => { let T = null, bd = max; for (const t of TOWNS) { const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; T = t; } } return T; };

// À poser une fois par partie (neuve ou reprise), après installCollide et le peuplement : collisions des charrettes, premiers
// attelages, réserves des bourgs. Sans danger si on l'appelle deux fois.
export function installWorld(s) {
  const W = worldOf(s); transientOf(s);
  s.buildRule = (x, y, def) => (def && (def.block || def.roof) ? buildRule(s, x, y) : ''); // building.placeModule : murs et toits, ni sur la route, ni en ville hors de son bien
  if (TOWNS.length) townOf(s, TOWNS[0].id);
  if (!W.carts) populateCarts(s); else stepCarts.index(s);
  return W;
}

// Une crise tirée par life.stepEvents frappe pour de bon le bourg du lieu nommé. Retourne ce qui a été touché ('' si rien).
export function crisisHit(s, ev) {
  const loc = LOC[ev.loc]; if (!loc) return '';
  const T = nearestTown(loc.x, loc.y), t = T && townOf(s, T.id); if (!t) return '';
  if (ev.crisis === 'fire' || ev.crisis === 'arson') return crisisFire(s, ev, loc) ? 'blaze' : '';
  if (CROPS.test(ev.crisis)) { let hit = 0; for (let i = 0; i < t.f.length; i++) if (t.f[i] > 0) { t.f[i] = Math.round(t.f[i] * 0.35); hit++; } if (hit) s.events.push({ t: 'crop_lost', town: T.id, cause: ev.crisis, tick: s.tick }); return hit ? 'crops' : ''; }
  if (LARDER.test(ev.crisis)) { t.g[0] = Math.round(t.g[0] * 8) / 10; t.g[1] = Math.round(t.g[1] * 5) / 10; return 'larder'; }
  if (ev.crisis === 'cave_in') { t.g[7] = Math.max(0, t.g[7] - 12); return 'mine'; }
  if (ev.crisis === 'collapse' || ev.crisis === 'storm') { const l = (T.lots || []).filter((q) => !q.part && (q.kind === 'house' || q.kind === 'shack'))[(ev.id | 0) % Math.max(1, (T.lots || []).length)]; if (l) { addWear(s, lotKey(l), ev.crisis === 'storm' ? 15 : 45); return 'house'; } }
  return '';
}

function bells(s, hour) { // la cloche du bourg rythme la journée : aube (on ouvre), couvre-feu (lanternes, patrouilles)
  if (s.playerIdx < 0 || (hour !== 6 && hour !== 21)) return;
  const p = getNpc(s, s.playerIdx, N), T = nearestTown(p.gridX, p.gridY, 60);
  if (T) s.events.push({ t: 'bell', k: hour === 6 ? 'dawn' : 'curfew', town: T.id, x: T.x, y: T.y, tick: s.tick });
}

function note(s) { // dans un bourg, le héros note les prix du jour (Almanach) : s.w.mk = { id: [jour, pain, grain, viande, bois, fer] }
  if (s.playerIdx < 0) return; const p = getNpc(s, s.playerIdx, N), T = nearestTown(p.gridX, p.gridY, 30), m = T && Math.hypot(T.x - p.gridX, T.y - p.gridY) <= T.r + 2 ? marketReport(s, T.id) : null;
  if (m) (worldOf(s).mk || (worldOf(s).mk = {}))[T.id] = [s.day, ...m.rows.map((r) => r.price)];
}

// Un pas de simulation (clk = retour de stepClockAndWeather.tick : 0, 1 minute passée, 2 jour nouveau). Retourne le nombre d'heures traitées.
export function stepWorld(s, clk) {
  const W = worldOf(s), T = transientOf(s);
  if (!clk) stepZones(s, 0); // zone et sous-zone d'un être sur dix à chaque pas (zone_tick.js)
  if (s.tick % 3 === 0) stepFooting(s);
  if (s.tick % 20 === 0) stepTrackers(s);
  if (!clk) { if (T.sweep) { T.sweep = 0; clearRigs(s); } return 0; } // au pas d'après la minute, quand tout le monde a bougé : nul ne reste dans un attelage (cart_clear.js)
  T.sweep = 1; const now = s.day * 1440 + s.minute, hour = Math.floor(s.minute / 60);
  for (let n = Math.min(180, now - (T.m || now - 1)); n > 0; n--) { stepCarts(s); stepRiders(s); } // au plus trois heures de route rattrapées d'un coup (attelages, cavaliers)
  T.m = now; stepCartJobs(s); stepHeist(s); stepFire(s);
  if (s.minute % 10 === 0) T.jingle = jingles(s) ? 1 : 0;
  const h = s.day * 24 + hour; let done = 0;
  for (let n = Math.min(36, h - W.h); n > 0; n--, done++) { stepClimateHour(s); stepEntropyDay.roofs(s); }
  if (done) { W.h = h; stepFireHour(s); bells(s, hour); note(s); if (hour === 20) stepEconomyEvening(s); }
  if (W.d !== s.day) {
    for (const e of s.events) if (e.t === 'crisis' && e.tick === s.tick) crisisHit(s, e);
    for (let n = Math.min(3, s.day - W.d); n > 0; n--) { stepClimateDay(s); stepEconomyDay(s); stepMinesDay(s); stepFoundDay(s); stepCartsDay(s); stepRidersDay(s); stepEntropyDay(s); stepFire.day(s); }
    W.d = s.day;
  }
  stepZones(s, clk); // la simulation macro des zones, après la journée des bourgs dont elle lit les réserves
  return done;
}

// Température ressentie par l'être idx (°C) : air du lieu, vent, pluie, abri (intérieur), chaleur d'un feu proche (heat 0..1).
export function feltTemp(s, idx, heat = 0) {
  const n = getNpc(s, idx, N), w = windOf(s), v = s.cellAt ? s.cellAt(n.gridX, n.gridY) : 0, inside = (v >> 23) & 1;
  return Math.round(tempAt(s, n.gridX, n.gridY, heat) - (inside ? -4 : w.f * 1.5 + (s.weather === 2 || s.weather === 3 ? 2 : 0)));
}

// L'almanach du jour, pour le Livre et les annonces : saison, froid, vent, rivière, attelages, marché du bourg où l'on se trouve.
export function worldBrief(s) {
  const W = worldOf(s), ph = seasonPhase(s), w = windOf(s), cl = W.cl, p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, N) : null;
  const T = p ? nearestTown(p.gridX, p.gridY, 40) : null, carts = cartsOf(s), fire = p ? blazeNear(s, p.gridX, p.gridY, 40) : null;
  return { phase: ph, temp: Math.round(airTemp(s)), night: Math.round(airTemp(s, 3)), wind: w.f ? `${['', 'brise', 'vent', 'tempête'][w.f]} de ${w.fr}` : 'calme',
    river: cl.ice >= CLIMATE.solid ? 'prise par la glace : on passe à pied' : cl.ice >= CLIMATE.thin ? 'glace mince : elle peut céder' : 'libre', ice: cl.ice, snow: cl.snow >= CLIMATE.snow, dry: cl.dry | 0,
    carts: carts.filter((c) => c.st < 2).length, wrecks: carts.filter((c) => c.st === 2).length, market: T ? marketReport(s, T.id) : null, fire: !!fire };
}
