// www/src/survey.js — Partir voir ce qu'il y a dans les blancs de la carte (pur, 0 DOM/Three/aléa). Un curieux qui n'a pas froid aux yeux y va le
// matin, le cartographe relève lui-même les abords de son bourg, le chasseur découvre en chassant : le premier nomme le lieu, puis porte la
// nouvelle à l'atelier, qui la paie (mapper.report). Il en parle aussi à qui il croise. Les autres vont acheter la carte qu'il leur faut,
// le marchand s'en garnit en gros, et qui a la Carte des terres sauvages s'en sert : il va cueillir là où elle montre une clairière, un étang.
// Buts et gestes du cerveau commun (mind_goals.chooseGoal.more, mind_verbs.runStep.more) : la marche, la fatigue, les loups sont vrais.
import { getNpc, hash2D } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { FEAT } from './biome_feat.js';
import { useEnv } from './interact_env.js';
import { transientOf } from './climate.js';
import { chooseGoal } from './mind_goals.js';
import { runStep } from './mind_verbs.js';
import { walkMin } from './mind_go.js';
import { homeGoal, mapWay, roadReach, seatOf, strayOf } from './map_way.js';
import { rollOf } from './mind_will.js';
import { npcRole } from './npc_look.js';
import { tradeOf } from './livelihood.js';
import { cross } from './npc_cross.js';
import { docOf } from './wr_store.js';
import { spotById, spotName, spotNear } from './wild_spots.js';
import { atlasOf, atelierIn, atelierNear, atelierOf, blanksOf, discover, drawnOn, findOf, foundIx, spotSaid } from './atlas.js';
import { report } from './mapper.js';
import { bestMap, handMap, mapsOf, mapWant, sortOf, MAPT } from './map_trade.js';

const N = {}, FL = MATH_CAPS.FLAGS, FREE = /^(work|wander|social|eat)$/, DUTY = /^(guard|soldier|mayor|king|consort|prince|dowager|scout|priest|smith|merchant|beggar)$/;
// far : cases jusqu'au blanc ; own : pour le cartographe ; every : jours entre deux sorties ; out : curieux dehors à la fois ; from, to : heures de départ ;
// home : heure où l'on doit avoir porté la nouvelle ; look : minutes à relever le lieu ; tries : journées où il est parti la porter pour rien ;
// den : courage qu'il faut pour aller relever une tanière ; away : cases de sa table au-delà desquelles le cartographe est « dehors »
export const SURVEY = Object.freeze({ far: 90, own: 60, every: 6, out: 5, from: 6.5, to: 14, home: 19.5, look: 6, talk: 4, eye: 3, tries: 4, den: 0.7, away: 24 });
export const MAP_NAME = Object.freeze(['la Grande carte du pays', 'la Carte des routes', 'la Carte des terres sauvages']);
const lc = (t) => t.replace(/^L([ea])s? /, (a) => a.toLowerCase()), hh = (s, a, b) => hash2D(a * 977 + b, s.day * 1440 + (s.minute | 0), s.seed | 0) >>> 0;
const outOf = (s) => { const T = transientOf(s); return T.sv || (T.sv = new Map()); }; // i -> lieu visé : deux curieux ne partent pas pour le même étang
const mapFr = (s, key) => { const r = docOf(s, key); return r && r.x ? MAP_NAME[r.x[2]] : 'une carte'; };
const nm = (f) => lc(f.name);

