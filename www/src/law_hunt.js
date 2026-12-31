// www/src/law_hunt.js — L'habitant recherché, et l'homme qui se rend à la garde (pur, 0 DOM/Three/aléa). Qui tue loin des gardes n'est plus en cellule
// par magie : le bourg sait, la garde cherche. Le garde qui le croise l'arrête ; le lendemain matin on vient le prendre chez lui ; le mauvais
// cœur n'attend pas, il file la nuit chez les hors-la-loi (l'invité d'une île ouverte, ext.peer, décide pour lui). Arrêté, il se rend ou se bat, selon son cran. Une reddition n'efface rien : le brigand, le
// fuyard, celui qui a versé le sang sans raison et qui baisse les armes devant un garde (ou devant le héros, un garde tout près) est pris vivant,
// jugé devant le bourg, et s'il doit mourir, c'est sur la place. Le condamné repris n'a pas de second procès : la corde (law_rope.js).
// État : ext.wtd = [crime (rang de trial_end.CRIMES), bourg, gravité (5 : déjà condamné à la corde), jour, victime] ; s._wt, s._cap transitoires.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { TOWNS_LAW } from './laws.js';
import { npcSentence, isWatch, watchNear, deathCrime } from './law_npc.js';
import { takeAlive } from './trial_src.js';
import { CRIMES, stepLed } from './trial_end.js';
import { escape } from './trial_rope.js';
import { bookMoot, mtOf } from './moot.js';
import { gallows, seatOf, GALLOWS } from './law_rope.js';
import { jailDay } from './law_pay.js';
import { tollOf } from './blood_toll.js';
import { inParty } from './relations.js';
import { soulOf, SOUL } from './soul.js';
import { mettleOf, METTLE } from './mettle.js';

const FL = MATH_CAPS.FLAGS, N = {}, G = {}, P = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M;
// see : cases d'où un garde le reconnaît ; cuff : portée du bras ; near : garde assez près d'une reddition ; edge : autour du bourg ; road : un garde en route ramène
// son prisonnier ; dawn : heure où l'on frappe chez lui ; night : heure où il file ; chase : ticks de poursuite sous les yeux du héros ; forget : jours
export const HUNT = Object.freeze({ see: 8, cuff: 2, near: 14, edge: 16, road: 90, dawn: 600, night: 1380, chase: 600, forget: 40 });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const outlaw = (n) => !!(n.bitFlags & FL.HOSTILE) || n.faction >= 2;
const say = (s, i, to, text) => s.events.push({ t: 'job_say', idx: i, to, text, tick: s.tick });
const near = (s, n) => s.playerIdx >= 0 && cheb(getNpc(s, s.playerIdx, P), n) <= NEAR;
const pickOf = (A, i, s) => A[(hash2D(i, s.day, s.seed ^ 0x51c) >>> 0) % A.length];
const HALT = ['Toi. Tu sais pourquoi je suis là.', 'Ne bouge plus. C\'est fini.', 'On te cherche partout. Tends les mains.'], GIVE = ['D\'accord. D\'accord… Je viens.', 'Je savais que vous viendriez.', 'Ne me faites pas de mal.'],
  FIGHT = ['Vous ne m\'aurez pas !', 'Pas la corde. Jamais !'], TAKE = ['Celui-là, je l\'emmène.', 'Pris vivant. Le bourg jugera.', 'Debout. Tu t\'expliqueras devant tout le monde.'];
const list = (s) => s._wt || (s._wt = new Set(Array.from({ length: s.npcCount }, (_, i) => i).filter((i) => s.ext[i] && s.ext[i].wtd)));

// i est recherché au bourg tn pour le crime key (gravité lvl). Rend la gravité.
export function want(s, i, key, tn, victim = -1, lvl = 3) {
  const e = s.ext[i] || (s.ext[i] = {}), w = e.wtd; if (w && w[2] >= lvl) return w[2];
  e.wtd = [Math.max(0, CRIMES.indexOf(key)), tn, lvl, s.day, ...(victim >= 0 ? [victim] : [])]; list(s).add(i); s.events.push({ t: 'law_wanted', idx: i, of: victim, law: key, town: tn, tick: s.tick }); return lvl;
}

