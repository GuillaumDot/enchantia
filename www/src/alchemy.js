// www/src/alchemy.js — Les 480 préparations (pur, headless) : une plante (8) donne l'effet, un minéral (6) le règle, un organe
// prélevé (10) y ajoute sa vertu. 8 x 6 x 10 = 480 combinaisons, aucune écrite à la main : on les découvre en les distillant.
// Rien n'est gratuit : une cuve mal menée tourne (la discipline Remèdes fait la réussite et la puissance), et toute préparation
// charge le sang (l'ivresse, qui fait trembler la main au combat). Les effets durables vivent dans ext.buf (lus par mastery.js).
import { getNpc, setNpc } from './state.js';
import { discLevel, gainXp, D } from './disciplines.js';
import { featCount } from './feats.js';
import { jobFx } from './knack_jobs.js';

const P = (k, fr, form, fx, tox, does) => Object.freeze({ k, fr, form, fx, tox, does });
export const PLANTS = Object.freeze([P('sage', 'Sauge', 'Baume', 'heal', 6, 'referme les plaies'), P('nightshade', 'Belladone', 'Venin', 'venom', 22, 'enduit la lame : coups heureux plus fréquents'),
  P('yarrow', 'Achillée', 'Emplâtre', 'clot', 6, 'arrête le sang et soigne un peu'), P('mandrake', 'Mandragore', 'Somnifère', 'rest', 18, 'efface la fatigue'), P('moss', 'Mousse', 'Tisane', 'warm', 4, 'chasse le froid'),
  P('ember_root', 'Racine-braise', 'Élixir', 'ardor', 14, 'échauffe le sang : dégâts accrus'), P('saffron', 'Safran', 'Collyre', 'eye', 10, 'aiguise l\'œil : précision accrue'), P('wolfsbane', 'Aconit', 'Décoction', 'bark', 20, 'durcit la peau : coups reçus amortis')]);
const Mn = (k, fr, adj, pow, tox, dur, does) => Object.freeze({ k, fr, adj, pow, tox, dur, does });
export const MINERALS = Object.freeze([Mn('salt', 'Sel', 'salé', 1, 1, 1, 'se garde deux fois plus longtemps'), Mn('ore_coal', 'Charbon', 'filtré', 1, 0.5, 1, 'moitié moins toxique'), Mn('ore_iron', 'Limaille de fer', 'ferré', 1.2, 1, 1, 'puissance +20 %'),
  Mn('ore_copper', 'Vert-de-gris', 'cuivré', 1, 1.2, 1.5, 'effet moitié plus long'), Mn('ore_silver', 'Argent', 'argenté', 1.1, 0, 1, 'sans poison, puissance +10 %'), Mn('ore_gold', 'Or', 'doré', 1.5, 1.5, 1, 'puissance +50 %, toxique')]);
const O = (k, fr, suf, does) => Object.freeze({ k, fr, suf, does });
export const ORGANS = Object.freeze([O('fat', 'Graisse', 'à la graisse', 'réchauffe'), O('bones', 'Os', 'aux os pilés', 'rend 6 PV'), O('tusk', 'Défense', 'à la défense', 'dégâts +5 %'), O('antler', 'Bois de cerf', 'à la ramure', 'délasse'),
  O('heart', 'Cœur', 'au cœur', 'puissance +50 %'), O('scale', 'Écaille', 'à l\'écaille', 'amortit 4 %'), O('feather', 'Plume', 'à la plume', 'effet plus long'), O('egg', 'Œuf', 'à l\'œuf', 'nourrit'),
  O('fang', 'Croc', 'au croc', 'précision +3'), O('gall', 'Bile', 'à la bile', 'purge les poisons')]);
export const ALCH = Object.freeze({ total: 480, base: 12, dur: 1800, chance: 55, cap: 95, sick: 200, newXp: 10 });
const RAW = { sage: ['Sauge', 'herb'], nightshade: ['Belladone', 'herb'], yarrow: ['Achillée', 'herb'], mandrake: ['Mandragore', 'herb'], moss: ['Mousse', 'herb'], ember_root: ['Racine-braise', 'herb'], saffron: ['Safran', 'herb'],
  wolfsbane: ['Aconit', 'herb'], fang: ['Croc de loup', 'bones'], gall: ['Bile d\'ours', 'flask'], tusk: ['Défense de sanglier', 'bones'], antler: ['Bois de cerf', 'bones'], scale: ['Écaille de wyrm', 'hide'], heart: ['Cœur de wyrm', 'meat'] };
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });

export const prepId = (p, m, o) => p * 60 + m * 10 + o;
export const prepKey = (p, m, o) => `prep_${p}${m}${o}`;
export function prepOf(key) { // { p, m, o, id, plant, mineral, organ } ou null
  const x = /^prep_(\d)(\d)(\d)$/.exec(key); if (!x) return null;
  const p = +x[1], m = +x[2], o = +x[3]; if (p >= PLANTS.length || m >= MINERALS.length) return null;
  return { p, m, o, id: prepId(p, m, o), plant: PLANTS[p], mineral: MINERALS[m], organ: ORGANS[o] };
}
export const prepName = (p, m, o) => `${PLANTS[p].form} ${MINERALS[m].adj} ${ORGANS[o].suf}`;
export const knows = (s, i, id) => !!(s.ext[i] && s.ext[i].pk && s.ext[i].pk.includes(id));
export const knownCount = (s, i) => ((s.ext[i] && s.ext[i].pk) || []).length;

