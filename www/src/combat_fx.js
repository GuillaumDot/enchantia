// www/src/combat_fx.js — Ce que le corps et le sol donnent à voir et à lire (lecture seule du cœur) : lignes du journal pour les
// blessures, les réactions hors tour et la chimie du terrain ; mots au-dessus des têtes (Os brisé, Désarmé, Sonné, Opportunité…) ;
// combattant à terre puis relevé ; membres, moignons et prothèses tenus à jour membre par membre (y compris après un rechargement) ;
// boiterie ; flaques d'huile, flammes, vapeur et sang peints sur les cases (deux InstancedMesh, 72 cases au plus) ; fiole ou brandon en
// vol ; vent affiché quand il gêne le tir. Réglage « Violence à l'écran » : Modérée = pas de tête tranchée ni de mot cru, mêmes règles.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { getCell } from './grid.js';
import { playAction, applyDismembermentVisual } from './anim3d.js';
import { spawnFloatingText } from './vfx_text.js';
import { spawnParticles } from './vfx3d.js';
import { spawnProjectile } from './vfx_physics.js';
import { prosOf, limp, LIMB_FR } from './combat_body.js';
import { windOf } from './combat_chem.js';
import { HURT } from './spell_say.js';
import { groundMatrix } from './gfx_terrain.js';
import { groundSmooth } from './loco.js'; // hauteur d'une case, exacte même hors de la fenêtre du relief

