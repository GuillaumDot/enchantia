// www/src/wanted.js — Signalement, avis de recherche et reconnaissance (pur, 0 DOM/Three/aléa). Un témoin d'un méfait retient ce qu'il a
// vu : homme ou femme, cheveux, barbe, coiffe, vêtement et sa couleur, cape, arme, cicatrice au visage, taille. Le signalement voyage avec
// la nouvelle (tidings.js : t.sg) et se cloue au panneau du bourg (boards.js). Un garde, ou tout habitant qui a lu l'avis, compare ce qu'il
// voit à ce qu'on lui a dit : capuche rabattue, heaume, nuit noire, autres habits, et le héros passe ; même visage, même cape rouge, même
// épée, et il est reconnu. Celui qui l'a vu commettre le crime, ou qui le connaît, le reconnaît toujours. Reconnu, il est signalé : une
// nouvelle « vu à … » part du lieu (portée par les gens comme les autres) et la traque du bourg lésé se fie à elle (manhunt.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { deriveNpcLook, npcRole } from './npc_look.js';
import { marksOf } from './wounds.js';
import { lightAt } from './light.js';
import { soc, placeAt, placeName } from './repute.js';
import { tidOf, newsAt, birth } from './tidings.js';
import { carried, give, carrierOk } from './tid_carry.js';
import { inParty } from './relations.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const WANTED = Object.freeze({ see: 7, every: 10, ok: 0.75, min: 6, dark: 0.35, night: 0.85 });
// Traits : [sexe, coiffure, teinte, barbe, coiffe, vêtement, couleur, cape, arme, marque au visage, taille] ; poids de chacun.
const W = [3, 2, 2, 2, 1, 2, 1, 1, 1, 2, 1];
const STYLE = ['short', 'long', 'pony', 'bun', 'topknot', 'wild', 'bald'], STYLE_FR = ['courts', 'longs', 'noués en queue', 'en chignon', 'noués sur le crâne', 'hirsutes', ''];
const BEARD = ['none', 'full', 'short', 'mustache', 'goatee'], BEARD_FR = ['', 'une barbe fournie', 'une barbe courte', 'une moustache', 'un bouc'];
const HEAD = ['none', 'hood', 'cowl', 'kettle', 'nasal', 'horned', 'skullcap', 'fur', 'cap', 'straw', 'circlet', 'bandana'];
const HEAD_FR = ['tête nue', 'une capuche', 'un capuchon', 'un chapel de fer', 'un casque à nasal', 'un casque à cornes', 'une calotte', 'un bonnet de fourrure', 'un bonnet', 'un chapeau de paille', 'un cercle d\'or', 'un bandeau'];
const WEAR_FR = ['hardes|p', 'veste|f', 'tunique|f', 'robe|f', 'tablier|m', 'tabard|m', 'armure de cuir|f', 'cotte de mailles|f', 'armure de plates|f'];
const WEAR = ['rags', 'vest', 'tunic', 'robe', 'apron', 'tabard'];
const WPN = ['none', 'wpn_sword', 'wpn_axe', 'wpn_spear', 'wpn_bow', 'wpn_hammer', 'dagger', 'mace', 'staff'], WPN_FR = ['', 'une épée', 'une hache', 'une lance', 'un arc', 'un marteau de guerre', 'une dague', 'une masse', 'un bâton'];
const TINT_FR = ['noirs', 'bruns', 'châtains', 'blonds', 'roux', 'gris'], COL_FR = ['sombre', 'brun', 'rouge', 'vert', 'bleu', 'clair', 'gris'];
const col = (k, g) => { const w = COL_FR[k] || 'sombre'; return g === 'm' || /[e]$/.test(w) && g !== 'p' ? w : g === 'p' ? (/[es]$/.test(w) ? w.replace(/e$/, 'es') : w + 'es').replace(/ses$/, 'ses') : w + 'e'; };
const COVER = new Set([1, 2]), HELM = new Set([3, 4, 5, 6, 7]); // capuche : ni cheveux, ni barbe, ni visage ; casque : ni cheveux
const at = (L, v) => Math.max(0, L.indexOf(v));
function tint(c) { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, l = (r + g + b) / 3; return r - b < 24 && l > 110 ? 5 : r > g * 1.6 && r > 80 ? 4 : l < 36 ? 0 : l < 70 ? 1 : l < 110 ? 2 : 3; }
function hue(c) { if (!c) return 0; const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, l = (r + g + b) / 3; return l < 45 ? 0 : l > 150 ? 5 : r > g + 30 && r > b + 30 ? 2 : g > r + 8 && g >= b ? 3 : b > r + 8 ? 4 : Math.abs(r - b) < 20 && Math.abs(r - g) < 20 ? 6 : 1; }

// Le signalement de i tel qu'on le voit maintenant (tableau de 11 petits entiers).
export function sigOf(s, i = s.playerIdx) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, L = deriveNpcLook(n, e), mk = marksOf(e);
  const wear = L.armor >= 1 ? 5 + Math.min(3, L.armor) : at(WEAR, L.over);
  const face = mk.scar[0] || mk.cut[0] >= 2 || mk.band[0] || L.scar ? 1 : 0;
  return [L.sex | 0, at(STYLE, L.hair && L.hair.style), tint(L.hair ? L.hair.color : 0), at(BEARD, L.beard), at(HEAD, L.head), wear, hue(L.armor >= 2 ? 0 : L.overCol), L.cloak ? 1 + hue(L.cloak) : 0,
    at(WPN, L.weapon || L.tool || 'none'), face, L.height >= 1.01 ? 2 : L.height <= 0.93 ? 0 : 1];
}

