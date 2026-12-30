// www/src/online_play.js — L'île en ligne branchée au jeu : le salon Supabase, les pas du héros envoyés, ceux des autres reçus, les
// phrases toutes faites (jamais de texte libre) et les duels à l'accord. La partie solo n'est jamais lue ni écrite d'ici : on part avec
// une copie du héros (son passeport, le temps d'un rechargement), on revient en rechargeant la page. La clé est la clé publique du projet :
// elle n'ouvre que la diffusion et la présence des salons « isle:… » (server/isle.sql), aucune table.
//   netPlay.sail(app) -> true (le passeport est posé : main.js recharge la page, boot.js relit)     netPlay.world() -> l'état de l'île
//   netPlay.start(app) · netPlay.step(app) · netPlay.feed(app, ev) · netPlay.act(app, it) · netPlay.key(app, touche) · netPlay.move(app, code)
import { getNpc } from './state.js';
import { installSim } from './sim_core.js';
import { findInteraction } from './gameplay.js';
import { actInteract } from './interact_fx.js';
import { openDialog } from './ui_dialog.js';
import { playAction } from './anim3d.js';
import { showBark } from './npc_barks.js';
import { faceToward } from './loco.js';
import { openWindow } from './ui_menus.js';
import { bootSeed } from './boot.js';
import { packPass, readPass } from './online_pass.js';
import { openRoom, roomCode } from './online_room.js';
import { makeIsle, peerIn, peerOut, peerGo, ISLE } from './online_isle.js';
import { DUEL, duelAsk, duelReply, duelMsg, duelQuit } from './online_duel.js';
import { isleUi } from './online_ui.js';

export const NET = Object.freeze({ URL: 'https://tdcwdopemdgijqzghbds.supabase.co', KEY: 'sb_publishable_PHgjMPfwcMWDlOxPX8HgUQ_gLNhC3Ee', GAP: 900, REACH: 3, // ms entre deux phrases, cases pour aborder
  SAY: [['Salut !', 'wave'], ['Suis-moi.', 'beckon'], ['Attends-moi.', 'raise_hand'], ['Par ici !', 'wave_big'], ['Un duel ?', 'nod_slow'], ['Merci.', 'hand_heart'], ['Bien joué !', 'cheer'], ['À plus tard.', 'wave_low']] });
const N = {}, P = {}, STATE = { join: 'On cherche une place…', cut: 'Connexion perdue, on réessaie…', full: 'Cette île est pleine', refused: 'Île injoignable', off: '' };
const mesh = (app, i) => app.ctx.entityMeshes.get(getNpc(app.state, i, N).entityId), nameOf = (s, i) => (s.ext[i] && s.ext[i].name) || 'Quelqu\'un';
const word = (n = 2) => { const a = new Uint32Array(n); crypto.getRandomValues(a); return a; };

