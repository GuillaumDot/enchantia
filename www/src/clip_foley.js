// www/src/clip_foley.js — Ce que le corps fait entendre pendant un geste, à l'instant où cela arrive (pur : 0 Three, DOM, audio, aléa).
// Les clips de la bibliothèque (clips_*.js) portent leurs instants de contact (« .56:impact ») ; ce tableau y ajoute le bruitage :
// l'étoffe qui froisse quand on s'assoit, le genou qui touche le sol, les mains qui claquent, la page qui tourne, l'esquive qui
// fend l'air, le souffle de l'effort. anim_flow.js les joint aux événements du clip ; audio_clips.js les fait entendre
// (marque « v_… » : la voix de l'être, par sa mimique). Héros et PNJ jouent les mêmes clips : ils font les mêmes bruits.
// LINK : les gestes de la PR 106 (clips_sim, clips_task, clips_flow) sont nommés ici d'avance, inertes tant qu'ils n'existent pas.
export const FOLEY = Object.freeze({
  // postures (clips_move)
  sit_down: '.25:body .7:sit', chair_sit: '.2:body .6:seat', lie_down: '.3:body .9:lie 1.2:body', sit_lie: '.3:body .6:lie',
  bed_in: '.4:seat .8:body 1.2:lie', kneel_down: '.15:body .5:knee', get_up: '.25:body .9:scuff', get_up_fast: '.25:body .9:scuff', get_up_hurt: '.35:body 1.4:knee 2.1:scuff', knock_out: '.2:body', hands_knees: '.5:v_sigh 1.5:v_sigh', go_prone: '.3:body .7:lie',
  crawl: '.35:scuff 1.1:scuff',
  // vie de tous les jours (clips_life)
  wave: '.4:body', bow: '.5:body', shrug: '.3:body', clap: '.15:clap', cheer: '.15:v_cheer', laugh: '.1:v_laugh', yawn: '.3:v_yawn',
  stretch: '.4:body 1.2:v_sigh 2:body', scratch_head: '.5:rub 1.1:rub', think: '1:v_think', warm_hands: '.6:rub 1.1:rub 1.6:rub',
  wipe_brow: '.5:wipe 1.1:v_sigh', cough: '.15:v_cough', sleep_bed: '1.8:snore', sit_warm: '1:rub', beg: '.8:v_ask', pray: '1:v_pray',
  mourn: '.3:v_sad', read: '2.5:page', read_scroll: '1:page', read_map: '1:page 4:page', dance: '.4:step 1.2:step',
  // ouvrage (clips_work : les coups d'outil y sont déjà)
  fish_cast: '.4:whoosh 1.15:plop', stir: '.3:pot .95:pot', knead: '.45:dough', milk: '.2:squirt .6:squirt', tend_fire: '.9:poke',
  wipe_mug: '.4:wipe',
  // combat (clips_fight, clips_hurt) : le coup lui-même sonne par les événements du combat, ici l'air fendu, l'appui, la douleur
  slash_back: '.2:whoosh', chop_down: '.25:whoosh', thrust: '.2:whoosh_s', stab: '.16:whoosh_s', punch_r: '.12:whoosh_s',
  kick: '.18:whoosh_s', shield_bash: '.2:body', finish_down: '.4:whoosh', block: '.12:body', dodge_back: '.08:whoosh_s .35:scuff',
  dodge_l: '.08:whoosh_s .32:scuff', taunt: '.3:v_taunt', stagger_back: '.05:v_ouch .3:scuff .6:scuff', stagger_fwd: '.05:v_ouch .3:scuff .6:scuff',
  stagger_l: '.05:v_ouch .35:scuff', hit_head: '.05:v_ouch', hit_arm_l: '.05:v_ouch', hit_leg_l: '.05:v_ouch .4:scuff', knock_down: '.05:v_ouch',
  lie_hurt: '1.5:v_moan', pain_kneel: '.2:knee .8:v_moan', burn: '.1:v_ouch', surrender: '.3:body .6:v_fear', retch: '.6:v_retch',
  hold_wound: '.5:v_moan',
  // grimpe (clips_climb)
  climb_up: '.2:grip .5:v_grunt .75:grip', climb_hang: '1:grip',
  // gestes du monde (PR 106, clips_sim)
  fist_shake: '.3:v_angry', calm_hands: '.4:v_shh', beg_mercy: '.5:v_fear', hug: '.4:body 1.6:body', cradle: '.8:v_hum', weep: '.3:v_sad',
  fist_pump: '.3:v_cheer', cover_head: '.1:v_gasp', startle: '.05:v_gasp', size_up: '.8:v_think', back_off: '.3:scuff .8:scuff',
  whisper: '.2:v_whisper', propose: '.5:knee', gasp: '.1:v_gasp', stumble: '.1:scuff .2:v_gasp .4:scuff', balance: '.4:scuff',
  edge_by: '.2:body', part_way: '.35:body', hot_hand: '.2:v_ouch', help_up: '.6:body 1.2:v_grunt', brush_off: '.42:wipe .78:wipe 1.3:wipe',
  lean_back: '.2:body', lean_side: '.2:body', lean_rail: '.2:seat',
  // tâches (PR 106, clips_task)
  push_heavy: '.3:v_grunt .6:drag', pull_drag: '.2:v_grunt .5:drag', lift_heavy: '.65:v_grunt', carry_heavy: '.9:v_grunt', strain: '.3:v_grunt',
  lift_arms: '.3:knee .9:v_grunt', lift_quick: '.5:body', carry_strain: '.6:v_grunt', set_down: '.55:knee .65:body', set_quick: '.4:body', heave_up: '.25:v_grunt', // porter à bras (clips_tote)
  crank: '.4:click .8:click 1.2:click 1.3:seat', torch_raise: '.4:whoosh_f',
  // passages (PR 106, clips_flow)
  land_hard: '.1:v_grunt', land_roll: '.5:body .9:scuff', fall_air: '.05:v_gasp', run_stop: '.1:scuff .3:scuff', hit_down: '.05:v_ouch',
  die_sit: '.6:body 1:sit', die_kneel: '.4:knee .9:lie', die_chair: '.7:seat',
  // coups et défenses par style (PR 106, clips_def) : l'air fendu avant le contact, l'appui ; le fer contre fer sonne par fight_fx (parry)
  slash_low: '.28:whoosh', thrust_low: '.28:whoosh_s', staff_swing: '.3:whoosh_f', staff_sweep: '.32:whoosh_f .6:scuff', hook_r: '.18:whoosh_s',
  body_blow: '.17:whoosh_s', duck: '.06:whoosh_s .3:scuff', slip_l: '.06:whoosh_s .28:scuff', block_high: '.12:body', block_low: '.12:body',
  parry_high: '.1:body', parry_low: '.1:body .35:scuff', hop_back: '.08:whoosh_s .42:land', adjust_belt: '.3:cloth .8:body', disarm: '.1:v_ouch',
  salute: '.3:body', beckon: '.4:body', point: '.4:body', listen_door: '.4:body',
  // enchaînements, coups du corps, jeu de jambes (clips_combo) ; l'effort sur le coup final passe par la voix (v_grunt)
  jab: '.1:whoosh_s', cross: '.14:whoosh_s .26:scuff', uppercut: '.2:whoosh_s .3:v_grunt', knee_strike: '.25:cloth', elbow_strike: '.15:whoosh_s',
  kick_round: '.28:whoosh .45:scuff', kick_low: '.2:whoosh_s .4:scuff', pommel_strike: '.16:whoosh_s', slash_rise: '.26:whoosh', stab_twin: '.15:whoosh_s .36:whoosh_s',
  lunge_thrust: '.33:whoosh_s .45:scuff', spin_slash: '.3:scuff .48:whoosh_f', overhead: '.4:whoosh_f .48:v_grunt', sweep_heavy: '.38:whoosh_f .5:scuff', staff_butt: '.2:whoosh_s',
  step_in: '.22:scuff', step_back: '.22:scuff', circle_l: '.25:scuff .5:scuff', bob_weave: '.22:whoosh_s .5:whoosh_s', feint: '.16:scuff',
  // variantes du quotidien (clips_vary)
  wave_low: '.3:body', wave_big: '.3:body', bow_deep: '.7:body', bow_curt: '.3:body', yawn_cover: '.5:v_yawn', rub_back: '.5:rub 1.5:v_sigh', stretch_back: '.6:body 1.5:v_sigh',
  scratch_neck: '.65:rub 1.15:rub', check_purse: '.6:click .85:click', adjust_collar: '.4:cloth', rub_hands: '.55:rub .8:rub 1.05:rub', chin_stroke: '1.2:v_think',
  wipe_hands: '.45:wipe 1.05:wipe', crack_knuckles: '.6:click', tap_foot: '.2:step .6:step 1:step', hop_skip: '.5:step .82:step'
});

const CACHE = new Map();
const parse = (t) => t.split(/\s+/).filter(Boolean).map((e) => { const i = e.indexOf(':'); return [+e.slice(0, i), e.slice(i + 1)]; });

// Événements [t, nom] d'un clip, bruitage compris (mir : le clip dont il est le miroir). Rend `ev` tel quel s'il n'y a rien à ajouter.
export function foleyEv(ev, name, mir) {
  let f = CACHE.get(name);
  if (f === undefined) { const t = FOLEY[name] || (mir && FOLEY[mir]) || ''; f = t ? parse(t) : null; CACHE.set(name, f); }
  if (!f) return ev || [];
  return ev && ev.length ? ev.concat(f).sort((a, b) => a[0] - b[0]) : f.slice();
}
