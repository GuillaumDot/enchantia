// www/src/fx_router.js — Routeur d'événements combat.js -> VFX, physique, textes flottants, animation, audio (lecture seule du cœur).
import { getNpc } from './state.js';
import { spawnDecal, spawnParticles } from './vfx3d.js';
import { spawnProjectile, spawnSeveredLimb, applyKnockback, spawnDebris } from './vfx_physics.js';
import { spawnFloatingText } from './vfx_text.js';
import { playAction, applyDismembermentVisual } from './anim3d.js';
import { recenterOn } from './gfx_camera.js';
import { spawnSparks } from './vfx_weather.js';
import { bodyLook } from './combat_fx.js';
import { feedAnimFx } from './anim_live.js';
import { feedShots } from './gfx_shots.js';
import { feedBodyFx } from './body_fx.js';
import { fightLate } from './fight_fx.js';
import { guardOf } from './combat_guard.js';
import { markHit, feedHitMarks } from './hit_mark.js';
import { feedBloodFx } from './blood_fx.js'; import { feedMootFx } from './moot_fx.js'; import { feedOstFx } from './ost_fx.js'; import { craftSound } from './audio_events.js'; import { recipeBook } from './craft_book.js'; import { showBark } from './npc_barks.js';

const N = {}, NT = {};
// intents du cœur -> clips du prompt (anim_clips.json) ; clip absent = sans effet
let BENCH = null; // ce qui se fabrique -> son établi (craft_book.js), lu au premier ouvrage
const benchOf = (out) => { if (!BENCH) { BENCH = new Map(); for (const r of recipeBook()) for (const v of r.vars) BENCH.set(v.out, r.bench); } return BENCH.get(out); };
const CLOTH = /^(cl_|leather_)|bandage|rope|thread|waterskin|satchel|hidebag|pack|basket|rug|tourniquet/;
const craftClip = routeFxEvents.craft = (e) => { // le geste suit l'ouvrage, toujours debout : on remue au feu, on plie l'étoffe, on cloue le bois ; le marteau du forgeron ne bat que le métal
  const o = e.out || '', b = benchOf(o); if (e.cat === 'potion' || e.cat === 'food' || b === 'fire' || b === 'alembic') return 'stir';
  return CLOTH.test(o) ? 'fold_cloth' : (b && b !== 'forge') || craftSound(o) ? 'build' : 'forge_hammer';
};
const INTENT_CLIP = { door: 'interact_door', loot: 'loot_chest', butcher: 'loot_chest', chest: 'loot_chest', tavern: 'sit_tavern', drink: 'drink_potion', act: 'heal_ally', heal: 'heal_ally', carry: 'carry_wounded', homemaker: 'work_homemaker', craft: 'forge_hammer', forge: 'forge_hammer' };
const hooks = { sound: null, music: null, impact: null, events: null }; // branchés par audio.js / anim3d (jalons 4-5)

const SEWN = ['Deux peaux, un tendon : me voilà avec un sac.', 'Enfin les mains libres.', 'Ça sent la bête, mais ça porte.'];
export function setFxHooks(h) { Object.assign(hooks, h); return hooks; }

const sty = (ctx, k, alt) => (ctx.floatText && ctx.floatText.styles[k] ? k : alt); // styles Grok si présents

function shakeDir(app, a, m, k) { const c = app.ctx.cam; if (!c || !a || !m) return; const dx = m.position.x - a.position.x, dz = m.position.z - a.position.z, l = Math.hypot(dx, dz) || 1; c.sdx = dx / l; c.sdz = dz / l; app.shake = Math.max(app.shake, k); }

