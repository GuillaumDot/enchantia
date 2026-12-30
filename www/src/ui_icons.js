// www/src/ui_icons.js — Icônes d'objets peintes en SVG (aplats ombrés, contour sombre, métal teinté selon le matériau). Aucune image à charger.
// Un dessin = suite de formes « jeton:tracé » séparées par ';'. Jeton = lettre de la palette ; « ! » = sans contour ; « ~ » = trait seul.
// Tracé : chemin SVG, ou cX,Y,R[,RY] pour un disque/ellipse. Boîte 48x48 ; `r` = rotation autour du centre (armes dessinées debout).
import { GEAR_ART } from './ui_icons_gear.js';
import { GOODS_ART } from './ui_icons_goods.js';
import { ARMS_ART } from './ui_icons_arms.js';
import { WEAR_ART } from './ui_icons_wear.js';

export const MAT_COLOR = { wood: '#b08a5a', bronze: '#c98a4a', iron: '#a8acb2', steel: '#d6dce4', silver: '#e8e8f0', starsteel: '#8ab4ff', flesh: '#d8c8a4' };
const METAL = { // [base, clair, ombre]
  wood: ['#a87a48', '#cfa06a', '#74502c'], bronze: ['#c4823e', '#efb878', '#8a5424'], iron: ['#959aa3', '#c9cdd5', '#5f646d'], steel: ['#bcc5d0', '#f2f5fa', '#7e8794'],
  silver: ['#d9d9e6', '#ffffff', '#9a9ab0'], starsteel: ['#6a98ee', '#bcd8ff', '#3a5cae'], flesh: ['#d8b48c', '#f0d6b4', '#a8845c'], coal: ['#3a3836', '#5e5a56', '#1c1a18'],
  clay: ['#b0683e', '#d8946a', '#7a4224'], lime: ['#d8d2c0', '#f4f0e4', '#a09a86'], flint: ['#5a5650', '#8c867c', '#302e2a'], sulfur: ['#d9c93a', '#f2e88a', '#9a8a18'], crystal: ['#a8dce8', '#e8fbff', '#5a9aaa'], orichalc: ['#e08a4a', '#ffc890', '#9a4e1c'] };
const INK = '#140e09';
const BASE = { W: '#8a5a2e', w: '#5a381a', V: '#b98848', E: '#7c4a28', e: '#4c2c16', F: '#a8703e', C: '#b9a27a', c: '#86704c', G: '#e2b24e', g: '#9a6e1e',
  R: '#b9402c', r: '#76241a', B: '#eadfc6', b: '#b4a586', K: '#1e1610', N: '#6f9a3c', n: '#3f6226', Q: '#a8d070', U: '#5187c8', u: '#2c5488',
  Y: '#d9a556', y: '#a06c28', I: '#f2dca4', S: '#8c8a84', s: '#5a5854', J: '#b8b6b0', P: '#c8604a', p: '#8a3626', X: '#7a4a9a', x: '#4a2a64' };
const ALIAS = { helm: 'helm_nasal', hood: 'helm_hood', care: 'bandage', food: 'bread', drink: 'ale', ammo: 'arrow', turnip: 'crop', barley: 'wheat', hops: 'herb', sage: 'herb', nightshade: 'herb',
  yarrow: 'herb', mandrake: 'herb', moss: 'herb', ember_root: 'herb', berries: 'grape', water: 'flask', spirit: 'flask', oil: 'flask', salt: 'wheat_seed', fat: 'meat', tusk: 'bones', antler: 'bones',
  scale: 'hide', heart: 'meat', reed: 'flax', resin: 'honey', mushroom: 'crop', copper: 'coin', relic: 'coin', torch: 'campfire', rope: 'm_leather',
  paper: 'scroll', snare: 'trap', bear_trap: 'trap', spike_pit: 'trap', tripwire_bell: 'trap', oil_slick: 'trap', deadfall: 'trap' };
const ART = Object.assign({}, GEAR_ART, GOODS_ART, ARMS_ART, WEAR_ART), CACHE = new Map(); // ARMS_ART : armes, armures, boucliers, coiffes ajoutés (arms.js)

// Étoffe teinte (« cl_gown:#6a2a24 ») : [base éclaircie pour se lire en petit, clair, ombre].
function dyed(t) {
  if (t[0] !== '#') return null; const c = parseInt(t.slice(1), 16), k = (f, a) => '#' + [16, 8, 0].map((b) => Math.min(255, Math.round(((c >> b) & 255) * f + a)).toString(16).padStart(2, '0')).join('');
  return [k(1.25, 14), k(1.6, 34), k(0.7, 0)];
}
function shape(tok, d, pal) {
  const col = pal[tok[0]] || '#888', f = tok[1];
  const paint = f === '~' ? `fill="none" stroke="${col}" stroke-width="2"` : f === '!' ? `fill="${col}"` : `fill="${col}" stroke="${INK}" stroke-width="1.5"`;
  if (d[0] === 'c') { const [x, y, rx, ry] = d.slice(1).split(','); return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry || rx}" ${paint}/>`; }
  return `<path d="${d}" ${paint}/>`;
}

export function iconArt(id) { // id connu ? (les ids « base:matériau » portent leur teinte, ex. ingot:steel)
  const k = String(id || '').split(':')[0];
  return ART[k] || ART[ALIAS[k]] || null;
}

export function iconSvg(id, mat) { // chaîne SVG 48x48 ; `mat` teinte les parties métalliques (M/H/L)
  const parts = String(id || '').split(':'), tint = mat || parts[1] || 'iron', key = parts[0] + '|' + tint;
  let out = CACHE.get(key); if (out) return out;
  const a = iconArt(id) || ART.material, m = METAL[tint] || dyed(tint) || METAL.iron, pal = Object.assign({ M: m[0], H: m[1], L: m[2] }, BASE);
  let body = ''; for (const p of a.d.split(';')) { const i = p.indexOf(':'); body += shape(p.slice(0, i), p.slice(i + 1), pal); }
  if (a.r) body = `<g transform="rotate(${a.r} 24 24)">${body}</g>`;
  out = `<svg viewBox="0 0 48 48" width="1em" height="1em" fill-rule="evenodd" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
  CACHE.set(key, out); return out;
}
// Le même dessin, dressé dans une place de w × h cases (grille du sac) : une arme peinte en biais s'y tient droite, ou couchée. '' : dessin sans biais.
iconSvg.up = (id, mat, w, h) => {
  const a = iconArt(id); if (!a || a.r !== 45) return ''; const long = Math.max(w, h), L = 66, S = Math.max(30, (L * Math.min(w, h)) / long), box = h >= w ? `${24 - S / 2} -10 ${S} ${L}` : `-10 ${24 - S / 2} ${L} ${S}`;
  return iconSvg(id, mat).replace('viewBox="0 0 48 48" width="1em" height="1em"', `viewBox="${box}" width="100%" height="100%"`).replace('rotate(45 24 24)', h >= w ? 'rotate(0)' : 'matrix(0 1 -1 0 48 0)');
};
