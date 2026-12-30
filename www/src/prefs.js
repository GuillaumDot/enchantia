// www/src/prefs.js — Réglages de l'appareil : son, vibrations, lecture du monde, qualité… Ils sont à la personne qui tient le téléphone,
// pas à une partie : « Recommencer » ne rallume pas un son coupé, et ce qu'on change devant les dormeurs de la reprise (la partie n'est
// pas encore ouverte, rien ne s'y écrit) tient au lancement suivant. Le reste de s.settings (sommeil, camp, lignée, lieux vus, photo du
// combat…) est l'état d'une partie : jamais ici.
//   readPrefs(old)    au lancement : ceux de l'appareil, à défaut ceux de la partie gardée (old = ses settings), sinon {} ;
//   savePrefs(st)     à chaque réglage touché (ui_system.js) et quand on quitte le jeu (main.js).
export const PREFS = Object.freeze(['sound', 'music', 'surround', 'haptic', 'hints', 'aids', 'gore', 'tier', 'shake', 'waves', 'cine', 'body', 'pickGame', 'touchOffset', 'souffle', 'sfRing']);
const KEY = 'enchantia.prefs', box = () => { try { return globalThis.localStorage || null; } catch (e) { return null; } }; // stockage refusé (navigation privée) : on s'en passe
const pick = (o) => { const r = {}; if (o && typeof o === 'object') for (const k of PREFS) if (/^(boolean|number)$/.test(typeof o[k])) r[k] = o[k]; return r; };

export function readPrefs(old) {
  let mine = null; try { mine = JSON.parse(box().getItem(KEY)); } catch (e) { /* absent ou illisible */ }
  return { ...pick(old), ...pick(mine) }; // clé par clé : ce que l'appareil n'a jamais dit vient de la partie (un son coupé avant l'import)
}

export function savePrefs(st) {
  const r = pick(st); try { box().setItem(KEY, JSON.stringify(r)); } catch (e) { /* plein ou refusé : la partie les garde aussi */ }
  return r;
}
