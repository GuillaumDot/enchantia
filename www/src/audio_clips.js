// www/src/audio_clips.js — Le bruitage des gestes : chaque instant marqué d'un clip (clips_*.js, clip_foley.js) devient un vrai son, à la
// place du corps et au moment où la main touche, où le genou se pose, où la page tourne, où la lame fend l'air. Les cris sans paroles
// (rire, bâillement, douleur, effort) passent par la voix de l'être (audio_voice.js say : sa hauteur, son âge, son humeur). Les bêtes
// aussi : brouter, laper, s'ébrouer, flairer, gratter le sol, se cabrer (beast_gait.js appelle ANIM_HOOKS.beastFx à chaque image).
// Un geste qui sonne fait taire le minuteur d'audio_life.js pour cet être (u.folT) : le bruit suit l'animation, pas une horloge.
import { TOUCH } from './anim_touch.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { REAL, loadAll } from './audio_files.js';
import { voiceIdOf } from './voice_id.js';

// marque -> [clé, volume, hauteur, écart de hauteur, attente mini sur le même corps en s] ; '@step' : un pas selon le sol
export const MARKS = Object.freeze({
  body: ['fol_cloth', 0.35, 1, 0.12, 1.2], sit: ['syn_surf_soft', 0.4, 0.9, 0.08, 1], seat: ['fol_creak', 0.35, 1, 0.1, 3],
  knee: ['syn_surf_soft', 0.35, 1.15, 0.08, 1], lie: ['syn_fall', 0.3, 1.1, 0.06, 2], clap: ['fol_clap', 0.5, 1, 0.1, 0.2],
  rub: ['fol_cloth', 0.2, 1.35, 0.1, 0.4], wipe: ['fol_cloth', 0.3, 1.2, 0.1, 0.8], page: ['syn_mat_paper', 0.4, 1, 0.1, 1.5],
  step: ['@step', 0.7, 1, 0, 0.2], scuff: ['@step', 0.55, 1.15, 0.05, 0.15], land: ['@step', 0.9, 0.95, 0.05, 0.2],
  whoosh: ['fol_whoosh', 0.5, 1, 0.1, 0.3], whoosh_s: ['fol_whoosh', 0.4, 1.2, 0.1, 0.3], whoosh_f: ['fol_whoosh', 0.45, 0.75, 0.05, 1],
  plop: ['fol_water', 0.3, 1.5, 0.1, 1], pot: ['fol_pot', 0.3, 1.1, 0.1, 0.4], dough: ['syn_surf_soft', 0.3, 0.8, 0.08, 0.5],
  squirt: ['syn_mat_liquid', 0.3, 1.5, 0.1, 0.3], poke: ['fol_knock', 0.25, 1.3, 0.1, 1],
  drag: ['fol_dig', 0.35, 0.7, 0.08, 0.8], click: ['syn_lock', 0.25, 1.5, 0.1, 0.2], grip: ['syn_surf_hard', 0.3, 1.2, 0.1, 0.3],
  // instants de contact déjà posés par les clips (PR 83, PR 106)
  bite: ['syn_chew', 0.45, 1, 0.1, 0.8], sip: ['syn_drink', 0.4, 1, 0.08, 1], brush: ['syn_sweep', 0.4, 1, 0.1, 0.3],
  pluck: ['syn_mat_food', 0.35, 1.15, 0.1, 0.3], scrub: ['fol_water', 0.35, 1.1, 0.1, 0.4], touch: ['fol_cloth', 0.25, 1.4, 0.1, 1],
  feed: ['syn_chew', 0.35, 1.3, 0.1, 1], rustle: ['loot_search', 0.45, 1, 0.08, 0.5], release: ['fol_whoosh', 0.45, 1.1, 0.1, 0.3],
  shove: ['syn_surf_soft', 0.4, 0.9, 0.08, 0.5], spark: ['fol_flint', 0.5, 1, 0.08, 0.2], give: ['syn_mat_cloth', 0.25, 1.2, 0.1, 1],
  raise: ['syn_equip_metal', 0.4, 0.9, 0.05, 2], spit: ['syn_mat_liquid', 0.25, 1.8, 0.1, 2], swish: ['fol_whoosh', 0.5, 1.1, 0.1, 0.3],
  invoke: ['fol_magic', 0.45, 1, 0.05, 2], ward: ['fol_magic', 0.45, 1.15, 0.05, 2], pick: ['syn_lock', 0.25, 1.6, 0.1, 0.3],
  crack: ['syn_crack', 0.4, 1.6, 0.1, 0.5], bell: ['fol_bell', 0.8, 1, 0.04, 0.6], horn: ['fol_horn', 0.9, 1, 0.03, 3],
  light: ['fol_flint', 0.5, 1, 0.08, 1], quill: ['syn_mat_paper', 0.18, 1.6, 0.1, 0.5], seal: ['syn_surf_soft', 0.35, 1.3, 0.05, 1],
  draw: ['syn_equip_metal', 0.5, 1, 0.06, 0.5], sheathe: ['syn_equip_metal', 0.45, 0.85, 0.05, 0.5], cloth: ['syn_equip_cloth', 0.45, 1, 0.06, 1]
});
// La même marque sonne autrement selon le geste : l'outil, la matière.
const BY_CLIP = { 'impact:chop': ['syn_chop', 0.8], 'impact:mine': ['syn_mine', 0.8], 'impact:hoe': ['syn_hoe', 0.6], 'impact:dig': ['fol_dig', 0.6],
  'cut:harvest': ['syn_scythe', 0.55], 'cut:butcher': ['syn_butcher', 0.6], 'cast:sow': ['syn_rustle', 0.25, 1.4], 'cast:fish_cast': ['fol_whoosh', 0.45, 0.9],
  'scrape:sharpen': ['syn_equip_metal', 0.35, 1.15], 'scrape:saw': ['syn_build', 0.5], 'splash:bucket_throw': ['syn_splash', 0.6], 'splash:scoop': ['fol_water', 0.4],
  'knock:knock': ['fol_knock', 0.6], 'knock:build': ['syn_hammer', 0.6], 'knock:post_notice': ['fol_knock', 0.5, 1.15], 'thud:knock_down': ['syn_fall', 0.7], 'thud:knock_out': ['syn_fall', 0.75],
  'thud:land_hard': ['syn_fall', 0.6], 'thud:land_soft': ['syn_surf_soft', 0.35], 'thud:land_crouch': ['syn_surf_soft', 0.45], 'thud:land_roll': ['syn_surf_soft', 0.5], 'thud:topple_kneel': ['syn_surf_soft', 0.5], 'thud:topple_sit': ['syn_surf_soft', 0.5],
  'grab:handshake': ['syn_surf_soft', 0.25, 1.4], 'grab:filch': ['fol_cloth', 0.2, 1.3], 'grab:vault': ['syn_surf_hard', 0.35, 1.2],
  'poke:chisel': ['syn_hammer', 0.45, 1.35], 'poke:lay_stone': ['fol_knock', 0.4, 0.9], 'impact:pick_low': ['syn_mine', 0.7, 1.05], 'impact:forge_strike': ['syn_hammer', 0.75], 'impact:forge_hammer': ['syn_hammer', 0.7], 'cut:gut_fish': ['syn_butcher', 0.4, 1.2],
  'scrape:skin_hide': ['syn_butcher', 0.35, 0.85], 'thud:stack_logs': ['syn_fall', 0.45, 1.25], 'swish:pump_bellows': ['fol_whoosh', 0.35, 0.6], 'squirt:quench': ['syn_sizzle', 0.6],
  'click:count_coins': ['syn_mat_coin', 0.3], 'click:rattle_cup': ['syn_mat_coin', 0.35, 0.9], 'click:weigh_goods': ['syn_mat_coin', 0.25, 0.8] }; // gestes de métier (clips_trade)
