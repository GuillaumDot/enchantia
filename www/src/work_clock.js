// www/src/work_clock.js — L'heure lisible et l'ouvrage du héros d'un coup d'œil (pur, 0 DOM/Three/aléa). clockOf : l'heure à la
// française (« 9 h 05 »), le jour, le ciel (lune quand il fait nuit et clair). workLine : une ligne courte sous l'heure tant que le héros
// sert un patron (boss.js) : quand y aller, s'il est attendu ou en retard, jusqu'à quand il travaille, le repas, la journée finie.
// workMark : la marque de l'ouvrage sur la boussole quand il faut y aller (map_data.compassMarks.more). stepWorkBell (boss_tick, à la
// minute) : les annonces de l'embauche (« C'est l'heure »), du retard qui vient, de la reprise et de la fin de journée, une fois chacune
// (s.wt.jbl, transitoire). Le rappel 45 min avant reste dans boss_day.
import { heroJob, shiftOf, hhmm, workSpot, JOB } from './boss.js';
import { atWork, bossName } from './boss_day.js';
import { daylight } from './light.js';

const bearingTo = (px, py, x, y) => Math.atan2(x - px, -(y - py)); // comme map_data : 0 = nord, +π/2 = est
const pad = (n) => String(n).padStart(2, '0');
const dur = (d) => (d < 60 ? `${d} min` : `${(d / 60) | 0} h${d % 60 ? ' ' + pad(d % 60) : ''}`);
const news = (s, t) => { const q = s.qnews || (s.qnews = []); if (q.length < 6) q.push(t); };
const errand = (s, h) => (s.quests || []).find((q) => q.jb && q.giver === h.be && q.day === h.d && !q.done) || null;

// Heure, jour et ciel : { t: '9 h 05', d: 'J3', g } ; g = le temps qu'il fait, la lune par nuit claire.
export function clockOf(s, sky = '') {
  const m = s.minute | 0, g = (!sky || sky === '☀') && daylight(s) < 0.5 ? '☾' : sky;
  return { t: `${(m / 60) | 0} h ${pad(m % 60)}`, d: 'J' + (s.day | 0), g };
}

// Où en est la journée chez le patron : { k, t } ou null sans patron.
// k : next (plus tard), soon (dans moins d'1 h 30), call (attendu), late (en retard), work (à l'ouvrage), errand (course du patron),
// meal (repas), done (journée finie). Les trois premiers demandent d'y aller : la boussole montre l'ouvrage.
export function workLine(s) {
  const h = heroJob(s); if (!h || s.playerIdx < 0) return null;
  const sh = shiftOf(s, h.b), m = s.minute | 0, who = bossName(s, h.b), ph = h.d === s.day ? h.ph : 0, came = h.d === s.day && (h.in >= 0 || h.pr > 0);
  if (ph === 2 || m >= sh.z) return came && m >= sh.z && m < sh.z + 120 ? { k: 'done', t: 'Journée finie' } : { k: 'next', t: `Ouvrage demain à ${hhmm(sh.a)}` }; // pris le soir : demain
  if (ph === 0 && m < sh.a) { const d = sh.a - m; return d > 90 ? { k: 'next', t: `Ouvrage à ${hhmm(sh.a)}` } : { k: 'soon', t: `Ouvrage dans ${dur(d)}` }; }
  if (m >= sh.l0 && m < sh.l1) return { k: 'meal', t: `Repas, reprise à ${hhmm(sh.l1)}` };
  const end = `fin à ${hhmm(sh.z)}`;
  if (atWork(s, h)) return { k: 'work', t: (s.wt && s.wt.jw ? 'Au travail, ' : 'À l\'ouvrage, ') + end };
  if (errand(s, h)) return { k: 'errand', t: 'En course, ' + end };
  if (!came && m > sh.a + JOB.late) return { k: 'late', t: `En retard chez ${who}` };
  return { k: 'call', t: `${who} t'attend` };
}
workLine.go = /^(soon|call|late)$/;

// Marque de la boussole (crochet map_data.compassMarks.more) : l'ouvrage, quand il faut y aller.
export function workMark(s, px, py, marks) {
  const L = workLine(s); if (!L || !workLine.go.test(L.k)) return;
  const W = workSpot(s, heroJob(s).b), d = Math.hypot(W.x - px, W.y - py); if (d < 3) return;
  marks.push({ b: bearingTo(px, py, W.x, W.y), d, name: 'Ouvrage', icon: '⚒', job: true });
}

// Annonces de la journée, une fois chacune (bits de s.wt.jbl.f) ; seulement à l'heure dite (un sommeil qui saute l'heure se tait).
export function stepWorkBell(s) {
  const h = heroJob(s); if (!h || s.playerIdx < 0 || h.d !== s.day) return;
  const w = s.wt || (s.wt = {}), B = w.jbl && w.jbl.d === s.day ? w.jbl : (w.jbl = { d: s.day, f: 0 });
  const sh = shiftOf(s, h.b), m = s.minute | 0, who = bossName(s, h.b);
  const once = (bit, t) => { if (!(B.f & bit)) { B.f |= bit; news(s, t); } };
  if (h.ph === 2) { if (m >= sh.z && m < sh.z + 60 && (h.in >= 0 || h.pr > 0)) once(8, `Journée finie chez ${who}. Demain, ${hhmm(sh.a)}.`); return; }
  if (h.ph !== 1 || atWork(s, h) || errand(s, h)) return;
  if (h.in < 0 && m >= sh.a && m < sh.a + 10) once(1, `C'est l'heure : ${who} t'attend à l'ouvrage.`);
  else if (h.in < 0 && m >= sh.a + JOB.late - 10 && m <= sh.a + JOB.late) once(2, `Presse-toi : ${who} compte les retards.`);
  else if (h.in >= 0 && sh.l1 < sh.z && m >= sh.l1 && m < sh.l1 + 10) once(4, `On reprend chez ${who}.`);
}