// Puissance, toxicité et durée d'une préparation distillée par un alchimiste de niveau L.
export function prepPower(p, m, o, L = 1) {
  const pl = PLANTS[p], mn = MINERALS[m], org = ORGANS[o];
  return { pow: Math.round((ALCH.base + p) * mn.pow * (org.k === 'heart' ? 1.5 : 1) * (1 + L / 200)), tox: org.k === 'gall' ? 0 : Math.round(pl.tox * mn.tox), dur: Math.round(ALCH.dur * mn.dur * (org.k === 'feather' ? 1.25 : 1)) };
}
export const brewChance = (s, i) => Math.max(5, Math.min(ALCH.cap, ALCH.chance + discLevel(s, i, D.REMEDES) + jobFx(s, i, 'mortar', 'brew'))); // la main de l'alchimiste (knack_jobs.js)

// Fiche d'un objet d'alchimie pour le Sac (inventory.itemInfo) : préparation ou ingrédient nouveau ; null sinon.
export function alchInfo(key) {
  if (RAW[key]) return { key, kind: 'material', label: RAW[key][0], icon: RAW[key][1], grams: 80, stats: { Usage: 'alchimie' } };
  const x = prepOf(key); if (!x) return null;
  const w = prepPower(x.p, x.m, x.o);
  return { key, kind: 'care', label: prepName(x.p, x.m, x.o), icon: 'potion', grams: 200, use: x.plant.fx === 'venom' ? 'Enduire' : 'Boire', stats: { Effet: x.plant.does, Puissance: w.pow, Toxicité: w.tox, Vertu: x.organ.does } };
}

// Distille plante p + minéral m + organe o. { ok, key, name, isNew, n } ; raté : { ok: false, reason: 'materials' | 'spoiled' }
export function brew(s, i, p, m, o) {
  const pl = PLANTS[p], mn = MINERALS[m], org = ORGANS[o], e = ext(s, i), inv = e.inv;
  if (!pl || !mn || !org) return { ok: false, reason: 'unknown' };
  if (!((inv[pl.k] | 0) > 0 && (inv[mn.k] | 0) > 0 && (inv[org.k] | 0) > 0)) return { ok: false, reason: 'materials' };
  inv[pl.k]--; inv[mn.k]--; inv[org.k]--;
  const n0 = getNpc(s, i);
  if (s.rng() * 100 >= brewChance(s, i)) { // la cuve tourne : ingrédients perdus, vapeurs respirées
    setNpc(s, i, { intox: Math.min(255, n0.intox + 6) }); gainXp(s, i, D.REMEDES, 4);
    return { ok: false, reason: 'spoiled' };
  }
  const key = prepKey(p, m, o), id = prepId(p, m, o), L = discLevel(s, i, D.REMEDES), n = L >= 50 ? 2 : 1, isNew = !knows(s, i, id);
  inv[key] = (inv[key] | 0) + n;
  (e.perish || (e.perish = {}))[key] = s.day + (mn.k === 'salt' ? 60 : 30);
  if (isNew) { (e.pk || (e.pk = [])).push(id); gainXp(s, i, D.REMEDES, ALCH.newXp); featCount(s, i, D.REMEDES, e.pk.length); }
  s.events.push({ t: 'crafted', idx: i, out: key, cat: 'potion', n: 1, tick: s.tick });
  return { ok: true, key, name: prepName(p, m, o), isNew, n };
}

// Boire (ou enduire sa lame de) la préparation `key`. { ok, text }
export function usePrep(s, i, key) {
  const x = prepOf(key), e = ext(s, i); if (!x || !((e.inv[key] | 0) > 0)) return { ok: false, reason: 'missing' };
  e.inv[key]--; if (!e.inv[key]) delete e.inv[key];
  const n = getNpc(s, i), w = prepPower(x.p, x.m, x.o, discLevel(s, i, D.REMEDES)), fx = x.plant.fx, org = x.organ.k, patch = {}, B = e.buf || (e.buf = {}), end = s.tick + w.dur;
  for (const k in B) if (B[k][1] <= s.tick) delete B[k];
  const buff = (k, v) => { B[k] = [Math.max(v, B[k] ? B[k][0] : 0), end]; };
  let hp = n.hp, fat = n.fatigue, cold = n.cold, tox = n.intox + w.tox, inj = n.injuryFlags;
  if (fx === 'heal') { hp += Math.round(w.pow * 1.5); inj &= ~32; } else if (fx === 'clot') { hp += w.pow >> 1; inj &= ~32; } else if (fx === 'rest') fat -= w.pow * 4; else if (fx === 'warm') cold -= w.pow * 4;
  else buff(fx, fx === 'ardor' ? w.pow : fx === 'venom' ? w.pow : w.pow >> 1);
  if (org === 'fat') cold -= 40; else if (org === 'bones') hp += 6; else if (org === 'tusk') buff('ardor', 5); else if (org === 'antler') fat -= 30; else if (org === 'scale') buff('bark', 4);
  else if (org === 'egg') patch.hunger = Math.max(0, n.hunger - 40); else if (org === 'fang') buff('eye', 3); else if (org === 'gall') tox = Math.max(0, n.intox - 60);
  if (tox > ALCH.sick) hp -= w.tox; // trop de préparations : le corps lâche
  if (!Object.keys(B).length) delete e.buf;
  setNpc(s, i, Object.assign(patch, { hp: Math.max(1, Math.min(n.maxHp, hp)), fatigue: Math.max(0, Math.min(255, fat)), cold: Math.max(0, Math.min(255, cold)), intox: Math.max(0, Math.min(255, tox)), injuryFlags: inj }));
  s.events.push({ t: 'use', idx: i, key, tick: s.tick });
  return { ok: true, key, text: `${prepName(x.p, x.m, x.o)} : ${x.plant.does}` + (tox > ALCH.sick ? ' — ton sang est saturé, tu vacilles.' : w.tox >= 15 ? ' — le goût est âcre.' : '.') };
}
