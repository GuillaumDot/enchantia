// www/src/circle.js — La magie du Cercle (pur, headless) : rare, risquée, liée aux éléments physiques. Pas de mana, pas de sort
// lancé du bout des doigts : on trace un cercle au sol, là où l'on se tient, avec ce que la terre a donné (charbon, sel, cuivre,
// belladone, os, argent). Six cercles, un par élément. Chaque tracé peut se retourner contre son auteur (contrecoup), moins
// souvent à mesure que la discipline Cercle grandit et que le rituel est rodé. Un cercle blesse et repousse, il n'achève pas.
// Comme une arme, un rituel évolue par son usage réel (evolveSpell) jusqu'à recevoir un nom.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { evolveSpell } from './progression.js';
import { discLevel, D } from './disciplines.js';
import { feat, featCount } from './feats.js';
import { foes } from './relations.js';
import { tameKind } from './fauna.js';
import { jobFx } from './knack_jobs.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
const C = (fr, lvl, need, does) => Object.freeze({ fr, lvl, need, does });
export const CIRCLES = Object.freeze({
  fire: C('Cercle de braise', 1, { ore_coal: 1, ember_root: 1 }, 'Brûle les ennemis du cercle ; réchauffe les tiens'),
  frost: C('Cercle de givre', 10, { salt: 1, moss: 1 }, 'Transit les ennemis : leur souffle se brise'),
  storm: C('Cercle d\'orage', 20, { ore_copper: 1, feather: 1 }, 'Foudroie : les ennemis perdent leur élan (PA)'),
  poison: C('Cercle de miasme', 30, { nightshade: 1, gall: 1 }, 'Empoisonne l\'air : la main des ennemis tremble'),
  blood: C('Cercle de sang', 40, { bones: 1, meat: 1 }, 'Referme les plaies des tiens, au prix de ton sang'),
  light: C('Cercle d\'aube', 50, { ore_silver: 1, saffron: 1 }, 'Chasse la peur des tiens ; bêtes et rôdeurs décrochent')
});
export const RITE = Object.freeze({ radius: 3, ap: 3, risk: 45, floor: 5, perStage: 5, back: 0.12, base: 10, streak: 3, name: 3 });
const ELEMS = Object.keys(CIRCLES);
const NAMES = { fire: ['Braise-Mère', 'Souffle du Fourneau', 'Rouge-Gorge', 'L\'Âtre Errant'], frost: ['Morsure Blanche', 'Sommeil d\'Hiver', 'Verre-Froid', 'La Trêve'],
  storm: ['Voix du Ciel', 'Clou d\'Orage', 'Grand Fracas', 'L\'Éclair Tenu'], poison: ['Haleine des Marais', 'Vert Silence', 'Lente Fin', 'La Mauvaise Brume'],
  blood: ['Dette Rouge', 'Sang Rendu', 'Le Prix', 'Veine Ouverte'], light: ['Premier Matin', 'Lampe des Perdus', 'Aube Tenace', 'Le Jour Promis'] };
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

export const riteOf = (s, i, elem) => (s.ext[i] && s.ext[i].spells && s.ext[i].spells['circle_' + elem]) || { stage: 0, xp: 0 };
export const riteName = (elem, sp) => (sp && sp.nm ? NAMES[elem][(sp.nm - 1) & 3] : '');
// Risque de contrecoup (%) : 45 au départ, −1 tous les 2 niveaux de Cercle, −5 par stade du rituel, jamais sous 5.
export const backlash = (s, i, elem) => Math.max(RITE.floor, RITE.risk - (discLevel(s, i, D.CERCLE) >> 1) - RITE.perStage * riteOf(s, i, elem).stage + jobFx(s, i, 'rite', 'risk')); // main sûre ou tremblante (knack_jobs.js)
export const ritePower = (s, i, elem) => Math.round(RITE.base * (1 + discLevel(s, i, D.CERCLE) / 100) * (1 + 0.25 * riteOf(s, i, elem).stage) * (1 + jobFx(s, i, 'rite', 'pow') / 100));

// Ce qu'il faut pour tracer : { ok, why: 'level' | 'materials' | 'ap' | '', lvl, rows, risk, power }
export function ritePlan(s, i, elem) {
  const c = CIRCLES[elem], inv = ext(s, i).inv, cb = s.combat; if (!c) return { ok: false, why: 'unknown' };
  const rows = Object.keys(c.need).map((k) => ({ k, need: c.need[k], have: inv[k] | 0, ok: (inv[k] | 0) >= c.need[k] })), slot = cb ? Array.prototype.indexOf.call(cb.slots, i) : -1;
  const why = discLevel(s, i, D.CERCLE) < c.lvl ? 'level' : rows.some((r) => !r.ok) ? 'materials' : cb && (cb.slots[cb.turn] !== i || cb.ap[slot] < RITE.ap) ? 'ap' : '';
  return { ok: !why, why, lvl: c.lvl, rows, risk: backlash(s, i, elem), power: ritePower(s, i, elem) };
}

