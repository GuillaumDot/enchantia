// www/src/law_pay.js — Payer sa dette au bourg (pur, 0 DOM/Three/aléa). L'amende ne disparaît plus : une part au garde, le prix du sang aux blessés
// (ou aux proches du mort), le reste à la caisse du bourg. Bourse trop maigre : on donne ce qu'on a et l'on finit en corvée, sur les pierres de
// la route. En geôle, une journée de travail en vaut deux, et l'on peut racheter les jours qui restent. Même règle pour les habitants (jailDay) :
// le prisonnier qui a de quoi paie sa sortie, les autres travaillent, la tête chaude tente la belle (law_hunt.js la recherche).
// s.soc.wv = { bourg: [[blessé, gravité 1 légère, 2 grave, 3 mort]…] } : qui le héros a blessé là, tant que l'affaire n'est pas close (blood_toll.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { soc, placeName, placeById } from './repute.js';
import { townPay } from './economy.js';
import { kinOf } from './memo.js';
import { addOpinion } from './npc_bonds.js';
import { traitsOf } from './hero_traits.js';
import { mootAt } from './moot_spot.js';
import { jailPlayer, arrestMenu, arrestChoose, jailMenu, jailChoose, stepJustice } from './justice.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
// part du garde ; prix du sang (légère, grave, mort) ; cuivres qu'une journée de corvée rembourse, jours au plus ; heure où l'on lâche l'outil, où l'on
// n'embauche plus ; rachat d'un jour de geôle par gravité ; une évasion sur tant de nuits
export const PAY = Object.freeze({ guard: 0.1, blood: Object.freeze([0, 5, 20, 60]), wage: 15, days: 5, dusk: 1080, late: 900, bail: 12, dig: 14 });
const plural = (k) => `${k} jour${k > 1 ? 's' : ''}`, wary = /^(hot|bold|sly|proud)$/;
export const chores = (due) => Math.max(1, Math.min(PAY.days, Math.ceil(due / PAY.wage)));

// Où va l'argent c versé au bourg tn par le héros. by : le garde qui le reçoit (-1 : personne). Rend ce que le bourg garde.
export function share(s, tn, c, by = -1) {
  if (!(c > 0)) return 0; let left = c; const give = (i, q) => { q = Math.min(left, q | 0); if (q <= 0 || !(i >= 0) || !(getNpc(s, i, N).bitFlags & FL.ALIVE)) return 0; setNpc(s, i, { copper: getNpc(s, i, N).copper + q }); left -= q; return q; };
  if (by >= 0) give(by, Math.max(1, Math.round(c * PAY.guard)));
  let half = c >> 1; for (const [v, g] of (soc(s).wv || {})[tn] || []) {
    const to = g < 3 ? v : kinOf(s, v).find((j) => j !== s.playerIdx && getNpc(s, j, N).bitFlags & FL.ALIVE), q = to === undefined ? 0 : give(to, Math.min(half, PAY.blood[g])); if (!q) continue;
    half -= q; if (g < 3) addOpinion(s, to, g > 1 ? 4 : 3); s.events.push({ t: 'blood_price', idx: to, of: v, c: q, tick: s.tick });
  }
  townPay(s, tn, left); return left;
}

// La corvée : on donne sa bourse, puis on casse des pierres jusqu'au soir du dernier jour.
function toil(s, tn, fine) {
  const p = getNpc(s, s.playerIdx, P), c = Math.min(p.copper | 0, fine), days = chores(fine - c), m = mootAt(tn), t = m || placeById(tn), at = t ? stepJustice.freeNear(s, Math.round(t.x), Math.round(t.y) + 4) : [p.gridX, p.gridY];
  setNpc(s, s.playerIdx, { copper: (p.copper | 0) - c, gridX: at[0], gridY: at[1] }); share(s, tn, c);
  jailChoose.pass(s, (s.minute < PAY.late ? PAY.dusk - s.minute : 1440 - s.minute + PAY.dusk) + (days - 1) * 1440);
  setNpc(s, s.playerIdx, { fatigue: Math.max(150, getNpc(s, s.playerIdx, P).fatigue) }); jailChoose.clear(s, tn, true); s.events.push({ t: 'worked', town: tn, days, tick: s.tick });
  return { text: `${days > 1 ? plural(days) : 'Une journée'} à casser des pierres pour la route ${placeName.of(tn)}. Ta dette est payée.`, close: true };
}

