// www/src/audio_ear.js — Le son qui sort du téléphone est ce qu'entend le héros, en temps réel. L'oreille est sur sa tête (audio.js, à
// chaque image, là où est son corps), et un étage « oreille » se tient entre les bruits du monde (bus SFX, boucles d'intérieur,
// réverbération) et le maître : endormi ou assommé, le monde n'est plus qu'un grondement sourd ; ivre, il s'émousse. Son oreille (pluie,
// âge, tempérament, oreille fine, aux aguets : perceive.sensesOf, comme pour tout être) fait le rayon de sa bulle d'écoute : dedans, le
// surround tel quel ; dehors, très atténué (audio_space.moveSpatial, heard.heardOut). Le fond (pluie, vent, oiseaux : bus A.amb) y passe
// aussi, réduit à ce qui lui en parvient : sous un toit, une porte fermée, à l'étage, à la cave (hearing.outdoors). Il se retire pendant
// un dialogue et un combat (ambTo). Seules la musique et l'interface n'y passent pas.
import { SP } from './audio_space.js';
import { heardRange, heardMix, HEARD } from './heard.js';
import { outdoors, coverAt } from './hearing.js';
import { getNpc } from './state.js';

// amb : niveau du dehors ; loc : boucles proches (taverne, forge, feu, égout) ; talk, fight : ce qu'il en reste pendant un dialogue, un combat.
// Mesuré par lieu avec tools/pw/fond.mjs.
export const EAR_MIX = Object.freeze({ amb: 0.26, loc: 0.26, talk: 0.55, fight: 0.6 });
const P = {}, DUCK = { talk: 1, fight: 1 };

// Branche l'étage oreille vers to ; rend son entrée (passe-bas -> gain -> to).
export function createEar(A, to) {
  const c = A.ctx, lp = c.createBiquadFilter(), g = c.createGain(), o = HEARD.mix.open;
  lp.type = 'lowpass'; lp.frequency.value = o[0]; lp.Q.value = 0.4; g.gain.value = o[1]; lp.connect(g); g.connect(to);
  A.ear = { lp, g, f: o[0], v: o[1], amb: -1, hz: 18000, tau: 0 };
  return lp;
}

// Le dehors se retire (on lui parle : 'talk' ; on se bat : 'fight') ou revient.
export function ambTo(A, why, on, tau = 0.5) { DUCK[why] = on ? EAR_MIX[why] : 1; if (A.ear) A.ear.tau = tau; return DUCK[why]; }
function stepOutside(A, s) { // ce qui entre du dehors là où il se tient, fondu en 0,4 s (porte qui s'ouvre, seuil franchi)
  const e = A.ear, p = getNpc(s, s.playerIdx, P), o = outdoors(s, p.gridX, p.gridY, !!A.indoor), v = EAR_MIX.amb * DUCK.talk * DUCK.fight * o.gain, t = A.ctx.currentTime;
  SP.cover = coverAt(s, p.gridX, p.gridY); if (!A.amb || !A.amb.gain || (Math.abs(v - e.amb) < 1e-4 && o.hz === e.hz)) return;
  const tau = e.tau || 0.4; e.tau = 0; e.amb = v; A.amb.gain.setTargetAtTime(v, t, tau); if (o.hz !== e.hz && A.ambLp) { e.hz = o.hz; A.ambLp.frequency.setTargetAtTime(o.hz, t, 0.15); }
}

// 4 fois par seconde : bulle d'écoute et timbre de l'oreille du héros, fondus en 0,3 s (il s'endort, il boit, la pluie arrive).
export function stepEar(A, s) {
  if (!A.ear || !s || !(s.playerIdx >= 0)) return false;
  SP.range = heardRange(s); SP.s = s; stepOutside(A, s);
  const m = heardMix(s), e = A.ear; if (m[0] === e.f && m[1] === e.v) return false;
  e.f = m[0]; e.v = m[1];
  const t = A.ctx.currentTime; e.lp.frequency.setTargetAtTime(m[0], t, 0.3); e.g.gain.setTargetAtTime(m[1], t, 0.3);
  return true;
}
