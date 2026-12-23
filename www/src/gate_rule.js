// www/src/gate_rule.js — Peur des brigands et filtrage aux entrées (pur, 0 DOM/Three/aléa). Un bourg qui craint les brigands
// (repaires proches et peuplés, bandes qui rançonnent ses routes, maison forcée ces dernières nuits, alertes récentes) ferme sa porte le
// jour et ne l'ouvre qu'à qui se présente ; un bourg tranquille la laisse ouverte de l'aube au couvre-feu. Le portail ne s'ouvre que
// de l'intérieur, comme celui d'un château : le guetteur lève la barre pour qui il laisse passer ; dehors, sans lui, on reste dehors.
// Au village sans rempart, le garde de l'entrée crie « Halte ! » à l'étranger quand on a peur ; passer outre éveille le guet.
// Transitoire : s.wd.fe (peur par heure), s.wd.iq (étrangers retenus à la porte), s.wd.ok (héros admis ce jour), s.wd.hl (« Halte »).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { SITES } from './settle_sites.js';
import { wd, wardOf, wardState, placeById, onWatch, dozing, raiseWard } from './ward.js';
import { postsOf } from './ward_posts.js';
import { soc, standing } from './repute.js';
import { causesOn, townPlight } from './causes.js';
import { noteMethod } from './ward_adapt.js';
import { isPredator } from './beast_mood.js';
import { recognize } from './wanted.js'; // avis de recherche : le guetteur doit le reconnaître (PR 108)

const FL = MATH_CAPS.FLAGS, N = {}, K = {}, H = {};
export const FEAR = Object.freeze({
  camp: 70, near: 32, man: [9, 4], cap: 55, plight: 14, burgled: 22, caught: 12, vig: 0.5, alarm: 40, // repaires à moins de 70 cases (par brigand : 9 tout près, 4 plus loin)
  lv: Object.freeze([20, 45, 70]), inspect: 120, hold: 15, // seuils des quatre niveaux ; fouille d'un étranger à la porte (pas) ; durée d'un « Halte » (min)
  kind: Object.freeze({ hamlet: 0.8, village: 0.9, fort: 1.2, town: 1, city: 1, cross: 0.6, site: 0.7, camp: 0 })
});
export const FILTER_FR = Object.freeze(['portes ouvertes', 'on regarde qui passe', 'on filtre à l\'entrée', 'ville bouclée']);
export const FEE = Object.freeze([0, 0, 2, 3]); // droit d'entrée d'un étranger (cuivres) ; le pot-de-vin d'une ville bouclée : 36
const hourOf = (s) => s.day * 24 + Math.floor(s.minute / 60);

function bandsByCamp(s) { // brigands vivants par repaire (une fois par heure de jeu, partagé par tous les bourgs)
  const W = wd(s), h = hourOf(s); if (W.gm && W.gm.h === h) return W.gm.m;
  const m = {};
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !(e.town >= 100) || e.follow) continue;
    const t = SITES[e.town - 100]; if (!t || t.kind !== 'bandit') continue;
    const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.DEAD | FL.HOSTILE | FL.BEAST)) === (FL.ALIVE | FL.HOSTILE)) m[e.town] = (m[e.town] | 0) + 1;
  }
  W.gm = { h, m }; return m;
}

// Peur des brigands au lieu id, 0..100 (gardée une heure). why : la cause la plus lourde, pour la parole du garde.
export function fearOf(s, id, why) {
  const W = wd(s), h = hourOf(s), c = (W.fe || (W.fe = {}))[id];
  if (c && c[0] === h && !why) return c[1];
  const t = placeById(id), kf = FEAR.kind[wardOf(s, id).kind]; if (!t || !kf) return 0;
  let camps = 0, top = null, tv = 0;
  const m = bandsByCamp(s);
  for (const k in m) {
    const q = SITES[k - 100], d = Math.hypot(q.x - t.x, q.y - t.y); if (d > FEAR.camp) continue;
    const v = m[k] * FEAR.man[d < FEAR.near ? 0 : 1]; camps += v; if (v > tv) { tv = v; top = { k: 'camp', name: q.name, d }; }
  }
  let f = Math.min(FEAR.cap, camps);
  const pl = causesOn(s) ? townPlight(s, id).length : 0; f += Math.min(30, pl * FEAR.plight); if (pl * FEAR.plight > tv) { tv = pl * FEAR.plight; top = { k: 'road' }; }
  const b = s.w && s.w.bg && s.w.bg[id]; if (b && s.day - b[0] <= 10) { const v = b[2] ? FEAR.caught : FEAR.burgled; f += v; if (v > tv) { tv = v; top = { k: 'thief' }; } }
  f += wardState(s, id).v * FEAR.vig;
  if (W.al[id] > s.tick) { f += FEAR.alarm; top = { k: 'alarm' }; }
  f = Math.max(0, Math.min(100, Math.round(f * kf)));
  W.fe[id] = [h, f];
  if (why) why.top = top;
  return f;
}
// Niveau de filtrage 0..3 (FILTER_FR) : 0 portes ouvertes, 1 on regarde, 2 on filtre (étrangers retenus, droit d'entrée), 3 bouclée.
export function filterOf(s, id) { const f = fearOf(s, id); let l = 0; for (const v of FEAR.lv) if (f >= v) l++; return l; }

