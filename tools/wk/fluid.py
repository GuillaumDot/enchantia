#!/usr/bin/env python3
# tools/wk/fluid.py — Fluidité dans le moteur de Safari (WebKitGTK) : le héros marche en carré dans une vraie partie, dessins sautés (llvmpipe mettrait
# des secondes par image) ; ce qui est chronométré est le travail du processeur, comme tools/pw/fluid.mjs mais avec JavaScriptCore, le moteur de l'iPhone.
# Donne : travail par image (moyenne, médiane, p95, p99), images longues, part du dessin (scène + ombres), appels WebGL par image, ceux qui bloquent
# (réponse demandée à la carte graphique) et les envois de textures qui coupent une passe. L'horloge de WebKit est arrondie à 1 ms : lire les moyennes.
# Usage : /usr/bin/python3.12 tools/wk/fluid.py [--at 40,52] [--secs 16] [--hour 9] [--tier 0|1|2] [--root .] [--seed 7] [--port 8769] [--gl] [--auto] [--who ['^step|…'] --top 45]
# --auto : la qualité automatique reste libre (gfx_perf.js, gfx_pace.js) ; chaque changement est écrit : seconde, FPS, qualité, netteté, allégé, 30 images, frein.
# Installer une fois : la ligne apt-get en tête de tools/wk/fight.py. Comparer deux arbres : --root (l'un APRÈS l'autre, jamais en même temps).
import sys, os
if os.environ.get('WK_INNER') != '1':
    os.environ.update(WK_INNER='1', WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS='1', LIBGL_ALWAYS_SOFTWARE='1', NO_PROXY='127.0.0.1,localhost', no_proxy='127.0.0.1,localhost')
    os.execvp('xvfb-run', ['xvfb-run', '-a', '-s', '-screen 0 1280x720x24', sys.executable] + sys.argv)
import json, threading, argparse, time, re
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import gi
gi.require_version('Gtk', '3.0'); gi.require_version('WebKit2', '4.1')
from gi.repository import Gtk, WebKit2, GLib
ap = argparse.ArgumentParser(); ap.add_argument('--at', default='40,52'); ap.add_argument('--secs', type=float, default=16); ap.add_argument('--hour', type=float, default=9); ap.add_argument('--tier', type=int, default=-1); ap.add_argument('--warm', type=float, default=8)
ap.add_argument('--root', default='.'); ap.add_argument('--seed', type=int, default=7); ap.add_argument('--port', type=int, default=8769); ap.add_argument('--gl', action='store_true'); ap.add_argument('--auto', action='store_true'); ap.add_argument('--top', type=int, default=45); ap.add_argument('--who', nargs='?', const=r'^(step|update|feed|sync|render|draw|upgrade|simTick|hud|place|postPose|tick|find)', default=''); A = ap.parse_args(); ROOT = os.path.abspath(A.root); PX, PY = A.at.split(',')
MIME = {'.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg'}
def timed(src): # --who : chaque fonction exportée choisie est chronométrée (une enveloppe posée en servant le fichier ; elle garde nom et propriétés)
    return re.sub(r'^(?:export )?function (\w+)\(', lambda m: m.group(0) if not re.search(A.who, m.group(1)) else m.group(0).replace('function ' + m.group(1) + '(', '') + 'function %s(...a) { const F = globalThis.__f, t = performance.now(); try { return %s$i.apply(this, a); } finally { if (F && F.on) { const v = F.t[%r] || (F.t[%r] = [0, 0, 0]), d = performance.now() - t; v[0] += d; v[1]++; if (d > v[2]) v[2] = d; } } }\nfunction %s$i(' % ((m.group(1),) * 5), src, flags=re.M)
class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def do_GET(self):
        p = self.path.split('?')[0]; p = '/index.html' if p == '/' else p; f = os.path.normpath(os.path.join(ROOT, 'www', p.lstrip('/')))
        if not f.startswith(ROOT) or not os.path.isfile(f): self.send_response(404); self.send_header('Content-Length', '0'); self.end_headers(); return
        b = open(f, 'rb').read(); b = timed(b.decode()).encode() if A.who and '/src/' in p else b; self.send_response(200); self.send_header('Content-Type', MIME.get(os.path.splitext(f)[1], 'application/octet-stream')); self.send_header('Content-Length', str(len(b))); self.end_headers()
        try: self.wfile.write(b)
        except (BrokenPipeError, ConnectionResetError): pass
