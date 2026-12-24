// www/src/food_chain.js — La chaîne alimentaire hors de vue, une fois par heure de jeu (pur, 0 DOM/Three/aléa : tirages par hachage).
// Avant : un prédateur loin du héros « chassait » d'un coup de dé (une fois sur quatre) et retrouvait son ventre plein sans qu'aucune proie
// ne meure. Ici la faim monte à son rythme ; la meute chasse du crépuscule à l'aube le gibier de son territoire, et quand il n'y en a plus
// (ou qu'elle est affamée) elle descend sur le bétail d'une ferme ; l'ours vit de cueillette et de jeunes sangliers, hiberne, sort maigre
// au printemps ; le wyrm et le serpent géant prennent une grosse bête puis digèrent. Chaque proie est un vrai être qui meurt (cause_acts.
// slay) : la harde s'amenuise, la ferme perd sa vache, et le registre (causes.js) le compte. Dans la bulle du héros, eco_hunt.js décide.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { setState, note, tally } from './causes.js';
import { gameNear, stockNear, forage, herdRoom } from './habitat.js';
import { slay, inView } from './cause_acts.js';
import { huntSmall } from './small_life.js';
import { FAUNA_MEAT } from './fauna.js';
import { lawOf } from './zone_law.js';

const FL = MATH_CAPS.FLAGS, N = {}, SUMMER = MATH_CAPS.DAYS_SUMMER, YEAR = SUMMER + MATH_CAPS.DAYS_WINTER;
// Ce que vaut une proie, en points de faim pour qui la dévore (partagés entre les mangeurs). Un petit compte pour moitié.
export const MEAT = Object.freeze({ ...FAUNA_MEAT, stag: 480, boar: 400, cow: 800, pig: 400, sheep: 320, goat: 300, chicken: 50, horse: 800 }); // la faune : sa fiche (fauna.js)
// rate : faim par heure (+1 l'hiver) ; at : faim qui fait chasser ; reach / stock : portée (cases) du gibier / du bétail ;
// odds + per x adultes : chances (%) ; desperate : faim qui fait descendre sur les fermes même quand il reste du gibier.
export const HUNGER = Object.freeze({
  pack: Object.freeze({ rate: 1, at: 100, reach: 60, stock: 70, odds: 30, per: 12, desperate: 170 }),
  bear: Object.freeze({ rate: 2, at: 150, reach: 40, stock: 50, odds: 40, per: 0, desperate: 150 }),
  apex: Object.freeze({ rate: 1.5, at: 160, reach: 300, stock: 300, odds: 60, per: 0, desperate: 160 }),
  eel: Object.freeze({ rate: 1, at: 150, reach: 45, stock: 45, odds: 40, per: 0, desperate: 150 }),
  lean: 180, // l'ours à qui ni baies ni sangliers ne suffisent prend le faon ou le vieux cerf
  alpha: 2.5 // un alpha mène les siens plus loin : la Z5 est vide, il ne la quitte pas (wild_fate.js), et sa meute y mourait de faim tous les vingt jours
});
export const lean = (s) => s.day > YEAR && (s.day - 1) % YEAR < 5; // les cinq premiers jours après l'hiver : rien à cueillir encore

function feed(s, g, meat) { // la proie est partagée entre les mangeurs
  const share = meat / Math.max(1, g.n);
  for (const i of g.ids) setNpc(s, i, { hunger: Math.max(0, getNpc(s, i, N).hunger - share) });
  g.hun = Math.max(0, g.hun - share);
}
function victim(s, q) { // le petit, sinon le dernier du groupe (jamais le chef s'il en reste d'autres)
  const ids = slay.prey(s, q.ids); let v = ids.length ? ids[ids.length - 1] : -1;
  for (const i of ids) if (!(getNpc(s, i, N).stage | 0) && !(s.ext[i] && s.ext[i].kind) && i !== q.lead) { v = i; break; }
  return v;
}

