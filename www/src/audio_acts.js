// www/src/audio_acts.js — Les actes qui restaient muets, et le bruit de chaque objet selon sa matière (audio_mat.js).
// Voix : alarme et sommation crient, l'allié appelle, le fuyard et le témoin d'un carnage ont peur, le ranimé reprend son souffle, le
// héros bâille au réveil, deux PNJ qui s'apprécient rient (qui se détestent grognent), le maître approuve. Bêtes : le loup hurle en
// chasse, la bête grogne (cris de bête, jamais de voix humaine). Corps : chute, glissade, plaie, os qui casse, membre tranché, oreilles
// qui sifflent après un coup à la tête. Objets : ce qu'on ramasse, pose, lâche ou lance sonne selon sa matière, son poids et le sol ; un
// coup sur des plates sonne le métal, sur des mailles cliquette ; une arme de bois toque ; le poing claque. Portes de bois qui grincent
// (chacune son grincement), herses, serrures, prison. Pas : mailles, plates, cuir et bourse lourde s'entendent à chaque pas.
import { getNpc, hash2D } from './state.js';
import { getCell } from './grid.js';
import { objectSound, surfaceOf, gearRattle, matOf } from './audio_mat.js';
import { cryAt } from './audio_fx.js';
import { MATH_CAPS } from './data_world.js';
import { stepLifeAudio } from './audio_life.js';

const N = {}, W = {}, L = [], FL = MATH_CAPS.FLAGS, HEAR2 = 30 * 30;
const R = { last: new Map(), t: 0 };

function witness(s, of, by) { // le vivant (humain) le plus proche de la victime, à moins de 8 cases : c'est lui qui crie
  if (of === undefined || of < 0) return -1;
  const v = getNpc(s, of, W), vx = v.gridX, vy = v.gridY; let best = -1, bd = 65;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === of || i === by || i === s.playerIdx) continue;
    const f = s.dv.getUint32(i * 64 + 32, true); if ((f & (FL.ALIVE | FL.BEAST)) !== FL.ALIVE) continue;
    const d = (s.dv.getInt16(i * 64 + 4, true) - vx) ** 2 + (s.dv.getInt16(i * 64 + 6, true) - vy) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
const most = (got) => { let k = '', n = 0; for (const key in got || {}) if ((got[key] | 0) > n) { n = got[key] | 0; k = key; } return k; };

