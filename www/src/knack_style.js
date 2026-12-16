// www/src/knack_style.js — Le style né de la pratique (pur, headless, 0 aléa). Deux épéistes doués ne se battent pas pareil : chaque
// main garde la trace de ce qu'elle a fait (ext.kst { famille: [assaut, garde, achève, ruse] }, héros et recrues seulement) et prend
// le nom de ce qu'elle fait le plus : « Lame de garde », « Poing du renard », « Corde sans merci ». Rien ne se choisit dans un menu :
// le style suit les gestes, et dérive si l'on change de manière (les compteurs se divisent par deux en passant 250).
// Le style compte à partir de doué (rang appris 3) : assaut +3 précision, garde +4 % parade et blocage, sans merci +8 % aux dégâts
// hauts, ruse +3 % de critique ; une main complète (rien ne domine) +2 précision et +2 % parade.
export const STY = Object.freeze({
  axes: ['atk', 'grd', 'fin', 'ruse'], fr: ['d\'assaut', 'de garde', 'sans merci', 'du renard'], word: ['assaut', 'garde', 'achève', 'ruse'],
  min: 20, lead: 0.36, top: 250,
  fx: { atk: { acc: 3 }, grd: { parry: 0.04, block: 4 }, fin: { hi: 0.08 }, ruse: { crit: 0.03 }, all: { acc: 2, parry: 0.02 } },
  say: { atk: 'Précision +3', grd: 'Parade +4 %, blocage +4 %', fin: 'Dégâts hauts +8 %', ruse: 'Critique +3 %', all: 'Précision +2, parade +2 %' }
});
const NOUN = Object.freeze({ fists: 'Poing', dagger: 'Lame', sword: 'Lame', greatsword: 'Lame', axe: 'Fer', mace: 'Fer', spear: 'Pointe',
  shield: 'Bouclier', bow: 'Corde', crossbow: 'Corde', sling: 'Corde', throw: 'Bras' });
export const styled = (f) => !!NOUN[f];

// Un geste de la famille f, compté sur l'axe a (0 assaut, 1 garde, 2 achève, 3 ruse), n fois.
export function styleFeed(e, f, a, n = 1) {
  if (!e || !NOUN[f]) return;
  const k = e.kst || (e.kst = {}), v = k[f] || (k[f] = [0, 0, 0, 0]);
  v[a] += n; if (v[a] > STY.top) for (let j = 0; j < 4; j++) v[j] = v[j] >> 1; // la main dérive vers ce qu'elle fait maintenant
}

// Style de la famille f : null si trop peu de gestes, sinon { k (axe ou 'all'), name, share (0..1), say }.
function top(v) { let b = 0; for (let j = 1; j < 4; j++) if (v[j] > v[b]) b = j; return b; }
function keyOf(e, f) { // axe dominant, 'all' si rien ne domine, '' si trop peu de gestes (sans allocation : lu à chaque coup)
  const v = e && e.kst && e.kst[f]; if (!v || !NOUN[f]) return '';
  const tot = v[0] + v[1] + v[2] + v[3]; if (tot < STY.min) return '';
  const b = top(v); return v[b] / tot < STY.lead ? 'all' : STY.axes[b];
}
export function styleOf(e, f) {
  const k = keyOf(e, f); if (!k) return null;
  const v = e.kst[f], b = top(v), share = v[b] / (v[0] + v[1] + v[2] + v[3]), all = k === 'all';
  return { k, name: all ? `${NOUN[f]} complet${NOUN[f] === 'Lame' || NOUN[f] === 'Corde' || NOUN[f] === 'Pointe' ? 'e' : ''}` : `${NOUN[f]} ${STY.fr[b]}`, share, say: STY.say[k], word: all ? 'tout' : STY.word[b] };
}

// Bonus du style pour l'effet what (acc, parry, block, crit, hi) : 0 tant que la main n'est pas douée (tr < 3).
export function styleFx(e, f, what, tr) {
  if (tr < 3) return 0;
  const k = keyOf(e, f); return k ? STY.fx[k][what] || 0 : 0;
}
