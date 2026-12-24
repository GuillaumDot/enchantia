// www/src/pvp_apex.js — L'apex errant et la Citadelle (pur) : un seul wyrm au centre de l'île PvP. Le jour il dort dans la cour, sur son trésor ;
// la nuit il chasse les bêtes et les morts des anneaux 3 à 5, le vent dans le dos (air_life.js), et rentre à l'aube y poser ce qu'il a pris. Tué, un autre vient par le ciel après
// neuf à quatorze jours : jamais deux à la fois, jamais sous les yeux du héros.
//   Z.p.ap = [PV % (0 : mort), x, y, état (0 à la Citadelle, 1 en chasse, + 16 sorti dans la grille), jour du retour, proies prises, sac { objet: nombre }]
//   Z.p.c  = [trésor { objet: nombre } (0 une fois le coffre posé), jour du dernier pillage, pillages, coffre (rang dans s.structures + 1 ; -1 : un tas),
//             maître du trône (0 personne, 1 l'apex, 2 le héros), depuis quel jour, unités vues dans le coffre]
// Le trésor n'est jamais tiré d'une table : ce que les expéditions d'avant y ont laissé au premier jour, puis les dépouilles de ses proies et ce
// que les siens ramassent au sol des anneaux 3 à 5 (sacs, armes tombées). Un pillage amène des gardes (pvpCamps.guards).
// Événements { t: 'zone', z: 5 } : 'pvp_apex' { how: 'sky' | 'dead' }, 'pvp_loot' { n (pillages), idx }, 'pvp_throne' { who: 0 à 2 }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { onPvp } from './isles.js';
import { straitOf } from './strait.js';
import { zoneAt } from './biome.js';
import { znOf } from './zone_state.js';
import { inView, bring } from './cause_acts.js';
import { placeModule } from './building.js';
import { groundOf, removePile, dropAt, pileAt } from './ground.js';
import { CAMP, pvpSheet } from './pvp_fauna.js';
import { pvpCamps, AWAY, HEAD } from './pvp_camps.js';
import { stepAirLife } from './air_life.js';

const AP = Object.freeze({ back: [9, 6], every: 24, weak: 45, bite: 115, heal: 14, lvl: 18, hp: 520, max: 60, coins: 2000 }); // retour : jours, écart ; il chasse une nuit sur deux ou trois, puis digère ; sous ces PV il reste au gîte ; coup ; PV par jour ; plafonds du coffre
const FL = MATH_CAPS.FLAGS, N = {}, seedOf = (s) => (s.grid ? s.grid.seed : s.seed) >>> 0, roll = (s, a, b) => hash2D(a, b, s.seed ^ 0x41e5) >>> 0;
const night = (hour) => hour >= 19 || hour < 5;

export const pvpApex = {
  AP, night, gid: 1e6,
  cit: (s) => straitOf(seedOf(s)).cit,
  chestAt(s) { const c = pvpApex.cit(s), x = Math.cos(c.a), y = Math.sin(c.a); return [Math.round(c.x - x * 2.6 - y * 2), Math.round(c.y - y * 2.6 + x * 2)]; }, // au pied du trône (settle_strait.citadel)
  throneAt(s) { const c = pvpApex.cit(s); return [c.x - Math.cos(c.a) * 3.4, c.y - Math.sin(c.a) * 3.4]; },
  start(s, Z) { const c = pvpApex.cit(s), h = roll(s, 0, 7); Z.p.ap = [100, c.x, c.y, 0, 0, 0, {}]; Z.p.c = [{ copper: 140 + h % 160, ingot_silver: 2, ingot_gold: 1 + (h >>> 9) % 2, scale: 2, sword_steel: 1 }, 0, 0, 0, 1, 1, 0]; },
  // L'inventaire du trésor, où qu'il soit : dans l'état, dans le coffre, ou en tas. null : le coffre a disparu.
  hoard(s, Z) { const c = Z.p.c; if (!c[3]) return c[0]; if (c[3] < 0) { const p = pileAt(s, ...pvpApex.chestAt(s)); return p ? p.inv : null; } const st = s.structures[c[3] - 1]; return st && st.kind === 'chest' && !st.broken && !st.taken ? st.inv || (st.inv = {}) : null; },
  units: (inv) => { let n = 0; for (const k in inv || {}) if (inv[k] > 0) n += k === 'copper' ? 1 : inv[k]; return n; },
  store(s, Z, items) { // du butin de plus au trésor
    const c = Z.p.c; let I = pvpApex.hoard(s, Z), n = 0; if (!I) { if (c[3] < 0) { const [x, y] = pvpApex.chestAt(s), p = dropAt(s, x, y, items, { keep: 1, title: 'Trésor de la Citadelle' }); c[6] = pvpApex.units(p && p.inv); return 1; } c[3] = 0; I = c[0] = {}; }
    for (const k in items) if (items[k] > 0) { const max = k === 'copper' ? AP.coins : AP.max, v = Math.min(max, (I[k] | 0) + items[k]); n += v - (I[k] | 0); I[k] = v; }
    c[6] = c[3] ? pvpApex.units(I) : 0; return n;
  },
  home(s, Z) { const a = Z.p.ap, c = pvpApex.cit(s); if (pvpApex.units(a[6])) { pvpApex.store(s, Z, a[6]); a[6] = {}; } a[1] = c.x; a[2] = c.y; a[3] &= AWAY; }, // rentré : il pose son sac
  die(s, Z, x, y) { // tué dans la grille : ce qu'il portait tombe avec lui ; ses écailles et son cœur sont sur la dépouille
    const a = Z.p.ap, c = Z.p.c, d = s.day; if (pvpApex.units(a[6])) dropAt(s, x, y, a[6], { title: 'Prises du wyrm' });
    Z.p.ap = [0, x, y, 0, d + AP.back[0] + roll(s, d, 5) % AP.back[1], a[5], {}]; c[4] = 0; c[5] = d; znOf.tell(s, 'pvp_apex', 5, { how: 'dead' });
  }
};

