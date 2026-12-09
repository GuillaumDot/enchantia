// www/src/fx_router.js — Routeur d'événements combat.js -> VFX, physique, textes flottants, animation, audio (lecture seule du cœur).
import { getNpc } from './state.js';
import { spawnDecal, spawnParticles } from './vfx3d.js';
import { spawnProjectile, spawnSeveredLimb, applyKnockback, startWeaponTrail, spawnDebris } from './vfx_physics.js';
import { spawnFloatingText } from './vfx_text.js';
import { playAction, applyDismembermentVisual } from './anim3d.js';
import { recenterOn } from './gfx_camera.js';

const N = {}, NT = {};
const hooks = { sound: null, music: null, impact: null }; // branchés par audio.js / anim3d (jalons 4-5)

export function setFxHooks(h) { Object.assign(hooks, h); return hooks; }

function shakeDir(app, a, m, k) { const c = app.ctx.cam; if (!c || !a || !m) return; const dx = m.position.x - a.position.x, dz = m.position.z - a.position.z, l = Math.hypot(dx, dz) || 1; c.sdx = dx / l; c.sdz = dz / l; app.shake = Math.max(app.shake, k); }

export function routeFxEvents(app, ev) {
  const s = app.state, ctx = app.ctx, meshes = ctx.entityMeshes, gore = s.settings.gore | 0;
  for (const e of ev) {
    if (e.t === 'hit') {
      const m = meshes.get(e.d + 1), a = meshes.get(e.a + 1), t = getNpc(s, e.d, N), child = (t.ageLife & 7) < 2;
      if (hooks.sound) hooks.sound(e.crit ? 'crit' : 'hit', m); else if (app.legacySound) app.legacySound(e.crit ? 'crit' : 'hit');
      if (a) { playAction(a, 'attack', m); const sock = a.getObjectByName('Socket_HandR'); if (sock) startWeaponTrail(ctx.phys, sock, e.crit ? 'fire' : 'steel'); if (e.a !== s.playerIdx) recenterOn(ctx, a.position.x, a.position.z); }
      if (!m) continue;
      if (a && Math.hypot(a.position.x - m.position.x, a.position.z - m.position.z) > 3.5) spawnProjectile(ctx.phys, 0, a.position.x, a.position.y + 1.4, a.position.z, m.position.x, m.position.y + 1.1, m.position.z);
      playAction(m, 'hit', a);
      if (!child) spawnDecal(ctx.vfx, 0, m.position.x + (e.dmg % 3 - 1) * 0.3, m.position.z, 0.6 + gore * 0.35 + (e.crit ? 0.4 : 0), { gore, ageLife: t.ageLife & 7, y: m.position.y });
      spawnParticles(ctx.vfx, 'impact', m.position.x, m.position.y + 1.1, m.position.z, e.crit ? 10 : 5, 0.6, 1.2);
      spawnFloatingText(ctx.floatText, e.crit ? 'crit' : 'damage', e.crit ? `${e.dmg}!` : `${e.dmg}`, m.position.x, m.position.y + 1.8, m.position.z);
      if (a) { applyKnockback(ctx.phys, m, m.position.x - a.position.x, m.position.z - a.position.z, e.crit ? 4 : 1.6); shakeDir(app, a, m, e.crit ? 0.4 : 0.2); }
      applyDismembermentVisual(m, t.injuryFlags, child ? null : ctx.scene);
      if (hooks.impact) hooks.impact(m, a, e);
    } else if (e.t === 'miss') {
      const m = meshes.get(e.d + 1), a = meshes.get(e.a + 1);
      if (hooks.sound) hooks.sound('miss', m); else if (app.legacySound) app.legacySound('miss');
      if (a) playAction(a, 'attack', m);
      if (m) spawnFloatingText(ctx.floatText, 'miss', 'Raté', m.position.x, m.position.y + 1.8, m.position.z);
    } else if (e.t === 'sever') {
      const m = meshes.get(e.idx + 1), t = getNpc(s, e.idx, NT);
      if (!m) continue;
      spawnSeveredLimb(ctx.phys, m.position.x, m.position.y, m.position.z, Math.sin(m.rotation.y + 1.6), Math.cos(m.rotation.y + 1.6), gore, t.ageLife & 7);
      spawnFloatingText(ctx.floatText, 'sever', '✂', m.position.x, m.position.y + 2, m.position.z);
    } else if (e.t === 'death') {
      const m = meshes.get(e.idx + 1), t = getNpc(s, e.idx, NT);
      if (!m) continue;
      m.userData.keepVisible = true; playAction(m, 'die');
      if ((t.ageLife & 7) >= 2) spawnDecal(ctx.vfx, 0, m.position.x, m.position.z + 0.4, 1.6 + gore * 0.3, { gore, ageLife: t.ageLife & 7, y: m.position.y });
    } else if (e.t === 'collapse' && e.x !== undefined) spawnDebris(ctx.phys, e.x * 2, 0.5, e.y * 2, 14, 5);
    else if (e.t === 'combat_start' || e.t === 'combat_end') { if (hooks.music) hooks.music(e.t === 'combat_start'); }
  }
}

export function routeSpell(app, mesh, spellKey) { // sorts & grisou : particules + flash au point
  const el = String(spellKey).split('_')[1] || 'light', v = app.ctx.vfx;
  spawnParticles(v, el === 'storm' ? 'storm' : el, mesh.position.x, mesh.position.y + 1.4, mesh.position.z, 16, 0.6, 1.8);
  if (el === 'fire') spawnDecal(v, 1, mesh.position.x, mesh.position.z, 1.2, { y: mesh.position.y });
}
