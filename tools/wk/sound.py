#!/usr/bin/env python3
# tools/wk/sound.py — Le son se lance-t-il sur iPhone ? Ouvre le jeu dans WebKitGTK (le moteur de Safari) avec la règle de l'iPhone :
# un AudioContext ne joue que s'il est créé ou relancé pendant un geste de l'utilisateur (activation passagère de la page). Les touchers
# sont de vrais clics de souris (xdotool sur une vraie fenêtre de l'écran virtuel), donc de vrais gestes pour WebKit.
# Usage : /usr/bin/python3.12 tools/wk/sound.py [--root .] [--tap create|resume] [--taps 1] [--away 4] [--secs 20] [--desktop] [--seed 7]
#   --tap create : toucher le titre, puis « Se laisser rêver » et « S'éveiller » ; resume : toucher le titre, puis « Reprendre » (partie écrite d'abord, comme upgrade.py seed)
#   --taps N     : N touchers de plus sur le jeu après le départ, comme un joueur qui joue
#   --away S     : avant ces touchers, la fenêtre se cache S secondes (le joueur passe dans une autre appli) puis revient
#   --fake       : les touchers du titre et du volet sont des clics de script hors de tout geste (« nouvelle vie » qui recharge la page)
#   --desktop    : sans la règle du geste (Chromium, ordinateur), pour comparer
# Bilan : état du contexte audio, sons lancés (et lancés contexte en marche), crête de sortie (dB) et quarts de seconde audibles
# (> -50 dB), journal des états. Rend 1 si le contexte ne tourne pas.
# Installer une fois : apt-get install -y --no-install-recommends gir1.2-webkit2-4.1 python3-gi gir1.2-gtk-3.0 libgl1-mesa-dri xvfb xauth pulseaudio xdotool
# puis `pulseaudio -D --exit-idle-time=-1` : sans sortie son (conteneur), WebKit ne fait jamais tourner un AudioContext.
import sys, os
if os.environ.get('WK_INNER') != '1': # écran virtuel, sans bac à sable (conteneur) ni mandataire pour 127.0.0.1
    os.environ.update(WK_INNER='1', WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS='1', LIBGL_ALWAYS_SOFTWARE='1', NO_PROXY='127.0.0.1,localhost', no_proxy='127.0.0.1,localhost')
    os.execvp('xvfb-run', ['xvfb-run', '-a', '-s', '-screen 0 1280x720x24', sys.executable] + sys.argv)
import json, threading, argparse, time, subprocess
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
try:
    import gi
    gi.require_version('Gtk', '3.0'); gi.require_version('WebKit2', '4.1')
    from gi.repository import Gtk, WebKit2, GLib
except Exception as e:
    sys.exit('WebKitGTK introuvable (%s) : voir la ligne apt-get en tête de ce fichier, et lancer avec le python3 du système' % e)

