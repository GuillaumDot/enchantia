// www/src/map_data.js — Données pures de la carte et de la boussole : lieux découverts, objectif suivi, caps, couleurs.
// Repère : case (x, y) -> monde (2x, 2y) ; nord = -y (haut de la carte) ; cap en radians, sens horaire depuis le nord.
import { LOCATIONS } from './data_world.js';
import { revealFog, inspectSecretSite } from './explore.js';
import { farFog } from './fog_far.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { OUTER } from './settle_strait.js';
import { featsIn, FEAT_FR } from './biome_feat.js';
import { ugOf } from './mine_map.js'; import { depthOf } from './under.js';
const FEAT_ICON = ['', '≈', '✿', '◌', '▲', '♣', '♨', '☗', '◓'], FT = []; // curiosités naturelles découvertes (étang, clairière, cercle de pierres…)
const TOWN_ICON = { city: '♜', village: '⌂', hamlet: '⌂', cross: '✚', inn: '🍺', lumber: '🪓', shrine: '✟', bandit: '☠',
  mine: '⚒', fisher: '⚓', ruin: '☠', tower: '♖', hermit: '❦', nomad: '⛺', stones: '◌', hunt: '➶', graves: '✟', hut: '♣', mark: '✦', bridge: '♖', parvis: '◌', citadel: '♜', runes: '♖', quay: '⚓', quarry: '⚒', coron: '⌂' }; // lieux du grand monde (settle_camps.js)

export const PLACE_NAMES = Object.freeze({ tavern: 'Taverne', tavern_port: 'Taverne du port', smithy: 'Forge', mill: 'Moulin', market: 'Marché',
  temple: 'Temple', barracks: 'Caserne', prison: 'Prison', bathhouse: 'Bains', herbalist: 'Herboriste', stable: 'Écurie',
  black_market: 'Marché noir', cemetery: 'Cimetière', campfire: 'Feu de camp', chest: 'Coffre', pin: 'Repère', wp: 'Objectif' });
// Glyphes lisibles à toute taille (pas d'image à charger) ; une couleur par famille de lieu.
export const PLACE_ICONS = Object.freeze({ tavern: '🍺', tavern_port: '⚓', smithy: '⚒', mill: '✣', market: '⚖', temple: '✝', barracks: '⚔',
  prison: '⛓', bathhouse: '♨', herbalist: '❦', stable: '♞', black_market: '☠', cemetery: '✟', campfire: '🔥', chest: '▣', pin: '✦', wp: '◆' });
export const PIN_KINDS = Object.freeze([['pin', 'Repère'], ['danger', 'Danger'], ['loot', 'Trésor'], ['cave', 'Grotte'], ['camp', 'Camp']]);
const PIN_ICON = ['✦', '⚠', '✚', '◒', '⛺'];
const TAU = Math.PI * 2;

export const wrapAngle = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
export const bearingTo = (px, py, x, y) => Math.atan2(x - px, -(y - py)); // 0 = nord, +π/2 = est
export const camBearing = (rotA) => wrapAngle(-(rotA || 0)); // la caméra regarde vers -(sin yaw, cos yaw)
export const cellsToM = (d) => d * 2; // 1 case = 2 m
export const fmtDist = (cells) => { const m = cellsToM(cells); return m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m / 5) * 5 + ' m'; };

