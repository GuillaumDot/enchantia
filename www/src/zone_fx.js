// www/src/zone_fx.js — Les pays à l'écran (DOM) : l'annonce discrète quand le héros change de pays ou de sous-zone, dans le même bandeau que le
// reste de la vie du monde (life_fx.lifeToast), deux lignes au plus, sans son ni arrêt du jeu. Un autre message à l'écran : l'annonce attend son
// tour, et se perd si le héros est déjà ailleurs ou se bat. Ce qui change sous ses yeux (foyer, pont, prime, raid : zone_call.js) se dit d'une phrase,
// une à la fois, jamais pendant un combat : la file attend, et ce qui a trop attendu se perd, sauf l'important.
//   feedZoneFx(app, ev) -> lignes dites (world_fx.feedWorldFx) ; les règles (quand annoncer, quoi savoir) sont dans zone_ken.js
import { lifeToast } from './life_fx.js';
import { revealFog } from './explore.js';
import { zoneGraph } from './zone_graph.js';
import { enterLine } from './zone_words.js';
import { zoneCall } from './zone_call.js';
import { playAt } from './audio.js';
import { sayFx } from './audio_fx.js';
import { getNpc } from './state.js';
import { stake } from './stake.js';

const WAIT = 900, TRIES = 8, FILE = Object.freeze({ max: 4, keep: 30000, calm: 45000 }), N = {}; // ms entre deux essais, essais avant d'y renoncer ; phrases en attente, ms au-delà desquelles une phrase ordinaire se perd, ms entre deux détails

export function feedZoneFx(app, ev) {
  const s = app.state, Q = app.zoneQ || (app.zoneQ = { l: [], calm: -FILE.calm }), now = clock(); let k = 0;
  for (const e of ev) {
    if (e.t === 'zone' && e.k === 'enter') { clearTimeout(feedZoneFx.t); k += say(app, e, 0); continue; }
    const c = zoneCall(s, e); if (!c || Q.l.some((q) => q.l === c.l)) continue;
    if (c.p < 2) { if (Q.l.length || now - Q.calm < FILE.calm) continue; Q.calm = now; } // la vie alentour ne couvre pas une vraie nouvelle
    if (c.snd) playAt(c.snd[0], c.x * 2, 1, c.y * 2, c.snd[1]); if (c.cry) growl(app);
    if (!stake(s, e)) continue; // le bruit suffit : il lève les yeux et voit
    Q.l.push({ l: c.l, p: c.p, t: now }); if (Q.l.length > FILE.max) Q.l.splice(Q.l.reduce((b, q, i) => (q.p < Q.l[b].p ? i : b), 0), 1);
  }
  if (!Q.l.length || s.combat) return k; Q.l = Q.l.filter((q) => q.p > 2 || now - q.t < FILE.keep);
  const t = app.hud && app.hud.toast; if (!Q.l.length || !t || t.classList.contains('on')) return k; const i = Q.l.reduce((b, q, j) => (q.p > Q.l[b].p ? j : b), 0);
  if (lifeToast(app, Q.l[i].l)) { Q.l.splice(i, 1); k++; } return k;
}
const clock = () => (typeof performance !== 'undefined' ? performance.now() : 0);
function growl(app) { // le gardien le plus proche donne de la voix
  const s = app.state, M = app.ctx && app.ctx.entityMeshes, p = getNpc(s, s.playerIdx, N), x = p.gridX, y = p.gridY; let b = -1, bd = 16;
  for (let i = 0; i < s.npcCount; i++) { if (!s.ext[i] || s.ext[i].pvc === undefined) continue; const n = getNpc(s, i, N), d = Math.hypot(n.gridX - x, n.gridY - y); if (n.bitFlags & 1 && d < bd) { bd = d; b = i; } }
  if (b >= 0 && M) sayFx(b, 'alert', M.get(getNpc(s, b, N).entityId));
}
feedZoneFx.t = 0;

function say(app, e, n) {
  const s = app.state, t = app.hud && app.hud.toast; if (!t || s.combat || s.playerIdx < 0 || s.dv.getInt16(s.playerIdx * 64 + 4, true) < -1024) return 0; // sous terre, on ne voit pas le pays changer
  const c = s.dv.getUint16(s.playerIdx * 64 + 8, true); if (!e.deck && ((c & 255) !== e.z || (!e.big && c >> 8 !== e.sub))) return 0; // déjà ailleurs
  if (t.classList.contains('on')) { if (n < TRIES) feedZoneFx.t = setTimeout(() => say(app, e, n + 1), WAIT); return 0; }
  const G = zoneGraph.of(s), P = (e.pv ? G.rings : G.zones)[e.z - 1].poles.find((p) => p.k === (e.sub & 7)), [big, small] = enterLine(s, e, P && revealFog.isRevealed(s, P.x, P.y) ? P : null);
  lifeToast(app, ''); const b = document.createElement('b'), i = document.createElement('small'); b.className = 'zn'; b.textContent = big; i.textContent = small; t.replaceChildren(b, i);
  return 1;
}
