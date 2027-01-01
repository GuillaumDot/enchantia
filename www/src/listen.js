// www/src/listen.js — Ce que le héros écoute (pur, 0 DOM/Three/aléa). Autour de lui on parle partout, mais on ne suit qu'une conversation
// à la fois : celle qu'il regarde (caméra ou corps tourné vers elle), ou celle qui se tient tout contre lui, à portée de son oreille
// (perceive.sensesOf : la pluie, l'ivresse, l'âge la raccourcissent, l'oreille fine l'allonge ; courir la couvre), sans mur ni crête entre
// eux (npc_sense.hasLineOfSight). Les autres ne font qu'un murmure : on les voit parler, on entend des voix, aucun mot ne s'affiche et rien ne
// s'apprend. Au bord de la portée il n'attrape que des bribes (snatch) : il faut s'approcher. Ce qui lui est adressé, un cri, une
// parole lancée à la ronde se passent d'attention mais pas d'oreille (caught, lu par npc_barks.showBark pour toute bulle).
// Ceux qui se parlent sans être écoutés s'attardent un peu tant qu'ils restent ensemble (linger) : le temps de s'approcher, et ce qu'ils
// disaient se dit alors. Deux habitants qui se parlent passent par utter ; stepListen (simTick) choisit la conversation suivie, dit chaque réplique à son heure et
// inscrit la nouvelle entendue (crochet stepListen.learn = npc_meet.hear) ; takeHeard rend les répliques au rendu (npc_life.js).
// État transitoire s._ls (jamais sauvegardé). Sans rendu (cœur headless), pas de regard : il écoute la plus proche.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { sensesOf } from './perceive.js';
import { hasLineOfSight } from './npc_sense.js';
import { soundPath } from './hearing.js';
import { roomAt } from './interiors.js';

// words : cases où une oreille ordinaire comprend chaque mot d'une voix posée ; ear : [socle, part par point d'oreille] ; floor : au moins ;
// side : tout contre, on suit sans regarder ; cone, keep : cosinus du regard pour prendre, pour garder le fil ; body : poids du corps
// tourné, moindre que celui de l'écran ; edge : part de la portée où les mots se perdent ; know : clarté qui suffit à tout saisir et à
// retenir ; run : oreille de qui court ; low, call, shout : voix basse, parole lancée au héros ou à la ronde, cri ; far : au-delà,
// personne ne s'en occupe ; max : conversations près de lui ; reply : pas de 100 ms entre deux répliques ; aim : durée où le regard reçu
// du rendu reste bon ; linger, pause, apart : une causerie que personne n'écoute dure jusque-là, un mot par pause, à tant de cases l'un
// de l'autre au plus ; wall, door : ce qui reste de la portée à travers un mur, un seuil.
export const LISTEN = Object.freeze({ words: 5, ear: [0.4, 0.2], floor: 2, side: 2, cone: 0.8, keep: 0.5, body: 0.85, edge: 0.4, know: 0.7, run: 0.5, low: 0.55, call: 2, shout: 3, far: 12, max: 6, reply: 26, aim: 20, linger: 260, pause: 38, apart: 3, wall: 0.3, door: 0.6 });
const FL = MATH_CAPS.FLAGS, P = {}, N = {}, M = {};
const ls = (s) => s._ls || (s._ls = { key: -1, chats: [], out: [], at: -1e9, fx: 0, fy: 0, gx: 0, gy: 0, run: false, busy: -1 });
const pair = (a, b) => Math.min(a, b) * 4096 + Math.max(a, b);

// Le rendu dit où le héros regarde : f = au centre de l'écran, g = où son corps est tourné (vecteurs unitaires en cases) ; il court ; avec
// qui il est en dialogue (-1 : personne).
export function lendEar(s, fx, fy, gx, gy, run, busy = -1) {
  const L = ls(s); L.at = s.tick; L.fx = fx; L.fy = fy; L.gx = gx; L.gy = gy; L.run = !!run; L.busy = busy; return L;
}