// Ce qu'on lit sur l'avis : « Un homme grand, cheveux longs et roux, une barbe fournie, en cotte de mailles, cape rouge, une épée, une cicatrice au visage. »
export function describe(g) {
  if (!g) return 'Un vagabond armé, venu des routes.';
  const [sex, st, ti, be, hd, wr, co, cl, wp, fc, tall] = g, who = sex ? (tall === 2 ? 'Une grande femme' : tall === 0 ? 'Une petite femme' : 'Une femme') : (tall === 2 ? 'Un homme grand' : tall === 0 ? 'Un homme petit' : 'Un homme');
  const hair = COVER.has(hd) || HELM.has(hd) ? '' : st === 6 ? 'le crâne rasé' : `cheveux ${STYLE_FR[st]} et ${TINT_FR[ti]}`;
  const [wn, wg] = (WEAR_FR[wr] || WEAR_FR[0]).split('|');
  const bits = [hair, COVER.has(hd) ? '' : BEARD_FR[be], hd ? HEAD_FR[hd] : '', `en ${wn}${wr < 6 ? ' ' + col(co, wg) : ''}`, cl ? 'cape ' + col(cl - 1, 'f') : '', WPN_FR[wp], fc && !COVER.has(hd) ? 'une cicatrice au visage' : ''].filter(Boolean);
  return `${who}, ${bits.join(', ')}.`;
}

// À quel point ce qu'on voit (now) ressemble au signalement (g), de 0 à 1 ; null si l'on ne voit pas assez (capuche, nuit).
export function likeness(g, now, light = 1) {
  if (!g || !now) return null;
  const cover = COVER.has(now[4]), helm = HELM.has(now[4]), dark = light < WANTED.dark; let have = 0, same = 0;
  for (let k = 0; k < W.length; k++) {
    if ((k === 1 || k === 2) && (cover || helm || COVER.has(g[4]) || HELM.has(g[4]))) continue; // cheveux cachés, alors ou maintenant
    if ((k === 3 || k === 9) && (cover || COVER.has(g[4]))) continue; // visage dans l'ombre de la capuche
    if (dark && k !== 0 && k !== 5 && k !== 8 && k !== 10) continue; // la nuit, une silhouette : allure, vêtement, arme, taille
    have += W[k]; if (g[k] === now[k]) same += W[k];
  }
  if (g[0] !== now[0]) return 0;
  return have < WANTED.min ? null : (same / have) * (dark ? WANTED.night : 1);
}

// Les méfaits du héros dont le lieu `place` a le signalement : [{ t, d }] (dossier encore ouvert quelque part).
export function wantedAt(s, place) {
  const S = soc(s); if (place < 0 || !s.w || !s.w.nv) return [];
  return newsAt(s, place).filter((x) => x.t.k === 'deed' && x.t.sg && S.law[x.t.at] && S.law[x.t.at][0] >= 1);
}
// L'habitant i (du lieu tn, ou de là où il se tient) reconnaît-il le héros recherché ? Sans registre des nouvelles : oui (ancien comportement).
export function recognize(s, i, tn) {
  if (!s.w || !s.w.nv || s.playerIdx < 0) return true;
  const L = wantedAt(s, tn); if (!L.length) return true; // un dossier sans signalement (vieille sauvegarde) : comme avant
  const mine = carried(s, i); if (L.some((x) => mine.includes(x.t.i)) || (s.ext[i] && s.ext[i].op !== undefined)) return true; // il l'a vu faire, ou il le connaît
  const p = getNpc(s, s.playerIdx, P), now = sigOf(s), light = lightAt(s, p.gridX, p.gridY), sharp = npcRole(getNpc(s, i, N), s.ext[i]) === 'guard' ? 0.05 : 0;
  return L.some((x) => { const v = likeness(x.t.sg, now, light); return v !== null && v + sharp >= WANTED.ok; });
}

// Toutes les WANTED.every minutes : un habitant éveillé qui a lu l'avis et reconnaît le héros le signale (une fois par jour et par lieu).
export function stepWanted(s, clk) {
  if (!clk || s.minute % WANTED.every || s.playerIdx < 0 || !s.w || !s.w.nv || s.combat) return null;
  const p = getNpc(s, s.playerIdx, P), here = placeAt(p.gridX, p.gridY), u = 'v:' + s.day + ':' + here;
  if (tidOf(s).L.some((t) => t.u === u)) return null;
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N); if (Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY)) > WANTED.see || n.bitFlags & (FL.ASLEEP | FL.COMBAT) || inParty(s, i) || !carrierOk(s, i, n)) continue;
    const tn = placeAt(n.gridX, n.gridY) >= 0 ? placeAt(n.gridX, n.gridY) : (s.ext[i] || {}).town ?? -1, L = wantedAt(s, tn); if (!L.length || !recognize(s, i, tn)) continue;
    const t = birth(s, 'seen', { u, at: here >= 0 ? here : -1, x: p.gridX, y: p.gridY, lv: 1, a: [L[0].t.i, i] }); give(s, i, t.i);
    s.events.push({ t: 'spotted', by: i, town: tn, at: here, tick: s.tick }); // le fil du guet peut crier à la garde
    return t;
  }
  return null;
}
// Ligne d'un signalement : « On t'a vu à Gué-du-Moulin. »
export const seenLine = (t) => (t.at >= 0 ? `On a vu le recherché ${placeName(t.at).startsWith('Les ') ? 'aux ' + placeName(t.at).slice(4) : 'à ' + placeName(t.at)}.` : 'On a vu le recherché sur les chemins.');