const left = (s, j) => Math.max(1, j.until - s.day), plain = (j) => !j.hang && j.mt === undefined && !j.post;
export const bailOf = (s) => { const j = soc(s).jail, L = j && soc(s).law[j.tn]; return j && plain(j) ? left(s, j) * PAY.bail * Math.max(1, Math.min(3, L ? L[0] : 1)) : 0; };

// Choix en plus, pendant l'interpellation puis en geôle (crochets de justice.js).
function owe(s, a, d) {
  const c = getNpc(s, s.playerIdx, P).copper | 0; if (d.lvl < 1 || d.lvl > 2 || c >= d.fine) return [];
  const w = plural(chores(d.fine - c)); return [{ k: 'work', label: c > 0 ? `Donner tes ${c} c, et ${w} de corvée` : `Payer en corvée (${w})` }];
}
function cellMore(s, j) {
  if (!plain(j)) return []; const c = bailOf(s);
  return [{ k: 'work', label: 'Casser des pierres pour le bourg (un jour de moins)', off: j.wk === s.day || s.minute >= PAY.late }, { k: 'bail', label: `Racheter ce qui reste (${c} c)`, off: getNpc(s, s.playerIdx, P).copper < c }];
}
function cellDo(s, k, j) {
  if (!plain(j)) return null; const h = s.playerIdx, p = getNpc(s, h, P);
  if (k === 'bail') { const c = bailOf(s); if (p.copper < c) return { text: 'Le geôlier compte tes pièces, et secoue la tête.', close: true }; setNpc(s, h, { copper: p.copper - c }); share(s, j.tn, c); return { ...jailChoose.leave(s, 'free'), text: 'Le geôlier compte, deux fois. La porte s\'ouvre.' }; }
  if (k !== 'work') return null; if (j.wk === s.day || s.minute >= PAY.late) return { text: 'Trop tard pour aujourd\'hui. Demain, à l\'aube.', close: true };
  j.wk = s.day; jailChoose.pass(s, PAY.dusk - s.minute); if (soc(s).jail !== j) return { text: '', close: true }; j.until = Math.max(s.day, j.until - 1); setNpc(s, h, { fatigue: Math.min(255, getNpc(s, h, P).fatigue + 60) });
  return j.until <= s.day ? { ...jailChoose.leave(s, 'free'), text: 'Tu poses la masse. Le geôlier te rend tes affaires : tu as fini ta peine.' } : { text: `Une journée de pierres. Encore ${plural(j.until - s.day)}.`, close: true };
}

// Chaque aube : les habitants en cellule. Ni ceux qui attendent un juge ou la corde (busy), ni ceux qui sortent aujourd'hui. Rend les évadés [i…].
export function jailDay(s, busy = () => false) {
  const run = [];
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.jl === undefined || e.jl <= s.day || e.rope || i === s.playerIdx || busy(i)) continue;
    const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.PRISON)) !== (FL.ALIVE | FL.PRISON)) continue; const c = (e.jl - s.day) * PAY.bail, h = hash2D(i, s.day, s.seed ^ 0x9a1) >>> 0;
    if ((n.copper | 0) >= c * 2) { setNpc(s, i, { copper: n.copper - c }); townPay(s, e.town ?? -1, c); e.jl = s.day; s.events.push({ t: 'bailed', idx: i, c, tick: s.tick }); continue; } // il lui en reste : il préfère payer
    if (e.jl - s.day > 1 && !e.peer && wary.test(traitsOf(s, i).temper.k) && h % PAY.dig === 0) { run.push(i); continue; }
    if (s.day & 1) e.jl--; // une journée de pierres sur deux
  }
  return run;
}

export function installPay() { arrestMenu.more = owe; arrestChoose.more = (s, k, a, d) => (k === 'work' && d.lvl > 0 && d.lvl < 3 ? toil(s, a.tn, d.fine) : null); jailMenu.more = cellMore; jailChoose.more = cellDo; jailPlayer.seize = share; }