// À combien de cases le héros comprend une voix de force vol (1 : posée). Endormi : 0.
export function reachOf(s, vol = 1) {
  const me = s.playerIdx; if (!(me >= 0) || getNpc(s, me, P).bitFlags & FL.ASLEEP) return 0;
  const L = s._ls, r = LISTEN.words * (LISTEN.ear[0] + LISTEN.ear[1] * sensesOf(s, me).ear);
  return Math.max(LISTEN.floor, r * (L && L.run && s.tick - L.at <= LISTEN.aim ? LISTEN.run : 1)) * vol;
}

// Clarté (0..1) de ce que dit i pour le héros : 1 tout près, 0 hors de portée ; un mur, un seuil rapprochent la limite.
export function clarity(s, i, vol = 1) {
  const me = s.playerIdx; if (!(me >= 0)) return 0; if (i === me) return 1;
  const p = getNpc(s, me, P), px = p.gridX, py = p.gridY, n = getNpc(s, i, N), nx = n.gridX, ny = n.gridY, d = Math.hypot(nx - px, ny - py);
  if (d > LISTEN.words * 2 * vol) return 0; // l'oreille la plus fine ne va pas si loin : rien d'autre à calculer
  let r = reachOf(s, vol); if (d >= r) return 0;
  if (s.grid) {
    const here = roomAt(px, py); if (s.rt && s.rt[i] && s.rt[i].in && !here) return 0; // rentré chez lui, le héros est dehors
    if (here || roomAt(nx, ny)) { const g = soundPath(s, px, py, nx, ny).gain; if (g < 0.95) r *= Math.max(LISTEN.wall, Math.sqrt(g) * LISTEN.door); } // dans la même salle, rien ne gêne ; une porte, un mur, un plancher (hearing.js) : les mots se perdent plus vite que le bruit
    else if (!hasLineOfSight(s, px, py, nx, ny)) r *= LISTEN.wall; // un étal, un tonneau, une clôture ne gênent pas
    if (d >= r) return 0;
  }
  return Math.min(1, (r - d) / (r * LISTEN.edge));
}

// Est-il tourné vers la case (x, y) ? Cosinus du mieux placé des deux regards ; 1 sans regard connu (cœur headless) ou sur sa case.
function facing(s, x, y) {
  const L = s._ls; if (!L || s.tick - L.at > LISTEN.aim || s.tick < L.at) return 1;
  const p = getNpc(s, s.playerIdx, P), dx = x - p.gridX, dy = y - p.gridY, d = Math.hypot(dx, dy); if (d < 0.5) return 1;
  return Math.max(dx * L.fx + dy * L.fy, (dx * L.gx + dy * L.gy) * LISTEN.body) / d;
}
// Distance et regard vers deux personnes qui se parlent : [cases jusqu'à la plus proche, cosinus du mieux regardé].
const AT = [0, 0];
function toward(s, a, b) {
  const p = getNpc(s, s.playerIdx, P), px = p.gridX, py = p.gridY, n = getNpc(s, a, N), m = getNpc(s, b, M);
  AT[0] = Math.min(Math.hypot(n.gridX - px, n.gridY - py), Math.hypot(m.gridX - px, m.gridY - py));
  AT[1] = Math.max(facing(s, n.gridX, n.gridY), facing(s, m.gridX, m.gridY)); return AT;
}

// Le héros suit-il ce que a et b se disent ? Une conversation déjà suivie, ou un dialogue ouvert, prend toute son attention.
export function attends(s, a, b) {
  const me = s.playerIdx, L = s._ls; if (!(me >= 0)) return false; if (a === me || b === me) return true;
  if (L && L.busy >= 0 && s.tick - L.at <= LISTEN.aim) return false;
  if (L && L.key >= 0) return L.key === pair(a, b);
  const [d, c] = toward(s, a, b); return d <= LISTEN.side || c >= LISTEN.cone;
}

