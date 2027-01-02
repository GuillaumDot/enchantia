// www/src/groom.js — Cheveux et barbe qui poussent (pur). Chacun a sa coupe et sa barbe « de base », qui repoussent jour après jour
// tant que la lame ne passe pas : rasé de près, la barbe revient en une semaine, fournie en un mois ; une coupe courte devient
// hirsute en deux mois, longue en cinq. Les habitants s'entretiennent selon leur état (le roi et le marchand tous les deux jours,
// le paysan quand il y pense, le brigand et le mendiant jamais) : leur dernier passage de lame se déduit du jour et de leur
// entityId, rien n'est tiré ni sauvé. Le héros se rase, taille sa barbe ou coupe ses cheveux au feu de camp s'il a une lame
// (couteau, dague, scramasaxe) : ext.hg = { h: jour de la coupe, b: jour du rasage, hs: coupe gardée, bs: barbe gardée }.
import { getNpc } from './state.js';

const hs = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
// Jours entre deux passages de lame selon l'état : [cheveux, barbe] ; 0 = jamais.
export const HABIT = Object.freeze({ king: [21, 2], merchant: [21, 2], priest: [28, 3], scholar: [35, 5], guard: [30, 4], scout: [45, 10], smith: [40, 7], carter: [50, 10],
  farmer: [60, 12], hunter: [70, 21], wanderer: [60, 14], child: [45, 0], beggar: [0, 0], bandit: [0, 0], raider_bow: [0, 0], warlord: [90, 0], cultist: [0, 0] });
const BLADE = /^(knife|dagger|seax|razor)(_|$)/; // couteau d'outil (knife) ou forgé (knife_iron)

// Ce que devient une coupe, une barbe, après d jours sans lame.
export const hairNow = (base, d) => (base === 'crop' ? (d < 24 ? 'crop' : d < 80 ? 'short' : d < 160 ? 'wild' : 'long') : base === 'bob' ? (d < 120 ? 'bob' : 'long') : base === 'short' ? (d < 60 ? 'short' : d < 150 ? 'wild' : 'long') : base === 'wild' ? (d < 120 ? 'wild' : 'long') : base);
export const beardNow = (base, d) => (base === 'none' ? (d < 6 ? 'none' : d < 30 ? 'short' : 'full') : base === 'mustache' || base === 'goatee' ? (d < 20 ? base : d < 45 ? 'short' : 'full')
  : base === 'short' ? (d < 40 ? 'short' : 'full') : base);

// Jours depuis la dernière coupe et le dernier rasage : [cheveux, barbe].
export function groomDays(npc, e, day, role) {
  const g = e && e.hg, d = day | 0;
  if (g) return [Math.max(0, d - g.h), Math.max(0, d - g.b)];
  if (npc.bitFlags & 2) return [Math.max(0, d - 1), Math.max(0, d - 1)]; // héros : rien depuis le départ
  const [ph, pb] = HABIT[role] || HABIT.wanderer, id = npc.entityId | 0, f = (p, k) => (p ? (d + hs(id, k) % p) % p : 200 + hs(id, k) % 250);
  return [f(ph, 0x6a1), f(pb, 0x6a2)];
}

// Applique la pousse au look (appelé par deriveNpcLook avant wear.js). L.hd / L.bd : jours sans lame (fiche, paroles).
export function groomLook(L, npc, e, day) {
  const [dh, db] = groomDays(npc, e, day, L.role), g = e && e.hg;
  if (L.hair && L.hair.style) L.hair = { ...L.hair, style: hairNow((g && g.hs) || L.hair.style, dh) };
  if (!L.sex && L.role !== 'child') L.beard = beardNow((g && g.bs) || L.beard || 'none', db);
  L.hd = dh; L.bd = db;
  return L;
}

const blade = (e) => [e.gear && e.gear.weapon, ...Object.keys(e.inv || {}).filter((k) => e.inv[k] > 0)].some((k) => BLADE.test(k || ''));
const now = (s, i) => { const e = s.ext[i] || {}, k = e.look || {}, g = e.hg, n = getNpc(s, i, {}), [dh, db] = groomDays(n, e, s.day, 'wanderer');
  return { e, hair: hairNow((g && g.hs) || k.hair || 'short', dh), beard: e.sex & 1 ? 'none' : beardNow((g && g.bs) || k.beard || 'none', db), dh, db }; };

// Options du feu de camp : se raser, tailler sa barbe, se couper les cheveux (grisées sans lame).
export function groomMenu(s, i) {
  const c = now(s, i), off = !blade(c.e), w = off ? ' (il faut une lame)' : '', out = [];
  if (!(c.e.sex & 1) && (c.beard !== 'none' || c.db >= 2)) out.push({ k: 'groom_shave', label: 'Se raser' + w, off });
  if (c.beard !== 'none' && c.beard !== 'full') out.push({ k: 'groom_trim', label: 'Tailler sa barbe' + w, off });
  if (c.hair !== 'bald' && c.dh >= 20) out.push({ k: 'groom_cut', label: 'Se couper les cheveux' + w, off });
  return out;
}

// Passe la lame : rasé de près, barbe gardée telle qu'elle est, ou cheveux recoupés courts (ras et carré reviennent tels quels, les longs d'une femme gardent leur longueur).
export function groomAct(s, i, opt) {
  const c = now(s, i), e = c.e;
  if (!blade(e)) return { ok: false, text: 'Il te faut une lame : un couteau ou une dague.' };
  const g = e.hg || (e.hg = { h: 1, b: 1, hs: (e.look && e.look.hair) || 'short', bs: (e.look && e.look.beard) || 'none' });
  if (opt === 'groom_shave') { g.b = s.day; g.bs = 'none'; } else if (opt === 'groom_trim') { g.b = s.day; g.bs = c.beard; } else if (opt === 'groom_cut') { g.h = s.day; g.hs = /^(crop|bob)$/.test(g.hs) ? g.hs : /^(wild|long)$/.test(c.hair) && !(e.sex & 1) ? 'short' : c.hair; } else return { ok: false, text: '' };
  s.events.push({ t: 'groom', idx: i, what: opt.slice(6), tick: s.tick });
  return { ok: true, text: opt === 'groom_shave' ? 'Rasé de près, à la lame.' : opt === 'groom_trim' ? 'Barbe taillée.' : 'Cheveux recoupés.', clip: 'drink_potion' };
}
