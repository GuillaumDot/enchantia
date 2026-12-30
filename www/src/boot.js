// www/src/boot.js — La graine du monde avant le monde (entrée du jeu dans index.html, ZÉRO import statique). Bourgs, routes et
// lieux naissent de la graine au chargement des modules (settle_grid.js hf.seed, settlement.js) : il faut donc la connaître
// AVANT d'importer le jeu. Dans l'ordre :
//   1. un outil l'a posée (globalThis.ENCHANTIA_SEED : tools/pw, essais) : on la garde ;
//   2. « Nouvelle partie » demandée alors que le monde chargé était celui de la partie gardée (bootSeed.again, main.js) : graine neuve,
//      et globalThis.ENCHANTIA_NEW dit à main.js de rouvrir la création sans repasser par le titre ;
//   3. une partie est gardée : sa graine, lue dans l'en-tête de la sauvegarde sans charger le jeu (bootSeed.of) ;
//   4. sinon une graine neuve : deux parties ne donnent jamais le même monde.
// Démarrage observable (bootSeed.run) : tant que le titre n'est pas armé par main.js (bootSeed.ready), la ligne d'état #boot dit l'étape
// (sauvegarde, jeu, titre). Un chargement du jeu raté (réseau coupé, fichiers de deux versions mêlés juste après une mise en ligne,
// service worker remplacé en plein chargement) se relance UNE fois seul, puis dit pourquoi et propose « Réessayer » et « Réparer »
// (bootSeed.repair : service worker et caches oubliés, les parties gardées restent). Un titre muet aux boutons morts ne dit rien à personne.
const ISLE = 'enchantia.isle', FLAG = 'enchantia.newworld', MAGIC = 0x31434e45, VERSION = 23, META = 1, GEN = 2; // save.js : 'ENC1', sa version, bloc META (graine en tête) ; GEN : génération du terrain des mondes neufs (land.js)
const FAILS = 'enchantia.bootfail', SLOW = 15000, FIX = new WeakMap(); // pannes de suite (session), délai avant les secours, boutons posés par titre
const SAY = { save: 'Lecture de la sauvegarde…', game: 'Chargement du jeu…', title: 'Préparation du titre…', retry: 'Nouvel essai…', fix: 'Réparation…', fail: 'Le jeu n\'a pas pu démarrer : ' };
let ENV = null, ARMED = false; // environnement du démarrage en cours (injectable : tests), titre armé

function seedOf(bytes) { // { seed, gen, seq } d'une sauvegarde TLV (save.js encode), ou null ; gen : octet 34 de META, 0 dans une partie d'avant, qui garde son pays
  if (!bytes || bytes.length < 19) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== MAGIC || dv.getUint16(4, true) !== VERSION) return null; // une partie d'avant les bourgs selon la graine : pas la sienne
  for (let p = 10; p + 9 <= bytes.length;) { const t = dv.getUint8(p), l = dv.getUint32(p + 1, true); if (t === META) return { seed: dv.getUint32(p + 5, true), gen: l > 34 ? dv.getUint8(p + 39) || 1 : 1, seq: dv.getUint32(6, true) }; p += 5 + l; }
  return null;
}

function slots() { // octets des emplacements A et B (base « enchantia », magasin « slots », comme save.js) ; jamais d'erreur : liste vide
  return new Promise((res) => {
    if (typeof indexedDB === 'undefined') return res([]);
    let r; try { r = indexedDB.open('enchantia', 1); } catch (e) { return res([]); }
    r.onupgradeneeded = () => r.result.createObjectStore('slots');
    r.onerror = () => res([]);
    r.onsuccess = () => {
      const out = []; let n = 2; const end = () => { if (!--n) res(out); };
      try {
        const st = r.result.transaction('slots', 'readonly').objectStore('slots');
        for (const k of ['A', 'B']) { const q = st.get(k); q.onsuccess = () => { if (q.result) out.push(new Uint8Array(q.result)); end(); }; q.onerror = end; }
      } catch (e) { res([]); }
    };
  });
}

