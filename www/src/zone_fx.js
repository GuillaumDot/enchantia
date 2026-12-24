// www/src/zone_fx.js — Les pays à l'écran (DOM) : l'annonce discrète quand le héros change de pays ou de sous-zone, dans le même bandeau que le
// reste de la vie du monde (life_fx.lifeToast), deux lignes au plus, sans son ni arrêt du jeu. Un autre message à l'écran : l'annonce attend son
// tour, et se perd si le héros est déjà ailleurs ou se bat. Ce qui change sous ses yeux (état du pays, foyer, pont) se dit d'une phrase.
//   feedZoneFx(app, ev) -> lignes dites (world_fx.feedWorldFx) ; les règles (quand annoncer, quoi savoir) sont dans zone_ken.js
import { lifeToast } from './life_fx.js';
import { revealFog } from './explore.js';
import { zoneGraph } from './zone_graph.js';
import { enterLine, changeLine } from './zone_words.js';

const WAIT = 900, TRIES = 8; // ms entre deux essais, essais avant d'y renoncer

export function feedZoneFx(app, ev) {
  let k = 0;
  for (const e of ev) {
    if (e.t !== 'zone') continue;
    if (e.k === 'enter') { clearTimeout(feedZoneFx.t); k += say(app, e, 0); } else if (e.k === 'turn') { const l = changeLine(app.state, e); if (l && lifeToast(app, l)) k++; }
  }
  return k;
}
feedZoneFx.t = 0;

function say(app, e, n) {
  const s = app.state, t = app.hud && app.hud.toast; if (!t || s.combat || s.playerIdx < 0) return 0;
  const c = s.dv.getUint16(s.playerIdx * 64 + 8, true); if ((c & 255) !== e.z || (!e.big && c >> 8 !== e.sub)) return 0; // déjà ailleurs
  if (t.classList.contains('on')) { if (n < TRIES) feedZoneFx.t = setTimeout(() => say(app, e, n + 1), WAIT); return 0; }
  const G = zoneGraph.of(s), P = (e.pv ? G.rings : G.zones)[e.z - 1].poles.find((p) => p.k === (e.sub & 7)), [big, small] = enterLine(s, e, P && revealFog.isRevealed(s, P.x, P.y) ? P : null);
  lifeToast(app, ''); const b = document.createElement('b'), i = document.createElement('small'); b.className = 'zn'; b.textContent = big; i.textContent = small; t.replaceChildren(b, i);
  return 1;
}
