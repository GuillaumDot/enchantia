// www/src/bed_life.js — Utilisation réelle des lits par le héros et les PNJ ayant une maison (CORE pur, 0 DOM/Three/aléa).
// Héros : dormir jusqu'à l'aube, sieste 3h ou s'allonger sur un lit (intérieur ou construit), récupération sommeil/vie/froid.
// PNJ avec maison : lit attitré dans leur pièce, rentrée la nuit, posture allongée sur le lit, récupération fatigue, réveil au matin ou au bruit.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { roomAt, furnAt } from './interiors.js';
import { sleepAt, sleepMinutes } from './camp.js';
import { scheduleAct } from './npc_routine.js';
import { npcRole } from './npc_look.js';
import { hearScore } from './npc_sense.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, B = {};
const OCC = new Map();
const KIND_MAP = { guard: 'guard', merchant: 'merchant', smith: 'smith', child: 'child', bandit: 'hostile', beggar: 'civil', farmer: 'civil', hunter: 'civil', priest: 'civil', scholar: 'civil', wanderer: 'civil' };
const keyXY = (x, y) => ((x + 32768) << 16) | ((y + 32768) & 0xffff);

export const BED_CFG = Object.freeze({
  napMins: 180,
  nightHpBonus: 0.25,
  napHpBonus: 0.1,
  wakeNoiseMin: 0.45,
  wakeCoolTicks: 120,
});

function bedsOf(rm) {
  if (!rm || !rm.items) return null;
  if (!rm._beds || rm._bedsN !== rm.items.length) { rm._beds = rm.items.filter((q) => q.use === 'bed'); rm._bedsN = rm.items.length; }
  return rm._beds;
}

export function bedMenu(s) {
  const mins = sleepMinutes(s.minute);
  return [
    { k: 'sleep', label: mins === 480 ? 'Dormir dans le lit (8 h)' : 'Dormir jusqu\'à l\'aube' },
    { k: 'nap', label: 'Se reposer (3 h)' },
    { k: 'lie', label: 'S\'allonger sur le lit' },
  ];
}

export function bedOccupant(s, x, y, skipIdx = -1) {
  for (let i = 0; i < s.npcCount; i++) {
    if (i === skipIdx) continue;
    const b = getNpc(s, i, B);
    if ((b.bitFlags & FL.ALIVE) && b.gridX === x && b.gridY === y) return i;
  }
  return -1;
}

export function useBed(s, idx, x, y, opt = 'sleep') {
  if (s.combat) return { ok: false, text: 'Pas le moment !' };
  const occ = bedOccupant(s, x, y, idx);
  if (occ >= 0) return { ok: false, text: 'Le lit est occupé.' };
  const n = getNpc(s, idx, N);
  if (opt === 'lie') {
    setNpc(s, idx, { gridX: x, gridY: y, bitFlags: n.bitFlags | FL.ASLEEP });
    const e = s.ext[idx] || (s.ext[idx] = {});
    e.bedAt = [x, y];
    s.events.push({ t: 'bed_lie', idx, x, y, tick: s.tick });
    return { ok: true, text: 'Tu t\'allonges sur le lit. Un pas pour te relever.', clip: 'sleep_bed' };
  }
  setNpc(s, idx, { gridX: x, gridY: y });
  const mins = opt === 'nap' ? BED_CFG.napMins : sleepMinutes(s.minute);
  const res = sleepAt(s, idx, { x, y }, mins);
  if (!res.ok) return res;
  const after = getNpc(s, idx, N);
  const bonus = Math.ceil(after.maxHp * (opt === 'nap' ? BED_CFG.napHpBonus : BED_CFG.nightHpBonus));
  setNpc(s, idx, {
    fatigue: opt === 'nap' ? Math.max(0, after.fatigue - 140) : 0,
    hp: Math.min(after.maxHp, after.hp + bonus),
    cold: 0,
    bitFlags: after.bitFlags & ~FL.ASLEEP,
  });
  s.events.push({ t: 'bed_sleep', idx, x, y, mins, tick: s.tick });
  return Object.assign({}, res, {
    text: (opt === 'nap' ? 'Tu te reposes dans le lit. ' : 'Tu dors profondément dans le lit. ') + res.text,
    clip: 'wake',
  });
}

export function findBedStruct(s, p) {
  if (s.combat || !s.structures) return null;
  for (let k = 0; k < s.structures.length; k++) {
    const st = s.structures[k];
    if (!st || st.kind !== 'bed' || st.broken || st.taken) continue;
    if (Math.max(Math.abs(st.x - p.gridX), Math.abs(st.y - p.gridY)) <= 1) {
      return { kind: 'bed', sub: 'sleep', x: st.x, y: st.y, dist: 1, label: 'Dormir dans le lit', name: 'Lit', menu: bedMenu(s) };
    }
  }
  return null;
}