ap = argparse.ArgumentParser(); ap.add_argument('--root', default='.'); ap.add_argument('--port', type=int, default=8767); ap.add_argument('--seed', type=int, default=7)
ap.add_argument('--tap', default='create', choices=['create', 'resume']); ap.add_argument('--taps', type=int, default=1); ap.add_argument('--secs', type=float, default=20); ap.add_argument('--away', type=float, default=0); ap.add_argument('--desktop', action='store_true'); ap.add_argument('--fake', action='store_true')
A = ap.parse_args(); ROOT = os.path.abspath(A.root)
MIME = {'.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.txt': 'text/plain', '.svg': 'image/svg+xml', '.wasm': 'application/wasm'}
logs, T0 = [], [time.time()]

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
HOOK = r'''try { delete Navigator.prototype.vibrate; } catch (e) {}
globalThis.ENCHANTIA_SEED = %d;
(function () { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; var S = window.__snd = { made: 0, starts: 0, live: 0, log: [] };
  var at = function (m, c) { S.log.push(Math.round(performance.now()) + ' ms ' + m + ' (' + c.state + (navigator.userActivation ? ', geste ' + (navigator.userActivation.isActive ? 'oui' : 'non') : '') + ')'); };
  var W = function (o) { var c = new AC(o); S.made++; S.ctx = c; at('new AudioContext', c); c.addEventListener('statechange', function () { at('statechange', c); }); return c; };
  W.prototype = AC.prototype; window.AudioContext = W; if (window.webkitAudioContext) window.webkitAudioContext = W;
  var rs = AC.prototype.resume; AC.prototype.resume = function () { at('resume()', this); return rs.apply(this, arguments); };
  var cn = AudioNode.prototype.connect; AudioNode.prototype.connect = function (d) { var c = this.context; // ce qui sort vraiment : un analyseur branché à côté de la sortie
    if (d && d === c.destination && c === S.ctx) { if (!S.an) { S.an = c.createAnalyser(); S.an.fftSize = 2048; S.buf = new Float32Array(2048); S.db = -120; S.loud = 0; S.win = 0;
      setInterval(function () { if (c.state !== 'running') return; S.an.getFloatTimeDomainData(S.buf); var e = 0; for (var i = 0; i < 2048; i++) e += S.buf[i] * S.buf[i]; var db = 10 * Math.log10(e / 2048 + 1e-12); S.win++; if (db > -50) S.loud++; S.db = Math.max(S.db, db); }, 250); }
      cn.call(this, S.an); } return cn.apply(this, arguments); };
  var N = window.AudioScheduledSourceNode || window.AudioBufferSourceNode, st = N.prototype.start;
  N.prototype.start = function () { S.starts++; if (this.context.state === 'running') S.live++; return st.apply(this, arguments); };
})();
(function () { var send = function (m) { try { window.webkit.messageHandlers.log.postMessage(m); } catch (e) {} };
  window.addEventListener('error', function (e) { send('ERREUR ' + (e.message || '?') + ' @ ' + e.filename + ':' + e.lineno); }, true);
  window.addEventListener('unhandledrejection', function (e) { var r = e.reason; send('REJET ' + ((r && r.message) || String(r))); });
})();''' % A.seed
SEED = r'''(async function () { var m = function (n) { return import('./src/' + n + '.js'); }, c = await m('sim_core'), st = await m('state'), g = await m('grid'), col = await m('collide'), sv = await m('save');
  var s = st.createWorldState(%d); col.installCollide(s, g.getCell); c.populateWorld(s, { name: 'Veilleur' }); c.installSim(s); for (var k = 0; k < 600; k++) { c.simTick(s); s.events.length = 0; }
  await sv.saveLocalTlv(s); window.__seeded = 'oui'; })().catch(function (e) { window.__seeded = 'ÉCHEC ' + e; }); 1''' % A.seed
STATE = r'''JSON.stringify({ t: Math.round(performance.now() / 1000), titre: /Bienvenue/.test((document.getElementById('welcome') || {}).textContent || '') && !(document.getElementById('touch') || {}).hidden, volet: !!document.getElementById('begin'), repos: !!document.getElementById('rest-go'),
  partie: !!document.querySelector('#game') && !document.getElementById('welcome'), son: window.__snd ? { contexte: window.__snd.ctx ? window.__snd.ctx.state : 'aucun', crees: window.__snd.made, lances: window.__snd.starts, entendus: window.__snd.live, crete_db: Math.round(window.__snd.db || -120), audible: (window.__snd.loud || 0) + '/' + (window.__snd.win || 0) } : 'pas de Web Audio' })'''
RECT = r'''(function () { var e = %s; if (!e) return ''; var r = e.getBoundingClientRect(); return Math.round(r.left + r.width / 2) + ' ' + Math.round(r.top + r.height / 2); })()'''

ucm = WebKit2.UserContentManager(); ucm.register_script_message_handler('log')
ucm.connect('script-message-received::log', lambda m, r: logs.append('%5.1f s  %s' % (time.time() - T0[0], r.get_js_value().to_string())))
ucm.add_script(WebKit2.UserScript.new(HOOK, WebKit2.UserContentInjectedFrames.ALL_FRAMES, WebKit2.UserScriptInjectionTime.START, None, None))
wdm = WebKit2.WebsiteDataManager.new_ephemeral()
try: wdm.set_network_proxy_settings(WebKit2.NetworkProxyMode.NO_PROXY, None)
except Exception as e: print('proxy :', e)
view = WebKit2.WebView(web_context=WebKit2.WebContext.new_with_website_data_manager(wdm), user_content_manager=ucm)
st = view.get_settings(); st.set_enable_webgl(True); st.set_enable_webaudio(True); st.set_media_playback_requires_user_gesture(not A.desktop); st.set_user_agent(IPHONE)
win = Gtk.Window(); win.set_decorated(False); win.set_default_size(844, 390); win.add(view); win.move(0, 0); win.show_all() # vraie fenêtre : une fenêtre hors écran passe pour cachée
view.connect('web-process-terminated', lambda v, why: (logs.append('PROCESSUS WEB TERMINÉ %s' % why), Gtk.main_quit()))
LAST = ['']

def js(code, cb=None):
    def done(v, res, _):
        try: out = v.evaluate_javascript_finish(res).to_string()
        except Exception as e: out = 'échec : %s' % e
        if cb: cb(out)
    view.evaluate_javascript(code, -1, None, None, None, done, None)
