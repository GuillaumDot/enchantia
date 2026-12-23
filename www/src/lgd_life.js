// www/src/lgd_life.js — La vie des bêtes légendaires (pur, 0 DOM/Three/aléa : tout dérive de la graine et de ce qui s'est passé).
// Aucune n'apparaît « parce qu'il faut un monstre » : un meneur déjà là, dont le groupe tient depuis longtemps, sans famine, devient la
// bête dont on parle (elect, une fois par jour au plus). Elle gagne le fond du pays, change de gîte tous les LGD.move jours et le
// lendemain d'une chasse manquée (roam), et laisse derrière elle des signes qui renvoient tous à un fait (mark) : son passage, une proie,
// une rapine, un homme tué, un gîte quitté. Ni le registre des causes, ni les cartes, ni les passants ne disent où elle gîte.
// Sauvé dans s.w.lgd : { L: [fiche], D: { espèce: jour de la dernière mort }, K: [mortes, 6 au plus], d: jour de la dernière élection }.
// Fiche : { k espèce, i être, d élue, m gîte du jour…, n hommes tués, b bêtes prises, o anciens gîtes [x, y, …], g signes [[x, y, h, code]],
// z ce que le héros en sait (lgd_trail.js) }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { worldOf } from './climate.js';
import { FAUNA } from './fauna.js';
import { sampleBiome } from './biome.js';
import { tally } from './causes.js';
import { openDens, quiet, wildness, townNear, herdRoom } from './habitat.js';
import { relocate, inView, bring } from './cause_acts.js';
import { LEGENDS, LGD } from './lgd_data.js';

const FL = MATH_CAPS.FLAGS, N = {}, V = {}, O = {};
export const SIGN = Object.freeze({ trace: 0, prey: 1, raid: 2, man: 3, den: 4 });
const clamp = (v, [a, b]) => Math.max(a, Math.min(b, v)), hourOf = (s) => s.day * 24 + Math.floor(s.minute / 60);

export const legendsOf = (s) => (s.w && s.w.lgd ? s.w.lgd.L : []);
export const legendRec = (s, i) => legendsOf(s).find((q) => q.i === i) || null;
export const legendDen = (s, q) => (s.ext[q.i] && s.ext[q.i].den) || q.g.length && q.g[q.g.length - 1] || [0, 0];
// Le groupe grp est-il mené par une bête légendaire ? (on n'en dit le gîte à personne)
export const legendGroup = (s, grp) => legendsOf(s).some((q) => s.ext[q.i] && s.ext[q.i].grp === grp);
const alive = (s, i) => !!(getNpc(s, i, V).bitFlags & FL.ALIVE);
const emit = (s, k, q, more) => { s.events.push({ t: 'lgd', k, sp: q.k, idx: q.i, tick: s.tick, ...more }); return q; };

// Un signe de la bête q en (x, y), posé sur la première case dégagée ; le plus ancien s'efface.
export function mark(s, q, x, y, code) {
  const at = bring.free(s, Math.round(x), Math.round(y)); if (!at || q.g.some((r) => Math.abs(r[0] - at[0]) + Math.abs(r[1] - at[1]) < 3)) return null;
  const r = [at[0], at[1], hourOf(s), code]; q.g.push(r); if (q.g.length > LGD.ring) q.g.shift();
  emit(s, 'sign', q, { x: r[0], y: r[1], code }); return r;
}

// Le meneur du groupe g devient la bête légendaire de son espèce. -> sa fiche
export function crown(s, g) {
  const W = worldOf(s), B = W.lgd || (W.lgd = { L: [], D: {}, K: [] }), i = g.lead, n = getNpc(s, i, N), e = s.ext[i], hp = clamp(Math.round(n.maxHp * LGD.hp), MATH_CAPS.HP_APEX);
  setNpc(s, i, { stage: 2, maxHp: hp, hp, level: (n.level | 0) + LGD.lv }); e.lgd = 1; delete e.cub;
  const q = { k: g.sp, i, d: s.day, m: s.day - LGD.move, n: 0, b: 0, o: [], g: [] }; B.L.push(q); B.d = s.day;
  return emit(s, 'rise', q);
}

const heroNear = (s, x, y) => { if (s.playerIdx < 0) return false; const p = getNpc(s, s.playerIdx, V); return Math.hypot(p.gridX - x, p.gridY - y) <= LGD.wit; };