// Le coup arrive (tout de suite, ou à l'instant du contact : fight_fx.fightLate) : son, sang, étincelles, sursaut, chiffres.
const ZY = [1.15, 1.6, 1.25, 1.25, 0.5, 0.5]; // hauteur de l'impact selon la partie touchée (combat.js : act.part)
const ZAP = /^(fire|frost|storm|leech)$/; // un sort, une brûlure : ni fer, ni sang, ni croix (spell_fx.js montre le reste)
function landZap(app, e) { const s = app.state, ctx = app.ctx, m = ctx.entityMeshes.get(e.d + 1), a = ctx.entityMeshes.get(e.a + 1); if (!m) return; if (!(fightLate.busy && fightLate.busy(e.d))) playAction(m, 'hit', a); spawnFloatingText(ctx.floatText, sty(ctx, 'damage_normal', 'damage'), `${e.dmg}`, m.position.x, m.position.y + 1.8, m.position.z, 1.3 + Math.min(0.5, e.dmg / 50)); applyDismembermentVisual(m, bodyLook(s, e.d, getNpc(s, e.d, N)), null); }
function landHit(app, e) {
  if (ZAP.test(e.env || '')) return landZap(app, e);
  const s = app.state, ctx = app.ctx, meshes = ctx.entityMeshes, gore = s.settings.gore | 0, m = meshes.get(e.d + 1), a = meshes.get(e.a + 1);
  const t = getNpc(s, e.d, N), child = (t.ageLife & 7) < 2, parried = !e.dmg, shield = /^shield/.test(((s.ext[e.d] || {}).gear || {}).off || ''); // dégâts nuls : parade ou blocage, ni sang ni son de coup
  if (hooks.sound) hooks.sound(parried ? (shield ? 'block_shield' : 'parry') : e.crit ? 'crit' : 'hit', m, e); else if (app.legacySound) app.legacySound(e.crit ? 'crit' : 'hit');
  if (!m) return;
  const hy = m.position.y + ZY[e.part | 0] * (m.scale.y || 1), hx = m.position.x + (a ? (a.position.x - m.position.x) * 0.15 : 0), hz = m.position.z + (a ? (a.position.z - m.position.z) * 0.15 : 0);
  if (a && Math.hypot(a.position.x - m.position.x, a.position.z - m.position.z) > 3.5) spawnProjectile(ctx.phys, 0, a.position.x, a.position.y + 1.4, a.position.z, m.position.x, m.position.y + 1.1, m.position.z);
  if (parried) { if (!fightLate.def(e)) playAction(m, 'parry', a); spawnSparks(ctx, m.position.x + (a ? (a.position.x - m.position.x) * 0.3 : 0), m.position.y + 1.2, m.position.z + (a ? (a.position.z - m.position.z) * 0.3 : 0));
    spawnFloatingText(ctx.floatText, 'block', shield ? 'Bloqué' : 'Paré', m.position.x, m.position.y + 1.8, m.position.z); if (a) shakeDir(app, a, m, 0.12); markHit(app, e, m, a, hx, hy, hz, 'block'); return; }
  if (!(fightLate.busy && fightLate.busy(e.d))) playAction(m, 'hit', a); // son propre coup part déjà : la zone touchée réagit, le geste va au bout (sf_body.js)
  if (!child) spawnDecal(ctx.vfx, 0, m.position.x + (e.dmg % 3 - 1) * 0.3, m.position.z, 0.6 + gore * 0.35 + (e.crit ? 0.4 : 0), { gore, ageLife: t.ageLife & 7, y: m.position.y });
  spawnParticles(ctx.vfx, 'impact', hx, hy, hz, e.crit ? 10 : 5, 0.6, 1.2); // là où le coup a porté : tête, bras, buste, jambes
  if ((e.part | 0) === 1 && guardOf(s, e.d).helm) spawnSparks(ctx, hx, hy + 0.1, hz); // le casque encaisse : le fer sonne
  const how = !(t.hp > 0) ? 'kill' : e.fin ? 'fin' : e.crit ? 'crit' : 'hit'; markHit(app, e, m, a, hx, hy, hz, how, fightLate.blow(e)); // éclair, anneau, gerbe, croix du héros ; selon la matière qui frappe (hit_mark.js)
  spawnFloatingText(ctx.floatText, e.crit || e.fin ? sty(ctx, 'damage_crit', 'crit') : sty(ctx, 'damage_normal', 'damage'), e.crit ? `${e.dmg}!` : `${e.dmg}`, m.position.x, m.position.y + 1.8, m.position.z, e.fin || how === 'kill' ? 2.1 : e.crit ? 1.8 : 1.25 + Math.min(0.4, e.dmg / 60)); // le chiffre claque
  if (a) { applyKnockback(ctx.phys, m, m.position.x - a.position.x, m.position.z - a.position.z, (e.crit ? 4 : 1.6) * (1 + (m.userData.hitK | 0) * 0.35)); shakeDir(app, a, m, e.crit || e.fin ? 0.45 : 0.22 + (m.userData.hitK | 0) * 0.07); }
  applyDismembermentVisual(m, bodyLook(s, e.d, t), child ? null : ctx.scene); // membre par membre, prothèses comprises (combat_fx.js)
  if (hooks.impact) hooks.impact(m, a, e);
}

