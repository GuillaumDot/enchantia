// www/src/laws.js — Les lois de chaque bourg (pur, 0 DOM/Three/aléa). Pas de loi tombée du ciel : chaque bourg a la sienne, et elle vient
// de quelqu'un. Sans seigneur, la coutume du royaume (CUSTOM, ce que valait déjà repute.DEEDS). Le maire la tient selon son tempérament,
// son âme (soul.js) et son dessein (ambition_mayor.js) : le sanguin punit les rixes, le pieux la sorcellerie et le blasphème, le doux
// ferme les yeux, l'avare fait tout payer, le cruel pend les voleurs, le juste jamais. Le roi y ajoute ses édits, sauf chez le maire
// qui lui tient tête : le tyran durcit tout, le roi aimé adoucit, la purge laisse les lames au clair. La bête sauvage n'est à personne :
// la chasser n'est jamais un crime ; celle qui a un maître (étable, attelage, bête apprivoisée), si. Les
// circonstances aussi : des brigands aux portes amènent le couvre-feu, le port tolère les rixes des quais. Chaque aube, le code de
// chaque bourg est relu ; ce qui change est proclamé (événement 'edict', le maire le cloue au panneau). Une peine = une gravité de
// justice.js : 0 permis, 1 amende, 2 geôle, 3 tête mise à prix, 4 la corde. La même loi vaut pour le héros (repute.known.law) et pour
// les habitants (law_npc.js). Sauvegardé : s.w.lw = { bourg: [code, entityId du seigneur, jour] } (quelques dizaines d'octets).
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { traitsOf } from './hero_traits.js';
import { mayorOf } from './mayor.js';
import { CROWN, kingOf } from './crown.js';
import { KING_AIM } from './ambition_king.js';
import { MAYOR_AIM } from './ambition_mayor.js';
import { needsOf } from './world_quests.js';
import { soulOf, SOUL } from './soul.js';
import { DEEDS } from './repute.js';

const N = {};
export const LAWS = Object.freeze(['blood', 'theft', 'brawl', 'blade', 'curfew', 'stock', 'magic', 'faith']); // l'ordre est sauvegardé (3 bits par loi)
export const LAW_FR = Object.freeze({ blood: 'Le sang versé', theft: 'Le vol', brawl: 'Les rixes', blade: 'Lame au clair dans l\'enceinte', curfew: 'Le couvre-feu',
  stock: 'La bête d\'autrui', magic: 'La sorcellerie', faith: 'Le blasphème' });
export const PEN_FR = Object.freeze(['permis', 'amende', 'geôle', 'tête mise à prix', 'la corde']);
export const CUSTOM = Object.freeze({ blood: 3, theft: 2, brawl: 1, blade: 1, curfew: 0, stock: 2, magic: 1, faith: 3 }); // coutume du royaume
export const DEED_LAW = Object.freeze({ slay_civil: 'blood', slay_guard: 'blood', theft: 'theft', theft_grave: 'theft', theft_crime: 'theft', theft_death: 'theft',
  break_in: 'theft', brawl: 'brawl', disorder: 'blade', curfew: 'curfew', slay_stock: 'stock', sorcery: 'magic', sacrilege: 'faith' }); // acte de repute.DEEDS -> loi
export const LIGHT = Object.freeze({ curfew: 1, sorcery: 1 }); // interdits sans mal : un cœur droit ferme les yeux (witness.stanceOf)
export const LAWC = Object.freeze({ night: [22 * 60, 5 * 60], greedy: 1.5, kind: 0.75, harsh: 1.5, soft: 0.6 });
export const WHY_FR = Object.freeze({ king_tyrant: 'le roi gouverne par la peur', king_beloved: 'le roi veut être aimé', king_closed: 'le roi ferme le royaume aux étrangers',
  king_purge: 'le roi veut des bras armés contre les brigands', king_cruel: 'le roi est sans pitié', king_just: 'le roi est juste',
  hot: 'le maire est sanguin', grim: 'le maire est sévère', proud: 'le maire ne souffre pas l\'insolence', wary: 'le maire se méfie de tout', soft: 'le maire est indulgent',
  pious: 'le maire est pieux', greedy: 'le maire fait tout payer', curious: 'le maire est curieux de magie', cruel: 'le maire est cruel', just: 'le maire est juste',
  expel: 'le maire chasse les indésirables', yield: 'le maire achète la paix aux brigands', band: 'des brigands rôdent', port: 'on se bat sur les quais', none: 'nul ne tient ce lieu' });
