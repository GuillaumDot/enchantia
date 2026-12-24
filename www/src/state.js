// www/src/state.js — Cœur headless : NpcHotState 64B, Mulberry32, intents, snapshot, événements.
import { MATH_CAPS } from './data_world.js';
import { createChunkCache } from './grid.js';

export const NPC_STRIDE_64 = 64;
const FL = MATH_CAPS.FLAGS;
// [nom, offset, type] : 8=u8, 16=u16, -16=i16, 32=u32
const FIELDS = [
  ['entityId', 0, 32], ['gridX', 4, -16], ['gridY', 6, -16], ['zone', 8, 8], ['subZone', 9, 8], ['faction', 10, 8], ['role', 11, 8],
  ['aiState', 12, 8], ['posture', 13, 8], ['rig', 14, 8], ['footprint', 15, 8], ['hp', 16, 16], ['maxHp', 18, 16],
  ['hunger', 20, 8], ['thirst', 21, 8], ['cold', 22, 8], ['fatigue', 23, 8], ['moral', 24, 8], ['loyalty', 25, 8],
  ['stage', 26, 8], ['beastVar', 27, 8], ['actionAnim', 28, 8], ['animVar', 29, 8], ['disease', 30, 8], ['injuryFlags', 31, 8],
  ['bitFlags', 32, 32], ['copper', 36, 32], ['carryGrams', 40, 32], ['targetId', 44, 32], ['stateTimer', 48, 16],
  ['bountyOrDebt', 50, 16], ['level', 52, 8], ['primaryDisc', 53, 8], ['secondaryDisc', 54, 8], ['domainId', 55, 8],
  ['dread', 56, 8], ['esteem', 57, 8], ['bodyFat', 58, 8], ['bodyFitness', 59, 8], ['intox', 60, 8], ['lanOwner', 61, 8],
  ['householdId', 62, 8], ['ageLife', 63, 8]
];
const BY_NAME = Object.create(null);
for (const f of FIELDS) BY_NAME[f[0]] = f;

function wr(dv, o, t, v) {
  v = Number.isFinite(v) ? Math.trunc(v) : 0;
  if (t === 8) dv.setUint8(o, v < 0 ? 0 : v > 255 ? 255 : v);
  else if (t === 16) dv.setUint16(o, v < 0 ? 0 : v > 65535 ? 65535 : v, true);
  else if (t === -16) dv.setInt16(o, v < -32768 ? -32768 : v > 32767 ? 32767 : v, true);
  else dv.setUint32(o, v >>> 0, true);
}

