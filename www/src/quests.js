// www/src/quests.js — Moteur de quêtes (pur, headless) : offre du PNJ (un besoin né de l'état du monde d'abord, world_quests.js ;
// sinon l'étape suivante de sa chaîne de métier, quand sa cause existe : pas de chasse au loup sans loups), acceptation,
// avancement (objets du sac, bêtes et brigands abattus à proximité, lieux atteints), remise payée par un vrai payeur (trésor du
// roi, caisse du bourg, bourse du commanditaire, jamais plus que ce qu'elle contient), abandon, échec si le commanditaire meurt,
// extinction douce quand la cause disparaît sans le héros, quête suivie -> objectif de la boussole. Une quête = { giver, idx,
// role, key, n, reward, day, done, kind, ch, have, who, at, x, y, r, place, it, tr, w, pay, town, say, ti } ; les anciennes
// sauvegardes (sans kind) restent des « fetch ».
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js'; import { realX } from './fold.js'; import { surfX, depthOf } from './under.js';
import { npcRole } from './npc_look.js';
import { beastKind } from './herd.js';
import { setWaypoint } from './map_data.js';
import { CHAINS, placeOf, townNear, endText, questInfo, rewardText, targetName } from './quest_data.js';
import { payOut, handOver, takeIn } from './outfit.js';
import { needOffer, needLive, questPay } from './world_quests.js';
import { spectreBounty, spectreGone } from './ghost_hunt.js';
import { LEGENDS, lgdDe } from './lgd_data.js'; import { stalkState, stalkAim } from './lgd_trail.js'; import { legendGroup } from './lgd_life.js';
import { placeTo } from './causes.js'; import { whyOf } from './need_why.js'; import { useNeed, PERSONAL } from './need_use.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, FAR = 30, NEAR = 16, TRAIL = 120, PREY = 140;
export const MAX_QUESTS = 4;
const list = (s) => s.quests || (s.quests = []);
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const bag = (s) => { const e = ext(s, s.playerIdx); return e.inv || (e.inv = {}); };
const match = (k, key) => k === key || (key.endsWith('_') && k.startsWith(key));
const count = (inv, key) => Object.keys(inv).reduce((a, k) => a + (match(k, key) ? inv[k] | 0 : 0), 0);
const kindOf = (q) => q.kind || 'fetch';
const flags = (s, i) => s.dv.getUint32(i * 64 + 32, true), posX = (s, i) => s.dv.getInt16(i * 64 + 4, true), posY = (s, i) => s.dv.getInt16(i * 64 + 6, true);
const news = (s, text) => { const q = s.qnews || (s.qnews = []); if (q.length < 6) q.push(text); };
const prey = (s, i, f) => (f & FL.BEAST ? ((s.ext[i] || {}).lgd ? '' : beastKind(getNpc(s, i, N), s.ext[i])) : f & FL.HOSTILE ? 'bandit' : '');

export const questLog = (s) => list(s).filter((q) => !q.done);
export const questOf = (s, giver) => list(s).find((q) => q.giver === giver && !q.done);
export const questHave = (s, q) => Math.min(q.n, kindOf(q) === 'fetch' ? count(bag(s), q.key) : q.have | 0);
export const questReady = (s, q) => questHave(s, q) >= q.n;
export const questCard = (s, q) => questInfo(q, questHave(s, q));

function preyNear(s, key, g) { // la proie existe-t-elle vraiment, vivante, à portée du commanditaire ?
  for (let i = 0; i < s.npcCount; i++) { if (Math.abs(posX(s, i) - g.gridX) > PREY || Math.abs(posY(s, i) - g.gridY) > PREY) continue; const f = flags(s, i); if (f & FL.ALIVE && i !== s.playerIdx && prey(s, i, f) === key) return true; } // la portée d'abord : lire l'espèce de 700 êtres pour chaque demandeur coûtait 20 ms
  return false;
}

