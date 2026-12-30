// www/src/sf_stage.js — Le Souffle, 11 : la mise en scène (rendu). Coup ordinaire : vif. Coup fort : un peu de poussière, la caméra se rapproche.
// Coup décisif : silence, ralenti, éclat sur les visages. Pendant la lecture, la caméra tourne lentement derrière l'épaule du héros ; quand
// tout part, un seul plan par souffle, sur l'échange qui le concerne. À la fin, une pose selon le caractère ; sobre si un des siens est tombé.
//   feedStage(app, ev)  lot d'événements (anim_sim) ; stepStage(app, dt)  par image. Un toucher rend toujours la vue de jeu (gfx_scene.js).
//   flashAt(ctx, x, y, z, hex, force, sec)  vraie lumière brève sur ce qui est autour : une lampe déjà là, prêtée (gfx_lighting.js) ; la magie s'en sert.
import { getNpc, hash2D } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { ATT } from './sf_moves.js';
import { beatOf } from './sf_core.js';
import { sfHook } from './sf_body.js';
import { fightLate } from './fight_fx.js';
import { inParty } from './relations.js';
import { spawnParticles } from './vfx3d.js';
import { holdLook } from './body_focus.js';
import { stagger } from './stagger_fx.js';
import { rankOf } from './knack.js';
import { faceToward } from './loco.js';

const FL = MATH_CAPS.FLAGS, N = {}, Q = [], S = { n: -1, k: 0, cam: 0, was: null };
export const STAGE = Object.freeze({ slow: 0.34, cut: 0.16, early: 0.1, hush: 1.1, pose: 0.9, near: 14, gap: 9 }); // s de ralenti (coup décisif, geste coupé), avance du ralenti, silence de la musique, attente avant la pose de fin ; m
const meshOf = (app, i) => (i >= 0 ? app.ctx.entityMeshes.get(i + 1) : null), live = (m) => !!(m && m.parent !== null && m.visible !== false);
const later = (t, fn) => Q.push({ t, fn }), slow = (app, k) => { app.slow = Math.max(app.slow || 0, k); };
const dust = (app, m, n = 6) => { if (app.ctx.vfx && live(m)) spawnParticles(app.ctx.vfx, 'dodge_dust', m.position.x, m.position.y + 0.1, m.position.z, n, 0.45, 0.5); };
export function flashAt(ctx, x, y, z, hex = 0xffd9a0, k = 40, sec = 0.25) { if (!ctx) return; const f = ctx.flash || (ctx.flash = {}); f.x = x; f.y = y; f.z = z; f.hex = hex; f.k = k; f.t = f.d = sec; }

const full = (s) => (s.settings.cine === undefined ? 2 : s.settings.cine | 0) > 1;
function plan(app, k, alt, a, b, life, imp, punch) { const c = app.ctx.cine; return !!(c && c.play) && c.play([{ k, alt: [...alt, 'plongee'], a, b, life, imp, punch, hold: 2 }]); }
function gapOf(app, a, b) { const p = meshOf(app, a), q = meshOf(app, b); return live(p) && live(q) ? Math.hypot(p.position.x - q.position.x, p.position.z - q.position.z) : 99; }

function readShot(app, s) { // on lit : derrière l'épaule, le cercle des adversaires devant soi
  const br = s.combat.br, me = s.playerIdx; if (!full(s) || !br.A) return; let b = -1, bd = STAGE.near; const aim = app.cflow ? app.cflow.aim : -1;
  for (const id in br.rd) { const r = br.rd[id], d = gapOf(app, me, +id); if (r.mate || d > STAGE.near) continue; const v = d - (+id === aim ? 9 : 0) - (r.on === me ? 2 : 0); if (v < bd) { bd = v; b = +id; } }
  if (b >= 0) plan(app, 'ronde', [], me, b, 40, 0.6, -1);
}
function playShot(app, s) { // tout part : un seul plan, sur l'échange du héros
  const br = s.combat.br, me = s.playerIdx, A = br.A; if (!full(s) || !A) return; const h = A[me]; let a = -1, b = -1;
  const out = (x) => x && x.t >= 0 && (ATT[x.k] || x.k === 'cast'); if (out(h)) { a = me; b = h.t; } else for (const id in A) if (A[id].t === me && out(A[id])) { a = +id; b = me; break; }
  const c = app.ctx.cine; if (a < 0 || gapOf(app, a, b) > STAGE.gap) { if (c && c.beat === 'ronde') c.life = 0; return; }
  const t = beatOf(s, a, A[a].k), T = A[b] && ATT[A[b].k] && A[b].t === a ? beatOf(s, b, A[b].k) : 0, k = A[a].k, L = k === 'cast' ? (A[a].hold ? ['contre', 'epaule', 'profil'] : ['epaule', 'contre', 'profil']) : s.combat.n > 4 ? ['large', 'profil', 'epaule'] : [['profil', 'epaule', 'contre'], ['epaule', 'profil', 'contre'], ['contre', 'profil', 'epaule']][(k === 'final' ? 2 : S.k++) % 3];
  plan(app, L[0], L.slice(1), a, b, Math.max(t, T) + (k === 'final' ? 1.3 : 0.75), k === 'final' ? 2.6 : k === 'heavy' ? 1.9 : 1.4, t);
}

