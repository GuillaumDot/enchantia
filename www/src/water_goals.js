// www/src/water_goals.js — Aller à l'eau (pur, 0 DOM/Three/aléa). Trois buts du cerveau commun (mind_goals : chooseGoal.more) et deux
// gestes (mind_verbs : runStep.more), au même niveau de détail que le reste : près du héros on voit l'habitant marcher au puits, tourner
// la manivelle, repartir les seaux pleins ; au loin la marche se résume, l'eau bouge pareil. La corvée : celui qui tient la maison va
// remplir la cruche quand elle baisse (water_home). La soif : qui a soif loin de chez lui va boire au puits le plus proche, à défaut à la
// rivière ou à la mare. L'abreuvoir : dans chaque bourg, le palefrenier (sinon un fermier, un paysan) remplit l'auge des bêtes de la
// ferme et de l'écurie ; une auge vide, les bêtes broutent mal (needs.js, stepNeeds.herd) — sauf si leur pré touche l'eau vive.
// Un puits empoisonné rend malade (flux de ventre). État transitoire : s.wt.tr (auges), s.wt.td (gardiens des bêtes, par heure).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { transientOf } from './climate.js';
import { tradeOf } from './livelihood.js';
import { barnOf, RATION } from './fodder.js';
import { catchIll } from './body.js';
import { useEnv } from './interact_env.js';
import { freeNear } from './mind_go.js'; import { occupantAt } from './collide.js'; import { canYield } from './crowd.js';
import { runStep } from './mind_verbs.js';
import { chooseGoal } from './mind_goals.js';
import { mindLine } from './mind.js';
import { wellsAll, drawWater, sourceFor, fouled, waterNear, WELL } from './wells.js';
import { HOME, homeOf, jarOf, fillJar } from './water_home.js';

const FL = MATH_CAPS.FLAGS, N = {};
// draw / dip : minutes au puits (manivelle) ou à genoux à l'eau vive ; pour : verser ; trough : seaux d'auge par tête de bétail ;
// tend : seaux d'un voyage à l'auge (deux seaux à la palanche) ; low : part de l'auge qui le fait partir ; thin : broutage d'une bête à
// l'auge vide ; sc : notes des buts (comparées à ceux de mind_goals : manger 80-95, se soigner 60-100, quête 30-80)
export const WGO = Object.freeze({ draw: 4, dip: 3, pour: 2, trough: 1.5, tend: 4, low: 0.4, thin: 0.7, day: [6.5, 19.5], sc: { water: 56, empty: 24, drink: 50, trough: 54 } });
const LINE = { water: 'Je vais tirer de l\'eau au puits : la cruche est presque vide.', drink: 'J\'ai la gorge sèche : je vais boire un coup.', trough: 'Je mène l\'eau aux bêtes : l\'auge est à sec.' };
const FREE = /^(work|wander|social)$/;
const hourOf = (s) => s.minute / 60;

// L'auge du bourg id : { x, y, cap, need } (pré, sinon écurie, sinon la place) ; null si ses bêtes boivent à l'eau vive ou s'il n'en a pas.
const TR = new Map();
function trough(s, id) {
  if (TR.has(id)) return TR.get(id);
  const T = SETTLEMENTS[id]; let o = null;
  if (T && T.r > 0) {
    const p = T.spots && T.spots.pasture, st = (T.lots || []).find((l) => l.loc === 'stable' || (!l.part && (l.use === 'stable' || l.use === 'barn')));
    const at = p ? [Math.round(p.x), Math.round(p.y)] : st ? st.door : [Math.round(T.x), Math.round(T.y) + 1];
    if (!waterNear(s, at[0], at[1], 12)) o = { x: at[0], y: at[1], id };
  }
  TR.set(id, o); return o;
}
const levels = (s) => { const T = transientOf(s); return T.tr || (T.tr = new Map()); };
const head = (e) => (RATION[e.kind] >= 1 ? 1 : 0.5); // part d'une bête à l'auge
// Seaux dans l'auge du bourg id (pleine au premier regard) et sa contenance (tête de bétail × WGO.trough).
export function troughOf(s, id) { const o = trough(s, id); if (!o) return null; const H = herds(s), cap = Math.max(2, (H.n[id] || 0) * WGO.trough), L = levels(s); return { ...o, cap, lv: L.has(id) ? L.get(id) : cap }; }

