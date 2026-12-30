// www/src/npc_meet.js — Les rencontres (pur, 0 DOM/Three/aléa). Un habitant vient de lui-même trouver le héros : pour lui apprendre une
// nouvelle importante, pour soigner ce qu'il voit, ou parce qu'il ne le connaît pas et que son caractère le pousse à aller voir (curieux,
// jovial, sanguin, fier, téméraire, doux) ; le méfiant et le taciturne se contentent de le dévisager (bulle, npc_news.barkOf). La même règle
// vaut entre habitants : un inconnu de passage se fait aborder et dit d'où il vient. Le royaume ne se sait que par ce qu'on entend :
// hear() inscrit le fait dans l'onglet Royaume (realm_news.hearRealm) et émet { t: 'heard', lvl } (1 bulle, 2 plan de la caméra).
// État transitoire s._mt (jamais sauvegardé) ; ce qu'on dit au héros attend dans s._mt.q, ce que deux habitants se disent passe par
// listen.utter (il n'en saisit que ce qu'il écoute) ; npc_life.js met le tout en bulles (takeSaid).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { traitsOf } from './hero_traits.js';
import { knows, sizeUp, strangerReply, talkNotice } from './npc_talk.js';
import { newsFacts } from './npc_news.js';
import { ask } from './talk_links.js';
import { utter, stepListen, takeHeard } from './listen.js';

export const MEET = Object.freeze({ see: 8, look: 10, gap: 450, wait: 600, ear: 5, reply: 26, call: [3, 6], front: 40, stay: 35 }); // cases, pas de 100 ms entre deux visites, attente max, oreille, délai de réponse ; call : cases d'où il hèle le héros ; front : pas laissés pour passer devant lui ; stay : pas où il reste après avoir parlé
const FL = MATH_CAPS.FLAGS, N = {}, P = {}, Q = {};
const GO = new Set(['curious', 'jovial', 'hot', 'proud', 'bold', 'gentle']); // les caractères qui vont au-devant d'un inconnu
const STILL = /^(sleep|eat|shelter|mourn|busy|rest|moot)$/;
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
// Ce qu'il lance de loin en venant trouver le héros, selon ce qui l'amène.
const CALL = { news: ['Hé ! Attends, j\'ai du neuf !', 'Attends-moi ! Il faut que tu saches.'], help: ['Attends, je peux t\'aider !', 'Hé ! Ne bouge pas, j\'arrive.'], ask: ['Hé ! J\'ai une question pour toi.', 'Attends, un mot !'], curious: ['Hé, là-bas !', 'Hé, attends un peu !'] };
const mt = (s) => s._mt || (s._mt = { who: -1, to: -1, k: '', f: null, until: 0, next: 0, day: -1, met: new Map(), told: new Set(), q: [] });

// Le héros entend le fait f dit par by. Retourne true s'il ne le savait pas. Seul le neuf fait un événement (pas de plan répété).
export function hear(s, by, f, how = 'near') {
  if (!f || !f.line || s.playerIdx < 0) return false;
  const M = mt(s), key = f.id || f.line; if (M.told.has(key)) return false;
  M.told.add(key); if (M.told.size > 64) M.told.delete(M.told.values().next().value);
  if (f.id) ask(f.id.startsWith('n:') ? 'hearTiding' : 'hearRealm', s, f.id, by); // nouvelle portée (tidings.js) ou fait du royaume
  const n = getNpc(s, by, Q); if ((f.lvl | 0) >= 1 && s.events) s.events.push({ t: 'heard', by, lvl: f.lvl | 0, line: f.line, id: f.id || '', x: n.gridX, y: n.gridY, how, tick: s.tick });
  return true;
}
stepListen.learn = hear; // une conversation suivie jusqu'au bout : la nouvelle est à lui

// Pourquoi i irait trouver le héros maintenant : { k, w, f } ou null.
function motive(s, i, n, M) {
  const r = npcRole(n, s.ext[i]), act = s.rt && s.rt[i] ? s.rt[i].act : '';
  const f = newsFacts(s, i).find((x) => x.lvl >= 2 && !M.told.has(x.id || x.line)); if (f) return { k: 'news', w: 3, f };
  const q = stepMeet.ask && stepMeet.ask(s, i); if (q) return { k: 'ask', w: 2.5, f: { line: q.line } }; // une question qui presse : il vient la poser (asks.js, posé par memo_tick.js)
  if ((r === 'priest' || r === 'merchant') && talkNotice(s, i)) return { k: 'help', w: 2 };
  if (knows(s, i, s.playerIdx) || (act === 'work' && r !== 'merchant' && r !== 'beggar')) return null; // au travail, on regarde sans lâcher l'ouvrage
  return GO.has(traitsOf(s, i).temper.k) || /^(child|beggar|guard|merchant|priest)$/.test(r) ? { k: 'curious', w: 1 } : null; // le garde contrôle, le marchand racole, le prêtre accueille
}
const free = (s, i, n) => n.bitFlags & FL.ALIVE && !(n.bitFlags & (FL.ASLEEP | FL.HOSTILE | FL.BEAST | FL.COMBAT | FL.PLAYER)) && s.rt && s.rt[i] && !s.rt[i].in && !(s.rt[i].halt && s.rt[i].halt.t > s.tick) && !STILL.test(s.rt[i].act) && !(s.ext[i] && (s.ext[i].follow || s.ext[i].tamed || s.ext[i].cart !== undefined));

