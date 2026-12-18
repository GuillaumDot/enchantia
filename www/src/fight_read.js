// www/src/fight_read.js — Coups lisibles (pur) : chaque coup se découpe autour de l'instant où il porte (évènement « hit » du clip).
//  - anticipation [0, ev − 0,04] ralentie (k1) : on voit l'arme partir, plus longtemps si elle est lourde pour ce bras ;
//  - actif [ev − 0,04, ev + 0,06] accéléré (k2) : la frappe claque ;
//  - récupération : le reste, à la vitesse qui rend au coup sa durée d'origine (k3) ; un coup lourd (overhead, sweep_heavy, chop_down,
//    spin_slash, lunge_thrust, finisseur) garde 0,45-0,6 s d'armé et 0,5-0,7 s de récupération : l'arme continue sa course, le corps
//    la suit, et cette fin ne se coupe pas pour un autre coup du même (on voit le poids) ; la fatigue (u.tire) l'allonge encore.
// anim_flow lit W = [t1, k1, t2, k2, k3] (vitesse par morceaux) ; fight_fx place l'impact à warpT(ev) : sang et étincelles au contact.
// Hit-stop : les deux corps presque figés (vitesse 0,05) 0,04 s (léger), 0,07 s (moyen), 0,10 s (lourd), puis reprise.
// Garde : vers ce qui menace (haut si le dernier coup visait la tête ou tombait de haut, gauche ou droite selon le côté d'où il
// venait), tenue 3 s puis retour à la garde neutre ; changement de direction plus lent avec une arme lourde (0,18 à 0,36 s).
export const READ = Object.freeze({ k1: 0.75, rip: 1.2, k2: 1.6, pre: 0.04, post: 0.06, k3: [0.6, 2.5], hPre: [0.45, 0.6], hRec: [0.5, 0.7], heft: 0.3, tire: 0.6,
  miss: 0.25, stop: [0.04, 0.07, 0.1], rate: 0.05, hold: 3, tie: 0.5 });
export const HEAVY = /^(overhead|sweep_heavy|chop_down|spin_slash|lunge_thrust)(@|$)/;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const DOWN = /^(chop_down|overhead|attack_axe|staff_swing|finish_down)$/, BACK = /^(slash_back|slash_rise|hook_l|punch_l|jab|staff_sweep)$/;
const POINT = /^(stab|stab_twin|thrust|thrust_low|lunge_thrust|attack_spear|cross|punch_r|staff_butt|pommel_strike|uppercut|knee_strike|kick)$/;
// Comment arrive le coup n (« nom@f » compris) : 1 de haut en bas, 2 revers, 4 en pointe ou droit devant, 8 gaucher (variante miroir).
export function cutOf(n) { const b = String(n || '').split('@'), c = b[0]; return (DOWN.test(c) ? 1 : 0) | (BACK.test(c) ? 2 : 0) | (POINT.test(c) ? 4 : 0) | ((b[1] || '').includes('l') ? 8 : 0); }

// Vitesse par morceaux d'un coup de durée d, qui porte à ev. o : { heavy, heft 0-1 (lourd pour ce bras), tire 0-1, miss, rip }.
export function warpOf(d, ev, o = {}) {
  if (!(d > 0) || !(ev > READ.pre) || ev >= d) return null;
  const t1 = ev - READ.pre, t2 = Math.min(d, ev + READ.post), slow = 1 + READ.heft * clamp(o.heft || 0, 0, 1), tired = 1 + READ.tire * clamp(o.tire || 0, 0, 1);
  let k1 = o.rip ? READ.rip : READ.k1, k3; // riposte : l'arme part plus vite (fight_more.js)
  if (o.heavy) { k1 = t1 / clamp(t1 / 0.6, READ.hPre[0], READ.hPre[1]); k3 = (d - t2) / clamp((d - t2) / 0.8, READ.hRec[0], READ.hRec[1]); }
  else { const left = d - t1 / k1 - (t2 - t1) / READ.k2; k3 = left > 0.02 ? (d - t2) / left : READ.k3[1]; }
  k3 = clamp(k3, READ.k3[0], READ.k3[1]) / tired;
  if (o.miss && d - t2 > 0.01) k3 = (d - t2) / ((d - t2) / k3 + READ.miss); // manqué : l'arme passe dans le vide, il lui faut plus de temps pour revenir
  const W = [t1, k1 / slow, t2, READ.k2, k3]; if (o.heavy) W.h = 1; if (o.miss) W.m = 1; return W;
}
// Temps réel (s, à vitesse 1) pour atteindre l'instant t du clip ; vitesse du clip à l'instant t.
export function warpT(t, W) {
  if (!W) return t; const a = W[0] / W[1], b = (W[2] - W[0]) / W[3];
  return t <= W[0] ? t / W[1] : t <= W[2] ? a + (t - W[0]) / W[3] : a + b + (t - W[2]) / W[4];
}
export const warpK = (t, W) => (!W ? 1 : t < W[0] ? W[1] : t < W[2] ? W[3] : W[4]);
// Temps réel restant d'une récupération lourde qu'on ne coupe pas (0 si rien ne retient) : W, t instant du clip, d durée, rate vitesse.
export const lockLeft = (W, t, d, rate, out) => (W && W.h && t >= W[2] ? Math.max(0, (d - t) / (Math.max(0.05, rate) * W[4]) - out) : 0);

// Durée du hit-stop selon la force du coup (0 léger, 1 moyen, 2 lourd).
export const stopOf = (k) => READ.stop[clamp(k | 0, 0, 2)];

// Direction de garde. g : dernière menace { t, part (1 tête), cut (cutOf du coup | 16, 0 : menace annoncée sans coup), rel (angle de l'attaquant, > 0 à gauche) } ; now : temps (s).
export function guardDir(g, now) {
  if (!g || now - g.t > READ.hold) return '';
  if ((g.part | 0) === 1 || g.cut & 1) return 'hi';
  if (Math.abs(g.rel) > READ.tie) return g.rel > 0 ? 'l' : 'r';
  if (g.cut && !(g.cut & 4)) return !(g.cut & 2) !== !(g.cut & 8) ? 'r' : 'l'; // une taille : coup droit d'un droitier sur la gauche, revers sur la droite
  return '';
}
const KEY = { fists: 'box', dagger: 'dagger', blade: 'blade', heavy: 'heavy', pole: 'pole', staff: 'pole' }, GT = { box: 0.18, dagger: 0.18, blade: 0.18, shield: 0.24, pole: 0.28, heavy: 0.36 };
// Clip de garde dirigée d'une famille (fight_style.famOf), bouclier au bras ou non ; '' : pas de garde (tireur). Durée du changement : guardClip.T.
export function guardClip(fam, shield, dir) { const k = shield && fam !== 'pole' && fam !== 'staff' && fam !== 'ranged' ? 'shield' : KEY[fam]; return k && dir ? 'guard_' + k + '_' + dir : ''; }
guardClip.T = (fam, shield) => GT[shield && fam !== 'pole' && fam !== 'staff' ? 'shield' : KEY[fam]] || 0.2;