// i dit text à to (deux habitants), à la suite de ce qu'ils se disent déjà. o = { f : nouvelle { line, lvl, id }, vol, tone, once : ne se redit pas }. Trop loin du
// héros : personne ne s'en occupe (false). wait : pas de 100 ms avant la première phrase (finir son pas, se tourner).
export function utter(s, i, to, text, o = {}) {
  const me = s.playerIdx; if (!(me >= 0) || !text) return false;
  const p = getNpc(s, me, P), px = p.gridX, py = p.gridY, n = getNpc(s, i, N); if (Math.max(Math.abs(n.gridX - px), Math.abs(n.gridY - py)) > LISTEN.far) return false;
  const L = ls(s), k = pair(i, to); let c = L.chats.find((x) => x.k === k);
  if (!c) {
    if (L.chats.length >= LISTEN.max) { const j = L.chats.findIndex((x) => !x.q.length && x.k !== L.key); if (j < 0) return false; L.chats.splice(j, 1); } // celle qui s'attardait laisse sa place
    L.chats.push(c = { k, a: i, b: to, t0: s.tick, end: s.tick, q: [], old: [] });
  }
  const t = Math.max(s.tick + (o.wait | 0), c.end); c.q.push({ i, to, text, t, f: o.f || null, vol: o.vol || 1, tone: o.tone || '', once: !!o.once }); c.end = t + LISTEN.reply; return true;
}
// Répliques qui attendent d'être dites, que la halte à deux cale sur les corps (npc_halt.stage) : lines les donne, place fixe l'heure et le geste (g) de
// l'une, drop la retire (un mur entre eux). heed : ces deux-là ont encore à dire et le héros se tourne vers eux, ils restent ensemble.
utter.lines = (s) => (s._ls ? s._ls.chats.flatMap((c) => c.q) : []);
utter.place = (s, q, t, g) => { const c = s._ls.chats.find((x) => x.q.includes(q)); if (!c) return; q.t = t; q.st = 1; if (g) q.g = g; c.q.sort((a, b) => a.t - b.t); c.end = c.q[c.q.length - 1].t + LISTEN.reply; };
utter.drop = (s, q) => { const L = s._ls, c = L.chats.find((x) => x.q.includes(q)); if (!c) return; c.q.splice(c.q.indexOf(q), 1); if (!c.q.length && !c.old.length) L.chats.splice(L.chats.indexOf(c), 1); };
utter.heed = (s, a, b) => {
  const L = s._ls, c = L && L.chats.find((x) => x.k === pair(a, b)); if (!c || !(c.q.length || c.old.length)) return false;
  if (c.k === L.key) return true; if (L.busy >= 0 || s.tick - L.at > LISTEN.aim) return false; const [d, k] = toward(s, a, b); return d <= LISTEN.side || k >= LISTEN.cone;
};
// i est-il pris dans une conversation près du héros ?
export const chatting = (s, i) => !!(s._ls && s._ls.chats.some((c) => c.a === i || c.b === i));

// La conversation suivie : la mieux regardée et la plus proche ; le fil se garde un peu, se perd s'il se détourne ou s'éloigne.
const W1 = { vol: 1 };
function pick(s, L) {
  let best = -1, bs = 1e9;
  if (s.combat || (L.busy >= 0 && s.tick - L.at <= LISTEN.aim)) return -1;
  for (const c of L.chats) {
    const [d, k] = toward(s, c.a, c.b), mine = c.k === L.key, vol = (c.q[0] || c.old[0] || W1).vol;
    if (d > LISTEN.side && k < (mine ? LISTEN.keep : LISTEN.cone)) continue;
    const sc = d * 0.3 - k * 4 - (mine ? 0.5 : 0); if (sc >= bs || !(Math.max(clarity(s, c.a, vol), clarity(s, c.b, vol)) > 0)) continue;
    best = c.k; bs = sc;
  }
  return best;
}

