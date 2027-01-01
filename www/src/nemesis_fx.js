// www/src/nemesis_fx.js — Ce qu'on voit et entend de la Némésis : l'ennemi juré crie son nom et sa rancune (bulle rouge, petit plan
// de caméra si le fil caméra est là), l'allié juré salue ou accourt, un serment (rang 2), une légende (rang 3) ou une mort s'annoncent
// en une ligne. Un inconnu reste « quelqu'un » : on apprend son nom quand il te le crie ou quand tu lui parles.
import { getNpc } from './state.js';
import { showBark } from './npc_barks.js';
import { lifeToast } from './life_fx.js';
import { plateOf } from './ui_plate.js';
import { callOf } from './nemesis_hunt.js';

const N = {};
const full = (pl) => pl.name + (pl.title ? ' ' + pl.title : '');

export function feedNemesisFx(app, ev) {
  const s = app.state, ctx = app.ctx; if (!s || !ctx || !ev.length) return 0;
  let k = 0;
  for (const e of ev) {
    if (e.t === 'nemesis') {
      const m = ctx.entityMeshes.get(getNpc(s, e.idx, N).entityId), pl = plateOf(s, e.idx), line = e.line || (callOf(s, e.idx, e.k) || {}).line;
      if (showBark.there(m) && ctx.barks && line) { showBark(ctx.barks, m, line, e.side < 0); m.userData.talkT = 2.6; }
      if (pl && e.k === 'hunt') lifeToast(app, `${full(pl)} te cherche.`);
      else if (pl && e.k === 'join') lifeToast(app, e.side > 0 ? `${full(pl)} accourt à tes côtés.` : `${full(pl)} se jette dans la mêlée.`);
      if (e.k === 'hunt' || e.k === 'join') s.events.push({ t: 'cine_focus', idx: e.idx, k: 2, tick: s.tick }); // le fil caméra (gfx_shots) en fait un plan
      k++;
    } else if (e.t === 'nemesis_rise' && e.rank >= 2 && e.side) {
      const pl = plateOf(s, e.idx); if (!pl) continue;
      const who = pl.known ? full(pl) : 'Quelqu\'un';
      lifeToast(app, e.side < 0 ? (e.rank >= 3 ? `${who} : sa haine est devenue légende.` : `${who} jure ta perte.`)
        : e.rank >= 3 ? `${who} te suivrait jusqu'au bout du monde.` : `${who} te jure fidélité.`); k++;
    } else if (e.t === 'nemesis_end' && e.side) {
      const pl = plateOf(s, e.idx); if (pl && pl.known) { lifeToast(app, e.side < 0 ? `${full(pl)} n'est plus.` : `${full(pl)}, ton allié, est tombé.`); k++; }
    }
  }
  return k;
}
