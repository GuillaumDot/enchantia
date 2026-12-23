// www/src/life_anim.js — Ce que vit un être -> ce que son corps montre (pur, 0 DOM/Three/aléa). Les comportements du monde (eco_hunt :
// traque, poursuite, curée, fuite ; npc_react : se mettre à l'abri, aller au contact, veiller un mort ; threat : doute, alerte ;
// beast_mood : sur ses gardes ; compagnon apprivoisé, petits qui jouent, blessure, pluie) deviennent une humeur u.mood lue par les
// pilotes d'animation (beast_gait, beast_still, human_pose), un clip d'arrêt, et la cadence attendue u.pace (s par case) pour loco.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { reactOf } from './npc_react.js';
import { beastTemper } from './beast_mood.js';
import { tameKind } from './fauna.js';
import { limpOf } from './wounds.js'; import { limpLeg } from './mob_pose.js';
import { watchUp } from './beast_phase.js'; // la proie qui relève la tête : le même instant que la simulation (eco_hunt)
import { workOf } from './gest_trade.js'; import { activeWork } from './work_act.js'; // l'ouvrage en cours, du héros ou d'un habitant : le geste suit l'étape

const FL = MATH_CAPS.FLAGS, T = {}, P = {}, OUT = { mood: '', pace: 1.2, clip: null, sx: 0, sy: 0, src: false, prey: -1, pd: 99 }, CM = MATH_CAPS.CELL_M;
const PACE = { play: 0.7, patrol: 1.1, graze: 1.8, wander: 1.3, hunt: 0.8, mourn: 0.9 }; // npc_routine SPEED, en secondes par case
// Gestes de travail qui alternent toutes les 20 min de jeu (jamais deux voisins au même geste au même moment)
export const WORKS = { farmer: ['work_homemaker', 'loot_chest', 'work_homemaker', 'idle_breath'], smith: ['forge_hammer', 'forge_hammer', 'idle_breath', 'forge_hammer'],
  hunter: ['crouch', 'idle_breath', 'crouch'], merchant: ['talk', 'idle_breath', 'talk'], priest: ['talk', 'idle_breath'], guard: ['guard', 'guard', 'idle_breath'], beggar: ['sit_ground'] };
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

export function workClip(role, i, minute) { const w = WORKS[role]; return w ? w[workOf.slot(i, minute) % w.length] : null; }

