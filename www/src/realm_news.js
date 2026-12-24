// www/src/realm_news.js — Ce qu'on sait du royaume : seulement ce qui est arrivé jusqu'à soi, puis ce qu'on a entendu (pur).
// Une nouvelle part du lieu où elle s'est passée et ne voyage qu'avec des gens (tidings.js : rouliers, cavaliers, lettres, Gazette) ;
// sans registre des nouvelles (tests unitaires), elle avance ~120 cases par jour et s'oublie après 6 jours. L'état durable (le roi,
// la dîme, l'humeur d'un bourg, la solde de sa garnison) se dit sur place. La règle vaut pour tout le monde : realmNews(s, x, y) donne ce
// que sait n'importe quel habitant à sa case. Le héros ne retient (hearRealm) que ce qu'on lui a dit, ou ce qu'il a vu de ses yeux.
// Importance : 1 utile (une bulle suffit), 2 important (mérite un plan rapproché sur celui qui parle). L'onglet Royaume lit heardBrief.
import { SETTLEMENTS } from './settlement.js';
import { getNpc } from './state.js';
import { CROWN, kingOf } from './crown.js';
import { UNREST, PLOT_FR, GRIEF_FR, unrestOf } from './unrest.js';

export const NEWS = Object.freeze({ spread: 120, forget: 6, keep: 16, local: 10, witness: 8 });
// Ce qu'en dit un habitant, et son importance. at = nom du lieu (« à Rochefer »).
export const NEWS_SAY = Object.freeze({
  reign: [0, () => 'Le roi tient toujours sa cour à Brumeval.'], crowned: [2, () => 'On a couronné un nouveau roi à Brumeval !'],
  vacant: [2, () => 'Le roi est mort, et personne ne tient plus le trône.'], tax_up: [1, () => 'Le conseil du roi a relevé la dîme. Encore.'],
  tax_down: [1, () => 'Le conseil du roi a allégé la dîme, pour une fois.'], arrears: [1, (at) => `La solde en retard a été payée ${at}.`],
  mutiny: [2, (at) => `La troupe gronde ${at} : elle n'est plus payée.`], mutiny_end: [1, (at) => `Les soldats ${at} ont touché leur solde, ils se calment.`],
  guild: [1, (at) => `Les marchands ${at} murmurent contre la dîme.`], guild_end: [1, (at) => `Les marchands ${at} ont cessé de murmurer.`],
  strike: [2, (at) => `Grève de la dîme ${at} ! Les marchands refusent de payer le roi.`], crushed: [2, (at) => `Le roi a brisé la grève ${at}, et le meneur est en geôle.`],
  conceded: [2, (at) => `Le roi a cédé aux marchands ${at} : la dîme baisse.`], ec_end: [1, () => 'On dit que les Écorcheurs n\'ont plus de chef.'],
  coup_foiled: [2, () => 'Les Écorcheurs ont tenté un coup sur le trésor du roi. La garde les a repoussés !'],
  treasury_robbed: [2, () => 'Le trésor du roi a été pillé ! Les Écorcheurs, à ce qu\'on dit.'], plot_bared: [2, (at) => `Un complot démasqué ${at} !`],
  debt_paid: [1, () => 'La couronne a remboursé ce qu\'elle devait.'],
  pretender: [2, (at) => `Quelqu'un s'est levé ${at} contre le roi : il se dit plus digne du trône, et les bourgs en colère le suivent.`],
  usurped: [2, () => 'Le roi est tombé ! Le prétendant a pris le manoir de Brumeval et se fait couronner.'],
  rising_crushed: [2, (at) => `La révolte ${at} est brisée, et son meneur croupit en geôle.`], pretender_end: [1, (at) => `Le prétendant ${at} a renoncé : le roi s'est repris.`],
  heir_crowned: [2, () => 'Le roi est mort ! Son héritier a ceint la couronne à Brumeval.'], relief: [1, (at) => `Le roi a fait venir du ravitaillement ${at}, à la demande du maire.`],
  works: [1, (at) => `Le roi paie les planches pour refaire les toits ${at}.`], levy: [1, (at) => `Le roi renforce la garnison ${at}.`],
  refused: [1, (at) => `Le roi a rejeté la requête du maire ${at}. Ça grogne.`], feast: [1, () => 'Grande fête à la cour de Brumeval : le roi régale la ville.'],
  aid: [1, () => 'Le roi a demandé une aide aux bourgs les plus riches : son trésor est à sec.'],
  mayor_new: [1, (at) => `Un nouveau maire tient la mairie ${at}.`], // codes de la famille royale, de l'audience et des maires (royals.js, crown_rule.js, mayor.js)
  aim_grow: [1, () => 'On dit que le roi veut agrandir son royaume. Il paie pour qu\'on bâtisse.'], aim_closed: [1, () => 'Le roi ne veut plus d\'étrangers dans sa capitale.'],
  aim_purge: [2, () => 'Le roi a juré d\'en finir avec les brigands. Sa troupe bat la campagne.'], aim_battue: [1, () => 'Le roi ordonne des battues contre les loups.'],
  aim_selfish: [1, () => 'Le roi ne pense plus qu\'à lui et aux siens, pendant que les bourgs se serrent la ceinture.'], aim_tyrant: [2, () => 'Le roi gouverne par la peur. On baisse la voix quand on parle de lui.'],
  aim_beloved: [1, () => 'Le roi se fait proche de son peuple : on dit qu\'il écoute les petites gens.'], purge: [2, (at) => `La troupe du roi est tombée sur un camp de brigands près ${ofAt(at)}.`],
  cull: [1, (at) => `Battue royale contre les loups près ${ofAt(at)}.`], grow: [1, (at) => `Le roi paie planches et maçons ${at}.`], king_road: [1, (at) => `Le roi fait ouvrir une route ${at}.`],
  gates: [1, () => 'On a reconduit des mendiants hors de la capitale : le roi n\'en veut plus.'], selfish: [1, () => 'La famille royale a encore puisé dans le trésor.'],
  tyrant: [2, () => 'On a pendu un pauvre hère à Brumeval, pour l\'exemple.'], largesse: [1, () => 'Le roi a fait l\'aumône aux pauvres de Brumeval.'],
  tribute: [2, (at) => `Le maire ${ofAt(at)} paie tribut aux brigands pour qu'ils laissent le bourg en paix.`], expel: [1, (at) => `Le maire a chassé un habitant ${at}.`],
  town_grow: [1, (at) => `Le maire fait bâtir ${at}.`], loyal_gift: [1, (at) => `Le maire ${ofAt(at)} envoie de l'or au trésor du roi.`],
  defy: [2, (at) => `Le maire ${ofAt(at)} tient tête au roi : le bourg ne versera plus la dîme.`],
  peace: [2, (at) => `Le roi a fait cesser une querelle de bourgs ${at} : la trêve est jurée devant lui.`], charter: [2, (at) => `Le roi a accordé une charte ${at} : ses rouliers ne paient plus l'octroi.`] });

