// www/src/ashes.js — Le Roi des Cendres (pur, 0 DOM/Three/aléa). La Crainte n'est pas qu'un chiffre : dans un bourg qui redoute le héros,
// les gens rentrent et ferment leurs volets à son approche ; passé un seuil, des foyers entiers plient bagage chaque aube et quittent
// l'île. La Terreur de l'île (moyenne des Craintes pondérée par la taille des bourgs, plus le sang versé) a trois paliers : on murmure
// son nom ; les navires ne viennent plus (les étals ne sont plus réapprovisionnés) ; il est le Roi des Cendres, et les hameaux lui paient
// la dîme pour être épargnés. À la fin, il règne sur une île fantôme. Palier sauvegardé : s.soc.ash ; sacre : s.soc.king (jour).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { soc, reputeOf, PLACES, placeById } from './repute.js';

const FL = MATH_CAPS.FLAGS, N = {}, W = { city: 4, town: 3, village: 2 };
export const ASH = Object.freeze({ hush: 25, flight: 50, crown: 75, kills: 10, shut: 50, leave: 60, see: 6, blood: 2 });
export const ASH_FR = Object.freeze(['', 'On murmure ton nom', 'Les navires fuient l\'île', 'Roi des Cendres']);

// Terreur de l'île, 0..100.
export function terror(s) {
  let sum = 0, w = 0;
  for (const t of PLACES) { const k = W[t.kind] || 1; sum += reputeOf(s, t.id).c * k; w += k; }
  return Math.min(100, Math.round(sum / Math.max(1, w) + Math.min(25, (soc(s).k | 0) * ASH.blood)));
}
// Palier courant (0..3) ; les navires ne viennent plus à partir de 2.
export const ashStage = (s) => (s.soc ? s.soc.ash | 0 : 0);
export const embargo = (s) => ashStage(s) >= 2;

const guard = (n, e) => (((e && e.cls) ?? n.primaryDisc) & 7) === 0;
const bound = (s, i, e) => i === s.playerIdx || e.follow || e.tamed || e.spouse === s.playerIdx || e.fiance === s.playerIdx || e.kin === s.playerIdx || e.sib === s.playerIdx || (e.parents && e.parents.includes(s.playerIdx));

// Une fois par seconde : dans un bourg qui le craint, les habitants éveillés proches du héros courent s'enfermer (volets clos).
// folk = [idx…] civils éveillés dehors à moins de ASH.see cases. Retourne le nombre de ceux qui rentrent.
export function stepDread(s, folk) {
  const R = s.react || (s.react = {}); let k = 0;
  for (const i of folk) {
    const e = s.ext[i]; if (!e || e.town === undefined || R[i] || bound(s, i, e)) continue;
    const n = getNpc(s, i, N); if (guard(n, e) || n.bitFlags & FL.EMPLOYEE) continue;
    const r = reputeOf(s, e.town); if (r.c < ASH.shut || r.c <= r.e || (e.op | 0) >= 30) continue;
    R[i] = { act: 'shelter', t: s.tick + 300 }; k++;
    if ((s._dread | 0) <= s.tick) { s._dread = s.tick + 80; s.events.push({ t: 'alarm', idx: i, by: s.playerIdx, kind: 'dread', tick: s.tick }); }
  }
  return k;
}

function depart(s, i) { // il quitte l'île : plus de corps, plus de maison occupée
  const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) return 0;
  setNpc(s, i, { bitFlags: n.bitFlags & ~(FL.ALIVE | FL.ASLEEP | FL.FLEE | FL.EMPLOYEE), gridX: 0, gridY: 0, hp: 0 });
  (s.ext[i] || {}).gone = s.day; if (s.rt) delete s.rt[i]; if (s.react) delete s.react[i];
  return 1;
}

// Chaque aube : paliers de terreur, exode des bourgs terrorisés (foyers entiers, gardes en dernier), dîme au Roi des Cendres.
// Retourne { terror, stage, gone }.
export function stepAshesDay(s) {
  const S = soc(s), T = terror(s), st = S.king ? 3 : T >= ASH.crown && (S.k | 0) >= ASH.kills ? 3 : T >= ASH.flight ? 2 : T >= ASH.hush ? 1 : 0;
  if (st > (S.ash | 0)) { s.events.push({ t: 'ash', stage: st, tick: s.tick }); if (st === 3) { S.king = s.day; s.events.push({ t: 'milestone', key: 'Roi des Cendres', tick: s.tick }); } }
  S.ash = st;
  let gone = 0;
  for (const t of PLACES) {
    const r = reputeOf(s, t.id); if (r.c < (st >= 2 ? ASH.leave - 15 : ASH.leave) || r.c <= r.e) continue;
    let quota = r.c >= 90 ? 3 : r.c >= 75 ? 2 : 1, left = 0, out = 0, fam = ''; // foyers qui plient bagage ce matin
    for (let i = 0; i < s.npcCount; i++) {
      const e = s.ext[i]; if (!e || e.town !== t.id) continue;
      const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.BEAST || n.faction !== 1) continue;
      if (quota <= 0 || bound(s, i, e) || e.parents || (guard(n, e) && r.c < 90) || (e.spouse != null && e.spouse < i)) { left++; continue; }
      out += depart(s, i); if (e.spouse != null) out += depart(s, e.spouse); for (const c of e.children || []) out += depart(s, c); // le foyer part ensemble
      fam = fam || e.fam || ''; quota--;
    }
    if (!out) continue;
    gone += out; S.gone = (S.gone | 0) + out; S.rep[t.id][1] = Math.max(0, r.c - 2); // les plus effrayés sont partis : la peur retombe si on ne l'entretient pas
    s.events.push({ t: 'exodus', town: t.id, n: out, fam, ghost: left - out <= 0, tick: s.tick });
    (s.eventLog || (s.eventLog = [])).push({ t: 'crisis', crisis: left - out <= 0 ? 'ville_fantôme' : 'exode', loc: t.key, day: s.day, tick: s.tick });
  }
  if (S.king && s.day % 30 === 0 && s.playerIdx >= 0) { // la dîme des cendres : les hameaux paient pour être épargnés
    let tithe = 0; for (const nd of s.nodes || []) tithe += Math.floor(nd.pop / 10);
    if (tithe) { setNpc(s, s.playerIdx, { copper: getNpc(s, s.playerIdx, N).copper + tithe * 3 }); s.events.push({ t: 'tithe', n: tithe * 3, tick: s.tick }); }
  }
  return { terror: T, stage: st, gone };
}

// Ce que l'île pense du héros, en une phrase (page Renommée).
export function ashLine(s) {
  const T = terror(s), S = soc(s);
  if (S.king) return `Roi des Cendres depuis le jour ${S.king}. ${S.gone | 0} âmes ont fui l'île.`;
  return T >= ASH.flight ? 'Les navires ne viennent plus. Les routes se vident devant toi.' : T >= ASH.hush ? 'On murmure ton nom à voix basse dans les tavernes.' : (S.gone | 0) ? `${S.gone} âmes ont quitté l'île par ta faute.` : '';
}
ashLine.place = (id) => (placeById(id) || {}).name || '';
