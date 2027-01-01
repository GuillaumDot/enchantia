// www/src/pick_fx.js — Mise en scène du crochetage (pick_job.js, pick_halt.js, burglary.js). Le geste du héros sur une serrure fermée
// ouvre le mini-jeu (pickTry, appelé par interact_fx) : il fait le pas, se penche sur la serrure et y reste tant que l'écran est ouvert
// (treuil : il empoigne la manivelle), la caméra plonge sur ses mains (ui_pick.js). Vu, il est interpellé : l'écran se ferme, le
// témoin le hèle, la caméra se tourne vers lui et une feuille propose de s'arrêter, mentir, payer ou dégainer ; cru ou payé, il
// reprend où il en était. Un voleur PNJ surpris à une serrure : bandeau, court plan sur ses mains ; interpellé (par un passant, le
// guet ou le héros), on entend l'échange. Aucun état de jeu.
import { getNpc } from './state.js';
import { showBark } from './npc_barks.js';
import { playAt } from './audio.js';
import { openDialog, closeDialog } from './ui_dialog.js';
import { plateOf } from './ui_plate.js';
import { playGesture } from './anim_live.js';
import { focusOn, cineMode } from './gfx_shots.js';
import { GATES, roomById } from './interiors.js';
import { pickStart, jobOf } from './pick_job.js';
import { haltChoices, haltChoose } from './pick_halt.js';
import { openPick, closePick } from './ui_pick.js';
import { stake } from './stake.js';

const N = {}, CELL = 2, BACK_MS = 700; // ms entre « il me croit » et le retour à la serrure : le temps de lire sa réponse
const SAY = { hey: ['Hé, toi !', 'Halte !', 'Qu\'est-ce que tu fais là ?', 'Hé ! Toi, là !'], stop: ['Je… je m\'en vais !', 'C\'est rien, c\'est rien !', 'J\'ai rien fait !'],
  fight: ['Mêle-toi de tes affaires !', 'Tu vas le regretter !', 'Fallait pas regarder !'], told: ['Oh !…', 'Mon dieu…', '…'] };

const meshOf = (app, s, i) => (i >= 0 && i < s.npcCount ? app.ctx.entityMeshes.get(getNpc(s, i, N).entityId) : null);
function say(app, s, i, pool, hostile = false) {
  const m = meshOf(app, s, i); if (!m || !(m.visible || m.userData.unseen) || !app.ctx.barks) return;
  showBark(app.ctx.barks, m, pool[(i + (s.tick / 10 | 0)) % pool.length], hostile); m.userData.talkT = 2;
}
function toast(app, msg) {
  const t = app.hud && app.hud.toast; if (!t || !msg) return;
  t.textContent = msg; t.classList.add('on'); clearTimeout(app.pkT); app.pkT = setTimeout(() => t.classList.remove('on'), 3600);
}

function stage(app, r, at, what) { // l'écran, le plan, et le corps : penché sur la serrure, ou à la manivelle du treuil
  const s = app.state, pm = meshOf(app, s, s.playerIdx), win = what === 'winch'; app.pickAt = at; openPick(app, r, at);
  if (pm) playGesture(app, pm, { kind: win ? 'ward' : 'room', sub: win ? 'winch' : 'pick', x: at.x, y: at.y }, 'pick', 'loot_chest', at.x * CELL, pm.position.y, at.y * CELL, { keep: () => openPick.on(app) });
}

