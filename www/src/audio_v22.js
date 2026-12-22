// www/src/audio_v22.js — Branchement des sons EAV-5 (refonte v22) sur le jeu : moulinet et impact selon l'arme, griffe, morsure, charge
// des bêtes, parade (parfaite sous la garde levée), garde brisée, roulade d'esquive, arc bandé et flèche qui siffle près de l'oreille,
// traînées d'arme ; gestes de travail (hache, pioche, houe, faux, marteau, enclume, soufflet, trempe, cuisine) avec leurs éclats ;
// arbre qui tombe, roche qui croule, grimpe (prise, raclement, glissade, réception), marmite qui bout. Un son EAV-5 pas encore décodé
// laisse jouer celui de main (repli) et se charge pour la fois suivante : jamais de silence ni de bip.
import { getNpc } from './state.js';
import { beastKind } from './herd.js';
import { guarding } from './combat_env.js';
import { spawnParticles } from './vfx3d.js';
import { startWeaponTrail } from './vfx_physics.js';
import { TOUCH } from './anim_touch.js';
import { REAL, loadAll } from './audio_files.js';
import { weaponFam, swingOf, hitOf, beastBlowOf, WORK } from './audio_eav5.js'; import { activeWork } from './work_act.js';
import { wireV22Life } from './audio_v22_life.js';
import { sayFx } from './audio_fx.js';

const N = {}, V = { A: null, P: null, app: null };
const WOOD = /tree|wood|palis|fence|ladder|log|mast|beam|scaff|plank|trunk/;
const TRAIL = { sword: 'steel', axe: 'steel', mace: 'mace', pierce: 'dagger' };
const PACK = ['swing_sword', 'swing_axe', 'swing_mace', 'hit_blade', 'hit_axe', 'hit_mace', 'parry', 'parry_perfect', 'crit', 'guard_break', 'dodge_roll', 'bow_draw', 'arrow_whiz'];

// Le son est-il décodé ? Sinon on le charge (une fois) et l'appelant garde son repli.
export function ready(A, k) {
  if (!A || !A.buf || !k) return false;
  const u = `./audio/${k}_1.mp3`, b = A.buf.get(u); if (b && b.duration) return true;
  if (!A.buf.has(u) && A.load) loadAll(A, k, REAL[k] || 1); return false;
}
const meshOf = (idx) => V.app.ctx.entityMeshes.get(idx + 1);
const gearOf = (s, i) => ((s.ext[i] || {}).gear || {});
function beastOf(s, i) { const n = getNpc(s, i, N); return n.bitFlags & 256 ? beastKind(n, s.ext[i]) || '' : ''; }
function at(k, m, y, vol, pr) { if (m && ready(V.A, k)) { V.P.playAt(k, m.position.x, y, m.position.z, vol, pr); return true; } return false; }
function atXZ(k, x, z, y, vol) { if (ready(V.A, k)) { V.P.playAt(k, x, y, z, vol); return true; } return false; }
function fx(kind, m, n, y = 0.4, up = 0.8) { const v = V.app.ctx.vfx; if (v && m) spawnParticles(v, kind, m.position.x, m.position.y + y, m.position.z, n, 0.5, up); }
function fxXZ(kind, x, z, n, y = 0.4) { const v = V.app.ctx.vfx; if (v) spawnParticles(v, kind, x, y, z, n, 0.7, 1); }

// Traînée d'arme : du poing droit (humain) ou de la patte, de la tête (bête), mise en cache sur le corps.
function trail(idx, kind) {
  const m = meshOf(idx), ph = V.app.ctx.phys; if (!m || !ph || !kind) return;
  let so = m.userData.sock22; if (so === undefined) { so = m.getObjectByName('Socket_HandR') || null; if (!so) m.traverse((o) => { if (!so && /paw|claw|hand|head/i.test(o.name)) so = o; }); m.userData.sock22 = so; }
  if (so) startWeaponTrail(ph, so, kind);
}

// Crochet des sons de combat (fx_router.landHit -> audio.js) : true si EAV-5 a joué, sinon main joue le sien.
export function soundV22(k, m, e) {
  if (!V.A || !V.A.ctx || !m) return false;
  const s = V.app.state;
  if ((k === 'hit' || k === 'crit') && e) {
    const bk = beastOf(s, e.a), blow = bk ? beastBlowOf(bk) : null, w = gearOf(s, e.a).weapon, key = bk ? blow && blow[0] : hitOf(w);
    trail(e.a, bk ? blow && blow[1] : TRAIL[weaponFam(w)]);
    if (!key || key === 'hit' || !at(key, m, 1.1, 0.9)) return false;
    if (k === 'crit') at('crit', m, 1.2, 0.8);
    return true;
  }
  if (k === 'parry' && e) { trail(e.a, TRAIL[weaponFam(gearOf(s, e.a).weapon)]); return at(guarding(s, e.d) ? 'parry_perfect' : 'parry', m, 1.2, 0.85); }
  if (k === 'miss') { if (m.userData.beast || !at('dodge_roll', m, 0.3, 0.7)) return false; fx('dodge_dust', m, 6, 0.1, 0.4); return true; }
  return false;
}

// Flèche : l'arc se bande chez le tireur ; si elle passe à moins de 3 m de l'oreille (sans être tirée par le héros), elle siffle.
function arrow(a, d) {
  at('bow_draw', a, 1.4, 0.7);
  const A = V.A, x0 = a.position.x, z0 = a.position.z, dx = d.position.x - x0, dz = d.position.z - z0, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((A.lx - x0) * dx + (A.lz - z0) * dz) / l2)), px = x0 + dx * t, pz = z0 + dz * t;
  if (t > 0.15 && (A.lx - px) ** 2 + (A.lz - pz) ** 2 < 9) setTimeout(() => atXZ('arrow_whiz', px, pz, 1.5, 0.8), 150 + t * 250);
}

