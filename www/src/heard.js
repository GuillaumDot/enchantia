// www/src/heard.js — Ce que le héros entend (pur, 0 DOM/Three/aléa). Le son qui sort du téléphone est ce qu'il entend, en temps réel :
// une bulle d'écoute autour de lui, dont le rayon suit son oreille (perceive.sensesOf, même règle que pour tout être : la pluie couvre,
// l'ivresse et l'âge assourdissent, l'oreille fine porte loin, le sommeil la ferme) ; dedans, le son en surround tel quel ; dehors, en
// surround aussi mais très atténué et sourd (heardOut) ; endormi ou ivre, le monde s'étouffe (heardMix). Chaque son posé dans le monde (audio_space.spatialIn) est d'une famille : pas et gestes (0), danger : coups, flèches, sorts,
// cris de douleur ou d'alarme, bêtes qui chassent (1), voix (2) ; ambiances et interface (-1). Les ondes (vfx_heard.js) ne se montrent
// qu'à l'affût : accroupi, couché, à pas de loup ou traqué (heardShown). Rien n'est sauvegardé.
import { sensesOf, SENSE, hiding } from './perceive.js';
import { getNpc } from './state.js';
import { MATH_CAPS } from './data_world.js';

// far : rayon de la bulle d'écoute d'une oreille ordinaire (m) ; edge : bord de la bulle (fondu, en rayons) ; out : [gain, passe-bas Hz]
// d'un son hors de la bulle ; arc : au-delà, un arc aux pieds du héros montre d'où vient le son ; occ : au-dessus, le son
// traverse un mur (onde en pointillés, arc aussi) ; gap : secondes entre deux ondes d'une même source par famille ; rate : ondes par seconde ;
// deaf : même sourd ou endormi, ce qui sonne à ces mètres passe ; mix : [passe-bas Hz, gain] de l'oreille ; chase : ST.CHASE de threat.js.
export const HEARD = Object.freeze({ far: 24, edge: [0.85, 1.15], out: [0.15, 1400], near: 0.9, arc: 11, occ: 0.35, min: 0.08, gap: [0.9, 0.3, 1.4], rate: 8, ears: [0, 1.6], deaf: 6, chase: 3,
  mix: Object.freeze({ open: [20000, 1], sleep: [500, 0.35], drunk: [3200, 0.85] }) });
const FL = MATH_CAPS.FLAGS, NP = {}, MIX = [20000, 1];

const HIDE = /^(ui_|mus_|amb_|nat_|quest_|sleep|forge$|coin$|syn_(dawn|mat_coin|equip_cloth|pickup))/;
const DANGER = /^(hit|crit|clash|parry|miss$|block_shield|arrow_impact|bow_|spell_|grisou|trap|wood_shatter|syn_(gash|swing|wail|thud|crack|sting)|vo_(alarm|halt|fear|ouch|pain|oldpain|attack|death)_|beast_(wolf|bear|boar|hound|wyrm|lynx|ghoul|eel)|beast_[a-z]+_attack)/;
const VOICE = /^(vo_|vp_|syn_(babble|baby|sob|giggle)|chat)/;

// Famille d'un son d'après sa clé (variante '@1.4' comprise) : -1 rien à montrer, 0 pas/geste, 1 danger, 2 voix.
export function heardKind(key) {
  const k = String(key || ''), at = k.indexOf('@'), b = at > 0 ? k.slice(0, at) : k;
  if (!b || HIDE.test(b)) return -1;
  return DANGER.test(b) ? 1 : VOICE.test(b) ? 2 : 0;
}

// Portée d'écoute du héros en mètres (0 : il n'entend rien, endormi par exemple).
export function heardRange(s) {
  if (!s || !(s.playerIdx >= 0)) return 0;
  const ear = sensesOf(s, s.playerIdx).ear / SENSE.human[2];
  return HEARD.far * Math.max(HEARD.ears[0], Math.min(HEARD.ears[1], ear));
}

// Force de l'onde (0..1) d'un son de volume effectif vol (après murs et vent) à d mètres, entendu jusqu'à range mètres ; 0 : rien.
export function heardStrength(vol, d, range) {
  if (!(range > 0) || d < HEARD.near || d > range || vol < HEARD.min) return 0;
  const v = Math.min(1, vol * 1.4 / (1 + d * 0.08)) * (1 - Math.max(0, d / range - 0.7) / 0.3 * 0.6);
  return v < 0.06 ? 0 : v;
}

// Hors de la bulle d'écoute (rayon range, au moins deaf) : 0 dedans, 1 dehors, fondu sur le bord. audio_space y baisse le son à out[0]
// et l'étouffe vers out[1] Hz, sans quitter le surround.
export function heardOut(d, range) {
  const r = Math.max(HEARD.deaf, range), a = r * HEARD.edge[0], b = r * HEARD.edge[1];
  return d <= a ? 0 : d >= b ? 1 : (d - a) / (b - a);
}

// Timbre de l'oreille du héros [passe-bas Hz, gain] (tableau réutilisé) : endormi (ou assommé), le monde n'est qu'un grondement sourd.
export function heardMix(s) {
  const n = getNpc(s, s.playerIdx, NP), M = HEARD.mix, r = (n.bitFlags | 0) & FL.ASLEEP ? M.sleep : (n.intox | 0) > 100 ? M.drunk : M.open;
  MIX[0] = r[0]; MIX[1] = r[1]; return MIX;
}

// Les ondes se montrent-elles ? À l'affût seulement : accroupi, couché, à pas de loup (perceive.hiding), ou traqué par une menace.
export function heardShown(s) {
  if (!s || !(s.playerIdx >= 0)) return false;
  if (hiding(s, s.playerIdx, getNpc(s, s.playerIdx, NP))) return true;
  if (s.th) for (const k in s.th) if ((s.th[k].st | 0) >= HEARD.chase) return true;
  return false;
}
