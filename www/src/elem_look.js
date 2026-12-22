// www/src/elem_look.js — Ce que les éléments et le travail donnent à voir et à entendre (pack v22.2, CORE pur : 0 Three, 0 DOM,
// 0 aléa). Le moteur v22.2 dit l'état (elem_phys, elem_water, job_world, job_quota, npc_sense) ; ici, quel modèle, quel effet et quel
// son le montrent : champ labouré puis germé, filon entamé, bûches débitées, foyer vif / braises / cendres, vie d'un feu (1 -> 0),
// niveaux des boucles de feu et de vent, profondeur où l'on patauge, et le signal de chaque événement. Lu par gfx_build, gfx_elem,
// audio_elem, ui_hud ; rien n'est sauvegardé.
import { getNpc } from './state.js';
import { getCell } from './grid.js';
import { iceAt } from './climate.js';
import { waterDepthAt } from './elem_water.js';
import { ELEM_FIRE } from './elem_phys.js';

export const LOOK = Object.freeze({
  sprout: 0.12, // champ : en dessous, les pousses sortent à peine (prop_field_sprouts), puis crop_stage1..3
  wadeMin: 0.15, wadeStep: 0.22, wadeMax: 1.1, // m : gerbes dès 0,15 ; pas « step_wade » dès 0,22 (en dessous : step_water)
  logs: 6, // bûches au sol pour que le tas devienne le tas de bûches fraîches
  ashMin: 240, // minutes de jeu pendant lesquelles les cendres d'un feu mort restent en place
  windRef: 9, // m/s : vent fort (elem_phys.windVec) = intensité 1
  seenTicks: 80, heardTicks: 60 // fraîcheur d'un souvenir des sens pour qu'il compte (ticks de simulation, 10 par seconde)
});
const N = {}, clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), sstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Champ (ecology.js : crop null = labouré, pas encore semé) -> clé du modèle.
export function fieldLook(f) {
  if (!f) return '';
  if (f.crop === null || f.crop === undefined) return 'prop_field_tilled';
  const st = +f.stage || 0;
  return st < LOOK.sprout ? 'prop_field_sprouts' : st < 0.34 ? 'crop_stage1' : st < 0.8 ? 'crop_stage2' : 'crop_stage3';
}

// Travail en cours (job_world.js) -> ce qui se voit sur l'objet : le filon s'ouvre après l'entame, les bûches paraissent au débitage.
export function workLook(rec) {
  if (!rec || !rec.active) return '';
  if (rec.kind === 'mine') return rec.stage === 'extract' ? 'prop_ore_vein_mined' : '';
  if (rec.kind === 'chop') return rec.stage === 'split' ? 'prop_fresh_logs_pile' : '';
  return '';
}

// Feu du moteur (elem_phys.fireState) -> vie 0..1 (combustible restant) et modèle du foyer. Feu mort : cendres.
export function fireLife(f) { return f ? clamp01(f.fuel / ELEM_FIRE.fuelMax) : 0; }
export function fireLook(f) { return f && f.fuel > 0 ? 'prop_firepit_active' : 'prop_firepit_embers_ash'; }
// Niveaux des deux boucles du feu selon sa vie : out[0] feu vif, out[1] braises (SPECS_VFX §1).
fireLife.gains = (life, out) => {
  const b = sstep(0.25, 0.85, life);
  out[0] = b; out[1] = sstep(0.02, 0.35, life) * (1 - 0.65 * b);
  return out;
};
// Flamme (hauteur, largeur), fumée (opacité) et lumière selon la vie (SPECS_VFX §1) : out = [h, l, fumée, lumière].
fireLife.shape = (life, out) => {
  const f = clamp01(life);
  out[0] = f < 0.08 ? 0 : Math.pow(f, 0.65); out[1] = f < 0.08 ? 0 : Math.pow(f, 0.45);
  out[2] = f <= 0.01 ? 0 : f < 0.35 ? 0.24 + 0.34 * Math.sin(Math.PI * f / 0.35) : 0.24 + 0.18 * f;
  out[3] = Math.pow(f, 0.85);
  return out;
};

// Vent : intensité 0..1 d'une vitesse (m/s), et palier de la boucle (0 faible, 1 moyen, 2 fort) avec une marge pour ne pas osciller.
export function windLevel(speed) { return clamp01((+speed || 0) / LOOK.windRef); }
windLevel.tier = (w, prev = -1) => {
  const t = w < 0.33 ? 0 : w < 0.66 ? 1 : 2;
  if (prev < 0 || t === prev) return t;
  const edge = Math.min(t, prev) === 0 ? 0.33 : 0.66;
  return Math.abs(w - edge) < 0.05 ? prev : t;
};

