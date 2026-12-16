// www/src/lockgame.js — Les mini-jeux de crochetage (pur : ni état du monde, ni DOM, ni aléa ; le temps vient de l'appelant, en ms).
// Un jeu G naît d'un mécanisme (lock_mech.mechOf) et de la main qui s'y essaie (tuneOf). Le secret d'une serrure (hauteurs, ordre,
// crans, runes) se tire de la graine et de la serrure : la même serrure garde le même secret, on peut l'apprendre.
//  - pins   (simple)  : la goupille courante monte et descend ; toucher quand elle passe dans la zone la pose. Hors zone : faute.
//  - levers (complexe): maintenir pour lever une gorge, lâcher dans sa zone. Une seule gorge accroche à la fois (ordre caché) : une
//                       autre retombe et fait retomber la dernière posée. Levée jusqu'en butée : coincée, faute.
//  - strong (complexe): des gorges, puis la roue à secret : tourner jusqu'au cran (on le sent), repartir dans l'autre sens ; 2 crans,
//                       3 pour le coffre du roi. Dépasser le cran remet la roue à zéro.
//  - seal   (complexe): le sceau éclaire une suite de runes, à rejouer dans l'ordre. Rune fausse : décharge, tout est à refaire.
//  - heavy  (complexe): gros verrous à deux crans, sans ordre ; lâcher à côté fait claquer la chaîne (bruit qui porte).
// Fautes : G.miss use le crochet (au-delà de G.wear il casse, done 2) ; G.slip ne fait que du bruit. G.ev : file d'événements
// { k: 'set' | 'miss' | 'drop' | 'tick' | 'stage' | 'open' | 'break', j, loud, wear } que l'appelant vide (pick_job.js, ui_pick.js).
import { hash2D } from './state.js';

const TAU = Math.PI * 2, DIAL = 40, WHAT = { door: 1, chest: 2, gate: 3, winch: 4 }, GAP = 160, LEAD = 400;
const U = (G, a, b) => (hash2D(a, b, G.seed) >>> 0) / 4294967296;

export function newGame(m, tune, seed) {
  const G = { k: m.k, n: m.n, lvl: m.lvl, royal: !!m.royal, w: tune.w, wear: tune.wear, feel: !!tune.feel, dark: !!tune.dark, tol: tune.tol | 0, show: tune.show || 500,
    seed: (seed ^ Math.imul(m.id + 1, 0x9e3779b1) ^ ((WHAT[m.what] | 0) << 20) ^ (m.lvl << 26)) | 0, t: 0, t0: 0, done: 0, miss: 0, slip: 0, set: 0, cur: -1, h: 0, hold: 0, phase: 0, lit: -1, sp: 0,
    ev: [], el: [], order: null, seq: null, dial: null };
  if (G.k === 'pins') { G.cur = 0; for (let j = 0; j < G.n; j++) { const per = (1500 - 150 * G.lvl) * (1 - 0.12 * j) * (0.9 + 0.2 * U(G, j, 2)); G.el.push({ c: 0.5 + 0.32 * U(G, j, 1), per, ph: U(G, j, 3) * per, set: 0 }); } }
  else if (G.k === 'heavy') { G.sp = 1 / (1900 - 100 * G.lvl); for (let j = 0; j < G.n; j++) G.el.push({ c: [0.25 + 0.25 * U(G, j, 1), 0.62 + 0.28 * U(G, j, 2)], st: 0, set: 0 }); }
  else if (G.k === 'seal') {
    G.seq = []; const L = Math.min(6, G.lvl + 1);
    for (let k = 0; k < L; k++) { let r = Math.floor(U(G, k, 5) * G.n); if (k && r === G.seq[k - 1]) r = (r + 1 + Math.floor(U(G, k, 6) * (G.n - 2))) % G.n; G.seq.push(r); }
  } else { // gorges (levers, strong) : hauteurs et ordre caché
    G.sp = 1 / (1400 - 120 * G.lvl); G.order = [];
    for (let j = 0; j < G.n; j++) { G.el.push({ c: 0.3 + 0.55 * U(G, j, 1), set: 0 }); G.order.push(j); }
    for (let j = G.n - 1; j > 0; j--) { const q = Math.floor(U(G, j, 4) * (j + 1)), a = G.order[j]; G.order[j] = G.order[q]; G.order[q] = a; }
    if (G.k === 'strong') {
      const T = [8 + Math.floor(U(G, 0, 7) * 24)]; T.push((T[0] - 8 - Math.floor(U(G, 1, 7) * 20) + DIAL * 2) % DIAL); if (G.royal) T.push((T[1] + 8 + Math.floor(U(G, 2, 7) * 20)) % DIAL);
      G.dial = { a: 0, T, j: 0, dir: 1, left: T[0], run: 0 };
    }
  }
  return G;
}