// Gardien de la porte g : guetteur éveillé du lieu, de faction, à 5 cases ; -1 sinon.
export function keeperAt(s, g) {
  let best = -1, bd = 26;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== g.town || e.qt === undefined || i === s.playerIdx) continue;
    const n = getNpc(s, i, K); if ((n.bitFlags & (FL.ALIVE | FL.HOSTILE | FL.ASLEEP)) !== FL.ALIVE || dozing(s, i)) continue;
    const d = (n.gridX - g.x) ** 2 + (n.gridY - g.y) ** 2; if (d >= bd || !(onWatch(s, i, n) || (s.wd && s.wd.al[g.town] > s.tick))) continue;
    bd = d; best = i;
  }
  return best;
}
export const insideOf = (g, x, y) => { const t = placeById(g.town); return !!t && Math.hypot(x - t.x, y - t.y) < Math.hypot(g.x - t.x, g.y - t.y) - 0.3; };

const wanted = (s, id) => { const L = soc(s).law[id]; return !!(L && (L[0] >= 2 || L[3] >= s.day)); };
const cleared = (s, id) => !!(s.wd && s.wd.ok && s.wd.ok[id] === s.day);
// Le jour, que fait-on de j à la porte du lieu id ? 0 il passe, 1 on le retient (on le fouille, on l'interroge), 2 on le refuse.
export function admitOf(s, id, j, lvl = filterOf(s, id), by = -1) { // by : le guetteur qui le dévisage (reconnaît-il l'avis de recherche ?)
  const n = getNpc(s, j, N), e = s.ext[j] || {};
  if (n.bitFlags & FL.HOSTILE || isPredator(n, e)) return 2; // un brigand, un loup : la porte se ferme devant eux
  if (e.town === id || e.qt !== undefined || e.unit !== undefined) return 0; // les gens du lieu, le guet, la troupe
  const hero = j === s.playerIdx || (e.follow && e.follow >= 0);
  if (hero) {
    const sd = standing(s, id);
    if (wanted(s, id) && lvl >= 1 && (by < 0 || recognize(s, by, id))) return 2; // capuche, nuit, sang lavé : il peut passer sous le nez du guet (wanted.js)
    if (sd === 'hated' && lvl >= 1) return 2;
    if (lvl <= 1 || sd === 'liked' || sd === 'honored' || cleared(s, id)) return 0;
    return 1; // il doit se présenter au guetteur (ward_gate.gateMenu)
  }
  if (lvl <= 1) return 0;
  return lvl >= 3 && e.job === 'beggar' ? 2 : 1;
}

