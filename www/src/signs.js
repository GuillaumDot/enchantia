// www/src/signs.js — Ce que l'habit dit de celui qui le porte (pur, rendu seulement) : d'un coup d'œil, le métier (taches du travail,
// tablier), la bannière (armes du bourg sur la cotte du guet, couronne du roi sur ses soldats, brassard d'une bande, signe d'un culte),
// le rang (écharpe du capitaine), la richesse (teinture vive ou passée, toile fine ou grossière, broderies, fibule) et la réputation
// (fibule d'honneur et mise soignée de qui est estimé, peinture de guerre de qui fait peur). Tout se lit dans le monde : métier
// (livelihood.tradeOf), bourse (npc.copper), bourg (GARB.rich), unité et grade (army : ext.unit, ext.rank), estime et crainte du PNJ.
// Appelé par npc_look.deriveNpcLook après garbLook ; L.sg part au shader des habits (gfx_signs.js). Même état -> même tenue.
import { GARB } from './garb.js';
import { tradeOf } from './livelihood.js';
import { MJ } from './mine_jobs.js';
import { SETTLEMENTS } from './settlement.js';
import { dressLook } from './wardrobe.js';
import { TX } from './textile_jobs.js';
import { BANDS as COMPANY } from './merc.js';

const hs = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const strHash = (k) => { let h = 7; for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) | 0; return h; };
const GOLD = 0x9a7a3a, SILVER = 0xa8acb0, ROYAL = 0x1c2a5a, WHITE = 0xb0a890, BLACK = 0x1e1e22, RED = 0x6a1c1c;
// Pièces des armes (gfx_signs.js) : 1 pal, 2 fasce, 3 bande, 4 chevron, 5 croix, 6 sautoir, 7 chef, 8 besant, 9 parti, 10 coupé ;
// insignes (petits, sur la poitrine) : 11 couronne, 12 œil du culte, 13 soleil du temple.
export const CHARGE_FR = Object.freeze(['', 'au pal', 'à la fasce', 'à la bande', 'au chevron', 'à la croix', 'au sautoir', 'au chef', 'au besant', 'parti', 'coupé', 'à la couronne', "à l'œil", 'au soleil']);
// Armes des bourgs (indice = id du bourg, comme GARB) : [champ, pièce, forme]. Le guet du bourg porte sa cotte à ses armes.
export const ARMS_OF = Object.freeze([
  [RED, GOLD, 1], [0x8a6a2a, RED, 8], [0x35555a, WHITE, 2], [0x4a4846, BLACK, 7], [0x7a3a24, GOLD, 6], [0x2e4a30, GOLD, 1], [0x3a4a2e, BLACK, 10],
  [BLACK, RED, 4], [0x44485c, WHITE, 3], [0x24365a, GOLD, 2], [GOLD, BLACK, 4], [RED, WHITE, 5], [0x2e4034, WHITE, 8], [0x3c3a40, GOLD, 3], [0x5a1c14, BLACK, 5]
]);
// Taches du métier : [couleur, poids par zone (poitrine, bras et mains, genoux et bas, partout), poudre (1) ou taches (0), force].
const S = (c, z, pw, k) => ({ c, z, pw, k });
export const STAINS = Object.freeze({
  smith: S(0x16120e, [0.8, 1, 0.2, 0.15], 1, 0.75), miner: S(0x22201e, [0.5, 0.8, 0.6, 0.5], 1, 0.7), miller: S(0xd8d0c0, [0.9, 0.8, 0.4, 0.3], 1, 0.7),
  farmer: S(0x3a2a18, [0.1, 0.6, 1, 0.1], 0, 0.6), peasant: S(0x3a2a18, [0.1, 0.5, 0.9, 0.1], 0, 0.5), logger: S(0x6a5a32, [0.5, 0.7, 0.6, 0.2], 1, 0.55),
  fisher: S(0xc8c8c0, [0.1, 0.2, 0.7, 0.05], 1, 0.4), hunter: S(0x3a1008, [0.6, 0.7, 0.2, 0], 0, 0.6), groom: S(0x4a3a1a, [0.2, 0.4, 0.9, 0.1], 0, 0.55),
  mage: S(0x101a3a, [0.15, 0.8, 0, 0], 0, 0.6), mapper: S(0x14141c, [0.2, 0.9, 0, 0], 0, 0.6), herbalist: S(0x2e4a1a, [0.6, 0.8, 0.2, 0], 0, 0.55), innkeeper: S(0x5a3a14, [0.5, 0.2, 0, 0], 0, 0.45),
  mason: S(0xa09a90, [0.5, 0.7, 0.6, 0.4], 1, 0.6), home: S(0x6a5a40, [0.6, 0.3, 0, 0], 0, 0.35), carter: S(0x8a7a5a, [0.1, 0.2, 1, 0.3], 1, 0.55),
  blood: S(0x2a0806, [0.7, 0.9, 0.3, 0], 0, 0.7), ...TX.stain
});
// Richesse de base par métier (0 misère … 4 noblesse), avant la bourse, le bourg et le rang.
const BASE = { king: 4, merchant: 2.5, innkeeper: 2.2, smith: 2.2, miller: 2.2, priest: 2, mage: 2, herbalist: 1.6, soldier: 1.6, watch: 1.5, warlord: 2.2, cultist: 1,
  beggar: 0, bandit: 0.5, raider_bow: 0.5, child: 1.2, wanderer: 1, peasant: 1.2, farmer: 1.4, fisher: 1.2, logger: 1.1, miner: 1.1, mason: 1.4, groom: 1.2, home: 1.2,
  hunter: 1.3, scout: 1.4, mapper: 1.8, site: 1.2, court: 4, mayor: 2.6, ...TX.rich }; // court : roi et famille royale (livelihood 'court')