pvpApex.hour = (s, G, Z, h, hour) => {
  const a = Z.p.ap; if (!(a[0] > 0) || a[3] & AWAY) return 0; // mort, ou dans la grille : pvp_near.js le mène
  if (a[3]) pvpApex.home(s, Z); // l'heure d'avant il chassait : il est rentré avec ses prises
  if (!night(hour) || a[0] < AP.weak || roll(s, h, 1) % AP.every) return 0;
  const P = pvpCamps.plan(s, G), d = (q) => stepAirLife.cost(s, a[1], a[2], q.x, q.y), L = pvpCamps.rows(Z).filter((q) => q.z >= 3 && !(q.r[1] & AWAY) && q.r.length > HEAD && pvpSheet(q.r[0]).camp !== CAMP.MONSTER).map((q) => ({ ...q, ...pvpCamps.post(P, q.z, q.j, q.r) })).sort((p, q) => d(p) - d(q)).slice(0, 4);
  return L.length ? pvpApex.eat(s, Z, h, L[roll(s, h, 2) % L.length]) : 0;
};
pvpApex.eat = (s, Z, h, q) => { // il fond sur le groupe q ({ z, r, x, y }), loin des regards
  const a = Z.p.ap, f = pvpCamps.force(q.z, q.r);
  a[3] |= 1; a[1] = q.x; a[2] = q.y; const bag = [0, 0, 0, 0, a[6]], n = pvpCamps.maul(q.r, AP.bite, roll(s, h, 3) >>> 7, bag), B = a[6].bones | 0; if (B) { delete a[6].bones; pvpCamps.drop(Z.p.r[q.z - 1], 'bones', B); } // peaux et cornes dans son sac ; les os restent où ils sont tombés
  a[5] += n; a[0] = Math.max(20, Math.min(100, a[0] - Math.round(f / 9) + n * 8)); pvpCamps.tally(Z); znOf.tell(s, 'pvp_raid', q.z, { a: 'wyrm', b: pvpSheet(q.r[0]).k, n }); return n;
};

pvpApex.day = (s, G, Z, d) => {
  const a = Z.p.ap, c = pvpApex.cit(s), seed = seedOf(s); if (a[0] > 0) a[0] = Math.min(100, a[0] + (a[3] & AWAY ? 0 : AP.heal));
  else if (d >= a[4] && !inView(s, c.x, c.y, 12)) { Z.p.ap = [100, c.x, c.y, 0, 0, 0, {}]; Z.p.c[4] = 1; Z.p.c[5] = d; znOf.tell(s, 'pvp_apex', 5, { how: 'sky' }); } // un autre a vu la place vide : il vient du large, par le ciel
  if (!(Z.p.ap[0] > 0) || inView(s, c.x, c.y, 12)) return; // personne pour amasser, ou on le verrait faire
  for (const p of [...groundOf(s).values()]) if (!p.own && !p.keep && onPvp(seed, p.x, p.y) && zoneAt.pvp(seed, p.x, p.y) && zoneAt(seed, p.x, p.y) >= 3 && !inView(s, p.x, p.y, 8) && p.title !== 'Charnier' && pvpApex.units(p.inv)) { pvpApex.store(s, Z, p.inv); removePile(s, p); } // ce qui est tombé sur ses terres ; ce que le héros a posé lui reste
};

