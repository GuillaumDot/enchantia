// www/src/body_fx.js — Le langage du corps branché sur le jeu (règles dans body_lang.js). Deux entrées :
//  - stepTalkBody : chaque image du dialogue (interact_fx.js). Le PNJ fait face au héros même au travail, parle avec le corps tant que sa
//    réplique s'écrit (geste d'ouverture selon le ton, hochements sur la ponctuation, regard qui se détourne pour chercher ses mots) ;
//    le héros le regarde, acquiesce quand la phrase finit, relève la tête à une question ;
//  - feedBodyFx : les événements du cœur (fx_router.js). Les témoins proches d'un coup, d'une mort, d'un membre tranché se tournent vers
//    le bruit après le temps de le percevoir, sursautent si c'est violent et tout près, font face si c'est grave.
// Les mouvements eux-mêmes (regard, buste, hochement, sursaut) sont joués par npc_life.npcPost et human_pose.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { opinionOf, toneOf } from './npc_bonds.js'; import { toneFor } from './repute.js';
import { beatAt, listenBeat, noticeOf } from './body_lang.js';
import { chatLook, feedFocusFx } from './body_focus.js';
import { startle } from './react_fx.js'; import { playAction } from './anim3d.js'; import { faceToward } from './loco.js';
import { stepNear } from './duo_near.js';
import { stepHeroWait } from './wait_anim.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, TOUGH = /^(guard|scout|hunter|bandit|warlord|raider|soldier|knight)/;

function meshOf(app, i) { return i >= 0 && i < app.state.npcCount ? app.ctx.entityMeshes.get(getNpc(app.state, i, N).entityId) : null; }

function quit(B) { // fin du dialogue : chacun reprend sa vie
  if (B.nm) { const u = B.nm.userData; u.tkT = 0; u.spk = 0; u.fcTone = ''; }
  if (B.pm && B.pm.userData.gaze === B.pg) B.pm.userData.gaze = null;
  B.idx = -1; B.nm = null; B.txt = '';
}

// Par image (interact_fx.stepInteractFx) ; talking : un dialogue avec un PNJ est ouvert (app.talkIdx).
export function stepTalkBody(app, dt, talking) {
  const ctx = app.ctx, s = app.state, D = app.dlg, B = ctx.talkBody || (ctx.talkBody = { idx: -1, nm: null, pm: null, pg: { x: 0, z: 0 }, txt: '', sh: 0, spk: false });
  if (!talking || !D || !(app.talkIdx >= 0)) { if (B.idx >= 0) { if (!s.combat && !app.dead) stepNear.bye(B.idx, B.nm, B.pm); quit(B); } return; } // on prend congé, des deux côtés (duo_near.js)
  const nm = meshOf(app, app.talkIdx), pm = meshOf(app, s.playerIdx);
  if (!nm || !pm) return;
  if (B.idx !== app.talkIdx) { if (B.idx >= 0) quit(B); B.idx = app.talkIdx; B.nm = nm; B.pm = pm; B.txt = ''; }
  const u = nm.userData, pu = pm.userData, full = D.full || '', sh = Math.min(full.length, D.shown | 0);
  if (ctx.animLive) stepHeroWait.up(ctx.animLive.t, pm, nm); // assis à attendre, il se relève pour lui parler
  u.tkT = 0.3; // npc_life : il fait face au héros, même au travail, et le regarde
  B.pg.x = nm.position.x; B.pg.z = nm.position.z; pu.gaze = B.pg; // le héros regarde celui qui lui parle
  if (!(pu.spd > 0.2) && !pu.lift && !pu.faceLock && !pu.off && !/^(sit|sleep|lie)/.test(pu.act || '')) faceToward(pm, nm.position.x, nm.position.z); // et se tourne vers lui : la caméra passe sur lui quand il écoute (gfx_talk_shots.js)
  if (full !== B.txt) { // nouvelle réplique : un geste d'ouverture selon ce qu'il dit et ce qu'il pense du héros
    B.txt = full; B.sh = 0; B.spk = true;
    const tone = toneFor(s, app.talkIdx, toneOf(opinionOf(s, app.talkIdx))), h = hash2D(app.talkIdx, full.length, s.day) >>> 0;
    chatLook.say(nm, full, tone, h); u.fcTone = tone; // et son visage prend le ton (face_fx.js)
  }
  if (sh > B.sh) { const b = beatAt(full, B.sh, sh); if (b) u.nodK = b; B.sh = sh; } // il appuie ses mots
  const spk = sh < full.length;
  u.spk = spk ? 1 : 0; if (spk) u.talkT = Math.max(u.talkT || 0, 0.3); // le bavardage du haut du corps tant que la phrase s'écrit
  if (B.spk && !spk) { const k = listenBeat(full, hash2D(s.playerIdx, full.length, s.day) >>> 0); if (k) pu.nodK = k; } // la phrase finit : le héros réagit
  B.spk = spk;
}

// Lot d'événements (fx_router) : les témoins sursautent (react_fx.js) et se tournent vers ce qu'ils perçoivent.
export function feedBodyFx(app, ev) {
  const ctx = app && app.ctx, s = app && app.state, L = ctx && ctx.npcLife; if (!s || !ev || !ev.length) return 0;
  feedFocusFx(app, ev); // approche et rencontre entre gens : ils se regardent (body_focus.js)
  let n = 0;
  for (const e of ev) {
    if (e.t === 'sf_rear') { const m = meshOf(app, e.idx); if (m) playAction(m, 'threat'); continue; } // un combat tout près : le cheval se cabre (sf_crowd.js)
    const kind = e.t === 'hit' ? (e.crit ? 'crit' : e.dmg > 0 ? 'hit' : '') : e.t === 'miss' ? 'miss' : e.t === 'death' && !e.late ? 'death' : /^(behead|sever|down)$/.test(e.t) ? e.t : e.t === 'climb_fall' || e.t === 'fall' ? 'fall' : e.t === 'scuffle' || (e.t === 'fray' && e.k === 'hit') ? 'hit' : '';
    if (!kind) continue;
    const duo = /^(hit|miss|scuffle|fray)$/.test(e.t), who = duo ? e.d : e.idx, by = duo ? e.a : e.by, m = meshOf(app, who); if (!m) continue;
    const x = m.position.x, z = m.position.z, near = L ? L.near : [];
    for (let j = -1; j < near.length; j++) {
      const i = j < 0 ? s.playerIdx : near[j].i, w = j < 0 ? meshOf(app, i) : near[j].mesh; if (!w || i === who || i === by) continue;
      const f = getNpc(s, i, P).bitFlags, u = w.userData;
      if (u.beast || !(f & FL.ALIVE) || f & (FL.ASLEEP | FL.COMBAT) || (j < 0 && s.combat)) continue; // ceux qui se battent ont autre chose à regarder
      const d = Math.hypot(x - w.position.x, z - w.position.z), tough = TOUGH.test(u.role || ''), r = noticeOf(kind, d, tough);
      startle(w, noticeOf.startle(kind, d, getNpc(s, i, P).dread, tough), tough); // le sursaut, avant même de tourner les yeux (react_fx.js)
      if (!r || (u.ntc && u.ntc.t < u.ntc.life && u.ntc.look >= r.look && u.ntc.t < 0.5)) continue; // il regarde déjà quelque chose d'aussi grave
      u.ntc = { x, z, t: -r.delay, life: r.look, look: r.look, fl: r.flinch && j >= 0, face: r.face && j >= 0 }; n++;
    }
  }
  return n;
}
