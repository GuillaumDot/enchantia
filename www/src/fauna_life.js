// www/src/fauna_life.js — La faim et la chasse de la faune de fauna.js hors de vue, une fois par heure (pur, 0 DOM/Three ; aléa : tirages
// par hachage). Même règle que food_chain.js pour les loups : la faim monte à son rythme, chaque proie est un vrai être qui meurt
// (cause_acts.slay) et le registre (causes.js) le compte. Le renard vit des lièvres et des mulots de sa lisière (small_life) et ne
// descend au poulailler que la nuit, quand ils manquent (l'hiver surtout) ; le lynx prend chamois, faons et renards au crépuscule et à
// l'aube, les chèvres seulement affamé ; la goule ne mange que des morts (fauna_ghoul.js), et le bétail en dernier recours. Le fermier
// défend son bien, mieux à chaque rapine. Dans la bulle du héros, eco_hunt.js décide (fauna.eats filtre les proies).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { setState, note, tally } from './causes.js';
import { gameNear, stockNear, forage } from './habitat.js';
import { slay, inView } from './cause_acts.js';
import { huntSmall } from './small_life.js';
import { MEAT } from './food_chain.js';
import { FAUNA, FAUNA_MEAT, nightOut } from './fauna.js';
import { corpseNear, devour, GHOUL } from './fauna_ghoul.js';
import { lawOf } from './zone_law.js';

const FL = MATH_CAPS.FLAGS, N = {}, F = Object.freeze, meat = (sp) => (MEAT[sp] | 0) || FAUNA_MEAT[sp] | 0;
// rate (+ winter) : faim par heure ; at : faim qui fait chercher ; desperate : faim qui fait descendre sur les fermes ; reach / stock :
// portée (cases) du gibier / du bétail ; odds : chances (%) par heure de chasse ; small : lièvres et mulots (x forage x ce qu'il en reste) ;
// gut : ce que vaut une proie pour ce ventre (un renard se remplit d'une poule).
export const FHUNGER = F({
  fox: F({ rate: 0.7, winter: 0.5, at: 90, desperate: 150, reach: 0, stock: 45, odds: 35, small: 1.1, gut: 2.4 }),
  lynx: F({ rate: 0.9, winter: 0.6, at: 110, desperate: 170, reach: 55, stock: 40, odds: 30, small: 0.6, gut: 1 }),
  ghoul: F({ rate: 0.6, winter: 0.3, at: 90, desperate: 170, reach: 0, stock: 50, odds: 35, small: 0, gut: 1 }),
  rat: F({ rate: 0.6, winter: 0.4, at: 90, desperate: 150, reach: 0, stock: 40, odds: 30, small: 1.3, gut: 3 }), // par espèce quand la nature de la fiche ne suffit pas
  basilisk: F({ rate: 0.5, winter: 0, at: 110, desperate: 175, reach: 45, stock: 35, odds: 30, small: 0.7, gut: 1.4 }),
  troll: F({ rate: 1.3, winter: 0.5, at: 120, desperate: 175, reach: 60, stock: 55, odds: 35, small: 0, gut: 0.7 })
});

function feed(s, g, pts) { // le repas est partagé
  const share = pts / Math.max(1, g.n);
  for (const i of g.ids) setNpc(s, i, { hunger: Math.max(0, getNpc(s, i, N).hunger - share) });
  g.hun = Math.max(0, g.hun - share);
}
function pick(s, q, young) { // dans le groupe q : un petit d'abord (young : un petit ou rien), jamais le chef s'il en reste d'autres
  const ids = slay.prey(s, q.ids); let v = young || !ids.length ? -1 : ids[ids.length - 1];
  for (const i of ids) if (!(getNpc(s, i, N).stage | 0) && i !== q.lead) { v = i; break; }
  return v;
}
function kill(s, g, q, v, why) { slay(s, v, why, g.id, true); q.ids = q.ids.filter((i) => i !== v); q.n--; }

function raid(s, g, r, H, I, h, ok) { // le bétail d'une ferme (ok : espèces qu'il prend), la nuit ; le fermier défend son bien
  const q = stockNear(I, g.x, g.y, H.stock).find((p) => p.n > 0 && ok(p.sp) && !inView(s, p.x, p.y));
  if (!q || (hash2D(g.id, h, s.seed ^ 0xfa11) >>> 0) % 100 >= H.odds + (g.hun >= H.desperate ? 15 : 0)) return 0;
  const v = pick(s, q, false); kill(s, g, q, v, 'raid'); feed(s, g, meat(q.sp) * H.gut);
  setState(s, g.id, 'raid', ['t', q.farm]); note(s, 'raid', g.id, { town: q.farm, prey: q.sp, x: q.x, y: q.y }, 1);
  if ((hash2D(v, h, s.seed ^ 0xf0c5) >>> 0) % Math.max(3, 8 - Math.round(tally.of(s, r)))) return 1;
  const d = g.ids.find((i) => i !== g.lead) ?? g.ids[0]; // piège, fourche ou chien : un pillard n'en revient pas
  if (slay(s, d, 'farmer', -1, false)) { g.ids = g.ids.filter((i) => i !== d); g.n--; note(s, 'loss', g.id, { town: q.farm }); }
  return 1;
}