export function routeFxEvents(app, ev) {
  const s = app.state, ctx = app.ctx, meshes = ctx.entityMeshes, gore = s.settings.gore | 0;
  if (hooks.events && ev.length) hooks.events(app, ev); // voix, SFX de jeu, musique (audio_fx.js)
  if (ev.length) feedAnimFx(app, ev, hooks); // force et zone des coups, esquives, gestes de combat (anim_live.js)
  feedShots(app, ev); // plans de caméra : attaques, coups décisifs, dialogues (gfx_shots.js)
  if (ev.length) feedHitMarks(app, ev); // « ×3 », « Coup final », « Coup de pied » (hit_mark.js)
  if (ev.length) feedBodyFx(app, ev); // les témoins se tournent vers le bruit, sursautent si c'est violent et proche (body_fx.js)
  feedMootFx(app, ev); // la place publique : paroles, cloche, potence, menus du héros (moot_fx.js)
  if (ev.length) feedOstFx(app, ev); // cors, tocsin, bélier, porte qui cède (ost_fx.js)
  if (ev.length) feedBloodFx(app, ev); // ceux qui voient le sang : se tourner, questionner, réagir (blood_fx.js)
  for (const e of ev) {
    if (e.t === 'hit') {
      const a = meshes.get(e.a + 1), m0 = meshes.get(e.d + 1);
      const own = fightLate.going && fightLate.going(e); if (a) { if (!own && !ZAP.test(e.env || '')) playAction(a, 'attack', m0); if (e.a !== s.playerIdx && !(s.combat && s.combat.sfm)) recenterOn(ctx, a.position.x, a.position.z); }
      if (!fightLate(app, e, () => landHit(app, e))) landHit(app, e); // l'impact tombe quand la lame arrive (fight_fx.js)
    } else if (e.t === 'miss') {
      const a = meshes.get(e.a + 1), m = meshes.get(e.d + 1);
      if (a && !(fightLate.going && fightLate.going(e))) playAction(a, 'attack', m);
      const go = () => { const d = meshes.get(e.d + 1); if (hooks.sound) hooks.sound('miss', d); else if (app.legacySound) app.legacySound('miss'); if (d) spawnFloatingText(ctx.floatText, sty(ctx, 'status_dodge', 'miss'), 'Raté', d.position.x, d.position.y + 1.8, d.position.z); };
      if (!fightLate(app, e, go)) go();
    } else if (e.t === 'sever') {
      const m = meshes.get(e.idx + 1), t = getNpc(s, e.idx, NT);
      if (!m) continue;
      if (!m.userData.beast) spawnSeveredLimb(ctx.phys, m.position.x, m.position.y, m.position.z, Math.sin(m.rotation.y + 1.6), Math.cos(m.rotation.y + 1.6), gore, t.ageLife & 7); // le membre lancé est un bras humain (boîte couleur peau) : pas pour une bête, dont le modèle garde ses pattes
      if (hooks.sound) hooks.sound('hit_crit_dismember', m);
      spawnFloatingText(ctx.floatText, 'sever', '✂', m.position.x, m.position.y + 2, m.position.z);
    } else if (e.t === 'death' || e.t === 'down') { // à terre : même chute ; mort tardive (late) : il gît déjà
      const m = meshes.get(e.idx + 1), t = getNpc(s, e.idx, NT);
      if (!m || e.late) continue;
      m.userData.keepVisible = true; const kind = e.t === 'down' && m.userData.rig ? 'down' : 'die', ag = t.ageLife & 7;
      const go = () => { playAction(m, kind, meshes.get(e.by + 1)); if (ag >= 2) spawnDecal(ctx.vfx, 0, m.position.x, m.position.z + 0.4, 1.6 + gore * 0.3, { gore, ageLife: ag, y: m.position.y }); }; // à terre : jeté sur le dos, il souffre ; mort : il tombe à l'opposé du coup
      if (!fightLate.at(e.idx, go)) go(); // il tombe quand le coup arrive
    } else if ((e.t === 'collapse' || e.t === 'sf_crash') && e.x !== undefined) spawnDebris(ctx.phys, e.x * 2, 0.5, e.y * 2, 14, 5);
    else if (e.t === 'combat_start' || e.t === 'combat_end') { if (hooks.music) hooks.music(e.t === 'combat_start'); }
    else if (e.t === 'crafted' && (e.idx === s.playerIdx || e.out === 'hidebag')) { // l'habitant qui se lace un sac (pocket.js : stepPocket.sew) fait le geste du héros, et le dit
      const m = meshes.get(e.idx + 1); if (!m || (e.idx !== s.playerIdx && !m.visible)) continue;
      playAction(m, craftClip(e)); if (e.idx !== s.playerIdx) { showBark(ctx.barks, m, SEWN[(e.idx + e.tick) % SEWN.length]); m.userData.talkT = 2.4; }
    }
    else if (e.t === 'intent' && e.ok && INTENT_CLIP[e.type]) { const m = meshes.get(s.playerIdx + 1); if (m) { playAction(m, INTENT_CLIP[e.type]); if (e.type === 'door' && hooks.sound) hooks.sound('door_creak', m); } }
  }
}

export function routeSpell(app, mesh, spellKey) { // sorts & grisou : particules + flash au point
  const el = String(spellKey).split('_')[1] || 'light', v = app.ctx.vfx;
  spawnParticles(v, el === 'storm' ? 'storm' : el, mesh.position.x, mesh.position.y + 1.4, mesh.position.z, 16, 0.6, 1.8);
  if (el === 'fire') spawnDecal(v, 1, mesh.position.x, mesh.position.z, 1.2, { y: mesh.position.y });
  const rune = { fire: 6, frost: 4, shadow: 5 }[el]; // rune au sol (decal_rune_*)
  if (rune) spawnDecal(v, rune, mesh.position.x, mesh.position.z, 1.4, { y: mesh.position.y, life: 6 });
  if (hooks.sound && (el === 'fire' || el === 'frost' || el === 'shadow' || el === 'grisou')) hooks.sound(el === 'grisou' ? 'grisou_detonate' : 'spell_' + el, mesh);
}
