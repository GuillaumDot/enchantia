// www/src/anim_graph.js — Ce qui s'enchaîne avec quoi (pur : 0 Three, 0 DOM, 0 aléa). Un corps a une posture (debout, accroupi, à
// plat ventre, assis par terre, assis sur un siège, à genoux, couché, au lit, à terre) ; passer de l'une à l'autre joue un geste de
// passage (s'asseoir, se coucher, se relever…) au lieu d'un simple fondu, le même geste rejoué à l'envers pour revenir. Ce fichier dit
// aussi quel clip répond à un nom du jeu (« attack », « hit », « die »…) selon l'arme, le côté d'où vient le coup, sa force et la zone
// touchée, et combien de temps durent les fondus d'entrée et de sortie de chaque famille de gestes.
import { varyOf } from './gest_vary.js';
export const LOOPS = /^(idle|idle_breath|walk|walk_cycle|swing|limp_injured|guard|prone|sleep_curled|flee_cower|hold_lantern|forge_hammer|sit_tavern|sit_ground|carry_wounded|work_homemaker|crouch|talk)$/; // boucles livrées avec le modèle
export const HOLDS = /^(death_fall_\d|die_[a-z]+)$/; // morts : la dernière pose est tenue, le corps ne se relève plus de lui-même
export const KEEP_WALK = /^(hold_lantern|carry|carry_wounded|guard|shiver|sow|hold_wound|surrender|arms_crossed|push_heavy|pull_drag|carry_heavy|cradle|bound|weep|carry_front|carry_hug|carry_strain|carry_side|carry_shoulder|carry_sack|hands_knees)$/; // gestes du haut du corps gardés en marchant
export const CLEAR = /^(wake|get_up|get_up_fast|get_up_hurt)$/; // gestes qui finissent debout : la tenue d'avant (couché, à terre) s'efface dessous

const POSE = { sleep_turn: 'bed', sit_ground: 'sit', sit_eat: 'sit', sit_drink: 'sit', beg: 'sit', sit_warm: 'sit', sit_rest: 'sit', sit_hug: 'sit', sit_tavern: 'chair', chair_eat: 'chair', chair_drink: 'chair', sleep_curled: 'lie', sleep_bed: 'bed',
  prone: 'prone', kneel: 'kneel', pray: 'kneel', mourn: 'kneel', wash: 'kneel', butcher: 'kneel', rummage: 'kneel', tend_fire: 'kneel', pain_kneel: 'kneel', knock_down: 'down', lie_hurt: 'down', knock_out: 'down', lie_ko: 'down', milk: 'crouch',
  ground_guard: 'down', kick_up: 'down', crawl_back: 'down', beg_mercy: 'kneel', propose: 'kneel', cover_head: 'crouch', pick_lock: 'crouch', drive_reins: 'chair', write_sit: 'chair', die_chair: 'chair',
  mend_net: 'sit', sew: 'sit', fletch: 'sit', meditate: 'sit', rattle_cup: 'sit', gut_fish: 'kneel', pick_low: 'kneel', check_wheel: 'crouch' }; // gestes de métier (clips_trade)
export const poseOf = (name) => (name ? POSE[name.split('@')[0]] || (HOLDS.test(name) ? 'down' : 'stand') : 'stand'); // « nom@variante » (anim_lib) : la posture du geste d'origine

// posture de départ > posture d'arrivée : [clip de passage, sens (1 : à l'endroit, -1 : à l'envers), vitesse]
const TRANS = { 'stand>sit': ['sit_down', 1, 1], 'sit>stand': ['sit_down', -1, 1.15], 'stand>chair': ['chair_sit', 1, 1], 'chair>stand': ['chair_sit', -1, 1.1],
  'stand>lie': ['lie_down', 1, 1], 'lie>stand': ['lie_down', -1, 0.9], 'stand>bed': ['bed_in', 1, 1], 'bed>stand': ['bed_in', -1, 0.95], 'stand>kneel': ['kneel_down', 1, 1], 'kneel>stand': ['kneel_down', -1, 1.2],
  'stand>prone': ['go_prone', 1, 1], 'prone>stand': ['go_prone', -1, 1.1], 'crouch>prone': ['go_prone', 1, 1.4], 'prone>crouch': ['go_prone', -1, 1.4], 'down>stand': ['get_up', 1, 1], 'sit>lie': ['sit_lie', 1, 1], 'lie>sit': ['sit_lie', -1, 1],
  'crouch>sit': ['sit_down', 1, 1.5], 'sit>crouch': ['sit_down', -1, 1.5], 'crouch>kneel': ['kneel_down', 1, 1.6], 'kneel>crouch': ['kneel_down', -1, 1.6] };
