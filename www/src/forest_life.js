// www/src/forest_life.js — La forêt vit sans les hommes (pur, headless). Chaque jour, autour du héros (là où l'on peut le voir) :
// - un vieil arbre tombe (le vent, plus en tempête) : chablis couché, la trouée se referme par des pousses en FALL jours ;
// - des graines (vent, oiseaux, geais) lèvent dans les prés sauvages au bord du bois : semis, puis jeune arbre en SEED jours ;
//   les bêtes qui broutent mangent les semis (un pré pâturé reste ouvert), la terre fouillée par les sangliers les fait lever ;
// - l'orage d'été frappe un grand arbre : chicot noirci, qui finit par repartir.
// Tout passe par s.cut (comme une coupe : [nature, valeur d'arrivée, jour]) et useEnv.regrow : rien d'autre n'est sauvegardé.
import { getCell, setCell } from './grid.js';
import { hash2D, getNpc } from './state.js';
import { wildCell } from './wild.js';
import { pastureAt } from './pasture.js';

const OCC = 1 << 20, TREE = OCC | (2 << 10), N = {};
export const FOREST = Object.freeze({ FALL: 14, SEED: 12, SNAG: 20, R: 72, TRIES: 90, FALLS: 1, STORM: 4, SEEDS: 3 });
const isTree = (v) => (v & OCC) && ((v >> 10) & 3) === 2 && !(v >>> 24);
const open = (v) => (v & 15) === 0 && !((v >> 10) & 3) && !(v & OCC) && !(v >>> 24) && !(v & (1 << 22));

function mark(s, x, y, kind, v1, d) {
  const cut = s.cut || (s.cut = {}); cut[x + ',' + y] = [kind, v1 >>> 0, s.day + d]; s.grid.cut = cut;
}
function nearTree(g, x, y) { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if ((dx || dy) && isTree(getCell(g, x + dx, y + dy))) return true; return false; }

// Un jour de vie de la forêt. Rend { fall, seed, snag } ; un événement 'placed' (kind 'nature') redessine le pays.
export function stepForestDay(s) {
  const g = s.grid, cut = s.cut || {}, p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, N) : { gridX: 0, gridY: 0 }, out = { fall: 0, seed: 0, snag: 0 };
  const storm = s.weather === 3, summer = s.season !== 1, R = FOREST.R, fallN = storm ? FOREST.STORM : FOREST.FALLS, seedN = summer ? FOREST.SEEDS : 0;
  let strike = storm && summer ? 1 : 0;
  for (let i = 0; i < FOREST.TRIES && (out.fall < fallN || out.seed < seedN || strike); i++) {
    const h = hash2D(i, s.day, s.seed ^ 0xf0e57) >>> 0, x = p.gridX + (h % (2 * R + 1)) - R, y = p.gridY + ((h >>> 12) % (2 * R + 1)) - R;
    if (cut[x + ',' + y]) continue;
    const v = getCell(g, x, y);
    if (isTree(v) && wildCell(g, x, y, v) >= 4) { // vieux bois sauvage (pas un verger, pas l'arbre d'une rue)
      if (strike) { setCell(g, x, y, (v & ~OCC & ~(3 << 10)) >>> 0); mark(s, x, y, 'snag', v, FOREST.SNAG); strike = 0; out.snag++; s.events.push({ t: 'lightning', x, y, tick: s.tick }); continue; }
      if (out.fall < fallN && ((h >>> 24) & 3) === 0) { setCell(g, x, y, (v & ~OCC & ~(3 << 10)) >>> 0); mark(s, x, y, 'fall', v, FOREST.FALL); out.fall++; }
      continue;
    }
    if (out.seed < seedN && open(v) && wildCell(g, x, y, v) === 5 && nearTree(g, x, y)) {
      const pa = pastureAt(s, x, y); if (pa.g > 40 && !pa.r) continue; // les semis broutés ne lèvent pas
      if (!pa.r && pa.f < 20 && ((h >>> 26) & 1)) continue; // sur la terre fouillée ou fumée, une graine sur deux de plus
      mark(s, x, y, 'seed', (v | TREE) >>> 0, FOREST.SEED); out.seed++;
    }
  }
  if (out.fall + out.seed + out.snag) s.events.push({ t: 'placed', kind: 'nature', tick: s.tick });
  return out;
}