// Prochaine demande du PNJ i (sans l'engager) : un besoin réel du monde, sinon (garde) la tête d'un spectre meurtrier (ghost_hunt.js),
// sinon l'étape suivante de sa chaîne quand sa cause existe. Plus de travail tiré au hasard : sans cause, pas de demande (null).
export function questOffer(s, i) {
  const n = getNpc(s, i, {}), e = s.ext[i] || {}, role = npcRole(n, e); // objet propre : preyNear relit d'autres êtres dans N
  if (!(n.bitFlags & FL.ALIVE) || e.follow || e.qNo >= s.day || questOf(s, n.entityId) || (questOffer.taken && questOffer.taken(s, n.entityId))) return null; // déjà prise par un habitant (mind.js)
  const need = needOffer(s, i); if (need) return need;
  const chain = CHAINS[role], done = e.qs | 0;
  let d = role === 'guard' && !(done > 0 && chain && done < chain.steps.length) && !questLog(s).some((x) => x.kind === 'spectre') ? spectreBounty(s, n.gridX, n.gridY) : null, ch = 0; // un spectre meurtrier tue près du bourg : sa tête est à prix (sans couper une chaîne en cours)
  if (!d && chain && done < chain.steps.length) { d = chain.steps[done]; ch = done + 1; }
  if (!d) return null;
  if (d.k === 'hunt' && !preyNear(s, d.key, n)) return null; // la chaîne attend que la menace existe
  const why = whyOf(s, i, d); if (!why) return null; // ni froid, ni malade, ni manque : l'étape attend sa cause (need_why.js)
  const q = { giver: n.entityId, idx: i, role, key: d.key, n: d.n, reward: d.rw, done: false, day: s.day, kind: d.k, ch, have: 0 };
  if (d.it) q.it = { ...d.it };
  if (d.use) q.use = d.use; if (why.tg !== undefined) q.tg = why.tg; if (why.say) q.say = why.say; if (why.gd) q.gd = why.gd; // ce qu'il en fera, pour qui
  if (d.k === 'spectre') Object.assign(q, { x: d.x, y: d.y, r: d.r, place: d.place, foe: d.foe, vic: d.vic });
  if (why.gd) Object.assign(q, { key: why.pk, x: why.x, y: why.y, r: why.r, place: why.place, reward: d.rw + Math.floor(why.dist / 6) }); // le bourg qui en manque
  else if (d.k === 'visit' || d.k === 'deliver') { // premier lieu assez loin du commanditaire ; la prime suit la distance
    let pl = null, dist = 0;
    for (const k of d.key) { const c = placeOf(k), dd = c ? Math.hypot(c.x - n.gridX, c.y - n.gridY) : 0; if (dd > FAR) { pl = c; dist = dd; q.key = k; break; } }
    if (!pl) return null;
    Object.assign(q, { x: pl.x, y: pl.y, r: pl.r, place: pl.name, reward: d.rw + Math.floor(dist / 6) });
  }
  return q;
}

export function acceptQuest(s, i, who = '') { // -> quête engagée, { full: true } si le carnet est plein, null si rien à proposer
  const q = questOffer(s, i); if (!q) return null;
  if (questLog(s).length >= MAX_QUESTS) return { full: true };
  const n = getNpc(s, i, N);
  q.who = who; q.at = townNear(n.gridX, n.gridY);
  list(s).push(q);
  if (!questLog(s).some((x) => x.tr)) trackQuest(s, q);
  return q;
}

function finish(s, q, i) { // paie (le vrai payeur : jamais plus que ce qu'il a), effet sur le monde, objets, estime, affection, étape validée
  const last = q.ch && CHAINS[q.role] && q.ch >= CHAINS[q.role].steps.length, want = q.reward | 0, p = getNpc(s, s.playerIdx, P);
  if (q.w) { q.reward = questPay(s, q, i); setNpc(s, s.playerIdx, { copper: p.copper + q.reward }); } // besoin du monde : trésor du roi ou caisse du bourg, puis bourse du commanditaire (world_quests.js)
  else q.reward = payOut(s, i, want); // étape de métier : bourse du commanditaire, puis caisse de son bourg (outfit.js)
  if (q.use) useNeed(s, q, i); // ce qu'on a rapporté sert : réparer, soigner, couvrir, livrer (need_use.js)
  const short = q.reward < want;
  q.done = true; q.end = s.day;
  const got = {};
  for (const k in q.it || {}) { const n = handOver(s, i, k, q.it[k]); if (n) got[k] = n; } // les lots : son sac, sinon les réserves du bourg
  if (q.it) { if (Object.keys(got).length) q.it = got; else delete q.it; }
  setNpc(s, s.playerIdx, { esteem: Math.min(255, p.esteem + (last ? 8 : 4)) });
  const e = ext(s, i); (e.affection || (e.affection = {}))[s.playerIdx] = Math.min(100, (e.affection[s.playerIdx] | 0) + (last ? 20 : 10));
  if (q.ch) e.qs = Math.max(e.qs | 0, q.ch);
  s.events.push({ t: 'quest_done', idx: i, reward: q.reward, major: !!last || q.reward >= 40, tick: s.tick });
  news(s, `${last ? 'Chaîne achevée' : 'Quête accomplie'} : + ${rewardText(q)}${short ? ' (la bourse est à sec)' : ''}`);
  const old = list(s).filter((x) => x.done); if (old.length > 12) s.quests = list(s).filter((x) => !x.done || old.indexOf(x) >= old.length - 12); // la sauvegarde garde 24 entrées
  if (q.tr) trackQuest(s, questLog(s)[0] || null);
  return (short ? `C'est tout ce que j'ai : ${q.reward} cuivre${q.reward > 1 ? 's' : ''} au lieu de ${want}. ` : '') + endText(q);
}

