// www/src/voice_id.js — La voix de chacun, la vraie (pur, headless) : un seul comédien par habitant, et un gosier à lui par-dessus (hauteur,
// taille du conduit, débit, mélodie, éraillement, souffle : voice_tract.js). Rien n'est tiré au hasard : le parler vient du pays où il est né
// (npc_story : un étranger garde l'accent de chez lui), le timbre tient de ses parents, l'âge l'use, la carrure l'assombrit, le métier
// l'éraille (forge, mine, large), le caractère fait son débit et sa mélodie. Les états du moment la changent : émotion, fatigue, froid,
// blessure, ivresse. Tout se déduit de la graine et de l'état : rien dans la sauvegarde. À ne pas confondre avec voice.js (les mots).
import { getNpc, hash2D } from './state.js';
import { deriveNpcLook, npcRole } from './npc_look.js';
import { traitsOf } from './hero_traits.js';
import { storyOf } from './npc_story.js';
import { SETTLEMENTS } from './settlement.js';
import { BANKS, TONGUES } from './voice_banks.js';

const N = {}, TOWN = new Map(SETTLEMENTS.filter((t) => t.r > 0).map((t, k) => [t.id, k]));
const u = (a, b, c) => (hash2D(a | 0, b, c | 0) >>> 0) / 4294967296;
const z3 = (id, k, sd) => (u(id, k, sd) + u(id, k + 1, sd) + u(id, k + 2, sd) - 1.5) * 2; // presque gaussienne : écart type 1
const cl = (v, a, b) => Math.max(a, Math.min(b, v));

// Caractère : [débit, mélodie, force, souffle, éraillement, voile]. Métier : [débit, mélodie, force, éraillement].
const TEMPER = { stoic: [0.95, 0.62, 1, 0, 0, 0.08], hot: [1.12, 1.18, 1.14, 0, 0.12, -0.15], wary: [1, 0.78, 0.86, 0.08, 0, 0.12], bold: [1.05, 1.15, 1.14, 0, 0, -0.15],
  gentle: [0.94, 1.05, 0.84, 0.14, 0, 0.18], proud: [0.9, 0.8, 1.06, 0, 0, -0.05], sly: [0.98, 0.95, 0.82, 0.16, 0.05, 0.15], dreamy: [0.86, 1.2, 0.86, 0.16, 0, 0.2],
  thrifty: [1.1, 0.75, 0.95, 0, 0.05, 0], hardy: [1.02, 0.95, 1.1, 0, 0.12, 0], jovial: [1.07, 1.38, 1.12, 0, 0, -0.18], grim: [0.88, 0.55, 0.92, 0.02, 0.18, 0.2],
  pious: [0.88, 1.12, 0.94, 0.08, 0, 0.08], curious: [1.13, 1.32, 1, 0, 0, -0.1], greedy: [0.98, 1.1, 1.02, 0.05, 0.06, 0.1], loyal: [1, 1, 1.03, 0, 0, 0] };
const JOB = { smith: [0.97, 0.95, 1.12, 0.2], guard: [0.98, 0.85, 1.12, 0.05], hunter: [0.95, 0.9, 0.9, 0.05], priest: [0.88, 1.18, 1, 0], merchant: [1.1, 1.2, 1.08, 0], scholar: [0.97, 1, 0.9, 0],
  beggar: [0.92, 0.9, 0.82, 0.22], innkeeper: [1.05, 1.15, 1.12, 0.08], farmer: [0.97, 1, 1.05, 0.06], bandit: [1, 0.9, 1.05, 0.2], warlord: [0.9, 0.85, 1.2, 0.3], cultist: [0.86, 0.8, 0.85, 0.12] };
const ROUGH = { miner: 0.2, sailor: 0.14, fisher: 0.1, smith: 0.1, lumber: 0.06 }; // ce qu'il a fait avant (npc_story.before)

// Le parler d'un bourg : [celui du plus grand nombre, celui du faubourg]. Deux bourgs voisins dans la liste n'ont jamais le même.
export function tongueOf(s, town) {
  const n = TONGUES.length, k = TOWN.get(town); if (k === undefined) return null; if (n < 2) return [TONGUES[0], TONGUES[0]];
  const o = hash2D(s.seed | 0, 0x7036, 3) >>> 0, a = (o + k) % n; return [TONGUES[a], TONGUES[(a + 1 + ((o >>> 8) + k * 3) % (n - 1)) % n]];
}

