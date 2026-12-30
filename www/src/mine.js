// www/src/mine.js — La mine vivante (pur, 0 DOM/Three ; aléa = graine). Chaque carreau (settle_coron.MINES) a son filon, qui
// s'appauvrit à mesure qu'on l'abat (un nouveau front s'ouvre en trois jours), son boisage, que chaque coup de pic ébranle et que
// les boiseurs refont avec du vrai bois, et son équipe (mine_jobs.crewsOf) : les piqueurs abattent, les herscheurs et les galibots
// roulent les berlines, les trieuses gagnent un quart, le porion tient l'équipe et divise le risque. Boisage trop faible : la
// galerie s'éboule, un piqueur est blessé, deux jours de déblai. Mine d'un bourg : le minerai entre au stock du bourg, le bois et
// les outils en sortent. Mine isolée : le minerai s'entasse au carreau (les charrettes l'achètent, mine_trade.js), sa caisse paie
// les gages et le garde-manger du coron, où chacun paie son repas un cuivre. Sans charrette depuis deux jours et le garde-manger au
// plus bas, le mulet du coron descend au bourg le plus proche : il y vend du minerai et remonte des vivres, du bois, des outils
// (achetés au stock du bourg : rien n'apparaît). État sauvegardé : s.w.mn = { clé: [tas, filon, boisage, bois, caisse, vivres,
// outils, fermée jusqu'au jour, jours sans charrette] }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { worldOf } from './climate.js';
import { townOf, goodPrice, townPay, townWage } from './economy.js';
import { MINES } from './settle_coron.js';
import { SITES } from './settle_sites.js';
import { MJ, crewsOf, mineOf, mjName } from './mine_jobs.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const MINE = Object.freeze({ cut: 6, haul: 10, sort: 0.15, wear: 0.06, prop: 3, weak: 35, mend: 14, cap: 160, food: 4, mule: 2, meal: 1 / 3, wage: 3 });
export const MN = Object.freeze({ heap: 0, vein: 1, shore: 2, timber: 3, purse: 4, food: 5, tools: 6, shut: 7, lone: 8 });
const G = { grain: 0, bread: 1, wood: 5, plank: 6, ore: 7, tool: 9, coal: 12 }, FOOD = [1, 2, 3, 0]; // pain, viande, poisson, grain
const r1 = (v) => Math.round(v * 10) / 10, hv = (a, b, s) => (hash2D(a, b, s) >>> 0) / 4294967296;
export const goodOf = (m) => (m.ore === 'coal' ? G.coal : G.ore); // ce que la mine remonte (economy.GOODS)

// État de la mine m (créé au premier besoin : filon riche, boisage neuf, quatre jours de vivres, une caisse de départ).
export function mineState(s, m) {
  const W = worldOf(s), R = W.mn || (W.mn = {}); if (R[m.key]) return R[m.key];
  const h = hv(m.x, m.y, s.seed ^ 0x3172);
  return (R[m.key] = [m.town >= 0 ? 0 : 24, Math.round(80 + h * 20), 80, 16, 150, 60, 4, 0, 0]);
}
const tutor = (s, m) => (m.tutor >= 0 ? townOf(s, m.tutor) : null);
function take(s, m, S, k, u) { // prend u unités du bien k : au stock du bourg (mine d'un bourg), sinon au carreau
  if (m.town >= 0) { const t = townOf(s, m.town); if (!t || t.g[k] < u) return false; t.g[k] = r1(t.g[k] - u); return true; }
  const i = k === G.tool ? MN.tools : MN.timber; if (S[i] < u) return false; S[i] = r1(S[i] - u); return true;
}

