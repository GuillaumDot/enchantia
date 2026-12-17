// www/src/quest_home.js — Où habite celui qui t'a confié une quête, ou ton maître d'apprentissage (pur, 0 DOM/Three/aléa). Le logis
// se dit comme on le dit au bourg : « à Brumeval, au nord de la place, à côté de la forge » (repères tirés du tracé du bourg : la place
// et son puits, le marché, la taverne, le temple, la forge…). Le commanditaire le dit en confiant l'ouvrage, l'habitant à qui on le
// demande aussi (s'il veut bien, reserve.js) ; le journal l'écrit sous la quête (ui_quests.js) et la carte marque chaque logis
// (map_data.knownPlaces.more : « Logis de … », « Maître … ») tant que la quête ou l'apprentissage dure. Rien de sauvegardé.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { personOf } from './npc_names.js';
import { questLog } from './quests.js';
import { townNear } from './quest_data.js';
import { knownPlaces } from './map_data.js';

const FL = MATH_CAPS.FLAGS, N = {};
const LOC = { tavern: 'la taverne', tavern_port: 'la taverne du port', smithy: 'la forge', mill: 'le moulin', market: 'le marché', temple: 'le temple', barracks: 'la caserne',
  prison: 'la prison', bathhouse: 'les bains', herbalist: 'l\'herboriste', stable: 'l\'écurie', black_market: 'le marché noir', cemetery: 'le cimetière', granary: 'le grenier' };
const DIR = ['à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest', 'au nord', 'au nord-est'];
const near = (l) => (/^(la |l')/.test(l) ? 'à côté de ' + l : l.startsWith('le ') ? 'à côté du ' + l.slice(3) : 'à côté des ' + l.slice(4));
const at = (l) => (l.startsWith('le ') ? 'au ' + l.slice(3) : l.startsWith('les ') ? 'aux ' + l.slice(4) : 'à ' + l);
const dirOf = (dx, dy) => DIR[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8];
const alive = (s, i, eid) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, N).bitFlags & FL.ALIVE) && (eid === undefined || getNpc(s, i, N).entityId === eid);

// Le logis de l'habitant i : [x, y] (sa maison, sinon le seuil où il dort), null pour qui vit sur la route (roulier, vagabond, recrue).
export function homeAt(s, i) {
  const e = s.ext[i]; if (!e || e.follow || e.cart !== undefined || e.walk) return null;
  const h = e.house || e.home; return h && Number.isFinite(h[0]) ? [h[0], h[1]] : null;
}

// Où se trouve la case (x, y), dit comme au bourg : { town, line } ; line = « au nord de la place, à côté de la forge ».
export function whereSay(x, y) {
  let T = null, bd = 1e9; for (const t of SETTLEMENTS) { const d = Math.hypot(t.x - x, t.y - y); if (d <= (t.r || 4) + 8 && d < bd) { bd = d; T = t; } }
  if (!T) { const k = townNear(x, y); return { town: k || '', line: k ? `dans les parages de ${k}` : 'loin de tout bourg' }; }
  let L = null, ld = 1e9; for (const l of T.lots || []) if (l.loc && LOC[l.loc]) { const d = Math.hypot(l.x - x, l.y - y); if (d < ld) { ld = d; L = LOC[l.loc]; } }
  if (T.market) { const d = Math.hypot(T.market[0] - x, T.market[1] - y); if (d < ld) { ld = d; L = LOC.market; } }
  const dx = x - T.x, dy = y - T.y, d0 = Math.hypot(dx, dy);
  if (L && ld < 0.5) return { town: T.name, line: at(L) }; // la case est ce lieu même (le lot de la taverne)
  const part = d0 < 5 ? 'sur la place' : `${dirOf(dx, dy)} de la place${d0 > (T.r || 10) * 0.7 ? ', au bout du bourg' : ''}`;
  return { town: T.name, line: L && ld <= 2.5 && d0 >= 5 ? `${near(L)}, ${part}` : L && ld <= 9 ? `${part}, ${near(L)}` : part };
}

// Ce que i dit de son logis, à la première personne (« J'habite à Brumeval, au nord de la place, à côté de la forge. »), ou ''.
export function homeLine(s, i) {
  const h = homeAt(s, i); if (!h) return '';
  const w = whereSay(h[0], h[1]), e = s.ext[i] || {}, tn = w.town ? `à ${w.town}, ` : '';
  const wk = e.work && Math.hypot(e.work[0] - h[0], e.work[1] - h[1]) > 6 ? whereSay(e.work[0], e.work[1]).line : '';
  return `J'habite ${tn}${w.line}.` + (wk ? ` Le jour, je suis à l'ouvrage, ${wk} ; le soir, chez moi.` : ' Le soir, tu me trouveras chez moi.');
}
// En confiant l'ouvrage : où revenir le voir.
homeLine.back = (s, i) => { const h = homeAt(s, i), w = h && whereSay(h[0], h[1]); return w ? `Quand ce sera fait, viens me voir : j'habite ${w.town ? `à ${w.town}, ` : ''}${w.line}.` : ''; }; // court : le détail est au journal

// Le logis du commanditaire de la quête q (toujours en vie) : { x, y, line, who } ou null.
export function questHome(s, q) {
  if (!q || q.done || !alive(s, q.idx, q.giver)) return null;
  const h = homeAt(s, q.idx); if (!h) return null; const w = whereSay(h[0], h[1]);
  return { x: h[0], y: h[1], line: (w.town ? w.town + ', ' : '') + w.line, who: q.who || personOf(s, q.idx).first };
}
// Le maître d'apprentissage du héros (apprentice_hero.js : ext.ap = [maître, métier, étape, jour, eid]) : { i, x, y, line, who } ou null.
export function masterHome(s) {
  const a = (s.ext[s.playerIdx] || {}).ap; if (!a || !alive(s, a[0], a[4])) return null;
  const h = homeAt(s, a[0]); if (!h) return null; const w = whereSay(h[0], h[1]);
  return { i: a[0], x: h[0], y: h[1], line: (w.town ? w.town + ', ' : '') + w.line, who: personOf(s, a[0]).first };
}

// Les logis à marquer sur la carte et la boussole (knownPlaces.more) : commanditaires des quêtes en cours, maître d'apprentissage.
export function homePlaces(s, out) {
  const wp = s.settings && s.settings.wp, seen = new Set(), put = (x, y, name) => { const k = x * 4096 + y; if (seen.has(k) || (wp && wp.x === x && wp.y === y)) return; seen.add(k); out.push({ x, y, kind: 'home', name: name.slice(0, 24), icon: '⌂' }); };
  const m = masterHome(s); if (m) put(m.x, m.y, 'Maître ' + m.who);
  for (const q of questLog(s)) { const h = questHome(s, q); if (h) put(h.x, h.y, 'Logis de ' + h.who); }
  return out;
}
// Une fois par monde (views_talk.installViews) : la carte marque les logis, à la suite des lieux baptisés (toponym.js).
export function installQuestHome() {
  const prev = knownPlaces.more; if (prev && prev.qh) return false;
  const f = (s, out) => { if (prev) prev(s, out); homePlaces(s, out); }; f.qh = 1; knownPlaces.more = f;
  return true;
}
