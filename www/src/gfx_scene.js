// www/src/gfx_scene.js — Les scènes à l'écran : arrivée dans un lieu, panorama, vainqueur, mort du héros, caméra contemplative (choix :
// cine_scenes.js ; mouvement : gfx_shots.js). Ici, ce qui les déclenche image par image, les bandes, le voile sombre des bords et le nom du
// lieu, écrit une seule fois en bas de l'image. Rien ne prend la main au joueur : il peut marcher pendant une arrivée ou un panorama (la vue
// reste alors dans l'axe de son regard, le joystick ne change pas de sens), et le premier toucher rend la vue de jeu.
import { sceneOf, arriveAt, arrivalPlan, markSeen, calmPlan, threatened, lastFoe, SCENE } from './cine_scenes.js';
import { getNpc } from './state.js';
import { wrap } from './cine_move.js';
import { closeEyes } from './wake_view.js'; // on ne montre rien derrière des paupières closes

const N = {};
const CSS = `.cine-bar{position:fixed;left:0;right:0;height:calc(7vh * var(--cb,1));background:#050403;z-index:2;pointer-events:none;transition:transform var(--ct,.45s) cubic-bezier(.3,.7,.2,1),height .5s}
.cine-bar.t{top:0;transform:translateY(-101%)}.cine-bar.b{bottom:0;transform:translateY(101%)}.cine-on .cine-bar{transform:none}
.cine-vig{position:fixed;inset:0;z-index:1;pointer-events:none;opacity:0;transition:opacity .9s;background:radial-gradient(ellipse at 50% 46%,rgba(5,4,3,0) 48%,rgba(5,4,3,.5) 100%)}.cine-on .cine-vig{opacity:calc(.35 + .5*var(--cb,1))}
.ia-tag,.hud-hint,.thr-layer,.q-layer{transition:opacity .3s}.cine-on .ia-tag,.cine-on .hud-hint,.cine-on .thr-layer,.cine-on .q-layer{opacity:0!important}
#hud{transition:opacity .7s}.cine-scene #hud,.cine-scene .joy-ctx{opacity:0}.cine-calm #hud,.cine-calm #hud *,.cine-calm .joy-ctx *{pointer-events:none!important}
.cine-title{position:fixed;left:0;right:0;bottom:calc(9vh + 12px);z-index:3;pointer-events:none;text-align:center;color:#f0dfb8;opacity:0;transition:opacity 1.1s;text-shadow:0 1px 2px #000,0 0 18px rgba(0,0,0,.8)}.cine-title.on{opacity:1}
.cine-title b{display:block;font-weight:normal;font-variant:small-caps;letter-spacing:.2em;text-indent:.2em;font-size:clamp(22px,4.2vw,34px);line-height:1.1}
.cine-title i{display:block;height:1px;width:0;margin:6px auto 5px;background:linear-gradient(90deg,transparent,#c9873a,transparent);transition:width 1.8s .3s cubic-bezier(.2,.7,.2,1)}.cine-title.on i{width:min(46vw,300px)}
.cine-title span{font-style:italic;font-size:13.5px;color:#d8c49a;letter-spacing:.04em}
.cine-scene .dy:not(.on){visibility:hidden}.cine-scene .dy.on{transition:opacity 1.6s 2.4s,visibility 0s 2.4s}`; // le plan respire : étiquettes et indices s'effacent, les boutons restent (sauf pendant une scène)

const PANEL = ['bd', 'loot', 'pk', 'rd', 'seal-fan'].map((c) => `.${c}:not([hidden])`).join() + ',.win:not(.hidden)'; // panneau, fouille, serrure, lecture, Sceau, fenêtres
const busy = (S) => !!(S.body && S.body.querySelector && S.body.querySelector(PANEL)); // une fenêtre est ouverte : pas de scène

// Bandes, voile et titre ; écoute les touchers. Appelé une fois par gfx_shots.initShots.
export function sceneDom(S) {
  const ctx = S.ctx; if (typeof document === 'undefined' || !ctx.canvas || !ctx.canvas.addEventListener) return;
  const mk = (cls) => { const d = document.createElement('div'); d.className = cls; document.body.appendChild(d); return d; };
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  mk('cine-vig'); mk('cine-bar t'); mk('cine-bar b'); S.titleEl = mk('cine-title'); S.body = document.body;
  const scene = () => S.on && S.mode === 'scene' && !(S.sc && S.sc.dead);
  ctx.canvas.addEventListener('pointerup', () => { if (S.on && (S.mode === 'fight' || scene())) S.on = false; }); // le tap a déjà visé dans le plan vu ; puis retour au jeu
  ctx.canvas.addEventListener('pointermove', () => { if (S.on && ctx.cam.moved) { S.on = false; S.hush = S.mode === 'talk'; } }); // orbite au doigt : la vue de jeu revient
  document.addEventListener('pointerdown', (e) => { if (!scene()) return; if (S.sc && S.sc.calm) { S.on = false; ctx.cam.moved = true; } else if (e.target && e.target.closest && e.target.closest('#hud')) S.on = false; }); // contemplation : le premier toucher réveille l'écran, sans ordre au héros
}

