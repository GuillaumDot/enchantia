// www/src/ui_dialog.js — Dialogue PNJ (Baldur's Gate / Gothic) : bandeau bas, nom + métier, texte tapé, 2-4 choix (1-4 / Échap).
// Le PNJ se tourne vers le joueur et parle ; s'éloigner ou un combat ferme le dialogue. Pas d'aléa : hash2D(entityId, jour, graine).
import { getNpc, setNpc, hash2D } from './state.js';
import { getHeraldRumors } from './life.js';
import { npcRole } from './npc_look.js';

const N = {}, P = {};
const ROLE_FR = { guard: 'Garde', scout: 'Éclaireur', scholar: 'Érudit', priest: 'Prêtre', smith: 'Forgeron', farmer: 'Paysan', hunter: 'Chasseur',
  merchant: 'Marchand', beggar: 'Mendiant', child: 'Enfant', wanderer: 'Vagabond', bandit: 'Brigand', raider_bow: 'Pillard', cultist: 'Cultiste', warlord: 'Chef de guerre' };
const NAMES = ['Aldric', 'Berthe', 'Gaspard', 'Isaure', 'Mathis', 'Ombeline', 'Roland', 'Sibylle', 'Thibaut', 'Yolande', 'Enguerrand', 'Mahaut',
  'Godefroy', 'Ermengarde', 'Bertrand', 'Clémence', 'Anselme', 'Guenièvre', 'Hugues', 'Aliénor'];
const ABOUT = { guard: 'Je garde la route. Les brigands n\'aiment pas ma lance.', smith: 'Je forge depuis vingt hivers. Le fer ne ment jamais.',
  farmer: 'Ma terre, mes bêtes, et la pluie qui ne vient jamais quand il faut.', hunter: 'Je piste le cerf et le loup. Surtout le loup.',
  merchant: 'J\'achète, je vends, je ne pose pas de questions.', beggar: 'Une pièce, l\'ami ? J\'avais une maison, avant la guerre.',
  priest: 'Je veille sur les morts du village. Ils sont nombreux, ces temps-ci.', scholar: 'J\'étudie les ruines du nord. On y trouve des choses… étranges.',
  scout: 'Je cartographie les bois pour le bailli.', child: 'Maman dit que je ne dois pas parler aux étrangers !' };
const WORK = { guard: 'Des brigands rôdent à l\'est. Rapporte-moi leurs armes et tu seras payé.', smith: 'Ramène-moi du minerai de fer, je te ferai un prix.',
  farmer: 'Les loups ont saigné deux brebis. Si tu en abats un, je te nourris.', hunter: 'Je rachète les peaux propres. Dépèce avec soin.',
  merchant: 'Les caravanes cherchent des escortes. Ça paie bien, ça meurt souvent.' };
const LINES = ['Halte, étranger. On ne traîne pas ici après la brune.', 'Garde ta lame au fourreau et on restera amis.', 'Les loups descendent quand la neige arrive.',
  'Il paraît qu\'une crypte s\'est ouverte au nord. Moi, j\'irai pas.', 'La milice a pendu deux braconniers hier.'];
const CSS = `.dlg{position:fixed;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translate(-50%,12px);opacity:0;width:min(560px,64vw);z-index:30;
background:linear-gradient(#2a2016f0,#120d09f4);border:2px solid #8a6a42;border-radius:10px;box-shadow:0 8px 28px #000d,inset 0 0 22px #0009;color:#f3e2c0;
font:15px Georgia,serif;padding:10px 14px 10px;transition:opacity .2s,transform .2s;pointer-events:auto}.dlg.on{opacity:1;transform:translate(-50%,0)}
.dlg h4{margin:0 0 4px;font-size:16px;color:#f0c060;letter-spacing:.5px}.dlg h4 small{color:#a8926e;font-weight:normal;margin-left:8px;font-size:13px}
.dlg p{margin:0 0 8px;min-height:2.6em;line-height:1.35}.dlg .ch{display:flex;flex-wrap:wrap;gap:6px}
.dlg button{flex:1 1 40%;min-height:38px;border-radius:6px;border:1px solid #6a5236;background:#1e160f;color:#e8d4b0;font:14px Georgia,serif;text-align:left;padding:4px 10px}
.dlg button:active,.dlg button:hover{border-color:#f0c060;background:#3a2c1c}.dlg button[disabled]{opacity:.4}.dlg button b{color:#c9873a;margin-right:6px}`;

const nameOf = (n) => NAMES[hash2D(n.entityId | 0, 91, 7) % NAMES.length];
const roleOf = (s, i, n) => npcRole(n, s.ext[i]);

