// www/src/society.js — Chef d'orchestre de la vie sociale (pur, 0 DOM/Three/aléa). Branche sur la boucle du jeu la renommée locale
// (repute.js), la justice (justice.js), le foyer (household.js) et la terreur (ashes.js) :
//   installSociety(s)      après installCollide : la geôle retient le héros dans sa cellule ;
//   feedSociety(s, ev)     à chaque lot d'événements du cœur : morts, coups, vols et services deviennent des actes vus (ou non) ;
//   stepSociety(s, clk)    à chaque pas : une fois par seconde, qui voit le héros (gardes, voisins), rapports des témoins, interpellation,
//                          volets clos, brigands qui le respectent ; une fois par heure, le foyer et la chasse à l'homme ;
//   stepSocietyDay(s)      à chaque aube : rumeurs, oubli des petites fautes, humeur du conjoint, exode.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { roomAt } from './interiors.js';
import { deedOfDeath } from './npc_bonds.js';
import { inParty, foes } from './relations.js';
import { barterTrade } from './locations.js';
import { evacuateChildrenToSafety } from './family.js';
import { soc, commit, stepRepute, stepReputeDay, reputeOf } from './repute.js';
import { stepJustice, stepJusticeDay, stepManhunt, jailBlocks, jailChoose, LAW } from './justice.js';
import { stepHousehold, stepHouseholdDay, homeOf, isHome, ownHome } from './household.js';
import { stepDread, stepAshesDay, ASH } from './ashes.js';
import { ownerOf } from './owner.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, E0 = Object.freeze({});
const cls = (n, e) => ((e.cls ?? n.primaryDisc) & 7);

export function installSociety(s) {
  soc(s);
  if (s.blocked && !s.blocked.soc) { const b = s.blocked; s.blocked = (x, y, self) => (self !== undefined && self === s.playerIdx && jailBlocks(s, x, y)) || b(x, y, self); s.blocked.soc = 1; }
  return s;
}

// Événements du cœur (drainés par main.onEvents, ou par un test) -> actes du héros et des siens. Retourne le nombre d'actes retenus.
export function feedSociety(s, ev) {
  if (s.playerIdx < 0 || !ev.length) return 0;
  const S = soc(s), by = s._hitBy || (s._hitBy = {}), as = s._hitDay || (s._hitDay = {}); let k = 0;
  for (const e of ev) {
    if (e.t === 'hit' || e.t === 'miss') { // lever la main sur un habitant, que le coup porte ou non
      if (e.t === 'hit') by[e.d] = e.a;
      if (!inParty(s, e.a) || inParty(s, e.d) || as[e.d] === s.day || foes.enemy(s, e.a, e.d)) continue;
      const v = getNpc(s, e.d, N), x = s.ext[e.d] || E0;
      if (v.bitFlags & (FL.BEAST | FL.HOSTILE) || v.faction !== 1 || (x.hunt | 0) >= s.day) continue; // un chasseur de primes sait ce qu'il risque
      as[e.d] = s.day; k++;
      const at = getNpc(s, e.a, P); // vu de là où se tient celui qui frappe : dans une maison, seuls ceux de la pièce ; sur le seuil, toute la rue
      commit(s, ((s.ext[e.a] || E0).gear || E0).weapon === 'fists' ? 'brawl' : 'assault', at.gridX, at.gridY, { victim: e.d, wit: v.bitFlags & FL.ALIVE ? [e.d] : [] });
    } else if (e.t === 'death' && e.idx !== s.playerIdx) {
      const a = e.by !== undefined ? e.by : by[e.idx]; delete by[e.idx];
      if (e.cause === 'needs' || e.cause === 'war' || (a !== undefined ? !inParty(s, a) || foes.enemy(s, a, e.idx) : !!e.cause)) continue; // tué par un loup, un brigand, la faim : pas l'affaire du héros
      let kind = deedOfDeath(s, e.idx); if (!kind) continue;
      const v = getNpc(s, e.idx, N);
      if (kind === 'slay_civil') { S.k = (S.k | 0) + 1; if (cls(v, s.ext[e.idx] || E0) === 0) kind = 'slay_guard'; }
      const at = a !== undefined ? getNpc(s, a, P) : v; commit(s, kind, at.gridX, at.gridY, { victim: e.idx }); k++;
    } else if (e.t === 'loot' && e.idx === s.playerIdx) { // pris dans le coffre d'une maison qui n'est pas la sienne : vol (sacrilège au temple)
      const p0 = getNpc(s, s.playerIdx, P), r = roomAt(e.x, e.y) || roomAt(p0.gridX, p0.gridY);
      if (!r || ownerOf(s, { rid: r.id }).free || (s.lk && s.lk.ix && s.lk.ix.gift === r.id)) continue; // ou le crédule t'a dit de te servir (intrude.js) // chez soi, chez les siens ou dans une maison à personne, on se sert (owner.js)
      let v = 0; for (const q in e.got) { v += (q === 'copper' ? 1 : barterTrade.valueOf(q)) * e.got[q]; if (q !== 'copper') { const h = S.hot[q] || (S.hot[q] = [0, r.town, s.day]); h[0] += e.got[q]; h[1] = r.town; h[2] = s.day; } }
      const p = getNpc(s, s.playerIdx, P); commit(s, /^(temple|chapel)$/.test(r.type) ? 'sacrilege' : 'theft', p.gridX, p.gridY, { value: v, town: r.town }); k++;
    } else if (e.t === 'rent_default' && e.idx === s.playerIdx) { // outil loué, jamais rendu ni payé : pour le bailleur et son bourg, c'est un vol
      const g = getNpc(s, e.by, N), t = (s.ext[e.by] || E0).town, h = S.hot[e.key] || (S.hot[e.key] = [0, t, s.day]); h[0]++;
      commit(s, 'theft', g.gridX, g.gridY, { value: barterTrade.valueOf(e.key), town: t, wit: [e.by], victim: e.by }); k++;
    } else if (e.t === 'quest_done') { const g = getNpc(s, e.idx, N); commit(s, 'help', g.gridX, g.gridY, { wit: g.bitFlags & FL.ALIVE ? [e.idx] : [], victim: e.idx }); k++; }
    else if (e.t === 'combat_start' && s.combat) evacuateChildrenToSafety(s, s.combat.cx, s.combat.cy); // les enfants ne restent jamais dans la mêlée
    else if (e.t === 'succession') inherit(s, e.from, e.to, e.tie);
    else if (e.t === 'title_deed' && e.idx === s.playerIdx) ownHome(s, e.x, e.y); // acte de propriété (entropy.js) : la maison devient le foyer
  }
  return k;
}

