// www/src/crowd_fx.js — La foule à l'image : la réplique de qui est bousculé, prend peur, s'attroupe ou tend la main (crowd_say.js) passe en
// bulle, deux ou trois à la fois au plus ; le héros écarte les gens du plat de la main quand il avance au pas ; un mot le prévient quand la foule le cache. Les
// gestes des autres viennent du même événement par gest_events.js. Appelé par bar_fx.feedBarFx avec les événements du cœur.
import { getNpc, hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { crowdLine, crowdToast } from './crowd_say.js';
import { showBark } from './npc_barks.js';
import { plateOf } from './ui_plate.js';
import { lifeToast } from './life_fx.js';
import { stake } from './stake.js';

const N = {}, MINE = /^(jostle|giveway|fright|throng|uphand|blend)$/;
export function feedCrowdFx(app, ev) {
  const s = app.state, ctx = app.ctx; if (!s || !ctx || !ctx.entityMeshes) return 0; let k = 0, said = 0;
  for (const e of ev) {
    if (!MINE.test(e.t)) continue; k++;
    const t = crowdToast(e, s.playerIdx, e.idx >= 0 && e.idx !== s.playerIdx ? (plateOf(s, e.idx) || {}).name || 'Quelqu\'un' : ''); if (t && stake(s, e)) lifeToast(app, t);
    if (e.t === 'blend' || !(e.idx >= 0) || e.idx === s.playerIdx || !ctx.barks || said >= 3) continue;
    const m = ctx.entityMeshes.get(getNpc(s, e.idx, N).entityId); if (!m || !m.visible || (N.ageLife & 7) < 1) continue;
    const line = crowdLine(e, hash2D(e.idx, e.tick, s.seed | 0) >>> 0, traitsOf(s, e.idx).temper.k); if (!line) continue;
    showBark(ctx.barks, m, line, e.t === 'jostle' && e.how === 'shove', e.t === 'throng' ? 0.6 : 0, e.to !== undefined ? e.to : e.by ?? -1); m.userData.talkT = 1.8; said++;
  }
  return k;
}