// Profondeur d'eau (m) où patauge l'être idx : 0 au sec, sur un pont, sur la glace, en barque ; flaque ou gué sinon.
export function wadeDepth(s, idx) {
  if (!s || !s.grid || idx < 0 || idx >= s.npcCount) return 0;
  const n = getNpc(s, idx, N), v = getCell(s.grid, n.gridX, n.gridY);
  if ((v & 15) === 4 && (((v >> 10) & 3) === 3 || iceAt(s, n.gridX, n.gridY, v) || (s.ext[idx] && s.ext[idx].boat))) return 0;
  const d = waterDepthAt(s, n.gridX, n.gridY);
  return d >= LOOK.wadeMin && d <= LOOK.wadeMax ? d : 0;
}

// Les sens des habitants tournés vers le héros (npc_sense, souvenirs frais) : 2 = vu, 1 = entendu, 0 = rien.
export function noticedBy(s, idx, who = s.playerIdx) {
  const st = s && s.wt && s.wt.sense, list = st && st.mem.get(idx); if (!list) return 0;
  let r = 0; const t = s.tick | 0;
  for (const m of list) {
    if (m.src !== who) continue;
    if (m.kind === 'sight' && t - m.t <= LOOK.seenTicks) return 2;
    if (m.kind !== 'sight' && t - m.t <= LOOK.heardTicks) r = 1;
  }
  return r;
}

// Signal d'un événement du moteur v22.2 : { snd (famille de sons), fx (éclats), n (nombre), vol, y (hauteur, m) } ou null.
// Le travail ne sonne qu'à l'instant où l'étape aboutit (work_stage, work_stop « done ») : jamais pendant le geste, jamais annulé.
const IMPACT = { till: ['work_hoe', 'soil_clods', 8], sow: ['work_hoe', 'soil_clods', 6], tend: ['work_hoe', 'soil_clods', 6], harvest: ['work_harvest', 'leaf_shreds', 7],
  chip: ['work_pick_ore', 'stone_chips', 7], extract: ['work_pick_ore', 'ore_sparks', 7], notch: ['work_axe_wood', 'wood_chips', 8], fell: ['work_tree_fall', 'wood_chips', 12], split: ['work_axe_wood', 'wood_chips', 8],
  pick: ['work_harvest', 'leaf_shreds', 6], dig: ['work_hoe', 'soil_clods', 8], lay: ['work_pick_ore', 'stone_chips', 4], raise: ['work_axe_wood', 'wood_chips', 5] };
const PREV = { extract: 'chip', fell: 'notch', split: 'fell', lay: 'dig', raise: 'lay' }, LAST = { mine: 'extract', chop: 'split', forage: 'pick', build: 'raise' }, LOW = /^(till|sow|tend|harvest|build)$/; // ouvrages au ras du sol
export function cueOf(e, s, last) {
  if (!e) return null;
  if (e.t === 'fire_out') { const wet = s && (s.weather === 2 || s.weather === 3 || waterDepthAt(s, e.x, e.y) > 0.04); return { snd: wet ? 'el_fire_quench' : 'el_fire_die', fx: wet ? 'steam' : 'ash', n: wet ? 12 : 5, vol: 0.8, y: 0.3 }; }
  if (e.t === 'work_stage') { const I = IMPACT[PREV[e.stage]]; return I ? { snd: I[0], fx: I[1], n: I[2], vol: 0.8, y: LOW.test(e.kind) ? 0.1 : 0.8 } : null; }
  if (e.t === 'work_stop' && e.reason === 'done') { const I = IMPACT[e.stage || LAST[e.kind] || last || e.kind]; return I ? { snd: I[0], fx: I[1], n: I[2], vol: 0.8, y: LOW.test(e.kind) ? 0.1 : 0.8 } : null; }
  if (e.t === 'quota_prog') return { snd: 'sig_job_tick', fx: '', n: 0, vol: 0.5, y: 1.2, ui: 1 };
  if (e.t === 'quota_done') return e.ok === false ? null : { snd: 'sig_job_done', fx: '', n: 0, vol: 0.7, y: 1.2, ui: 1 };
  return null;
}
