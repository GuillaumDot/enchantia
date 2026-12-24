// www/src/zone_tale.js — Un fait de zone mis en mots (pur, 0 DOM/Three/aléa) : la même phrase sert au bandeau du témoin (zone_call.js) et à la
// nouvelle qui court de bourg en bourg (zone_say.zoneBorn, tid_say.factLine sorte 'zone'). Rien d'inventé : chaque mot vient de l'événement.
//   zoneTale(s, e)  -> { at (bourg qui le sait d'emblée), lv, u (clé), a } ou null : la nouvelle que fait naître l'événement e
//   taleLine(s, a)  -> la phrase ; a = [sorte (TALE), pays, …]
//   workAt(key)     « aux champs de Rochefer », « à la Mine du Corbeau » : le lieu de travail de clé key (farm_haul.farmPlaces)
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { MINES } from './settle_coron.js';
import { recOf, placeOf, placeTo } from './causes.js';
import { riverTowns } from './artery_river.js';
import { passesOf } from './zone_border.js';
import { foyerName } from './foyer.js';
import { inLand } from './zone_words.js';

export const TALE = Object.freeze({ STATE: 0, MOVE: 1, BOUNTY: 2, TROOP: 3, RAID: 4, HELD: 5, RIVER: 6, REPEL: 7, LEVY: 8, POST: 9, SKY: 10, ICE: 11, APEX: 12, THRONE: 13 });
const WHO = [['Des brigands', 1], ['Des hors-la-loi', 1], ['Des loups', 1], ['Un ours', 0], ['Des morts', 1], ['On', 0]], RANK = { band: 0, hold: 1, pack: 2, bear: 3, ghoul: 4 };
const nm = (id) => (SETTLEMENTS[id] ? SETTLEMENTS[id].name : 'ce pays'), cap = (t) => t[0].toUpperCase() + t.slice(1);
const kindOf = (s, e) => { const r = recOf(s, e.grp ?? e.g); return RANK[r ? r.k : e.kind] ?? 5; };

export function workAt(key) {
  const k = String(key || ''), t = k[0] === 's' ? SITES[+k.slice(1)] : k[0] === 'm' ? MINES.find((m) => m.key === k.slice(1)) : null;
  return t && t.name ? placeTo(t.name) : k[0] === 'f' && SETTLEMENTS[+k.slice(1).split('.')[0]] ? `aux champs ${placeOf(nm(+k.slice(1).split('.')[0]))}` : 'sur un chantier';
}

export function zoneTale(s, e) {
  const T = TALE, z = e.z, day = s.day, k = e.t === 'barge_iced' ? 'ice' : e.k, o = (at, lv, u, a) => (at === undefined ? null : { at, lv, u: `z:${k}:${u}`, a });
  switch (k) {
    case 'bounty': return o(e.town, 1, `${e.town}:${e.grp}:${e.on}`, [T.BOUNTY, z, e.town, e.on, e.rw, e.i ?? -1]);
    case 'raiders': return e.on === 'call' ? o(e.town, 1, `${e.town}:${e.grp}:0`, [T.TROOP, z, e.town, 0, e.n]) : e.on === 'home' ? o(e.town, 1, `${e.town}:${e.grp}:1:${day}`, [T.TROOP, z, e.town, e.won ? 1 : 2, e.pay]) : null; // l'issue ne se sait qu'au retour
    case 'raid': return e.live ? null : o(e.town, e.dead ? 1 : 0, `${e.key}:${day}`, [T.RAID, z, e.key, e.won, e.won ? e.dead : 0, kindOf(s, e)]); // devant le héros, rien n'est encore joué
    case 'occupied': return o(e.town, 1, `${e.key}:${day}:${e.on}`, [T.HELD, z, e.key, e.on, kindOf(s, e)]);
    case 'river': { const q = riverTowns((s.grid ? s.grid.seed : s.seed) >>> 0).find((r) => r.k === e.reach); return q ? o(q.T.id, e.on ? 1 : 0, `${e.reach}:${day}:${e.on}`, [T.RIVER, z, q.T.id, e.on]) : null; }
    case 'repel': { const p = passesOf()[e.p]; return p ? o(nearest(p.x, p.y), 0, `${z}:${day}`, [T.REPEL, z, e.p, kindOf(s, e)]) : null; }
    case 'levy': return o(e.town, 0, `${e.town}:${day}`, [T.LEVY, z, e.town]);
    case 'post': return o(e.town, 0, `${e.p}:${day}`, [T.POST, z, e.town, e.p, e.n]);
    case 'sky': { const t = SETTLEMENTS.find((q) => q.zone === z && q.r > 0); return t ? o(t.id, 0, `${z}:${day >> 2}`, [T.SKY, z]) : null; }
    case 'ice': return o(nearest(e.x, e.y), 0, `${day >> 3}`, [T.ICE, 0]);
    case 'pvp_apex': return e.how === 'dead' ? o(-1, 2, `dead:${day}`, [T.APEX, z]) : null; // personne ne vit là-bas : seuls le héros et les siens peuvent le raconter
    case 'pvp_throne': return e.who === 2 ? o(-1, 2, `${day}`, [T.THRONE, z]) : null;
    default: return null;
  }
}
function nearest(x, y) { let b = 0, bd = 1e9; for (const t of SETTLEMENTS) if (t.r > 0) { const d = Math.hypot(t.x - x, t.y - y) - t.r; if (d < bd) { bd = d; b = t.id; } } return b; }

