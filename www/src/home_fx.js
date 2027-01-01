// www/src/home_fx.js — Mise en scène des maisons vivantes (intrude.js, theft_law.js, keys.js) : ce que crie l'habitant surpris chez lui
// selon sa réaction (il se défend, a peur, croit l'intrus, appelle la garde), le bandeau du héros pris à voler (pas de l'échelle),
// le voleur des repaires condamné, la pendaison sur la place, la clé confiée, les coups à la porte (knock.js), les paroles des grandes salles (hall_life.js). Aucun état de jeu.
import { getNpc } from './state.js';
import { showBark } from './npc_barks.js';
import { playAt } from './audio.js';
import { placeName } from './repute.js';
import { LADDER_FR } from './theft_law.js';
import { personOf } from './npc_names.js';
import { knockFx } from './knock_fx.js';
import { roomById } from './interiors.js';
import { guildFx } from './guild_fx.js';
import { SETTLEMENTS } from './settlement.js';
import { stake } from './stake.js';

const N = {}, CELL = 2;
const SAY = {
  fight: ['Sors de chez moi !', 'Dehors, voleur !', 'Tu vas le regretter !', 'Pas sous mon toit !'],
  fear: ['Au secours !', 'Ne me faites pas de mal…', 'Prenez ce que vous voulez !', 'Pitié !'],
  gullible: ['Oh ! Je ne vous attendais pas…', 'Tiens, une visite ?', 'Vous cherchez quelqu\'un ?'],
  guard: ['À la garde !', 'Gardes ! Un intrus !', 'Au voleur ! À la garde !', 'Quelqu\'un ! Il y a un voleur !'] };
// Ce qu'on dit tout haut dans une grande salle (hall_life.js) : l'office, l'audience du roi, la requête du sujet, l'histoire de la veillée.
const HALL = {
  office: ['Que la paix soit sur cette maison.', 'Souvenons-nous de ceux qui ne sont plus.', 'Partagez le pain, il en restera toujours.', 'Que chacun rentre l\'âme légère.'],
  court: ['Qu\'on le laisse parler.', 'La cour t\'écoute.', 'Justice sera rendue.', 'Au suivant.'],
  plead: ['Sire, la récolte n\'a rien donné…', 'Sire, je demande justice.', 'Mes enfants ont faim, Sire.', 'Un mot de vous suffirait, Sire.'],
  lodge: ['Un lit pour la nuit, s\'il en reste.', 'La route a été longue. Un lit, et de la soupe.', 'Je repars à l\'aube. Combien, le lit ?', 'Enfin un toit.'],
  tell: ['C\'était avant le mur, du temps des loups…', 'Et la barque revint, mais vide.', 'Alors la porte s\'ouvrit toute seule…', 'Mon grand-père l\'a vu, de ses yeux !'] };
const HERO = { fight: '⚔ On se défend : tu es chez lui.', fear: 'Il a peur de toi. On te verra quand même sortir.', guard: '⚠ Il appelle la garde !' };

const meshOf = (app, s, i) => (i >= 0 && i < s.npcCount ? app.ctx.entityMeshes.get(getNpc(s, i, N).entityId) : null);
function say(app, s, i, pool, hostile) {
  const m = meshOf(app, s, i); if (!m || !(m.visible || m.userData.unseen) || !app.ctx.barks) return false;
  showBark(app.ctx.barks, m, pool[(i + (s.tick / 10 | 0)) % pool.length], hostile); m.userData.talkT = 2; return true;
}
function toast(app, msg) {
  const t = app.hud && app.hud.toast; if (!t) return;
  t.textContent = msg; t.classList.add('on'); clearTimeout(app.hmT); app.hmT = setTimeout(() => t.classList.remove('on'), 4200);
}
const near = (s, x, y, r) => { const p = getNpc(s, s.playerIdx, N); return Math.max(Math.abs(p.gridX - x), Math.abs(p.gridY - y)) <= r; };
const nameOf = (s, i, no = 'un voleur') => { try { return personOf(s, i).full || no; } catch (e) { return no; } };

export function feedHomeFx(app, ev) {
  const s = app.state; if (!s || !app.ctx || typeof document === 'undefined') return;
  for (const e of ev) {
    if (e.t === 'intrude') {
      const hero = e.tg === s.playerIdx, k = SAY[e.k] ? e.k : 'guard';
      say(app, s, e.idx, SAY[k], k !== 'gullible' && k !== 'fear'); if (!hero) continue;
      if (HERO[k]) toast(app, HERO[k]);
      if (k === 'guard') playAt('syn_sting', e.x * CELL, 1, e.y * CELL, 0.4, 1.4);
    } else if (e.t === 'sentence') {
      const step = Math.max(1, Math.min(4, e.step | 0)), what = LADDER_FR[step - 1];
      if (e.idx === s.playerIdx) toast(app, step >= 4 ? '☠ Voleur repris : c\'est la peine de mort.' : `⚖ Vol pris sur le fait ${placeName.at(e.town)} : ${what}.` + (step < 4 ? ` La prochaine fois : ${LADDER_FR[step]}.` : ''));
      else { const n = getNpc(s, e.idx, N); if (stake(s, e) && near(s, n.gridX, n.gridY, 40)) toast(app, `${nameOf(s, e.idx)}, voleur pris par le guet ${placeName.of(e.town)} : ${what}.`); }
    } else if (e.t === 'hanged' && e.idx !== s.playerIdx) {
      const n = getNpc(s, e.idx, N); if (stake(s, e) && near(s, n.gridX, n.gridY, 60)) toast(app, `On a pendu ${nameOf(s, e.idx)} ${placeName.at(e.town)}.`);
    } else if (e.t === 'knock') { // on toque (knock.js) : le visiteur frappe trois coups, celui de dedans répond s'il est en vue
      const v = e.idx !== s.playerIdx && meshOf(app, s, e.idx); if (v && v.visible) knockFx(v, roomById(e.rid), app.ctx); // il vient devant la porte, lui fait face et frappe
      if (e.who >= 0 && e.line) say(app, s, e.who, [e.line], e.ans === 'no' || e.ans === 'rude');
      if (e.ans === 'rude' && e.idx === s.playerIdx) toast(app, `« ${e.line} »`);
    } else if (e.t === 'hall') { // les grandes salles : une parole, ou ce que l'office et le roi apportent
      const n = getNpc(s, e.idx, N); if (e.say && HALL[e.k]) say(app, s, e.idx, HALL[e.k], false);
      else if (e.k === 'peace') toast(app, 'L\'office t\'apaise.');
      else if ((e.k === 'alms' || e.k === 'heard') && stake(s, e) && near(s, n.gridX, n.gridY, 8)) toast(app, e.k === 'alms' ? `Le roi fait l'aumône à ${nameOf(s, e.idx, 'un sujet')}.` : `Le roi a entendu ${nameOf(s, e.idx, 'un sujet')}.`);
    } else if (e.t === 'guild') { guildFx(e, { toast: (m) => stake(s, e) && toast(app, m), say: (i, pool, cross) => say(app, s, i, pool, cross), near: (r) => { const T = SETTLEMENTS[e.p]; return !!T && near(s, T.x, T.y, r); } }); // la faction des voleurs
    } else if (e.t === 'key' && e.to === s.playerIdx) {
      toast(app, '🔑 On te confie une clé : tu entres chez eux comme chez toi.');
    }
  }
}
