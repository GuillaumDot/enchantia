// www/src/ui_board.js — Le panneau d'affichage d'un bourg, par-dessus le jeu : des planches, et des feuilles clouées de travers. Avis de
// recherche (portrait à l'encre d'après le signalement, ce qu'on lui reproche, la prime, la dernière fois qu'on l'a vu), primes du bourg
// (bouton Prendre : le commanditaire l'engage), proclamations du roi, ce qu'on raconte d'étrange dans la région, la dernière Gazette. Les
// mots se lisent selon vos lettres (boards.readBoard) ; le portrait et les chiffres des sceaux se voient toujours. Lire, c'est apprendre :
// le héros retient ce qu'il a pu lire (boards.heroReads). Fermeture : ✕, Échap, toucher hors des planches. Même mise en scène que la
// lecture d'un écrit (gfx_read.js) : il va devant le panneau, la caméra passe par-dessus son épaule, les planches jaillissent du panneau
// et les feuilles s'y clouent une à une ; à la fermeture elles y retournent et la vue de jeu revient.
import { readBoard, heroReads, takeBounty } from './boards.js';
import { drawWanted } from './ui_wanted.js';
import { hapticTap } from './native_bridge.js';
import { playUi } from './audio.js';
import { stageRead, unstageRead } from './gfx_read.js';

const h = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; };
const OUT_MS = 280;
const CSS = `.bd{position:fixed;inset:0;z-index:45;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 50%,#06040230,#060402b8);pointer-events:auto;-webkit-user-select:none;user-select:none;animation:bd-bg .3s ease-out both}
.bd[hidden]{display:none!important}@keyframes bd-bg{from{opacity:0}}.bd.out{animation:bd-bgo ${OUT_MS}ms ease-in both}@keyframes bd-bgo{to{opacity:0}}
.bd-wood{position:relative;width:min(680px,94vw);max-height:90vh;overflow-y:auto;padding:12px 12px 14px;border-radius:6px;border:7px solid #2e1a0c;box-shadow:0 14px 50px #000d,inset 0 0 40px #0008;
background:repeating-linear-gradient(0deg,#0000 0 58px,#1a0e0699 58px 61px),repeating-linear-gradient(90deg,#6a4426 0,#5e3a1e 7px,#6e4828 13px,#583620 22px),#5a381c;animation:bd-zin .62s cubic-bezier(.2,.85,.25,1) .28s both}
.bd.out .bd-wood{animation:bd-zout ${OUT_MS}ms ease-in both}
@keyframes bd-zin{from{transform:translate(var(--dx,0),var(--dy,0)) scale(.06) rotateX(28deg);opacity:0}35%{opacity:1}}@keyframes bd-zout{to{transform:translate(var(--dx,0),var(--dy,0)) scale(.1);opacity:0}}
.bd-h{margin:0 40px 10px;text-align:center;font:bold 18px/1.2 Georgia,serif;font-variant:small-caps;letter-spacing:.06em;color:#f0d8a0;text-shadow:0 2px 0 #000a}
.bd-lit{text-align:center;font:italic 11px Georgia,serif;color:#e0c890;margin:-6px 0 8px;opacity:.85}
.bd-x{position:absolute;right:6px;top:6px;width:36px;height:36px;border-radius:18px;border:1px solid #2e1a0c;background:#e8d4a8;color:#3a2410;font-size:16px;z-index:2}
.bd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(186px,1fr));gap:12px 10px;align-items:start}
.bd-sh{position:relative;padding:16px 11px 9px;background:radial-gradient(ellipse at 40% 30%,#f2e4c0,#e0c894 80%,#cdb078);color:#2a1c10;font:13px/1.32 Georgia,serif;
box-shadow:2px 4px 8px #000a;transform:rotate(var(--r,0deg));animation:bd-in .45s cubic-bezier(.2,.8,.3,1) both;animation-delay:var(--d,0s)}
@keyframes bd-in{from{opacity:0;translate:0 -18px}}
.bd-sh::before{content:'';position:absolute;top:5px;left:calc(50% - 5px);width:10px;height:10px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#d8d4cc,#55504a 60%,#2a2622);box-shadow:1px 2px 2px #0008}
.bd-t{font:bold 14px/1.2 Georgia,serif;font-variant:small-caps;margin:0 0 4px;color:#3a2410}.bd-s{font-size:11px;color:#6a4c2c;font-style:italic}
.bd-want{text-align:center;background:radial-gradient(ellipse at 50% 35%,#f4e2b4,#dcc088 80%,#c4a46a)}.bd-want .bd-t{font-size:19px;letter-spacing:.12em;color:#6a1a0c}
.bd-want canvas{display:block;margin:2px auto 4px;width:120px;height:140px;border:1px solid #6a4c2888;background:#ead6a6}
.bd-prize{font:bold 15px Georgia,serif;color:#6a1a0c;margin-top:4px}.bd-seal{display:inline-block;margin-top:4px;padding:2px 7px;border-radius:10px;background:#8a1a10;color:#f6e0b0;font:bold 12px Georgia,serif}
.bd-gz{grid-column:1/-1;background:#ece2c8;font-size:12.5px}.bd-gz .bd-t{text-align:center;font-size:16px;border-bottom:2px double #3a2410;padding-bottom:3px}
.bd-gz ul{margin:6px 0 0;padding-left:16px;columns:2 180px;column-gap:16px}.bd-gz li{margin:0 0 4px;break-inside:avoid}
.bd-sh button{display:block;width:100%;min-height:38px;margin-top:7px;border-radius:5px;border:1px solid #3a2410;background:#3a2a18;color:#f0dcb0;font:13px Georgia,serif}
.bd-sh button[disabled]{opacity:.5}.bd-why{min-height:16px;margin-top:3px;font-size:11.5px;color:#7a2a1a}
.bd-empty{grid-column:1/-1;text-align:center;color:#f0d8a0;font:italic 14px Georgia,serif;padding:30px 0}
body.bd-on .ia-tag,body.bd-on .hud-hint,body.bd-on .hud-reticle,body.bd-on .hud-toast{opacity:0!important;transition:opacity .3s}
@media (min-aspect-ratio:6/5){.bd{justify-content:flex-end;padding-right:3vw;background:linear-gradient(90deg,#06040200 0%,#06040214 30%,#060402b0 75%)}.bd-wood{width:min(580px,58vw)}}
@media (prefers-reduced-motion:reduce){.bd,.bd-sh,.bd-wood{animation:none!important}}
@media (max-height:440px){.bd-wood{max-height:94vh;padding:8px}.bd-sh{font-size:12px}.bd-want canvas{width:84px;height:98px}}`;