// Où en est la pièce qui bouge, de 0 à 1 : la goupille qui danse, ou la gorge qu'on lève.
export function needle(G) { if (G.k !== 'pins') return G.h; const el = G.el[Math.min(G.cur, G.n - 1)]; return 0.5 - 0.5 * Math.cos(TAU * (G.t + el.ph) / el.per); }
// La gorge qui accroche (celle qu'il faut lever maintenant), -1 s'il n'y a pas d'ordre ; la roue est-elle sur le cran ?
export const bindOf = (G) => (G.order && G.phase === 0 && !G.done ? G.order[G.set] : -1);
export const contactOf = (G) => !!G.dial && G.phase === 1 && Math.abs(G.dial.left) <= G.tol;

const win = (G) => { G.done = 1; G.hold = 0; G.ev.push({ k: 'open' }); return G; };
function fault(G, j, loud, wear = 1) { // faute : du bruit, et le crochet s'use (wear)
  if (!wear) { G.slip++; G.ev.push({ k: 'miss', j, loud: loud ? 1 : 0, wear: 0 }); return G; }
  G.miss++; G.ev.push({ k: 'miss', j, loud: loud ? 1 : 0, wear: 1 });
  if (G.miss > G.wear) { G.done = 2; G.hold = 0; G.ev.push({ k: 'break' }); }
  return G;
}
const ahead = (D) => { const l = (((D.T[D.j] - D.a) * D.dir) % DIAL + DIAL) % DIAL; return l < 6 ? l + DIAL : l; }; // crans jusqu'au prochain secret, dans le sens voulu
function unwind(G) { const D = G.dial; D.j = 0; D.dir = 1; D.run = 0; D.left = ahead(D); G.slip++; G.ev.push({ k: 'drop', dial: 1, loud: 0 }); return G; }
function turn(G, v) { // la roue à secret : un cran par appel, v > 0 à droite
  const D = G.dial, sg = v > 0 ? 1 : -1;
  if (sg === D.dir) { D.a = (D.a + sg + DIAL) % DIAL; D.left--; D.run++; G.ev.push({ k: 'tick', dial: 1 }); return D.left < -(G.tol + 2) ? unwind(G) : G; }
  if (Math.abs(D.left) <= G.tol && D.run >= 3) { // arrêté sur le cran, on repart dans l'autre sens : pris
    G.ev.push({ k: 'set', j: D.j, dial: 1 }); if (++D.j >= D.T.length) return win(G);
    D.dir = -D.dir; D.run = 0; D.left = ahead(D); return G;
  }
  return D.run > 0 ? unwind(G) : G;
}

// Le temps passe (ms) : la goupille danse toute seule, la gorge tenue monte, le sceau montre sa suite.
export function gameStep(G, ms) {
  if (G.done) return G; G.t += ms;
  if (G.k === 'seal' && G.phase === 0) { const u = G.t - G.t0 - LEAD, slot = G.show + GAP, j = Math.floor(u / slot); if (u < 0) G.lit = -1; else if (j >= G.seq.length) { G.phase = 1; G.lit = -1; } else G.lit = u - j * slot < G.show ? G.seq[j] : -1; }
  else if (G.hold) { G.h += ms * G.sp; if (G.h >= 1) { G.hold = 0; G.h = 0; fault(G, G.cur, G.k === 'heavy'); } }
  return G;
}

