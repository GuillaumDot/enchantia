// www/src/audio_life.js — La vie qu'on entend autour du joueur (4 fois par seconde, appelé par audio.js) : chaque être proche fait le bruit
// de ce qu'il fait. PNJ : marteau du forgeron, houe et faux aux champs, balai, pièces du marchand, repas, murmure des veillées, rires des
// enfants, ronflement, sanglots d'une veillée funèbre, mimiques des bavards (voix à soi, chuchotées la nuit), fredonnement au travail,
// mimique de chaque bulle (audio_voice.js). Bêtes : cris de repos (meuglement, bêlement, caquet,
// hennissement…), mastication, souffle du sommeil, cri de fuite, grondement de l'affût, curée. Pas adaptés à chaque espèce (sabots, pattes,
// reptation). Ruisseau : boucle de bruit filtré dosée par la distance à l'eau. Budget : 1 nouveau son par passe, 18 m de portée.
import { getNpc } from './state.js';
import { getCell } from './grid.js';
import { npcActivity } from './npc_routine.js';
import { cryAt } from './audio_fx.js';
import { restCall, answerOf } from './beast_voice.js';
import { voiceIdOf } from './voice_id.js';
import { seasonPhase } from './climate.js';
import { playSynth } from './audio_synth.js';
import { loopIt } from './audio_files.js';
import { FAUNA, FAUNA_KINDS } from './fauna.js'; import { audible } from './audio_space.js';

const N = {}, R2 = 18 * 18, rnd = playSynth.rnd, CHAT = ['chat', 'yes', 'chat', 'laugh', 'ask', 'chat', 'chuckle', 'think', 'chat', 'no'];
const barkOf = (ctx, m) => (ctx.barks && ctx.barks.slots && ctx.barks.slots.find((x) => x.mesh === m && x.life > 0)) || null; // sa bulle : said = sa voix est partie (une suite qui attend n'en a pas encore)
const L = { t: 0, from: 0, next: new Map(), talk: new Map(), eco: new Map(), ans: [], gap: 0, river: null, rt: 0, rd: 99 };
// [volume du pas, hauteur, 1 = sabot / 2 = reptation] par espèce ; humains : héros 0,8, autres 0,5, enfants plus légers
const STEP = { cow: [0.6, 0.7, 1], horse: [0.7, 0.75, 1], stag: [0.4, 0.9, 1], boar: [0.45, 0.85, 1], pig: [0.4, 0.95, 1], goat: [0.3, 1.15, 1], sheep: [0.3, 1.1, 1],
  wolf: [0.22, 1.3, 0], hound: [0.22, 1.35, 0], bear: [0.6, 0.65, 0], chicken: [0.1, 1.9, 0], rat: [0.07, 2, 0], wyrm: [0.8, 0.5, 2], crow: [0, 1, 0], eel: [0, 1, 0],
  fox: [0.1, 1.6, 0], lynx: [0.12, 1.3, 0], chamois: [0.28, 1.2, 1], roe: [0.22, 1.3, 1], ghoul: [0.3, 0.8, 0] };
const LOOK = FAUNA_KINDS.filter((k) => FAUNA[k].look); for (const k of LOOK) STEP[k] = FAUNA[k].look.step; // les espèces venues après : leur fiche (fauna.js)
const HUMAN = [0.5, 1, 0], HERO = [0.8, 1, 0], CHILD = [0.32, 1.3, 0];
const SIZE = { cow: 0.7, horse: 0.75, bear: 0.6, wyrm: 0.5, chicken: 1.8, rat: 2, goat: 1.2, sheep: 1.15 }; for (const k of LOOK) SIZE[k] = FAUNA[k].look.size; // hauteur des souffles et mastications

export function footstepOf(u) { // userData du mesh -> [volume, hauteur, type] du pas
  if (u.beast) return STEP[u.kind] || STEP.wolf;
  return u.faction === 0 ? HERO : u.age !== undefined && u.age < 2 ? CHILD : HUMAN;
}