// --- les buts ---
function surveyGoal(s, i, act, W) { // partir vers un blanc
  const h = s.minute / 60, e = s.ext[i], mine = e && e.mp; if (h < SURVEY.from || h > SURVEY.to || !FREE.test(act) || !e || e.town === undefined || s.weather === 3) return null;
  if (!mine && (W.curious < 0.55 || W.brave < 0.45)) return null;
  const M = chooseGoal.mem(s, i); if (M.sv > s.day - (mine ? SURVEY.every - 1 : SURVEY.every) || (!mine && (hash2D(i, s.day, 0x5e7) >>> 0) % 3)) return null;
  const S = outOf(s); for (const j of S.keys()) if (!(s.mind && s.mind[j] && s.mind[j].k === 'survey')) S.delete(j); if (S.size >= SURVEY.out) return null;
  const n = getNpc(s, i, N); if (n.hp < n.maxHp * 0.7 || n.hunger > 120 || (!mine && DUTY.test(npcRole(n, e)))) return null;
  const c = mine ? atelierOf(s, i) : atelierNear(s, n.gridX, n.gridY); if (!c) return null;
  const busy = new Set([...S.values(), ...((s.w && s.w.av) || []).flatMap((A) => (A.st ? A.tg : []))]), had = new Set((e.fd || []).map((x) => (atlasOf(s).d[x] || [])[0]));
  const B = blanksOf(s, c, n.gridX, n.gridY, mine ? SURVEY.own : SURVEY.far).filter((q) => !busy.has(q.id) && !had.has(q.id) && (q.k !== FEAT.DEN || W.brave >= SURVEY.den)).slice(0, 3); // la tanière : aux chasseurs, aux éclaireurs, aux téméraires
  const p = B[(hash2D(i, s.day, 0x5e8) >>> 0) % (B.length || 1)]; if (!p) { M.sv = s.day; return null; } // un des trois plus proches : le premier peut être hors d'atteinte (un lac, une falaise)
  S.set(i, p.id); const d = walkMin(Math.hypot(p.x - n.gridX, p.y - n.gridY));
  return { k: 'survey', sc: mine ? 66 : 46 + 22 * W.curious + 8 * W.brave - 14 * W.sloth, S: [{ k: 'mapway', x: p.x, y: p.y, r: p.r + 1 }, { k: 'mapsee', id: p.id }], o: { mem: 'sv', min: d * 2 } };
}
function newsGoal(s, i, act) { // porter ses trouvailles à l'atelier
  const e = s.ext[i], L = e && e.fd; if (!L || !L.length || !FREE.test(act) || e.av) return null;
  const n = getNpc(s, i, N), c = e.mp ? atelierOf(s, i) : atelierNear(s, n.gridX, n.gridY); if (!c || c.i < 0) return null;
  if (e.mp) return { k: 'maprep', sc: 74, S: [{ k: 'mapdraw' }] }; // le cartographe : il rentre et met au propre
  if (!L.some((x) => !c.b.includes(x))) { delete e.fd; return null; } // l'atelier sait déjà tout cela
  const M = chooseGoal.mem(s, i); if (M.nw === s.day) return null; if (M.nw !== M.nc) { M.nc = M.nw; M.nk = (M.nk | 0) + 1; } if ((M.nk | 0) >= SURVEY.tries) { M.nk = 0; delete e.fd; return null; } // un lac, une falaise entre eux : il finit par se lasser
  const m = getNpc(s, c.i, {}), out = strayOf(s.ext[c.i], m); if (out > SURVEY.away && out < 1e9) return null; // le cartographe est dehors : on ne lui court pas après
  const d = walkMin(Math.hypot(m.gridX - n.gridX, m.gridY - n.gridY)); if (s.minute + d > SURVEY.home * 60) return null; // {} : getNpc réécrirait n
  return { k: 'maprep', sc: 72, S: [{ k: 'maprep', to: c.i }], o: { min: d, mem: 'nw' } };
}
const claims = (s, j, key) => { let k = 0; for (const o of s.mindSet || []) { const m = s.mind[o], st = m && m.S[0]; if (st && st.k === 'mapbuy' && st.to === j && st.key === key) k++; } return k; }; // déjà en chemin pour cette copie
function buyGoal(s, i, act) { // la carte qu'il lui faut, au bourg
  const h = s.minute / 60, e = s.ext[i]; if (h < MAPT.open || h > MAPT.close - 2 || !FREE.test(act) || !e || e.town === undefined || e.mp || e.av) return null;
  const M = chooseGoal.mem(s, i); if (M.mb > s.day - 2) return null; const purse = getNpc(s, i, N).copper | 0; if (purse < 12) return null;
  const shop = npcRole(getNpc(s, i, N), e) === 'merchant'; if (shop && h >= 8.5 && h < 17) return null; // aux heures de vente, il tient son étal
  const b = bestMap(s, i, e.town, shop ? MAPT.gross : 1, (j, k) => shop && !s.ext[j].mp ? false : (s.ext[j].inv[k] | 0) > claims(s, j, k) + (shop ? MAPT.last : 0)); if (!b) { M.mb = s.day; return null; }
  return { k: shop ? 'mapstock' : 'mapbuy', sc: 24 + b.w * 0.6 + (purse > 60 ? 6 : 0), S: [{ k: 'mapbuy', to: b.j, key: b.key, f: shop ? MAPT.gross : 1 }], o: { mem: 'mb' } };
}
const PICK = { [FEAT.POND]: ['reed', 'herb'], [FEAT.GLADE]: ['herb', 'berries'], [FEAT.GROVE]: ['mushroom', 'herb'], [FEAT.BURN]: ['berries', 'herb'] }; // ni chaos ni tanière : loups et ours y gîtent
const pickAt = (s, p) => { const G = useEnv.gives ? useEnv.gives(s, p.x, p.y) : null; return (PICK[p.k] || []).find((g) => !G || G.includes(g)) || ''; }; // ce que ce pays donne vraiment
function useGoal(s, i, act, W, C) { // la carte sert : cueillir là où elle montre un bon coin
  if (act !== 'work' && act !== 'wander') return null; const h = s.minute / 60; if (h < SURVEY.from || h > 13 || s.season === 3) return null;
  const M = chooseGoal.mem(s, i); if (M.mg > s.day - 4) return null; const key = mapsOf(s, i).find((k) => { const r = docOf(s, k); return r && sortOf(r) === 2; }); if (!key || !C.tools.gather || s.ext[i].mp || s.ext[i].av || DUTY.test(W.role)) return null;
  const n = getNpc(s, i, N), L = drawnOn(s, docOf(s, key)).filter((f) => PICK[f.p.k] && Math.hypot(f.p.x - n.gridX, f.p.y - n.gridY) < SURVEY.far && pickAt(s, f.p)); if (!L.length) { M.mg = s.day; return null; }
  const f = L[(hash2D(i, s.day, 0x9a9) >>> 0) % L.length], g = pickAt(s, f.p);
  return { k: 'mapgo', sc: 52 + 10 * W.greed, S: [{ k: 'mapway', x: f.p.x, y: f.p.y, r: f.p.r + 1 }, { k: 'env', o: 'gather', key: g, x: f.x }, { k: 'env', o: 'gather', key: g }], o: { mem: 'mg', min: walkMin(Math.hypot(f.p.x - n.gridX, f.p.y - n.gridY)) * 2 } };
}

