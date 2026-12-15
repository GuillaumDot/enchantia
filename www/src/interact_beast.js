// www/src/interact_beast.js — Animaux et compagnons (pur, headless) : observer, amadouer/apprivoiser à la viande, caresser, suite du groupe.
// Kenshi : un loup nourri devient un chien-loup fidèle ; les recrues et bêtes apprivoisées suivent le joueur et se battent à ses côtés.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { updateFieldGuide } from './explore.js';
import { stepSquad } from './squad.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const KIND = ['wolf', 'boar', 'bear', 'stag'], FR = ['Loup', 'Sanglier', 'Ours', 'Cerf'];
const PET = ['Croc', 'Brume', 'Cendre', 'Givre', 'Suie', 'Orage'];
const LORE = ['chasse en meute, attaque à vue. Nourri de viande, il peut s\'attacher à toi.', 'charge tête baissée. Un morceau de viande le détourne un temps.',
  'puissant et solitaire. Évite-le, ou distrais-le avec de la viande.', 'fuit à l\'approche. Accroupis-toi pour l\'approcher et le chasser.'];
const CALM_T = [600, 240, 180, 0], NEED = [2, 3]; // ticks de calme après la viande ; repas pour apprivoiser (jeune / adulte)
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });

// Bête ou recrue qui ne doit pas déclencher d'embuscade : compagnon, apprivoisée, ou repue depuis peu.
export function isCalm(s, i) { const e = s.ext[i]; return !!e && !!(e.follow || e.tamed || e.calm > s.tick); }

export const petName = (n) => PET[(n.entityId | 0) % PET.length];

// Action animale la plus pertinente (≤ 3 cases pour la viande, ≤ 4 pour observer un cerf, ≤ 1 pour un compagnon).
export function findBeastAction(s, p) {
  if (s.combat) return null;
  const meat = (ext(s, s.playerIdx).inv.meat | 0) > 0;
  let best = null, bd = 99;
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N), f = n.bitFlags;
    if (!(f & FL.BEAST) || !(f & FL.ALIVE) || f & FL.CARCASS) continue;
    const d = cheb(n, p), v = n.beastVar & 3, e = s.ext[i] || {};
    let it = null;
    if (e.tamed && d <= 1) it = { sub: 'pet', label: 'Caresser ' + petName(n), menu: [{ k: 'pet', label: 'Caresser' }, e.follow && e.order !== 'hold' ? { k: 'stay', label: 'Pas bouger !' } : { k: 'come', label: 'Au pied !' }] };
    else if (!e.tamed && v !== 3 && meat && d <= 3) {
      const tame = v === 0 ? [{ k: 'tame', label: 'Apprivoiser (viande)' }] : [{ k: 'lure', label: 'Lancer de la viande' }];
      it = { sub: 'feed', label: tame[0].label, menu: d <= 1 ? tame.concat({ k: 'attack', label: 'Attaquer' }) : tame };
    } else if (v === 3 && !e.kind && d <= 4 && !(s.guide.beast & 8)) it = { sub: 'observe', label: 'Observer le cerf', menu: [{ k: 'observe', label: 'Observer' }] };
    if (it && d < bd) { bd = d; best = Object.assign(it, { kind: 'beast', idx: i, dist: d }); }
  }
  return best;
}

export function useBeast(s, idx, it, opt) {
  const i = it.idx, n = getNpc(s, i, N), v = n.beastVar & 3, e = ext(s, i), me = ext(s, idx), o = opt || it.menu[0].k;
  if (!(n.bitFlags & FL.ALIVE)) return { ok: false, text: 'Trop tard.' };
  if (o === 'observe' || o === 'lure' || o === 'tame') updateFieldGuide(s, 'beast', KIND[v]);
  if (o === 'observe') return { ok: true, text: `${FR[v]} : ${LORE[v]} (Bestiaire)` };
  if (o === 'lure' || o === 'tame') {
    if (!(me.inv.meat > 0)) return { ok: false, text: 'Il te faut de la viande.' };
    me.inv.meat--; e.calm = s.tick + CALM_T[v];
    setNpc(s, i, { hunger: 0 });
    if (o === 'lure') return { ok: true, text: `Le ${FR[v].toLowerCase()} se jette sur la viande et t'oublie un moment.`, clip: 'loot_chest' };
    e.tame = (e.tame | 0) + 1;
    const need = NEED[(n.stage | 0) > 0 ? 1 : 0];
    if (e.tame < need) return { ok: true, text: `Le loup dévore la viande et te fixe… encore ${need - e.tame} repas.`, clip: 'loot_chest' };
    e.tamed = 1; e.follow = 1;
    setNpc(s, i, { faction: 0, bitFlags: n.bitFlags & ~(FL.HOSTILE | FL.FLEE | FL.ASLEEP), loyalty: 200 });
    s.events.push({ t: 'tamed', idx: i, tick: s.tick });
    return { ok: true, text: `Le loup baisse la tête. ${petName(n)} te suivra désormais.`, clip: 'loot_chest' };
  }
  if (o === 'pet') { const p = getNpc(s, idx, P); setNpc(s, idx, { moral: Math.min(255, p.moral + 6) }); return { ok: true, text: `${petName(n)} remue la queue.`, clip: 'loot_chest' }; }
  if (o === 'stay') { e.follow = 1; e.order = 'hold'; e.ax = n.gridX; e.ay = n.gridY; return { ok: true, text: `${petName(n)} se couche et t'attend.` }; }
  if (o === 'come') { e.follow = 1; e.order = 'follow'; return { ok: true, text: `${petName(n)} accourt.` }; }
  return { ok: false, text: '' };
}

// Par pas de simulation : les compagnons (ext.follow) appliquent leur ordre d'escouade (squad.js : suivre, tenir, aller à…).
export function stepCompanions(s) {
  for (const k in s.ext) {
    const e = s.ext[k]; if (!e || !e.follow) continue;
    const f = getNpc(s, +k, N).bitFlags;
    if (!(f & FL.ALIVE)) e.follow = 0; else if (f & (FL.ASLEEP | FL.FLEE) && !s.combat) setNpc(s, +k, { bitFlags: f & ~(FL.ASLEEP | FL.FLEE) }); // un compagnon ne dort pas debout
  }
  return stepSquad(s);
}
stepCompanions.LORE = LORE;
