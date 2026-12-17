// www/src/wounds.js — Les marques du corps et des habits (pur, 0 DOM/Three/aléa) : ce qu'un coup, une morsure, une chute laissent
// sur celui qui les reçoit, et ce que cela devient avec les jours. Six zones (0 torse, 1 tête, 2 bras gauche, 3 bras droit, 4 jambe
// gauche, 5 jambe droite : les mêmes numéros que les parties visées en combat). Sur le corps : plaie ouverte (1 éraflure, 2 entaille,
// 3 plaie profonde), bleu, cicatrice (une plaie de 2 ou plus en laisse une, pour toujours) ; sur les habits : sang (frais puis séché,
// le sien ou celui d'un autre), déchirure, pièce cousue. Bandages et attelles par zone. Les habits restent tachés et déchirés jusqu'à
// ce qu'on les lave à l'eau ou qu'on les recouse avec du fil (lin, laine) ou du cuir. Héros, habitants et bêtes : même loi.
// État sauvegardé : ext.mk = [corps, habits, soins, heure du dernier sang] (4 nombres, absent si rien) ; les cicatrices d'avant le
// jeu (vétérans, chasseurs, forgerons) se déduisent de l'histoire de l'être (pastScars) et ne pèsent rien.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';

const FL = MATH_CAPS.FLAGS, Z = 6, N = {}, Q = {};
export const ZONE_FR = Object.freeze(['torse', 'tête', 'bras gauche', 'bras droit', 'jambe gauche', 'jambe droite']);
export const MARK = Object.freeze({
  fresh: 6, wet: 3, // heures : sang « frais » (rouge, qui se remarque) ; sang encore humide (luisant)
  heal: 2, healBand: 1, // jours par cran de plaie qui se referme : à l'air / sous un bandage propre
  scar: 2, pale: 0.45, // plaie qui laisse une cicatrice ; pâleur sous ce ratio de PV
  thread: ['thread', 'flax', 'wool'], hide: ['leather', 'hide'] // fil (filé, ou lin, laine) pour les étoffes, cuir pour le cuir
});
const blank = () => ({ cut: [0, 0, 0, 0, 0, 0], bruise: [0, 0, 0, 0, 0, 0], scar: [0, 0, 0, 0, 0, 0], blood: [0, 0, 0, 0, 0, 0], tear: [0, 0, 0, 0, 0, 0],
  patch: [0, 0, 0, 0, 0, 0], band: [0, 0, 0, 0, 0, 0], spat: [0, 0, 0, 0, 0, 0], t: 0 });
const M0 = blank();
export const hourOf = (s) => s.day * 24 + Math.floor(s.minute / 60);
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });

// Lecture : { cut, bruise, scar, blood, tear, patch, band, spat : [6], t }. Sans marques : un objet vide (partagé, à ne pas modifier).
export function marksOf(e, out) {
  const a = e && e.mk; if (!a) return out ? Object.assign(out, blank()) : M0;
  const m = out && out.cut ? out : Object.assign(out || {}, blank()), [b, c, k] = a;
  for (let z = 0; z < Z; z++) {
    m.cut[z] = (b >> (z * 2)) & 3; m.bruise[z] = (b >> (12 + z * 2)) & 3; m.scar[z] = (b >> (24 + z)) & 1;
    m.blood[z] = (c >> (z * 2)) & 3; m.tear[z] = (c >> (12 + z * 2)) & 3; m.patch[z] = (c >> (24 + z)) & 1;
    m.band[z] = (k >> z) & 1; m.spat[z] = (k >> (6 + z)) & 1;
  }
  m.t = a[3] | 0;
  return m;
}

