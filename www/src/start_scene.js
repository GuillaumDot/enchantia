// www/src/start_scene.js — Ce que le départ du héros trouve autour de lui (pur, aléa = graine). Rien n'est décor : le miséreux, le loup, le
// roulier dépouillé sont des êtres de la simulation, l'abri et le feu des ouvrages, la cargaison éventrée un vrai tas au sol.
//   startScene(s)         après le peuplement, avant les tenues (sim_core.populateWorld) : miséreux, loup, abri de l'ermite ;
//   startScene.late(s)    règles branchées (sim_core.installSim) : la charrette versée rejoint les autres (caravan.js), cheval mort, témoin ; et les
//                         réveils de start_scene2.js, qui demandent la loi, le feu ou le sous-sol ;
//   startScene.tracks(s)  les pas des pillards, frais, qui s'éloignent de l'épave (transitoires : reposés après le Worker) ;
//   startScene.winter(s)  WinterSpawnSafety : qui s'éveille ou débarque l'hiver a des haillons doublés et un feu à portée de marche.
import { MATH_CAPS } from './data_world.js';
import { dispatchIntent, getNpc, setNpc, hash2D } from './state.js';
import { generateUniqueNpcProfile } from './progression.js';
import { getCell } from './grid.js';
import { SETTLEMENTS } from './settlement.js';
import { placeModule } from './building.js';
import { hearthLit } from './hearth.js';
import { markZone } from './wounds.js';
import { dropAt } from './ground.js';
import { cartsOf } from './caravan.js';
import { faunaNpc } from './fauna.js';
import { leaveTrack } from './tracks.js';
import { zoneGraph } from './zone_graph.js';
import { LATE2 } from './start_scene2.js'; import { dreamMem } from './dream_mem.js'; import { curfewHero } from './law_watch.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const SCENE = Object.freeze({ poor: 3, wolfHp: 0.55, fire: 6, lining: 6, steps: 9 }); // miséreux ; loup : part de vie ; feu de l'hiver (cases) ; chaleur des haillons doublés ; pas des pillards
const H = (s, x, y, k) => hash2D(x * 31 + k, y, s.seed ^ 0x5ce9e) >>> 0;
const free = (s, x, y) => !(s.blocked && s.blocked(x, y, s.playerIdx)) && (getCell(s.grid, x, y) & 15) !== 4 && !((getCell(s.grid, x, y) >>> 20) & 1);
const onWay = (sc, x, y) => { // entre lui et la caméra : rien ne s'y installe
  if (!sc.from) return x === sc.x && y === sc.y;
  const dx = sc.from[0] - sc.x, dy = sc.from[1] - sc.y, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - sc.x) * dx + (y - sc.y) * dy) / L));
  return Math.hypot(x - sc.x - dx * t, y - sc.y - dy * t) < 1.3;
};
function cell(s, sc, x, y, r0, r1, salt, taken = []) { // case libre entre r0 et r1 de (x, y), hors du chemin
  const a0 = (H(s, x, y, salt) % 628) / 100;
  for (let r = r0; r <= r1; r++) for (let k = 0; k < 16; k++) {
    const cx = Math.round(x + Math.cos(a0 + k * 0.3927) * r), cy = Math.round(y + Math.sin(a0 + k * 0.3927) * r);
    if (free(s, cx, cy) && !onWay(sc, cx, cy) && !taken.some((t) => t[0] === cx && t[1] === cy)) { taken.push([cx, cy]); return [cx, cy]; }
  }
  return null;
}
function folk(s, at, o) { // un sans-toit de plus, sans sac lui non plus (pocket.js) : ancres de sa journée (npc_routine.js), profil tiré par la graine
  const i = dispatchIntent(s, { type: 'spawn', npc: { gridX: at[0], gridY: at[1], faction: 1, bitFlags: FL.CIVIL, zone: 1, copper: o.copper } }); if (!(i >= 0)) return -1;
  generateUniqueNpcProfile(s, i); setNpc(s, i, { primaryDisc: o.cls, level: 1 });
  Object.assign(s.ext[i], { cls: o.cls, home: at, work: at, hearth: o.hearth, wf: o.wf, town: o.town, nosac: 1 }, o.job ? { job: o.job } : {});
  return i;
}

