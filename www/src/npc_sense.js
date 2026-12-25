// www/src/npc_sense.js — Les bruits du monde et qui les entend (CORE pur, 0 Three/DOM/aléa). Un bruit part d'un geste (coup de pioche,
// arbre abattu, cri, caillou lancé), jamais d'une horloge : emitSound le fait entendre une fois à chacun, selon son oreille, le vent,
// les murs, la neige. Qui dort s'éveille ; qui veille tourne la tête vers le bruit quelques secondes, donc tourne le dos au reste
// (perceive.noticeR.ear, npc_life) ; et qui fait du bruit s'entend de plus loin (perceive.noiseOf). Ce que chacun voit reste jugé par
// perceive.js, pour tous et partout. Rien n'est sauvegardé (s.wt.ears : idx -> { x, y, kind, src, t }).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js'; import { realX } from './fold.js'; import { roomAt, furnAt } from './interiors.js';
import { getCell } from './grid.js';
import { heightAt } from './relief.js';
import { sensesOf, noticeR, noiseOf, noticed, sightOf } from './perceive.js';
import { wakeUp } from './disposition.js';
import { transientOf } from './climate.js';
import { windDrift, windVec } from './elem_phys.js';

export const NPC_SENSE = Object.freeze({
  eyeH: 1.55, windGain: 0.45, insideAtten: 0.5, snowAtten: 0.78, asleep: 0.7,
  turn: 0.15, wake: 0.2, // force entendue (0..1) à partir de laquelle on tourne la tête, on se réveille
  hold: 50, glance: 15, loud: 30 // ticks (10 par seconde) : l'attention reste au bruit ; le coup d'œil de qui parle ; celui qui l'a fait s'entend de plus loin
});
const FL = MATH_CAPS.FLAGS, O = {}, P = {};
const earsOf = (s) => { const wt = transientOf(s); return wt.ears || (wt.ears = new Map()); };

// Rien entre (x0, y0) et (x1, y1) : ni mur, ni crête (relief.heightAt).
export function hasLineOfSight(s, x0, y0, x1, y1) {
  if (!s || !s.grid) return true;
  const dx = x1 - x0, dy = y1 - y0, steps = Math.max(Math.abs(dx), Math.abs(dy));
  if (steps <= 1) return true; const r = roomAt(x0, y0); if (r && r.lv && furnAt.cut.line(x0, y0, x1, y1)) return false;
  const h0 = heightAt(s.grid, x0, y0) + NPC_SENSE.eyeH, h1 = heightAt(s.grid, x1, y1) + NPC_SENSE.eyeH;
  for (let k = 1; k < steps; k++) {
    const t = k / steps, x = Math.round(x0 + dx * t), y = Math.round(y0 + dy * t);
    if ((x === x0 && y === y0) || (x === x1 && y === y1)) continue;
    const v = getCell(s.grid, x, y);
    if (((v >> 10) & 3) === 3 && (v >> 20) & 1) return false;
    if (heightAt(s.grid, x, y) > h0 + (h1 - h0) * t + 0.35) return false;
  }
  return true;
}

// Force [0..1] à laquelle i entend le bruit { x, y, power, src } : son oreille, la distance, le vent qui porte, un mur ou une crête entre
// les deux, la neige, le sommeil. Hors de la plus longue portée possible : 0, sans rien calculer d'autre.
export function hearScore(s, i, snd) {
  if (!snd || i < 0 || i >= s.npcCount || i === snd.src) return 0;
  const o = getNpc(s, i, O); if (!(o.bitFlags & FL.ALIVE)) return 0;
  const ox = realX(o.gridX), floor = ox !== o.gridX ? 0.7 : 1, d = Math.hypot(snd.x - ox, snd.y - o.gridY); if (d > (snd.power + 14) * (1 + NPC_SENSE.windGain)) return 0;
  const reach = snd.power + sensesOf(s, i).ear * 1.4; if (d > Math.max(1.5, reach * (1 + NPC_SENSE.windGain))) return 0;
  const wind = 1 + windDrift(s, snd.x, snd.y, ox, o.gridY) * Math.min(1, windVec(s, snd.x, snd.y).speed / 6) * NPC_SENSE.windGain;
  const a = s.grid ? getCell(s.grid, ox, o.gridY) : 0, b = s.grid ? getCell(s.grid, snd.x, snd.y) : 0;
  const wall = ((a >> 23) & 1) !== ((b >> 23) & 1) ? NPC_SENSE.insideAtten : floor < 1 || hasLineOfSight(s, snd.x, snd.y, ox, o.gridY) ? 1 : 0.72; // d'un étage à l'autre : le plancher assourdit
  const r = Math.max(1.5, reach * wind * wall * floor * (s.weather === 4 ? NPC_SENSE.snowAtten : 1) * (o.bitFlags & FL.ASLEEP ? NPC_SENSE.asleep : 1));
  return d > r ? 0 : +Math.max(0, Math.min(1, 1 - d / (r + 0.5))).toFixed(3);
}

