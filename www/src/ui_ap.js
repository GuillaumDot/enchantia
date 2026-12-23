// www/src/ui_ap.js — Les points d'action du tour, en dix losanges au bas de l'écran, à gauche des touches : pleins = à dépenser, creux =
// dépensés, rouges qui battent = ce que le geste visé (case, ennemi) ou le bouton sous le doigt va prendre. Dessous, ce que ça vaut en clair :
// « 3 coups ou 10 pas » (trois secondes, puis la scène reprend la place), et tant qu'un geste est visé « Il restera 4 PA (1 coup) ». Le même losange porte le coût de chaque bouton (ui_thumb.css) : on compte d'un œil.
// Points gardés du tour d'avant : losanges bleutés au bout de la rangée. Rien pendant le tour des autres. Chiffres : ap_plan.js, ui_tactics.js.
import { worth } from './ap_plan.js';

const FULL = 10, MAX = 13;
const el = (tag, cls, parent) => { const e = document.createElement(tag); e.className = cls; if (parent) parent.appendChild(e); return e; };

export function initAp(hud) {
  const box = el('div', 'apb', hud.root), row = el('div', 'ap-row', box), B = (hud.apx = { box, num: el('b', 'ap-n', row), gems: [], key: '', last: -1, hot: null });
  for (let i = 0; i < MAX; i++) { const g = el('i', 'ap-g', row); g.style.setProperty('--i', i); B.gems.push(g); }
  B.say = el('small', 'ap-t', box); box.setAttribute('role', 'status');
  const cl = hud.cluster, off = () => { B.hot = null; }; // le doigt sur un bouton : ses points battent avant même qu'on relâche
  if (cl) { cl.addEventListener('pointerdown', (e) => { const b = e.target.closest && e.target.closest('.th-b'), a = b && b.act; B.hot = a && a.ap ? a : null; }); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) cl.addEventListener(k, off); }
  return B;
}

// Ce que la rangée montre : { use: points qui vont partir, say: la ligne du dessous } (pur).
// plan (ui_tactics) : { strike, kept, goal, aimed } ; main = le gros bouton ; hot = le bouton sous le doigt.
export function apView(ap, plan, main, hot) {
  const strike = (plan && plan.strike) || 0, goal = plan && plan.goal, a = hot && hot.ap <= ap ? hot : null;
  if (a) return { use: a.ap, say: `${a.label}\u00a0: ${worth.after(ap - a.ap, strike).replace(/^\S/, (c) => c.toLowerCase())}` };
  if (goal) return { use: goal.ap, say: goal.done ? worth.after(goal.left, strike) : `Trop loin pour ce tour\u00a0: il manque ${goal.all - goal.ap}\u202fPA` };
  if (plan && plan.aimed && !plan.far && main && main.grp === 'strike' && main.ap <= ap) return { use: main.ap, say: worth.after(ap - main.ap, strike) };
  if (main && main.key === 'wait' && ap > 0) return { use: 0, say: plan && plan.kept ? `${plan.kept}\u202fPA gardé${plan.kept > 1 ? 's' : ''} pour le prochain tour` : worth(ap, strike) };
  if (plan && plan.far && main && main.grp === 'strike') return { use: 0, say: `Trop loin pour frapper ce tour\u00a0: ${main.ap}\u202fPA de marche` };
  return { use: 0, say: worth(ap, strike) + (ap > FULL ? `, dont ${ap - FULL}\u202fPA gardé${ap - FULL > 1 ? 's' : ''}` : '') };
}

// Par image en combat ; rien n'est réécrit si rien n'a changé.
export function drawAp(hud, ap, mine, plan, main) {
  const B = hud.apx || initAp(hud); if (B.was && B.was[0] === ap && B.was[1] === mine && B.was[2] === plan && B.was[3] === main && B.was[4] === B.hot) return B.view; // ui_tactics refait plan 4 fois par seconde : entre-temps, rien à relire
  B.was = [ap, mine, plan, main, B.hot]; const V = B.view = apView(ap, plan, main, B.hot), key = mine ? [ap, V.use, V.say].join() : 'off'; if (key === B.key) return V;
  const fresh = B.key === 'off' || B.key === ''; B.key = key; B.box.classList.toggle('on', !!mine); if (!mine) { B.last = -1; return V; }
  B.box.classList.toggle('fill', fresh); B.num.textContent = ap + '\u202fPA'; B.say.textContent = V.say; B.say.className = 'ap-t' + (V.use ? '' : ' idle' + (B.flip = B.flip ? 0 : 1)); const n = Math.max(FULL, ap, B.last);
  B.gems.forEach((g, i) => { const on = i < ap, gone = !fresh && !on && i < B.last; g.className = 'ap-g' + (i >= n ? ' no' : on ? ' on' : gone ? ' gone' : '') + (on && i >= ap - V.use ? ' use' : '') + (i >= FULL ? ' keep' : ''); });
  B.last = ap; return V;
}
drawAp.end = (hud) => { const B = hud.apx; if (B && B.key) { B.key = ''; B.was = null; B.last = -1; B.hot = null; } }; // combat fini : le prochain remplira la rangée à neuf
