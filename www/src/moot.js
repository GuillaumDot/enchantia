// www/src/moot.js — L'agenda des réunions (pur, 0 DOM/Three/aléa) : ce qui doit se tenir sur la place d'un bourg ou au feu d'un repaire, à quelle
// heure, et ce qui s'y dit. Trois sortes d'affaires, chacune fournie par son module (bookMoot.kind) : 'say' le discours du roi, du maire ou du
// chef (moot_say.js, moot_band.js), 'try' le jugement public (trial.js), 'rope' la pendaison (trial_rope.js).
// Une affaire = un objet court de s.w.mt.L : { i, t lieu (bourg ; 1000 + bande), p camp, k sorte, d jour, m minute, n paroles déjà dites, o ouverte,
// … ce que sa sorte y ajoute }. Près du héros on vient, on écoute, on réagit (moot_go.js) ; loin de lui, ou s'il dort, tout se conclut
// de la même façon, sans bouger personne : chaque effet n'arrive qu'une fois, à sa minute ou à la première qui suit.
// LINK : un repaire d'un autre fil (voleurs, mercenaires) tient ses réunions par bookMoot(s, { t: 1000 + bande, p: [x, y], k: 'say', … }).
import { getNpc } from './state.js';
import { mootAt } from './moot_spot.js';

export const MOOT = Object.freeze({ gather: 60, late: 15, gap: 5, day: 1440, say: 1050, try: 660, rope: 480, band: 1200, max: 32, hear: 15, camp: 1000 }); // minutes : avant l'heure où l'on se rassemble, d'attente de l'orateur ou de l'accusé, entre deux paroles ; heures de tenue ; affaires au plus ; portée où le héros suit (cases) ; premier numéro des repaires
const N = {};
const tr = (s) => s._moot || (s._moot = { B: new Map(), G: new Map(), at: new Map(), said: new Map() }); // paroles prévues par affaire, qui vient où, foule de chaque affaire, dernière parole du lieu
export const mtOf = (s) => s.w.mt || (s.w.mt = { L: [], p: {}, n: 1 });
export const personIs = (s, w) => (w && w[0] >= 0 && w[0] < s.npcCount && getNpc(s, w[0], N).entityId === w[1] ? w[0] : -1); // l'indice a pu servir à un autre depuis
export const personOfIdx = (s, i) => [i, getNpc(s, i, N).entityId];
export const mootSpot = (it) => mootAt(it.t, it.p);
const clock = (s) => s.day * MOOT.day + (s.minute | 0), due = (it) => it.d * MOOT.day + it.m;

// Inscrit une affaire : le premier créneau libre du lieu à partir de (d, m), 90 min entre deux. Rend l'affaire, ou null (lieu sans place, agenda plein).
export function bookMoot(s, o) {
  if (!s.w || !bookMoot.kind[o.k] || !mootAt(o.t, o.p)) return null; const M = mtOf(s); if (M.L.length >= MOOT.max) return null;
  const it = { i: M.n++, n: 0, ...o }; delete it.now; if (due(it) <= clock(s)) it.d = s.day + 1;
  for (let k = 0; !o.now && k < 24 && M.L.some((q) => q.t === it.t && Math.abs(due(q) - due(it)) < 90); k++) { it.m += 90; if (it.m > 1080) { it.d++; it.m = MOOT[it.k]; } }
  M.L.push(it); return it;
}
bookMoot.kind = {}; // sorte -> { open(s, it) -> [paroles] ou null, miss(s, it), end(s, it) } ; une parole : { i qui parle, say, to, tone, k, run(s, it) -> ce qui la remplace }
bookMoot.drop = (s, it) => { const L = mtOf(s).L, k = L.indexOf(it); if (k >= 0) L.splice(k, 1); const t = tr(s); t.B.delete(it.i); t.at.delete(it.i); for (const [i, q] of t.G) if (q.id === it.i) t.G.delete(i); };
bookMoot.tr = tr; bookMoot.due = due; bookMoot.clock = clock;

