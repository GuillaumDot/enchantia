// www/src/audio_mem.js — Les sons décodés en mémoire, sous un plafond (iPhone).
// Un mp3 de 200 Ko pèse 25 Mo une fois décodé : tout ce qui avait sonné une fois restait là jusqu'à la fin de la partie (les sept musiques
// de combat à elles seules : 150 Mo). Ici, chaque son retient quand on l'a lu pour la dernière fois ; au-delà du plafond, les sons courts
// les plus anciens s'en vont, et un son long (musique, lit) dès qu'il se tait. Ce qui est rendu se recharge à la demande, comme la première
// fois (fichier du cache). Un son en train de jouer garde son tampon : le rendre ne le coupe pas. Qui veut un son prêt pour plus tard
// (fanfare de fin de combat, tonnerre, cris des bêtes en vue) le redemande à chaque passe : A.load le compte comme lu, et le recharge s'il
// est parti. Les tout petits (pas, coups, boutons) partent les derniers ; ceux de .pin (préchargés au départ) jamais.
export const SOUND_MEM = { cap: 32e6, idle: 20, long: 2.5e6, longIdle: 45, small: 1.5e5, every: 2 }; // octets de sons courts gardés, secondes sans être lu, « long » : au-delà de cette taille ; « petit » : en dessous

const sizeOf = (b) => (b && b.duration ? (b.length || 0) * (b.numberOfChannels || 1) * 4 : 0);

export function soundStore() { // la Map des tampons (audio.js A.buf) : url -> AudioBuffer, promesse en cours, ou null (fichier absent)
  const M = new Map(), at = new Map(), pin = M.pin = new Set(), get = M.get, set = M.set, del = M.delete; let now = 0, t = 0;
  M.get = (k) => { const v = get.call(M, k); if (v) at.set(k, now); return v; };
  M.set = (k, v) => { at.set(k, now); return set.call(M, k, v); };
  M.delete = (k) => { at.delete(k); return del.call(M, k); };
  M.bytes = () => { let n = 0; for (const b of M.values()) n += sizeOf(b); return n; };
  M.step = (dt) => { // rend le nombre de tampons rendus
    now += dt; if ((t += dt) < SOUND_MEM.every) return 0; t = 0;
    const L = []; let n = 0, out = 0; for (const [k, b] of M) { const w = sizeOf(b); if (w) { if (w <= SOUND_MEM.long) n += w; if (!pin.has(k)) L.push([now - (at.get(k) || 0), k, w]); } }
    const small = (e) => (e[2] <= SOUND_MEM.small ? 1 : 0); L.sort((a, b) => small(a) - small(b) || b[0] - a[0]);
    for (const [age, k, w] of L) if (w > SOUND_MEM.long ? age > SOUND_MEM.longIdle : n > SOUND_MEM.cap && age > SOUND_MEM.idle) { M.delete(k); if (w <= SOUND_MEM.long) n -= w; out++; }
    return out;
  };
  return M;
}
