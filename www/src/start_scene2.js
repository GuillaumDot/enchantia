// www/src/start_scene2.js — Ce que trouvent autour d'eux ceux qui rêvent d'un autre réveil (start_sites2.js ; pur, aléa = graine). Rien n'est
// décor : les pillards viennent de la bande voisine, le meurtrier de l'auberge est un habitant, le maître de la ferme son vrai fermier, le procès
// un vrai procès, l'incendie un vrai incendie. Et rien n'y est donné : les morts ont les poches retournées.
//   LATE2[départ](s, sc, K)   une fois, règles branchées (start_scene.late) ; K = { cell, folk, stamp, wreck } ;
//   LATE2.fresh(s)            ce qui ne se sauve pas : la maison en feu (reposée après le Worker) ;
//   LATE2.words(s)            [[qui, ce qu'il dit]] quand le héros ouvre les yeux.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { roomAt, roomById } from './interiors.js';
import { placeModule } from './building.js';
import { markZone } from './wounds.js';
import { dropAt } from './ground.js';
import { outfitNpc } from './outfit.js';
import { remember } from './memo.js';
import { soc } from './repute.js';
import { jailPlayer, arrestChoose } from './justice.js';
import { mtOf, MOOT } from './moot.js';
import { igniteLot } from './fire.js';
import { lightTorch } from './light.js';
import { ugOf } from './mine_map.js';
import { pass, landing } from './mine_walk.js';
import { passDrain } from './drain_walk.js';
import { mouthNear } from './drain_map.js';

const FL = MATH_CAPS.FLAGS, N = {}, AWAY = FL.BEAST | FL.PRISON | FL.DEAD | FL.GHOST;
const ACT = Object.freeze(['theft', 'theft', 'brawl', 'poach']); // la faute rêvée (dream_core.FATE.fault) : l'acte au dossier ; aucune : on le prend pour un autre
const isGuard = (s, i, n) => ((((s.ext[i] || {}).cls) ?? n.primaryDisc) & 7) === 0;
function nearest(s, x, y, ok, R = 60) { // les vivants qui conviennent, du plus proche au plus lointain
  const L = []; for (let i = 0; i < s.npcCount; i++) { if (i === s.playerIdx) continue; const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & AWAY || (n.ageLife & 7) < 3) continue; const d = Math.hypot(n.gridX - x, n.gridY - y); if (d <= R && ok(n, s.ext[i] || {}, i)) L.push([d, i]); }
  return L.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((q) => q[1]);
}
const place = (s, i, at, more = {}) => { const f = getNpc(s, i, N).bitFlags; setNpc(s, i, { gridX: at[0], gridY: at[1], bitFlags: f & ~FL.ASLEEP, ...more }); if (s.rt) s.rt[i] = undefined; };
const lay = (s, i, z, cut = 3) => { markZone(s, i, z, { cut, blood: 3, tear: 1 }); const e = s.ext[i], n = getNpc(s, i, N); e.inv = {}; if (e.gear) e.gear.weapon = 'fists'; setNpc(s, i, { hp: 0, copper: 0, stateTimer: 0, actionAnim: 4, bitFlags: (n.bitFlags & ~(FL.ALIVE | FL.ASLEEP)) | FL.DEAD }); };
const corpse = (s, at, o, K, z = 0) => { const i = at ? K.folk(s, at, { copper: 0, ...o }) : -1; if (i >= 0) { outfitNpc(s, i); lay(s, i, z); } return i; }; // un inconnu, mort de la main de quelqu'un, déjà fouillé
const hurt = (s, part, marks) => { const p = getNpc(s, s.playerIdx, N); setNpc(s, s.playerIdx, { hp: Math.max(1, Math.round(p.maxHp * part)) }); for (const [z, o] of marks) markZone(s, s.playerIdx, z, o); };
const sync = (s, sc, yaw) => { const p = getNpc(s, s.playerIdx, N); sc.x = p.gridX; sc.y = p.gridY; sc.from = null; sc.in = 1; if (yaw !== undefined) sc.yaw = yaw; }; // il n'est plus au jour : la scène le suit