// Un jour de mine pour tous les carreaux (world_tick, après l'économie des bourgs). Retourne { clé: remonté ce jour }.
export function stepMinesDay(s) {
  const C = crewsOf(s), out = {}, day = s.day, winter = s.season === 1;
  for (const m of MINES) {
    const S = mineState(s, m), c = C[m.key] || { hewer: 0, timberman: 0, putter: 0, sorter: 0, foreman: 0, galibot: 0, eat: 0, hands: [] };
    for (let k = 0; k < c.timberman * 2 && S[MN.shore] < 96; k++) if (take(s, m, S, G.plank, 0.5) || take(s, m, S, G.wood, 1)) S[MN.shore] = Math.min(100, S[MN.shore] + MINE.mend / 2); // on étaie : planches, sinon rondins
    out[m.key] = 0;
    if (S[MN.shut] > day) { s.events.push({ t: 'mine_shut', mine: m.key, x: m.x, y: m.y, tick: s.tick }); continue; } // la galerie est fermée : on déblaie, on étaie, on n'abat rien
    const tools = m.town >= 0 ? (townOf(s, m.town) || { g: [] }).g[G.tool] >= 1 : S[MN.tools] >= 1;
    const cut = c.hewer * MINE.cut * (tools ? 1 : 0.6) * (0.4 + 0.6 * S[MN.vein] / 100) * (S[MN.shore] < MINE.weak ? 0.6 : 1) * (c.foreman ? 1.1 : 1);
    const haul = c.putter * MINE.haul + c.galibot * 3 + c.hewer * 2; // ce qu'on peut rouler jusqu'au jour
    let got = (stepMinesDay.halt && stepMinesDay.halt(s, m.site) ? 0 : 1) * Math.min(cut, haul) * (1 + MINE.sort * Math.min(2, c.sorter));
    got = Math.min(got, m.town < 0 ? MINE.cap - S[MN.heap] : MINE.cap * 1.5 - ((townOf(s, m.town) || { g: [] }).g[goodOf(m)] || 0)); // le carreau (ou le bourg) déborde : on n'abat plus
    got = r1(Math.max(0, got)); out[m.key] = got;
    if (m.town >= 0) { const t = townOf(s, m.town); if (t) t.g[goodOf(m)] = r1(t.g[goodOf(m)] + got); } else S[MN.heap] = r1(S[MN.heap] + got);
    S[MN.vein] = r1(Math.max(0, S[MN.vein] - got * MINE.wear)); S[MN.shore] = Math.max(0, S[MN.shore] - c.hewer * MINE.prop);
    if (m.town >= 0) { const t = townOf(s, m.town); if (t) t.g[G.tool] = r1(Math.max(0, t.g[G.tool] - c.hewer * 0.02)); } else S[MN.tools] = r1(Math.max(0, S[MN.tools] - c.hewer * 0.04)); // les pics s'usent
    const risk = S[MN.shore] < MINE.weak && c.hands.length ? ((MINE.weak - S[MN.shore]) / 60) * (c.foreman ? 0.5 : 1) : 0;
    if (risk && hv(day, m.x * 31 + m.y, s.seed ^ 0xca7e) < risk) caveIn(s, m, S, c);
    else if (S[MN.vein] < 15) { S[MN.shut] = day + 3; S[MN.vein] = Math.round(60 + hv(day, m.y, s.seed) * 40); s.events.push({ t: 'mine_vein', mine: m.key, x: m.x, y: m.y, tick: s.tick }); } // le filon est épuisé : on perce un nouveau front
    if (m.town < 0) { coron(s, m, S, c, winter); S[MN.lone] = Math.min(99, S[MN.lone] + 1); }
  }
  return out;
}

function caveIn(s, m, S, c) { // éboulement : un piqueur pris sous la roche, deux jours de déblai, le boisage à refaire
  const i = c.hands[(hash2D(s.day, m.x, s.seed) >>> 0) % c.hands.length], n = getNpc(s, i, N);
  setNpc(s, i, { hp: Math.max(1, Math.round(n.maxHp * 0.35)) });
  S[MN.shut] = s.day + 2; S[MN.shore] = 45;
  s.events.push({ t: 'cave_in', mine: m.key, idx: i, x: m.x, y: m.y, tick: s.tick });
}

function coron(s, m, S, c, winter) { // les jardinets ; le mulet quand le garde-manger se vide et qu'aucune charrette ne monte, ou que le carreau déborde
  S[MN.food] = r1(S[MN.food] + (winter ? 0 : ((SITES[m.coron - 100] || { lots: [] }).lots.length) * 0.6)); // poireaux, choux, œufs des jardinets
  const T = m.tutor, t = tutor(s, m); if (!t || (S[MN.lone] < MINE.mule && S[MN.heap] < MINE.cap * 0.75) || (S[MN.food] >= c.eat * 2 && S[MN.heap] < 100 && S[MN.timber] >= 6 && S[MN.tools] >= 1)) return;
  let sold = 0, bought = 0;
  const ore = stepMinesDay.halt && stepMinesDay.halt(s, m.site) ? 0 : Math.min(S[MN.heap], S[MN.heap] >= 100 ? 32 : 20), op = goodPrice(s, T, goodOf(m)) * 0.8, paid = townWage(s, T, Math.floor(ore * op)); // le mulet descend le minerai…
  if (paid > 0) { const u = r1(paid / Math.max(0.1, op)); S[MN.heap] = r1(S[MN.heap] - u); t.g[goodOf(m)] = r1(t.g[goodOf(m)] + u); S[MN.purse] = r1(S[MN.purse] + paid); sold = u; if (stepMinesDay.flow) stepMinesDay.flow(s, m.site, T, goodOf(m), u); }
  for (const [k, i, want] of [[G.bread, MN.food, c.eat * 3], [G.grain, MN.food, c.eat * 3], [G.wood, MN.timber, 16], [G.tool, MN.tools, 3]]) { // … et remonte de quoi vivre et travailler
    const p = goodPrice(s, T, k), u = Math.floor(Math.min(want - S[i], t.g[k] - 2, S[MN.purse] / Math.max(0.1, p), 24)); if (u <= 0) continue;
    t.g[k] = r1(t.g[k] - u); S[i] = r1(S[i] + u); S[MN.purse] = r1(S[MN.purse] - u * p); townPay(s, T, u * p); bought += u; if (stepMinesDay.flow) stepMinesDay.flow(s, T, m.site, k, u);
  }
  S[MN.lone] = 0; s.events.push({ t: 'mine_mule', mine: m.key, town: T, sold, bought, x: m.x, y: m.y, tick: s.tick });
}

