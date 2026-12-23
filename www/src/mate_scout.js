// www/src/mate_scout.js — L'éclaireur va voir devant, celui qui a soif cherche l'eau (pur, 0 DOM/Three/aléa). Rien n'est inventé : ce
// qu'il rapporte est ce qui est là, dans un rayon de 40 cases autour du héros (une bande, une bête qui rôde, sinon une ruine, sinon le
// bourg le plus proche), avec la direction et la distance. Il s'éloigne de quelques pas dans cette direction (une course de mate_go),
// puis il revient le dire ; la boussole marque l'endroit (s.settings.wp, comme la piste des bêtes dressées de taming.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { sendOn, nearKind } from './mate_go.js';
import { ruinsNear } from './ruin_past.js';
import { SETTLEMENTS } from './settlement.js';
import { emit } from './mate_ask.js';
import { faunaOf } from './fauna.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, P = {};
const DIRS = ['à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest', 'au nord', 'au nord-est'];
export const SCOUT = Object.freeze({ far: 40, step: 6, water: 40 }); // cases
// La direction de (ax, ay) vers (bx, by), en mots (y croît vers le sud).
export const dirFr = (ax, ay, bx, by) => DIRS[((Math.round(Math.atan2(by - ay, bx - ax) / (Math.PI / 4)) % 8) + 8) % 8];
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));
const mark = (s, x, y, name) => { s.settings = s.settings || {}; const w = s.settings.wp; if (!w || /^(Piste|Danger|Eau|Lieu)$/.test(w.name)) s.settings.wp = { x: x | 0, y: y | 0, name }; };

const PREY = new Set(['horse', 'cow', 'pig', 'sheep', 'goat', 'hen', 'chicken', 'ox', 'dog', 'donkey', 'mule']); // bêtes qui ne menacent personne
// L'hostile le plus proche de from à R cases (une bande, un rôdeur armé, une bête qui chasse) : { x, y, kind: 'band'|'beast', n, d } ou null.
export function threatNear(s, from, R = SCOUT.far) {
  const p = getNpc(s, from, P); let best = null, bd = R + 1, n = 0;
  for (let j = 0; j < s.npcCount; j++) {
    const o = getNpc(s, j, O), x = s.ext[j] || {}; if (!(o.bitFlags & FL.ALIVE) || j === from || x.follow || x.tamed) continue;
    const band = o.faction === 2 || !!(o.bitFlags & FL.HOSTILE && !(o.bitFlags & FL.BEAST)), v = o.beastVar & 3;
    const beast = !!(o.bitFlags & FL.BEAST) && (x.boss || (faunaOf(x) ? !!faunaOf(x).pred : x.kind ? !PREY.has(x.kind) : v === 0 || v === 2));
    if (!band && !beast) continue;
    const d = cheb(o, p.gridX, p.gridY); if (d > R) continue;
    if (best && Math.abs(o.gridX - best.x) <= 6 && Math.abs(o.gridY - best.y) <= 6) n++;
    if (d < bd) { bd = d; best = { x: o.gridX, y: o.gridY, kind: band ? 'band' : 'beast', n: 1, d, name: '' }; }
  }
  if (best) best.n += n;
  return best;
}
// Ce qui attend le groupe : un danger, sinon une ruine, sinon le bourg le plus proche ({ x, y, kind: …|'ruin'|'town', n, name }) ou null.
export function aheadOf(s, from) {
  const p = getNpc(s, from, P), best = threatNear(s, from); if (best) return best;
  let bd = 1e9;
  const r = ruinsNear(s.seed | 0, p.gridX, p.gridY, SCOUT.far)[0];
  if (r) return { x: r.x, y: r.y, kind: 'ruin', n: 0, name: r.name };
  let t = null;
  for (const v of SETTLEMENTS) { const d = Math.hypot(v.x - p.gridX, v.y - p.gridY); if (d < bd && d > v.r + 2) { bd = d; t = v; } }
  return t ? { x: t.x, y: t.y, kind: 'town', n: 0, name: t.name } : null;
}

// Ce qu'il en dit, à son retour.
export function reportOf(s, i, a) {
  if (!a) return 'Rien à signaler. Le pays est calme.';
  const p = getNpc(s, s.playerIdx, P), d = Math.round(Math.hypot(a.x - p.gridX, a.y - p.gridY)) * 2, dir = dirFr(p.gridX, p.gridY, a.x, a.y);
  if (a.kind === 'band') return a.n > 1 ? `Des hommes armés ${dir}, à ${d} m. J'en ai compté ${a.n}. Je les ai marqués.` : `Quelqu'un rôde ${dir}, à ${d} m, l'arme à la main. Je l'ai marqué.`;
  if (a.kind === 'beast') return `Des traces fraîches ${dir}, à ${d} m. Une bête rôde${a.n > 1 ? ', et pas seule' : ''}. Je l'ai marquée.`;
  if (a.kind === 'ruin') return `La voie est libre. Il y a des ruines ${dir}, à ${d} m : ${a.name}.`;
  return `La voie est libre jusqu'à ${a.name}, ${dir}, à ${d} m.`;
}

// Il part voir devant (quelques pas dans la direction de ce qu'il a flairé) et revient le dire. Rend la réplique du départ ('' : impossible).
export function scoutAhead(s, i) {
  const n = getNpc(s, i, N), a = aheadOf(s, s.playerIdx);
  let x = n.gridX, y = n.gridY;
  if (a) { const L = Math.hypot(a.x - n.gridX, a.y - n.gridY) || 1, k = Math.min(SCOUT.step, L - 2) / L; x = Math.round(n.gridX + (a.x - n.gridX) * k); y = Math.round(n.gridY + (a.y - n.gridY) * k); }
  else { x = n.gridX + SCOUT.step; }
  for (let r = 0; r < 3 && s.blocked && s.blocked(x, y); r++) { x += Math.sign(n.gridX - x) || 1; y += Math.sign(n.gridY - y); }
  const act = (st, j) => { const b = aheadOf(st, st.playerIdx); if (b && b.kind !== 'town') mark(st, b.x, b.y, b.kind === 'ruin' ? 'Lieu' : 'Danger'); emit(st, j, 'scout', reportOf(st, j, b), 3); return { ok: true }; };
  return sendOn(s, i, 'scout', x, y, { life: 20, act }) ? 'Je vais voir devant. Restez là.' : '';
}

// L'eau : à quelques pas, il va boire (la course de mate_care) ; plus loin, il la marque à la boussole. Rend la réplique.
export function waterAhead(s, i) {
  const n = getNpc(s, i, N), w = nearKind(s, n.gridX, n.gridY, 'water', 9);
  if (w && sendOn(s, i, 'drink', w[0], w[1], { line: 'Il y a de l\'eau juste là. J\'y vais.' })) return 'Il y a de l\'eau juste là. J\'y vais.';
  const f = nearKind(s, n.gridX, n.gridY, 'water', SCOUT.water);
  if (!f) return 'Pas d\'eau par ici. Il faudra marcher.';
  mark(s, f[0], f[1], 'Eau');
  return `De l'eau ${dirFr(n.gridX, n.gridY, f[0], f[1])}, à ${Math.round(Math.hypot(f[0] - n.gridX, f[1] - n.gridY)) * 2} m. Je l'ai marquée : on y va ?`;
}
