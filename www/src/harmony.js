// www/src/harmony.js — L'accord des couleurs d'une tenue (pur, rendu seulement), à la façon des costumiers de Red Dead Redemption
// et des ensembles de Skyrim : une seule couleur forte (la surcouche teinte, la livrée, la cotte aux armes), le reste en neutres
// accordés ; des valeurs étagées d'une couche à l'autre (chemise de lin claire, gilet plus sombre, braies plus sombres encore,
// bottes et ceinture d'un même cuir) ; capuche taillée dans la cape ; bonnet de feutre, pas de teinture sur la tête du paysan.
// Les corps de métier et les bandes s'habillent d'un même ensemble : le guet d'un bourg partage braies, bottes et cape ; les
// soldats du roi l'azur et le noir ; une bande la couleur de son brassard sur la tête et les épaules. La bourse se voit encore :
// le riche a le lin blanchi et le cuir ciré, le pauvre des tons passés et proches. Appelé à la fin de npc_look.deriveNpcLook.
// Ne touche ni la couleur forte (garb.js, signs.js), ni le camail, ni la fourrure : seulement ce qui l'accompagne.

const hs = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
// Couleur 0xRRGGBB <-> [teinte 0-360, saturation 0-1, clarté 0-1] (espace sRGB, celui des tables de couleurs).
export function toHsl(c) {
  const r = ((c >>> 16) & 255) / 255, g = ((c >>> 8) & 255) / 255, b = (c & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < 1e-6) return [0, 0, l];
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360;
  return [h, d / (1 - Math.abs(2 * l - 1)), l];
}
export function toHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2, k = Math.floor(h / 60) % 6;
  const [r, g, b] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][k];
  return (Math.round((r + m) * 255) << 16) | (Math.round((g + m) * 255) << 8) | Math.round((b + m) * 255);
}
export const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
const mixHue = (a, b, t) => { let d = ((b - a + 540) % 360) - 180; return (a + d * t + 360) % 360; };
// Ramène une couleur dans une plage : saturation au plus sMax, clarté entre lo et hi, teinte tirée vers `hue` de `t`.
const tone = (c, sMax, lo, hi, hue = null, t = 0) => { const [h, s, l] = toHsl(c); return toHex(hue == null ? h : mixHue(h, hue, t), Math.min(s, sMax), cl(l, lo, hi)); };
const lum = (c) => toHsl(c)[2];

export const LINEN = Object.freeze([0xa49a82, 0x948a72, 0x8c8676, 0x9c8e70, 0xb4aa94]); // lin écru, chanvre, laine grise, bis ; lin blanchi des aisés
const CANVAS = [0x9a8e74, 0x8a8068, 0x7e7666]; // toile des tabliers de travail
const FELT = [0x3a3028, 0x2e2c2a, 0x4a3e30, 0x3e3830]; // feutre des bonnets
const LEATHER = [0x5a4430, 0x4a3020, 0x3a2618, 0x2a1c14]; // cuir usé et clair -> cuir ciré et sombre, selon la bourse
const ROYAL = 0x1c2a5a, MAIL = 0x6a6e74, FUR = 0x4a3a2c;
const LEATHER_APRON = /^(smith|mason)$/; // tablier de cuir (région cuir du modèle) ; les autres sont de toile (gfx_cloth.clothApron)

// Ensemble d'un corps ou d'une bande (Skyrim) : mêmes braies, bottes, cape et capuche pour tous ses membres.
function setOf(L, ext) {
  const sg = L.sg || {}, role = L.role;
  if (L.overCol === ROYAL && (role === 'king' || sg.sh === 11)) return { k: 'royal', pants: 0x2a2c34, boots: 0x221812, cloak: 0x182246, shirt: 0x9a9488 };
  if (role === 'guard' && L.town >= 0) { const f = toHsl(L.overCol), h = hs(L.town + 1, 41); return { k: 'watch', pants: h & 1 ? 0x2e2c2a : 0x3a3026, boots: LEATHER[2 + (h >>> 3 & 1)], cloak: toHex(f[0], Math.min(f[1], 0.42), cl(f[2] * 0.62, 0.1, 0.2)), shirt: LINEN[(h >>> 5) % 4] }; }
  if (sg.fl & 1 && sg.bd) { const b = toHsl(sg.bd); return { k: 'band', pants: toHex(b[0], 0.08, 0.15), boots: LEATHER[1], cloak: toHex(b[0], Math.min(b[1], 0.3), cl(b[2] * 0.55, 0.1, 0.2)), head: toHex(b[0], Math.min(b[1], 0.5), cl(b[2] * 0.8, 0.14, 0.3)) }; }
  return null;
}