// Événements du cœur (après audio_fx et audio_events). P = { playAt, playUi, say }. Retourne le nombre de sons lancés.
export function feedActSounds(app, ev, P, winter = false) {
  const s = app.state, meshes = app.ctx.entityMeshes, pm = meshes.get(s.playerIdx + 1); let k = 0;
  const mOf = (i) => (i !== undefined && i >= 0 ? meshes.get(i + 1) : null);
  const near = (x, z) => !!pm && (x - pm.position.x) ** 2 + (z - pm.position.z) ** 2 < HEAR2;
  const at = (key, m, vol = 1, pr = 1, y = 1) => { if (m && near(m.position.x, m.position.z)) { P.playAt(key, m.position.x, y, m.position.z, vol, pr); k++; } };
  const cell = (key, x, y, vol = 1, pr = 1) => { if (near(x * 2, y * 2)) { P.playAt(key, x * 2, 0.5, y * 2, vol, pr); k++; } };
  const obj = (key, act, x, y, vol = 1) => { if (!key || !near(x * 2, y * 2)) return; for (const [c, v, pr] of objectSound(key, act, surfaceOf(getCell(s.grid, x, y), winter), L)) { P.playAt(c, x * 2, act === 'drop' ? 0.1 : 0.9, y * 2, v * vol, pr); k++; } };
  const say = (i, what, lvl) => { if (P.say && i >= 0 && !(getNpc(s, i, N).bitFlags & FL.BEAST) && P.say(i, what, lvl)) k++; };
  const ouch = (i) => { if (i !== s.playerIdx) say(i, 'ouch', 'call'); };
  const cry = (i, kind, vol) => { const m = mOf(i); if (m && near(m.position.x, m.position.z) && cryAt(s, i, kind, m, vol, P)) k++; };
  const heard = ev.some((e) => e.t === 'intent' && e.type === 'door'); // le héros pousse la porte : fx_router joue déjà le grincement
  for (const e of ev) {
    const m = mOf(e.idx), mine = e.idx === s.playerIdx;
    switch (e.t) {
      case 'alarm': say(e.idx, 'alarm', 'shout'); break;
      case 'halt': say(e.idx, 'halt', 'shout'); break;
      case 'ally_engage': say(e.idx, 'call', 'call'); break;
      case 'fled': if (!mine) say(e.idx, 'fear', 'shout'); break;
      case 'terror': say(witness(s, e.of, e.by), 'fear', 'shout'); break;
      case 'revive': say(e.idx, 'gasp', 'talk'); break;
      case 'wake': say(e.idx, 'yawn', 'murmur'); break;
      case 'pair': say(e.a, (e.v | 0) >= 0 ? 'chuckle' : 'angry', 'murmur'); break;
      case 'lesson': say(e.by, 'yes', 'talk'); break;
      case 'howl': { const k0 = k; cry(e.idx, 'howl', 1); if (m && k > k0) stepLifeAudio.answer(s, e.idx, 'idle', m, meshes); break; } // la meute reprend, les chiens aboient : seulement si le hurlement a sonné
      case 'growl': cry(e.idx, 'alert', 0.6); break;
      case 'fall': case 'down': at('syn_fall', m, e.t === 'down' ? 1 : 0.9, getNpc(s, e.idx, N).bitFlags & FL.BEAST ? 0.8 : 1, 0.3); if (e.t === 'fall') ouch(e.idx); break;
      case 'slip': at('syn_slip', m, 0.8, 1, 0.2); at('syn_fall', m, 0.7, 1, 0.3); ouch(e.idx); break;
      case 'gash': at('syn_gash', m, 0.8); break;
      case 'fracture': at('syn_crack', m, 1); ouch(e.idx); break;
      case 'sever': at('syn_crack', m, 1, 0.8); at('syn_gash', m, 1, 0.8); break;
      case 'behead': at('syn_gash', m, 1, 0.7); at('syn_crack', m, 0.8, 0.7); break;
      case 'daze': if (mine) { P.playUi('syn_ring', 0.9); k++; } else at('syn_surf_soft', m, 0.6); break;
      case 'disarm': if (m) { const n = getNpc(s, e.idx, N); obj(e.key, 'drop', n.gridX, n.gridY); } break;
      case 'pickup': obj(most(e.got), 'take', e.x, e.y); break;
      case 'put_down': obj(e.key, 'drop', e.x, e.y, mine ? 0.9 : 0.7); break;
      case 'lob': obj(typeof e.item === 'string' ? e.item : e.item && e.item.key, 'drop', e.x, e.y); break;
      case 'bash': cell(e.broken ? 'wood_shatter' : 'syn_surf_wood', e.x, e.y, 1, 0.8); break;
      case 'hit': hitLayer(s, e, mOf(e.d), at); break;
      case 'door': { if (heard && e.open) break; const pr = 0.85 + (hash2D(e.x | 0, e.y | 0, 41) >>> 0) % 30 / 100; // chaque porte a son grincement
        if (String(e.key)[0] === 'g') cell('syn_gate', e.x, e.y, 0.9); else if (e.open) cell('syn_door_wood', e.x, e.y, 0.8, pr); else { cell('syn_surf_wood', e.x, e.y, 0.7, 1.2); cell('syn_lock', e.x, e.y, 0.6); } break; }
      case 'jailed': P.playUi('syn_gate', 0.7); P.playUi('syn_lock', 0.8); k += 2; break;
      case 'released': P.playUi('syn_lock', 0.8); k++; break;
      case 'jailbreak': cell('syn_gate', e.x, e.y); break;
      case 'expelled': P.playUi('syn_gate', 0.5); k++; break;
      case 'tithe': P.playUi('syn_mat_coin', 0.8); k++; break;
      case 'weapon_named': case 'talent': case 'feat': if (mine) { P.playUi('syn_chime', 0.8); k++; } break;
      case 'disc_up': if (mine) { P.playUi(e.tier ? 'syn_fanfare' : 'syn_chime', 0.8); k++; } break;
      case 'prosthetic': at('syn_mat_wood', m, 0.8, 0.8); break;
      case 'ignite': cell('syn_ignite', e.x, e.y, 0.7); break;
      case 'steam': cell('syn_sizzle', e.x, e.y, 0.6); break;
      case 'cover_break': cell('wood_break', e.x, e.y, 0.6); break;
      case 'ritual': at(e.ok ? 'syn_season' : 'syn_rumble', m, 0.7); break;
      case 'manhunt': P.playUi('syn_horn', 0.6); k++; break;
      case 'ko': if (e.k === 'blow') { at('syn_fall', m, 0.9, 0.9, 0.3); if (mine) { P.playUi('syn_ring', 0.8); k++; } } break; // assommé : il s'effondre (afflict.js)
      case 'ko_wake': say(e.idx, 'gasp', 'murmur'); break;
      case 'poisoned': say(e.idx, 'grunt', 'talk'); break;
      case 'knack_up': if (mine) { P.playUi(e.r >= 4 ? 'syn_fanfare' : 'syn_chime', 0.7); k++; } break; // un rang de plus (knack.js)
      case 'spotted': case 'recognized': say(e.by, 'gasp', 'talk'); break; // « C'est lui ! » (wanted.js, interact_news.js)
      case 'nudge': at('syn_mat_cloth', m, 0.7); break;
      default:
    }
  }
  return k;
}