// Un pas d'écoute (chaque pas de simulation ; rien à faire quand personne ne se parle près de lui). Rend le nombre de répliques dites.
export function stepListen(s) {
  const L = s._ls; if (!L || !L.chats.length) { if (L) L.key = -1; return 0; }
  L.key = pick(s, L); let k = 0;
  for (const c of L.chats) {
    const mine = c.k === L.key; if (mine && c.old.length) again(s, c);
    while (c.q.length && c.q[0].t <= s.tick) {
      const q = c.q.shift(); if (stepListen.near && !stepListen.near(s, q)) continue; // l'autre est parti entre-temps : rien ne se dit
      const cl = mine ? clarity(s, q.i, q.vol) : 0; k++;
      q.show = snatch(q.text, cl, q.i * 31 + s.tick);
      if (cl < LISTEN.know) { if (!q.once) c.old.push(q); } else if (q.f && stepListen.learn) stepListen.learn(s, q.i, q.f, 'overheard'); // tout compris : la nouvelle est à lui
      L.out.push(q);
    }
    if (!c.q.length && c.old.length && s.tick >= c.end) murmur(s, L, c, mine);
  }
  if (L.out.length > 12) L.out.splice(0, L.out.length - 12); // sans rendu, personne ne vide la file
  L.chats = L.chats.filter((c) => c.q.length || s.tick < c.end);
  return k;
}
stepListen.learn = stepListen.near = null; // posés par npc_meet.js : la nouvelle apprise ; sont-ils encore ensemble
// Se parlent-ils encore : vivants, éveillés, ensemble ?
function still(s, c) {
  const a = getNpc(s, c.a, N), b = getNpc(s, c.b, M), f = a.bitFlags | b.bitFlags;
  return !!(a.bitFlags & b.bitFlags & FL.ALIVE) && !(f & (FL.ASLEEP | FL.COMBAT)) && Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY)) <= LISTEN.apart;
}
// Il les écoute enfin, d'assez près : ce qu'il a manqué se dit pour lui, une seule fois, puis le reste.
function again(s, c) {
  const w = c.old.find((q) => q.f) || c.old[0]; if (clarity(s, w.i, w.vol) < LISTEN.know || !still(s, c)) return;
  c.q = c.old.map((q) => ({ ...q, once: true })).concat(c.q); c.old = []; c.end = s.tick + 5;
  for (const q of c.q) { q.t = c.end; c.end += LISTEN.reply; }
}
// Finie sans qu'il ait tout compris : ils s'attardent un moment (de trop loin, des bribes ; sans les écouter, un murmure).
function murmur(s, L, c, mine) {
  if (s.tick - c.t0 > LISTEN.linger || !still(s, c)) return;
  c.n = (c.n | 0) + 1; const q = c.old[c.n % c.old.length]; c.end = s.tick + LISTEN.pause;
  L.out.push({ ...q, mur: 1, show: mine ? snatch(q.text, Math.min(LISTEN.know - 0.01, clarity(s, q.i, q.vol)), q.i * 31 + c.n) : '' });
}

// Lecture côté rendu : ce qui vient de se dire près du héros, { i, to, text, show : ce qu'il en saisit ('' : un murmure), tone,
// mur : ils s'attardent }.
const NONE = [];
export function takeHeard(s) { const L = s._ls; if (!L || !L.out.length) return NONE; const o = L.out; L.out = []; return o; }

// Ce qui reste d'une phrase à cette clarté : tout, des bribes (les mots perdus font « … »), ou rien.
export function snatch(text, cl, h = 0) {
  if (!text || !(cl > 0)) return ''; if (cl >= LISTEN.know) return text;
  const W = text.split(' '), keep = cl / LISTEN.know; let out = '', gap = false, n = 0;
  for (let j = 0; j < W.length; j++) {
    const ok = /[\p{L}\d]/u.test(W[j]) && ((hash2D(h | 0, j, 0x3A7) >>> 0) % 100) / 100 < 0.25 + 0.65 * keep;
    if (ok) { out += (out ? ' ' : '') + (gap ? '… ' : '') + W[j]; gap = false; n++; } else gap = true;
  }
  return n ? out + (gap ? '…' : '') : '';
}

// Une bulle qui n'a pas de file (réaction, salut, cri) : ce que le héros en saisit. hot : crié ; to : à qui il parle (un habitant : il
// faut l'écouter ; le héros ou personne : la parole lui parvient s'il est à portée).
export function caught(s, i, text, hot = false, to = -1) {
  const me = s.playerIdx; if (!(me >= 0) || !(i >= 0) || i === me || s.combat) return text;
  const two = to >= 0 && to !== me && to !== i, loud = hot || (!two && /!/.test(text));
  if (two && !hot && !attends(s, i, to)) return '';
  return snatch(text, clarity(s, i, loud ? LISTEN.shout : two ? 1 : LISTEN.call), i * 31 + s.tick);
}