// Trace le cercle `elem` autour de i. { ok, back (contrecoup), hit (touchés), text }
export function castCircle(s, i, elem) {
  const p = ritePlan(s, i, elem), c = CIRCLES[elem], e = ext(s, i); if (!p.ok) return { ok: false, reason: p.why, text: p.why === 'level' ? `Il te faut Cercle ${p.lvl}.` : p.why === 'ap' ? 'Pas maintenant.' : 'Il te manque de quoi tracer.' };
  for (const k in c.need) e.inv[k] -= c.need[k];
  const cb = s.combat, me = getNpc(s, i, N), key = 'circle_' + elem, pow = p.power;
  if (cb) cb.ap[Array.prototype.indexOf.call(cb.slots, i)] -= RITE.ap;
  if (s.rng() * 100 < p.risk) { // contrecoup : le cercle se referme sur celui qui l'a tracé
    const d = Math.max(1, Math.round(me.maxHp * RITE.back));
    setNpc(s, i, { hp: Math.max(1, me.hp - d), fatigue: Math.min(255, me.fatigue + 40) }); e.rq = 0;
    s.events.push({ t: 'ritual', idx: i, elem, ok: false, dmg: d, tick: s.tick });
    return { ok: true, back: true, hit: 0, text: `Le ${c.fr.toLowerCase()} se referme sur toi : −${d} PV.` };
  }
  let hit = 0;
  for (let j = 0; j < s.npcCount; j++) {
    if (j === i) continue;
    const o = getNpc(s, j, O); if (!(o.bitFlags & FL.ALIVE) || cheb(o, me) > RITE.radius) continue;
    const x = s.ext[j] || {}, ally = !!x.follow, foe = !ally && (foes(s, i, j) || !!(o.bitFlags & FL.HOSTILE) || (!!(o.bitFlags & FL.BEAST) && !tameKind(x) && !x.tamed && (o.beastVar & 3) !== 3));
    if (ally && elem === 'fire') setNpc(s, j, { cold: Math.max(0, o.cold - 80) });
    if (ally && elem === 'blood') setNpc(s, j, { hp: Math.min(o.maxHp, o.hp + pow * 2), injuryFlags: o.injuryFlags & ~32 });
    if (ally && elem === 'light') setNpc(s, j, { moral: Math.min(255, o.moral + 30), dread: Math.max(0, o.dread - 40) });
    if (!foe || elem === 'blood') continue;
    hit++; evolveSpell(s, i, key, j);
    if (elem === 'fire') setNpc(s, j, { hp: Math.max(1, o.hp - pow) });
    else if (elem === 'frost') setNpc(s, j, { hp: Math.max(1, o.hp - (pow >> 1)), fatigue: Math.min(255, o.fatigue + 70) });
    else if (elem === 'storm') { setNpc(s, j, { hp: Math.max(1, o.hp - (pow >> 1)) }); if (cb) { const k = Array.prototype.indexOf.call(cb.slots, j); if (k >= 0) cb.ap[k] = Math.max(0, cb.ap[k] - 3); } }
    else if (elem === 'poison') setNpc(s, j, { hp: Math.max(1, o.hp - (pow >> 2)), intox: Math.min(255, o.intox + 90) });
    else if (!cb) { (s.ext[j] || (s.ext[j] = ext(s, j))).calm = s.tick + 900; setNpc(s, j, { bitFlags: o.bitFlags | FL.FLEE }); }
  }
  if (elem === 'fire') setNpc(s, i, { cold: Math.max(0, me.cold - 80) });
  if (elem === 'blood') { const d = Math.max(1, Math.round(me.maxHp * 0.1)); setNpc(s, i, { hp: Math.max(1, me.hp - d) }); evolveSpell(s, i, key, i); }
  if (elem === 'light') { setNpc(s, i, { moral: Math.min(255, me.moral + 30), dread: Math.max(0, me.dread - 40) }); if (!hit) evolveSpell(s, i, key, i); }
  const sp = e.spells[key] || (e.spells[key] = { stage: 0, xp: 0 });
  if (!sp.nm && sp.stage >= RITE.name) { sp.nm = 1 + ((hash2D(i, ELEMS.indexOf(elem), s.seed) >>> 0) & 3); s.events.push({ t: 'ritual_named', idx: i, elem, name: riteName(elem, sp), tick: s.tick }); }
  e.rq = (e.rq | 0) + 1; e.rc = (e.rc | 0) | (1 << ELEMS.indexOf(elem));
  if (e.rq >= RITE.streak) feat(s, i, D.CERCLE, 0);
  let n = 0; for (let b = e.rc; b; b >>= 1) n += b & 1; featCount(s, i, D.CERCLE, n);
  s.events.push({ t: 'ritual', idx: i, elem, ok: true, hit, tick: s.tick });
  return { ok: true, back: false, hit, text: `${riteName(elem, sp) || c.fr} : ${hit ? hit + ' touché' + (hit > 1 ? 's' : '') : 'le cercle tient'}.` };
}
