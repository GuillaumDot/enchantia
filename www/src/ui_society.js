// www/src/ui_society.js — La vie sociale rendue lisible sur mobile (côté interface) : un bandeau d'une ligne quand un acte a été vu, quand
// un témoin court prévenir la garde, quand la rumeur arrive ailleurs ; l'interpellation (le garde hèle le héros, 4 ou 5 choix au pouce) ;
// la geôle (purger, attendre, creuser, briser le mur) ; et la page « Renommée » : Estime et Crainte lieu par lieu, dossiers de justice,
// nouvelles encore en chemin (on peut les devancer), terreur de l'île. Aucune règle ici : tout vient de repute / justice / ashes.
import { getNpc } from './state.js';
import { openDialog } from './ui_dialog.js';
import { lifeToast } from './life_fx.js';
import { fadeTransition } from './gfx_camera.js';
import { hapticTap } from './native_bridge.js';
import { soc, PLACES, reputeOf, standing, STAND_FR, deedLine, placeName, placeAt, DEEDS } from './repute.js';
import { jailMenu, jailChoose, wantedLevel } from './justice.js';
import { exileDue } from './law_settle.js';
import { terror, ashLine, ASH_FR, ashStage } from './ashes.js';
import { LAW_LINE, lawEnter, renderLaws } from './ui_laws.js';
import { AMITY_TOAST } from './amity_lines.js'; import { POWER_TOAST } from './power_say.js';
import { MERC_TOAST } from './merc_lines.js'; import { OST_TOAST } from './ost_lines.js';
import { stake } from './stake.js';

const N = {}, LVL = ['', 'tapage', 'vol', 'crime de sang'], KEYS = Object.keys(DEEDS), FACTIONS = [['g', 'La garde'], ['m', 'Les marchands'], ['o', 'Les hors-la-loi']];
const MOVED = { jailed: 1, released: 1, jailbreak: 1, expelled: 1, worked: 1 }; // le héros a été déplacé : fondu au noir, décor recalé
const mineKid = (s, i) => ((s.ext[s.playerIdx] || {}).children || []).includes(i);
const LINE = {
  deed: (s, e) => deedLine(e.kind, e.n, e.lvl),
  crime_known: (s, e) => (e.anon ? `${placeName(e.town)} sait ce qui s'est passé. Nul n'a vu ton visage… pour l'instant.` : `${placeName(e.town)} sait ce que tu as fait. ${e.lvl >= 3 ? 'Ta tête est mise à prix.' : e.lvl === 2 ? 'La garde te cherche.' : 'La garde t\'a à l\'œil.'}`),
  hushed: (s, e) => (e.n > 1 ? 'Les témoins se taisent… pour l\'instant.' : 'Le témoin se tait… pour l\'instant.'),
  denounced: (s, e) => (e.late ? `Un témoin a fini par parler : ${placeName(e.town)} sait ce que tu as fait.` : ''),
  unmasked: (s, e) => `On t'a reconnu : ${placeName(e.town)} sait que c'était toi.`,
  silenced: () => 'Plus personne pour raconter ce qui s\'est passé. Restent les traces.',
  evidence: (s, e) => (e.sus ? `${placeName(e.town)} : on a découvert ton œuvre. On t'y a vu traîner, on te soupçonne.` : `${placeName(e.town)} : on a découvert quelque chose. Nul ne sait qui.`),
  rumor: (s, e) => `Les voyageurs ont parlé : ${placeName(e.town)}${e.n > 1 ? ' et d\'autres lieux savent' : ' sait'} ce que tu as fait.`,
  fled: () => 'Tu détales. La garde est à tes trousses !',
  manhunt: (s, e) => `Des gardes ${placeName.of(e.town)} ont retrouvé ta piste.`,
  birth: (s, e) => (mineKid(s, e.idx) ? 'Un enfant est né sous ton toit.' : ''),
  grown: (s, e) => (mineKid(s, e.idx) ? `Ton enfant grandit : le voilà ${['nourrisson', 'enfant', 'adolescent', 'adulte, prêt à reprendre ton nom'][e.stage]}.` : ''),
  home: (s, e) => (e.meal ? 'Chez toi. Une odeur de soupe t\'accueille.' : ''), // le feu, il le voit
  separation: (s, e) => (e.kind === 'heart' ? 'La maison est vide. Sur la table, une alliance.' : ''),
  exodus: (s, e) => { // trois émetteurs : ashes.js { town (quitté), n, fam, ghost } ; livelihood.js et zone_move.js, tête par tête { idx, from (quitté), town (qui l'accueille) }
    const n = e.n || 1, from = e.from ?? e.town; return `${n > 1 ? n + ' âmes ont' : 'Une âme a'} quitté ${placeName(from)}${e.ghost ? '\u00a0: il n\'y reste plus personne.' : e.from !== undefined && e.from !== e.town ? `, baluchon sur l'épaule, pour s'établir ${placeName.at(e.town)}.` : ', baluchon sur l\'épaule.'}`; },
  ash: (s, e) => `${ASH_FR[e.stage]}.`,
  tithe: (s, e) => `Les hameaux te versent la dîme des cendres : ${e.n} c.`
};

