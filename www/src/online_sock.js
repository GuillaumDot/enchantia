// www/src/online_sock.js — Un salon Supabase Realtime sur un simple WebSocket (pur : le WebSocket et l'horloge sont donnés par l'appelant,
// donc jouable sous Node). Aucune bibliothèque : le protocole Phoenix en JSON tient dans cette page. Un salon = un canal privé
// « isle:… » : les règles d'accès (server/isle.sql) n'ouvrent que ces noms-là, en diffusion et en présence. Rien n'est écrit en base.
//   openSock({ url, key, room, id, WS, later, stop, on }) -> { send(event, x), track(fiche), close(), up, state }
//     on.up()              le canal est ouvert (et rouvert après une coupure)      on.here(Map id -> fiche)   qui est là, à chaque changement
//     on.cast(event, x)    message d'un autre                                      on.down(why)              coupé : la reprise se fait seule
//     on.fail(why)         refusé pour de bon (accès, salon plein du serveur)
// Limites du plan gratuit : 200 connexions, 100 messages/s, 5 présences par client et par 30 s ; online_room.js espace ses envois.
export const SOCK = Object.freeze({ BEAT: 20000, JOIN: 9000, WAIT: [1000, 2000, 5000, 10000], TRIES: 3, MAX: 40000 }); // ms : battement, délai d'entrée, reprises ; refus de suite avant d'abandonner ; signes au plus d'un message reçu

const DENIED = /unauthorized|not have permission|forbidden|invalid.*(key|jwt)|disabled/i;

export function openSock(o) {
  const topic = 'realtime:' + o.room, here = new Map(), S = { up: false, state: 'off', send, track, close, here };
  let ws = null, ref = 0, join = '', tries = 0, bad = 0, beat = null, wait = null, late = null, pend = '', gone = false;

  const raw = (t, event, payload, j) => { if (!ws || ws.readyState !== 1) return false; ws.send(JSON.stringify({ topic: t, event, payload, ref: String(++ref), join_ref: j || null })); return true; };
  function send(event, x) { return S.up && raw(topic, 'broadcast', { type: 'broadcast', event, payload: x }, join); }
  function track(x) { return S.up && raw(topic, 'presence', { type: 'presence', event: 'track', payload: x }, join); }

  function open() {
    S.state = 'open'; let w; try { w = new o.WS(`${o.url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(o.key)}&vsn=1.0.0`); } catch (e) { return drop('socket'); }
    ws = w; w.onopen = () => { if (w === ws) enter(); }; w.onmessage = (e) => { if (w === ws) read(e.data); };
    w.onclose = () => { if (w === ws) drop('closed'); }; w.onerror = () => {}; // onclose suit toujours
    late = o.later(() => { if (w === ws && !S.up) drop('slow'); }, SOCK.JOIN);
  }
  function enter() {
    S.state = 'join'; raw(topic, 'phx_join', { config: { broadcast: { ack: false, self: false }, presence: { enabled: true, key: o.id }, private: true } }, join = String(ref + 1));
    const tick = () => { if (pend) return drop('silent'); raw('phoenix', 'heartbeat', {}); pend = String(ref); beat = o.later(tick, SOCK.BEAT); }; pend = ''; beat = o.later(tick, SOCK.BEAT); // un battement resté sans réponse : la ligne est morte
  }
  function read(data) {
    if (typeof data !== 'string' || data.length > SOCK.MAX) return; let m; try { m = openSock.read(data); } catch (e) { return; }
    if (!m || typeof m !== 'object') return; const p = m.payload || {};
    if (m.topic === 'phoenix') { if (m.ref === pend) pend = ''; return; }
    if (m.topic !== topic) return;
    if (m.event === 'phx_reply' && m.ref === join) return p.status === 'ok' ? joined() : refused(String((p.response && p.response.reason) || 'refus'));
    if (m.event === 'phx_error' || m.event === 'phx_close') return drop(m.event);
    if (m.event === 'system' && p.status === 'error') return refused(String(p.message || 'refus'));
    if (m.event === 'presence_state') { here.clear(); add(p); return tell(); }
    if (m.event === 'presence_diff') { for (const k in p.leaves || {}) if (!(p.joins || {})[k]) here.delete(k); add(p.joins || {}); return tell(); }
    if (m.event === 'broadcast' && typeof p.event === 'string' && o.on.cast) o.on.cast(p.event, p.payload);
  }
  const add = (l) => { for (const k of Object.keys(l).slice(0, 64)) { const a = l[k] && l[k].metas; if (Array.isArray(a) && a.length) here.set(k, a[a.length - 1]); } }; // un même joueur deux fois (reprise en cours) : sa fiche la plus fraîche
  const tell = () => { if (o.on.here) o.on.here(here); };
  function joined() { S.up = true; S.state = 'on'; tries = bad = 0; o.stop(late); if (o.on.up) o.on.up(); }
  function refused(why) { if (DENIED.test(why) || ++bad >= SOCK.TRIES) { close(); S.state = 'refused'; if (o.on.fail) o.on.fail(why); } else drop(why); }
  function shut() { o.stop(beat); o.stop(late); const w = ws; ws = null; S.up = false; here.clear(); if (w) { w.onopen = w.onmessage = w.onclose = null; try { w.close(); } catch (e) { /* déjà fermé */ } } }
  function drop(why) { if (gone) return; const was = S.up; shut(); S.state = 'wait'; o.stop(wait); wait = o.later(open, SOCK.WAIT[Math.min(tries++, SOCK.WAIT.length - 1)]); if (o.on.down) o.on.down(why, was); }
  function close() { if (gone) return; gone = true; if (S.up) raw(topic, 'phx_leave', {}, join); shut(); o.stop(wait); S.state = 'off'; }

  open(); return S;
}
// Ce qui vient d'un autre téléphone n'est que du texte : ni balise (des noms passent par innerHTML), ni prototype.
openSock.read = (t) => JSON.parse(t, (k, v) => (k === '__proto__' ? undefined : typeof v === 'string' && /[<>]/.test(v) ? v.replace(/[<>]/g, '') : v));
