// www/src/camp.js — Feu de camp = point de sauvegarde (pur, headless) : ramasser / poser le feu, se réchauffer, dormir (le temps passe).
// Se réchauffer et dormir sauvegardent la partie et retiennent ce feu (s.settings.camp) comme lieu de réveil. Aucun aléa hors s.rng.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { getCell, setCell } from './grid.js';
import { placeModule } from './building.js';
import { sleepFor, warmUp } from './rest.js';
import { saveLocalTlv } from './save.js';
import { traceStart } from './way_hero.js'; import { feedHearth, relight } from './hearth.js'; import { extinguishFire } from './elem_phys.js';

const FL = MATH_CAPS.FLAGS, N = {}, OCC = 1 << 20, INT = 1 << 21;
export const CAMP_OPTS = ['rest', 'sleep', 'take', 'fire_feed', 'fire_light'];
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const hhmm = (m) => `${String((m / 60) | 0).padStart(2, '0')}h${String(m % 60).padStart(2, '0')}`;

// Minutes de sommeil : la nuit (18h-6h) jusqu'à 6h, le jour une sieste de 8 h.
export function sleepMinutes(minute) {
  const night = minute >= 18 * 60 || minute < 6 * 60;
  return night ? Math.max(60, (6 * 60 - minute + 1440) % 1440) : 480;
}

// Options du feu (hors cuisine, ajoutée par interact_env.fireMenu). Ramasser : seulement un feu à soi (ou sans maître).
export function campMenu(s, idx, it) {
  const st = it && it.sidx ? s.structures[it.sidx - 1] : null, mine = st && (st.owner === idx || st.owner === -1 || st.owner == null), dead = !!(st && st.out);
  const sl = { k: 'sleep', label: (sleepMinutes(s.minute) === 480 ? 'Dormir 8 h' : 'Dormir jusqu\'à l\'aube') + (dead ? ' (sans feu)' : '') };
  const out = dead ? [{ k: 'fire_light', label: 'Rallumer le feu' }, sl] : [sl, { k: 'rest', label: 'Se réchauffer une heure' }, { k: 'fire_feed', label: 'Remettre du bois' }]; // feu mort : on le rallume d'abord (hearth.js)
  if (mine) out.push({ k: 'take', label: 'Ramasser le feu' });
  return out;
}

function danger(s, idx) { // combat, menace en alerte ou ennemi en vue à 6 cases
  if (s.combat) return 'Pas le moment !';
  for (const k in s.th || {}) if (s.th[k] && s.th[k].st >= 2) return 'Impossible de dormir : on te traque.';
  const p = getNpc(s, idx, N), px = p.gridX, py = p.gridY;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === idx) continue;
    const n = getNpc(s, i, N);
    const e = s.ext[i], wild = (n.bitFlags & FL.BEAST) && (n.beastVar & 3) !== 3 && !(e && (e.tamed || e.follow));
    if (!(n.bitFlags & FL.ALIVE) || !((n.bitFlags & FL.HOSTILE) || wild)) continue;
    if (Math.max(Math.abs(n.gridX - px), Math.abs(n.gridY - py)) <= 6) return 'Impossible de dormir : un ennemi rôde.';
  }
  return '';
}

function save(s, st) { // retient le feu comme point de réveil, puis écrit l'emplacement A/B
  if (st) s.settings.camp = { x: st.x, y: st.y, day: s.day };
  s.events.push({ t: 'camp_save', tick: s.tick });
  saveLocalTlv(s).catch(() => s.events.push({ t: 'save_fail', tick: s.tick }));
}

// Dort `mins` minutes (au feu, au lit, ou là où l'on est si st est nul) : l'horloge avance, la loi du corps s'applique à tous (rest.js).
// On se réveille reposé mais affamé ; le froid, la soif ou la faim peuvent écourter la nuit. soft : le confort d'un vrai lit (rest.sleepFor).
export function sleepAt(s, idx, st, mins = sleepMinutes(s.minute), soft = 0) {
  if (sleepAt.slow.of(s, idx)) return sleepAt.slow(s, idx);
  const bad = danger(s, idx);
  if (bad) return { ok: false, text: bad };
  const r = sleepFor(s, mins, soft);
  if (r.state !== 'dead') save(s, st);
  return { ok: true, text: sleepFor.text(r, hhmm(s.minute)) + (r.state === 'dead' ? '' : ' Partie sauvegardée.'), clip: 'wake', sleep: r.mins, state: r.state };
}
// Île ouverte aux amis : un invité dort comme les habitants, le temps ne saute pas pour lui ; il s'allonge là et le sommeil répare d'heure en heure (body.js). Un pas : debout.
sleepAt.slow = (s, idx) => { const n = getNpc(s, idx, N); setNpc(s, idx, { bitFlags: n.bitFlags | FL.ASLEEP, posture: 2 }); return { ok: true, text: 'Tu t\'endors. Un pas, et tu te lèves.' }; };
sleepAt.slow.of = (s, idx) => !!(s.net || (s.ext[idx] && s.ext[idx].peer));

function restAt(s, idx, st) {
  if (s.combat) return { ok: false, text: 'Pas le moment !' };
  const cold = getNpc(s, idx, N).cold, r = warmUp(s, idx); // une heure passe : le feu chasse le froid, pas la fatigue d'une journée (rest.js)
  if (r.woke !== 'dead') save(s, st);
  return { ok: true, text: (cold > 20 ? 'Une heure près du feu : le froid s\'en va.' : 'Une heure près du feu. Ça repose un peu.') + ' Partie sauvegardée.', clip: 'sit_ground' };
}

