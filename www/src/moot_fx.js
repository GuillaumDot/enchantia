// www/src/moot_fx.js — La place publique à l'écran (rendu, aucun état de jeu) : la cloche et le bandeau quand on appelle le monde, les paroles
// au-dessus des têtes, le menu du héros (prendre la parole, répondre à ses juges), la potence dressée la veille et démontée après. Au moment où
// la trappe tombe, l'écran passe au noir : on entend la cloche, on ne voit rien. Appelé à chaque image par fx_router.routeFxEvents.
import { getNpc, hash2D } from './state.js';
import { showBark } from './npc_barks.js';
import { voiced } from './voice.js';
import { playAt } from './audio.js';
import { fadeTransition } from './gfx_camera.js';
import { hapticTap } from './native_bridge.js';
import { openDialog, closeDialog } from './ui_dialog.js';
import { heightAt } from './relief.js';
import { footBumps } from './foot_bumps.js';
import { bumpReset } from './bumps.js';
import { placeName } from './repute.js';
import { personOf } from './npc_names.js';
import { townHere } from './ui_laws.js';
import { bookMoot, mootOn, mootSpot, personIs, MOOT } from './moot.js';
import { mootAt } from './moot_spot.js';
import { mootLine, mootCall } from './moot_news.js';
import { mootSeat } from './moot_go.js';
import { voiceMenu, voiceChoose, voiceOn } from './trial_voice.js';
import { pleaMenu, pleaChoose } from './trial_me.js';
import { stake } from './stake.js';

export const MFX = Object.freeze({ hear: 17, town: 60, far: 75, eve: 840, hush: 24, gone: 150, rise: 5 }); // cases : on entend parler, on entend la cloche, la potence quitte la scène ; minutes : dressée 14 h avant, démontée 2 h 30 après ; secondes pour la dresser ; hush : mètres où l'on ne bavarde plus
const N = {}, C = 2, cheb = (m, p) => Math.max(Math.abs(m.x - p.gridX), Math.abs(m.y - p.gridY));
const itemOf = (s, id) => s.w.mt.L.find((q) => q.i === id) || null;
function toast(app, line) { const U = app.socUi || (app.socUi = { q: [], t: 0, next: 0 }); if (line && U.q[U.q.length - 1] !== line) U.q.push(line); } // un bandeau à la fois (ui_society.js)
function bell(m, n, rate = 1) { for (let k = 0; k < n; k++) setTimeout(() => playAt('fol_bell', m.x * C, 4, m.y * C, 0.75, rate), k * 1500); }

function sheet(app, it, o) { // un choix devant tout le monde ; la scène attend tant qu'il est ouvert (voiceOn.hold)
  app.moot = { id: it.i, title: o.title }; return openDialog.sheet(app, { ...o, bye: o.bye ?? '' });
}
// Bouton « Prendre la parole » (interact_fx.js). Rend false si l'affaire est close.
export function mootSheet(app, q) {
  const s = app.state, it = itemOf(s, q.id); if (!it || it.sp) return false; const a = personIs(s, it.a), nm = a >= 0 ? personOf(s, a).first : '';
  sheet(app, it, { title: q.name, sub: it.t < MOOT.camp ? placeName(it.t) : 'autour du feu', x: q.x, y: q.y, menu: voiceMenu(s, it), bye: 'Se taire.', onPick: (k) => voiceChoose(s, it.i, k),
    text: it.k === 'rope' ? `La corde est prête. ${nm} te regarde.` : it.k === 'say' ? 'Les têtes se tournent. On t\'écoute.' : `On se tait. ${nm} attend, et le juge aussi.` }); return true;
}
function myTurn(app, s, it) { // il est l'accusé
  const p = getNpc(s, s.playerIdx, N); hapticTap('heavy');
  sheet(app, it, { title: it.k === 'rope' ? 'Tes derniers mots' : 'À toi de répondre', sub: placeName(it.t), text: pleaMenu.text(s, it), x: p.gridX, y: p.gridY, menu: pleaMenu(s, it), onPick: (k) => pleaChoose(s, it.i, k) });
}
function holdSheet(app, s) {
  const M = app.moot, D = app.dlg; if (!M) return; const mine = D && D.src && D.src.title === M.title; if (!mine) { app.moot = null; return; }
  if (!voiceOn.hold(s, M.id)) { const it = itemOf(s, M.id); if (!it || !it.sp) closeDialog(app); app.moot = null; } // trop tard : on a tranché sans lui
}

