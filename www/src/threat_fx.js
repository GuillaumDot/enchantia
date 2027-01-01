// www/src/threat_fx.js — Mise en scène des menaces (threat.js) : « ◌ » quand vous l'avez repéré sans qu'il vous voie, « ? » doré quand il doute,
// « ◉ » quand il vous observe (si vous l'avez vu), « ! » ambre quand il tient tête, « ! » rouge pulsé quand il attaque,
// cri d'alerte (bulle), bandeau « Un loup vous a repéré ! », flèche au bord de l'écran si l'ennemi est hors champ. Pool DOM fixe, zéro allocation.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js'; import { faunaOf } from './fauna.js';
import { showBark } from './npc_barks.js';
import { combatName } from './ui_combat.js';
import { readOf } from './judge.js';

const N = {}, _v = new THREE.Vector3(), MAX = 6, EDGE = 34;
const CSS = `.thr-layer{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:4}
.thr-m{position:absolute;left:0;top:0;width:34px;height:40px;margin:-40px 0 0 -17px;display:none;font:900 32px/40px Georgia,serif;text-align:center;will-change:transform}
.thr-m.doubt{color:#f0c060;text-shadow:0 0 6px #000,0 0 12px rgba(240,192,96,.6)}
.thr-m.alert,.thr-m.chase{color:#ff4a2a;text-shadow:0 0 6px #000,0 0 16px rgba(255,60,30,.9)}.thr-m.alert{animation:thr-p .35s ease-in-out infinite alternate}
.thr-m.edge{width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;background:rgba(60,10,6,.85);border:2px solid #ff4a2a;font-size:20px;line-height:26px}
.thr-m.edge.doubt{border-color:#f0c060;background:rgba(40,30,10,.85)}
.thr-m.stand{color:#ffb02a;text-shadow:0 0 6px #000,0 0 14px rgba(255,170,40,.8)}.thr-m.watch{color:#f0c060;font-size:26px;text-shadow:0 0 6px #000,0 0 10px rgba(240,192,96,.5);animation:thr-w 1.6s ease-in-out infinite}
.thr-m.calm{color:#e8e4d8;font-size:24px;opacity:.7;text-shadow:0 0 5px #000}.thr-m.edge.stand{border-color:#ffb02a}.thr-m.edge.watch,.thr-m.edge.calm{border-color:#c8c0a8;background:rgba(30,28,24,.8)}
@keyframes thr-w{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes thr-p{from{opacity:.65}to{opacity:1;text-shadow:0 0 6px #000,0 0 26px rgba(255,60,30,1),0 0 40px rgba(255,60,30,.8)}}
.thr-warn{position:fixed;top:16%;left:50%;transform:translate(-50%,-6px);padding:7px 26px;font:600 16px Georgia,serif;letter-spacing:.06em;color:#ffd9c8;white-space:nowrap;
background:linear-gradient(90deg,transparent,rgba(90,12,6,.9) 18%,rgba(90,12,6,.9) 82%,transparent);opacity:0;transition:opacity .25s,transform .25s;pointer-events:none;z-index:22}
.thr-warn.on{opacity:1;transform:translate(-50%,0)}`;
const SHOUT = { human: ['Hé ! Toi, là !', 'Halte !', 'Je t\'ai vu !', 'Tu vas le regretter !', 'À l\'attaque !', 'Ta bourse ou ta vie !'],
  0: ['Grrrr…', 'Aouuuh !', '*montre les crocs*'], 1: ['Groink !', '*gratte le sol*', '*souffle bruyamment*'], 2: ['GRAAOOR !', '*se dresse*', 'Grrrouuu…'] };
const SAY = { notice: 'vous a peut-être entendu…', alert: 'vous a repéré !', chase: 'charge vers vous !', lost: 'a perdu votre trace.', hunt: 'se lance à vos trousses !', tired: 'abandonne la poursuite.', engage: 'engage le combat !',
  out: 'sort de sa cachette et charge !', pass: 'vous laisse passer.', shun: 'recule devant vous.', cold: 'ne s\'intéresse pas à vous.', unaware: 'ne vous a pas vu.', watch: 'vous observe' };
