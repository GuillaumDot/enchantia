// scripts/beings/human/wear/build.mjs — Coud une pièce : fiche -> géométrie -> greffe sur le squelette du fichier servi (hglb.graft).
import path from 'node:path';
import { ADULT } from '../flesh.mjs';
import { makeWeights, makeMorphs, shareOf } from '../skin.mjs';
import { readGlb, graft } from '../hglb.mjs';
import { soft, dressed } from './cut.mjs';
import { aPose } from '../apose.mjs';
import { BODY } from './base.mjs';
import { merge } from './trim.mjs';
import * as torso from './torso.mjs';
import * as hard from './plate.mjs';
import { cloak } from './cloak.mjs';
import * as head from './head.mjs';
import * as hair from './hair.mjs';
import * as beard from './beard.mjs';
import * as civil from './dress.mjs';
import * as hats from './hats.mjs';

// clé hm_* -> { make, from (fichier dont on garde le squelette), b corps, mat nom de matière, rigid, legs, carry }
export const WEAR = {};
const put = (k, make, o = {}) => { WEAR['hm_' + k] = { make, from: 'hm_' + k, b: 'm', ...o }; };
for (const k of ['tunic', 'gambeson', 'mail', 'rags', 'vest', 'tabard', 'apron', 'robe']) put(k, torso[k]);
for (const k of ['gambeson', 'mail', 'robe']) put(k + '_f', torso[k], { b: 'f' });
for (const [k, f, mat] of [['leather', 'gambeson', 'leather'], ['hide', 'gambeson', 'hide'], ['scale', 'mail', 'scale_leather'], ['brigandine', 'vest', 'brigandine_cloth']]) put(k, torso[k], { from: 'hm_' + f, mat });
put('plate', hard.harness); put('plate_f', hard.harness, { b: 'f', from: 'hm_plate', mat: 'plate_f_plate' }); put('pauldrons_leather', hard.spaulders(false)); put('pauldrons_plate', hard.spaulders(true));
put('greaves', hard.greaves, { legs: true }); put('gloves', hard.gloves, { hands: true }); put('cloak', cloak(false)); put('cloak_fur', cloak(true));
for (const k of ['hood', 'cowl']) put(k, head[k]); for (const k of ['nasal', 'kettle', 'horned', 'straw', 'cap', 'bandana', 'fur', 'circlet']) put(k, head[k], { rigid: 'Head' });
put('skullcap', head.skullcap, { rigid: 'Head', mat: 'skullcap_iron' }); put('coif', head.coif, { from: 'hm_hood', mat: 'coif_mail' }); put('bascinet', head.bascinet, { from: 'hm_nasal', mat: 'bascinet_iron' }); put('greathelm', head.greathelm, { from: 'hm_nasal', mat: 'greathelm_iron', rigid: 'Head' });
for (const [k, f] of [['short'], ['wild'], ['long'], ['pony'], ['bun'], ['topknot'], ['crop', 'short'], ['curly', 'short'], ['thin', 'short'], ['bob', 'bun'], ['braid', 'long']]) put('hair_' + k, hair[k], { ...(f ? { from: 'hm_hair_' + f, mat: 'hair_' + k } : {}), ...(/long|braid/.test(k) ? {} : { rigid: 'Head' }) }); for (const [k, f] of [['full', 'beardFull'], ['short', 'beardShort'], ['goatee', 'goatee'], ['mustache', 'mustache']]) put('beard_' + k, beard[f], { rigid: 'Head' });
// Habits des tailleurs (textile.js) : greffés sur le squelette d'un habit d'origine
put('gown', civil.gown, { b: 'f', from: 'hm_robe_f', mat: 'gown' }); for (const [k, f] of [['surcot', 'robe'], ['coat', 'robe'], ['doublet', 'gambeson'], ['smock', 'tunic'], ['habit', 'robe'], ['shawl', 'hood'], ['capelet', 'hood']]) put(k, civil[k], { from: 'hm_' + f, mat: k });
put('veil', hats.veil, { from: 'hm_hood', mat: 'veil' }); for (const [k, f] of [['biggin', 'cap'], ['chaperon', 'fur'], ['felt', 'straw'], ['tuque', 'cap']]) put(k, hats[k], { from: 'hm_' + f, mat: k, rigid: 'Head' });

const kit = (b, lod) => ({ b, lod, n: (k) => (lod ? Math.max(3, Math.round(k * 0.6)) : k) });
const memo = new Map(), once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
// Pose de maillage bras écartés, avec les poids du corps dans cette pose ; une pièce sans bras, rigide ou portée par la cape s'en passe.
const spread = (d, r) => { if (r.arms === false || d.rigid || r.carry) return null; const A = once('A' + d.b, () => aPose(BODY[d.b].B, ADULT)); return { ...A, list: (p, free) => A.W(...p, { arms: !free, legs: !!d.legs }) }; };
// (les cheveux suivent la tête et le tronc, jamais un bras)
export function cutPiece(key, lod = 0) { const d = WEAR[key], r = d.make(kit(d.b, lod)); if (/^hm_hair_/.test(key)) r.arms = false; const up = spread(d, r); return { d, r, parts: merge(r.soft ? [r.soft].flat().map((s) => Object.assign(soft(s, up), { bone: s.bone })) : [], r.trim || []) }; }
export function sewPiece(key, lod, FROM, DIR) {
  const { d, r, parts } = cutPiece(key, lod), sf = lod ? '_lod1' : '', src = path.join(FROM, d.from + sf + '.glb'), g = readGlb(src), names = g.json.skins[0].joints.map((j) => g.json.nodes[j].name), B = BODY[d.b].B, unit = d.b === 'f' ? 17 / 18 : 1;
  const W = once('W' + d.b, () => makeWeights(B, ADULT)), M0 = once('M' + d.b, () => makeMorphs(readGlb(path.join(FROM, `human_base_${d.b}.glb`)), unit)), Mo = (x, y, z, s) => { const q = M0(x, y, z, s); return unit === 1 ? q : q.map((v) => v.map((c) => c / unit)); };
  const node = g.json.nodes.find((n) => n.mesh !== undefined), geo = [...new Set(parts.map((m) => m.mat || 0))].sort().map((mt) => Object.assign(dressed(parts.filter((m) => (m.mat || 0) === mt), { names, W, Mo, headY: ADULT.Head[1], arms: r.arms !== false, legs: !!d.legs, hands: !!d.hands, hair: /^hm_(hair|beard)_/.test(key), rigid: d.rigid, anchor: d.anchor, carry: r.carry && ((...p) => { const list = r.carry(...p); return { list, morph: Mo(...p, shareOf(list, p[1], ADULT.Head[1])) }; }) }), { mat: mt, small: /^hm_(hair|beard)_/.test(key) ? 0.0015 : 0 }));
  const mats = d.mat ? g.json.materials.slice(0, 1).map((m) => ({ ...m, name: 'hm_' + d.mat })) : null, rename = {}; if (d.mat) { const to = 'hm_' + d.mat + sf; rename[node.name] = to; rename[g.json.meshes[node.mesh].name] = to; }
  const bytes = graft(src, path.join(DIR, key + sf + '.glb'), { [node.name]: geo }, { rename, mats }); return { bytes, tris: geo.reduce((n, q) => n + q.idx.length / 3, 0), verts: geo.reduce((n, q) => n + q.reg.length, 0), geo };
}
