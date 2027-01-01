// www/src/night_fx.js — Mise en scène de la nuit noire et des voleurs (light.js, locks.js, burglary.js). Par frame : les flammes
// que l'on porte (torche du héros dans la main droite, torches des autres, lanternes des guetteurs, braseros des postes) vont dans
// ctx.lamps (gfx_fire : flamme + lumière ; gfx_lighting : la torche du héros devient sa lumière). Événements : torche qui
// s'embrase ou s'éteint, porte fermée à clé, crochet qui grince ou casse, « Au voleur ! », dormeur qui sursaute, cambriolage
// appris au matin. Un conseil, une fois par nuit noire, si l'on a une torche au sac. Aucun état de jeu.
import { getNpc } from './state.js';
import { showBark } from './npc_barks.js';
import { playAt } from './audio.js';
import { litOf, ambient, moonName } from './light.js';
import { placeName } from './repute.js';
import { roomById } from './interiors.js'; import { doorLock } from './locks.js';
import { SETTLEMENTS } from './settlement.js';
import { groundSmooth } from './loco.js'; // hauteur d'une case, exacte même hors de la fenêtre du relief
import { stake } from './stake.js';

const N = {}, CELL = 2, MAXL = 12;
const SAY = { cry: ['Au voleur !', 'Au voleur ! À la garde !', 'Qui est là ?! Au voleur !', 'Ma maison ! Au voleur !'],
  woken: ['Hein ? Qui est là ?', 'Qu… qu\'est-ce que… ?', 'J\'ai entendu quelque chose…', 'C\'est toi, Marthe ?'] };

const meshOf = (app, s, i) => (i >= 0 && i < s.npcCount ? app.ctx.entityMeshes.get(getNpc(s, i, N).entityId) : null);
function say(app, s, i, pool, hostile = false) {
  const m = meshOf(app, s, i); if (!m || !(m.visible || m.userData.unseen) || !app.ctx.barks) return;
  showBark(app.ctx.barks, m, pool[(i + s.tick) % pool.length], hostile); m.userData.talkT = 2;
}
function toast(app, msg) {
  const t = app.hud && app.hud.toast; if (!t) return;
  t.textContent = msg; t.classList.add('on'); clearTimeout(app.ntT); app.ntT = setTimeout(() => t.classList.remove('on'), 3600);
}
const near = (s, x, y, r) => { const p = getNpc(s, s.playerIdx, N); return Math.max(Math.abs(p.gridX - x), Math.abs(p.gridY - y)) <= r; };

export function feedNightFx(app, ev) {
  const s = app.state; if (!s || !app.ctx || typeof document === 'undefined') return;
  for (const e of ev) {
    if (e.t === 'light') {
      if (e.k === 'on') playAt('syn_ignite', e.x * CELL, 1.4, e.y * CELL, 0.6);
      else if (e.idx === s.playerIdx && e.k === 'out') toast(app, e.burnt ? 'Ta torche s\'est consumée.' : 'Ta torche s\'éteint.');
    } else if (e.t === 'lock') {
      const me = e.idx === s.playerIdx;
      if (e.k === 'locked' && me) { const w = doorLock.text(s, roomById(e.id)); toast(app, w + (e.pick ? ' Crocheter : bouton d\'action.' : ' Il faudrait la clé, ou un crochet.')); }
      else if (e.k === 'picked' && near(s, e.x, e.y, 12)) playAt('door_creak', e.x * CELL, 1, e.y * CELL, 0.35, 1.3);
      else if (e.k === 'fail' && near(s, e.x, e.y, 12)) playAt(e.snap ? 'syn_sting' : 'syn_equip_metal', e.x * CELL, 1, e.y * CELL, 0.45, e.snap ? 1.6 : 1.9);
      else if (e.k === 'cry') { say(app, s, e.idx, SAY.cry, true); if (e.tg === s.playerIdx) toast(app, '⚠ « Au voleur ! » On t\'a vu.'); }
      else if (e.k === 'woken') say(app, s, e.idx, SAY.woken);
    } else if (e.t === 'ward' && (e.k === 'burgled' || e.k === 'thief')) {
      const t = SETTLEMENTS[e.p], r = roomById(e.rid); if (!t || !stake(s, e) || !near(s, t.x, t.y, (t.r | 0) + 20)) continue;
      toast(app, e.k === 'thief' ? `Le guet ${placeName.of(e.p)} a surpris un voleur.` : `On a forcé ${r ? (r.name === 'Demeure' ? 'la Demeure' : 'une ' + r.name.toLowerCase()) : 'une maison'} ${placeName.at(e.p)} cette nuit.`);
    }
  }
}

// Par frame : ctx.lamps [x, y, z, échelle] — la torche du héros d'abord (ctx.lampHero), puis les autres flammes proches. La flamme part
// de la vraie tête de la torche tenue en main, ou du corps de la lanterne pendue (u.lampAt, gfx_grip_heft) ; de loin : place convenue.
export function stepNightFx(app) {
  const s = app.state, ctx = app.ctx; if (!s || !ctx || !ctx.entityMeshes || s.playerIdx < 0) return;
  const lp = ctx.lamps || (ctx.lamps = new Float32Array(MAXL * 4)); let n = 0;
  const put = (x, y, z, k) => { if (n < MAXL) { lp[n * 4] = x; lp[n * 4 + 1] = y; lp[n * 4 + 2] = z; lp[n * 4 + 3] = k; n++; } };
  const carry = (i, up, side, k) => { const m = meshOf(app, s, i); if (!m || !(m.visible || m.userData.unseen)) return false; const P = m.userData.lodNear !== false && m.userData.lampAt; if (P) { put(P[0], P[1], P[2], k); return true; } const a = m.rotation.y, c = Math.cos(a), sn = Math.sin(a); put(m.position.x + c * side + sn * 0.22, m.position.y + up + (m.userData.lift || 0), m.position.z - sn * side + c * 0.22, k); return true; };
  ctx.lampHero = litOf(s, s.playerIdx) && carry(s.playerIdx, 1.55, -0.32, 0.26) ? 1 : 0;
  const L = s.lt ? s.lt.L : [];
  for (const l of L) {
    if (l[4] === s.playerIdx || l[2] === 5) continue; // le héros déjà fait ; les feux de camp ont leur modèle (render3d)
    if (l[4] >= 0) { if (!carry(l[4], litOf(s, l[4]) ? 1.55 : 1.05, -0.34, litOf(s, l[4]) ? 0.26 : 0.16)) continue; } // torche levée ou lanterne au poing ; sa lueur se voit même quand lui ne se voit pas (view_fx.js)
    else put(l[0] * CELL, (ctx.hmap ? groundSmooth.cell(ctx.hmap, l[0], l[1]) : 0.5) + 1.1, l[1] * CELL, 0.55); // brasero du poste
  }
  ctx.lampCount = n;
  const me = s.ext[s.playerIdx] || {}; // conseil : une seule fois dans sa vie, à sa première nuit noire, torche au sac (nite, gardé avec lui)
  if (!me.nite && ambient(s) < 0.12 && !litOf(s, s.playerIdx) && (me.inv || {}).torch > 0) { me.nite = 1; toast(app, `Nuit noire (${moonName(s)}). Une torche ? Sac -> Allumer. On te verra de loin.`); }
}