const N = {}, W = {}, MAXC = 72, _m = new THREE.Matrix4(), _c = new THREE.Color(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const COL = [0, 0x2a5a8a, 0xe2540f, 0x120d08, 0x5a8a2a, 0x4e0a07, 0xe4e4dc, 0xa8b44a];
const LOB_FR = { oil: 'une fiole d\'huile', torch: 'un brandon', water: 'une outre d\'eau' }, WIND_FR = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
const PAIN_EL = { frost: 'frost', storm: 'lightning', leech: 'shadow', spent: 'shadow' };

// Drapeaux de blessure pour l'affichage : membres perdus, tête (violence complète seulement), bit 12 + prothèse par membre (bits 8-11).
export function bodyLook(s, idx, n = getNpc(s, idx, N)) {
  let f = n.injuryFlags & 0xff, mask = 0; const e = s.ext[idx];
  if ((s.settings.gore | 0) < 2) f &= ~16;
  for (let i = 0; i < 4; i++) if ((f >> i) & 1 && prosOf(e, f, i)) mask |= 1 << i;
  return f | 0x1000 | (mask << 8);
}

// Ligne du journal de combat pour les événements du corps, des réactions et du sol : [classe, texte] ou null. A = nom, me = est-ce le héros.
export function bodyLine(s, e, A, me) {
  const who = (i) => (me(i) ? 'Vous' : A(i)), v = (i, you, he) => `${who(i)} ${me(i) ? you : he}`, cls = (i) => (me(i) ? 'me' : 'dim');
  switch (e.t) {
    case 'fracture': return ['dead', `L'os craque : ${me(e.idx) ? 'votre' : 'son'} ${LIMB_FR[e.limb]} est brisé${e.limb > 1 ? 'e' : ''} (${A(e.idx)})`];
    case 'disarm': return ['dead', v(e.idx, 'lâchez votre', 'lâche son') + (/^shield/.test(e.key) ? ' bouclier' : ' arme')];
    case 'fall': return ['dim', v(e.idx, 'tombez', 'tombe') + ' au sol : −3 PA'];
    case 'daze': return ['dim', v(e.idx, 'êtes sonné', 'est sonné') + ' : −3 PA'];
    case 'gash': return ['dead', v(e.idx, 'saignez', 'saigne') + ' : un garrot, vite'];
    case 'pain': return [cls(e.idx), `${v(e.idx, ...(HURT[e.why] || ['souffrez', 'souffre']))} : −${e.dmg}`];
    case 'behead': return ['dead', (s.settings.gore | 0) >= 2 ? `La tête de ${A(e.idx)} roule au sol` : `${A(e.idx)} est tué net`];
    case 'terror': return e.n ? ['me', `L'effroi saisit ${e.n > 1 ? 'ses compagnons' : 'son compagnon'}`] : null;
    case 'down': return ['dead', me(e.idx) ? s.combat && s.combat.sfm ? 'Vous êtes à terre : feignez, rampez, implorez, ou tenez jusqu\'aux vôtres' : 'Vous êtes à terre : vos alliés ont 3 tours pour vous relever' : `${A(e.idx)} est à terre`];
    case 'revive': return ['me', e.by >= 0 ? me(e.idx) && !me(e.by) ? `${who(e.by)} vous relève` : `${who(e.by)} ${me(e.by) ? 'relevez' : 'relève'} ${me(e.idx) ? 'vous' : A(e.idx)}` : v(e.idx, 'vous relevez', 'se relève') + ', en sang'];
    case 'react': return e.k === 'parry' ? [cls(e.a), `${v(e.a, 'parez', 'pare')} : −${e.saved}`] : [me(e.a) ? 'me' : 'foe', e.k === 'opp' ? `Attaque d'opportunité : ${v(e.a, 'frappez', 'frappe')} ${me(e.d) ? 'vous' : A(e.d)} qui s'éloigne` : `${v(e.a, 'guettiez', 'guettait')} : le coup part sur ${me(e.d) ? 'vous' : A(e.d)}`];
    case 'watch': return ['dim', v(e.idx, 'guettez', 'se tient aux aguets')];
    case 'lob': return [cls(e.a), `${v(e.a, 'lancez', 'lance')} ${LOB_FR[e.item] || ''}`];
    case 'slip': return ['dim', v(e.idx, 'glissez', 'glisse') + (e.on ? e.on === 'snow' ? ' sur la neige' : ' dans la boue' : ' dans l\'huile') + ' : −2 PA'];
    case 'explosion': return ['dead', 'Coup de grisou !'];
    case 'cover_break': return ['dim', 'Le couvert vole en éclats'];
    case 'bash': return [cls(e.a), v(e.a, 'frappez', 'frappe') + (e.broken ? ' l\'obstacle, qui cède' : ' l\'obstacle')];
    default: return null;
  }
}

function fx(app) { return app.bfx || (app.bfx = { t: 0, lt: 0, ground: null, flame: null, wind: null, n: 0 }); }
const toast = (app, msg) => { const t = app.hud && app.hud.toast; if (!t) return; t.textContent = msg; t.classList.add('on'); clearTimeout(app.bfxT); app.bfxT = setTimeout(() => t.classList.remove('on'), 3200); };

function sync(app, idx) { // membres, prothèses, tête, boiterie
  const s = app.state, n = getNpc(s, idx, N), m = app.ctx.entityMeshes.get(n.entityId); if (!m) return null;
  const look = bodyLook(s, idx, n), e = s.ext[idx];
  if (m.userData.injury !== look && (look & 0xff || m.userData.injury)) applyDismembermentVisual(m, look, null);
  m.userData.hurt = !!(e && e.bone & 12) || (n.injuryFlags & 12 && limp(s, idx) > 0) || undefined;
  return m;
}

// Chaque lot d'événements du cœur (main.onEvents, après fx_router). Retourne le nombre d'événements traités.
export function feedBodyFx(app, ev) {
  const s = app.state, ctx = app.ctx, M = ctx.entityMeshes, ft = ctx.floatText, gore = s.settings.gore | 0; let k = 0;
  const say = (i, kind, text) => { const m = M.get(i + 1); if (m && m.visible) spawnFloatingText(ft, kind, text, m.position.x, m.position.y + 2.2, m.position.z); k++; return m; };
  const hy = (x, y) => { const h = ctx.hmap ? groundSmooth.cell(ctx.hmap, x, y) : 0; return Number.isFinite(h) ? h : 0; };
  for (const e of ev) {
    switch (e.t) {
      case 'fracture': say(e.idx, 'sever', 'Os brisé'); sync(app, e.idx); break;
      case 'sever': case 'prosthetic': sync(app, e.idx); if (e.t === 'prosthetic' && e.idx === s.playerIdx) toast(app, `Prothèse ajustée : ${LIMB_FR[e.limb]}`); k++; break;
      case 'disarm': say(e.idx, 'signal', 'Désarmé'); ctx.needsResync = true; break;
      case 'daze': say(e.idx, 'signal', 'Sonné'); break;
      case 'fall': case 'slip': say(e.idx, 'signal', e.t === 'slip' ? 'Glisse' : 'À terre'); { const m = M.get(e.idx + 1); if (m && !m.userData.lateFall && !ev.some((x) => x.t === 'climb_fall' && x.idx === e.idx)) playAction(m, m.userData.rig && m.userData.rig.flow ? e.t : 'hit'); } break; // humain riggé : il tombe pour de bon, puis se relève ; tombé d'une paroi, au contact du sol (climb_drop.js)
      case 'gash': say(e.idx, 'bleed', 'Saigne'); break;
      case 'pain': { const m = say(e.idx, e.why === 'bleed' ? 'bleed' : 'damage', `−${e.dmg}`); if (m && e.why !== 'bleed') spawnParticles(ctx.vfx, PAIN_EL[e.why] || 'fire', m.position.x, m.position.y + 0.8, m.position.z, 6, 0.4, 1.4); break; }
      case 'behead': if (gore >= 2) say(e.idx, 'sever', 'Décapité'); sync(app, e.idx); break;
      case 'terror': if (e.n) say(e.by, 'signal', 'Effroi !'); break;
      case 'down': say(e.idx, 'signal', 'À terre'); if (e.idx === s.playerIdx) toast(app, s.combat && s.combat.sfm ? 'À terre ! Tout n\'est pas perdu.' : 'À terre ! Vos alliés ont 3 tours pour vous relever.'); break;
      case 'revive': { const m = say(e.idx, 'heal', 'Relevé'); if (m) { m.userData.keepVisible = false; playAction(m, 'idle'); } sync(app, e.idx); break; }
      case 'react': say(e.a, e.k === 'parry' ? 'block' : 'crit', e.k === 'parry' ? 'Parade' : e.k === 'opp' ? 'Opportunité !' : 'Aux aguets !'); break;
      case 'watch': say(e.idx, 'signal', 'Aux aguets'); break;
      case 'mended': if (e.idx === s.playerIdx) toast(app, 'Vos os se sont ressoudés.'); k++; break;
      case 'splint': if (e.idx === s.playerIdx) toast(app, 'Attelle posée : vous marchez mieux, et l\'os guérira en trois jours.'); k++; break;
      case 'lob': { const a = M.get(e.a + 1); if (a) spawnProjectile(ctx.phys, 0, a.position.x, a.position.y + 1.5, a.position.z, e.x * 2, hy(e.x, e.y) + 0.2, e.y * 2, 11); k++; break; }
      case 'ignite': spawnParticles(ctx.vfx, 'fire', e.x * 2, hy(e.x, e.y) + 0.3, e.y * 2, 10, 0.7, 2.2); k++; break;
      case 'steam': spawnParticles(ctx.vfx, 'breath', e.x * 2, hy(e.x, e.y) + 0.4, e.y * 2, 14, 0.9, 1.6); k++; break;
      case 'explosion': spawnParticles(ctx.vfx, 'grisou', e.x * 2, hy(e.x, e.y) + 0.6, e.y * 2, 28, 1.6, 3); app.shake = Math.max(app.shake || 0, 0.5 * Math.max(0, 1 - Math.hypot(e.x * 2 - ctx.focus.x, e.y * 2 - ctx.focus.z) / 45)); k++; break; // au loin, à peine un frisson
      case 'cover_break': case 'burnt': ctx.needsResync = true; if (e.t === 'cover_break') spawnParticles(ctx.vfx, 'dust', e.x * 2, hy(e.x, e.y) + 0.5, e.y * 2, 10, 0.8, 1.4); k++; break;
      default:
    }
  }
  return k;
}

function build(app, B) { // sol : tache ronde aux bords doux et irréguliers (jamais un carré plein, qui se lirait comme une case sélectionnée)
  const g = new THREE.PlaneGeometry(2.5, 2.5).rotateX(-Math.PI / 2), u = (B.uT = { value: 0 });
  const gm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: u },
    vertexShader: 'varying vec2 vU; varying vec3 vC; varying float vS; void main(){ vU = uv - 0.5; vC = vec3(1.0);\n#ifdef USE_INSTANCING_COLOR\n vC = instanceColor;\n#endif\n vec4 p = instanceMatrix * vec4(position, 1.0); vS = p.x * 1.3 + p.z * 2.1; gl_Position = projectionMatrix * modelViewMatrix * p; }',
    fragmentShader: 'varying vec2 vU; varying vec3 vC; varying float vS; uniform float uT; void main(){ float d = length(vU) * 2.0, g = atan(vU.y, vU.x), hot = step(0.55, vC.r) * step(vC.b, 0.3); d += 0.1 * sin(g * 3.0 + vS) + 0.06 * sin(g * 7.0 - vS * 2.0); float a = smoothstep(0.92, 0.5, d); vec3 c = mix(vC, vC * (0.75 + 0.35 * sin(uT * 6.0 + vS * 4.0)) + vec3(0.25, 0.12, 0.0) * (1.0 - d), hot); gl_FragColor = vec4(c, a * mix(0.74, 0.5, hot));\n#include <colorspace_fragment>\n}' });
  B.ground = new THREE.InstancedMesh(g, gm, MAXC);
  const fg = new THREE.PlaneGeometry(1.7, 2.3).translate(0, 1.15, 0); // flamme : deux plans croisés par case, langue animée, cœur clair
  const fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: u },
    vertexShader: 'varying vec2 vU; varying float vS; uniform float uT; void main(){ vU = uv; vec4 p = instanceMatrix * vec4(position, 1.0); vS = p.x * 1.7 + p.z * 2.3; p.x += sin(uT * 7.0 + vS) * 0.16 * uv.y; p.z += cos(uT * 5.0 + vS) * 0.1 * uv.y; gl_Position = projectionMatrix * modelViewMatrix * p; }',
    fragmentShader: 'varying vec2 vU; varying float vS; uniform float uT; void main(){ float x = abs(vU.x - 0.5) * 2.0, n = 0.5 + 0.5 * sin(uT * 10.0 + vS * 3.0 + vU.y * 8.0), w = pow(1.0 - vU.y, 0.75) * (0.72 + 0.28 * n); float a = smoothstep(w, w * 0.25, x) * smoothstep(1.0, 0.72, vU.y); float k = a * (1.0 - vU.y); gl_FragColor = vec4(mix(vec3(0.95, 0.24, 0.04), vec3(1.0, 0.9, 0.5), k * k), a * 0.92);\n#include <colorspace_fragment>\n}' });
  B.flame = new THREE.InstancedMesh(fg, fm, MAXC * 2); B.ground.renderOrder = 3; B.flame.renderOrder = 4;
  for (const m of [B.ground, B.flame]) { m.frustumCulled = false; m.count = 0; m.visible = false; m.userData.below = 1; app.ctx.scene.add(m); }
}

