// www/src/travel_with.js — Faire route ensemble (pur, 0 DOM/Three/aléa). Un habitant que son but emmène loin (plan du cerveau commun :
// s.mind, quête entre habitants, vente, leçon, expédition…) dit où il va ; le héros qui va du même côté peut faire route avec lui. Il
// l'attend s'il traîne (crochet de la routine : stepNpcRoutines.drive), cause en marchant, le remercie à l'arrivée (affection) et, s'il
// connaît quelqu'un qui prend du monde par là (boss.roomAt), le dit et le note sur la carte. Les habitants entre eux font de même :
// deux voyageurs qui se croisent en allant au même endroit font route ensemble (affection, causerie dans la bulle du héros).
// État transitoire : s.wt.road (compagnon du héros), s.wt.rp (paires du jour). Rien n'est sauvegardé.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { townNear } from './quest_data.js';
import { inBubble } from './mind_go.js';
import { affOf, favor } from './mind_will.js';
import { ROAD } from './boss_lines.js';
import { roomAt, tradeFr } from './boss.js';
import { jobSay, bossName } from './boss_day.js';
import { addMapPin } from './explore.js';

const FL = MATH_CAPS.FLAGS, A = {}, C = {}, P = {};
// far : trajet qui compte ; wait : il attend au-delà ; lost : trop loin ; give : minutes avant de renoncer ; talk : causerie ; pair : passage
// des habitants ; end : arrivé ; tip : rayon où il connaît du monde ; meet : se croiser ; same : même destination
export const RD = Object.freeze({ far: 14, wait: 5, lost: 40, give: 15, talk: 9, pair: 10, end: 3, tip: 40, meet: 3, same: 10 });
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const now = (s) => s.day * 1440 + s.minute;
const wt = (s) => s.wt || (s.wt = {});
const news = (s, t) => { const q = s.qnews || (s.qnews = []); if (q.length < 6) q.push(t); };

// Où va i : { x, y, pl } si son but l'emmène à RD.far cases ou plus, sinon null.
export function wayOf(s, i) {
  const m = s.mind && s.mind[i]; if (!m || m.tx === undefined) return null;
  const n = getNpc(s, i, A); if (cheb(n.gridX, n.gridY, m.tx, m.ty) < RD.far) return null;
  return { x: m.tx, y: m.ty, pl: townNear(m.tx, m.ty) };
}
export const roadOf = (s) => (s.wt && s.wt.road) || null;

// Le héros demande à faire route avec i : il accepte s'il ne s'en méfie pas (affection, puis une chance sur quatre de préférer la solitude).
export function roadJoin(s, i) {
  const w = wayOf(s, i); if (!w) return { ok: false, text: ROAD.nowhere };
  const a = affOf(s, i, s.playerIdx), r = hash2D(i, s.day, s.minute);
  if (a <= -10 || (a < 5 && r % 4 === 0)) return { ok: false, text: ROAD.no[(r >>> 3) % ROAD.no.length] };
  wt(s).road = { i, e: getNpc(s, i, A).entityId, x: w.x, y: w.y, pl: w.pl, far: 0, t: now(s), wt: 0 };
  s.events.push({ t: 'road_join', idx: i, by: s.playerIdx, tick: s.tick });
  return { ok: true, text: ROAD.yes[(r >>> 3) % ROAD.yes.length] };
}
export function roadPart(s) { const R = roadOf(s); if (!R) return false; s.wt.road = null; s.events.push({ t: 'road_end', idx: R.i, ok: false, tick: s.tick }); return true; }

// Crochet de la routine : le compagnon attend sur place le héros qui traîne à plus de RD.wait cases.
export function roadHold(s, i, n) {
  const R = roadOf(s); if (!R || R.i !== i) return null;
  const p = getNpc(s, s.playerIdx, P); return cheb(n.gridX, n.gridY, p.gridX, p.gridY) > RD.wait ? { act: 'rest', tx: n.gridX, ty: n.gridY } : null;
}

// Quelqu'un qui prend du monde près de (x, y) : { b, t } (le plus proche), ou null.
export function hiringNear(s, x, y, r = RD.tip) {
  let best = null, bd = r + 1;
  for (let j = 0; j < s.npcCount; j++) {
    if (j === s.playerIdx) continue; const n = getNpc(s, j, C), d = cheb(n.gridX, n.gridY, x, y); if (d >= bd) continue;
    const R = roomAt(s, j); if (R.ok) { best = { b: j, t: R.t }; bd = d; }
  }
  return best;
}