// Un pas de rencontre (chaque pas de simulation) : la marche de celui qui vient, puis ce qu'il dit en arrivant ; sinon, de temps en temps, un choix.
export function stepMeet(s) {
  const me = s.playerIdx; if (me < 0 || s.combat) return null;
  const M = mt(s), p = getNpc(s, me, P);
  if (M.px !== undefined && (M.px !== p.gridX || M.py !== p.gridY)) { M.vx = Math.sign(p.gridX - M.px); M.vy = Math.sign(p.gridY - M.py); } M.px = p.gridX; M.py = p.gridY; // vers où le héros marchait : son devant
  if (M.who >= 0) return walk(s, M, p);
  if (s.tick < M.next) return null;
  M.next = s.tick + 100; // un regard sur les alentours toutes les 10 minutes de jeu
  if (M.day !== s.day) { M.day = s.day; M.met.clear(); }
  let best = null;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === me || M.met.has(i)) continue;
    const n = getNpc(s, i, N); if (cheb(n, p) > MEET.look || !free(s, i, n)) continue;
    const h = hash2D(i, s.day, s.seed | 0) >>> 0;
    if (cheb(n, p) <= MEET.see) { const m = motive(s, i, n, M); if (m && (m.k !== 'curious' || h % 3 === 0) && (!best || m.w * 64 + (h & 63) > best.w * 64 + best.h)) best = { i, to: me, h: h & 63, ...m }; }
    if (best || h % 4) continue; // entre habitants : un inconnu de passage (rare, une fois par jour)
    for (let j = 0; j < s.npcCount; j++) {
      if (j === i || j === me) continue; const o = getNpc(s, j, Q);
      if (cheb(o, n) <= 6 && free(s, j, o) && !knows(s, i, j) && npcRole(o, s.ext[j]) !== 'child') { best = { i, to: j, k: 'stranger', w: 0, h: 0 }; break; }
    }
  }
  if (!best) return null;
  Object.assign(M, { who: best.i, to: best.to, k: best.k, f: best.f || null, until: s.tick + MEET.wait, called: 0, nr: 0 }); M.met.set(best.i, 1);
  if (s.events) s.events.push({ t: 'approach', by: best.i, to: best.to, k: best.k, tick: s.tick });
  return { by: best.i, to: best.to, k: best.k };
}