function herds(s) { // par heure : têtes de bétail et gardien des bêtes de chaque bourg
  const T = transientOf(s), now = s.day * 24 + Math.floor(hourOf(s));
  if (T.td && T.tdT === now) return T.td;
  const n = {}, who = {}, rk = {};
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e) continue;
    const g = getNpc(s, i, N); if (!(g.bitFlags & FL.ALIVE)) continue;
    if (g.bitFlags & FL.BEAST) { const b = barnOf(s, e); if (b >= 0) n[b] = (n[b] || 0) + head(e); continue; }
    if (e.town === undefined || e.site !== undefined || e.follow || e.go || e.cart !== undefined || (g.ageLife & 7) < 3 || g.bitFlags & (FL.PLAYER | FL.HOSTILE | FL.EMPLOYEE)) continue;
    const t = tradeOf(s, i, g, e), r = t === 'groom' ? 0 : t === 'farmer' ? 1 : t === 'peasant' ? 2 : t === 'home' ? 3 : 9;
    if (r < 9 && (rk[e.town] === undefined || r < rk[e.town])) { rk[e.town] = r; who[e.town] = i; }
  }
  T.td = { n, who }; T.tdT = now; return T.td;
}

// Crochet needs.beast (stepNeeds.herd) : une bête de ferme boit à l'auge de son bourg, à l'heure ; auge vide : elle broute mal.
export function herd(s, i, e) {
  const b = barnOf(s, e), o = b >= 0 ? trough(s, b) : null; if (!o || herds(s).who[b] === undefined) return 1; // ni auge, ni personne pour la remplir : comme avant
  const L = levels(s), t = troughOf(s, b), sip = head(e) / 16; // un seau par jour pour une vache ou un cheval, la moitié pour une chèvre
  if (t.lv >= sip) { L.set(b, Math.round((t.lv - sip) * 100) / 100); return 1; }
  return WGO.thin;
}

// --- les buts (chooseGoal.more) ---
function chore(s, i, act) { // la cruche baisse : celui qui tient la maison y va
  const h = hourOf(s); if (!FREE.test(act) || h < WGO.day[0] || h > WGO.day[1]) return null;
  const H = homeOf(s, i); if (!H || H.who !== i) return null;
  const v = jarOf(s, H.k); if (v >= HOME.low) return null;
  return { k: 'water', sc: WGO.sc.water + (v < 0.5 ? WGO.sc.empty : 0), S: [{ k: 'well', n: H.L.length >= HOME.big ? 3 : HOME.carry }, { k: 'pour', to: 'jar' }] };
}
function thirst(s, i, act) { // soif loin de chez soi
  const n = getNpc(s, i, N); if (n.thirst < HOME.thirsty || !homeOf(s, i)) return null;
  return { k: 'drink', sc: WGO.sc.drink + (n.thirst - HOME.thirsty) / 2, S: [{ k: 'well', n: 0 }] };
}
function tend(s, i, act) { // l'auge des bêtes
  const h = hourOf(s), e = s.ext[i]; if (!FREE.test(act) || h < WGO.day[0] || h > 17 || !e || herds(s).who[e.town] !== i) return null;
  const t = troughOf(s, e.town); if (!t || t.lv >= t.cap * WGO.low) return null;
  return { k: 'trough', sc: WGO.sc.trough, S: [{ k: 'well', n: WGO.tend }, { k: 'pour', to: 'trough' }] };
}

