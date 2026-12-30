// www/src/gest_events.js — Ce que le corps fait quand le monde parle (pur : ni rendu, ni page, ni aléa). Un événement du cœur donne une liste
// d'ordres de geste ; anim_sim.js les joue sur les êtres présents à l'écran. Héros et PNJ sont traités pareil : celui qui apprend se tourne
// vers le maître et hoche la tête, le garde qui donne l'alerte crie la main en porte-voix, celui dont le toit s'effondre se protège la tête.
// Ordre : { i: indice de l'être | at: [x, y, r] (les gens à r m de la case x, y), c: 'clip' ou 'clip|repli', o: options du clip,
//          f: indice vers qui se tourner, fc: [x, y] case vers où se tourner, act: 1 (le geste occupe le corps), cd: secondes avant
//          de rejouer ce geste sur le même être, brace: force du rattrapage (main au mur, à l'épaule du voisin), by: d'où vient la poussée,
//          door: [x, y] (la main pousse la porte), stg: 0|1 vers d: [dx, dy] (il titube à vrais pas), pa: 'down'|'wake' (il tombe, il se relève), late: secondes d'attente avant le geste }.
// Les événements des fils voisins (grimpe, charrettes, serrures, guet, écrits, fantômes…) sont lus avec leurs champs de main v21.22 ;
// ceux du fil Rangs (knack_up, fumble) attendent sa fusion : sans eux rien ne part.
import { barGest } from './bar_say.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js'; import { crowdGest } from './crowd_say.js';
import { hitForce } from './gesture.js';
import { mootGestures } from './gest_moot.js'; import { ostGest } from './ost_pose.js';

const FL = MATH_CAPS.FLAGS, N = {};
const G = (i, c, o, f, more) => Object.assign({ i, c, o: o || null, f: f === undefined ? -1 : f }, more || null);
const ok = (i) => typeof i === 'number' && i >= 0;
const SQUAD = { follow: 'beckon', hold: 'halt', goto: 'point', attack: 'point', defend: 'beckon', retreat: 'call_out', camp: 'beckon', healme: 'beckon', eat: 'beckon', up: 'beckon' };
const LOCK = { cry: 'call_out', fail: 'shake_head', picked: 'nod', woken: 'startle', locked: 'shrug' };
const HAIL_ANS = { pay: 'give', haggle: 'shrug', poor: 'shake_head', plead: 'beg_mercy', warn: 'call_out', defy: 'fist_shake' }; // sommation d'un brigand (hail.js)
const HAIL_RE = { take: 'take', accept: 'take', strip: 'take', search: 'take', spare: 'shrug', mock: 'laugh', back: 'back_off', insist: 'point', attack: 'war_cry', chase: 'point' };
const FLAG_G = { yes: 'nod', no: 'shake_head', rush: 'whip_reins', do: 'point' }, FLAG_CALL = { check: 'halt', beg: 'beg_mercy' }; // une charrette qu'on arrête (cart_flag.js)
const FIST = ['jab', 'punch_r', 'hook_r', 'jab', 'uppercut'];
const WARD = { alarm: 'call_out', challenge: 'halt', doubt: 'size_up', woken: 'startle', spot: 'point', see: 'size_up', chat: 'nod' }; // ward.js, ward_watch.js : les autres sortes (tir, chute, fonds) n'ont pas de geste ici

// Les deux êtres d'un échange se font face et font chacun leur geste. Ce qui se passe de main à main (marché, don, soin, leçon, embauche) : duo.js.
function pair(a, ca, b, cb, oa, ob) { const r = []; if (ok(a)) r.push(G(a, ca, oa, b)); if (ok(b)) r.push(G(b, cb, ob, a)); return r; }