// Cris : marque -> [mimique, force] ; '' = babil (une prière, un secret). cry/halt : l'appel qui accompagne le geste.
export const VOCAL = Object.freeze({ v_cheer: ['yes', 'call'], v_laugh: ['laugh', 'talk'], v_yawn: ['yawn', 'murmur'], v_sigh: ['sigh', 'murmur'],
  v_think: ['think', 'murmur'], v_cough: ['cough', 'talk'], v_ask: ['ask', 'talk'], v_pray: ['', 'whisper'], v_sad: ['sad', 'murmur'],
  v_taunt: ['laugh', 'call'], v_ouch: ['ouch', 'talk'], v_moan: ['ouch', 'murmur'], v_fear: ['fear', 'talk'], v_retch: ['grunt', 'talk'],
  v_grunt: ['grunt', 'murmur'], v_angry: ['angry', 'call'], v_shh: ['shh', 'whisper'], v_hum: ['hum', 'murmur'], v_gasp: ['gasp', 'talk'],
  v_whisper: ['', 'whisper'], snore: ['snore', 'murmur'], cry: ['call', 'call'], halt: ['halt', 'shout'] });
// Le combat sonne déjà ses coups (fx_router, audio_events), le ramassage et l'usage leurs objets (audio_acts) : ces instants restent muets ici.
const QUIET = /^(hit|grab|use|look)$/, HERO_UI = /^(draw|sheathe|cloth)$/; // le héros entend déjà s'équiper par l'interface

// Son d'un instant de clip : [clé, volume, hauteur, écart, attente] ou null. hero : c'est le héros.
export function clipSound(name, clip, hero) {
  clip = (clip || '').split('@')[0]; const b = BY_CLIP[name + ':' + clip]; if (b) return [b[0], b[1], b[2] || 1, 0.08, 0.3]; // « nom@variante » : le son du geste d'origine
  if (QUIET.test(name) || (hero && HERO_UI.test(name))) return null;
  if (name === 'cry' && clip === 'war_cry') return null; // le cri de guerre : voir clipVoice
  return MARKS[name] || null;
}
// Cri d'un instant de clip : [mimique, force] ou null.
export function clipVoice(name, clip) { if (name === 'cry' && clip === 'war_cry') return ['alarm', 'shout']; return VOCAL[name] || null; }