function jailSheet(app) {
  const s = app.state, j = soc(s).jail, p = getNpc(s, s.playerIdx, N), left = Math.max(1, j.until - s.day);
  openDialog.sheet(app, { title: `Geôle ${placeName.of(j.tn)}`, sub: `encore ${left} jour${left > 1 ? 's' : ''}`, text: 'Quatre murs, une paillasse, une écuelle par jour. Que fais-tu ?', x: p.gridX, y: p.gridY,
    bye: 'Rester là', menu: jailMenu(s), onPick: (k) => jailChoose(s, k).text });
}

// Une famille part tête par tête : une seule phrase, et seulement pour qui se trouve au bourg quitté ou au bourg qui l'accueille.
function leaving(s, ev) {
  if (!ev.some((e) => e.t === 'exodus' && e.from !== undefined)) return ev; const out = [], by = {}, p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, N) : null, here = p ? placeAt(p.gridX, p.gridY) : -1;
  for (const e of ev) { if (e.t !== 'exodus' || e.from === undefined) { out.push(e); continue; } const k = e.from + ':' + e.town; if (by[k]) by[k].n++; else if (here >= 0 && (here === e.from || here === e.town)) out.push(by[k] = { ...e, n: 1 }); }
  return out;
}
feedSocietyFx.leaving = leaving; feedSocietyFx.line = (s, e) => (LINE[e.t] ? LINE[e.t](s, e) : '');