export function turnInQuest(s, i) { // remise au commanditaire -> sa réplique
  const q = questOf(s, getNpc(s, i, N).entityId); if (!q) return '';
  const c = questCard(s, q);
  if (!c.ready) return kindOf(q) === 'fetch' || kindOf(q) === 'hunt' ? `Il m'en faut ${q.n}, tu en es à ${c.have}. ${c.hint}` : kindOf(q) === 'stalk' ? `Elle court toujours. ${c.hint}` : `Tu n'y es pas encore allé. ${String(q.place || 'Là-bas').replace(/^./, (a) => a.toUpperCase())}, n'oublie pas.`;
  if (kindOf(q) === 'fetch') { const inv = bag(s); let left = q.n; for (const k of Object.keys(inv)) if (left > 0 && match(k, q.key)) { const t = Math.min(left, inv[k] | 0); inv[k] -= t; left -= t; if (PERSONAL.has(q.use)) { const e = ext(s, i), g = e.inv || (e.inv = {}); g[k] = (g[k] | 0) + t; } else if (!/^ruin:/.test(q.w || '')) takeIn(s, i, k, t); } } // ce qu'on remet rejoint les réserves du bourg ; les planches du toit qui fuit, elles, y passent
  return finish(s, q, i);
}

export function abandonQuest(s, q) { // le commanditaire ne proposera plus rien avant demain
  if (!q || q.done) return false;
  q.done = true; q.fail = 2; q.end = s.day;
  if (getNpc(s, q.idx, N).entityId === q.giver) ext(s, q.idx).qNo = s.day;
  if (q.tr) trackQuest(s, questLog(s)[0] || null);
  return true;
}

// La prime d'un bourg vise un groupe et lui seul (zone_bounty.js : 'prime:<bourg>:<groupe>') : ni la piste ni le compte ne prennent une autre bande.
const bandOf = (q) => (q.w && q.w.startsWith('prime:') ? +q.w.split(':')[2] : -1), inBand = (s, i, b) => b < 0 || (!!s.ext[i] && s.ext[i].grp === b);
function headsOf(s, b) { let k = 0; for (let i = 0; i < s.npcCount; i++) if (s.ext[i] && s.ext[i].grp === b && flags(s, i) & FL.ALIVE) k++; return k; }

function aim(s, q, scan) { // pose l'objectif de la boussole sur la cible de la quête suivie (seulement quand elle change)
  const k = kindOf(q); let x, y, name, dk = 0;
  if (questReady(s, q)) { const g = getNpc(s, q.idx, N); x = surfX(realX(g.gridX)); y = g.gridY; name = (q.who || 'Commanditaire') + ['', ' (dans la mine)', ' (dans la mine)', ' (sous la rue)'][dk = depthOf(g.gridX)]; }
  else if (k === 'visit' || k === 'deliver' || k === 'spectre' || k === 'cart') { x = q.x; y = q.y; name = k === 'spectre' ? 'Spectre : ' + q.foe : q.place; }
  else if (k === 'stalk') { const z = stalkAim(s, q); if (z) ({ x, y, name } = z); } // le centre de la zone, jamais la bête
  else if (k === 'hunt' && scan) { // piste : la proie vivante la plus proche
    const p = getNpc(s, s.playerIdx, P), b = bandOf(q); let bd = b < 0 ? TRAIL : 1e9; // le bourg a dit où ils gîtent : on les suit de loin
    for (let i = 0; i < s.npcCount; i++) {
      const f = flags(s, i); if (!(f & FL.ALIVE) || (b < 0 ? prey(s, i, f) !== q.key || legendGroup(s, (s.ext[i] || {}).grp) : !inBand(s, i, b))) continue; // les siens non plus : la boussole mènerait à la bête légendaire
      const n = getNpc(s, i, N), d = Math.hypot(n.gridX - p.gridX, n.gridY - p.gridY); if (d < bd) { bd = d; x = n.gridX; y = n.gridY; }
    }
    name = 'Piste : ' + targetName(q.key);
  }
  if (x === undefined || (q.wn === name && q.wx != null && Math.hypot(x - q.wx, y - q.wy) < 5)) return;
  q.wx = x; q.wy = y; q.wn = name; const w = setWaypoint(s, x, y, name); w.q = 1; if (dk) w.dk = dk; // dk : l'étage du sous-sol où il est
}

export function trackQuest(s, q) { // une seule quête suivie ; null = ne plus suivre
  for (const x of list(s)) x.tr = 0;
  if (s.settings && s.settings.wp && s.settings.wp.q) setWaypoint(s, null);
  if (!q || q.done) return null;
  q.tr = 1; q.wx = null; aim(s, q, true);
  return q;
}

