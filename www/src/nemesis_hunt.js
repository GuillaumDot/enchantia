// www/src/nemesis_hunt.js — La Némésis qui revient (pur) : toutes les 5 minutes de jeu, l'ennemi juré de rang 2 qui te sait à portée
// (14 cases), s'il est armé (ou brigand, ou légende), vient te chercher et te crie qui il est ; les autres te lancent une pique
// s'ils te croisent (8 cases) ; l'allié juré te salue.
// Une fois par jour et par personne. Chaque nuit, l'ennemi juré qui ne t'a pas revu depuis 3 jours s'entraîne (un niveau, deux par
// rang au plus), et l'on oublie ceux qui sont morts. Événements { t: 'nemesis', idx, k: hunt|taunt|hail, side, line }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { learn } from './kin_know.js';
import { NEM, nemList, recOf, sideOfRec } from './nemesis.js';
import { lineOf } from './nemesis_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, E0 = {};
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const heir = (s, r) => (r[7] | 0) !== ((s.ext[s.playerIdx] || E0).generation | 0);

// Que dit i au héros, s'il le croise maintenant ? { k, side, line } ou null (pour les bulles comme pour les tests).
export function callOf(s, i, mode) {
  const r = recOf(s, i), side = sideOfRec(r); if (!r) return null;
  const k = mode || (side < 0 ? (r[1] >= 2 ? 'hunt' : 'taunt') : side > 0 ? 'hail' : '');
  return k ? { k, side, line: lineOf(r, side || -1, k, heir(s, r)) } : null;
}

export function stepNemesis(s, clk) {
  if (!clk || s.combat || s.playerIdx < 0 || s.minute % 5 !== 0) return 0;
  const p = getNpc(s, s.playerIdx, P), met = s._nmd || (s._nmd = {}), R = s.react || (s.react = {}); let k = 0;
  if (!(p.bitFlags & FL.ALIVE) || s.graceT > s.tick) return 0;
  for (const i of nemList(s)) {
    const r = recOf(s, i); if (!r || met[i] === s.day) continue;
    const side = sideOfRec(r); if (!side) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.ASLEEP | FL.COMBAT) || (n.ageLife & 7) < 2) continue;
    if (s.rt && s.rt[i] && s.rt[i].in) continue; // chez lui, derrière sa porte
    const g = ((s.ext[i] || E0).gear || E0).weapon, armed = (g && g !== 'fists') || n.faction >= 2 || r[1] >= 3; // un désarmé ne fait que crier sa haine
    const d = cheb(n, p), hunt = side < 0 && r[1] >= 2 && armed && (n.ageLife & 7) >= 3;
    if (d > (hunt ? NEM.huntR : NEM.nearR)) continue;
    const c = callOf(s, i, hunt ? 'hunt' : side < 0 ? 'taunt' : 'hail'); if (!c) continue;
    met[i] = s.day; learn(s, i, 1); // il te crie son nom (et son titre) : tu sais désormais qui il est
    if (hunt) { const e = s.ext[i]; e.feud = e.hunt = s.day; R[i] = { act: 'engage', tg: s.playerIdx, t: s.tick + 900 }; setNpc(s, i, { bitFlags: n.bitFlags & ~FL.FLEE }); }
    s.events.push({ t: 'nemesis', idx: i, k: c.k, side, line: c.line, tick: s.tick }); k++;
  }
  return k;
}

export function stepNemesisDay(s) {
  const L = nemList(s); let k = 0;
  for (let j = L.length - 1; j >= 0; j--) {
    const i = L[j], r = recOf(s, i), n = getNpc(s, i, N);
    if (!r || !(n.bitFlags & FL.ALIVE)) { if (s.ext[i]) delete s.ext[i].nm; L.splice(j, 1); continue; } // les morts ne gardent pas rancune
    if (sideOfRec(r) < 0 && s.day - (r[5] | 0) >= NEM.train && (r[8] | 0) < r[1] * 2 && n.level < NEM.levelCap) {
      setNpc(s, i, { level: n.level + 1 }); r[8] = (r[8] | 0) + 1; k++; // il s'entraîne en pensant à toi
    }
  }
  if (s._nmd) s._nmd = {};
  return k;
}
