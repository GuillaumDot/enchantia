// www/src/repute.js — Renommée locale (pur, 0 DOM/Three/aléa). Pas de jauge morale universelle : chaque bourg et chaque faction tient
// séparément son Estime (-100..100) et sa Crainte (0..100), et seulement pour ce qu'un TÉMOIN VIVANT a vu. Un méfait vu n'est connu du
// bourg que lorsqu'un témoin encore en vie a eu le temps de parler (REP.report) : d'ici là on peut fuir… ou le faire taire. Sans témoin
// il reste des preuves (corps, coffre vidé) qu'un passant ou l'aube feront découvrir. Puis la nouvelle ne voyage qu'avec des gens
// (tidings.js : rouliers, cavaliers, lettres, Gazette) et compte, affaiblie, dans un autre bourg le jour où elle y arrive — on peut la
// devancer, ou elle n'y arrive jamais. Sans registre des nouvelles : 120 cases par jour. État sauvegardé : s.soc (quelques octets).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS, ROADS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { addOpinion } from './npc_bonds.js';
import { roomAt, furnAt } from './interiors.js';
import { inParty } from './relations.js';
import { visOf, lightAt, seeRange } from './light.js';
import { hiding, noticed } from './perceive.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const REP = Object.freeze({ see: 9, night: 5, report: 300, cart: 120, near: 0.5, far: 0.25, liked: 25, honored: 60, disliked: -20, hated: -50, feared: 50 });
// Acte -> [estime, crainte, gravité (0 aucun, 1 tapage/bagarre, 2 vol/effraction, 3 meurtre/incendie/sacrilège), amende, opinion du témoin, laisse des preuves, garde, marchands, hors-la-loi]
export const DEEDS = Object.freeze({
  slay_beast: [4, 1, 0, 0, 6, 0, 1, 0, 0], slay_bandit: [7, 3, 0, 0, 9, 0, 5, 1, -8], help: [6, 0, 0, 0, 12, 0, 1, 2, 0], gift: [1, 0, 0, 0, 10, 0, 0, 0, 0],
  feast: [4, 0, 0, 0, 8, 0, 0, 1, 0], brawl: [-3, 2, 1, 8, -6, 0, -1, 0, 1], assault: [-10, 8, 2, 30, -20, 0, -4, -1, 2], extort: [-12, 10, 2, 30, -25, 0, -4, -3, 3],
  theft: [-9, 1, 2, 20, -20, 1, -3, -6, 2], slay_stock: [-8, 3, 2, 25, -16, 1, -2, -2, 0], slay_civil: [-30, 22, 3, 120, -45, 1, -10, -6, 4],
  slay_guard: [-36, 28, 3, 160, -50, 1, -25, -6, 8], arson: [-28, 25, 3, 150, -40, 1, -8, -8, 3], sacrilege: [-25, 18, 3, 100, -35, 1, -6, -2, 1], jailbreak: [-6, 10, 3, 40, -10, 0, -8, 0, 6],
  disorder: [-4, 1, 1, 10, -5, 0, -1, -3, 0], // marché ou place mis sens dessus dessous (haul.js)
  scale: [-3, 2, 1, 12, -6, 0, -3, 0, 2], prowl: [-2, 1, 1, 6, -5, 0, -1, -1, 1], // grimpe (climb_ai.js) : franchir une enceinte, rôder sur le toit d'autrui. Toujours ajouter en fin de table (index sauvegardés)
  break_in: [-6, 2, 2, 15, -15, 1, -2, -2, 1], theft_grave: [-14, 3, 2, 60, -28, 1, -5, -8, 3], theft_crime: [-22, 8, 3, 150, -35, 1, -8, -10, 4], theft_death: [-30, 12, 4, 200, -40, 1, -10, -12, 5], // effraction (intrude.js) ; vol repris : délit grave, crime, peine de mort (theft_law.js)
  curfew: [-2, 0, 1, 6, -3, 0, -1, 0, 0], poach: [-2, 0, 1, 15, -4, 1, -2, 0, 1], sorcery: [-4, 4, 1, 12, -8, 0, -2, -1, 0] // couvre-feu bravé, braconnage, sorcellerie : la loi de chaque bourg en décide (laws.js)
});
const DEED_FR = { slay_beast: 'tuer la bête', slay_bandit: 'abattre un brigand', help: 'rendre service', brawl: 'te battre', assault: 'frapper un habitant', extort: 'rançonner un habitant',
  theft: 'voler', slay_stock: 'abattre une bête de ferme', slay_civil: 'tuer l\'un des leurs', slay_guard: 'tuer un garde', arson: 'mettre le feu', sacrilege: 'profaner le temple', jailbreak: 'fuir la geôle', disorder: 'mettre le désordre',
  scale: 'franchir l\'enceinte', prowl: 'rôder sur un toit', break_in: 'forcer une maison', theft_grave: 'voler encore', theft_crime: 'voler une fois de trop', theft_death: 'voler, encore et toujours',
  curfew: 'braver le couvre-feu', poach: 'braconner', sorcery: 'pratiquer la sorcellerie' };
