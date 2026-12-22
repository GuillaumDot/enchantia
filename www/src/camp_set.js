// www/src/camp_set.js — Monter le camp (pur, 0 DOM/Three/aléa). Quand le joueur lâche l'écran longtemps (npc_wait : le héros ne
// bouge plus et personne n'a touché l'écran depuis CAMPSET.idle secondes), ou quand il revient après que le téléphone s'est verrouillé,
// ceux qui suivent le héros s'organisent comme une vraie compagnie (Final Fantasy XV) : l'un propose de s'installer, on se rapproche,
// et s'il fait nuit, froid, ou qu'il y a de quoi cuire, on fait du feu — le feu du sac ; sinon deux planches et des pierres (une roche
// à 3 cases fait le cercle du foyer : origin.js, campfire = 2 planches + 2 pierres) ; sinon celui qui a une hache part couper l'arbre
// le plus proche et le feu se monte à son retour. Puis chacun prend sa part (npc_camp.campRoles : garde, cuisine, soins, métiers).
// Au retour du verrouillage, rien n'a bougé dans le monde (rest.dozeOff) : le camp est simplement là, chacun à sa place.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { placeCampfire } from './camp.js'; import { hearthLit, relight } from './hearth.js';
import { cookMeal } from './crafting.js';
import { useEnv } from './interact_env.js';
import { mates } from './squad.js';
import { sendOn, nearKind, goOf } from './mate_go.js';
import { stepCamp } from './npc_camp.js';
import { lineOf } from './mate_lines.js';
import { transientOf } from './climate.js';
import { deadwoodAt } from './deadwood.js';
import { RECIPES } from './data_gear.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const CAMPSET = Object.freeze({ idle: 45, resume: 30, ring: 2, room: 200, again: 5, warm: 5, eve: 17 * 60 }); // s (ou min de jeu) ; s ; cases ; structures ; min ; cases ; heure
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const night = (s) => s.minute >= 19 * 60 || s.minute < 6 * 60;
const say = (s, i, k) => s.events.push({ t: 'mate_say', idx: i, k, text: lineOf(s, i, k), tick: s.tick });
const RING = [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [-2, -1], [1, 2], [-1, -2], [2, 2], [-2, 2], [2, -2], [-2, -2]];

// L'état de l'attente (le même que npc_wait.js, créé ici s'il n'existe pas encore : retour du verrouillage).
export function waitState(s) { const T = transientOf(s); return T.wait || (T.wait = { x: 0, y: 0, m: 0, fire: null, said: {}, lit: {} }); }

function lay(s, w, i, quiet) { // le feu du sac posé à côté de lui ; celui qui le pose le reprendra au départ (npc_wait.packUp)
  const r = placeCampfire(s, i); if (!r.ok) return false;
  const st = s.structures[r.sidx - 1]; w.fire = { by: i, uid: st ? st.uid : 0, x: r.x, y: r.y };
  s.events.push({ t: 'wait_fire', idx: i, x: r.x, y: r.y, k: 'fire', quiet: quiet ? 1 : 0, tick: s.tick }); // quiet : il vient de parler, le geste suffit
  return true;
}