const STAND = { human: ['Passe ton chemin.', 'Pas un pas de plus.', 'Tu cherches quelque chose ?', 'Je te conseille de faire demi-tour.'], 0: ['Grrrr…', '*retrousse les babines*'], 1: ['*gratte le sol*', '*souffle bruyamment*'], 2: ['*se dresse de toute sa hauteur*', 'Grrrouuu…'] };
const cryOf = (s, i) => { const F0 = faunaOf(s.ext[i]); return (F0 && F0.cry) || null; }; // l'aurochs ne grogne pas comme un sanglier, le basilic ne hurle pas comme un loup : leur fiche
const PASS = ['Va. Je t\'ai à l\'œil.', 'Bon vent.', 'Pas aujourd\'hui.'];
const seen = (t) => t.see >= 1 || (t.st >= 2 && t.m !== 'stalk'); // ce que le héros a sous les yeux : rien de ce qui reste caché

function fx(app) {
  if (app.thfx !== undefined) return app.thfx;
  if (typeof document === 'undefined' || !app.ctx) return (app.thfx = null);
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const layer = document.createElement('div'); layer.className = 'thr-layer'; document.body.appendChild(layer);
  const marks = []; for (let i = 0; i < MAX; i++) { const d = document.createElement('div'); d.className = 'thr-m'; layer.appendChild(d); marks.push({ d, cls: '', txt: '' }); }
  const warn = document.createElement('div'); warn.className = 'thr-warn'; document.body.appendChild(warn);
  return (app.thfx = { layer, marks, warn, warnT: 0, n: 0 });
}

const meshOf = (app, s, i) => app.ctx.entityMeshes.get(getNpc(s, i, N).entityId);

const tip = (s, t) => ((s.settings.aids | 0) === 1 ? t : ''); // le danger s'annonce ; ce qu'il faut en faire, seulement en Guidé
function banner(F, text, t = 2.2) { F.warn.textContent = text; F.warn.classList.add('on'); F.warnT = t; }

// Événements du pas de perception (stepAwareness -> ev) : cri, bandeau, retour haptique. Ce qui reste caché ne s'annonce pas.
export function feedThreatFx(app, res) {
  const F = fx(app), s = app.state; if (!F || !res || !res.ev || !s) return;
  for (const e of res.ev) {
    const n = getNpc(s, e.idx, N), name = combatName(s, e.idx), mesh = meshOf(app, s, e.idx), t = s.th && s.th[e.idx], beast = n.bitFlags & 256;
    if ((e.k === 'alert' || e.k === 'chase' || e.k === 'hunt') && app.onThreatVoice) app.onThreatVoice(e.idx, mesh); // cri d'alerte PNJ / bête (audio_fx.js)
    if (e.k === 'alert' && e.m === 'stand') { // il se montre et tient sa place : bataille d'ego
      const pool = beast ? cryOf(s, e.idx) || STAND[n.beastVar & 3] || STAND[0] : STAND.human, rd = readOf(s, s.playerIdx, e.idx);
      if (mesh && app.ctx.barks) showBark(app.ctx.barks, mesh, pool[(e.idx + s.tick) % pool.length], true);
      banner(F, `${name} vous jauge (${rd.word})${tip(s, ' : reculez, il vous laisse ; avancez, l\'un de vous cédera')}.`, 3.2);
      s.events.push({ t: 'haptic', style: 'light' }); if (rd.odds < 0.9) s.events.push({ t: 'cine_focus', idx: e.idx, k: 1 }); // plan rapproché sur ce qui fait peur
    } else if (e.k === 'alert') {
      const pool = beast ? cryOf(s, e.idx) || SHOUT[n.beastVar & 3] || SHOUT[0] : SHOUT.human;
      if (mesh && app.ctx.barks) showBark(app.ctx.barks, mesh, pool[(e.idx + s.tick) % pool.length], true);
      banner(F, `⚠ ${name} ${SAY.alert}${tip(s, '  —  Fuyez ou attaquez !')}`, 2.6);
      s.events.push({ t: 'haptic', style: 'medium' });
    } else if (e.k === 'hail' && e.m === 'call') { banner(F, `${name} vous interpelle${tip(s, ' : répondez, ou éloignez-vous pour fuir')}.`, 3); s.events.push({ t: 'haptic', style: 'medium' }); // hail_fx.js ouvre les réponses
    } else if (e.k === 'hunt') { banner(F, `⚔ ${name} ${SAY.hunt}${tip(s, ' Semez-le, ou faites face !')}`, 3); s.events.push({ t: 'haptic', style: 'medium' }); // il avait refusé la reddition, ou laissé un peu d'avance (pursuit.js)
    } else if (e.k === 'tired') banner(F, `✓ ${name} ${SAY.tired}`, 2);
    else if (e.k === 'spot') {
      if (e.m === 'unaware' || e.m === 'doubt') banner(F, `◌ ${name} ${SAY.unaware}${tip(s, ' Frappez le premier, ou passez au large.')}`, 2.6);
      else if (e.m === 'watch') banner(F, `◉ ${name} ${SAY.watch} — il a l'air ${readOf(s, s.playerIdx, e.idx).word}.`, 2.6);
    } else if (e.k === 'pass' && e.seen) { banner(F, `✓ ${name} ${SAY.pass}`, 2); if (!beast && mesh && app.ctx.barks) showBark(app.ctx.barks, mesh, PASS[(e.idx + s.tick) % PASS.length], false); }
    else if ((e.k === 'shun' || e.k === 'cold') && e.seen) banner(F, `${name} ${SAY[e.k]}`, 1.8);
    else if (e.k === 'chase' && e.m === 'out') { banner(F, `⚔ ${name} ${SAY.out}`, 2); s.events.push({ t: 'haptic', style: 'medium' }); }
    else if (e.k === 'chase' || e.k === 'lost' || (e.k === 'engage' && !e.sur)) banner(F, `${e.k === 'lost' ? '✓' : '⚔'} ${name} ${SAY[e.k]}`, e.k === 'engage' ? 1.6 : 2);
    else if (e.k === 'notice' && F.warnT <= 0 && t && t.see >= 1) banner(F, `? ${name} ${SAY.notice}`, 1.6);
  }
}

