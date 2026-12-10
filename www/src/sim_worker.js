// www/src/sim_worker.js — Worker module (postMessage + Transferable, zéro mémoire partagée).
// SingleWriterBoundary : ce Worker ne modifie jamais NpcHotState du thread principal ;
// il calcule des Lod1DeltaPacket [idx, dx, dy, dHunger, dThirst, dFatigue] appliqués par main.js.
import { MATH_CAPS } from './data_world.js';
import { createPrng, hash2D, NPC_STRIDE_64 } from './state.js';

const FL = MATH_CAPS.FLAGS;
const DELTA_STRIDE = 6;

export function genMacroWorld(seed, size = 64) {
  const zones = new Uint8Array(size * size), c = size / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot(x - c, y - c) / c, n = (hash2D(x >> 2, y >> 2, seed) & 255) / 255;
    zones[y * size + x] = Math.min(5, 1 + Math.floor((d * 0.85 + n * 0.25) * 5));
  }
  return { size, zones };
}

// anchors (Int16Array [x, y] par PNJ, -32768 = aucun, npc_routine anchors) : hors-champ, chacun rentre au foyer / à la tanière
// et y reste au lieu d'errer au hasard (plus de villageois perdus dans les bois ni à travers les murs).
export function stepOffscreenLod1(npcBuf, count, seed, tick, px = 0, py = 0, anchors = null) {
  const dv = new DataView(npcBuf), rng = createPrng((seed ^ Math.imul(tick, 0x9E3779B1)) >>> 0);
  const near = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M, out = new Int16Array(count * DELTA_STRIDE);
  let n = 0;
  for (let i = 0; i < count; i++) {
    const b = i * NPC_STRIDE_64, f = dv.getUint32(b + 32, true);
    if (!(f & FL.ALIVE) || f & (FL.PLAYER | FL.COMBAT | FL.PRISON)) continue;
    const x = dv.getInt16(b + 4, true), y = dv.getInt16(b + 6, true);
    if (Math.abs(x - px) <= near && Math.abs(y - py) <= near) continue;
    const r = rng(), o = n * DELTA_STRIDE;
    out[o] = i;
    const ax = anchors ? anchors[i * 2] : -32768, ay = anchors ? anchors[i * 2 + 1] : 0;
    if (ax !== -32768) { const far = Math.max(Math.abs(ax - x), Math.abs(ay - y)) > 1; out[o + 1] = far ? Math.sign(ax - x) : 0; out[o + 2] = far ? Math.sign(ay - y) : 0; }
    else { out[o + 1] = r < 0.25 ? -1 : r < 0.5 ? 1 : 0; out[o + 2] = r > 0.75 ? -1 : r > 0.5 && r <= 0.75 ? 1 : 0; }
    out[o + 3] = 1; out[o + 4] = 1; out[o + 5] = (f & FL.ASLEEP) ? -2 : 1;
    n++;
  }
  return { deltas: out, n };
}

const isWorker = typeof self !== 'undefined' && typeof window === 'undefined' && typeof self.postMessage === 'function';
if (isWorker) {
  self.onmessage = (e) => {
    const m = e.data || {};
    try {
      if (m.cmd === 'genMacroWorld') {
        const r = genMacroWorld(m.seed >>> 0, m.size || 64);
        self.postMessage({ cmd: m.cmd, size: r.size, zones: r.zones.buffer }, [r.zones.buffer]);
      } else if (m.cmd === 'stepOffscreenLod1') {
        const r = stepOffscreenLod1(m.npcBuf, m.count, m.seed, m.tick, m.px, m.py, m.anchors ? new Int16Array(m.anchors) : null);
        self.postMessage({ cmd: m.cmd, n: r.n, deltas: r.deltas.buffer, npcBuf: m.npcBuf }, [r.deltas.buffer, m.npcBuf]);
      }
    } catch (err) {
      self.postMessage({ cmd: 'error', message: String(err && err.message || err) });
    }
  };
}