// Un geste du joueur : 'down' (toucher ; v = gorge ou verrou visé), 'up' (lâcher), 'turn' (roue, v = ±1), 'rune' (v = rune touchée).
export function gameInput(G, k, v) {
  if (G.done) return G;
  if (G.k === 'pins') {
    if (k !== 'down') return G; const el = G.el[G.cur];
    if (Math.abs(needle(G) - el.c) > G.w) return fault(G, G.cur, 0);
    el.set = 1; G.set++; G.ev.push({ k: 'set', j: G.cur }); return ++G.cur >= G.n ? win(G) : G;
  }
  if (G.k === 'seal') {
    if (G.phase === 0) return G; // il montre : on regarde
    if (k === 'down') { G.phase = 0; G.t0 = G.t; G.slip++; G.ev.push({ k: 'drop', j: -1, loud: 1, flash: 1 }); return G; } // revoir la suite : le sceau luit, on le voit de loin
    if (k !== 'rune') return G;
    if (v !== G.seq[G.set]) { G.set = 0; G.phase = 0; G.t0 = G.t; return fault(G, v, 1); }
    G.ev.push({ k: 'set', j: v }); return ++G.set >= G.seq.length ? win(G) : G;
  }
  if (G.phase === 1) return k === 'turn' && v ? turn(G, v) : G;
  if (k === 'down') { const el = G.el[v]; if (!el || el.set || G.hold) return G; G.cur = v; G.hold = 1; G.h = 0; return G; }
  if (k !== 'up' || !G.hold) return G;
  const j = G.cur, el = G.el[j], hit = Math.abs(G.h - (G.k === 'heavy' ? el.c[el.st] : el.c)) <= G.w; G.hold = 0; G.h = 0;
  if (!hit) { if (G.k === 'heavy') return fault(G, j, 1, 0); G.ev.push({ k: 'tick', j }); return G; } // la gorge retombe sans bruit ; la chaîne, elle, claque
  if (G.k === 'heavy') { if (++el.st < 2) { G.ev.push({ k: 'set', j, half: 1 }); return G; } }
  else if (G.order[G.set] !== j) { G.slip++; G.ev.push({ k: 'drop', j, loud: 0 }); if (G.set > 0) G.el[G.order[--G.set]].set = 0; return G; } // ce n'était pas elle : la dernière posée retombe
  el.set = 1; G.set++; G.ev.push({ k: 'set', j });
  if (G.set < G.n) return G;
  if (G.k !== 'strong') return win(G);
  G.phase = 1; G.ev.push({ k: 'stage' }); return G;
}

// Joue la partie à la place d'une main d'adresse acc (0..1 : part des gestes justes) : durée d'un crochetage de PNJ, preuve que chaque
// jeu se gagne. Déterministe (salt). -> { open, miss, slip, ms }
export function autoGame(G, acc = 1, salt = 0) {
  let g = 0; const bad = () => (hash2D(g, salt, G.seed ^ 0x5eed) >>> 0) % 1000 >= acc * 1000, wait = (ms) => gameStep(G, ms);
  while (!G.done && g++ < 4000) {
    const ok = !bad(); let q = 0;
    if (G.k === 'pins') { const el = G.el[G.cur]; while ((Math.abs(needle(G) - el.c) <= G.w * (ok ? 0.5 : 1)) !== ok && q++ < 2000) wait(10); gameInput(G, 'down'); wait(250); }
    else if (G.k === 'seal') { if (G.phase === 0) wait(50); else { gameInput(G, 'rune', ok ? G.seq[G.set] : (G.seq[G.set] + 1) % G.n); wait(350); } }
    else if (G.phase === 1) { const D = G.dial; while (!contactOf(G) && q++ < 99) { gameInput(G, 'turn', D.dir); wait(40); } if (ok) gameInput(G, 'turn', -D.dir); else for (q = 0; q < G.tol + 4; q++) gameInput(G, 'turn', D.dir); wait(200); }
    else { const j = G.order ? bindOf(G) : G.el.findIndex((e) => !e.set), el = G.el[j], c = G.k === 'heavy' ? el.c[el.st] : el.c; gameInput(G, 'down', j); while (G.hold && (!ok || Math.abs(G.h - c) > G.w * 0.5) && q++ < 4000) wait(5); if (G.hold) gameInput(G, 'up'); wait(300); }
  }
  return { open: G.done === 1, miss: G.miss, slip: G.slip, ms: Math.round(G.t) };
}
