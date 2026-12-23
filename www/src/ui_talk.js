// www/src/ui_talk.js — La voix au combat, pour le héros (même règle que les PNJ, combat_talk.js) : intimider (une bête aussi), raisonner un
// plus faible, le narguer, lui jouer un tour du Cercle si on le connaît, ou céder. Un seul bouton sous le pouce, nommé par le meilleur mot
// du moment (act_pick.bestVoice) : un toucher le dit. Les autres mots sont dans le volet « Tout » (ui_thumb). Le geste passe par la
// file du rythme de combat (app.cflow.todo).
import { previewAction } from './combat.js';
import { inVoice } from './restraint.js';
import { trickOf, TALK } from './combat_talk.js';
import { bestVoice } from './act_pick.js';

const svg = (d) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'%3E${d}%3C/svg%3E")`;
export const TALK_ICO = svg("%3Cpath d='M7 10h34v21H22l-9 8v-8H7z' fill='%23efe6d6' stroke='%232a2018' stroke-width='2.5' stroke-linejoin='round'/%3E%3Cpath d='M14 18h20M14 24h13' stroke='%238a5a30' stroke-width='2.5' stroke-linecap='round'/%3E");
const SHOUT = svg("%3Cpath d='M6 17h9l13-9v32l-13-9H6z' fill='%23efe6d6' stroke='%232a2018' stroke-width='2.5' stroke-linejoin='round'/%3E%3Cpath d='M33 15l7-4M34 24h8M33 33l7 4' stroke='%23b8402a' stroke-width='3' stroke-linecap='round'/%3E");
const FR = { reason: 'Raisonner', mock: 'Narguer', bluff: 'Intimider', trick: 'Tour', yield: 'Céder' };
const TRICK_FR = { dazzle: 'Éblouir', frost: 'Geler', disarm: 'Désarmer', flames: 'Flammes' };
const SAYS = { reason: 'Le calmer : un plus faible cède', mock: 'Le pousser à la faute', bluff: 'Lui faire peur (une bête aussi)', trick: 'Un tour du Cercle', yield: 'Baisser les armes : chacun accepte ou refuse, selon ce qu\'il est' };
const WHY = { range: 'Trop loin pour qu\'il vous entende', beast: 'Une bête ne s\'écoute pas : intimidez-la', magic: 'Il faut le Cercle (25) pour un tour', deaf: 'Une bête affamée n\'accepte pas qu\'on cède : fuyez', nomercy: 'Il a refusé : battez-vous, ou fuyez', ap: 'Pas assez de PA', target: 'Personne à qui parler' };
const KINDS = ['reason', 'mock', 'bluff', 'trick', 'yield'];

// Options possibles contre tg : [{ key, label, pv, act }] (seules les options ouvertes, céder toujours en dernier si possible).
export function talkOptions(s, me, tg) {
  const out = [];
  for (const k of KINDS) {
    const act = k === 'yield' ? { kind: k } : { kind: k, targetIdx: tg }; if (k !== 'yield' && tg < 0) continue;
    const pv = previewAction(s, me, act); if (!pv.ok && pv.reason !== 'ap' && pv.reason !== 'nomercy') continue; // refusé : le mot reste, grisé, avec la raison
    out.push({ key: k, label: k === 'trick' ? TRICK_FR[trickOf(s, me)] : FR[k], pv, act });
  }
  return out;
}

// Gestes de la voix pour l'arc et le volet : [{ key: 'talk:<mot>', grp: 'voice', label, ap, hit, best, near, off, sub }]. Le meilleur
// mot porte best (c'est lui qui va sous le pouce) ; sans personne à portée de voix, un seul geste grisé dit pourquoi.
export function talkEntries(s, me, tg, mine, ap) {
  const near = tg >= 0 && inVoice(s, me, tg), opts = mine ? talkOptions(s, me, tg) : [], top = bestVoice(opts);
  if (!opts.length) return [{ key: 'talk', grp: 'voice', label: 'Parler', ap: TALK.reason, css: TALK_ICO, off: true, near, best: true, why: WHY[tg < 0 ? 'target' : near ? 'beast' : 'range'] }];
  return opts.map((o) => ({ key: 'talk:' + o.key, grp: 'voice', label: o.label, ap: o.pv.ap | 0, hit: o.key === 'yield' ? null : Math.round(o.pv.hit), css: o.key === 'bluff' ? SHOUT : TALK_ICO,
    off: !mine || ap < (o.pv.ap | 0) || o.pv.reason === 'nomercy', near, best: o === top, sub: SAYS[o.key], why: o.pv.ok ? '' : WHY[o.pv.reason] }));
}

// Compatibilité : le bouton de la voix tel que l'arc le montre (le meilleur mot).
export function talkButton(s, me, tg, mine, ap) { const L = talkEntries(s, me, tg, mine, ap); return L.find((e) => e.best) || L[0]; }

// Toucher la voix : k = le mot voulu (volet), sinon le meilleur. Retourne true si le geste est lancé.
export function doTalk(app, tg, toast, k = '') {
  const s = app.state, me = s.playerIdx, F = app.cflow, opts = talkOptions(s, me, tg), o = k ? opts.find((x) => x.key === k) : bestVoice(opts);
  if (!o) { toast(app, WHY[tg < 0 ? 'target' : inVoice(s, me, tg) ? 'beast' : 'range']); return false; }
  if (!o.pv.ok) { toast(app, WHY[o.pv.reason] || 'Impossible'); return false; }
  F.todo = o.act; toast(app, o.key === 'yield' ? 'Vous baissez les armes…' : o.key === 'trick' ? 'Vous tracez un petit cercle dans l\'air' : `${o.label} : ${Math.round(o.pv.hit)} % de chances`); return true;
}
