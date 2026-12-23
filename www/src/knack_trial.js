// www/src/knack_trial.js — L'épreuve du génie et la leçon du geste (pur, headless, 0 aléa). Les points mènent jusqu'à doué ; génie
// demande une preuve que le monde a vue (feedTrial lit les événements, knackFeat est appelé par les métiers) ou la leçon d'un génie
// vivant de ce geste (« Montre-moi ton geste ») : nul ne devient génie par hasard. La leçon d'un doué ou d'un génie fait aussi gagner
// des points, sans jamais dépasser le rang du maître ; le héros garde le nom de son maître (ext.kml { famille: indice }).
// Les PNJ de métier n'ont pas d'épreuve : leur rang vient de leur vie (knack.base).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { canTeach } from './masters.js';
import { FAM, KN, famOf, trainedOf, trialMark, trialDone, announce } from './knack.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const ARMS = /^(fists|dagger|sword|axe|mace|spear|greatsword|bow|crossbow|sling)$/;
export const TRIAL = Object.freeze({
  arms: 'Vaincre un adversaire doué ou plus, ou une grande bête', shield: 'Bloquer les coups d\'un doué', throw: '',
  hammer: 'Forger une arme ou une armure d\'acier, d\'argent ou d\'astracier', smelt: 'Fondre de l\'acier, de l\'argent ou de l\'astracier',
  pot: 'Préparer un festin (tourte ou rôti)', mortar: 'Connaître douze préparations', bandage: 'Relever un allié tombé au combat',
  knife: 'Dépecer une grande bête', pickaxe: 'Extraire de l\'or, de l\'argent ou de l\'astracier', trap: 'Prendre au piège une grande bête ou un brigand',
  tame: 'Dresser une bête adulte', rite: 'Qu\'un de tes rituels porte un nom', haggle: 'Conclure une vente de cent cuivres', hatchet: '', sickle: '', rod: '', needle: ''
});
export const SHOW = Object.freeze({ fee: [0, 0, 0, 30, 80], pts: 40, big: 6 });

// Ce que demande l'épreuve de f, en clair.
export function trialText(f) {
  const t = ARMS.test(f) ? TRIAL.arms : TRIAL[f] || '';
  return t ? `${t}, ou la leçon d'un génie.` : 'Seule la leçon d\'un génie y mène.';
}
const keeps = (s, i) => i >= 0 && i < s.npcCount && !!(s.ext[i] && s.ext[i].kn);
const weapon = (s, i) => { const e = s.ext[i]; return (e && e.gear && e.gear.weapon) || 'fists'; };
const big = (s, t) => { const n = getNpc(s, t, N); return !!(n.bitFlags & FL.BEAST) && (n.level | 0) >= SHOW.big; };

// Un exploit accompli par i dans le geste f (appelé par les métiers : festin, dépeçage, mine, vente).
export const knackFeat = (s, i, f) => keeps(s, i) && trialMark(s, i, f, 'feat');

// Écoute des événements (s.taps, après feedKnack) : les exploits que le monde a vus.
export function feedTrial(s, ev) {
  for (const e of ev) {
    const t = e.t;
    if ((t === 'death' || t === 'down') && keeps(s, e.by) && e.idx >= 0 && e.idx !== e.by) {
      const f = famOf(weapon(s, e.by)); if (!ARMS.test(f)) continue;
      if (big(s, e.idx) || (!(getNpc(s, e.idx, N).bitFlags & (FL.BEAST | FL.DUMMY)) && trainedOf(s, e.idx) >= 3)) knackFeat(s, e.by, f);
    } else if (t === 'block' && e.by === 'shield' && keeps(s, e.d) && e.a >= 0 && trainedOf(s, e.a) >= 3) knackFeat(s, e.d, 'shield');
    else if (t === 'revive' && keeps(s, e.by)) knackFeat(s, e.by, 'bandage');
    else if (t === 'ritual_named') knackFeat(s, e.idx, 'rite');
    else if (t === 'tamed' && e.adult) knackFeat(s, e.by >= 0 ? e.by : s.playerIdx, 'tame');
    else if (t === 'trap' && keeps(s, e.by) && e.idx >= 0 && e.idx !== e.by && (big(s, e.idx) || getNpc(s, e.idx, N).bitFlags & FL.HOSTILE)) knackFeat(s, e.by, 'trap');
    else if (t === 'crafted' && keeps(s, e.idx)) {
      const o = e.out || '';
      if (/^ingot_(steel|silver|starsteel)$/.test(o) && e.n > 0) knackFeat(s, e.idx, 'smelt');
      else if (/^(weapon|armor)$/.test(e.cat) && /_(steel|silver|starsteel)$/.test(o)) knackFeat(s, e.idx, 'hammer');
      else if (e.cat === 'potion' && (s.ext[e.idx].pk || []).length >= 12) knackFeat(s, e.idx, 'mortar');
      else if (/^(pie|roast)$/.test(o)) knackFeat(s, e.idx, 'pot');
    }
  }
}

