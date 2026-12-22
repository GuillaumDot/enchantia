// www/src/signpost.js — Panneaux indicateurs lisibles (pur, headless) : chaque poteau « signpost » posé par settle_dress /
// settle_sites indique le lieu où l'on est, les routes qui en partent (destination, cap, distance par la route) et les
// lieux de regroupement proches (relais, camps, autel ; repaire signalé comme danger). Lire = choisir une destination,
// qui devient l'objectif suivi (boussole + carte, map_data). Liste calculée une fois : les bourgs sont déterministes.
import { SETTLEMENTS, ROADS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { bearingTo, fmtDist, setWaypoint } from './map_data.js';
import { transientOf } from './climate.js';

const DIRS = ['Nord', 'Nord-Est', 'Est', 'Sud-Est', 'Sud', 'Sud-Ouest', 'Ouest', 'Nord-Ouest'], AB = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']; // AB = boussole
const ARROW = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
const NEAR = 1.6; // portée de lecture (cases, distance de Tchebychev au poteau)
const SITE_R = 90; // lieux de regroupement indiqués jusqu'à 180 m à vol d'oiseau (cases)
const PLACES = () => SETTLEMENTS.concat(SITES);
let LIST = null;

const polyLen = (pts) => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l; };
export function compass(px, py, x, y) { // cap 8 directions (nord = -y), comme la boussole
  const b = bearingTo(px, py, x, y), i = ((Math.round(b / (Math.PI / 4)) % 8) + 8) % 8;
  return { b, dir: DIRS[i], ab: AB[i], arrow: ARROW[i] };
}

function hostOf(x, y) { // lieu auquel appartient le poteau : le plus proche (bourg, carrefour, relais…)
  let best = null, bd = 1e9;
  for (const t of PLACES()) { const d = Math.hypot(t.x - x, t.y - y) - (t.r || 0); if (d < bd) { bd = d; best = t; } }
  return bd < 12 ? best : null;
}

const pathLen = (c, k) => { let l = 0; for (let i = 0; i + 3 < Math.min((c || []).length, k * 2 + 2); i += 2) l += Math.hypot(c[i + 2] - c[i], c[i + 3] - c[i + 1]); return l; }; // du lieu au poteau
function roadHost(x, y) { // poteau d'embranchement : le lieu de la route où il est planté (le plus proche des deux bouts)
  let best = null, bd = 6;
  for (const r of ROADS) for (let i = 0; i < r.cells.length; i += 2) { const d = Math.hypot(r.cells[i] - x, r.cells[i + 1] - y); if (d < bd) { bd = d; best = r; } } // cases de chaussée (longues routes : sommets espacés)
  if (!best) return null;
  const e = (k) => PLACES().find((t) => t.key === k), a = e(best.a), b = e(best.b);
  return a && b ? (Math.hypot(a.x - x, a.y - y) < Math.hypot(b.x - x, b.y - y) ? a : b) : a || b;
}

function destsOf(host, x, y) { // routes qui partent du lieu (bourg relié par ROADS ; relais = ses deux bouts de route)
  const out = [], seen = new Set(host ? [host.key] : []), byKey = (k) => PLACES().find((t) => t.key === k);
  const add = (t, by, len) => { if (!t || seen.has(t.key)) return; seen.add(t.key); out.push({ key: t.key, name: t.name, kind: t.kind, x: t.x, y: t.y, by, len }); };
  const roads = host ? ROADS.filter((r) => r.a === host.key || r.b === host.key).map((r) => { // la route qui part au pied du poteau d'abord
    const e = r.a === host.key ? r.pts[0] : r.pts[r.pts.length - 1], t = byKey(r.a === host.key ? r.b : r.a), near = Math.hypot(e[0] - x, e[1] - y);
    return { t, near, len: Math.max(polyLen(r.pts) + near + (t ? t.r || 0 : 0), t ? Math.hypot(t.x - x, t.y - y) : 0) };
  }).sort((a, b) => a.near - b.near) : [];
  for (const r of roads) add(r.t, 'road', r.len);
  if (host && Array.isArray(host.road)) for (const k of host.road) { const t = byKey(k); if (t) add(t, 'road', Math.hypot(t.x - x, t.y - y) * 1.15); }
  const near = SITES.map((t) => [t, Math.hypot(t.x - x, t.y - y)]).filter((q) => q[1] < SITE_R).sort((a, b) => a[1] - b[1]);
  for (const [t, d] of near.slice(0, 3)) add(t, t.kind === 'bandit' || t.danger ? 'danger' : 'site', d); // 3 lieux de regroupement au plus
  for (const [t, d] of near) if (t.kind === 'bandit' || t.danger) add(t, 'danger', d); // le repaire est toujours signalé
  if (!out.length) for (const t of SETTLEMENTS) add(t, 'far', Math.hypot(t.x - x, t.y - y)); // poteau isolé : tous les bourgs
  return out;
}