// --- les gestes ---
const read = (s, i, m, now, near, x, y) => { m.c = [x, y]; if (near && runStep.beat(m, now)) runStep.gesture(s, i, 'doc', 'read_map', '', x, y); };
function see(s, i, m, st, now, n, e, near) { // sur place : il regarde, compte ses pas, dessine
  const p = spotById(s, st.id); if (!p) return -1; read(s, i, m, now, near, p.x, p.y); if (runStep.busy(m, now, SURVEY.look)) return 0;
  outOf(s).delete(i); return discover(s, i, st.id) ? 1 : -1;
}
const paidFr = (r) => (r.paid ? `Voilà ${r.paid} cuivre${r.paid > 1 ? 's' : ''}.` : 'La caisse est vide, mais ce sera au livre, et sur la carte.');
function tell(s, i, m, st, now, n, e, near) { // chez le cartographe : raconter, montrer du doigt, être payé
  const j = st.to, c = atelierOf(s, j), R = runStep; if (!c) return -1; // atelierOf : nul si son homme est mort en chemin
  e.mh = 1; const [x, y] = R.spot(s, j), g = roadReach(s, i, m, x, y); if (g <= 0) return g; // mh : et puis il rentrera (map_way.js)
  read(s, i, m, now, near, x, y); if (R.busy(m, now, SURVEY.talk)) return 0;
  const M = chooseGoal.mem(s, i); M.nk = 0; M.nc = M.nw; const r = report(s, i, c); if (!r) return 1; const f = findOf(s, r.best);
  if (f) cross.say(s, i, j, { k: 'spot', line: r.n > 1 ? `J'ai ${r.n} lieux pour ta carte. Écoute : ${spotSaid(f.p)}.` : `Pour ta carte : ${spotSaid(f.p)}. ${f.who === i && !f.p.name ? `${spotName.call(nm(f))}.` : `On dit ${nm(f)}.`}`, reply: `${nm(f)[0].toUpperCase() + nm(f).slice(1)}… C'est noté. ${paidFr(r)}` }, hh(s, i, j));
  return 1;
}
function draw(s, i, m, st, now, n, e, near) { // le cartographe à sa table : ses propres relevés vont au livre
  const c = atelierOf(s, i), at = seatOf(e); if (!c || !at) return -1;
  const g = roadReach(s, i, m, at[0], at[1]); if (g <= 0) return g;
  m.c = [at[0], at[1]]; if (near && runStep.beat(m, now)) runStep.gesture(s, i, 'doc', 'write', '', at[0], at[1]); if (runStep.busy(m, now, 20)) return 0;
  for (const x of e.fd || []) if (!c.b.includes(x)) c.b.push(x); delete e.fd; return 1;
}
const THANKS = ['Prends-en soin : elle craint l\'eau.', 'Les blancs, c\'est là où personne n\'est allé.', 'Si tu vois une erreur, reviens me le dire.', 'Celle-là, tu peux t\'y fier.'];
function buy(s, i, m, st, now, n, e, near) { // devant l'étal, la carte change de main
  const j = st.to, R = runStep; if (!((s.ext[j].inv[st.key] | 0) > 0) || !(getNpc(s, j, N).bitFlags & FL.ALIVE)) return -1;
  const [x, y] = R.spot(s, j), g = R.reach(s, i, m, x, y, 1); if (g <= 0) return g;
  m.c = [x, y]; if (R.busy(m, now, 3)) return 0;
  const shop = st.f < 1, h = hh(s, i, j), c = mapWant(s, i, st.key) >= MAPT.min ? handMap(s, j, i, st.key, st.f) : 0; if (!c) return -1;
  cross.say(s, i, j, { k: 'map', line: shop ? `Mets-moi ${mapFr(s, st.key)}, ${tradeOf(s, i) === 'innkeeper' ? 'mes voyageurs me la demandent' : 'je la revendrai à mon étal'}.` : `Il me faudrait ${mapFr(s, st.key)}.`, reply: `${c} cuivre${c > 1 ? 's' : ''}. ${THANKS[h % THANKS.length]}` }, h); return 1;
}