// Son d'activité d'un être proche : [clé, volume, hauteur, pause mini, pause maxi] ou null (rien à faire entendre).
export function lifeSound(s, i, n, u, a) {
  const e = s.ext[i] || {};
  if (u.beast) {
    const k = u.kind || 'wolf', sz = SIZE[k] || 1, eco = s.eco && s.eco[i];
    if (eco && eco.st === 'eat') return ['syn_chew', 0.7, sz * 0.8, 1.2, 2.4];
    if (u.act === 'sleep_curled' || u.act === 'rest') return ['syn_breath', 0.7, sz, 4, 6];
    if (u.act === 'graze') return (i + (L.t / 9 | 0)) % 3 ? ['syn_chew', 0.5, sz, 3, 7] : call(s, i, k, e);
    return call(s, i, k, e);
  }
  if (!a) return null;
  if (s.react && s.react[i] && s.react[i].act === 'mourn') return ['@sob', 0.6, 1, 4, 7];
  if (a.act === 'play') return [(i + (L.t / 6 | 0)) % 3 ? '@laugh' : '@call', 0.6, 1, 4, 9]; // les enfants rient et s'appellent
  if (!a.arrived) return null;
  if (a.act === 'sleep') return voiceIdOf.snores(n.entityId) ? ['@snore', 0.5, 1, 4.2, 5.6] : ['syn_breath', 0.35, 1.25, 4.2, 5.4]; // deux dormeurs sur cinq ronflent, toujours les mêmes
  if (a.act === 'eat') return (i + (L.t / 5 | 0)) % 4 ? ['syn_chew', 0.45, 1, 3, 6] : ['syn_mug', 0.5, 1, 4, 8];
  if (a.act === 'social') return ['@' + CHAT[(i + (L.t / 6 | 0)) % CHAT.length], 0.35, 1, 4, 9]; // '@' : mimique de la voix de l'habitant
  if (a.act !== 'work' || a.verb) return null; // une course, un but à lui (npcActivity.verb) : pas les bruits de son métier
  if (a.role === 'smith') return ['syn_hammer', 0.7, 1, 0.8, (i + (L.t / 4 | 0)) % 4 ? 1 : 2.6]; // 3 coups puis il regarde sa pièce
  if ((a.role === 'farmer' || a.role === 'homemaker' || a.role === 'servant') && (i + (L.t / 11 | 0)) % 5 === 0) return ['@hum', 0.4, 1, 6, 12]; // on fredonne à l'ouvrage
  if (a.role === 'farmer') return i % 2 ? ['syn_hoe', 0.6, 1, 1.5, 2.6] : ['syn_scythe', 0.6, 1, 1.4, 2.2];
  if (a.role === 'merchant') return ['coin', 0.25, 1, 9, 20];
  if (a.role === 'homemaker' || a.role === 'innkeeper' || a.role === 'servant') return ['syn_sweep', 0.5, 1, 4, 8];
  return null;
}

const night = (s) => { const h = (s.minute | 0) / 60 % 24; return h >= 22 || h < 5; }; // la nuit on chuchote
function call(s, i, k) { // cri de repos selon l'heure et la saison (beast_voice) : '#' = cri de cette bête, à sa voix
  const c = restCall(k, (s.minute | 0) / 60 % 24, seasonPhase(s).k); return c && ['#' + c[0], c[3], 1, c[1], c[2]];
}
// Une bête a crié : celles qui l'entendent répondent (chiens, meute, troupeau), chacune à son tour.
function answer(s, i, what, m, meshes) {
  const from = m.userData.kind; let n = 0; if (L.ans.length > 6) return;
  for (const o of meshes.values()) {
    const u = o.userData, j = (u.entityId | 0) - 1; if (!u.beast || j === i || j < 0 || j >= s.npcCount || (!o.visible && !u.unseen) || u.act === 'sleep_curled') continue;
    const e = s.ext[j] || {}, r = answerOf(s, from, u.kind, what, u.entityId, Math.hypot(o.position.x - m.position.x, o.position.z - m.position.z), n, e.kin === i || (s.ext[i] || {}).kin === j); if (!r) continue;
    n++; L.ans.push([L.t + r.t, j, r.what, o]); const c = call(s, j, u.kind); if (c) L.next.set(j, Math.max(L.next.get(j) || 0, L.t + r.t) + (c[3] + c[4]) / 2); // répondre lui tient lieu de cri : le troupeau ne crie pas plus, il se répond
  }
}

