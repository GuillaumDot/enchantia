// www/src/music_combat.js — La musique ne joue qu'en combat. Au premier coup, une semonce ; puis le morceau du palier de danger
// (music_threat.js : Escarmouche, Rixe, Bataille, Péril, Mortel), joué note à note par un séquenceur (music_score.js, music_inst.js)
// avec 0,25 s d'avance sur l'horloge audio. Toutes les 0,5 s le rapport de forces est relu : le morceau change à la barre de mesure,
// les couches (cuivres, chœur, roulements) suivent l'ardeur. Dès qu'il est décodé, un vrai morceau enregistré prend la place du
// séquenceur : 0 A.D. (Taiko, Alba Longa…) et Flare (thèmes de bataille et de boss), un par palier, deux en alternance pour Rixe et
// Péril, en boucle calée sur la mesure. Fin : victoire, défaite ou fuite, puis silence (pas de musique hors combat).
import { SCORES, stepNotes } from './music_score.js';
import { INST, STINGS } from './music_inst.js';
import { encounterThreat, nextTier, tierOf, heatOf } from './music_threat.js';
import { buildIR } from './audio_space.js';
import { getNpc } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { loopIt, playReal } from './audio_files.js';

const FILES = [['mus_t0a'], ['mus_t1a', 'mus_t1b'], ['mus_t2a'], ['mus_t3a', 'mus_t3b'], ['mus_t4a']], AHEAD = 0.25, FL = MATH_CAPS.FLAGS, N = {};
export const MUS = { on: false, tier: -1, want: -1, bar: 0, step: 0, next: 0, heat: 0.3, enc: 0, bus: null, file: null, look: 0, th: {}, cb: null, ev: [], played: 0, M: null, off: false };

function bus(A) { // bus du morceau : compresseur doux + petite salle de concert, fondu d'entrée
  const c = A.ctx, g = c.createGain(), comp = c.createDynamicsCompressor(), cv = c.createConvolver(), wet = c.createGain();
  comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.2;
  g.gain.value = 0.0001; g.connect(comp); comp.connect(A.music); g.connect(wet); wet.gain.value = 0.22; cv.buffer = buildIR(c, { rt: 1.6, pre: 14, er: [[21, 0.3], [43, 0.2]], damp: 4200 }, 0x6d75); wet.connect(cv); cv.connect(A.music);
  g.gain.exponentialRampToValueAtTime(1, c.currentTime + 0.3);
  return { g, cv, wet };
}
function release(A, b, after = 0.1, fade = 1.5) { // fondu de sortie puis débranchement
  if (!b) return; const t = A.ctx.currentTime + after; b.g.gain.cancelScheduledValues(t); b.g.gain.setValueAtTime(Math.max(0.0001, b.g.gain.value), t); b.g.gain.exponentialRampToValueAtTime(0.0001, t + fade);
  setTimeout(() => { try { b.g.disconnect(); b.cv.disconnect(); } catch (e) { /* déjà fait */ } }, (after + fade + 2.6) * 1000);
}
const fileOf = (tier) => { const f = FILES[tier]; return f ? f[MUS.enc % f.length] : ''; };
const useFile = (tier) => !!fileOf(tier);
// Un morceau pèse 25 Mo une fois décodé : demandé quand le danger change (le séquenceur tient la mesure en attendant), jamais d'avance.
const want = (A, tier) => { const f = fileOf(tier); if (f && A.load) A.load(`./audio/${f}.mp3`); };

function fileOn(A, tier) { // morceau enregistré en boucle (silence si absent : le séquenceur reprend)
  const key = fileOf(tier), url = `./audio/${key}.mp3`, c = A.ctx;
  Promise.resolve(A.load ? A.load(url) : null).then((b) => {
    if (!b || !b.duration || !MUS.on || MUS.tier !== tier || MUS.file) { if (!b || !b.duration) MUS.noFile = (MUS.noFile || 0) | (1 << tier); return; }
    const s = c.createBufferSource(), g = c.createGain(), t = c.currentTime, a = loopIt(s, b, key); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.3, t + 1.2);
    s.connect(g); g.connect(MUS.bus.g); s.start(t, a); MUS.file = { s, g, tier }; MUS.bus.wet.gain.setTargetAtTime(0.04, t, 0.4); // l'enregistrement a déjà sa salle
  });
}
function fileOff(A) { const f = MUS.file; if (!f) return; const t = A.ctx.currentTime; if (MUS.bus) MUS.bus.wet.gain.setTargetAtTime(0.22, t, 0.4); f.g.gain.cancelScheduledValues(t); f.g.gain.setValueAtTime(Math.max(0.0001, f.g.gain.value), t); f.g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2); f.s.stop(t + 1.3); MUS.file = null; }

