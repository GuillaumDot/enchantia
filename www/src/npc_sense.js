// www/src/npc_sense.js — Perception unifiée de TOUS les PNJ (CORE pur, 0 Three/DOM/aléa).
// S'applique à chaque être vivant : cône de vision orienté (yaw), portée modulée par heure/lumière/météo/furtivité,
// occlusion réelle (murs, bâtiments, relief via heightAt), écoute modulée par intensité, obstacles et dérive du vent
// (elem_phys.windDrift), mémoire courte transitoire et réaction cohérente (se tourner, approcher, fuir, alerter).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { getCell } from './grid.js';
import { heightAt } from './relief.js';
import { ambient } from './light.js';
import { sensesOf, stealthOf, inCover } from './perceive.js';
import { transientOf } from './climate.js';
import { windDrift, windVec, firesOf } from './elem_phys.js';

export const NPC_SENSE = Object.freeze({
  coneCos: 0.42, periCos: -0.08, periR: 2.6, eyeH: 1.55,
  memCap: 6, memTtl: 180, soundTtl: 25, soundCap: 32,
  windGain: 0.45, insideAtten: 0.5, snowAtten: 0.78, slice: 32,
});

const FL = MATH_CAPS.FLAGS, O = {}, T = {}, FOUT = { x: 0, z: 1 };

function senseStore(s) {
  const wt = transientOf(s);
  return wt.sense || (wt.sense = { mem: new Map(), sounds: [], face: new Map(), cur: 0 });
}

// Direction du regard (vecteur unitaire { x, z }) d'un PNJ : ext.yaw si posé, sinon delta de déplacement récent.
export function facingOf(s, idx, out = FOUT) {
  const e = s.ext && s.ext[idx];
  if (e && typeof e.yaw === 'number') {
    out.x = Math.sin(e.yaw); out.z = Math.cos(e.yaw);
    return out;
  }
  const st = senseStore(s), f = st.face.get(idx);
  if (f) { out.x = f.fx; out.z = f.fz; return out; }
  out.x = 0; out.z = 1;
  return out;
}

export function setFacing(s, idx, dx, dz) {
  const d = Math.hypot(dx, dz);
  if (!(d > 0.01)) return;
  const st = senseStore(s), fx = dx / d, fz = dz / d;
  const cur = st.face.get(idx);
  if (cur) { cur.fx = fx; cur.fz = fz; } else st.face.set(idx, { fx, fz, lx: 0, ly: 0 });
}

// Ligne de vue réelle entre (x0, y0) et (x1, y1) : vérifie murs/bâtiments opaques (cover === 3 et Occ)
// et occlusion topographique par le relief (relief.heightAt).
export function hasLineOfSight(s, x0, y0, x1, y1) {
  if (!s || !s.grid) return true;
  const dx = x1 - x0, dy = y1 - y0, steps = Math.max(Math.abs(dx), Math.abs(dy));
  if (steps <= 1) return true;
  const h0 = heightAt(s.grid, x0, y0) + NPC_SENSE.eyeH;
  const h1 = heightAt(s.grid, x1, y1) + NPC_SENSE.eyeH;
  for (let k = 1; k < steps; k++) {
    const t = k / steps;
    const x = Math.round(x0 + dx * t), y = Math.round(y0 + dy * t);
    if ((x === x0 && y === y0) || (x === x1 && y === y1)) continue;
    const v = getCell(s.grid, x, y), cov = (v >> 10) & 3, occ = (v >> 20) & 1;
    if (cov === 3 && occ) return false;
    const ridge = heightAt(s.grid, x, y);
    const rayH = h0 + (h1 - h0) * t;
    if (ridge > rayH + 0.35) return false;
  }
  return true;
}

