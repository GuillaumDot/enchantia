// www/src/patrol.js — Rondes, fouilles et relèves (pur, 0 DOM/Three/aléa), à la manière d'une base gardée : chaque lieu a son
// parcours de ronde (bourg clos : portes et pieds de tours reliés par les rues ; village : ses entrées et sa place ; repaire : le tour
// de la palissade). Le rondier va d'un point à l'autre, s'arrête, regarde dehors puis de côté, repart ; deux rondiers se croisent en
// sens contraire et échangent deux mots. Un bruit (serrure qui grince, dormeur réveillé, « Halte » ignoré), un doute de sentinelle :
// le plus proche va voir, fouille du regard, puis « Rien… un chat. ». Après une alerte, les brigands se dispersent autour du dernier
// endroit où ils ont vu le héros et fouillent. Un corps trouvé, un guetteur qui ne répond plus à la relève : l'alerte, la vigilance.
// Transitoire : r.bt (rang sur le parcours) dans s.rt, s.wd.B (parcours), s.wd.iv (qui va voir quoi), s.wd.cht (derniers échanges).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { wd, wardOf, placeById, night } from './ward.js';
import { postsOf, postOf } from './ward_posts.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
export const BEAT = Object.freeze({ pause: [60, 150], look: 60, ivT: 900, chat: 900, search: [3, 6], stuck: 24 }); // pas (100 ms)
const LINES = Object.freeze({
  town: ['Rien à signaler.', 'La relève tarde encore.', 'T\'as entendu ? … Non, rien.', 'Encore deux heures avant la soupe.', 'Garde l\'œil sur la route.'],
  wary: ['Le capitaine veut qu\'on double les rondes.', 'Ouvre l\'œil, il y a eu du grabuge.', 'On ne dort pas cette nuit.'],
  camp: ['Le chef dort, lui.', 'J\'entends des loups.', 'Si le guet vient, on file par le ravin.', 'Passe-moi la gourde.', 'Encore une nuit à se geler.'],
  calm: ['Rien… sans doute un chat.', 'J\'ai dû rêver.', 'Le vent, rien que le vent.'], campCalm: ['Rien. Un renard.', 'Personne. J\'ai cru…']
});
const free = (s, x, y) => !(s.blocked && s.blocked(x, y));
function freeNear(s, x, y) { x = Math.round(x); y = Math.round(y); for (let r = 0; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (free(s, x + dx, y + dy)) return [x + dx, y + dy]; return null; }

// Parcours de ronde du lieu id : [{ x, y, fx, fy }] dans l'ordre du tour (calculé une fois par monde).
export function beatOf(s, id) {
  const W = wd(s), B = W.B || (W.B = {}); if (B[id]) return B[id];
  const t = placeById(id), P = postsOf(s, id), kind = wardOf(s, id).kind, out = []; B[id] = out; if (!t) return out;
  const c = t.camp || [t.x, t.y], pts = [];
  const add = (x, y, look) => { const q = freeNear(s, x, y); if (!q || pts.some((p) => Math.abs(p.x - q[0]) + Math.abs(p.y - q[1]) < 3)) return; const a = Math.atan2(q[1] - c[1], q[0] - c[0]); pts.push({ x: q[0], y: q[1], a, fx: look ? Math.round(q[0] + Math.cos(a) * 5) : c[0], fy: look ? Math.round(q[1] + Math.sin(a) * 5) : c[1] }); };
  if (kind === 'camp') { const R = (t.r || 6) - 2.5; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + 0.3; add(c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R, 1); } } // dedans, le long de la palissade
  else {
    for (const q of P.posts) if (q.x !== undefined && q.k !== 'fire') add(q.x, q.y, 1);
    const R = t.r * (t.walls && t.walls.length ? 0.55 : 0.7), n = Math.max(4, Math.min(8, pts.length));
    for (let k = 0; k < n; k++) { const a = (k + 0.5) * 2 * Math.PI / n; add(t.x + Math.cos(a) * R, t.y + Math.sin(a) * R, 0); }
  }
  pts.sort((p, q) => p.a - q.a);
  out.push(...pts); return out;
}

const pauseOf = (s, i, k) => { const [a, b] = BEAT.pause, v = wardOf(s, s.ext[i].town).v; return Math.round((a + (hash2D(i, k, s.seed | 0) >>> 0) % (b - a)) * (v >= 40 ? 0.5 : 1)); }; // aux aguets : pauses écourtées
const aim = (r, w) => { r.tx = w.x; r.ty = w.y; r.path = null; r.stuck = 0; r.face = 0; };
const near1 = (n, x, y) => Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y)) <= 1;

// Le PNJ i va voir (x, y) : il y marche, regarde autour, puis revient à sa ronde. Rend vrai si l'ordre est neuf.
export function investigate(s, i, x, y, T = BEAT.ivT) {
  const W = wd(s), iv = W.iv || (W.iv = {}); if (i < 0 || i === s.playerIdx) return false;
  const o = iv[i]; if (o && o.t > s.tick && Math.abs(o.x - x) + Math.abs(o.y - y) < 3) return false;
  iv[i] = { x: Math.round(x), y: Math.round(y), t: s.tick + T, at: 0 };
  s.events.push({ t: 'ward', k: 'look', idx: i, x, y, tick: s.tick });
  return true;
}
// Un bruit en (x, y) : le guetteur éveillé le plus proche (r cases) va voir. Rend son index, ou -1.
export function hearNoise(s, x, y, r = 10) {
  let best = -1, bd = r * r + 1;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.qt === undefined || i === s.playerIdx || (s.wd && s.wd.up[i] !== undefined)) continue;
    const n = getNpc(s, i, O); if ((n.bitFlags & (FL.ALIVE | FL.ASLEEP | FL.COMBAT)) !== FL.ALIVE) continue;
    const d = (n.gridX - x) ** 2 + (n.gridY - y) ** 2; if (d < bd) { bd = d; best = i; }
  }
  if (best >= 0) investigate(s, best, x, y);
  return best;
}

