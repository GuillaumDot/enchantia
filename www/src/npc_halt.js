// www/src/npc_halt.js — La halte à deux (pur, 0 DOM/Three/aléa). Deux habitants qui se parlent s'arrêtent, se rapprochent d'un pas s'ils sont
// à plus d'une case, se font face le temps de l'échange, puis reprennent leur route (croisement, rencontre, prise de bec, affaire conclue).
// Près du héros seulement : plus loin, l'échange a lieu sans que personne ne s'arrête. Jamais au combat, sous la menace, en fuite, endormi,
// attelé, en pleine course urgente, ni à travers un mur. Les répliques (listen.utter ; s._mt.q quand on parle au héros) reçoivent ici leur geste et
// une heure propre à la paire ; au-delà de ce que listen.js suit, les mêmes gestes sans bulle (haltPair.mute). Le héros se tourne vers eux avant
// qu'ils aient fini : ils restent (utter.heed).
// Devant le héros, un passant s'arrête 3 à 4 s, deux personnes au plus à la fois, puis passe son chemin (stepNpcRoutines.tire).
// Un troisième qui arrive attend son tour à côté (j, tj) : un seul à la fois.
// État transitoire : s.rt[i].halt = { w (avec qui), t (jusqu'à), t0, why, go (à lui de faire le pas), j, tj (puis avec j, dès tj) }, s._hq, s._hh ; rien dans la sauvegarde.
// npc_routine lit r.halt (npcActivity : act 'talk', with) ; événement { t: 'talk_halt', a, b, n (pas), why }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { reactOf } from './npc_react.js';
import { bondOf } from './npc_bonds.js';
import { hasLineOfSight } from './npc_sense.js';
import { roomAt } from './interiors.js';
import { MEET, takeSaid } from './npc_meet.js'; import { utter } from './listen.js';
import { scene } from './npc_spat.js';
import { stepNpcRoutines } from './npc_routine.js';

// near : cases autour du héros ; apart : au-delà, plus de halte ; pace : pas de simulation par case ; lead, step : avant la première phrase, et
// si l'un doit d'abord s'approcher ; pad : avant de repartir ; max : durée la plus longue ; rival : le temps d'une dispute ; deal : une affaire
// conclue ; rest : avant une autre causerie ; hero, crowd : devant le héros (pas, personnes) ; again : pas où il ne s'arrête plus pour lui.
export const HALT = Object.freeze({ near: 14, apart: 3, pace: 12, lead: 6, step: 14, pad: 16, max: 180, rival: 170, deal: 24, rest: 100, hero: 35, crowd: 2, again: 300 });
const FL = MATH_CAPS.FLAGS, A = {}, B = {}, P = {};
const OFF = FL.PLAYER | FL.BEAST | FL.HOSTILE | FL.COMBAT | FL.PRISON | FL.FLEE | FL.DEAD | FL.CARCASS | FL.GHOST | FL.ASLEEP;
const NO = /^(sleep|mourn|busy|haul|tend|rally|shelter|rest|hide|drill|moot)$/, URGENT = /^(eat|heal|nurse)$/, CHAT = /^(cross|meet|spat|memo_told)$/, REST = /^(cross|memo_told)$/;
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const rush = (s, i) => { const W = s.wd, v = W && W.iv && W.iv[i], a = W && W.rally && W.rally[i]; return !!((v && v.t > s.tick) || (a && a.t > s.tick)); }; // il court voir un bruit, ou prévenir la garde (patrol.js, ward_watch.js)
const live = (s, r) => (r && r.halt && r.halt.t > s.tick ? r.halt : null), told = (s, i) => !!(s.rt && s.rt[i] && (s.rt[i].hsay | 0) > s.tick); // il vient de parler au héros, il attend sa réponse (npc_meet.js)

// i peut-il s'arrêter pour parler ? Rend son état de routine, ou null.
function ready(s, i, n, why, loud) {
  const r = s.rt && s.rt[i], e = s.ext[i] || {}, T = s._tc && s._tc.get(i);
  if (!r || r.in || s.tick - r.seen > 5 || NO.test(r.act || '') || !(n.bitFlags & FL.ALIVE) || n.bitFlags & OFF || reactOf(s, i)) return null;
  if (e.follow || e.tamed || e.go || e.cart !== undefined || (s.th && s.th[i] && s.th[i].st) || (s.eco && s.eco[i]) || (s.up && s.up.on[i]) || (s.wd && s.wd.up[i] !== undefined)) return null;
  if (rush(s, i) || told(s, i) || (s.arrest && s.arrest.by === i) || (T && T.open) || (s._mt && s._mt.who === i)) return null; // il arrête quelqu'un, parle avec le héros, ou va le trouver
  if ((!loud && REST.test(why) && (r.hr | 0) > s.tick) || (CHAT.test(why) && why !== 'spat' && s.mind && s.mind[i] && URGENT.test(s.mind[i].k))) return null; // il vient de causer (le héros ne l'entend pas), ou il court à plus pressé
  return r;
}