// Humeur, cadence et clip d'arrêt de l'être i (n = son état, e = s.ext[i], a = npcActivity). L'objet retourné est réutilisé.
export function lifeMood(s, i, n, e, a) {
  const o = OUT, f = n.bitFlags, tm = s.th && s.th[i] ? s.th[i].m : '', th = tm === 'watch' ? 0 : s.th && s.th[i] ? s.th[i].st | 0 : 0, hurt = n.hp < n.maxHp * 0.35; // il observe en cachette : rien ne le trahit (threat.js)
  o.mood = ''; o.clip = null; o.pace = (a && PACE[a.act]) || 1.2; o.src = false; o.prey = -1; o.pd = 99; e = e || {};
  if (!(f & FL.ALIVE) || f & FL.COMBAT || s.combat) return o;
  const p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : null, dp = p ? cheb(n, p) : 99;
  if (f & FL.BEAST) {
    const eco = s.eco && s.eco[i], v = n.beastVar & 3;
    if (eco) {
      const near = eco.tg >= 0 && cheb(n, getNpc(s, eco.tg, T)) <= 1;
      if (eco.st === 'flee') { o.mood = eco.w > s.tick ? 'alert' : 'flee'; o.pace = 0.5; o.src = true; o.sx = eco.x; o.sy = eco.y; } // tête haute, puis elle détale (herd_run)
      else if (eco.st === 'stalk') { o.mood = 'stalk'; o.pace = 0.8; }
      else if (eco.st === 'eat' && near) o.mood = 'eat';
      else { o.mood = 'chase'; o.pace = eco.st === 'eat' ? 0.5 : v === 0 ? 0.4 : 0.6; }
      if (eco.st !== 'flee' && eco.tg >= 0) { const q = getNpc(s, eco.tg, T); o.prey = eco.tg; o.pd = cheb(n, q); o.src = true; o.sx = q.gridX; o.sy = q.gridY; } // sa proie (beast_pounce)
    } else if (tm === 'stalk') { o.mood = 'stalk'; o.pace = 0.8; } // à pas de loup
    else if (tm === 'stand') o.mood = 'growl'; // elle se montre et tient sa place (geste de menace, anim_live.js)
    else if (th >= 2) { o.mood = 'chase'; o.pace = 0.5; }
    else if (th === 1) o.mood = 'alert';
    else if (f & FL.ASLEEP) o.mood = '';
    else if (hurt) o.mood = 'hurt';
    else if (lifeMood.heart && (o.mood = lifeMood.heart(s, i, n, e))) {} // peur, affection, fierté (beast_heart.js, branché par impress_links.js)
    else if ((e.tamed || e.follow) && dp <= 2) o.mood = 'happy';
    else if (!(n.stage | 0) && !tameKind(e) && (Math.floor(s.minute / 7) + i) % 3 === 0) o.mood = 'play'; // les petits chahutent par moments
    else if (v !== 3 && !tameKind(e) && !e.tamed && dp <= 5 && beastTemper(s, i, n) === 1) o.mood = 'growl';
    else if (v === 3 && !tameKind(e) && dp <= 8 && !((p.posture | 0) % 3)) o.mood = 'alert'; // le cerf a repéré le joueur debout
    if (!o.src && p && (o.mood === 'alert' || o.mood === 'growl')) { o.src = true; o.sx = p.gridX; o.sy = p.gridY; } // ce qui l'inquiète : le joueur
    return o;
  }
  const r = reactOf(s, i), arrived = a && a.arrived;
  if (r && r.act === 'engage') { o.mood = 'engage'; o.pace = 0.5; o.clip = 'guard'; }
  else if (r && r.act === 'hide') { o.mood = 'fear'; o.pace = 0.5; } // il court se cacher, puis ne bouge plus (sa posture : stance.js)
  else if ((r && r.act === 'shelter') || f & FL.FLEE) { o.mood = 'fear'; o.pace = 0.6; if (arrived) o.clip = 'flee_cower'; }
  else if (r && r.act === 'mourn') { o.mood = 'mourn'; o.pace = 0.9; if (arrived) o.clip = 'crouch'; }
  else if (r && r.act === 'tend') { o.mood = 'worry'; o.pace = 0.6; if (arrived) o.clip = r.v === undefined ? 'sit_ground' : 'kneel'; } // soigner un blessé, ou attendre qu'on ait fini (blood_seen.js)
  else if (tm === 'stalk') { o.mood = 'stalk'; o.pace = 0.9; o.clip = 'crouch'; } // il guette, accroupi
  else if (th >= 2) { o.mood = 'engage'; o.pace = 0.6; o.clip = 'guard'; }
  else if (th === 1) o.mood = 'alert';
  else if (hurt) o.mood = 'hurt';
  else if (a && a.act === 'play') o.mood = 'play';
  else if ((s.weather === 2 || s.weather === 3) && !(a && a.inside)) o.mood = 'cold';
  const aw = a && a.act === 'talk' ? null : activeWork(s, i); // il s'arrête pour parler : l'ouvrage attend
  if (!o.clip && !o.mood && aw) o.clip = aw.clip;
  else if (!o.clip && !o.mood && arrived && a.act === 'work') o.clip = workClip(a.role, i, s.minute);
  return o;
}

// Côté rendu (npc_life.updateNpcLife) : pose u.mood / u.pace / u.hurt sur le mesh, retourne le clip d'arrêt (ou celui de la routine).
export function applyLifeAnim(s, i, n, u, a, clip) {
  const e = s.ext && s.ext[i], o = lifeMood(s, i, n, e, a);
  if (o.mood === 'chase' && u.mood !== 'chase' && u.beast && !(n.beastVar & 3) && !(e && e.lead >= 0)) u.howl = 1.8; // le chef de meute hurle en lançant la chasse
  u.mood = o.mood; u.pace = o.pace; u.hurt = o.mood === 'hurt' || limpOf(e); // une jambe entaillée fait boiter (wounds.js)
  if (u.beast) { u.watchUp = watchUp(i, s.tick); u.srcOn = o.src; u.srcX = o.sx * CM; u.srcZ = o.sy * CM; u.preyI = o.prey; u.preyD = o.pd; u.limpL = e ? limpLeg(e.mk ? e.mk[0] : 0, e.bone, n.injuryFlags) : (n.injuryFlags & 15 ? limpLeg(0, 0, n.injuryFlags) : -1); } // pour beast_acts, herd_fx, beast_pounce, mob_fx (patte blessée)
  return o.clip || clip;
}

// Un PNJ arrêté le nez contre un mur ou un meuble se retourne vers l'espace libre (de préférence vers (px, py)) : angle monde, ou
// undefined s'il regarde déjà le vide. yaw = orientation actuelle du corps (0 = +y de la grille).
export function openFacing(s, x, y, yaw, px, py) {
  if (!s.blocked) return undefined;
  const fx = Math.round(Math.sin(yaw)), fy = Math.round(Math.cos(yaw));
  if (!s.blocked(x + fx, y + fy)) return undefined;
  let best, bs = -9;
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, dx = Math.round(Math.sin(a)), dy = Math.round(Math.cos(a));
    if (s.blocked(x + dx, y + dy)) continue;
    const sc = (s.blocked(x + 2 * dx, y + 2 * dy) ? 0 : 1) + Math.cos(a - Math.atan2(px - x, py - y)) * 0.6 + Math.cos(a - yaw) * 0.2;
    if (sc > bs) { bs = sc; best = a; }
  }
  return best;
}
