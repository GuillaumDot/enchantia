// www/src/lan.js — INetworkAdapter LAN 1–4 : hôte autoritaire, BroadcastChannel (onglets) ou WebRTC DataChannel (Wi-Fi local, SDP manuel).
// Zéro serveur : le signal WebRTC passe par copier-coller / QR (la découverte mDNS native viendra d'un plugin Capacitor).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, dispatchIntent, NPC_STRIDE_64 } from './state.js';
import { saveLocalTlv, loadLocalTlv, resolveSafeSpawn } from './save.js';

const FL = MATH_CAPS.FLAGS, CHECKPOINT_MS = 60000, OFFSETS = [[0, 0], [2, 0], [0, 2], [2, 2]];
const b64 = (u8) => { let r = ''; for (let i = 0; i < u8.length; i += 8192) r += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(r); };
const unb64 = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));

function makeSession(s, role, slot) {
  return { role, slot, s, peers: new Map(), seq: 0, lastBackup: 0, handlers: [], channel: null, rtc: [], closed: false,
    send(msg) { const str = JSON.stringify(msg); if (this.channel) this.channel.postMessage(str); for (const dc of this.rtc) if (dc.readyState === 'open') dc.send(str); },
    on(fn) { this.handlers.push(fn); } };
}

function npcBytes(s, idx) { return b64(new Uint8Array(s.npcBuf, idx * NPC_STRIDE_64, NPC_STRIDE_64)); }

function onHostMessage(sess, msg) {
  const s = sess.s;
  if (msg.k === 'hello' && sess.peers.size < 3) {
    const slot = sess.peers.size + 1, sp = getRespawnSafeOffset(s, slot);
    const idx = dispatchIntent(s, { type: 'spawn', npc: { gridX: sp.x, gridY: sp.y, faction: 0, lanOwner: slot, bitFlags: FL.PLAYER } });
    sess.peers.set(msg.id, { slot, idx });
    s.grid.cap = 36; // 36 chunks partagés (144 Ko)
    syncHostBackup(sess, s, true).then(() => sess.send({ k: 'welcome', to: msg.id, slot, idx }));
  } else if (msg.k === 'intent') {
    const p = sess.peers.get(msg.from);
    if (!p || (msg.intent.idx != null && getNpc(s, msg.intent.idx).lanOwner !== p.slot)) return; // autorité : on ne pilote que son avatar
    dispatchIntent(s, msg.intent);
    sess.send({ k: 'npc', idx: msg.intent.idx ?? p.idx, b: npcBytes(s, msg.intent.idx ?? p.idx), seq: ++sess.seq });
  }
}

async function onClientMessage(sess, msg) {
  if (msg.k === 'welcome' && msg.to === sess.id) { sess.slot = msg.slot; sess.idx = msg.idx; }
  else if (msg.k === 'backup') { const st = await loadLocalTlv(unb64(msg.b)); if (st) { sess.s = st; sess.handlers.forEach((h) => h({ k: 'state', state: st })); } }
  else if (msg.k === 'npc' && sess.s) new Uint8Array(sess.s.npcBuf, msg.idx * NPC_STRIDE_64, NPC_STRIDE_64).set(unb64(msg.b));
  sess.handlers.forEach((h) => h(msg));
}

function wire(sess, onMsg, room) {
  if (typeof BroadcastChannel !== 'undefined') {
    sess.channel = new BroadcastChannel('enchantia-lan-' + room);
    sess.channel.onmessage = (e) => onMsg(sess, JSON.parse(e.data));
  }
}

function rtcPeer(sess, onMsg) {
  const pc = new RTCPeerConnection({ iceServers: [] }); // LAN uniquement : candidats host/mDNS
  const attach = (dc) => { dc.onmessage = (e) => onMsg(sess, JSON.parse(e.data)); sess.rtc.push(dc); };
  pc.ondatachannel = (e) => attach(e.channel);
  const gathered = () => new Promise((r) => { if (pc.iceGatheringState === 'complete') r(); else pc.onicegatheringstatechange = () => pc.iceGatheringState === 'complete' && r(); });
  return { pc, attach, gathered };
}

export function hostLan(s, room = 'local') {
  const sess = makeSession(s, 'host', 0);
  wire(sess, onHostMessage, room);
  sess.createOffer = async () => { // pour un 2e téléphone : offre SDP à transmettre
    const p = rtcPeer(sess, onHostMessage); p.attach(p.pc.createDataChannel('ench'));
    await p.pc.setLocalDescription(await p.pc.createOffer()); await p.gathered();
    sess.pending = p.pc;
    return btoa(JSON.stringify(p.pc.localDescription));
  };
  sess.acceptAnswer = async (code) => { await sess.pending.setRemoteDescription(JSON.parse(atob(code))); };
  sess.timer = setInterval(() => syncHostBackup(sess, s), CHECKPOINT_MS);
  return sess;
}
hostLan.sentenceMs = (bounty) => Math.round((2 + Math.min(6, (bounty | 0) / 20)) * 60000); // LanSentenceScale 2–8 min