// Ramasse le feu : il retourne dans le sac, la case redevient libre (édition de grille sauvegardée).
export function takeCampfire(s, idx, st) {
  if (!st || st.kind !== 'campfire' || st.broken || st.taken) return { ok: false, text: 'Plus rien ici.' };
  if (s.combat) return { ok: false, text: 'Pas le moment !' };
  if (!(st.owner === idx || st.owner === -1 || st.owner == null)) return { ok: false, text: 'Ce feu n\'est pas à toi.' };
  st.taken = true; st.broken = true; extinguishFire(s, st.x, st.y, 1e3); // jamais retiré de s.structures (sidx stocké dans la grille) ; son feu du moteur s'éteint avec lui
  const v = getCell(s.grid, st.x, st.y);
  if (getCell.sidx(v) && s.structures[getCell.sidx(v) - 1] === st) setCell(s.grid, st.x, st.y, (v & 0x00ffffff & ~INT) >>> 0);
  const e = ext(s, idx); e.inv.campfire = (e.inv.campfire | 0) + 1;
  s.events.push({ t: 'camp_take', x: st.x, y: st.y, tick: s.tick });
  return { ok: true, text: 'Feu éteint et rangé dans le sac.', clip: 'loot_chest', resync: true };
}

function freeAt(s, x, y) {
  const v = getCell(s.grid, x, y), surf = v & 15;
  if ((v & (OCC | INT)) || surf === 4 || surf === 3 || (v >>> 24) || ((v >> 10) & 3) >= 2) return false;
  if (s.blocked && s.blocked(x, y)) return false;
  for (let i = 0; i < s.npcCount; i++) { const n = getNpc(s, i, N); if (n.gridX === x && n.gridY === y && (n.bitFlags & FL.ALIVE)) return false; }
  return true;
}

// Pose le feu du sac sur une case libre voisine (devant d'abord si `dir` [dx, dy] est donné).
export function placeCampfire(s, idx, dir) {
  if (s.combat) return { ok: false, text: 'Pas le moment !' };
  if ((ext(s, idx).inv.campfire | 0) < 1) return { ok: false, text: 'Aucun feu de camp dans le sac.' };
  const p = getNpc(s, idx, N), ring = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  if (dir && (dir[0] || dir[1])) ring.unshift([Math.sign(dir[0]), Math.sign(dir[1])]);
  for (const [dx, dy] of ring) {
    const x = p.gridX + dx, y = p.gridY + dy;
    if (!freeAt(s, x, y)) continue;
    const r = placeModule(s, idx, 'campfire', x, y);
    if (r.ok) return { ok: true, text: 'Feu de camp posé. Repose-toi pour sauvegarder.', x, y, sidx: r.sidx };
  }
  return { ok: false, text: 'Pas de place libre pour le feu ici.' };
}

// Des pavés taillés d'avance (vieux « Route pavée » du sac) : rendus en pierres, la route se trace en marchant (way_hero.js).
function pavers(s, idx) {
  const e = ext(s, idx), n = e.inv.road | 0; if (n < 1) return { ok: false, text: 'Plus rien à poser.' };
  if (!traceStart(s, 'road')) return { ok: false, text: 'Pas ici.' }; delete e.inv.road; e.inv.stone = (e.inv.stone | 0) + n * 2; return { ok: true, text: 'Marche : la route te suit. Tes pavés serviront de pierres.' };
}
// Pose n'importe quel module de construction du sac (mur, toit, porte, meuble…) sur la case devant soi, sinon une case voisine libre.
placeCampfire.any = (s, idx, key, dir) => {
  if (key === 'campfire') return placeCampfire(s, idx, dir);
  if (s.combat) return { ok: false, text: 'Pas le moment !' };
  if (key === 'road') return pavers(s, idx);
  const p = getNpc(s, idx, N), ring = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  if (dir && (dir[0] || dir[1])) ring.unshift([Math.sign(dir[0]), Math.sign(dir[1])]);
  for (const [dx, dy] of ring) {
    const x = p.gridX + dx, y = p.gridY + dy;
    if (key !== 'roof' && !freeAt(s, x, y)) continue;
    const r = placeModule(s, idx, key, x, y);
    if (r.ok) return { ok: true, text: 'Posé.', x, y, sidx: r.sidx };
    if (r.reason === 'town') return { ok: false, text: 'En ville, on ne bâtit que sur son bien : il te faut un acte de propriété.' };
    if (r.reason === 'missing' || r.reason === 'cap') return { ok: false, text: r.reason === 'cap' ? 'Trop de constructions.' : 'Plus rien à poser.' };
  }
  return { ok: false, text: 'Pas de place libre ici.' };
};

// Exécute une option du feu ; { ok, text, clip?, sleep?, resync? }.
export function campAct(s, idx, it, opt) {
  const st = it && it.sidx ? s.structures[it.sidx - 1] : null;
  if (!st || st.kind !== 'campfire' || st.broken || st.taken) return { ok: false, text: 'Plus rien ici.' };
  if (opt === 'take') return takeCampfire(s, idx, st);
  if (opt === 'fire_feed') return feedHearth(s, idx, st);
  if (opt === 'fire_light') return relight(s, idx, st);
  if (opt === 'sleep') return sleepAt(s, idx, st);
  if (st.out) return { ok: false, text: 'Le feu est mort : rallume-le pour te réchauffer.' };
  return restAt(s, idx, st);
}