// u.upK (fight_fx, hit_read.upOf) : se relever blessé ('hurt') ou vite ('fast') ; sinon le relevé lent.
const UP = { hurt: ['get_up_hurt', 1, 1], fast: ['get_up_fast', 1, 1] };
export function transition(from, to, has, u) {
  const t = from === to ? null : TRANS[from + '>' + to], v = t && t[0] === 'get_up' && u && UP[u.upK];
  return v && has(v[0]) ? v : t && has(t[0]) ? t : null;
}
const upName = (u) => (UP[u.upK] ? UP[u.upK][0] : null);

// Fondus [entrée, sortie] en secondes : un coup reçu claque, une attaque part vite et retombe souplement, une posture se prend sans hâte.
const FADES = [[/^(flinch|hit_|stagger|parry|block|dodge|disarm|knock_down|knock_out|topple_|startle|stumble|run_stop|land_)/, 0.07, 0.24], [/^(attack|slash|thrust|punch|kick|chop_down|shield_bash|throw|stab|bow_|jab|cross|uppercut|knee_|elbow_|pommel|lunge|spin_|overhead|sweep_|staff_|hook_|body_blow|finish_)/, 0.09, 0.26],
  [/^(wake|get_up|go_prone|lie_down|bed_in|kneel_down|chair_sit|die_|vault)/, 0.2, 0.34], [/^(sit_|sleep|prone|crouch|kneel|pray|mourn|beg|chair_|flee_cower|wash|butcher|rummage|tend_fire|lie_|death|milk|beg_mercy|propose|cover_head|pick_lock|drive_reins|write_sit|lean_)/, 0.4, 0.4]]; // les passages d'abord : « kneel_down » commence comme la tenue « kneel »
export function fadeOf(name, src) {
  let a = 0.2, b = 0.3;
  for (const f of FADES) if (f[0].test(name)) { a = f[1]; b = f[2]; break; }
  return [(src && src.in) || a, (src && src.out) || b];
}

const ATTACKS = { sword: ['attack_sword', 'slash_back', 'chop_down'], axe: ['attack_axe', 'chop_down', 'slash_back'], spear: ['attack_spear', 'thrust', 'attack_spear'], bow: ['attack_bow'], dagger: ['stab', 'slash_back'], mace: ['chop_down', 'attack_axe'], staff: ['thrust', 'chop_down', 'slash_back'], fists: ['punch_r', 'punch_l', 'punch_r', 'kick'] };
const LYING = /^(lie|bed|down|prone)$/;
const SIDE = (dir) => (dir === undefined ? 0 : Math.abs(dir) < 0.9 ? 0 : Math.abs(dir) > 2.3 ? 2 : 1); // 0 de face, 1 de côté, 2 de dos

