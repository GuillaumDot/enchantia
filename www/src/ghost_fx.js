// www/src/ghost_fx.js — Les morts annoncés au joueur (côté interface) : une ligne quand une silhouette se lève, quand on la chasse,
// quand un mort vengé trouve le repos ; la plainte, le murmure et le frisson qui vont avec ; le geste du héros (prier, creuser).
// Appelé par world_fx.feedWorldFx sur les événements drainés du cœur (ghosts.js, ghost_talk.js).
import { getNpc } from './state.js';
import { playAt, playUi } from './audio.js';
import { lifeToast } from './life_fx.js';
import { playAction } from './anim3d.js';
import { ghostById, G, BIT } from './ghosts.js';
import { ghostName } from './ghost_talk.js';
import { GHOST_KIND as K } from './ruin_past.js';
import { sightOf, SIGHT, MOOD } from './ghost_mind.js';
import { stake } from './stake.js';

const N = {}, HEAR = 30, RISE = ['Une silhouette pâle se lève : {n}. Elle cherche sa tombe.', '{n} se dresse dans la nuit, la rage au ventre.',
  'Une femme pleure entre les pierres : {n}.', 'La garnison morte reprend la garde : {n} se dresse devant les murs.'];
const GEST = { pray: 'pray', bury: 'rummage', dig: 'rummage' };
const CHILL = ['Une présence paisible, tout près. Tu te sens moins seul.', 'Un froid passe, sans te voir.', 'Quelque chose te frôle et ricane. Le froid te traverse les os.', 'Une main glacée effleure ta nuque.'];

export function feedGhostFx(app, ev) {
  const s = app.state; if (!s || s.playerIdx < 0) return 0;
  const p = getNpc(s, s.playerIdx, N), F = app.ghostFx || (app.ghostFx = { chill: -1e9 }); let k = 0;
  for (const e of ev) {
    if (e.t !== 'ghost_rise' && e.t !== 'ghost_banish' && e.t !== 'ghost_rest' && e.t !== 'ghost_chill' && e.t !== 'ghost_act') continue;
    const x = e.x ?? p.gridX, y = e.y ?? p.gridY, near = Math.abs(x - p.gridX) < HEAR && Math.abs(y - p.gridY) < HEAR, rec = e.id !== undefined ? ghostById(s, e.id) : null;
    if (e.t === 'ghost_rise') {
      const gv = (s.ext[e.idx] && s.ext[e.idx].gv) | 0; if (!near || (!gv && sightOf(s, s.playerIdx) < SIGHT.SENSE)) continue; // coi, et le héros n'a pas le don : rien
      playAt(e.first ? 'syn_wail' : 'syn_whisper', x * 2, 1.2, y * 2, gv ? (e.first ? 0.7 : 0.5) : 0.25);
      if (e.first && rec && stake(s, { t: e.t, seen: gv }) && lifeToast(app, !gv ? 'Tu sens une présence, quelque part dans le noir.' : RISE[e.kind] ? RISE[e.kind].replace('{n}', ghostName(s, rec)) : 'Une silhouette pâle se lève.')) k++;
    } else if (e.t === 'ghost_banish') {
      playAt('syn_wail', x * 2, 1.2, y * 2, 0.9);
      if (lifeToast(app, `${rec ? ghostName(s, rec) : 'Le mort'} se dissipe en hurlant. Il reviendra dans sept nuits, tant qu'il n'aura pas eu ce qu'il attend.`)) k++;
    } else if (e.t === 'ghost_rest') {
      if (near) playAt('syn_rest', x * 2, 1.2, y * 2, 0.6); else if (e.how === 'avenge' && e.bits & BIT.KNOWN) playUi('syn_rest', 0.4);
      if (e.how === 'avenge' && e.bits & BIT.KNOWN && lifeToast(app, 'Justice est faite : un mort que tu avais écouté repose enfin.')) k++;
      if (e.how === 'slain' && near && stake(s, e) && lifeToast(app, 'Le spectre se brise en éclats de givre. Il ne tuera plus.')) k++;
    } else if (e.t === 'ghost_chill') {
      if (s.tick - F.chill < 600) continue; F.chill = s.tick; playUi('syn_whisper', 0.35);
      const m = e.mood ?? MOOD.COLD; if (lifeToast(app, rec && rec[G.KIND] === K.WAILING && m < MOOD.MEAN ? 'Un sanglot dans le noir, puis le silence.' : CHILL[m])) k++;
    } else if (e.t === 'ghost_act' && GEST[e.how]) {
      const pm = app.ctx && app.ctx.entityMeshes && app.ctx.entityMeshes.get(p.entityId); if (pm) playAction(pm, GEST[e.how]);
    }
  }
  return k;
}