function speak(app, s, e) {
  const m = app.ctx.entityMeshes.get(getNpc(s, e.idx, N).entityId); if (!m || !(m.visible || m.userData.unseen) || !app.ctx.barks) return 0;
  const t = e.idx === s.playerIdx ? e.line : voiced(s, e.idx, e.line, hash2D(e.id, e.tick, 0x51) >>> 0); showBark(app.ctx.barks, m, t, e.tone === 'boo' || e.k === 'verdict', 0, showBark.HEARD, false, false); m.userData.talkT = Math.min(5, 1.2 + t.length * 0.06); return 1;
}
// Combien de gens du roi sont devant le héros (k, à chaque minute) : la foule paraît en quelques secondes et s'éclaircit un par un quand elle se
// disperse, par le fond, au lieu de disparaître d'un coup (npc_life.budget). Finie, l'appareil qui avait peiné a droit à un nouvel essai (gfx_perf.js).
function throng(ctx, k) {
  const o = ctx.mootK || 0; ctx.mootK = k > o ? Math.min(k, o + 8) : Math.max(k, o - 1);
  if (o && !ctx.mootK && ctx.throngMax < 64) ctx.throngMax += 16;
}

// Chaque image, avec les événements du cœur. Rend le nombre de paroles montrées.
export function feedMootFx(app, ev) {
  const s = app.state, ctx = app.ctx; if (!s || !ctx || !ctx.entityMeshes || !s.w || !s.w.mt || !(s.playerIdx >= 0) || typeof document === 'undefined') return 0;
  const h = getNpc(s, s.playerIdx, {}), cell = !!(s.soc && s.soc.jail && !s.soc.jail.out); let n = 0;
  for (const e of ev) {
    if (e.t !== 'moot') continue; const it = itemOf(s, e.id), m = it ? mootSpot(it) : mootAt(e.place), d = m ? cheb(m, h) : 999, mine = e.idx === s.playerIdx;
    if (e.k === 'brought') { fadeTransition(() => { ctx.needsResync = true; }, '#000', 600); toast(app, e.post ? 'On t\'attache au pilori, jusqu\'au soir.' : 'Deux gardes te mènent sur la place.'); }
    else if (e.k === 'untied') { fadeTransition(() => { ctx.needsResync = true; }, '#000', 600); toast(app, 'Le soir tombe. On te détache, on te rend tes affaires.'); }
    else if (e.k === 'myturn') { if (it) myTurn(app, s, it); }
    if (cell || d > MFX.town) continue;
    if (e.line && e.idx >= 0 && d <= MFX.hear) n += speak(app, s, e);
    if (e.k === 'call') { if (it && (it.k !== 'band' || d <= 24)) { if (stake(s, { ...e, kind: it.k, idx: personIs(s, it.a) })) toast(app, mootCall(s, it)); if (it.k !== 'band') bell(m, it.k === 'rope' ? 5 : 3, it.k === 'rope' ? 0.72 : 1); } }
    else if (e.k === 'floor' && d <= MFX.hear) { hapticTap('light'); toast(app, 'On cherche quelqu\'un pour parler. C\'est le moment.'); }
    else if (e.k === 'judged' && stake(s, e)) toast(app, mootCall.verdict(s, e.idx, e.pen));
    else if (e.k === 'fled' && stake(s, e)) toast(app, mine ? 'Libre ! Toute la garde est après toi.' : `${personOf(s, e.idx).first} s'enfuit !`);
    else if (e.k === 'pardon' && !e.line && stake(s, e)) toast(app, mine ? 'On te laisse la vie.' : `${personOf(s, e.idx).first} aura la vie sauve.`);
    else if (e.k === 'drop') { bell(m, 1, 0.6); if (d <= 24 && !(it && personIs(s, it.a) === s.playerIdx)) fadeTransition(null, '#000', 700); } // rien à voir : le noir, la cloche
  }
  holdSheet(app, s); gallows(ctx, s, h);
  if (app.mootT !== (s.tick / 10 | 0)) { app.mootT = s.tick / 10 | 0; throng(ctx, mootSeat.all(s, h.gridX, h.gridY)); const tn = townHere(s), run = s.w.mt.L.filter((q) => q.n > 0 && mootOn.hero(s, q, MFX.hear)), on = run.find((q) => q.k !== 'post') || run[0], O = on && mootSpot(on); if (ctx.barks) ctx.barks.hush = O ? [O.x * C, O.y * C, MFX.hush, on.k !== 'post'] : null; // pendant la séance, on se tait autour, et le héros reste debout (wait_anim.js)
    if (tn !== app.mootTn) { app.mootTn = tn; const q = tn >= 0 && !cell && mootOn.next(s, tn); if (q && personIs(s, q.a) !== s.playerIdx && stake(s, { t: 'moot', k: 'next', idx: personIs(s, q.a) })) toast(app, mootLine(s, q)); } } // en entrant : ce qui se prépare sur la place
  return n;
}

