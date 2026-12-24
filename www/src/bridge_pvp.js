// www/src/bridge_pvp.js — Le Grand Pont en réseau : la douane Zero-Trust, le trône de la citadelle, Edge Cache < 1 Ko.
// On passe d'une île à l'autre à pied (strait.js) : la zone et l'île d'un joueur viennent de sa position (gameplay.stepAwareness), jamais
// d'ici. La douane se tient à la porte du fort côté pont : on y fait viser son passeport à l'aller, on l'y rend au retour. Aucun niveau
// n'est demandé pour passer ; pour défier le trône, il faut être maître d'une discipline (disciplines.topLevel, 1 à 100 : le niveau d'un
// personnage, n.level, plafonne à 15 et n'a jamais pu atteindre le seuil).
// Seul module autorisé à appeler le réseau (après signInApple). Hors-ligne : renvoie un état local sûr.
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX, LEGENDARIES } from './data_gear.js';
import { getNpc } from './state.js';
import { calcCrc32 } from './save.js';
import { topLevel } from './disciplines.js';
import { straitOf } from './strait.js';
import { onPvp } from './isles.js';
import { zoneAt } from './biome.js';

const C = MATH_CAPS, FL = C.FLAGS;
const FORBIDDEN = ['relic', 'potion_nightshade_oil', 'potion_ember_root_oil'];
const OFFLINE_THRONE = { owner: 'vacant', side: 'vacant', archonHp: C.HP_ARCHON, lockUntil: 0, v: 0, offline: true };
let lastThrone = null;

const endpoint = (s) => (s.settings && s.settings.bridgeUrl) || '';
const token = () => (typeof localStorage !== 'undefined' ? localStorage.getItem('enchantia.bridgeToken') : null);

export function validateCustomsLocal(s, idx) {
  const n = getNpc(s, idx), e = s.ext[idx] || { inv: {}, gear: {} }, issues = [];
  if (!(n.bitFlags & FL.ALIVE)) issues.push('dead');
  if (n.carryGrams > C.BRIDGE_CARRY_G) issues.push('carry'); // BridgeCarryLimit
  if (n.bountyOrDebt > 0) issues.push('bounty');
  if (n.bitFlags & (FL.PRISON | FL.COMBAT)) issues.push('state');
  for (const k of FORBIDDEN) if ((e.inv[k] | 0) > 0) issues.push('forbidden:' + k);
  const w = WEAPON_MATRIX[e.gear.weapon];
  if (e.gear.weapon && e.gear.weapon !== 'fists' && !w) issues.push('weapon_unknown');
  const owned = s.items.filter((it) => it.owner === idx);
  if (owned.some((it) => it.q > 100 || it.stage > 4 || it.patina > 255)) issues.push('item_tamper');
  if (owned.filter((it) => LEGENDARIES.some((l) => l.base === it.key)).length > 2) issues.push('legendary_cap');
  for (const k of ['hp', 'maxHp']) if (n[k] > C.HP_HUMAN[1] && !(n.bitFlags & FL.BEAST)) issues.push('hp_cap');
  const profile = new Uint8Array(s.npcBuf, idx * 64, 64);
  return { ok: issues.length === 0, issues, passport: calcCrc32(profile) };
}

async function call(s, path, opts = {}) {
  const url = endpoint(s);
  if (!url) return null;
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = ctl ? setTimeout(() => ctl.abort(), 4000) : 0;
  try {
    const r = await fetch(url + path, { ...opts, signal: ctl && ctl.signal, headers: { 'content-type': 'application/json', ...(token() ? { authorization: 'Bearer ' + token() } : {}) } });
    return r.ok ? await r.json() : { error: r.status };
  } catch (e) { return null; } finally { clearTimeout(t); }
}

validateCustomsLocal.at = (s, idx) => { const g = straitOf(s.grid ? s.grid.seed : s.seed), n = getNpc(s, idx); return Math.hypot(n.gridX - g.x, n.gridY - g.a) <= 12; }; // à la porte du fort, côté pont

export async function crossZone5Bridge(s, idx) { // visa de sortie : la traversée, elle, se fait à pied
  if (!validateCustomsLocal.at(s, idx)) return { ok: false, reason: 'not_at_gate' };
  const c = validateCustomsLocal(s, idx);
  if (!c.ok) return { ok: false, reason: 'customs', issues: c.issues };
  if (!token()) return { ok: false, reason: 'sign_in' };
  const n = getNpc(s, idx); // level : celui de la fiche envoyée, que le serveur y relit (server/worker.js, customs) ; disc : la meilleure discipline
  const r = await call(s, '/customs', { method: 'POST', body: JSON.stringify({ passport: c.passport, level: n.level, disc: topLevel(s, idx), carry: n.carryGrams, profile: Array.from(new Uint8Array(s.npcBuf, idx * 64, 64)) }) });
  if (!r) return { ok: false, reason: 'offline' };
  if (r.error || !r.ok) return { ok: false, reason: 'rejected', detail: r };
  return { ok: true, pvp: true, ticket: r.ticket };
}

export async function fetchThroneState(s) {
  const r = await call(s, '/throne', { method: 'GET' });
  if (r && !r.error) { lastThrone = r; return r; }
  return lastThrone || OFFLINE_THRONE;
}

export async function challengeThrone(s, idx) {
  const n = getNpc(s, idx);
  const g = s.grid ? s.grid.seed : s.seed;
  if (n.zone !== 5 || !onPvp(g, n.gridX, n.gridY) || !zoneAt.pvp(g, n.gridX, n.gridY) || topLevel(s, idx) < C.PVP_MIN_LEVEL) return { ok: false, reason: 'not_eligible' };
  const th = await fetchThroneState(s);
  if (th.offline) return { ok: false, reason: 'offline' };
  if (th.lockUntil && Date.now() < th.lockUntil) return { ok: false, reason: 'duel_lock', until: th.lockUntil }; // ThroneDuelLock 15 min
  const r = await call(s, '/throne/challenge', { method: 'POST', body: JSON.stringify({ passport: validateCustomsLocal(s, idx).passport, v: th.v }) });
  if (!r || r.error) return { ok: false, reason: r ? 'rejected' : 'offline' };
  lastThrone = r.throne || lastThrone;
  return { ok: true, duel: r.duel, lockMin: C.THRONE_LOCK_MIN };
}

export async function extractToPve(s, idx) { // le retour : le passeport rendu à la même porte
  const n = getNpc(s, idx);
  if (!validateCustomsLocal.at(s, idx)) return { ok: false, reason: 'not_at_gate' };
  if (n.bitFlags & FL.COMBAT) return { ok: false, reason: 'combat' };
  await call(s, '/extract', { method: 'POST', body: JSON.stringify({ passport: validateCustomsLocal(s, idx).passport }) });
  return { ok: true };
}