def until(test, cb, limit=240, t=None): # attend que l'état de la page passe test(état), puis cb(état)
    t = t or time.time()
    def back(v):
        try: o = json.loads(v)
        except Exception: o = {}
        if test(o) or time.time() - t > limit: cb(o)
        else: GLib.timeout_add(1000, lambda: (until(test, cb, limit, t), False)[1])
    js(STATE, back)
def later(s, f): GLib.timeout_add(int(s * 1000), lambda: (f(), False)[1])
def say(what, o): print('%5.1f s  %s : %s' % (time.time() - T0[0], what, json.dumps(o, ensure_ascii=False))); sys.stdout.flush()
TITLE = "document.getElementById('welcome')" # le premier toucher : n'importe où sur l'écran titre
def tap(sel, cb, fake=False): # vrai clic au centre de l'élément (coordonnées de la page = de l'écran : fenêtre en 0,0, sans bord)
    if fake: return js('(function () { var e = %s; if (e) requestAnimationFrame(function () { requestAnimationFrame(function () { e.click(); }); }); return e ? "clic de script, deux images plus tard" : "introuvable"; })()' % sel, lambda v: (say('toucher ' + sel, v), cb()))
    def at(v):
        if not v or v.startswith('échec'): say('toucher ' + sel, 'introuvable'); return cb()
        x, y = v.split(); ox, oy = win.get_window().get_origin()[1:]; subprocess.run(['xdotool', 'mousemove', '--sync', str(int(x) + ox), str(int(y) + oy), 'click', '1']); say('toucher ' + sel, v); cb()
    js(RECT % sel, at)
def away(cb): # le joueur passe dans une autre appli, puis revient
    win.hide(); say('fenêtre cachée', A.away); later(A.away, lambda: (win.show_all(), win.move(0, 0), later(2, lambda: until(lambda o: True, lambda o: (say('retour', o), cb())))))
def bilan():
    def out(v):
        LAST[0] = v; print('bilan :', v); print('journal du son :')
        js('JSON.stringify(window.__snd ? window.__snd.log : [])', lambda l: ([print('  ', x) for x in json.loads(l or '[]')[:30]], [print('  ', x) for x in logs[:12]], sys.stdout.flush(), Gtk.main_quit()))
    js(STATE, out)
def taps(n):
    if n <= 0: return later(A.secs, bilan)
    tap("document.getElementById('game')", lambda: later(3, lambda: until(lambda o: True, lambda o: (say('après le toucher', o), taps(n - 1)))))
def played(o):
    say('partie', o)
    if A.taps: later(4, lambda: until(lambda o: True, lambda o: (say('avant les touchers', o), away(lambda: taps(A.taps)) if A.away else taps(A.taps))))
    else: later(A.secs, bilan)
def go(o):
    say('titre', o)
    if A.tap == 'resume': return tap(TITLE, lambda: until(lambda o: o.get('repos'), lambda o: (say('partie retrouvée', o), later(2, lambda: tap("document.getElementById('rest-go')", lambda: until(lambda o: o.get('partie'), played), A.fake)))), A.fake)
    tap(TITLE, lambda: until(lambda o: o.get('volet'), lambda o: (say('rêve', o), later(2, lambda: tap("document.querySelector('.dr-way')", lambda: later(4, lambda: tap("document.querySelector('.dr-skip')", lambda: until(lambda o: o.get('partie'), played), A.fake)), A.fake)))), A.fake)
def loaded(v, ev):
    if ev != WebKit2.LoadEvent.FINISHED or getattr(loaded, 'n', 0) >= (2 if A.tap == 'resume' else 1): return
    loaded.n = getattr(loaded, 'n', 0) + 1
    if A.tap == 'resume' and loaded.n == 1: return until(lambda o: o.get('titre'), lambda o: js(SEED, lambda _: GLib.timeout_add(1000, lambda: (wait_seed(), False)[1])))
    until(lambda o: o.get('titre'), go)
def wait_seed(): js('window.__seeded', lambda v: (say('partie écrite', v), view.reload()) if v not in ('undefined', 'null', '') else GLib.timeout_add(1000, lambda: (wait_seed(), False)[1]))
view.connect('load-changed', loaded)
GLib.timeout_add(900000, lambda: (print('délai de garde'), Gtk.main_quit(), False)[2])
view.load_uri('http://127.0.0.1:%d/index.html' % A.port); Gtk.main()
sys.exit(0 if '"contexte":"running"' in LAST[0] else 1)
