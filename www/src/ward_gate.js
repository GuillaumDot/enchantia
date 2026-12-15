// www/src/ward_gate.js — Portes closes la nuit (pur, 0 DOM/Three/aléa) : au couvre-feu (21 h -> aube) et pendant une alerte, la herse
// des villes closes et du fort reste baissée. Les gens du bourg passent (le guetteur lève la herse pour eux) ; le héros, ses recrues,
// les brigands et les bêtes restent dehors, sauf si le guet ouvre. On appelle le guet à la porte : le guetteur de faction répond s'il
// est éveillé, demande qui va là, refuse l'homme recherché ou haï, prend un péage de nuit, se laisse acheter. Les poternes n'ont pas
// de guetteur : barrées de l'intérieur. Transitoire : s.wd.open[porte] = pas de simulation jusqu'auquel la herse reste levée.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { GATES, gateAt } from './interiors.js';
import { wd, wardOf, WARD, onWatch, dozing, placeById } from './ward.js';
import { soc, standing } from './repute.js';
import { gateLock, pickLock, bumpLocked } from './locks.js';

const FL = MATH_CAPS.FLAGS, N = {}, G = {}, H = {}, OPEN = 60; // H : le héros, à part (keeperOf réécrit N) // la herse levée pour le héros : 6 s
export const TOLL = Object.freeze({ city: 3, town: 2, fort: 2, bribe: 12, hated: 20 });

const curfew = (s) => s.minute >= WARD.curfew * 60 || s.minute < WARD.dawn * 60;
// La herse de ce lieu est-elle baissée en ce moment (couvre-feu, alerte) ?
export function nightClosed(s, id) {
  const w = wardOf(s, id); if (!w.bar) return false;
  return curfew(s) || (s.wd && s.wd.bar[id] > s.tick) || false;
}

// La herse g reste-t-elle baissée devant l'être j ? (doors.stepDoors : la herse ne se lève que pour qui peut passer)
export function gateShut(s, g, j) {
  if (!nightClosed(s, g.town) || (s.wd && s.wd.open[g.id] > s.tick) || (s.lk && s.lk.g[g.id] > s.tick)) return false; // poterne crochetée (locks.js)
  const n = getNpc(s, j, N), e = s.ext[j];
  if (j === s.playerIdx || (e && (e.follow || e.tamed))) return true;
  if (n.bitFlags & (FL.HOSTILE | FL.BEAST)) return true;
  return !!(s.wd && s.wd.bar[g.town] > s.tick && e && e.town !== g.town); // alerte : seuls ceux du bourg rentrent
}

// Pour s.blocked (ward_wall.js) : la case (x, y) est-elle une herse baissée pour self ?
export function barredAt(s, x, y, self) {
  const g = gateAt(x, y); if (!g) return false;
  return gateShut(s, g, self);
}

// Herse close à portée du héros (dedans ou dehors, à 2 cases) : la porte, ou null.
export function shutGateNear(s, x, y) {
  for (const g of GATES) {
    if (Math.abs(g.x - x) > 4 || Math.abs(g.y - y) > 4) continue;
    if (!g.cells.some((c) => Math.max(Math.abs(c[0] - x), Math.abs(c[1] - y)) <= 2)) continue;
    if (gateShut(s, g, s.playerIdx)) return g;
  }
  return null;
}

// Guetteur qui tient cette porte (de faction, à 5 cases) : index, ou -1. dozes : il dort à son poste.
export function keeperOf(s, g) {
  let best = -1, bd = 26;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== g.town || e.qt === undefined) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.HOSTILE) continue;
    const d = (n.gridX - g.x) ** 2 + (n.gridY - g.y) ** 2; if (d >= bd) continue;
    if (!onWatch(s, i, n) && !(s.wd && s.wd.bar[g.town] > s.tick)) continue;
    bd = d; best = i;
  }
  return best;
}

const inside = (g, x, y) => { const t = placeById(g.town); return Math.hypot(x - t.x, y - t.y) < Math.hypot(g.x - t.x, g.y - t.y); };
function open(s, g, by) { wd(s).open[g.id] = s.tick + OPEN; s.events.push({ t: 'ward', k: 'open', p: g.town, g: g.id, idx: by, tick: s.tick }); }