// Un mur entre eux : l'un dedans, l'autre dehors ou dans une autre pièce, un rempart, l'angle d'une maison.
function walled(s, a, b, na, nb) {
  const ia = !!(s.rt && s.rt[a] && s.rt[a].in), ib = !!(s.rt && s.rt[b] && s.rt[b].in), ax = na.gridX, ay = na.gridY, bx = nb.gridX, by = nb.gridY;
  if (ia !== ib || (ia && roomAt(ax, ay) !== roomAt(bx, by))) return true;
  if (Math.abs(ax - bx) === 1 && Math.abs(ay - by) === 1 && s.blocked && s.blocked(ax, by) && s.blocked(bx, ay)) return true;
  for (let k = 1, m = cheb(na, nb); k < m && !ia; k++) if (roomAt(Math.round(ax + (bx - ax) * k / m), Math.round(ay + (by - ay) * k / m))) return true; // une maison entre eux
  return !hasLineOfSight(s, ax, ay, bx, by);
}
// Ce qu'il en coûte de bouger : assis, on reste assis ; de faction, à son poste ; à l'ouvrage, on laisse venir celui qui passe.
function still(s, i, n, r) {
  if (s.ext[i] && s.ext[i].on) return 9; if (r.post || r.act === 'watch') return 5;
  return n.gridX === r.tx && n.gridY === r.ty ? (r.act === 'work' ? 3 : 2) : 0;
}

// a et b s'arrêtent pas pas de simulation (HALT.max au plus en tout), face à face ; loud : le héros les entend. Vrai s'ils font halte ensemble.
export function haltPair(s, a, b, pas = 60, why = '', loud = false) {
  if (!(a >= 0) || !(b >= 0) || a === b || s.combat || s.playerIdx < 0) return false;
  const p = getNpc(s, s.playerIdx, P), na = getNpc(s, a, A), nb = getNpc(s, b, B), d = cheb(na, nb);
  if (d > HALT.apart || Math.min(cheb(na, p), cheb(nb, p)) > HALT.near) return false;
  const ra = ready(s, a, na, why, loud), rb = ra && ready(s, b, nb, why, loud); if (!rb) return false;
  const ha = live(s, ra), hb = live(s, rb); if (walled(s, a, b, na, nb)) return false;
  if ((ha && ha.w !== b) || (hb && hb.w !== a)) return !(ha && hb) && d < 3 && join(s, ha ? b : a, ha ? a : b, ha ? rb : ra, ha || hb, pas, why, d); // déjà en causerie avec un autre
  const t0 = ha ? ha.t0 : s.tick, t = Math.min(t0 + HALT.max, Math.max(ha ? ha.t : 0, s.tick + pas)), ka = still(s, a, na, ra), kb = still(s, b, nb, rb), go = d < 2 || Math.min(ka, kb) >= 5 || (haltPair.over && haltPair.over(s, a, b)) ? -1 : ka <= kb ? a : b;
  ra.halt = { w: b, t, t0, why, go: go === a }; rb.halt = { w: a, t, t0, why, go: go === b };
  if (!ha && s.events) s.events.push({ t: 'talk_halt', a, b, n: t - s.tick, why, tick: s.tick });
  return true;
}

// Un compagnon du héros m vient parler à l'habitant v (mate_town.js) : v seul s'arrête pour lui, pas pas de simulation. free : v le peut-il ?
haltPair.free = (s, v) => { const r = ready(s, v, getNpc(s, v, A), 'cross', true); return !!r && !live(s, r); };
haltPair.solo = (s, v, m, pas) => {
  const r = ready(s, v, getNpc(s, v, A), 'cross', true); if (!r || live(s, r)) return false; r.halt = { w: m, t: s.tick + pas, t0: s.tick, why: 'mate', go: false, solo: 1 };
  s.events.push({ t: 'talk_halt', a: v, b: m, n: pas, why: 'mate', tick: s.tick }); return true;
};

// z se joint à x, qui parle déjà avec un autre : il attend là, puis x se tourne vers lui.
function join(s, z, x, rz, h, pas, why, d) {
  if (h.j >= 0 && h.j !== z) return false;
  const t = Math.min(h.t0 + HALT.max, Math.max(h.t, s.tick + pas)); if (h.j !== z) { h.j = z; h.tj = h.t; } h.t = t;
  rz.halt = { w: x, t, t0: s.tick, why, go: d > 1 }; if (s.events) s.events.push({ t: 'talk_halt', a: z, b: x, n: t - s.tick, why, join: 1, tick: s.tick });
  return true;
}