// Tous les lieux connus du joueur : lieux du monde sous brouillard levé, feux/coffres vus, repères posés à la main.
export function knownPlaces(s, out = []) {
  out.length = 0;
  for (const t of SETTLEMENTS) if (revealFog.isRevealed(s, t.x, t.y)) out.push({ x: t.x, y: t.y - (t.r ? 3 : 0), kind: 'town', town: t.kind, name: t.name, icon: TOWN_ICON[t.kind] || '⌂' }); // villes nommées (settlement.js)
  for (const t of [...SITES, ...OUTER.places]) if (revealFog.isRevealed(s, t.x, t.y)) out.push({ x: t.x, y: t.y, kind: 'town', town: t.kind, name: t.name, icon: TOWN_ICON[t.kind] }); // relais, camps, autel, repaire
  for (const l of LOCATIONS) if (revealFog.isRevealed(s, l.x, l.y)) out.push({ x: l.x, y: l.y, kind: l.key, name: PLACE_NAMES[l.key] || l.key, icon: PLACE_ICONS[l.key] || '•', zone: l.zone });
  for (const U of ugOf(s).list) if (U.wild || U.made) { const [x, y] = U.m.cave; if ((U.made && U.m.by < 0) || revealFog.isRevealed(s, x, y)) out.push({ x, y, kind: 'mine', name: U.name, icon: TOWN_ICON.mine }); } // vieilles mines et mines ouvertes (mine_map.js)
  for (const f of featsIn(s.seed, -256, -256, 255, 255, FT)) if (revealFog.isRevealed(s, f.x, f.y)) out.push({ x: f.x, y: f.y, kind: 'feat', feat: f.k, name: FEAT_FR[f.k], icon: FEAT_ICON[f.k], minor: true });
  farFog.each(s, (tx, ty) => { for (const f of featsIn(s.seed, tx * 64, ty * 64, tx * 64 + 63, ty * 64 + 63, FT)) if (farFog(s, f.x, f.y)) out.push({ x: f.x, y: f.y, kind: 'feat', feat: f.k, name: FEAT_FR[f.k], icon: FEAT_ICON[f.k], minor: true }); }); // et celles du lointain, dalle vue par dalle vue
  const seen = new Set();
  for (const st of s.structures || []) {
    if (st.kind !== 'campfire' && st.kind !== 'chest') continue;
    const k = (st.x >> 3) + ',' + (st.y >> 3); // un seul symbole par îlot de 8 cases (camps)
    if (seen.has(k) || !revealFog.isRevealed(s, st.x, st.y)) continue;
    seen.add(k); out.push({ x: st.x, y: st.y, kind: st.kind, name: PLACE_NAMES[st.kind], icon: PLACE_ICONS[st.kind], minor: true });
  }
  (s.pins || []).forEach((p, i) => out.push({ x: p.x, y: p.y, kind: 'pin', pin: i, name: inspectSecretSite.FR[p.label] || p.label || 'Repère', icon: PIN_ICON[p.icon] || '✦' }));
  if (knownPlaces.more) knownPlaces.more(s, out); // lieux baptisés par l'histoire (toponym.js)
  return out;
}
knownPlaces.more = null;

// Objectif suivi (sauvegardé avec les réglages) : { x, y, name }.
export function getWaypoint(s) { const w = s.settings && s.settings.wp; return w && Number.isFinite(w.x) ? w : null; }
export function setWaypoint(s, x, y, name = 'Objectif') {
  if (!s.settings) s.settings = {};
  s.settings.wp = x == null ? null : { x: x | 0, y: y | 0, name: String(name).slice(0, 32) };
  return s.settings.wp;
}

// Marques de la boussole : objectif (prioritaire) puis les lieux connus les plus proches (hors case du joueur).
export function compassMarks(s, px, py, max = 4, range = 160) {
  const wp = getWaypoint(s), marks = [];
  if (wp) {
    const d = Math.hypot(wp.x - px, wp.y - py);
    if (d < 2.5 && (!wp.dk || wp.dk === depthOf(s.dv.getInt16(s.playerIdx * 64 + 4, true)))) { setWaypoint(s, null); s.events && s.events.push({ t: 'waypoint_reached', name: wp.name, tick: s.tick }); }
    else marks.push({ b: bearingTo(px, py, wp.x, wp.y), d, name: wp.name, icon: PLACE_ICONS.wp, wp: true });
  }
  if (compassMarks.more) compassMarks.more(s, px, py, marks); // l'ouvrage du patron quand il faut y aller (work_clock.workMark)
  const list = knownPlaces(s).filter((p) => !p.minor || p.kind === 'campfire');
  for (const p of list) p.d = Math.hypot(p.x - px, p.y - py);
  list.sort((a, b) => a.d - b.d);
  for (const p of list) {
    if (marks.length >= max || p.d > range) break;
    if (p.d < 3 || (wp && p.x === wp.x && p.y === wp.y)) continue;
    marks.push({ b: bearingTo(px, py, p.x, p.y), d: p.d, name: p.name, icon: p.icon });
  }
  return marks;
}
compassMarks.more = null;

// Couleur de carte d'une case (bits GridCell4B) : surface, humidité, couvert, relief. Sortie [r, g, b] réutilisée.
const SURF_RGB = [null, [112, 86, 58], [176, 148, 102], [118, 114, 106], [46, 84, 110], [128, 104, 60], [96, 90, 96], [226, 230, 236], [90, 72, 56], [150, 144, 132]]; // 9 : dalles de ville
export function cellColor(v, out = [0, 0, 0]) {
  const surf = v & 15, moist = (v >> 7) & 7, cover = (v >> 10) & 3, h = (v >> 12) & 3;
  let c = SURF_RGB[surf];
  if (!c) { const k = moist / 7; c = [128 - 62 * k, 128 - 36 * k, 70 - 24 * k]; } // herbe : sèche (ocre) -> grasse (vert sombre)
  let r = c[0], g = c[1], b = c[2];
  if (cover === 2) { r *= 0.55; g *= 0.68; b *= 0.55; } else if (cover === 1) { r *= 0.82; g *= 0.88; b *= 0.8; } // forêt / broussailles
  const lift = 1 + h * 0.09; out[0] = Math.min(255, r * lift) | 0; out[1] = Math.min(255, g * lift) | 0; out[2] = Math.min(255, b * lift) | 0;
  return out;
}