function setTier(A, tier) { // changement de morceau, toujours à la barre de mesure
  if (tier === MUS.tier) return; MUS.tier = tier; MUS.bar = 0; fileOff(A);
  if (useFile(tier) && !(MUS.noFile & (1 << tier))) fileOn(A, tier);
}

const ends = (A) => { if (A.load) { A.load('./audio/mus_win_1.mp3'); A.load('./audio/mus_lose_1.mp3'); } }; // la fin peut venir d'un coup : prêtes pendant tout le combat (redemandées : audio_mem.js)

// Début du combat : rapport de forces, palier, semonce. s.combat doit être posé.
export function startCombatMusic(A, s) {
  if (!A || !A.ctx || MUS.off) return -1;
  if (MUS.on) stopCombatMusic(A, s, 'swap');
  const cb = s.combat; MUS.cb = cb; MUS.enc++; encounterThreat(s, cb, MUS.th);
  MUS.on = true; MUS.tier = -1; MUS.heat = heatOf(MUS.th, 1); MUS.bus = bus(A); MUS.M = { ctx: A.ctx, noise: A.noise };
  const t = A.ctx.currentTime + 0.05, tier = tierOf(MUS.th.ratio, MUS.th.boss);
  STINGS.start(MUS.M, MUS.bus.g, t, SCORES[tier].root);
  ends(A);
  setTier(A, tier); MUS.want = tier; MUS.step = 0; MUS.next = t + 0.55; MUS.look = 0.5;
  return tier;
}

// Fin : 'win' (plus d'ennemi debout), 'lose' (le héros est tombé), 'fled' (on s'est séparés) ; 'swap' = remplacé par un autre combat.
export function stopCombatMusic(A, s, how) {
  if (!MUS.on || !A || !A.ctx) return '';
  MUS.on = false; fileOff(A);
  if (!how && s) { const p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, N) : null; encounterThreat(s, MUS.cb, MUS.th); how = !p || !(p.bitFlags & FL.ALIVE) || p.hp <= 0 ? 'lose' : MUS.th.n > 0 ? 'fled' : 'win'; }
  if (how !== 'swap' && !((how === 'win' || how === 'lose') && playReal(A, how === 'win' ? 'mus_win' : 'mus_lose', A.music, 1, 1.2))) STINGS[how in STINGS ? how : 'fled'](MUS.M, MUS.bus.g, A.ctx.currentTime + 0.05, SCORES[Math.max(0, MUS.tier)].root); // fanfare ou complainte enregistrée
  release(A, MUS.bus, how === 'swap' ? 0 : 1.8, how === 'swap' ? 0.6 : 2); MUS.bus = null; MUS.cb = null;
  return how;
}

// Par image : relit le danger toutes les 0,5 s et programme les notes à venir (0,25 s d'avance). Retourne le nombre de notes posées.
export function stepCombatMusic(A, s, dt) {
  if (!MUS.on || !A.ctx || A.ctx.state !== 'running') return 0;
  if (s.combat && s.combat !== MUS.cb) MUS.cb = s.combat;
  if ((MUS.look -= dt) <= 0) {
    MUS.look = 0.5; ends(A); encounterThreat(s, MUS.cb, MUS.th);
    const w = nextTier(MUS.tier, MUS.th.ratio, MUS.th.boss); if (w !== MUS.want) want(A, w); MUS.want = w; MUS.heat += (heatOf(MUS.th, MUS.cb ? MUS.cb.round : 1) - MUS.heat) * 0.35;
  }
  const c = A.ctx, now = c.currentTime; let k = 0;
  if (MUS.next < now - 0.5) MUS.next = now + 0.05; // l'onglet a dormi : on repart sans rattraper
  while (MUS.next < now + AHEAD) {
    if (MUS.step === 0 && MUS.want !== MUS.tier) setTier(A, MUS.want);
    if (!MUS.file || MUS.file.tier !== MUS.tier) {
      stepNotes(MUS.tier, MUS.bar, MUS.step, MUS.heat, MUS.ev);
      const sp = stepNotes.secPerStep(MUS.tier);
      for (const e of MUS.ev) { const f = INST[e[0]]; if (f) { f(MUS.M, MUS.bus.g, MUS.next + (e[4] || 0) * sp, e[1], e[2], Math.max(0.05, e[3] * sp)); k++; } }
    }
    MUS.next += stepNotes.secPerStep(MUS.tier);
    if (++MUS.step >= 16) { MUS.step = 0; MUS.bar++; }
  }
  MUS.played += k;
  return k;
}
