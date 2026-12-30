// www/src/lessons.js — Apprendre un geste à la fois, au moment où il sert (pur, headless). Rien n'arrête le jeu : une ligne gravée, qui s'en va
// dès que le geste est fait, ou qu'on la passe. Seulement pour une vie rêvée (lessons.start) ; une partie d'avant garde son seul indice (hints.js).
//   lessons.start(s)       au réveil : les souvenirs à dire (dream_mem.js), les gestes à apprendre ;
//   lessons(s, v)          quelques fois par seconde -> la ligne à montrer, '' sinon. v, ce que voit le joueur : { t (s depuis le réveil),
//                          steps (cases faites), turn (caméra tournée, rad), ctx (mot du bouton d'action), acted (gestes faits), talk, free (rien d'ouvert) } ;
//   lessons.pass(s)        « Passer » : ce geste ne sera plus dit ; lessons.stop(s) « Tout passer » : plus aucun (Réglages > Conseils du début).
// s.settings.les = gestes appris (un bit par rang de LESSONS ; MEM : souvenirs dits), sauvegardé ; ce qui passe à l'écran est transitoire (s.wt).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js'; import { transientOf } from './climate.js';
import { dreamMem } from './dream_mem.js';

const FL = MATH_CAPS.FLAGS, P = {}, N = {}, MEM = 1 << 28;
export const LESSON = Object.freeze({ calm: 2.5, show: 14, gap: 5, seen: 3, mem: 7, talk: 4, foe: 11, dry: 110, hungry: 130, cold: 130, tired: 170, again: 45 }); // s avant la première ligne ; s où une ligne reste si rien n'est fait ; s entre deux ; s au moins à l'écran ; s d'un souvenir ; cases ; besoins (0 à 255) ; s avant de redire un geste pas fait
const low = (p) => p.hp < p.maxHp * 0.4;
// need : le moment où il sert ; done : il l'a fait ; hot : passe devant les souvenirs. (s, v, p) ; v.o : ce qu'il en était quand la ligne est apparue. Rang sauvegardé : ajouter en fin.
export const LESSONS = Object.freeze([
  { k: 'walk', hot: 1, need: () => true, done: (s, v) => v.steps >= 3, say: 'Pose le pouce en bas à gauche et glisse : tu marches.' },
  { k: 'look', need: (s, v) => v.steps >= 5, done: (s, v) => v.turn > 0.5, say: 'Glisse à droite de l\'écran : tu regardes autour de toi.' },
  { k: 'act', need: (s, v) => !!v.ctx && v.steps >= 3, done: (s, v) => v.acted > v.o.acted, say: (s, v) => `Le bouton de droite dit ce que tu peux faire ici : « ${v.ctx} ».` },
  { k: 'talk', need: (s, v, p) => v.steps >= 3 && folkNear(s, p) >= 0, done: (s, v) => v.talk, say: 'Touche quelqu\'un pour aller lui parler. Certains savent où dormir, d\'autres où ne pas aller.' },
  { k: 'hide', hot: 1, need: (s, v, p) => !(p.posture % 3) && foeNear(s, p) >= 0, done: (s, v, p) => p.posture % 3 > 0, say: 'Danger tout près. Le bouton de posture te baisse : on t\'entend moins, on te voit moins.' },
  { k: 'fight', hot: 1, need: (s) => !!s.combat, done: (s, v) => !!s.combat && s.combat.round > v.o.round, say: (s) => (s.settings.souffle ? 'Le temps se retient : lis leurs corps, touche ta réponse, tout part ensemble.' : 'Chacun son tour. Touche un geste, puis Finir.') + ' Fuir et céder valent mieux que mourir.' },
  { k: 'drink', need: (s, v, p) => p.thirst >= LESSON.dry, done: (s, v, p) => p.thirst < v.o.thirst - 20, say: 'Tu as soif. Approche-toi d\'un puits ou d\'une rivière.' },
  { k: 'eat', need: (s, v, p) => p.hunger >= LESSON.hungry, done: (s, v, p) => p.hunger < v.o.hunger - 20, say: 'Tu as faim et rien à toi. Cueille, demande, travaille ou vole.' },
  { k: 'cold', need: (s, v, p) => p.cold >= LESSON.cold, done: (s, v, p) => p.cold < v.o.cold - 20, say: 'Le froid te prend. Un feu, un toit, des vêtements secs.' },
  { k: 'hurt', need: (s, v, p) => low(p) && !s.combat && v.t > 60, done: (s, v, p) => !low(p), say: 'Tu es mal en point. Dors, mange, panse-toi : ça ne passera pas tout seul.' },
  { k: 'sleep', need: (s, v, p) => p.fatigue >= LESSON.tired || (v.t > 90 && (s.minute >= 1230 || s.minute < 240)), done: (s, v, p) => !!(p.bitFlags & FL.ASLEEP) || p.fatigue < v.o.fatigue - 40, say: 'Il faudra dormir. Couche-toi à l\'abri avec le bouton de posture : l\'autre bouton dira « Dormir ».' }
]);
const KNOWN = [['act', 'acted'], ['talk', 'talk']].map(([k, seen]) => [LESSONS.findIndex((l) => l.k === k), seen]); // faits d'eux-mêmes, sans qu'une ligne le demande : sus

