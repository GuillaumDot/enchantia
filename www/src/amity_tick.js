// www/src/amity_tick.js — L'entente entre bourgs branchée sur le cœur (pur, 0 DOM/Three/aléa). Un seul point d'entrée par temps :
// installAmity (sim_core.installSim, après la mémoire et les lois : il chaîne des crochets qu'elles posent), stepAmity à chaque pas
// (rixes sous les yeux du héros ; émissaires une fois par minute), amityDay une fois par jour de royaume (kingdom.kingdomDay) :
// registre du commerce, pactes à terme, colères qui retombent, tour des maires, conseil du roi. Le jour est daté (s.w.dpl.d) :
// le royaume rattrape jusqu'à trois nuits dormies avec le même s.day, ce pas ne tourne qu'une fois.
import { stepCarts } from './caravan.js';
import { levyTithe } from './crown.js';
import { chooseGoal } from './mind_goals.js';
import { runStep } from './mind_verbs.js';
import { mindLine } from './mind.js';
import { cross } from './npc_cross.js';
import { shove } from './npc_spat.js';
import { factLine } from './tid_say.js';
import { boardOf } from './boards.js';
import { heardBrief } from './realm_news.js';
import { realmChoices, realmChoose } from './interact_realm.js';
import { grievances } from './unrest.js';
import { placeName } from './repute.js';
import { tiesOf, driftDay, rankOf, townIds, pairOf } from './amity.js';
import { ban, bias, dealt, tradeDay } from './amity_trade.js';
import { pactsDay, titheRate } from './amity_pact.js';
import { aimOf, grudgeDay } from './amity_cause.js';
import { mayorsMove, crownRule } from './amity_rule.js';
import { send, envoyGoal, route, parley, report, envoysStep, missionOf } from './amity_envoy.js';
import { meetFoe, rise, stepFray } from './amity_fray.js';
import { townLine, crossLine, boardLines } from './amity_lines.js';
import { amityChoices, amityChoose, heardTowns } from './amity_talk.js';

const WANT = { 1: 'un pacte de commerce', 2: 'un pacte d\'entraide', 4: 'une offre de paix' };
// « Que fais-tu ? » : l'émissaire en route le dit (mind.mindLine.more, chaîné).
function line(s, i, m) {
  const v = m.k === 'envoy' ? missionOf(s, i) : null;
  return (v ? (v[6] ? `Je reviens ${placeName.of(v[3])}, je vais rendre compte à mon maire.` : `Je porte ${WANT[v[4]]} au maire ${placeName.of(v[3])}, de la part du mien.`) : '') || (line.prev ? line.prev(s, i, m) : '');
}
// Deux passants de deux bourgs qui n'ont rien d'autre à se dire parlent du bourg de l'autre, une fois sur trois (npc_cross.cross.more).
function townTalk(s, a, b, h) {
  if (!s.w || !s.w.dpl || (h >>> 14) % 3) return null; const ea = s.ext[a], eb = s.ext[b];
  return ea && eb && ea.town !== undefined && eb.town !== undefined && ea.town !== eb.town && ea.town < 100 && eb.town < 100 ? crossLine(s, ea.town, eb.town, h >>> 3) : null;
}
// Grief d'un bourg (unrest.grievances.feud) : des portes fermées, c'est moins de charrettes et des étals plus chers.
const feudGrief = (s, id) => { const D = s.w && s.w.dpl; return D ? Math.min(8, D.x.filter((x) => x[0] === id || x[1] === id).length * 4) : 0; };

// Pose les crochets, une fois par monde (sans effet la deuxième fois).
export function installAmity(s) {
  stepCarts.ban = ban; stepCarts.bias = bias; stepCarts.dealt = dealt; levyTithe.rate = titheRate;
  if (!chooseGoal.more.includes(envoyGoal)) chooseGoal.more.push(envoyGoal);
  runStep.more.route = route; runStep.more.parley = parley; runStep.more.report = report; route.R = runStep;
  if (!cross.first.includes(meetFoe)) cross.first.push(meetFoe); if (!cross.more.includes(townTalk)) cross.more.push(townTalk);
  shove.rise = rise;
  const prev = factLine.more; if (!prev || !prev.amity) { const f = (s2, t, p) => (prev && prev(s2, t, p)) || townLine(s2, t, p); f.amity = 1; factLine.more = f; } // après memo_tick.installMemory, qui réaffecte ce créneau
  let q = mindLine.more; while (q && q !== line) q = q.prev; if (!q) { line.prev = mindLine.more; mindLine.more = line; } // pas encore dans la chaîne (un autre monde l'a peut-être refaite)
  boardOf.extra = boardLines; heardBrief.more = heardTowns; realmChoices.more = amityChoices; realmChoose.more = amityChoose; grievances.feud = feudGrief;
  return s;
}

// Un pas du cœur. clk : 0, 1 à la nouvelle minute, 2 au nouveau jour.
export function stepAmity(s, clk) {
  if (s.wt && s.wt.fry && s.wt.fry.L.length) stepFray(s);
  return clk && s.w && s.w.dpl && s.w.dpl.m.length ? envoysStep(s) : 0;
}

// Un jour de royaume (kingdom.kingdomDay, après le tour des maires). R = s.w.rk, ctx = { held, … }. -> bilan du jour, ou null si déjà fait.
export function amityDay(s, R, ctx) {
  if (!s.w || !s.w.eco) return null; const D = tiesOf(s), since = D.d; if (since === s.day) return null; D.d = s.day;
  const trade = tradeDay(s), grudge = grudgeDay(s, since), ended = pactsDay(s), drift = driftDay(s, aimOf), moves = mayorsMove(s, send), rule = crownRule(s, R, ctx);
  return { trade, grudge, ended, drift, moves, rule };
}
// Ligne de suivi (soak, outil) : combien de bourgs brouillés, en froid, amis ; pactes, portes fermées, émissaires en route.
export function amityLine(s) {
  const D = s.w && s.w.dpl; if (!D) return ''; const c = [0, 0, 0, 0, 0], ids = townIds();
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) c[rankOf(D.r[pairOf(ids[i], ids[j])] | 0) + 2]++;
  return `brouilles ${c[0]} froids ${c[1]} bons termes ${c[3]} amitiés ${c[4]} pactes ${D.p.length} portes fermées ${D.x.length} émissaires ${D.m.length}${D.c ? ' charte ' + placeName(D.c[0]) : ''}`;
}