// Événements du cœur (main.onEvents, à chaque image) : bandeaux un par un, interpellation, geôle. Retourne le nombre de bandeaux en attente.
export function feedSocietyFx(app, ev) {
  const s = app.state, U = app.socUi || (app.socUi = { q: [], t: 0, next: 0 }), now = typeof performance !== 'undefined' ? performance.now() : 0;
  for (const e of leaving(s, ev.filter((e) => e.t !== 'exodus' || stake(s, e)))) {
    const f = LINE[e.t] || LAW_LINE[e.t] || AMITY_TOAST[e.t] || POWER_TOAST[e.t] || MERC_TOAST[e.t] || OST_TOAST[e.t], line = f && stake(s, e) ? f(s, e) : ''; // pactes, décrets, arrestations : seulement si le bourg ou les gens comptent pour lui (stake.js)
    if (line && U.q[U.q.length - 1] !== line) U.q.push(line);
    if (e.t === 'halt' || (e.t === 'intrude' && e.k === 'gullible' && e.tg === s.playerIdx)) { hapticTap('heavy'); openDialog.hail(app, e.idx, e.t === 'halt' ? 14 : 6); U.next = now + 1500; } // interpellé, ou trouvé chez quelqu'un (intrude.js)
    else if (MOVED[e.t] && app.ctx) fadeTransition(() => { app.ctx.needsResync = true; }, '#000', 600);
  }
  const lw = s.playerIdx >= 0 ? lawEnter(s, U) : ''; if (lw) U.q.push(lw); // la loi du bourg où l'on entre
  if (U.q.length && now >= U.t && lifeToast(app, U.q[0])) { U.q.shift(); U.t = now + 3400; } // l'aube apporte parfois plusieurs nouvelles : une à la fois
  if (app.creating) U.next = now + 9000; // il ouvre les yeux : la cellule d'abord, la question ensuite
  else if (app.dlg && app.dlg.src) U.next = now + (soc(s).jail ? 20000 : 1500); // « Rester là » : on le laisse tranquille vingt secondes (dormir sur la paillasse, faire les cent pas)
  else if (!s.combat && now > U.next && s.playerIdx >= 0) { // tant que rien n'est décidé, la question revient
    if (s.arrest) { U.next = now + 1500; openDialog.hail(app, s.arrest.by); } else if (s.intr) { U.next = now + 1500; openDialog.hail(app, s.intr.by, 6); } else if (soc(s).jail && !(soc(s).jail.out && !soc(s).jail.post)) { U.next = now + 5000; jailSheet(app); }
  }
  return U.q.length;
}

const CSS = `.so-row{display:grid;grid-template-columns:minmax(90px,1.1fr) 78px 1fr 1fr;gap:8px;align-items:center;padding:5px 0;border-top:1px solid rgba(201,164,92,.12);font-size:13px}
.so-row:first-of-type{border-top:0}.so-row b{font-weight:normal;color:#f3e2c0}.so-row i{font-style:normal;font-size:11px;color:#a8926e}.so-row i.good{color:#9fc27a}.so-row i.bad{color:#d0705a}.so-row i.fear{color:#c58ad8}
.so-bar{position:relative;height:9px;border-radius:5px;background:#120d09;border:1px solid #4a3f30;overflow:hidden}.so-bar s{position:absolute;top:0;bottom:0;display:block;text-decoration:none}
.so-bar.e::after{content:'';position:absolute;left:50%;top:0;bottom:0;width:1px;background:#6a5a40}.so-bar.e s{background:#8fb56a}.so-bar.e s.neg{background:#c0573f}.so-bar.c s{left:0;background:#a05fc0}
.so-head{display:grid;grid-template-columns:minmax(90px,1.1fr) 78px 1fr 1fr;gap:8px;font-size:11px;color:#a8926e;text-transform:uppercase;letter-spacing:.08em}.so-warn{color:#e0a060}.so-ash{color:#d8a0a0;font-style:italic}
.so-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.so-btns button{min-height:40px;padding:4px 12px;border-radius:6px;border:1px solid #6a5236;background:#1e160f;color:#e8d4b0;font:13px Georgia,serif}.so-btns button[disabled]{opacity:.4}
.so-staff{display:flex;justify-content:space-between;gap:8px;padding:3px 0;font-size:13px}.so-staff i{font-style:normal;color:#a8926e}`;
const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
export function socialCss() { if (typeof document === 'undefined' || document.getElementById('so-css')) return; const st = h('style', '', document.head, CSS); st.id = 'so-css'; }

function row(box, name, key, s) {
  const r = reputeOf(s, key), st = typeof key === 'number' ? standing(s, key) : '', line = h('div', 'so-row', box);
  h('b', '', line, name);
  h('i', st === 'feared' ? 'fear' : st === 'hated' || st === 'disliked' ? 'bad' : st ? 'good' : '', line, typeof key === 'number' ? STAND_FR[st] : r.e >= 25 ? 'Amis' : r.e <= -20 ? 'Hostiles' : 'Neutres');
  const be = h('div', 'so-bar e', line), se = h('s', r.e < 0 ? 'neg' : '', be); se.style.left = (r.e < 0 ? 50 + r.e / 2 : 50) + '%'; se.style.width = Math.abs(r.e) / 2 + '%';
  h('s', '', h('div', 'so-bar c', line)).style.width = r.c + '%';
  return line;
}