const TAX_SAY = ['Cette année, le roi ne lève aucune dîme.', 'La dîme est légère cette année.', 'La dîme est ordinaire cette année, ni plus ni moins.', 'La dîme est lourde cette année.',
  'La dîme est écrasante cette année : on ne s\'en relèvera pas.'];
const N = {}, TOWNS = SETTLEMENTS.filter((t) => t.r > 0), CAP = SETTLEMENTS[CROWN.seat];
const placeAt = (at) => SETTLEMENTS[at] || CAP;
const ofAt = (at) => at.replace(/^à /, 'de ').replace(/^aux /, 'des '); // « à Rochefer » -> « de Rochefer »
const inWord = (T) => (T.name.startsWith('Les ') ? 'aux ' + T.name.slice(4) : 'à ' + T.name);
const ofWord = (T) => (T.name.startsWith('Les ') ? 'des ' + T.name.slice(4) : 'de ' + T.name);
const townAt = (x, y) => { let b = null, bd = 1e9; for (const T of TOWNS) { const d = Math.hypot(T.x - x, T.y - y) - T.r; if (d < bd) { bd = d; b = T; } } return bd <= NEWS.local ? b : null; };
const reached = (s, at, day, x, y, code) => { // quelqu'un l'a-t-il apportée jusqu'ici (tidings.js, branché par installTidings) ? Sans registre : ~120 cases par jour
  const r = realmNews.reach ? realmNews.reach(s, `r:c:${day}:${code}:${at}`, x, y) : null; if (r !== null) return r;
  const T = placeAt(at); return s.day - day <= NEWS.forget && Math.max(0, Math.hypot(T.x - x, T.y - y) - T.r) <= (s.day - day + 0.5) * NEWS.spread; };
