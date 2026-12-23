// www/src/audio_files.js — Vrais enregistrements libres (tools/audio_import.mjs, crédits dans docs/CREDITS_AUDIO.md) : quelles clés en
// ont, combien de variantes, boucles sans couture. La synthèse ne sert plus qu'en repli, le temps du décodage.
// REAL : clé -> nombre de fichiers <clé>_1..n.mp3 (clés de synthèse syn_*, nature nat_*, cris beast_* et vo_* comptés par voice_banks.js). Les familles Bloc 5 remplacées (pas,
// coups…) gardent leur nom et leurs 4 variantes : rien à déclarer. Sons surround EAV-5 (refonte v22) : audio_eav5.js.
// Pack EAV-6 (assets v22.2, CC0, docs/MANIFEST_LICENCES.md §4) : éléments, travail, signaux, branchés par audio_elem.js.
import { EAV5_REAL, EAV5_LOOPS } from './audio_eav5.js';
import { BEASTS, CRIES, YARD } from './voice_banks.js';
import { BEAST_STATES } from './beast_voice.js';
const CRY = {}; for (const k in BEASTS) BEAST_STATES.forEach((st, j) => { if (BEASTS[k][j]) CRY[`beast_${k}_${st}`] = BEASTS[k][j]; }); // cris par espèce et par état
export const REAL = Object.freeze(Object.assign({
  syn_hoof: 4, syn_swing: 4, syn_gash: 3, syn_crack: 2, syn_fall: 4, syn_thud: 4, syn_mat_metal: 4, syn_mat_chain: 4, syn_mat_wood: 4, syn_mat_cloth: 4,
  syn_mat_leather: 4, syn_mat_glass: 4, syn_mat_stone: 4, syn_mat_coin: 3, syn_mat_paper: 4, syn_mat_bone: 2, syn_mat_food: 4, syn_mat_liquid: 1,
  syn_surf_soft: 4, syn_surf_hard: 4, syn_surf_wood: 4, syn_surf_snow: 4, syn_pickup: 4, syn_drop: 4, syn_equip_metal: 4, syn_equip_cloth: 4,
  syn_door_wood: 4, syn_gate: 4, syn_lock: 2, syn_chop: 4, syn_mine: 4, syn_hoe: 4, syn_scythe: 4, syn_rustle: 4, syn_hammer: 4, syn_build: 4,
  syn_butcher: 4, syn_ignite: 2, syn_sizzle: 2, syn_splash: 1,
  nat_blackbird: 3, nat_chaffinch: 2, nat_tit: 3, nat_sparrow: 3, nat_screech: 2, nat_fox: 2, nat_rustle: 4, nat_moan: 3, nat_trunk: 3, mus_win: 1, mus_lose: 1,
  fol_cloth: 4, fol_creak: 4, fol_pot: 3, fol_knock: 4, fol_bell: 4, fol_clap: 3, fol_whoosh: 4, fol_flint: 3, fol_water: 3, fol_dig: 4, fol_horn: 2,
  fol_snort: 3, fol_whinny: 2, fol_magic: 2
}, EAV5_REAL, CRY, CRIES, YARD, { el_fire_die: 4, el_fire_quench: 4, el_wind_gust: 4, sig_job_done: 4, sig_job_tick: 4, sig_perc_heard: 4, sig_perc_seen: 4,
  step_wade: 4, work_axe_wood: 4, work_harvest: 4, work_hoe: 4, work_pick_ore: 4, work_tree_fall: 4 }));
// Boucles : longueur utile (s) entre deux pads de 0,3 s (copie de la fin avant, du début après) ; voir loopIt.
export const LOOP_LEN = Object.freeze(Object.assign({ amb_birds_day: 24.483, amb_crickets_night: 5.1014, amb_rain: 30.5, amb_wind_loop: 30.5, amb_river: 22.1644,
  mus_t0a: 72.96, mus_t1a: 66.96, mus_t1b: 68.08, mus_t2a: 64.8, mus_t3a: 42.16, mus_t3b: 68.44, mus_t4a: 78.4 }, EAV5_LOOPS,
  { amb_fire_bright: 20, amb_fire_embers: 20, amb_water_lake: 20, amb_wind_high: 20, amb_wind_low: 20, amb_wind_mid: 20 })); // EAV-6
const PAD = 0.3, PRE = 1105 / 44100; // retard de l'encodeur MP3 quand le décodeur ne l'ôte pas

const ok = (A, url) => { const b = A.buf && A.buf.get(url); return b && b.duration ? b : null; };
export function loadAll(A, key, n) { if (A.load) for (let k = 1; k <= n; k++) A.load(`./audio/${key}_${k}.mp3`); }

// Une source en boucle sur le tampon b : saute les pads, pour que la jointure tombe dans la musique (pas de blanc ni de redite).
export function loopIt(src, b, key) {
  src.buffer = b; src.loop = true; const L = LOOP_LEN[key]; if (!L) return 0;
  const extra = b.duration - (L + 2 * PAD), off = extra > 0.01 ? PRE : 0; src.loopStart = PAD + off; src.loopEnd = PAD + off + L;
  return src.loopStart;
}

// Joue la variante v (0 : tirée) d'une clé de REAL sur dest. Retourne la durée, 0 si les fichiers ne sont pas encore décodés.
export function playReal(A, key, dest, rate = 1, gain = 1, v = 0) {
  const n = REAL[key], c = A.ctx; if (!n || !c) return 0;
  v = v ? ((v - 1) % n) + 1 : 1 + ((c.currentTime * 997) | 0) % n;
  const b = ok(A, `./audio/${key}_${v}.mp3`); if (!b) { loadAll(A, key, n); return 0; }
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain;
  s.connect(g); g.connect(dest); s.start(); return b.duration / rate;
}
