// www/src/life_fx.js — La vie du monde rendue visible et audible (côté rendu) : coups échangés hors combat (loup sur sa proie, garde
// contre brigand) -> animation, éclats, cri ; alarme criée par les villageois, hurlement de la meute qui part en chasse, grognement
// d'avertissement, déroute d'une bande, veillée d'un mort. Ce que les témoins pensent des actes du héros : society.js (cœur) et ui_society.js.
import { getNpc, hash2D } from './state.js';
import { playAction } from './anim3d.js';
import { spawnParticles } from './vfx3d.js';
import { spawnFloatingText } from './vfx_text.js';
import { faceToward } from './loco.js';
import { pickBark, showBark } from './npc_barks.js';
import { sayFx } from './audio_fx.js';

const N = {}, FR = { bread: 'du pain', cheese: 'du fromage', bandage: 'un bandage' }, HEAR2 = 26 * 26; // au-delà de 26 m : ni texte ni son
let lastSnd = 0;

export function lifeToast(app, text) {
  const t = app.hud && app.hud.toast; if (!t) return false;
  t.textContent = text && text.replace(/ (?=[:;!?»])/g, '\u00a0'); t.classList.add('on'); clearTimeout(t._life); t._life = setTimeout(() => t.classList.remove('on'), 3200);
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

function voice(app, idx, kind, mesh, gap = 0.5) { // le cri de l'être lui-même, à sa voix (audio_fx)
  const now = app.ctx.time || 0; if (!mesh || now - lastSnd < gap || !sayFx(idx, kind, mesh)) return false; lastSnd = now; return true;
}

const CALM = { mourn: 1, gift: 1, ally_heal: 1, squad_back: 1, dread: 1 }; // dit, pas crié
function say(app, s, idx, kind, hostile) {
  const ctx = app.ctx, m = ctx.entityMeshes.get(getNpc(s, idx, N).entityId);
  if (!showBark.there(m) || !ctx.barks) return null;
  const child = (N.ageLife & 7) < 3 && !(N.bitFlags & 256) && (kind === 'beast' || kind === 'bandit');
  showBark(ctx.barks, m, pickBark.alarm(child ? 'child' : kind, hash2D(idx, s.tick, s.seed) >>> 0), hostile || (!CALM[kind] && 'cry')); // une alarme n'attend pas la fin d'un salut
  m.userData.talkT = 2.4;
  return m;
}

const giftTo = (app) => (key) => lifeToast(app, `On t'offre ${FR[key] || key}.`); // à part : née dans feedLifeFx, elle gardait le premier corps du héros en mémoire

// Événements du cœur drainés par main.onEvents (après fx_router). Retourne le nombre d'événements de vie traités.
export function feedLifeFx(app, ev) {
  const s = app.state, ctx = app.ctx, meshes = ctx.entityMeshes; let k = 0;
  if (!ctx.onGift) ctx.onGift = giftTo(app);
  const pm = meshes.get(s.playerIdx + 1);
  const close = (m) => !!m && !!pm && (m.position.x - pm.position.x) ** 2 + (m.position.z - pm.position.z) ** 2 < HEAR2;
  for (const e of ev) {
    if (e.t === 'scuffle') {
      const a = meshes.get(e.a + 1), m = meshes.get(e.d + 1); k++;
      if (!a || !m || !close(m)) continue;
      faceToward(a, m.position.x, m.position.z); playAction(a, 'attack', m); if (e.dead && a.userData.beast) a.userData.killT = 1.5; // la morsure qui tue : il secoue sa prise (beast_pounce)
      if (!e.dead) { faceToward(m, a.position.x, a.position.z); playAction(m, 'hit', a); }
      spawnParticles(ctx.vfx, 'impact', m.position.x, m.position.y + 0.9, m.position.z, 4, 0.5, 1);
      spawnFloatingText(ctx.floatText, 'damage', `${e.dmg}`, m.position.x, m.position.y + 1.6, m.position.z);
      if (!voice(app, e.a, 'attack', a)) voice(app, e.d, e.dead ? 'death' : 'pain', m);
    } else if (e.t === 'fray') { // rixe entre bourgs : le poing porte (les corps jouent par gest_events.js)
      const m = e.k === 'hit' ? meshes.get(e.d + 1) : null; if (!m || !close(m)) continue; k++;
      spawnParticles(ctx.vfx, 'impact', m.position.x, m.position.y + 1.3, m.position.z, 3, 0.4, 1); if (e.dmg) spawnFloatingText(ctx.floatText, 'damage', `${e.dmg}`, m.position.x, m.position.y + 1.6, m.position.z);
      if (!voice(app, e.d, 'pain', m)) voice(app, e.a, 'attack', m);
    } else if (e.t === 'alarm' || e.t === 'rout' || e.t === 'mourn' || e.t === 'growl' || e.t === 'ally_engage' || e.t === 'ally_heal' || e.t === 'feud' || e.t === 'squad_join' || e.t === 'squad_back') {
      if (e.t === 'feud') lifeToast(app, e.n > 1 ? 'La garde se retourne contre toi.' : 'On ne se laissera pas faire.'); // le prix de la faute : justice.js
      if (e.kind === 'ally' && !close(meshes.get(e.idx + 1))) lifeToast(app, 'Une de tes recrues est attaquée !');
      const beast = e.idx >= 0 && getNpc(s, e.idx, N).bitFlags & 256, kind = e.t === 'alarm' ? e.kind : beast && e.t === 'rout' ? 'yelp' : beast && /^squad_/.test(e.t) ? 'growl' : e.t === 'squad_join' && e.foe ? 'kin_join' : e.t, m = say(app, s, e.idx, kind, e.t === 'growl' || e.t === 'rout'); k++;
      if (m && m.userData.beast && /^(squad|ally_heal)/.test(e.t) && close(m)) voice(app, e.idx, 'idle', m, 1.5); // une bête de la troupe ; les gens : leur bulle se dit (audio_life), l'alarme et la déroute se crient (audio_acts, audio_events)
      if (e.t === 'growl' && m) faceToward(m, pm ? pm.position.x : m.position.x, pm ? pm.position.z : m.position.z);
    } else if (e.t === 'lend_back') { k++; lifeToast(app, `${e.drop ? 'Laissé à terre par qui te quitte' : 'On te rend'} : ${e.items.join(', ')}.`); // mate_gear.settle
    } else if (e.t === 'howl') k++; // son hurlement et le chœur qui répond : audio_acts.js
  }
  return k;
}
