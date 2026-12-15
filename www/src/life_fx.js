// www/src/life_fx.js — La vie du monde rendue visible et audible (côté rendu) : coups échangés hors combat (loup sur sa proie, garde
// contre brigand) -> animation, éclats, cri ; alarme criée par les villageois, hurlement de la meute qui part en chasse, grognement
// d'avertissement, déroute d'une bande, veillée d'un mort ; et ce que les témoins pensent des morts causées par le joueur (npc_bonds).
import { getNpc, hash2D } from './state.js';
import { playAction } from './anim3d.js';
import { spawnParticles } from './vfx3d.js';
import { spawnFloatingText } from './vfx_text.js';
import { setFxHooks } from './fx_router.js';
import { faceToward } from './loco.js';
import { pickBark, showBark } from './npc_barks.js';
import { voiceKey } from './audio_fx.js';
import { deedOfDeath, witness } from './npc_bonds.js';
import { sideOf } from './relations.js';

const N = {}, FR = { bread: 'du pain', cheese: 'du fromage', bandage: 'un bandage' }, HEAR2 = 26 * 26; // au-delà de 26 m : ni texte ni son
let lastSnd = 0;

export function lifeToast(app, text) {
  const t = app.hud && app.hud.toast; if (!t) return false;
  t.textContent = text; t.classList.add('on'); clearTimeout(t._life); t._life = setTimeout(() => t.classList.remove('on'), 3200);
  return true;
}

// Phrase affichée quand des témoins ont vu le joueur tuer (n témoins, d = variation d'opinion) ; '' si personne n'a rien vu.
export function deedText(kind, n, d) {
  if (!n || !d) return '';
  const who = n > 1 ? `${n} habitants t'ont vu` : 'Un habitant t\'a vu';
  if (kind === 'slay_civil') return `${who} tuer l'un des leurs. Le bourg ne l'oubliera pas.`;
  if (kind === 'slay_stock') return `${who} abattre une bête de ferme. On te regarde de travers.`;
  return `${who} ${kind === 'slay_bandit' ? 'abattre un brigand' : 'tuer la bête'}. On parlera de toi au coin du feu.`;
}

function sound(app, key, mesh, gap = 0.5) {
  const h = setFxHooks({}), now = app.ctx.time || 0;
  if (!key || !h.sound || !mesh || now - lastSnd < gap) return;
  lastSnd = now; h.sound(key, mesh);
}

function say(app, s, idx, kind, hostile) {
  const ctx = app.ctx, m = ctx.entityMeshes.get(getNpc(s, idx, N).entityId);
  if (!m || !m.visible || !ctx.barks) return null;
  const child = (N.ageLife & 7) < 3 && !(N.bitFlags & 256) && (kind === 'beast' || kind === 'bandit');
  showBark(ctx.barks, m, pickBark.alarm(child ? 'child' : kind, hash2D(idx, s.tick, s.seed) >>> 0), hostile);
  m.userData.talkT = 2.4;
  return m;
}

// Événements du cœur drainés par main.onEvents (après fx_router). Retourne le nombre d'événements de vie traités.
export function feedLifeFx(app, ev) {
  const s = app.state, ctx = app.ctx, meshes = ctx.entityMeshes; let k = 0;
  if (!ctx.onGift) ctx.onGift = (key) => lifeToast(app, `On t'offre ${FR[key] || key}.`);
  const pm = meshes.get(s.playerIdx + 1);
  const close = (m) => !!m && !!pm && (m.position.x - pm.position.x) ** 2 + (m.position.z - pm.position.z) ** 2 < HEAR2;
  const by = {}; // dernier agresseur de chacun dans ce lot : une mort n'est l'affaire du héros que si lui ou les siens ont porté le coup
  for (const e of ev) {
    if (e.t === 'hit') by[e.d] = e.a; else if (e.t === 'death' && e.late && e.by >= 0) by[e.idx] = e.by; // mort d'un combattant laissé à terre : l'auteur du coup
    if (e.t === 'scuffle') {
      const a = meshes.get(e.a + 1), m = meshes.get(e.d + 1); k++;
      if (!a || !m || !close(m)) continue;
      faceToward(a, m.position.x, m.position.z); playAction(a, 'attack', m);
      if (!e.dead) { faceToward(m, a.position.x, a.position.z); playAction(m, 'hit', a); }
      spawnParticles(ctx.vfx, 'impact', m.position.x, m.position.y + 0.9, m.position.z, 4, 0.5, 1);
      spawnFloatingText(ctx.floatText, 'damage', `${e.dmg}`, m.position.x, m.position.y + 1.6, m.position.z);
      sound(app, voiceKey(s, e.a, 'effort') || voiceKey(s, e.d, 'pain'), a);
    } else if (e.t === 'alarm' || e.t === 'rout' || e.t === 'mourn' || e.t === 'growl' || e.t === 'ally_engage' || e.t === 'ally_heal' || e.t === 'feud') {
      if (e.t === 'feud') lifeToast(app, e.n > 1 ? 'La garde se retourne contre toi. Ta tête est mise à prix.' : 'On ne se laissera pas faire. Ta tête est mise à prix.');
      if (e.kind === 'ally' && !close(meshes.get(e.idx + 1))) lifeToast(app, 'Une de tes recrues est attaquée !');
      const kind = e.t === 'alarm' ? e.kind : e.t, m = say(app, s, e.idx, kind, e.t === 'growl' || e.t === 'rout'); k++;
      if (m && close(m) && e.t !== 'mourn') sound(app, voiceKey(s, e.idx, e.t === 'growl' ? 'effort' : 'alert'), m, 1.5);
      if (e.t === 'growl' && m) faceToward(m, pm ? pm.position.x : m.position.x, pm ? pm.position.z : m.position.z);
    } else if (e.t === 'howl') { const m = meshes.get(e.idx + 1); k++; if (m) sound(app, 'amb_wolf_howl', m, 6); }
    else if (e.t === 'death' && !e.cause && e.idx !== s.playerIdx) { // mort au combat tactique : toujours l'affaire du joueur et des siens
      const a = e.by ?? by[e.idx], kind = a !== undefined && (a < 0 || sideOf(s, a) !== 0) ? null : deedOfDeath(s, e.idx); if (!kind) continue; // tué par un loup ou un brigand : personne n'en tient rigueur au héros
      const n = getNpc(s, e.idx, N), w = witness(s, kind, n.gridX, n.gridY), text = deedText(kind, w.n, w.d); k++;
      if (text) lifeToast(app, text);
    }
  }
  return k;
}