function elect(s, I, R, B) { // le plus vieux règne, la plus grande troupe, les plus hauts faits ; à égalité, une espèce qui n'en a jamais eu
  let best = null, bv = -1;
  for (const g of I.G.values()) {
    const r = R[g.id], T = LEGENDS[g.sp]; if (!T || !r || g.hum || g.farm !== undefined || g.near || g.x < -1024 || g.n < T.n || (r.f | 0) >= 2 || s.ext[g.lead].cub != null) continue;
    if (B.L.some((q) => q.k === g.sp) || s.day - (B.D[g.sp] ?? -99) < LGD.mourn) continue;
    const age = r.d <= LGD.old ? LGD.age : s.day - r.d; if (age < LGD.age) continue; // déjà là au premier jour : vieux du pays
    const v = Math.min(30, age) + 2 * g.n + tally.of(s, r) + T.w + (B.D[g.sp] === undefined ? 8 : 0) + (hash2D(g.id, s.day, s.seed ^ 0x1e6d) >>> 0) % 12;
    if (v > bv) { bv = v; best = g; }
  }
  return best && crown(s, best);
}

// La bête q et les siens gagnent un autre gîte, au plus sauvage, à l'écart des bourgs mais au pays (LGD.town), l'un des deux derniers seulement faute de mieux. -> vrai si elle a bougé
export function roam(s, I, q) {
  const e = s.ext[q.i], g = e && I.G.get(e.grp); if (!g || g.near) return false;
  const sp = q.k, F0 = FAUNA[sp], old = q.o, L = [];
  const his = legendsOf(s).filter((r) => r !== q).map((r) => legendDen(s, r));
  for (let R = 1; R < 2 && !L.length; R += 0.7) for (const c of openDens(s, sp, g.x, g.y, LGD.span * R, his, LGD.apart, !!(F0 && F0.nest && F0.nest.rim))) { // rien à portée : elle va voir plus loin
    if (c.d < 14 || inView(s, c.x, c.y)) continue; const t = townNear(c.x, c.y, null);
    if (!t || t.d < LGD.town[0] || t.d > LGD.town[1] * R || (F0 && !F0.bio.includes(sampleBiome(s.seed, c.x, c.y, O).b)) || (F0 && !F0.pred && !F0.wood && herdRoom.pasture(s.seed, sp, c.x, c.y) < 0.25)) continue;
    let near = 0; for (let j = 0; j < old.length; j += 2) if (Math.hypot(old[j] - c.x, old[j + 1] - c.y) < 16) near = 1;
    L.push({ c, near, v: Math.min(24, quiet(c.x, c.y)) + 40 * wildness(s.seed, c.x, c.y) + Math.min(45, t.d) - c.d / 5 });
  }
  L.sort((a, b) => a.near - b.near || b.v - a.v); q.m = s.day; delete q.r; while (L.length && L[L.length - 1].near > L[0].near) L.pop(); // un ancien gîte ne sert que s'il n'y a rien d'autre : sinon, passé un mois, plus aucune ne bougeait
  const w = L[(hash2D(q.i, s.day, s.seed ^ 0x70a3) >>> 0) % Math.min(3, L.length || 1)], x = g.x, y = g.y; if (!w || !relocate(s, g.ids, w.c.x, w.c.y)) return false;
  for (const j of g.ids) Object.assign(s.ext[j], { den: [w.c.x, w.c.y], home: [w.c.x, w.c.y] });
  g.x = w.c.x; g.y = w.c.y; const r = s.w.cz.g[g.id]; if (r) r.p = [g.x, g.y];
  if (s.day > q.d) { q.o = [x, y, ...old].slice(0, 4); if (!inView(s, x, y)) mark(s, q, x, y, SIGN.den); }
  emit(s, 'move', q); return true;
}

function pass(s, q) { // sa sortie du jour : un signe à portée de son gîte
  const c = legendDen(s, q);
  for (let t = 0; t < 4; t++) {
    const h = hash2D(q.i * 8 + t, s.day, s.seed ^ 0x5167) >>> 0, a = (h % 628) / 100, d = 9 + ((h >>> 10) % 16), x = c[0] + Math.cos(a) * d, y = c[1] + Math.sin(a) * d;
    if (!inView(s, x, y) && mark(s, q, x, y, SIGN.trace)) return true;
  }
  return false;
}

