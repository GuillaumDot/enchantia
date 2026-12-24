// www/src/zone_facts.js — Ce qu'on compte dans chaque zone de l'île PvE, une fois par jour, et ce que ce compte dit d'elle (pur, sans effet). Rien
// n'est tiré au sort : des êtres vivants (octet zone), des corps, des morts sans repos, des foyers, les tombes, l'eau et la cendre du pays.
//   zoneFacts(s, G) -> [5 fiches] : prey, pred, ghoul (sauvages inscrits au registre des causes), band (brigands), civ, guard, unit (habitants, guet,
//     soldats du roi), corpse (sans sépulture, hors des bourgs), ghost, harmB, harmP (méfaits récents des bandes, des bêtes), foul (souillure de
//     ses biefs 0..100), ash (cendres et fumée 0..100), camp, cave, haunt, grave, bog (foyers actifs par genre), held (Farms qu'un groupe occupe), cells, crypt (vampires), cinder, dead (cendre et bois morts du pays), mark
//   zoneFacts.score(f) -> [équilibre, contrôle, corruption] 0..100 : ce vers quoi tendent les nombres de s.w.zn.z (zone_mood.js)
//     équilibre : 0 pays vidé de ses bêtes … 100 pays tenu par elles ; peu de monde sur beaucoup de terre compte autant que des meutes
//     contrôle  : 50 à personne ; au-dessus, la garde et l'armée ; au-dessous, les hors-la-loi
//     corruption : goules, corps, revenants, foyers hantés, eau et cendre ; une grande terre vide porte aussi sa cendre
import { MATH_CAPS } from './data_world.js';
import { townCell } from './settlement.js';
import { groupsOf, tally } from './causes.js';
import { subZoneAt } from './zone_graph.js';
import { ZONES } from './zone_canon.js';
import { foyersOf, reachOf, FOYER } from './zone_state.js';
import { loopAt } from './zone_ledger.js';
import { LAIR } from './zone_poles.js';

const FL = MATH_CAPS.FLAGS, OUTLAW = { band: 1, gang: 1, hold: 1, circle: 1 }, AS = { ghoul: 'ghoul', herd: 'prey', vampire: 'crypt', golem: '' }, // ce que compte une bête du registre (les autres : prédateurs) ; de pierre, le golem ne pèse rien
  KINDS = [null, 'camp', 'cave', 'haunt', 'grave', 'bog'];
// Poids des faits. game, pred : ce que pèse une proie, un prédateur ; land : une terre sans hommes ; cave : une tanière ; guard, unit : un veilleur, un
// soldat ; rogue, harm, camp, farm : un brigand, un méfait récent, un repaire, une Farm occupée ; le reste : ce qui corrompt. full : le compte où l'on est aux deux tiers du chemin.
export const WEIGH = Object.freeze({ game: 1 / 3, pred: 1.5, wildFull: 60, wild: 45, land: 0.55, cave: 4, guard: 3, unit: 2, mark: 0.2, rogue: 2, harm: 2.5, camp: 3, farm: 8, field: 20000,
  ghoul: 4, corpse: 3, ghost: 1.5, foul: 0.4, ash: 0.5, haunt: 10, grave: 8, bog: 3, crypt: 4, cinder: 40, dead: 15, rotFull: 70 });
const W = WEIGH, clamp = (v) => Math.max(0, Math.min(100, v)), sat = (v, k) => 1 - Math.exp(-v / k);