// Écriture : les quatre nombres de ext.mk ; rien du tout quand il ne reste aucune marque.
export function putMarks(e, m) {
  let b = 0, c = 0, k = 0;
  for (let z = 0; z < Z; z++) {
    b |= (m.cut[z] << (z * 2)) | (m.bruise[z] << (12 + z * 2)) | (m.scar[z] << (24 + z));
    c |= (m.blood[z] << (z * 2)) | (m.tear[z] << (12 + z * 2)) | (m.patch[z] << (24 + z));
    k |= (m.band[z] << z) | (m.spat[z] << (6 + z));
  }
  if (b | c | k) e.mk = [b >>> 0, c >>> 0, k >>> 0, m.blood.some((v) => v) ? m.t : 0]; else delete e.mk;
  return e.mk || null;
}

// Une marque de plus sur la zone z de l'être i. o : { cut, bruise, blood, tear (niveaux 1-3), spat (sang d'un autre), cover (habit dessus) }.
export function markZone(s, i, z, o) {
  if (z < 0 || z >= Z) return null;
  const e = ext(s, i), m = marksOf(e, blank()), up = (cur, v) => (!v ? cur : cur ? Math.min(3, Math.max(v, cur + 1)) : Math.min(3, v));
  if (o.cut) { m.cut[z] = up(m.cut[z], o.cut); if (m.cut[z] >= MARK.scar) m.scar[z] = 1; m.band[z] = 0; m.spat[z] = 0; } // un coup sur le bandage l'arrache
  if (o.bruise) m.bruise[z] = up(m.bruise[z], o.bruise);
  if (o.blood) { m.blood[z] = Math.min(3, m.blood[z] + o.blood); m.t = hourOf(s); if (o.spat && !m.cut[z]) m.spat[z] = 1; else if (!o.spat) m.spat[z] = 0; }
  if (o.tear && o.cover !== false) { m.tear[z] = up(m.tear[z], o.tear); m.patch[z] = 0; }
  putMarks(e, m);
  return m;
}

// Panser : la plaie la plus grave qui n'a pas encore de bandage (ou le torse s'il saigne sans plaie connue). Zone pansée, ou -1.
export function bandageWound(s, i) {
  const e = ext(s, i), m = marksOf(e, blank()); let z = -1;
  for (let k = 0; k < Z; k++) if (m.cut[k] && !m.band[k] && (z < 0 || m.cut[k] > m.cut[z])) z = k;
  if (z < 0 && getNpc(s, i, N).injuryFlags & 32) { z = 0; m.cut[0] = Math.max(m.cut[0], 2); m.scar[0] = 1; }
  if (z < 0) return -1;
  m.band[z] = 1; putMarks(e, m);
  s.events.push({ t: 'mark', idx: i, k: 'band', z, tick: s.tick });
  return z;
}

// Laver à l'eau froide : le sang frais part, le sang séché pâlit d'un cran. Retourne le nombre de crans ôtés.
export function washMarks(s, i) {
  const e = s.ext[i], m = marksOf(e, blank()), fresh = hourOf(s) - m.t <= MARK.fresh; let k = 0;
  for (let z = 0; z < Z; z++) { const v = m.blood[z], to = fresh ? 0 : Math.max(0, v - 1); k += v - to; m.blood[z] = to; if (!to) m.spat[z] = 0; }
  if (k && e) putMarks(e, m);
  return k;
}

// Ce qu'il faut pour recoudre la zone z : [clés possibles, quantité]. Armure de cuir sur le torse et les bras : du cuir, sinon du fil.
export function mendNeed(e, z, lvl) {
  const a = String((e && e.gear && e.gear.armor) || ''), hide = /^leather/.test(a) && z !== 1 && z < 4;
  return [hide ? MARK.hide : MARK.thread, lvl >= 3 ? 2 : 1];
}

// Recoudre les déchirures avec ce qu'il y a dans le sac (inv) : chaque zone recousue porte une pièce. { n, used, miss } ; miss = matière manquante.
export function mendMarks(s, i, inv) {
  const e = s.ext[i], m = marksOf(e, blank()), used = {}; let n = 0, miss = '';
  for (let z = 0; z < Z; z++) {
    if (!m.tear[z]) continue;
    const [keys, q] = mendNeed(e, z, m.tear[z]), key = keys.find((k) => (inv[k] | 0) >= q);
    if (!key) { miss = miss || keys[0]; continue; }
    inv[key] -= q; if (!inv[key]) delete inv[key]; used[key] = (used[key] | 0) + q;
    m.tear[z] = 0; m.patch[z] = 1; n++;
  }
  if (n) { putMarks(e, m); s.events.push({ t: 'mark', idx: i, k: 'mended', n, tick: s.tick }); }
  return { n, used, miss };
}

