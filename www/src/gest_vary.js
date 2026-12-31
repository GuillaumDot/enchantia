// www/src/gest_vary.js — Quelle variante d'un geste fait cet être-là (pur : 0 Three, 0 DOM, 0 aléa). anim_graph.resolve passe ici
// chaque geste demandé par son nom (saluer, hocher, s'incliner, bâiller, hausser les épaules, attendre bras croisés, petits gestes
// d'attente) ; le port de l'être (u.bear, bearing.js) dit lequel : le vieux salue bas et se tient les reins, le riche lève la main
// sans l'agiter et couvre son bâillement, le dévot s'incline jusqu'à la taille, le soldat pose la main sur la garde, l'artisan
// s'essuie les mains, le rustre fait craquer ses doigts, l'enfant trépigne. Les petits gestes d'attente de fidgetFor (gesture.js)
// cèdent une fois sur deux à ceux du profil (jamais une tenue en boucle : le petit geste finit) ; le tempérament ajoute les siens (le méfiant regarde derrière lui, le rêveur le ciel,
// le sanguin tape du pied). Une variante absente du modèle : le geste d'origine. Puis chaque geste du quotidien, du métier ou d'une
// tâche se joue à la main de l'être (le gaucher en miroir, quand le geste n'a pas d'objet dans la main droite) et à son ampleur (le
// sanguin, le jeune y met tout le buste, le vieux, le timide le retient) : « nom@f », cuit par anim_lib.js.
import { WORK } from './clips_work.js';
import { LIFE } from './clips_life.js';
import { SIM } from './clips_sim.js';
import { TASK } from './clips_task.js';
import { VARY_CLIPS } from './clips_vary.js';
import { TRADE_CLIPS } from './clips_trade.js';
import { TALK_CLIPS } from './clips_talk.js';
import { quirkAt } from './hands_calm.js';
const BY = {
  wave: (b) => (b.prof === 'old' || b.prof === 'poor' || b.tmp === 'shy' ? 'wave_low' : b.prof === 'rich' || b.tmp === 'proud' ? 'raise_hand' : b.prof === 'child' || b.tmp === 'jolly' || b.tmp === 'hot' ? 'wave_big' : b.sd < 0.35 ? 'wave_low' : null),
  nod: (b) => (b.prof === 'rich' || b.prof === 'soldier' || b.tmp === 'proud' ? 'nod_curt' : b.prof === 'old' || b.tmp === 'shy' ? 'nod_slow' : b.sd > 0.7 ? 'nod_slow' : null),
  bow: (b) => (b.prof === 'rich' || b.tmp === 'proud' ? 'bow_curt' : b.prof === 'poor' || b.prof === 'scholar' || b.prof === 'old' || b.tmp === 'shy' ? 'bow_deep' : null),
  yawn: (b) => (b.prof === 'rich' || b.prof === 'scholar' || b.prof === 'old' || b.tmp === 'proud' ? 'yawn_cover' : null),
  shrug: (b) => (b.prof === 'old' || b.tmp === 'shy' || b.tmp === 'dreamy' ? 'shrug_small' : null),
  arms_crossed: (b) => (b.prof === 'scholar' || b.prof === 'rich' ? 'hands_behind' : b.prof === 'soldier' && b.sd > 0.5 ? 'hand_on_hilt' : null),
  hands_hips: (b) => (b.armed && b.sd > 0.4 ? 'hand_on_hilt' : b.prof === 'scholar' ? 'hands_behind' : null),
  cheer: (b) => (b.prof === 'old' || b.prof === 'rich' ? 'clap' : null),
  talk: (b) => (b.prof === 'child' || b.tmp === 'hot' || b.tmp === 'jolly' ? 'talk_open' : b.prof === 'old' || b.tmp === 'shy' || b.tmp === 'dreamy' ? 'talk_close' : b.prof === 'rich' || b.prof === 'soldier' || b.prof === 'rough' || b.tmp === 'proud' ? 'talk_hip' : b.prof === 'poor' ? 'talk_close' : b.sd < 0.3 ? 'talk_open' : b.sd < 0.55 ? 'talk_hip' : b.sd < 0.75 ? 'talk_close' : null), // parler : mains ouvertes, main sur la hanche, bras près du corps (clips_talk.js)
  listen: (b) => (b.prof === 'rich' || b.prof === 'soldier' || b.tmp === 'proud' || b.tmp === 'wary' || (b.prof !== 'old' && b.prof !== 'child' && b.tmp !== 'shy' && b.sd > 0.6) ? 'listen_cross' : null)
};
const FIDGET = /^(look_around|scratch_head|stretch|shrug)$/;
const PROF = { old: ['rub_back', 'stretch_back', 'scratch_neck'], rich: ['check_purse', 'adjust_collar', 'rub_hands'], scholar: ['chin_stroke', 'adjust_collar', 'gaze_up'],
  soldier: ['crack_neck', 'look_back', 'adjust_collar'], worker: ['wipe_hands', 'stretch_back', 'crack_knuckles'], rough: ['crack_knuckles', 'spit', 'crack_neck'],
  poor: ['rub_hands', 'scratch_neck', 'check_purse'], child: ['tap_foot', 'hop_skip', 'scratch_head'] };
