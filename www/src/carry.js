// www/src/carry.js — Ce que chacun porte sur lui, et où (pur, 0 DOM/Three/aléa). Même règle pour le héros et pour chaque habitant :
// l'arme équipée a sa place quand elle n'est pas en main (épée au fourreau de cuir à la hanche gauche, dague et fronde devant, hache
// et masse passées à la ceinture, espadon en travers du dos façon Berserk, arc en bandoulière, arbalète au dos, lance tenue droite) ;
// le bouclier se porte au dos ; le sac grossit avec ce qu'il contient (bourse seule, besace, sac à dos, gros ballot, hotte du paysan) ;
// ce qu'on transporte se voit : outils et arme de rechange à la ceinture, longs objets sanglés au sac, fagot, sac de grain ou peaux
// roulées dessus, carquois, bourse qui pèse, gourde, torche passée à la ceinture ou allumée en main. Rien n'est tiré au sort :
// tout vient de ext.gear, ext.inv, de la bourse (NpcHotState.copper) et du métier. Le catalogue des armes du fil Variété (arms.js,
// armOf) passe avant le repli CARRY dès sa fusion (carry_links.js). Lu par gfx_carry.js (montage sur les os) et wield.js.
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX, ARMOR_MATRIX } from './data_gear.js';
import { getNpc } from './state.js';
import { itemInfo } from './inventory.js';
import { invKg } from './heft.js'; import { hasBag } from './surv_items.js';
import { litOf } from './light.js';
import { npcRole } from './npc_look.js';
import { ask } from './carry_links.js';

const FL = MATH_CAPS.FLAGS, N = {};
// Où se range une arme quand elle n'est pas en main (repli tant que arms.js n'est pas là) ; longueur en mètres.
export const CARRY = Object.freeze({ dagger: 'small', sword: 'hip', greatsword: 'back', axe: 'belt', mace: 'belt', spear: 'shoulder', bow: 'bowback', crossbow: 'back', sling: 'small' });
const LEN = { dagger: 0.4, sword: 1.05, greatsword: 1.6, axe: 0.8, mace: 0.75, spear: 2.3, bow: 1.3, crossbow: 0.9, sling: 0.3 };
const TWO = /^(greatsword|bow|crossbow|spear)$/;
export const SLOT_FR = Object.freeze({ small: 'à la ceinture', hip: 'au fourreau, à la hanche', belt: 'passée à la ceinture', back: 'en travers du dos',
  shoulder: 'en main, la hampe droite', bowback: 'en bandoulière', hand: 'en main' });
export const BAG = Object.freeze({ satchel: 2.5, pack: 8, big: 19, purse: 30, heavy: 400 }); // kg au sac : besace, sac à dos, gros ballot ; cuivres : bourse, bourse lourde
export const BAG_FR = Object.freeze(['', 'une besace', 'un sac à dos', 'un gros ballot', 'une hotte', 'un sac en peau de bête']);
const ROLE_BAG = { merchant: 3, wanderer: 1, scholar: 1, farmer: 4, carter: 1 }; // le métier se porte : la balle du marchand, la hotte du paysan, la besace du lettré
const LONG = /^(pickaxe|rod|staff|shovel|scythe|pitchfork|hoe)$/, TOOL = /^(hatchet|sickle|hammer|tongs|knife)$/; // les crochets du voleur restent cachés
const TOP = [[/^(wood|log|plank|firewood|branch)/, 'wood'], [/^(grain|wheat|flour|barley|seed)/, 'sack'], [/^(hide|fur|pelt|leather)$/, 'hide']];
const DRINK = /^(water|ale|wine|milk|mead)$/, MAXB = 3, MAXL = 2;

