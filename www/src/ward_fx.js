// www/src/ward_fx.js — Mise en scène du guet (ward*.js) : guetteurs et héros rendus à hauteur du chemin de ronde ou de la plate-forme
// (rampart_fx.js) et caméra relevée d'autant (ctx.camLift, gfx_cam_follow.js) ; bulles « Qui va là ? », « Aux armes ! »,
// guetteur qui sursaute ; cor ou tocsin à l'alerte, grincement de la herse qu'on lève, flèches tirées du rempart (vfx_physics) ;
// bandeau quand l'alerte sonne près du héros. Aucun état de jeu : tout vient des événements 'ward' du cœur.
import { getNpc } from './state.js';
import { showBark } from './npc_barks.js';
import { spawnProjectile } from './vfx_physics.js';
import { playAt } from './audio.js';
import { stepRampartFx } from './rampart_fx.js';
import { wardOf, placeById } from './ward.js';
import { placeName } from './repute.js';
import { stake } from './stake.js';

const N = {}, CELL = 2, HEAR = 60;
const SAY = {
  challenge: ['Qui va là ?', 'Halte ! Qui vive ?', 'Avance à la lumière, qu\'on te voie.', 'On ne rôde pas ici la nuit.'],
  alarm: ['Aux armes !', 'Alerte ! Aux murs !', 'À moi, la garde !', 'Debout, là-dedans !'],
  camp: ['Debout ! On a de la visite !', 'Aux armes, les gars !', 'Un intrus ! Par là !'],
  doubt: ['Hein ? Y a quelqu\'un ?', 'J\'ai cru voir bouger…', 'C\'est toi, là-bas ?'],
  woken: ['Hein ?! Je dormais pas !', 'Qu… qui va là ?', 'Je fermais les yeux, c\'est tout.'],
  open: ['On ouvre ! Passe vite.', 'Levez la herse !', 'Allez, entre.'] };
const WHAT = { bandit: 'des brigands', beast: 'une bête', hero: 'un rôdeur', siege: 'un ost ennemi' };

const meshOf = (app, s, i) => (i >= 0 && i < s.npcCount ? app.ctx.entityMeshes.get(getNpc(s, i, N).entityId) : null);
function say(app, s, i, pool, hostile = false, by = false) {
  const m = meshOf(app, s, i); if (!showBark.there(m) || !app.ctx.barks) return;
  showBark(app.ctx.barks, m, pool[(i + s.tick) % pool.length], hostile, 0, -1, false, by); m.userData.talkT = 2;
}
function toast(app, msg) {
  const t = app.hud && app.hud.toast; if (!t) return;
  t.textContent = msg; t.classList.add('on'); clearTimeout(app.wdT); app.wdT = setTimeout(() => t.classList.remove('on'), 3600);
}
const heroNear = (s, x, y, r) => { const p = getNpc(s, s.playerIdx, N); return Math.max(Math.abs(p.gridX - x), Math.abs(p.gridY - y)) <= r; };

// Événements du cœur (main.onEvents) : bulles, sons, flèches, bandeau.
export function feedWardFx(app, ev) {
  const s = app.state; if (!s || !app.ctx || typeof document === 'undefined') return;
  for (const e of ev) {
    if (e.t !== 'ward') continue;
    switch (e.k) {
      case 'challenge': say(app, s, e.idx, SAY.challenge, 'cry'); break;
      case 'doubt': say(app, s, e.idx, SAY.doubt); break;
      case 'woken': say(app, s, e.idx, SAY.woken); break;
      case 'open': {
        say(app, s, e.idx, SAY.open); const m = meshOf(app, s, e.idx);
        if (m) playAt('door_creak', m.position.x, 1, m.position.z, 0.8, 0.6); break;
      }
      case 'alarm': {
        const camp = wardOf(s, e.p).kind === 'camp'; say(app, s, e.idx, camp ? SAY.camp : SAY.alarm, true);
        if (!heroNear(s, e.x, e.y, HEAR)) break;
        const m = meshOf(app, s, e.idx), x = m ? m.position.x : e.x * CELL, z = m ? m.position.z : e.y * CELL;
        if (!camp) playAt(e.horn ? 'syn_horn' : 'syn_toll', x, 4, z, 1);
        if (!camp && stake(s, e)) toast(app, `${e.what === 'hero' ? '⚠ Le guet t\'a repéré' : '⚠ Alerte'} ${placeName.at(e.p)} : ${WHAT[e.what] || 'une menace'} !`);
        else if (e.tg === s.playerIdx) toast(app, '⚠ La sentinelle donne l\'alarme : toute la bande se lève !');
        break;
      }
      case 'chat': say(app, s, e.idx, [e.line], false, true); break; // deux rondes se croisent
      case 'see': if (heroNear(s, e.x, e.y, HEAR)) say(app, s, e.idx, [e.line]); break;
      case 'spot': { // du haut du mur : ce qu'il voit, et de quel côté (lookout.js)
        say(app, s, e.idx, [e.line], true); const t = placeById(e.p); if (!t || !heroNear(s, t.x, t.y, (t.r | 0) + 20)) break;
        const m = meshOf(app, s, e.idx); if (e.what === 'fire') playAt('syn_toll', m ? m.position.x : e.x * CELL, 4, m ? m.position.z : e.y * CELL, 0.8);
        break; // sa voix et la cloche suffisent
      }
      case 'shot': {
        const a = meshOf(app, s, e.idx), b = meshOf(app, s, e.tg); if (!a || !b || !app.ctx.phys) break;
        const ox = b.position.x - a.position.x, oz = b.position.z - a.position.z, d = Math.hypot(ox, oz) || 1, miss = e.hit ? 0 : 1.6;
        spawnProjectile(app.ctx.phys, 0, a.position.x, a.position.y + 1.5, a.position.z, b.position.x - (oz / d) * miss, b.position.y + (e.hit ? 1.1 : 0.1), b.position.z + (ox / d) * miss, 22);
        playAt('bow_release', a.position.x, a.position.y + 1.5, a.position.z, 0.9);
        break;
      }
      case 'fall': { const m = meshOf(app, s, e.idx); if (m) playAt('syn_thud', m.position.x, 0.5, m.position.z, 0.9); break; }
      case 'fund': if (!stake(s, e)) break; { const t = placeById(e.p); if (e.town && t && heroNear(s, t.x, t.y, (t.r | 0) + 30)) toast(app, `${placeName(e.p)} renforce son guet : des lanternes aux postes.`); break; }
    }
  }
}

// Par frame : les corps du rempart et des tours (rampart_fx.js), caméra relevée pour le héros perché.
export function stepWardFx(app, dt) {
  const s = app.state, ctx = app.ctx; if (!s || !ctx || !ctx.entityMeshes) return;
  const pl = stepRampartFx(app, dt), c = ctx.camLift || 0;
  ctx.camLift = Math.abs(pl - c) < 0.01 ? pl : c + (pl - c) * Math.min(1, dt * 3);
}