// Tous les panneaux du monde : { x, y (case), host: {key,name}|null, dests:[{key,name,kind,x,y,by,len}] }. Avec s, ceux qu'on a plantés depuis
// (chantier public, panneau du héros) s'y ajoutent : ils indiquent les mêmes lieux que les anciens.
export function signposts(s) {
  if (LIST) return s ? LIST.concat(planted(s)) : LIST;
  LIST = [];
  for (const t of PLACES()) for (const p of t.props || []) {
    if (p.k !== 'signpost') continue;
    const x = Math.round(p.x), y = Math.round(p.y), fork = p.fork != null, host = fork ? null : hostOf(p.x, p.y);
    if (LIST.some((q) => q.x === x && q.y === y)) continue;
    const dests = destsOf(host || roadHost(p.x, p.y), p.x, p.y); // embranchement : le sentier d'abord, puis la route qu'il quitte
    if (fork) { const i = dests.findIndex((d) => d.key === t.key); if (i >= 0) dests.splice(i, 1); dests.unshift({ key: t.key, name: t.name, kind: t.kind, x: t.x, y: t.y, by: 'path', len: pathLen(t.path, p.fork) + Math.hypot(t.x - t.path[0], t.y - t.path[1]) }); } // jusqu'au coeur du lieu : le sentier s'arrête au bord de sa place
    LIST.push({ x, y, fork: fork ? { key: t.key, name: t.name } : null, host: host && { key: host.key, name: host.name, kind: host.kind }, dests });
  }
  return s ? LIST.concat(planted(s)) : LIST;
}
function planted(s) {
  const T = transientOf(s), S = s.structures || []; let c = T.signB;
  if (!c || c.n !== S.length) {
    c = T.signB = { n: S.length, L: [] };
    for (const st of S) { if (st.kind !== 'signpost') continue; const h = SETTLEMENTS[st.town] || hostOf(st.x, st.y); c.L.push({ x: st.x, y: st.y, st, fork: null, host: h && { key: h.key, name: h.name, kind: h.kind }, dests: destsOf(h, st.x, st.y) }); }
  }
  return c.L.filter((g) => !g.st.broken && !g.st.taken);
}

// Panneau à portée du joueur (case + voisines) -> intention { kind:'sign', label, name, x, y, dist, sign, menu, text }.
export function findSignpost(s, p) {
  let best = null, bd = 99;
  for (const g of signposts(s)) { const d = Math.max(Math.abs(g.x - p.gridX), Math.abs(g.y - p.gridY)); if (d <= NEAR && d < bd) { bd = d; best = g; } }
  if (!best) return null;
  const lines = readSign(best);
  return { kind: 'sign', label: 'Lire', name: 'Panneau', x: best.x, y: best.y, dist: Math.round(bd), sign: best,
    text: lines.text, menu: lines.rows.map((r) => ({ k: 'go_' + r.key, label: r.label })) };
}

// Texte du panneau : « Ici : Brumeval » + une ligne par destination (flèche, nom, cap, distance, route / danger).
export function readSign(g) {
  const rows = g.dests.map((d) => {
    const c = compass(g.x, g.y, d.x, d.y), dist = fmtDist(Math.max(1, d.len || Math.hypot(d.x - g.x, d.y - g.y)));
    const tag = d.by === 'road' ? 'par la route' : d.by === 'path' ? 'par le sentier' : d.by === 'danger' ? '⚠ danger' : 'chemin';
    return { key: d.key, name: d.name, dir: c.dir, arrow: c.arrow, dist, by: d.by, label: `${c.arrow} ${d.name} · ${c.ab} · ${dist}` + (d.by === 'danger' ? ' ⚠' : ''), tag };
  });
  const text = (g.fork ? `Sentier vers ${g.fork.name}. ` : g.host ? `Ici : ${g.host.name}. ` : '') + (rows.length ? 'Où mènent ces chemins ?' : 'Le bois est trop usé pour être lu.');
  return { text, rows };
}

// Choix d'une destination (opt 'go_<clé>') : objectif suivi par la boussole et la carte. Sans choix : simple lecture.
export function useSignpost(s, it, opt) {
  const g = it.sign || signposts(s).find((q) => q.x === it.x && q.y === it.y);
  if (!g) return { ok: false, text: 'Plus de panneau ici.' };
  const key = (opt || '').startsWith('go_') ? opt.slice(3) : null, d = key && g.dests.find((q) => q.key === key);
  if (!d) { const r = readSign(g).rows; return { ok: true, text: r.length ? r.map((q) => `${q.arrow} ${q.name} ${q.dist}`).join(' · ') : 'Illisible.' }; }
  setWaypoint(s, d.x, d.y, d.name);
  const c = compass(g.x, g.y, d.x, d.y);
  return { ok: true, text: `Cap ${c.dir} vers ${d.name}${d.by === 'road' ? ' : suis la route.' : d.by === 'path' ? ' : suis le sentier.' : '.'}`, wp: true };
}
