// www/src/ward_adapt.js — Le guet apprend (pur, 0 DOM/Three/aléa, 0 import) : comme une garnison qui s'adapte aux méthodes de
// l'intrus, un lieu qui a souffert deux fois de la même façon change sa garde, pour de bon. Rôdeur de nuit (vu dans une maison, « Halte »
// ignoré, barre levée en douce, sentinelle qui l'a surpris) : braseros aux postes, torches chez les brigands. Serrures forcées (crochet du
// héros, cambriolage) : de meilleures serrures (+1). Un des leurs tué (corps trouvé, guetteur qui ne répond plus) : plus personne ne
// pique du nez, et les rondes ne traînent plus. Sauvegardé dans s.w.wd[lieu] : [3] = adaptations acquises, [4] = méfaits comptés.
export const ADAPT = Object.freeze({ need: 2, night: 1, pick: 2, kill: 4 });
const SHIFT = Object.freeze({ night: 0, pick: 3, kill: 6 }); // compteurs de 3 bits dans [4]
export const ADAPT_FR = Object.freeze({
  night: 'des braseros aux postes, depuis qu\'on a surpris un rôdeur la nuit',
  pick: 'de meilleures serrures, depuis qu\'on a trouvé des serrures forcées',
  kill: 'des gardes qui ne ferment plus l\'œil, depuis qu\'on a perdu un des nôtres'
});

const rec = (s, id) => { const w = s.w || (s.w = {}), m = w.wd || (w.wd = {}); const r = m[id] || (m[id] = [0, 0, 0]); while (r.length < 5) r.push(0); return r; };
// Adaptations acquises par le lieu id (masque ADAPT.night | pick | kill).
export const adaptOf = (s, id) => { const r = id === undefined || id < 0 ? null : s.w && s.w.wd && s.w.wd[id]; return r ? r[3] | 0 : 0; };

// Le lieu id a subi la méthode m ('night' | 'pick' | 'kill') : le compte monte (au plus 7). Rend le compte.
export function noteMethod(s, id, m) {
  if (id === undefined || id < 0 || SHIFT[m] === undefined || adaptOf(s, id) & ADAPT[m]) return 0;
  const r = rec(s, id), sh = SHIFT[m], c = Math.min(7, ((r[4] >> sh) & 7) + 1);
  r[4] = (r[4] & ~(7 << sh)) | (c << sh);
  return c;
}

// Une fois par jour (ward.stepWardDay) : ce qui s'est répété devient la règle du guet. Rend le nombre d'adaptations nouvelles.
export function stepAdaptDay(s) {
  const M = (s.w && s.w.wd) || {}; let k = 0;
  for (const id in M) {
    const r = M[id]; if (!r[4]) continue;
    for (const m in SHIFT) {
      if (((r[4] >> SHIFT[m]) & 7) < ADAPT.need || (r[3] | 0) & ADAPT[m]) continue;
      r[3] = (r[3] | 0) | ADAPT[m]; r[4] &= ~(7 << SHIFT[m]); k++;
      s.events.push({ t: 'ward', k: 'adapt', p: +id, what: m, tick: s.tick });
    }
  }
  return k;
}
// Ce que le garde en dit (interact_ward, w_ask) : « On a … », ou ''.
export function adaptLine(s, id) {
  const a = adaptOf(s, id), out = []; for (const m in SHIFT) if (a & ADAPT[m]) out.push(ADAPT_FR[m]);
  return out.length ? ` On a ${out.join(' ; et ')}.` : '';
}
