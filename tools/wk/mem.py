#!/usr/bin/env python3
# tools/wk/mem.py — Mémoire réelle du moteur de Safari (WebKitGTK) pendant une vraie partie : le même tour que tools/pw/mem.mjs, mais on pèse
# le PROCESSUS (mémoire physique propre, /proc/PID/smaps_rollup) : tas JavaScriptCore, images, sons et, ici, textures et tampons WebGL (Mesa
# les garde en mémoire vive). C'est ce que l'iPhone compte avant de tuer la page. Dessins sautés (llvmpipe mettrait des secondes par image).
# Usage : /usr/bin/python3.12 tools/wk/mem.py [--stops 6] [--laps 2] [--stay 4] [--root .] [--seed 7] [--port 8768]
# Installer une fois : la ligne apt-get en tête de tools/wk/fight.py. Un arbre témoin : git worktree add /tmp/base origin/main, --root /tmp/base.
import sys, os
if os.environ.get('WK_INNER') != '1':
    os.environ.update(WK_INNER='1', WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS='1', LIBGL_ALWAYS_SOFTWARE='1', NO_PROXY='127.0.0.1,localhost', no_proxy='127.0.0.1,localhost')
    os.execvp('xvfb-run', ['xvfb-run', '-a', '-s', '-screen 0 1280x720x24', sys.executable] + sys.argv)
import json, threading, argparse, time, glob
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import gi
gi.require_version('Gtk', '3.0'); gi.require_version('WebKit2', '4.1')
from gi.repository import Gtk, WebKit2, GLib
ap = argparse.ArgumentParser(); ap.add_argument('--stops', type=int, default=6); ap.add_argument('--laps', type=int, default=2); ap.add_argument('--stay', type=float, default=4)
ap.add_argument('--root', default='.'); ap.add_argument('--seed', type=int, default=7); ap.add_argument('--port', type=int, default=8768); A = ap.parse_args(); ROOT = os.path.abspath(A.root)
MIME = {'.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg'}
class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def do_GET(self):
        p = self.path.split('?')[0]; p = '/index.html' if p == '/' else p; f = os.path.normpath(os.path.join(ROOT, 'www', p.lstrip('/')))
        if not f.startswith(ROOT) or not os.path.isfile(f): self.send_response(404); self.send_header('Content-Length', '0'); self.end_headers(); return
        b = open(f, 'rb').read(); self.send_response(200); self.send_header('Content-Type', MIME.get(os.path.splitext(f)[1], 'application/octet-stream')); self.send_header('Content-Length', str(len(b))); self.end_headers()
        try: self.wfile.write(b)
        except BrokenPipeError: pass
threading.Thread(target=ThreadingHTTPServer(('127.0.0.1', A.port), H).serve_forever, daemon=True).start()
HOOK = r'''globalThis.ENCHANTIA_SEED = %d;
(function () { var AC = window.AudioContext || window.webkitAudioContext; if (AC) { var r = AC.prototype.resume; AC.prototype.resume = function () { var self = this; return Promise.race([r.call(self), new Promise(function (ok) { setTimeout(ok, 500); })]); }; }
  var P = WebGL2RenderingContext.prototype; ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'].forEach(function (k) { P[k] = function () {}; });
  window.__errs = []; window.addEventListener('error', function (e) { __errs.push(e.message); }); window.addEventListener('unhandledrejection', function (e) { __errs.push(String(e.reason && e.reason.message || e.reason)); }); })();''' % A.seed
START = r'''(function () { var W = function (f) { return new Promise(function (ok) { var t = function () { f() ? ok() : setTimeout(t, 200); }; t(); }); }, D = document, zz = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  window.__step = 'titre'; W(function () { return D.getElementById('create'); }).then(function () { return import('/src/main.js'); }).then(function (m) { window.__app = m.appState; return W(function () { return __app.intro; }); })
  .then(function () { D.getElementById('create').click(); return W(function () { return D.getElementById('begin'); }); }).then(function () { D.getElementById('begin').click(); return W(function () { return __app.running && !__app.creating && __app.ctx; }); })
  .then(function () { __app.sceneOff = true; __app.ctx.perf.cool = 1e9; return Promise.all([import('/src/settlement.js'), import('/src/state.js'), import('/src/wake_view.js')]); }).then(function (M) {
    var T = M[0].SETTLEMENTS, k = Math.max(1, Math.floor(T.length / %d)); window.__T = T.filter(function (t, i) { return i %% k === 0; }).slice(0, %d);
    window.__go = function (i) { var t = __T[i], s = __app.state; M[1].setNpc(s, s.playerIdx, { gridX: t.x, gridY: t.y }); __app.ctx.needsResync = true; for (var j = 0; j < 3; j++) M[2].stepWake(__app, 60);
      ['KeyW', 'KeyD', 'KeyS', 'KeyA'].reduce(function (p, c) { return p.then(function () { window.dispatchEvent(new KeyboardEvent('keydown', { code: c })); return zz(%d); }).then(function () { window.dispatchEvent(new KeyboardEvent('keyup', { code: c })); }); }, Promise.resolve()); return t.name || '?'; };
    window.__step = 'partie'; }).catch(function (e) { window.__step = 'ÉCHEC ' + e.message; }); })(); 1''' % (A.stops, A.stops, int(A.stay * 250))
