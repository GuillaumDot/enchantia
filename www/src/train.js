// www/src/train.js — S'exercer au mannequin et à la cible (pur, 0 DOM/Three/aléa), pour le héros comme pour tous les habitants. Un poste sert
// à une personne à la fois : le mannequin se frappe d'une case voisine (mêlée), la cible se tire de trois à sept cases, la ligne dégagée (tir).
// La main se fait très lentement : une heure utile par jour, et chaque niveau rend la leçon plus maigre (une dizaine de points par jour au
// début, deux ou trois vers le niveau 35, plus rien au niveau 50). À raison d'une heure chaque jour, un novice met trois semaines pour cinq niveaux, deux mois pour dix.
// L'exercice n'ouvre aucun palier (maître, exploit : disciplines.js) et ne fait jamais un doué : le reste s'apprend face à quelqu'un.
// Postes : ceux du tracé (places d'armes, repaires ; entretenus par les leurs) et ceux qu'on bâtit (building.js), que les coups usent.
// Mémoire : ext.trn = [points de mêlée, de tir, jour, minutes du jour] ; qui tient quel poste : s.wt.trn (transitoire).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { getCell, setCell } from './grid.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { solidAt, occupantAt } from './collide.js';
import { roomAt } from './interiors.js';
import { transientOf } from './climate.js';
import { D, discLevel, gainXp } from './disciplines.js';
import { KN, knackUse } from './knack.js';
import { addEffort } from './physique.js';
import { famOf } from './fight_style.js';
import { weaponBase } from './combo.js';
import { wieldWhy, setWield } from './wield.js';

const FL = MATH_CAPS.FLAGS, N = {}, OCC = 1 << 20, INT = 1 << 21;
// rate : points par minute au premier niveau ; top : niveau où l'exercice n'apprend plus ; cap : minutes utiles par jour ; wear : minutes
// d'exercice par point d'usure ; near, far : distance de tir (cases) ; keep : minutes avant qu'un poste délaissé se libère
export const TRAIN = Object.freeze({ rate: 0.2, top: 50, cap: 60, wear: 30, near: 3, far: 7, keep: 4, tired: 190 });
export const POST_FR = Object.freeze({ dummy: 'le mannequin', target: 'la cible' });
const PROP = { prop_dummy: 'dummy', prop_target: 'target' }, D4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

let FIX = null;
function fixed() { // les postes du tracé (les bourgs ne bougent pas) : relevés au premier usage ; id = lieu et rang de l'objet (gfx_town : même rang)
  if (FIX) return FIX; FIX = [];
  for (const t of [...SETTLEMENTS, ...SITES]) (t.props || []).forEach((p, r) => { const k = PROP[p.k]; if (k) FIX.push({ id: `p${t.id}:${r}`, kind: k, x: Math.round(p.x), y: Math.round(p.y), px: p.x, py: p.y, fx: Math.sin(p.rot || 0), fy: Math.cos(p.rot || 0), town: t.id, st: null }); });
  return FIX;
}
const built = (st) => { const a = (st.face | 0) * Math.PI / 2; return { id: 's' + st.uid, kind: st.kind, x: st.x, y: st.y, px: st.x, py: st.y, fx: Math.round(Math.sin(a)), fy: Math.round(Math.cos(a)), town: st.town ?? -1, st }; };
const live = (st) => (st.kind === 'dummy' || st.kind === 'target') && !st.broken && !st.taken && !(st.fire > 0);

// Tous les postes en état à r cases de (x, y), du plus proche au plus lointain ; kind : 'dummy', 'target' ou tous.
export function postsNear(s, x, y, r, kind = '') {
  const out = []; for (const p of fixed()) if ((!kind || p.kind === kind) && cheb(p.x, p.y, x, y) <= r) out.push(p);
  for (const st of s.structures || []) if (live(st) && (!kind || st.kind === kind) && cheb(st.x, st.y, x, y) <= r) out.push(built(st));
  return out.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
}
// Le poste d'identité id, ou null (brisé, en feu, disparu).
export function postOf(s, id) {
  if (id[0] === 'p') return fixed().find((p) => p.id === id) || null;
  const u = +id.slice(1), st = (s.structures || []).find((o) => o.uid === u); return st && live(st) ? built(st) : null;
}
// Ce que l'arme en main demande : la cible pour qui tire, le mannequin pour les autres (poings compris).
export const kindFor = (s, i) => (famOf(weaponBase(s, i)) === 'ranged' ? 'target' : 'dummy');
export const discFor = (kind) => (kind === 'target' ? D.TIR : D.MELEE);

