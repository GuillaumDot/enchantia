// www/src/gfx_gear_show.js — L'objet modelé (gear_pack.js) hors des mains : couché au sol ou accroché au mur, à sa vraie taille, la même
// que dans la main et au fourreau. Au sol : lame à plat, bouclier face au ciel, arbalète sur son ventre, lanterne debout ; long de X,
// centré. Au mur : debout, centré, le plat contre le mur (la pièce le penche). null tant que le fichier n'est pas là ou si l'objet n'a pas
// de modèle : l'appelant garde ses volumes simples. Mesures : gear_data.js.
import * as THREE from '../vendor/three.module.min.js';
import { gearPack } from './gear_pack.js';
import { GEAR_DATA } from './gear_data.js';
import { place, bakeKit, kitMesh, METAL } from './gfx_carry_kit.js';
import { armOf } from './arms.js';

const H = Math.PI / 2, FACE = /^(shield|buckler|kite|pavise)$/, FLAT = /^(skin|purse|flask)$/, UP = /^(t_lantern|pack|big|basket|satchel|hidebag)$/;
const TOOL = { hatchet: 't_hatchet', pickaxe: 't_pick', sickle: 't_sickle', hammer: 't_hammer', tongs: 't_tongs', shovel: 't_shovel', hoe: 't_hoe', rod: 't_rod', torch: 't_torch', lantern: 't_lantern', saw: 't_saw', spade: 't_spade', broom: 't_broom', scythe: 't_scythe' };

// Objet du jeu (clé du sac : sword_iron, pickaxe, waterskin…) -> [modèle, couleur du métal, bois] ; null s'il n'en a pas.
function modelOf(key) {
  if (TOOL[key]) return [TOOL[key]]; if (/^waterskin/.test(key)) return ['skin'];
  const a = armOf(key); if (a && (a.kind === 'weapon' || a.kind === 'shield')) return GEAR_DATA[a.base] ? [a.base, METAL[a.mat] || METAL.iron, a.mat === 'wood'] : null;
  return GEAR_DATA[key] ? [key] : null;
}
// how : 'ground' | 'wall'. Un maillage neuf, géométrie partagée par objet et par pose.
export function gearShow(key, how = 'ground') {
  const m = modelOf(key), p = m && gearPack(m[0], { met: m[1], wood: m[2] }); if (!p) return null;
  const k = m[0], b = GEAR_DATA[k].box, mid = (b[1] + b[4]) / 2, L = [];
  if (how === 'wall') { if (FACE.test(k) || k === 'crossbow' || UP.test(k) || k.startsWith('quiver') || k.startsWith('roll')) place(L, p, 0, -mid, -b[2], 0, 0, 0); else place(L, p, 0, -mid, Math.max(-b[0], b[3]), 0, H, 0); }
  else if (UP.test(k)) place(L, p, 0, -b[1], 0);
  else if (FACE.test(k) || FLAT.test(k)) place(L, p, 0, -b[2] + 0.004, mid, -H, 0, 0);
  else if (k === 'crossbow') place(L, p, 0, b[5] + 0.004, -mid, H, 0, 0);
  else place(L, p, -mid, b[3] + 0.004, 0, 0, 0, -H);
  const o = kitMesh(bakeKit('show|' + how + '|' + key, L), 'Gear'); o.receiveShadow = true; o.userData.gear = k; o.userData.half = (b[4] - b[1]) / 2; return o;
}
gearShow.model = (key) => { const m = modelOf(key); return m ? m[0] : ''; };
// L'outil de rôle dans la main (human_rig.mountTool) : place de la paume sur le manche, outil la tête en bas ou levée. Un groupe : la prise
// (gfx_grip) écrit la pose de l'enveloppe, le décalage reste dedans.
const ROLE = { staff: ['staff', -0.146], stick: ['t_crook', -0.18], hoe: ['t_hoe', -0.72], hammer: ['t_hammer', 0, 1], lantern: ['t_lantern', 0] };
gearShow.role = (tool) => {
  const r = ROLE[tool], p = r && gearPack(r[0]); if (!p) return null;
  const g = new THREE.Group(); g.add(kitMesh(bakeKit('role|' + tool, place([], p, 0, r[1], 0, 0, 0, r[2] ? Math.PI : 0)), 'Gear')); g.name = 'Tool'; g.userData.gear = r[0]; if (GEAR_DATA[r[0]]) g.userData.butt = GEAR_DATA[r[0]].butt + r[1]; return g;
};
gearShow.role.has = (tool) => !!ROLE[tool];
gearShow.group = (key, how) => { const o = gearShow(key, how); if (!o) return null; const g = new THREE.Group(); g.add(o); return g; };