const de = (g) => (g.startsWith('les ') ? 'des ' + g.slice(4) : g.startsWith('le ') ? 'du ' + g.slice(3) : /^une? /.test(g) ? 'd\'' + g : 'de ' + g);
const band = (v, a, b) => (v >= b ? 2 : v >= a ? 1 : 0);

// Faits arrivés jusqu'à la case (x, y) ce jour : [{ id, lvl, line, at, day }], les plus importants et les plus frais d'abord.
export function realmNews(s, x, y) {
  const R = s.w && s.w.rk, out = []; if (!R) return out;
  for (const [day, code, at] of R.log) if (NEWS_SAY[code] && reached(s, at, day, x, y, code)) out.push(item(s, `r:c:${day}:${code}:${at}`, day));
  const k = kingOf(s), lv = k >= 0 ? getNpc(s, k, N).level : 0;
  out.push(item(s, k >= 0 ? `r:k:${band(lv, 12, 16)}:${band(R.c, 400, 1500)}` : 'r:k:v', s.day), item(s, `r:t:${R.tax}`, s.day));
  const T = townAt(x, y);
  if (T) {
    const u = unrestOf(s, T.id), why = u.why.slice(0, 2);
    if (u.a >= 10 || u.st) out.push(item(s, `r:m:${T.id}:${band(u.a, UNREST.calm, UNREST.murmur)}:${u.st ? u.kind : 0}:${why.join(':')}`, s.day));
    const g = R.u.findIndex((U) => U && U.t === T.id && U.n > 0); if (g >= 0) out.push(item(s, `r:g:${g}:${Math.min(9, R.u[g].n)}:${T.id}`, s.day));
    if (T.id === CROWN.seat && (R.ec[0] | 0) >= 60) out.push(item(s, `r:e:${band(R.ec[0], 60, 85)}`, s.day));
  }
  return out.filter((n) => n.line).sort((a, b) => b.lvl - a.lvl || b.day - a.day);
}

// Le héros entend le fait id (by : l'habitant qui parle, ou -1). true si c'est nouveau pour lui. Un même sujet garde sa dernière version.
export function hearRealm(s, id, by = -1) {
  const R = s.w && s.w.rk; if (!R || typeof id !== 'string' || !id.startsWith('r:')) return false;
  const H = R.hd || (R.hd = []), slot = slotOf(id); if (H.some((h) => h[0] === id)) return false;
  const old = H.findIndex((h) => slotOf(h[0]) === slot); if (old >= 0) H.splice(old, 1);
  H.unshift([id, s.day]); if (H.length > NEWS.keep) H.length = NEWS.keep;
  return true;
}
const slotOf = (id) => { const p = id.split(':'); return p[1] === 'c' ? id : p[1] === 'm' || p[1] === 'g' ? p.slice(0, 3).join(':') : p.slice(0, 2).join(':'); };
// Tout ce que sait un habitant à sa case, retenu d'un coup (le héros a écouté longuement, ou c'est le roi qui parle). Rend le nombre de faits neufs.
export function hearAll(s, x, y, by = -1, minLvl = 1) { let n = 0; for (const it of realmNews(s, x, y)) if (it.lvl >= minLvl && hearRealm(s, it.id, by)) n++; return n; }
// Ce qui se passe sous les yeux du héros : une nouvelle du jour née à moins de quelques cases de lui (appelé chaque nouveau jour et après un dialogue).
export function witnessRealm(s, x, y) {
  const R = s.w && s.w.rk; let n = 0; if (!R) return n;
  for (const [day, code, at] of R.log) { const T = placeAt(at); if (day >= s.day - 1 && NEWS_SAY[code] && Math.hypot(T.x - x, T.y - y) <= T.r + NEWS.witness && hearRealm(s, `r:c:${day}:${code}:${at}`)) n++; }
  return n;
}

