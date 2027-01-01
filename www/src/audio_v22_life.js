// www/src/audio_v22_life.js — Vie sonore EAV-5 autour du héros (refonte v22), 4 Hz : lits stéréo (vent, pluie, lieu, foule :
// audio_beds.js) selon le temps, la zone, la nuit, le lieu le plus proche (taverne, forge, marché) et le monde autour ; cris des bêtes
// par espèce gardés en mémoire seulement près d'elles (40 m, 5 espèces, rendus 60 s après) ; un passant frôlé (3 m) murmure la nuit
// ou sous un toit, un enfant ou un vieillard salue le jour.
import { getNpc } from './state.js';
import { MATH_CAPS, LOCATIONS } from './data_world.js';
import { lifeAt } from './audio_loc.js';
import { SP } from './audio_space.js';
import { heroHears } from './hearing.js';
import { stepBeds, crowdCount } from './audio_beds.js';
import { sayFx } from './audio_fx.js';
import { BEASTS } from './voice_banks.js';
import { BEAST_STATES, cryKey } from './beast_voice.js';
import { stepBanks } from './voice_bank.js';
import { followVoices } from './audio_voice.js';

const FL = MATH_CAPS.FLAGS, N = {}, NEAR_SP = 40 * 40, KEEP_SP = 60, MAX_SP = 5, LOC_R2 = 5 * 5, BRUSH2 = 3 * 3;
const L = { app: null, A: null, cd: new Map(), gcd: 0, now: 0, lt: 0, life: 0, at: null };

// Lieu du bourg à moins de 10 m (5 cases) : sa clé (tavern, smithy, market…) ou ''.
export function locNear(px, py) {
  let best = '', bd = LOC_R2;
  for (const l of LOCATIONS) { const d = (l.x - px) ** 2 + (l.y - py) ** 2; if (d < bd) { bd = d; best = l.key; L.at = l; } }
  return best;
}

const URLS = {}, spUrls = (sp) => { if (URLS[sp]) return URLS[sp]; const r = URLS[sp] = []; BEAST_STATES.forEach((st, k) => { for (let v = 1; v <= BEASTS[sp][k]; v++) r.push(`./audio/beast_${sp}_${st}_${v}.mp3`); }); return r; };
// Cris des bêtes : l'espèce vue à moins de 40 m se charge (tous ses cris), celle qu'on n'a plus vue depuis 60 s est rendue.
export function stepBeastPacks(A, meshes, x, z, dt) {
  const sp = A.bsp || (A.bsp = new Map()); // espèce -> secondes sans être vue ; audio_fx y inscrit aussi une espèce qui crie
  const seen = new Set();
  if (meshes) for (const m of meshes.values()) { const u = m.userData, k = u.beast ? cryKey.kin(u.kind) : ''; if (BEASTS[k] && (m.position.x - x) ** 2 + (m.position.z - z) ** 2 < NEAR_SP) seen.add(k); }
  for (const k of seen) if (A.load && (sp.has(k) || sp.size < MAX_SP)) { sp.set(k, 0); for (const u of spUrls(k)) A.load(u); } // redemandés tant que l'espèce est en vue (audio_mem.js)
  for (const [k, t] of sp) {
    if (seen.has(k)) { sp.set(k, 0); continue; }
    if (t + dt > KEEP_SP) { for (const u of spUrls(k)) A.buf.delete(u); sp.delete(k); } else sp.set(k, t + dt);
  }
  return sp.size;
}

// Frôler un passant : murmure (nuit, intérieur) ; enfant ou vieillard salue le jour. 30 s par passant, 4 s entre deux.
function brush(s, A, meshes, night, dt) {
  L.now += dt; if (L.now < L.gcd || !meshes) return;
  for (const m of meshes.values()) {
    const u = m.userData, idx = (u.entityId | 0) - 1; if (u.beast || idx < 0 || idx === s.playerIdx || (!m.visible && !u.unseen)) continue;
    if ((m.position.x - A.lx) ** 2 + (m.position.z - A.lz) ** 2 > BRUSH2 || (L.cd.get(idx) || 0) > L.now) continue;
    const n = getNpc(s, idx, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.ASLEEP || n.bitFlags & 256) continue;
    const e = s.ext[idx], young = (n.ageLife & 7) < 2, old = !!(e && e.age > 46), kind = night || A.indoor ? 'murmur' : young || old ? 'greet' : '';
    L.cd.set(idx, L.now + 30); if (!kind) continue;
    if (sayFx(idx, kind, m, kind === 'murmur' ? 0.45 : 0.6)) { L.gcd = L.now + 4; return; }
  }
  if (L.cd.size > 64) for (const [k, t] of L.cd) if (t < L.now) L.cd.delete(k);
}

// Ce que la rumeur de la foule doit à l'habitant u, en (x, z) mètres : rien s'il dort ou si rien de lui n'arrive au héros, moins derrière un mur.
function part(s, u, x, z) {
  const i = (u.entityId | 0) - 1; if (i < 0 || i >= s.npcCount || (getNpc(s, i, N).bitFlags & (FL.ALIVE | FL.ASLEEP)) !== FL.ALIVE) return 0;
  const H = SP.s ? heroHears(s, x / 2, z / 2, 0.5, SP) : null; return !H ? 1 : H.k > 0 ? H.gain : 0;
}

// 4 Hz (audio.js playerPulse) : p = le héros (getNpc), z = zone 1..5.
export function pulseV22(s, p, z, dt) {
  const A = L.A; if (!A || !A.ctx || A.ctx.state !== 'running') return null;
  const meshes = L.app && L.app.ctx.entityMeshes, hour = ((s.minute | 0) / 60) % 24, night = hour < 5.5 || hour >= 20.5;
  const loc = locNear(p.gridX, p.gridY), rain = s.weather === 2 ? (((s.day | 0) * 7 + (s.minute / 180 | 0)) % 3) / 2 : 0; // averse ou bruine, selon l'heure
  if ((L.lt -= dt) <= 0) { L.lt = 1; L.life = loc ? Math.min(1, lifeAt(s, L.at.x, L.at.y, loc)) : 0; L.n = crowdCount(meshes, A.lx, A.lz, (u, x, z) => part(s, u, x, z)); } // qui est là, qui l'on entend : 1 fois par seconde
  const got = stepBeds(A, { weather: s.weather, zone: z, night, rain, loc, n: L.n, life: L.life, path: loc ? lifeAt.path(s, p.gridX, p.gridY, L.at.x, L.at.y) : null, water: Math.min(1, (SP.info.water | 0) / 25) }, dt);
  stepBeastPacks(A, meshes, A.lx, A.lz, dt); stepBanks(A, s, meshes, dt); followVoices(A); // comédiens des gens proches, voix qui suivent celui qui parle
  brush(s, A, meshes, night, dt);
  return got;
}

export function wireV22Life(app, A) { L.app = app; L.A = A; return L; }
pulseV22.state = L;