// Bêtes : ce que leur corps fait entendre à cette image. st : mémoire de la bête (fronts, prochaines échéances) ; rend une liste de
// [clé, volume, hauteur] (souvent vide). Grosses bêtes (cheval, vache, cerf, sanglier, ours) : naseaux ; petites : rien au flair.
const BIG = { horse: 1, cow: 0.8, stag: 1.15, boar: 1.3, bear: 0.7, goat: 1.4, sheep: 1.45, pig: 1.35 };
export function beastCue(st, R, a, shake, thr, now, kind) {
  const out = [], big = BIG[kind];
  if (R.graze > 0.8 && now >= (st.gr || 0)) { out.push(['syn_scythe', 0.18, 1.2]); st.gr = now + 1.2 + ((now * 7.3) % 1) * 0.9; } // une bouchée d'herbe arrachée
  if (a === 'drink' && R.actT > 0.5 && R.actT < 1.9 && now >= (st.lp || 0)) { out.push(['fol_water', 0.16, 1.7]); st.lp = now + 0.38; } // lape
  const sh = shake > 0.5; if (sh && !st.sh) out.push(big ? ['fol_snort', 0.5, big] : ['fol_cloth', 0.45, 0.75]); st.sh = sh; // s'ébroue
  const sn = R.sniff > 0.6; if (sn && !st.sn && big) out.push(['fol_snort', 0.16, big * 1.3]); st.sn = sn; // flaire
  if (thr > 0.3 && now >= (st.pw || 0)) { out.push(['fol_dig', 0.4, 0.8]); st.pw = now + 0.7; } // gratte le sol avant de charger
  if (a !== st.a) { // un geste commence
    if (a === 'startle' && big) out.push(['fol_snort', 0.6, big]);
    else if (a === 'wake' && big) out.push(['fol_snort', 0.3, big * 0.9]);
    else if (kind === 'horse' && (/^attack/.test(a) || a === 'threat')) out.push(['fol_whinny', 0.75, 1]); // se cabre en hennissant
    st.a = a;
  }
  return out;
}

const ST = new WeakMap(), BEAST = new WeakMap(), FAR2 = 28 * 28;
export function wireClipSounds(app, A, P, step) {
  const now = () => (A.ctx ? A.ctx.currentTime : 0);
  const near = (m) => m && (m.userData.lodNear !== false || m.userData.unseen) && A.ctx && A.ctx.state === 'running' && (m.position.x - (A.lx || 0)) ** 2 + (m.position.z - (A.lz || 0)) ** 2 < FAR2;
  const wait = (m, k, cd) => { let w = ST.get(m); if (!w) ST.set(m, (w = {})); const t = now(); if (t < (w[k] || 0)) return true; w[k] = t + cd; return false; };
  let pre = false;
  TOUCH.sound = (name, m, clip) => {
    if (!near(m)) return;
    if (!pre) { pre = true; for (const k in REAL) if (k.startsWith('fol_')) loadAll(A, k, REAL[k]); } // pas de synthèse de repli : on charge d'avance
    const u = m.userData, s = app.state, idx = (u.entityId | 0) - 1, hero = idx === s.playerIdx;
    if (s.combat && clip === 'forge_hammer') return; // le monde retient son souffle : la forge se tait pendant un combat
    if (name === 'snore') { if (!voiceIdOf.snores(u.entityId)) return; u.folT = now(); } // audio_life ne ronfle pas par-dessus
    const v = clipVoice(name, clip);
    if (v) { if (!wait(m, name, 4) && P.say) P.say(idx, v[0] || 'x'.repeat(16 + (idx % 9)) + '.', v[1], v[1] === 'whisper' ? { whisper: true } : undefined); return; }
    const d = clipSound(name, clip, hero); if (!d || wait(m, name, d[4])) return;
    const pr = d[2] * (1 + (((now() * 977 + idx * 31) % 1) - 0.5) * 2 * d[3]);
    if (d[0] === '@step') step(m, d[1], pr); else P.playAt(d[0], m.position.x, 0.9, m.position.z, d[1], pr);
    u.folT = now();
  };
  ANIM_HOOKS.beastFx = (m, R, a, shake, thr) => {
    if (!near(m)) return;
    let st = BEAST.get(m); if (!st) BEAST.set(m, (st = { a: R.act }));
    for (const c of beastCue(st, R, a, shake, thr, now(), m.userData.kind)) { P.playAt(c[0], m.position.x, 0.6, m.position.z, c[1], c[2]); m.userData.folT = now(); }
  };
}