function paint(app, B) { // cases touchées par la chimie (s.chem) : sol teinté + flammes
  const s = app.state, ctx = app.ctx, M = s.chem; let c = 0, f = 0;
  if (M && M.size) for (const r of M.values()) {
    if (c >= MAXC) break; const v = getCell(s.grid, r.x, r.y), el = (v >> 4) & 7; if (!el) continue;
    const h = ctx.hmap ? groundSmooth.cell(ctx.hmap, r.x, r.y) : 0, y = (Number.isFinite(h) ? h : 0) + 0.07;
    if (ctx.hmap) groundMatrix(ctx, _m, r.x * 2, r.y * 2, 0.07); else _m.makeTranslation(r.x * 2, y, r.y * 2);
    B.ground.setMatrixAt(c, _m); B.ground.setColorAt(c++, _c.setHex(COL[el]));
    if (el !== 2) continue;
    for (let q = 0; q < 2; q++) { _q.setFromAxisAngle(UP, q * Math.PI / 2 + (r.x * 0.7 + r.y)); _m.compose(_p.set(r.x * 2, y, r.y * 2), _q, _s.set(1, 0.8 + ((r.x * 7 + r.y * 13) & 3) * 0.12, 1)); B.flame.setMatrixAt(f++, _m); }
  }
  B.ground.count = c; B.flame.count = f; B.ground.visible = c > 0; B.flame.visible = f > 0; B.n = c;
  B.ground.instanceMatrix.needsUpdate = B.flame.instanceMatrix.needsUpdate = true; if (B.ground.instanceColor) B.ground.instanceColor.needsUpdate = true;
}

