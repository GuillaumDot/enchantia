// www/src/zone_mood.js — L'état d'une zone de l'île PvE : Sauvage, Occupé, Corrompu, Pacifié (pur ; appelé par zone_tick.js, jamais ailleurs). À minuit,
// on compte ce qu'il y a vraiment dans chaque zone (zone_facts.js) ; ses trois nombres (Z.z : équilibre trophique, contrôle, corruption) glissent
// d'un tiers vers ce compte, puis l'état le plus fort l'emporte, s'il dépasse nettement celui d'hier et que celui-ci a duré : pas de clignotement.
//   stepZoneMood(s, G, Z, beat, t)   signature des parties de zone_tick ; .install : les états d'un monde neuf (ou d'avant les états) ; .check
//   stepZoneMood.pull(r) -> [Sauvage, Occupé, Corrompu, Pacifié] : la force de chaque état pour une ligne r de Z.z
//   stepZoneMood.turn(r, but, first) -> vrai si l'état change ; but : zoneFacts.score. DAYS est tenu par zone_loop.js (un de plus par jour), remis à 0 ici
// L'empreinte du héros (ZI.MARK, -100..100) : ce qu'il a tué, bâti ou aidé dans la zone ; elle s'efface lentement, pèse sur le contrôle et la corruption.
// Événements : { t: 'zone', k: 'state', z, from, to } au changement. Les effets : zone_law.js (réglages), zone_move.js (le jour), zone_border.js (les passages).
import { MATH_CAPS } from './data_world.js';
import { ZSTATE } from './zone_canon.js';
import { ZI, BEAT, znOf } from './zone_state.js';
import { subZoneAt, zoneGraph } from './zone_graph.js';
import { recOf } from './causes.js';
import { SETTLEMENTS } from './settlement.js';
import { DEEDS } from './repute.js';
import { zoneFacts } from './zone_facts.js';
import { stepZoneMoves, installZoneMoves } from './zone_move.js';
import { stepBorders } from './zone_border.js';

// least : jours qu'un état tient au moins ; margin : ce dont un autre doit le dépasser ; ease : part du chemin faite par jour ; held : [base, poids du
// contrôle perdu] ; rot : [poids, retard] de la corruption (une terre à peine tachée ne compte pas) ; calm : ce que la corruption et les bêtes ôtent à la paix ; home : avance de la paix au Foyer, au premier jour
export const MOOD = Object.freeze({ least: 3, margin: 8, ease: 1 / 3, held: Object.freeze([36, 2]), rot: Object.freeze([1.3, -8]), calm: Object.freeze([0.5, 0.4]), home: 16, fade: 0.96,
  kill: Object.freeze({ band: 3, hold: 4, gang: 2, ghoul: 3, pack: 1, bear: 1, apex: 6, golem: 4, vampire: 6, circle: 4, alpha: 6, nomad: -6, camp: -6, hermit: -6, civil: -6 }), built: 0.5, foyer: 12, quest: 5, help: 0.4 });
const FL = MATH_CAPS.FLAGS, mid = (v) => Math.max(-100, Math.min(100, Math.round(v * 10) / 10));

export function stepZoneMood(s, G, Z, beat, t) {
  if (beat !== BEAT.DAY) return;
  const F = zoneFacts(s, G);
  F.forEach((f, i) => { const r = Z.z[i], from = r[ZI.ST]; if (stepZoneMood.turn(r, zoneFacts.score(f), 0)) znOf.tell(s, 'state', i + 1, { from, to: r[ZI.ST] }); r[ZI.MARK] = Math.abs(r[ZI.MARK]) < 0.5 ? 0 : mid(r[ZI.MARK] * MOOD.fade); });
  stepBorders(s, t.d); stepZoneMoves(s, G, F, t.d);
}

stepZoneMood.pull = (r) => { const c = r[ZI.CTRL], w = r[ZI.TROPH], k = r[ZI.ROT]; return [w, MOOD.held[0] + (50 - c) * MOOD.held[1], k * MOOD.rot[0] + MOOD.rot[1], c - k * MOOD.calm[0] - w * MOOD.calm[1]]; };