// Ordres de geste d'un événement (tableau vide s'il ne dit rien au corps). P : indice du héros.
export function simGestures(e, s, P = s.playerIdx) {
  const t = e.t, i = e.idx;
  switch (t) {
    case 'moot': return mootGestures(e, s); // la place publique : qui parle, comment la foule répond
    // --- le corps encaisse : main au mur ou à l'épaule du voisin (env_touch.braceFor) ---
    case 'hit': { if (!e.dmg || !ok(e.d)) return []; const k = hitForce(e.dmg, getNpc(s, e.d, N).maxHp, e.crit);
      return k >= 1.1 ? [{ i: e.d, brace: Math.min(2, k), by: e.a }] : []; }
    case 'shove': return e.ok && ok(e.d) ? [{ i: e.d, brace: 1.3, by: e.a }] : [];
    case 'fray': return e.k === 'start' ? pair(e.a, 'fist_shake', e.b, 'guard_box') : e.k === 'hit' ? [G(e.a, FIST[e.n % FIST.length] + '|attack', null, e.d), G(e.d, 'stagger_back|hit', null, e.a, { late: 0.18 }), { i: e.d, brace: 1.2, by: e.a }] // rixe entre bourgs (amity_fray.js)
      : e.k === 'part' ? [G(e.by, 'halt', null, e.a, { cd: 4 })] : e.k === 'end' && !e.far && ok(e.lose) && !e.down ? [G(e.lose, 'back_off|step_back', null, e.win)] : [];
    case 'bar': { const g = barGest(e); return g && ok(i) && i !== P ? [G(i, g[0], null, g[1], { cd: 6, late: e.how === 'aid' || e.how === 'no' ? 0.8 : 0 })] : []; } // devant un obstacle (bar_act.js)
    case 'nudge': return !ok(i) ? [] : [{ i, brace: e.how === 'swap' ? 0.5 : 0.7, by: e.by }].concat(/^(past|swap)$/.test(e.how) && ok(e.by) ? [G(e.by, 'edge_by', null, -1, { cd: 2.5 })] : e.how === 'aside' && !e.run && ok(e.by) ? [G(e.by, 'part_way', null, -1, { cd: 3 })] : []); // il écarte du plat de la main ; il passe de profil, épaule contre épaule
    case 'tumble': { const d = [e.dx, e.dy], k = e.how; if (!ok(i)) return []; // l'équilibre (balance.js) : il vacille, se reprend d'un pas, s'agrippe, tombe, se relève
      return k === 'fall' ? [{ i, pa: 'down' }] : k === 'up' ? [{ i, pa: 'wake' }, G(i, 'brush_off', null, -1, { cd: 5, late: 2.4 })] : k === 'grab' ? [G(i, 'stumble', null, -1, { cd: 2 }), { i, stg: 1, d }, { i, brace: 1.3, by: e.by }]
        : k === 'step' ? [G(i, 'stumble', null, -1, { cd: 2 }), { i, stg: 1, d }] : [{ i, stg: 0, d }, { i, brace: 0.5, by: e.by }]; }
    case 'jostle': case 'giveway': case 'fright': case 'throng': case 'uphand': return ok(i) ? crowdGest(e, hash2D(i, e.tick | 0, 0x3c7) >>> 0, G).filter((q) => q.f === undefined || q.f < 0 || ok(q.f)) : []; // la foule (crowd_say.js)
    case 'trace': return ok(i) && /^(mug|bone)$/.test(e.k) ? [G(i, 'set_one', null, -1, { cd: 3, fc: [e.x, e.y] })] : []; // il pose sa chope vide là où il est (traces.js)
    case 'tidy': return ok(i) && e.how === 'take' ? [G(i, e.k === 'mug' && e.in ? 'take' : 'pickup_low', null, -1, { cd: 2, fc: [e.x, e.y] })] : [];
    case 'slip': return ok(i) ? [G(i, 'stumble', null, -1, { cd: 3 }), { i, brace: 0.9, by: -1 }] : [];
    case 'door': return e.open && e.x !== undefined ? [{ door: [e.x, e.y] }] : [];
    // --- alerte, ordres, guet ---
    case 'alarm': return ok(i) ? [G(i, e.kind === 'dread' ? 'gasp' : 'call_out', null, e.by, { cd: 8 })] : [];
    case 'halt': return ok(i) ? [G(i, 'halt', null, P, { cd: 6 })] : [];
    case 'squad_order': { const r = [G(P, SQUAD[e.k] || 'point', null, -1, { cd: 1.5 })];
      for (const w of (e.who || []).slice(0, 4)) r.push(G(w, 'nod', null, P, { cd: 2, late: 0.35 })); return r; }
    case 'ward': return ok(i) && WARD[e.k] ? [G(i, e.k === 'alarm' && e.horn ? 'blow_horn' : WARD[e.k], null, -1, e.k === 'spot' || e.k === 'see' ? { cd: 6, fc: [e.x, e.y] } : { cd: 6 })] : [];
    case 'watch': return ok(i) ? [G(i, 'size_up', null, -1, { cd: 20 })] : [];
    case 'cart_rob': return ok(i) ? [G(i, 'halt', null, P, { cd: 6 })] : [];
    case 'cart_pull': return [G(P, 'pull_drag', null, i, { cd: 2 })].concat(e.ok || !ok(i) ? [] : [G(i, 'push', null, P, { cd: 2, late: 0.3 })]); // il l'empoigne ; l'autre le repousse s'il tient bon
    case 'cart_flee': return ok(e.drv) && !e.rider ? [G(e.drv, 'call_out', null, -1, { cd: 6 })] : [];
    // --- soins et blessures ---
    case 'ally_heal': return ok(i) ? [G(i, 'heal_ally|use', null, e.of)] : [];
    case 'fracture': return ok(i) ? [G(i, 'hold_wound', { for: 3 }, -1, { cd: 4 })] : [];
    case 'gash': return ok(i) ? [G(i, 'hold_wound', { for: 2 }, -1, { cd: 4 })] : [];
    case 'trap': return ok(i) ? [G(i, 'pain_kneel', { for: 2 }, -1, { act: 1, cd: 4 })] : [];
    case 'splint': return ok(i) ? [G(i, 'use')] : [];
    case 'prosthetic': case 'mended': return ok(i) ? [G(i, 'stretch', null, -1, { cd: 10 })] : [];
    case 'ghost_chill': return ok(i) ? [G(i, 'shiver', { for: 2 }, -1, { cd: 8 })] : [];
    // --- deuil, foi, joie ---
    case 'mourn': return ok(i) && e.of !== undefined ? [G(i, 'weep', { for: 5 }, -1, { act: 1, cd: 30 })] : [];
    case 'ritual': return ok(i) ? [G(i, 'invoke', null, -1, { cd: 3 })] : [];
    case 'weapon_named': return ok(i) ? [G(i, 'raise_blade', null, -1, { cd: 10 })] : [];
    case 'feat': return ok(i) ? [G(i, 'fist_pump', null, -1, { cd: 20 })] : [];
    case 'disc_up': return ok(i) && e.tier ? [G(i, 'fist_pump', null, -1, { cd: 20 })] : [];
    case 'talent': return ok(i) ? [G(i, 'think', null, -1, { cd: 20 })] : [];
    case 'tamed': return ok(P) ? [G(P, 'fist_pump', null, i, { cd: 10 })] : [];
    case 'force_up': return ok(i) ? [G(i, 'fist_pump', null, -1, { cd: 20 })] : [];
    case 'knack_up': return ok(i) ? [G(i, (e.r | 0) >= 4 ? 'raise_blade' : 'fist_pump', null, -1, { cd: 15 })] : [];
    case 'betrothal': return pair(e.a, 'propose', e.b, 'gasp', { for: 3 });
    // --- apprendre, échanger, écrire ---
    case 'lesson_letters': return pair(e.by, 'point', i, 'read', null, { for: 2 });
    case 'coin': return ok(i) && i !== P ? [G(i, 'nod', null, P, { cd: 30 })] : [];
    case 'title_deed': return ok(i) ? [G(i, 'read', { for: 2 }, -1, { cd: 10 })] : [];
    case 'doc_written': return ok(i) ? [G(i, 'write_desk', { for: 3 }, -1, { act: 1, cd: 10 })] : [];
    case 'study': return ok(i) ? [G(i, 'read', { for: 3 }, -1, { act: 1, cd: 10 })] : [];
    case 'plot': return ok(i) ? [G(i, 'whisper', null, -1, { cd: 15 })] : [];
    case 'recruit': return ok(i) ? [G(i, 'salute', null, P, { cd: 10 })] : [];
    case 'robbed': return ok(i) ? [G(i, 'fist_shake', null, e.by, { cd: 8 })] : [];
    case 'hail': { if (e.k === 'call' && e.sur && ok(e.a)) return [G(e.a, 'raise_blade', { rate: 1.5 }, e.d, { cd: 2 }), G(e.a, 'halt', null, e.d, { late: 1.6, cd: 2 })]; // surgi : il se dresse d'un coup l'arme levée, puis « halte »
      const c = e.k === 'call' ? 'halt' : e.k === 'answer' ? HAIL_ANS[e.ans] : HAIL_RE[e.r]; return c && ok(e.a) ? [G(e.a, c, null, e.d, { cd: 2 })] : []; } // il hèle, elle répond, il réagit
    case 'cart_flag': { const c = e.k === 'call' ? FLAG_CALL[e.w] || 'wave' : e.k === 'huff' ? (e.w === 'check' ? 'fist_shake' : 'shrug') : FLAG_G[e.k]; if (c) return ok(e.a) ? [G(e.a, c, null, e.d, { cd: 1 })] : [];
      return e.k !== 'done' || !ok(e.a) ? [] : e.w === 'check' ? [G(e.a, e.c > 0 ? 'take' : 'wave', null, e.d, { cd: 1 })] : /^(food|drink|beg|buy)$/.test(e.w) ? pair(e.a, 'take', e.d, 'give') : []; }
    case 'cart_dash': return ok(i) ? [G(i, 'whip_reins', null, -1, { cd: 4 })] : [];
    case 'cart_off': return ok(i) && e.how !== 'bad' ? [G(i, 'wave', null, -1, { cd: 4, late: 0.6 })] : [];
    case 'equip': // l'arme équipée va au fourreau : dégainer, c'est l'événement « wield » (fil Équipement)
      return ok(i) && !(s.combat && e.slot !== 'weapon') ? [G(i, e.slot !== 'weapon' ? 'don_armor' : 'adjust_belt', null, -1, { cd: 1 })] : [];
    // --- le décor bouge : glace, toit, fantôme ---
    case 'work_creak': case 'work_fall':
    case 'roof_fall': return [{ at: [e.x, e.y, 9], c: 'cover_head', o: { for: 1.5 }, f: -1, cd: 6 }];
    case 'ice_creak': return [{ at: [e.x, e.y, 4], c: 'balance', o: { for: 1.5 }, f: -1, cd: 5 }];
    case 'ice_break': return ok(i) ? [G(i, 'fall_air', { for: 0.8 }, -1, { cd: 3 })] : [];
    case 'ost': return ostGest(s, e, G);
    case 'ghost_rise': return [{ at: [e.x, e.y, 12], c: 'startle', o: null, f: -1, fc: [e.x, e.y], cd: 10 }];
    case 'ghost_banish': return ok(e.by) ? [G(e.by, 'ward_off', null, i)] : [];
    // --- grimpe, vol (fil Grimpe) ---
    case 'climb_over': return ok(i) ? [G(i, 'vault', null, -1, { cd: 1 })] : [];
    case 'climb_fall': return []; // la chute et la réception se jouent au contact du sol (climb_drop.js)
    case 'fly_end': return ok(i) ? [G(i, 'land_roll', null, -1, { cd: 1 })] : [];
    case 'climb_giveup': return ok(i) ? [G(i, 'shrug', null, -1, { cd: 5 })] : [];
    // --- objets lourds, charrettes (fils Objets, Rouliers) ---
    case 'obj_stuck': return ok(i) ? [G(i, 'strain', null, -1, { cd: 4 })] : [];
    case 'cart_heave': return [{ at: [e.x, e.y, 3], c: 'push_heavy', o: { for: 2 }, f: -1, fc: [e.x, e.y], cd: 4 }];
    case 'cart_drv': return ok(i) ? [G(i, 'whip_reins', null, -1, { cd: 5 })] : [];
    case 'cart_bog': return [{ at: [e.x, e.y, 4], c: 'shake_head', o: null, f: -1, fc: [e.x, e.y], cd: 8 }];
    case 'carter_eat': return ok(i) ? [G(i, 'eat', { for: 2.2 }, -1, { act: 1, cd: 30 })] : [];
    // --- serrures, lumière (fil Nuit) ---
    case 'lock': return ok(i) && LOCK[e.k] ? [G(i, LOCK[e.k], null, e.k === 'cry' ? e.tg : -1, { cd: 4 })] : []; // cry : le témoin crie vers le voleur (tg)
    case 'light': return ok(i) && e.k === 'on' ? [G(i, 'light_torch', null, -1, { cd: 6 })] : ok(i) && e.k === 'off' ? [G(i, 'stow_torch', null, -1, { cd: 3 })] : []; // on la souffle et on la range (clips_draw.js)
    // --- vol, cachette, lumière (pilfer_run.js, hide_seek.js, carry_light.js) : la main dans la bourse, la victime qui sursaute ou fouille ses poches ---
    case 'pilfer': return !ok(i) || e.far ? [] : [G(i, 'filch', null, e.of, { act: 1, cd: 4 })].concat(e.felt && e.of !== P ? [G(e.of, 'startle', null, i, { cd: 4, late: 0.4 })] : []);
    case 'pilfer_cry': return ok(i) && i !== P ? [G(i, 'call_out', null, e.by, { cd: 6 })] : [];
    case 'pilfer_miss': return ok(i) && i !== P ? [G(i, 'check_purse', null, -1, { act: 1, cd: 10 })] : [];
    case 'pilfer_end': return e.how === 'caught' ? pair(e.by, 'take', i, 'beg_mercy') : [];
    case 'lurker': return ok(e.by) && e.by !== P ? [G(e.by, 'point', null, i, { cd: 6 })] : [];
    case 'seek': return !ok(i) ? [] : e.k === 'count' ? [G(i, 'weep', { for: 11 }, -1, { act: 1, cd: 20 })] : e.k === 'found' ? [G(i, 'point', null, e.of, { cd: 1 })] : e.k === 'end' ? [G(i, 'cheer', null, -1, { cd: 6 })] : []; // il compte, les mains sur les yeux
    // --- maladresse du novice (fil Rangs) ---
    case 'fumble': return ok(i) ? [G(i, 'stumble', null, -1, { cd: 3 }), { i, brace: 0.6, by: -1 }] : [];
    default: return [];
  }
}