export const LATE2 = {
  ambush(s, sc, K) { // deux de la bande voisine sont restés garder la prise ; le roulier n'a pas eu ta chance
    const taken = K.wreck(s, sc), [cx, cy] = sc.cart; corpse(s, K.cell(s, sc, cx, cy, 1, 3, 101, taken), { cls: 5 }, K);
    const f = K.cell(s, sc, cx, cy, 5, 7, 103, taken); if (!f) return;
    placeModule(s, s.playerIdx, 'campfire', f[0], f[1], { free: true }); const L = nearest(s, cx, cy, (n, e) => n.faction === 2 && e.lead >= 0, 1e4).slice(0, 2); sc.foes = [];
    for (const i of L) { const at = K.cell(s, sc, f[0], f[1], 1, 2, 107, taken); if (!at) continue; place(s, i, at); Object.assign(s.ext[i], { home: at, hearth: f, work: [cx, cy] }); setNpc(s, i, { bitFlags: getNpc(s, i, N).bitFlags | FL.ASLEEP }); sc.foes.push(i); }
    hurt(s, 0.7, [[1, { bruise: 2, blood: 1 }]]);
  },
  inn(s, sc, K) { // un voyageur, une lame entre les côtes ; celui qui l'a fait dort non loin, et la garde cherchera quelqu'un
    const v = corpse(s, sc.body, { cls: 5 }, K), by = nearest(s, sc.x, sc.y, (n, e, i) => n.faction === 1 && e.town === sc.town && !isGuard(s, i, n))[0] ?? -1; sc.dead = v;
    if (v >= 0 && by >= 0) { sc.by = by; remember(s, 'kill', by, v, { x: sc.x, y: sc.y, noWit: 1 }); }
    const S = soc(s), L = S.law[sc.town] || (S.law[sc.town] = [0, 0, s.day, 0]); L[0] = Math.max(L[0], 1); L[2] = s.day; L[4] = 1; hurt(s, 0.8, [[1, { bruise: 2 }]]);
  },
  jail(s, sc) { // un vrai dossier, une vraie cellule, un vrai procès : à onze heures, sur la place
    const tn = sc.town, S = soc(s), k = ACT[sc.fate ? sc.fate.fault : 0] || ACT[0]; S.law[tn] = [2, 0, s.day, 0]; (S.wy || (S.wy = {}))[tn] = k;
    const r = (arrestChoose.trial && arrestChoose.trial(s, tn, 2)) || jailPlayer(s, tn, 1), j = S.jail, it = j && j.mt !== undefined && mtOf(s).L.find((q) => q.i === j.mt); if (!r || !j) return;
    if (it && s.minute < MOOT.try - MOOT.gather) { it.d = s.day; j.until = s.day + 1; sc.today = 1; } const m = roomById(j.rid); sync(s, sc, m ? Math.atan2(m.d[0], m.d[1]) : undefined);
    sc.says = nearest(s, sc.x, sc.y, (n, e, i) => isGuard(s, i, n), 14)[0] ?? -1;
  },
  pit(s, sc, K) { // deux autres n'ont pas eu ta chance ; le fossoyeur s'aperçoit que tu respires
    const taken = []; for (let k = 0; k < 2; k++) corpse(s, K.cell(s, sc, sc.x, sc.y, 1, 2, 111 + k, taken), { cls: 7 }, K, k);
    const at = K.cell(s, sc, sc.x, sc.y, 2, 4, 117, taken), i = at ? K.folk(s, at, { cls: 5, copper: 3, hearth: at, wf: at, town: sc.town }) : -1; if (i >= 0) { outfitNpc(s, i); sc.says = i; }
    hurt(s, 0.45, [[0, { bruise: 3, blood: 1, tear: 2 }], [1, { bruise: 2, blood: 1 }]]);
  },
  master(s, sc, K) { // le fermier du lieu : tu as mangé son pain, dormi dans son foin
    const i = nearest(s, sc.farm[0], sc.farm[1], (n, e, j) => n.faction === 1 && e.town === sc.town && !isGuard(s, j, n) && !!e.work && Math.hypot(e.work[0] - sc.farm[0], e.work[1] - sc.farm[1]) < 8)[0] ?? nearest(s, sc.x, sc.y, (n, e, j) => n.faction === 1 && e.town === sc.town && !isGuard(s, j, n))[0] ?? -1;
    const at = i >= 0 && K.cell(s, sc, sc.x, sc.y, 1, 2, 121, []); if (at) { place(s, i, at); s.ext[i].op = -15; sc.says = i; }
  },
  wreck(s, sc, K) { // une barque ouverte sur les cailloux ; ils étaient plusieurs
    const taken = [], live = K.cell(s, sc, sc.x, sc.y, 2, 4, 131, taken); corpse(s, K.cell(s, sc, sc.x, sc.y, 1, 3, 133, taken), { cls: 5 }, K, 1);
    const i = live ? K.folk(s, live, { cls: 5, copper: 0, hearth: live, wf: live, town: sc.town }) : -1; if (i >= 0) { const n = getNpc(s, i, N); setNpc(s, i, { hp: Math.round(n.maxHp * 0.6), moral: 60 }); markZone(s, i, 4, { bruise: 2, tear: 1 }); s.ext[i].inv = {}; s.ext[i].gear = { weapon: 'fists', armor: null }; sc.says = i; }
    for (let k = 0; k < 3; k++) { const c = K.cell(s, sc, sc.x, sc.y, 1, 4, 137 + k, taken); if (c) dropAt(s, c[0], c[1], { plank: 1 }); }
    hurt(s, 0.75, [[2, { bruise: 1 }], [4, { bruise: 2, tear: 1 }]]); setNpc(s, s.playerIdx, { cold: 60 });
  },
  blaze(s, sc, K) { // ceux qui vivaient là sont dehors, pieds nus dans la rue
    const l = SETTLEMENTS[sc.town].lots[sc.lot], taken = [], home = (n, e) => n.faction === 1 && !!(e.house || e.home) && Math.hypot((e.house || e.home)[0] - l.x, (e.house || e.home)[1] - l.y) <= 4;
    let L = nearest(s, sc.x, sc.y, home).slice(0, 3); if (!L.length) { sc.near = 1; L = nearest(s, sc.x, sc.y, (n, e, i) => n.faction === 1 && e.town === sc.town && !isGuard(s, i, n)).slice(0, 2); } // maison vide : les voisins
    for (const i of L) { const at = K.cell(s, sc, sc.x, sc.y, 2, 4, 141, taken); if (at) { place(s, i, at); if (sc.says === undefined) sc.says = i; } }
    markZone(s, s.playerIdx, 0, { tear: 1 });
  },
  sewer(s, sc, K) { // au pied de l'échelle ; un sans-toit y dort aussi, sa torche plantée dans la vase
    const q = mouthNear(s, sc.x, sc.y, 6); if (!q) return; passDrain(s, s.playerIdx, q, 'in'); sync(s, sc);
    const at = landing(s, -1, sc.x + 1, sc.y), i = K.folk(s, at, { cls: 7, job: 'beggar', copper: 1, hearth: at, wf: at, town: sc.town }); if (i < 0) return;
    s.ext[i].inv = { ...s.ext[i].inv, torch: 1 }; lightTorch(s, i); sc.says = i; hurt(s, 0.85, [[1, { bruise: 2 }]]);
  },
  mine(s, sc, K) { // le plafond est tombé ; le jour est de l'autre côté du boyau, pas celui qui creusait avec toi
    const U = ugOf(s).list.find((q) => q.key === sc.mine); if (!U) return; pass(s, s.playerIdx, U, 'in'); const at = deep(s, 9); if (at) setNpc(s, s.playerIdx, { gridX: at[0], gridY: at[1] }); sync(s, sc);
    const taken = [[sc.x, sc.y]]; corpse(s, K.cell(s, sc, sc.x, sc.y, 1, 3, 151, taken), { cls: 5 }, K, 1); for (let k = 0; k < 3; k++) { const c = K.cell(s, sc, sc.x, sc.y, 1, 4, 153 + k, taken); if (c) dropAt(s, c[0], c[1], { stone: 1 }); }
    const f = K.cell(s, sc, sc.x, sc.y, 2, 4, 159, taken); if (f) placeModule(s, s.playerIdx, 'campfire', f[0], f[1], { free: true }); hurt(s, 0.6, [[1, { bruise: 2 }], [3, { bruise: 3, tear: 1 }]]);
  }
};
function deep(s, far) { // au fond du boyau : la case la plus loin de l'échelle, à far pas au plus
  const p = getNpc(s, s.playerIdx, N), Q = [[p.gridX, p.gridY, 0]], seen = new Set([p.gridX + ',' + p.gridY]); let best = null;
  for (let k = 0; k < Q.length && k < 400; k++) { const [x, y, d] = Q[k]; if (d && (!best || d > best[2])) best = Q[k]; if (d >= far) break; for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const q = (x + a) + ',' + (y + b); if (!seen.has(q) && !s.blocked(x + a, y + b)) { seen.add(q); Q.push([x + a, y + b, d + 1]); } } }
  return best;
}
LATE2.fresh = (s) => { const sc = s.start; if (!sc || sc.kind !== 'blaze') return null; const T = SETTLEMENTS[sc.town]; return igniteLot(s, T, T.lots[sc.lot], 'fire'); };

const SAY = { // ce qu'on entend en ouvrant les yeux
  jail: (sc) => (sc.today ? 'Debout. C\'est aujourd\'hui qu\'on te juge.' : 'Debout. Ton tour viendra.'), pit: () => 'Par la flamme… ça respire encore, là-dessous.',
  master: () => 'Debout, là-dedans ! Mon foin n\'est pas une auberge !', wreck: () => 'Tu vis ? La barque, elle… il n\'y a plus de barque.', blaze: (sc) => (sc.near ? 'Au feu ! ' : 'Ma maison ! ') + 'De l\'eau ! Vite, de l\'eau !', sewer: () => 'Tu viens de là-haut ? Personne ne descend ici exprès.'
};
LATE2.words = (s) => { const sc = s.start, f = sc && SAY[sc.kind]; if (!f || !(sc.says >= 0) || sc.says >= s.npcCount) return []; const n = getNpc(s, sc.says, N); return n.bitFlags & FL.ALIVE && !(n.bitFlags & FL.ASLEEP) ? [[sc.says, f(sc)]] : []; };
LATE2.roofed = (x, y) => !!roomAt(x, y) || x < -1024; // sous un toit ou sous terre : ni neige, ni feu à y poser (start_scene.winter)
