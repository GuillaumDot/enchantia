#!/usr/bin/env python3
# tools/wk/fight.py — Le combat de tools/pw/fight.mjs rejoué dans WebKitGTK (le moteur de Safari, donc de l'iPhone) : une erreur que
# seul Safari lève (message « Attempted to assign to readonly property. ») s'y voit avec sa pile JavaScriptCore (fonction@fichier:ligne).
# Usage : /usr/bin/python3.12 tools/wk/fight.py [--secs 300] [--beast 2] [--allies 2] [--crit] [--at 32,56] [--root .] [--iphone]
#   --iphone : agent d'iPhone (iOS 18) et pas de navigator.vibrate : le jeu prend alors ses chemins propres à l'iPhone (haptique par interrupteur)
#   --known : le héros sait le nom de ses compagnons (le cas de l'iPhone : un compagnon connu plantait à chaque coup, ext.kn)
#   --ui : tours joués au doigt (événements pointeur sur le canvas, boutons du combat, appui long, dégainer) : fight_page.poke()
# Installer une fois : apt-get install -y --no-install-recommends gir1.2-webkit2-4.1 python3-gi gir1.2-gtk-3.0 libgl1-mesa-dri xvfb xauth
# (python3-gi suit le python3 du système : /usr/bin/python3.12, pas celui de /usr/local). Graine 7 posée avant le chargement.
# Rend 2 si la page a levé une erreur. Scénario commun avec Chromium : tools/lib/fight_page.js.
import sys, os
if os.environ.get('WK_INNER') != '1': # écran virtuel, sans bac à sable (conteneur) ni mandataire pour 127.0.0.1
    os.environ.update(WK_INNER='1', WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS='1', LIBGL_ALWAYS_SOFTWARE='1', NO_PROXY='127.0.0.1,localhost', no_proxy='127.0.0.1,localhost')
    os.execvp('xvfb-run', ['xvfb-run', '-a', '-s', '-screen 0 1280x720x24', sys.executable] + sys.argv)
import json, threading, argparse, time
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
try:
    import gi
    gi.require_version('Gtk', '3.0'); gi.require_version('WebKit2', '4.1')
    from gi.repository import Gtk, WebKit2, GLib
except Exception as e:
    sys.exit('WebKitGTK introuvable (%s) : voir la ligne apt-get en tête de ce fichier, et lancer avec le python3 du système' % e)

ap = argparse.ArgumentParser(); ap.add_argument('--secs', type=float, default=300); ap.add_argument('--beast', type=int, default=2); ap.add_argument('--allies', type=int, default=2)
ap.add_argument('--crit', action='store_true'); ap.add_argument('--at', default='32,56'); ap.add_argument('--root', default='.'); ap.add_argument('--port', type=int, default=8766); ap.add_argument('--seed', type=int, default=7); ap.add_argument('--iphone', action='store_true'); ap.add_argument('--ui', action='store_true'); ap.add_argument('--known', action='store_true')
A = ap.parse_args(); ROOT = os.path.abspath(A.root); HERE = os.path.dirname(os.path.abspath(__file__))
KIT = open(os.path.join(HERE, '..', 'lib', 'fight_page.js'), encoding='utf-8').read()
MIME = {'.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.txt': 'text/plain', '.svg': 'image/svg+xml', '.wasm': 'application/wasm'}
logs, errs, T0 = [], {}, [time.time()]

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def do_GET(self):
        p = self.path.split('?')[0]; p = '/index.html' if p == '/' else p; f = os.path.normpath(os.path.join(ROOT, 'www', p.lstrip('/')))
        if not f.startswith(ROOT) or not os.path.isfile(f): self.send_response(404); self.send_header('Content-Length', '0'); self.end_headers(); return
        b = open(f, 'rb').read(); self.send_response(200); self.send_header('Content-Type', MIME.get(os.path.splitext(f)[1], 'application/octet-stream'))
        self.send_header('Content-Length', str(len(b))); self.send_header('Cache-Control', 'no-cache'); self.end_headers(); self.wfile.write(b)
srv = ThreadingHTTPServer(('127.0.0.1', A.port), H); threading.Thread(target=srv.serve_forever, daemon=True).start()

IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
HOOK = (r'''try { delete Navigator.prototype.vibrate; } catch (e) {}''' if A.iphone else '') + r'''
globalThis.ENCHANTIA_SEED = %d;
(function () { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; var r = AC.prototype.resume; // sans carte son (xvfb), resume() ne rend jamais la main : main.js attendrait le son pour lancer la partie
  AC.prototype.resume = function () { var self = this; return Promise.race([r.call(self), new Promise(function (ok) { setTimeout(ok, 500); })]); }; })();
(function () { var send = function (k, m) { try { window.webkit.messageHandlers.log.postMessage(k + '\u0001' + m); } catch (e) {} };
  window.addEventListener('error', function (e) { send('ERREUR', (e.message || '?') + '\u0001' + ((e.error && e.error.stack) || (e.filename + ':' + e.lineno))); }, true);
  window.addEventListener('unhandledrejection', function (e) { var r = e.reason; send('REJET', ((r && r.message) || String(r)) + '\u0001' + ((r && r.stack) || '')); });
  var o = console.error; console.error = function () { send('console.error', Array.prototype.map.call(arguments, function (x) { return (x && x.message) || String(x); }).join(' ') + '\u0001' + Array.prototype.map.call(arguments, function (x) { return (x && x.stack) || ''; }).join(' ')); return o.apply(console, arguments); };
})();''' % A.seed

