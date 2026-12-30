// www/src/power_lines.js — Ce qui se dit et s'écrit des puissances (pur, 0 DOM/Three/aléa). Une nouvelle de ce domaine est un seul genre de
// tidings, 'pw', dont le premier argument est un code (PN) : elle naît dans un lieu, voyage avec les rouliers et les lettres, et chacun ne la sait
// que quand elle arrive. herald la fait naître ; powerFact la raconte (tid_say.factLine.more) ; SAY reçoit les phrases des modules du domaine.
import { birth } from './tidings.js';
import { placeName } from './repute.js';
import { SITES } from './settle_sites.js';
import { placeOf, placeTo } from './causes.js';
import { CAMP_FR } from './power.js';

export const PN = Object.freeze({ strike: 1, settle: 2, patron: 3, decree: 4, clan: 5, embargo: 6, open: 7, block: 8, corner: 9, hire: 10, claim: 11, ultimatum: 12, war: 13, peace: 14, ally: 15, perjury: 16,
  hostage: 17, freed: 18, slain: 19, spy: 20, vassal: 21, yield: 22, forged: 23, tribute: 24, king: 25, lord: 26, side: 27, march: 28, unpaid: 29, brig: 30, turn: 31, raid: 32, bought: 33 });
export const nm = placeName, of = (id) => placeOf(placeName(id)), at = (id) => placeTo(placeName(id)), // « de la Mine du Corbeau », « au Camp des Haches » (causes.js)
  cap = (x) => (x ? x[0].toUpperCase() + x.slice(1) : '');
export const vb = (id, one, many) => (/^Les /.test(nm(id)) ? many : one); // « Les Cendres » s'accorde au pluriel
export const folk = (id) => 'les ' + (CAMP_FR[(SITES[id - 100] || {}).kind] || 'gens') + ' ' + of(id); // « les bûcherons du Camp des Haches »

// Une nouvelle naît au lieu `place` : code PN, arguments (numéros de puissances, bien…), gravité lv 0 | 1 | 2.
export function herald(s, code, args, place, lv = 1) { return s.w && place >= 0 ? birth(s, 'pw', { at: place, lv, a: [code, ...args], u: `pw:${code}:${args.join('.')}:${s.day}` }) : null; }

herald.about = (a, id) => a[1] === id || (a[2] === id && a[0] !== PN.decree && a[0] !== PN.lord); // la nouvelle parle-t-elle de ce lieu ?

export const SAY = {
  [PN.strike]: (s, a) => `${cap(folk(a[1]))} se sont croisé les bras : ${nm(a[2])} ne les ${vb(a[2], 'paie', 'paient')} plus assez.`,
  [PN.settle]: (s, a) => `${cap(folk(a[1]))} ont repris le travail. ${nm(a[2])} ${vb(a[2], 'a', 'ont')} cédé.`,
  [PN.patron]: (s, a) => `${cap(folk(a[1]))} travaillent maintenant pour ${nm(a[2])}${a[3] >= 0 ? `, plus pour ${nm(a[3])}` : ''}.`
};
// La phrase d'une nouvelle 'pw' ('' pour toute autre sorte).
export function powerFact(s, t, place = -1) { if (t.k !== 'pw') return ''; const f = SAY[t.a[0]]; return f ? f(s, t.a, place, t) : ''; }