const KEYS = Object.keys(DEEDS), LINK = new Set(), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
for (const r of ROADS) { LINK.add(r.a + '|' + r.b); LINK.add(r.b + '|' + r.a); }
export const PLACES = [...SETTLEMENTS.filter((t) => t.kind !== 'cross'), ...SITES.filter((t) => t.kind !== 'bandit')]; // lieux qui ont une opinion

// État social sauvegardé : rep {lieu|faction: [estime, crainte]}, law {lieu: [gravité, amende due, jour, ban, soupçon, lieu lésé]}, cr méfaits vus pas encore
// rapportés, ev preuves, ru rumeurs en route, hot butin volé {objet: [n, lieu, jour]}, seen {lieu: jour}, k habitants tués, ash palier de terreur.
export function soc(s) { return s.soc || (s.soc = { rep: {}, law: {}, cr: [], ev: [], ru: [], hot: {}, seen: {}, k: 0, ash: 0 }); }
export const placeById = (id) => (id >= 100 ? SITES[id - 100] : SETTLEMENTS[id]) || null;
export const placeName = (id) => (placeById(id) || {}).name || 'la campagne';
placeName.of = (id) => { const n = placeName(id); return n.startsWith('Les ') ? 'des ' + n.slice(4) : n.startsWith('Le ') ? 'du ' + n.slice(3) : 'de ' + n; }; // « Forge des Cendres », pas « de Les Cendres »
placeName.at = (id) => { const n = placeName(id); return n.startsWith('Les ') ? 'aux ' + n.slice(4) : n.startsWith('Le ') ? 'au ' + n.slice(3) : 'à ' + n; };

// Lieu habité dont (x, y) fait partie (bourg, faubourgs et fermes compris), sinon -1 : la campagne n'appartient à personne.
export function placeAt(x, y) {
  let best = -1, bd = 1e9;
  for (const t of PLACES) { const d = Math.hypot(t.x - x, t.y - y) - t.r; if (d < 10 && d < bd) { bd = d; best = t.id; } }
  return best;
}

export function reputeOf(s, key) { const r = soc(s).rep[key]; return { e: r ? r[0] : 0, c: r ? r[1] : 0 }; }
// Accueil d'un lieu : 'feared' (on le craint plus qu'on ne l'estime), 'hated', 'disliked', '', 'liked', 'honored'.
export function standing(s, key) {
  const { e, c } = reputeOf(s, key);
  return c >= REP.feared && c > e ? 'feared' : e <= REP.hated ? 'hated' : e <= REP.disliked ? 'disliked' : e >= REP.honored ? 'honored' : e >= REP.liked ? 'liked' : '';
}
export const STAND_FR = Object.freeze({ feared: 'Redouté', hated: 'Haï', disliked: 'Mal vu', '': 'Inconnu', liked: 'Apprécié', honored: 'Honoré' });