const APRON = { miller: 0xb8ad98, innkeeper: 0xb0a48c, mason: 0x4a3020, herbalist: 0x6a6248 }; // tablier de toile ou de cuir qui dit le métier
const HEM = { tunic: 0.65, robe: 0.03, tabard: 0.49, rags: 0.67, vest: 0.92, gown: 0.09, surcot: 0.33, coat: 0.38, doublet: 0.87, smock: 0.58, habit: 0.05 }; // bas de la surcouche (npc_look.js) : place du galon
const BANDS = [0x7a1010, 0x141414, 0x8a6a1a, 0xb0a890, 0x3a1a3a]; // brassards des bandes (par repaire)

// Métier lisible : celui que le monde donne (tradeOf) quand on connaît l'état, sinon le rôle visible.
function tradeKey(L, npc, ext, s) {
  if (s && npc.idx != null && s.ext) { try { const t = tradeOf(s, npc.idx, npc, ext || {}); if (t) return MJ[t] ? 'miner' : t; } catch (e) { /* PNJ hors du monde (planche) */ } } // les métiers de la mine : la poussière du mineur
  return ext && ext.unit !== undefined ? 'soldier' : L.role === 'guard' ? 'watch' : L.role;
}

// Richesse 0..4 : métier, bourse, bourg, rang. Le héros : sa bourse seule (il part vagabond).
export function wealthOf(L, npc, ext, trade) {
  const me = npc.bitFlags & 2, cu = npc.copper | 0, G = ext && ext.town != null ? GARB[ext.town | 0] : null;
  let w = me ? 1 + Math.max(-1, Math.min(2.5, (cu - 30) / 80)) : (BASE[trade] ?? BASE[L.role] ?? 1.2) + Math.max(-0.4, Math.min(1, (cu - 40) / 60));
  if (!me && G) w += (G.rich - 1.5) * 0.35;
  if ((npc.level | 0) >= 9) w += 0.5;
  if (ext && ext.rank) w += 0.8;
  if (L.poor) w = Math.min(w, 0.5); else w = Math.max(w, 0.7); // misère : mendiants, brigands, hardes ; qui travaille a de quoi se vêtir
  return Math.max(0, Math.min(4, w));
}