function ui(app) {
  if (app.boardUi) return app.boardUi;
  const U = app.boardUi = { el: null, wood: null, place: -1 };
  if (typeof document === 'undefined') return U;
  h('style', null, document.head).textContent = CSS;
  U.el = h('div', 'bd', document.body); U.el.hidden = true; U.wood = h('div', 'bd-wood', U.el);
  for (const t of ['pointerdown', 'pointerup', 'touchstart', 'wheel']) U.el.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
  U.el.addEventListener('click', (e) => { if (e.target === U.el) closeBoard(app); });
  window.addEventListener('keydown', (e) => { if (!U.el.hidden && e.code === 'Escape') closeBoard(app); });
  return U;
}
function aim(U, T) { // décalage du centre des planches posées vers le panneau du monde (gfx_read.js : T.sx, T.sy)
  const cx = U.wood.offsetLeft + U.wood.offsetWidth / 2, cy = U.wood.offsetTop + U.wood.offsetHeight / 2;
  U.wood.style.setProperty('--dx', Math.round((T && T.sx != null ? T.sx : innerWidth / 3) - cx) + 'px'); U.wood.style.setProperty('--dy', Math.round((T && T.sy != null ? T.sy : innerHeight / 2) - cy) + 'px');
}
export function closeBoard(app) {
  const U = ui(app); if (U.place < 0) return; U.place = -1; unstageRead(app, U.T); if (U.wood) aim(U, U.T); // elles retournent au panneau
  if (U.el) { document.body.classList.remove('bd-on'); U.el.classList.add('out'); clearTimeout(U.tm); U.tm = setTimeout(() => { U.el.hidden = true; U.el.classList.remove('out'); }, OUT_MS); playUi('syn_rustle', 0.35, 1.3); }
}

let tilt = 0;
function sheet(U, cls, k) { const e = h('div', 'bd-sh' + (cls ? ' ' + cls : ''), U.grid); tilt = (tilt * 7 + 3 + k) % 9; e.style.setProperty('--r', (tilt - 4) * 0.55 + 'deg'); e.style.setProperty('--d', (0.8 + Math.min(k, 12) * 0.08).toFixed(2) + 's'); return e; }

