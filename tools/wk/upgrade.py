#!/usr/bin/env python3
# tools/wk/upgrade.py — Rejoue dans WebKitGTK (le moteur de Safari, donc de l'iPhone) une suite d'ouvertures du jeu sur la MÊME
# origine, données gardées entre deux (service worker, caches, IndexedDB) : « le téléphone a la v21.23, le site passe à la suivante,
# je rouvre ». C'est le seul outil qui passe par le vrai service worker (tools/pw sert par page.route, sans lui) et par WebKit.
# Usage : /usr/bin/python3.12 tools/wk/upgrade.py [--sw] [--maxage 0] [--fail motif=N,motif2=N] <racine>:<title|seed>[:attente s] …
#   /tmp/ancien:title:45 .:title:60 .:title:40      ancienne version installée, puis deux ouvertures de celle du dépôt
#   --sw            enregistre le service worker (index.html ne le fait qu'en https : la sonde lève cette garde)
#   --fail a=2,b=9  coupe les N premières requêtes dont le chemin contient le motif, à partir de l'étape --failfrom (2) : réseau instable
#   --maxage 0      le site ne laisse rien au cache du navigateur (comme plus de 10 min après la dernière visite) ; 600 = GitHub Pages
#   seed            écrit une partie avec le code de CETTE racine (sauvegarde d'une version, relue par la suivante)
# Rend 1 si la dernière étape n'a pas de titre armé. Une racine = un arbre du dépôt (git worktree add /tmp/ancien <commit>).
# Installer une fois : apt-get install -y --no-install-recommends gir1.2-webkit2-4.1 python3-gi gir1.2-gtk-3.0 libgl1-mesa-dri xvfb
# (python3-gi suit le python3 du système : ici /usr/bin/python3.12, pas celui de /usr/local).
import sys, os
if os.environ.get('WK_INNER') != '1': # se relance sous un écran virtuel, sans bac à sable (conteneur) ni mandataire pour 127.0.0.1
    os.environ.update(WK_INNER='1', WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS='1', LIBGL_ALWAYS_SOFTWARE='1', NO_PROXY='127.0.0.1,localhost', no_proxy='127.0.0.1,localhost')
    os.execvp('xvfb-run', ['xvfb-run', '-a', '-s', '-screen 0 1280x720x24', sys.executable] + sys.argv)
import json, threading, argparse, time, shutil
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
try:
    import gi
    gi.require_version('Gtk', '3.0'); gi.require_version('WebKit2', '4.1')
    from gi.repository import Gtk, WebKit2, GLib
except Exception as e:
    sys.exit('WebKitGTK introuvable (%s) : voir la ligne apt-get en tête de ce fichier, et lancer avec le python3 du système' % e)

ap = argparse.ArgumentParser(); ap.add_argument('stages', nargs='+'); ap.add_argument('--sw', action='store_true'); ap.add_argument('--data', default='/tmp/enchantia-wk'); ap.add_argument('--keep', action='store_true')
ap.add_argument('--port', type=int, default=8765); ap.add_argument('--fail', default='', help="motif d'URL à faire échouer (réseau coupé) pendant les étapes title")
ap.add_argument('--maxage', type=int, default=600); ap.add_argument('--failn', type=int, default=10**9, help='nombre de requêtes à faire échouer, puis le réseau revient'); ap.add_argument('--failfrom', type=int, default=2, help='étape à partir de laquelle couper')
A = ap.parse_args()
if not A.keep: shutil.rmtree(A.data, ignore_errors=True)
logs, misses, hits, ROOT, FAIL = [], [], [0], [''], ['']
FAILS = {x.split('=')[0]: int(x.split('=')[1]) if '=' in x else A.failn for x in A.fail.split(',') if x}
MIME = {'.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.txt': 'text/plain'}

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def do_GET(self):
        hits[0] += 1; p = self.path.split('?')[0]; p = '/index.html' if p == '/' else p; f = os.path.normpath(os.path.join(ROOT[0], 'www', p.lstrip('/')))
        for k in (FAILS if FAIL[0] else {}):
            if k in p and FAILS[k] > 0: FAILS[k] -= 1; self.close_connection = True; self.connection.close(); misses.append('coupé ' + p); return
        if not f.startswith(ROOT[0]) or not os.path.isfile(f): misses.append('404 ' + p); self.send_response(404); self.send_header('Content-Length', '0'); self.end_headers(); return
        b = open(f, 'rb').read()
        if A.sw and p == '/index.html': b = b.replace(b"location.protocol === 'https:'", b'true')
        self.send_response(200); self.send_header('Content-Type', MIME.get(os.path.splitext(f)[1], 'application/octet-stream')); self.send_header('Content-Length', str(len(b))); self.send_header('Cache-Control', 'max-age=%d' % A.maxage if A.maxage else 'no-cache'); self.end_headers(); self.wfile.write(b)