const SHOTS = [5, 4, 6, 3, 7].flatMap((d) => [0, 1, -1, 2, -2].filter((l) => Math.abs(l) <= d * 0.6).map((l) => [d, l])).sort((a, b) => Math.abs(a[0] - 5) + Math.abs(a[1]) * 1.6 - Math.abs(b[0] - 5) - Math.abs(b[1]) * 1.6);
const roomId = (x, y) => { const r = roomAt(x, y); return r && r.in ? r.id : -1; };
function lineClear(s, x, y, p) { // rien de solide entre le tireur et la cible
  const n = Math.ceil(Math.hypot(p.x - x, p.y - y) * 2);
  for (let k = 1; k < n; k++) { const cx = Math.round(x + (p.x - x) * k / n), cy = Math.round(y + (p.y - y) * k / n); if ((cx !== p.x || cy !== p.y) && (cx !== x || cy !== y) && solidAt(s, cx, cy)) return false; }
  return true;
}
const good = (s, i, x, y, p) => !solidAt(s, x, y) && roomId(x, y) === roomId(p.x, p.y) && occupantAt(s, x, y, i) < 0;
// La case d'où i s'exerce au poste p, ou null : devant le mannequin d'abord, puis ses côtés ; face à la cible, à bonne distance.
export function standAt(s, i, p) {
  if (p.kind === 'dummy') return D4.map(([dx, dy]) => [p.x + dx, p.y + dy, dx * p.fx + dy * p.fy]).sort((a, b) => b[2] - a[2]).find((c) => good(s, i, c[0], c[1], p)) || null;
  for (const [d, l] of SHOTS) { // bien en face d'abord, à cinq cases environ
    const x = Math.round(p.x + p.fx * d - p.fy * l), y = Math.round(p.y + p.fy * d + p.fx * l);
    if (good(s, i, x, y, p) && lineClear(s, x, y, p)) return [x, y];
  }
  return null;
}
// Est-il à sa place : d'où il se tient, peut-il frapper ou tirer ?
export function inPlace(s, i, p) {
  const n = getNpc(s, i, N), d = Math.hypot(n.gridX - p.x, n.gridY - p.y); if (roomId(n.gridX, n.gridY) !== roomId(p.x, p.y)) return false;
  if (p.kind === 'dummy') return d > 0 && d <= 1.01;
  return d >= TRAIN.near - 0.5 && d <= TRAIN.far + 1.5 && (n.gridX - p.x) * p.fx + (n.gridY - p.y) * p.fy > d * 0.5 && lineClear(s, n.gridX, n.gridY, p);
}

// --- qui tient le poste ---
const book = (s) => { const T = transientOf(s); return T.trn || (T.trn = { on: {} }); };
const now = (s) => s.day * 1440 + s.minute;
export function holder(s, id) { const o = book(s).on[id]; return o && now(s) - o.t <= TRAIN.keep && getNpc(s, o.i, N).bitFlags & FL.ALIVE ? o.i : -1; }
// i prend le poste (ou le garde) ; faux s'il est à un autre. more : ce que l'appelant y range (brigand, soldat).
export function takePost(s, i, p, more = null) {
  const h = holder(s, p.id); if (h >= 0 && h !== i) return null;
  const B = book(s).on, o = h === i ? B[p.id] : (B[p.id] = { i, t: 0, n: 0 }); o.t = now(s); return more ? Object.assign(o, more) : o;
}
export const leavePost = (s, i, id) => { const o = book(s).on[id]; if (o && o.i === i) delete book(s).on[id]; };
takePost.book = book;
// Le poste libre le plus proche où i peut se mettre : { p, at: [x, y] } ou null ; ok(p) : ceux où il a sa place (son bourg, son camp).
export function findPost(s, i, kind, x, y, r, ok = null) {
  for (const p of postsNear(s, x, y, r, kind)) { if (ok && !ok(p)) continue; const h = holder(s, p.id); if (h >= 0 && h !== i) continue; const at = standAt(s, i, p); if (at) return { p, at }; }
  return null;
}