const RIVER = './audio/amb_river.mp3';
function stepRiver(A, grid, gx, gy, wet, dt) { // ruisseau : distance à la case d'eau la plus proche (1 fois par seconde), gain lissé
  if ((L.rt -= dt) <= 0 && grid) {
    L.rt = 1; let best = 99;
    for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) { const d = x * x + y * y; if (d < best && (getCell(grid, gx + x, gy + y) & 15) === 4) best = d; }
    L.rd = Math.sqrt(best);
  }
  const c = A.ctx, near = L.rd < 7.5 && !A.indoor;
  if (!L.river) {
    if (!near || !A.noise) return 0;
    const s = c.createBufferSource(), g = c.createGain(), rb = A.buf && A.buf.get(RIVER); g.gain.value = 0;
    if (rb && rb.duration) { s.connect(g); s.start(0, loopIt(s, rb, 'amb_river')); } // vraie eau courante (0 A.D.)
    else { s.buffer = A.noise; s.loop = true; s.start(); for (const [f, q, k] of [[1100, 0.5, 1], [3400, 0.8, 0.35], [420, 0.7, 0.5]]) { const b = c.createBiquadFilter(), bg = c.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; bg.gain.value = k; s.connect(b); b.connect(bg); bg.connect(g); } }
    g.connect(A.amb); L.river = { g, s, file: !!(rb && rb.duration) };
  }
  const rb = L.river.file ? null : near ? A.load && A.load(RIVER) : A.buf && A.buf.get(RIVER); // demandé tant qu'on est au bord : la vraie eau prend la place du bruit dès qu'elle est décodée
  if (rb && rb.duration) { L.river.g.gain.setTargetAtTime(0, c.currentTime, 0.4); L.river.s.stop(c.currentTime + 2.5); L.river = null; return 0; }
  const v = near ? 0.3 * (1 - L.rd / 7.5) * (wet ? 0.6 : 1) * (1 - (A.lakeK || 0) * 0.75) : 0; // eau qui dort (audio_elem) : le ruisseau se retire sous le clapotis
  L.river.g.gain.setTargetAtTime(v, c.currentTime, 0.5);
  return v;
}