// Le geste « it » (option o) du héros vise-t-il une serrure à crocheter ? Vrai : pris en charge ici (écran ouvert, ou refus dit).
export function pickTry(app, it, o) {
  const s = app.state, pl = typeof document === 'undefined' ? null : pickStart.plan(s, it, o); if (!pl) return false;
  const J = jobOf(s); if (openPick.on(app) && J && J.what === pl.what && J.id === pl.id) return true; // déjà penché dessus
  const r = pickStart(s, s.playerIdx, pl.what, pl.id); if (r.picked) return false; // rien de fermé : le geste ordinaire
  if (!r.game) { toast(app, r.text); return true; }
  stage(app, r, pickTry.spot(s, pl, it), pl.what);
  return true;
}
// Où est la serrure, en cases (fractions admises) et en mètres de haut : le battant le plus proche, le milieu du seuil, le coffre là où il est posé.
pickTry.spot = (s, pl, it) => {
  const p = getNpc(s, s.playerIdx, N), far = (c) => Math.hypot(c[0] - p.gridX, c[1] - p.gridY); // à vol d'oiseau : le battant d'en face, pas son voisin en biais
  if (pl.what === 'gate' || pl.what === 'winch') { // sur le battant le plus proche, à portée de bras (le héros reste dans le cadre du plan)
    const c = GATES[pl.id - 1].cells.reduce((b, q) => (far(q) < far(b) ? q : b)), dx = c[0] - p.gridX, dy = c[1] - p.gridY, f = Math.min(0.5, 0.75 / (Math.hypot(dx, dy) || 1));
    return { x: p.gridX + dx * f, y: p.gridY + dy * f, h: pl.what === 'winch' ? 1.25 : 1 };
  }
  if (pl.what === 'door') return { x: (p.gridX + it.x) / 2, y: (p.gridY + it.y) / 2, h: 1 };
  const c = ((roomById(pl.id) || {}).items || []).find((q) => q.use === 'chest') || it; return { x: c.x, y: c.y, h: 0.55 };
};

function ask(app, text) { // la feuille de réponses ; un mensonge qui ne prend pas la rouvre sur sa réplique
  const s = app.state, J = jobOf(s), w = haltChoices.by(s), menu = haltChoices(s); if (!J || !menu) return;
  const pl = plateOf(s, w), p = getNpc(s, s.playerIdx, N); app.pickAsk = 1;
  openDialog.sheet(app, { title: pl && pl.known ? pl.name : openDialog.roleFr(s, w), sub: 'vous interpelle', text, x: p.gridX, y: p.gridY, menu, bye: '', onPick: (k) => {
    const r = haltChoose(s, k); app.pickAsk = 0;
    if (!r.close) setTimeout(() => ask(app, r.text), 0);
    else if (r.resume) setTimeout(() => { const q = jobOf(s) === J ? pickStart(s, s.playerIdx, J.what, J.id) : null; if (q && q.game) stage(app, q, app.pickAt, J.what); }, BACK_MS);
    return r.close ? r.text : '';
  } });
}

// Événements du cœur (main.js) : interpellations, réponses, voleur surpris, bruit d'une faute, fin de la partie.
export function feedPickFx(app, ev) {
  const s = app.state; if (!s || !app.ctx || typeof document === 'undefined') return;
  for (const e of ev) {
    if (e.t !== 'lock') continue;
    const me = s.playerIdx;
    if (e.k === 'halt' && e.tg === me) { closePick(app); say(app, s, e.idx, SAY.hey, true); focusOn(app, e.idx, 3, 2.4, { up: 0.4 }); ask(app, haltChoices.text(s)); } // le témoin au-dessus de la feuille de réponses
    else if (e.k === 'halt') say(app, s, e.idx, SAY.hey, true);
    else if (e.k === 'reply') say(app, s, e.idx, SAY[e.how] || SAY.stop, e.how === 'fight');
    else if (e.k === 'told' && e.tg === me) say(app, s, e.idx, SAY.told);
    else if (e.k === 'spot') { if (stake(s, e)) toast(app, 'Quelqu\'un force une serrure.'); if (cineMode(s) > 0) focusOn(app, { x: (e.x + (e.fx ?? e.x)) / 2, y: (e.y + (e.fy ?? e.y)) / 2 }, 3, 2.6, { pick: 1, by: e.idx, h: 1 }); }
    else if (e.k === 'slip' && e.idx === me) { if (e.loud) playAt('syn_thud', e.x * CELL, 1, e.y * CELL, 0.7, 0.8); if (e.burn) toast(app, 'Le sceau te brûle les doigts.'); else if (e.woke) toast(app, 'On remue, à côté…'); }
    else if (e.k === 'stop' && e.idx === me && e.why !== 'halt') { closePick(app); if (app.pickAsk) { app.pickAsk = 0; closeDialog(app); } }
  }
}
