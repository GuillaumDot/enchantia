// www/src/audio_events.js — Sons des événements qui restaient muets (branché par audio.js sur les événements du cœur, sur les gestes du
// joueur et sur l'interface). Équiper / retirer, manger, boire, panser, ramasser, abattre un arbre, miner, cueillir, bâtir, allumer un feu,
// effondrement, ordres d'escouade, objectif atteint, jalon, crise, mariage, naissance, saison, aube (coq), sauvegarde, apprivoisement,
// chute d'un corps, morsure, début de combat, tour du joueur ; gestes : hache, pioche, pêche, cuisine, dépeçage, caresse, dialogue ;
// interface : fenêtre, tiroir, fouille, dialogue, annonce, refus ; nouvelle quête, changement de posture.
import { getNpc } from './state.js';
import { COOKING_MATRIX } from './data_gear.js';
import { cryAt } from './audio_fx.js'; import { ambTo } from './audio_ear.js';
import { REAL } from './audio_files.js';

const N = {}, HEAR2 = 26 * 26, METAL = /sword|axe|mace|dagger|spear|mail|plate|helm|shield|iron|steel|hammer|pick|sickle|knife/;
const DENY = /^(Impossible|Trop loin|Aucun|Plus d'|Attendez|Rien |Touche |Il te faut|Il faut|Pas assez|Sac plein)|requis|manque/;
const U = { q: -1, post: -1, ui: null, open: 0, toast: '', t: 0, last: 0, line: '', who: -1, duck: false, A: null };

export function useSound(key) { // objet consommé -> son
  if (!key) return 'syn_ui_talk';
  if (/bandage|tourniquet/.test(key)) return 'syn_bandage';
  const c = COOKING_MATRIX[key];
  return /^potion_|flask|water|milk/.test(key) || (c && c.drink) ? 'syn_drink' : 'syn_chew';
}
export function equipSound(key) { return !key ? 'syn_equip_cloth' : /bow/.test(key) ? 'syn_equip_bow' : METAL.test(key) ? 'syn_equip_metal' : 'syn_equip_cloth'; }
export function craftSound(out) { // fabrication hors forge ('' : la forge garde ses fichiers, audio_fx.js)
  const k = out || '', c = COOKING_MATRIX[k];
  if (c) return c.drink ? 'syn_drink' : 'syn_sizzle';
  return /^potion_|tonic|brew/.test(k) ? 'syn_drink' : /bandage|cloth|rope|leather|wool|thread|waterskin|satchel|hidebag|pack|basket/.test(k) ? 'syn_equip_cloth' : /plank|bow|arrow|shaft|chest|table|bed|chair|door|wall|fence|palis|campfire|torch|wood|int_/.test(k) ? 'syn_build' : '';
}

function repeat(P, key, x, z, n, gap, vol = 1) { for (let i = 0; i < n; i++) setTimeout(() => P.playAt(key, x, 1, z, vol), i * gap); } // geste répété (3 coups de hache)

// L'aube : le coq du poulailler le plus proche chante, un autre lui répond plus loin ; sans poule en vue, le coq d'un village voisin.
function crow(app, s, P, pm) {
  const key = REAL.beast_rooster ? 'beast_rooster' : 'syn_rooster', L = []; if ((getNpc(s, s.playerIdx, N).zone | 0) > 2) return;
  for (const m of app.ctx.entityMeshes.values()) if (m.userData.kind === 'chicken') L.push([(m.position.x - pm.position.x) ** 2 + (m.position.z - pm.position.z) ** 2, m.position, m.userData.entityId | 0]);
  L.sort((a, b) => a[0] - b[0]); const a = L[0] ? L[0][1] : { x: pm.position.x + 9, z: pm.position.z - 7 }, id = L[0] ? L[0][2] : s.day | 0;
  P.playAt(`${key}@${(0.94 + (id % 7) * 0.02).toFixed(2)}`, a.x, 1.5, a.z);
  setTimeout(() => P.playAt(`${key}@${(0.92 + (id * 3 % 9) * 0.02).toFixed(2)}`, 2 * a.x - pm.position.x + 12, 2, a.z - 14, 0.45), 1900 + (id % 5) * 420);
}

export function feedSoundEvents(app, ev, P) { // événements du cœur, après audio_fx.feedAudioFx
  const s = app.state, meshes = app.ctx.entityMeshes, pm = meshes.get(s.playerIdx + 1); let k = 0;
  const near = (m) => !!m && !!pm && (m.position.x - pm.position.x) ** 2 + (m.position.z - pm.position.z) ** 2 < HEAR2;
  const at = (key, m, vol = 1, pr = 1) => { if (near(m)) { P.playAt(key, m.position.x, 1, m.position.z, vol, pr); k++; } };
  const cell = (key, e, vol = 1) => { if (e.x === undefined) P.playUi(key, vol); else P.playAt(key, e.x * 2, 1, e.y * 2, vol); k++; };
  for (const e of ev) {
    const mine = e.idx === s.playerIdx, m = e.idx !== undefined ? meshes.get(e.idx + 1) : null;
    switch (e.t) {
      case 'equip': if (mine) { P.playUi(equipSound(e.key)); k++; } break;
      case 'use': if (mine) { P.playUi(useSound(e.key)); k++; } else at(useSound(e.key), m, 0.7); break;
      case 'camp_take': P.playUi('syn_pickup'); k++; break; // ramasser / poser un objet : sa matière sonne (audio_acts.js)
      case 'placed':
        if (e.kind === 'regrow' || e.kind === 'nature') break; // repousse, vie de la forêt (forest_life.js) : silencieuses
        if (e.kind !== 'harvest') cell(/fire|torch|brazier|forge/.test(e.kind || '') ? 'syn_ignite' : 'syn_build', e);
        else if (e.sub === 'tree') { cell('wood_break', e); cell('syn_thud', e, 0.8); } // l'arbre tombe
        else cell(e.sub === 'bush' ? 'syn_rustle' : 'syn_drop', e);
        break;
      case 'mine_cut': cell('act_rock_crumble', e); break;
      case 'mine_open': for (let i = 0; i < 3; i++) setTimeout(() => cell(i < 2 ? 'act_mine' : 'act_rock_crumble', e), i * 260); break;
      case 'mine_go': if (e.idx === s.playerIdx) for (let i = 0; i < 3; i++) setTimeout(() => cell(e.k === 'up' || e.k === 'down' ? 'step_wood' : 'step_stone', e), i * 190); break; // quelques pas sur la roche, ou sur l'échelle
      case 'mine_fall':
      case 'sf_crash': cell('wood_shatter', e); break;
      case 'collapse': cell('wood_shatter', e); cell('syn_rumble', e); break;
      case 'work_piece': cell(/^(base|wall)$/.test(e.k) ? 'act_rock_crumble' : 'act_build_hammer', e, 0.6); break; // une pièce du chantier prend sa place
      case 'work_hit': cell(e.m === 'stone' ? 'act_mine' : 'syn_surf_wood', e, 0.9); break;
      case 'work_creak': cell('door_creak', e, 1); cell('wood_break', e, 0.5); break;
      case 'work_fall': cell('wood_shatter', e, Math.min(1, 0.5 + e.list.length * 0.1)); if (e.list.length > 2) cell('syn_rumble', e, 0.8); break;
      case 'lightning': cell('syn_rumble', e, 1); cell('wood_break', e, 0.7); break; // la foudre fend un grand arbre (forest_life.js)
      case 'explosion': cell('grisou_detonate', e); break;
      case 'squad_order': P.playUi('syn_whistle'); k++; break;
      case 'squad_arrive': P.playUi('syn_ui_talk'); k++; break;
      case 'squad_flee': if (near(m) && cryAt(s, e.idx, 'alert', m, 1, P)) k++; break;
      case 'waypoint_reached': P.playUi('syn_chime'); k++; break;
      case 'milestone': P.playUi('syn_fanfare'); k++; break;
      case 'crisis': case 'caravan_lost': case 'feud': case 'betrayal': P.playUi('syn_horn', 0.8); k++; break;
      case 'buried': case 'succession': case 'dynasty_end': P.playUi('syn_toll'); k++; break;
      case 'caravan_ok': P.playUi('coin'); k++; break;
      case 'wedding': if (near(meshes.get(e.a + 1)) || near(meshes.get(e.b + 1))) { P.playUi('syn_bells', 0.7); k++; } break;
      case 'birth': if (near(m) && cryAt(s, e.idx, 'idle', m, 0.8, P)) k++; break;
      case 'season': P.playUi('syn_season'); k++; break;
      case 'day': P.playUi('syn_dawn', 0.6); if (pm) crow(app, s, P, pm); k++; break;
      case 'camp_save': P.playUi('syn_save'); k++; break;
      case 'save_fail': case 'save_oversize': P.playUi('syn_ui_deny'); k++; break;
      case 'tamed': at(REAL.beast_puppy ? 'beast_puppy' : 'syn_whine', m); P.playUi('syn_chime', 0.6); k++; break;
      case 'death': {
        if (!near(m)) break;
        setTimeout(() => P.playAt('syn_thud', m.position.x, 0.3, m.position.z, 0.9, m.userData.kind === 'chicken' || m.userData.kind === 'rat' ? 2 : 1), 420); k++; break; // le corps touche le sol (son dernier cri : audio_fx)
      }
      case 'scuffle': { const a = meshes.get(e.a + 1), d = meshes.get(e.d + 1); if (a && a.userData.beast) at('syn_bite', d, 0.8); else at('syn_swing', a, 0.6); break; }
      case 'miss': at('syn_swing', meshes.get(e.a + 1), 0.5); break;
      case 'shove': at('syn_thud', meshes.get(e.d + 1), 0.9); break;
      case 'fray': if (e.k === 'hit') at('syn_thud', meshes.get(e.d + 1), 0.7, 1.2); break; // coup de poing d'une rixe (amity_fray.js) : le son de la bourrade, plus sec // gestes du combat tactique (combat_env.js, combat_ai.js, fight_ai.js)
      case 'throw': at('syn_swing', meshes.get(e.a + 1), 0.6, 1.3); at('syn_thud', meshes.get(e.d + 1), 0.5, 1.6); break;
      case 'guard': at('syn_equip_metal', m, 0.5); break;
      case 'stagger': at('syn_drop', m, 0.6); break;
      case 'care': at('syn_bandage', meshes.get(e.a + 1), 0.8); break;
      case 'ally_heal': at('syn_bandage', m, 0.8); break;
      case 'rout': if (near(m) && cryAt(s, e.idx, 'fear', m, 0.7, P)) k++; break;
      case 'combat_start': P.playUi('syn_sting'); k++; break;
      case 'turn': if (e.player) { P.playUi('syn_turn'); k++; } break;
      case 'crafted': { const key = craftSound(e.out); if (!key) break; if (mine || e.idx === undefined) P.playUi(key); else if (near(m)) P.playAt(key, m.position.x, 1, m.position.z, 0.7); else break; k++; break; } // l'ouvrage d'un autre : là où il est, si on est à portée
      case 'intent': if (e.ok && (e.type === 'tavern' || e.type === 'drink')) { P.playUi(e.type === 'tavern' ? 'syn_mug' : 'syn_drink'); k++; } else if (e.ok && (e.type === 'heal' || e.type === 'act')) { P.playUi('syn_bandage'); k++; } break;
      default:
    }
  }
  return k;
}

// Geste du joueur sur le monde (interact_fx : option choisie `o`, interaction `it`) -> son joué là où il agit. Retourne la clé jouée.
export function interactSound(o, it) {
  if (it.kind === 'butcher') return 'syn_butcher';
  if (it.kind === 'sign') return 'ui_parchment';
  if (it.kind === 'talk') return 'voice'; // la réplique d'accueil parle d'elle-même (stepSoundPoll)
  if (o === 'chop' || o === 'planche' || o === 'planches') return 'syn_chop';
  if (o === 'mine') return 'syn_mine';
  if (o === 'drink' || o === 'lait') return 'syn_drink';
  if (o === 'fish') return 'syn_cast';
  if (o === 'gather' || o === 'search') return 'syn_rustle';
  if (o.startsWith('cook')) return 'syn_sizzle';
  if (o === 'ug_dig' || o === 'ug_shut') return 'syn_mat_stone'; // des pierres ôtées de la bouche, ou jetées dessus (under_road.js)
  if (o === 'lure' || o === 'tame') return 'syn_chew';
  if (o === 'pet' || o === 'observe') return 'voice';
  return '';
}

function pollUi(P) { // fenêtres, tiroir, fouille, dialogue : son d'ouverture / fermeture ; annonce : note ou refus
  const D = U.ui || (U.ui = {}), now = typeof performance !== 'undefined' ? performance.now() : 0;
  for (const [k, sel] of [['win', '.win'], ['dlg', '.dlg'], ['loot', '.loot'], ['drw', '.hud-drawer'], ['toast', '.hud-toast']]) if (!D[k] || !D[k].isConnected) D[k] = document.querySelector(sel);
  const on = (el) => !!el && !el.hidden && !el.classList.contains('hidden');
  const open = (on(D.win) ? 1 : 0) | (on(D.dlg) ? 2 : 0) | (on(D.loot) ? 4 : 0) | (on(D.drw) ? 8 : 0);
  if (open !== U.open) { const more = open & ~U.open; P.playUi(more & 8 ? 'syn_ui_slide' : more & 2 ? 'syn_ui_talk' : more ? 'syn_ui_open' : 'syn_ui_close'); U.open = open; U.last = now; }
  const text = D.toast && D.toast.classList.contains('on') ? D.toast.textContent : '';
  if (text && text !== U.toast && now - U.last > 180) P.playUi(DENY.test(text) ? 'syn_ui_deny' : 'syn_ui_note');
  U.toast = text;
}

export function stepSoundPoll(app, P, p) { // 4 Hz (audio.js) : nouvelle quête, posture du héros, état de l'interface, répliques du dialogue
  const s = app.state, q = s.quests ? s.quests.length : 0, D = app.dlg, line = D && D.src ? D.full || '' : '';
  if (line !== U.line) { U.line = line; if (!line && P.hush && U.who >= 0) P.hush(U.who); U.who = line ? D.idx : -1; if (line && D.idx >= 0 && P.say) P.say(D.idx, line, 'auto', { cut: true }); } // chaque réplique est dite à la voix du PNJ, il se tait quand on la passe ou qu'on ferme
  if (U.A && U.A.ctx && !!line !== U.duck) { U.duck = !!line; ambTo(U.A, 'talk', !!line); } // on baisse le monde pour écouter
  if (U.q >= 0 && q > U.q) P.playUi('syn_quest_new');
  U.q = q;
  if (U.post >= 0 && p.posture !== U.post) P.playUi('syn_equip_cloth', 0.5);
  U.post = p.posture | 0;
  if (typeof document !== 'undefined') pollUi(P);
}

export function wireSoundEvents(app, A, P) { // appelé par audio.wireGameAudio
  U.A = A;
  app.onInteract = (o, it) => { // geste du joueur (interact_fx.js)
    const s = app.state, key = interactSound(o || '', it || {}), pm = app.ctx.entityMeshes.get(s.playerIdx + 1), x = pm ? pm.position.x : 0, z = pm ? pm.position.z : 0;
    const tm = it && it.idx !== undefined ? app.ctx.entityMeshes.get(it.idx + 1) : null;
    if (key === 'voice' && it.kind === 'talk') { /* l'accueil du dialogue porte la voix */ }
    else if (key === 'voice') { if (it.idx !== undefined && tm) cryAt(s, it.idx, 'idle', tm, 0.6, P); }
    else if (key === 'syn_chop' || key === 'syn_mine') { if (!(pm && pm.userData.rig && pm.userData.rig.flow)) repeat(P, key, it.x !== undefined ? it.x * 2 : x, it.y !== undefined ? it.y * 2 : z, 3, 330); } // squelette : le son tombe avec chaque coup du geste (anim_live.js)
    else if (key) P.playAt(key, x, 1, z);
    return key;
  };
  if (typeof document !== 'undefined') document.addEventListener('click', () => setTimeout(() => { if (A.ctx && A.ctx.state === 'running') pollUi(P); }, 40), { passive: true });
  return U;
}
stepSoundPoll.state = U;
