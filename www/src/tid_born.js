// www/src/tid_born.js — D'où naissent les nouvelles (pur, 0 DOM/Three/aléa). Rien ne se sait sans quelqu'un pour le voir : un méfait ou un
// service du héros que des témoins ont rapporté (repute.js : known.tell), une décision du roi ou un trouble du royaume (événement 'crown'),
// une crise du journal de l'île (meute, bande, peste, exode : s.eventLog), un habitant tué (par une bête, un brigand, un mort), un voyageur
// détroussé, une preuve trouvée, un mort qui se montre, un haut fait du héros. Dans un lieu habité, le lieu le sait aussitôt ; en pleine
// campagne, seuls les témoins le savent et l'emportent (tid_carry.give) ; sans témoin, la nouvelle attend : le haut fait que personne n'a
// vu, le héros pourra le raconter (interact_news.js) ; le mort que personne n'a vu tomber, son bourg finit par le dire disparu.
import { MATH_CAPS, LOCATIONS } from './data_world.js';
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { DEEDS, known, commit, placeAt, witnesses } from './repute.js';
import { NEWS_SAY, realmNews } from './realm_news.js';
import { CROWN } from './crown.js';
import { tidOf, birth, learn, tidById, tidByKey, knownAt, reachedHere, heroHears } from './tidings.js';
import { give, carrierOk, writeLetters, postWant } from './tid_carry.js';
import { stepRidersDay } from './riders.js';
import { sigOf, viewOf, seenSig } from './wanted.js';
import { pensIn } from './scribes.js';
import { inParty, foes } from './relations.js';
import { SPECIES } from './memo.js'; import { beastKind } from './herd.js';
import { zoneBorn } from './zone_say.js';

const FL = MATH_CAPS.FLAGS, N = {}, KEYS = Object.keys(DEEDS);
export const SEVERE = /^(plague|murder|fire|arson|riot|mutiny|kidnap|bandits|tax_revolt|famine|witch_hunt|exode|ville_fantôme|wolves|fever)$/;
const ROADS_OF = Object.fromEntries(SETTLEMENTS.map((t) => [t.id, []]));
const lvOfDeed = (d) => (d[2] >= 3 ? 2 : d[2] >= 1 || d[0] >= 6 ? 1 : 0);
export function placeOfLoc(loc) { // clé du journal (lieu du bourg ou bourg) -> lieu habité
  const L = LOCATIONS.find((l) => l.key === loc); if (L) { const p = placeAt(L.x, L.y); if (p >= 0) return p; }
  const T = SETTLEMENTS.find((t) => t.key === loc); return T && T.r > 0 ? T.id : L ? nearest(L.x, L.y) : -1;
}
const nearest = (x, y) => { let b = -1, bd = 1e9; for (const t of SETTLEMENTS) if (t.r > 0) { const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; b = t.id; } } return b; };

// Une nouvelle née en (x, y) : le lieu habité la sait ; sinon les témoins (habitants éveillés à portée de vue) l'emportent.
export function bornAt(s, k, x, y, o = {}) {
  const at = placeAt(x, y), t = birth(s, k, Object.assign({ x, y }, o, { at: o.at ?? (at >= 0 && (o.wit !== false) ? at : -1) }));
  if (t.at < 0 && o.wit !== false) for (const i of witnesses(s, x, y, o.skip ?? -1)) give(s, i, t.i);
  for (const i of o.carry || []) give(s, i, t.i);
  return t;
}

