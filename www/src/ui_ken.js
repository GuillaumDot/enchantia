// www/src/ui_ken.js — La fiche du regard : pendant un dialogue, dans le coin haut-gauche, ce que ton perso sait de celui à qui il parle
// (kin_know : rien, son nom, sa vie, son âme ; nemesis : ce qui s'est passé entre vous), son humeur du moment (npc_humor) et ce qu'il voit
// de lui (âge, blessures et habits :
// wound_seen ; ce qu'il porte ; la carrure lue : judge.readOf ; l'étoffe, la provenance de l'arme, ce qu'il dégage, sa peur ou sa fierté :
// presence, mettle) et son regard sur toi (impress). Sur un fondu, sans cadre ; un toucher la replie sur la tête.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { plateOf } from './ui_plate.js';
import { portraitOf } from './gfx_portrait.js';
import { seenText } from './wound_seen.js';
import { readOf } from './judge.js';
import { recOf } from './nemesis.js';
import { memoOf } from './nemesis_lines.js';
import { opinionOf } from './npc_bonds.js';
import { renderBonds } from './ui_bonds.js';
import { itemName } from './interact_env.js';
import { KNOW_FR } from './kin_know.js';
import { humorOf } from './npc_humor.js';
import { deriveNpcLook } from './npc_look.js';
import { signsText } from './signs.js';
import { bookLines } from './stakeout.js';
import { presenceOf } from './presence.js'; import { mettleOf, mettleLine } from './mettle.js'; import { impressOf } from './impress.js'; import { presenceLines, regardText } from './impress_say.js';

const FL = MATH_CAPS.FLAGS, N = {}, E0 = {};
const h = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; };

// Ce que le héros voit de i, en phrases courtes (sans rien savoir de lui).
export function seenOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || E0, pl = plateOf(s, i), fem = pl && pl.fem, il = fem ? 'Elle' : 'Il', out = [], age = n.ageLife & 7;
  out.push(age <= 2 ? (fem ? 'Une enfant' : 'Un enfant') : age >= 4 ? (fem ? 'Une vieille femme' : 'Un vieil homme') : (fem ? 'Une femme' : 'Un homme') + (age === 3 ? ' dans la force de l\'âge' : ''));
  const w = (e.gear || E0).weapon; out.push(w && w !== 'fists' ? `Arme : ${itemName(w).toLowerCase()}` : `${il} n'a pas d'arme en main`);
  const t = seenText(s, i, 3); if (t) out.push(t);
  out.push(...signsText(deriveNpcLook(n, e, s.day, s))); // l'habit dit le rang, la bannière, le métier, la bourse (signs.js)
  const P = presenceOf(s, i); if (P) { out.push(...presenceLines(P)); const ml = mettleLine(mettleOf(s, i, P.role), fem); if (ml) out.push(ml); } // étoffe, arme, ce qu'il dégage ; peur, fierté, courage
  if (n.bitFlags & FL.ASLEEP) out.push(`${il} dort`);
  else if (n.bitFlags & FL.HOSTILE) out.push(`${il} te toise, la main prête`);
  else if (s.playerIdx >= 0 && age >= 3) { const r = readOf(s, s.playerIdx, i); out.push(`${il} a l'air ${fem && r.word === 'dangereux' ? 'dangereuse' : r.word}`); } // carrure, arme, allure : ce qu'un regard en dit
  return out;
}

// Ce que le héros sait de i : [lignes], vide s'il ne sait rien.
export function knownOf(s, i) {
  const pl = plateOf(s, i); if (!pl || !pl.lv) return [];
  const n = getNpc(s, i, N), r = recOf(s, i), out = renderBonds.facts(s, i, n, pl.fem, true).map((f) => f.split(' : ')[0]), op = opinionOf(s, i), il = pl.fem ? 'Elle' : 'Il';
  if (pl.lv >= 2) out.push(op >= 30 ? `${il} t'apprécie` : op <= -60 ? `${il} te hait` : op <= -30 ? `${il} se méfie de toi` : `${il} n'a rien contre toi`);
  if (r) out.push(memoOf(r));
  for (const f of knownOf.more) { const t = f(s, i, pl); if (t) out.push(t); } // ce que d'autres modules savent dire de lui (fealty_fx : sa fidélité)
  return out;
}
knownOf.more = [];

// Montre (idx ≥ 0) ou cache (idx < 0) la fiche. Appelée par ui_dialog à chaque réplique : ce qu'on apprend s'y ajoute aussitôt.
export function kenCard(app, idx) {
  if (typeof document === 'undefined' || !app) return null;
  let el = app.ken;
  if (!el) { el = app.ken = h('aside', 'ken', document.body); el.addEventListener('pointerup', (e) => { e.stopPropagation(); app.kenFold = !app.kenFold; el.classList.toggle('fold', app.kenFold); }); }
  const s = app.state, pl = idx >= 0 && s ? plateOf(s, idx) : null;
  if (!pl) { el.classList.remove('on'); return el; }
  el.textContent = ''; el.classList.toggle('fold', !!app.kenFold);
  const head = h('header', '', el), face = h('i', 'kf', head), u = portraitOf(app, idx); if (u) face.style.backgroundImage = `url(${u})`;
  const id = h('div', '', head); h('b', '', id, pl.known ? pl.name + (pl.title ? ' ' + pl.title : '') : (pl.fem ? 'Inconnue' : 'Inconnu'));
  h('small', '', id, pl.known ? 'Tu sais : ' + KNOW_FR[pl.lv].toLowerCase() : pl.fem ? 'Tu ne sais rien d\'elle' : 'Tu ne sais rien de lui');
  const m = humorOf(s, idx), hm = h('p', 'km ' + (m.tone > 0 ? 'up' : m.tone < 0 ? 'down' : ''), el); // l'humeur du moment, lue dans son état (npc_humor.js)
  hm.textContent = m.word[0].toUpperCase() + m.word.slice(1) + (m.hint ? ', ' + m.hint : '') + (m.also ? ' · ' + m.also : '');
  const body = h('div', 'kb', el);
  if (s.playerIdx >= 0 && !(getNpc(s, idx, N).bitFlags & FL.ASLEEP)) { h('h5', '', body, 'Son regard sur toi'); h('p', '', body, regardText(impressOf(s, idx, s.playerIdx), pl.fem) + '.'); } // impress.js : d'abord, ce qu'il pense de toi
  h('h5', '', body, 'Tu vois'); h('p', '', body, seenOf(s, idx).join('. ') + '.');
  const hb = bookLines(s, idx); if (hb.length) { h('h5', '', body, 'Ses habitudes'); h('p', '', body, hb.join(' · ')); } // ce que le carnet en a appris en l'épiant (stakeout.js)
  const k = knownOf(s, idx); h('h5', '', body, 'Tu sais'); h('p', '', body, k.length ? k.join(' · ') : 'Rien encore. Demande-lui qui ' + (pl.fem ? 'elle' : 'il') + ' est, ou gagne sa confiance.');
  el.classList.add('on');
  return el;
}
