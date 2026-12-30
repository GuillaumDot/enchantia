// www/src/ost_hero.js — Le héros à la guerre (pur, 0 DOM/Three/aléa). N'importe qui peut s'engager dans l'ost d'un bourg ; il marche, mange et se bat avec lui.
// La bannière ne vaut que près des siens : à plus de OH.near cases, il n'est qu'un voyageur. La solde tombe chaque soir de campagne, la part de butin au retour.
// Partir sans rien dire, c'est déserter. On peut aussi se vendre à l'ennemi : lever la barre d'un bourg assiégé, la nuit.
// État : s.w.ost.hr = { t bourg, o ost, d jour, p dernier soir payé, a jours loin des siens, v bourg à qui l'on a promis une porte, w bourg trahi }.
import { getNpc } from './state.js';
import { townWage } from './economy.js';
import { living } from './zone_ledger.js';
import { esteem, gain } from './power_hero.js';
import { PH, ostAt, ostsOf, ostById, heroIn, versus, leave } from './ost.js';
import { centre } from './ost_march.js';
import { besieger, storm } from './siege.js'; import { holderOf } from './occupy.js'; import { release } from './war_day.js';

const P = {}, EVE = 1200;
export const OH = Object.freeze({ near: 40, pay: 8, slack: 2, desert: -15, traitor: -60, win: 6, gate: 60, save: 15 }); // solde du soir ; soirs loin des siens avant de passer pour déserteur ; confiance perdue ou gagnée ; prix d'une porte
export const heroWar = (s) => { const O = ostAt(s); return (O && O.hr) || null; };
export const heroOst = (s) => { const r = heroWar(s); return r && r.o !== undefined ? ostById(s, r.o) : null; };
const say = (s, k, x) => s.events.push({ t: 'ost', k, ...x, tick: s.tick }), dist = (s, o) => { const c = centre(s, o); getNpc(s, s.playerIdx, P); return Math.hypot(P.gridX - c[0], P.gridY - c[1]); };

// S'engager : l'ost o prend le héros. Rend faux s'il sert déjà ailleurs.
export function enlist(s, o) { const O = ostAt(s), h = s.playerIdx; if (!O || h < 0 || heroOst(s)) return false; O.hr = { ...(O.hr || {}), t: o.t, o: o.id, d: s.day, p: -1, a: 0, i: h }; s.ext[h].ost = o.id; return true; }
// Rendre les armes : avec l'accord du chef (l'ost rentre, ou n'est pas parti), ou en désertant.
export function quit(s, bad = 0) { const O = ostAt(s), r = heroWar(s), h = s.playerIdx; if (!r) return false; if (h >= 0 && s.ext[h]) delete s.ext[h].ost; const t = r.t; delete r.o; delete r.t; if (r.v === undefined) delete O.hr; if (bad && t !== undefined) { esteem(s, t, OH.desert); say(s, 'desert', { town: t }); } return true; }

// Une minute : la bannière suit la distance ; le soir, la solde.
function heir(s) { // un autre reprend la partie : l'engagement du mort s'éteint ; un soldat qui prend le flambeau reste sous sa bannière
  const O = ostAt(s), h = s.playerIdx; if (!O || h < 0) return; if (O.hr && O.hr.i !== h) { const d = s.ext[O.hr.i]; if (d && O.hr.o !== undefined) delete d.ost; delete O.hr; }
  const o = O.L.find((q) => q.m.includes(h)); if (o) { leave(s, o, h); release(s, h); delete s.ext[h].cart; delete s.ext[h].go; enlist(s, o); }
}
export function heroMinute(s) {
  heir(s); const r = heroWar(s), h = s.playerIdx; if (!r || h < 0 || !s.ext[h]) return; const e = s.ext[h], o = heroOst(s); if (r.o === undefined) { gateMinute(s, r); return; }
  if (!o || !living(s, h)) { delete e.ost; delete r.o; delete r.t; if (r.v === undefined) delete ostAt(s).hr; return; }
  const near = dist(s, o) <= OH.near; if (near && e.ost !== o.id) e.ost = o.id; else if (!near && e.ost !== undefined) { delete e.ost; say(s, 'far', { town: o.t }); }
  if (s.minute === EVE && r.p !== s.day && o.ph !== PH.muster) { r.p = s.day; if (!near) { r.a = (r.a | 0) + 1; if (r.a > OH.slack && o.ph !== PH.home) quit(s, 1); } else { r.a = 0; const n = gain(s, townWage(s, o.t, OH.pay)); if (n) say(s, 'pay', { n, town: o.t }); } }
  gateMinute(s, r);
}