// Change la renommée d'un lieu ou d'une faction ('g' garde, 'm' marchands, 'o' hors-la-loi) ; la renommée générale (octets du héros) suit de loin.
export function addRepute(s, key, dE, dC) {
  const S = soc(s), r = S.rep[key] || (S.rep[key] = [0, 0]);
  r[0] = clamp(Math.round(r[0] + dE), -100, 100); r[1] = clamp(Math.round(r[1] + dC), 0, 100);
  if (s.playerIdx >= 0 && typeof key === 'number') { const p = getNpc(s, s.playerIdx, P); setNpc(s, s.playerIdx, { esteem: clamp(p.esteem + Math.round(dE / 3), 0, 255), dread: clamp(p.dread + Math.round(dC / 3), 0, 255) }); }
  return r;
}

// Témoins vivants de ce qui se passe en (x, y) : habitants éveillés (jamais les brigands ni les siens) à portée de vue. La nuit on voit
// selon la lumière (lune, lanternes, torche du héros), accroupi encore moins ; les murs cachent : dans une maison, seuls ceux de la pièce voient, et de dedans on ne voit pas la rue.
// by : l'auteur (le héros s'il est sur place) ; s'il se cache, seul le voit qui l'emporte sur lui en détection (perceive.noticed).
export function witnesses(s, x, y, skip = -1, r = 0, by = -1) {
  const out = [], room = roomAt(x, y), h = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : null, crouch = h ? h.posture % 3 : 0, near = h && Math.max(Math.abs(h.gridX - x), Math.abs(h.gridY - y)) <= 1;
  const vis = near ? visOf(s, s.playerIdx) : lightAt(s, x, y), cul = by >= 0 ? by : near ? s.playerIdx : -1, hid = cul >= 0 && hiding(s, cul); // la nuit, on ne voit que ce qui est éclairé (light.js)
  const R = r || Math.max(2, seeRange(REP.see, vis) - crouch * 2);
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx || i === skip) continue;
    const n = getNpc(s, i, N), f = n.bitFlags;
    if (!(f & FL.ALIVE) || f & (FL.BEAST | FL.ASLEEP | FL.HOSTILE) || n.faction !== 1 || (n.ageLife & 7) < 1 || inParty(s, i)) continue;
    const fight = !!(f & FL.COMBAT) && !!s.combat; // pris dans la même mêlée : il sait très bien ce qui se passe, mur ou pas
    if (Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y)) > (fight ? 12 : R)) continue;
    const rt = s.rt && s.rt[i], rm = roomAt(n.gridX, n.gridY), inside = (rt && rt.in) || (rm && rm.in);
    if (!fight && (room && room.in ? rm !== room : inside)) continue;
    if (!fight && room && room.lv && furnAt.cut.line(n.gridX, n.gridY, x, y)) continue; // à l'étage, une cloison cache aussi
    if (!fight && hid && !noticed(s, i, cul)) continue; // il s'est glissé sans être vu
    out.push(i);
  }
  return out;
}

const townOf = (s, i) => { const e = s.ext[i]; return e && e.town !== undefined ? e.town : -1; };
const isGuard = (s, i) => { const e = s.ext[i] || {}; return ((e.cls ?? getNpc(s, i, N).primaryDisc) & 7) === 0; };