export function zoneFacts(s, G) {
  const Z = s.w.zn, seed = (s.grid ? s.grid.seed : s.seed) >>> 0, R = (s.w.cz && s.w.cz.g) || {}, I = groupsOf(s), zoneAt = (x, y) => { const c = subZoneAt.both(seed, Math.round(x), Math.round(y)); return c >= 0x8000 ? 0 : c & 255; };
  const F = G.zones.map((q) => { const P = ZONES[q.z - 1].vars[q.v].P, f = { z: q.z, prey: 0, pred: 0, ghoul: 0, band: 0, civ: 0, guard: 0, unit: 0, corpse: 0, ghost: 0, harmB: 0, harmP: 0, foul: 0, ash: Z ? Z.a.ws[q.z - 1] : 0, camp: 0, cave: 0, haunt: 0, grave: 0, bog: 0, held: 0, cells: q.cells, cinder: P.ca, dead: P.cd, crypt: 0, mark: Z ? Z.z[q.z - 1][5] : 0 }; return f; });
  for (let i = 0, b = 0; i < s.npcCount; i++, b += 64) {
    const z = s.dv.getUint8(b + 8), f = s.dv.getUint32(b + 32, true), q = z >= 1 && z <= 5 && !(s.dv.getUint8(b + 9) & 0x80) ? F[z - 1] : null; if (!q || f & (FL.PLAYER | FL.GHOST)) continue;
    if (f & FL.DEAD) { const x = s.dv.getInt16(b + 4, true), y = s.dv.getInt16(b + 6, true); if (!(f & FL.BEAST) && (x || y) && !townCell(x, y)) q.corpse++; continue; }
    if (!(f & FL.ALIVE)) continue;
    const e = s.ext[i] || {}, r = R[e.grp];
    if (f & FL.BEAST) { const k = r && e.farm === undefined ? AS[r.k] ?? 'pred' : ''; if (k) q[k]++; } // le bétail et les bêtes apprivoisées ne sont à personne d'autre qu'aux hommes
    else if (f & FL.HOSTILE) q.band++;
    else { q.civ++; if (e.unit !== undefined) q.unit++; else if (e.guet || ((e.cls | 0) === 0 && e.qt !== undefined)) q.guard++; }
  }
  for (const g of I.G.values()) { const r = R[g.id], q = r && r.a && r.k !== 'herd' && r.k !== 'vampire' && F[zoneAt(g.x, g.y) - 1]; if (q) q[OUTLAW[r.k] ? 'harmB' : 'harmP'] += tally.of(s, r); }
  const O = (loopAt(s) || { o: {} }).o; for (const k in O) { const g = I.G.get(O[k][0]), q = g && F[zoneAt(g.x, g.y) - 1]; if (q) q.held++; }
  for (const r of (s.w.gh || { g: [] }).g) { const q = F[zoneAt(r[2], r[3]) - 1]; if (q) q.ghost++; }
  for (const f of foyersOf(s)) if (f.st === FOYER.LIVE || f.st === FOYER.WEAK) F[f.z - 1][KINDS[f.kind] || 'cave'] += f.st === FOYER.LIVE ? 1 : 0.5;
  const n = [0, 0, 0, 0, 0]; for (let k = 0; k < 9; k++) { const r = reachOf(s, k); if (r.z >= 1 && r.z <= 5) { F[r.z - 1].foul += r.foul; n[r.z - 1]++; } }
  F.forEach((f, i) => { if (n[i]) f.foul /= n[i]; });
  return F;
}
zoneFacts.kinds = Object.freeze({ camp: LAIR.CAMP, cave: LAIR.CAVE, haunt: LAIR.HAUNT, grave: LAIR.GRAVE, bog: LAIR.BOG });

zoneFacts.score = (f) => {
  const wild = W.wild * sat(f.prey * W.game + f.pred * W.pred + f.harmP * W.pred, W.wildFull) + W.land * Math.sqrt(f.cells / (f.civ + 10)) + W.cave * f.cave;
  const O = f.guard * W.guard + f.unit * W.unit + Math.max(0, f.mark) * W.mark, H = f.band * W.rogue + f.harmB * W.harm + f.camp * W.camp + (f.held | 0) * W.farm + Math.max(0, -f.mark) * W.mark;
  const rot = f.ghoul * W.ghoul + f.corpse * W.corpse + f.ghost * W.ghost + f.foul * W.foul + f.ash * W.ash + f.haunt * W.haunt + f.grave * W.grave + f.bog * W.bog + f.crypt * W.crypt + f.cinder * W.cinder + f.dead * W.dead;
  return [Math.round(clamp(wild)), Math.round(clamp(50 + 50 * (O - H) / (O + H + f.cells / W.field + 2))), Math.round(clamp(100 * sat(Math.max(0, rot - Math.max(0, f.mark) * W.mark), W.rotFull)))];
};