// Des trois cases devant le héros, celle libre la plus proche de qui vient (la sienne s'il y est), droit devant plutôt qu'en biais ; null : il n'a pas encore marché, ou rien n'est libre.
function front(s, i, n, p, M) {
  if (!M.vx && !M.vy) return null; let best = null, bd = 99;
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    if ((!dx && !dy) || (dx * M.vx + dy * M.vy) / Math.hypot(dx, dy) / Math.hypot(M.vx, M.vy) < 0.7) continue;
    const x = p.gridX + dx, y = p.gridY + dy, e = Math.hypot(x - n.gridX, y - n.gridY), d = e + (dx && dy ? 0.8 : 0); if (d < bd && (!e || !s.blocked || (!s.blocked(x, y) && !s.blocked(x, y, i)))) { bd = d; best = [x, y]; }
  }
  return best;
}
// Une case libre contre l'autre, la plus proche de qui vient ; null : il est entouré de murs ou de gens.
function beside(s, i, n, to) {
  let best = null, bd = 99; for (let k = 0; k < 9; k++) { const x = to.gridX + (k % 3) - 1, y = to.gridY + ((k / 3) | 0) - 1, d = Math.hypot(x - n.gridX, y - n.gridY); if (k !== 4 && d < bd && (!d || !s.blocked || (!s.blocked(x, y) && !s.blocked(x, y, i)))) { bd = d; best = [x, y]; } }
  return best;
}
function walk(s, M, p) {
  const i = M.who, n = getNpc(s, i, N), to = M.to === s.playerIdx ? p : getNpc(s, M.to, Q), r = s.rt && s.rt[i];
  if (!r || s.tick > M.until || !(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.ASLEEP | FL.HOSTILE | FL.COMBAT) || cheb(n, to) > MEET.look + 4) return done(s, M, r, null);
  const T = s._tc && s._tc.get(i); if (T && T.open && M.to === s.playerIdx) return done(s, M, r, null); // le héros lui parle déjà : ni pas de plus, ni phrase d'approche
  const hero = M.to === s.playerIdx, d = cheb(n, to), f = hero ? front(s, i, n, to, M) : null; M.nr = d > 1 ? 0 : M.nr || s.tick;
  if (hero && !M.called && d >= MEET.call[0] && d <= MEET.call[1]) { const C = CALL[M.k] || CALL.curious; M.called = 1; M.q.push({ i, to: M.to, text: C[(i + s.day) % C.length], t: s.tick, g: M.k === 'curious' ? 'wave' : 'beckon', call: 1 }); } // il le hèle de loin
  if (d > 1 || (f && (f[0] !== n.gridX || f[1] !== n.gridY) && s.tick - M.nr < MEET.front)) { // il marche vers une case voisine de l'autre, qui l'attend s'il est habitant ; vers le héros, une case devant lui
    const c = f || beside(s, i, n, to); if (!c) return done(s, M, r, null); r.tx = c[0]; r.ty = c[1]; r.fx = to.gridX; r.fy = to.gridY; r.face = 1;
    const ro = M.to !== s.playerIdx && s.rt && s.rt[M.to]; if (ro) { ro.tx = to.gridX; ro.ty = to.gridY; ro.path = null; }
    return null;
  }
  const said = { by: i, to: M.to, k: M.k, line: '' }, t = s.tick + 6; // le temps de finir son pas et de se tourner
  if (M.to !== s.playerIdx) { said.line = sizeUp(s, i, M.to); utter(s, i, M.to, said.line, { wait: 6 }); utter(s, M.to, i, strangerReply(s, M.to)); }
  else {
    said.line = M.k === 'news' ? `Tu as entendu ? ${M.f.line}` : M.k === 'ask' ? M.f.line : M.k === 'help' ? talkNotice(s, i) : sizeUp(s, i, M.to);
    M.q.push({ i, to: M.to, text: said.line, t, meet: 1 }); r.hsay = s.tick + MEET.stay; r.hg = r.hsay + 300; // il reste 3 à 4 s, puis reprend sa route (npc_halt.js) ; un dialogue ouvert le retient
    if (M.k === 'news') hear(s, i, M.f, 'told');
    if (s.events) s.events.push({ t: 'cine_focus', idx: i, k: 2 }); // le fil caméra cadre celui qui vient parler (jamais en combat ni sur un dialogue)
  }
  if (M.q.length > 8) { M.q = M.q.filter((q) => q.t > s.tick - 50); if (M.q.length > 24) M.q.splice(0, M.q.length - 24); } // sans rendu (cœur headless), personne ne vide la file
  if (s.events) s.events.push({ t: 'meet', ...said, tick: s.tick });
  return done(s, M, r, said);
}
function done(s, M, r, said) {
  if (r) r.act = ''; const ro = M.to >= 0 && M.to !== s.playerIdx && s.rt && s.rt[M.to]; if (ro) ro.act = ''; // chacun reprend sa journée
  M.who = -1; M.to = -1; M.next = s.tick + MEET.gap; return said;
}

// Lecture côté rendu (said_fx.js) : les répliques dont l'heure est venue (vidées de la file). Entre habitants : to, et show, ce que le héros en saisit.
export function takeSaid(s) {
  const M = s._mt, H = takeHeard(s); if (!M || !M.q.length) return H;
  const out = M.q.filter((x) => x.t <= s.tick); if (out.length) M.q = M.q.filter((x) => x.t > s.tick); return out.filter((q) => takeSaid.near(s, q)).concat(H);
}
// Une phrase dite à quelqu'un qui s'est éloigné entre-temps ne se dit plus (to : son destinataire ; call : il le hèle de loin).
takeSaid.near = (s, q) => {
  if (!(q.to >= 0) || q.to >= s.npcCount) return true;
  const h = s.rt && s.rt[q.i] && s.rt[q.i].halt; // arrêtés l'un pour l'autre (npc_halt.js) : 3 cases ; en passant : 2
  return cheb(getNpc(s, q.i, N), getNpc(s, q.to, Q)) <= (q.call ? MEET.look : q.i === s.playerIdx || q.to === s.playerIdx ? MEET.ear : h && h.t > s.tick ? 3 : 2);
};
stepListen.near = takeSaid.near;
