// www/src/nemesis_fight.js — Ce qu'un combat du héros laisse dans les mémoires (pur) : qui a pris ses coups et s'en est tiré, qui l'a
// fait saigner, qui a fui (honteux, reconnaissant ou simplement filé selon son tempérament), qui s'est battu à ses côtés, qui il a
// sauvé en abattant son agresseur. Mémo transitoire s._nmf, ouvert à 'combat_start', fermé à 'combat_end' (nemesis.feedNemesis).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { inParty, foes } from './relations.js';

const FL = MATH_CAPS.FLAGS, N = {};
const alive = (s, i) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, N).bitFlags & FL.ALIVE);

function open(s) {
  const cb = s.combat, F = { foe: new Set(), hit: new Set(), hurt: new Set(), beside: new Set(), routed: new Set(), dead: new Set(), slain: new Set(), vic: {} };
  for (let k = 0; k < cb.n; k++) { const i = cb.slots[k]; if (!inParty(s, i) && foes(s, s.playerIdx, i)) F.foe.add(i); }
  return F;
}

// Suit un événement ; retourne le mémo en cours (ou celui qu'on vient de fermer, à 'combat_end'), sinon null.
export function fightOf(s, e) {
  if (e.t === 'combat_start' && s.combat && s.playerIdx >= 0) s._nmf = open(s);
  const F = s._nmf; if (!F) return null;
  if (e.t === 'hit' || e.t === 'miss') {
    const a = e.a, d = e.d, pa = inParty(s, a), pd = inParty(s, d);
    if (!pa && pd) F.foe.add(a); // il s'en est pris aux siens : il est du camp d'en face, même venu en cours de route
    if (pa && !pd) F.foe.add(d);
    if (pa && F.foe.has(d)) F.hit.add(d);
    if (e.t === 'hit' && d === s.playerIdx && !pa) F.hurt.add(a);
    if (!pa && !F.foe.has(a) && F.foe.has(d)) F.beside.add(a);
    if (F.foe.has(a) && !pd && !F.foe.has(d)) (F.vic[d] || (F.vic[d] = new Set())).add(a);
  } else if (e.t === 'rout' || (e.t === 'yield' && !inParty(s, e.idx) && inParty(s, e.to))) F.routed.add(e.idx); // en fuite, ou à genoux et épargné
  else if (e.t === 'death') { F.dead.add(e.idx); if (e.by >= 0 && inParty(s, e.by)) F.slain.add(e.idx); }
  else if (e.t === 'combat_end') { s._nmf = null; return F; }
  return F;
}

// Fin du combat : chacun retient ce qu'il a vécu face au héros. note(s, i, kind) vient de nemesis.js (pas d'import croisé).
export function closeFight(s, F, note, PROUD, MEEK, traitsOf) {
  let k = 0;
  for (const i of F.foe) {
    if (F.dead.has(i) || inParty(s, i) || !alive(s, i)) continue;
    let kind = '';
    if (F.routed.has(i)) { const t = traitsOf(s, i).temper.k; kind = MEEK.has(t) ? 'spared' : PROUD.has(t) ? 'humbled' : 'fled'; }
    else if (F.hit.has(i)) kind = 'struck';
    else if (F.hurt.has(i)) kind = 'wounded';
    else continue; // il n'a pas croisé le fer avec toi
    if (note(s, i, kind)) k++;
  }
  if (!alive(s, s.playerIdx)) return k;
  for (const i of F.beside) if (!F.foe.has(i) && !inParty(s, i) && alive(s, i) && note(s, i, 'beside')) k++;
  for (const v in F.vic) {
    const by = [...F.vic[v]], i = +v;
    if (by.some((a) => F.slain.has(a)) && by.every((a) => F.slain.has(a) || !alive(s, a)) && alive(s, i) && !inParty(s, i) && note(s, i, 'saved')) k++;
  }
  return k;
}