// Une nouvelle relue depuis son id (l'id porte ce qui a été entendu, pas l'état d'aujourd'hui).
export function newsItem(s, id, day = s.day) { return item(s, id, day); }
function item(s, id, day) {
  const p = id.split(':'), o = { id, lvl: 1, line: '', at: -1, day, kind: p[1] };
  if (p[1] === 'c') { const say = NEWS_SAY[p[3]]; o.day = +p[2]; o.at = +p[4]; if (say) { o.lvl = say[0]; o.line = say[1](inWord(placeAt(o.at))); } }
  else if (p[1] === 'k') o.lvl = p[2] === 'v' || p[2] === '0' || p[3] !== '1' ? 1 : 0, o.line = p[2] === 'v' ? 'Le trône est vide. Personne ne lève plus la dîme, personne ne paie plus les soldats.'
    : `${['On dit le trône du roi chancelant', 'La garde du roi est solide', 'Le roi tient le royaume d\'une main de fer'][+p[2]]}, et son trésor ${['sonne creux', 'tient', 'déborde'][+p[3]]}.`;
  else if (p[1] === 't') o.lvl = p[2] === '2' ? 0 : 1, o.line = TAX_SAY[+p[2]] || TAX_SAY[2];
  else if (p[1] === 'm') { const T = SETTLEMENTS[+p[2]], st = +p[4], why = p.slice(5).filter(Boolean).map((g) => GRIEF_FR[g]).filter(Boolean); o.at = +p[2]; o.lvl = +p[3] >= 2 || st ? 2 : 1;
    o.line = T ? `${['On se plaint un peu', 'On murmure', 'La colère gronde'][+p[3]]} ${inWord(T)}${why.length ? ', surtout ' + why.map(de).join(' et ') : ''}.` + (st ? ` ${PLOT_FR[st][0].toUpperCase() + PLOT_FR[st].slice(1)} s'agite.` : '') : ''; }
  else if (p[1] === 'g') { const T = SETTLEMENTS[+p[4]]; o.at = +p[4]; o.lvl = +p[3] >= 4 ? 2 : 1; o.line = T ? `Les soldats ${ofWord(T)} ne sont plus payés depuis ${p[3]} jour${+p[3] > 1 ? 's' : ''}.` : ''; }
  else if (p[1] === 'e') { o.lvl = 2; o.at = CROWN.seat; o.line = +p[2] >= 2 ? 'On dit que les Écorcheurs vont frapper le trésor du roi, et bientôt.' : 'Des mendiants de la place parlent d\'hommes des bois qui paient bien pour savoir qui garde le trésor.'; }
  return o;
}

// Ce que le héros a entendu, pour l'onglet Royaume : [{ id, kind, lvl, line, at, day, heard }] du plus récent au plus ancien.
export function heardBrief(s) {
  const R = s.w && s.w.rk; if (!R) return [];
  return (R.hd || []).map(([id, d]) => Object.assign(item(s, id, d), { heard: d })).concat(heardBrief.more ? heardBrief.more(s) : []); // pactes, portes fermées, rixes entendus (amity_talk.js)
}