function hitLayer(s, e, m, at) { // la matière de ce qui est frappé (armure) ou de ce qui frappe (bois, poing)
  if (!m || !(e.dmg >= 0) || /^(fire|frost|storm|leech)$/.test(e.env || '')) return; // un sort : ni fer ni poing (spell_fx.js)
  const dg = s.ext[e.d] && s.ext[e.d].gear, ag = s.ext[e.a] && s.ext[e.a].gear, rat = dg ? gearRattle(dg, false) : '';
  if (rat === 'syn_mat_metal' || rat === 'syn_mat_chain') return at(rat, m, 0.6, rat === 'syn_mat_metal' ? 0.75 : 1, 1.2);
  const wk = ag && ag.weapon, wm = wk ? matOf(wk).mat : 'flesh';
  if (wm === 'wood') at('syn_mat_wood', m, 0.6, 0.85, 1.2); else if (wm === 'flesh' && !(getNpc(s, e.a, N).bitFlags & FL.BEAST)) at('syn_surf_soft', m, 0.8, 1.3, 1.2);
}

// À chaque pas d'un humain proche (audio.js, ANIM_HOOKS.footstep) : mailles, plates, cuir ou bourse lourde, un pas sur deux.
export function stepRattle(app, mesh, P) {
  const u = mesh && mesh.userData; if (!u || u.beast || !u.entityId) return '';
  const s = app.state, i = u.entityId - 1, e = s.ext[i];
  const key = gearRattle(e && e.gear, i === s.playerIdx && !!(s.wt && s.wt.jingle)); if (!key) return '';
  const n = (R.last.get(i) | 0) + 1; R.last.set(i, n); if (R.last.size > 64) R.last.clear();
  if (n & 1) return '';
  P.playAt(key, mesh.position.x, 1, mesh.position.z, key === 'syn_mat_coin' ? 0.25 : u.faction === 0 ? 0.3 : 0.2, 1.1 + (n & 6) / 40);
  return key;
}
