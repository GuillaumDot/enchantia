// www/src/levels.js — Changer de niveau dans un bâtiment (pur, 0 DOM/Three/aléa). Le héros garde sa vraie case ; la pièce où il est montre un niveau
// à la fois (r.lv). Quand il prend l'escalier, les meubles et les cloisons du niveau quitté laissent la place à ceux du nouveau, et tout ce qui se
// trouvait là (habitants, dormeurs, dépouilles, tas) reçoit une case repliée (fold.js), d'où il revient quand le héros redescend. Les compagnons
// présents suivent, et qui te court après. Le héros sorti, tombé ou emporté ailleurs, la pièce se remet d'elle-même au rez-de-chaussée (stepLevels, à chaque pas).
// Sauvegarde : s.settings.lvl = [numéro de pièce, niveau] tant que le héros n'est pas au rez-de-chaussée.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { ROOMS, roomAt, roomById, furnAt } from './interiors.js';
import { foldX, levelOf, realX } from './fold.js';
import { groundOf } from './ground.js';
import { standUp } from './obj_use.js';
import { occupied } from './npc_path.js';
import { roomBlock } from './doors.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, key = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0, D4 = [[0, 1], [1, 0], [0, -1], [-1, 0]];
const set = (s) => s.settings || (s.settings = {});

// La case libre la plus proche du devant de l'escalier (elle comprise si stair) sur le niveau montré, en suivant le sol et les cloisons.
function nearStair(s, r, i, stair = false) {
  const seen = new Set([key(r.stair.x, r.stair.y), key(...r.stair.f)]), q = [r.stair.f];
  for (let h = 0; h < q.length; h++) {
    const [x, y] = q[h]; if ((h || stair) && !furnAt.solid(x, y) && !occupied(s, x, y, i)) return q[h];
    for (const [a, b] of D4) { const u = x + a, v = y + b, k = key(u, v); if (!seen.has(k) && roomAt(u, v) === r && !furnAt(u, v) && !furnAt.cut(x, y, u, v)) { seen.add(k); q.push([u, v]); } }
  }
  return null;
}

// La pièce r montre désormais le niveau k. Rend faux si ce niveau n'existe pas ou s'il est déjà montré.
export function setLevel(s, r, k) {
  const from = r && r.levels ? r.lv : 0, p = s.playerIdx; if (!r || !r.levels || from === k || !roomAt.level(r, k)) return false;
  const o0 = set(s).lvl; if (k && o0 && o0[0] !== r.id) setLevel(s, roomById(o0[0]), 0); // une seule pièce à la fois hors de son rez-de-chaussée (héritier au lit dans un autre logis)
  const near = [], piles = []; if (p >= 0 && roomAt.on(r, getNpc(s, p, P).gridX, P.gridY)) standUp(s, p);
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N); if (i === p && levelOf(n.gridX) === null) continue; if (roomAt(n.gridX, n.gridY) !== r) continue;
    const lv = levelOf(n.gridX), e = s.ext[i] || {}; if (lv === k) { setNpc(s, i, { gridX: realX(n.gridX) }); continue; } if (lv !== null) continue;
    if (e.peer && e.aw === undefined && n.bitFlags & FL.ALIVE) { if (e.on) standUp(s, i); near.push(i); continue; } // l'invité d'une île ouverte est toujours au niveau montré : il monte et descend avec son hôte
    const t = s.th && s.th[i], hot = t && t.st >= 3 && t.m !== 'stalk' && !(n.bitFlags & FL.BEAST) && Math.max(Math.abs(n.gridX - P.gridX), Math.abs(n.gridY - P.gridY)) <= 3; // lancé à tes trousses : l'escalier ne le sème pas
    if (n.bitFlags & FL.ALIVE && (e.follow || e.tamed || hot) && p >= 0 && roomAt(getNpc(s, p, P).gridX, P.gridY) === r && e.order !== 'hold') { near.push(i); continue; } // il monte avec toi
    if (e.on) standUp(s, i); setNpc(s, i, { gridX: foldX(n.gridX, from) });
  }
  const G = groundOf(s); for (const [q, o] of [...G]) { if (roomAt(o.x, o.y) !== r) continue; const lv = levelOf(o.x); if (lv !== null && lv !== k) continue; G.delete(q); o.x = lv === null ? foldX(o.x, from) : realX(o.x); piles.push(o); } // les tas du niveau quitté se rangent, ceux du nouveau reviennent
  for (const o of piles) G.set(key(o.x, o.y), o); if (piles.length) G.rev = (G.rev | 0) + 1;
  roomAt.show(r, k); const S = set(s); if (k) S.lvl = [r.id, k]; else delete S.lvl;
  for (const i of near) { const c = nearStair(s, r, i, true); setNpc(s, i, { gridX: c ? c[0] : r.stair.f[0], gridY: c ? c[1] : r.stair.f[1] }); if (s.rt) s.rt[i] = null; }
  return true;
}