const COOK = new Set();
export function feedV22(app, ev) {
  if (!V.A || !V.A.ctx || V.A.ctx.state !== 'running') return;
  const s = app.state;
  for (const e of ev) {
    if (e.t === 'hit' || e.t === 'miss') {
      const a = meshOf(e.a), d = meshOf(e.d); if (!a || beastOf(s, e.a)) continue;
      const w = gearOf(s, e.a).weapon, sw = swingOf(w);
      if (weaponFam(w) === 'bow' && d) arrow(a, d); else if (sw) at(sw[0], a, 1.3, 0.6, sw[1]);
      if (e.t === 'miss') trail(e.a, TRAIL[weaponFam(w)]);
    } else if (e.t === 'stagger') { const m = meshOf(e.idx); if (at('guard_break', m, 1.2, 0.85)) fx('guard_break', m, 8, 1.2, 0.6); }
    else if (e.t === 'placed' && e.kind === 'harvest' && e.x !== undefined) {
      const x = e.x * 2, z = e.y * 2;
      if (e.sub === 'tree') { atXZ('act_tree_fall', x, z, 2, 1); setTimeout(() => atXZ('act_log_split', x, z, 0.5, 0.7), 1400); fxXZ('wood_chips', x, z, 10); }
      else if (e.sub === 'rubble') { atXZ('act_rock_crumble', x, z, 0.5, 0.9); fxXZ('stone_chips', x, z, 12); }
    } else if (/^climb_(fall|top|end|crack)$/.test(e.t) && !e.cut) {
      const m = meshOf(e.idx); if (!m) continue;
      if (e.t === 'climb_fall') { at('act_climb_slip', m, 1.5, 0.8); fx('climb_dust', m, 8, 1); }
      else if (e.t === 'climb_crack') at(WOOD.test(e.k || '') ? 'act_climb_scrape_wood' : 'act_climb_scrape_stone', m, 1.5, 0.7);
      else { at('act_climb_land', m, 0.2, 0.8); fx('climb_dust', m, 6, 0.1); }
    } else if (e.t === 'camp_cook' && !COOK.has(e.idx)) { // la marmite bout : trois bouillons, 1,5 s d'écart, et la vapeur
      const m = meshOf(e.idx); if (!m) continue; COOK.add(e.idx);
      for (let k = 0; k < 3; k++) setTimeout(() => { at('act_cauldron_bubble', m, 0.5, 0.5); fx('cauldron_steam', m, 4, 0.7, 0.6); if (k === 2) COOK.delete(e.idx); }, k * 1500);
    } else if (e.t === 'crafted' && /ingot|sword|axe|mace|dagger|spear|mail|plate|helm|hatchet|pickaxe|sickle|hook|bolt/.test(e.out || '')) {
      const m = meshOf(s.playerIdx); setTimeout(() => { if (at('act_forge_quench', m, 0.9, 0.8)) fx('cauldron_steam', m, 8, 0.9, 1); }, 600);
    } else if (e.t === 'combat_start') for (const k of PACK) ready(V.A, k); // prêts avant le premier coup
  }
}

// Instants des gestes de travail (clips de métier) : le son EAV-5 et ses éclats remplacent la synthèse ; la voix « work » 1 frappe sur 7.
function touchV22(name, m, clip) {
  const c = (clip || '').split('@')[0], u = m.userData, A = V.A;
  if ((m.position.x - (A.lx || 0)) ** 2 + (m.position.z - (A.lz || 0)) ** 2 > 28 * 28) return false;
  if (name === 'grip' && /^climb/.test(c)) { const cl = V.app.state.up && V.app.state.up.on && V.app.state.up.on[(u.entityId | 0) - 1]; return at(WOOD.test((cl && cl.k) || '') ? 'act_climb_grip_wood' : 'act_climb_grip_stone', m, 1.4, 0.6); }
  const W = WORK[name + ':' + c]; if (!W) return false;
  const wk = activeWork(V.app.state, (u.entityId | 0) - 1), eng = !!wk && !!wk.hero; // à l'ouvrage coup par coup (work_act : le héros ; les habitants, la forge et les autres postes gardent le son du geste) : le coup sonne quand l'étape aboutit (audio_elem), pas deux fois
  if (!eng && !at(W[0], m, 0.9, 0.8)) return false;
  if (W[1] && !eng) fx(W[1], m, W[1] === 'forge_sparks' ? 10 : 6, 0.8, 1);
  if (W[0] === 'act_anvil' && (u.anv22 = (u.anv22 | 0) + 1) % 6 === 0) setTimeout(() => at('act_forge_bellows', m, 0.8, 0.6), 500); // le soufflet toutes les 6 frappes
  if (W[2] && (u.wk22 = (u.wk22 | 0) + 1) % 7 === 3) sayFx((u.entityId | 0) - 1, 'work', m, 0.5); // un ahan de loin en loin, pas toutes les 4 frappes
  u.folT = A.ctx.currentTime;
  return true;
}

// Appelé par audio.wireGameAudio, après wireClipSounds (on reprend TOUCH.sound pour passer d'abord par EAV-5).
export function wireV22(app, A, P) {
  V.A = A; V.P = P; V.app = app;
  const base = TOUCH.sound;
  if (base && !base.v22) { TOUCH.sound = (name, m, clip) => { if (m && A.ctx && A.ctx.state === 'running' && touchV22(name, m, clip)) return; base(name, m, clip); }; TOUCH.sound.v22 = true; }
  wireV22Life(app, A, P);
  return V;
}
wireV22.state = V;