// Score de vision [0..1] de obsIdx envers tgtIdx (0 = non vu, > 0 = vu) : cône, lumière, météo, furtivité, occlusion.
export function visionScore(s, obsIdx, tgtIdx) {
  if (obsIdx === tgtIdx || obsIdx < 0 || tgtIdx < 0 || obsIdx >= s.npcCount || tgtIdx >= s.npcCount) return 0;
  const o = getNpc(s, obsIdx, O), t = getNpc(s, tgtIdx, T);
  if (!(o.bitFlags & FL.ALIVE) || (o.bitFlags & FL.ASLEEP) || !(t.bitFlags & FL.ALIVE)) return 0;
  const dx = t.gridX - o.gridX, dy = t.gridY - o.gridY, dist = Math.hypot(dx, dy);
  const sen = sensesOf(s, obsIdx);
  const amb = ambient(s), lightK = Math.max(0.35, Math.min(1.15, amb + (sen.nv || 0) * 0.7));
  const fogK = s.weather === 3 ? 0.55 : s.weather === 2 || s.weather === 4 ? 0.75 : 1;
  const range = Math.max(2, sen.eye * lightK * fogK * 1.6);
  if (dist > range) return 0;
  if (dist > 0.5) {
    const f = facingOf(s, obsIdx, FOUT);
    const dot = (f.x * dx + f.z * dy) / dist;
    if (dot < NPC_SENSE.coneCos && !(dist <= NPC_SENSE.periR && dot >= NPC_SENSE.periCos)) return 0;
  }
  if (!hasLineOfSight(s, o.gridX, o.gridY, t.gridX, t.gridY)) return 0;
  const st = stealthOf(s, tgtIdx, t, false) + (inCover(s, t.gridX, t.gridY) ? 0.8 : 0);
  const raw = (1 - dist / (range + 0.5)) * (1 / (1 + Math.max(0, st) * 0.35));
  return raw > 0.08 ? +Math.min(1, raw).toFixed(3) : 0;
}

export function canSee(s, obsIdx, tgtIdx) {
  return visionScore(s, obsIdx, tgtIdx) > 0;
}

// Émet une source sonore (pas, voix, combat, travail, feu) perçue par tous les PNJ à portée.
export function emitSound(s, x, y, power = 6, kind = 'noise', srcIdx = -1) {
  const st = senseStore(s), S = st.sounds;
  if (S.length >= NPC_SENSE.soundCap) S.shift();
  const ev = { x, y, power: Math.max(1, power), kind, src: srcIdx, t: s.tick | 0 };
  S.push(ev);
  return ev;
}

// Score d'écoute [0..1] d'un PNJ obsIdx envers une source sonore { x, y, power, kind, src } :
// portée modulée par intensité, oreille, intérieur/obstacles, neige et dérive du vent (porte plus loin sous le vent).
export function hearScore(s, obsIdx, sound) {
  if (!sound || obsIdx < 0 || obsIdx >= s.npcCount || obsIdx === sound.src) return 0;
  const o = getNpc(s, obsIdx, O);
  if (!(o.bitFlags & FL.ALIVE)) return 0;
  const dist = Math.hypot(sound.x - o.gridX, sound.y - o.gridY);
  const sen = sensesOf(s, obsIdx);
  if (dist > Math.max(1.5, (sound.power + sen.ear * 1.4) * (1 + NPC_SENSE.windGain))) return 0; // hors de portée même plein sous le vent et sans obstacle : même résultat, sans calculer vent, relief ni ligne de vue
  const drift = windDrift(s, sound.x, sound.y, o.gridX, o.gridY);
  const wSpd = windVec(s, sound.x, sound.y).speed;
  const windK = 1 + drift * Math.min(1, wSpd / 6) * NPC_SENSE.windGain;
  const vO = s.grid ? getCell(s.grid, o.gridX, o.gridY) : 0;
  const vS = s.grid ? getCell(s.grid, sound.x, sound.y) : 0;
  const wallK = (((vO >> 23) & 1) !== ((vS >> 23) & 1)) ? NPC_SENSE.insideAtten : (hasLineOfSight(s, sound.x, sound.y, o.gridX, o.gridY) ? 1 : 0.72);
  const snowK = s.weather === 4 ? NPC_SENSE.snowAtten : 1;
  const sleepK = (o.bitFlags & FL.ASLEEP) ? 0.45 : 1;
  const range = Math.max(1.5, (sound.power + sen.ear * 1.4) * windK * wallK * snowK * sleepK);
  if (dist > range) return 0;
  return +Math.max(0, Math.min(1, 1 - dist / (range + 0.5))).toFixed(3);
}

export function canHear(s, obsIdx, sound) {
  return hearScore(s, obsIdx, sound) > 0.1;
}

export function recordSense(s, idx, entry) {
  const st = senseStore(s);
  let list = st.mem.get(idx);
  if (!list) { list = []; st.mem.set(idx, list); }
  for (let i = 0; i < list.length; i++) {
    if (list[i].kind === entry.kind && list[i].src === entry.src) { list[i] = entry; return list; }
  }
  if (list.length >= NPC_SENSE.memCap) list.shift();
  list.push(entry);
  return list;
}