export async function bootSeed() { // fixe globalThis.ENCHANTIA_SEED et la rend
  let net = null; try { net = JSON.parse(sessionStorage.getItem(ISLE)); sessionStorage.removeItem(ISLE); } catch (e) { /* stockage de session refusé */ }
  if (net && net.code) { globalThis.ENCHANTIA_NET = net; globalThis.ENCHANTIA_GEN = net.gen || 1; return (globalThis.ENCHANTIA_SEED = net.seed >>> 0); } // l'île d'un ami : ses bourgs naissent de sa graine (online_play.js), lu une seule fois
  if (globalThis.ENCHANTIA_SEED != null) return globalThis.ENCHANTIA_SEED >>> 0;
  let seed = (Date.now() ^ 0x5eed) >>> 0, gen = GEN, again = '';
  try { again = sessionStorage.getItem(FLAG); sessionStorage.removeItem(FLAG); } catch (e) { /* stockage de session refusé */ }
  if (again) globalThis.ENCHANTIA_NEW = again;
  else { const best = (await slots()).map(seedOf).filter(Boolean).sort((a, b) => b.seq - a.seq)[0]; if (best) { seed = best.seed; gen = best.gen; } }
  globalThis.ENCHANTIA_GEN = gen; return (globalThis.ENCHANTIA_SEED = seed);
}
bootSeed.of = seedOf;
bootSeed.online = (net) => { try { sessionStorage.setItem(ISLE, JSON.stringify(net)); } catch (e) { return false; } return true; }; // { code, seed, gen } pour la page suivante, qui se recharge
bootSeed.again = (how = '1') => { try { sessionStorage.setItem(FLAG, how); } catch (e) { return false; } location.reload(); return true; }; // monde neuf : recharger avec une autre graine ; 'friend' : la création s'ouvre sur « Chez un ami »


function world() { // le vrai navigateur : page, stockage de session (peut être refusé), service worker, caches
  let store = null; try { store = sessionStorage; } catch (e) { /* refusé : fail() ne rechargera jamais seul */ }
  return { doc: document, load: () => import('./main.js'), reload: () => location.reload(), store, later: (fn, ms) => setTimeout(fn, ms), sw: navigator.serviceWorker, caches: globalThis.caches };
}
function say(env, text, still) { const b = env.doc.getElementById('boot'); if (!b) return; b.hidden = false; b.textContent = text; if (still && b.style) b.style.animation = 'none'; }
function rescue(env) { // « Réessayer » et « Réparer » sous la ligne d'état, une seule fois par titre
  const w = env.doc.getElementById('welcome'); if (!w || FIX.has(w)) return;
  const d = env.doc.createElement('div'); d.className = 'bootfix'; FIX.set(w, d);
  for (const [txt, fn] of [['Réessayer', () => env.reload()], ['Réparer', () => bootSeed.repair(env)]]) { const b = env.doc.createElement('button'); b.textContent = txt; b.onclick = fn; d.appendChild(b); }
  w.appendChild(d);
}

bootSeed.run = async (env = world()) => { // la graine, puis le jeu ; rend 'ok', 'reload' (relance automatique) ou 'shown' (panne affichée)
  ENV = env; ARMED = false; globalThis.ENCHANTIA_BOOT = 1;
  env.later(() => { if (!ARMED && ENV === env) rescue(env); }, SLOW); // un titre qui tarde : les secours apparaissent, rien n'est coupé
  try { say(env, SAY.save); await bootSeed(); say(env, SAY.game); await env.load(); } catch (e) { return bootSeed.fail(e, env); }
  if (!ARMED) say(env, SAY.title);
  return 'ok';
};
bootSeed.fail = (err, env = ENV || world()) => { // 1re panne de suite : recharger sans rien demander ; ensuite : dire pourquoi, offrir les secours
  let n = 9; try { n = (+env.store.getItem(FAILS) || 0) + 1; env.store.setItem(FAILS, String(n)); } catch (e) { n = 9; }
  if (n <= 1) { say(env, SAY.retry); env.reload(); return 'reload'; }
  say(env, SAY.fail + String((err && err.message) || err).slice(0, 180), true); rescue(env);
  return 'shown';
};
bootSeed.ready = (env = ENV || world()) => { // main.js : le titre est armé (boutons branchés)
  ARMED = true; const w = env.doc.getElementById('welcome'), b = env.doc.getElementById('boot'), d = w && FIX.get(w);
  if (w) w.classList.remove('loading');
  if (b) { b.hidden = true; b.textContent = ''; }
  if (d) { d.remove(); FIX.delete(w); }
  try { env.store.removeItem(FAILS); } catch (e) { /* pas de stockage de session */ }
};
bootSeed.repair = async (env = ENV || world()) => { // oublier l'ancien code gardé par le navigateur, puis recharger ; les parties ne sont pas touchées
  say(env, SAY.fix);
  try { for (const r of await env.sw.getRegistrations()) await r.unregister(); } catch (e) { /* pas de service worker */ }
  try { for (const k of await env.caches.keys()) await env.caches.delete(k); } catch (e) { /* pas de caches */ }
  try { env.store.removeItem(FAILS); } catch (e) { /* pas de stockage de session */ }
  env.reload();
};

if (typeof document !== 'undefined' && !globalThis.__ENCHANTIA_TEST__ && document.getElementById('welcome')) bootSeed.run(); // le jeu : import('./main.js')