// Un bruit en (x, y). power : cases de portée ; src : qui l'a fait (-1 : on ne sait pas). Retourne combien l'ont entendu.
export function emitSound(s, x, y, power = 6, kind = 'noise', src = -1) {
  const snd = { x, y, power: Math.max(1, power), kind, src }, E = earsOf(s), t = s.tick | 0; let n = 0;
  if (src >= 0) transientOf(s).loud = { src, t, power: snd.power };
  if (E.size > 64) for (const [k, q] of E) if (t - q.t > NPC_SENSE.hold) E.delete(k);
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const k = hearScore(s, i, snd); if (k < NPC_SENSE.turn) continue;
    if (getNpc(s, i, O).bitFlags & FL.ASLEEP) { if (kind === 'work' && s.ext[i] && s.ext[i].follow) continue; // au camp, on dort pendant que l'autre casse du bois
      if (k >= NPC_SENSE.wake && !((s.ext[i] || {}).ko > t)) { wakeUp(s, i, src); if (s.rt && s.rt[i]) { s.rt[i].wk = t + 600; if (emitSound.woke) emitSound.woke(s, i); } if (s.wd && s.wd.doze) delete s.wd.doze[i]; n++; } continue; }
    E.set(i, { x, y, kind, src, t }); n++;
  }
  return n;
}
emitSound.woke = null; // posé par room_walk : réveillé à l'étage, il descend voir
// Ce que i écoute en ce moment (le dernier bruit entendu, encore frais), ou null.
export function heardAt(s, i) { const q = s && s.wt && s.wt.ears && s.wt.ears.get(i); return q && (s.tick | 0) - q.t <= NPC_SENSE.hold ? q : null; }
// Le corps se tourne-t-il vers ce bruit ? Pas vers l'ouvrage d'un voisin (la forge cogne tout le jour) ; en pleine causerie, un coup d'œil, puis il revient à l'autre.
heardAt.turns = (s, i, talking = false) => { const q = heardAt(s, i); return q && q.src !== i && (q.kind !== 'work' || q.src === s.playerIdx) && (!talking || (s.tick | 0) - q.t <= NPC_SENSE.glance) ? q : null; };

// i sait-il que who est là ? 2 : il le voit (perceive : lumière, dos, cachette), 1 : il vient de l'entendre, 0 : non.
export function noticedBy(s, i, who = s.playerIdx) {
  if (!s || who < 0 || i === who || i < 0 || i >= s.npcCount) return 0;
  const o = getNpc(s, i, O), p = getNpc(s, who, P); if (!(o.bitFlags & FL.ALIVE) || o.bitFlags & FL.ASLEEP) return 0;
  const th = who === s.playerIdx && s.th && s.th[i]; if (th && (th.see >= 1 || (th.st >= 2 && th.m !== 'stalk'))) return 2;
  const d = Math.max(Math.abs(o.gridX - p.gridX), Math.abs(o.gridY - p.gridY));
  if (d <= sightOf(s, i) && !th && noticed(s, i, who) && hasLineOfSight(s, o.gridX, o.gridY, p.gridX, p.gridY)) return 2;
  const q = heardAt(s, i); return q && q.src === who ? 1 : 0;
}

// Branchements sur perceive : l'attention tournée vers un bruit (dans son dos, l'œil perd), le vacarme de qui travaille ou crie.
noticeR.ear = heardAt;
noiseOf.loud = (s, i) => { const l = s.wt && s.wt.loud; return l && l.src === i && (s.tick | 0) - l.t <= NPC_SENSE.loud ? Math.round(l.power / 2) : 0; };