export async function joinLan(s, code = 'local') {
  const sess = makeSession(s, 'client', -1);
  sess.id = Array.from(crypto.getRandomValues(new Uint32Array(2)), (v) => v.toString(36)).join(''); // id réseau hors simulation
  if (code.length > 64) {
    const p = rtcPeer(sess, onClientMessage);
    await p.pc.setRemoteDescription(JSON.parse(atob(code)));
    await p.pc.setLocalDescription(await p.pc.createAnswer()); await p.gathered();
    sess.answer = btoa(JSON.stringify(p.pc.localDescription));
    const ready = () => sess.send({ k: 'hello', id: sess.id });
    p.pc.ondatachannel = (e) => { p.attach(e.channel); e.channel.onopen = ready; };
  } else {
    wire(sess, onClientMessage, code);
    sess.send({ k: 'hello', id: sess.id });
  }
  return sess;
}

export function sendLanIntent(sess, intent) {
  if (sess.role === 'host') { const r = dispatchIntent(sess.s, intent); sess.send({ k: 'npc', idx: intent.idx | 0, b: npcBytes(sess.s, intent.idx | 0), seq: ++sess.seq }); return r; }
  sess.send({ k: 'intent', from: sess.id, intent });
  return true;
}

export function tryAtomicTransfer(s, from, to, what) {
  const A = getNpc(s, from), B = getNpc(s, to);
  if (!(A.bitFlags & FL.ALIVE) || !(B.bitFlags & FL.ALIVE)) return { ok: false, reason: 'dead' };
  if (what.copper) {
    const n = what.copper | 0;
    if (n <= 0 || A.copper < n) return { ok: false, reason: 'funds' };
    setNpc(s, from, { copper: A.copper - n }); setNpc(s, to, { copper: B.copper + n });
    return { ok: true };
  }
  const ea = s.ext[from], eb = s.ext[to] || (s.ext[to] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
  const n = what.n | 0 || 1;
  if (!ea || (ea.inv[what.item] | 0) < n) return { ok: false, reason: 'missing' };
  ea.inv[what.item] -= n; eb.inv[what.item] = (eb.inv[what.item] | 0) + n;
  return { ok: true };
}

export function setAlliance(s, a, b, allied) {
  const m = s.alliances || (s.alliances = {}), k = a < b ? `${a}:${b}` : `${b}:${a}`, was = !!m[k];
  m[k] = !!allied;
  if (was && !allied) {
    s.events.push({ t: 'betrayal', a, b, tick: s.tick });
    const A = getNpc(s, a); setNpc(s, a, { esteem: A.esteem - 20, bitFlags: A.bitFlags | FL.HOSTILE });
  }
  return m[k];
}

export function checkBubblePull(s, playerIdxs) {
  const cb = s.combat, pulled = [];
  if (!cb) return pulled;
  const R = MATH_CAPS.BUBBLE_IN_M / MATH_CAPS.CELL_M;
  for (const i of playerIdxs) {
    if (cb.slots.indexOf(i) >= 0 || cb.n >= MATH_CAPS.BUBBLE_SLOTS) continue;
    const n = getNpc(s, i);
    if (Math.abs(n.gridX - cb.cx) <= R * 2 && Math.abs(n.gridY - cb.cy) <= R * 2) { // Auto-Pull
      cb.slots[cb.n] = i; cb.ap[cb.n] = MATH_CAPS.AP_TURN; cb.n++;
      setNpc(s, i, { bitFlags: n.bitFlags | FL.COMBAT, gridX: cb.cx + Math.sign(n.gridX - cb.cx) * Math.min(R, Math.abs(n.gridX - cb.cx)), gridY: cb.cy + Math.sign(n.gridY - cb.cy) * Math.min(R, Math.abs(n.gridY - cb.cy)) });
      pulled.push(i);
    }
  }
  return pulled;
}

export async function syncHostBackup(sess, s, force = false) {
  const now = Date.now();
  if (!force && now - sess.lastBackup < CHECKPOINT_MS) return false;
  sess.lastBackup = now;
  const r = await saveLocalTlv(s);
  sess.send({ k: 'backup', b: b64(r.bytes), size: r.size });
  return r.size;
}

export function getRespawnSafeOffset(s, slot) {
  const host = s.playerIdx >= 0 ? getNpc(s, s.playerIdx) : { gridX: 0, gridY: 0 }, o = OFFSETS[slot & 3];
  return resolveSafeSpawn(s, host.gridX + o[0] * 2, host.gridY + o[1] * 2);
}