ucm = WebKit2.UserContentManager(); ucm.add_script(WebKit2.UserScript.new(HOOK, WebKit2.UserContentInjectedFrames.ALL_FRAMES, WebKit2.UserScriptInjectionTime.START, None, None))
wdm = WebKit2.WebsiteDataManager.new_ephemeral(); wdm.set_network_proxy_settings(WebKit2.NetworkProxyMode.NO_PROXY, None)
view = WebKit2.WebView(web_context=WebKit2.WebContext.new_with_website_data_manager(wdm), user_content_manager=ucm); st = view.get_settings(); st.set_enable_webgl(True); st.set_enable_webaudio(True); st.set_media_playback_requires_user_gesture(False)
win = Gtk.OffscreenWindow(); win.set_default_size(812, 375); win.add(view); win.show_all(); T0 = time.time(); rows = []; code = [0]
def kids(pid): # le processus web lancé par nous, et lui seul
    out = []
    for d in glob.glob('/proc/[0-9]*/stat'):
        try: v = open(d).read(); name = v[v.index('(') + 1:v.rindex(')')]; pp = int(v[v.rindex(')') + 2:].split()[1]); me = int(v.split()[0])
        except Exception: continue
        if pp == pid: out += [(me, name)] + kids(me)
    return out
def weigh():
    n = 0
    for pid, name in kids(os.getpid()):
        if 'WebProcess' not in name and 'WebKitWeb' not in name: continue
        for l in open('/proc/%d/smaps_rollup' % pid):
            if l.startswith(('Private_Clean', 'Private_Dirty', 'Swap:')): n += int(l.split()[1])
    return n / 1024
def js(c, cb=None):
    def done(v, res, _):
        try: out = v.evaluate_javascript_finish(res).to_string()
        except Exception as e: out = 'échec : %s' % e
        if cb: cb(out)
    view.evaluate_javascript(c, -1, None, None, None, done, None)
def later(ms, f): GLib.timeout_add(ms, lambda: (f(), False)[1])
def note(name): rows.append(weigh()); print('%-24s %5.0f Mo' % (name, rows[-1])); sys.stdout.flush()
def end(): js('JSON.stringify(window.__errs.slice(0, 5))', lambda v: (print('1er tour : +%.0f Mo · tours suivants : +%.0f Mo · erreurs %s' % (rows[min(A.stops, len(rows) - 1)] - rows[0], rows[-1] - rows[min(A.stops, len(rows) - 1)], v)), Gtk.main_quit()))
def tour(k):
    if k >= A.stops * A.laps: return end()
    js('window.__go(%d)' % (k % A.stops), lambda n: later(int(A.stay * 1000) + 300, lambda: (note('tour %d %s' % (k // A.stops + 1, n)), tour(k + 1))))
def ready():
    def back(v):
        if v == 'partie': later(3000, lambda: (note('départ'), tour(0)))
        elif v.startswith('ÉCHEC') or time.time() - T0 > 240: print('départ impossible :', v); code[0] = 1; Gtk.main_quit()
        else: later(1000, ready)
    js('window.__step', back)
def died(*_): print('PROCESSUS WEB TERMINÉ'); code[0] = 3; Gtk.main_quit()
view.connect('web-process-terminated', died); go = [0]
def loaded(v, ev):
    if ev == WebKit2.LoadEvent.FINISHED and not go[0]: go[0] = 1; js(START); ready()
view.connect('load-changed', loaded); view.load_uri('http://127.0.0.1:%d/index.html' % A.port); later(560000, died); Gtk.main(); sys.exit(code[0])