// Accorde la tenue L (déjà passée par garb, signs et wear) : retourne L. Même PNJ -> même accord (hachage, jamais d'aléa).
export function harmonyLook(L, npc, ext) {
  const role = L.role; if (role === 'beast' || !L.shirt) return L;
  const id = npc.entityId | 0, h = (k) => hs(id, 950 + k), w = (L.sg && L.sg.w) ?? 0.4, poor = L.poor || w < 0.22, rich = w >= 0.62;
  const over = L.over && L.over !== 'none', apron = L.over === 'apron', S = setOf(L, ext);
  // Tablier : de cuir au forgeron et au maçon (couleur des bottes), de toile écrue aux autres (meunier, aubergiste, paysan).
  if (apron) { L.apron = LEATHER_APRON.test(L.trade || role) ? 0 : 1; if (!L.apron) L.overCol = LEATHER[2]; else if (!/^(miller|innkeeper|herbalist|fisher)$/.test(L.trade)) L.overCol = CANVAS[h(1) % 3]; if (L.apron && L.pat >= 2 && L.pat < 4) L.pat = 0; } // pas de carreaux sur un tablier
  const A = toHsl(over ? L.overCol : L.shirt), aL = A[2]; // la couleur forte : la surcouche, sinon la chemise qui se voit seule
  // Chemise : lin clair sous un gilet ou une tunique sombre ; plus sombre sous un tablier clair ; seule, elle garde sa teinte.
  if (S && S.shirt) L.shirt = S.shirt;
  else if (over && !(apron && L.apron) && aL < 0.42) { const b = h(2) % 4 === 0 ? tone(L.shirt, 0.2, 0.44, 0.52) : rich ? LINEN[4] : LINEN[h(3) % 4]; L.shirt = poor ? tone(b, 0.12, 0.36, 0.42) : b; }
  else if (over) L.shirt = tone(L.shirt, 0.3, 0.24, Math.max(0.26, aL - 0.12));
  else L.shirt = tone(L.shirt, rich ? 0.45 : poor ? 0.2 : 0.32, 0.28, 0.48);
  const top = over ? aL : lum(L.shirt); // ce qui se voit au-dessus de la ceinture
  // Braies : neutre sombre, un cran sous la couleur forte (au-dessus si elle est très sombre), jamais deux teintures vives.
  if (S) L.pants = S.pants;
  else { const [ph] = toHsl(L.pants), dark = top < 0.22, lo = dark ? top + 0.08 : 0.12, hi = dark ? top + 0.14 : Math.max(0.13, Math.min(0.27, top - 0.07)); L.pants = toHex(ph, poor ? 0.1 : 0.17, cl(lum(L.pants), lo, hi)); }
  // Bottes et ceinture : un seul cuir, plus ciré quand la bourse le permet ; un cran d'écart avec les braies.
  if (S) L.boots = S.boots;
  else { let k = cl(Math.round(w * 4 - 0.6) + ((h(4) % 3) - 1) * (poor ? 0 : 1), 0, 3); if (Math.abs(lum(LEATHER[k]) - lum(L.pants)) < 0.035) k = k > 1 ? k - 2 : k + 2; L.boots = LEATHER[k]; }
  L.belt = L.boots;
  if (apron && !L.apron) L.overCol = L.boots;
  // Cape : tissée dans les tons de l'ensemble (entre la couleur forte et les braies), sombre ; la fourrure reste fourrure.
  if (L.cloak && !L.fur && L.cloak !== FUR && !L.ck) {
    if (S) L.cloak = S.cloak;
    else { const [ch, , cL] = toHsl(L.cloak), ph = toHsl(L.pants)[0], hue = mixHue(A[0], ph, 0.5); let lv = cl(cL, 0.14, 0.25); if (Math.abs(lv - top) < 0.05) lv = top > 0.2 ? top - 0.06 : top + 0.07; L.cloak = toHex(mixHue(ch, hue, 0.75), Math.min(0.28, A[1] * 0.8 + 0.05), cl(lv, 0.1, 0.3)); }
  }
  // Lin blanchi du voile et du béguin, feutre du chapeau, laine du bonnet, teinture sourde du chaperon ; le scapulaire du froc, plus sombre que lui.
  if (!L.hk) {
    if (L.head === 'veil' || L.head === 'biggin') L.headCol = poor ? LINEN[1] : rich ? LINEN[4] : LINEN[h(7) % 4];
    else if (L.head === 'felt') L.headCol = FELT[h(5) % 4]; else if (L.head === 'tuque' || L.head === 'chaperon') { const b = toHsl(L.headCol || L.pants), gap = hueGap(b[0], A[0]); L.headCol = toHex(gap > 40 && gap < 140 && A[1] > 0.2 ? A[0] : b[0], Math.min(b[1], 0.42), cl(b[2], 0.16, 0.34)); }
  }
  if (L.over === 'habit' && !L.head.startsWith('ch') && !L.hk) L.headCol = toHex(A[0], Math.min(A[1], 0.3), cl(aL * 0.55, 0.08, 0.2));
  // Coiffe : capuche taillée dans la cape (ou les braies), foulard accordé à la couleur forte, bonnet de feutre sans surcouche.
  if (L.headCol !== MAIL && !L.hk) {
    if (S && S.head && (L.head === 'bandana' || L.head === 'hood')) L.headCol = S.head;
    else if (L.head === 'hood') L.headCol = L.cloak || (S ? S.cloak : tone(L.pants, 0.2, 0.16, 0.3));
    else if (L.head === 'bandana' && L.headCol) { const b = toHsl(L.headCol), gap = hueGap(b[0], A[0]); L.headCol = gap > 35 && gap < 140 && b[1] > 0.2 && A[1] > 0.2 ? toHex(A[0], Math.min(b[1], A[1]), cl(b[2], 0.18, 0.36)) : tone(L.headCol, 0.5, 0.14, 0.38); }
  }
  if (!over && L.head === 'cap') L.overCol = rich ? tone(L.shirt, 0.3, 0.2, 0.3) : FELT[h(5) % 4];
  // Galon : l'or et les livrées restent ; sinon ton sur ton (un cran plus sombre) ou liseré de lin chez les aisés.
  if ((!S || S.k === 'band') && role !== 'priest' && role !== 'king' && role !== 'warlord' && role !== 'guard' && role !== 'merc' && !(L.trim === 0x9a7a3a && rich)) L.trim = rich && h(6) & 1 ? LINEN[4] : toHex(A[0], Math.min(A[1], 0.45), cl(aL * 0.65, 0.08, 0.3));
  L.suit = S ? S.k : '';
  return L;
}
