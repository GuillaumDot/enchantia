// www/src/zone_say.js — Ce que les habitants disent de l'état de leur pays (pur, 0 DOM/Three/aléa). Rien d'inventé : l'état est celui de la zone où ils
// se tiennent (zone_state.js), le poste est un passage vraiment tenu à portée de marche (zone_border.js), la nouvelle est un changement qui vient d'arriver.
//   zoneLine(s, i) -> { line, lvl, id } ou null : ce que l'habitant i en dit (npc_news : nouvelles, bulles, bavardages ; par talk_links.ask)
//   zoneBorn(s, e, birth) -> 1 si l'événement { t: 'zone' } devient une nouvelle qui court de bourg en bourg (tid_born.tidingTap)
//   zoneNews(s, t) -> la phrase de cette nouvelle (tid_say.factLine, sorte 'zone' : t.a = [k, z, état ou zone d'arrivée, genre] ; k au-delà de 1 : zone_tale.js)
import { getNpc } from './state.js';
import { SUB, ZSTATE } from './zone_canon.js';
import { zoneState, zoneInfo } from './zone_state.js';
import { poleOf } from './zone_graph.js';
import { passesOf, holdOf } from './zone_border.js';
import { inLand, landName } from './zone_words.js';
import { zoneTale, taleLine } from './zone_tale.js';

const N = {}, { WILD, HELD, CORRUPT, PEACE } = ZSTATE, NEAR = 45;
// Par état : [tout le monde, ceux du champ, ceux du commerce, ceux du guet]
const SAY = {
  [WILD]: ['Par ici, ce sont les bêtes qui commandent. On rentre avant le soir.', 'Le gibier pullule, et ce qui le mange aussi. Je rentre mes bêtes avant la nuit.', 'Peu de rouliers osent passer. Ils entendent les loups depuis la route.', 'Trop de crocs dans ces bois pour trois lances. Reste sur la chaussée.', 'Papa dit que les loups viennent jusqu\'aux champs.'],
  [HELD]: ['Ici, ce sont les bandes qui font la loi. On baisse les yeux et on paie.', 'Les brigands prennent leur part de chaque moisson. Un sac sur cinq, et on se tait.', 'Les convois se font arrêter. Je couds mes pièces dans l\'avoine.', 'Ils sont plus nombreux que nous. On tient les murs, pas les chemins.', 'Quand les brigands passent, on se cache sous le lit.'],
  [CORRUPT]: ['Cette terre est gâtée. Les morts marchent avant même la nuit noire.', 'Le grain pourrit sur pied et les bêtes crèvent sans une blessure.', 'Plus personne ne veut acheter ce qui vient d\'ici. Des familles s\'en vont.', 'Enterre tes morts, étranger. Ceux qu\'on laisse dehors se relèvent.', 'La nuit, on entend marcher dehors. J\'aime pas ça.'],
  [PEACE]: ['On dort la porte ouverte, ces temps-ci. Profites-en.', 'Les loups sont partis plus loin. Les bêtes engraissent enfin.', 'Les convois reviennent, et les prix avec eux. Les routes sont sûres.', 'Calme plat. Les bandes ont levé le camp vers le pays voisin.', 'On a le droit de jouer dehors jusqu\'au soir.']
};
const GRP = { farmer: 1, hunter: 1, lumber: 1, fisher: 1, merchant: 2, innkeeper: 2, carter: 2, smith: 2, guard: 3, soldier: 3 };

export function zoneLine(s, i) {
  if (!s.w || !s.w.zn || !(i >= 0)) return null; const n = getNpc(s, i, N), z = s.dv.getUint8(i * 64 + 8), e = s.ext[i] || {}; if (!(z >= 1 && z <= 5) || s.dv.getUint8(i * 64 + 9) & 0x80) return null;
  const st = zoneState(s, z), g = (n.ageLife & 7) < 3 ? 4 : e.unit !== undefined || e.qt !== undefined ? 3 : GRP[e.job] || [0, 1, 1, 0, 0, 2, 1, 0][(e.cls | 0) & 7] || 0;
  if (g === 3) for (const p of passesOf()) if (p.b && (p.a === z || p.b === z) && Math.hypot(p.x - n.gridX, p.y - n.gridY) < NEAR) { const h = holdOf(s, p); if (h.guards) return { line: `On tient ${p.name}, à ${h.guards === 1 ? 'un seul homme' : h.guards + ' hommes'}. Les gens passent, pas les bandes.`, lvl: 1, id: `z:p:${p.i}` }; }
  return { line: SAY[st][g], lvl: st === HELD || st === CORRUPT ? 1 : 0, id: `z:${z}:${st}` }; // un même état ne s'apprend qu'une fois
}

const KIND = { pack: ['Une meute', 'e'], bear: ['Un ours', ''], band: ['Une bande de brigands', 'e'], ghoul: ['Des goules', 'es'], lynx: ['Une bête rôdeuse', 'e'] };
export function zoneBorn(s, e, birth) {
  const q = zoneTale(s, e); if (q) { birth(s, 'zone', q); return 1; }
  if ((e.k !== 'state' && e.k !== 'migrate') || (e.k === 'migrate' && e.kind !== 'band' && e.kind !== 'pack')) return 0;
  const p = poleOf(e.z, SUB.TROC); if (!p || p.place.what !== 'town') return 0;
  birth(s, 'zone', { u: `z:${e.k}:${e.z}:${s.day}`, at: p.place.id, lv: e.k === 'state' && (e.to === HELD || e.to === CORRUPT) ? 2 : 1, a: e.k === 'state' ? [0, e.z, e.to] : [1, e.z, e.to, e.kind] }); return 1;
}
export function zoneNews(s, t) {
  const [k, z, to, kind] = t.a, at = k > 1 ? '' : inLand(s, k ? to : z), cap = (l) => l[0].toUpperCase() + l.slice(1);
  if (k > 1) return taleLine(s, t.a);
  if (k) { const q = KIND[kind]; return q ? `${q[0]} ${/^Des/.test(q[0]) ? 'sont' : 'est'} passé${q[1]} ${at}.` : ''; }
  return to === WILD ? `${cap(at)}, les bêtes ont repris le pays.` : to === HELD ? `Les bandes font la loi ${at}. Elles prennent leur part des récoltes.` : to === CORRUPT ? `Quelque chose a gâté la terre ${at}. Des familles s'en vont.` : `${cap(at)}, les routes sont redevenues sûres.`;
}
zoneLine.info = (s, z) => { const q = zoneInfo(s, z); return q ? `${landName(s, z)} : ${q.state}` : ''; };