// « Montre-moi ton geste » : ce que l'habitant m peut montrer au héros aujourd'hui. null, ou { f, mr, hr, fee, label, why }.
export function showOffer(s, m) {
  const p = s.playerIdx; if (p < 0 || m === p || !canTeach(s, m, 0, 0)) return null;
  const e = s.ext[m] || {}, held = famOf(weapon(s, p)); let o = null;
  for (const f in FAM) {
    const mr = trainedOf(s, m, f); if (mr < 3) continue;
    const hr = trainedOf(s, p, f); if (hr >= mr && (mr < 4 || trialDone(s.ext[p], f))) continue;
    const sc = mr * 10 + (f === held ? 5 : 0); if (!o || sc > o.sc) o = { f, mr, hr, sc }; // son meilleur geste ; à rang égal, le premier de son métier
  }
  if (!o) return null;
  const trust = !!e.follow || (e.op | 0) >= 20 || (e.qs | 0) > 0 || e.spouse === p;
  o.fee = e.follow ? 0 : SHOW.fee[o.mr] * (trust ? 1 : 2);
  o.label = `Montre-moi ton geste ${FAM[o.f][2]}` + (o.fee ? ` (${o.fee} c)` : '');
  o.why = e.kl === s.day ? 'done' : getNpc(s, p, P).copper < o.fee ? 'poor' : '';
  return o;
}

// La leçon elle-même : le prix, les points (jusqu'au rang du maître), et chez un génie, l'épreuve passée par la lignée.
export function showMe(s, m) {
  const o = showOffer(s, m), p = s.playerIdx;
  if (!o) return { ok: false, text: 'Je n\'ai rien à te montrer que tu ne saches déjà.' };
  if (o.why === 'done') return { ok: false, text: 'Une fois par jour. Va t\'exercer, reviens demain.' };
  if (o.why === 'poor') return { ok: false, text: `Mon geste se paie : ${o.fee} cuivres.` };
  const me = getNpc(s, p, P), n = getNpc(s, m, N), e = s.ext[m] || (s.ext[m] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
  if (o.fee) { setNpc(s, p, { copper: me.copper - o.fee }); setNpc(s, m, { copper: n.copper + o.fee }); }
  e.kl = s.day;
  const h = s.ext[p], k = (typeof h.kn === 'object' && h.kn) || (h.kn = {}); if (k[o.f] === undefined) k[o.f] = KN.need[o.hr];
  k[o.f] = Math.max(k[o.f], Math.min(KN.need[o.mr], k[o.f] + SHOW.pts * Math.max(1, o.mr - o.hr)));
  (h.kml || (h.kml = {}))[o.f] = m; (h.knd || (h.knd = {}))[o.f] = s.day;
  s.events.push({ t: 'knack_lesson', idx: p, by: m, f: o.f, tick: s.tick });
  const at = FAM[o.f][2];
  if (o.mr >= 4 && trialMark(s, p, o.f, 'lesson')) return { ok: true, text: `Regarde ma main ${at}. Pas l'outil : la main… Voilà. Ce que je t'ai montré, mon maître me l'a montré. À toi de le porter.` };
  announce(s, p, o.f);
  return { ok: true, text: `Non, pas comme ça. ${at[0].toUpperCase() + at.slice(1)}, tout est dans le poignet… Là. Reviens demain.` };
}