// Succession (dynasty.js) : l'héritier garde le nom — la moitié de la renommée — et tous les biens, pas les dossiers de justice.
// L'inconnu (tie 'stranger'), lui, n'est connu de personne : ni estime, ni crainte, ni couronne de cendres ; l'île reste comme le mort l'a laissée.
function inherit(s, from, to, tie) {
  const S = soc(s); for (const k in S.rep) { S.rep[k][0] = Math.round(S.rep[k][0] / 2); S.rep[k][1] = Math.round(S.rep[k][1] / 2); }
  Object.assign(S, { law: {}, cr: [], hot: {}, jail: null, home: null, fl: null }, tie === 'stranger' ? { rep: {}, k: 0, king: 0, ash: 0 } : null); s.arrest = null; if (s.w) delete s.w.hb; // ni la bande, ni l'ouvrage en cours
  for (const d of s.domains) if (d.owner === from) d.owner = to;
}

function scan(s) { // une fois par seconde : qui voit le héros ?
  const S = soc(s), p = getNpc(s, s.playerIdx, P), guards = [], folk = [], pr = roomAt(p.gridX, p.gridY), here = pr && pr.in ? pr : null;
  const o = reputeOf(s, 'o'), respect = o.e >= 30 || o.c >= 60 || (S.ash | 0) >= 3;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, N), f = n.bitFlags;
    if (!(f & FL.ALIVE) || f & FL.BEAST) continue;
    const d = Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY)); if (d > 10) continue;
    const e = s.ext[i] || E0;
    if (f & FL.HOSTILE) { if (respect && s.ext[i] && !e.follow && n.level <= p.level + 3) s.ext[i].calm = Math.max(e.calm | 0, s.tick + 40); continue; } // les hors-la-loi le respectent ou le craignent : ils le laissent passer
    if (n.faction !== 1 || f & (FL.ASLEEP | FL.COMBAT | FL.FLEE) || (n.ageLife & 7) < 3 || inParty(s, i)) continue;
    const rt = s.rt && s.rt[i], rm = roomAt(n.gridX, n.gridY), inside = (rt && rt.in) || (rm && rm.in);
    if (here ? rm !== here : inside) continue; // un mur entre eux
    if (e.town !== undefined && d <= 8) S.seen[e.town] = s.day;
    if (cls(n, e) === 0) { if (d <= LAW.see) guards.push(i); } else if (d <= ASH.see && !here) folk.push(i);
  }
  stepRepute(s);
  stepJustice(s, guards);
  stepDread(s, folk);
  const H = homeOf(s);
  if (H && H.sp >= 0 && H.seen !== s.day && isHome(s)) { H.seen = s.day; H.back = Math.max(H.back | 0, s.day - H.last); s.events.push({ t: 'home', mood: H.mood, meal: H.meal, fire: H.fire, away: H.back, tick: s.tick }); H.last = s.day; }
  if (S.jail && s.day >= S.jail.until && s.minute >= 360) jailChoose(s, 'out'); // peine purgée en dormant sur la paillasse : on le relâche
}

// À chaque pas de simulation (clk = retour de stepClockAndWeather.tick : 0 rien, 1 minute, 2 nouveau jour).
export function stepSociety(s, clk) {
  if (s.playerIdx < 0) return;
  if (s.tick % 10 === 0 && !s.combat) scan(s);
  if (clk && s.minute % 60 === 0) { stepHousehold(s); stepManhunt(s); }
}

// À chaque aube. Retourne { rumors, wanted, mood, terror, stage, gone }.
export function stepSocietyDay(s) {
  if (s.playerIdx < 0) return null;
  s._hitDay = {};
  const rumors = stepReputeDay(s), wanted = stepJusticeDay(s), mood = stepHouseholdDay(s), a = stepAshesDay(s);
  return { rumors, wanted, mood, terror: a.terror, stage: a.stage, gone: a.gone };
}