// Page « Renommée » (fenêtre Personnage) : ce que chaque lieu et chaque faction pense du héros, et ce qui l'attend.
export function renderRepute(el, app) {
  const s = app.state, S = soc(s), p = getNpc(s, s.playerIdx, N), T = terror(s), w = wantedLevel(s);
  el.replaceChildren(); socialCss();
  const top = h('div', 'domain', el);
  h('h4', '', top, 'Ce qu\'on dit de toi');
  h('p', 'muted', top, 'Ici, nul ne juge ce qu\'il n\'a pas vu. Un témoin vivant parle ; les nouvelles voyagent au pas des charrettes.');
  if (T >= 10 || S.king) h('p', 'so-ash', top, `Terreur de l'île : ${T}/100${ashStage(s) ? ' — ' + ASH_FR[ashStage(s)] : ''}. ${ashLine(s)}`);
  if (S.cr.length) h('p', 'so-warn', top, `${S.cr.length > 1 ? S.cr.length + ' témoins courent' : 'Un témoin court'} prévenir la garde. Il est encore temps de fuir… ou de le faire taire.`);
  for (const k in S.law) { const L = S.law[k]; if (L[0] || L[4]) h('p', 'so-warn', top, `${placeName(+k)} : ${L[0] ? LVL[L[0]] : 'soupçon'}${L[1] ? ` — ${L[1]} c à payer` : ''}${L[4] && L[0] <= 1 ? ' (la garde voudra te fouiller)' : ''}`); else if (L[3] >= s.day) h('p', 'so-warn', top, `${placeName(+k)} : ${L[3] - s.day > 1 ? `banni encore ${L[3] - s.day} jours (y revenir : ${exileDue(L[3] - s.day).fine} c, ou la geôle)` : 'banni jusqu\'à demain'}.`); }
  if (w >= 3 && p.bountyOrDebt > 0) h('p', 'so-warn', top, `Ta tête vaut ${p.bountyOrDebt} c. Les gardes te cherchent sur les routes.`);
  const by = {}; for (const r of S.ru) { const o = by[r[4]] || (by[r[4]] = { bad: 0, d: {} }), d = Math.max(1, r[3] - s.day); (o.d[d] = o.d[d] || []).push(placeName(r[0])); if (KEYS[r[5]] && DEEDS[KEYS[r[5]]][2]) o.bad = 1; }
  for (const k in by) h('p', 'muted', top, `${placeName(+k)}, ${by[k].bad ? 'un méfait' : 'un bienfait'} : la nouvelle fait route. ` + Object.keys(by[k].d).map((d) => `${+d === 1 ? 'Demain' : 'Dans ' + d + ' jours'} : ${by[k].d[d].join(', ')}`).join(' · ') + '. Tu peux encore la devancer.'); // une ligne par origine, pas une par destination
  renderLaws(el, s, app.socUi);
  const known = PLACES.filter((t) => S.rep[t.id] || S.seen[t.id] !== undefined), box = h('div', 'domain', el);
  h('h4', '', box, 'Lieux');
  if (!known.length) h('p', 'muted', box, 'Personne ne te connaît encore.');
  else { const hd = h('div', 'so-head', box); for (const t of ['', '', 'Estime', 'Crainte']) h('span', '', hd, t); for (const t of known) row(box, t.name, t.id, s); }
  const fb = h('div', 'domain', el); h('h4', '', fb, 'Factions');
  for (const [k, name] of FACTIONS) row(fb, name, k, s);
  return el;
}