function arrive(s, R, n, near) {
  s.wt.road = null; s.events.push({ t: 'road_end', idx: R.i, ok: near, tick: s.tick });
  if (!near) return;
  const h = hash2D(R.i, s.day, 31), job = hiringNear(s, n.gridX, n.gridY);
  favor(s, R.i, s.playerIdx, 10);
  let line = ROAD.arrive[h % ROAD.arrive.length];
  if (job && job.b !== R.i) { const g = getNpc(s, job.b, C), who = bossName(s, job.b); line += ROAD.tip(who, tradeFr(job.t).toLowerCase()); addMapPin(s, g.gridX, g.gridY, 0, 'Ouvrage : ' + who); }
  jobSay(s, R.i, s.playerIdx, line);
}

// Une minute de route avec le héros : arrivée, attente, renoncement, causerie.
export function stepRoad(s) {
  const R = roadOf(s); if (!R || s.playerIdx < 0) return;
  const n = getNpc(s, R.i, A), p = getNpc(s, s.playerIdx, P), m = s.mind && s.mind[R.i];
  if (n.entityId !== R.e || !(n.bitFlags & FL.ALIVE)) { s.wt.road = null; return; }
  const d = cheb(n.gridX, n.gridY, p.gridX, p.gridY), w = wayOf(s, R.i);
  if (w && cheb(w.x, w.y, R.x, R.y) > RD.end) { R.x = w.x; R.y = w.y; } // l'étape suivante de son but
  if (!m || cheb(n.gridX, n.gridY, R.x, R.y) <= RD.end) return arrive(s, R, n, d <= 8);
  if (d > RD.lost) { if (++R.far >= RD.give) { news(s, `${bossName(s, R.i)} a continué sans toi.`); roadPart(s); } return; }
  R.far = 0;
  if (d > RD.wait) { if (!R.wt) { R.wt = 1; jobSay(s, R.i, s.playerIdx, ROAD.wait); } return; }
  R.wt = 0;
  if (now(s) - R.t >= RD.talk && d <= 4) { R.t = now(s); jobSay(s, R.i, s.playerIdx, ROAD.talk[hash2D(R.i, now(s), 5) % ROAD.talk.length]); }
}
// Toutes les RD.pair minutes : deux voyageurs qui se croisent en allant au même endroit font route ensemble (une fois par jour la paire).
export function stepRoadPairs(s) {
  if (s.minute % RD.pair || !s.mindSet || !s.mindSet.size) return 0;
  const L = [], rp = wt(s).rp && s.wt.rp.d === s.day ? s.wt.rp : (s.wt.rp = { d: s.day, k: new Set() }); let k = 0;
  for (const i of s.mindSet) { const w = wayOf(s, i); if (w) { const n = getNpc(s, i, A); L.push([i, w, n.gridX, n.gridY]); } }
  for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
    const A1 = L[a], B1 = L[b], id = Math.min(A1[0], B1[0]) * 4096 + Math.max(A1[0], B1[0]);
    if (rp.k.has(id) || cheb(A1[2], A1[3], B1[2], B1[3]) > RD.meet || cheb(A1[1].x, A1[1].y, B1[1].x, B1[1].y) > RD.same) continue;
    rp.k.add(id); favor(s, A1[0], B1[0], 4); favor(s, B1[0], A1[0], 4); k++;
    s.events.push({ t: 'road_pair', idx: A1[0], to: B1[0], tick: s.tick });
    if (inBubble(s, getNpc(s, A1[0], C))) { jobSay(s, A1[0], B1[0], ROAD.pair[0]); jobSay(s, B1[0], A1[0], ROAD.pair[1]); }
  }
  return k;
}

// Dialogue : « Où vas-tu ? », puis faire route ; avec le compagnon : le laisser.
export function roadChoices(s, i, mode) {
  if (mode === 'road') return { only: true, list: [{ k: 'rd:join', label: 'J\'y vais aussi : faisons route ensemble.' }, { k: 'back', label: 'Bonne route.' }] };
  if (mode !== 'root') return { only: false, list: [] };
  const R = roadOf(s);
  if (R && R.i === i) return { only: false, list: [{ k: 'rd:part', label: 'Je te laisse ici.' }] };
  return { only: false, list: wayOf(s, i) ? [{ k: 'rd:where', label: 'Où vas-tu ?' }] : [] };
}
export function roadChoose(s, i, k) {
  if (k === 'rd:where') { const w = wayOf(s, i); if (!w) return { text: ROAD.nowhere }; const why = roadChoose.why ? roadChoose.why(s, i) : ''; return { text: ROAD.where(w.pl ? 'du côté de ' + w.pl : 'par là-bas', why), mode: 'road' }; }
  if (k === 'rd:join') { const r = roadJoin(s, i); return { text: r.text, mode: 'root', close: r.ok }; }
  if (k === 'rd:part') { roadPart(s); return { text: ROAD.part, mode: 'root' }; }
  return null;
}
roadChoose.why = null; // ce qui l'occupe (mind.mindLine), posé par boss_tick