// Ajoute L.sg (signes pour le shader) et ajuste la tenue : tablier du métier, cotte aux armes, crasse selon l'estime.
export function signLook(L, npc, ext, s) {
  const role = L.role; if (role === 'beast') return L;
  const id = npc.entityId | 0, me = npc.bitFlags & 2, trade = tradeKey(L, npc, ext, s), wl = wealthOf(L, npc, ext, trade), es = npc.esteem | 0, dr = npc.dread | 0;
  const sg = { w: +(wl / 4).toFixed(2), sh: 0, f: 0, c: 0, st: 0, z: [0, 0, 0, 0], pw: 0, sc: 0, bd: 0, fl: 0 };
  const was = L.over; dressLook(L, npc, ext, trade, wl, s ? s.day : 0); if (L.over !== was && L.pat >= 4 && L.pat < 5) L.pat = HEM[L.over] === undefined ? 0 : 4 + HEM[L.over] / 2; // la mise du métier, puis ce qu'un tailleur a cousu (wardrobe.js) ; le galon suit l'ourlet
  // Bannière : soldats du roi (azur et couronne d'or), guet du bourg (cotte à ses armes), temple, culte, bandes.
  const unit = ext && ext.unit !== undefined, R = s && s.w && s.w.rk, royalGuard = unit && R && R.u && R.u[ext.unit] && R.u[ext.unit].r;
  if ((role === 'king' || role === 'prince' || unit) && (!me || L.over === 'tabard')) { L.overCol = ROYAL; L.trim = GOLD; L.pat = 4.245; sg.sh = 11; sg.f = ROYAL; sg.c = GOLD; if (role === 'king' || role === 'prince' || royalGuard) sg.fl |= 32; } // 32 : bordure d'or
  else if ((role === 'guard' || (ext && ext.ost !== undefined && ext.job !== 'merc')) && !me && ext && ext.town != null && ARMS_OF[ext.town | 0]) { const a = ARMS_OF[ext.town | 0]; L.overCol = a[0]; L.trim = a[1]; L.pat = 4.245; sg.sh = a[2]; sg.f = a[0]; sg.c = a[1]; }
  else if (role === 'priest' && (L.over === 'robe' || L.over === 'habit')) { sg.sh = 13; sg.f = L.overCol; sg.c = GOLD; }
  else if (role === 'cultist') { sg.sh = 12; sg.f = L.overCol; sg.c = 0x7a1010; }
  if (role === 'bandit' || role === 'raider_bow' || role === 'warlord') { const k = ext && ext.site; sg.bd = k === 'ecorcheurs' ? 0x7a1010 : BANDS[hs(k ? strHash(k) : id, 5) % BANDS.length]; sg.fl |= 1; } // brassard : même bande, même couleur
  // Grade : écharpe d'or du capitaine, rouge du chef de bande, d'argent du sergent ; le roi et l'héritier la portent aussi.
  const co = role === 'merc' && s && s.w && s.w.mc && s.w.mc.g[ext.grp]; // la cotte de sa compagnie ; l'écharpe, au capitaine (merc.js)
  if (co) { const b = COMPANY[co.nm]; L.over = 'tabard'; L.overCol = b[1]; L.trim = b[2]; L.pat = 4.245; sg.f = b[1]; sg.c = b[2]; }
  if ((ext && ext.rank) || (co && co.cap >= 0 && s.ext[co.cap] === ext) || role === 'king' || role === 'prince') { sg.fl |= 2; sg.sc = GOLD; } else if (role === 'warlord') { sg.fl |= 2; sg.sc = 0x5a0e0e; } else if (ext && ext.sgt) { sg.fl |= 2; sg.sc = SILVER; } else if (role === 'mayor') { sg.fl |= 2; sg.sc = ROYAL; } // sergent : écharpe d'argent (barracks.js) ; maire : écharpe aux couleurs du roi (mayor.js)
  // Métier : taches du travail, tablier qui le dit.
  const sk = STAINS[trade] ? trade : dr >= 80 ? 'blood' : '', T = STAINS[sk];
  if (T) { sg.st = T.c; sg.z = T.z.map((v) => +Math.min(1, v * (0.45 + T.k)).toFixed(2)); sg.pw = T.pw; }
  if (APRON[trade] && L.armor < 2 && !L.vt && (L.over === 'none' || L.over === 'tunic' || L.over === 'vest')) { L.over = 'apron'; L.overCol = APRON[trade]; }
  if (trade === 'fisher' && L.over !== 'none' && !L.vt) L.overCol = 0x7a6a3a; // toile cirée
  // Réputation : l'estimé est soigné et porte la fibule d'honneur ; le méprisé se néglige ; qui fait peur se peint le visage.
  if (es >= 110) { sg.fl |= 4; L.dirt = (L.dirt || 0) * 0.6; } else if (es <= 12 && !L.poor) L.dirt = Math.min(1, (L.dirt || 0) + 0.15);
  if (dr >= 80 && !L.paint) L.paint = 0x101010;
  if (wl >= 3) sg.fl |= 8; // broderies au col et aux poignets, fibule d'or
  if (L.cloak && wl >= 2) sg.fl |= 16; // fibule qui ferme la cape
  if (wl <= 0.8 && !L.pat && hs(id, 931) % 2) L.pat = 5; // rapiécé
  if (wl >= 2.5 && !L.pat && L.over !== 'none' && L.over !== 'apron') L.pat = 4 + (HEM[L.over] ?? 0.6) / 2; // galon d'ourlet des gens aisés
  L.sg = sg; L.trade = trade; L.stain = sk; L.town = !me && ext && ext.town != null ? ext.town | 0 : -1;
  return L;
}