// Le lieu `tn` apprend l'acte : sa renommée et celle des factions changent, la justice l'inscrit (gravité, amende, prime), la rumeur part.
export function known(s, kind, tn, value = 0, w = 1, sg = null) {
  if (known.grade) kind = known.grade(s, kind, tn, w, sg); // vol repris : délit grave, crime, peine de mort (theft_law.js)
  const d0 = DEEDS[kind], S = soc(s); if (!d0) return null;
  const d = known.law ? known.law(s, kind, tn, d0) : d0; // la loi du lieu : gravité et amende selon son seigneur (laws.js)
  const anon = w === 1 && d[2] > 0 && !!sg && sg.length > 12 && !sg[12]; // vu sans visage (capuche, nuit) : on sait ce qui s'est passé, pas qui (unmask)
  if (tn >= 0) addRepute(s, tn, anon ? 0 : d[0] * w, d[1] * w);
  if (w === 1 && !anon) blame(s, d);
  if (anon) { const A = S.an || (S.an = []); A.push([tn, KEYS.indexOf(kind), value | 0]); if (A.length > 8) A.shift(); }
  if (d[2] && tn >= 0) {
    const L = S.law[tn] || (S.law[tn] = [0, 0, s.day, 0]), fine = w === 1 ? d[3] + (value | 0) : 0;
    L[0] = Math.max(L[0], d[2]); L[1] += fine; L[2] = s.day; if (L.length > 5) L.length = 5; // un méfait commis ici : le dossier devient celui du lieu
    if (d[2] >= 3 && w === 1 && !anon) bounty(s, d);
  }
  if (w === 1 && tn >= 0) {
    if (d[2]) s.events.push({ t: 'crime_known', kind, town: tn, lvl: d[2], anon: anon ? 1 : 0, tick: s.tick });
    const from = placeById(tn), k = KEYS.indexOf(kind), tid = known.tell ? known.tell(s, kind, tn, value, sg) : 0; // la nouvelle naît ici et ne voyage qu'avec des gens (tidings.js)
    for (const t of PLACES) { // la nouvelle part sur les routes : voisins directs d'abord et plus fort ; un lieu-dit isolé ne l'apprend que s'il est proche
      if (t.id === tn || !from) continue;
      const dist = Math.hypot(t.x - from.x, t.y - from.y), near = LINK.has(from.key + '|' + t.key); if (t.id >= 100 && !near && dist > REP.cart / 2) continue;
      const f = near ? REP.near : REP.far, e = anon ? 0 : Math.round(d[0] * f), c = Math.round(d[1] * f), day = s.day + Math.max(1, Math.ceil(dist / REP.cart)); if (!e && !c) continue;
      if (tid) { S.ru.push([t.id, e, c, 0, tn, k, tid]); continue; } // arrivera quand quelqu'un l'apportera (known.heard)
      const o = S.ru.find((r) => r[0] === t.id && r[3] === day && r[4] === tn); // même charrette : une seule nouvelle, la plus grave donne son nom
      if (o) { o[1] += e; o[2] += c; if (d[2] > DEEDS[KEYS[o[5]]][2]) o[5] = k; } else S.ru.push([t.id, e, c, day, tn, k]);
    }
    if (S.ru.length > 64) S.ru.splice(0, S.ru.length - 64);
  }
  return d;
}

const blame = (s, d) => { addRepute(s, 'g', d[6], d[2] ? d[1] / 3 : 0); addRepute(s, 'm', d[7], 0); addRepute(s, 'o', d[8], d[1] / 2); };
const bounty = (s, d) => { if (s.playerIdx >= 0) setNpc(s, s.playerIdx, { bountyOrDebt: Math.min(60000, getNpc(s, s.playerIdx, P).bountyOrDebt + (d[3] >> 1)) }); };
// Le héros vient d'être reconnu en tn : les méfaits commis là sans visage lui sont imputés (estime, factions, tête mise à prix).
export function unmask(s, tn) {
  const A = soc(s).an; let n = 0; if (!A || !A.length) return 0;
  for (let j = A.length - 1; j >= 0; j--) { const [t, k] = A[j], d = DEEDS[KEYS[k]]; if (t !== tn || !d) continue; A.splice(j, 1); addRepute(s, tn, d[0], 0); blame(s, d); if (d[2] >= 3) bounty(s, d); n++; }
  if (n) s.events.push({ t: 'unmasked', town: tn, n, tick: s.tick });
  return n;
}