const hoardOut = (s, Z) => { // le trésor se pose dans la cour avant que le héros la voie : un coffre ; plus de place dans s.structures, un tas
  const c = Z.p.c, [x, y] = pvpApex.chestAt(s); if (c[3] || !pvpApex.units(c[0]) || s.playerIdx < 0 || inView(s, x, y)) return;
  for (const [a, b] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) if (!c[3] && !(s.blocked && s.blocked(x + a, y + b)) && placeModule(s, s.playerIdx, 'chest', x + a, y + b, { free: true }).ok) { const st = s.structures[s.structures.length - 1]; st.owner = -1; st.inv = c[0]; c[3] = s.structures.length; }
  if (!c[3]) { dropAt(s, x, y, c[0], { keep: 1, title: 'Trésor de la Citadelle' }); c[3] = -1; }
  c[0] = 0; c[6] = pvpApex.units(pvpApex.hoard(s, Z));
};

// Le héros dans les parages, chaque minute : le trésor et les restes se posent hors de sa vue, un vol se voit et réveille le wyrm, le trône se prend.
pvpApex.near = (s, G, Z, here) => {
  const c = Z.p.c, a = Z.p.ap, C = pvpApex.cit(s), p = getNpc(s, s.playerIdx, N), px = p.gridX, py = p.gridY, by = (x, y, d) => Math.hypot(px - x, py - y) < d; if (!here) return;
  if (by(C.x, C.y, 72)) {
    hoardOut(s, Z); const I = c[3] ? pvpApex.hoard(s, Z) : null, n = pvpApex.units(I);
    if (c[3] && n < c[6] && by(C.x, C.y, C.r + 8)) { if (c[1] !== s.day || !c[2]) c[2]++; c[1] = s.day; znOf.tell(s, 'pvp_loot', 5, { n: c[2], idx: s.playerIdx }); pvpApex.rouse(s, 14); } if (c[3]) c[6] = n; if (c[3] && !I) { c[3] = 0; c[0] = {}; }
    const [tx, ty] = pvpApex.throneAt(s); if (!(a[0] > 0) && c[4] !== 2 && by(tx, ty, 2.2) && !pvpApex.held(s, C)) { c[4] = 2; c[5] = s.day; znOf.tell(s, 'pvp_throne', 5, { who: 2 }); }
  }
  if (G && G.rings) G.rings.forEach((R, i) => { const q = Z.p.r[i], o = R.poles[0]; if (i > 3 || !pvpApex.units(q[4]) || !by(o.x, o.y, 72) || inView(s, o.x, o.y, 3)) return; const at = bring.free(s, o.x, o.y); if (at) { dropAt(s, at[0], at[1], q[4], { title: 'Charnier' }); q[4] = {}; } });
};
// Un charnier que le héros n'a pas emporté et ne voit plus rentre dans les nombres : ses os peuvent se relever (pvp_camps.js).
pvpApex.lift = (s, Z) => { for (const p of [...groundOf(s).values()]) if (p.title === 'Charnier' && !p.own && !inView(s, p.x, p.y, 6)) { const q = Z.p.r[zoneAt(seedOf(s), p.x, p.y) - 1]; if (q) for (const k in p.inv) if (p.inv[k] > 0) pvpCamps.drop(q, k, p.inv[k]); removePile(s, p); } };
pvpApex.rouse = (s, d) => { const p = getNpc(s, s.playerIdx, N), x = p.gridX, y = p.gridY; for (let i = 0; i < s.npcCount; i++) if (s.ext[i] && s.ext[i].pvc === CAMP.MONSTER) { const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || Math.hypot(n.gridX - x, n.gridY - y) > d) continue; setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP }); s.ext[i].prov = s.tick + 600; if (s.rt && s.rt[i]) s.rt[i].wk = s.tick + 600; } }; // qui touche au trésor réveille ses gardiens
pvpApex.held = (s, C) => { for (let i = 0; i < s.npcCount; i++) if (s.ext[i] && s.ext[i].pvc !== undefined) { const n = getNpc(s, i, N); if (n.bitFlags & FL.ALIVE && Math.hypot(n.gridX - C.x, n.gridY - C.y) < C.r + 6) return true; } return false; }; // quelqu'un tient encore la cour