// npc_routine, à chaque pas de i en halte : vrai tant qu'il reste là. L'autre est parti, tombé, pris ailleurs, ou lui-même : chacun reprend sa route.
function hold(s, i, n, r, ov) {
  const h = r.halt; if (h.j >= 0 && s.tick >= h.tj) { h.w = h.j; h.j = -1; } // au suivant
  if (s.tick >= h.t - 2 && !(h.j >= 0) && utter.heed(s, i, h.w)) h.t = s.tick + 10; // le héros les écoute, ou s'approche : ils finissent
  const q = s.rt[h.w], o = getNpc(s, h.w, B), T = s._tc && s._tc.get(i), gone = (!h.solo && (!q || q.in || q.act === 'busy')) || cheb(n, o) > HALT.apart || !(o.bitFlags & FL.ALIVE) || o.bitFlags & OFF; if (gone && h.j >= 0) { h.w = h.j; h.j = -1; return true; }
  if (s.tick >= h.t || ov || gone || r.in || rush(s, i) || (T && T.open) || (s.th && s.th[i] && s.th[i].st)) { r.halt = null; r.hr = s.tick + HALT.rest; return false; }
  if (h.go && s.tick - h.t0 <= HALT.pace * 3 && (s.tick + i * 5) % HALT.pace === 0 && cheb(n, o) > 1) near(s, i, n, r, o);
  return true;
}
function near(s, i, n, r, o) { // un pas vers l'autre, droit devant lui plutôt qu'en biais
  let best = null, bs = cheb(n, o) * 10;
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const x = n.gridX + dx, y = n.gridY + dy, ex = Math.abs(o.gridX - x), ey = Math.abs(o.gridY - y); if ((!dx && !dy) || (!ex && !ey)) continue;
    const v = Math.max(ex, ey) * 10 + Math.min(ex, ey) + (dx && dy ? 0.1 : 0); if (v < bs && s.blocked && !s.blocked(x, y, i)) { bs = v; best = [x, y]; }
  }
  if (best) { setNpc(s, i, { gridX: best[0], gridY: best[1] }); r.path = null; }
}
stepNpcRoutines.halt = hold;

// Un passant à côté du héros s'arrête pour lui (npc_routine « talking ») : vrai s'il en a assez et passe son chemin. Dialogue ouvert, il reste.
function tire(s, i, n, r) {
  const T = s._tc && s._tc.get(i); if (T && T.open) return false;
  if (s._mt && s._mt.who === i) return true; // il vient se placer devant lui (npc_meet.walk)
  if ((r.hsay | 0) > s.tick || (n.gridX === r.tx && n.gridY === r.ty)) return false; // il vient de lui parler ; ou il est là où il voulait être
  if ((r.hg | 0) > s.tick) return true;
  const L = (s._hh || (s._hh = [])).filter((q) => q.i === i || s.tick - q.t < 15), k = L.find((q) => q.i === i); s._hh = L;
  if (!k) { if (L.length >= HALT.crowd) return true; L.push({ i, t0: s.tick, t: s.tick }); return false; }
  if (s.tick - k.t > 15) k.t0 = s.tick; k.t = s.tick;
  if (s.tick - k.t0 < HALT.hero) return false;
  r.hg = s.tick + HALT.again; s._hh = L.filter((q) => q !== k); return true;
}
stepNpcRoutines.tire = tire;

// Événements du pas qui mettent deux habitants face à face -> { a, b, n (pas), L: [[qui, à qui, texte, geste]] }. D'autres fils y ajoutent les leurs.
const two = (a, b, n = HALT.deal) => ({ a, b, n });
const READ = {
  cross: (e) => ({ a: e.a, b: e.b, L: [[e.a, e.b, e.line], [e.b, e.a, e.reply]] }), spat: (e) => ({ a: e.a, b: e.b, L: [[e.a, e.b, e.line, scene.GEST[e.k]]] }),
  meet: (e) => two(e.by, e.to, MEET.reply * 2 + HALT.lead + HALT.pad), memo_told: (e) => two(e.by, e.to, MEET.reply + HALT.pad),
  npc_trade: (e) => two(e.from, e.idx), gift: (e) => two(e.from, e.idx), barter: (e) => two(e.a, e.b), crafted_for: (e) => two(e.idx, e.by), npc_lesson: (e) => two(e.by, e.idx),
  npc_quest: (e) => two(e.by, e.giver), alms: (e) => two(e.idx, e.to), care: (e) => two(e.a, e.d), market_buy: (e) => two(e.idx, e.seller), share: (e) => two(e.a, e.b), quarrel: (e) => two(e.a, e.b, MEET.reply + HALT.pad)
};
haltPair.reads = READ;