const ART = { Camp: 'le ', Repaire: 'le ', Carrefour: 'le ', Cimetière: 'le ', Champ: 'le ', Hameau: 'le ', Domaine: 'le ', Marécage: 'le ', Tour: 'la ', Tanière: 'la ', Ferme: 'la ', Chapelle: 'la ', Mine: 'la ', Ruines: 'les ' };
const the = (n) => (ART[n.split(' ')[0]] || '') + n; // « le Camp des Loups-Gris »
const lair = (s, i) => (i >= 0 && s.w && s.w.zn && s.w.zn.f[i] ? foyerName(s, i) : '');
export function taleLine(s, a) {
  const T = TALE, [k, z, p, q, r, u] = a, W = (i) => WHO[i] || WHO[5], be = (i, one, many) => `${W(i)[0]} ${W(i)[1] ? many : one}`;
  switch (k) {
    case T.BOUNTY: { const l = lair(s, u); return q ? `${nm(p)} met une tête à prix : ${r} cuivres pour en finir avec ${l ? 'ceux qui tiennent ' + the(l) : 'ceux qui le saignent'}.` : `${cap(placeTo(nm(p)))}, la prime est décrochée : ceux qu'on visait ne sont plus là.`; }
    case T.TROOP: return q === 0 ? `${r} ${r > 1 ? 'hommes ont quitté' : 'homme a quitté'} ${nm(p)} l'arme à la main, pour finir ce que la prime promet.` : q === 1 ? `La troupe ${placeOf(nm(p))} est rentrée victorieuse${r > 0 ? ` : ${r} cuivres de prime` : ''}.` : `La troupe ${placeOf(nm(p))} est rentrée battue. On compte les absents.`;
    case T.RAID: return q ? `${be(u, 'a', 'ont')} frappé ${workAt(p)}${r ? ' : il y a un mort' : ', et tout pris'}.` : `${be(u, 'a', 'ont')} attaqué ${workAt(p)} : on a tenu bon.`;
    case T.HELD: return q ? `${be(r, 's\'est installé', 'se sont installés')} ${workAt(p)} : plus rien n'en sort.` : `La place est libre ${workAt(p)} : on y retourne travailler.`;
    case T.RIVER: return q ? `L'eau du Fleuve sent la mort ${placeTo(nm(p))} : on n'y mène plus boire les bêtes.` : `L'eau du Fleuve est redevenue claire ${placeTo(nm(p))}.`;
    case T.REPEL: { const P = passesOf()[p]; return P ? `${be(q, 'a voulu', 'ont voulu')} passer ${P.name} : les gardes ${W(q)[1] ? 'les ont' : 'l\'ont'} fait reculer.` : ''; }
    case T.LEVY: return `Les bandes ont pris leur part de la moisson ${placeOf(nm(p))}.`;
    case T.POST: { const P = passesOf()[q]; return P ? `${nm(p)} a envoyé ${r > 1 ? r + ' hommes' : 'un homme'} tenir ${P.name}.` : ''; }
    case T.SKY: return `Un ciel de suie pèse ${inLand(s, z)} : on tousse dès le matin.`;
    case T.ICE: return 'La glace a pris les barges du Fleuve. Leurs hommes sont rentrés à pied.';
    case T.APEX: return 'Le wyrm de la Citadelle est mort, sur l\'île d\'en face.';
    case T.THRONE: return 'Quelqu\'un s\'est assis sur le trône de la Citadelle, au-delà du Grand Pont.';
    default: return '';
  }
}
