// www/src/town_life.js — Habitants des bourgs (pur, 0 DOM/Three) : un foyer par maison (porte côté rue = ancre « maison »
// des routines PNJ), artisans devant leur atelier, fermiers à la ferme, un garde à chaque porte de la ville ; caravaniers au
// carrefour, aubergiste, bûcherons, pèlerins et bandits dans les lieux de regroupement (settle_sites.js). Appelé à la création.
import { MATH_CAPS } from './data_world.js';
import { dispatchIntent, setNpc, hash2D } from './state.js';
import { generateUniqueNpcProfile } from './progression.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';

const FL = MATH_CAPS.FLAGS;
// Métier (indice CLASSES -> rôle npc_look) : 0 guerrier = garde, 2 mage = érudit, 3 prêtre, 4 forgeron, 5 fermier, 6 chasseur, 7 voleur = marchand/mendiant
const JOB = { smithy: 4, temple: 3, barracks: 0, prison: 0, tavern: 7, tavern_port: 7, black_market: 7, mill: 5, herbalist: 3, stable: 6, bathhouse: 7, cemetery: 3 };
const TRADES = [5, 4, 7, 5, 2, 6, 7, 5];
const CAP = { city: 12, village: 5, hamlet: 3 }; // dosé : chaque humain riggé coûte ~15 draw calls

function settle(s, x, y, disc, taken, host = 0, zone = 1) {
  const k = x * 4096 + y; if (taken.has(k)) return -1; taken.add(k);
  const h = hash2D(x, y, s.seed) >>> 0;
  const idx = dispatchIntent(s, { type: 'spawn', npc: { gridX: x, gridY: y, faction: host ? 2 : 1, bitFlags: host ? FL.HOSTILE : FL.CIVIL, zone, copper: 8 + (h % 45) } });
  if (!(idx >= 0)) return -1;
  generateUniqueNpcProfile(s, idx);
  setNpc(s, idx, { primaryDisc: disc }); if (s.ext[idx]) s.ext[idx].cls = disc;
  if (disc === 0 && !host) setNpc(s, idx, { level: 6 + (h % 6) }); // gardes aguerris
  if (host) setNpc(s, idx, { level: 4 + (h % 4) }); // bandits (le chef reçoit son niveau dans populateTowns)
  return idx;
}

export function populateTowns(s) {
  const taken = new Set(); let n = 0;
  for (const t of SETTLEMENTS) {
    if (t.camp) for (let i = 0; i < 3; i++) if (settle(s, t.camp[0] + (i - 1) * 2, t.camp[1] + (i & 1 ? 2 : -2), [7, 7, 0][i], taken) >= 0) n++; // caravaniers au carrefour
    if (!CAP[t.kind]) continue;
    const homes = [...t.lots.filter((l) => l.loc), ...t.lots.filter((l) => !l.loc)].slice(0, CAP[t.kind]);
    homes.forEach((l, i) => { if (settle(s, l.door[0], l.door[1], JOB[l.loc] ?? TRADES[(hash2D(l.x, l.y, s.seed) >>> 0) % TRADES.length], taken) >= 0) n++; });
    if (t.market) for (let i = 0; i < 2; i++) if (settle(s, Math.round(t.x) + (i ? -2 : 2), Math.round(t.y) + 1, 7, taken) >= 0) n++; // marchands sur la place
    for (const f of t.farms) if (f.house && settle(s, Math.round(f.hay[0]), Math.round(f.hay[1]), 5, taken) >= 0) n++;
    for (const w of t.walls) if (w.k === 'gate') { // garde posté juste à l'intérieur de la porte
      const ix = Math.round(t.x + (w.x - t.x) * 0.86), iy = Math.round(t.y + (w.y - t.y) * 0.86);
      if (settle(s, ix, iy, 0, taken) >= 0) n++;
    }
  }
  for (const t of SITES) for (const a of t.anchors) { // aubergiste, bûcherons, pèlerins, bandits : chacun à son poste
    const i = settle(s, a.x, a.y, a.disc, taken, a.host, t.zone);
    if (i >= 0) { n++; if (a.lvl) setNpc(s, i, { level: a.lvl }); }
  }
  return n;
}
