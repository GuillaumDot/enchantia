// www/src/ui_guests.js — L'onglet « Invités » du Grimoire (fenêtre Compagnons) : ouvrir son île, donner son code, voir qui est là, renvoyer
// quelqu'un, refermer ; chez un ami, avec qui l'on est et la sortie. Rien d'autre à l'écran : on se croise comme on croise un habitant.
import { netPlay } from './online_play.js';
import { ROOM } from './online_room.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };

export function renderGuests(el, app) {
  el.replaceChildren(); const s = app.state, I = app.isle; netPlay.onChange = (a) => { if (el.isConnected) renderGuests(el, a); };
  const act = (txt, fn, box) => { const b = h('button', '', box || h('div', 'set-actions', el), txt); b.onclick = fn; return b; };
  if (s.net) {
    h('h3', '', el, 'Chez un ami'); h('p', 'note', el, 'Tu es un habitant de plus : la faim, le froid, les lois et les coups comptent pour toi comme pour les autres. Ta propre partie t\'attend chez toi, telle que tu l\'as laissée.');
    for (const nm of [I && I.room.chief && I.room.chief.n, ...s.ext.filter((e, i) => e && e.peer && e.aw === undefined && i !== s.playerIdx).map((e) => e.name)]) if (nm) h('p', '', el, nm);
    act('Quitter l\'île', () => netPlay.leave(app)); return el;
  }
  if (!I) {
    h('h3', '', el, 'Ton île'); h('p', 'note', el, `Ouvre-la à ${ROOM.GUESTS} amis. Ils y débarquent en vagabonds, sans rien, et vivent sous les mêmes lois que tes habitants. Ce qu'ils y font reste dans ta partie ; elle ne s'arrête plus quand tu ouvres une fenêtre.`);
    act('Ouvrir mon île', () => { if (!netPlay.open(app)) netPlay.onChange(app); }).id = 'isle-open'; return el;
  }
  h('h3', '', el, 'Ton île est ouverte'); const c = h('p', 'isle-code', el, I.code.toUpperCase()); c.id = 'isle-code'; Object.assign(c.style, { fontSize: '34px', letterSpacing: '.22em', margin: '4px 0', userSelect: 'text', webkitUserSelect: 'text' });
  h('p', 'note', el, I.why || 'Ton ami choisit « Chez un ami » à la création de son personnage et tape ce code.');
  for (const G of I.H.ids.values()) { const r = h('div', 'set-actions', el); h('span', '', r, (s.ext[G.i] && s.ext[G.i].name) || 'Invité'); act('Renvoyer', () => netPlay.send(app, G.id), r); }
  if (!I.H.ids.size) h('p', 'note', el, 'Personne pour l\'instant.'); act('Refermer mon île', () => netPlay.shut(app)); return el;
}