// La bête q n'est plus : tuée par by (le héros, un habitant), par une autre bête, la faim ou l'âge ; ou domptée (how).
export function fallen(s, q, by = -1, how = '') {
  const B = s.w.lgd, k = B.L.indexOf(q); if (k < 0) return null; B.L.splice(k, 1); B.D[q.k] = s.day;
  if (by >= 0 && getNpc(s, by, V).bitFlags & FL.BEAST) by = (s.ext[by] || {}).follow ? s.playerIdx : -1; // une bête n'est pas un chasseur ; celle du héros l'est pour lui
  const n = getNpc(s, q.i, N), c = q.g[q.g.length - 1] || [n.gridX, n.gridY], off = !n.gridX && !n.gridY, T = { k: q.k, i: q.i, by, d: s.day, x: off ? c[0] : n.gridX, y: off ? c[1] : n.gridY, n: q.n, b: q.b };
  if (how) T.how = how; if (by === s.playerIdx && by >= 0 || (s.ext[by] || {}).follow || heroNear(s, T.x, T.y)) T.h = 1; else if (q.z) { T.z = q.z; T.g = q.g; T.nm = s.ext[q.i] && s.ext[q.i].lgd > 1 ? 1 : 0; } // h : le héros y était ; sinon il la cherche encore
  if (T.h && how !== 'tame' && s.ext[q.i]) s.ext[q.i].lgd = 2; // morte sous ses yeux : il sait son nom, le Livre le dit
  B.K.push(T); if (B.K.length > LGD.dead) B.K.shift();
  if (T.h && by >= 0 && how !== 'tame' && !(s.milestones & 8)) { s.milestones |= 8; s.events.push({ t: 'milestone', key: 'apex_slain', tick: s.tick }); } // jalon « Le grand prédateur abattu »
  emit(s, by >= 0 ? 'slain' : 'lost', q, { by, how, x: T.x, y: T.y }); return T;
}

// Chaque jour (cause_tick.stepCauses) : vérifie, déplace, marque ; élit quand un trône est libre.
export function stepLegends(s, I, R) {
  const W = worldOf(s), B = W.lgd || (W.lgd = { L: [], D: {}, K: [] });
  let moved = false;
  for (const T of B.K) { // morte sans que le héros l'ait su : le pays finit par remarquer qu'on ne la voit plus, puis les derniers signes s'effacent
    if (!T.z && !T.g) continue; const n = s.day - T.d;
    if (n >= 2 * LGD.hush) { delete T.z; delete T.g; T.kn = 1; } else if (n >= LGD.hush && T.by < 0 && !T.hu) { T.hu = 1; emit(s, 'gone', T, { x: T.x, y: T.y }); }
  }
  s.ext.forEach((e, i) => { if (e && e.lgd && !e.tamed && !e.follow && !legendRec(s, i) && alive(s, i)) delete e.lgd; }); // domptée puis rendue au pays : une bête comme les autres
  for (const q of B.L.slice()) {
    const e = s.ext[q.i];
    if (!e || !e.lgd || !alive(s, q.i)) { fallen(s, q); continue; }
    if (e.tamed || e.follow) { fallen(s, q, s.playerIdx, 'tame'); continue; } // l'étalon a trouvé un maître
    if (!moved && (s.day - q.m >= LGD.move || q.r)) { roam(s, I, q); moved = true; } // une par jour : chercher un gîte coûte
    pass(s, q);
  }
  if (s.day < LGD.first || (B.d !== undefined && s.day - B.d < LGD.gap)) return B.L.length;
  for (let k = B.d === undefined ? LGD.start : 1; k > 0 && B.L.length < LGD.max; k--) { const q = elect(s, I, R, B); if (!q) break; roam(s, I, q); pass(s, q); }
  return B.L.length;
}

// Écoute du cœur (s.taps) : ses proies, ses rapines, les hommes qu'elle tue, sa mort.
export function lgdTap(s, ev) {
  const L = legendsOf(s); if (!L.length) return 0; let k = 0;
  for (const e of ev) {
    if (e.t === 'death') {
      const q = legendRec(s, e.idx); if (q) { fallen(s, q, e.by ?? -1); k++; continue; }
      const b = e.by >= 0 && legendRec(s, e.by); if (!b || e.idx === undefined) continue;
      const n = getNpc(s, e.idx, N), man = !(n.bitFlags & FL.BEAST); if (man) b.n++;
      mark(s, b, n.gridX + 1, n.gridY, man ? SIGN.man : SIGN.prey); k++;
    } else if (e.t === 'cause' && (e.k === 'kill' || e.k === 'raid') && e.x !== undefined) {
      const q = L.find((r) => s.ext[r.i] && s.ext[r.i].grp === e.g); if (!q) continue;
      if (e.k === 'raid') q.b++; const h = hash2D(e.x, e.y, hourOf(s)) >>> 0;
      if (!inView(s, e.x, e.y)) mark(s, q, e.x + (h % 9) - 4, e.y + ((h >>> 5) % 9) - 4, e.k === 'raid' ? SIGN.raid : SIGN.prey); k++;
    }
  }
  return k;
}