// Une arme : { base, two, at, len, sheath } (catalogue du fil Variété d'abord, sinon le repli) ; null si ce n'est pas une arme portée.
export function armInfo(key) {
  if (!key || key === 'fists') return null;
  const L = ask('armOf', key);
  if (L && L.base && L.kind !== 'shield' && L.kind !== 'armor' && L.kind !== 'helm') { const at = L.carry || CARRY[L.base] || 'belt'; return { base: L.base, two: !!L.two, at, len: +L.len || LEN[L.base] || 1, sheath: L.sheath != null ? L.sheath | 0 : at === 'hip' ? 1 : 0 }; }
  const w = WEAPON_MATRIX[key], b = w ? w.base : String(key).split('_')[0];
  if (!CARRY[b]) return null;
  return { base: b, two: TWO.test(b), at: CARRY[b], len: LEN[b], sheath: b === 'sword' || b === 'dagger' ? 1 : 0 };
}

// Un bouclier : { at } ('back' ou 'belt' pour la bocle) ; null sinon.
export function shieldInfo(key) {
  if (!key) return null;
  const L = ask('armOf', key); if (L && (L.kind === 'shield' || L.base === 'shield' || /^(buckler|bocle|targe|ecu|kite|pavise|pavois)/.test(L.base || ''))) return { at: L.carry === 'belt' ? 'belt' : 'back' };
  const a = ARMOR_MATRIX[key]; return (a && a.base === 'shield') || /^shield/.test(key) ? { at: 'back' } : null;
}

