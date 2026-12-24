// www/src/zone_call.js — Ce qu'un fait de zone dit au héros, sur le moment (pur, 0 DOM/Three/aléa). Un foyer vidé à deux pas, le pont qui tombe
// devant lui, la prime qu'on affiche là où il se trouve : dit tout de suite, avec le bon motif, sans attendre l'heure (zone_ken.tell n'écrit plus
// que les nouvelles et l'état des pays). Ce qui se passe loin ne se dit pas : il l'apprendra des gens (zone_tale.js, zone_ken.js).
//   zoneCall(s, e) -> { l, p, snd: [son, volume], cry, x, y } ou null ; e : événement brut du cœur ('zone', et quelques autres du même domaine)
//     p : 3 à dire quoi qu'il arrive (à la fin du combat s'il se bat), 2 à dire s'il n'attend pas trop, 1 un détail de la vie alentour
//   zoneCall.lair(s, e)  la phrase d'un foyer qui change : son nom et son motif
import { getNpc } from './state.js';
import { surfX } from './under.js';
import { SETTLEMENTS } from './settlement.js';
import { zoneAt } from './biome.js';
import { FOYER } from './zone_state.js';
import { gapOf } from './bridge_state.js';
import { reachAt, riverTowns } from './artery_river.js';
import { mouthsOf } from './under_road.js';
import { placeOf, placeTo } from './causes.js';
import { GOOD_FR } from './economy.js';
import { changeLine, lairName } from './zone_words.js';
import { zoneTale, taleLine, workAt } from './zone_tale.js';

export const CALL = Object.freeze({ lair: 34, bridge: 60, work: 40, mouth: 24, folk: 14, town: 8 }); // jusqu'à combien de cases un foyer, un pont, un lieu de travail, une bouche, quelqu'un, un bourg (au-delà de ses murs) se voient ou s'entendent
const N = {}, B = {}, { GONE, WEAK, LIVE, REBUILD } = FOYER, seedOf = (s) => (s.grid ? s.grid.seed : s.seed) >>> 0, nm = (id) => (SETTLEMENTS[id] ? SETTLEMENTS[id].name : '');
const WHY = { // [état][motif] : un mot par cause (foyer.js : turn)
  [GONE]: { dead: 'plus personne pour le tenir', laid: 'les morts y reposent enfin', left: 'ils ont plié bagage, l\'endroit est vide', '': 'il n\'en reste rien' },
  [WEAK]: { looted: 'pillé, il n\'a plus de quoi tenir', losses: 'trop de morts, les survivants se terrent', raid: 'les gens du bourg l\'ont attaqué, ce qu\'il en reste se terre', laid: 'les morts se sont recouchés, pour quelques nuits', '': 'on lui a fait mal, il se terre' },
  [LIVE]: { held: 'ils ont pansé leurs plaies, les coups vont repartir', built: 'le voilà debout, c\'est de là que viendront les coups', rose: 'les morts s\'y relèvent', '': 'c\'est de là que viennent les coups' },
  [REBUILD]: { came: 'd\'autres s\'y installent', '': 'on y remue de nouveau' } };
const FELL = { feu: 'Le feu a mangé le pont : il s\'effondre.', crue: 'La crue emporte le pont !', 'héros': 'Le pont cède et tombe à l\'eau.', bandits: 'Le pont s\'effondre : on l\'a saboté.', usure: 'Vermoulu, le pont s\'écroule.', 'siège': 'Le pont tombe sous les coups.' };

const at = (s) => surfX.of(getNpc(s, s.playerIdx, N)), dist = (p, x, y) => Math.hypot(p.gridX - x, p.gridY - y);
const inTown = (p, id) => { const T = SETTLEMENTS[id]; return !!T && dist(p, T.x, T.y) <= T.r + CALL.town; };
zoneCall.lair = (s, e) => { const W = WHY[e.st] || {}, l = `${lairName(e.z, e.x, e.y, e.kind)}\u00a0: ${W[e.why] || W['']}.`; return l[0].toUpperCase() + l.slice(1); };

