// www/src/spell_pick.js — La magie, 3 : les sorts sous le pouce (pur, 0 DOM). Un bouton par rune ou parchemin que le héros peut ouvrir. Trop loin,
// le bouton ne s'éteint pas : le sort se charge pendant qu'on s'approche (il en sortira plus fort). Un sort retenu prend le gros bouton :
// « Lâcher », et « Retenir encore » à côté. Le plus utile monte sous le pouce : le feu sur l'huile, le gel dans l'eau, le vent au bord du vide.
//   spellPick(s, me, tg) -> [{ key: 'sf:cast:<sort>:<rune|scroll>[:hold]', grp: 'cast', k: 'cast', sp, label, css, tip, best, held }]
//   castKey(clé) -> { sp, src, hold } | null
import { getNpc } from './state.js';
import { getCell } from './grid.js';
import { SPELLS, MAGE, spellsOf, orderOf } from './spells.js';
import { commit } from './sf_core.js';
import { shoveInto } from './combat_env.js';
import { elAt, EL } from './combat_chem.js';

const A = {}, B = {}, INK = "stroke='%232a2018' stroke-width='2.5' stroke-linejoin='round'";
const svg = (d) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'%3E${d}%3C/svg%3E")`;
export const SPICO = Object.freeze({ // une rune gravée par sort
  spark: svg(`%3Cpath d='M24 3c3 9 13 13 13 25a13 13 0 01-26 0c0-6 4-9 6-14 2 3 3 5 4 6 2-5 4-10 3-17z' fill='%23f08a3a' ${INK}/%3E%3Cpath d='M24 24c3 4 6 6 6 11a6 6 0 01-12 0c0-5 4-6 6-11z' fill='%23ffe08a'/%3E`),
  ice: svg("%3Cpath d='M24 4v40M7 14l34 20M41 14L7 34M24 11l-5-5M24 11l5-5M24 37l-5 5M24 37l5 5M13 17.5l-7 1M35 30.5l7-1M35 17.5l7 1M13 30.5l-7-1' stroke='%23bfe8ff' stroke-width='3.4' stroke-linecap='round' fill='none'/%3E"),
  glow: svg(`%3Ccircle cx='24' cy='24' r='9' fill='%23fff6d0' ${INK}/%3E%3Cpath d='M24 3v7M24 38v7M3 24h7M38 24h7M9 9l5 5M34 34l5 5M39 9l-5 5M14 34l-5 5' stroke='%23fff0b0' stroke-width='3.4' stroke-linecap='round'/%3E`),
  gust: svg("%3Cpath d='M4 17h24c8 0 8-11 1-11-4 0-6 3-5 6M4 25h33c9 0 9 12 1 12-4 0-6-3-5-6M4 33h16c7 0 7 9 1 9-3 0-4-2-4-4' fill='none' stroke='%23dfe8ee' stroke-width='3.6' stroke-linecap='round'/%3E"),
  sleep: svg(`%3Cpath d='M30 5a19 19 0 1013 30A16 16 0 0130 5z' fill='%23c9c6f0' ${INK}/%3E%3Cpath d='M30 14h8l-8 9h8' fill='none' stroke='%23fff' stroke-width='3'/%3E`),
  bolt: svg(`%3Cpath d='M28 2L9 27h12l-5 19 23-27H26z' fill='%23fff3a0' ${INK}/%3E`),
  dead: svg(`%3Cpath d='M24 5c11 0 17 7 17 16 0 6-3 9-6 11v8H13v-8c-3-2-6-5-6-11C7 12 13 5 24 5z' fill='%23d8d2c4' ${INK}/%3E%3Ccircle cx='17' cy='22' r='4.5' fill='%23352048'/%3E%3Ccircle cx='31' cy='22' r='4.5' fill='%23352048'/%3E%3Cpath d='M20 40v-5M24 40v-5M28 40v-5' stroke='%232a2018' stroke-width='2'/%3E`),
  leech: svg(`%3Cpath d='M24 4c6 11 13 17 13 26a13 13 0 01-26 0c0-9 7-15 13-26z' fill='%23a01824' ${INK}/%3E%3Cpath d='M31 31a7 7 0 01-7 7' fill='none' stroke='%23f0a0a0' stroke-width='3' stroke-linecap='round'/%3E`)
});