const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
function near(s, p, R, ok) { let b = -1, bd = R + 1; for (let i = 0; i < s.npcCount; i++) { if (i === s.playerIdx) continue; const n = getNpc(s, i, N), d = cheb(n, p); if (d < bd && (n.bitFlags & (FL.ALIVE | FL.ASLEEP | FL.COMBAT)) === FL.ALIVE && ok(n, s.ext[i] || {})) { bd = d; b = i; } } return b; }
const folkNear = (s, p) => near(s, p, LESSON.talk, (n) => n.bitFlags & FL.CIVIL && !(n.bitFlags & FL.BEAST) && (n.ageLife & 7) >= 3);
const foeNear = (s, p) => near(s, p, LESSON.foe, (n, e) => !e.tamed && !(e.calm > s.tick) && n.faction === 2);

const T = (s) => { const w = transientOf(s); return w.les || (w.les = { q: [], cur: -1, mem: '', line: '', at: 0, next: LESSON.calm, o: null, wait: {} }); };
export function lessons(s, v) {
  if (s.settings.les === undefined || s.playerIdx < 0) return '';
  const off = s.settings.hints === false, L = T(s), p = getNpc(s, s.playerIdx, P), age = v.t - L.at; v.o = L.o; L.t = v.t; for (const k of KNOWN) if (v[k[1]]) s.settings.les |= 1 << k[0]; if (off) L.cur = -1; // conseils coupés : plus de geste, mais ses souvenirs lui reviennent
  if (L.cur >= 0) { // une ligne est là : faite, elle s'en va ; restée trop longtemps ou plus de saison, elle reviendra
    const l = LESSONS[L.cur], ok = l.done(s, v, p); if (ok) s.settings.les |= 1 << L.cur;
    if (!ok && age < LESSON.show && !(s.combat && !l.hot) && (age < LESSON.seen || l.need(s, v, p))) return L.line;
    if (!ok) L.wait[L.cur] = v.t + LESSON.again; L.cur = -1; L.next = v.t + LESSON.gap; return '';
  }
  if (L.mem) { if (age < LESSON.mem && !s.combat) return L.mem; L.mem = ''; L.next = v.t + 1.5; return ''; }
  if (!s.combat && (v.t < L.next || !v.free)) return '';
  const open = (hot) => off ? -1 : LESSONS.findIndex((l, i) => !(s.settings.les >> i & 1) && (!hot || l.hot) && !(L.wait[i] > v.t) && l.need(s, v, p));
  let i = open(true); if (i < 0 && s.combat) return '';
  if (i < 0 && L.q.length && v.steps >= 3) { L.mem = L.q.shift(); L.at = v.t; if (!L.q.length) s.settings.les |= MEM; return L.mem; } // trois pas faits : ce qui lui revient
  if (i < 0) i = open(false); if (i < 0) { L.next = v.t + 1; return ''; }
  L.o = v.o = { acted: v.acted, round: s.combat ? s.combat.round : 0, thirst: p.thirst, hunger: p.hunger, cold: p.cold, fatigue: p.fatigue };
  const l = LESSONS[i]; if (l.done(s, v, p)) { s.settings.les |= 1 << i; return ''; } // il sait déjà
  L.cur = i; L.at = v.t; return (L.line = typeof l.say === 'function' ? l.say(s, v) : l.say);
}
lessons.start = (s) => { s.settings.les = 0; s.settings.seen = 1; delete transientOf(s).les; T(s).q = dreamMem.lines(s); }; // seen : l'indice unique des parties d'avant n'a plus lieu d'être
lessons.resume = (s) => { if (s.settings.les !== undefined && !(s.settings.les & MEM)) T(s).q = dreamMem.lines(s); }; // partie quittée avant qu'il se souvienne
lessons.teaching = (s) => !!s.wt && !!s.wt.les && s.wt.les.cur >= 0; // un geste, pas un souvenir : lui seul se passe
lessons.pass = (s) => { const L = T(s); if (L.cur >= 0) s.settings.les |= 1 << L.cur; L.cur = -1; L.mem = ''; L.next = (L.t || 0) + LESSON.gap; }; // et un peu de silence avant la suivante
lessons.stop = (s) => { lessons.pass(s); s.settings.hints = false; };