// Un jour passe pour l'être i : les plaies se referment (plus vite pansées, pas du tout tant que ça saigne), la cicatrice apparaît,
// le bandage tombe, les bleus jaunissent puis s'effacent. Retourne le nombre de cicatrices nouvelles.
export function healMarks(s, i) {
  const e = s.ext[i]; if (!e || !e.mk) return 0;
  const m = marksOf(e, blank()), n = getNpc(s, i, Q), bleeding = n.injuryFlags & 32; let k = 0;
  for (let z = 0; z < Z; z++) {
    if (m.bruise[z]) m.bruise[z]--;
    if (!m.cut[z] || (bleeding && z === worst(m)) || (!m.band[z] && (s.day + i) % MARK.heal)) continue;
    if (--m.cut[z] === 0) { m.band[z] = 0; if (m.scar[z]) { k++; s.events.push({ t: 'mark', idx: i, k: 'scar', z, tick: s.tick }); } }
  }
  putMarks(e, m);
  return k;
}
const worst = (m) => { let z = 0; for (let k = 1; k < Z; k++) if (m.cut[k] > m.cut[z]) z = k; return z; };
healMarks.worst = worst;

// Il boite : plaie de 2 ou plus à une jambe, ou jambe brisée (combat_body : ext.bone). Lu par l'animation (life_anim, gfx_wounds).
export function limpOf(e) {
  if (!e) return false;
  const b = e.mk ? e.mk[0] : 0;
  return ((b >> 8) & 3) >= 2 || ((b >> 10) & 3) >= 2 || !!((e.bone | 0) & 12);
}

// Odeur du sang autour de l'être i, pour les bêtes : 2 il saigne, 1 sang frais sur lui (plaie récente, habits trempés), 0 rien.
export function bloodScent(s, i) {
  if (i < 0) return 0;
  const n = getNpc(s, i, Q); if (n.injuryFlags & 32) return 2;
  const a = s.ext[i] && s.ext[i].mk; if (!a || hourOf(s) - (a[3] | 0) > MARK.wet) return 0;
  let b = 0; for (let z = 0; z < Z; z++) b = Math.max(b, (a[1] >> (z * 2)) & 3);
  return b >= 2 ? 1 : 0;
}

// Cicatrices d'avant le jeu (masque de zones), tirées de l'histoire de l'être : le vétéran de la garde en a, le chasseur porte la griffe
// de l'ours à l'avant-bras, le forgeron les brûlures de sa forge, le brigand la balafre ; jamais un enfant ni le héros (les siennes, il les gagne).
export function pastScars(n, e) {
  if (!n || n.bitFlags & (FL.BEAST | FL.PLAYER) || (n.ageLife & 7) < 3) return 0;
  const h = hash2D(n.entityId | 0, 0x5ca2, 77) >>> 0, cls = ((e && e.cls) ?? n.primaryDisc) & 7, lvl = n.level | 0, out = n.faction >= 2;
  let k = out ? (lvl >= 7 ? 2 : lvl >= 3 && h % 5 < 3 ? 1 : 0) : cls === 0 ? (lvl >= 8 ? 2 : lvl >= 4 ? 1 : 0) : cls === 6 || cls === 4 ? (h % 2) : h % 7 === 0 ? 1 : 0;
  if (e && e.age > 46 && h % 3 === 0) k++;
  const pref = out ? [1, 3, 0, 2] : cls === 6 ? [2, 3, 4] : cls === 4 ? [3, 2] : [3, 0, 1, 4, 2, 5];
  let mask = 0; for (let j = 0; j < k; j++) mask |= 1 << pref[(h >> (4 + j * 3)) % pref.length];
  return mask;
}
