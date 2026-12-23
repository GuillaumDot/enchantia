// www/src/grip.js — Comment chaque objet se tient (pur, 0 Three/DOM/aléa). Une épée ne se tient pas comme une bêche : la lame sort du
// côté du pouce, le tranchant dans l'axe des phalanges ; la lance, la hallebarde, le bâton, la bêche, la pelle, la houe, la fourche, la
// pioche et la faux se tiennent à deux mains écartées le long du manche (la main d'arrière au bout, celle d'avant vers le fer) ; l'espadon
// et l'arbalète à deux mains serrées ; le bouclier est sanglé à l'avant-bras, la bocle tenue au poing ; l'arc au poing gauche, corde
// vers l'archer. Le rang de maîtrise (knack.rankOf : 0 novice … 4 génie) se voit : le novice serre ses mains trop près, étrangle le
// manche, laisse tomber la pointe, tremble et porte son bouclier de travers ; le génie est d'aplomb, la pointe haute et immobile.
// Repère des objets (gfx_arms.armMesh, gfx_grip_tools) : origine = prise de la main maîtresse, +Y vers la pointe ou le fer, +Z tranchant.
// Repère de la main (Socket_Hand du modèle riggé) : +Y vers le coude, +Z côté pouce, X normale de la paume ; gfx_grip.js applique.

// Sortes de prise. one : une main ; rigid : deux mains, l'objet suit la main maîtresse et l'autre main le rejoint ; line : deux mains,
// l'objet est posé sur la ligne des deux mains. a / f : coordonnée (m, le long de +Y) de la main d'ancrage (droite) et de l'autre main.
// lead : où va le fer ('fwd' devant, 'down' vers le sol, 'swing' au bout des bras qui frappent) — la main d'arrière est la plus reculée
// ('fwd') ou la plus haute ('down') ; 'swing' : la droite au bout du manche. dip : pente du manche vers le sol pendant le geste (rad).
// strap : sanglé à l'avant-bras ; fist : décalé devant les phalanges ; spread : écart des mains selon le rang ; fam : famille de rang.
export const GRIP = Object.freeze({
  blade1: { one: 1 },
  haft1: { one: 1, y: -0.03 },
  blade2: { rigid: 1, a: 0, f: -0.12 },
  haft2: { line: 1, a: 0.3, f: -0.16, lead: 'fwd' },
  pole1: { one: 1 },
  pole2: { line: 1, a: -0.45, f: 0.22, lead: 'fwd' },
  pike: { line: 1, a: -0.95, f: -0.1, lead: 'fwd' },
  staff: { line: 1, a: -0.15, f: 0.45, lead: 'fwd' },
  bow: { one: 1, side: 'L' },
  xbow: { rigid: 1, a: 0, f: 0.3 },
  cord: { one: 1 },
  strap: { strap: 1, side: 'L' },
  fist: { one: 1, side: 'L', fist: 0.05 },
  walk: { one: 1 },
  spade: { line: 1, a: 0, f: 0.42, lead: 'down', dip: 0.6, len: 1.22, fam: 'sickle' },
  shovel: { line: 1, a: 0, f: 0.45, lead: 'down', dip: 0.55, len: 1.45, fam: 'sickle' },
  hoe: { line: 1, a: 0, f: 0.5, lead: 'swing', len: 1.27, fam: 'sickle' },
  fork: { line: 1, a: 0, f: 0.55, lead: 'fwd', fam: 'sickle' },
  pick: { line: 1, a: 0, f: 0.3, lead: 'swing', fam: 'pickaxe' },
  scythe: { line: 1, a: 0, f: 0.62, lead: 'down', dip: 0.85, len: 1.47, fam: 'sickle' },
  felling: { line: 1, a: 0, f: 0.4, lead: 'swing', fam: 'hatchet' },
  broom: { line: 1, a: 0, f: 0.45, lead: 'down', dip: 0.9, len: 1.42 },
  saw: { one: 1, fam: 'hatchet' }, hammer: { one: 1, fam: 'hammer' }, trowel: { one: 1 }, knife: { one: 1, fam: 'knife' }, tongs: { one: 1, fam: 'hammer' },
  pestle: { one: 1, fam: 'mortar' }, beater: { one: 1 }, rod: { one: 1, fam: 'rod' }, ladle: { one: 1, fam: 'pot' }, brush: { one: 1, fam: 'tame' },
  seam: { one: 1, hang: 1, fam: 'needle' }, drape: { one: 1, hang: 1, fam: 'needle' }, shuttle: { one: 1, fam: 'needle' }, paddle: { line: 1, a: 0, f: 0.45, lead: 'down', dip: 0.75, len: 1.35 }, // l'habit qu'on coud et la pièce d'étoffe (ils pendent de la main), la navette, la perche du teinturier
  sickle: { one: 1, fam: 'sickle' }, hatchet: { one: 1, fam: 'hatchet' },
  // Arme d'une main trop lourde pour ce bras (arm_heft.handleOf : two) : l'autre main vient serrer sous la première.
  blade1b: { rigid: 1, a: 0, f: -0.09 }, haft1b: { rigid: 1, a: 0, f: -0.11 },
  // Torche : tenue haute devant l'épaule, flamme en l'air ; lanterne : pendue à son anse, elle reste d'aplomb et se balance.
  torch: { one: 1, raise: 1 }, lantern: { one: 1, hang: 1 }
});

