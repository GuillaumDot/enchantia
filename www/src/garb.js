// www/src/garb.js — D'où viennent les habits qu'on voit (pur, rendu seulement) : chaque bourg tisse et teint avec ce qu'il a, et
// s'habille pour son climat ; la richesse du lieu et le rang de chacun décident de la teinture, du galon ou des pièces rapportées.
// Valée de Brumeval : garance et guède de la capitale. Port-aux-Saules, Havre-Gris : bleus de mer, toiles cirées ocre. Forêts : verts
// et bruns, capuches et capes. Tourbe-Noire : mousse et boue. Rochefer : laine épaisse, fourrures, suie de la mine. Les Ruchers : jaune
// de miel, chapeaux de paille. Ensuite l'équipement porté se voit tel qu'il est : armure, bouclier, coiffe (ext.gear, arms.js).
// Appelé à la fin de npc_look.deriveNpcLook ; même entityId et même bourg -> même tenue (hachage, jamais d'aléa).
import { armOf, HELMS } from './arms.js';

const hs = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const pick = (a, h) => a[h % a.length];
// Teintures par pays (ce qui pousse et ce qu'on achète), étoffes de tous les jours, coiffes, froid (0-2), crasse.
// rich : 0 hameau · 1 village, croisée · 2 bourg · 3 cité. Indice = id du bourg (settlement.js, ordre fixe).
const RED = 0x6a2a24, WOAD = 0x2e3e5a, WELD = 0x6a5a2a, WINE = 0x5a2a36, PURPLE = 0x4a2e4a, MADDER = 0x7a3a24, SEA = 0x35555a, SLATE = 0x44485c;
const OCHRE = 0x7a6a3a, MOSS = 0x3a4a2e, FERN = 0x2e4034, BARK = 0x4a3a2a, ASH = 0x4a4846, SOOT = 0x2e2a28, HONEY = 0x8a6a2a, WOOL = 0x6a6248;
const R = (name, rich, dye, earth, hats, cold, dirt) => ({ name, rich, dye, earth, hats, cold, dirt });
export const GARB = Object.freeze([
  R('brumeval', 3, [RED, WOAD, WINE, PURPLE, MADDER, WELD], [0x5a4632, 0x52463e, 0x4a5058, WOOL], ['none', 'cap', 'none', 'hood'], 0, 0),
  R('moulin', 1, [WELD, MADDER, WOAD], [0x6a5a40, 0x7a6a50, 0x5a4632, WOOL], ['straw', 'straw', 'none', 'cap'], 0, 0.1),
  R('saules', 2, [SEA, WOAD, SLATE, OCHRE], [0x4a5058, 0x3a3a46, OCHRE, 0x52463e], ['cap', 'bandana', 'none', 'hood'], 0, 0.05),
  R('cendres', 0, [ASH, SOOT, WINE], [ASH, 0x3a3a46, 0x52463e], ['hood', 'none', 'cowl'], 0, 0.15),
  R('carrefour', 1, [MADDER, WELD, WOAD], [0x5a4632, 0x6a5a40, 0x4a3a2a], ['hood', 'cap', 'none'], 0, 0.15),
  R('sylve', 1, [FERN, MOSS, MADDER, BARK], [0x3e4a32, BARK, 0x5a4632], ['hood', 'hood', 'none', 'fur'], 1, 0.1),
  R('tourbe', 0, [MOSS, FERN, BARK], [0x3e4a32, 0x4a3a2a, 0x52463e], ['bandana', 'hood', 'none'], 1, 0.3),
  R('rochefer', 2, [RED, MADDER, SLATE, SOOT], [WOOL, 0x52463e, SOOT, 0x5a4632], ['fur', 'fur', 'cap', 'none'], 2, 0.25),
  R('gardebrume', 1, [SLATE, WOAD, ASH], [0x4a5058, ASH, 0x52463e], ['hood', 'cap', 'fur'], 2, 0.1),
  R('havre', 2, [SLATE, SEA, WOAD, OCHRE], [0x4a5058, 0x3a3a46, OCHRE, ASH], ['hood', 'cap', 'bandana', 'none'], 1, 0.05),
  R('ruchers', 0, [HONEY, WELD, FERN], [0x6a5a40, 0x7a6a50, 0x3e4a32], ['straw', 'straw', 'none'], 0, 0.1),
  R('croix', 1, [MADDER, FERN, WELD], [0x5a4632, 0x3e4a32, 0x6a5a40], ['hood', 'cap', 'none'], 1, 0.15),
  R('boisjoli', 0, [FERN, MOSS, BARK, MADDER], [0x3e4a32, BARK, 0x6a5a40], ['hood', 'none', 'fur'], 1, 0.15),
  R('etancons', 1, [RED, SLATE, SOOT, BARK], [0x52463e, SOOT, 0x5a4632], ['cap', 'hood', 'fur', 'none'], 1, 0.3), // mineurs : la suie, le cuir et la laine brune
  R('basalte', 2, [SLATE, SOOT, RED, WINE], [0x3a3a46, SOOT, 0x4a5058], ['hood', 'cap', 'fur'], 1, 0.1) // garnison du bout du monde : ardoise, suie et rouge
]);
// Ce que chacun met sur sa chemise, selon le métier (sans tablier de forge ni robe de prêtre : npc_look les garde).
const OVER = { farmer: ['none', 'none', 'tunic', 'apron'], merchant: ['vest', 'tunic', 'vest'], carter: ['vest', 'tunic', 'none'], hunter: ['vest', 'vest', 'tunic'], scout: ['vest', 'tunic'],
  bandit: ['rags', 'rags', 'vest', 'tunic'], raider_bow: ['rags', 'vest'] };
