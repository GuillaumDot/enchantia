// www/src/hail_fx.js — Mise en scène des sommations (hail.js, hail_npc.js, hail_hero.js). Un brigand hèle le héros : sa sommation en
// bulle, la caméra se tourne vers lui, une feuille propose les réponses (payer, marchander, rien sur moi, supplier, la garde, le défier,
// dégainer) ; s'éloigner, c'est fuir. S'il insiste, la feuille se rouvre sur sa réplique ; s'il s'en va ou attaque, elle se ferme. Un
// brigand hèle un habitant près du héros : on entend la sommation, la réponse, la réplique (bulles), et on voit les gestes (gest_events).
// Aucun état de jeu ; les décisions sont dans le cœur.
import { getNpc } from './state.js';
import { showBark } from './npc_barks.js';
import { openDialog, closeDialog } from './ui_dialog.js';
import { plateOf } from './ui_plate.js';
import { focusOn } from './gfx_shots.js';
import { firstStrike } from './threat.js';
import { hailChoices, hailChoose } from './hail_hero.js';

const N = {}, HOT = { attack: 1, chase: 1, beat: 1, search: 1, insist: 1, strip: 1 };
const meshOf = (app, s, i) => (i >= 0 && i < s.npcCount ? app.ctx.entityMeshes.get(getNpc(s, i, N).entityId) : null);
function say(app, s, i, text, hostile = false, d = -1) { // d : à qui il parle
  const m = meshOf(app, s, i); if (!m || !(m.visible || m.userData.unseen) || !app.ctx.barks || !text) return;
  showBark(app.ctx.barks, m, text, hostile, 0, -1, false, d >= 0 && d !== s.playerIdx); m.userData.talkT = 2.4;
}
function toast(app, msg) {
  const t = app.hud && app.hud.toast; if (!t || !msg) return;
  t.textContent = msg; t.classList.add('on'); clearTimeout(app.hlT); app.hlT = setTimeout(() => t.classList.remove('on'), 3200);
}

// La feuille de réponses du héros ; une insistance la rouvre sur la réplique du brigand.
function ask(app, text) {
  const s = app.state, w = hailChoices.by(s), menu = hailChoices(s); if (w < 0 || !menu) return;
  const pl = plateOf(s, w), p = getNpc(s, s.playerIdx, N); app.hailAsk = 1;
  openDialog.sheet(app, { title: pl && pl.known ? pl.name : openDialog.roleFr(s, w), sub: 'vous interpelle', text, x: p.gridX, y: p.gridY, menu, bye: '', onPick: (k) => {
    app.hailAsk = 0; const r = hailChoose(s, k);
    if (!r.close) { setTimeout(() => ask(app, r.text), 0); return ''; }
    if (r.combat && k === 'strike') firstStrike(s); // il a dégainé le premier : il frappe d'abord, s'il est le plus vif
    if (r.c > 0) toast(app, `Il vous a pris ${r.c} cuivre${r.c > 1 ? 's' : ''}.`);
    return r.text;
  } });
}

// Événements du cœur (main.js) : sommations, réponses des habitants, répliques des brigands.
export function feedHailFx(app, ev) {
  const s = app.state; if (!s || !app.ctx || typeof document === 'undefined') return;
  const me = s.playerIdx;
  for (const e of ev) {
    if (e.t !== 'hail') continue;
    if (e.k === 'call') {
      say(app, s, e.a, e.line, true); if (app.onThreatVoice) app.onThreatVoice(e.a, meshOf(app, s, e.a)); // le cri de la sommation (audio_fx.js)
      if (e.d === me) { focusOn(app, e.a, 3, 2.4, { up: 0.4 }); ask(app, e.line); }
    } else if (e.k === 'answer' && e.a !== me) say(app, s, e.a, e.line, false, e.d);
    else if (e.k === 'react') {
      if (e.d === me && app.hailAsk && e.r !== 'insist') { app.hailAsk = 0; closeDialog(app); if (e.c > 0) toast(app, `Il vous a pris ${e.c} cuivre${e.c > 1 ? 's' : ''}.`); } // il n'a pas attendu la réponse : fuite ou silence
      if (e.d !== me || !app.dlg || !app.dlg.src) say(app, s, e.a, e.line, !!HOT[e.r], e.d);
    }
  }
}
