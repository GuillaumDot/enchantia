// www/src/stealth_fx.js — Ce que la discrétion montre au joueur (DOM, aucun état de jeu) : ce que le carnet vient d'apprendre (« Noté :
// Silvain, vers 19 h, boit à la taverne »), le frisson d'être observé, le « Qu'est-ce que tu me veux ? » de celui qu'on épiait, le coup
// silencieux et ses témoins, l'assassin qui surgit de la nuit ou le compagnon de veille qui crie. Ce qu'on ne voit pas reste muet :
// un meurtre loin de toi ne se sait que par les nouvelles. Le carnet se relit dans la fiche du regard (ui_ken : ses habitudes).
import { getNpc } from './state.js';
import { showBark } from './npc_barks.js';
import { plateOf } from './ui_plate.js';
import { ACT_FR } from './stakeout.js';
import { heroSees } from './stealth.js';
import { playAt } from './audio.js';
import { feedSneakFx } from './sneak_fx.js';
import { stake } from './stake.js';

const N = {}, CELL = 2;
const SAY = { spied: ['Qu\'est-ce que tu me veux, toi ?', 'Tu me suis depuis tout à l\'heure…', 'Je t\'ai vu. Passe ton chemin.', 'Toi, là ! Montre-toi !'],
  watch: ['Debout ! Quelqu\'un rôde !', 'Là, dans l\'ombre ! Aux armes !', 'Réveille-toi ! On vient !'],
  cry: ['À l\'assassin !', 'À l\'aide ! On l\'a tué !', 'À la garde ! Un meurtre !'] };
const meshOf = (app, s, i) => (i >= 0 && i < s.npcCount ? app.ctx.entityMeshes.get(getNpc(s, i, N).entityId) : null);
const who = (s, i) => { const p = plateOf(s, i); return p && p.known ? p.name : p && p.fem ? 'cette inconnue' : 'cet inconnu'; };
function say(app, s, i, pool, hostile = false) {
  const m = meshOf(app, s, i); if (!m || !(m.visible || m.userData.unseen) || !app.ctx.barks) return;
  showBark(app.ctx.barks, m, pool[(i + s.tick) % pool.length], hostile); m.userData.talkT = 2;
}
function toast(app, msg, ms = 3600) {
  const t = app.hud && app.hud.toast; if (!t) return;
  t.textContent = msg; t.classList.add('on'); clearTimeout(app.sfT); app.sfT = setTimeout(() => t.classList.remove('on'), ms);
}
const hh = (h) => `${h} h`;

export function feedStealthFx(app, ev) {
  const s = app.state; if (!s || !app.ctx || typeof document === 'undefined') return;
  const H = s.playerIdx, now = performance.now(); feedSneakFx(app, ev); // vols, cachettes, lumières portées (sneak_fx.js)
  for (const e of ev) {
    if (e.t === 'learned' && now - (app.sfL | 0) > 15000) { app.sfL = now; toast(app, `Noté : ${who(s, e.idx)}, vers ${hh(e.h)}, ${ACT_FR[e.c] || 'chez lui'}.`); }
    else if (e.t === 'spied') say(app, s, e.idx, SAY.spied, true);
    else if (e.t === 'chill') toast(app, 'Un frisson dans la nuque… quelqu\'un t\'observe.');
    else if (e.t === 'takedown') {
      const n = getNpc(s, e.d, N); playAt(e.how === 'kill' ? 'syn_chop' : 'syn_thud', n.gridX * CELL, 1, n.gridY * CELL, 0.3, 0.7);
      if (e.a !== H && stake(s, e) && heroSees(s, e.a)) toast(app, `${who(s, e.a)} ${e.how === 'kill' ? 'tue' : 'assomme'} ${who(s, e.d)} sans un bruit.`);
    } else if (e.t === 'alarm' && e.kind === 'asn') { say(app, s, e.idx, SAY.watch, true); toast(app, 'Ta sentinelle a vu quelqu\'un ramper vers toi !'); }
    else if (e.t === 'alarm' && e.kind === 'murder') say(app, s, e.idx, SAY.cry, true);
    else if (e.t === 'asn_strike') toast(app, e.sur ? 'Une lame dans la nuit ! On en veut à ta vie.' : `${who(s, e.a)} sort de l'ombre, une lame à la main !`, 4500);
    else if (e.t === 'asn_fail' && e.tg === H && e.why === 'seen') toast(app, 'Une silhouette se fond dans la nuit. On te guettait.');
  }
}