export function senseOf(s, idx) {
  const st = s && s.wt && s.wt.sense;
  if (!st) return [];
  const list = st.mem.get(idx);
  if (!list || !list.length) return [];
  const minT = (s.tick | 0) - NPC_SENSE.memTtl;
  return list.filter((m) => m.t >= minT);
}

// Réaction cohérente d'un PNJ selon sa mémoire sensorielle la plus saillante.
export function senseReaction(s, idx) {
  const mem = senseOf(s, idx);
  if (!mem.length) return { act: 'none', x: 0, y: 0, kind: '' };
  let best = mem[0];
  for (let i = 1; i < mem.length; i++) if (mem[i].sal > best.sal) best = mem[i];
  const o = getNpc(s, idx, O), e = (s.ext && s.ext[idx]) || {}, guard = (FL.GUARD ? (o.bitFlags & FL.GUARD) !== 0 : false) || e.role === 'guard' || o.faction === 1;
  if (best.kind === 'fire') return { act: guard ? 'alert' : 'flee', x: best.x, y: best.y, kind: 'fire' };
  if (best.kind === 'combat' || best.kind === 'shout') return { act: guard ? 'alert' : 'flee', x: best.x, y: best.y, kind: best.kind };
  if (best.kind === 'intruder') return { act: guard ? 'investigate' : 'turn', x: best.x, y: best.y, kind: 'intruder' };
  if (best.kind === 'work') return { act: 'comment', x: best.x, y: best.y, kind: 'work' };
  return { act: 'turn', x: best.x, y: best.y, kind: best.kind };
}

// Pas incrémental de perception pour tous les PNJ (tranches bornées, zéro allocation par frame).
export function stepNpcSense(s, clk) {
  if (!s || !s.npcCount) return 0;
  const st = senseStore(s), tick = s.tick | 0;
  while (st.sounds.length && st.sounds[0].t < tick - NPC_SENSE.soundTtl) st.sounds.shift();
  const fires = firesOf(s);
  const nMax = Math.min(s.npcCount, Math.max(NPC_SENSE.slice, Math.ceil(s.npcCount / (NPC_SENSE.soundTtl - 5)))); // chacun entend avant que le bruit ne s'éteigne, même à mille êtres
  let checked = 0;
  for (let k = 0; k < nMax; k++) {
    const idx = (st.cur + k) % s.npcCount;
    const o = getNpc(s, idx, O);
    if (!(o.bitFlags & FL.ALIVE)) continue;
    checked++;
    const f = st.face.get(idx);
    if (f) {
      const dx = o.gridX - f.lx, dy = o.gridY - f.ly;
      if (dx || dy) { const d = Math.hypot(dx, dy); f.fx = dx / d; f.fz = dy / d; f.lx = o.gridX; f.ly = o.gridY; }
    } else st.face.set(idx, { fx: 0, fz: 1, lx: o.gridX, ly: o.gridY });
    for (let j = 0; j < st.sounds.length; j++) {
      const sc = hearScore(s, idx, st.sounds[j]);
      if (sc > 0.15) recordSense(s, idx, { kind: st.sounds[j].kind, x: st.sounds[j].x, y: st.sounds[j].y, src: st.sounds[j].src, t: tick, sal: sc * 1.1 });
    }
    if (fires.size) {
      for (const fi of fires.values()) {
        if (fi.own) continue; // un feu de camp (hearth.js) n'alarme personne
        const d = Math.hypot(fi.x - o.gridX, fi.y - o.gridY);
        if (d <= 12 && hasLineOfSight(s, o.gridX, o.gridY, fi.x, fi.y)) {
          recordSense(s, idx, { kind: 'fire', x: fi.x, y: fi.y, src: -2, t: tick, sal: Math.min(1, 0.5 + fi.heat / 120) });
          break;
        }
      }
    }
    if (s.playerIdx >= 0 && idx !== s.playerIdx && clk) {
      const vs = visionScore(s, idx, s.playerIdx);
      if (vs > 0.25) {
        const p = getNpc(s, s.playerIdx, T);
        recordSense(s, idx, { kind: 'sight', x: p.gridX, y: p.gridY, src: s.playerIdx, t: tick, sal: vs });
      }
    }
  }
  st.cur = (st.cur + nMax) % s.npcCount;
  return checked;
}
