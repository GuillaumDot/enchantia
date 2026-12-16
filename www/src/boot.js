// www/src/boot.js — La graine du monde avant le monde (entrée du jeu dans index.html, ZÉRO import statique). Bourgs, routes et
// lieux naissent de la graine au chargement des modules (settle_grid.js hf.seed, settlement.js) : il faut donc la connaître
// AVANT d'importer le jeu. Dans l'ordre :
//   1. un outil l'a posée (globalThis.ENCHANTIA_SEED : tools/pw, essais) : on la garde ;
//   2. « Nouvelle partie » demandée alors que le monde chargé était celui de la partie gardée (bootSeed.again, main.js) : graine neuve,
//      et globalThis.ENCHANTIA_NEW dit à main.js de rouvrir la création sans repasser par le titre ;
//   3. une partie est gardée : sa graine, lue dans l'en-tête de la sauvegarde sans charger le jeu (bootSeed.of) ;
//   4. sinon une graine neuve : deux parties ne donnent jamais le même monde.
const FLAG = 'enchantia.newworld', MAGIC = 0x31434e45, VERSION = 22, META = 1; // save.js : 'ENC1', sa version, bloc META (graine en tête)

function seedOf(bytes) { // { seed, seq } d'une sauvegarde TLV (save.js encode), ou null
  if (!bytes || bytes.length < 19) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== MAGIC || dv.getUint16(4, true) !== VERSION) return null; // une partie d'avant les bourgs selon la graine : pas la sienne
  for (let p = 10; p + 9 <= bytes.length;) { const t = dv.getUint8(p), l = dv.getUint32(p + 1, true); if (t === META) return { seed: dv.getUint32(p + 5, true), seq: dv.getUint32(6, true) }; p += 5 + l; }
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
  if (globalThis.ENCHANTIA_SEED != null) return globalThis.ENCHANTIA_SEED >>> 0;
  let seed = (Date.now() ^ 0x5eed) >>> 0, again = false;
  try { again = sessionStorage.getItem(FLAG) === '1'; sessionStorage.removeItem(FLAG); } catch (e) { /* stockage de session refusé */ }
  if (again) globalThis.ENCHANTIA_NEW = true;
  else { const best = (await slots()).map(seedOf).filter(Boolean).sort((a, b) => b.seq - a.seq)[0]; if (best) seed = best.seed; }
  return (globalThis.ENCHANTIA_SEED = seed);
}
bootSeed.of = seedOf;
bootSeed.again = () => { try { sessionStorage.setItem(FLAG, '1'); } catch (e) { return false; } location.reload(); return true; }; // monde neuf : recharger avec une autre graine

if (typeof document !== 'undefined' && !globalThis.__ENCHANTIA_TEST__ && document.getElementById('welcome')) bootSeed().then(() => import('./main.js'));