// Un homme tombé sous les coups du héros ou des siens pèse sur le moral du camp d'en face (battle_near.heroBlow) ; après une victoire, on se souvient de lui.
export function heroWon(s, win, lose) { const o = heroOst(s); if (!o || !heroIn(s, o)) return 0; if (o === win) return esteem(s, o.t, OH.win); return o === lose ? esteem(s, o.t, 2) : 0; }
export function heroShare(s, o, n) { const r = heroWar(s); if (!r || r.o !== o.id) return 0; const near = dist(s, o) <= OH.near, k = near && n > 0 ? gain(s, townWage(s, o.t, Math.max(3, Math.min(30, Math.floor(n / (o.m.length + 1)))))) : 0; if (k) say(s, 'share', { n: k, town: o.t }); esteem(s, o.t, near ? 5 : 0); quit(s); return k; }

// La porte promise : lever la barre pendant le siège (événement ward lift), la nuit, et l'ost entre.
export function promise(s, o) { const O = ostAt(s); O.hr = O.hr || {}; O.hr.v = o.t; O.hr.w = o.to; O.hr.i = s.playerIdx; return true; }
function gateMinute(s, r) { if (r.v === undefined) return; const o = besieger(s, r.w); if (o && o.t === r.v) return; if (o || !ostsOf(s).some((q) => q.t === r.v && q.to === r.w && q.ph !== PH.home)) { delete r.v; delete r.w; if (r.o === undefined) delete ostAt(s).hr; } }
export function barLifted(s, id) { // une barre levée au bourg id : par le héros, en plein siège
  const r = heroWar(s), o = besieger(s, id), v = holderOf(s, id); if (!o || o.tr !== undefined) return false; const sworn = r && r.v === o.t && r.w === id;
  if (o.as) { o.tr = s.playerIdx; s.events.push({ t: 'ost', k: 'betrayed', town: o.t, to: id, idx: o.tr, x: o.z[0], y: o.z[1], tick: s.tick }); } else if (!storm(s, o, s.playerIdx)) return false; esteem(s, v, OH.traitor); if (v !== id && versus(s, o.t, id) < 0) esteem(s, id, OH.save);
  say(s, 'traitor', { town: o.t, to: v }); if (sworn) r.g = 1; if (barLifted.news) barLifted.news(s); return true;
}
export function gatePaid(s, win, id) { const r = heroWar(s); if (!r || r.v !== win.t || r.w !== id || !r.g) return 0; delete r.v; delete r.w; delete r.g; const n = gain(s, townWage(s, win.t, OH.gate)); esteem(s, win.t, 12); if (n) say(s, 'share', { n, town: win.t }); if (r.o === undefined) delete ostAt(s).hr; return n; }

barLifted.news = null; // ost_tick : la nouvelle part avant que l'écran ne vide les événements
// Qui l'ost peut-il prendre ? Un ost qui s'assemble, marche ou campe ; ceux d'une place assiégée ; jamais l'ennemi de celui qu'on sert.
export const canJoin = (s, o) => !!o && !o.rt && (o.q === 2 ? !!besieger(s, o.t) : o.ph === PH.muster || o.ph === PH.march || o.ph === PH.camp) && !heroOst(s) && !(heroWar(s) && versus(s, heroWar(s).v ?? -1, o.t) > 0);
// À la porte d'un bourg assiégé, le guet n'ouvre à personne ; la barre reste à qui ose, si nul ne veille (ward_gate.gateMenu.siege).
export function gateTalk(s, g, inside, awake) {
  const o = besieger(s, g.town); if (!o) return null; const no = [{ k: 'g_leave', label: 'S\'éloigner' }];
  if (!inside) return { text: '« On n\'ouvre à personne ! Recule, ou on tire ! »', menu: no }; if (awake) return { text: '« Personne ne sort. Ils sont juste derrière. »', menu: no };
  return { text: 'La barre est mise. Dehors, leurs feux. Personne ne garde la porte.', menu: [{ k: 'g_lift', label: 'Lever la barre : ils entreront' }, ...no] };
}