// Écoute des événements du cœur (s.taps) : un lot à la fois.
export function tidingTap(s, ev) {
  if (!s.w || !s.w.nv) return 0;
  let n = 0;
  for (const e of ev) {
    if (e.t === 'crown' && NEWS_SAY[e.k]) { realmBorn(s, s.day, e.k, e.at); n++; }
    else if (e.t === 'death' && e.idx !== s.playerIdx) n += deathBorn(s, e);
    else if (e.t === 'robbed' && e.idx !== s.playerIdx) { const v = getNpc(s, e.idx, N), sg = e.by >= 0 && e.by !== s.playerIdx ? seenSig(s, e.by, viewOf(s, e.idx, e.by, true)) : undefined; bornAt(s, 'rob', v.gridX, v.gridY, { lv: 1, a: [e.idx, e.by, e.c | 0], carry: [e.idx], skip: e.by, sg }); n++; } // la victime le racontera, et dira à quoi ressemblait le voleur
    else if (e.t === 'evidence' && e.town >= 0) { birth(s, 'body', { at: e.town, lv: 1, a: [KEYS.indexOf(e.kind)] }); n++; }
    else if ((e.t === 'feat' && inParty(s, e.idx)) || e.t === 'camp_take') { const p = getNpc(s, s.playerIdx, N); bornAt(s, 'feat', p.gridX, p.gridY, { lv: e.g || e.t === 'camp_take' ? 2 : 1, a: e.t === 'feat' ? [e.d, e.g] : [-1, 1], carry: party(s) }); n++; }
    else if (e.t === 'zone' || e.t === 'barge_iced') n += zoneBorn(s, e, landBorn); // un pays change d'état, une bande passe la frontière, une prime, un raid (zone_tale.js)
    else if (e.t === 'ghost_chill' && e.seen >= 2) { const p = getNpc(s, s.playerIdx, N); bornAt(s, 'ghost', p.gridX, p.gridY, { lv: 1, a: [e.mood | 0], u: 'g:' + e.id + ':' + s.day }); n++; }
  }
  return n;
}
function landBorn(s, k, o) { // un fait de zone : le bourg concerné le sait ; sur l'île d'en face, seuls le héros et les siens, qui le rapportent
  if (o.at >= 0) return birth(s, k, o); const p = getNpc(s, s.playerIdx, N), t = bornAt(s, k, p.gridX, p.gridY, { ...o, carry: party(s) }); heroHears(s, t.i, 'seen'); return t;
}
const party = (s) => { const out = []; for (let i = 0; i < s.npcCount; i++) if (i !== s.playerIdx && s.ext[i] && s.ext[i].follow) out.push(i); return out; };
function realmBorn(s, day, code, at) { // décision du roi, trouble d'un bourg : connu là où c'est arrivé (la cour pour ce qui touche au trône)
  const p = at >= 0 && SETTLEMENTS[at] ? at : CROWN.seat, u = `r:c:${day}:${code}:${at}`;
  return tidByKey(s, u) || birth(s, 'realm', { u, at: p, lv: NEWS_SAY[code][0], a: [day, code, at], d: day });
}
function deathBorn(s, e) { // un habitant tué : par une bête, un brigand, un mort. Le héros et les siens : c'est un méfait (repute.js).
  const v = getNpc(s, e.idx, N), x = s.ext[e.idx] || {}; if (v.faction !== 1 || v.bitFlags & (FL.BEAST | FL.HOSTILE) || (x.town === undefined && x.site === undefined)) return 0;
  if (e.cause === 'needs' || e.cause === 'war' || foes.enemy(s, e.by ?? -1, e.idx)) return 0; // la bataille se raconte en entier (ost_lines.js)
  if (e.cause === 'law') { if (!tidOf(s).L.some((t) => t.k === 'verdict' && t.a[0] === e.idx && s.day - t.d < 12)) bornAt(s, 'verdict', v.gridX, v.gridY, { lv: 2, a: [e.idx, -1, 5], u: `vh:${e.idx}:${s.day}` }); return 1; } // pendu : c'est la sentence qu'on raconte (moot_news.js), pas un meurtre
  const by = e.by ?? -1; if (by >= 0 && inParty(s, by)) return 0;
  const k = getNpc(s, by >= 0 ? by : e.idx, {}), how = e.cause === 'ghost' ? 2 : by >= 0 && k.bitFlags & FL.BEAST || e.cause === 'wild' ? 0 : by >= 0 && k.bitFlags & FL.HOSTILE ? 1 : e.off ? (e.cause === 'band' || e.cause === 'gang' ? 1 : 0) : 3;
  const t = bornAt(s, 'death', v.gridX, v.gridY, { lv: how === 0 ? 1 : 2, a: [e.idx, how, by >= 0 ? (k.bitFlags & FL.BEAST ? SPECIES.indexOf(beastKind(k, s.ext[by])) : by) : -1, x.town >= 0 ? x.town : -1], wit: e.off ? false : undefined, skip: by });
  return t ? 1 : 0;
}