stepZoneMood.turn = (r, to, first = 0) => {
  const v = [ZI.TROPH, ZI.CTRL, ZI.ROT]; v.forEach((k, j) => { const d = to[j] - r[k]; r[k] = first || Math.abs(d) < 2 ? to[j] : Math.round(r[k] + d * MOOD.ease); });
  const P = stepZoneMood.pull(r); if (first > 1) P[ZSTATE.PEACE] += MOOD.home; // first : 1 premier jour, 2 au Foyer
  const st = P.indexOf(Math.max(...P)), was = r[ZI.ST]; if (st === was || (!first && (r[ZI.DAYS] < MOOD.least || P[st] < P[was] + MOOD.margin))) return false;
  r[ZI.ST] = st; r[ZI.DAYS] = 0; return true;
};

const zoneAt = (s, x, y) => { const c = subZoneAt.both((s.grid ? s.grid.seed : s.seed) >>> 0, Math.round(x), Math.round(y)); return c >= 0x8000 ? 0 : c & 255; };
// Le héros laisse sa marque dans la zone z : v points (positif : l'ordre ; négatif : la peur).
function mark(s, z, v) { const r = s.w.zn && z >= 1 && z <= 5 ? s.w.zn.z[z - 1] : null; if (r && v) r[ZI.MARK] = mid(r[ZI.MARK] + v); }
stepZoneMood.mark = mark;

// Écoute des événements du cœur (s.taps) : ce que le héros et ses compagnons font d'une zone.
function markTap(s, evs) {
  const p = s.playerIdx; if (p < 0 || !s.w || !s.w.zn) return;
  const ours = (i) => i === p || (i >= 0 && !!s.ext[i] && !!s.ext[i].follow), byte = (i) => (s.dv.getUint8(i * 64 + 9) & 0x80 ? 0 : s.dv.getUint8(i * 64 + 8));
  for (const e of evs) {
    if (e.t === 'death' && e.idx >= 0 && e.idx < s.npcCount && ours(e.by ?? -1)) { const f = s.dv.getUint32(e.idx * 64 + 32, true), x = s.ext[e.idx] || {}, r = recOf(s, x.grp); mark(s, byte(e.idx), x.alf ? MOOD.kill.alpha : r ? MOOD.kill[r.k] || 0 : f & FL.HOSTILE ? MOOD.kill.band : f & FL.BEAST ? 0 : MOOD.kill.civil); }
    else if (e.t === 'placed' && e.x !== undefined && (s.structures || []).some((q) => q.owner === p && q.x === e.x && q.y === e.y && !q.broken)) mark(s, zoneAt(s, e.x, e.y), MOOD.built); // un ouvrage à lui : pas l'arbre qu'il abat
    else if (e.t === 'quest_done') mark(s, byte(p), MOOD.quest);
    else if (e.t === 'deed' && SETTLEMENTS[e.town] && DEEDS[e.kind] && !/^slay/.test(e.kind)) mark(s, SETTLEMENTS[e.town].zone, DEEDS[e.kind][0] * MOOD.help); // un bourg aidé, ou lésé (repute.commit)
    else if (e.t === 'zone' && e.k !== 'state' && ours(e.by ?? -1)) mark(s, e.z, MOOD.foyer); // un foyer détruit par le héros : { t: 'zone', k, z, by }
  }
}

stepZoneMood.install = (s, G, Z) => {
  if (!(s.taps || (s.taps = [])).includes(markTap)) s.taps.push(markTap);
  installZoneMoves(s);
  if (Z.z.some((r) => r[ZI.TROPH] !== 50 || r[ZI.CTRL] !== 50 || r[ZI.ROT] || r[ZI.ST])) return; // déjà compté : on reprend la partie telle quelle
  for (let i = 0; i < s.npcCount; i++) zoneGraph.stamp(s, i); // on compte par l'octet zone : chacun a le sien d'abord
  zoneFacts(s, G).forEach((f, i) => stepZoneMood.turn(Z.z[i], zoneFacts.score(f), i ? 1 : 2));
};

stepZoneMood.check = (s, G, Z) => { for (const r of Z.z) if (!(Math.abs(r[ZI.MARK]) <= 100) || !Number.isInteger(r[ZI.ST])) return `empreinte ${r.join()}`; return ''; };
