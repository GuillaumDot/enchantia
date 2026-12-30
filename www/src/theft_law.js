// www/src/theft_law.js — Le vol pris en flagrant délit, de plus en plus lourd (pur, 0 DOM/Three/aléa). Un vol vu et rapporté (repute.known)
// est d'abord un délit ; répété, un délit grave ; puis un crime (tête mise à prix) ; puis la peine de mort. Même échelle pour le héros
// (s.soc.fl = [vols pris, jour du dernier]) et pour les voleurs des repaires pris par le guet (ext.fl) : amende, amende lourde, geôle,
// la corde. Un pas d'échelle s'efface après THEFT.fade jours sans être repris ; le sang versé, lui, reste au dossier (justice.js).
// Le condamné passe sa dernière nuit en geôle (il peut encore creuser ou briser le mur) ; à l'aube, la corde : mort, succession.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { ROOMS, roomSpots, roomAt } from './interiors.js';
import { soc, known, placeById } from './repute.js';
import { townPay } from './economy.js';

const FL = MATH_CAPS.FLAGS, N = {};
// fade : jours pour oublier un pas ; jail : jours de geôle par pas (délit, délit grave, crime) ; fine : amende d'un voleur PNJ par pas.
export const THEFT = Object.freeze({ fade: 30, jail: [2, 4, 6], fine: [20, 60, 150], npcJail: 6 });
export const LADDER = Object.freeze(['theft', 'theft_grave', 'theft_crime', 'theft_death']); // actes de repute.DEEDS, gravité 2, 2, 3, 4
export const LADDER_FR = Object.freeze(['délit', 'délit grave', 'crime', 'peine de mort']);

// Pas d'échelle du héros (0 = jamais pris, 1 délit … 4 peine de mort).
export const theftStep = (s) => Math.min(4, ((soc(s).fl || [0])[0]) | 0);

// Crochet repute.known.grade : un vol rapporté par un témoin (w === 1) monte d'un pas. Retourne l'acte à inscrire.
export function gradeTheft(s, kind, tn, w = 1, sg = null) {
  if (kind !== 'theft' || w !== 1 || (sg && sg.length > 12 && !sg[12])) return kind; // signalement sans visage (fil témoins) : pas de flagrant délit
  const S = soc(s), f = S.fl || (S.fl = [0, s.day]); f[0] = Math.min(4, (f[0] | 0) + 1); f[1] = s.day;
  s.events.push({ t: 'sentence', idx: s.playerIdx, step: f[0], town: tn, tick: s.tick });
  return LADDER[f[0] - 1];
}

// Jours de geôle pour une gravité, selon le pas d'échelle (un vol grave pèse plus lourd qu'un simple vol).
export function jailDays(s, lvl, base) {
  if (lvl !== 2) return base[lvl] ?? 1;
  return theftStep(s) >= 2 ? THEFT.jail[1] : base[2];
}

// Geôle la plus proche du lieu tn (prison, à défaut caserne).
export function cellNear(tn) {
  const t = placeById(tn) || { x: 0, y: 0 }; let best = null, bd = 1e9;
  for (const r of ROOMS) { if (!r.in || (r.type !== 'prison' && r.type !== 'barracks')) continue; const d = Math.hypot(r.x - t.x, r.y - t.y) + (r.type === 'prison' ? 0 : 60); if (d < bd) { bd = d; best = r; } }
  return best;
}

// La corde, à l'aube : le condamné meurt (événement 'death', why 'gallows' : écran de succession pour le héros, fantôme possible).
export function hang(s, i, tn) {
  const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) return false;
  setNpc(s, i, { hp: 0, bitFlags: (n.bitFlags & ~(FL.ALIVE | FL.ASLEEP | FL.PRISON | FL.COMBAT)) | FL.DEAD, stateTimer: 0 });
  if (s.ext[i]) s.ext[i].gib = 1; // pendu devant tous : le guet n'a pas à découvrir son corps (ward_watch.js), même la partie rechargée
  s.events.push({ t: 'death', idx: i, cause: 'law', why: 'gallows', town: tn, tick: s.tick });
  s.events.push({ t: 'hanged', idx: i, town: tn, tick: s.tick });
  return true;
}
hang.square = null; // law_rope.js : f(s, i, bourg, crime, victime) -> vrai si on le pendra demain sur la place, au lieu d'ici et maintenant
// Sortie de geôle du héros condamné (justice.leave, peine « purgée ») : la corde au lieu de la liberté.
hang.hero = (s, j) => { hang(s, s.playerIdx, j.tn); return { text: 'À l\'aube, on te mène sur la place. La foule se tait. La corde.', close: true, hanged: true }; };

// Un voleur des repaires pris par le guet de tn : même échelle que le héros. Retourne le pas (1..4).
export function npcCaught(s, i, tn) {
  const e = s.ext[i] || (s.ext[i] = {}), n = getNpc(s, i, N), k = e.fl = Math.min(4, (e.fl | 0) + 1);
  s.events.push({ t: 'sentence', idx: i, step: k, town: tn, tick: s.tick });
  if (k >= 4) { if (!(npcCaught.trial && npcCaught.trial(s, i, tn, k)) && !(hang.square && hang.square(s, i, tn, 'theft'))) hang(s, i, tn); return k; } // jugé devant le bourg (trial.js), sinon la corde tout de suite
  if (k === 3 && npcCaught.trial && npcCaught.trial(s, i, tn, k)) return k; // jugé devant le bourg : la peine se dira là, bourse intacte (trial.weigh la regarde)
  const fine = Math.min(n.copper | 0, THEFT.fine[k - 1]); if (fine) { setNpc(s, i, { copper: (n.copper | 0) - fine }); townPay(s, tn, fine); } // l'amende va à la caisse du bourg
  if (k === 3) { // le crime : la geôle, pour de vrai
    const r = cellNear(tn), at = r && roomSpots.jail(r, i, !!e.peer);
    if (at) { setNpc(s, i, { gridX: at[0], gridY: at[1], bitFlags: (getNpc(s, i, N).bitFlags | FL.PRISON) & ~(FL.ASLEEP | FL.COMBAT) }); e.jl = s.day + THEFT.npcJail; e.go = 1; if (s.rt) delete s.rt[i]; }
  }
  return k;
}

// Chaque aube : un pas d'échelle s'oublie après THEFT.fade jours sans récidive ; les voleurs qui ont fait leur temps sortent.
export function stepTheftLawDay(s) {
  const f = soc(s).fl; if (f && f[0] > 0 && s.day - f[1] >= THEFT.fade) { f[0]--; f[1] = s.day; }
  let out = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.jl === undefined || e.jl > s.day) continue;
    const n = getNpc(s, i, N), r = roomAt(n.gridX, n.gridY) || cellNear(e.town ?? -1); delete e.jl; delete e.go;
    if (n.bitFlags & FL.ALIVE) setNpc(s, i, { bitFlags: n.bitFlags & ~FL.PRISON, ...(r && r.out ? { gridX: r.out[0], gridY: r.out[1] } : {}) });
    out++;
  }
  return out;
}

// Ce que l'échelle dit au héros (page Renommée, bandeau) : « Pris deux fois : la prochaine sera un crime. »
export function ladderLine(s) {
  const k = theftStep(s); if (!k) return '';
  return k >= 4 ? 'Pris à voler encore et encore : la corde t\'attend.' : `Vol pris en flagrant délit : ${LADDER_FR[k - 1]}. La prochaine fois, ${LADDER_FR[k]}.`;
}
// Branche l'échelle sur repute.known (une fois, idempotent).
export function installTheftLaw() { known.grade = gradeTheft; return true; }