// Le héros (ou les siens) commet l'acte `kind` en (x, y). o : { victim (jamais témoin), value (butin), wit [témoins sûrs], town }.
// Retourne { n témoins, town, lvl }. Bonne action vue : connue tout de suite. Méfait vu : les témoins ont REP.report pas pour parler.
export function commit(s, kind, x, y, o = {}) {
  const d = DEEDS[kind]; if (!d) return { n: 0, town: -1, lvl: 0 };
  const S = soc(s), W = (o.wit || []).concat(witnesses(s, x, y, o.victim ?? -1)), here = o.town ?? placeAt(x, y);
  if (commit.mem) commit.mem(s, kind, o, x, y, W); // la victime et les témoins s'en souviendront (memo_feed.js)
  if (commit.soul) commit.soul(s, kind, o); // vu ou non, l'âme du héros le sait (soul_feed.js)
  for (const i of W) { addOpinion(s, i, d[4]); if (d[4] < 0) setNpc(s, i, { moral: getNpc(s, i, N).moral - 15 }); }
  const tn = here >= 0 ? here : W.length ? townOf(s, W[0]) : -1;
  if (!W.length) { if (d[5]) { S.ev.push([x, y, KEYS.indexOf(kind), tn, s.day, o.value | 0]); if (S.ev.length > 16) S.ev.shift(); } return { n: 0, town: tn, lvl: d[2] }; }
  if (!d[2]) known(s, kind, tn);
  else { S.cr.push({ k: kind, tn, t: s.tick + (W.some((i) => isGuard(s, i)) ? 0 : REP.report), w: W.slice(0, 5), v: o.value | 0, x, y, vi: o.victim ?? -1, d: s.day, sg: commit.sig ? commit.sig(s, x, y, W) : undefined }); if (S.cr.length > 12) S.cr.shift(); } // sg : ce que les témoins ont vu de lui (witness.js)
  s.events.push({ t: 'deed', kind, n: W.length, lvl: d[2], town: tn, tick: s.tick });
  return { n: W.length, town: tn, lvl: d[2] };
}

// Phrase du bandeau quand un acte a été vu (n témoins). Méfait : rappelle qu'ils vont parler.
export function deedLine(kind, n, lvl) {
  const who = n > 1 ? `${n} habitants t'ont vu` : 'Un habitant t\'a vu', what = DEED_FR[kind] || 'faire';
  return lvl ? `${who} ${what}. ${n > 1 ? 'Ils courent' : 'Il court'} prévenir la garde.` : `${who} ${what}. On parlera de toi au coin du feu.`;
}

deedLine.fr = DEED_FR;

// Une fois par seconde : les témoins encore en vie rapportent ; un passant éveillé qui tombe sur une preuve donne l'alerte.
export function stepRepute(s) {
  const S = soc(s); let k = 0;
  for (let j = S.cr.length - 1; j >= 0; j--) {
    const c = S.cr[j]; if (c.t > s.tick) continue;
    S.cr.splice(j, 1);
    const r = stepRepute.talk ? stepRepute.talk(s, c) : c.w.some((i) => getNpc(s, i, N).bitFlags & FL.ALIVE) || null; // witness.js : chacun décide de parler ou non
    if (r) { known(s, c.k, c.tn, c.v, 1, c.sg); k++; }
    else if (r === null) { if (DEEDS[c.k][5]) S.ev.push([c.x, c.y, KEYS.indexOf(c.k), c.tn, s.day, c.v]); s.events.push({ t: 'silenced', kind: c.k, tick: s.tick }); } // plus personne pour parler
  }
  if (S.ev.length && s.playerIdx >= 0) {
    const p = getNpc(s, s.playerIdx, P);
    for (let j = S.ev.length - 1; j >= 0; j--) {
      const e = S.ev[j]; if (Math.abs(e[0] - p.gridX) > 24 || Math.abs(e[1] - p.gridY) > 24) continue;
      const w = witnesses(s, e[0], e[1], -1, 4); if (w.length) { S.ev.splice(j, 1); found(s, e, townOf(s, w[0])); k++; }
    }
  }
  return k;
}