// Chaque heure : les crises nouvelles du journal de l'île naissent là où elles ont eu lieu. Au chargement : le journal et la cour déjà écrits.
export function scanLogs(s) {
  const T = tidOf(s); let n = 0;
  for (const ev of s.eventLog || []) {
    if (!ev.crisis || (ev.tick | 0) <= T.lt || s.day - (ev.day | 0) > 6) continue;
    const at = placeOfLoc(ev.loc), mort = ev.crisis.startsWith('mort_de_');
    birth(s, 'crisis', { u: 'x:' + ev.tick + ':' + ev.crisis, at, lv: mort || SEVERE.test(ev.crisis) ? 2 : 1, a: [ev.crisis, ev.loc || ''], d: ev.day | 0 }); n++;
  }
  for (const ev of s.eventLog || []) T.lt = Math.max(T.lt, ev.tick | 0);
  const R = s.w && s.w.rk; if (R) for (const [day, code, at] of R.log) if (NEWS_SAY[code] && s.day - day <= 6 && !tidByKey(s, `r:c:${day}:${code}:${at}`)) { realmBorn(s, day, code, at); n++; }
  return n;
}

// Chaque aube : qui n'est jamais rentré chez lui est porté disparu par son bourg (on ne sait pas encore qu'il est mort).
export function missingDay(s) {
  let n = 0;
  for (const t of tidOf(s).L) {
    if (t.k !== 'death' || Object.keys(t.kn).length || s.day - t.d < 1 || !(t.a[3] >= 0)) continue;
    if (birth(s, 'missing', { u: 'm:' + t.i, at: t.a[3], lv: 1, a: [t.a[0], t.i] })) n++;
  }
  return n;
}

// Un lieu apprend une nouvelle grave : s'il a une plume, elle écrit à la capitale, et l'avis de recherche aux bourgs voisins (tid_carry.post).
function onLearn(s, t, place, how) {
  if (t.lv < 2 || how === 'letter' || place >= 100 || !pensIn(s, place).length) return;
  writeLetters(s, t, place, t.k === 'deed' ? ROADS_OF[place] || [] : []);
}

// Branche tout ceci sur un monde (sim_core.installSim) : idempotent.
export function installTidings(s) {
  tidOf(s); known.tell = tellDeed; known.heard = heardAt; commit.sig = (w) => sigOf(w); realmNews.reach = reachedHere; stepRidersDay.mail = postWant;
  learn.on(onLearn);
  if (!s.taps.includes(tidingTap)) s.taps.push(tidingTap);
  if (!ROADS_OF[0].length) for (const t of SETTLEMENTS) for (const u of SETTLEMENTS) if (u.id !== t.id && u.r > 0 && t.r > 0 && Math.hypot(u.x - t.x, u.y - t.y) < 130) ROADS_OF[t.id].push(u.id);
  scanLogs(s);
  return s;
}
function tellDeed(s, kind, tn, value, sg) { // repute.known : le lieu tn vient d'apprendre l'acte du héros
  const d = DEEDS[kind]; if (!d || !s.w) return 0;
  return birth(s, 'deed', { at: tn, lv: lvOfDeed(d), a: [KEYS.indexOf(kind), value | 0], sg: d[2] >= 2 ? sg || sigOf(s) : undefined }).i;
}
function heardAt(s, id, place) { const t = tidById(s, id); return !t ? -1 : knownAt(s, t, place) ? 1 : 0; } // pour repute.stepReputeDay