// Ce que le rang change (index = rang 0..4) : écart des mains (×), main qui étrangle le manche vers le fer (m), tremblement (rad),
// pointe qui tombe (rad, négatif = relevée), bouclier de travers (rad) et décollé du bras (m).
export const RANKED = Object.freeze({
  spread: [0.62, 0.8, 1, 1, 1.04], choke: [0.16, 0.08, 0, 0, 0], wob: [0.1, 0.055, 0.022, 0.01, 0.004],
  droop: [0.5, 0.28, 0.06, -0.06, -0.12], tilt: [0.55, 0.3, 0.1, 0.03, 0], loose: [0.05, 0.03, 0.01, 0, 0]
});

// Outil de travail selon le geste joué (clip anim_lib, suffixe « @… » ôté) : la bêche retourne, la pelle charge, la fourche lève.
export const WORK_TOOL = Object.freeze({
  dig: 'spade', muck_out: 'shovel', hoe: 'hoe', pitch_hay: 'fork', mine: 'pick', chop: 'felling', harvest: 'scythe',
  gather: 'sickle', sweep: 'broom', saw: 'saw', build: 'hammer', chisel: 'hammer', forge_hammer: 'hammer', forge_strike: 'hammer', lay_stone: 'trowel',
  butcher: 'knife', skin_hide: 'knife', gut_fish: 'knife', fletch: 'knife', quench: 'tongs', grind_mortar: 'pestle', beat_rug: 'beater',
  fish_cast: 'rod', fish_wait: 'rod', stir: 'ladle', curry_horse: 'brush',
  sew: 'seam', weave: 'shuttle', measure_cloth: 'drape', fold_cloth: 'drape', stir_vat: 'paddle'
});
// Clé d'objet tenu (ext.hand, arme qui sert d'outil) -> sorte de prise d'outil.
const KEY_TOOL = [[/^pickaxe/, 'pick'], [/^(hatchet|axe_)/, 'felling'], [/^scythe/, 'scythe'], [/^sickle/, 'sickle'], [/^(knife|dagger)/, 'knife'],
  [/^rod$/, 'rod'], [/^shovel/, 'shovel'], [/^spade/, 'spade'], [/^hoe/, 'hoe'], [/^pitchfork/, 'fork'], [/^hammer/, 'hammer'], [/^tongs/, 'tongs']];

