// www/src/wild_home.js — Le pays qui fait vivre une bête (pur, 0 DOM/Three/aléa). Une bête sauvage ne s'établit que là où elle trouve
// à boire : habitat.openDens et bestRange n'offrent plus de tanière sans eau à portée de l'espèce (openDens.ok). Puis, une fois par jour,
// son groupe s'adapte au pays où il vit : sans eau à portée ou assoiffé, il part vers le meilleur pays arrosé (« water ») ; une harde
// dont le pré est ras (pasture.js) gagne une pâture plus verte (« fresh ») ; l'hiver, les hardes des hautes terres et des névés
// descendent à l'abri des bois (« low ») et remontent aux beaux jours. Chaque départ est noté au registre des causes (move, why) :
// les gens en parlent (causes.causeLine). Seul ajout sauvé : r.up (le pâturage d'été d'une harde descendue), effacé au retour.
import { sampleBiome, BIOME } from './biome.js';
import { setState, note } from './causes.js';
import { openDens, bestRange, densOf, beside, grass, HABITAT } from './habitat.js';
import { relocate } from './cause_acts.js';
import { pastureAt, PASTURE } from './pasture.js';
import { WATER, wetFor, livable, thirstOf, waterOf, DRINKS } from './wild_water.js';
import { FAUNA, FAUNA_KINDS } from './fauna.js';
import { denOk, wildOk } from './zone_lairs.js';

const O = {};
// span : portée d'une recherche ; bare : pré ras qui fait partir la harde, fresh : ce que la nouvelle pâture peut avoir été broutée ;
// rest : jours avant de reprendre son train de vie ; rim : gîte au pied des pierres (chamois, lynx).
export const HOME = Object.freeze({ span: 110, bare: PASTURE.BARE, fresh: 30, rest: 3, rim: Object.freeze({ chamois: 1, lynx: 1, ...Object.fromEntries(FAUNA_KINDS.filter((k) => FAUNA[k].nest && FAUNA[k].nest.rim).map((k) => [k, 1])) }) });
const SNOW = [BIOME.ALPINE, BIOME.HIGHLAND], BASE = { herd: 'graze', pack: 'hunt', bear: 'forage', fox: 'hunt', lynx: 'hunt' }, WHY = ['water', 'fresh', 'low', 'up'];
const high = (s, x, y) => SNOW.includes(sampleBiome(s.seed, x, y, O).b);
const grazer = (sp) => sp === 'stag' || !!(FAUNA[sp] && FAUNA[sp].cause === 'herd');

// Les bêtes ne s'établissent que là où elles boivent (les gens, les monstres et les goules ont leurs propres raisons).
openDens.ok = (s, sp, x, y) => denOk(s.seed, sp, x, y) && (!DRINKS[sp] || wetFor(s, sp, x, y)); // … et dans leur zone (zone_lairs.js)

function homeFor(s, I, R, g, why, rs = [24, 48, 80]) { // le meilleur gîte pour le groupe g qui part pour la raison why ; null si le pays n'en offre pas
  const taken = [], packs = R[g.id].k === 'herd' ? densOf(I, R, ['pack', 'apex']) : [];
  for (const q of I.G.values()) if (q !== g) taken.push([q.x, q.y]);
  const cand = openDens(s, g.sp, g.x, g.y, HOME.span, taken, HABITAT.apart, !!HOME.rim[g.sp]);
  for (let k = 0; k < 8; k++) for (const r of rs) { // l'eau dans huit directions : une berge vaut une tanière (le pays sans curiosité a ses rivières)
    const a = k * Math.PI / 4, w = waterOf(s, Math.round(g.x + Math.cos(a) * r), Math.round(g.y + Math.sin(a) * r)); if (!w) continue;
    const c = beside(s, w[0], w[1], [5, 8], taken); if (c) { c.d = Math.hypot(c.x - g.x, c.y - g.y); cand.push(c); }
  }
  const fit = wildOk(s.seed, g.sp, g.x, g.y) ? wildOk : denOk; let best = null, bv = -1e9; // la soif ne fait pas quitter sa zone (seule la faim fait descendre l'ours : zone_lairs.js), et une berge n'y échappe pas
  for (const c of cand) {
    if (c.d < 6 || !fit(s.seed, g.sp, c.x, c.y) || !wetFor(s, g.sp, c.x, c.y) || packs.some((q) => Math.hypot(q[0] - c.x, q[1] - c.y) < HABITAT.pack * 0.6)) continue;
    if (why === 'fresh' && (pastureAt(s, c.x, c.y).g > HOME.fresh || grass(s.seed, c.x, c.y) < 0.4)) continue;
    if (why === 'low' && high(s, c.x, c.y)) continue;
    const v = livable(s, g.sp, c.x, c.y) - c.d / 90;
    if (v > bv) { bv = v; best = c; }
  }
  return best || (why === 'water' && rs[0] < 100 ? homeFor(s, I, R, g, why, [130, 180, 240]) : null); // rien à boire au pays : on va plus loin plutôt que de mourir sur place
}

function move(s, g, r, c, why) {
  if (!relocate(s, g.ids, c.x, c.y)) return false;
  for (const i of g.ids) if (s.ext[i]) Object.assign(s.ext[i], { den: [c.x, c.y], home: [c.x, c.y] });
  setState(s, g.id, why); note(s, 'move', g.id, { x: c.x, y: c.y, why }); g.x = c.x; g.y = c.y;
  return true;
}

// Pourquoi le groupe g quitterait-il son gîte aujourd'hui ? '' s'il y vit bien.
export function urgeOf(s, g, r, winter) {
  if (!DRINKS[g.sp]) return '';
  if (!wetFor(s, g.sp, g.x, g.y) || thirstOf(s, g.ids) >= WATER.parched) return 'water';
  if (r.k !== 'herd' || (!grazer(g.sp) && g.sp !== 'boar')) return '';
  if (winter) return high(s, g.x, g.y) ? 'low' : '';
  if (r.up) return 'up';
  return grazer(g.sp) && pastureAt(s, g.x, g.y).g >= HOME.bare ? 'fresh' : '';
}

// Un jour pour tous les groupes sauvages du registre (cause_tick, après wild_fate). Retourne le nombre de groupes partis.
export function stepHomesDay(s, I, R) {
  const winter = s.season === 1; let k = 0;
  for (const g of I.G.values()) {
    const r = R[g.id]; if (!r || g.hum || !g.n || !BASE[r.k]) continue;
    if (WHY.includes(r.st) && s.day - r.d >= HOME.rest && !(r.st === 'low' && winter)) setState(s, g.id, BASE[r.k]); // installé : il reprend son train de vie
    if (g.near || (r.st === 'roam' && s.day - r.d < 1)) continue;
    const why = urgeOf(s, g, r, winter); if (!why) continue;
    if (why === 'up') { // les beaux jours : la harde remonte à son pâturage d'été, s'il est toujours libre
      const up = r.up; delete r.up;
      if (!openDens.ok(s, g.sp, up[0], up[1]) || [...I.G.values()].some((q) => q !== g && Math.hypot(q.x - up[0], q.y - up[1]) < HABITAT.apart)) continue;
      if (move(s, g, r, { x: up[0], y: up[1] }, 'up')) k++;
      continue;
    }
    const was = [g.x, g.y], c = denOk.as(s, g.ids, () => homeFor(s, I, R, g, why));
    if (c && move(s, g, r, c, why)) { k++; if (why === 'low') r.up = was; }
  }
  return k;
}

// Les prédateurs qui changent de territoire (habitat.bestRange) ne choisissent, eux aussi, qu'un pays où boire.
bestRange.ok = openDens.ok;