export const netPlay = {
  sail: (app, code = '') => bootSeed.online({ pass: packPass(app.state), code }),
  world() {
    const w = word(), t = globalThis.ENCHANTIA_NET || {}, pass = readPass(t.pass); if (!pass) throw new Error('Passeport illisible');
    const s = makeIsle(pass, { now: () => Date.now(), salt: w[0], id: w[0].toString(36) + w[1].toString(36) }); installSim(s); s.net.pass = pass; return s;
  },
  start(app) {
    const s = app.state; findInteraction.net = near; actInteract.net = netPlay.act;
    s.net.say = (event, x) => app.isle.room && app.isle.room.say(event, x);
    app.isle = { room: null, at: '', saidAt: 0, ui: isleUi({ say: (k) => phrase(app, k), join: (c) => netPlay.move(app, c), fresh: () => netPlay.move(app, roomCode(word(1)[0])), leave: () => netPlay.leave(app), yes: () => duelReply(s, true), no: () => duelReply(s, false), quit: () => duelQuit(s), settings: () => openWindow(app, 'sys'), phrases: NET.SAY.map((p) => p[0]) }) };
    netPlay.move(app, roomCode.clean((globalThis.ENCHANTIA_NET || {}).code));
  },
  move(app, code) { // entrer dans un salon (celui d'un ami, un neuf, ou '' : le premier où il y a de la place)
    const s = app.state, I = app.isle; if (s.net.duel || s.net.ask) duelQuit(s); if (I.room) I.room.close(); for (const id of [...s.net.ids.keys()]) out(app, id, false);
    const p = getNpc(s, s.playerIdx, P); I.at = '';
    I.room = openRoom({ url: NET.URL, key: NET.KEY, id: s.net.id, code, pass: s.net.pass, at: [p.gridX, p.gridY], WS: globalThis.WebSocket, now: () => Date.now(), later: (f, ms) => setTimeout(f, ms), stop: (h) => clearTimeout(h), on: {
      join: (id, pass, x, y) => { const i = peerIn(s, id, pass, x, y); if (i >= 0) I.ui.toast(`${nameOf(s, i)} est sur l'île`); },
      leave: (id) => out(app, id, true), go: (id, c, m, r, z) => peerGo(s, id, c, m, r, z), msg: (id, event, x) => heard(app, id, event, x),
      state: () => netPlay.line(app) } });
    netPlay.line(app);
  },
  line(app) { const R = app.isle.room; if (!R) return; app.isle.ui.line(R.state === 'on' ? (R.here > 1 ? `${R.here} joueurs` : 'Seul pour l\'instant') : STATE[R.state] || '', R.code, R.state); },
  leave(app) { duelQuit(app.state); app.leaving = true; const R = app.isle.room; if (R) R.close(); setTimeout(() => location.reload(), 150); },
  step(app) { // par image : mes pas partent, les noms suivent les têtes
    const s = app.state, I = app.isle; if (!I || !I.room) return; const p = getNpc(s, s.playerIdx, P), at = p.gridX + ',' + p.gridY + ',' + p.posture;
    if (at !== I.at) { I.at = at; I.room.walk(p.gridX, p.gridY, p.posture, app.move && app.move.run ? 1 : 0); }
    I.room.step(); if (I.n !== I.room.here) { I.n = I.room.here; netPlay.line(app); }
    I.ui.step(app, s.net);
  },
  feed(app, ev) {
    const s = app.state, ui = app.isle && app.isle.ui; if (!ui) return;
    for (const e of ev) {
      if (e.t === 'peer_jump') { const m = mesh(app, e.idx), n = getNpc(s, e.idx, N); if (m) m.position.set(n.gridX * 2, m.position.y, n.gridY * 2); }
      else if (e.t === 'peer_blow') { const a = mesh(app, e.a), d = mesh(app, e.d); if (a && d) { faceToward(a, d.position.x, d.position.z); playAction(a, 'attack'); if (e.hit) playAction(d, 'hit', a); } }
      else if (e.t === 'duel') { const who = e.idx >= 0 ? nameOf(s, e.idx) : 'L\'autre';
        if (e.k === 'asked') ui.ask(who, DUEL.ASK); else { ui.ask(''); ui.toast({ refused: `${who} refuse le duel`, cut: 'Duel annulé', start: `Duel contre ${who}`, won: `Tu as battu ${who} !`, lost: `${who} l'emporte` }[e.k]); } }
    }
  },
  act(app, it) { // le bouton du contexte ou un toucher : seul un joueur s'aborde ici
    const s = app.state; if (!it || it.kind !== 'talk' || !(s.ext[it.idx] || {}).peer) return it && it.kind === 'move' ? '' : 'Ici, on se parle et on se défie, rien d\'autre';
    const i = it.idx, n = getNpc(s, i, N), id = s.ext[i].peer; faceToward(mesh(app, s.playerIdx), n.gridX * 2, n.gridY * 2);
    openDialog.sheet(app, { title: nameOf(s, i), sub: '', text: 'Que lui dis-tu ?', x: n.gridX, y: n.gridY, menu: [{ k: 'duel', label: 'Défier en duel' }, ...NET.SAY.map((p, k) => ({ k: 's' + k, label: p[0] }))],
      onPick: (k) => { if (k !== 'duel') phrase(app, +k.slice(1)); else app.isle.ui.toast(duelAsk(s, id) ? `Défi lancé à ${nameOf(s, i)}` : 'Pas maintenant'); return ''; } });
    return '';
  },
  key(app, k) { if (/^(go|attack|aim|fast|wait|guard|watch|shove)$/.test(k)) return false; if (!app.state.combat) app.isle.ui.menu(); return true; } // le sac, l'atelier et le livre restent en solo
};

function near(s, p) { // le joueur le plus proche, à portée de voix
  let best = null; for (const [, i] of s.net.ids) { const n = getNpc(s, i, N), d = Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY)); if (d <= NET.REACH && (!best || d < best.dist)) best = { kind: 'talk', idx: i, label: 'Aborder', dist: d, aim: 0 }; }
  return best;
}
function out(app, id, tell) { const s = app.state, i = s.net.ids.get(id); if (i === undefined) return; const who = nameOf(s, i), m = mesh(app, i); peerOut(s, id); if (m) m.position.set(ISLE.FAR * 2, 0, ISLE.FAR * 2); if (tell) app.isle.ui.toast(`${who} a quitté l'île`); }
function speak(app, i, k) { const q = NET.SAY[k], m = mesh(app, i); if (!q || !m) return; showBark.free = true; try { showBark(app.ctx.barks, m, q[0]); } finally { showBark.free = false; } if (!app.state.combat) playAction(m, q[1]); }
function phrase(app, k) { const I = app.isle, t = Date.now(); if (t - I.saidAt < NET.GAP || !NET.SAY[k]) return; I.saidAt = t; I.room.say('say', { k }); speak(app, app.state.playerIdx, k); }
function heard(app, id, event, x) { const s = app.state, i = s.net.ids.get(id); if (i === undefined) return; if (event === 'say') { if (Number.isInteger(x.k)) speak(app, i, x.k); } else if (event === 'duel') duelMsg(s, id, x); }