export function createPrng(seed) {
  let a = seed >>> 0;
  return function mulberry32() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2D(x, y, seed) {
  let h = (seed ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function createWorldState(seed = 1, cap = createWorldState.CAP) {
  const buf = new ArrayBuffer(cap * NPC_STRIDE_64);
  return {
    version: 21, seed: seed >>> 0, cap, npcBuf: buf, dv: new DataView(buf), npcCount: 0, playerIdx: -1,
    tick: 0, minute: 6 * 60, day: 1, season: 0, year: 1, weather: 0, rng: createPrng(seed ^ 0xA5A5A5A5),
    grid: createChunkCache(seed, 192), itemUid: 0, ext: [], items: [], structures: [], fields: [], pens: [], domains: [],
    pins: [], fog: new Uint8Array(2048), fogx: new Map(), guide: { herb: 0, beast: 0, fauna: 0 }, milestones: 0, combat: null, uses: new Map(),
    memory: new Map(), locations: null, nodes: null, lan: null, settings: { gore: 1, tier: 1, shake: true },
    handlers: Object.create(null), blocked: null, events: [], eventsSpare: [], taps: [], layout: BY_NAME,
    snap: { tick: 0, day: 0, minute: 0, count: 0, pos: new Float32Array(cap * 3), meta: new Uint32Array(cap * 2) }
  };
}

// Lecture déroulée champ par champ (même ordre que FIELDS) : appelée des centaines de milliers de fois par minute de jeu.
createWorldState.CAP = 2048; // places d'êtres (64 o chacune) : un mort garde la sienne ; mesuré par tools/crowd.mjs (1 600 vivants tenus sous Node)

export function getNpc(s, idx, out = {}) {
  if (!(idx >= 0 && idx < s.cap)) { for (const k in BY_NAME) out[k] = 0; out.idx = -1; getNpc.oob = (getNpc.oob | 0) + 1; return out; } // index -1 ou hors capacité (RangeError du DataView sur WebKit) : être neutre, rien de l'être lu avant dans l'objet réutilisé ; l'appel se compte (getNpc.oob : tests, soak)
  const b = idx * NPC_STRIDE_64, d = s.dv;
  out.entityId = d.getUint32(b, true); out.gridX = d.getInt16(b + 4, true); out.gridY = d.getInt16(b + 6, true); out.zone = d.getUint8(b + 8); out.subZone = d.getUint8(b + 9);
  out.faction = d.getUint8(b + 10); out.role = d.getUint8(b + 11); out.aiState = d.getUint8(b + 12); out.posture = d.getUint8(b + 13); out.rig = d.getUint8(b + 14); out.footprint = d.getUint8(b + 15);
  out.hp = d.getUint16(b + 16, true); out.maxHp = d.getUint16(b + 18, true); out.hunger = d.getUint8(b + 20); out.thirst = d.getUint8(b + 21); out.cold = d.getUint8(b + 22); out.fatigue = d.getUint8(b + 23);
  out.moral = d.getUint8(b + 24); out.loyalty = d.getUint8(b + 25); out.stage = d.getUint8(b + 26); out.beastVar = d.getUint8(b + 27); out.actionAnim = d.getUint8(b + 28); out.animVar = d.getUint8(b + 29);
  out.disease = d.getUint8(b + 30); out.injuryFlags = d.getUint8(b + 31); out.bitFlags = d.getUint32(b + 32, true); out.copper = d.getUint32(b + 36, true); out.carryGrams = d.getUint32(b + 40, true);
  out.targetId = d.getUint32(b + 44, true); out.stateTimer = d.getUint16(b + 48, true); out.bountyOrDebt = d.getUint16(b + 50, true); out.level = d.getUint8(b + 52); out.primaryDisc = d.getUint8(b + 53);
  out.secondaryDisc = d.getUint8(b + 54); out.domainId = d.getUint8(b + 55); out.dread = d.getUint8(b + 56); out.esteem = d.getUint8(b + 57); out.bodyFat = d.getUint8(b + 58); out.bodyFitness = d.getUint8(b + 59);
  out.intox = d.getUint8(b + 60); out.lanOwner = d.getUint8(b + 61); out.householdId = d.getUint8(b + 62); out.ageLife = d.getUint8(b + 63);
  out.idx = idx;
  return out;
}

export function setNpc(s, idx, patch) {
  if (!(idx >= 0 && idx < s.cap)) return;
  const base = idx * NPC_STRIDE_64, dv = s.dv;
  for (const k in patch) { const f = BY_NAME[k]; if (f) wr(dv, base + f[1], f[2], patch[k]); }
}

export function nextItemUid(s) { s.itemUid = (s.itemUid + 1) >>> 0; return s.itemUid; }

function emit(s, type, data) { data.t = type; data.tick = s.tick; s.events.push(data); return data; }

function spawn(s, p) {
  if (s.npcCount >= s.cap) return -1;
  const idx = s.npcCount++;
  new Uint8Array(s.npcBuf, idx * NPC_STRIDE_64, NPC_STRIDE_64).fill(0);
  setNpc(s, idx, { entityId: idx + 1, hp: 80, maxHp: 80, moral: 128, loyalty: 128, ageLife: 3, level: 1, bodyFat: 100, bodyFitness: 100, ...p });
  setNpc(s, idx, { bitFlags: (p.bitFlags || 0) | FL.ALIVE });
  if (p.bitFlags & FL.PLAYER && s.playerIdx < 0) s.playerIdx = idx;
  emit(s, 'spawn', { idx });
  return idx;
}

function move(s, it) {
  const dv = s.dv, b = it.idx * NPC_STRIDE_64;
  const x = dv.getInt16(b + 4, true), y = dv.getInt16(b + 6, true);
  const nx = it.x ?? x + (it.dx | 0), ny = it.y ?? y + (it.dy | 0);
  if (Math.abs(nx - x) > 1 || Math.abs(ny - y) > 1) return emit(s, 'reject', { reason: 'step', idx: it.idx });
  const w = s.sail && s.ext[it.idx] && s.ext[it.idx].afloat ? s.sail(s, it) : undefined; if (w) return emit(s, w.t, w); // à la rame (river_barge.js)
  if (s.blocked && s.blocked(nx, ny, it.idx)) return emit(s, 'reject', { reason: 'blocked', idx: it.idx });
  dv.setInt16(b + 4, nx, true); dv.setInt16(b + 6, ny, true);
  return emit(s, 'move', { idx: it.idx, x: nx, y: ny });
}

export function dispatchIntent(s, intent) {
  if (!intent || typeof intent.type !== 'string') return null;
  switch (intent.type) {
    case 'spawn': return spawn(s, intent.npc || {});
    case 'move': return move(s, intent);
    case 'wait': s.tick++; return emit(s, 'wait', { idx: intent.idx | 0 });
    default: {
      const h = s.handlers[intent.type];
      if (!h) return emit(s, 'reject', { reason: 'unknown', type: intent.type });
      const r = h(s, intent);
      emit(s, 'intent', { type: intent.type, ok: r !== null && r !== false && !(r && r.ok === false) });
      return r;
    }
  }
}

export function getRenderSnapshot(s) {
  const sn = s.snap, dv = s.dv, pos = sn.pos, meta = sn.meta;
  sn.tick = s.tick; sn.day = s.day; sn.minute = s.minute; sn.count = s.npcCount;
  for (let i = 0; i < s.npcCount; i++) {
    const b = i * NPC_STRIDE_64;
    pos[i * 3] = dv.getInt16(b + 4, true) * MATH_CAPS.CELL_M;
    pos[i * 3 + 1] = 0;
    pos[i * 3 + 2] = dv.getInt16(b + 6, true) * MATH_CAPS.CELL_M;
    meta[i * 2] = dv.getUint32(b, true);
    meta[i * 2 + 1] = dv.getUint8(b + 14) | (dv.getUint8(b + 13) << 8) | (dv.getUint8(b + 28) << 16) | ((dv.getUint32(b + 32, true) & 0xff) << 24);
  }
  return sn;
}

export function drainSimEvents(s) {
  const out = s.events;
  s.events = s.eventsSpare;
  s.events.length = 0;
  s.eventsSpare = out;
  if (out.length && s.taps) for (const f of s.taps) f(s, out); // écoutes pures (practice.js) : ce qu'elles émettent part au lot suivant
  return out;
}

function gate(s, userIdx, targetIdx, key) {
  const d = s.dv, lu = d.getUint8(userIdx * 64 + 52), lt = d.getUint8(targetIdx * 64 + 52);
  const dummy = (d.getUint32(targetIdx * 64 + 32, true) & FL.DUMMY) !== 0;
  if (lt < lu - MATH_CAPS.THREAT_GAP && !dummy) return false;
  const k = userIdx + ':' + key, n = s.uses.get(k) || 0;
  if (n >= MATH_CAPS.THREAT_USES) return false;
  s.uses.set(k, n + 1);
  return dummy ? 'dummy' : true;
}
export function recordWeaponUse(s, userIdx, targetIdx, weaponKey) { return gate(s, userIdx, targetIdx, 'w' + weaponKey); }
export function recordSpellUse(s, userIdx, targetIdx, spellKey) { return gate(s, userIdx, targetIdx, 's' + spellKey); }