// Le garde g tient i : la cellule, puis le juge ou la corde. Rend vrai si quelqu'un en répond.
export function arrest(s, i, g, tn, key = '', victim = -1) {
  const e = s.ext[i], n = getNpc(s, i, N), w = e && e.wtd, at = [n.gridX, n.gridY], out = outlaw(n), t = seatOf(s, tn); if (!e || t < 0 || !(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.PRISON) return false;
  const c = w ? CRIMES[w[0]] : key || 'raid', v = w && w[4] >= 0 ? w[4] : victim; let ok = false; if (s.react) delete s.react[i];
  if (w && w[2] >= GALLOWS.doomed) { if (out) civil(s, i, t); ok = !!gallows(s, i, t, c, { victim: v }); }
  else if (out) { ok = takeAlive(s, i, t); if (!ok) { civil(s, i, t); ok = !!gallows(s, i, t, 'raid', { victim: v }); } }
  else ok = npcSentence(s, i, c, t, g, 0, v) > 0;
  delete e.wtd; list(s).delete(i); if (!ok) return false; stepLed.walk(s, i, at, t);
  s.events.push({ t: 'captured', idx: i, by: g, town: t, law: c, rope: w && w[2] >= GALLOWS.doomed ? 1 : 0, tick: s.tick }); return true;
}
function civil(s, i, tn) { const e = s.ext[i]; setNpc(s, i, { faction: 1, bitFlags: (getNpc(s, i, N).bitFlags & ~(FL.HOSTILE | FL.COMBAT | FL.FLEE)) | FL.CIVIL }); for (const k of ['grp', 'lead', 'site', 'den', 'bj']) delete e[k]; if (e.town === undefined) e.town = tn; }

// Le garde va à lui. Loin du héros, l'affaire est faite ; sous ses yeux, on le hèle, il se rend, ou il se bat (npc_react.fight ; sa grâce demandée, captureTap le prend).
function close(s, i, g) {
  const n = getNpc(s, i, N), q = getNpc(s, g, G), w = s.ext[i].wtd, R = s.react || (s.react = {});
  if (!near(s, n)) return arrest(s, i, g, w[1]) ? 1 : 0;
  if (cheb(n, q) > HUNT.cuff) { if (!R[g]) { R[g] = { act: 'engage', tg: i, hunt: 1, t: s.tick + HUNT.chase }; say(s, g, i, pickOf(HALT, i, s)); } return 0; }
  const M = mettleOf(s, i), bold = M.grit >= METTLE.fear && n.hp > n.maxHp * 0.5 && n.level + 1 >= q.level; if (bold) { if (!w.said) { w.said = 1; say(s, i, g, pickOf(FIGHT, i, s)); } return 0; }
  delete R[g]; s.events.push({ t: 'yield', idx: i, to: g, no: 0, tick: s.tick }); say(s, i, g, pickOf(GIVE, i, s)); return arrest(s, i, g, w[1]) ? 1 : 0;
}

// Écoute : quelqu'un baisse les armes. Y a-t-il un garde pour l'emmener, et de quoi ? On le prendra dès que la mêlée est finie.
export function captureTap(s, ev) {
  let k = 0;
  for (const e of ev) {
    if (e.t !== 'yield' || e.no || !(e.idx >= 0) || !(e.to >= 0) || e.idx === s.playerIdx || inParty(s, e.idx)) continue;
    const n = getNpc(s, e.idx, N), q = getNpc(s, e.to, G); if (n.bitFlags & FL.BEAST || q.bitFlags & FL.BEAST || outlaw(q) || (n.ageLife & 7) < 3) continue;
    const T = TOWNS_LAW.find((t) => Math.max(Math.abs(t.x - n.gridX), Math.abs(t.y - n.gridY)) <= t.r + HUNT.edge), held = isWatch(s, e.to), g = held ? e.to : T ? watchNear(s, e.idx, -1, HUNT.near) : -1; if (g < 0) continue;
    const x = s.ext[e.idx] || {}, home = (s.ext[g] || {}).town, far = home !== undefined && TOWNS_LAW.find((t) => t.id === home && Math.hypot(t.x - n.gridX, t.y - n.gridY) <= HUNT.road), tn = T ? T.id : held && far ? home : -1; if (tn < 0) continue;
    const L = x.wtd || outlaw(n) ? null : tollOf(s, e.idx), key = L ? (L.sev >= 2 ? 'blood' : L.sev ? 'brawl' : '') : 'raid'; if (!key) continue; // une dispute sans blessé ne regarde pas la garde
    (s._cap || (s._cap = [])).push([e.idx, g, tn, key, L ? L.worst : -1, s.tick]); k++;
  }
  return k;
}

// À chaque pas : ceux qui viennent de se rendre ; toutes les 5 : les poursuites près du héros ; chaque minute : qui la garde croise.
export function stepHunt(s, clk) {
  if (s.combat || (s.tick % 5 && !clk)) return 0; let k = 0;
  if (s._cap && s._cap.length) { const L = s._cap; s._cap = null; for (const [i, g, tn, key, v] of L) { const q = getNpc(s, g, G); if (!(s.ext[i] || {}).bd && isWatch(s, g, q) && arrest(s, i, g, tn, key, v)) { k++; if (near(s, getNpc(s, i, N))) say(s, g, i, pickOf(TAKE, i, s)); } } }
  const W = list(s); if (!W.size) return k; const hour = s.minute % 60 === 0 && clk;
  for (const i of [...W]) {
    const e = s.ext[i], w = e && e.wtd, n = getNpc(s, i, N); if (!w || !(n.bitFlags & FL.ALIVE) || s.day - w[3] > HUNT.forget) { W.delete(i); if (e) delete e.wtd; continue; } if (n.bitFlags & FL.PRISON || e.bd || inParty(s, i)) continue; // ligoté : à qui le tient de le livrer (captives.deliver)
    if (!clk) { const R = s.react; for (const key in R) if (R[key] && R[key].tg === i && R[key].act === 'engage' && isWatch(s, +key)) { k += close(s, i, +key); break; } continue; }
    const g = watchNear(s, i, -1, HUNT.see); if (g >= 0 && !outlaw(n)) { k += close(s, i, g); continue; } // le brigand, lui, se bat déjà avec la garde (npc_react.js)
    if (!hour || outlaw(n)) continue;
    if (s.minute === HUNT.night && !e.peer && soulOf(s, i) <= SOUL.bad && w[2] < GALLOWS.doomed) { const was = w.slice(); escape(s, i, { i: 0, k: 'flee', t: w[1], c: w[0], l: w[2] }); s.ext[i].wtd = was; continue; }
    if (s.minute === HUNT.dawn && s.day > w[3] && !(stepHunt.hid && stepHunt.hid(s, i))) { let b = -1; for (let j = 0; j < s.npcCount && b < 0; j++) if ((s.ext[j] || {}).town === w[1] && isWatch(s, j)) b = j; if (b >= 0 || seatOf(s, w[1]) >= 0) k += arrest(s, i, b, w[1]) ? 1 : 0; } // on vient le prendre chez lui
  }
  return k;
}
// Chaque aube : ceux qui purgent leur peine (law_pay.jailDay) ; les évadés sont recherchés.
export function stepHuntDay(s) {
  const L = s.w ? mtOf(s).L : [], run = jailDay(s, (i) => L.some((it) => it.a && it.a[0] === i));
  for (const i of run) { const e = s.ext[i], tn = e.town ?? 0; escape(s, i, { i: 0, k: 'flee', t: tn, c: CRIMES.indexOf('escape'), l: 2 }); list(s).add(i); }
  return run.length;
}
stepHunt.hid = null; // (s, i) -> true : il se terre, on ne le trouve pas chez lui (drain_hide.js)
export function installHunt(s) { s._wt = undefined; s._cap = null; deathCrime.want = want; if (!(s.taps || (s.taps = [])).includes(captureTap)) s.taps.push(captureTap); return s; }