// Ce qu'un regard lit sur l'habit, pour la fiche du regard (ui_ken) : [phrases courtes].
export const WEALTH_FR = Object.freeze(['En haillons', 'Pauvrement vêtu', 'Mise modeste', 'Bien mis', 'Riche étoffe']);
export const wealthWord = (L) => WEALTH_FR[Math.max(0, Math.min(4, Math.round(((L.sg && L.sg.w) || 0) * 4)))];
const STAIN_FR = { smith: 'des traces de suie', miner: 'la poussière de la mine', miller: 'de la farine', farmer: 'de la terre aux genoux', peasant: 'de la terre aux genoux',
  logger: 'de la sciure', fisher: 'du sel sur les jambes', hunter: 'du sang séché', groom: 'de la paille et du fumier', mage: "de l'encre aux doigts", herbalist: "des taches d'herbes",
  innkeeper: 'des taches de bière', mason: 'la poussière de la pierre', home: 'des taches de cuisine', carter: 'la poussière des routes', blood: 'du sang séché', ...TX.mark };
const of = (n) => (/^[AEIOUÉÈH]/i.test(n) ? "d'" + n : n.startsWith('Les ') ? 'des ' + n.slice(4) : n.startsWith('Le ') ? 'du ' + n.slice(3) : 'de ' + n);
export function signsText(L) {
  const g = L && L.sg; if (!g) return [];
  const out = [wealthWord(L) + (g.fl & 8 ? ", brodé d'or" : '')], tn = (SETTLEMENTS[L.town] || {}).name;
  if (g.sh === 11) out.push('La couronne du roi sur la poitrine'); else if (g.sh === 12) out.push('Un œil cousu sur la robe'); else if (g.sh === 13) out.push('Le soleil du temple sur la robe');
  else if (g.sh > 0) out.push('Une cotte aux armes ' + (tn ? of(tn) : 'de son bourg'));
  if (g.fl & 2) out.push(g.sc === GOLD ? (L.role === 'king' || L.role === 'prince' ? "L'écharpe d'or de la couronne" : "L'écharpe d'or d'un capitaine") : g.sc === SILVER ? "L'écharpe d'argent d'un sergent" : g.sc === ROYAL ? "L'écharpe de maire" : "L'écharpe rouge d'un chef de bande");
  if (g.fl & 1) out.push("Un brassard de bande au bras");
  if (g.fl & 4) out.push("La fibule d'honneur des gens estimés");
  if (STAIN_FR[L.stain]) out.push('Sur ses habits, ' + STAIN_FR[L.stain]);
  return out;
}
