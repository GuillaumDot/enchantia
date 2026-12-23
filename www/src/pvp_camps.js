// www/src/pvp_camps.js — La vie des trois camps de l'île PvP hors de la vue du héros (pur) : des nombres, aucun être dans la grille. Ils se
// battent entre eux, guérissent, se reproduisent, reviennent ; qui est sorti dans la grille (pvp_near.js) n'est pas touché ici.
// État, dans s.w.zn.p.r[z - 1] = [têtes des bêtes, des morts, des monstres, groupes, restes] :
//   groupe  [espèce (rang dans PVP_KINDS), poste, échéance, …têtes] ; poste : 0 au gîte, 1 à 3 devant un débouché, 4 à 6 à une entrée de la
//           citadelle, + 16 (AWAY) sorti dans la grille ; échéance : jour où d'autres arriveront (0 : aucune) ; tête : ses PV en % (1 à 100), ou
//           un petit : - le jour de sa naissance. Un groupe éteint garde sa place : son rang est son nom (pvpCamps.gid).
//   restes  { objet: nombre } : ce que les morts de l'anneau ont laissé (os, peaux, écailles), amassé à son pôle Loot
// D'où viennent les têtes, jamais du vide : une portée (deux adultes, hors de l'hiver) ; à la nage, une vraie bête d'une meute de l'île PvE qui la
// quitte (migrant), ou du large quand le pays n'en a plus à donner ; un mort de plus se lève des os laissés sans sépulture dans l'anneau.
// Événements { t: 'zone', z } : k 'pvp_raid' { a, b (espèces), n (morts) } ; 'pvp_come' { sp, n, how: 'born' | 'kin' | 'swim' | 'sea' | 'rise' }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { znOf } from './zone_state.js';
import { blank, inView } from './cause_acts.js';
import { PVP, PVP_KINDS, CAMP, pvpSheet, pvpHead, pvpPlan } from './pvp_fauna.js';

const FL = MATH_CAPS.FLAGS, N = {}, clamp = (a, b, v) => Math.max(a, Math.min(b, v));
export const AWAY = 16;
export const HEAD = 3; // sorti dans la grille ; rang de la première tête d'un groupe
const RAID = Object.freeze({ every: 9, reach: 130, blow: 42, heal: 10, feed: 12, bones: 1, keep: 16, wait: [3, 5] }); // une rixe toutes les 9 heures ; cases entre deux ennemis ; PV % d'un coup à forces égales ; par jour ; repas du vainqueur ; os qu'il faut à un mort pour se lever ; restes gardés par objet ; jours avant un arrivant
const roll = (s, a, b) => hash2D(a, b, s.seed ^ 0x6c3d1) >>> 0, seedOf = (s) => (s.grid ? s.grid.seed : s.seed) >>> 0;

export const pvpCamps = {
  gid: (z, j) => 1e6 + z * 32 + j, // ext.grp de ses membres quand ils sont dans la grille : hors du registre des causes (s.w.cz)
  plan: (s, G) => pvpPlan(seedOf(s), G && G.seed === seedOf(s) ? G.rings : null), // les pôles du graphe ne valent que pour sa graine
  post: (P, z, j, r) => { const q = r[1] & 15; return q ? P.posts[q - 1] : P.slots[z - 1][j]; },
  rows(Z) { const L = []; Z.p.r.forEach((q, i) => q[3].forEach((r, j) => L.push({ z: i + 1, j, r }))); return L; },
  adults: (r) => { let n = 0; for (let i = HEAD; i < r.length; i++) if (r[i] > 0) n++; return n; },
  force(z, r) { let f = 0; for (let i = HEAD; i < r.length; i++) f += pvpHead.force(r[0], z, r[i], i - HEAD); return f; },
  tally(Z) { let n = 0; Z.p.r.forEach((q) => { q[0] = q[1] = q[2] = 0; for (const r of q[3]) { q[pvpSheet(r[0]).camp] += r.length - HEAD; n += r.length - HEAD; } }); return n; }, // têtes de l'île, l'apex à part
  drop(q, k, n = 1) { q[4][k] = Math.min(RAID.keep, (q[4][k] | 0) + n); }, // un reste de plus dans l'anneau q
  vacate(s, i) { // l'être quitte la grille sans mourir : sa place est libre pour une autre bête, comme après cause_acts.slay
    const f = getNpc(s, i, N).bitFlags; setNpc(s, i, { hp: 0, stateTimer: 0, gridX: 0, gridY: 0, bitFlags: f & ~(FL.ALIVE | FL.DEAD | FL.CARCASS | FL.COMBAT | FL.FLEE | FL.ASLEEP | FL.HOSTILE) });
    s.ext[i] = blank(); for (const k of ['eco', 'react', 'th', 'hug']) if (s[k]) delete s[k][i]; if (s.rt && s.rt[i]) s.rt[i] = undefined;
  }
};