// Nom du jeu -> clip à jouer. u : userData du corps (weapon, shield, combo, hitK force du coup 0-2, hitZone zone touchée, lift : sur un
// lit) ; has(n) : clip disponible ; pose : posture du moment (un geste se choisit autrement assis ou à genoux que debout).
export function resolve(name, dir, u, has, pose) {
  const pick = (...l) => { for (const n of l) if (n && has(n)) return n; return null; }, low = !!pose && pose !== 'stand';
  if (name === 'hit') {
    const sd = SIDE(dir), k = u.hitK | 0, z = u.hitZone, left = dir > 0;
    u.hitK = 0; u.hitZone = null;
    const zone = !z ? null : z === 'leg' || z === 'arm' ? 'hit_' + z + (left ? '_l' : '_r') : 'hit_' + z; // head, arm_l, arm_r, leg_l, leg_r
    const heavy = k >= 1 ? (sd === 0 ? 'stagger_back' : sd === 2 ? 'stagger_fwd' : left ? 'stagger_l' : 'stagger_r') : null;
    if (LYING.test(pose || '')) return pick('hit_down', 'flinch_front'); // à terre ou couché : le buste se cabre, les jambes restent
    return pick(k >= 2 ? heavy : null, zone, heavy, sd === 0 ? 'flinch_front' : sd === 2 ? 'flinch_back' : 'flinch_side');
  }
  if (name === 'die') { // on meurt là où l'on est : assis, attablé, à genoux, couché (« still » : on ne bouge plus)
    if (LYING.test(pose || '')) return 'still';
    const sd = SIDE(dir), low = pose === 'sit' ? 'die_sit' : pose === 'chair' ? 'die_chair' : pose === 'kneel' || pose === 'crouch' ? 'die_kneel' : null;
    return pick(low, sd === 0 ? 'death_fall_1' : sd === 2 ? 'death_fall_2' : 'death_fall_3', 'death_fall_1');
  }
  if (/^attack(_|$)/.test(name)) {
    if (u.strike) { const n = u.strike; u.strike = null; if (has(n)) return n; } // coup imposé par la situation (achever un homme à terre)
    const w = u.weapon || (u.look && u.look.tool === 'dagger' ? 'dagger' : u.look && u.look.tool === 'mace' ? 'mace' : u.look && u.look.tool === 'staff' && u.fight ? 'staff' : name === 'attack' ? 'fists' : name.slice(7)), l = ATTACKS[w] || ATTACKS.sword;
    u.combo = ((u.combo | 0) + 1) % l.length; // les coups s'enchaînent sans se répéter
    return pick(l[u.combo], l[0], name, 'attack_sword');
  }
  if (name === 'dodge') return pick(dir === undefined || Math.abs(dir) < 0.6 || Math.abs(dir) > 2.5 ? 'dodge_back' : dir > 0 ? 'dodge_r' : 'dodge_l', 'parry'); // on s'efface à l'opposé du coup
  if (name === 'parry') return pick(u.shield ? 'block' : null, 'parry', 'block');
  if (name === 'down' || name === 'fall') return LYING.test(pose || '') ? pick(u.koV ? 'lie_ko' : null, 'hit_down') : pick(pose === 'kneel' || pose === 'crouch' ? 'topple_kneel' : pose === 'sit' || pose === 'chair' ? 'topple_sit' : null, u.koV ? 'knock_out' : null, 'knock_down', 'death_fall_1'); // assommé (u.koV) : sans réflexe
  if (name === 'slip') return pick('stagger_back', 'flinch_front');
  if (name === 'get_up') return pick(upName(u), 'get_up');
  if (name === 'wake') return pose === 'down' ? pick(upName(u), 'get_up', 'wake') : low && pose !== 'lie' && pose !== 'prone' ? 'idle' : pick('wake'); // assis, à genoux, au lit : le geste de passage à l'envers
  if (name === 'eat') return pick(pose === 'sit' ? 'sit_eat' : pose === 'chair' ? 'chair_eat' : low ? 'bite' : 'eat', 'bite', 'drink_potion');
  if (name === 'drink') return pick(pose === 'sit' ? 'sit_drink' : pose === 'chair' ? 'chair_drink' : null, 'drink_potion');
  if (name === 'pickup' || name === 'place') return pick(low ? 'pickup_low' : 'pickup', 'loot_chest');
  if (name === 'sleep_curled' || name === 'sleep') return pick(u.lift > 0.3 ? 'sleep_bed' : null, 'sleep_curled'); // sur un lit : sur le dos
  if (name === 'cast') return pick('cast_spell'); if (name === 'sit') return pick('sit_tavern');
  if (name === 'walk' || name === 'limp' || name === 'limp_injured' || name === 'walk_cycle') return 'walk';
  if (name === 'idle' || name === 'idle_breath') return 'idle';
  return has(name) ? varyOf(name, u, has) : null; // chacun sa façon : âge, métier, richesse, tempérament (gest_vary.js)
}
// Tenue perdue : on veut le voir assis ou couché (want) et plus rien ne le tient ainsi, ni geste en cours : à relancer (anim3d.autoLocomotion).
const HELD = /^(chair|sit|bed|lie)$/;
poseOf.lost = (F, want) => !!F && !F.act && !F.pend && !F.dead && HELD.test(poseOf(want)) && !(F.stance && !F.stance.out && HELD.test(F.stance.D.pose));
// Gestes qui demandent d'être debout : pris assis, à genoux ou couché, le corps se relève d'abord (anim_flow.js), puis frappe.
poseOf.rise = /^(attack_\w+|slash_\w+|chop_down|thrust|stab|stab_twin|punch_[lr]|kick|kick_(?!up)\w+|jab|cross|uppercut|knee_strike|elbow_strike|pommel_strike|lunge_thrust|spin_slash|overhead|sweep_heavy|staff_butt|shield_bash|throw|dodge_\w+|war_cry|taunt|finish_\w+|draw|push|strain|hug|vault|bow|handshake|back_off|ward_off|flourish|fist_shake|ring_bell|post_notice)$/;