// --- ce qu'on y gagne ---
// Points gagnés entre la minute a et la minute b du jour, au niveau l (entiers : la somme du jour ne dépend pas du découpage).
export function lesson(l, a, b) { const r = TRAIN.rate * Math.max(0, 1 - l / TRAIN.top), q = Math.min(TRAIN.cap, b), p = Math.min(TRAIN.cap, a); return Math.max(0, Math.floor(q * r + 1e-9) - Math.floor(p * r + 1e-9)); }
export const spentToday = (s, i) => { const t = s.ext[i] && s.ext[i].trn; return t && t[2] === s.day ? t[3] : 0; };

// m minutes d'exercice de i au poste p. Rend { ok, got, left, broke } ; why : 'full' (assez pour aujourd'hui), 'tired', 'none'.
export function trainMinute(s, i, p, m = 1) {
  const e = s.ext[i], n = getNpc(s, i, N); if (!e || !(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.BEAST) return { ok: false, got: 0, why: 'none' };
  if (n.fatigue > TRAIN.tired) return { ok: false, got: 0, why: 'tired' };
  const a = spentToday(s, i); if (a >= TRAIN.cap) return { ok: false, got: 0, why: 'full' };
  const b = Math.min(TRAIN.cap, a + m), d = discFor(p.kind), t = e.trn || (e.trn = [0, 0, 0, 0]); t[2] = s.day; t[3] = b;
  const got = gainXp.slow(s, i, d, lesson(discLevel(s, i, d), a, b));
  if (((b / 5) | 0) > ((a / 5) | 0)) setNpc(s, i, { fatigue: Math.min(255, getNpc(s, i, N).fatigue + 1) }); // une heure d'exercice : 12 points de fatigue
  if (b >= TRAIN.cap) { knackUse(s, i, (e.gear && e.gear.weapon) || 'fists', KN.pts.hit, KN.need[3] - 1); addEffort(s, i, 1); } // la main sait un peu mieux son arme, jamais jusqu'à doué
  return { ok: true, got, left: TRAIN.cap - b, broke: wear(s, i, p, m) };
}
// Les coups usent le poste bâti : un point par demi-heure ; à bout, il tombe en morceaux et la case se libère.
function wear(s, i, p, m) {
  const st = p.st; if (!st) return false; let k = 0; for (let q = 0; q < m; q++) if ((now(s) - q + st.uid * 7) % TRAIN.wear === 0) k++;
  if (!k || (st.hp -= k) > 0) return false;
  st.hp = 0; st.broken = st.taken = true; const v = getCell(s.grid, st.x, st.y); setCell(s.grid, st.x, st.y, (v & ~OCC & ~INT & ~(3 << 10) & 0x00ffffff) >>> 0); // l'entrée reste (son rang est dans la grille des autres), la case se rouvre
  leavePost(s, i, p.id); s.events.push({ t: 'train_break', idx: i, kind: st.kind, x: st.x, y: st.y, tick: s.tick }); return true;
}
// Le coup ou la flèche de cette minute, si on le voit : à l'épée trois coups par cinq secondes, à l'arc un trait. Le rendu le joue (train_fx.js).
export function trainHit(s, i, p) {
  const w = wieldWhy(s, i); if (!w || w === 'train') setWield(s, i, 1, 'train', 30); // l'arme sort pour l'exercice et retourne au fourreau après ; elle n'inquiète personne
  const k = (now(s) + i) % 5; if (p.kind === 'target' ? k !== 0 : k === 2 || k === 4) return false;
  s.events.push({ t: 'train_hit', idx: i, id: p.id, kind: p.kind, x: p.px, y: p.py, n: (now(s) + i * 3) | 0, tick: s.tick }); return true;
}