// Chaque frame (main.frame) : sol chimique 5 fois par seconde, flammes animées, vent, corps du héros et des combattants tenus à jour.
export function stepBodyFx(app, dt) {
  const s = app.state, ctx = app.ctx; if (!s || !ctx || typeof document === 'undefined') return false;
  const B = fx(app), cb = s.combat;
  if (B.uT) B.uT.value += dt; // pas de lumière ajoutée : le nombre de lampes reste fixe (aucune recompilation de shader en plein combat)
  if ((B.t -= dt) > 0) return B.n > 0;
  B.t = 0.2;
  if ((s.chem && s.chem.size) || B.n) { if (!B.ground) build(app, B); paint(app, B); }
  if ((B.lt -= 0.2) <= 0) { // toutes les 0,6 s : corps et vent
    B.lt = 0.6; if (s.playerIdx >= 0) sync(app, s.playerIdx);
    if (cb) for (let k = 0; k < cb.n; k++) if (cb.slots[k] !== s.playerIdx) sync(app, cb.slots[k]);
    const w = windOf(s, W), hud = app.hud, show = !!cb && w.k >= 6 && hud && hud.root;
    if (show && !B.wind) { B.wind = document.createElement('div'); B.wind.className = 'cbt-wind'; hud.root.appendChild(B.wind); }
    if (B.wind) { B.wind.classList.toggle('on', !!show); if (show) { const a = Math.atan2(w.dx, -w.dy) + ((ctx.rotA) || 0); B.wind.innerHTML = `<i style="rotate:${a.toFixed(2)}rad">➤</i> Vent ${w.k >= 16 ? 'violent' : w.k >= 10 ? 'fort' : 'vif'} : tirs déviés`; } }
  }
  return B.n > 0;
}
