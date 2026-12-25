// www/src/mate_fx.js — Ce que disent et regardent les compagnons, à l'écran (rendu ; appelé par anim_sim.feedSimAnim). La bulle
// au-dessus de la tête (npc_barks.showBark), les yeux et le buste vers ce qu'ils montrent (body_focus.holdLook), le doigt tendu
// vers le danger, le gibier, la ruine ; la réponse de l'autre un peu plus tard quand ils causent ; et, au retour d'un verrouillage,
// un mot en bas de l'écran : le camp a été monté. Les phrases viennent du cœur (mate_lines.js) : rien n'est inventé ici.
import { MATH_CAPS } from './data_world.js';
import { faceToward } from './loco.js';
import { showBark } from './npc_barks.js';
import { holdLook, chatLook } from './body_focus.js';

const CM = MATH_CAPS.CELL_M;
const POINT = /^(beast|bandit|game|ground|ruin|town)$/, WARN = /^(beast|bandit)$/;
const meshOf = (app, i) => (typeof i === 'number' && i >= 0 ? app.ctx.entityMeshes.get(i + 1) : null);

function say(app, m, text, hot, to) { const L = app.ctx.npcLife; if (L && L.b && m && m.visible && text) { showBark(L.b, m, text, !!hot, 0, to); m.userData.talkT = 2.4; } }

function look(m, x, z, sec, pri) { if (m) holdLook(m, { x, z, sec, pri, face: true }); }

// Une causerie (mate_talk, mate_town, mate_voice) : la bulle, les yeux et le buste vers l'autre, la main qui appuie, l'autre qui écoute et hoche la tête ;
// en marchant, seulement la tête et la main. Le combat a commencé, ou l'un des deux est parti : la phrase ne se dit plus.
function talk(app, e, m, hero) {
  const s = app.state, o = e.to === s.playerIdx ? hero : meshOf(app, e.to), u = m.userData, h = (e.idx * 31 + e.text.length) >>> 0; if (s.combat || !m.visible || (e.tone !== undefined && app.dlg && app.dlg.src)) return;
  const d = o ? Math.hypot(o.position.x - m.position.x, o.position.z - m.position.z) : 99; if (o && o !== hero && d > 14) return;
  if (e.quiet) u.talkT = 2.4; else say(app, m, e.text, false, e.to);
  if (!o || !o.visible) return; if (o !== hero && d < 6.5 && !(u.spd > 0.35) && !(o.userData.spd > 0.35)) { chatLook(app.ctx.npcLife, m, o, e.text, h, e.tone || ''); return; }
  holdLook(m, { m: o, sec: 2.6, pri: 1, face: !(u.spd > 0.35) }); chatLook.say(m, e.text, e.tone || '', h); if (o !== hero) holdLook(o, { m, sec: 2, pri: 1 });
}

function toast(app, text) {
  const t = app.hud && app.hud.toast; if (!t) return;
  t.textContent = text; t.classList.add('on'); clearTimeout(t._life); t._life = setTimeout(() => t.classList.remove('on'), 5000); // même minuterie que life_fx.lifeToast : le retour au jeu se lit sans hâte
}

// Un événement des compagnons (feedMateFx.reads).
export function feedMateFx(app, e) {
  const s = app.state, m = meshOf(app, e.idx), R = m && m.userData.rig, hero = meshOf(app, s.playerIdx);
  if (!m) return;
  if (e.t === 'mate_say' && e.tone !== undefined || e.k === 'aside') { const go = () => talk(app, e, m, hero); if (e.late > 0) setTimeout(go, e.late * 1000); else go(); return; }
  if (e.t === 'mate_say' || e.t === 'mate_go' || e.t === 'job_say') { // job_say : patron, commis, compagnon de route (boss_day.jobSay)
    const to = e.to !== undefined && e.to >= 0 ? meshOf(app, e.to) : e.t !== 'mate_go' ? hero : null, go = () => { say(app, m, e.text, false, e.to ?? (e.t === 'mate_go' ? -1 : s.playerIdx)); if (to && R && R.flow && !R.flow.stance) faceToward(m, to.position.x, to.position.z); };
    if (e.late > 0) setTimeout(go, e.late * 1000); else go(); return;
  }
  if (e.t === 'sense_turn') { say(app, m, e.text, e.kind === 'fire'); look(m, e.x * CM, e.y * CM, 2.6, 1); return; } // un bruit entendu : la tête et le buste vers lui (sense_react.js)
  if (e.t === 'mate_eye') {
    say(app, m, e.text, WARN.test(e.k));
    if (e.x !== undefined) { look(m, e.x * CM, e.y * CM, 2.4, WARN.test(e.k) ? 3 : 1); if (POINT.test(e.k) && R && R.has && R.has('point') && !(R.flow && R.flow.stance)) R.play(m, 'point'); }
    else if (hero) look(m, hero.position.x, hero.position.z, 2, 1);
    return;
  }
  if (e.t === 'mate_ask') { say(app, m, e.text, e.ph === 1 || e.ph === 2, s.playerIdx); if (hero && e.ph < 3 && R && R.flow && !R.flow.stance) faceToward(m, hero.position.x, hero.position.z); return; } // une recrue te demande (mate_ask.js)
  if (e.t === 'pet_ask' || e.t === 'pet_act') { if (m.visible) say(app, m, e.text, e.k === 'alert'); else toast(app, e.text); if (e.x !== undefined) look(m, e.x * CM, e.y * CM, 2.4, 2); else if (hero) look(m, hero.position.x, hero.position.z, 2, 1); return; } // la bête domptée (pet_life.js) : son geste, raconté
  if (e.t === 'camp_set') { say(app, m, e.text); if (hero && R && R.flow && !R.flow.stance) faceToward(m, hero.position.x, hero.position.z); if (e.why === 'resume') toast(app, 'Pendant ton absence, les tiens ont monté le camp.'); return; }
  if (e.t === 'camp_shift') { say(app, m, e.text, false, e.to); const o = meshOf(app, e.to); if (o) { look(m, o.position.x, o.position.z, 2, 2); const r = o.userData.rig; if (r && r.has && r.has('nod')) setTimeout(() => r.play(o, 'nod'), 900); } }
}
feedMateFx.reads = /^(mate_(say|go|eye|ask)|pet_(ask|act)|camp_(set|shift)|job_say|sense_turn)$/;