const yrs = (e) => (e.age | 0) + ((e.ageDays | 0) / 30 | 0); // un an tous les 30 jours (family.js)
const ageOf = (n, e, st) => { const g = n.ageLife & 7; return e.born != null && g < 3 ? [1, 8, 15][g] : e.born != null && e.age ? e.age + Math.max(0, ((e.ageDays | 0) - 75) / 30 | 0) : (e.age ? yrs(e) : st && st.age) || [0, 8, 15, 32, 45, 60, 70][g] || 32; }; // né en jeu : l'âge de son stade, puis il compte depuis ses 16 ans (family.js, 75e jour)
// Son parler : celui de sa mère ; sinon celui du bourg où il dit être né (npc_story.born, qui ne dépend ni du mariage ni d'un déménagement).
function tongueFor(s, i, deep = 0) {
  const e = s.ext[i] || {}, P = e.parents || (e.kin != null ? [e.kin] : null), p = P ? P.find((j) => j != null && j !== i && s.ext[j]) : null; if (p != null && deep < 3) return tongueFor(s, p, deep + 1);
  const id = getNpc(s, i, {}).entityId | 0, sd = s.seed | 0, st = storyOf(s, i), tg = st && st.born >= 0 ? tongueOf(s, st.born) : null;
  return tg ? tg[u(id, 41, sd) < 0.68 ? 0 : 1] : TONGUES[(hash2D(id, 43, sd) >>> 0) % TONGUES.length];
}
function kinZ(s, i, e, sex, k) { // trait hérité : 0,6 du parent qui lui ressemble, 0,8 à lui
  const n = getNpc(s, i, {}), sd = s.seed | 0, own = z3(n.entityId, k, sd), P = e.parents || (e.kin != null ? [e.kin] : null); if (!P) return own;
  let p = P[0]; for (const j of P) if (j != null && s.ext[j] && deriveNpcLook.sexOf(getNpc(s, j, {}), s.ext[j]) === sex) p = j;
  return p == null || p === i ? own : 0.6 * z3(getNpc(s, p, {}).entityId, k, sd) + 0.8 * own;
}

function pickBank(sex, tongue, f0, id, sd) { // le comédien : son parler d'abord, puis la hauteur la plus proche (on tord moins la voix)
  let best = '', bs = 1e9;
  for (const k in BANKS) { const B = BANKS[k]; if (B.sex !== sex || !B.chat) continue; const d = Math.abs(Math.log2(f0 / B.f0)), c = (tongue && B.tongue !== tongue ? 1 : 0) + d * 0.3 + (d > 0.55 ? 1 : 0) + u(id, B.f0 * 7 + k.length + k.charCodeAt(1), sd) * 0.45; if (c < bs) { bs = c; best = k; } }
  return best;
}

// Identité vocale (stable, en cache par âge) : { bank, tongue, sex, f0 (Hz), fm (conduit), rate, range, gain, jit, trem, rasp, breath, tilt, pause, seed }.
export function voiceIdOf(s, i) {
  const C = s._vid && s._vid.seed === s.seed ? s._vid : (s._vid = { seed: s.seed, m: new Map() });
  const n = getNpc(s, i, N), e = s.ext[i] || {}, key = n.entityId * 1024 + (n.ageLife & 7) * 128 + Math.min(127, yrs(e)), got = C.m.get(key); if (got) return got;
  const id = n.entityId | 0, sd = s.seed | 0, fit = n.bodyFitness || 100, fat = n.bodyFat || 100, role = npcRole(n, e), st = storyOf(s, i), age = ageOf(n, e, st), sex = deriveNpcLook.sexOf(n, e) ? 1 : 0;
  const zp = kinZ(s, i, e, sex, 11), zs = kinZ(s, i, e, sex, 21), T = TEMPER[traitsOf(s, i).temper.k] || TEMPER.loyal, J = JOB[role] || [1, 1, 1, 0], old = cl((age - 52) / 20, 0, 1), kid = age < 13;
  let f0, fm, bs = sex, crack = 0; // bs : sexe du comédien (un enfant emprunte une voix de femme)
  if (kid) { const g = cl((age - 4) / 9, 0, 1); bs = 1; f0 = (330 - 80 * g) * Math.pow(2, zp * 0.12); fm = 1.26 - 0.13 * g - zs * 0.025; } else {
    f0 = sex ? 203 * Math.pow(2, zp * 0.19) : 113 * Math.pow(2, zp * 0.23); fm = 1 - Math.tanh(zs * 0.85) * (sex ? 0.08 : 0.09);
    if (age < 18 && !sex) { const g = (18 - age) / 5; f0 *= 1 + 0.55 * g; fm *= 1 + 0.1 * g; crack = 0.02 * g; } // il mue
    else if (age < 18) { f0 *= 1.08; fm *= 1.05; }
    const big = cl((fit - 110) / 110, -1, 1) * 0.6 + cl((fat - 110) / 110, -1, 1) * 0.4; f0 *= 1 - big * 0.07; fm *= 1 - big * 0.035; // grand coffre
    f0 *= 1 + old * (sex ? -0.13 : 0.09); // l'âge rapproche les voix
  }
  if (e.vo >= 0) { const q = [1.12, 1, 0.87][e.vo] || 1; f0 *= q; fm *= 1 + (q - 1) * 0.3; } // la voix rêvée par le joueur (dream_core.js) : claire, posée, grave
  const tongue = tongueFor(s, i), inn = kid ? 285 * Math.pow(2, zp * 0.12) : bs ? 203 * Math.pow(2, zp * 0.19) : 113 * Math.pow(2, zp * 0.23); // le comédien se choisit sur la hauteur innée : ni la carrure ni les années n'en changent (une seule fois : quand l'enfant grandit)
  const bank = pickBank(bs, tongue, inn, id, sd), rough = (J[3] + T[4] + (st ? ROUGH[st.before] || 0 : 0)) * (sex ? 0.6 : 1);
  const v = { bank, tongue, sex: bs, kid, old, age, seed: id * 7 + 1, f0, fm: cl(fm, 0.84, 1.3), rate: cl(T[0] * J[0] * (1 + (u(id, 51, sd) - 0.5) * 0.16) * (1 - old * 0.14) * (kid ? 1.06 : 1), 0.76, 1.28),
    range: cl(T[1] * J[1] * (1 + (u(id, 52, sd) - 0.5) * 0.3) * (kid ? 1.2 : 1), 0.4, 1.7), gain: cl(T[2] * J[2] * (kid ? 0.92 : 1) * (1 - old * 0.12), 0.7, 1.3),
    jit: 0.004 + old * 0.014 + crack, trem: old * 0.018, rasp: kid ? 0 : cl(rough + old * 0.22 + (u(id, 53, sd) < 0.12 ? 0.25 : 0), 0, 0.6), breath: cl(T[3] + old * 0.12 + (sex ? 0.04 : 0) + (kid ? 0.03 : 0), 0, 0.4),
    tilt: cl(T[5] + old * 0.08 - zs * 0.04, -0.35, 0.45), pause: cl(1.05 / T[0] / J[0] + old * 0.25, 0.75, 1.5) };
  if (C.m.size > 512) C.m.clear(); C.m.set(key, v); return v;
}
voiceIdOf.snores = (id) => ((id | 0) * 7) % 5 < 2; // deux dormeurs sur cinq ronflent, toujours les mêmes

