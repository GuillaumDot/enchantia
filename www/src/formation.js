// www/src/formation.js — La marche du groupe (pur, 0 DOM/Three/aléa) : où chaque compagnon se tient quand il suit, selon la formation
// choisie par le héros (ext.form, sauvée avec lui). Huit places distinctes au lieu de quatre partagées ; ceux qui tirent passent derrière
// ceux qui frappent. La trace du héros (S.tr, ses 48 dernières cases) ramène un compagnon distancé par le passage même qu'il a pris :
// avant, un trou d'une case dans un mur ou une porte de bourg le laissait de l'autre côté jusqu'à ce qu'il se téléporte.
import { WEAPON_MATRIX } from './data_gear.js';
import { getNpc } from './state.js';

export const FORMS = Object.freeze([
  { k: 'back', label: 'Derrière', hint: 'Groupés dans ton dos', g: '⋮' }, { k: 'line', label: 'Ligne', hint: 'Mêlée à tes côtés, tireurs derrière', g: '⋯' },
  { k: 'file', label: 'File', hint: 'Dans tes pas, un par un', g: '⁞' }, { k: 'ring', label: 'Autour', hint: 'Ils t\'encerclent, prêts à tout', g: '◌' }]);
export const TRACE = Object.freeze({ keep: 48, far: 3, back: 8 }); // cases gardées ; au-delà de far, il suit la trace ; back : où il reparaît s'il s'est perdu
// Places en [vers l'arrière, sur le côté] ; rear : la première place des tireurs.
const SEATS = { back: { at: [[2, 0], [1, 1], [1, -1], [2, 1], [2, -1], [3, 0], [3, 1], [3, -1]], rear: 0 }, line: { at: [[0, 1], [0, -1], [0, 2], [0, -2], [1, 0], [1, 1], [1, -1], [2, 0]], rear: 4 },
  tight: { at: [[1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [-1, 0]], rear: 0 } };
const P = {};

export const formOf = (s) => (s.ext[s.playerIdx] && s.ext[s.playerIdx].form) || 'back';
export function setForm(s, k) { const e = s.ext[s.playerIdx]; if (!e || !FORMS.some((f) => f.k === k)) return false; if (k === 'back') delete e.form; else e.form = k; return true; }
const shoots = (s, i) => { const e = s.ext[i], w = e && e.gear && WEAPON_MATRIX[e.gear.weapon]; return !!(w && w.ammo); };

// Le rang de chacun : { indice d'être : place }. who : ceux qui marchent avec le héros ; la mêlée d'abord, les tireurs aux places de derrière.
export function ranksOf(s, who, form = formOf(s)) {
  if (form === 'file') { const p = getNpc(s, s.playerIdx, P), x = p.gridX, y = p.gridY, d = (i) => { const n = getNpc(s, i, P); return Math.hypot(n.gridX - x, n.gridY - y); }; return Object.fromEntries(who.map((i) => [d(i), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, i], k) => [i, k])); } // en file, le plus proche passe devant : personne ne se double
  const out = {}, S = SEATS[form], near = who.filter((i) => !shoots(s, i)), far = who.filter((i) => shoots(s, i)), used = new Set();
  if (!S || !S.rear) { near.concat(far).forEach((i, k) => { out[i] = k; }); return out; }
  near.forEach((i, k) => { used.add(out[i] = k); });
  let r = S.rear; for (const i of far) { while (used.has(r)) r++; if (r >= S.at.length) { r = 0; while (used.has(r)) r++; } used.add(out[i] = r); }
  return out;
}

// La case de la place rank (sur n compagnons) : direction de marche S.dx, S.dy. tight : l'ordre « Protéger », au plus près quelle que soit la formation.
export function seatAt(s, S, rank, n, tight = false, form = formOf(s)) {
  const p = getNpc(s, s.playerIdx, P), bx = -S.dx, by = -S.dy, tr = S.tr || [];
  if (!tight && form === 'file') { // les cases distinctes de la trace, de la plus récente à la plus ancienne ; trace trop courte : on la prolonge vers l'arrière
    const got = [[p.gridX, p.gridY]]; for (let k = tr.length - 1; k >= 0 && got.length < rank + 2; k--) if (!got.some((c) => c[0] === tr[k][0] && c[1] === tr[k][1])) got.push(tr[k]);
    const z = got[got.length - 1], q = rank + 2 - got.length; return [z[0] + bx * q, z[1] + by * q];
  }
  if (!tight && form === 'ring') { // autant de places que de compagnons, réparties sur le cercle, la première devant
    const seats = []; for (let k = 0; k < n; k++) seats.push((k + 0.5) / n * 2 * Math.PI - Math.PI);
    const a = seats.sort((u, v) => Math.abs(u) - Math.abs(v) || u - v)[rank % n] + Math.atan2(S.dy, S.dx); return [p.gridX + Math.round(Math.cos(a) * 2), p.gridY + Math.round(Math.sin(a) * 2)];
  }
  const L = (tight ? SEATS.tight : SEATS[form] || SEATS.back).at, [b, q] = L[rank % L.length], k = Math.floor(rank / L.length); // au-delà de huit : un rang de plus
  return [p.gridX + bx * (b + k) - by * q, p.gridY + by * (b + k) + bx * q];
}

// La trace : une case de plus quand le héros a bougé ; vidée s'il a sauté (rappel, bac, chute).
export function trace(S, x, y) {
  const tr = S.tr || (S.tr = []), z = tr[tr.length - 1];
  if (z && z[0] === x && z[1] === y) return tr;
  if (z && Math.max(Math.abs(z[0] - x), Math.abs(z[1] - y)) > 3) tr.length = 0;
  tr.push([x, y]); if (tr.length > TRACE.keep) tr.shift();
  return tr;
}
// Prochaine case de la trace pour qui se tient en (x, y) : celle d'après s'il est dessus ou à côté, sinon la plus proche. null : pas de trace utile.
// taken(x, y) : quelqu'un s'y tient ; on vise alors la première case libre au-delà, à contourner.
trace.next = (tr, x, y, taken = null) => {
  let bk = -1, bd = 99;
  for (let k = tr.length - 1; k >= 0; k--) {
    const c = Math.max(Math.abs(tr[k][0] - x), Math.abs(tr[k][1] - y));
    if (c <= 1) { let j = c === 0 ? Math.min(tr.length - 1, k + 1) : k; if (taken) while (j < tr.length - 1 && taken(tr[j][0], tr[j][1])) j++; return tr[j]; }
    if (c < bd) { bd = c; bk = k; }
  }
  return bk >= 0 ? tr[bk] : null;
};