const HARD = { hot: { brawl: 1 }, grim: { curfew: 1, theft: 0 }, proud: { blade: 1 }, wary: { curfew: 1, blade: 1 } }, SOFT = { gentle: 1, jovial: 1, dreamy: 1 }, GREED = { greedy: 1, thrifty: 1, sly: 1 };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const TOWNS_LAW = SETTLEMENTS.filter((T) => T.r > 0 && T.kind !== 'cross');
const lwOf = (s) => (s.w ? s.w.lw || (s.w.lw = {}) : null);

// Le seigneur du bourg tn : { idx, k: 'king' | 'mayor' | '' }. Le roi tient son siège ; ailleurs le maire.
export function lordOf(s, tn) {
  const k = kingOf(s); if (tn === CROWN.seat && k >= 0) return { idx: k, k: 'king' };
  const m = mayorOf(s, tn); return m >= 0 ? { idx: m, k: 'mayor' } : { idx: -1, k: '' };
}

// Code du bourg T aujourd'hui, lu dans l'état du monde : { L: { loi: peine }, why: { loi: raison }, lord, greed }.
export function codeOf(s, T) {
  const L = { ...CUSTOM }, why = {}, R = s.w && s.w.rk, lord = lordOf(s, T.id), k = kingOf(s);
  const set = (key, v, w) => { v = clamp(v, 0, 4); if (v !== L[key]) { L[key] = v; why[key] = w; } };
  const ma = R && R.ma && R.ma[T.id] ? MAYOR_AIM[R.ma[T.id][0]] : '', ka = R && R.am ? KING_AIM[R.am[0]] : '';
  let greed = 1;
  if (k >= 0 && ma !== 'rebel') { // les édits du roi, sauf chez qui lui tient tête
    if (ka === 'tyrant') { set('theft', L.theft + 1, 'king_tyrant'); set('curfew', Math.max(L.curfew, 1), 'king_tyrant'); set('blade', 2, 'king_tyrant'); }
    else if (ka === 'beloved') { set('theft', L.theft - 1, 'king_beloved'); set('brawl', 0, 'king_beloved'); }
    else if (ka === 'closed') set('curfew', Math.max(L.curfew, 1), 'king_closed');
    else if (ka === 'purge') set('blade', 0, 'king_purge');
    const kv = soulOf(s, k); if (kv <= SOUL.cruel) set('blood', 4, 'king_cruel'); else if (kv >= SOUL.just && L.theft > 2) set('theft', 2, 'king_just');
  }
  if (lord.idx >= 0 && lord.k === 'mayor') { // le maire et son tempérament
    const t = traitsOf(s, lord.idx).temper.k, v = soulOf(s, lord.idx), H = HARD[t];
    if (H) for (const key in H) if (H[key]) set(key, Math.max(L[key], CUSTOM[key] + H[key], key === 'curfew' ? 1 : 0), t);
    if (SOFT[t]) { set('brawl', 0, 'soft'); set('blade', L.blade - 1, 'soft'); if (t === 'gentle') set('theft', L.theft - 1, 'soft'); }
    if (t === 'pious') { set('magic', 3, 'pious'); set('faith', 4, 'pious'); }
    if (t === 'curious') set('magic', 0, 'curious');
    if (GREED[t]) { greed = LAWC.greedy; set('theft', Math.min(L.theft, 2), 'greedy'); }
    if (v <= SOUL.cruel) { set('theft', L.theft + 1, 'cruel'); set('curfew', Math.max(L.curfew, 1), 'cruel'); set('blood', 4, 'cruel'); }
    else if (v >= SOUL.just) { set('theft', Math.min(L.theft, 2), 'just'); set('blood', Math.min(L.blood, 3), 'just'); greed = Math.min(greed, LAWC.kind); }
    if (ma === 'expel') set('curfew', 2, 'expel'); else if (ma === 'yield') { set('blade', 0, 'yield'); set('brawl', 0, 'yield'); }
  }
  if ((T.feat || []).includes('harbor')) set('brawl', L.brawl - 1, 'port');
  if (needsOf(s, T.id).some((d) => d.k === 'band')) set('curfew', Math.max(L.curfew, 1), 'band');
  if (lord.idx < 0 && k < 0) set('curfew', 0, 'none'); // personne pour faire la loi : la coutume, et rien de plus
  set('blood', Math.max(L.blood, 2), why.blood); set('theft', Math.max(L.theft, 1), why.theft);
  return { L, why, lord, greed };
}
export const pack = (L) => LAWS.reduce((c, key, j) => c + (L[key] << (3 * j)), 0);
export const unpack = (c) => Object.fromEntries(LAWS.map((key, j) => [key, (c >>> (3 * j)) & 7]));

