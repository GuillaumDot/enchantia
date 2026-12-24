// www/src/camp_set.js — Monter le camp (pur, 0 DOM/Three/aléa). Quand le joueur lâche l'écran longtemps (npc_wait : le héros ne
// bouge plus et personne n'a touché l'écran depuis CAMPSET.idle secondes), ou quand il revient après que le téléphone s'est verrouillé,
// ceux qui suivent le héros s'organisent comme une vraie compagnie (Final Fantasy XV) : l'un propose de s'installer, on se rapproche,
// et s'il fait nuit, froid, ou qu'il y a de quoi cuire, on fait du feu — le feu du sac ; sinon deux planches et des pierres (une roche
// à 3 cases fait le cercle du foyer : origin.js, campfire = 2 planches + 2 pierres) ; sinon celui qui a une hache part couper l'arbre
// le plus proche et le feu se monte à son retour. Puis chacun prend sa part (npc_camp.campRoles : garde, cuisine, soins, métiers).
// Au retour du verrouillage, rien n'a bougé dans le monde (rest.dozeOff) : le camp est simplement là, chacun à sa place.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { hearthLit } from './hearth.js';
import { cookMeal } from './crafting.js';
import { mates } from './squad.js';
import { askFire } from './mate_fire.js'; // le bois, le foyer, l'allumage
import { stepCamp } from './npc_camp.js';
import { lineOf } from './mate_lines.js';
import { transientOf } from './climate.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const CAMPSET = Object.freeze({ idle: 45, resume: 30, ring: 2, room: 200, again: 5, warm: 5, eve: 17 * 60 }); // s (ou min de jeu) ; s ; cases ; structures ; min ; cases ; heure
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const night = (s) => s.minute >= 19 * 60 || s.minute < 6 * 60;
const RING = [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [-2, -1], [1, 2], [-1, -2], [2, 2], [-2, 2], [2, -2], [-2, -2]];

// L'état de l'attente (le même que npc_wait.js, créé ici s'il n'existe pas encore : retour du verrouillage).
export function waitState(s) { const T = transientOf(s); return T.wait || (T.wait = { x: 0, y: 0, m: 0, fire: null, said: {}, lit: {} }); }

// Faire du feu au camp (mate_fire.askFire) : 'fire' (sorti du sac, rallumé, monté sur place), 'deadwood' (parti au bois mort), 'chop' (parti
// couper du bois) ou ''. by : celui qui a proposé le camp ; le guetteur reste à son poste, le dernier du rang y va d'abord.
export function makeFire(s, w, who, by = -1, ask = false) {
  if (hearthLit.camp(s, w, CAMPSET.warm) || askFire.busy(s) >= 0) return '';
  const L = who.slice().reverse().filter((i) => !(w.role && w.role[i] === 'guard')), r = askFire(s, by >= 0 ? [by, ...L.filter((i) => i !== by)] : L, ask);
  return !r.ok ? '' : r.k === 'built' ? 'fire' : r.k;
}

// Faut-il du feu ? La nuit, le soir, le froid, ou de quoi cuire dans un sac.
export function wantsFire(s, who) {
  if (night(s) || s.minute >= CAMPSET.eve || getNpc(s, s.playerIdx, P).cold > 60) return true;
  const need = cookMeal.need; return who.some((i) => { const v = (s.ext[i] && s.ext[i].inv) || {}; return Object.keys(need).some((m) => Object.keys(need[m]).every((k) => (v[k] | 0) >= need[m][k])); });
}

// On s'installe (une fois par halte) : why 'idle' (le joueur a lâché l'écran), 'resume' (retour du verrouillage) ou 'ask' (le héros l'a dit : by répond,
// et le feu se fait de toute façon). Rend vrai si fait.
export function campSet(s, w, who, why, by = -1) {
  const men = who.filter((i) => !(getNpc(s, i, N).bitFlags & FL.BEAST)); if (w.camp || !men.length) return false; // les bêtes seules ne campent pas
  let a = men[0]; for (const i of men) if (getNpc(s, i, N).loyalty > getNpc(s, a, P).loyalty) a = i;
  const ask = why === 'ask'; if (ask && men.includes(by)) a = by; w.camp = { why, t: s.tick, fire: ask || wantsFire(s, who) };
  s.events.push({ t: 'camp_set', idx: a, why, text: ask ? '' : lineOf(s, a, why === 'resume' ? 'resume' : 'camp'), x: w.x, y: w.y, tick: s.tick });
  if (w.camp.fire) makeFire(s, w, who, a, ask);
  return true;
}
// Chaque minute de camp (npc_wait) : le feu voulu se fait dès que le bois est là (retour du bûcheron).
campSet.tick = (s, w, who) => (w.camp && w.camp.fire && !w.fire && w.m % CAMPSET.again === 0 ? makeFire(s, w, who, -1, w.camp.why === 'ask') : '');

function freeRing(s, x, y, k, self) { // case libre autour du héros, à 1 ou 2 pas, une par compagnon
  for (let j = 0; j < RING.length; j++) { const [dx, dy] = RING[(j + k) % RING.length]; if (!(s.blocked && s.blocked(x + dx, y + dy, self))) return [x + dx, y + dy]; }
  return null;
}

// Retour après un verrouillage de away secondes (main.resumeFromSleep, partie rechargée) : le camp est déjà monté. Rend vrai si fait.
export function campResume(s, away) {
  if (s.combat || s.playerIdx < 0 || !(away >= CAMPSET.resume)) return false;
  const p = getNpc(s, s.playerIdx, P); if (!(p.bitFlags & FL.ALIVE) || p.bitFlags & FL.ASLEEP) return false;
  const who = mates(s).filter((i) => (s.ext[i].order || 'follow') !== 'ride' && cheb(getNpc(s, i, N), p) <= 24); if (!who.length) return false;
  const w = waitState(s); w.x = p.gridX; w.y = p.gridY; w.m = Math.max(w.m | 0, CAMPSET.idle + 5); w.camp = null; w.role = null;
  let k = 0; for (const i of who) { if (cheb(getNpc(s, i, N), p) <= CAMPSET.ring) continue; const c = freeRing(s, p.gridX, p.gridY, k++, i); if (c) setNpc(s, i, { gridX: c[0], gridY: c[1] }); }
  campSet(s, w, who, 'resume');
  stepCamp(s, w, who, night(s), !!hearthLit.camp(s, w, CAMPSET.warm)); // chacun à sa place tout de suite
  return true;
}
