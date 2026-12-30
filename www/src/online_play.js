// www/src/online_play.js — Ton île, ouverte à tes amis : le salon Supabase branché au jeu. Chez l'hôte, la partie continue comme avant ; ses
// amis y sont des habitants de plus (online_host.js) et reçoivent ce qui change autour d'eux (online_mirror.js). Chez l'invité, le jeu
// ordinaire tourne sur le reflet de l'île : ses gestes s'y jouent tout de suite, l'hôte les refait pour de bon et a le dernier mot. Sa partie
// à lui n'est ni lue ni écrite. La clé est la clé publique du projet : elle n'ouvre que la diffusion et la présence des salons « isle:… »
// (server/isle.sql), aucune table.
//   netPlay.open(app) · shut(app) · send(app, id) (hôte) · knock(fiche, code, dire) (création : frapper chez un ami) · world() · start(app) (invité)
//   netPlay.step(app) par image · feed(app, ev) · talk(app, it) · leave(app) · memo() (appareil : { id, hero, code, mine })
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { getCell } from './grid.js'; import { landAt } from './land.js';
import { installCollide } from './collide.js';
import { installSim } from './sim_core.js';
import { actInteract } from './interact_fx.js';
import { openDialog } from './ui_dialog.js';
import { standUp } from './obj_use.js';
import { playAction } from './anim3d.js';
import { showBark } from './npc_barks.js';
import { faceToward } from './loco.js';
import { bootSeed } from './boot.js';
import { GALLOWS } from './law_rope.js';
import { openRoom, roomCode, ROOM } from './online_room.js';
import { openHost, closeHost, guestIn, guestOut, guestSweep, guestWalk, guestDo, stepGuests } from './online_host.js';
import { packSnap, openSnap, packWorld, applyWorld, knownAt, mirrorTick } from './online_mirror.js';

const FL = MATH_CAPS.FLAGS, KEY = 'enchantia.guest', N = {}, P = {};
export const NET = Object.freeze({ URL: 'https://tdcwdopemdgijqzghbds.supabase.co', KEY: 'sb_publishable_PHgjMPfwcMWDlOxPX8HgUQ_gLNhC3Ee', PACK: 500, SOON: 90, GAP: 900, HOLD: 2000, WAIT: 25000, // ms : entre deux nouvelles, après un geste, entre deux phrases, « je te parle encore », pour entrer
  SAY: [['Salut !', 'wave'], ['Suis-moi.', 'beckon'], ['Attends-moi.', 'raise_hand'], ['Par ici !', 'wave_big'], ['Merci.', 'hand_heart'], ['Bien joué !', 'cheer'], ['À plus tard.', 'wave_low']] });
const WHY = { nobody: 'Personne n\'a ouvert d\'île sous ce code. Demande à ton ami de l\'ouvrir (Compagnons, Invités).', full: `Cette île a déjà ses ${ROOM.GUESTS} invités.`, old: 'Vous n\'avez pas la même version du jeu : rechargez-le tous les deux.', refused: 'Île injoignable. Vérifie ta connexion.', gone: 'Ton ami a refermé son île.', taken: 'Ce code sert déjà ailleurs : rouvre ton île.', cut: 'Connexion perdue, on réessaie…' };
const word = () => { const a = new Uint32Array(2); crypto.getRandomValues(a); return a; }, mesh = (app, i) => app.ctx.entityMeshes.get(getNpc(app.state, i, N).entityId), nameOf = (s, i) => (s.ext[i] && s.ext[i].name) || 'Quelqu\'un';
const base = (o) => ({ url: NET.URL, key: NET.KEY, WS: globalThis.WebSocket, now: () => Date.now(), later: (f, ms) => setTimeout(f, ms), stop: (h) => clearTimeout(h), ...o }), ver = (app) => (app && app.ver) || (document.getElementById('ver') || {}).textContent || ''; // le titre parti, main.js a gardé la version
const toast = (app, msg) => { const t = app.hud && app.hud.toast; if (!t || !msg) return; t.textContent = msg; t.classList.add('on'); clearTimeout(app.isleT); app.isleT = setTimeout(() => t.classList.remove('on'), 3200); };
let MEMO = null, SEEN = null; // appareil ; l'île trouvée en frappant, puis rejointe après le rechargement