function hunt(s, g, r, H, I, h) {
  const bear = r.k === 'bear', big = r.k === 'apex', far = H.reach * (s.ext[g.lead] && s.ext[g.lead].alf ? HUNGER.alpha : 1);
  let q = (big && g.sp !== 'eel' && stepFoodChain.wind ? stepFoodChain.wind(s, g, I, H.reach) : gameNear(I, g.x, g.y, far, -1).list).find((p) => (!bear || p.sp === 'boar' || g.hun >= HUNGER.lean) && p.n >= (g.hun >= H.desperate ? 1 : 3) && victim(s, p) >= 0) || null, stock = false; // réduite à deux bêtes, une harde se cache : on ne la trouve qu'affamé
  if (!q || g.hun >= H.desperate) { // plus de gibier, ou la faim l'emporte sur la peur de l'homme : le bétail des fermes
    const L = stockNear(I, g.x, g.y, H.stock, big).filter((p) => p.n > 0 && (MEAT[p.sp] | 0) >= (g.n > 2 ? 200 : 50));
    if (L.length && (!q || L[0].dd < q.dd)) { q = L[0]; stock = true; }
  }
  if (!q) { if (!bear) setState(s, g.id, 'starve'); return 0; }
  if (inView(s, q.x, q.y) || (hash2D(g.id, h, s.seed ^ 0xf00d) >>> 0) % 100 >= Math.min(85, H.odds + H.per * g.ad + (stock ? 15 : 0))) return 0; // bredouille
  const v = victim(s, q), small = !(getNpc(s, v, N).stage | 0) && !(s.ext[v] && s.ext[v].kind), sp = q.sp;
  slay(s, v, stock ? 'raid' : 'prey', g.id, true);
  q.ids = q.ids.filter((i) => i !== v); q.n--;
  feed(s, g, (MEAT[sp] | 0) * (small ? 0.5 : 1));
  if (stock) {
    setState(s, g.id, 'raid', ['t', q.farm]); note(s, 'raid', g.id, { town: q.farm, prey: sp, x: q.x, y: q.y }, 1);
    if (g.n > 1 && (hash2D(v, h, s.seed ^ 0xdefe) >>> 0) % Math.max(3, 8 - Math.round(tally.of(s, r))) === 0) { // le fermier défend son bien, mieux à chaque rapine : un pillard n'en revient pas
      const d = g.ids.find((i) => i !== g.lead) ?? g.ids[0]; if (slay(s, d, 'farmer', -1, false)) { g.ids = g.ids.filter((i) => i !== d); g.n--; note(s, 'loss', g.id, { town: q.farm }); }
    }
  } else { setState(s, g.id, 'hunt', ['g', q.id]); note(s, 'kill', g.id, { prey: sp, of: q.id, x: q.x, y: q.y }); tally(s, q.id, 1); }
  return 1;
}

// Une heure de jeu pour tous les prédateurs inscrits au registre. I = groupsOf(s) ; R = s.w.cz.g. Retourne le nombre de proies prises.
export function stepFoodChain(s, I, R, hour) {
  const winter = s.season === 1, h = s.day * 24 + hour; let k = 0;
  for (const g of I.G.values()) {
    const r = R[g.id]; if (!r || !g.n) continue;
    if (r.k === 'herd' && winter) { const b = Math.round(3 * herdRoom.pasture(s.seed, g.sp, g.x, g.y)); for (const i of g.ids) setNpc(s, i, { hunger: Math.max(0, getNpc(s, i, N).hunger - b) }); continue; } // l'hiver : écorces, lichens, glands sous la neige
    if (!(r.k === 'pack' || r.k === 'bear' || r.k === 'apex')) continue;
    const H = lawOf.bolder(HUNGER[g.sp === 'eel' ? 'eel' : r.k], lawOf(s, g.lead).bold); // plus hardis dans un pays sauvage
    let rate = H.rate + (winter ? 1 : 0);
    if (r.k === 'bear') {
      if (winter) { setState(s, g.id, 'den'); continue; } // il hiberne sur ses réserves : sa faim ne bouge plus
      if (hour >= 7 && hour < 20) rate -= 5 * forage(s.seed, g.x, g.y) * (lean(s) ? 0.3 : 1); // baies, racines, glands, poisson
    } else if (r.k === 'pack' && !winter) rate -= 0.6 * forage(s.seed, g.x, g.y) * huntSmall(s, g.x, g.y, g.n); // lièvres, mulots, oiseaux : comptés par maille, la meute les épuise (small_life.js)
    for (const i of g.ids) setNpc(s, i, { hunger: Math.max(0, Math.min(250, getNpc(s, i, N).hunger + rate)) }); // au-delà de 240 on dépérit (life.js)
    g.hun = Math.max(0, Math.min(250, g.hun + rate));
    if (g.near) continue; // sous les yeux du héros : eco_hunt.js fait chasser pour de vrai
    if (g.hun < H.at) { if (r.st === 'starve' || r.st === 'raid' || r.st === 'hunt') setState(s, g.id, r.k === 'bear' ? 'forage' : r.k === 'apex' ? 'den' : 'hunt'); continue; } // repu
    if (r.k === 'pack' && g.hun < H.desperate && hour >= 8 && hour < 18) continue; // les loups chassent du crépuscule à l'aube
    k += hunt(s, g, r, H, I, h);
  }
  return k;
}
