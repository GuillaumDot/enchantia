// Page « Royaume » de la fenêtre Monde : ce que tout sujet sait ou entend du royaume.
// Le roi et sa force, le trésor, la dîme, la solde des unités, la colère des bourgs et ses causes, la chronique de la cour.
// Les Écorcheurs n'y paraissent que si le héros a repéré leurs agents, ou si la rumeur court déjà dans les rues.
import { realmBrief } from './realm.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; parent.appendChild(e); return e; };
const c = (n) => `${n} cuivre${n > 1 ? 's' : ''}`;
const RUMOR = 60; // au-delà, les mendiants de la capitale parlent d'hommes des bois qui paient bien

export function renderRealm(el, s) {
  el.replaceChildren();
  const b = realmBrief(s), R = s.w && s.w.rk;
  if (!b) { h('p', 'note', el, 'Aucune nouvelle de la cour.'); return el; }
  const top = h('div', 'guide', el);
  h('h4', '', top, b.king >= 0 ? 'La couronne' : 'Le trône est vide');
  h('p', '', top, b.line);
  const tx = b.taxFr[0].toUpperCase() + b.taxFr.slice(1);
  h('p', '', top, `Trésor : ${c(b.treasury)}. ${b.tithe || b.pay ? `${tx} : ${c(b.tithe)} levés hier, ${c(b.pay)} versés en solde.` : tx + '.'}`);
  if (R && R.dt > 0) h('p', '', top, `La couronne te doit ${c(Math.ceil(R.dt))}.`);
  const army = h('div', 'guide', el); h('h4', '', army, 'L\'armée du roi');
  for (const u of b.units) h('span', u.unpaid ? 'chip on' : 'chip', army, `${u.name} : ${u.n} homme${u.n > 1 ? 's' : ''}${u.unpaid ? `, impayée depuis ${u.unpaid} j (${c(u.owed)})` : ''}${u.post ? ', en campagne' : ''}`);
  if (!b.units.length) h('p', '', army, 'Plus un soldat ne sert la couronne.');
  const tw = h('div', 'guide', el); h('h4', '', tw, 'Les bourgs');
  const hot = b.towns.filter((t) => t.anger >= 10 || t.plot).sort((x, y) => y.anger - x.anger);
  for (const t of hot) {
    const p = h('p', '', tw, `${t.name} : ${mood(t.anger)}${t.why.length ? ' (' + t.why.join(', ') + ')' : ''}.`);
    if (t.plot) h('span', t.strike ? 'chip on' : 'chip', p, t.strike ? 'grève de la dîme' : t.plot);
  }
  h('p', 'note', tw, hot.length ? 'Les autres bourgs vivent en paix.' : 'Tous les bourgs vivent en paix.');
  const kn = (R && R.kn) || [];
  if (kn.length || b.plot >= RUMOR) {
    const pl = h('div', 'guide', el); h('h4', '', pl, 'Les Écorcheurs');
    h('p', '', pl, kn.length ? `Tu connais ${kn.length} de leurs agents en ville : un soldat du roi paierait pour leurs noms.` : 'Les mendiants de la capitale parlent d\'hommes des bois qui paient bien pour savoir qui garde le trésor.');
  }
  const ch = h('div', 'guide', el); h('h4', '', ch, 'Chronique de la cour');
  for (const l of b.log.slice(0, 8)) h('p', '', ch, `Jour ${l.day} : ${l.text}${l.at ? ' (' + l.at + ')' : ''}.`);
  if (!b.log.length) h('p', 'note', ch, 'Rien de notable depuis le couronnement.');
  return el;
}
const mood = (a) => a >= 48 ? 'la colère gronde' : a >= 30 ? 'on murmure' : 'quelques plaintes';
