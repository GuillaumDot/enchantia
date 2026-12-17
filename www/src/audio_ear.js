// www/src/audio_ear.js — Le son qui sort du téléphone est ce qu'entend le héros, en temps réel. L'oreille est sur sa tête (audio.js, à
// chaque image, là où est son corps), et un étage « oreille » se tient entre les bruits du monde (bus SFX, boucles d'intérieur,
// réverbération) et le maître : endormi ou assommé, le monde n'est plus qu'un grondement sourd ; ivre, il s'émousse. Son oreille (pluie,
// âge, tempérament, oreille fine, aux aguets : perceive.sensesOf, comme pour tout être) fait le rayon de sa bulle d'écoute : dedans, le
// surround tel quel ; dehors, très atténué (audio_space.moveSpatial, heard.heardOut). Le fond (pluie, vent, lieu), la musique et
// l'interface n'y passent pas.
import { SP } from './audio_space.js';
import { heardRange, heardMix, HEARD } from './heard.js';

// Branche l'étage oreille vers to ; rend son entrée (passe-bas -> gain -> to).
export function createEar(A, to) {
  const c = A.ctx, lp = c.createBiquadFilter(), g = c.createGain(), o = HEARD.mix.open;
  lp.type = 'lowpass'; lp.frequency.value = o[0]; lp.Q.value = 0.4; g.gain.value = o[1]; lp.connect(g); g.connect(to);
  A.ear = { lp, g, f: o[0], v: o[1] };
  return lp;
}

// 4 fois par seconde : bulle d'écoute et timbre de l'oreille du héros, fondus en 0,3 s (il s'endort, il boit, la pluie arrive).
export function stepEar(A, s) {
  if (!A.ear || !s || !(s.playerIdx >= 0)) return false;
  SP.range = heardRange(s);
  const m = heardMix(s), e = A.ear; if (m[0] === e.f && m[1] === e.v) return false;
  e.f = m[0]; e.v = m[1];
  const t = A.ctx.currentTime; e.lp.frequency.setTargetAtTime(m[0], t, 0.3); e.g.gain.setTargetAtTime(m[1], t, 0.3);
  return true;
}