// Ce qui se tient, ou se rassemble, au lieu t ; next : la prochaine affaire annoncée.
export function mootOn(s, t, open = false) {
  const M = s.w && s.w.mt; if (!M) return null; const c = clock(s);
  const on = (it) => it.t === t && c >= due(it) - (open ? 0 : MOOT.gather); return M.L.find((it) => on(it) && it.k !== 'post') || M.L.find(on) || null;
}
mootOn.next = (s, t) => { const M = s.w && s.w.mt; return M ? M.L.filter((it) => it.t === t && it.k !== 'post' && due(it) > clock(s)).sort((a, b) => due(a) - due(b))[0] || null : null; };
mootOn.hero = (s, it, r = MOOT.hear) => { // le héros est-il là pour l'entendre ?
  const m = s.playerIdx >= 0 && mootSpot(it); if (!m) return false; const p = getNpc(s, s.playerIdx, N); return Math.max(Math.abs(p.gridX - m.x), Math.abs(p.gridY - m.y)) <= r;
};
const tell = (s, it, k, o = {}) => s.events.push({ t: 'moot', k, id: it.i, kind: it.k, place: it.t, idx: -1, tick: s.tick, ...o });
bookMoot.tell = tell;

// Chaque minute de jeu (law_tick.stepLaws). Rend le nombre d'affaires conclues.
export function stepMoots(s) {
  const M = s.w && s.w.mt; if (!M || !M.L.length) return 0; const c = clock(s); let done = 0;
  for (const it of M.L.slice()) {
    const dt = c - due(it); if (dt < -MOOT.gather) continue;
    if (dt < 0) { if (!it.g) { it.g = 1; tell(s, it, 'call'); } if (stepMoots.crowd) stepMoots.crowd(s, it, dt); continue; }
    if (it.ho > 0) { it.ho--; it.m++; if (stepMoots.crowd) stepMoots.crowd(s, it, dt); continue; } // on laisse au héros le temps de parler (trial_voice.js, trial_me.js)
    done += hold(s, it, dt);
  }
  return done;
}
stepMoots.crowd = null; stepMoots.wait = null; stepMoots.back = null; // moot_go.js : fait venir ceux qui viennent ; attend-on encore quelqu'un ? l'orateur rentre chez lui
function hold(s, it, dt) {
  const T = tr(s), K = bookMoot.kind[it.k]; let B = T.B.get(it.i); if (it.off && !B) { bookMoot.drop(s, it); return 1; }
  if (!B && !it.o && dt < 2 && (it.z | 0) < MOOT.late && stepMoots.wait && stepMoots.wait(s, it)) { it.z = (it.z | 0) + 1; it.m++; if (stepMoots.crowd) stepMoots.crowd(s, it, dt); return 0; } // il arrive : on l'attend
  if (!B) { B = K && K.open(s, it); if (!B) { if (K && K.miss) K.miss(s, it); bookMoot.drop(s, it); return 1; } T.B.set(it.i, B); }
  const over = dt >= B.length * MOOT.gap, live = !over && mootOn.hero(s, it, 40);
  if (!it.o) { it.o = 1; if (live) tell(s, it, 'open', { idx: B[0].i }); }
  if (stepMoots.crowd && !over && !it.off) stepMoots.crowd(s, it, dt);
  for (const to = Math.min(B.length - 1, Math.floor(dt / MOOT.gap)); !it.off && it.n <= to;) { // délivré entre deux paroles : la suivante ne tombe pas
    const b = B[it.n++], r = b.run && b.run(s, it), q = r ? { ...b, ...r } : b; if (it.off) break; // la scène a tourné court (condamné délivré, orateur abattu)
    if (live && q.say) { T.said.set(it.t, { idx: q.i, say: q.say, day: s.day }); tell(s, it, q.k || 'say', { idx: q.i, to: q.to ?? -1, line: q.say, tone: q.tone || '' }); }
  }
  if (!over && !it.off) return 0;
  if (K.end) K.end(s, it); if (mootOn.hero(s, it, 40)) tell(s, it, 'end'); if (stepMoots.back) stepMoots.back(s, it, B[0].i); bookMoot.drop(s, it); return 1;
}
