// tools/gen/50_flore.mjs — Flore dessinée, comptée sous Node avec le vrai gfx_flora.addFloraCell : lieux propres (rien de sauvage dans
// un champ, une cour, une rue, devant une porte), maisons et clôtures habillées, arbres plantés, fleurs en taches, rives, et l'écran
// entier garni en qualité haute (un calque plein s'éclaircit partout au lieu de laisser le sud vide).
import fs from 'fs';
import path from 'path';
const WILD = /^(fern|reeds|reedbank|stump|log|mush|tuft|brush)$/, BUSH = /^bush/, BAD = /^(pine|swamp|twisted|dead)/, VIEW = [28, 36, 44], pc = (a, b) => (b ? Math.round(a / b * 1000) / 10 : 0);
export default async function ({ imp, seed, root, town, grid }) {
  const F = await imp('gfx_flora'), T = await imp('gfx_terrain'), S = await imp('state'), B = await imp('biome'), I = await imp('interiors'), FL = await imp('fence_line'), SF = await imp('settle_feat'), W = await imp('wild'), SG = await imp('settle_grid'), GM = await imp('gfx_materials');
  const TC = town.TC, s = S.createWorldState(seed >>> 0), log = [], src = fs.readFileSync(path.join(root, 'www/src/gfx_flora.js'), 'utf8'), names = [...src.slice(src.indexOf('const LAYERS = ['), src.indexOf('const LI = {}')).matchAll(/\['([a-z0-9]+)', ('[a-z_0-9]+'|null), (\d+)/g)].map((m) => m[1]);
  const ctx = { scene: { add() {} }, hmap: new Float32Array(4096), gmap: new Float32Array(4096), wmap: new Float32Array(4096).fill(NaN), tier: 1, view: 36, grid: s.grid, state: s };
  F.createFlora(ctx); s.grid.day = 1; GM.GLOBAL_UNIFORMS.uWinterFactor.value = 0; let cur = 0, us = 0, nc = 0;
  ctx.flora.forEach((l, i) => { const f = l.im.setMatrixAt; l.im.setMatrixAt = function (n, m) { log.push(cur, i, m.elements[14]); if (n < this.instanceMatrix.count) f.call(this, n, m); }; });
  // fenêtre tracée comme dans le jeu ; free : plafonds levés. each(x, y, v, calques de la case)
  const win = (cx, cy, tier, fs_, free, each) => {
    const h = VIEW[tier] >> 1; ctx.tier = tier; ctx.view = VIEW[tier]; s.grid.fs = fs_; T.fillRelief(ctx, s.grid, cx, cy, h); F.beginFlora(ctx); if (free) for (const l of ctx.flora) { l.m0 = l.m0 || l.max; l.max = Infinity; } else for (const l of ctx.flora) if (l.m0 && !l.u) l.max = l.m0;
    const t0 = performance.now();
    for (let y = cy - h; y < cy + h; y++) for (let x = cx - h; x < cx + h; x++) { log.length = 0; cur = 0; const v = grid.getCell(s.grid, x, y); F.addFloraCell(ctx, s.seed, x, y, v, ctx.gmap[((y & 63) << 6) | (x & 63)]); if (each) each(x, y, v, log.filter((q, i) => i % 3 === 1).map((i) => names[i])); }
    us += performance.now() - t0; nc += (2 * h) ** 2;
  };
  const o = {}; let wild = 0, sill = 0, trees = 0, bad = 0, fence = 0, fenceOn = 0; const mark = new Set(), seen = new Set(), key = (x, y) => (x + 4096) * 8192 + y + 4096;
  for (const t of town.SETTLEMENTS) {
    const R = Math.ceil(t.r) + 10;
    for (let cy = Math.round(t.y) - R + 18; cy - 18 < t.y + R; cy += 36) for (let cx = Math.round(t.x) - R + 18; cx - 18 < t.x + R; cx += 36) win(cx, cy, 1, 0, true, (x, y, v, L) => {
      if (seen.has(key(x, y))) return; seen.add(key(x, y)); const c = town.townCell(x, y), cover = (v >> 10) & 3;
      if (cover === 2 && SF.townWet(x, y) === 2) { trees++; const b = B.sampleBiome(seed, x, y, o), native = SG.planted.kind && SG.planted.kind(x, y) === 1 && (b.b === B.BIOME.PINEWOOD || b.b === B.BIOME.HIGHLAND); if (L.some((n) => BAD.test(n) && !(native && /^pine/.test(n)))) bad++; return; } // le bosquet d'un village de pinède garde ses pins
      if ((v & 15) === 4 || cover === 1) return; const f = FL.fenceAt(x, y);
      if ((c === TC.FARM || c === TC.YARD || c >= TC.ROAD) && W.wildCell(s.grid, x, y, v) === 0 && L.some((n) => WILD.test(n))) wild++;
      if (I.roomByOut(x, y) && L.some((n) => n === 'flower' || BUSH.test(n))) sill++;
      if (f && f.k !== 'hedge') { fence++; if (L.length) fenceOn++; }
      if (L.some((n) => BUSH.test(n)) || L.filter((n) => n === 'flower').length > 1) mark.add(key(x, y));
    });
  }
  let homes = 0, dressed = 0;
  for (const r of I.ROOMS) { if (r.town < 0) continue; homes++; let q = false; for (let dy = -3; dy <= 3 && !q; dy++) for (let dx = -3; dx <= 3; dx++) if (mark.has(key(Math.round(r.x) + dx, Math.round(r.y) + dy))) { q = true; break; } if (q) dressed++; }
  // pays ouvert : prairies et rives tirées d'une grille
  const P = []; for (let y = -400; y <= 400; y += 40) for (let x = -400; x <= 400; x += 40) { const b = B.sampleBiome(seed, x, y, o); if (b.b === B.BIOME.MEADOW && !b.sea && !b.rv && !town.townCell(x, y)) P.push([x, y]); }
  let cells = 0, fl = 0, pair = 0, bank = 0, bankOn = 0, north = 0, south = 0;
  for (const [cx, cy] of P.slice(0, 14)) {
    const on = new Set(), all = new Set();
    win(cx, cy, 1, 1, true, (x, y, v, L) => {
      if ((v & 15) !== 0) return; const b = B.sampleBiome(seed, x, y, o); if (b.w > 0.6 && !b.rv && !town.townCell(x, y)) { bank++; if (L.some((n) => BUSH.test(n) || /^(reeds|reedbank|tuft|willow|birch|oak)/.test(n))) bankOn++; }
      if (b.b !== B.BIOME.MEADOW) return; all.add(key(x, y)); if (L.includes('flower')) on.add(key(x, y));
    });
    cells += all.size; fl += on.size; for (const k of on) if (on.has(k + 1)) pair++;
    win(cx, cy, 2, 1, false, (x, y, v, L) => { const g = L.filter((n) => /^grass/.test(n)).length; if ((v & 15) !== 0) return; if (y < cy - 7) north += g; else if (y >= cy + 7) south += g; });
  }
  const p = fl / cells;
  return { 'maisons fleuries ou avec buisson (%)': pc(dressed, homes), 'cases de clôture habillées (%)': pc(fenceOn, fence), '!plantes sauvages dans champ, cour ou rue': wild, '!fleurs ou buisson devant une porte': sill, 'arbres plantés dessinés': trees,
    '!arbres plantés en sapin, mort ou tordu (%)': pc(bad, trees), 'prairie fleurie en été (%)': pc(fl, cells), 'fleurs voisines / hasard': +(pair / cells / (p * p)).toFixed(2), 'rives habillées (%)': pc(bankOn, bank),
    'herbe au sud / au nord de l\'écran, qualité haute (%)': pc(south, north), 'coût par case (µs)': +(us * 1000 / nc).toFixed(1) };
}