const SET = {
  slum(s, sc) { // d'autres miséreux dorment et mendient là : on n'est pas le premier
    const taken = []; let n = 0;
    for (let k = 0; k < SCENE.poor; k++) { const at = cell(s, sc, sc.x, sc.y, 2, 4, 11 + k, taken); if (at && folk(s, at, { cls: 7, job: 'beggar', copper: 1 + (H(s, at[0], at[1], 3) % 4), hearth: [sc.x, sc.y], wf: [sc.x, sc.y], town: sc.town }) >= 0) n++; }
    return n;
  },
  wolf(s, sc) { // un jeune loup blessé à la patte, seul lui aussi : il n'est à personne et ne mord pas ; le nourrir (taming.js), ou le laisser
    const at = cell(s, { ...sc, from: null }, sc.x, sc.y, 1, 2, 21); if (!at) return 0;
    const i = dispatchIntent(s, { type: 'spawn', npc: { gridX: at[0], gridY: at[1], zone: 1, faction: 3, bitFlags: FL.BEAST, beastVar: 0, stage: 0, copper: 0, hunger: 90 } }); if (!(i >= 0)) return 0;
    const n = getNpc(s, i, N); setNpc(s, i, { hp: Math.max(1, Math.round(n.maxHp * SCENE.wolfHp)) });
    s.ext[i] = Object.assign(s.ext[i] || { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 }, { calm: 1e12, home: at, den: at });
    markZone(s, i, 4, { cut: 2, blood: 1, cover: false }); sc.wolf = i;
    return 1;
  },
  hermit(s, sc) { // deux pans de mur, une paillasse, un foyer froid : l'abri de celui qui vivait là avant
    const taken = [], bed = cell(s, sc, sc.x, sc.y, 2, 3, 31, taken); if (!bed) return 0;
    const me = s.playerIdx, dx = Math.sign(bed[0] - sc.x) || 1, dy = Math.sign(bed[1] - sc.y) || 1; let n = 0;
    const put = (k, x, y, hp) => { if (!free(s, x, y) || onWay(sc, x, y)) return null; const r = placeModule(s, me, k, x, y, { free: true }); if (!r.ok) return null; const st = s.structures[r.sidx - 1]; if (hp) st.hp = Math.max(1, Math.round(st.max * hp)); n++; return st; };
    for (const [x, y] of [[bed[0] + dx, bed[1]], [bed[0], bed[1] + dy], [bed[0] + dx, bed[1] + dy]]) put('wall_wood', x, y, 0.3); // l'angle qui coupe le vent
    put('bed', bed[0], bed[1], 0.4);
    const fire = cell(s, sc, sc.x, sc.y, 1, 3, 41, taken), st = fire && put('campfire', fire[0], fire[1]); if (st) st.out = 1; // des cendres d'avant-hier
    return n;
  }
};

export function startScene(s) { const sc = s.start; if (!sc || s.playerIdx < 0 || !SET[sc.kind]) return 0; return SET[sc.kind](s, sc); }