function ui(app) {
  if (app.dlg) return app.dlg;
  const D = app.dlg = { el: null, idx: -1, full: '', shown: 0, asked: new Set() };
  if (typeof document === 'undefined') return D;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  D.el = document.createElement('div'); D.el.className = 'dlg'; D.el.hidden = true;
  D.el.innerHTML = '<h4></h4><p></p><div class="ch"></div>'; document.body.appendChild(D.el);
  D.el.addEventListener('pointerup', (e) => { e.stopPropagation(); if (D.shown < D.full.length) D.shown = D.full.length; });
  window.addEventListener('keydown', (e) => {
    if (D.idx < 0) return;
    if (e.code === 'Escape') closeDialog(app);
    const k = +e.key; if (k >= 1 && k <= 4) { const b = D.el.querySelectorAll('button')[k - 1]; if (b && !b.disabled) b.click(); }
  });
  return D;
}

function say(D, text) { D.full = text; D.shown = 0; if (D.el) D.el.querySelector('p').textContent = ''; }

function choices(app, D) {
  const s = app.state, n = getNpc(s, D.idx, N), role = roleOf(s, D.idx, n), out = [];
  const ask = (k, label, fn) => out.push({ k, label, fn: () => { D.asked.add(k); say(D, fn()); render(app, D); } });
  ask('news', 'Quelles nouvelles ?', () => { let r = null; try { r = getHeraldRumors(s, 1)[0]; } catch (e) { /* pas de rumeur */ } return r || LINES[hash2D(n.entityId, s.day, s.seed) % LINES.length]; });
  ask('who', 'Qui es-tu ?', () => `On m'appelle ${nameOf(n)}. ${ABOUT[role] || 'Je survis, comme tout le monde.'}`);
  if (WORK[role]) ask('work', 'Tu as du travail ?', () => WORK[role]);
  if (role === 'merchant' || role === 'farmer') ask('buy', 'Acheter du pain (3 cuivre)', () => {
    const p = getNpc(s, s.playerIdx, P); if (p.copper < 3) return 'Pas de cuivre, pas de pain.';
    setNpc(s, s.playerIdx, { copper: p.copper - 3 }); setNpc(s, D.idx, { copper: n.copper + 3 });
    const e = s.ext[s.playerIdx]; if (e) e.inv.bread = (e.inv.bread | 0) + 1; D.asked.delete('buy'); return 'Tiens, il est encore tiède.';
  });
  out.push({ k: 'bye', label: 'Au revoir.', fn: () => closeDialog(app) });
  return out;
}

function render(app, D) {
  if (!D.el) return;
  const box = D.el.querySelector('.ch'); box.textContent = '';
  choices(app, D).forEach((c, i) => {
    const b = document.createElement('button'); b.innerHTML = `<b>${i + 1}</b>`; b.append(c.label);
    b.disabled = D.asked.has(c.k); b.onclick = (e) => { e.stopPropagation(); c.fn(); }; box.appendChild(b);
  });
}

// Ouvre le dialogue avec le PNJ idx ; retourne la réplique d'accueil (affichée aussi sans DOM).
export function openDialog(app, idx, greet) {
  const D = ui(app), s = app.state, n = getNpc(s, idx, N), role = roleOf(s, idx, n);
  D.idx = idx; D.asked.clear(); app.talkIdx = idx;
  say(D, greet || LINES[hash2D(n.entityId, s.day, s.seed) % LINES.length]);
  if (D.el) { D.el.querySelector('h4').innerHTML = `${nameOf(n)}<small>${ROLE_FR[role] || ''}</small>`; D.el.hidden = false; render(app, D); requestAnimationFrame(() => D.el.classList.add('on')); }
  return D.full;
}

export function closeDialog(app) {
  const D = app.dlg; if (!D || D.idx < 0) return '';
  D.idx = -1; app.talkIdx = -1;
  if (D.el) { D.el.classList.remove('on'); setTimeout(() => { if (D.idx < 0) D.el.hidden = true; }, 220); }
  return '';
}

// Par frame : machine à écrire (~45 car/s) ; ferme si le joueur s'éloigne (> 2 cases), meurt ou entre en combat.
export function stepDialog(app, dt) {
  const D = app.dlg, s = app.state; if (!D || D.idx < 0 || !s) return false;
  const p = getNpc(s, s.playerIdx, P), n = getNpc(s, D.idx, N);
  if (s.combat || !(n.bitFlags & 1) || Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY)) > 2) { closeDialog(app); return false; }
  if (D.shown < D.full.length) { D.shown = Math.min(D.full.length, D.shown + dt * 45 + 0.5); if (D.el) D.el.querySelector('p').textContent = D.full.slice(0, D.shown | 0); }
  return true;
}
openDialog.nameOf = nameOf; openDialog.roleFr = (s, i) => ROLE_FR[roleOf(s, i, getNpc(s, i, N))] || '';