pvpCamps.start = (s, G, Z) => { // le premier jour : chacun à son gîte, et les restes des combats d'avant
  const P = pvpCamps.plan(s, G);
  Z.p.r = P.slots.map((R, i) => [0, 0, 0, R.map((q) => { const r = [q.k, 0, 0]; for (let m = 0; m < q.n; m++) r.push(100); return r; }), { bones: 2 + i, pelt: 1 + (i >> 1), ...(i > 1 ? { hide: 1 } : {}) }]);
  pvpCamps.tally(Z);
};

// Une vraie bête de l'espèce k quitte sa meute (quatre adultes au moins, hors de la vue du héros) pour passer le détroit : la plus proche.
function migrant(s, k, at) {
  const S = pvpSheet(k), G = {}; let best = -1, bd = 1e9;
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N), e = s.ext[i]; if (!e || e.grp === undefined || !(n.bitFlags & FL.BEAST) || !(n.bitFlags & FL.ALIVE) || (S.old ? e.kind || (n.beastVar & 3) !== S.v : e.kind !== S.k)) continue;
    if (e.pvc !== undefined || e.tamed || e.follow || e.lgd || e.boss || e.farm !== undefined || e.mst !== undefined || !(n.stage | 0) || inView(s, n.gridX, n.gridY, 8)) continue;
    (G[e.grp] || (G[e.grp] = [])).push([i, Math.hypot(n.gridX - at.x, n.gridY - at.y)]);
  }
  for (const g in G) if (G[g].length >= 4) for (const [i, d] of G[g]) if (d < bd && !G[g].some(([j]) => s.ext[j].lead === i)) { bd = d; best = i; }
  if (best < 0) return false;
  pvpCamps.vacate(s, best); return true;
}

function come(s, Z, z, r, n, hp, how) { for (let i = 0; i < n; i++) r.push(hp); r[2] = 0; znOf.tell(s, 'pvp_come', z, { sp: PVP_KINDS[r[0]], n, how }); return n; }

function live(s, Z, P, q, d) { // un jour d'un groupe
  const { z, j, r } = q, S = pvpSheet(r[0]), T = P.slots[z - 1][j], ring = Z.p.r[z - 1], h = roll(s, d * 8 + z, 100 + j); let n = r.length - HEAD, all = 0; for (const o of Z.p.r) all += o[0] + o[1] + o[2];
  for (let i = HEAD; i < r.length; i++) r[i] = r[i] > 0 ? Math.min(100, r[i] + RAID.heal) : d + r[i] >= PVP.grow ? 100 : r[i];
  const free = PVP.cap - 1 - all, room = Math.min(T.max - n, free);
  if (room <= 0) { // plus de place au gîte : un jeune s'en va grossir un groupe des siens qui manque de têtes, ailleurs sur l'île
    r[2] = 0; const o = free > 0 && pvpCamps.adults(r) >= 3 && h % (S.birth + 1) === 0 ? pvpCamps.rows(Z).find((g) => g.r !== r && g.r[0] === r[0] && !(g.r[1] & AWAY) && g.r.length - HEAD < P.slots[g.z - 1][g.j].min) : null;
    if (o) { come(s, Z, o.z, o.r, 1, 80, 'kin'); if (S.camp !== CAMP.DEAD) r[r.length - 1] = -d; else r.pop(); } return; // son petit frère prend sa place ; un mort de moins ici
  }
  if (S.camp === CAMP.DEAD) { if ((ring[4].bones | 0) >= RAID.bones && h % 3 === 0) { if ((ring[4].bones -= RAID.bones) <= 0) delete ring[4].bones; come(s, Z, z, r, 1, 60, 'rise'); } return; } // un mort de plus, fait des os laissés là
  if (pvpCamps.adults(r) >= 2) { r[2] = 0; if (s.season !== 1 && h % S.birth === 0) come(s, Z, z, r, Math.min(room, S.litter[0] + (h >>> 8) % (S.litter[1] - S.litter[0] + 1)), -d, 'born'); return; }
  if (n >= T.min) return; // un solitaire à sa place
  if (!r[2]) { r[2] = d + RAID.wait[0] + (h >>> 5) % RAID.wait[1]; return; }
  if (d < r[2]) return;
  if (migrant(s, r[0], P.posts[0])) come(s, Z, z, r, 1, 70, 'swim'); else if (h % 3 === 0) come(s, Z, z, r, Math.min(room, 2), 70, 'sea'); else r[2] = d + 3;
}