export function zoneCall(s, e) {
  if (s.playerIdx < 0) return null; const hero = s.playerIdx, p = at(s), pv = e.t === 'zone' && /^pvp_/.test(e.k) && zoneAt.pvp(seedOf(s), p.gridX, p.gridY), tale = () => { const t = zoneTale(s, e); return t ? taleLine(s, t.a) : ''; }, o = (l, pr, snd, x = p.gridX, y = p.gridY) => (l ? { l, p: pr, snd, x, y } : null);
  if (e.t !== 'zone') return small(s, e, p, hero, o);
  switch (e.k) {
    case 'turn': return o(changeLine(s, e), 2);
    case 'foyer': return e.by === hero || dist(p, e.x, e.y) <= CALL.lair ? o(zoneCall.lair(s, e), 3, e.st === GONE ? ['syn_season', 0.6] : e.st === WEAK ? ['syn_rumble', 0.3] : ['syn_horn', 0.35], e.x, e.y) : null;
    case 'bridge': { if (dist(p, e.x, e.y) > CALL.bridge) return null; const g = gapOf.at(s, e.key), l = e.on ? 'Le pont est refait\u00a0: on passe de nouveau.' : FELL[e.why] || 'Le pont est rompu.'; return o(g && g.grand ? l.replace('Le pont', 'Le Grand Pont').replace('le pont', 'le Grand Pont') : l, 3, null, e.x, e.y); } // les sons : world_fx.js (bridge_down, bridge_up)
    case 'bounty': return inTown(p, e.town) ? o(tale() + (e.on ? ' C\'est au panneau.' : ''), 2, ['syn_hammer', 0.3]) : null;
    case 'raiders': return e.on === 'won' || e.on === 'lost' ? (dist(p, e.x, e.y) <= CALL.work ? o(e.on === 'won' ? `La troupe ${placeOf(nm(e.town))} a eu le dessus.` : `La troupe ${placeOf(nm(e.town))} est défaite, elle se replie.`, 2, null, e.x, e.y) : null) : inTown(p, e.town) ? o(tale(), 2, ['syn_horn', 0.4]) : null;
    case 'raid': case 'occupied': { if (dist(p, e.x, e.y) > CALL.work && !inTown(p, e.town)) return null; return o(e.live ? `On descend en armes ${workAt(e.key)}\u00a0!` : tale(), e.live ? 3 : 2, e.k === 'raid' || e.on ? ['syn_horn', 0.5] : null, e.x, e.y); }
    case 'river': { const shore = reachAt(seedOf(s), p.gridX, p.gridY, 6) === e.reach, T = riverTowns(seedOf(s)).find((q) => q.k === e.reach && inTown(p, q.T.id)); return shore || T ? o(e.on ? 'L\'eau du Fleuve se trouble et sent la mort\u00a0: n\'y bois pas.' : 'L\'eau du Fleuve est redevenue claire.', 2) : null; }
    case 'under': { if (e.town !== undefined) return null; const m = mouthsOf(s)[e.m], d = m ? dist(p, m.x, m.y) : 99; return d <= CALL.mouth && d > 2 ? o(e.on ? 'On déblaie l\'entrée d\'un passage\u00a0: des galeries s\'ouvrent dessous.' : 'On a comblé l\'entrée du passage.', 2, ['syn_rumble', 0.4], m.x, m.y) : null; } // à la bouche même, c'est lui qui creuse : son geste a sa propre phrase
    case 'pvp_apex': return !pv ? null : e.how === 'dead' ? o('Le wyrm est mort. Le trône de la Citadelle est vide.', 3, ['syn_fanfare', 0.7]) : o('Une ombre passe sur l\'île\u00a0: un autre wyrm prend la Citadelle.', 3, ['syn_rumble', 0.7]);
    case 'pvp_throne': return e.who === 2 ? o('Tu t\'assieds sur le trône. La Citadelle est à toi, tant que rien ne vient te la reprendre.', 3, ['syn_fanfare', 0.9]) : null;
    case 'pvp_loot': return e.idx === hero ? { ...o('Tu touches au trésor\u00a0: autour de toi, quelque chose se lève.', 3, ['syn_sting', 0.8]), cry: 1 } : null;
    default: return null; // blight, pvp_raid, pvp_come, pvp_clash : rien à dire ; repel, levy, post, sky : simple rumeur
  }
}
// Les détails du domaine qui n'ont pas la forme 'zone' : un pont qui gémit, une barge, un convoi, un porteur, un maître percé à jour.
function small(s, e, p, hero, o) {
  const who = e.idx >= 0 && e.idx < s.npcCount ? surfX.of(getNpc(s, e.idx, B)) : null, near = who && dist(p, who.gridX, who.gridY) <= CALL.folk;
  switch (e.t) {
    case 'bridge_weak': return dist(p, e.x, e.y) <= CALL.work ? o('Le pont gémit et s\'affaisse\u00a0: il ne tiendra plus longtemps.', 2, ['syn_crack', 0.6], e.x, e.y) : null;
    case 'bridge_dunk': return e.idx === hero ? o('Le tablier se dérobe\u00a0: tu regagnes la rive, trempé et meurtri.', 3, ['syn_splash', 1]) : near ? { ...o('Quelqu\'un tombe à l\'eau avec le pont.', 1), snd: ['syn_splash', 0.8] } : null;
    case 'barge_in': return dist(p, e.x, e.y) <= CALL.work ? o(`Une barge accoste ${placeTo(nm(e.town))}.`, 1, ['syn_bells', 0.4], e.x, e.y) : null;
    case 'barge_iced': return dist(p, e.x, e.y) <= CALL.work ? o('Une barge est prise dans la glace\u00a0: son batelier gagne la rive à pied.', 1, ['syn_crack', 0.5], e.x, e.y) : null;
    case 'escort': return near || inTown(p, e.town) ? o(`Un homme en armes se joint au convoi\u00a0: les routes ${placeOf(nm(e.town))} ne sont pas sûres.`, 1) : null;
    case 'porter': return near && e.k === 'go' ? o(`Un porteur prend la route ${placeOf(nm(e.town))}, chargé\u00a0: ${GOOD_FR[e.good]}.`, 1) : null;
    case 'master_seen': return o('Sous ses airs de rien, tu reconnais un maître. Demande-lui une leçon.', 2, ['syn_chime', 0.6]);
    default: return null;
  }
}
