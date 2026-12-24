// www/src/interact_beast.js — Animaux et compagnons (pur, headless) : observer, amadouer, apprivoiser, nourrir, caresser, tours, suite du groupe.
// Kenshi : un loup nourri devient un chien-loup fidèle ; les recrues et bêtes apprivoisées suivent le joueur et se battent à ses côtés.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { updateFieldGuide } from './explore.js';
import { stepSquad } from './squad.js';
import { tameInfo, feedWild, feedPet, petBeast, doTrick, foodFr } from './taming.js';
import { RATION, barnOf, deliverHay } from './fodder.js';
import { faunaOf, faunaName } from './fauna.js'; import { steedMenu, steedUse } from './steed.js'; import { aimAt, PRIO } from './act_rank.js'; import { isThreat } from './threat.js'; import { canShoo, shooBeast } from './interact_more.js';

const FL = MATH_CAPS.FLAGS, N = {};
const PET = ['Croc', 'Brume', 'Cendre', 'Givre', 'Suie', 'Orage'];
const SHOO = [{ k: 'shoo', label: 'La chasser d\'un cri' }];
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });

// Bête ou recrue qui ne doit pas déclencher d'embuscade : compagnon, apprivoisée, ou repue depuis peu.
export function isCalm(s, i) { const e = s.ext[i]; return !!e && !!(e.follow || e.tamed || e.calm > s.tick || (isCalm.band && isCalm.band(s, i))); } // isCalm.band : un frère de la bande du héros (band_talk.js)

export const petName = (n) => PET[(n.entityId | 0) % PET.length];

// À observer : le cerf, et toute espèce à fiche qui fuit ou reste sur ses gardes, tant qu'elle manque au bestiaire. Celle qui menace, on ne la contemple pas.
function toWatch(s, i, n, e) {
  if (e.boss || e.tamed || (e.kind ? !faunaOf.shy(e) : (n.beastVar & 3) !== 3)) return false;
  return !updateFieldGuide.has(s, e.kind ? 'fauna' : 'beast', e.kind || 'stag') && !isThreat(n, s, i);
}

// Action animale la plus pertinente (≤ 3 cases pour nourrir, ≤ 4 pour un cerf, ≤ 1 pour un compagnon). Goûts et stades : taming.js.
// Bête sauvage qu'on peut amadouer : menu Attaquer, puis Amadouer / Apprivoiser (au-delà du contact, Attaquer y court : interact_fx).
export function findBeastAction(s, p) {
  if (s.combat) return null;
  const meat = (ext(s, s.playerIdx).inv.meat | 0) > 0, hay = (ext(s, s.playerIdx).inv.hay | 0) > 0;
  let best = null, bd = 99;
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N), f = n.bitFlags;
    if (!(f & FL.BEAST) || !(f & FL.ALIVE) || f & FL.CARCASS) continue;
    const d = cheb(n, p), e = s.ext[i] || {}, x = d <= 4 ? tameInfo(s, i) : null;
    let it = e.kind === 'horse' ? steedMenu(s, i, d) : null; // cheval à prendre par la bride, à monter, à vendre (steed.js)
    if (it) {} else if (e.tamed && d <= 1) {
      const menu = [{ k: 'pet', label: 'Caresser' }];
      if (x && x.food) menu.push({ k: 'feed', label: `Nourrir (${foodFr(x.food)})` });
      if (x && e.tamed >= 2) menu.push({ k: 'trick', label: x.T.order });
      if (findBeastAction.more) menu.push(...findBeastAction.more(s, i)); // selon l'espèce : bâton, chasse, pêche, la rassurer (pet_menu.js)
      menu.push(e.follow && e.order !== 'hold' ? { k: 'stay', label: 'Pas bouger !' } : { k: 'come', label: 'Au pied !' });
      it = { sub: 'pet', label: 'Caresser ' + petName(n), menu };
    } else if (!e.tamed && x && (x.food || (meat && x.kind !== 'stag')) && d <= (x.kind === 'stag' ? 4 : 3)) {
      const tame = x.food && x.skilled ? [{ k: 'tame', label: `Apprivoiser (${foodFr(x.food)})` }] : [{ k: 'lure', label: x.food ? `Amadouer (${foodFr(x.food)})` : 'Lancer de la viande' }];
      it = { sub: 'attack', label: 'Attaquer …', menu: [{ k: 'attack', label: 'Attaquer' }].concat(tame, canShoo(s, i, d) ? SHOO : []) }; // bête sauvage : Attaquer d'abord, Amadouer ensuite (Guigui, 2026-12-17), la chasser d'un cri
    } else if (hay && d <= 1 && RATION[e.kind] && !e.tamed) { // bête domestique : un peu de foin, ou toute la botte à la grange de son bourg
      const b = barnOf(s, e); it = { sub: 'feed', label: 'Donner du foin', menu: [{ k: 'hay', label: 'Donner du foin' }].concat(b >= 0 ? [{ k: 'barn', label: 'Déposer le foin à la grange' }] : []) };
    } else if (d <= 4 && toWatch(s, i, getNpc(s, i, N), e)) { // à trois pas, observer n'ôte ni l'attaque ni le cri (le gibier qui fuit n'a que l'observation, comme le cerf)
      it = { sub: 'observe', label: 'Observer ' + (e.kind ? faunaName.le(e.kind) : 'le cerf'), menu: [{ k: 'observe', label: 'Observer' }].concat(d <= 3 && canShoo(s, i, d) ? [{ k: 'attack', label: 'Attaquer' }, ...SHOO] : []) };
    }
    else if (d <= 3 && canShoo(s, i, d)) { // rien à lui offrir : l'attaquer ou la chasser ; elle passe avant le reste si elle menace, après tout si elle ne fait que passer
      it = { sub: 'attack', label: 'Attaquer …', menu: [{ k: 'attack', label: 'Attaquer' }].concat(SHOO) }; if (!isThreat(getNpc(s, i, N), s, i)) it.tier = PRIO.world;
    }
    const a = it ? aimAt(p, n.gridX, n.gridY) : 99; if (a < bd) { bd = a; best = Object.assign(it, { kind: 'beast', idx: i, dist: d }); } // la bête visée (act_rank.js)
  }
  return best;
}