function watch(s, Z, d) { // qui guette chaque débouché aujourd'hui, et qui garde la citadelle : un jour sur quatre, personne
  const L = pvpCamps.rows(Z).filter((q) => !(q.r[1] & AWAY)), held = new Set(); for (const q of pvpCamps.rows(Z)) if (q.r[1] & AWAY) held.add(q.r[1] & 15); for (const q of L) q.r[1] = 0;
  const near = L.filter((q) => q.z <= 2 && pvpCamps.adults(q.r) >= 2), kin = L.filter((q) => q.z >= 4 && pvpSheet(q.r[0]).camp === CAMP.MONSTER && q.r.length > HEAD).reverse();
  for (let m = 1; m <= 3; m++) { const h = roll(s, d, 40 + m); if (held.has(m) || h % 4 === 0 || !near.length) continue; near.splice((h >>> 4) % near.length, 1)[0].r[1] = m; }
  for (let g = pvpCamps.guards(Z, d), m = 4; g > 0 && kin.length && m <= 6; g--, m++) if (!held.has(m)) kin.shift().r[1] = m;
}
// Gardes de la citadelle : autant que de pillages passés (trois au plus), un de moins tous les six jours sans pillard ; aucun tant que le héros tient le trône.
pvpCamps.guards = (Z, d) => { const c = Z.p.c; return c[2] && c[4] !== 2 ? clamp(0, 3, Math.min(3, c[2]) - Math.floor((d - c[1]) / 6)) : 0; };

pvpCamps.day = (s, G, Z, d) => {
  const P = pvpCamps.plan(s, G);
  for (const q of pvpCamps.rows(Z)) if (!(q.r[1] & AWAY)) { live(s, Z, P, q, d); pvpCamps.tally(Z); }
  if (d % 4 === 0) for (const q of Z.p.r) for (const k in q[4]) if (q[4][k] > 6 && --q[4][k] <= 0) delete q[4][k]; // le temps et les rongeurs reprennent ce qui s'entasse
  watch(s, Z, d);
};

// Les coups d'une rixe sur le groupe r (de l'anneau z) : dmg PV %, l'un après l'autre, les petits en dernier. Rend le nombre de morts ; leurs restes vont à l'anneau q.
pvpCamps.maul = (r, dmg, h, q) => {
  let dead = 0;
  while (dmg > 0 && r.length > HEAD) {
    const A = []; for (let i = HEAD; i < r.length; i++) if (r[i] > 0) A.push(i); const i = A.length ? A[h % A.length] : r.length - 1, hp = Math.max(1, r[i]);
    if (hp > dmg) { r[i] -= Math.round(dmg); if (r[i] < 1) r[i] = 1; break; }
    dmg -= hp; dead++; if (r[i] > 0) { const S = pvpSheet(r[0]); pvpCamps.drop(q, 'bones'); if (S.loot[0] && S.loot[0] !== 'bones') pvpCamps.drop(q, S.loot[0]); } r.splice(i, 1);
  }
  return dead;
};

pvpCamps.hour = (s, G, Z, h) => { // une rixe entre deux groupes ennemis voisins : la force compte, le terrain et la chance aussi
  if (roll(s, h, 1) % RAID.every) return 0;
  const P = pvpCamps.plan(s, G), L = pvpCamps.rows(Z).filter((q) => !(q.r[1] & AWAY) && q.r.length > HEAD).map((q) => ({ ...q, ...pvpCamps.post(P, q.z, q.j, q.r), c: pvpSheet(q.r[0]).camp })), A = L.filter((q) => pvpCamps.adults(q.r)); if (!A.length) return 0;
  const a = A[roll(s, h, 2) % A.length], d = (q) => Math.hypot(q.x - a.x, q.y - a.y), E = L.filter((q) => q.c !== a.c && d(q) < RAID.reach).sort((p, q) => d(p) - d(q)).slice(0, 3); if (!E.length) return 0;
  return pvpCamps.clash(s, Z, h, a, E[roll(s, h, 3) % E.length]);
};
pvpCamps.clash = (s, Z, h, a, b) => { // { z, j, r } a tombe sur b, chez b, sans que personne le voie
  const ring = Z.p.r[b.z - 1], H = roll(s, h, 4), fa = pvpCamps.force(a.z, a.r) * (0.7 + (H & 255) / 425), fb = pvpCamps.force(b.z, b.r) * 1.15, k = Math.sqrt(fa / Math.max(1, fb));
  const n = pvpCamps.maul(b.r, clamp(8, 130, RAID.blow * k), H >>> 9, ring) + pvpCamps.maul(a.r, clamp(8, 130, RAID.blow / k), H >>> 15, ring), w = k >= 1 ? a.r : b.r;
  if (n) for (let i = HEAD; i < w.length; i++) if (w[i] > 0) w[i] = Math.min(100, w[i] + RAID.feed); // le vainqueur mange
  pvpCamps.tally(Z); znOf.tell(s, 'pvp_raid', b.z, { a: PVP_KINDS[a.r[0]], b: PVP_KINDS[b.r[0]], n }); return n;
};
