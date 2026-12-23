// www/src/hands_free.js — Ce que les mains tiennent déjà, et le geste qui leur reste (pur : 0 DOM/Three/aléa, cœur headless). Celui qui
// parle ou salue à l'ouvrage, à table ou assis ne lâche pas tout : il garde sa tenue et parle de la tête et de la main libre. L'outil est
// dans la main droite (grip.js) : c'est la gauche qui parle (« nom@l », anim_lib) ; les deux mains au manche ou sous une charge : la
// tête seule. Jambes, bassin et reins restent à la tenue (nolo, anim_flow.flowPlay) : on parle assis sans se lever, en marchant sans glisser.
import { poseOf } from './anim_graph.js';
import { GRIP, workTool } from './grip.js';

const FREE = /^(|idle|idle_breath|talk|talk_\w+|listen|listen_\w+|breath_talk|breath_listen|think|arms_crossed|hands_hips|hands_behind|hand_on_hilt)$/;
const STILL = /^(sleep|lie_|prone|pray|mourn|kneel$|beg|weep|freeze|cover_head|meditate|flee_cower|pain_|knock_|die_|death|bound|surrender|rattle_cup)/;
const LOAD = /^(carry|cradle|push_|pull_|lift_|hold_wound|shiver|drive_reins|knead|wash|row|beat_rug|pitch_hay|haul_net|stack_logs|bow_)/; // les deux bras pris sans outil
const ONE = /^(sit_eat|sit_drink|chair_eat|chair_drink|eat|drink|write|guard|hold_|torch|read|wipe_mug|pour_|seal|mend_net)/; // un couvert, une chope, une plume, une lance, une lampe dans la main droite
const HEAD = /^(nod|nod_curt|nod_slow|nod_up|shake_head|eyes_down|look_off|look_off_r)$/;
const LEFT = { spread_hands: 'open_hand', shrug: 'open_hand', shrug_small: 'open_hand', calm_hands: 'raise_hand', count_fingers: 'beat_hand', fist_shake: 'beat_hand', cheer: 'wave', wave_big: 'wave' }; // à une main
const ARM = /^(open_hand|beat_hand|point|point_way|whisper|wave|wave_low|wave_big|raise_hand|hand_heart|beckon|salute)$/; // un seul bras : la main libre peut le faire
const bare = (act) => String(act || '').split('@')[0];

// Ce que fait la tenue « act » : 'free' (debout, mains à soi), 'seat' (assis), 'work' (à l'ouvrage, en garde), 'still' (on ne le dérange pas).
export function holdsOf(act) {
  const a = bare(act); if (FREE.test(a)) return 'free'; if (STILL.test(a)) return 'still';
  return /^(sit|chair)$/.test(poseOf(a)) ? 'seat' : 'work';
}
// La tenue vraie : u.act, ou l'assise et l'appui pris par-dessus en attendant (env_touch.js, wait_anim.js) : on ne se lève pas pour une phrase.
holdsOf.now = (u, act = u.act) => { const F = u.rig && u.rig.flow, st = F && F.stance && !F.stance.out ? F.stance.D.name : ''; return /^(sit_|chair_|lean_)/.test(st) && holdsOf(act) === 'free' ? st : act; };
// Mains prises : 0 aucune, 1 la droite, 2 les deux.
export function handsOf(act) {
  const a = bare(act); if (FREE.test(a)) return 0; if (LOAD.test(a)) return 2;
  const k = workTool(a); return k ? (GRIP[k] && GRIP[k].one ? 1 : 2) : ONE.test(a) || holdsOf(a) === 'work' ? 1 : 0;
}
const load = (u) => !!(u.itS && u.itS.o); // une caisse, un panier, un seau dans les bras (hand_item.js)
// Ce qu'il porte à la main debout ou en marche : 'B' (les deux bras chargés), 'R' (houe, bâton, marteau, lame tirée, outil de l'ouvrage), 'L' (lanterne) ou ''. u : userData du corps.
fitGesture.held = (u) => { const t = u.look && u.look.tool; return load(u) ? 'B' : u.armed > 0 || (u.gripS && u.gripS.wk) || (t && t !== 'lantern') ? 'R' : t ? 'L' : ''; };
// Le geste g rendu possible par la tenue act : { g, nolo } ou null (il ne bouge pas). walk : en marche ; held : fitGesture.held.
export function fitGesture(g, act, walk, held) {
  const h = holdsOf(act); if (!g || h === 'still') return null;
  const n = handsOf(act), b = bare(g);
  if (held === 'B') return { g: HEAD.test(b) ? g : 'nod_slow', nolo: true }; // les bras chargés : la tête seule
  if (h === 'free') { // la main qui ne porte rien
    const k = held && !g.includes('@') ? LEFT[b] || b : g; return { g: walk && /^bow/.test(b) ? 'nod_slow' : held === 'R' && ARM.test(k) ? k + '@l' : k, nolo: !!walk };
  }
  if (HEAD.test(b)) return { g, nolo: true };
  if (n === 2 || /^(bow|salute|hand_heart|chin_stroke|laugh)/.test(b) && (n || /^bow/.test(b))) return { g: 'nod_slow', nolo: true };
  if (!n) return { g: b === 'fist_shake' ? 'beat_hand' : g, nolo: true };
  return { g: g.includes('@') ? g : (LEFT[b] || b) + '@l', nolo: true };
}
// Clip du corps pendant une phrase (u.talkT), l'écoute (u.lsT) ou le dialogue avec le héros (u.tkT) : debout et les mains à soi, il parle ou
// il écoute ; à l'ouvrage, à table, assis, il garde sa tenue. En dialogue il s'est tourné vers le héros : il pose l'ouvrage le temps d'en finir.
export function talkHold(u, clip) {
  const say = u.talkT > 0; if ((!say && !(u.lsT > 0) && !(u.tkT > 0)) || /^(fear|mourn|engage)$/.test(u.mood || '')) return clip;
  const h = holdsOf(holdsOf.now(u, clip)), t = u.gripS && u.gripS.wk; if (load(u)) return clip; // t : l'outil de l'ouvrage reste en main le temps d'une phrase (tool_hold.js)
  return h === 'free' || (h === 'work' && u.tkT > 0 && !/^(carry|cradle|push_|pull_|hold_|shiver)/.test(bare(clip))) ? (say ? (t ? 'breath_talk' : 'talk') : t ? 'breath_listen' : 'listen') : clip; // une charge, une plaie tenue ne se lâchent pas
}
