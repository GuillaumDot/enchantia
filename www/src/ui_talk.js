// www/src/ui_talk.js — « Parler » au combat, pour le héros (même règle que les PNJ, combat_talk.js) : raisonner un plus faible, le narguer,
// l'intimider (une bête aussi), lui jouer un tour du Cercle si on le connaît, ou céder. Bouton de l'arc (ui_tactics) et petit choix en
// bulles (ui_anatomy.openLob), chaque option avec sa chance. Le geste passe par la file du rythme de combat (app.cflow.todo).
import { previewAction } from './combat.js';
import { inVoice } from './restraint.js';
import { trickOf, TALK } from './combat_talk.js';
import { openLob } from './ui_anatomy.js';

const svg = (d) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'%3E${d}%3C/svg%3E")`;
export const TALK_ICO = svg("%3Cpath d='M7 10h34v21H22l-9 8v-8H7z' fill='%23efe6d6' stroke='%232a2018' stroke-width='2.5' stroke-linejoin='round'/%3E%3Cpath d='M14 18h20M14 24h13' stroke='%238a5a30' stroke-width='2.5' stroke-linecap='round'/%3E");
const FR = { reason: 'Raisonner', mock: 'Narguer', bluff: 'Intimider', trick: 'Tour', yield: 'Céder' };
const TRICK_FR = { dazzle: 'Éblouir', frost: 'Geler', disarm: 'Désarmer', flames: 'Flammes' };
const WHY = { range: 'Trop loin pour qu\'il vous entende', beast: 'Une bête ne s\'écoute pas : intimidez-la', magic: 'Il faut le Cercle (25) pour un tour', deaf: 'Une bête affamée n\'accepte pas qu\'on cède : fuyez', ap: 'Pas assez de PA', target: 'Personne à qui parler' };
const KINDS = ['reason', 'mock', 'bluff', 'trick', 'yield'];

// Options possibles contre tg : [{ key, label, pv }] (seules les options ouvertes, céder toujours en dernier si possible).
export function talkOptions(s, me, tg) {
  const out = [];
  for (const k of KINDS) {
    const act = k === 'yield' ? { kind: k } : { kind: k, targetIdx: tg }; if (k !== 'yield' && tg < 0) continue;
    const pv = previewAction(s, me, act); if (!pv.ok && pv.reason !== 'ap') continue;
    out.push({ key: k, label: (k === 'trick' ? TRICK_FR[trickOf(s, me)] : FR[k]) + (k === 'yield' ? '' : ` ${Math.round(pv.hit)} %`), pv, act });
  }
  return out;
}

// Bouton de l'arc : { key: 'talk', ... } ; près = l'ennemi visé est à portée de voix (le bouton passe devant).
export function talkButton(s, me, tg, mine, ap) {
  const near = tg >= 0 && inVoice(s, me, tg), opts = mine ? talkOptions(s, me, tg) : [];
  return { key: 'talk', label: 'Parler', ap: TALK.reason, css: TALK_ICO, off: !mine || !opts.length || ap < TALK.reason && !opts.some((o) => o.key === 'yield'), near, tip: near ? 'Raisonner, narguer, intimider, céder' : '' };
}

// Appui sur « Parler » : petit choix, puis le geste part. Retourne true si le choix s'ouvre ou si le geste est lancé.
export function doTalk(app, tg, toast) {
  const s = app.state, me = s.playerIdx, F = app.cflow, opts = talkOptions(s, me, tg);
  if (!opts.length) { toast(app, WHY[tg < 0 ? 'target' : inVoice(s, me, tg) ? 'beast' : 'range']); return false; }
  const go = (k) => { const o = opts.find((x) => x.key === k); if (!o) return false; if (!o.pv.ok) { toast(app, WHY[o.pv.reason] || 'Impossible'); return false; }
    F.todo = o.act; toast(app, k === 'yield' ? 'Vous baissez les armes : on vous laissera peut-être aller' : k === 'trick' ? 'Vous tracez un petit cercle dans l\'air' : ''); return true; };
  return opts.length > 1 && openLob(app, opts.map((o) => ({ key: o.key, label: o.label })), go) ? true : go(opts[0].key);
}