// Fin du pas de simulation (sim_core) : e0 = longueur de la file d'événements au début du pas. Rend le nombre de haltes.
export function stepHalt(s, e0 = 0) {
  const E = s.events, n1 = E ? E.length : 0; if (e0 >= n1 || s.playerIdx < 0) return 0;
  let S = null;
  for (let k = e0; k < n1; k++) {
    const e = E[k], f = READ[e.t], x = f && f(e); if (!x || !(x.a >= 0) || !(x.b >= 0) || x.a === x.b || x.a >= s.npcCount || x.b >= s.npcCount) continue;
    const key = Math.min(x.a, x.b) * 4096 + Math.max(x.a, x.b), c = (S || (S = new Map())).get(key) || S.set(key, { a: x.a, b: x.b, n: 0, L: [], why: '' }).get(key);
    c.n = Math.max(c.n, x.n | 0); if (!c.why || CHAT.test(e.t)) c.why = e.t; for (const l of x.L || []) c.L.push([l[0], l[1], l[2], l[3], e]);
  }
  let k = 0; if (S) for (const c of S.values()) if (stage(s, c, k * 4)) k++;
  return k;
}
function stage(s, c, late) { // une paire : halte, puis ses répliques à la suite, à son heure à elle
  const me = s.playerIdx, Q = (s._mt && s._mt.q) || [], U = utter.lines(s), F = c.L.map((l) => (c.a === me || c.b === me ? Q.find((q) => q.i === l[0] && q.to === undefined && q.text === l[2]) : U.find((q) => !q.st && q.i === l[0] && q.to === l[1] && q.text === l[2]))); // F : la réplique de chaque ligne ; Q : au héros, U : entre eux
  if (c.a === me || c.b === me) { c.L.forEach((l, k) => { const q = F[k]; if (q) { q.to = l[1]; if (l[3]) q.g = l[3]; if (l[4].t === 'spat') l[4].at = q.t; } }); return false; }
  const p = getNpc(s, me, P), na = getNpc(s, c.a, A), nb = getNpc(s, c.b, B); if (Math.min(cheb(na, p), cheb(nb, p)) > HALT.near) return false;
  const d = cheb(na, nb), wall = told(s, c.a) || told(s, c.b) || walled(s, c.a, c.b, na, nb), say = MEET.reply, rival = c.why === 'cross' && bondOf(s, c.a, c.b) === 'rival';
  if (wall) { c.L.forEach((l, k) => { if (F[k]) utter.drop(s, F[k]); if (l[4].t === 'spat') l[4].at = s.tick; }); return false; } // on ne cause pas à travers un mur, ni quand on parle au héros
  let t = s.tick + HALT.lead + late + (d > 1 ? HALT.step : 0); for (const q of Q.concat(U, s._hq || [])) if (!F.includes(q) && q.t > s.tick && q.to !== undefined && (q.i === c.a || q.i === c.b || q.to === c.a || q.to === c.b)) t = Math.max(t, q.t + say); // l'un des deux parle déjà : après lui ; q.t <= s.tick : dite avec le rendu, encore là sans lui ; la halte ne doit pas en dépendre
  const on = haltPair(s, c.a, c.b, Math.max(c.n, c.L.length ? t - s.tick + c.L.length * say + HALT.pad : 0, rival ? HALT.rival : 0), c.why, F.some(Boolean) && Math.min(cheb(na, p), cheb(nb, p)) <= MEET.ear), H = s._hq || (s._hq = []);
  c.L.forEach((l, k) => {
    const q = F[k]; if (l[4].t === 'spat' && (q || on)) l[4].at = t; // spat_fx : le geste vient avec la phrase
    if (q) utter.place(s, q, t, l[3]); else if (on) { H.push({ i: l[0], to: l[1], text: l[2], t, g: l[3], mute: 1 }); if (H.length > 24) H.shift(); }
    t += say;
  });
  return on;
}
// Lecture côté rendu : les phrases trop loin pour être entendues, dont l'heure est venue (les gestes sans la bulle).
haltPair.mute = (s) => { const H = s._hq; if (!H || !H.length) return []; const out = H.filter((q) => q.t <= s.tick); if (out.length) s._hq = H.filter((q) => q.t > s.tick); return out.filter((q) => takeSaid.near(s, q)); };
// Avec qui i fait halte (indice), ou -1.
haltPair.with = (s, i) => { const h = live(s, s.rt && s.rt[i]); return h ? h.w : -1; };