export const netPlay = {
  WHY, sweep: guestSweep, // partie rechargée : les invités d'hier ne restent pas plantés là
  memo(patch) { if (!MEMO) { try { MEMO = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* refusé */ } if (!MEMO || !MEMO.id) { const w = word(); MEMO = { id: w[0].toString(36) + w[1].toString(36) }; patch = patch || {}; } } if (patch) { Object.assign(MEMO, patch); try { localStorage.setItem(KEY, JSON.stringify(MEMO)); } catch (e) { /* refusé */ } } return MEMO; },

  // ——— L'hôte
  open(app) {
    const s = app.state, m = netPlay.memo(); if (s.net || app.isle || s.playerIdx < 0) return null; const H = openHost(s), code = roomCode.clean(m.mine) || roomCode(word()[0]); netPlay.memo({ mine: code });
    H.tick = stepGuests; H.ev = []; H.tap = (q, ev) => { if (H.ids.size) H.ev.push(...ev); }; s.taps.push(H.tap); const I = app.isle = { host: true, H, code, sent: 0, why: '' }, I0 = () => app.isle === I;
    I.room = openRoom(base({ id: m.id + 'h', code, host: true, card: { sd: s.seed >>> 0, g: landAt.gen(), n: nameOf(s, s.playerIdx), b: ver(app) }, on: {
      join: (id, x) => { if (!H.ids.size) H.base = null; const i = guestIn(s, id, x.p); if (i < 0) return I.room.say('no', { to: id }); if (!H.base) H.base = knownAt(s); for (const k of packSnap(s, i)) I.room.say('snap', { to: id, ...k }); toast(app, `${nameOf(s, i)} arrive sur ton île.`); redraw(app); },
      leave: (id) => { const i = guestOut(s, id); if (i >= 0 && I0()) toast(app, `${nameOf(s, i)} a quitté ton île.`); if (!H.ids.size) H.base = null; redraw(app); }, msg: (id, ev, x) => { const G = H.ids.get(id); if (!G) return;
        if (ev === 'go') guestWalk(s, id, x.c, x.m); else if (ev === 'do') { const r = guestDo(s, id, x.o); if (!r && x.o && x.o.k !== 'hold') I.room.say('no', { to: id, why: 'late' }); if (x.o && x.o.k !== 'hold') I.sent = Date.now() - NET.PACK + NET.SOON; } else if (ev === 'sync') { H.base = null; } else if (ev === 'say') speak(app, G.i, x.k); },
      state: (k) => { I.why = WHY[k] || ''; if (/^(taken|refused)$/.test(k)) { netPlay.shut(app, true); if (k === 'taken') netPlay.memo({ mine: '' }); toast(app, WHY[k]); } redraw(app); } } })); redraw(app); return code;
  },
  shut(app, over) { const I = app.isle; if (!I || !I.host) return; app.isle = null; if (!over) I.room.close(); const T = app.state.taps, k = T.indexOf(I.H.tap); if (k >= 0) T.splice(k, 1); closeHost(app.state); redraw(app); },
  send(app, id) { const I = app.isle; if (I && I.host) { I.room.say('no', { to: id, why: 'gone' }); I.room.drop(id); } },

  // ——— L'invité
  knock(hero, code, say) { // la fiche est faite : on regarde qui a ouvert cette île, puis la page se recharge sur sa graine (les bourgs en naissent)
    code = roomCode.clean(code); if (!code) return say(`Le code fait ${ROOM.CODE} signes : ton ami le lit dans Compagnons, Invités.`), null; say('On cherche l\'île…'); if (SEEN) SEEN.close(); const m = netPlay.memo({ hero, code });
    return (SEEN = openRoom(base({ id: m.id + 'l', code, look: true, card: {}, on: { host: (h) => { if (h.b !== ver()) { say(WHY.old); return SEEN.close(); } SEEN.close(); say(`L'île de ${String(h.n || 'ton ami').slice(0, 16)}. On y va.`); if (bootSeed.online({ code, seed: h.sd >>> 0, gen: h.g })) location.reload(); }, state: (k) => { if (WHY[k] && k !== 'cut') say(WHY[k]); } } })));
  },
  world() { // la partie de l'hôte, rouverte avec mon corps en main
    const m = netPlay.memo(), code = (globalThis.ENCHANTIA_NET || {}).code, L = [], I = SEEN = { host: false, code, late: [], room: null, s: null };
    return new Promise((ok, ko) => {
      const quit = (t) => { clearTimeout(slow); if (I.s) return; I.room.close(); ko(new Error(t)); }, slow = setTimeout(() => quit(WHY.refused), NET.WAIT);
      I.room = openRoom(base({ id: m.id, code, card: { p: m.hero || {} }, on: { state: (k) => { if (I.app) heard(I.app, k); else if (WHY[k] && k !== 'cut') quit(WHY[k]); }, msg: (id, ev, x) => {
        if (I.app && ev === 'snap') { if (!I.app.leaving) { I.app.leaving = true; netPlay.back(I); } return; } // coupé trop longtemps : on rentre à neuf
        if (I.app) return told(I.app, id, ev, x); if (ev === 'no') return quit(WHY.full); if (ev === 'w') return void I.late.push(x); if (ev !== 'snap' || !Number.isInteger(x.k)) return; I.late.length = 0; L[x.k] = x; if (L.filter(Boolean).length === x.n) openSnap(L).then((s) => { if (!s) return quit('Cette île n\'a pas pu être lue.');
          installCollide(s, getCell); installSim(s); s.taps.length = 0; s.net = { id: m.id, age: 0, tick: mirrorTick, tell: (o) => { I.room.step(true); I.room.say('do', { o }); } }; clearTimeout(slow); I.s = s; ok(s); }); } } }));
    });
  },
  start(app) { const I = SEEN, s = app.state; app.isle = I; I.app = app; I.at = where(s); for (const x of I.late.splice(0)) applyWorld(s, x); toast(app, `Tu es l'invité de cette île : tu y vis comme ses habitants.`); },
  back(I) { bootSeed.online({ code: I.code, seed: globalThis.ENCHANTIA_SEED >>> 0, gen: landAt.gen() }); location.reload(); },
  leave(app) { const I = app.isle; app.leaving = true; if (I) { if (I.host) netPlay.shut(app); else I.room.close(); } setTimeout(() => location.reload(), 150); },

  step(app) { // par image
    const s = app.state, I = app.isle, t = Date.now(); if (!I) return;
    if (I.host) { if (I.H.ids.size && t - I.sent >= NET.PACK) { I.sent = t; const m = packWorld(s, I.H.ev.splice(0)); if (m) I.room.say('w', m); } return; }
    const n = getNpc(s, s.playerIdx, P), at = where(s); if (s.net.fixed) { s.net.fixed = null; I.room.drop(); I.at = at; app.move = null; }
    if (at !== I.at && n.bitFlags & FL.ALIVE) { const a = I.at.split(',').map(Number); I.at = at; if (a[0] !== n.gridX || a[1] !== n.gridY) { if (n.bitFlags & FL.ASLEEP) setNpc(s, s.playerIdx, { bitFlags: n.bitFlags & ~FL.ASLEEP, posture: n.posture === 2 ? 0 : n.posture }); standUp(s, s.playerIdx); } I.room.walk(n.gridX, n.gridY, n.posture); }
    I.room.step(); if (app.talkIdx >= 0 && t - (I.held | 0) > NET.HOLD) { I.held = t; s.net.tell({ k: 'hold', idx: app.talkIdx }); }
    const jail = !!(n.bitFlags & FL.PRISON); if (jail !== !!I.jail) { I.jail = jail; toast(app, jail ? held(s) : 'Te voilà libre.'); }
    if (!(n.bitFlags & FL.ALIVE) && !I.dead) { I.dead = true; app.dead = true; ended(app); }
  },
  feed(app, ev) { // l'ouvrage fini est dit à l'hôte ; un corps porté loin d'un coup ne traverse pas le pays
    const s = app.state; for (const e of ev) if (e.t === 'peer_jump') { const m = mesh(app, e.idx), n = getNpc(s, e.idx, N); if (m) { m.position.x = n.gridX * MATH_CAPS.CELL_M; m.position.z = n.gridY * MATH_CAPS.CELL_M; } } else if (e.t === 'hero_work' && e.ok && s.net) s.net.tell({ k: 'act', it: { kind: 'env', x: e.x, y: e.y }, o: e.o });
  },
  talk(app, it) { // un autre joueur : on se parle par gestes et phrases, dans la fenêtre de tout le monde
    const s = app.state, i = it.idx, f = getNpc(s, i, N).bitFlags; if (!app.isle || !(f & FL.PLAYER)) return false; const n = getNpc(s, i, N); faceToward(mesh(app, s.playerIdx), n.gridX * MATH_CAPS.CELL_M, n.gridY * MATH_CAPS.CELL_M);
    openDialog.sheet(app, { title: nameOf(s, i), sub: s.ext[i].peer ? 'Invité de l\'île' : 'Chez qui tu vis', text: 'Que lui dis-tu ?', x: n.gridX, y: n.gridY, menu: NET.SAY.map((q, k) => ({ k: 's' + k, label: q[0] })), onPick: (k) => { phrase(app, +k.slice(1)); return ''; } }); return true;
  }
};
actInteract.peer = netPlay.talk;
const held = (s) => { const d = ((s.ext[s.playerIdx] || {}).jl | 0) - s.day; return 'La garde t\'a pris. ' + (d >= GALLOWS.hold - 1 ? 'La corde t\'attend, sur la place.' : d > 0 ? `Te voilà en cellule, pour ${d > 1 ? d + ' jours' : 'un jour'}.` : 'Elle ne te lâche plus.'); }; // la même loi que pour les habitants (law_npc.js)