// Ce que le lieu et l'instant font valoir à un sort (0 : ordinaire).
function worth(s, me, tg, k) {
  if (tg < 0) return k === 'glow' ? 0.5 : 0; const a = Object.assign({}, getNpc(s, me, A)), t = Object.assign({}, getNpc(s, tg, B)), el = elAt(s, t.gridX, t.gridY), wet = (getCell(s.grid, t.gridX, t.gridY) & 15) === 4 || el === EL.WATER, rain = s.weather === 2 || s.weather === 3;
  if (k === 'spark') return el === EL.OIL ? 4 : rain ? 0.6 : 2; if (k === 'ice') return wet || rain ? 3.5 : 1.8; if (k === 'bolt') return wet || rain ? 4 : 3; if (k === 'gust') { const r = shoveInto(s, a, t, tg); return /^(drop|fire)$/.test(r.into) ? 4.5 : r.into === 'wall' ? 2 : 0.8; }
  if (k === 'sleep') return t.hp > t.maxHp * 0.6 ? 2.2 : 1; if (k === 'leech') return a.hp < a.maxHp * 0.5 ? 3.6 : 1.5; return k === 'dead' ? 2.1 : 0.7;
}
export function spellPick(s, me, tg) {
  const cb = s.combat, have = spellsOf(s, me), h = cb && cb.chg && cb.chg[me], mage = !!orderOf(s, me), L = []; if (!have.length && !h) return L;
  const put = (q, hold, x) => { const c = SPELLS[q.k]; L.push(Object.assign({ key: `sf:cast:${q.k}:${q.src}${hold ? ':hold' : ''}`, grp: 'cast', k: 'cast', sp: q.k, ap: 0, icon: 'book', css: SPICO[q.k], label: c.fr, off: false, tip: (q.src === 'scroll' ? 'Parchemin, un seul usage. ' : '') + c.does }, x)); };
  if (h) { const q = { k: h.sp, src: h.src }, t = q.k === 'glow' && tg < 0 ? -1 : tg, out = t >= 0 && commit.plays.cast.far(s, me, { sp: h.sp, t }); put(q, false, { label: `Lâcher : ${SPELLS[h.sp].fr}`, held: 1, best: true, off: out || (t < 0 && h.sp !== 'glow'), why: 'Trop loin, ou caché' }); if (h.n < MAGE.most) put(q, true, { label: 'Retenir encore', best: true, tip: 'Le sort enfle. Un coup reçu, et il éclate dans vos mains.' }); return L; }
  let bw = 0, bk = null; for (const q of have) { const far = q.k !== 'glow' && (tg < 0 || commit.plays.cast.far(s, me, { sp: q.k, t: tg })), w = worth(s, me, tg, q.k) * (far ? 0.7 : 1) * (q.src === 'scroll' && !mage ? 0.8 : 1); if (tg < 0 && q.k !== 'glow') { put(q, true, { label: `Charger : ${SPELLS[q.k].fr}` }); continue; } put(q, far, far ? { label: `Charger : ${SPELLS[q.k].fr}`, tip: 'Trop loin : le sort se charge en attendant, et sortira plus fort.' } : {}); if (w > bw) { bw = w; bk = L[L.length - 1]; } }
  if (bk && (mage || bw >= 3.5)) bk.best = true; for (const q of have) if (L.every((e) => e.sp !== q.k || !/:hold$/.test(e.key)) && mage) put(q, true, { label: `Charger : ${SPELLS[q.k].fr}`, tip: 'Un souffle de plus, et bien plus fort. Un coup reçu, et il éclate dans vos mains.' });
  return L;
}
export function castKey(key) { const m = /^sf:cast:(\w+):(rune|scroll)(:hold)?$/.exec(key); return m && SPELLS[m[1]] ? { sp: m[1], src: m[2], hold: m[3] ? 1 : 0 } : null; }