// Les événements qu'on lit (pour les tests et pour merge.mjs : un nom repris par un autre fil avec un autre sens se voit ici).
simGestures.reads = ['moot', 'hit', 'shove', 'bar', 'nudge', 'tumble', 'jostle', 'giveway', 'fright', 'throng', 'uphand', 'trace', 'tidy', 'slip', 'door', 'alarm', 'halt', 'squad_order', 'ward', 'watch', 'cart_rob', 'cart_pull', 'cart_flee', 'cart_flag', 'cart_dash', 'cart_off', 'ally_heal',
  'fracture', 'gash', 'trap', 'splint', 'prosthetic', 'mended', 'ghost_chill', 'mourn', 'ritual', 'weapon_named', 'feat', 'disc_up', 'talent',
  'tamed', 'force_up', 'knack_up', 'betrothal', 'lesson_letters', 'coin',
  'title_deed', 'doc_written', 'study', 'plot', 'recruit', 'robbed', 'equip', 'roof_fall', 'work_creak', 'work_fall', 'ice_creak', 'ice_break', 'ghost_rise',
  'ghost_banish', 'climb_over', 'climb_fall', 'fly_end', 'climb_giveup', 'obj_stuck', 'cart_heave', 'cart_drv', 'cart_bog', 'carter_eat',
  'lock', 'light', 'fumble', 'hail', 'pilfer', 'pilfer_cry', 'pilfer_miss', 'pilfer_end', 'lurker', 'seek', 'ost', 'fray'];

// Vivant et réveillé : un mort ou un dormeur ne fait pas de geste (sauf se rattraper, qui ne vient que d'un coup reçu éveillé).
simGestures.able = (s, i) => { if (!ok(i)) return false; const f = getNpc(s, i, N).bitFlags; return !!(f & FL.ALIVE) && !(f & FL.ASLEEP); };