// Le héros prend l'escalier de sa pièce vers le niveau k : il arrive sur la case de devant ; qui s'y tenait s'écarte.
setLevel.climb = (s, r, k) => {
  if (!setLevel(s, r, k)) return false; const p = s.playerIdx, [x, y] = r.stair.f;
  setNpc(s, p, { gridX: x, gridY: y });
  for (let i = 0; i < s.npcCount; i++) { const n = getNpc(s, i, N); if (i === p || n.gridX !== x || n.gridY !== y) continue; const c = nearStair(s, r, i); if (c) setNpc(s, i, { gridX: c[0], gridY: c[1] }); }
  s.events.push({ t: 'level', idx: p, rid: r.id, k, tick: s.tick }); return true;
};

// Chez l'invité d'une île (online_mirror.js) : le niveau que montre l'hôte, L = [pièce, niveau] ou null ; les êtres, eux, arrivent déjà rangés.
setLevel.show = (s, L) => { const S = set(s), o = S.lvl && roomById(S.lvl[0]); if (o && o.levels) roomAt.show(o, 0); const r = L && roomById(L[0]); if (r && r.levels && roomAt.show(r, L[1])) S.lvl = L; else delete S.lvl; };

// À chaque pas : le héros n'est plus dans la pièce dont on montre l'étage, elle revient au rez-de-chaussée ; héritier trouvé au lit à l'étage, on y va.
// Une fois par minute de jeu : personne ne reste coincé hors de vue avec une affaire dehors (recruté, en route, appelé au guet) ; e.lg : roulier ou éclaireur couché à l'auberge.
const gutted = (s, r) => !!(roomBlock.works && roomBlock.works.gut(s, r.x, r.y)); // maison en pièces, à ciel ouvert (works.js)
export function stepLevels(s, minute = false) {
  const p = s.playerIdx, S = s.settings || {}; if (p < 0 || s.net) return; // invité d'une île : le niveau montré est celui de l'hôte (setLevel.show)
  const h = getNpc(s, p, P), up = levelOf(h.gridX); if (up !== null) { const r = roomAt(h.gridX, h.gridY); if (!r || !setLevel(s, r, up)) setNpc(s, p, { gridX: realX(h.gridX) }); getNpc(s, p, P); }
  if (S.lvl) { const r = roomById(S.lvl[0]); if (!r || !r.levels) delete S.lvl; else if (P.bitFlags & FL.PRISON || roomAt(P.gridX, P.gridY) !== r || (S.lvl[1] > 0 && gutted(s, r))) setLevel(s, r, 0); } // toit et plancher tombés : tout le monde se retrouve en bas
  if (!minute) return; const d = s.dv;
  for (let i = 0, b = 4; i < s.npcCount; i++, b += 64) {
    const x = d.getInt16(b, true); if (levelOf(x) === null || i === p) continue;
    const n = getNpc(s, i, N), r = roomAt(x, n.gridY), e = s.ext[i] || {}, rt = s.rt && s.rt[i], lost = !r || !r.levels || !roomAt.level(r, levelOf(x)) || (levelOf(x) > 0 && gutted(s, r));
    if (!lost && (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.PRISON)) continue;
    if (!lost && levelOf(x) === r.lv) { setNpc(s, i, { gridX: realX(x) }); continue; }
    const away = (e.follow && e.order !== 'hold') || (!e.lg && (e.go || e.cart !== undefined)) || (s.wd && s.wd.up[i] !== undefined) || (rt && !rt.in && s.tick - rt.seen < 20) || n.bitFlags & (FL.COMBAT | FL.FLEE); if (!lost && !away) continue;
    const c = lost && !(r && r.levels && r.out) ? e.home || [realX(x), n.gridY] : r.out; setNpc(s, i, { gridX: Math.round(c[0]), gridY: Math.round(c[1]) }); if (rt) { rt.in = 0; rt.rw = null; rt.path = null; }
  }
}

// Partie neuve ou rechargée : toutes les pièces au rez-de-chaussée, puis le niveau où le héros avait sauvegardé, sans rien déplacer ; qui se tenait dans la cage
// (on y marchait avant que l'escalier la remplisse) se retrouve devant.
stepLevels.load = (s) => {
  for (const r of ROOMS) if (r.lv) roomAt.show(r, 0);
  const S = s.settings || {}, r = S.lvl && roomById(S.lvl[0]); if (S.lvl && !(r && r.levels && roomAt.show(r, S.lvl[1]))) delete S.lvl;
  for (let i = 0; i < s.npcCount; i++) { const n = getNpc(s, i, N), r = roomAt(n.gridX, n.gridY), c = r && r.stair; if (c && realX(n.gridX) === c.x && n.gridY === c.y) setNpc(s, i, { gridX: n.gridX + c.n[0], gridY: n.gridY + c.n[1] }); }
  stepLevels(s, true); return s;
};
