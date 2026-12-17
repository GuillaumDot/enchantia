// www/src/fealty_fx.js — La fidélité à l'écran (rendu ; main.onEvents). Les paliers que franchissent les tiens (dévoué, hésitant, prêt à
// partir) et leurs actes (départ, trahison, refus de se battre, bête rendue à la vie sauvage, rival qui te rejoint) deviennent un mot en
// bas de l'écran, dans la file du corps (ui_body.bodyToast : une phrase à la fois, la grave d'abord) ; un palier franchi près du héros,
// une bulle au-dessus de la tête (fealty_lines.stepLine). La fiche du regard (ui_ken.knownOf.more) et le panneau de l'escouade
// (ui_squad.render.more) disent la fidélité de chacun et sa raison. Les phrases viennent du cœur (fealty_lines.js) : rien n'est inventé ici.
import { getNpc } from './state.js';
import { showBark } from './npc_barks.js';
import { bodyToast } from './ui_body.js';
import { petName } from './interact_beast.js';
import { knownOf } from './ui_ken.js';
import { render as squadPanel } from './ui_squad.js';
import { liegeOf } from './fealty.js';
import { actToast, stepLine, kenLine, squadLine } from './fealty_lines.js';

const N = {}, RANK = { leaving: 0, wavering: 1, faithful: 2, devoted: 3 }, GRAVE = /^(betray|turn|bite|leaving)$/;
export const FYFX = Object.freeze({ hear: 26, talk: 2.4 }); // au-delà de 26 m, pas de bulle ; la bulle tient la tête tournée 2,4 s

const meshOf = (app, s, i) => (i >= 0 && i < s.npcCount ? app.ctx.entityMeshes.get(getNpc(s, i, N).entityId) : null);
function near(app, s, m) {
  const h = meshOf(app, s, s.playerIdx); if (!h || !m) return false;
  return (m.position.x - h.position.x) ** 2 + (m.position.z - h.position.z) ** 2 < FYFX.hear * FYFX.hear;
}
const nameFor = (s, i) => { const n = getNpc(s, i, {}); return n.bitFlags & 256 ? petName(n) : ''; }; // la bête a le nom que tu lui as donné

// Le mot en bas de l'écran pour un palier franchi envers le héros : seulement quand il compte (juré, doute, sur le départ).
export function stepToast(s, e) {
  if (e.to !== s.playerIdx || e.bond === 'spouse') return '';
  const up = RANK[e.k] > RANK[e.was];
  if (e.k === 'devoted' ? !up : !(e.k === 'wavering' || e.k === 'leaving') || up) return '';
  return actToast(s, e.idx, e.k, { why: e.why, name: nameFor(s, e.idx) });
}

// Événements du cœur drainés par main.onEvents. -> nombre d'événements de fidélité traités.
export function feedFealtyFx(app, ev) {
  const s = app.state; let k = 0; if (!s) return 0;
  for (const e of ev) {
    if (e.t === 'fealty') {
      k++; const t = stepToast(s, e); if (t) bodyToast(app, t, e.k === 'leaving');
      const m = meshOf(app, s, e.idx), b = app.ctx.barks || (app.ctx.npcLife && app.ctx.npcLife.b), line = m && m.visible && near(app, s, m) ? stepLine(s, e) : '';
      if (b && line) { showBark(b, m, line, e.k === 'leaving'); m.userData.talkT = FYFX.talk; }
    } else if (e.t === 'fealty_act') { k++; bodyToast(app, actToast(s, e.idx, e.k, { ...e, name: e.name || nameFor(s, e.idx) }), GRAVE.test(e.k)); }
  }
  return k;
}

// La fiche du regard : envers qui il est fidèle et pourquoi, dès qu'on le connaît un peu (ou que c'est l'un des tiens).
knownOf.more.push((s, i, pl) => { const L = liegeOf(s, i); return L && (pl.lv >= 2 || L.j === s.playerIdx) ? kenLine(s, i) : ''; });
// Le panneau de l'escouade : la fidélité de chacun des tiens, et ce qui le fait douter.
squadPanel.more.push((s, list) => squadLine(s, list, (i) => nameFor(s, i)));