// L'épave : une charrette de plus dans s.w.carts, morte comme caravan.wreck la laisserait, son cheval tué, ce que les pillards ont laissé. Rend les cases prises.
function wreck(s, sc) {
  const L = cartsOf(s), [cx, cy] = sc.cart, T = townNear(cx, cy), taken = [[cx, cy]], hx = cell(s, sc, cx, cy, 1, 2, 51, taken) || [cx, cy];
  L.push({ id: L.reduce((m, c) => Math.max(m, c.id), 0) + 1, r: sc.road[0], d: 1, k: sc.road[1], g: {}, c: 0, st: 2, w: 0, rot: 0, h: -1, drv: -1, off: 1, own: T.id, x: hx[0], y: hx[1], cx, cy });
  const h = dispatchIntent(s, { type: 'spawn', npc: { gridX: hx[0], gridY: hx[1], zone: 1, faction: 3, bitFlags: FL.BEAST, beastVar: 3, stage: 0, copper: 0, hp: 100, maxHp: 100 } });
  if (h >= 0) { s.ext[h] = Object.assign(s.ext[h] || {}, { kind: 'horse', calm: 1e12, home: hx }); markZone(s, h, 0, { cut: 3, blood: 3, cover: false }); setNpc(s, h, { hp: 0, bitFlags: (getNpc(s, h, N).bitFlags & ~FL.ALIVE) | FL.DEAD | FL.CARCASS, actionAnim: 4 }); }
  dropAt(s, cx, cy, { wheat: 2, plank: 1, wool: 1 }); return taken;
}
const townNear = (x, y) => SETTLEMENTS.filter((t) => t.r > 0).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
const LATE = {
  convoy(s, sc) {
    const [cx, cy] = sc.cart, T = townNear(cx, cy), taken = wreck(s, sc), w = cell(s, sc, cx, cy, 2, 3, 61, taken), plaza = [Math.round(T.x), Math.round(T.y) + 1];
    if (w) { const i = folk(s, w, { cls: 5, copper: 2, hearth: plaza, wf: [cx, cy], town: T.id }); if (i >= 0) { const n = getNpc(s, i, N); setNpc(s, i, { hp: Math.round(n.maxHp * 0.6), moral: 60 }); markZone(s, i, 2, { cut: 1, blood: 1, tear: 1 }); s.ext[i].inv = {}; s.ext[i].gear = { weapon: 'fists', armor: null }; sc.wit = i; } } // le témoin : un voyageur resté là, à pied, sans rien
    const f = cell(s, sc, cx, cy, 6, 9, 71, taken); if (f) { const i = dispatchIntent(s, { type: 'spawn', npc: { gridX: f[0], gridY: f[1], zone: 1, copper: 0, ...faunaNpc('fox', false, 200) } }); if (i >= 0) s.ext[i] = Object.assign(s.ext[i] || {}, { kind: 'fox', home: f, den: f }); } // le charognard attend son heure
    markZone(s, s.playerIdx, 3, { bruise: 2 });
  }
};
startScene.late = (s) => { // une seule fois, monde neuf ou successeur
  const sc = s.start, n0 = s.npcCount; if (!sc || sc.done || !s.w) return 0; sc.done = 1; const f = LATE[sc.kind] || LATE2[sc.kind]; if (f) f(s, sc, { cell, folk, wreck }); dreamMem(s, n0); // le lieu, puis ce dont il se souvient
  for (let i = n0; i < s.npcCount; i++) zoneGraph.stamp(s, i); // nés après installZones : leur zone, leur sous-zone
  startScene.fresh(s); return f ? 1 : 0;
};
startScene.fresh = (s) => { startScene.tracks(s); LATE2.fresh(s); if (s.start && s.start.fate && s.start.town >= 0) curfewHero.spare(s, s.start.town); }; // ce qui ne se sauve pas, reposé quand le monde du Worker s'ouvre ici
startScene.words = (s) => LATE2.words(s);

startScene.tracks = (s) => { // vers le repaire le plus proche : qui sait lire les traces saura où est passé le reste
  const sc = s.start, T = s.wt && s.wt.tracks; if (!sc || sc.kind !== 'convoy' || !sc.cart) return 0;
  const [cx, cy] = sc.cart; let who = -1, bd = 1e9, bx = 0, by = 0, k = 0;
  for (let i = 0; i < s.npcCount; i++) { const n = getNpc(s, i, N); if (n.faction !== 2 || !(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.BEAST) continue; const d = Math.hypot(n.gridX - cx, n.gridY - cy); if (d < bd) { bd = d; who = i; bx = n.gridX; by = n.gridY; } }
  if (who < 0) return 0;
  if (T) for (let j = 0; j < T.t.length; j++) if (T.who[j] === who) T.t[j] = -1e9; // reposées quand il ouvre les yeux : elles sont fraîches
  const a = Math.atan2(by - cy, bx - cx), dir = (Math.round(Math.atan2(bx - cx, cy - by) / (Math.PI / 4)) + 8) & 7; // a : place des pas ; dir : 0 = nord, sens horaire (tracks.js)
  for (const side of [-1, 1]) for (let j = 1; j <= SCENE.steps; j++) { const x = Math.round(cx + Math.cos(a) * j * 1.4 - Math.sin(a) * side), y = Math.round(cy + Math.sin(a) * j * 1.4 + Math.cos(a) * side); if (free(s, x, y)) { leaveTrack(s, who, x, y, dir, 'human', 1); k++; } }
  return k;
};

startScene.winter = (s) => { // saison 1 = hiver : des haillons doublés, et un feu public ou un feu de bois mort allumé tout près
  if ((s.season | 0) !== 1 || s.playerIdx < 0) return false;
  const p = getNpc(s, s.playerIdx, N), e = s.ext[s.playerIdx], sc = { x: p.gridX, y: p.gridY }; e.lined = SCENE.lining;
  setNpc(s, s.playerIdx, { cold: 0 }); if (LATE2.roofed(sc.x, sc.y)) return true;
  if (hearthLit.at(s, sc.x, sc.y, SCENE.fire)) return true;
  const at = cell(s, sc, sc.x, sc.y, 1, 4, 81), r = at && placeModule(s, s.playerIdx, 'campfire', at[0], at[1], { free: true });
  return !!(r && r.ok);
};