// Une preuve est découverte : le lieu prend peur ; il soupçonne le héros s'il l'a vu traîner ce jour-là ou s'il le déteste déjà.
function found(s, e, tn) {
  const S = soc(s), kind = KEYS[e[2]], d = DEEDS[kind]; tn = e[3] >= 0 ? e[3] : tn; if (tn < 0 || !d) return;
  const sus = S.seen[tn] === e[4] || reputeOf(s, tn).e <= REP.disliked;
  addRepute(s, tn, sus ? d[0] / 3 : 0, d[1] / 2);
  if (sus) { const L = S.law[tn] || (S.law[tn] = [0, 0, s.day, 0]); L[0] = Math.max(L[0], 1); L[2] = s.day; L[4] = 1; } // soupçon : la garde voudra le fouiller
  s.events.push({ t: 'evidence', kind, town: tn, sus, tick: s.tick });
}

// Chaque aube : les rumeurs arrivent, les preuves laissées dans un bourg sont trouvées, la peur retombe, les petites histoires s'oublient,
// et l'opinion de chaque habitant glisse vers la renommée de son bourg. Retourne les rumeurs arrivées [{ town, from, kind }].
export function stepReputeDay(s) {
  const S = soc(s), out = [];
  for (let j = S.ru.length - 1; j >= 0; j--) {
    const r = S.ru[j], h = r[6] && known.heard ? known.heard(s, r[6], r[0]) : r[3] > s.day ? 0 : 1; if (h < 0) S.ru.splice(j, 1); if (h <= 0) continue; // apportée par quelqu'un (tidings.js), sinon à la date prévue
    S.ru.splice(j, 1); addRepute(s, r[0], r[1], r[2]);
    const kind = KEYS[r[5]], d = DEEDS[kind];
    const O = S.law[r[4]], L = S.law[r[0]]; // tête mise à prix : on l'arrêtera ici aussi, pour le compte du lieu lésé (dossier renvoyant à l'origine)
    if (d && d[2] >= 3 && O && O[0] >= 3 && !(L && L[0] >= 3)) S.law[r[0]] = [3, 0, s.day, L ? L[3] | 0 : 0, L ? L[4] | 0 : 0, r[4]];
    out.push({ town: r[0], from: r[4], kind });
  }
  for (let j = S.ev.length - 1; j >= 0; j--) { const e = S.ev[j]; if (e[3] >= 0) { S.ev.splice(j, 1); found(s, e, e[3]); } else if (s.day - e[4] > MATH_CAPS.CORPSE_DAYS) S.ev.splice(j, 1); }
  for (const k in S.rep) { const r = S.rep[k]; if (r[1] > 0 && s.day % 2 === 0) r[1]--; if (Math.abs(r[0]) < 12 && r[0] && s.day % 3 === 0) r[0] -= Math.sign(r[0]); }
  for (const k in S.hot) if (s.day - S.hot[k][2] > 3) delete S.hot[k]; // au bout de trois jours, plus personne ne reconnaît le butin
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town === undefined || !S.rep[e.town]) continue;
    const op = e.op | 0, to = S.rep[e.town][0]; if (Math.abs(to - op) > 8) e.op = op + Math.sign(to - op) * 3;
  }
  if (out.length) s.events.push({ t: 'rumor', n: out.length, town: out[0].town, kind: out[0].kind, tick: s.tick });
  return out;
}

// Ton de l'accueil d'un habitant : la peur du bourg l'emporte sur son opinion personnelle.
export function toneFor(s, i, tone) {
  const e = s.ext[i]; if (!e || e.town === undefined) return tone;
  const st = standing(s, e.town);
  return st === 'feared' && (e.op | 0) < 30 ? 'fear' : tone || (st === 'honored' || st === 'liked' ? 'warm' : st === 'hated' ? 'cold' : '');
}