// Émotion : [hauteur, débit, mélodie, éraillement, souffle, voile, tremblement, force]. Force de la voix, de même.
export const MOOD = Object.freeze({ '': [1, 1, 1, 0, 0, 0, 0, 1], joy: [1.07, 1.06, 1.3, 0, 0, -0.12, 0, 1.05], anger: [1.05, 1.1, 1.12, 0.22, 0, -0.25, 0, 1.22], fear: [1.2, 1.16, 1.1, 0, 0.22, -0.05, 0.035, 0.95],
  sad: [0.93, 0.84, 0.6, 0, 0.2, 0.28, 0.008, 0.8], drunk: [0.97, 0.8, 1.45, 0.1, 0.08, 0.15, 0.03, 1.08], calm: [0.98, 0.95, 0.88, 0, 0.04, 0.06, 0, 0.92] });
export const FORCE = Object.freeze({ whisper: [1, 0.95, 0.7, 0, 0, 0, 0, 0.6], murmur: [0.94, 0.97, 0.7, 0, 0.12, 0.32, 0, 0.62], talk: [1, 1, 1, 0, 0, 0, 0, 1], call: [1.13, 0.97, 1.15, 0, 0, -0.18, 0, 1.18], shout: [1.24, 0.98, 1.12, 0.08, 0, -0.3, 0, 1.35] });

// Son corps en ce moment : épuisé, transi, blessé ou malade, il ne parle plus pareil. out = même forme que MOOD.
export function bodyVoice(n, out = []) {
  const tired = cl((n.fatigue - 170) / 85, 0, 1), cold = cl((n.cold - 140) / 100, 0, 1), hurt = n.maxHp ? cl((0.5 - n.hp / n.maxHp) / 0.4, 0, 1) : 0;
  out[0] = 1 - tired * 0.05 - hurt * 0.03; out[1] = 1 - tired * 0.12 - hurt * 0.16; out[2] = 1 - tired * 0.3 - hurt * 0.2; out[3] = hurt * 0.15; out[4] = hurt * 0.25 + tired * 0.08; out[5] = tired * 0.15 + hurt * 0.1; out[6] = cold * 0.035 + hurt * 0.012; out[7] = 1 - tired * 0.15 - hurt * 0.25;
  return out;
}

// Réglage du gosier pour une réplique (voice_tract.revoice) : l'identité v, l'émotion, la force, le corps. src = hauteur du comédien.
export function tractFor(v, src, emo = '', level = 'talk', body = null, bend = 0) {
  const E = MOOD[emo] || MOOD[''], F = FORCE[level] || FORCE.talk, B = body || MOOD[''];
  return { pitch: cl(v.f0 / src * E[0] * F[0] * B[0], 0.55, 2.1), formant: v.fm * (level === 'shout' ? 1.04 : 1), rate: cl(v.rate * E[1] * F[1] * B[1], 0.62, 1.45), range: cl(v.range * E[2] * F[2] * B[2], 0.25, 2),
    jit: v.jit + (emo === 'drunk' ? 0.01 : 0), trem: v.trem + E[6] + B[6], rasp: cl(v.rasp + E[3] + F[3] + B[3], 0, 0.7), breath: cl(v.breath + E[4] + F[4] + B[4], 0, 0.6), tilt: cl(v.tilt + E[5] + F[5] + B[5], -0.55, 0.75),
    bend, seed: v.seed, gain: v.gain * E[7] * F[7] * B[7] };
}
