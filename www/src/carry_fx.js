// www/src/carry_fx.js — Ce que l'on voit et entend des réactions (rendu) : les témoins de unease.js se tournent vers celui qui brandit,
// reculent, sermonnent, se moquent, prient, et le disent (répliques courtes, au plus deux par seconde) ; le cercle tracé d'avance luit
// au sol, à la couleur de son élément, tant qu'il attend ; le bouton « Dégainer / Rengainer » (touche G) près du pouce. Lit l'état
// (s.uns.log, s.rite, wield.js) sans rien écrire dans le cœur, sauf le choix du joueur (toggleWield).
import * as THREE from '../vendor/three.module.min.js';
import { hash2D } from './state.js';
import { showBark } from './npc_barks.js';
import { toggleWield, wieldOf, bladeOf } from './wield.js';
import { groundSmooth } from './loco.js'; // hauteur d'une case, exacte même hors de la fenêtre du relief

const CELL = 2, F = { seen: new WeakSet(), barkT: 0, rings: new Map(), btn: null, key: false, hint: 0 };
const COL = { fire: 0xff7a2a, frost: 0x9ad8ff, storm: 0xc8b0ff, poison: 0x7ad84a, blood: 0xc02020, light: 0xffe8a0 };
// Réaction -> geste (le premier qui existe) ; eye : on se contente de regarder.
const GEST = { warn: ['point'], scold: ['shake_head'], plead: ['beg', 'shake_head'], back: ['back_off', 'stagger_back'], hide: ['flee_cower', 'kneel'], mock: ['laugh'], ask: ['shrug', 'think'], pray: ['pray'] };
export const UN_LINES = Object.freeze({
  warn: { blade: ['Rengaine ça, l\'ami.', 'Range ta lame. Tout de suite.', 'Pas d\'arme au clair ici.'], rite: ['Efface ce cercle !', 'Pas de sorcellerie en ville.'],
    torch: ['Éteins ça.'], torch_hay: ['Pas de flamme près du foin !', 'Tu veux tout brûler ?'], blade_threat: ['Halte ! Lâche ton arme !'] },
  scold: { blade: ['Pas d\'arme dans la maison des dieux !'], rite: ['Sacrilège ! Pas ici !'], torch: ['Les cierges suffisent, ici.'] },
  plead: { blade: ['Range-la, je t\'en prie.', 'Pas de sang aujourd\'hui...'] },
  back: { blade: ['Doucement...', 'Je ne veux pas d\'ennuis.', 'Hé, calme.'], rite: ['N\'approche pas.'] },
  flee: { blade: ['À l\'aide !', 'Il a sorti une lame !'], rite: ['Un sorcier !', 'Fuyez !'], blade_threat: ['Des brigands !'] },
  hide: { blade: ['Maman !'], rite: ['Maman, un sorcier !'] },
  draw: { blade: ['Tu cherches la bagarre ?', 'Viens donc.', 'Moi aussi, j\'en ai une.'] },
  mock: { blade: ['Tu comptes trancher le vent ?', 'Range ça avant de te couper.'], torch: ['Il fait jour, tu sais.', 'Peur du noir, en plein midi ?'] },
  ask: { blade: ['Qu\'est-ce qui se passe ?', 'Un souci ?'], rite: ['Tu prépares quoi, là ?'] },
  pray: { rite: ['Dieux, protégez-nous.'], blade: ['Que les dieux nous gardent.'] },
  eye: { rite: ['Fascinant...'] }
});
const group = (why) => (UN_LINES.warn[why] ? why : /^blade/.test(why) ? 'blade' : /^rite/.test(why) ? 'rite' : /^torch/.test(why) ? 'torch' : why);

export function uneaseLine(k, why, seed = 0) {
  const T = UN_LINES[k]; if (!T) return '';
  const pool = T[why] || T[group(why)] || (k !== 'eye' ? T.blade : null); if (!pool) return '';
  return pool[(seed >>> 0) % pool.length];
}

function react(ctx, s, r) {
  const [tick, w, i, k, why] = r, m = ctx.entityMeshes.get(w + 1), o = ctx.entityMeshes.get(i + 1); if (!m || !m.visible) return;
  const u = m.userData;
  if (o) u.ntc = { x: o.position.x, z: o.position.z, t: 0, life: 2.6, look: 2.6, fl: false, face: k !== 'eye' }; // il se tourne vers lui (npc_life.npcPost)
  const R = u.rig; if (R && R.has) for (const g of GEST[k] || []) if (R.has(g)) { R.play(m, g); break; }
  return m;
}