// Menu « Appeler le guet » : { text, menu } selon qui répond et ce qu'on sait du héros.
export function gateMenu(s, g) {
  const k = keeperOf(s, g), p = getNpc(s, s.playerIdx, H), t = placeById(g.town);
  const pick = gateLock(s, g) && !inside(g, p.gridX, p.gridY) ? [{ k: 'g_pick', label: bumpLocked.has(s, s.playerIdx) ? 'Crocheter la serrure de la poterne' : 'Crocheter (il faut un crochet)', off: !bumpLocked.has(s, s.playerIdx) }] : []; // locks.js
  if (k < 0) return { text: g.cells.length <= 2 ? 'La poterne est barrée de l\'intérieur. Personne ne veille ici.' : 'Personne ne répond derrière la herse.', menu: [...pick, { k: 'g_bang', label: 'Cogner plus fort' }, { k: 'g_leave', label: 'Attendre l\'aube' }] };
  if (dozing(s, k) || getNpc(s, k, G).bitFlags & FL.ASLEEP) return { text: 'On entend ronfler derrière la herse.', menu: [...pick, { k: 'g_bang', label: 'Cogner plus fort' }, { k: 'g_leave', label: 'Laisser dormir' }] };
  if (inside(g, p.gridX, p.gridY)) return { text: '« Tu sors à cette heure ? Fais vite, je ne relève pas la herse deux fois. »', menu: [{ k: 'g_out', label: 'Sortir' }, { k: 'g_leave', label: 'Rester' }] };
  const L = soc(s).law[g.town], wanted = !!(L && (L[0] >= 2 || L[3] >= s.day)), st = standing(s, g.town), w = wardOf(s, g.town);
  const toll = st === 'liked' || st === 'honored' ? 0 : st === 'hated' ? TOLL.hated : TOLL[w.kind] || 2;
  const head = `« Qui va là ? ${t ? t.name : 'La ville'} dort, les portes sont closes jusqu'à l'aube. »`;
  if (wanted) return { text: head + ' « Toi ? On te cherche ici. Passe au large, ou je sonne. »', menu: [{ k: 'g_bribe', label: `Glisser ${TOLL.bribe * 3} c sous la herse`, off: p.copper < TOLL.bribe * 3 }, { k: 'g_leave', label: 'Partir' }] };
  const menu = [{ k: 'g_pay', label: toll ? `Payer le passage de nuit (${toll} c)` : 'Se faire reconnaître', off: p.copper < toll }];
  if (toll) menu.push({ k: 'g_bribe', label: `Insister (${TOLL.bribe} c)`, off: p.copper < TOLL.bribe });
  menu.push({ k: 'g_leave', label: 'Attendre l\'aube' });
  return { text: head, menu, toll };
}

// Choix du héros à la porte -> { ok, text }.
export function gateChoose(s, g, k) {
  const m = gateMenu(s, g), kp = keeperOf(s, g), p = getNpc(s, s.playerIdx, H);
  if (k === 'g_leave') return { ok: false, text: 'Tu t\'éloignes de la herse.' };
  if (k === 'g_pick') { // poterne crochetée : elle reste entrouverte jusqu'à l'aube, sans un bruit de treuil
    if (m.menu.every((o) => o.k !== 'g_pick')) return { ok: false, text: 'Rien à crocheter ici.' };
    const r = pickLock(s, s.playerIdx, 'gate', g.id); if (r.picked) wd(s).open[g.id] = s.tick + OPEN * 2;
    return r;
  }
  if (k === 'g_bang') {
    if (kp >= 0) { const W = wd(s); delete W.doze[kp]; const n = getNpc(s, kp, G); setNpc(s, kp, { bitFlags: n.bitFlags & ~FL.ASLEEP }); s.events.push({ t: 'ward', k: 'woken', idx: kp, p: g.town, tick: s.tick }); return { ok: false, text: '« Hein ? Qui… Qui va là ? » Le guetteur s\'est réveillé en sursaut.' }; }
    return { ok: false, text: 'Tes coups résonnent dans la nuit. Rien.' };
  }
  if (kp < 0) return { ok: false, text: 'Personne pour t\'ouvrir.' };
  if (k === 'g_out') { open(s, g, kp); return { ok: true, text: 'La herse grince et se lève à peine.' }; }
  const cost = k === 'g_pay' ? m.toll | 0 : k === 'g_bribe' ? (m.menu.some((o) => o.k === 'g_pay') ? TOLL.bribe : TOLL.bribe * 3) : -1;
  if (cost < 0 || m.menu.every((o) => o.k !== k)) return { ok: false, text: 'Le guetteur ne bouge pas.' };
  if (p.copper < cost) return { ok: false, text: 'Tu n\'as pas de quoi payer.' };
  if (cost) { setNpc(s, s.playerIdx, { copper: p.copper - cost }); const n = getNpc(s, kp, G); setNpc(s, kp, { copper: n.copper + cost }); }
  open(s, g, kp);
  return { ok: true, text: k === 'g_bribe' ? '« J\'ai rien vu. » La herse se lève juste assez.' : cost ? `Le guetteur empoche ${cost} cuivres et lève la herse.` : '« Ah, c\'est toi. Entre. »' };
}