// --- les gestes (runStep.more) ---
function well(s, i, m, st, now, n, e, near) { // aller au puits (ou à l'eau vive), puiser, boire si l'on a soif
  const R = runStep;
  if (!m.c) {
    const src = sourceFor(s, n.gridX, n.gridY, WELL.reach, st.n || 1) || (e.home ? sourceFor(s, e.home[0], e.home[1], WELL.reach, st.n || 1) : null); if (!src) return -1;
    m.c = [src.x, src.y]; m.wk = src.k === 'well' ? src.w.id + 1 : 0; m.a = freeNear(s, src.x, src.y, 2, n.gridX, n.gridY); if (!m.a) return -1;
  }
  if (m.wait > 3 && canYield.atPost(s, occupantAt(s, m.a[0], m.a[1], i))) m.a = freeNear.open(s, m.c[0], m.c[1], 1, n.gridX, n.gridY, i) || m.a; // quelqu'un s'y tient à son poste : l'autre côté du puits
  const g = R.reach(s, i, m, m.a[0], m.a[1], 0); if (g <= 0) return g;
  if (near && R.beat(m, now)) R.gesture(s, i, 'env', m.wk ? 'crank' : 'drink', m.wk ? 'well' : 'water', m.c[0], m.c[1]); // la manivelle du treuil, ou à genoux à l'eau
  if (R.busy(m, now, m.wk ? WGO.draw : WGO.dip)) return 0;
  const w = m.wk ? wellsAll(s)[m.wk - 1] : null, dry = getNpc(s, i, N).thirst >= HOME.drink, want = (st.n | 0) + (dry ? HOME.sip : 0);
  const got = w ? drawWater(s, w, want) : want; if (w && got <= 0) return -1; // vide entre-temps : il cherchera ailleurs
  if (dry) { if (w) setNpc(s, i, { thirst: 0 }); else useEnv(s, i, { x: m.c[0], y: m.c[1] }, 'drink'); if (w && fouled(s, w)) catchIll(s, i, 2, 2); } // le puits condamné : le flux de ventre
  m.wb = Math.max(0, got - (dry ? HOME.sip : 0)) * (st.n ? 1 : 0);
  s.events.push({ t: 'water_draw', idx: i, k: w ? 'well' : 'water', n: Math.round(m.wb * 10) / 10, well: w ? w.id : -1, x: m.c[0], y: m.c[1], tick: s.tick });
  return 1;
}
function pour(s, i, m, st, now, n, e, near) { // verser dans la cruche (à la porte) ou dans l'auge
  if (!(m.wb > 0)) return 1;
  const R = runStep, H = st.to === 'jar' ? homeOf(s, i, e) : null, t = st.to === 'trough' ? troughOf(s, e.town) : null, at = H ? [H.x, H.y] : t ? [t.x, t.y] : null; if (!at) return -1;
  const g = R.reach(s, i, m, at[0], at[1], 1); if (g <= 0) return g;
  if (near && R.beat(m, now)) R.gesture(s, i, 'env', 'pour', st.to, at[0], at[1]);
  if (R.busy(m, now, WGO.pour)) return 0;
  if (H) fillJar(s, H.k, m.wb); else levels(s).set(e.town, Math.min(t.cap, t.lv + m.wb));
  s.events.push({ t: 'water_pour', idx: i, to: st.to, n: Math.round(m.wb * 10) / 10, x: at[0], y: at[1], tick: s.tick }); m.wb = 0;
  return 1;
}

// Ce que dit l'habitant de ce qu'il fait (mindLine.more) ; s'enchaîne aux autres lignes posées avant.
function line(s, i, m) { return LINE[m.k] || (line.prev ? line.prev(s, i, m) : ''); }

// À poser une fois (sim_core.installSim) : buts, gestes, paroles. Sans effet la deuxième fois.
export function installWaterGoals(s) {
  if (!chooseGoal.more.includes(chore)) chooseGoal.more.push(chore, thirst, tend);
  runStep.more.well = well; runStep.more.pour = pour;
  if (mindLine.more !== line && line.prev === undefined) { line.prev = mindLine.more; mindLine.more = line; }
  return s;
}
