// www/src/ui_bars.js — Barres du HUD à droite des portraits (héros et chaque allié de l'escouade).
// Hors combat : Soif, Faim, Sommeil (plein = hydraté, rassasié, reposé : 100 − besoin / 2,55, comme l'endurance du HUD ; les besoins
// vont de 0 à 255, paliers 128 « gêne » et 190 « grave » de body.js). Dès qu'un combat commence : ces trois barres disparaissent et
// laissent la place à la Vie (déjà dans le portrait) et à l'Initiative (initOf, 1 à ~30, pleine à BARS.initMax). Fin du combat : retour.
import { getNpc } from './state.js'; import { mates } from './squad.js'; import { initOf } from './initiative.js';

const el = (tag, cls, parent) => { const e = document.createElement(tag); e.className = cls; if (parent) parent.appendChild(e); return e; };
const ROWS = [['thirst', 'Soif'], ['hunger', 'Faim'], ['fatigue', 'Sommeil']], N = {}, IDS = [-1, -1, -1, -1], LIST = 0.5;
export const BARS = Object.freeze({ warn: 128, bad: 190, initMax: 30 });

// Part restante d'un besoin (0..255, haut = manque) en % de barre pleine quand tout va bien.
export function needFill(v) { return Math.max(0, Math.min(100, Math.round(100 - (v | 0) / 2.55))); }
// Niveau d'alerte d'un besoin : 0 rien, 1 gêne, 2 grave.
export function needLevel(v) { v |= 0; return v > BARS.bad ? 2 : v > BARS.warn ? 1 : 0; }
// Part de la barre d'initiative (0..100).
export function initFill(v) { return Math.max(0, Math.min(100, Math.round(100 * (v || 0) / BARS.initMax))); }

function row(parent, key, label) {
  const r = el('span', 'pb-row pb-' + key, parent); r.title = label; r.setAttribute('aria-label', label);
  el('i', 'pb-ico', r); const t = el('span', 'pb-track', r); el('b', 'pb-fill', t);
  return r;
}

// Pose les barres une fois, à droite de chaque portrait (dans .pp-info, sous le nom).
export function mountBars(hud) {
  if (hud.bars) return hud.bars;
  hud.bars = hud.portraits.map((p) => {
    const info = p.children[1], nd = el('span', 'pp-bars pb-needs', info), ft = el('span', 'pp-bars pb-fight', info);
    ft.hidden = true;
    return { nd, ft, rows: ROWS.map(([k, l]) => row(nd, k, l)), init: row(ft, 'init', 'Initiative'), w: ['', '', '', ''], lv: [-1, -1, -1], iw: '' };
  });
  return hud.bars;
}

function setW(b, j, node, w) { if (b.w[j] !== w) { b.w[j] = w; node.style.width = w; } }

// Chaque image, sans allocation : IDS reçoit le héros puis les alliés dans l'ordre des portraits (squad.mates, relu deux fois par seconde).
export function updateBars(hud, v) {
  const s = v.s; if (!s || s.playerIdx < 0 || !hud.portraits) return;
  const B = mountBars(hud), fight = !!v.inCombat;
  const now = performance.now() / 1000; IDS[0] = s.playerIdx;
  if (B.of !== s || now - B.at > LIST || now < B.at) { B.of = s; B.at = now; const L = mates.shown(s); for (let k = 1; k < 4; k++) IDS[k] = L[k - 1] ?? -1; }
  for (let k = 0; k < B.length; k++) {
    const b = B[k], i = IDS[k]; if (i < 0) continue;
    if (b.nd.hidden === !fight) { b.nd.hidden = fight; b.ft.hidden = !fight; }
    const n = getNpc(s, i, N);
    if (fight) {
      const w = initFill(initOf(s, i)) + '%'; if (b.iw !== w) { b.iw = w; b.init.lastChild.firstChild.style.width = w; } }
    else for (let j = 0; j < 3; j++) {
      const key = ROWS[j][0]; setW(b, j, b.rows[j].lastChild.firstChild, needFill(n[key]) + '%');
      const lv = needLevel(n[key]); if (b.lv[j] !== lv) { b.lv[j] = lv; b.rows[j].className = 'pb-row pb-' + key + (lv ? ['', ' warn', ' crit'][lv] : ''); }
    }
  }
}
