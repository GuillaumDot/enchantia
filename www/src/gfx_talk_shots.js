// www/src/gfx_talk_shots.js — Le dialogue filmé : lit la fenêtre de dialogue (app.dlg, ui_dialog.js) sans y toucher et mène le
// réalisateur (gfx_shots.js) : un cadrage par réplique selon le ton, contre-champ sur le héros quand on attend sa réponse (cine_talk.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { talkPlan, talkTurnCam, toneOf } from './cine_talk.js';

const N = {}, O = { n: 0, shown: 0, t: 0, said: 0, stage: 0, ask: false };
const hostile = (s, i) => !!(getNpc(s, i, N).bitFlags & MATH_CAPS.FLAGS.HOSTILE) || ((s.ext[i] || {}).op | 0) <= -30; // il en veut au héros (npc_bonds)

const faces = (a, b) => a.ry === undefined || Math.cos(a.ry - Math.atan2(b.x - a.x, b.z - a.z)) > 0.2;

export function watchTalk(S, s, dt) { // D = réalisateur (S.begin, S.choose, S.feel posés par gfx_shots)
  const app = S.app, D = app.dlg, idx = app.talkIdx === undefined ? -1 : app.talkIdx, open = idx >= 0 && D && D.src && !s.combat;
  const deal = !!(app.trade && app.trade.on); S.y0 = deal && open ? 0.26 : 0; if (!deal) S.deal = -1; // fenêtre de commerce (ui_trade.js) : un seul cadre, sur lui, entre les deux panneaux ; pas de contre-champ
  if (!open) { if (S.mode === 'talk') { S.on = false; S.mode = ''; } S.hush = false; return; }
  if (S.hush) { if (D.full === S.txt) return; S.hush = false; S.mode = ''; } // reprise à la réplique suivante
  if (S.mode === 'talk') S.x0 = +D.x0 || 0; // sujet au centre de la bande libre entre la fiche du regard et la colonne des réponses (ui_dialog)
  if (deal && S.mode === 'talk' && S.b === idx && S.on) { S.txt = D.full; if (S.deal !== idx) { S.deal = idx; S.tkS = 3; S.choose(['proche', 'champ', 'deux'], 0); S.feel(0.3); } return; }
  if (S.mode === 'talk' && S.b === idx) {
    if (D.full === S.txt) return inLine(S, s, D, dt);
    const add = S.txt && D.full.startsWith(S.txt); S.txt = D.full; if (!S.on && !S.begin('talk', s.playerIdx, idx)) return;
    if (add && S.tkS !== 2) return; // il ajoute un mot à sa phrase : le plan tient
    return line(S, s, D.full, ++S.tord); // nouvelle réplique : autre cadrage, glissé (plus franc si elle s'exclame)
  }
  if (S.on && S.mode === 'fight') return;
  S.txt = D.full;
  if (S.begin('talk', s.playerIdx, idx)) line(S, s, D.full, (S.tord = 0));
}

function line(S, s, text, ord) {
  const p = talkPlan(text, ord, hostile(s, S.b)); S.tkS = 0; S.tkE = 0; S.tkP = p;
  S.choose(p.list, 0, S.kind); S.feel(p.imp);
}

function inLine(S, s, D, dt) { // la réplique court, ou l'on attend : contre-champ, retour
  if (!S.on || D.shown === undefined) return;
  O.n = D.full.length; O.shown = D.shown; S.tkE = D.shown >= O.n ? S.tkE + dt : 0;
  O.t = S.t; O.said = S.tkE; O.stage = S.tkS || 0; O.ask = !!S.tkP && toneOf(D.full) === 'ask';
  const to = talkTurnCam(O); if (to < 0) return;
  if (to >= 1 && to <= 2 && !faces(S.A, S.B)) return; // il tourne le dos (assis, au travail) : pas de contre-champ sur sa nuque
  S.tkS = to; if (to === 1 || to === 2) S.choose(['ecoute', 'deux'], 0); else S.choose(to === 3 ? ['deux', 'champ'] : ['proche', 'champ', 'deux'], 0);
  S.feel(0.3);
}