// Sorte de prise d'une arme (fiche arms.js : { fam, two, base }) ; shield : un bouclier occupe l'autre main.
export function kindOf(arm, shield) {
  if (!arm) return '';
  const f = arm.fam, b = arm.base || '';
  if (f === 'bow') return 'bow';
  if (f === 'xbow') return 'xbow';
  if (f === 'sling' || f === 'whip') return 'cord';
  if (f === 'shield') return /^(buckler|targe)/.test(b) ? 'fist' : 'strap';
  if (b === 'pike') return shield ? 'pole1' : 'pike';
  if (b === 'staff') return shield ? 'pole1' : 'staff';
  if (f === 'throw') return b === 'javelin' ? 'pole1' : 'haft1';
  if (f === 'pole') return shield ? 'pole1' : 'pole2';
  if (f === 'blade') return arm.two && !shield ? 'blade2' : 'blade1';
  if (f === 'axe' || f === 'blunt') return arm.two && !shield ? 'haft2' : 'haft1';
  return 'blade1';
}

// La même arme prise à deux mains parce qu'elle pèse à ce bras.
kindOf.both = (k) => (k === 'blade1' ? 'blade1b' : k === 'haft1' ? 'haft1b' : k === 'pole1' ? 'pole2' : k);

// Sorte de prise d'un bouclier (clé) : sanglé, ou tenu au poing pour la bocle.
export const shieldKind = (key) => (/^(buckler|targe|bocle)/.test(key || '') ? 'fist' : 'strap');

// Outil du geste `clip` (le sien s'il en tient un qui convient : hand = clé tenue) ; '' si le geste se fait mains nues.
export function workTool(clip, hand) {
  const c = String(clip || '').split('@')[0], k = WORK_TOOL[c]; if (!k) return '';
  if (hand) for (const [re, t] of KEY_TOOL) if (re.test(hand) && GRIP[t] && (t === k || GRIP[t].fam === GRIP[k].fam && GRIP[t].fam)) return t;
  return k;
}

// Famille de maîtrise (knack.FAM) à lire pour une sorte de prise et une clé d'arme : l'arme elle-même, sinon le métier de l'outil.
export const rankFam = (kind, key) => (GRIP[kind] && GRIP[kind].fam) || (kind === 'strap' || kind === 'fist' ? 'shield' : key || '');

// Réglages d'une prise pour un rang : rend `out` { kind, r, one, rigid, line, strap, raise, hang, side, a, f, lead, dip, len, fist, wob, droop, tilt, loose }.
export function gripOf(kind, rank, out = {}) {
  const G = GRIP[kind] || GRIP.blade1, r = Math.max(0, Math.min(4, rank | 0)), sp = RANKED.spread[r], ch = RANKED.choke[r];
  out.kind = GRIP[kind] ? kind : 'blade1'; out.r = r; out.one = !!G.one; out.rigid = !!G.rigid; out.line = !!G.line; out.strap = !!G.strap; out.side = G.side || 'R';
  out.lead = G.lead || ''; out.dip = G.dip || 0; out.len = G.len || 0; out.fist = G.fist || 0; out.y = G.y || 0; out.raise = !!G.raise; out.hang = !!G.hang;
  const a = G.a || 0, f = G.f || 0, mid = (a + f) / 2, half = ((f - a) / 2) * sp, dir = f >= a ? 1 : -1;
  out.a = mid - half + (G.line ? ch * dir : 0); out.f = mid + half; // le novice serre les mains l'une contre l'autre et remonte vers le fer
  if (G.line && dir * (out.f - out.a) < 0.12) out.a = out.f - dir * 0.12;
  out.wob = RANKED.wob[r]; out.droop = RANKED.droop[r]; out.tilt = RANKED.tilt[r]; out.loose = RANKED.loose[r];
  return out;
}

// Tremblement de la pointe à l'instant t (s) pour l'être id : deux sinus incommensurables, phase propre (pas d'aléa) ; rend [rx, rz].
export function wobble(amp, t, id, out = [0, 0]) {
  const p = ((Math.imul(id + 1, 0x9e3779b1) >>> 0) % 628) / 100;
  out[0] = amp * (Math.sin(t * 7.3 + p) * 0.6 + Math.sin(t * 2.9 + p * 2) * 0.4);
  out[1] = amp * (Math.sin(t * 5.1 + p * 3) * 0.55 + Math.sin(t * 1.7 + p) * 0.45);
  return out;
}
