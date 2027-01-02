// www/src/face_id.js — À chacun son visage (pur : ni rendu ni page). De la graine d'apparence d'un être (npc_look : L.seed, la même à chaque rhabillage et après
// une sauvegarde), on tire ses traits : mâchoire, nez, pommettes, lèvres, menton, arcade, yeux, petites dissymétries ; et sa peau : barbe du jour,
// sourcils, rougeur, taches de rousseur. Les traits suivent le teint (un peuple à peau sombre n'a pas les traits d'un peuple à peau claire).
// Le maillage ne change pas : le shader des corps déplace les sommets d'après une table (textures/humans/face_*_id.webp, FACE_ID), huit traits au plus.
// Une barbe ou un casque couvrent le bas du visage : ces traits-là s'y réduisent, sinon le menton perce la barbe.
//   faceId(L, kind) -> { w: Float32Array(16) [ligne du pavé, mètres] x 8, n: Float32Array(8) normale par mètre, skin: [barbe + 2 x crâne (scalp), sourcils, rougeur, rousseur] }   faceId.of(L, kind) -> [[trait, poids]…]
import { hash2D } from './state.js';
import { FACE_ID } from './face_data.js';

const RANGE = Object.freeze({ square: 0.75, round: 0.75, vee: 0.6, nosew: 0.75, noseh: 0.75, nosel: 0.6, nosev: 0.65, cheek: 0.75, chin: 0.5, jaw: 0.65, lips: 0.65, mouthw: 0.65, brow: 0.6, front: 0.65, slant: 0.8, fold: 0.8, skew: 0.6, skew2: 0.75 });
const LOW = /^(square|round|vee|cheek|chin|jaw|lips|mouthw)$/, WIDE = /^(square|round|vee|jaw)$/, MAX = 8, NOR = 0.7; // NOR : celle de l'atelier (scripts/beings/human/sculpt/identite.mjs)
const lum = (c) => (((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11) / 255;
const roll = (seed, k) => (hash2D(seed | 0, k, 811) % 1000) / 999, tri = (seed, k) => roll(seed, k) + roll(seed, k + 100) - 1; // 0..1 ; −1..1, plutôt au milieu

function of(L, kind) {
  const T = FACE_ID[kind]; if (!T) return []; const s = L.seed | 0, l = lum(L.skin | 0), out = [], beard = L.beard && L.beard !== 'none', helm = L.head && L.head !== 'none';
  Object.keys(T.size).forEach((k, i) => {
    let w = k === 'afr' ? (l < 0.42 ? 0.3 + 0.6 * roll(s, 1) : l < 0.55 ? 0.35 * Math.max(0, tri(s, 1)) : 0) : k === 'asi' ? (l < 0.42 ? 0 : roll(s, 2) < 0.22 ? 0.25 + 0.5 * roll(s, 3) : 0.12 * tri(s, 3)) : (RANGE[k] || 0) * tri(s, 10 + i);
    if (k === 'brow' && L.sex) w -= 0.18; if (beard && LOW.test(k)) w *= 0.3; if (helm && WIDE.test(k)) w = Math.min(w * 0.6, 0.2);
    if (k === 'lips') w = Math.max(w, -0.22); // lèvres plus minces que ça : la bouche ne se ferme plus
    out.push([k, w]);
  });
  return out.sort((a, b) => Math.abs(b[1]) * T.size[b[0]] - Math.abs(a[1]) * T.size[a[0]]).slice(0, MAX);
}
// ce qui se voit du cuir chevelu peint : 0 tout (sous une coiffure), 1 rasé, 2 chauve, 3 le dessus nu
const scalp = (L) => { const h = L && L.hair && L.hair.style; return h === 'bald' ? (L.old ? 2 : 1) : h === 'thin' ? 3 : 0; };
export function faceId(L, kind) {
  const T = FACE_ID[kind], w = new Float32Array(MAX * 2), n = new Float32Array(MAX), s = (L && L.seed) | 0, names = T ? Object.keys(T.size) : [], hr = ((L && L.hair && L.hair.color) | 0), red = ((hr >> 16) & 255) > 1.55 * ((hr >> 8) & 255) && lum(hr) > 0.16 ? 1 : 0;
  if (T) of(L, kind).forEach(([k, v], i) => { w[i * 2] = names.indexOf(k) * 2 * T.rows; w[i * 2 + 1] = v * T.size[k]; n[i] = NOR / T.size[k]; });
  const kid = /_c/.test(kind || ''), man = !(L && L.sex) && !kid;
  return { w, n, skin: [(man ? (L && L.beard && L.beard !== 'none' ? 1.5 : 0.12 + 0.6 * roll(s, 4) ** 1.5) : 0) + 2 * scalp(L), (kid ? 0.7 : man ? 0.85 : 0.75) + 0.35 * roll(s, 5), 0.9 * tri(s, 6), lum((L && L.skin) | 0) > 0.55 && roll(s, 7) < (red ? 0.8 : 0.16) ? 0.4 + 0.6 * roll(s, 8) : 0] };
}
faceId.of = of; faceId.MAX = MAX;
