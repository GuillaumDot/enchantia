// www/src/flora_cap.js — Plafonds des calques de flore (pur) : combien d'instances chaque calque peut dessiner, par palier de qualité,
// et ce qui se passe quand la demande dépasse. Avant : la fenêtre se balaie du nord au sud et ce qui dépassait était jeté, donc tout le
// sud de l'écran restait vide. Ici un calque plein s'éclaircit PARTOUT : chaque instance a un tirage u, on ne garde que u < l.keep et
// on resserre keep d'un cran en tassant le tampon. Le résultat ne dépend pas de l'ordre de balayage. Les arbres, rochers, souches et
// troncs (qui font une bosse ou un obstacle) ne s'éclaircissent jamais : leurs plafonds dépassent la plus forte demande mesurée.
const TIER = { // [palier 0, 1, 2]
  grass1: [950, 1950, 3400], grass2: [950, 1950, 3400], flower: [620, 1300, 1900], fern: [460, 850, 1200], lily: [440, 720, 1050], lilyp: [100, 150, 210],
  reeds: [260, 420, 600], reedbank: [160, 260, 380], tuft: [220, 400, 560], bush1: [160, 270, 380], bush2: [160, 270, 380], bush3: [160, 270, 380],
  brush: [290, 440, 600], pebble: [300, 480, 700], mush: [80, 140, 180]
};
const HARD = { rock: 620, dead: 340, log: 140, stump: 180, swamp: 200 };
const STEP = 0.86; // un cran d'éclaircie : assez fin pour que le calque reste rempli à 86 % au moins

export function floraCap(name, max) { return HARD[name] || (TIER[name] ? TIER[name][2] : max); } // taille du tampon : le palier le plus haut
floraCap.TIER = TIER;
floraCap.soft = (name) => !!TIER[name];

const hc = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// Début d'un tracé : plafonds du palier ; un calque qui débordait repart du cran que demandait le tracé précédent (pas de clignotement).
floraCap.begin = (ctx) => {
  const t = Math.max(0, Math.min(2, ctx.tier | 0));
  for (const l of ctx.flora) {
    const c = TIER[l.name]; if (!c) continue;
    if (!l.u) { l.size = l.max; l.u = new Float32Array(l.size); l.keep = 1; l.was = 0; }
    const max = Math.min(c[t], l.size), want = l.max === max ? l.was / l.keep : 0; // demande du tracé précédent
    l.max = max; l.keep = 1; l.was = 0; while (want * l.keep > max) l.keep *= STEP;
  }
};

// Y a-t-il une place pour l'instance (x, y, k) du calque l ? Si oui l'appelant l'écrit au rang l.n.
floraCap.room = (l, x, y, k) => {
  if (!l.u) return l.n < l.max;
  const u = hc(x, y, k + 211); if (u >= l.keep) return false;
  while (l.n >= l.max) { l.keep *= STEP; pack(l); if (u >= l.keep) return false; }
  l.u[l.n] = u; l.was = l.n + 1; return true;
};

function pack(l) { // ne garde que u < keep, dans l'ordre : matrices et teintes du calque (et de ses feuilles) tassées sur place
  let j = 0; const im = l.im2 ? [l.im, l.im2] : [l.im];
  for (let i = 0; i < l.n; i++) {
    if (l.u[i] >= l.keep) continue;
    if (i !== j) { l.u[j] = l.u[i]; for (const m of im) { m.instanceMatrix.array.copyWithin(j * 16, i * 16, i * 16 + 16); if (m.instanceColor) m.instanceColor.array.copyWithin(j * 3, i * 3, i * 3 + 3); } }
    j++;
  }
  l.n = j;
}

// Fin d'un tracé : n'envoie à la carte graphique que les instances écrites, pas tout le tampon.
floraCap.sent = (ctx) => {
  for (const l of ctx.flora) for (const m of l.im2 ? [l.im, l.im2] : [l.im]) for (const [a, s] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) if (a && a.addUpdateRange) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, l.n) * s); }
};
