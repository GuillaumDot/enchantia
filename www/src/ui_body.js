// www/src/ui_body.js — Le corps du héros et des siens rendu lisible sans jauge de plus (côté rendu). Le cœur (body.js, rest.js) émet des
// événements ; ici ils deviennent une phrase courte, une vibration, un geste : « Ta gorge est sèche. », la recrue qui réclame sa gamelle,
// le loup qui lorgne ton sac, le réveil sur place quand on rouvre le jeu (3 secondes de grâce), l'évanouissement. Trois pastilles
// rejoignent celles des besoins sous le nom du héros, seulement quand elles ont lieu d'être : malade, ivre, chargé.
import { getNpc } from './state.js';
import { playWakeUp } from './anim3d.js';
import { BODY, illOf, loadOf } from './body.js';
import { party } from './rest.js';
import { nameOf } from './interact_npc.js';
import { petName } from './interact_beast.js';
import { hapticTap } from './native_bridge.js';
import { fadeTransition } from './gfx_camera.js';
import { stepPocket } from './pocket.js';
import { closeEyes } from './wake_view.js';
import { placeName } from './repute.js';

const N = {}, FL_BEAST = 256;
export const BODY_SAY = Object.freeze({
  hunger: ['Ton ventre gronde.', 'La faim te tenaille : mange.', 'Tu meurs de faim.'],
  thirst: ['Ta gorge est sèche.', 'La soif te brûle : trouve de l\'eau.', 'Tu meurs de soif.'],
  cold: ['Le froid te gagne.', 'Tu grelottes : un feu, un toit, vite.', 'Le froid te tue.'],
  fatigue: ['La fatigue pèse sur tes épaules.', 'Tu tombes de sommeil : couche-toi et dors.', 'Tu ne tiens plus debout.'],
  ill: ['', 'Tu as pris froid : la fièvre monte.', 'Ton ventre se tord : ce que tu as avalé ne passe pas.', 'Ta plaie s\'infecte.'],
  cured: 'Le mal t\'a quitté.', pinned: 'Trop chargé pour faire un pas : allège ton sac.',
  passout: 'Le vin t\'emporte : tout bascule.', collapse: 'Tes jambes lâchent : tu t\'écroules.', wake: 'Tu te réveilles là où tu t\'étais endormi.'
});
// Rouvrir les yeux après une défaite (defeat.js) : où l'on est, qui, ce qui manque.
const lost = (e) => (e.robbed ? ` Il vous manque ${e.robbed} cuivres` + (e.w ? ' et votre arme.' : '.') : e.w ? ' Votre arme a disparu.' : ''), hrs = (e) => { const h = Math.max(1, Math.round((e.mins | 0) / 60)); return h > 30 ? `${Math.round(h / 24)} jours` : `${h} h`; }, who1 = (e, n, d) => (e.by >= 0 && n ? n : d);
const WOKE = {
  left: (e) => `On vous a laissé pour mort. Vous rouvrez les yeux ${hrs(e)} plus tard.`, robbed: (e, n) => `${who1(e, n, 'On')} vous a fait les poches.${lost(e)}`, tended: (e, n) => `Une couverture, une odeur d'herbes : ${who1(e, n, 'quelqu\'un')} vous a ramassé et soigné.`,
  taken: (e) => `Vous êtes prisonnier de leur camp.${lost(e)} Attendez qu'on ne vous regarde pas.`, sold: (e) => `Vendu, ${e.mins > 1440 ? 'deux jours' : 'quelques heures'} de labeur, puis jeté dehors${e.place >= 0 ? ' ' + placeName.at(e.place) : ''}.${lost(e)}`, jailed: () => 'La garde vous a jeté au cachot.', mauled: (e) => `La bête s'est lassée de vous. ${hrs(e)} ont passé, et votre sac est éventré.`
};
const CAPTIVE = { free: 'Vous voilà loin de leurs feux. Libre.', sold: 'Ils en ont assez de vous nourrir : on vous vend.' }, caught = (e) => (e.n > 1 ? 'Encore toi ? Cette fois, ils tirent leurs lames.' : 'Rattrapé ! On vous ramène à coups de pied. Il n\'y aura pas de deuxième fois.');
function faint(app, on) { // le noir monte lentement après une défaite, puis les paupières prennent le relais (wake_view.js)
  if (typeof document === 'undefined') return; let d = app.faint; if (!on) { if (d) d.remove(); app.faint = null; return; } if (d) return;
  d = app.faint = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:55;pointer-events:none;background:radial-gradient(ellipse at center,rgba(0,0,0,.55),#000 78%);opacity:0;transition:opacity 1.9s ease-in'; document.body.appendChild(d); requestAnimationFrame(() => { d.style.opacity = 1; }); setTimeout(() => faint(app, false), 9000);
}
const CHIPS = [['ill', 'ui_status_disease', 'Malade'], ['drunk', 'ui_status_drunk', 'Ivre'], ['load', 'ui_status_overburdened', 'Chargé']];

// Phrase d'un événement du corps, ou '' s'il ne regarde pas le joueur. who : nom de la recrue ou de la bête concernée.
export function bodyText(e, mine, who) {
  if (e.t === 'wake') return BODY_SAY.wake;
  if (e.t !== 'body') return '';
  const k = e.k;
  if (k === 'mate_hunger') return `${who} a faim : plus rien à manger dans les sacs.`;
  if (k === 'mate_thirst') return `${who} a soif : il faut trouver de l'eau.`;
  if (k === 'mate_left') return `${who} te quitte : on ne suit pas un chef qui affame les siens.`;
  if (k === 'pet_fed') return `${who} se sert dans ton sac : ${e.fr || 'viande'} en moins.`; // ce que mange son espèce (pet_life.js)
  if (k === 'pet_hungry') return `${who} a faim et lorgne ton sac.`;
  if (k === 'pet_left') return `${who} repart chasser. Il ne reviendra pas.`;
  if (!mine) return k === 'ill' && who ? `${who} est malade.` : '';
  if (k === 'woke' && WOKE[e.why]) return WOKE[e.why](e, who);
  if (k === 'woke') return `Tu reprends connaissance ${Math.max(1, Math.round((e.mins | 0) / 60))} h plus tard.` + (e.robbed ? ` On t'a fait les poches : ${e.robbed} cuivres en moins.` : '');
  if (k === 'ill') return BODY_SAY.ill[e.kind | 0] || BODY_SAY.ill[1];
  const v = BODY_SAY[k];
  return Array.isArray(v) ? v[Math.max(1, Math.min(3, e.lvl | 0)) - 1] : v || '';
}

function pump(app) { // une phrase à la fois : la suivante attend que la précédente s'efface
  const t = app.hud && app.hud.toast, q = app.bodyQ; app.bodyT = 0;
  if (!t || !q || !q.length) return;
  t.textContent = q.shift(); t.classList.add('on'); clearTimeout(t._life);
  t._life = setTimeout(() => t.classList.remove('on'), 3000);
  app.bodyT = setTimeout(() => pump(app), 3400);
}
export function bodyToast(app, text, grave) {
  if (!text) return false;
  const q = app.bodyQ || (app.bodyQ = []);
  if (q.includes(text) || q.length >= 4) return false;
  if (grave) q.unshift(text); else q.push(text);
  if (!app.bodyT) pump(app);
  return true;
}
bodyToast.go = pump; // la file reprend, retenue le temps d'un rêve (ui_dream_back.js)

function chips(app, s) { // malade / ivre / chargé : mêmes paliers que la loi (body.js)
  const hud = app.hud; if (!hud || !hud.needs || typeof document === 'undefined') return;
  if (!hud.bodyChips) hud.bodyChips = CHIPS.map(([, ico, label]) => { const i = document.createElement('i'); i.style.setProperty('--img', `url(./ui/${ico}.webp)`); i.title = label; hud.needs.appendChild(i); return i; });
  const n = getNpc(s, s.playerIdx, N), ill = illOf(n).sev, L = loadOf(n).lvl;
  const lv = [ill >= BODY.grave ? 2 : ill ? 1 : 0, n.intox >= BODY.wasted - 30 ? 2 : n.intox > BODY.drunk ? 1 : 0, L >= 2 ? 2 : L];
  for (let i = 0; i < 3; i++) if (hud.bodyChips[i]._l !== lv[i]) { hud.bodyChips[i]._l = lv[i]; hud.bodyChips[i].className = ['', 'warn', 'crit'][lv[i]]; }
}

// Événements du cœur drainés par main.onEvents. Retourne le nombre de phrases dites.
export function feedBody(app, ev) {
  const s = app.state; let k = 0;
  if (s.tick !== app.bodyTick) { app.bodyTick = s.tick; chips(app, s); }
  for (const e of ev) {
    if (e.t === 'pocket' && e.idx === s.playerIdx && bodyToast(app, stepPocket.said(e.items, e.bag))) k++; // sans sac, les mains pleines (pocket.js)
    if (e.t === 'defeat' && e.idx === s.playerIdx && e.fate !== 'dead') { faint(app, true); hapticTap('heavy'); } if (e.t === 'captive' && e.idx === s.playerIdx && bodyToast(app, CAPTIVE[e.k] || caught(e), true)) k++;
    if (e.t === 'unbound' && e.k === 'slip' && e.by === s.playerIdx && bodyToast(app, `${(s.ext[e.idx] || {}).name || 'Votre prisonnier'} a défait son nœud et file.`)) k++; // captives.js
    if (e.t !== 'body' && e.t !== 'wake') continue;
    const mine = e.idx === s.playerIdx, x = s.ext[e.idx], n = getNpc(s, e.idx, N);
    const mate = !mine && (/^(mate|pet)_/.test(e.k || '') || (x && (x.follow || x.tamed)));
    if (!mine && !mate) continue;
    const f = mine && e.k === 'woke' && e.by >= 0 && s.ext[e.by]; if (mine && e.k === 'woke') faint(app, false);
    const who = f ? f.name || nameOf(getNpc(s, e.by, N), f) : mine ? '' : n.bitFlags & FL_BEAST ? petName(n) : (x && x.name) || nameOf(n, x);
    const grave = (e.lvl | 0) >= 2 || /left|collapse|passout|woke/.test(e.k || '');
    if (bodyToast(app, bodyText(e, mine, who), grave)) k++;
    if (mine && grave) hapticTap((e.lvl | 0) >= 3 || e.k === 'collapse' || e.k === 'passout' ? 'heavy' : 'medium');
    const hm = mine && e.k === 'woke' && app.ctx && app.ctx.entityMeshes.get(s.playerIdx + 1);
    if (mine && e.k === 'woke') { if (app.ctx) app.ctx.needsResync = true; if (!closeEyes(app, { pm: hm })) fadeTransition(() => {}, '#000', 900); } // trou noir de l'évanouissement, puis il rouvre les yeux (wake_view.js)
    if (e.t === 'wake' || (mine && e.k === 'woke')) for (const i of party(s)) { const m = app.ctx && app.ctx.entityMeshes.get(i + 1); if (m && m !== hm) playWakeUp(m); } // tout le groupe se relève
  }
  return k;
}