function lynxHunt(s, g, r, H, I, R, h) { // le gibier de sa fiche (lynx : chevreuil, chamois, faon d'une harde de cerfs, renard) : le plus proche hors de vue
  const P = FAUNA[g.sp].prey, calf = (q) => !P.includes(q.sp) && P.includes(q.sp + '0'); // « stag0 » : le petit seulement
  let best = null, bd = H.reach;
  for (const q of gameNear(I, g.x, g.y, H.reach, -1).list) if (q.dd < bd && !inView(s, q.x, q.y) && (P.includes(q.sp) || calf(q)) && pick(s, q, calf(q)) >= 0) { best = q; bd = q.dd; }
  for (const q of I.G.values()) { if (q === g || !FAUNA[q.sp] || FAUNA[q.sp].game || !P.includes(q.sp) || !q.n || !R[q.id] || inView(s, q.x, q.y) || pick(s, q, false) < 0) continue; const d = Math.hypot(q.x - g.x, q.y - g.y); if (d < bd) { best = q; bd = d; } } // renards, rats
  if (!best) return g.hun >= H.desperate ? raid(s, g, r, H, I, h, (sp) => P.includes(sp)) : 0;
  if ((hash2D(g.id, h, s.seed ^ 0x1e7c) >>> 0) % 100 >= H.odds + (g.hun >= H.desperate ? 15 : 0)) return 0;
  const v = pick(s, best, calf(best)); if (v < 0) return 0;
  const small = !(getNpc(s, v, N).stage | 0); kill(s, g, best, v, 'prey'); feed(s, g, meat(best.sp) * (small ? 0.5 : 1));
  setState(s, g.id, 'hunt', ['g', best.id]); note(s, 'kill', g.id, { prey: best.sp, of: best.id, x: best.x, y: best.y }); tally(s, best.id, 1);
  return 1;
}

function ghoulFeed(s, g, r, H, I, h) { // un corps sans sépulture, sinon une tombe, sinon le bétail (affamées) : la nuit seulement
  const c = corpseNear(s, g.x, g.y);
  if (c >= 0) { const b = getNpc(s, c, N).bitFlags & FL.BEAST; if (devour(s, c, g.id)) { feed(s, g, GHOUL.body); setState(s, g.id, 'feed'); note(s, 'feed', g.id, { human: !b, x: g.x, y: g.y }); return 1; } }
  if ((r.gv | 0) >= 1) { r.gv--; feed(s, g, GHOUL.grave); setState(s, g.id, 'dig'); return 1; }
  if (g.hun >= H.desperate && raid(s, g, r, H, I, h, (sp) => meat(sp) >= 50)) return 1;
  setState(s, g.id, 'starve');
  return 0;
}

// Une heure de jeu pour les renards, lynx et goules du registre. I = groupsOf(s) ; R = s.w.cz.g. Retourne le nombre de repas pris.
export function stepFaunaHour(s, I, R, hour) {
  const winter = s.season === 1, h = s.day * 24 + hour, night = nightOut(hour * 60); let k = 0;
  for (const g of I.G.values()) {
    const r = R[g.id], H = r && FAUNA[g.sp] && (FHUNGER[g.sp] || FHUNGER[r.k]), F0 = FAUNA[g.sp]; if (!H || !g.n) continue;
    if (winter && F0.torpor) { if (r.st !== 'den') setState(s, g.id, 'den'); continue; } // le basilic s'engourdit l'hiver : sa faim ne bouge plus
    let rate = H.rate + (winter ? H.winter : 0);
    if (H.small && !winter) rate -= H.small * forage(s.seed, g.x, g.y) * huntSmall(s, g.x, g.y, g.n); // lièvres, mulots : comptés par maille (small_life.js)
    for (const i of g.ids) setNpc(s, i, { hunger: Math.max(0, Math.min(250, getNpc(s, i, N).hunger + rate)) }); // au-delà de 240 on dépérit (life.js)
    g.hun = Math.max(0, Math.min(250, g.hun + rate));
    if (g.near) continue; // sous les yeux du héros : eco_hunt.js
    if (g.hun < H.at / (r.k === 'ghoul' ? lawOf(s, g.lead).ghoul : 1)) { if (r.st !== 'den' && r.st !== 'roam') setState(s, g.id, r.k === 'ghoul' ? 'den' : 'hunt'); continue; }
    if (r.k === 'lynx') { // lynx : au crépuscule, la nuit, à l'aube ; troll : la nuit ; basilic : au soleil
      const out = F0.night ? night : F0.day === 'sun' ? hour >= 8 && hour < 19 : !(hour >= 9 && hour < 17);
      if (out || g.hun >= H.desperate) k += lynxHunt(s, g, r, H, I, R, h);
      continue;
    }
    if (!night) continue; // renard et goule : la nuit
    k += r.k === 'ghoul' ? ghoulFeed(s, g, r, H, I, h) : g.hun >= H.at + 20 ? raid(s, g, r, H, I, h, (sp) => F0.prey.includes(sp)) : 0;
  }
  return k;
}
