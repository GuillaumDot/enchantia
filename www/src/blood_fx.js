// www/src/blood_fx.js — Ce qui se voit et s'entend quand quelqu'un voit le sang (rendu). Lit les événements 'blood_seen' de
// blood_seen.js sans rien écrire dans le cœur : celui qui regarde se tourne vers le blessé et le montre par un geste (secouer la tête,
// reculer, menacer, hocher la tête), sa question ou sa réaction s'affiche en bulle ; la réponse du blessé vient un peu après, puis la
// réaction de celui qui a questionné. Deux bulles par vague au plus, les plus proches du héros d'abord. Appelé par fx_router.routeFxEvents.
import { showBark } from './npc_barks.js';

const F = { n: 0, at: -9 }; // bulles montrées depuis at (secondes de jeu) : deux par fenêtre de 2 s
// Réaction -> gestes (le premier qui existe dans le squelette).
export const BLOOD_GEST = Object.freeze({ ask: ['shake_head'], worry: ['shake_head'], pity: ['nod_slow'], kin: ['shake_head'], avenge: ['taunt', 'arms_crossed'],
  tend: ['nod'], accuse: ['arms_crossed', 'taunt'], hunt: ['taunt'], hunt_far: ['nod'], brawl: ['arms_crossed'], just: ['nod', 'arms_crossed'],
  fear_hero: ['back_off'], fear_outlaw: ['back_off'], beast: ['shake_head'], gossip: ['shake_head'], guess: ['arms_crossed'], h_pity: ['nod_slow'],
  h_hunt: ['nod'], h_deserved: ['arms_crossed'], excuse: ['arms_crossed', 'shake_head'] });
const HOT = new Set(['avenge', 'accuse', 'hunt', 'fear_hero', 'guess', 'h_deserved']);

function turn(w, v, k) { // npc_life.npcPost : il se tourne vers le blessé (celui qui a peur le regarde sans lui faire face)
  const u = w.userData; u.ntc = { x: v.position.x, z: v.position.z, t: 0, life: 3, look: 3, fl: false, face: k !== 'fear_hero' && k !== 'fear_outlaw' };
  const R = u.rig; if (R && R.has) for (const g of BLOOD_GEST[k] || []) if (R.has(g)) { R.play(w, g); break; }
}

// Chaque lot d'événements du cœur. Rend le nombre de bulles affichées.
export function feedBloodFx(app, ev) {
  const s = app.state, ctx = app.ctx; if (!s || !ctx || !ctx.entityMeshes) return 0;
  const now = (s.tick | 0) / 10; if (now - F.at >= 2 || now < F.at) { F.at = now; F.n = 0; }
  const h = ctx.entityMeshes.get(s.playerIdx + 1), d2 = (m) => (h ? (m.position.x - h.position.x) ** 2 + (m.position.z - h.position.z) ** 2 : 0);
  const L = [];
  for (const e of ev) {
    if (e.t !== 'blood_seen') continue;
    const w = ctx.entityMeshes.get(e.by + 1), v = ctx.entityMeshes.get(e.idx + 1); if (!w || !w.visible || !v) continue;
    turn(w, v, e.k); L.push([e, w, v]);
  }
  L.sort((a, b) => d2(a[1]) - d2(b[1]));
  let n = 0;
  for (const [e, w, v] of L) {
    if (F.n >= 2 || !ctx.barks) break; if (d2(w) > 900) continue;
    showBark(ctx.barks, w, e.line, HOT.has(e.k), 0, e.idx); w.userData.talkT = 2.4; F.n++; n++;
    if (e.ans && v.visible) { showBark(ctx.barks, v, e.ans, false, 1.6, e.by); v.userData.talkT = 2.4; }
    if (e.then) showBark(ctx.barks, w, e.then, HOT.has(e.k), e.ans ? 3.4 : 1.8, e.idx);
  }
  return n;
}