threading.Thread(target=ThreadingHTTPServer(('127.0.0.1', A.port), H).serve_forever, daemon=True).start()
HOOK = r'''globalThis.ENCHANTIA_SEED = %d; window.__f = { on: 0, w: [], g: [], d: 0, dr: [], n: 0, k: {}, cut: 0, t: {} };
(function () { var AC = window.AudioContext || window.webkitAudioContext; if (AC) { var r = AC.prototype.resume; AC.prototype.resume = function () { var self = this; return Promise.race([r.call(self), new Promise(function (ok) { setTimeout(ok, 500); })]); }; }
  var F = window.__f, P = WebGL2RenderingContext.prototype; ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'].forEach(function (k) { P[k] = function () { if (F.on) F.n++; }; });
  if (%s) { var pass = 0; Object.getOwnPropertyNames(P).forEach(function (k) { var d = Object.getOwnPropertyDescriptor(P, k); if (typeof d.value !== 'function' || k === 'constructor') return; var o = P[k]; P[k] = function () { if (F.on) { F.k[k] = (F.k[k] || 0) + 1; if (k === 'bindFramebuffer' || k === 'clear') pass = 0; else if (/^draw/.test(k)) pass = 1; else if (pass && /^(texSub|texImage|bufferSub|bufferData)/.test(k)) { F.cut++; pass = 0; } } return o.apply(this, arguments); }; }); }
  var raf = window.requestAnimationFrame.bind(window), last = 0; window.requestAnimationFrame = function (cb) { return raf(function (t) { var a = performance.now(); F.d = 0; cb(t); if (F.on) { F.w.push(performance.now() - a); F.dr.push(F.d); if (last) F.g.push(a - last); last = a; } }); };
  window.__errs = []; window.addEventListener('error', function (e) { __errs.push(e.message); }); window.addEventListener('unhandledrejection', function (e) { __errs.push(String(e.reason && e.reason.message || e.reason)); }); })();''' % (A.seed, 'true' if A.gl else 'false')
START = r'''(function () { var W = function (f) { return new Promise(function (ok) { var t = function () { f() ? ok() : setTimeout(t, 200); }; t(); }); }, D = document, zz = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  window.__step = 'titre'; W(function () { return D.getElementById('create'); }).then(function () { return import('/src/main.js'); }).then(function (m) { window.__app = m.appState; return W(function () { return __app.intro; }); })
  .then(function () { D.getElementById('create').click(); return W(function () { return D.getElementById('begin'); }); }).then(function () { D.getElementById('begin').click(); return W(function () { return __app.running && !__app.creating && __app.ctx; }); })
  .then(function () { __app.sceneOff = true; return Promise.all([import('/src/state.js'), import('/src/wake_view.js')]); }).then(function (M) {
    var s = __app.state, c = __app.ctx, tier = %d; if (tier >= 0) { __app.setQuality(tier); } if (%s) { var t0 = performance.now(), was = ''; setInterval(function () { var p = c.perf, k = ['Tier ' + c.tier, Math.round(p.scale * 100) + ' %%', c.lean ? 'allégé' : '', c.pace ? '30 images tenues' : '', p.pc ? p.pc.why : ''].filter(Boolean).join(' · '); if (k !== was) { was = k; (__f.a = __f.a || []).push(Math.round((performance.now() - t0) / 1000) + ' s · ' + Math.round(p.fps) + ' FPS · ' + (p.pc ? p.pc.ms.toFixed(1) + ' ms · ' : '') + k); } }, 500); } else { c.perf.cool = 1e9; c.perf.lock = true; } // sinon : même qualité d'un bout à l'autre
    M[0].setNpc(s, s.playerIdx, { gridX: %s, gridY: %s }); s.minute = %d; c.needsResync = true; var o = c.renderer.render; c.renderer.render = function (a, b) { var t = performance.now(); o.call(c.renderer, a, b); __f.d += performance.now() - t; };
    var sc = c.scene, um = sc.updateMatrixWorld, rb = c.renderer.renderBufferDirect; if (%s) { sc.updateMatrixWorld = function (f) { var t = performance.now(); um.call(sc, f); __f.mw = (__f.mw || 0) + (__f.on ? performance.now() - t : 0); }; c.renderer.renderBufferDirect = function (a, b, d, e, f, g) { var t = performance.now(); rb.call(c.renderer, a, b, d, e, f, g); __f.rb = (__f.rb || 0) + (__f.on ? performance.now() - t : 0); }; }
    var sh = c.renderer.shadowMap, so = sh.render; sh.render = function (a, b, d) { var t = performance.now(); so.call(sh, a, b, d); __f.sh = (__f.sh || 0) + (__f.on ? performance.now() - t : 0); };
    return zz(%d).then(function () { for (var j = 0; j < 3; j++) M[1].stepWake(__app, 60); return zz(300); }); })
  .then(function () { __f.on = 1; var L = ['KeyW', 'KeyD', 'KeyS', 'KeyA']; return L.concat(L).reduce(function (p, c) { return p.then(function () { window.dispatchEvent(new KeyboardEvent('keydown', { code: c })); return zz(%d); }).then(function () { window.dispatchEvent(new KeyboardEvent('keyup', { code: c })); }); }, Promise.resolve()); })
  .then(function () { __f.on = 0; window.__step = 'fini'; }).catch(function (e) { window.__step = 'ÉCHEC ' + e.message; }); })(); 1''' % (A.tier, 'true' if A.auto else 'false', PX, PY, int(A.hour * 60), 'true' if A.who else 'false', int(A.warm * 1000), int(A.secs * 125))
