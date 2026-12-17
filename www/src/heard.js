// www/src/heard.js — Ce que le héros entend, pour le montrer (pur, 0 DOM/Three/aléa). Chaque son posé dans le monde (audio_space.spatialIn)
// est d'une famille : pas et gestes (0), danger : coups, flèches, sorts, cris de douleur ou d'alarme, bêtes qui chassent (1), voix (2) ;
// les ambiances (vent, oiseaux, loups lointains placés au hasard autour de l'oreille) et l'interface ne se montrent pas (-1). La portée
// suit l'oreille du héros (perceive.sensesOf, même règle que pour tout être) : la pluie couvre, l'ivresse et l'âge assourdissent, l'oreille
// fine porte loin, le sommeil la ferme. vfx_heard.js dessine les ondes ; rien n'est sauvegardé.
import { sensesOf, SENSE } from './perceive.js';

// far : portée d'une oreille ordinaire (m) ; arc : au-delà, un arc aux pieds du héros montre d'où vient le son ; occ : au-dessus, le son
// traverse un mur (onde en pointillés, arc aussi) ; gap : secondes entre deux ondes d'une même source par famille ; rate : ondes par seconde.
export const HEARD = Object.freeze({ far: 42, near: 0.9, arc: 11, occ: 0.35, min: 0.08, gap: [0.9, 0.3, 1.4], rate: 8, ears: [0, 1.6] });

const HIDE = /^(ui_|mus_|amb_|nat_|quest_|sleep|forge$|coin$|syn_(dawn|mat_coin|equip_cloth|pickup))/;
const DANGER = /^(hit|crit|clash|parry|miss$|block_shield|arrow_impact|bow_|spell_|grisou|trap|wood_shatter|syn_(gash|swing|wail|thud|crack|sting)|npc_[fm]_(pain|alert)|vo_(alarm|halt|fear|ouch)_|beast_(wolf|bear|boar|hound|wyrm))/;
const VOICE = /^(vo_|npc_|syn_babble|chat)/;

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