// 4 Hz. `play` = { playAt } d'audio.js. Retourne le nombre de sons lancés pendant cette passe.
export function stepLifeAudio(app, A, play, dt) {
  const s = app.state, ctx = app.ctx; if (!s || !ctx || !A.ctx || A.ctx.state !== 'running' || s.playerIdx === undefined) return 0;
  const p = getNpc(s, s.playerIdx, N), px = p.gridX * 2, pz = p.gridY * 2, meshes = ctx.entityMeshes, cnt = s.npcCount;
  L.t += dt; L.gap -= dt;
  stepRiver(A, s.grid, p.gridX, p.gridY, s.weather === 2 || s.weather === 3, dt);
  if (s.combat) return 0; // en combat : la scène appartient aux coups et aux voix (audio_fx.js)
  let made = 0;
  for (let k = 0; k < L.ans.length && !made; k++) { const [t, j, what, m] = L.ans[k]; if (L.t < t) continue; L.ans.splice(k, 1); if (L.t - t < 2 && getNpc(s, j, N).bitFlags & 1) { cryAt(s, j, what, m, 0.6, play); made++; } break; } // une réponse à la fois
  for (let k = 0; k < cnt; k++) {
    const i = (L.from + k) % cnt; if (i === s.playerIdx) continue;
    const m = meshes.get(i + 1); if (!m || (!m.visible && !m.userData.unseen)) continue; // unseen : hors de la vue du héros, pas de son oreille
    const dx = m.position.x - px, dz = m.position.z - pz; if (dx * dx + dz * dz > R2) continue;
    const u = m.userData, n = getNpc(s, i, N);
    if (u.hide || !(n.bitFlags & 1) || n.bitFlags & 4) { L.next.delete(i); continue; } // caché, mort ou en combat
    const eco = s.eco && s.eco[i] ? s.eco[i].st : '', was = L.eco.get(i) || '';
    if (eco !== was) { // changement d'humeur d'une bête : cri de fuite, grondement d'affût (remis à la passe suivante si un autre son vient de partir)
      const cries = u.beast && (eco === 'flee' || eco === 'stalk');
      if (!cries || L.gap <= 0) L.eco.set(i, eco);
      if (cries && L.gap <= 0) { cryAt(s, i, 'alert', m, eco === 'stalk' ? 0.35 : 0.8, play); L.gap = 0.5; made++; if (eco === 'flee') answer(s, i, 'alert', m, meshes); if (u.kind === 'chicken' || u.kind === 'crow') play.playAt('syn_flap', m.position.x, 1, m.position.z, 0.6); }
    }
    const talking = !u.beast && u.talkT > 0, bk = talking ? barkOf(ctx, m) : null, heard = bk ? !!bk.said : !!L.talk.get(i);
    if (talking && !heard && L.gap <= 0) { L.talk.set(i, true); if (bk) bk.said = 1; if (play.say) play.say(i, bk ? bk.text : 'chat', bk ? 'auto' : 'murmur'); L.gap = 0.35; made++; } // toute bulle se fait entendre, à la voix de celui qui parle ; ce que le héros n'écoute pas (listen.js) n'est qu'un murmure
    if (!talking) L.talk.set(i, false);
    if (made || talking) continue;
    const snd = lifeSound(s, i, n, u, u.beast ? null : npcActivity(s, i)); if (!snd) { L.next.delete(i); continue; }
    if ((snd[0][0] !== '@' || snd[0] === '@snore') && u.folT > A.ctx.currentTime - 4) continue; // son geste sonne déjà, au bon instant (audio_clips.js)
    if (snd[0][0] === '#' && L.ans.length > 3) continue; // le troupeau se répond déjà
    const due = L.next.get(i);
    if (due === undefined) { L.next.set(i, L.t + rnd() * snd[4]); continue; } // premier passage : désynchronise le troupeau
    if (L.t < due) continue;
    L.next.set(i, L.t + snd[3] + rnd() * (snd[4] - snd[3])); if (!audible(m.position.x, m.position.z, snd[1])) continue; // il ne l'entend pas : le tour passe à un autre
    if (snd[0][0] === '#') { if (cryAt(s, i, snd[0].slice(1), m, snd[1], play)) answer(s, i, snd[0].slice(1), m, meshes); }
    else if (snd[0][0] === '@') { if (play.say) play.say(i, snd[0].slice(1) === 'chat' ? 'x'.repeat(20 + (i * 7 + (L.t | 0)) % 40) + ((L.t | 0) % 3 ? '.' : '?') : snd[0].slice(1), night(s) ? 'whisper' : 'murmur'); }
    else play.playAt(snd[0], m.position.x, 1, m.position.z, snd[1], snd[2]);
    made++; L.from = (i + 1) % cnt;
  }
  return made;
}
stepLifeAudio.state = L;
stepLifeAudio.answer = answer;
stepLifeAudio.river = stepRiver;