ucm = WebKit2.UserContentManager(); ucm.add_script(WebKit2.UserScript.new(HOOK, WebKit2.UserContentInjectedFrames.ALL_FRAMES, WebKit2.UserScriptInjectionTime.START, None, None))
wdm = WebKit2.WebsiteDataManager.new_ephemeral(); wdm.set_network_proxy_settings(WebKit2.NetworkProxyMode.NO_PROXY, None)
view = WebKit2.WebView(web_context=WebKit2.WebContext.new_with_website_data_manager(wdm), user_content_manager=ucm); st = view.get_settings(); st.set_enable_webgl(True); st.set_enable_webaudio(True); st.set_media_playback_requires_user_gesture(False)
win = Gtk.OffscreenWindow(); win.set_default_size(812, 375); win.add(view); win.show_all(); T0 = time.time(); code = [0]
def js(c, cb=None):
    def done(v, res, _):
        try: out = v.evaluate_javascript_finish(res).to_string()
        except Exception as e: out = 'échec : %s' % e
        if cb: cb(out)
    view.evaluate_javascript(c, -1, None, None, None, done, None)
def later(ms, f): GLib.timeout_add(ms, lambda: (f(), False)[1])
def q(a, p): a = sorted(a); return a[min(len(a) - 1, int(len(a) * p))] if a else 0
def report(v):
    F = json.loads(v); w, n = F['w'], max(1, len(F['w'])); m = sum(w) / n
    print('%d images · Tier %s · travail par image : moyenne %.2f ms · médiane %.0f · p95 %.0f · p99 %.0f · pire %.0f · plus de 16 ms : %d' % (n, F['tier'], m, q(w, .5), q(w, .95), q(w, .99), max(w or [0]), sum(1 for x in w if x > 16)))
    print('   dont dessin %.2f ms (ombres %.2f) · le reste %.2f ms · %d dessins par image · écart entre images : médiane %.0f · p95 %.0f · plus de 25 ms : %d' % (sum(F['dr']) / n, F.get('sh', 0) / n, m - sum(F['dr']) / n, F['n'] / n, q(F['g'], .5), q(F['g'], .95), sum(1 for x in F['g'] if x > 25)))
    if A.gl: L = sorted(F['k'].items(), key=lambda x: -x[1]); print('   appels WebGL par image : %d · ' % (sum(F['k'].values()) / n) + ' · '.join('%s %.1f' % (k, c / n) for k, c in L[:14])); print('   passes coupées par un envoi : %.1f par image · appels qui attendent la carte graphique : ' % (F['cut'] / n) + (' · '.join('%s %d' % (k, c) for k, c in L if k.startswith(('get', 'is', 'check', 'clientWait', 'readPixels', 'finish'))) or 'aucun'))
    if A.who:
        print('   dans le dessin : matrices %.2f ms · appels de dessin (scène et ombres) %.2f ms · tri, visibilité, lumières : le reste' % (F.get('mw', 0) / n, F.get('rb', 0) / n))
        for k, v in sorted(F['t'].items(), key=lambda x: -x[1][0])[:A.top]: print('%8.2f ms par image · %6.1f appels · pire %4.0f ms  %s' % (v[0] / n, v[1] / n, v[2], k))
    for a in F.get('a', []): print('  ', a)
    if F['errs']: print('erreurs', F['errs'])
    Gtk.main_quit()
def ready():
    def back(v):
        if v == 'fini': js('JSON.stringify(Object.assign({ tier: __app.ctx.tier, errs: __errs.slice(0, 5) }, __f))', report)
        elif v.startswith('ÉCHEC') or time.time() - T0 > 240: print('départ impossible :', v); code[0] = 1; Gtk.main_quit()
        else: later(500, ready)
    js('window.__step', back)
def died(*_): print('PROCESSUS WEB TERMINÉ'); code[0] = 3; Gtk.main_quit()
view.connect('web-process-terminated', died); go = [0]
def loaded(v, ev):
    if ev == WebKit2.LoadEvent.FINISHED and not go[0]: go[0] = 1; js(START); ready()
view.connect('load-changed', loaded); view.load_uri('http://127.0.0.1:%d/index.html' % A.port); later(300000, died); Gtk.main(); sys.exit(code[0])