// Deux fois par seconde (quest_fx) ou à la demande (tests) : avancement, échecs, piste. Retourne le nombre de quêtes en cours.
export function stepQuests(s) {
  const open = questLog(s);
  if (!open.length || s.playerIdx < 0) { s.qw = null; return 0; }
  const p = getNpc(s, s.playerIdx, P); let need = null;
  s.qt = (s.qt | 0) + 1;
  for (const q of open) {
    const g = getNpc(s, q.idx, N), k = kindOf(q);
    if (g.entityId !== q.giver || !(g.bitFlags & FL.ALIVE)) { // commanditaire mort ou disparu
      q.done = true; q.fail = 1; q.end = s.day; news(s, `Quête perdue : ${q.who || 'le commanditaire'} n'est plus.`);
      if (q.tr) trackQuest(s, questLog(s)[0] || null);
      continue;
    }
    const band = bandOf(q), left = band >= 0 && !q.rdy && s.qt % 20 === 2 ? headsOf(s, band) : -1; if (left > 0 && left + (q.have | 0) < q.n) q.n = left + (q.have | 0); // l'un d'eux est tombé ou parti sans lui : il en reste moins à abattre, le bourg paie autant
    if (q.w && !q.rdy && s.qt % 20 === 2 && (band >= 0 ? !left : !needLive(s, q))) { // la cause a disparu sans lui : ce qu'il a fait compte, le reste s'éteint
      if ((q.have | 0) > 0) { if (band < 0) q.reward = Math.round(q.reward * q.have / q.n); q.n = q.have; } // une bande anéantie, c'est la prime entière
      else { q.done = true; q.fail = 3; q.end = s.day; news(s, `Plus besoin : ${q.ti || 'quête'}, la cause a disparu.`); if (q.tr) trackQuest(s, questLog(s)[0] || null); continue; }
    }
    if (k === 'hunt' && (q.have | 0) < q.n) (need || (need = {}))[q.key] = 1;
    else if (k === 'stalk' && !q.have) {
      const st = stalkState(s, q); if (st === 1) { q.have = 1; news(s, `La traque est finie : tu as eu la tête ${lgdDe(q.key)}.`); }
      else if (st === 2) { q.done = true; q.fail = 3; q.end = s.day; news(s, `Trop tard : on ne reverra plus ${LEGENDS[q.key].fr}.`); if (q.tr) trackQuest(s, questLog(s)[0] || null); continue; }
    } else if (k === 'spectre' && !q.have && spectreGone(s, q.key)) { q.have = 1; news(s, `Le spectre ${q.foe} ne tuera plus.`); }
    else if ((k === 'visit' || k === 'deliver') && !q.have && Math.hypot(q.x - p.gridX, q.y - p.gridY) <= q.r) {
      q.have = 1;
      if (k === 'deliver') { news(s, `Colis remis à ${q.place}.`); finish(s, q, q.idx); continue; }
    }
    const rdy = questReady(s, q) ? 1 : 0;
    if (rdy && !q.rdy) news(s, `Objectif atteint : retourne voir ${q.who || 'le commanditaire'}${q.at ? ', ' + placeTo(q.at) : ''}.`);
    q.rdy = rdy;
    if (q.tr) aim(s, q, s.qt % 20 === 1);
  }
  if (!need) { s.qw = null; return open.length; }
  const prev = s.qw, cur = new Map(); // proies vivantes vues près du joueur au passage précédent : mortes depuis = abattues
  if (prev) for (const [i, k] of prev) {
    if (flags(s, i) & FL.ALIVE) continue;
    for (const q of open) if (!q.done && kindOf(q) === 'hunt' && (bandOf(q) < 0 ? q.key === k : inBand(s, i, bandOf(q))) && (q.have | 0) < q.n) { q.have = (q.have | 0) + 1; if (q.have < q.n) news(s, `Chasse, ${targetName(k)} : ${q.have}/${q.n}`); }
  }
  for (let i = 0; i < s.npcCount; i++) {
    const f = flags(s, i); if (!(f & FL.ALIVE) || i === s.playerIdx) continue;
    const n = getNpc(s, i, N); if (Math.abs(n.gridX - p.gridX) > NEAR || Math.abs(n.gridY - p.gridY) > NEAR) continue;
    const k = prey(s, i, f); if (need[k]) cur.set(i, k);
  }
  s.qw = cur;
  return open.length;
}

// État de quête d'un PNJ pour les marqueurs et le dialogue : 0 rien, 1 à prendre, 2 en cours, 3 à rendre.
export function questState(s, i) {
  const q = questOf(s, getNpc(s, i, N).entityId);
  return q ? (questReady(s, q) ? 3 : 2) : questOffer(s, i) ? 1 : 0;
}
