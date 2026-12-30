// www/src/needs.js — Besoins qui comptent vraiment pour les PNJ et les bêtes (pur, 0 DOM/Three/aléa), une fois par heure de jeu.
// Avant : +0,33 de faim par pas de 10 min, tronqué à 0 par l'octet -> personne n'avait jamais faim. Ici : la faim monte, les repas se
// prennent à l'heure du repas et se paient (le foyer partage sa bourse, le travail rapporte), l'herbivore broute (mal en hiver, sauf le
// bétail nourri à la ferme), le prédateur doit chasser (eco_hunt.js près du joueur, tirage déterministe hors-champ). Faim, froid et
// fatigue font le moral, que les répliques reflètent (npc_barks). Le héros et les siens suivent la même loi, au même pas, dans body.js
// (personne ne mange à leur place) ; soif, fatigue, froid et maladie y sont réglés pour tout le monde.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { isPredator } from './beast_mood.js';
import { townMeal, townPay } from './economy.js';
import { recOf } from './causes.js'; import { faunaOf } from './fauna.js';
import { wagePay, potOf } from './livelihood.js';
import { mineMeal, minePay } from './mine.js';
import { barnOf, hayShort } from './fodder.js'; import { graze } from './pasture.js'; import { thirstHour } from './wild_water.js';

const FL = MATH_CAPS.FLAGS, N = {}, K = {};
export const NEEDS = Object.freeze({ human: 5, grazer: 5, hunter: 4, meal: 70, graze: 9, wage: 2, hungry: 150, starving: 215, cap: 230 }); // cap : on maigrit, on ne meurt pas de faim hors-champ
const MEALS = [7, 12, 19]; // heures des repas des humains
const cap = (v) => Math.max(0, Math.min(255, v));

// Humeur dominante d'un être (pour les répliques et l'attitude) : '' si tout va bien.
export function moodOf(n) {
  if (n.hunger > NEEDS.hungry) return 'hungry';
  if (n.cold > 150) return 'cold';
  if (n.fatigue > 190) return 'tired';
  return n.moral >= 190 ? 'glad' : n.moral < 70 ? 'low' : '';
}

function payer(s, i, n, e) { // qui paie le repas : soi, sinon le conjoint, sinon le parent (kin)
  if (n.copper >= 1) return i;
  for (const j of [e.spouse, e.kin]) if (j != null && j >= 0 && j < s.npcCount) { const o = getNpc(s, j, K); if (o.bitFlags & FL.ALIVE && o.copper >= 1) return j; }
  return -1;
}

function human(s, i, n, e, hour, winter) {
  const child = (n.ageLife & 7) < 3, patch = { hunger: n.hunger + NEEDS.human }, grp = e.grp !== undefined ? recOf(s, e.grp) : null, own = !!grp && grp.k !== 'gang' && grp.k !== 'pit'; // bande, camp, ermite : vivres à eux (outlaws.js, retreats.js) ; un voleur du bourg garde son métier et sa table (guild.js)
  const tn = e.town !== undefined && e.site === undefined ? e.town : -1, mp = tn < 0 && e.mine !== undefined; // bourg dont la caisse reçoit les repas et verse les gages (economy.js) ; mp : coron d'une mine isolée, nourri par son garde-manger (mine.js)
  const meal = () => Math.round(NEEDS.meal * (stepNeeds.cook ? stepNeeds.cook(s, i, e, hour) : 1)); // sans eau à la maison, pain sec (water_home.js)
  const tb = !own && MEALS.includes(hour) && patch.hunger > 40 && stepNeeds.table ? stepNeeds.table(s, i, n, e, hour) : 0; // 1 : servi du garde-manger rempli au marché ; -1 : il mange à la taverne (market_trip.js)
  if (tb) { if (tb > 0) patch.hunger = Math.max(0, patch.hunger - meal()); }
  else if (!own && MEALS.includes(hour) && patch.hunger > 40 && (tn >= 0 ? townMeal(s, tn) : !mp || mineMeal(s, e.mine))) { // repas : payé par le foyer, sinon on saute le repas ; rien à servir quand la disette dure ; bande, camp, ermite : leurs vivres (food_chain.js)
    const pot = tn >= 0 ? potOf(s, i, n, e) : -1, who = pot >= 0 ? (hour === 19 ? pot : -2) : payer(s, i, n, e); // marmite du foyer : celui qui gagne paie un repas par jour et par personne à charge (livelihood.js)
    if (who === -2) patch.hunger = Math.max(0, patch.hunger - meal());
    else if (who >= 0) { patch.hunger = Math.max(0, patch.hunger - meal()); const c = who === i ? n.copper : getNpc(s, who, K).copper; if (who === i) patch.copper = c - 1; else setNpc(s, who, { copper: c - 1 }); if (tn >= 0) townPay(s, tn, 1); else if (mp) mineMeal.eat(s, e.mine); }
    else if (hour === 19 && e.town !== undefined && patch.hunger > 190) patch.hunger -= 45; // la soupe du temple, le soir, pour ceux qui n'ont rien
  }
  if (hour === 18 && !child && !own && (e.work || n.bitFlags & FL.HOSTILE)) patch.copper = (patch.copper ?? n.copper) + (mp ? minePay(s, i, n, e, winter) : tn >= 0 && !(n.bitFlags & FL.HOSTILE) ? wagePay(s, i, n, e, tn, winter) : NEEDS.wage + (winter ? 0 : 1)); // la journée de travail rapporte selon le métier (livelihood.js), ou les rapines
  const h = patch.hunger, want = 150 - (h > NEEDS.hungry ? 70 : h > 110 ? 25 : 0) - (n.cold > 150 ? 30 : 0) - (n.fatigue > 190 ? 25 : 0) + (hour >= 19 && hour < 22 ? 30 : 0) + (e.spouse != null ? 10 : 0);
  patch.moral = cap(n.moral + Math.sign(want - n.moral) * Math.min(8, Math.abs(want - n.moral))); // le moral glisse vers ce que la vie permet
  patch.hunger = Math.min(NEEDS.cap, patch.hunger);
  setNpc(s, i, patch);
}