// Repas au coron d'une mine isolée (needs.js) : y a-t-il de quoi ? eat : on le prend, payé un cuivre à la caisse de la mine.
export function mineMeal(s, key) { const m = mineOf(key); return !m || m.town >= 0 || mineState(s, m)[MN.food] >= MINE.meal; }
mineMeal.eat = (s, key) => { const m = mineOf(key); if (!m || m.town >= 0) return; const S = mineState(s, m); S[MN.food] = r1(Math.max(0, S[MN.food] - MINE.meal)); S[MN.purse] = r1(S[MN.purse] + 1); };
// Gage du soir d'un homme de la mine isolée (needs.js), sur la caisse de la mine : ce qu'elle a. Rien pour qui tient la maison.
export function minePay(s, i, n, e, winter) {
  const m = mineOf(e.mine); if (!m) return 0;
  const S = mineState(s, m), due = e.mj ? MJ[e.mj][winter ? 2 : 1] * (S[MN.shut] > s.day ? 0.5 : 1) : e.spouse !== undefined ? 0 : MINE.wage, p = Math.min(Math.round(due), Math.floor(S[MN.purse]));
  S[MN.purse] = r1(S[MN.purse] - p); if (p < due) e.owed = Math.min(99, (e.owed | 0) + Math.round(due) - p); else if (e.owed) delete e.owed;
  return p;
}
// Le métier de la mine du bourg tn tourne-t-il ? (livelihood.tradeRuns) 1 : oui ; galerie fermée : un quart du gage.
export function mineRuns(s, tn) { const m = MINES.find((q) => q.town === tn); return !m || !(mineState(s, m)[MN.shut] > s.day) ? 1 : 0.25; }

// Ce qu'un homme ou une femme de la mine dit de son métier (livelihood.tradeLine) : son poste, et ce qui ne va pas au carreau.
export function mineLine(s, i) {
  const e = s.ext[i], m = e && mineOf(e.mine); if (!m) return mineLine.more ? mineLine.more(s, i) : ''; // mine ouverte en jeu (mine_found.js)
  const S = mineState(s, m), job = mjName(e), at = m.name.replace(/^Mine /, 'la mine ').replace(/^Houillère /, 'la houillère ');
  const what = { piqueur: 'J\'abats le minerai au front de taille', piqueuse: 'J\'abats le minerai au front de taille', boiseur: 'J\'étaie la galerie', boiseuse: 'J\'étaie la galerie', herscheur: 'Je pousse les berlines jusqu\'au jour', herscheuse: 'Je pousse les berlines jusqu\'au jour',
    trieur: 'Je trie le minerai au carreau', trieuse: 'Je trie le minerai au carreau', porion: 'Je mène l\'équipe et j\'écoute la roche', galibot: 'Je porte la lampe et les outils', galibote: 'Je porte la lampe et les outils' }[job] || 'Je vis de la mine';
  const why = S[MN.shut] > s.day ? 'La galerie est fermée : on déblaie, on étaie.' : S[MN.shore] < MINE.weak ? 'Le boisage craque : il faudrait du bois, et vite.' : m.town < 0 && S[MN.food] < 6 ? 'Le garde-manger du coron est presque vide.'
    : m.town < 0 && S[MN.heap] > MINE.cap * 0.8 ? 'Le carreau déborde : plus une charrette ne monte chercher le minerai.' : m.town < 0 && S[MN.purse] < 10 ? 'La caisse est vide : la paie attendra.' : S[MN.vein] < 30 ? 'Le filon s\'appauvrit.' : 'Le filon tient bon.';
  return `${what}, à ${at}. ${why}`;
}