const HATTED = /^(farmer|merchant|carter|beggar|hunter|scout|scholar)$/, DYED = /^(farmer|merchant|carter|hunter|scout|scholar|smith|child)$/;
const GOLD = 0x9a7a3a, FUR = 0x4a3a2c;

// Ajuste L (npc_look) : étoffes du pays, coiffe, cape au froid, galon ou pièces selon la richesse, puis l'équipement porté.
export function garbLook(L, npc, ext) {
  const id = npc.entityId | 0, h = (k) => hs(id, 900 + k), role = L.role, g = ext && ext.gear, me = npc.bitFlags & 2;
  const G = ext && ext.town != null ? GARB[ext.town | 0] : null;
  if (G && role !== 'beast' && !me && !(ext && ext.look)) {
    const lvl = npc.level | 0, wealth = G.rich + (lvl >= 9 ? 1 : 0) - (L.poor ? 2 : 0); // la bourse du pays, plus le rang de chacun
    if (OVER[role]) L.over = pick(OVER[role], h(1));
    if (DYED.test(role)) {
      L.shirt = pick(G.earth, h(2)); L.pants = pick(G.earth, h(3) + 1);
      L.overCol = h(4) % 4 < wealth ? pick(G.dye, h(5)) : pick(G.earth, h(6) + 2); // teint si le pays et la bourse le permettent, sinon la laine du pays
    }
    if (HATTED.test(role) && !(g && g.head) && h(7) % 3) L.head = pick(G.hats, h(8));
    if (L.head === 'bandana' || L.head === 'cowl' || L.head === 'hood') L.headCol = pick(G.dye.concat(G.earth), h(9));
    if (G.cold && role !== 'child' && !L.cloak && h(10) % 3 < G.cold) L.cloak = G.cold > 1 || h(11) & 1 ? FUR : pick(G.earth, h(12)); // le froid des hauteurs et des bois
    if (L.cloak === FUR) L.fur = 1;
    if (wealth >= 3 && h(13) % 3 === 0) L.trim = GOLD; // galon doré : la cité, ou qui a du rang
    if (wealth <= 0 && L.pat === 0 && h(14) % 3 === 0) L.pat = 5; // habits rapiécés des hameaux
    L.dirt = Math.min(1, (L.dirt || 0) + G.dirt);
  }
  if (!g || role === 'child' || role === 'beast') return L;
  // L'équipement porté se voit tel qu'il est (PNJ comme héros) : pas de bouclier sans bouclier, pas de maille sous un gambison.
  if (!me && role !== 'wanderer') {
    const a = g.armor && armOf(g.armor); L.armor = a ? a.look | 0 : 0; L.armK = a ? a.base : null; L.gloves = L.armor >= 2 || role === 'hunter' ? 1 : 0;
   
  }
  L.off = g.off && armOf(g.off) && !(armOf(g.weapon) || {}).two ? 'wpn_shield' : null; // bocle, écu, pavois : même socle (gfx_arms en donnera la forme)
  const hm = g.head && HELMS[String(g.head).slice(5)];
  if (hm) L.head = hm.look; // chaque coiffe a son modèle (human_rig.humanPieces)
  return L;
}
