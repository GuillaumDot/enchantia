// www/src/online_room.js — Le salon d'une île ouverte (pur) : un hôte, dont c'est le monde, et trois invités au plus. On n'y entre qu'avec
// son code (isle:k7m2) ; aucun salon public. La présence dit qui est là : l'hôte y pose sa graine et sa version, l'invité sa fiche de
// création. Tous lisent la même liste, le rang d'arrivée tranche donc partout pareil. Les pas partent par paquets (plan gratuit : 100/s).
//   openRoom({ url, key, id, code, host, look, card, WS, now, later, stop, on }) -> R
//     host : j'ouvre mon île ; look : je regarde seulement qui l'a ouverte (R.chief, R.here), sans y entrer ; card : ma fiche de présence
//     R.walk(x, y, posture) une case de plus ; R.step() les envoie ; R.say(event, x) ; R.drop(id) ; R.close()
//     on.host(fiche) l'île trouvée · on.join(id, fiche) · on.leave(id) (hôte) · on.msg(id, event, x) · on.state(état, raison)
//   États : join, on, cut (coupé, la reprise est seule), nobody (personne n'a ouvert cette île), full, gone (l'hôte est parti), taken, refused, off.
import { openSock } from './online_sock.js';

export const ROOM = Object.freeze({ GUESTS: 3, GROUP: 500, SETTLE: 180, CELLS: 12, CODE: 4, IN: 20, LOOK: 7000, MISS: 5000, V: 2 }); // invités, ms entre deux paquets de pas, ms d'arrêt qui les fait partir, cases par paquet, signes du code, messages/s admis par personne, ms avant de dire « personne », ms d'absence tolérés (coupure brève, présence vide au retour), version du dialogue entre téléphones
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789'; // ni i, l, o, 0, 1 : un code se dicte

export function roomCode(n) { let c = ''; n >>>= 0; for (let i = 0; i < ROOM.CODE; i++) { c += ABC[n % ABC.length]; n = Math.floor(n / ABC.length); } return c; }
roomCode.clean = (t) => { const c = String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12); return c.length >= ROOM.CODE ? c : ''; }; // '' : pas un code

export function openRoom(o) {
  const R = { state: 'join', code: o.code, here: 1, chief: null, walk, step, say, drop, close }, on = o.on || {}, t0 = o.now(), inn = new Set(), rate = new Map(), lost = new Map(), sent = new Set();
  let path = [], last = -1e9, moved = 0, post = 0, ended = false, wait = null, sock = null;
  const card = () => ({ ...o.card, t: t0, v: ROOM.V, ...(o.host ? { h: 1 } : null) }), when = (m) => (m && Number.isFinite(m.t) ? m.t : 9e15);
  const state = (k, why) => { if (R.state === k || ended) return; R.state = k; if (on.state) on.state(k, why || ''); }, end = (k, why) => { state(k, why); close(); };

  sock = openSock({ url: o.url, key: o.key, room: 'isle:' + o.code, id: o.id, WS: o.WS, later: o.later, stop: o.stop, on: { here: seats, cast, down: () => { if (R.state === 'on') state('cut'); }, fail: (why) => end('refused', why), up: () => { if (o.host || R.chief) enter(); } } });
  if (!o.host) wait = o.later(() => { if (!R.chief) end('nobody'); }, ROOM.LOOK);

  function enter() { if (o.look) return; sock.track(card()); state('on'); }
  function seats(here) { // la présence a changé
    const L = [...here].filter((l) => l[0] !== o.id).sort((a, b) => when(a[1]) - when(b[1]) || (a[0] < b[0] ? -1 : 1)), chief = L.find((l) => l[1] && l[1].h === 1), G = L.filter((l) => l[1] && l[1].p && !sent.has(l[0]));
    if (o.host) {
      if (chief && when(chief[1]) < t0) return end('taken'); // deux îles sous le même code : la première ouverte le garde
      const now = new Map(G.slice(0, ROOM.GUESTS)); for (const id of inn) miss(id, !now.has(id), () => out(id));
      for (const [id, m] of now) if (!inn.has(id) && m.v === ROOM.V && inn.size < ROOM.GUESTS) { inn.add(id); if (on.join) on.join(id, m); }
      R.here = 1 + inn.size; return;
    }
    R.here = 1 + G.length; if (R.chief) miss('', !chief, () => end('gone')); if (!chief) return;
    const was = R.chief; R.chief = { id: chief[0], ...chief[1] }; if (chief[1].v !== ROOM.V) return end('old');
    if (!was) { o.stop(wait); if (G.length >= ROOM.GUESTS && !here.has(o.id)) return end('full'); if (on.host) on.host(R.chief); if (!ended) enter(); }
    else if (G.filter((l) => when(l[1]) < t0).length >= ROOM.GUESTS) end('full');
  }
  const out = (id) => { if (!inn.delete(id)) return; R.here = 1 + inn.size; if (on.leave) on.leave(id); };
  function miss(id, gone, f) { if (!gone) { o.stop(lost.get(id)); lost.delete(id); } else if (!lost.has(id)) lost.set(id, o.later(() => { lost.delete(id); f(); }, ROOM.MISS)); } // parti, ou juste coupé ?
  function cast(event, x) { // rien d'un bavard ; l'invité n'écoute que l'hôte (et les mots des autres), l'hôte que ses invités
    if (!x || typeof x !== 'object' || (o.host ? !inn.has(x.i) : event !== 'say' && !(R.chief && x.i === R.chief.id)) || (x.to && x.to !== o.id)) return;
    const s = Math.floor(o.now() / 1000), r = rate.get(x.i) || rate.set(x.i, { w: 0, n: 0 }).get(x.i); if (r.w !== s) { r.w = s; r.n = 0; } if (o.host && ++r.n > ROOM.IN) return;
    if (event === 'bye') return o.host ? out(x.i) : end('gone'); if (on.msg) on.msg(x.i, event, x);
  }
  function drop(id) { if (o.host) { sent.add(id); out(id); } else path = []; } // l'hôte renvoie quelqu'un ; l'invité oublie des pas que l'hôte a refusés
  function walk(x, y, m = 0) { path.push(x, y); post = m; moved = o.now(); if (path.length >= ROOM.CELLS * 2) flush(); }
  function flush() { if (path.length) { say('go', { c: path, m: post }); path = []; last = o.now(); } }
  function step(now) { const ms = o.now(); if (path.length && (now || ms - last >= (ms - moved > ROOM.SETTLE ? ROOM.SETTLE : ROOM.GROUP))) flush(); } // now : un geste suit, il part de la bonne case
  function say(event, x) { return !!sock && R.state === 'on' && sock.send(event, { ...x, i: o.id }); }
  function close() { if (ended) return; say('bye', {}); ended = true; o.stop(wait); for (const h of lost.values()) o.stop(h); if (sock) sock.close(); if (o.host) for (const id of [...inn]) { inn.delete(id); if (on.leave) on.leave(id); } if (/^(join|on|cut)$/.test(R.state)) R.state = 'off'; }
  return R;
}