function gallows(ctx, s, h) { // dressée la veille au soir, sur la case de la corde (moot_spot.js) ; démontée une fois tout fini
  if (!ctx.townSpawn || !ctx.townLoad || !ctx.grid) return; const G = ctx.mootG || (ctx.mootG = new Map()), c = bookMoot.clock(s), T = typeof performance !== 'undefined' ? performance.now() / 1000 : 0;
  for (const it of s.w.mt.L) {
    if (it.k !== 'rope' || c < bookMoot.due(it) - MFX.eve) continue; const g = G.get(it.t); if (g) { g.c = c; continue; }
    const m = mootSpot(it); if (!m || !m.big || cheb(m, h) > MFX.town) continue; const q = { m, c, a: null, t0: cheb(m, h) < 26 ? T : -99, id: 9e5 + it.t }; G.set(it.t, q);
    ctx.townLoad('moot_gallows').then((root) => { if (!root || G.get(it.t) !== q) return; const [x, y] = m.at(-1, 0), a = ctx.townSpawn(ctx, 'moot_gallows', x * C, y * C, m.rot); if (!a) return; a.userData.vr = 140; q.a = a; q.y = heightAt(ctx.grid, m.x, m.y); a.position.y = q.y; if (ctx.bumps) footBumps(ctx.bumps, 'moot_gallows', x * C, y * C, m.rot, 1, 1, q.id, it.t); }, () => null);
  }
  for (const [t, g] of G) {
    if (cheb(g.m, h) > MFX.far || c - g.c > MFX.gone || c < g.c) { G.delete(t); if (g.a) { ctx.scene.remove(g.a); ctx.setPieces = (ctx.setPieces || []).filter((a) => a !== g.a); bumpReset(ctx.bumps, 'g', g.id); } continue; }
    if (g.a && g.t0 > 0) { const k = Math.min(1, (T - g.t0) / MFX.rise); g.a.position.y = g.y - 3.6 * (1 - k) ** 2; if ((k * 6 | 0) !== g.n) { g.n = k * 6 | 0; playAt('syn_build', g.a.position.x, 1.5, g.a.position.z, 0.5, 0.9 + (g.n & 1) * 0.12); } if (k >= 1) g.t0 = -99; } // on la dresse sous ses yeux
  }
}
feedMootFx.throng = throng;
