// www/src/camp.js — Feu de camp = point de sauvegarde (pur, headless) : ramasser / poser le feu, se réchauffer, dormir (le temps passe).
// Se réchauffer et dormir sauvegardent la partie et retiennent ce feu (s.settings.camp) comme lieu de réveil. Aucun aléa hors s.rng.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { getCell, setCell } from './grid.js';
import { placeModule } from './building.js';
import { stepClockAndWeather, stepAmbientLife } from './life.js';
import { saveLocalTlv } from './save.js';

const FL = MATH_CAPS.FLAGS, N = {}, OCC = 1 << 20, INT = 1 << 21;
export const CAMP_OPTS = ['rest', 'sleep', 'take'];
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const hhmm = (m) => `${String((m / 60) | 0).padStart(2, '0')}h${String(m % 60).padStart(2, '0')}`;

// Minutes de sommeil : la nuit (18h-6h) jusqu'à 6h, le jour une sieste de 8 h.
export function sleepMinutes(minute) {
  const night = minute >= 18 * 60 || minute < 6 * 60;
  return night ? Math.max(60, (6 * 60 - minute + 1440) % 1440) : 480;
}

// Options du feu (hors cuisine, ajoutée par interact_env.fireMenu). Ramasser : seulement un feu à soi (ou sans maître).
export function campMenu(s, idx, it) {
  const st = it && it.sidx ? s.structures[it.sidx - 1] : null, mine = st && (st.owner === idx || st.owner === -1 || st.owner == null);
  const out = [{ k: 'sleep', label: sleepMinutes(s.minute) === 480 ? 'Dormir 8 h' : 'Dormir jusqu\'à l\'aube' }, { k: 'rest', label: 'Se réchauffer et sauvegarder' }];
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

// Dort `mins` minutes : l'horloge avance (événement 'day' par aube franchie), besoins du monde, puis repos complet.
export function sleepAt(s, idx, st, mins = sleepMinutes(s.minute)) {
  const bad = danger(s, idx);
  if (bad) return { ok: false, text: bad };
  let left = mins;
  while (left > 0) {
    const k = Math.min(60, left); left -= k;
    if (stepClockAndWeather(s, k)) s.events.push({ t: 'day', day: s.day, tick: s.tick });
    stepAmbientLife(s, k);
  }
  s.sub = 0;
  const n = getNpc(s, idx, N), heal = Math.ceil(n.maxHp * Math.min(0.6, mins / 800));
  setNpc(s, idx, { fatigue: 0, cold: 0, hp: Math.min(n.maxHp, n.hp + heal) });
  s.events.push({ t: 'sleep', idx, mins, tick: s.tick });
  save(s, st);
  return { ok: true, text: `Tu te réveilles à ${hhmm(s.minute)}, reposé. Partie sauvegardée.`, clip: 'wake', sleep: mins };
}

function restAt(s, idx, st) {
  if (s.combat) return { ok: false, text: 'Pas le moment !' };
  const n = getNpc(s, idx, N);
  setNpc(s, idx, { fatigue: Math.max(0, n.fatigue - 80), cold: 0, hp: Math.min(n.maxHp, n.hp + Math.ceil(n.maxHp * 0.1)) });
  save(s, st);
  return { ok: true, text: (n.fatigue > 20 ? 'Tu te réchauffes au feu.' : 'La chaleur du feu te fait du bien.') + ' Partie sauvegardée.', clip: 'sit_ground' };
}

// Ramasse le feu : il retourne dans le sac, la case redevient libre (édition de grille sauvegardée).
export function takeCampfire(s, idx, st) {
  if (!st || st.kind !== 'campfire' || st.broken || st.taken) return { ok: false, text: 'Plus rien ici.' };
  if (s.combat) return { ok: false, text: 'Pas le moment !' };
  if (!(st.owner === idx || st.owner === -1 || st.owner == null)) return { ok: false, text: 'Ce feu n\'est pas à toi.' };
  st.taken = true; st.broken = true; // jamais retiré de s.structures (sidx stocké dans la grille)
  const v = getCell(s.grid, st.x, st.y);
  if ((v >>> 24) && s.structures[(v >>> 24) - 1] === st) setCell(s.grid, st.x, st.y, (v & 0x00ffffff & ~INT) >>> 0);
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

// Pose n'importe quel module de construction du sac (mur, toit, porte, meuble…) sur la case devant soi, sinon une case voisine libre.
placeCampfire.any = (s, idx, key, dir) => {
  if (key === 'campfire') return placeCampfire(s, idx, dir);
  if (s.combat) return { ok: false, text: 'Pas le moment !' };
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
  if (opt === 'sleep') return sleepAt(s, idx, st);
  return restAt(s, idx, st);
}