srv = ThreadingHTTPServer(('127.0.0.1', A.port), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/index.html' % A.port

HOOK = r'''
(function () { var send = function (k, m) { try { window.webkit.messageHandlers.log.postMessage(k + ' ' + m); } catch (e) {} };
  window.addEventListener('error', function (e) { send('ERREUR', (e.message || (e.target && (e.target.src || e.target.href)) || '?') + ' @ ' + (e.filename || '') + ':' + (e.lineno || '')); }, true);
  window.addEventListener('unhandledrejection', function (e) { var r = e.reason; send('REJET', (r && (r.message + ' | ' + (r.stack || '').slice(0, 300))) || String(r)); });
  ['error', 'warn'].forEach(function (k) { var o = console[k]; console[k] = function () { send('console.' + k, Array.prototype.map.call(arguments, function (x) { return (x && x.stack) || String(x); }).join(' ')); return o.apply(console, arguments); }; });
  send('PAGE', 'chargée, contrôlée par ' + ((navigator.serviceWorker && navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL) || 'aucun service worker'));
})();'''
INFO = r'''(async function () { var w = document.getElementById('welcome'), o = { ver: (document.getElementById('ver') || {}).textContent, titre: !!w, arme: !!w && /Bienvenue/.test(w.textContent) && !(document.getElementById('touch') || {}).hidden, continuer: !!w && !document.getElementById('resume').disabled, graine: globalThis.ENCHANTIA_SEED === undefined ? null : globalThis.ENCHANTIA_SEED };
  o.etat = (document.getElementById('boot') || {}).textContent || ''; o.secours = Array.from(document.querySelectorAll('.bootfix button')).map(function (b) { return b.textContent; }).join('/');
  try { o.sw = (navigator.serviceWorker.controller || {}).scriptURL ? 'oui' : 'non'; o.caches = await caches.keys(); } catch (e) { o.sw = 'ERR ' + e.message; }
  try { o.slots = await new Promise(function (res) { var r = indexedDB.open('enchantia', 1); r.onupgradeneeded = function () { r.result.createObjectStore('slots'); }; r.onerror = function () { res('ouverture refusée'); };
    r.onsuccess = function () { try { var q = r.result.transaction('slots').objectStore('slots').getAll(); q.onsuccess = function () { res(q.result.map(function (b) { var u = new Uint8Array(b.buffer || b), d = new DataView(u.buffer, u.byteOffset); return u.length + ' o v' + d.getUint16(4, true); })); r.result.close(); }; } catch (e) { res('EXC ' + e.message); } }; }); } catch (e) { o.slots = 'ERR ' + e.message; }
  window.__info = JSON.stringify(o); })(); 1'''
SEED = r'''(async function () { globalThis.ENCHANTIA_SEED = 7; var m = function (n) { return import('./src/' + n + '.js'); }, c = await m('sim_core'), st = await m('state'), g = await m('grid'), col = await m('collide'), sv = await m('save');
  var s = st.createWorldState(7); col.installCollide(s, g.getCell); c.populateWorld(s, { name: 'Veilleur' }); c.installSim(s); for (var k = 0; k < 3000; k++) { c.simTick(s); s.events.length = 0; }
  var r = await sv.saveLocalTlv(s); window.__played = JSON.stringify({ ecrit: r && r.bytes ? r.bytes.length : String(r), jour: s.day }); })().catch(function (e) { window.__played = JSON.stringify({ err: String(e && e.stack || e) }); }); 1'''

ucm = WebKit2.UserContentManager(); ucm.register_script_message_handler('log')
ucm.connect('script-message-received::log', lambda m, r: logs.append('%5.1f s  %s' % (time.time() - T0[0], r.get_js_value().to_string())))
ucm.add_script(WebKit2.UserScript.new(HOOK, WebKit2.UserContentInjectedFrames.ALL_FRAMES, WebKit2.UserScriptInjectionTime.START, None, None))
wdm = WebKit2.WebsiteDataManager(base_data_directory=A.data, base_cache_directory=A.data + '/cache')
try: wdm.set_network_proxy_settings(WebKit2.NetworkProxyMode.NO_PROXY, None)
except Exception as e: print('proxy :', e)
ctx = WebKit2.WebContext.new_with_website_data_manager(wdm)
view = WebKit2.WebView(web_context=ctx, user_content_manager=ucm)
st = view.get_settings(); st.set_enable_webgl(True); st.set_enable_webaudio(True)
win = Gtk.OffscreenWindow(); win.set_default_size(1218, 563); win.add(view); win.show_all()
T0, LAST = [time.time()], ['']
view.connect('load-failed', lambda v, ev, u, err: (logs.append('CHARGEMENT ÉCHOUÉ %s %s' % (u, err.message)), False)[1])
view.connect('web-process-terminated', lambda v, why: logs.append('PROCESSUS WEB TERMINÉ %s' % why))

def js(code, cb):
    def done(v, res, _):
        try: cb(v.evaluate_javascript_finish(res).to_string())
        except Exception as e: cb('échec : %s' % e)
    view.evaluate_javascript(code, -1, None, None, None, done, None)
def poll(var, limit, cb, t=None):
    t = t or time.time()
    def got(v):
        if v not in ('undefined', 'null', '') and not v.startswith('échec') or time.time() - t > limit: cb(v)
        else: GLib.timeout_add(1000, lambda: (poll(var, limit, cb, t), False)[1])
    js('window.%s' % var, got)
def report(name, extra, nxt):
    def show(v):
        LAST[0] = v; print('── %s (%.0f s, %d requêtes)' % (name, time.time() - T0[0], hits[0])); print('   état :', v);
        if extra: print('   action :', extra)
        print('   requêtes en échec :', misses[:8] or 'aucune', '(%d)' % len(misses)); print('   journal :'); [print('     ', l[:420]) for l in logs[:14]]; sys.stdout.flush(); nxt()
    js(INFO, lambda _: poll('__info', 20, show))
def run(i):
    if i >= len(A.stages): return Gtk.main_quit()
    p = A.stages[i].split(':'); ROOT[0] = os.path.abspath(p[0]); kind = p[1]; wait = float(p[2]) if len(p) > 2 else 45
    del logs[:]; del misses[:]; hits[0] = 0; T0[0] = time.time(); FAIL[0] = A.fail if i + 1 >= A.failfrom else ''
    name = 'étape %d : %s %s' % (i + 1, kind, os.path.basename(ROOT[0])); view.load_uri(URL)
    if kind == 'title': GLib.timeout_add(int(wait * 1000), lambda: (report(name, None, lambda: run(i + 1)), False)[1])
    else: GLib.timeout_add(3000, lambda: (js(SEED, lambda _: poll('__played', 330, lambda v: GLib.timeout_add(int(max(1, wait - (time.time() - T0[0])) * 1000), lambda: (report(name, v, lambda: run(i + 1)), False)[1]))), False)[1]) # la partie écrite, laisser le service worker finir de s'installer
GLib.timeout_add(900000, lambda: (print('délai de garde'), Gtk.main_quit(), False)[2])
run(0); Gtk.main()
sys.exit(0 if '"arme":true' in LAST[0] else 1)