const where = (s) => { const n = getNpc(s, s.playerIdx, P); return n.gridX + ',' + n.gridY + ',' + n.posture; }, redraw = (app) => { if (netPlay.onChange) netPlay.onChange(app); };
function speak(app, i, k) { const q = NET.SAY[k], m = q && mesh(app, i); if (!m) return; const me = app.state.playerIdx; showBark(app.ctx.barks, m, q[0], false, 0, i === me ? -1 : me); if (!app.state.combat) playAction(m, q[1]); }
function phrase(app, k) { const I = app.isle, t = Date.now(); if (!I || t - (I.saidAt | 0) < NET.GAP || !NET.SAY[k]) return; I.saidAt = t; I.room.say('say', { k }); speak(app, app.state.playerIdx, k); }
function told(app, id, ev, x) { // ce que dit l'hôte, ou la voix d'un autre invité
  const s = app.state; if (ev === 'w') applyWorld(s, x); else if (ev === 'say') { const i = id === app.isle.room.chief.id ? s.ext.findIndex((e, k) => k !== s.playerIdx && !(e && e.peer) && getNpc(s, k, N).bitFlags & FL.PLAYER) : s.ext.findIndex((e) => e && e.peer === id); if (i >= 0) speak(app, i, x.k); }
  else if (ev === 'no') { if (x.why === 'gone') { app.isle.room.close(); over(app, 'Ton ami t\'a renvoyé de son île.'); } else toast(app, 'Trop tard, ou trop loin.'); }
}
function heard(app, k) { const I = app.isle; if (k === 'cut') { I.cut = true; toast(app, WHY.cut); } else if (k === 'on' && I.cut) { I.cut = false; I.room.say('sync', {}); toast(app, 'Connexion retrouvée.'); } else if (/^(gone|refused|full|old)$/.test(k)) over(app, WHY[k]); redraw(app); }
function sheet(app, title, text, menu, onPick) { const n = getNpc(app.state, app.state.playerIdx, P); openDialog.sheet(app, { title, sub: '', text, x: n.gridX, y: n.gridY, menu, bye: '', onPick: (k) => { onPick(k); return ''; } }); }
function over(app, text) { if (app.leaving) return; app.dead = true; sheet(app, 'L\'île se referme', text, [{ k: 'home', label: 'Rentrer chez moi' }], () => netPlay.leave(app)); }
function ended(app) { sheet(app, 'Tu es mort', 'Ton corps reste sur l\'île, avec ce qu\'il portait. On n\'y revient que les mains vides.', [{ k: 'again', label: 'Revenir en vagabond' }, { k: 'home', label: 'Rentrer chez moi' }], (k) => { if (k === 'home') return netPlay.leave(app); app.leaving = true; app.isle.room.close(); setTimeout(() => netPlay.back(app.isle), 1200); }); }