const heart = (s, i, r) => (useBeast.heart && r && r.ok ? useBeast.heart(s, i, r) : r); // ce qu'on lit sur la bête : peur, affection, fierté (beast_heart.js)
export function useBeast(s, idx, it, opt) {
  const i = it.idx, n = getNpc(s, i, N), e = ext(s, i), o = opt || it.menu[0].k;
  if (!(n.bitFlags & FL.ALIVE)) return { ok: false, text: 'Trop tard.' };
  const mo = useBeast.more && useBeast.more(s, idx, i, o); if (mo) return mo;
  if (o === 'shoo') return shooBeast(s, idx, i);
  if (it.sub === 'steed') return steedUse(s, i, o);
  if (o === 'observe') { // le savoir du chasseur, le même qu'au Livre
    const g = updateFieldGuide.of(s, i); if (!g) return { ok: false, text: 'Rien à en apprendre.' };
    updateFieldGuide(s, g[0], g[1]); return heart(s, i, { ok: true, text: `${updateFieldGuide.fr(g[0], g[1])} : ${updateFieldGuide.lore(g[0], g[1])} (Bestiaire)` });
  }
  if (o === 'lure' || o === 'tame') updateFieldGuide.see(s, i);
  if (o === 'lure' || o === 'tame') return heart(s, i, Object.assign(feedWild(s, idx, i), { clip: 'loot_chest' })); // goûts, métier requis, stades : taming.js
  if (o === 'feed') return heart(s, i, Object.assign(feedPet(s, idx, i), { clip: 'loot_chest' }));
  if (o === 'hay' || o === 'barn') { const me = ext(s, idx); if (!(me.inv.hay > 0)) return { ok: false, text: 'Plus de foin.' };
    if (o === 'barn') { const q = deliverHay(s, idx, barnOf(s, e)); return { ok: true, text: `${q} botte${q > 1 ? 's' : ''} de foin à la grange : l'hiver sera moins dur.`, clip: 'loot_chest' }; }
    me.inv.hay--; setNpc(s, i, { hunger: 0 }); return { ok: true, text: 'La bête mâche le foin, tranquille.', clip: 'loot_chest' }; }
  if (o === 'pet') return heart(s, i, Object.assign(petBeast(s, idx, i), { clip: 'loot_chest' }));
  if (o === 'trick') { const r = doTrick(s, idx, i); const w = s.settings.wp; if (r.x !== undefined && (!w || w.name === 'Piste')) s.settings.wp = { x: r.x, y: r.y, name: 'Piste' }; return r; } // la piste s'affiche à la boussole
  if (o === 'stay') { e.follow = 1; e.order = 'hold'; e.ax = n.gridX; e.ay = n.gridY; return { ok: true, text: `${petName(n)} se couche et t'attend.` }; }
  if (o === 'come') { e.follow = 1; e.order = 'follow'; return { ok: true, text: `${petName(n)} accourt.` }; }
  return { ok: false, text: '' };
}

// Par pas de simulation : les compagnons (ext.follow) appliquent leur ordre d'escouade (squad.js : suivre, tenir, aller à…).
export function stepCompanions(s) {
  if (s.settings.nap && !s.combat) return; // partie quittée ou pas encore reprise : tout le groupe dort (rest.dozeOff, rest_open.js)
  const nap = s.wt && s.wt.wait && s.wt.wait.slept, sn = s.wt && s.wt.mate && s.wt.mate.nap; // dormeurs du camp (npc_camp.js) : le vrai sommeil, jusqu'au départ ou à l'alerte ; le somme du jour (mate_answer.js)
  const L = [];
  for (let k = 0; k < s.ext.length; k++) { // jamais « for … in » sur s.ext à chaque pas : mille clés changées en texte coûtaient 0,15 ms, un dixième du pas
    const e = s.ext[k]; if (!e || !e.follow) continue;
    const f = getNpc(s, k, N).bitFlags; if (f & FL.ALIVE && !(f & FL.CARCASS) && k !== s.playerIdx) L.push(k); // les mêmes que squad.mates
    if (!(f & FL.ALIVE)) e.follow = 0; else if (f & (FL.ASLEEP | FL.FLEE) && !s.combat && !(((nap && nap[k]) || (sn && sn[k])) && !(f & FL.FLEE))) setNpc(s, k, { bitFlags: f & ~(FL.ASLEEP | FL.FLEE) }); // un compagnon ne dort pas debout
  }
  return stepSquad(s, L);
}
findBeastAction.more = null; useBeast.more = null; // pet_menu.installPetMenu