// Par frame : marqueurs au-dessus des têtes (ou flèche au bord de l'écran) pour chaque menace en doute / alerte / traque.
export function stepThreatFx(app, dt) {
  const F = fx(app), s = app.state; if (!F || !s) return;
  if (((F.warnT -= dt) <= 0 || s.combat) && F.warn.classList.contains('on')) { F.warnT = 0; F.warn.classList.remove('on'); } // le combat a sa propre bannière
  const hud = document.getElementById('hud'), hide = s.combat || (hud && hud.classList.contains('photo'));
  F.layer.style.display = hide ? 'none' : 'block';
  let k = 0;
  if (!hide && s.th) {
    const cam = app.ctx.camera, w = (app.ctx.vw || app.ctx.canvas.clientWidth), h = (app.ctx.vh || app.ctx.canvas.clientHeight);
    for (const key in s.th) {
      if (k >= MAX) break;
      const t = s.th[key]; if (!seen(t)) continue; // ce qui l'observe en cachette ou le guette ne se trahit pas
      const mesh = meshOf(app, s, +key); if (!mesh || (mesh.userData.unseen && !(t.st >= 2 && t.m !== 'watch'))) continue; // hors de sa vue (view_fx.js) : rien, sauf s'il vient pour lui
      const p = mesh.position, u = mesh.userData;
      _v.set(p.x, p.y + 2.5 * (u.look ? u.look.height || 1 : 1), p.z).project(cam);
      let x = (_v.x * 0.5 + 0.5) * w, y = (-_v.y * 0.5 + 0.5) * h; const behind = _v.z > 1;
      if (behind) { x = w - x; y = h - EDGE; } // derrière la caméra : flèche en bas, côté miroir
      const off = behind || x < EDGE || x > w - EDGE || y < EDGE || y > h - EDGE;
      if (off) { x = Math.min(w - EDGE, Math.max(EDGE, x)); y = Math.min(h - EDGE, Math.max(EDGE, y)); }
      const kind = t.m === 'stand' || t.m === 'hail' ? 'stand' : t.m === 'watch' ? 'watch' : ['calm', 'doubt', 'alert', 'chase'][t.st]; // ◌ il ne vous a pas vu, ? il doute, ◉ il vous observe, ! il tient tête (ambre) ou attaque (rouge)
      const M = F.marks[k++], cls = 'thr-m ' + kind + (off ? ' edge' : ''), txt = kind === 'calm' ? '◌' : kind === 'watch' ? '◉' : kind === 'doubt' ? '?' : '!';
      if (M.cls !== cls) { M.cls = cls; M.d.className = cls; }
      if (M.txt !== txt) { M.txt = txt; M.d.textContent = txt; }
      M.d.style.display = 'block'; M.d.style.transform = `translate3d(${x | 0}px,${y | 0}px,0)`;
      M.d.style.opacity = kind === 'doubt' ? (0.45 + 0.55 * t.sus).toFixed(2) : ''; // alerte : pulsation CSS
    }
  }
  for (; k < MAX; k++) if (F.marks[k].d.style.display !== 'none') F.marks[k].d.style.display = 'none';
}
