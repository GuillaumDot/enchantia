// www/src/talk_show.js — Familles des réponses et cadence du texte du PNJ (pur : 0 DOM/Three/aléa, cœur headless)
// Familles : à la racine d'un dialogue, les réponses se rangent selon l'intention du héros (le connaître, les nouvelles, entre nous,
// ordres, affaires, travail, guet, menace) ; ui_dialog.js les montre en tiroirs dépliables. Ce qui presse (sa question, une suite à un
// refus, une quête à rendre, une clé inconnue d'ici) reste en tête, à découvert : rien ne se perd dans un tiroir. Un choix peut dire sa
// famille par c.fam ('now' : en tête). Cadence : le texte se dévoile mot à mot, il respire aux ponctuations, plus vite s'il est long.

export const TALK_FAM = Object.freeze([['know', 'Parler de lui', 'Parler d\'elle'], ['news', 'Nouvelles et pays'], ['us', 'Entre nous'], ['team', 'Ordres'],
  ['deal', 'Affaires'], ['work', 'Travail et leçons'], ['ward', 'Le guet et la loi'], ['hot', 'Durcir le ton']].map((f) => Object.freeze(f)));
export const FAM = Object.freeze({ flat: 7, rows: 9 }); // jusqu'à 7 réponses (sans l'adieu) : une seule colonne, sans tiroirs ; rows : lignes à la racine (touches 1 à 9)
const LAST = ['hot', 'ward', 'us', 'work', 'deal', 'news', 'team']; // quand la conversation prend la place : les tiroirs qui se rangent d'abord dans « Autre chose » ; les ordres d'une recrue en dernier

// Clé exacte d'abord (jb:work), puis sa racine avant « : » (lore:ask -> lore). Inconnue : en tête (un fil qui ajoute un sujet le voit).
const KEYS = { know: 'who why doing r_life r_rank home vw w_trip w_docs mate:past cart:load bd:who bd:why gd:who gd:why rd:where fy:lord',
  news: 'news said past way bt:tip gd:tip r_king r_audience mem:tell mem:heroes lore tell boast',
  us: 'look mt:ties mem:me gift hire s_court marry s_wed s_home s_key r_alms bd:join bd:share bd:leave bd:come gd:join gd:leave gd:nod fy:lure l_soul l_confess l_penance',
  team: 'come stay dismiss ms mo fy',
  deal: 'mp trade market change tools heal w_paper w_readme s_buy bt tx gd:share gd:fence',
  work: 'work turnin jb ap s_job s_report s_fire lesson show w_lesson cart:push cart:mend cart:care cart:do:axle cart:do:nail cart:do:grease cart:do:wheel',
  ward: 'w_ask w_fund w_perm w_pass w_look w_down r_denounce gd:tell r_lend s_law l_laws',
  hot: 'rob s_fight heist cart:rob strike h_fight defy threat menace',
  now: 'fo re ans favor mq exp jb:work jb:pay rd:part blood_who blood_tell tx:get' }; // sa question en tête, une faveur due, l'expédition, le patron qui attend, le sang qui coule ; rs_* (après un refus) : inconnues donc en tête
const F = new Map(); for (const f in KEYS) for (const k of KEYS[f].split(' ')) F.set(k, f);

// Famille d'un choix { k, fam? } : clé de TALK_FAM, ou 'now' (montré en tête, hors tiroir).
export function famOf(c) {
  if (c.fam) return c.fam;
  const k = c.k || '', j = k.indexOf(':');
  return F.get(k) || (j > 0 && F.get(k.slice(0, j))) || 'now';
}

// Range une liste de choix : { flat, now, fams: [{ f, label, items }], bye }. flat : trop peu de choix, ou aucune famille d'au moins deux.
export function famGroup(list, o = {}) {
  const by = new Map(), now = [], bye = [];
  for (const c of list) { if (c.k === 'bye') { bye.push(c); continue; } const f = famOf(c); if (f === 'now') now.push(c); else { if (!by.has(f)) by.set(f, []); by.get(f).push(c); } }
  const fams = TALK_FAM.filter((t) => by.has(t[0])).map(([f, a, b]) => ({ f, label: o.fem && b ? b : a, items: by.get(f).sort((x, y) => (y.top | 0) - (x.top | 0)) })); // top : ce qu'on dit le plus souvent, en premier
  const flat = list.length - bye.length <= (o.flat || FAM.flat) || !fams.some((g) => g.items.length > 1), room = Math.max(3, FAM.rows - bye.length - now.length);
  if (!flat && fams.length > room) { // sa question, le fil de la conversation : le reste se serre, rien ne se perd
    const out = new Set(LAST.filter((f) => by.has(f)).slice(0, fams.length - room + 1)), rest = fams.filter((g) => out.has(g.f));
    return { flat, now, fams: fams.filter((g) => !out.has(g.f)).concat({ f: 'more', label: 'Autre chose', items: rest.flatMap((g) => g.items) }), bye };
  }
  return { flat, now, fams, bye };
}

// Cadence : [[début, fin, attente], …] pour chaque mot de text à partir de from (fin : espaces compris ; attente : avant le mot suivant, s).
export const PACE = Object.freeze({ cps: 46, word: 0.03, comma: 0.13, semi: 0.2, stop: 0.3, most: 4.5 }); // most : un long texte va plus vite (frappe ~4,5 s au plus)
export function paceOf(text, from = 0) {
  const out = [], re = /\S+\s*/g; let sum = 0;
  re.lastIndex = from;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const w = m[0].trimEnd().replace(/[»"')\]]+$/, ''), c = w.slice(-1), stop = /[.!?…]/.test(c) ? PACE.stop : /[;:]/.test(c) ? PACE.semi : /[,—–]/.test(c) ? PACE.comma : 0, d = w.length / PACE.cps + PACE.word + stop;
    out.push([m.index, m.index + m[0].length, d]); sum += d;
  }
  const k = sum > PACE.most ? PACE.most / sum : 1; if (k < 1) for (const p of out) p[2] *= k; // même souffle, plus serré
  return out;
}