// Dans une même vague, deux voix au plus : d'abord la loi (warn, draw), puis le plus proche du héros ; les autres se tournent seulement.
function barks(ctx, s, wave) {
  if (!ctx.barks || F.barkT > 0 || !wave.length) return 0;
  const h = ctx.entityMeshes.get(s.playerIdx + 1), hx = h ? h.position.x : 0, hz = h ? h.position.z : 0;
  const d2 = (m) => (m.position.x - hx) ** 2 + (m.position.z - hz) ** 2, loud = (k) => (k === 'warn' || k === 'draw' ? 0 : 1);
  wave.sort((a, b) => loud(a[0][3]) - loud(b[0][3]) || d2(a[1]) - d2(b[1]));
  let n = 0;
  for (const [[tick, w, i, k, why], m] of wave) {
    const t = uneaseLine(k, why, hash2D(w, tick | 0, 31)); if (!t) continue;
    showBark(ctx.barks, m, t, !loud(k), 0, i); m.userData.talkT = 2.4; if (++n >= 2) break;
  }
  if (n) F.barkT = 1.2;
  return n;
}

function ringOf(ctx, elem) {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: COL[elem] || 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const a = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.4, 40), mat), b = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.82, 6), mat);
  a.rotation.x = b.rotation.x = -Math.PI / 2; g.add(a, b); g.userData.mat = mat; ctx.scene.add(g); return g;
}
function stepRings(ctx, s, dt) {
  const R = s.rite || {}, M = F.rings;
  for (const [k, g] of M) if (!R[k] || R[k][1] <= s.tick) { ctx.scene.remove(g); g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); g.userData.mat.dispose(); M.delete(k); }
  for (const k in R) {
    const r = R[k]; if (r[1] <= s.tick) continue;
    let g = M.get(k); if (!g) { g = ringOf(ctx, r[0]); M.set(k, g); }
    const y = ctx.hmap ? groundSmooth.cell(ctx.hmap, r[2], r[3]) : 0.5;
    g.position.set(r[2] * CELL, y + 0.06, r[3] * CELL); g.rotation.y += dt * 0.4; g.userData.mat.opacity = 0.4 + 0.2 * Math.sin(ctx.time * 3);
  }
}

// Bouton près du pouce (hors combat) et touche G : le héros tire ou rengaine son arme.
function button(s) {
  if (typeof document === 'undefined') return;
  if (!F.btn) {
    const hud = document.getElementById('hud'); if (!hud) return;
    const st = document.createElement('style'); st.textContent = '.hud-wield{position:absolute;right:150px;bottom:44px;width:50px;height:50px;border-radius:50%;z-index:2}.hud-wield.on{filter:drop-shadow(0 0 6px #d84)}#hud.in-combat .hud-wield,.hud-wield[hidden]{display:none}';
    document.head.appendChild(st);
    const b = document.createElement('button'); b.className = 'hud-ib hud-sat hud-wield'; b.style.setProperty('--ico', 'url(./ui/ui_order_attack.webp)');
    const l = document.createElement('span'); l.className = 'hud-ib-l'; b.appendChild(l); (hud.querySelector('.hud-cluster') || hud).appendChild(b);
    b.onclick = () => { F.press = 1; }; F.btn = b; F.lab = l;
    window.addEventListener('keydown', (e) => { if (e.code === 'KeyG' && !e.repeat && !/^(INPUT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) F.press = 1; });
  }
  const p = s.playerIdx, has = p >= 0 && !!bladeOf(s, p), on = has && wieldOf(s, p);
  if (F.press) { F.press = 0; if (has && !s.combat) { toggleWield(s, p); hint(s); } }
  F.btn.hidden = !has; F.btn.classList.toggle('on', !!on); const t = on ? 'Rengainer' : 'Dégainer'; if (F.lab.textContent !== t) { F.lab.textContent = t; F.btn.setAttribute('aria-label', t); }
}
function hint(s) { // une fois : ce que lame au clair veut dire en ville
  if (F.hint || !wieldOf(s, s.playerIdx)) return; F.hint = 1;
  const t = typeof document !== 'undefined' && document.querySelector('#hud .hud-toast'); if (!t) return;
  t.textContent = 'Lame au clair : en ville, on s\'inquiète, la garde somme de rengainer.'; t.classList.add('on'); clearTimeout(t._life); t._life = setTimeout(() => t.classList.remove('on'), 3200);
}

// Par image (gfx_carry.stepCarryGfx l'appelle) : réactions nouvelles, cercles qui attendent, bouton.
export function stepCarryFx(ctx, s, dt) {
  F.barkT -= dt;
  const L = (s.uns && s.uns.log) || [], wave = [];
  for (const r of L) if (!F.seen.has(r)) { F.seen.add(r); const m = react(ctx, s, r); if (m) wave.push([r, m]); } // chaque entrée une fois (journal transitoire)
  barks(ctx, s, wave);
  if (ctx.scene) stepRings(ctx, s, dt);
  button(s);
  return F.rings.size;
}