// Ouvre le panneau du lieu `place` (rend ce qui est affiché, ou null sans écran).
export function openBoard(app, place) {
  const s = app.state, U = ui(app); if (!U.el || !s) return null;
  const learned = heroReads(s, place), B = readBoard(s, place); U.place = place;
  U.wood.textContent = ''; tilt = place;
  const x = h('button', 'bd-x', U.wood, '✕'); x.title = 'Fermer'; x.onclick = () => closeBoard(app);
  h('div', 'bd-h', U.wood, `Panneau ${B.name.startsWith('Les ') ? 'des ' + B.name.slice(4) : 'de ' + B.name}`);
  h('div', 'bd-lit', U.wood, `Vous ${['ne savez pas lire : seuls les portraits et les sceaux vous parlent', 'déchiffrez à peine', 'lisez', 'lisez couramment', 'lisez en lettré'][B.lit]}${learned ? ` · ${learned} nouvelle${learned > 1 ? 's' : ''} apprise${learned > 1 ? 's' : ''}` : ''}`);
  U.grid = h('div', 'bd-grid', U.wood); let k = 0;
  for (const w of B.wanted) {
    const e = sheet(U, 'bd-want', k++); h('div', 'bd-t', e, B.lit ? 'Recherché' : '✠ ✠ ✠');
    const cv = h('canvas', null, e); cv.width = 240; cv.height = 280; drawWanted(cv, w.sg);
    h('div', null, e, w.look); h('div', 'bd-s', e, w.crime); if (w.seen) h('div', 'bd-s', e, w.seen);
    h('div', 'bd-prize', e, B.lit ? `Récompense : ${w.prize} cuivres` : `◉ ${w.prize}`);
  }
  for (const b of B.bounties) {
    const e = sheet(U, '', k++); h('div', 'bd-t', e, b.ti); h('div', null, e, b.say);
    h('span', 'bd-seal', e, B.lit ? `${b.rw} c · ${b.pay}` : `◉ ${b.rw}${b.pay === 'la Couronne' ? ' ♔' : ''}`); // illettré : le sceau et la somme, pas les mots
    const can = b.giver >= 0 && !b.mine && !b.taken, bt = h('button', null, e, b.mine ? 'Déjà pris' : b.taken ? 'Quelqu\'un s\'en charge' : b.giver < 0 ? 'Voir la garde' : 'Prendre'), why = h('div', 'bd-why', e);
    if (!can) bt.disabled = true;
    bt.onclick = () => { const r = takeBounty(s, place, b.id); why.textContent = r.text; if (r.ok) { bt.disabled = true; bt.textContent = 'Pris'; hapticTap('medium'); playUi('syn_rustle', 0.6, 0.7); } };
  }
  for (const d of B.decrees) { const e = sheet(U, '', k++); h('div', 'bd-t', e, B.lit ? d.ti || 'Par ordre du roi' : d.seal ? d.seal[0] : '♔'); h('div', null, e, d.line); h('span', 'bd-seal', e, B.lit ? d.seal || '♔ sceau royal' : d.seal ? d.seal[0] : '♔'); }
  for (const t of B.tales) { const e = sheet(U, '', k++); h('div', 'bd-t', e, B.lit ? (t.k === 'missing' ? 'Disparu' : t.k === 'ghost' ? 'Avis aux veilleurs' : t.lv >= 2 ? 'Prenez garde' : 'On raconte') : '✎'); h('div', null, e, t.line); }
  if (B.gazette) {
    const e = sheet(U, 'bd-gz', k++); h('div', 'bd-t', e, B.lit ? `La Gazette de la capitale — n° ${B.gazette.no}, jour ${B.gazette.d}` : '✒ ✒ ✒');
    const ul = h('ul', null, e); for (const it of B.gazette.items) h('li', null, ul, it.line);
  }
  if (!k) h('div', 'bd-empty', U.grid, 'Rien n\'est cloué au panneau. Des clous rouillés, les restes d\'un avis arraché.');
  clearTimeout(U.tm); U.el.classList.remove('out'); U.el.hidden = false; document.body.classList.add('bd-on'); // étiquettes et indices s'effacent
  U.wood.style.animation = 'none'; void U.wood.offsetWidth; U.wood.style.animation = ''; // rejouer le jaillissement
  const T = U.T = stageRead(app, 'board:' + place, () => U.place === place, () => closeBoard(app), U.T);
  const t0 = performance.now(), go = () => { if (U.place !== place) return; aim(U, T); if (performance.now() - t0 < 950) requestAnimationFrame(go); };
  requestAnimationFrame(go); // les planches jaillissent du panneau, suivi à l'écran pendant que la caméra passe par-dessus l'épaule
  hapticTap('light'); playUi('syn_rustle', 0.7, 0.9);
  return B;
}