sfHook.go = (app, s, i, a, m, o, tl) => { // un geste vient de partir ; il porte dans tl secondes
  const big = a.k === 'final', me = s.playerIdx, mine = i === me || a.t === me; if (a.k === 'heavy' || big) { dust(app, m, big ? 9 : 5); if (mine && !big) later(tl, () => dust(app, o, 4)); }
  if (!big) return; if (sfHook.hush && mine) sfHook.hush(STAGE.hush + tl); holdLook(o, { m, h: 1.3, sec: 1, pri: 3 });
  later(Math.max(0, tl - STAGE.early), () => { if (!s.combat || a.cut) return; if (mine) slow(app, STAGE.slow); }); later(tl, () => { if (!a.cut && a.hit && live(o)) { flashAt(app.ctx, (m.position.x + o.position.x) / 2, o.position.y + 1.5, (m.position.z + o.position.z) / 2, 0xffe2b0, 60, 0.3); dust(app, o, 10); } });
};

const PROUD = ['raise_blade', 'fist_pump'], CALM = ['breath_look', 'breath_hands', 'breath_brow'];
function endPose(app, s, cb) { // debout, et vivant : chacun à sa manière
  const me = s.playerIdx, L = []; let lost = -1; for (let k = 0; k < cb.n; k++) { const i = cb.slots[k], n = getNpc(s, i, N), mate = i === me || inParty(s, i); if (!mate) continue; if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.ASLEEP) lost = i; else L.push(i); }
  if (!(getNpc(s, me, N).bitFlags & FL.ALIVE) || !L.length) return; const o = lost >= 0 ? meshOf(app, lost) : null; let kneel = 0;
  for (const i of L) { const m = meshOf(app, i), u = m && m.userData, n = getNpc(s, i, N); if (!live(m) || !u.rig || u.beast || !u.rig.has || (u.spd || 0) > 0.3) continue; const h = hash2D(i, s.tick >>> 5) >>> 0;
    if (o) { holdLook(m, { m: o, h: 0.2, sec: 4, pri: 2 }); if (i !== me && !kneel && Math.hypot(m.position.x - o.position.x, m.position.z - o.position.z) < 5 && u.rig.has('mourn')) { kneel = 1; u.rig.play(m, 'mourn', undefined, { for: 5 }); } continue; } // un des siens est à terre : personne ne lève son arme
    const c = n.fatigue > 150 || n.hp < n.maxHp * 0.35 ? CALM[h % 3] : rankOf(s, i) >= 3 && h & 1 ? 'flourish' : (n.moral | 0) > 150 || h % 3 === 0 ? PROUD[(h >>> 3) & 1] : CALM[(h >>> 5) % 3]; if (u.rig.has(c)) u.rig.play(m, c); }
}

const BODY = { sf_ground: (e) => [{ gcrawl: 'crawl_back', gkick: 'kick_up', gbeg: 'ground_guard', gfeign: 'lie_hurt' }[e.k], e.by], sf_purse: (e) => ['throw', e.by], bound: (e) => ['tie_load', e.idx], sf_tame: (e) => [e.k === 'fed' || e.k === 'tamed' ? 'feed_hand' : 'calm_hands', e.d] }; // ce que le corps fait à terre, ou les mains tendues
export function feedStage(app, ev) {
  const s = app.state, cb = s.combat; if (cb && cb.sfm) S.was = cb;
  for (const e of ev) { const t = e.t;
    if (t === 'combat_end') { const w = S.was; S.was = null; Q.length = 0; if (app.ctx.cine && app.ctx.cine.beat === 'ronde') app.ctx.cine.life = 0; if (w && w.sfm && e.rounds > 1) later(STAGE.pose, () => { if (!s.combat && !app.dead) endPose(app, s, w); }); continue; }
    if (!cb || !cb.sfm || !cb.br) continue;
    if (t === 'sf_open') later(0.25, () => { if (s.combat === cb && cb.br.ph === 'read') readShot(app, s); }); else if (t === 'sf_go') playShot(app, s);
    else if (t === 'sf_dodge') dust(app, meshOf(app, e.idx), 7);
    else if (BODY[t]) { const [c, o] = BODY[t](e), m = meshOf(app, t === 'bound' ? e.by : e.idx), q = meshOf(app, o); if (live(m) && m.userData.rig && m.userData.rig.has && m.userData.rig.has(c)) { if (live(q) && t !== 'sf_ground') faceToward(m, q.position.x, q.position.z); m.userData.rig.play(m, c); if (e.k === 'gcrawl' || e.k === 'gkick') dust(app, m, 6); } }
    else if (t === 'sf_cut') { if (e.a === s.playerIdx) slow(app, STAGE.cut); }
    else if (t === 'sf_break') { const m = meshOf(app, e.d), a = meshOf(app, e.a); if (live(m) && live(a)) { stagger.from(m, a, 1); if (app.ctx.vfx) spawnParticles(app.ctx.vfx, 'guard_break', m.position.x, m.position.y + 1.2, m.position.z, 5, 0.5, 1); } }
    else if (t === 'sf_clash') { const m = meshOf(app, e.a), o = meshOf(app, e.d); if (!live(m) || !live(o)) continue; fightLate.iron(o, m, 'parry_high', true, { k: 1, s: 1 }); stagger.from(o, m, 1); if (e.a === s.playerIdx || e.d === s.playerIdx) slow(app, STAGE.cut); flashAt(app.ctx, (m.position.x + o.position.x) / 2, m.position.y + 1.4, (m.position.z + o.position.z) / 2, 0xffd9a0, 34, 0.18); if (fightLate.again) fightLate.again(e.a); }
  }
}
export function stepStage(app, dt) { for (let k = 0; k < Q.length; k++) if ((Q[k].t -= dt) <= 0) Q.splice(k--, 1)[0].fn(); }