function chat(s, i, n, id, camp) { // deux du guet arrêtés côte à côte : deux mots, pas plus d'un échange par lieu toutes les 90 s
  const W = wd(s), C = W.cht || (W.cht = {}); if (C[id] > s.tick) return;
  for (let j = 0; j < s.npcCount; j++) {
    if (j === i || !s.ext[j] || s.ext[j].town !== id || s.ext[j].qt === undefined) continue;
    const q = getNpc(s, j, O); if ((q.bitFlags & (FL.ALIVE | FL.ASLEEP)) !== FL.ALIVE || Math.max(Math.abs(q.gridX - n.gridX), Math.abs(q.gridY - n.gridY)) > 2) continue;
    const L = camp ? LINES.camp : wardOf(s, id).v >= 40 ? LINES.wary : LINES.town, h = hash2D(i, s.tick >> 8, s.seed | 0) >>> 0;
    C[id] = s.tick + BEAT.chat; s.events.push({ t: 'ward', k: 'chat', idx: i, tg: j, p: id, line: L[h % L.length], tick: s.tick }); return;
  }
}

// Hook de npc_routine pour un garde / une sentinelle / un brigand : rend vrai s'il a fixé la cible (fouille, ronde), faux sinon.
export function guardStep(s, i, n, r, act) {
  const W = s.wd, e = s.ext[i]; if (!W || !e || e.town === undefined) return false;
  const camp = wardOf(s, e.town).kind === 'camp', ra = W.rally && W.rally[i];
  if (ra && ra.t <= s.tick && !ra.s) { ra.s = 1; const k = hash2D(i, 77, s.seed | 0) >>> 0, a = (k % 8) * Math.PI / 4, d = BEAT.search[0] + (k >> 4) % (BEAT.search[1] - BEAT.search[0]); investigate(s, i, ra.x + Math.cos(a) * d, ra.y + Math.sin(a) * d, BEAT.ivT); } // fouille en éventail autour du dernier endroit vu
  const iv = W.iv && W.iv[i];
  if (iv) {
    if (iv.t <= s.tick || (iv.at && s.tick - iv.at > BEAT.look)) { delete W.iv[i]; if (iv.at) s.events.push({ t: 'ward', k: 'calm', idx: i, p: e.town, line: (camp ? LINES.campCalm : LINES.calm)[(hash2D(i, iv.x, iv.y) >>> 0) % 2], tick: s.tick }); r.bt = null; return false; }
    if (r.tx !== iv.x || r.ty !== iv.y) aim(r, iv);
    if (near1(n, iv.x, iv.y) || r.stuck > BEAT.stuck) { if (!iv.at) iv.at = s.tick; const sw = ((s.tick - iv.at) / 20 | 0) & 3; r.face = 1; r.fx = n.gridX + [1, 0, -1, 0][sw] * 4; r.fy = n.gridY + [0, 1, 0, -1][sw] * 4; } // il tourne la tête, d'un côté puis de l'autre
    r.act = act; return true;
  }
  const q = act === 'watch' || act === 'patrol' ? postOf(s, i) : null;
  if (q && q.top && act === 'patrol') { if (r.post !== q || r.tx !== q.x || r.ty !== q.y) { r.post = q; aim(r, q); r.bt = null; } r.act = act; return true; } // sa ronde de jour se fait sur le rempart (npc_routine : au pied de l'escalier, il monte)
  if (act === 'watch' && r.act === act && q && q.x !== undefined && q.k !== 'fire' && r.post !== q) r.act = ''; // seul dans son quart, il change de poste (ward_posts.postOf) : la routine le remet en route
  if (act !== 'patrol' && !(q && q.k === 'beat')) { r.bt = null; return false; }
  if (e.qt === undefined && (!camp || Math.hypot(n.gridX - (placeById(e.town) || n).x, n.gridY - (placeById(e.town) || n).y) > 18)) return false; // le brigand en maraude garde sa route ; seul le guet fait la ronde des bourgs
  const B = beatOf(s, e.town); if (B.length < 2) return false;
  let b = r.bt;
  if (!b || b.id !== e.town) { let k = 0, bd = 1e9; B.forEach((w, j) => { const d = (w.x - n.gridX) ** 2 + (w.y - n.gridY) ** 2; if (d < bd) { bd = d; k = j; } }); b = r.bt = { id: e.town, k, d: i & 1 ? 1 : -1, t: 0 }; aim(r, B[k]); r.act = act; return true; }
  const w = B[b.k];
  if (r.tx !== w.x || r.ty !== w.y) aim(r, w);
  if (near1(n, w.x, w.y) || r.stuck > BEAT.stuck) {
    if (!b.t) { b.t = s.tick + pauseOf(s, i, b.k); r.face = 1; r.fx = w.fx; r.fy = w.fy; if (night(s) || camp) chat(s, i, n, e.town, camp); }
    else if (s.tick >= b.t) { b.k = (b.k + b.d + B.length) % B.length; b.t = 0; aim(r, B[b.k]); }
    else if (s.tick >= b.t - BEAT.pause[0] / 2) { r.face = 1; r.fx = w.x + (w.fy - w.y); r.fy = w.y - (w.fx - w.x); } // puis de côté
  }
  r.act = act; return true;
}