// Ce qu'il raconte en chemin de sa dernière trouvaille (pas deux fois de suite à la même personne, pas ce que tout le monde sait).
function spread(s, a, b) {
  const L = (s.ext[a] || {}).fd; if (!L || !L.length) return null;
  const f = findOf(s, L[L.length - 1]), M = chooseGoal.mem(s, a); if (!f || f.who !== a || f.day < s.day - 3 || M.sp === s.day * 4096 + b) return null; M.sp = s.day * 4096 + b;
  return { k: 'spot', line: `J'ai trouvé ${spotSaid(f.p)}. ${f.p.name ? `C'est ${nm(f)}` : spotName.call(nm(f))}.`, reply: (s.ext[b] || {}).mp ? 'Passe à l\'atelier : une nouvelle pareille, je la paie.' : (hash2D(a, b, s.day) >>> 0) & 1 ? (s.ext[a].mp ? 'Ce sera sur ta prochaine carte ?' : 'Va le dire au cartographe, il paie ce genre de nouvelle.') : 'Tu as marché jusque-là ? Il faut être fou.' };
}
// Le chasseur voit du pays en suivant le gibier (chaque heure).
export function huntersSee(s) {
  let k = 0; for (const i of rollOf(s).role.hunter || []) {
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.HOSTILE || (s.ext[i] || {}).follow) continue;
    const p = spotNear(s, n.gridX, n.gridY, SURVEY.eye, (q) => foundIx(s, q.id) < 0); if (p && discover(s, i, p.id)) k++;
  }
  return k;
}

// Ce qu'il répond à « Que fais-tu ? ».
function line(s, i, m) {
  const st = m.S[m.si] || m.S[0], c = atelierOf(s, i);
  if (m.k === 'survey') { const p = spotById(s, m.S[1].id); return p ? `Je vais voir ce qu'il y a là-bas : ${c ? 'ma carte' : 'la carte'} n'en dit rien. Peut-être ${spotName.un(p)}, à ce qu'on raconte.` : ''; }
  if (m.k === 'maprep') return c ? 'Je rentre mettre mes relevés au propre.' : 'Je porte une nouvelle au cartographe : j\'ai vu un lieu que personne n\'a dessiné.';
  if (m.k === 'maphome') return c ? 'Je rentre à l\'atelier.' : 'Je rentre chez moi. J\'ai assez vu de pays pour aujourd\'hui.';
  if (m.k === 'mapbuy' || m.k === 'mapstock') return `Je vais acheter ${mapFr(s, st.key)}${m.k === 'mapstock' ? ' pour mon étal' : ''}.`;
  if (m.k === 'mapgo') { const f = findOf(s, (m.S[1] || {}).x); return f ? `Ma carte montre un bon coin : ${nm(f)}. Je vais y cueillir.` : ''; }
  return line.prev ? line.prev(s, i, m) : '';
}
// À poser à chaque monde (cartographers.installCarto), après installMind. Sans effet si c'est déjà en place.
export function installSurvey(mindLine) {
  for (const f of [surveyGoal, newsGoal, buyGoal, useGoal, homeGoal]) if (!chooseGoal.more.includes(f)) chooseGoal.more.push(f);
  Object.assign(runStep.more, { mapsee: see, maprep: tell, mapdraw: draw, mapbuy: buy, mapway: mapWay });
  if (!cross.more.includes(spread)) cross.more.push(spread);
  let f = mindLine.more, k = 0; while (f && f !== line && k++ < 32) f = f.prev; // déjà dans la chaîne ? (installLife la refait à chaque monde)
  if (f !== line) { line.prev = mindLine.more; mindLine.more = line; }
}
installSurvey.goals = { surveyGoal, newsGoal, buyGoal, useGoal, homeGoal };