// Peine de la loi key dans le lieu tn (bourg : son code d'aujourd'hui ; lieu-dit ou campagne : la coutume, sans couvre-feu).
export function lawOf(s, tn, key) {
  if (!(tn >= 0) || tn >= 100) return key === 'curfew' ? 0 : CUSTOM[key] | 0;
  const W = s.w && s.w.lw, o = W && W[tn]; if (o) return (o[0] >>> (3 * LAWS.indexOf(key))) & 7;
  const T = SETTLEMENTS[tn]; return T && T.r > 0 ? codeOf(s, T).L[key] : CUSTOM[key] | 0;
}
const greedOf = (s, tn) => { const T = SETTLEMENTS[tn]; return T && tn < 100 && T.r > 0 && s.w && s.w.rk ? codeOf(s, T).greed : 1; };

// Crochet repute.known.law : l'acte kind connu dans le lieu tn est jugé selon sa loi. Rend d tel quel ou une copie (gravité d[2], amende d[3]).
export function gradeLaw(s, kind, tn, d) {
  const key = DEED_LAW[kind]; if (!key || !(tn >= 0) || !s.w || !s.w.lw) return d;
  const lv = lawOf(s, tn, key), g = key === 'theft' ? (lv ? clamp(d[2] + lv - CUSTOM.theft, 1, 4) : 0) : lv, gr = d[3] && g ? greedOf(s, tn) : 1;
  if (g === d[2] && gr === 1) return d;
  const o = d.slice(); o[2] = g; o[3] = g ? Math.round(d[3] * gr * (g > d[2] ? LAWC.harsh : g < d[2] ? LAWC.soft : 1)) : 0;
  return o;
}

// Chaque aube : le code de chaque bourg est relu ; ce qui change est proclamé. Rend les édits [{ town, law, lvl, was, why, by }].
export function lawsDay(s) {
  const W = lwOf(s), out = []; if (!W) return out;
  for (const T of TOWNS_LAW) {
    const c = codeOf(s, T), code = pack(c.L), o = W[T.id], eid = c.lord.idx >= 0 ? getNpc(s, c.lord.idx, N).entityId : 0;
    if (o && o[0] !== code) {
      const was = unpack(o[0]);
      for (const key of LAWS) if (was[key] !== c.L[key]) { const e = { t: 'edict', town: T.id, law: key, lvl: c.L[key], was: was[key], why: c.why[key] || '', by: c.lord.idx, lord: c.lord.k, tick: s.tick }; s.events.push(e); out.push(e); }
    }
    if (!o || o[0] !== code || o[1] !== eid) W[T.id] = [code, eid, s.day];
  }
  return out;
}
// Vieille partie : la loi sur la chasse (0 ou 1) tenait la place de « La bête d'autrui » ; ni édit, ni dossier pour un gibier abattu.
lawsDay.amnesty = (s) => {
  const W = s.w && s.w.lw, j = 3 * LAWS.indexOf('stock'), S = s.soc; for (const id in W || {}) if (((W[id][0] >>> j) & 7) < CUSTOM.stock) W[id][0] = (W[id][0] & ~(7 << j)) | (CUSTOM.stock << j);
  if (!S) return s; const P = Object.keys(DEEDS).indexOf('poach'); for (const k of ['cr', 'sc']) if (S[k]) S[k] = S[k].filter((c) => c.k !== 'poach');
  if (S.ev) S.ev = S.ev.filter((e) => e[2] !== P); if (S.an) S.an = S.an.filter((a) => a[1] !== P);
  for (const t in S.wy || {}) if (S.wy[t] === 'poach') { delete S.wy[t]; if (S.law[t] && S.law[t][0] <= 1) S.law[t] = [0, 0, s.day, 0]; } return s;
};
export const nightNow = (s) => s.minute >= LAWC.night[0] || s.minute < LAWC.night[1];

// Les lois du bourg tn qui méritent d'être dites (ce qui s'écarte de la coutume, et ce qui n'est pas permis partout) : [{ key, lvl, was, fr, pen, why }].
export function lawList(s, tn, all = false) {
  const T = SETTLEMENTS[tn]; if (!T || tn >= 100 || !(T.r > 0)) return [];
  const c = codeOf(s, T), out = [];
  for (const key of LAWS) { const lv = lawOf(s, tn, key); if (all || lv !== CUSTOM[key] || (key === 'curfew' && lv)) out.push({ key, lvl: lv, was: CUSTOM[key], fr: LAW_FR[key], pen: PEN_FR[lv], why: WHY_FR[c.why[key]] || '' }); }
  return out;
}
// Une ligne : « Couvre-feu : amende (des brigands rôdent). »
export const lawLine = (x) => `${x.fr} : ${x.pen}${x.why ? ` (${x.why})` : ''}.`;