def got(m, r):
    v = r.get_js_value().to_string().split('\u0001'); kind, msg, stack = (v + ['', ''])[:3]
    logs.append('%5.0f s  %s %s' % (time.time() - T0[0], kind, msg[:200])); print(logs[-1]); sys.stdout.flush()
    if kind in ('ERREUR', 'REJET', 'console.error') and msg not in errs: errs[msg] = stack
ucm = WebKit2.UserContentManager(); ucm.register_script_message_handler('log'); ucm.connect('script-message-received::log', got)
ucm.add_script(WebKit2.UserScript.new(HOOK, WebKit2.UserContentInjectedFrames.ALL_FRAMES, WebKit2.UserScriptInjectionTime.START, None, None))
wdm = WebKit2.WebsiteDataManager.new_ephemeral()
try: wdm.set_network_proxy_settings(WebKit2.NetworkProxyMode.NO_PROXY, None)
except Exception as e: print('proxy :', e)
view = WebKit2.WebView(web_context=WebKit2.WebContext.new_with_website_data_manager(wdm), user_content_manager=ucm)
st = view.get_settings(); st.set_enable_webgl(True); st.set_enable_webaudio(True); st.set_enable_write_console_messages_to_stdout(False)
st.set_media_playback_requires_user_gesture(False)
if A.iphone: st.set_user_agent(IPHONE) # sinon main.js attend le déblocage du son (un vrai toucher) avant de lancer la partie
win = Gtk.OffscreenWindow(); win.set_default_size(844, 390); win.add(view); win.show_all()
view.connect('web-process-terminated', lambda v, why: (logs.append('PROCESSUS WEB TERMINÉ %s' % why), finish()))

def js(code, cb=None):
    def done(v, res, _):
        try: out = v.evaluate_javascript_finish(res).to_string()
        except Exception as e: out = 'échec : %s' % e
        if cb: cb(out)
    view.evaluate_javascript(code, -1, None, None, None, done, None)
def probe(): # toutes les 30 s : où en est la page (titre, création, partie)
    js('JSON.stringify({ t: Math.round(performance.now() / 1000), create: !!document.getElementById("create"), begin: !!document.getElementById("begin"), app: !!window.__app, run: !!(window.__app && window.__app.running), ctx: !!(window.__app && window.__app.ctx), creating: !!(window.__app && window.__app.creating), combat: !!(window.__app && window.__app.state && window.__app.state.combat), audio: (window.__app && window.__app.ctx && window.__app.ctx.audio && window.__app.ctx.audio.state) || "" })', lambda v: (print('état :', v), sys.stdout.flush()))
    GLib.timeout_add(30000, lambda: (probe(), False)[1])
def wait(var, cb, limit=600, t=None):
    t = t or time.time()
    def back(v):
        if v not in ('undefined', 'null', '') and not v.startswith('échec') or time.time() - t > limit: cb(v)
        else: GLib.timeout_add(1000, lambda: (wait(var, cb, limit, t), False)[1])
    js('window.%s' % var, back)
def call(expr, cb):  # promesse de la page -> window.__r, puis cb(valeur)
    js('window.__r = undefined; Promise.resolve().then(function () { return %s; }).then(function (v) { window.__r = String(v); }, function (e) { window.__r = "ÉCHEC " + (e && e.message); }); 1' % expr, lambda _: wait('__r', cb))
def finish(*_):
    def out(v):
        print('bilan :', v)
        for k, s in errs.items(): print('--- erreur : %s\n%s' % (k, s))
        print('journal (fin) :'); [print('  ', l) for l in logs[-15:]]; sys.stdout.flush(); Gtk.main_quit()
    js('window.__fightKit ? window.__fightKit.sum() : "pas de partie"', out)
def loop():
    if time.time() - T0[0] > A.secs: return finish()
    act = 'poke()' if A.ui else 'play()'; fresh = '(window.__fightKit.wield(), new Promise(function (r) { setTimeout(r, 3000); })).then(function () { return window.__fightKit.spawn(); })' if A.ui else 'window.__fightKit.spawn()'
    js('window.__app && window.__app.state && window.__app.state.combat ? 1 : 0', lambda c: call('window.__fightKit.' + act if c == '1' else fresh, lambda _: GLib.timeout_add(400 if A.ui else 700, lambda: (loop(), False)[1])))
def started(v):
    print('départ :', v, '(%.0f s)' % (time.time() - T0[0])); sys.stdout.flush()
    if not v.startswith('partie'): return finish()
    o = {'at': [int(x) for x in A.at.split(',')], 'beast': A.beast, 'allies': A.allies, 'crit': A.crit, 'known': A.known}
    snd = 'import("./src/native_bridge.js").then(function (m) { return Promise.race([m.unlockAudio(), new Promise(function (r) { setTimeout(r, 2000); })]); }).then(function (c) { return c ? c.state : "aucun"; })'
    call('window.__fightKit.setup(%s)' % json.dumps(o), lambda _: call(snd, lambda v: (print('son :', v), sys.stdout.flush(), GLib.timeout_add(15000, lambda: (loop(), False)[1]))))
def loaded(v, ev):
    if ev != WebKit2.LoadEvent.FINISHED or getattr(loaded, 'done', 0): return
    loaded.done = 1; js(KIT, lambda _: call('window.__fightKit.start()', started))
view.connect('load-changed', loaded)
GLib.timeout_add(int((A.secs + 900) * 1000), lambda: (print('délai de garde'), finish(), False)[2])
view.load_uri('http://127.0.0.1:%d/index.html' % A.port); GLib.timeout_add(30000, lambda: (probe(), False)[1]); Gtk.main()
sys.exit(2 if errs else 0)
