// www/src/ui_flick.js — Géométrie pure des gestes de menu (sans DOM) : l'éventail du Sceau (menu au glisser du pouce, deux
// couronnes en quart de cercle), le glisser horizontal qui tourne une page du Grimoire, et l'ordre des pages d'une fenêtre.
// Le Sceau est dans un coin haut-droit : l'éventail s'ouvre vers la gauche (174°) et vers le bas (96°), angles écran (y vers le bas) ;
// 6° de marge de chaque côté pour que les pétales du bord ne touchent ni le haut ni le bord droit de l'écran.

export const FAN = Object.freeze({ inner: 208, outer: 284, dead: 30, from: 174, to: 96 }); // rayons en px CSS (pétales de 68 px côte à côte), zone morte au centre

// Angle (degrés) de chaque pétale d'une couronne de n pétales, réparti de `from` à `to` (bornes comprises).
export function fanAngles(n, from = FAN.from, to = FAN.to) {
  if (n <= 1) return [(from + to) / 2];
  const out = [];
  for (let i = 0; i < n; i++) out.push(from + (to - from) * i / (n - 1));
  return out;
}

// Position (px, depuis le centre du Sceau) de chaque pétale : rings = [nb intérieur, nb extérieur].
export function fanLayout(rings, fan = FAN) {
  const pos = [];
  rings.forEach((n, r) => fanAngles(n, fan.from, fan.to).forEach((a, i) => {
    const t = a * Math.PI / 180, R = r ? fan.outer : fan.inner;
    pos.push({ ring: r, i, a, x: Math.round(Math.cos(t) * R), y: Math.round(Math.sin(t) * R) });
  }));
  return pos;
}

// Pétale visé par un pouce à (dx, dy) du centre : { ring, i } ou null dans la zone morte. Le secteur se choisit à l'angle seul
// (un geste appris se fait sans regarder) ; la couronne à la distance (court = usuel, long = rare). Hors du quart, l'angle est
// ramené au bord le plus proche : glisser vers le haut vise la gauche, vers la droite vise le bas.
export function flickPick(dx, dy, rings, fan = FAN) {
  const d = Math.hypot(dx, dy);
  if (d < fan.dead) return null;
  let a = Math.atan2(dy, dx) * 180 / Math.PI; // -180..180, 90 = bas, 180 = gauche
  if (a < 0) a = a < -90 ? 180 : 90;
  const lo = Math.min(fan.from, fan.to), hi = Math.max(fan.from, fan.to);
  a = Math.max(lo, Math.min(hi, a));
  let ring = rings.length > 1 && rings[1] > 0 && d > (fan.inner + fan.outer) / 2 ? 1 : 0;
  if (!rings[ring]) ring = 0;
  const n = rings[ring], k = n <= 1 ? 0 : Math.round((a - fan.from) / (fan.to - fan.from) * (n - 1));
  return { ring, i: Math.max(0, Math.min(n - 1, k)) };
}

// Glisser horizontal = tourner la page : 1 (page suivante, doigt vers la gauche), -1 (précédente), 0 (rien). Assez long,
// franchement horizontal, assez vif : un défilement vertical ou une hésitation ne tournent rien.
export function swipeOf(dx, dy, ms) {
  if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.8 || ms > 650) return 0;
  return dx < 0 ? 1 : -1;
}

// Page voisine dans une fenêtre : counts[t] = nombre de pages de l'onglet t (1 si l'onglet n'a qu'un rendu).
// On parcourt les pages de l'onglet, puis l'onglet suivant ; null au bout (pas de boucle : la page « rebondit »).
export function turnPage(counts, tab, page, dir) {
  const n = counts.length; if (!n || !dir) return null;
  let t = Math.max(0, Math.min(n - 1, tab | 0)), p = Math.max(0, Math.min((counts[t] || 1) - 1, page | 0));
  p += dir;
  if (p < 0) { t--; if (t < 0) return null; p = (counts[t] || 1) - 1; }
  else if (p >= (counts[t] || 1)) { t++; if (t >= n) return null; p = 0; }
  return [t, p];
}