const tame = (s, j) => { const n = getNpc(s, j, H); return !!(n.bitFlags & FL.BEAST) && !(n.bitFlags & FL.HOSTILE) && !isPredator(n, s.ext[j]); };
// Le portail g doit-il être ouvert maintenant ? near : êtres à moins de 3 cases (doors.stepDoors). closed(j) : règle de nuit (ward_gate).
export function gateWant(s, g, near, nightShut) {
  const W = wd(s), kp = keeperAt(s, g);
  if (nightShut) { // couvre-feu : seuls passent ceux qu'on laisse passer, et seulement si quelqu'un lève la barre de l'intérieur
    for (const j of near) { if (nightShut(s, g, j)) continue; const q = getNpc(s, j, H); if (kp >= 0 || insideOf(g, q.gridX, q.gridY) || s.ext[j]?.town === g.town) return true; }
    return false;
  }
  const lvl = filterOf(s, g.town), iq = W.iq || (W.iq = {}), post = g.cells.length <= 2; // poterne sans guetteur : ouverte le jour tant que le bourg est calme, sinon barrée de l'intérieur
  let pass = false, bar = false;
  for (const j of near) {
    if (tame(s, j)) continue; // une poule, un cheval d'attelage : ni ouvert, ni fermé pour eux (une poule devant la porte la fermait au nez du héros)
    const q = getNpc(s, j, H), inside = insideOf(g, q.gridX, q.gridY), a = admitOf(s, g.town, j, lvl, kp);
    if (post) { if (inside || s.ext[j]?.town === g.town || (lvl <= 1 && a === 0)) pass = true; else bar = true; continue; }
    if (a === 2 && !inside) { bar = true; continue; }
    if (inside || a === 0) { pass = true; continue; }
    if (kp < 0 || j === s.playerIdx || (s.ext[j] && s.ext[j].follow)) continue; // le héros se présente lui-même ; sans guetteur, personne n'ouvre
    const w = iq[j]; if (!w || w.g !== g.id) { iq[j] = { g: g.id, t: s.tick }; s.events.push({ t: 'ward', k: 'inspect', idx: kp, tg: j, p: g.town, tick: s.tick }); continue; }
    if (s.tick - w.t >= FEAR.inspect * (lvl >= 3 ? 2 : 1)) pass = true; // fouillé, interrogé : on le laisse entrer
  }
  if (bar && kp >= 0 && !g.cells.some((c) => near.some((j) => { const q = getNpc(s, j, H); return q.gridX === c[0] && q.gridY === c[1]; }))) return false; // le guetteur ferme devant le brigand
  return pass || (lvl <= 1 && !(post && bar)); // poterne : poussée devant un brigand, une bête, un homme recherché
}
gateWant.forget = (s, j) => { if (s.wd && s.wd.iq) delete s.wd.iq[j]; };

// Village sans rempart (une fois par seconde) : le garde de l'entrée crie « Halte ! » à l'étranger quand on a peur ; l'ignorer et
// filer au cœur du village éveille le guet (vigilance, un garde vient voir).
export function stepCheckpoint(s, look) {
  if (s.tick % 10 || s.playerIdx < 0) return null;
  const W = wd(s), p = getNpc(s, s.playerIdx, H), hl = W.hl || (W.hl = {});
  for (const id in W.P) {
    const P = W.P[id], t = placeById(+id); if (!t || (t.walls && t.walls.length) || Math.abs(t.x - p.gridX) > t.r + 6 || Math.abs(t.y - p.gridY) > t.r + 6) continue;
    if (s.ext[s.playerIdx]?.town === +id || cleared(s, +id) || filterOf(s, +id) < 2 || admitOf(s, +id, s.playerIdx) === 0) { delete hl[id]; continue; }
    const at = hl[id];
    if (at && s.tick - at.t < FEAR.hold * 10) {
      if (!at.x && Math.hypot(p.gridX - t.x, p.gridY - t.y) < t.r * 0.55) { at.x = 1; raiseWard(s, +id, 4); if (s.minute >= 20 * 60 || s.minute < 360) noteMethod(s, +id, 'night'); s.events.push({ t: 'ward', k: 'ignored', idx: at.i, p: +id, tick: s.tick }); if (look) look(s, at.i, p.gridX, p.gridY); }
      continue;
    }
    for (const q of P.posts) {
      if (q.k !== 'entry' || Math.max(Math.abs(q.x - p.gridX), Math.abs(q.y - p.gridY)) > 3) continue;
      const g = { town: +id, x: q.x, y: q.y }, k = keeperAt(s, g); if (k < 0) continue;
      hl[id] = { t: s.tick, i: k }; s.events.push({ t: 'ward', k: 'halt', idx: k, p: +id, tick: s.tick }); return k;
    }
  }
  return null;
}
// Le héros s'est présenté (payé, reconnu) : il passe les portes du lieu jusqu'au soir.
export function clearHero(s, id) { (wd(s).ok || (wd(s).ok = {}))[id] = s.day; if (s.wd.hl) delete s.wd.hl[id]; }
// Posts d'entrée d'un village (pour les tests et la parole) : liste de { x, y }.
export const entriesOf = (s, id) => postsOf(s, id).posts.filter((q) => q.k === 'entry');