// Classes de la page selon le plan en cours (à chaque image, écrites seulement quand elles changent).
export function sceneClasses(S, dt) {
  const on = S.bare = S.on && S.mode !== 'focus' && S.kind !== 'ronde'; // bare : les repères au sol (anneaux du ciblage et du combat) s'effacent (gfx_passes.js)
  if (S.tl > 0 && (S.tl -= dt) <= 0 && S.titleEl) S.titleEl.classList.remove('on'); // le nom du lieu dure le temps de la caméra
  if (!S.body) return;
  const sc = on && S.mode === 'scene', hide = sc && !(S.sc && S.sc.k === 'vainqueur'), calm = sc && !!(S.sc && S.sc.calm);
  if (on !== S.bar) { S.bar = on; S.body.classList.toggle('cine-on', on); }
  if (hide !== S.hid) { S.hid = hide; S.body.classList.toggle('cine-scene', hide); }
  if (calm !== S.clm) { S.clm = calm; S.body.classList.toggle('cine-calm', calm); }
}

// Le nom du lieu s'inscrit, puis s'efface.
export function placeTitle(S, name, sub, sec = 4.6) {
  S.title = name; S.sub = sub; S.tl = sec; const el = S.titleEl; if (!el || !name) return;
  el.textContent = ''; for (const [t, x] of [['b', name], ['i', ''], ['span', sub || '']]) { const d = document.createElement(t); d.textContent = x; el.appendChild(d); }
  void el.offsetWidth; el.classList.add('on');
}

// Lot d'événements : la scène qui en naît (mort du héros, panorama, victoire). Vrai si elle prend l'image.
export function feedScene(S, s, ev, mode) {
  for (const e of ev) if ((e.t === 'death' && !e.late || e.t === 'down') && e.idx >= 0) S.kill = { b: e.idx, a: e.by ?? -1, t: S.ctx.time || 0, last: !!s.combat && lastFoe(s, e.idx) };
  if (mode < 1) return false;
  const c = sceneOf(s, ev, S.kill, S.ctx.time || 0); if (!c) return false;
  if (c.title) placeTitle(S, c.title, c.sub);
  if (mode < 2 && !c.q[0].dead) return false; // sobre : le nom du lieu, sans mouvement de caméra
  if (c.after) { S.kill = null; if (!(S.ctx.cam.interior > 0)) S.win = c.q; return false; } // la victoire suit le plan du dernier coup (gfx_shots.feedShots)
  if ((S.ctx.cam.interior > 0 || busy(S)) && !c.q[0].dead) return false;
  return S.play(c.q);
}

// Par image, au repos (ni plan ni dialogue) : arrivée dans un lieu, caméra contemplative.
export function stepScene(S, s, mode, free) {
  const app = S.app, sc = S.on && S.mode === 'scene' ? S.sc : null, idle = s.idleIn || 0;
  if (sc && !((S.bzT = (S.bzT || 0) + 1) % 10) && busy(S)) { S.on = false; return; } // il ouvre une fenêtre : la vue de jeu
  if (sc && sc.calm) { if (!(idle > 1) || s.combat || (app.talkIdx >= 0 && app.dlg && app.dlg.src)) { S.on = false; S.q.length = 0; } else if (S.t > S.life) { S.calmN++; if (threatened(s) || !S.play([calmPlan(s, S.calmN)])) S.on = false; } if (!S.on) return; } // elle flâne aussi pendant une longue marche : arriver quelque part se voit quand même
  if ((S.on && !(sc && sc.calm)) || mode < 1 || app.sceneOff || s.combat || !(s.playerIdx >= 0)) return; // sceneOff : les outils de capture se téléportent et ne touchent jamais l'écran (tools/pw/lib.mjs)
  if ((S.scT = (S.scT || 0) + 1) % 10 || busy(S)) return; // six fois par seconde suffit
  const p = getNpc(s, s.playerIdx, N), out = !(S.ctx.cam.interior > 0) && !(app.dlg && app.dlg.src);
  if (out && !app.creating && !app.entry && !closeEyes.open() && (p.gridX !== S.px || p.gridY !== S.py)) { // changé de case : est-on arrivé quelque part ?
    S.px = p.gridX; S.py = p.gridY; const t = arriveAt(s, p.gridX, p.gridY);
    if (t && !threatened(s)) { markSeen(s, t.id); const c = arrivalPlan(s, t); placeTitle(S, c.title, c.sub); if (mode > 1 && !t.in && (free || Math.abs(wrap(Math.atan2(p.gridX - t.x, p.gridY - t.y) - S.G.yaw)) < 1)) S.play(c.q); return; } // au milieu du lieu (réveil, voyage), ou s'il y va au joystick en lui tournant le dos : le nom seul
  }
  if (!S.on && mode > 1 && out && free && idle > SCENE.IDLE && !app.gpuPaused && !threatened(s)) S.play([calmPlan(s, (S.calmN = 0))]);
}
