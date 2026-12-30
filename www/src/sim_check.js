// www/src/sim_check.js — Empreinte et invariants du monde (tests, soak), rendus par sim_core.js comme avant. Pur, ne modifie rien.
import { ostCheck } from './ost.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { roomAt } from './interiors.js';
import { realX } from './fold.js';
import { depthOf, surfX } from './under.js';
import { realmCheck } from './realm.js';
import { stepZones } from './zone_tick.js';
import { SIM } from './sim_core.js'; // lu à l'appel, jamais à l'import (cycle)

const FL = MATH_CAPS.FLAGS, N = {};
// Empreinte de l'état chaud (FNV-1a sur les 64 octets de chaque PNJ + horloge) : deux mondes de même graine doivent donner la même.
export function worldHash(s) {
  const u = new Uint8Array(s.npcBuf, 0, s.npcCount * 64); let h = 2166136261;
  for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 16777619); }
  h ^= s.day * 1440 + s.minute; h = Math.imul(h, 16777619); h ^= s.npcCount; h = Math.imul(h, 16777619);
  return h >>> 0;
}

// Invariants du monde (tests, soak) : '' si tout va bien, sinon le premier défaut trouvé. Ne modifie rien.
export function worldCheck(s) {
  if (!(s.npcCount > 0 && s.npcCount <= SIM.NPC_MAX)) return 'population ' + s.npcCount;
  if (!(s.minute >= 0 && s.minute < 1440) || !(s.day >= 1)) return `horloge J${s.day} ${s.minute}`;
  let alive = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N);
    if (!(n.bitFlags & FL.ALIVE)) continue;
    alive++;
    if (n.entityId !== i + 1) return `numéro ${n.entityId} au rang ${i}`; // l'escouade, les groupes et le rendu retrouvent un être par numéro = rang + 1
    if (n.maxHp < 1) return `PV ${n.hp}/${n.maxHp} (PNJ ${i})`;
    const ug = depthOf(n.gridX), gx = ug ? surfX(n.gridX) : realX(n.gridX), rm = !ug && gx !== n.gridX && roomAt(n.gridX, n.gridY); if (gx < -2000 || gx > 2000 || n.gridY < -2000 || n.gridY > 2000) return `position ${n.gridX},${n.gridY} (PNJ ${i})`;
    if (ug && s.blocked && s.blocked(n.gridX, n.gridY)) return `muré ${n.gridX},${n.gridY} (PNJ ${i})`;
    if (!ug && gx !== n.gridX && !(rm && rm.levels && roomAt.level(rm, roomAt.lv(rm, n.gridX)) && roomAt.lv(rm, n.gridX) !== rm.lv)) return `étage perdu ${n.gridX},${n.gridY} (PNJ ${i})`; // replié : une pièce, un niveau qui existe et qu'on ne montre pas
  }
  if (alive < 40) return 'île dépeuplée : ' + alive + ' vivants';
  if (s.events.length > 4096) return 'file d\'événements non vidée : ' + s.events.length;
  const rk = s.w && s.w.rk ? realmCheck(s) : ''; if (rk) return 'royaume : ' + rk;
  const zn = stepZones.check(s); if (zn) return 'zones : ' + zn; const os = ostCheck(s); if (os) return 'osts : ' + os;
  return '';
}