export function homeBedFor(s, i, rm, occMap = null) {
  const beds = bedsOf(rm);
  if (!beds || !beds.length) return null;
  const e = s.ext && s.ext[i];
  if (!e || !e.house) return null;
  const hr = roomAt(e.house[0], e.house[1]);
  if (hr ? hr.id !== rm.id : (e.house[0] !== rm.x || e.house[1] !== rm.y)) return null;
  for (let k = 0; k < beds.length; k++) {
    const b = beds[(i + k) % beds.length];
    const taken = occMap ? (occMap.has(keyXY(b.cx, b.cy)) && occMap.get(keyXY(b.cx, b.cy)) !== i) : (bedOccupant(s, b.cx, b.cy, i) >= 0);
    if (!taken) return [b.cx, b.cy];
  }
  const pick = beds[i % beds.length];
  return [pick.cx, pick.cy];
}

function shouldSleepInHouse(s, i, n, e) {
  if (!e || !e.house || e.follow || e.tamed || e.go) return false;
  if (!(n.bitFlags & FL.ALIVE) || (n.bitFlags & (FL.BEAST | FL.COMBAT | FL.DEAD))) return false;
  const r = s.rt && s.rt[i];
  if (r && (r.wk | 0) > s.tick) return false;
  if (s.wd && s.wd.up && s.wd.up[i] !== undefined) return false;
  const role = npcRole(n, e);
  const kind = (r && r.kind) || KIND_MAP[role] || 'civil';
  if (kind === 'watch' || kind === 'sentry') return false;
  return scheduleAct(kind, s.minute, i, s.seed | 0, s.weather | 0) === 'sleep';
}

export function wakeNpcInBed(s, i, reason = 'noise') {
  const n = getNpc(s, i, N);
  if (!(n.bitFlags & FL.ASLEEP)) return false;
  setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP });
  const r = (s.rt && s.rt[i]) || (s.rt ? (s.rt[i] = { act: 'wake', seen: s.tick }) : null);
  if (r) r.wk = s.tick + BED_CFG.wakeCoolTicks;
  s.events.push({ t: 'bed_wake', idx: i, reason, tick: s.tick });
  return true;
}

export function stepNpcBeds(s) {
  if (s.combat) return 0;
  const sounds = (s.wt && s.wt.sense && s.wt.sense.sounds) || [];
  const hero = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : null;
  const heroRoom = hero ? roomAt(hero.gridX, hero.gridY) : null;
  if ((s.tick % 10) !== 0 && !heroRoom && !sounds.length) return 0;

  OCC.clear();
  for (let i = 0; i < s.npcCount; i++) {
    const b = getNpc(s, i, B);
    if (b.bitFlags & FL.ALIVE) OCC.set(keyXY(b.gridX, b.gridY), i);
  }

  let sleeping = 0;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const e = s.ext[i];
    if (!e || !e.house) continue;
    const n = getNpc(s, i, N);
    if (!(n.bitFlags & FL.ALIVE) || (n.bitFlags & FL.BEAST)) continue;

    const rm = roomAt(e.house[0], e.house[1]);
    if (!rm) continue;
    const wantSleep = shouldSleepInHouse(s, i, n, e);
    const bed = homeBedFor(s, i, rm, OCC);

    if (wantSleep && bed) {
      const inRm = roomAt(n.gridX, n.gridY) === rm;
      const onBed = n.gridX === bed[0] && n.gridY === bed[1];
      if (!onBed && (inRm || (heroRoom && heroRoom.id === rm.id))) {
        const bk = keyXY(bed[0], bed[1]);
        if (!OCC.has(bk) || OCC.get(bk) === i) {
          OCC.delete(keyXY(n.gridX, n.gridY));
          OCC.set(bk, i);
          setNpc(s, i, { gridX: bed[0], gridY: bed[1], bitFlags: n.bitFlags | FL.ASLEEP });
          if (s.rt && s.rt[i]) { s.rt[i].in = 1; s.rt[i].act = 'sleep'; s.rt[i].rw = { rid: rm.id, to: bed, use: 'bed', ix: bed[0], iy: bed[1], go: 0, t: s.tick, act: 'sleep' }; }
        }
      } else if (onBed) {
        if (!(n.bitFlags & FL.ASLEEP)) setNpc(s, i, { bitFlags: n.bitFlags | FL.ASLEEP });
        if ((s.tick % 10) === 0 && (n.fatigue > 0 || n.hp < n.maxHp)) {
          setNpc(s, i, { fatigue: Math.max(0, n.fatigue - 3), hp: Math.min(n.maxHp, n.hp + (s.tick % 60 === 0 ? 1 : 0)) });
        }
      }
      if (getNpc(s, i, N).bitFlags & FL.ASLEEP) {
        let woke = false;
        for (let k = 0; k < sounds.length; k++) {
          const sd = sounds[k];
          if (sd.srcIdx !== i && hearScore(s, i, sd) >= BED_CFG.wakeNoiseMin && sd.power >= 7) {
            wakeNpcInBed(s, i, 'noise');
            woke = true;
            break;
          }
        }
        if (!woke) sleeping++;
      }
    } else if ((n.bitFlags & FL.ASLEEP) && furnAt(n.gridX, n.gridY) && furnAt(n.gridX, n.gridY).use === 'bed') {
      setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP });
    }
  }
  return sleeping;
}