const TEMPER = { wary: 'look_back', dreamy: 'gaze_up', hot: 'tap_foot', jolly: 'hop_skip' };

// name : geste demandé ; u : userData du corps (u.bear, u.vk compteur) ; has(n) : clip présent. Rend le nom à jouer.
export function varyOf(name, u, has) {
  const b = u && u.bear; if (!b) return name;
  if (name.endsWith('@l')) return left(name.slice(0, -2), b, has); // demandé de la main gauche (la droite est prise, hands_free.js)
  const t0 = u.look && u.look.tool, tool = (name === 'talk' || name === 'listen') && (u.armed > 0 || (t0 && t0 !== 'lantern') ? name + '_tool' : t0 ? name : ''); // houe, bâton en main : l'autre main parle (lanterne à gauche : « talk », de la droite)
  let v = tool || (BY[name] ? BY[name](b) : null);
  if (!v && FIDGET.test(name)) {
    const k = (u.vk = ((u.vk | 0) + 1) & 1023), L = PROF[b.prof], t = TEMPER[b.tmp] && b.prof !== 'old' ? TEMPER[b.tmp] : null; // le vieux ne sautille pas
    const pick = quirkAt(k + ((b.sd * 97) | 0)); // rarement le sien, plus rarement son tempérament (hands_calm.js) : le reste du temps, les mains le long du corps
    v = pick === 1 && L ? L[(k + ((b.sd * 13) | 0)) % L.length] : pick === 2 && t ? t : null;
  }
  return handed(v && has(v) ? v : name, b, has);
}

// Main et ampleur : catalogue bâti au premier usage (tous les gestes hors combat, chutes, allures et passages)
const NOMIR = /^(eat|sit_eat|sit_drink|chair_|drink|read|write|seal|hold_|torch|light_|hand_on_hilt|salute|handshake|sheathe|draw|don_|filch|raise_blade|invoke|ward_off|check_purse|shrug|clap$|hands_|shiver$|sit_(warm|rest)$|calm_hands|balance$|lean_rail|adjust_collar|spread_hands)/;
let MIR = null, AMPL = null;
function cat() {
  MIR = new Set(); AMPL = new Set();
  for (const F of [LIFE, SIM, VARY_CLIPS, TALK_CLIPS]) for (const k in F) if (!NOMIR.test(k) && /(ua|fa|ha)[LR]:/.test((F[F[k].mir] || F[k]).k || '')) MIR.add(k); // un geste d'un seul bras
  for (const F of [WORK, LIFE, SIM, TASK, VARY_CLIPS, TRADE_CLIPS, TALK_CLIPS]) for (const k in F) AMPL.add(k);
}
varyOf.mir = (n) => { if (!MIR) cat(); return MIR.has(n); }; // un gaucher le fait de l'autre main : un geste des deux bras n'a rien à changer (NOMIR)
function handed(name, b, has) {
  if (!b || !name || name.includes('@')) return name;
  if (!MIR) cat();
  const f = (b.hand === 'l' && MIR.has(name) ? 'l' : '') + (b.amp && AMPL.has(name) ? b.amp : '');
  return f && has(name + '@' + f) ? name + '@' + f : name;
}
function left(q, b, has) { // sa façon à lui, de cette main-là
  if (!MIR) cat();
  const v = BY[q] ? BY[q](b) : null, m = (v && MIR.has(v) && has(v + '@l') ? v : q) + '@l'; return b.amp && AMPL.has(m.slice(0, -2)) && has(m + b.amp) ? m + b.amp : m;
}
varyOf.handed = handed; // aide des tests : la main et l'ampleur seules
