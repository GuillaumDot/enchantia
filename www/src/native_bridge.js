// www/src/native_bridge.js — IAudioEngine + pont natif (Capacitor si présent, sinon Web).
import { SOUND_MANIFEST } from './data_world.js';

const cap = () => (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.Plugins) || null;
let audioCtx = null, master = null, hapticsOn = true;
const buffers = new Map();

export async function hapticTap(style = 'light') {
  if (!hapticsOn) return false;
  const p = cap();
  try {
    if (p && p.Haptics) { await p.Haptics.impact({ style: style.toUpperCase() }); return true; }
    if (typeof navigator !== 'undefined' && navigator.vibrate) { navigator.vibrate(style === 'heavy' ? 25 : 10); return true; }
    if (tick()) { if (style === 'heavy') setTimeout(tick, 60); return true; } // Safari iOS 18+ : pas de navigator.vibrate, mais un interrupteur natif « tique »
  } catch (e) { /* silencieux : haptique optionnelle */ }
  return false;
}
hapticTap.enable = (on) => { hapticsOn = !!on; };
let sw = null; // <label><input type=checkbox switch></label> caché : basculer l'interrupteur déclenche le moteur haptique d'iOS (18 et +)
function tick() {
  if (typeof document === 'undefined' || !/iP(hone|ad|od)/.test(navigator.userAgent || '')) return false;
  if (!sw) { sw = document.createElement('label'); const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); sw.appendChild(i); sw.style.cssText = 'position:fixed;left:-99px;top:0;opacity:0;pointer-events:none'; sw.setAttribute('aria-hidden', 'true'); document.body.appendChild(sw); }
  sw.click(); return true;
}

export async function lockLandscape() {
  const p = cap();
  try {
    if (p && p.ScreenOrientation) { await p.ScreenOrientation.lock({ orientation: 'landscape' }); return true; }
    if (screen.orientation && screen.orientation.lock) { await screen.orientation.lock('landscape'); return true; }
  } catch (e) { /* Safari iOS refuse hors plein écran : le CSS gère le mode portrait */ }
  return false;
}

export async function unlockAudio() {
  if (audioCtx) { if (audioCtx.state !== 'running') await audioCtx.resume(); return audioCtx; }
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { /* Safari < 16.4 */ } // se mêle à la musique du téléphone, respecte le bouton silencieux
  audioCtx = new AC();
  master = audioCtx.createGain(); master.gain.value = 0.6; master.connect(audioCtx.destination);
  const b = audioCtx.createBuffer(1, 1, 22050), src = audioCtx.createBufferSource();
  src.buffer = b; src.connect(master); src.start(0);
  if (audioCtx.state !== 'running') await audioCtx.resume();
  return audioCtx;
}
// iPhone : un contexte audio ne démarre, et ne repart après une interruption (appel, autre appli, écran verrouillé), que pendant un geste.
// Un toucher relâché, un clic ou une touche compte ; un doigt posé (pointerdown, touchstart) non. Hors d'un geste, resume() ne rend
// jamais la main : ne pas l'attendre. off : son coupé dans les Réglages (audio.js unlock.sound), aucun geste ne le relance.
unlockAudio.off = false;
unlockAudio.wake = (c = audioCtx) => { // relance un contexte arrêté, sans attendre ; true s'il a fallu le relancer
  if (!c || unlockAudio.off || c.state === 'running' || c.state === 'closed') return false;
  c.resume().catch(() => {}); return true;
};
const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'], armed = new WeakSet();
unlockAudio.arm = (w = typeof window !== 'undefined' ? window : null) => { // dès le titre : le premier geste crée le contexte, chaque geste le relance tant qu'il se tait
  if (!w || armed.has(w)) return false; armed.add(w);
  const on = () => { if (unlockAudio.off) return; if (audioCtx) unlockAudio.wake(); else unlockAudio().catch(() => {}); };
  for (const k of GESTURES) w.addEventListener(k, on, { capture: true, passive: true });
  return true;
};

function synth(def) {
  return function play(vol = 1) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const t = audioCtx.currentTime, o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = def.type; o.frequency.setValueAtTime(def.freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, def.freq * 0.6), t + def.dur);
    g.gain.setValueAtTime(def.vol * vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + def.dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + def.dur + 0.02);
  };
}

export function resolveSoundAsset(key) {
  const def = SOUND_MANIFEST[key];
  if (!def) return () => {};
  if (buffers.has(key)) return buffers.get(key);
  let fn = synth(def.synth);
  if (def.url && audioCtx) {
    fetch(def.url).then((r) => r.arrayBuffer()).then((ab) => audioCtx.decodeAudioData(ab)).then((buf) => {
      buffers.set(key, (vol = 1) => {
        const s = audioCtx.createBufferSource(), g = audioCtx.createGain();
        s.buffer = buf; g.gain.value = vol; s.connect(g); g.connect(master); s.start();
      });
    }).catch(() => {});
  }
  buffers.set(key, fn);
  return fn;
}

export async function requestPersistentStorage() {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
      const already = navigator.storage.persisted ? await navigator.storage.persisted() : false;
      return already || await navigator.storage.persist();
    }
  } catch (e) { /* non supporté */ }
  return false;
}

// Zéro compte avant le Pont Unique de Zone 5 : ces appels ne sont faits qu'au passage du pont.
export async function signInApple() {
  const p = cap();
  if (!p || !p.SignInWithApple) return { ok: false, reason: 'unavailable' };
  try {
    const r = await p.SignInWithApple.authorize({ scopes: 'email' });
    const token = r && r.response && r.response.identityToken;
    if (token) localStorage.setItem('enchantia.bridgeToken', token);
    return { ok: !!token, token };
  } catch (e) { return { ok: false, reason: String(e && e.message || e) }; }
}

export async function deleteCloudAccount(endpoint) {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('enchantia.bridgeToken') : null;
  if (!token) return { ok: true, local: true };
  try {
    if (endpoint) {
      const r = await fetch(endpoint + '/account', { method: 'DELETE', headers: { authorization: 'Bearer ' + token } });
      if (!r.ok) return { ok: false, status: r.status };
    }
    localStorage.removeItem('enchantia.bridgeToken');
    return { ok: true };
  } catch (e) { return { ok: false, reason: 'offline' }; }
}