// Ce que l'être i porte et où. Remplit et rend `out` :
// { kid, wk, w, at, two, sheath, len, sh, shAt, lit, bag, roll, quiv, belt[], long[], top, kg } — wk clé complète (sword_iron), at emplacement
// rangé, sh clé du bouclier, bag 0 rien 1 besace 2 sac 3 gros ballot 4 hotte 5 sac en peau, quiv 1 flèches 2 carreaux, belt / long : clés visibles.
export function carryOf(s, i, out = {}) {
  const n = getNpc(s, i, N), e = (s.ext && s.ext[i]) || {}, g = e.gear || {}, inv = e.inv || {};
  out.kid = (n.ageLife & 7) < 2 && !(n.bitFlags & FL.PLAYER) ? 1 : 0; out.belt = []; out.long = []; out.top = ''; out.quiv = 0; out.bag = 0; out.roll = 0; out.kg = 0;
  const A = out.kid || n.bitFlags & FL.BEAST ? null : armInfo(g.weapon);
  out.wk = A ? g.weapon : ''; out.w = A ? A.base : ''; out.at = A ? A.at : ''; out.two = A ? A.two : false; out.sheath = A ? A.sheath : 0; out.len = A ? A.len : 0;
  const S = out.kid ? null : shieldInfo(g.off); out.sh = S ? g.off : ''; out.shAt = S ? S.at : '';
  out.lit = litOf(s, i) ? (e.lk ? 2 : 1) : 0; // 2 : la lanterne (obj_use, light.lightTorch.lantern)
  if (out.kid || n.bitFlags & FL.BEAST) return out;
  const role = npcRole(n, e), worn = {}; for (const k of [g.weapon, g.off, g.armor, g.head]) if (k && k !== 'fists') worn[k] = (worn[k] | 0) + 1;
  let gr = 0; for (const k in worn) if (inv[k]) gr += (itemInfo(k).grams | 0) * Math.min(inv[k], worn[k]);
  out.kg = Math.max(0, invKg(inv) - gr / 1000);
  for (const k of Object.keys(inv).sort()) {
    const c = (inv[k] | 0) - (worn[k] | 0); if (c <= 0) continue;
    const W = WEAPON_MATRIX[k] ? armInfo(k) : null;
    if (W) { if (/^(small|belt|hip)$/.test(W.at) && out.belt.length < MAXB) out.belt.push(k); else if (out.long.length < MAXL) out.long.push(k); continue; } // arme de rechange
    if (TOOL.test(k)) { if (out.belt.length < MAXB) out.belt.push(k); continue; }
    if (LONG.test(k)) { if (out.long.length < MAXL) out.long.push(k); continue; }
    if (k === 'arrow') { out.quiv = out.quiv || 1; continue; } if (k === 'bolt') { out.quiv = 2; continue; }
    if (k === 'torch' && !out.belt.includes('torch') && out.belt.length < MAXB) { out.belt.push('torch'); continue; }
    if (k === 'lantern' && !e.lk && out.belt.length < MAXB) { out.belt.push('lantern'); continue; } // éteinte : pendue à la ceinture
    if (DRINK.test(k) && !out.belt.includes('flask') && out.belt.length < MAXB) { out.belt.push('flask'); continue; }
    if (/^waterskin/.test(k) && !out.belt.includes('skin') && out.belt.length < MAXB) { out.belt.push('skin'); continue; } // la gourde en peau, à la hanche
    if (k === 'campfire') { out.roll = 1; continue; }
    if (!out.top) for (const [re, t] of TOP) if (re.test(k) && c >= 2) { out.top = t; break; }
  }
  if (carryOf.more && !out.belt.includes('skin') && out.belt.length < MAXB && carryOf.more(s, i, n, e)) out.belt.push('skin'); // gourde de route d'un voyageur (thirst_road.js)
  if (out.w === 'bow') out.quiv = out.quiv || 1; else if (out.w === 'crossbow') out.quiv = 2;
  if ((n.copper | 0) >= BAG.purse && out.belt.length < MAXB) out.belt.push((n.copper | 0) >= BAG.heavy ? 'purse_big' : 'purse');
  const kg = out.kg, by = kg >= BAG.big ? 3 : kg >= BAG.pack ? 2 : kg >= BAG.satchel ? 1 : 0, rb = n.bitFlags & FL.PLAYER ? 0 : ROLE_BAG[role] | 0;
  out.bag = rb === 4 ? (by >= 3 ? 3 : 4) : Math.max(by, rb);
  if (inv.hidebag > 0 && rb < 3) out.bag = 5; // fait de ses mains, il se voit, quoi qu'il contienne (balle du marchand et hotte du paysan passent devant)
  if (e.nosac) { out.bag = !hasBag(inv) ? 0 : out.bag === 5 ? 5 : Math.max(1, by); out.roll = 0; if (!out.bag) out.top = ''; } // né sans sac : rien au dos tant qu'il n'en a pas un (pocket.js)
  else if (role === 'beggar' || (n.bitFlags & FL.PLAYER && !out.bag && !g.armor)) out.roll = 1; // le baluchon du vagabond
  if (out.top && !out.bag) out.bag = 2; // un fagot se sangle sur un sac
  return out;
}

// Empreinte courte de ce qui se voit (le rendu ne remonte le montage que si elle change). drawn : arme en main (wield.js).
export function carrySig(c, drawn = 0) {
  return [c.wk, c.at, c.sh, c.shAt, c.lit, c.bag, c.roll, c.quiv, c.top, c.belt.join(','), c.long.join(','), drawn | 0].join('|');
}

// En quelques mots, pour la fiche et la parole : « Épée au fourreau, à la hanche ; bouclier au dos ; un sac à dos ».
export function carryText(s, i, drawn = 0) {
  const c = carryOf(s, i, {}), t = [];
  if (c.wk) t.push(itemInfo(c.wk).label + ' ' + (drawn ? SLOT_FR.hand : SLOT_FR[c.at] || ''));
  if (c.sh) t.push((drawn ? 'bouclier au bras' : c.shAt === 'belt' ? 'bocle à la ceinture' : 'bouclier au dos'));
  if (c.bag) t.push(BAG_FR[c.bag]);
  if (c.lit) t.push(c.lit === 2 ? 'une lanterne allumée' : 'une torche allumée');
  const s0 = t.join(' ; ').trim(); return s0 ? s0[0].toUpperCase() + s0.slice(1) : '';
}
