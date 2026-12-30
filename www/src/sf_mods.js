// www/src/sf_mods.js — Le Souffle, 2 : l'élan, et ce que le geste d'en face fait au coup (pur, 0 DOM/Three/aléa). Le moteur du combat ne
// change pas (combat.js : armes, armures, blessures) : sfMods y ajoute, à la fin de l'aperçu, le geste choisi (act.sf), la réponse de
// l'autre (MEET) et l'élan des deux. Avant que tout parte, l'aperçu du héros ne compte que ce qu'il a lu sur le corps d'en face
// (sf_read.js) : bien lire se voit aux chances affichées, se laisser tromper aussi. Rien n'est sauvegardé (s.combat).
//   cb.br  = { n, ph: 'read' | 'play', A: { être: geste du souffle }, t, rd: { être: ce que le héros a lu } }
//   cb.el  = { être: élan, de -5 (ébranlé) à +5 (plein élan : coup décisif) }   cb.hb = { être: ses derniers gestes }
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { MOVES, ATT, meet } from './sf_moves.js';
import { guarding } from './combat_env.js'; import { guardUp } from './guard_up.js'; import { armOf } from './combat_body.js';

const C = MATH_CAPS, FL = C.FLAGS, N = {};
// élan : bornes, précision et dégâts par cran (à l'attaquant ; ce que perd le défenseur ébranlé), geste habituel retenu, riposte
export const ELAN = Object.freeze({ max: 5, fin: 4, all: 0.88, hit: 2, dmg: 0.05, foe: 1.5, keep: 6, react: Object.freeze({ rip: 1.1, two: 0.7, swp: 1.1, opp: 0.9, watch: 1.1 }), words: ['Ébranlé', 'Bousculé', 'Sur les talons', 'À l\'équilibre', 'En jambes', 'L\'élan pour vous', 'Plein élan'] });
const heft = (ap) => (3.2 / Math.max(2, ap || 3)) ** 0.5; // un seul geste par souffle : l'arme vive et la lourde s'y retrouvent
const clamp = (lo, hi, v) => (v < lo ? lo : v > hi ? hi : v);

export const breathOf = (s) => (s && s.combat && s.combat.br) || null;
export const elanOf = (s, i) => { const e = s.combat && s.combat.el; return (e && e[i]) | 0; };
export const elanWord = (v) => ELAN.words[v <= -5 ? 0 : v <= -3 ? 1 : v < 0 ? 2 : v === 0 ? 3 : v < 3 ? 4 : v < 5 ? 5 : 6];
// L'élan de i bouge de v (why : mot court pour le journal et l'écran). Rend le nouvel élan.
export function addElan(s, i, v, why = '') {
  const cb = s.combat; if (!cb || !v || !(i >= 0)) return 0; const E = cb.el || (cb.el = {}), a = E[i] | 0, b = clamp(-ELAN.max, ELAN.max, a + v);
  if (b !== a) { E[i] = b; s.events.push({ t: 'sf_elan', idx: i, v: b, d: b - a, why, tick: s.tick }); }
  return b;
}
// Ce que i a joué ces derniers souffles (le plus récent à la fin) : l'autre s'y fie (sf_mind.js).
export function habit(s, i, k) { const cb = s.combat, H = cb.hb || (cb.hb = {}), L = H[i] || (H[i] = []); if (k) { L.push(k); if (L.length > ELAN.keep) L.shift(); } return L; }

// Le geste de i ce souffle, tel que me le connaît : le vrai pendant l'action ; avant, ce que le héros a lu, et rien pour les autres.
export function replyOf(s, me, i) {
  const br = breathOf(s); if (!br) return ''; const A = br.A[i];
  if (br.ph === 'play') return A && !A.cut && !A.off ? A.k : A && A.cut ? 'wait' : '';
  if (me !== s.playerIdx) return ''; const r = br.rd && br.rd[i]; return r && r.lvl >= 2 ? r.k : '';
}
// Le geste d'un coup : dit par l'acte, sinon celui du souffle ; une réaction (riposte, coup d'opportunité) est un coup vif sans réponse.
export function moveOf(s, a, act) {
  if (act.react) return 'quick'; if (act.sf && MOVES[act.sf]) return act.sf; const br = breathOf(s), A = br && br.A[a];
  return A && ATT[A.k] && br.ph === 'play' ? A.k : act.kind === 'shove' ? 'shove' : act.kind === 'throw' ? 'shoot' : 'strike';
}

// Fin de l'aperçu d'un coup (combat.previewAction) : geste, réponse, élan. res : { hit, min, max, ap, notes }.
export function sfMods(s, a, t, act, res) {
  const br = breathOf(s); if (!br || res.reason === 'range' || res.reason === 'sight') return res;
  const k = moveOf(s, a, act), m = MOVES[k], d = act.react ? '' : replyOf(s, a, t), r = meet(k, d), ea = elanOf(s, a), et = elanOf(s, t);
  let mul = (act.react ? ELAN.react[act.react] || 1 : m.dmg) * heft(armOf(s, a).ap) * ELAN.all * r.dmg * (1 + ea * ELAN.dmg), hit = m.hit + r.hit + ea * ELAN.hit + Math.max(0, -et) * ELAN.foe;
  if (d === 'guard' && !guarding(s, t)) hit -= guardUp(s, t).pen; // garde lue, pas encore levée : l'aperçu en tient compte
  const A = br.A[a]; if (br.ph === 'play' && A && A.press) { hit += 6 * A.press; mul *= 1 + 0.1 * A.press; } // l'appui juste au contact (facultatif) : 1 bon, 2 parfait
  res.hit = clamp(C.ACC_MIN, C.ACC_MAX, Math.round(res.hit + hit));
  if (res.max > 0) { res.min = Math.max(1, Math.round(res.min * mul)); res.max = Math.max(res.min, Math.round(res.max * mul)); }
  if (!act.react) res.ap += m.ap; res.mv = k; res.vsd = d;
  if (r.w && res.notes) res.notes.push(`${r.w} ${r.hit >= 0 ? '+' : '−'}${Math.abs(r.hit)}`);
  if (ea && res.notes) res.notes.push(`Élan ${ea > 0 ? '+' : '−'}${Math.abs(ea * ELAN.hit)}`);
  return res;
}
// Pousser, lancer une pierre : mêmes règles, sans toucher aux dégâts du décor (combat_env.envPreview).
sfMods.env = function (s, a, act, res) {
  if (!breathOf(s) || !(act.kind === 'shove' || act.kind === 'throw') || !(res.hit > 0)) return res;
  const mn = res.min, mx = res.max; sfMods(s, a, act.targetIdx, act, res); if (act.kind === 'shove') { res.min = mn; res.max = mx; } return res;
};

// Qui est debout, dans la mêlée et maître de ses gestes ?
export const canAct = (s, i) => { const cb = s.combat, n = getNpc(s, i, N); return !!(n.bitFlags & FL.ALIVE) && !(cb.ko && cb.ko[i] > cb.round) && !(cb.br && cb.br.off && cb.br.off[i]); };