const deadNear = (s, x, y) => { for (let d = 1; d <= 9; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === d && deadwoodAt(s, x + dx, y + dy)) return [x + dx, y + dy]; return null; }; // arbre au bois mort le plus proche du camp (9 cases : on reste à portée de voix)
// Faire du feu au camp : 'fire' (sorti du sac), 'built' (monté sur place : planches et pierres, ou bois mort), 'deadwood' (parti ramasser
// le bois tombé), 'chop' (parti couper du bois, hache en main) ou ''.
export function makeFire(s, w, who, by = -1) {
  if (hearthLit.camp(s, w, CAMPSET.warm)) return '';
  const old = hearthLit.own(s, w); if (old) return who.some((i) => !(getNpc(s, i, N).bitFlags & FL.BEAST) && relight(s, i, old).ok) ? 'fire' : ''; // le nôtre est mort : on le rallume, on n'en pose pas un second
  if ((s.structures || []).length >= CAMPSET.room) return '';
  for (const i of who) if (((s.ext[i].inv || {}).campfire | 0) > 0 && lay(s, w, i, i === by)) return 'fire';
  for (const i of who) {
    const v = s.ext[i].inv || {}, n = getNpc(s, i, N), wood = (v.plank | 0) >= 2 ? 'plank' : (v.log | 0) >= 2 ? 'log' : '';
    if (!wood || n.bitFlags & FL.BEAST) continue;
    const own = (v.stone | 0) >= 2; if (!own && !nearKind(s, n.gridX, n.gridY, 'rock', 3)) continue;
    v[wood] -= 2; if (!v[wood]) delete v[wood]; if (own) { v.stone -= 2; if (!v.stone) delete v.stone; }
    v.campfire = (v.campfire | 0) + 1; s.events.push({ t: 'crafted', idx: i, out: 'campfire', cat: 'build', n: 1, tick: s.tick });
    if (lay(s, w, i, true)) { say(s, i, 'build'); return 'built'; }
  }
  const need = RECIPES.campfire.inp; // bois mort du sac (deadwood.js) : la recette de l'Atelier, sans pierres
  for (const i of who) {
    const v = s.ext[i].inv || {}; if (getNpc(s, i, N).bitFlags & FL.BEAST || !Object.keys(need).every((k) => (v[k] | 0) >= need[k])) continue;
    for (const k in need) { v[k] -= need[k]; if (!v[k]) delete v[k]; }
    v.campfire = (v.campfire | 0) + 1; s.events.push({ t: 'crafted', idx: i, out: 'campfire', cat: 'build', n: 1, tick: s.tick });
    if (lay(s, w, i, true)) { say(s, i, 'build'); return 'built'; }
  }
  const t = deadNear(s, w.x, w.y); // ramasser le bois tombé au pied d'un arbre proche du camp, à la main, avant d'en abattre un
  for (let k = who.length - 1; t && k >= 0; k--) { // le dernier du rang y va : le meilleur reste de garde
    const i = who[k]; if (goOf(s, i) || getNpc(s, i, N).bitFlags & FL.BEAST || (w.role && w.role[i] === 'guard')) continue;
    if (sendOn(s, i, 'deadwood', t[0], t[1], { line: lineOf(s, i, 'chop') })) return 'deadwood';
  }
  for (const i of who) {
    if (goOf(s, i) || useEnv.toolFor(s, i, 'chop') === null) continue;
    const n = getNpc(s, i, N), t = nearKind(s, n.gridX, n.gridY, 'tree'); if (t && sendOn(s, i, 'chop', t[0], t[1], { line: lineOf(s, i, 'chop') })) return 'chop';
  }
  return '';
}

// Faut-il du feu ? La nuit, le soir, le froid, ou de quoi cuire dans un sac.
export function wantsFire(s, who) {
  if (night(s) || s.minute >= CAMPSET.eve || getNpc(s, s.playerIdx, P).cold > 60) return true;
  const need = cookMeal.need; return who.some((i) => { const v = (s.ext[i] && s.ext[i].inv) || {}; return Object.keys(need).some((m) => Object.keys(need[m]).every((k) => (v[k] | 0) >= need[m][k])); });
}

// On s'installe (une fois par halte) : why 'idle' (le joueur a lâché l'écran) ou 'resume' (retour du verrouillage). Rend vrai si fait.
export function campSet(s, w, who, why) {
  const men = who.filter((i) => !(getNpc(s, i, N).bitFlags & FL.BEAST)); if (w.camp || !men.length) return false; // les bêtes seules ne campent pas
  let a = men[0]; for (const i of men) if (getNpc(s, i, N).loyalty > getNpc(s, a, P).loyalty) a = i;
  w.camp = { why, t: s.tick, fire: wantsFire(s, who) };
  s.events.push({ t: 'camp_set', idx: a, why, text: lineOf(s, a, why === 'resume' ? 'resume' : 'camp'), x: w.x, y: w.y, tick: s.tick });
  if (w.camp.fire) makeFire(s, w, who, a);
  return true;
}
// Chaque minute de camp (npc_wait) : le feu voulu se fait dès que le bois est là (retour du bûcheron).
campSet.tick = (s, w, who) => (w.camp && w.camp.fire && !w.fire && w.m % CAMPSET.again === 0 ? makeFire(s, w, who) : '');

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
