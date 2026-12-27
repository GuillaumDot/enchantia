// www/src/online_room.js — Le salon de l'île (pur) : quatre joueurs au plus. Sans code, on entre dans le premier salon public où il reste
// une place (isle:1, isle:2…) ; avec un code d'ami, dans le sien (isle:k7m2). Le rang d'arrivée départage deux entrées au même instant :
// tous lisent la même présence, donc tous d'accord sur qui reste. Les messages sont rares et groupés (plan gratuit : 100 par seconde).
//   openRoom({ url, key, id, code, pass, at: [x, y], WS, now, later, stop, on }) -> R
//     R.walk(x, y, posture, court)   une case de plus ; R.step(ms) les envoie par paquets ; R.say(event, x) un geste, un mot, un coup
//     on.join(id, passeport, x, y) · on.leave(id) · on.go(id, cases, posture, court) · on.msg(id, event, x) · on.state(état, raison)
//   États : join (on cherche une place), on, cut (coupé, la reprise est seule), full (salon d'ami complet), refused.
import { openSock } from './online_sock.js';
import { readPass } from './online_pass.js';

export const ROOM = Object.freeze({ CAP: 4, PUBLIC: 9, GROUP: 800, SETTLE: 260, CELLS: 12, CODE: 4, IN: 14, AGAIN: 700 }); // joueurs, salons publics, ms entre deux paquets, ms d'arrêt qui les fait partir, cases par paquet, signes du code, messages/s admis par joueur, ms avant de redire où l'on est à un nouveau
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789'; // ni i, l, o, 0, 1 : un code se dicte
const int = (v) => (Number.isInteger(v) && Math.abs(v) < 4096 ? v : NaN), order = (a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1);

export function roomCode(n) { let c = ''; n >>>= 0; for (let i = 0; i < ROOM.CODE; i++) { c += ABC[n % ABC.length]; n = Math.floor(n / ABC.length); } return /^\d+$/.test(c) ? 'a' + c.slice(1) : c; } // jamais que des chiffres : ce serait un salon public
roomCode.clean = (t) => { const c = String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12); return c.length >= ROOM.CODE && !/^\d+$/.test(c) ? c : ''; }; // '' : pas un code

export function openRoom(o) {
  const peers = new Map(), R = { peers, state: 'join', code: o.code || '', n: 1, walk, step, say, close, here: 1 }, t0 = o.now();
  let sock = null, path = [], last = -1e9, moved = 0, post = 0, run = 0, at = o.at || [0, 0], tell = 0, seated = false;
  const on = o.on || {}, name = () => 'isle:' + (R.code || R.n), me = () => ({ p: o.pass, t: t0, x: at[0], y: at[1] });
  const state = (k, why) => { if (R.state === k && k !== 'cut') return; R.state = k; if (on.state) on.state(k, why || ''); };

  function enter() {
    seated = false; sock = openSock({ url: o.url, key: o.key, room: name(), id: o.id, WS: o.WS, later: o.later, stop: o.stop,
      on: { here: seats, cast, down: () => { if (R.state === 'on') state('cut'); }, fail: (why) => state('refused', why), up: () => { if (seated) { sock.track(me()); sock.send('hi', { i: o.id }); } } } }); // revenu après une coupure : on reprend sa place
  }
  function seats(here) { // la présence a changé : qui a une place, qui est parti ; et moi ?
    const L = []; for (const [id, m] of here) L.push([id, Number.isFinite(m && m.t) ? m.t : 9e15, m]); L.sort(order);
    if (!seated) { if (L.filter((l) => l[0] !== o.id).length >= ROOM.CAP) return elsewhere(); seated = true; sock.track(me()); } // pas encore assis : on regarde avant d'entrer
    const mine = L.findIndex((l) => l[0] === o.id); if (mine >= ROOM.CAP) return elsewhere();
    const inn = new Map(L.slice(0, ROOM.CAP).filter((l) => l[0] !== o.id).map((l) => [l[0], l[2]])); R.here = 1 + inn.size;
    for (const id of [...peers.keys()]) if (!inn.has(id)) { peers.delete(id); if (on.leave) on.leave(id); }
    for (const [id, m] of inn) { if (peers.has(id)) continue; const p = readPass(m.p); if (!p) continue; peers.set(id, { id, pass: p, n: 0, w: 0 }); tell = o.now() + ROOM.AGAIN; if (on.join) on.join(id, p, int(m.x), int(m.y)); }
    if (mine >= 0) state('on');
  }
  function elsewhere() {
    sock.close(); for (const id of [...peers.keys()]) { peers.delete(id); if (on.leave) on.leave(id); }
    if (R.code || R.n >= ROOM.PUBLIC) return state('full'); R.n++; state('join'); enter();
  }
  function cast(event, x) { // rien d'un inconnu, rien d'un bavard : IN messages par seconde et par joueur
    const p = x && typeof x === 'object' ? peers.get(x.i) : null; if (!p) return; const s = Math.floor(o.now() / 1000); if (p.w !== s) { p.w = s; p.n = 0; } if (++p.n > ROOM.IN) return;
    if (event === 'hi') { tell = o.now() + 50; return; } // il revient d'une coupure : lui redire où l'on est
    if (event !== 'go') { if (on.msg) on.msg(x.i, event, x); return; }
    if (!Array.isArray(x.c) || x.c.length < 2 || x.c.length > ROOM.CELLS * 2 || x.c.length % 2 || x.c.some((v) => Number.isNaN(int(v)))) return;
    if (on.go) on.go(x.i, x.c, x.m % 3 | 0, x.r === 1 ? 1 : 0, x.z === 1);
  }
  function walk(x, y, m = 0, r = 0) { at = [x, y]; path.push(x, y); if (path.length > ROOM.CELLS * 2) path.splice(0, path.length - ROOM.CELLS * 2); post = m; run = r; moved = o.now(); }
  function step(ms = o.now()) { // par image : le chemin fait depuis le dernier paquet
    if (R.state !== 'on') { path.length = 0; return; }
    if (path.length && ms - last >= (ms - moved > ROOM.SETTLE ? ROOM.SETTLE : ROOM.GROUP)) { say('go', { c: path, m: post, r: run }); path = []; last = ms; }
    if (tell && ms > tell) { tell = 0; say('go', { c: at.slice(), m: post, r: 0, z: 1 }); } // quelqu'un vient d'entrer : voici où je suis
  }
  function say(event, x) { return !!sock && R.state === 'on' && sock.send(event, { ...x, i: o.id }); }
  function close() { if (sock) sock.close(); state('off'); }

  enter(); return R;
}