function beast(s, i, n, e, hour, winter) {
  if (faunaOf(e) && faunaOf(e).still) return; // de pierre : ni faim ni soif
  const asleep = n.bitFlags & FL.ASLEEP;
  thirstHour(s, i, n, e, hour, winter); // la soif des bêtes sauvages : elles vont boire à la rivière, à l'étang (wild_water.js)
  if (isPredator(n, e) || e.boss) {
    if (e.grp !== undefined && recOf(s, e.grp)) return; // faim et chasse réelles hors de vue : food_chain.js
    let h = n.hunger + NEEDS.hunter + (winter ? 2 : 0);
    const far = !(s.rt && s.rt[i] && s.tick - s.rt[i].seen < 20), roll = (hash2D(i, s.day * 24 + hour, s.seed ^ 0x7e11) >>> 0) % 4;
    if ((far && h > 140 && roll === 0) || (h > NEEDS.starving && roll < 2)) h = 25; // chasse hors de vue (réussie une fois sur quatre) ; affamé : charogne
    setNpc(s, i, { hunger: Math.min(NEEDS.cap, h) });
    return;
  }
  const barn = barnOf(s, e), fed = barn >= 0 && !hayShort(s, barn), food = asleep ? 1 : graze(s, n, e, winter), dr = asleep || !stepNeeds.herd ? 1 : stepNeeds.herd(s, i, e); // auge vide : la bête broute mal (water_goals.js)
  const eat = asleep ? 0 : Math.round((winter && !fed ? 3 : winter ? NEEDS.graze : NEEDS.graze * food) * dr); // pré trop brouté : moins à manger (pasture.js) // l'hiver, l'herbe est sous la neige : foin de la grange (fodder.js), sinon on maigrit
  setNpc(s, i, { hunger: Math.max(0, Math.min(!fed && e.grp !== undefined && recOf(s, e.grp) ? 250 : NEEDS.cap, n.hunger + (asleep ? 0 : NEEDS.grazer) - eat)) }); // une harde sauvage peut mourir de l'hiver
}

// Une heure de jeu vient de passer (appeler quand la minute change et que s.minute % 60 === 0). Retourne le nombre d'êtres traités.
export function stepNeeds(s) {
  const hour = Math.floor(s.minute / 60) % 24, winter = s.season === 1;
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N);
    if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.PLAYER | FL.COMBAT)) continue;
    const e = s.ext[i] || {};
    if (e.follow || e.tamed || e.mst !== undefined) continue; // compagnons : nourris par le joueur ; bêtes des PNJ : par leur maître (npc_tame.js)
    if (n.bitFlags & FL.BEAST) beast(s, i, n, e, hour, winter); else human(s, i, n, e, hour, winter);
    k++;
  }
  return k;
}
// À brancher sur l'horloge : stepNeeds.clock(s, clk) avec clk = retour de stepClockAndWeather.tick (0 = la minute n'a pas changé).
stepNeeds.clock = (s, clk) => (clk && s.minute % 60 === 0 ? stepNeeds(s) : 0);
