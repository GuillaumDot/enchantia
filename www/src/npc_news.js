// www/src/npc_news.js — Ce qu'un PNJ sait et en dit (pur, 0 DOM/Three/aléa). Un habitant ne connaît que ce qui est arrivé jusqu'à lui :
// ce qui pèse sur son bourg (causes.js : meute, monstre, bande), les vivres et le bois qui manquent (economy.js), les deuils de sa
// maison, ce que son bourg pense du héros (repute.js, rumeurs arrivées), la saison qui tourne (climate.js), les crises du journal de
// l'île, la peur du Roi des Cendres. Chaque métier regarde d'abord ce qui le touche : le garde la bande, le chasseur les bêtes, le
// marchand les prix et la route, le fermier le ciel. Les bulles ambiantes (barkOf) et les échanges entre voisins (chatOf) puisent au
// même endroit ; '' ou null quand rien de vrai n'est à dire (npc_barks.js garde alors les cris et salutations d'usage).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { illOf } from './body.js';
import { townOf, marketReport } from './economy.js';
import { seasonPhase } from './climate.js';
import { standing } from './repute.js';
import { ashLine } from './ashes.js';
import { SETTLEMENTS } from './settlement.js';
import { personOf } from './npc_names.js';
import { storyOf, chronicle } from './npc_story.js';
import { goalOf } from './npc_goals.js';
import { talkNotice, knows, sizeUp, strangerReply } from './npc_talk.js';
import { ask, askAt } from './talk_links.js';

const FL = MATH_CAPS.FLAGS, N = {}, M = {};
const OUT = new Set(['bandit', 'raider_bow', 'cultist', 'warlord']);
const ST_FR = { honored: 'Ici, on dit du bien de toi. On n\'oublie pas ce que tu as fait.', liked: 'On t\'aime bien, au bourg.', disliked: 'Les gens se méfient de toi, ici.',
  hated: 'On ne t\'aime pas, ici. Fais attention à qui tu tournes le dos.', feared: 'Les gens ont peur de toi. Ils ferment les volets quand tu passes.' };
const PLIGHT_FIRST = { guard: ['band', 'apex', 'pack', 'bear'], hunter: ['pack', 'apex', 'bear', 'herd'], scout: ['band', 'pack', 'apex'], farmer: ['pack', 'bear', 'apex', 'band'], merchant: ['band'] };

function plightOf(s, tn, role) { // la menace qui compte le plus pour ce métier, ou null
  if (tn === undefined) return null;
  const L = ask('townPlight', s, tn); if (!L || !L.length) return null;
  const pref = PLIGHT_FIRST[role] || []; return L.slice().sort((a, b) => (pref.indexOf(a.kind) + 1 || 9) - (pref.indexOf(b.kind) + 1 || 9) || b.harm - a.harm)[0];
}
const SP = ['wolf', 'boar', 'bear', 'stag'], DIR = ['à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest', 'au nord', 'au nord-est'];
const WILD_FR = { wolf: (n) => (n > 1 ? `Une meute de ${n} loups` : 'Un loup solitaire'), boar: (n) => (n > 1 ? `Une compagnie de ${n} sangliers` : 'Un vieux sanglier'), bear: () => 'Un ours',
  stag: (n) => (n > 1 ? `Une harde de ${n} cerfs` : 'Un cerf'), wyrm: () => 'Le wyrm', bandit: (n) => (n > 1 ? `Une bande de ${n} brigands` : 'Un brigand') };
const WILD_DO = { wolf: 'a sa tanière', boar: 'retourne la terre', bear: 'rôde', stag: 'pâture', wyrm: 'garde son repaire', bandit: 'campe' };
const WANT = { hunter: ['wolf', 'bear', 'stag', 'boar', 'wyrm'], guard: ['bandit', 'wolf', 'bear', 'wyrm'], farmer: ['wolf', 'bear', 'boar', 'wyrm'], scout: ['bandit', 'wolf', 'wyrm'] };
// Sans le registre des causes : ce qui vit autour d'un bourg, lu dans l'état (tanières, camps). Cache du jour s._wn, transitoire.
function wildNear(s, tn, role) {
  const T = SETTLEMENTS[tn]; if (!T || !(T.r > 0)) return '';
  if (!s._wn || s._wn.d !== s.day) {
    const G = new Map();
    for (let i = 0; i < s.npcCount; i++) {
      const e = s.ext[i]; if (!e || e.grp === undefined || e.farm !== undefined || e.tamed || e.follow) continue;
      const n = getNpc(s, i, M); if (!(n.bitFlags & FL.ALIVE)) continue;
      const sp = e.boss ? 'wyrm' : n.bitFlags & FL.BEAST ? SP[n.beastVar & 3] : n.bitFlags & FL.HOSTILE ? 'bandit' : '';
      if (!sp) continue; const g = G.get(e.grp) || { sp, n: 0, x: (e.den || e.home || [n.gridX])[0], y: (e.den || e.home || [0, n.gridY])[1] }; g.n++; G.set(e.grp, g);
    }
    s._wn = { d: s.day, L: [...G.values()] };
  }
  const want = WANT[role] || ['wyrm', 'bear', 'wolf', 'bandit'];
  const L = s._wn.L.filter((g) => want.includes(g.sp) && Math.hypot(g.x - T.x, g.y - T.y) < T.r + 70).sort((a, b) => want.indexOf(a.sp) - want.indexOf(b.sp) || Math.hypot(a.x - T.x, a.y - T.y) - Math.hypot(b.x - T.x, b.y - T.y));
  const g = L[0]; if (!g) return '';
  return `${WILD_FR[g.sp](g.n)} ${WILD_DO[g.sp]} ${DIR[((Math.round(Math.atan2(g.y - T.y, g.x - T.x) / (Math.PI / 4)) % 8) + 8) % 8]} du bourg.`;
}
function mourning(s, i) { // un deuil dans la maison (conjoint, enfant, parent mort)
  const e = s.ext[i] || {}, dead = (j) => j != null && j >= 0 && j < s.npcCount && !(getNpc(s, j, M).bitFlags & FL.ALIVE);
  const who = [e.spouse, ...(e.children || []), ...(e.parents || [])].find(dead);
  return who != null ? `On porte le deuil, chez nous : ${personOf(s, who).first} nous a quittés.` : '';
}
function sickHere(s, tn) { let n = 0; for (let j = 0; j < s.npcCount; j++) { const q = s.ext[j]; if (q && q.town === tn && getNpc(s, j, M).bitFlags & FL.ALIVE && illOf(getNpc(s, j, M)).sev >= 2) n++; } return n; }
function seasonLine(s, role) {
  const ph = seasonPhase(s), dry = s.w && s.w.cl ? s.w.cl.dry | 0 : 0;
  if (ph.k === 2) return ph.toSpring <= 2 ? 'Le dégel approche. Encore un peu de patience.' : `L'hiver tient bon. Encore ${ph.toSpring} jours avant le dégel.`;
  if (ph.toWinter <= 6) return role === 'farmer' ? `L'hiver sera là dans ${ph.toWinter} jours. Tout ce qui n'est pas rentré sera perdu.` : `Les nuits fraîchissent. L'hiver arrive dans ${ph.toWinter} jours.`;
  if (dry > 5) return 'Pas une goutte depuis des jours. Les puits baissent.';
  return '';
}
const CRISIS_FR = { drought: 'la sécheresse', flood: 'une crue', plague: 'la peste', bandits: 'des brigands', wolves: 'des loups', fire: 'un incendie', famine: 'la faim', feud: 'une querelle de familles',
  riot: 'une émeute', heresy: 'des hérétiques', debt: 'des dettes qu\'on ne paie plus', theft: 'un vol', murder: 'un meurtre', desertion: 'des déserteurs', hailstorm: 'la grêle',
  cave_in: 'un éboulement', gas_blast: 'une explosion', poisoned_well: 'un puits empoisonné', fever: 'la fièvre', lost_child: 'un enfant perdu', duel: 'un duel',
  witch_hunt: 'une chasse aux sorcières', tax_revolt: 'une révolte contre l\'impôt', smuggling: 'de la contrebande', ash_king_tithe: 'la dîme des Cendres', stampede: 'une débandade du bétail',
  frost: 'le gel', rats: 'les rats', blight: 'la rouille du blé', mutiny: 'une mutinerie', arson: 'un incendie criminel', kidnap: 'un enlèvement', counterfeit: 'de la fausse monnaie',
  brawl: 'une bagarre', storm: 'la tempête', locusts: 'les sauterelles', collapse: 'un toit effondré', ghost_rumor: 'des revenants', strike: 'des ouvriers qui se croisent les bras',
  scandal: 'un scandale', pilgrims: 'des pèlerins', wedding_feud: 'une noce qui a mal tourné', exode: 'des familles qui s\'en vont', ville_fantôme: 'plus une âme' };
const LOC_AT = { tavern: [50, 55, 'à la taverne'], tavern_port: [121, 76, 'à la taverne du port'], smithy: [66, 45, 'à la forge'], mill: [15, 102, 'au moulin'], market: [49, 50, 'au marché'],
  temple: [64, 50, 'au temple'], barracks: [51, 44, 'à la caserne'], prison: [46, 44, 'à la prison'], bathhouse: [55, 44, 'aux bains'], herbalist: [28, 96, 'chez l\'herboriste'],
  stable: [24, 91, 'à l\'écurie'], black_market: [120, 82, 'au marché noir'], cemetery: [110, 17, 'au cimetière'] };
const SEVERE = /^(plague|murder|fire|arson|riot|mutiny|kidnap|bandits|tax_revolt|famine|witch_hunt|exode|ville_fantôme)$/; // ce qui vaut qu'on s'arrête pour l'écouter
function near(x, y) { let b = null, bd = 1e9; for (const t of SETTLEMENTS) if (t.r > 0) { const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; b = t; } } return b; }
// Le journal de l'île (crises, morts, exodes) tel qu'il est arrivé jusqu'au bourg tn : une nouvelle voyage ~120 cases par jour, et s'oublie en 5 jours.
function herald(s, tn) {
  const log = s.eventLog || [], T = SETTLEMENTS[tn] || SETTLEMENTS[0];
  for (let k = log.length - 1; k >= 0; k--) {
    const ev = log[k]; if (!ev.crisis || s.day - ev.day > 5) continue;
    const L = LOC_AT[ev.loc] || null, P = L ? near(L[0], L[1]) : SETTLEMENTS.find((t) => t.key === ev.loc), far = P && T ? Math.hypot(P.x - T.x, P.y - T.y) : 0;
    if (s.day - ev.day < Math.floor(far / 120)) continue; // pas encore arrivée jusqu'ici
    const where = L ? `${L[2]} ${P ? (P.id === T.id ? 'du bourg' : deOf(P.name)) : ''}`.trim() : P ? (P.id === T.id ? 'ici' : 'à ' + P.name) : '';
    if (ev.crisis.startsWith('mort_de_')) return { line: `On dit que ${ev.crisis.slice(8).replace(/_/g, ' ')} est mort. Paix à son âme.`, lvl: 2 };
    const what = CRISIS_FR[ev.crisis]; if (what) return { line: `On parle ${deArt(what)} ${where}${s.day === ev.day ? ', aujourd\'hui même' : ''}.`, lvl: SEVERE.test(ev.crisis) ? 2 : 1 };
  }
  return null;
}
const deArt = (w) => (/^le /.test(w) ? 'du ' + w.slice(3) : /^les /.test(w) ? 'des ' + w.slice(4) : /^des /.test(w) ? 'de ' + w.slice(4) : /^une? /.test(w) ? 'd\'' + w : 'de ' + w);
const deOf = (name) => (name.startsWith('Les ') ? 'des ' + name.slice(4) : name.startsWith('Le ') ? 'du ' + name.slice(3) : /^(Fort|Carrefour)/.test(name) ? 'du ' + name : 'de ' + name);

// Ce que l'habitant i sait, du plus pressant au plus banal : [{ line, lvl (0 rien, 1 utile, 2 important), id (fait du royaume) }]. Chaque métier
// regarde d'abord ce qui le touche ; les faits du royaume ne sont que ceux arrivés jusqu'à sa case (realm_news.js).
export function newsFacts(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, role = npcRole(n, e), tn = e.town, F = [], x = n.gridX, y = n.gridY;
  const add = (line, lvl = 1, id = '') => { if (line && !F.some((f) => f.line === line)) F.push({ line, lvl, id }); };
  if (OUT.has(role)) { const c = ask('causeOf', s, i); add(c && c.line ? 'Tu veux des nouvelles ? ' + c.line : ''); add(seasonLine(s, role), 0); return F; }
  add(mourning(s, i));
  const R = ask('realmNews', s, x, y) || []; for (const r of R) if (r && r.lvl >= 2) add(r.line, 2, r.id);
  const pl = plightOf(s, tn, role); if (pl && pl.line) add(pl.line, pl.harm >= 2 ? 2 : 1); else if (/^(hunter|guard|farmer|scout)$/.test(role)) add(wildNear(s, tn, role)); // sans registre des causes : ce qui vit autour
  const T = tn !== undefined && tn < 100 ? townOf(s, tn) : null;
  if (role === 'merchant' && T) add(marketReport.say(s, tn));
  if (role === 'priest' && tn !== undefined) { const k = sickHere(s, tn); if (k) add(`${k > 1 ? k + ' malades' : 'Un malade'} au bourg. Si tu as des herbes, apporte-les.`); }
  if (T && T.want >= 2) add('Le grenier est vide. On saute des repas depuis des jours.');
  if (T && T.cold >= 2) add('Plus une bûche au bourg. Les vieux ont froid la nuit.');
  if (role === 'farmer' || role === 'hunter') add(seasonLine(s, role), 0);
  for (const r of R) if (r && r.lvl < 2) add(r.line, r.lvl | 0, r.id);
  if (tn !== undefined) { const st = standing(s, tn); if (ST_FR[st]) add(ST_FR[st], 0); }
  const un = ask('unrestOf', s, tn); if (un && un.line) add(un.line, un.lvl || 2); // complot, grogne (royaume vivant)
  const k = ask('kingOf', s); if (k && k.line && role === 'guard') add(k.line);
  add(ashLine(s), 2); const hd = herald(s, tn); if (hd) add(hd.line, hd.lvl); add(seasonLine(s, role), 0);
  if (F.length < 2) add(wildNear(s, tn, role));
  return F;
}
// La réponse à « Quelles nouvelles ? » : deux faits au plus. told (facultatif) reçoit les faits dits, pour que le héros les « entende ».
export function talkNews(s, i, told) {
  const K = s._mt && s._mt.told, F = newsFacts(s, i), nw = (f) => !(K && K.has(f.id || f.line)), use = F.filter(nw).concat(F.filter((f) => !nw(f))).slice(0, 2); // ce que le héros ne sait pas encore d'abord
  if (told) told.push(...use);
  if (use.length) return use.map((f) => f.line).join(' ');
  if (OUT.has(npcRole(getNpc(s, i, N), s.ext[i]))) return 'Les nouvelles, c\'est nous qui les faisons.';
  const st = storyOf(s, i), C = chronicle(s).filter((ev) => st && st.age - ev.ago >= 6), ev = C[hash2D(i, s.day, s.seed | 0) % Math.max(1, C.length)];
  return ev ? `Rien de neuf. Rien de pire que ${ev.fr}, en tout cas.` : 'Rien de neuf. Et c\'est tant mieux.';
}
talkNews.plight = (s, tn, role) => askAt('townPlight', 'say', s, tn) || (plightOf(s, tn, role) || {}).line || '';

const first = (t) => (t ? t.split(/(?<=[.!?])\s/)[0] : '');
// Bulle quand le héros passe : ce que l'habitant voit sur lui, sinon ce qui l'occupe ou le tracasse. c = { act, hostile, h } ; '' = rien de vrai.
export function barkOf(s, i, c = {}) {
  if (c.hostile || c.act === 'sleep') return '';
  const h = c.h >>> 0, n = getNpc(s, i, N), e = s.ext[i] || {}, role = npcRole(n, e), pool = [];
  const seen = talkNotice(s, i); if (seen) return first(seen); // la blessure se remarque avant tout
  if (role === 'child') return '';
  if (!knows(s, i, s.playerIdx) && (h >>> 4) % 3 === 0) return sizeUp(s, i, s.playerIdx); // un inconnu : il le dévisage et le questionne
  const m = mourning(s, i); if (m) pool.push(m);
  const pl = plightOf(s, e.town, role); if (pl && pl.line && (role === 'guard' || role === 'farmer' || role === 'hunter')) pool.push({ line: pl.line, lvl: pl.harm >= 2 ? 2 : 1 });
  const r = (ask('realmNews', s, n.gridX, n.gridY) || [])[0]; if (r && r.line) pool.push({ line: r.line, lvl: r.lvl | 0, id: r.id }); // ce qui court dans le royaume
  const T = e.town !== undefined && e.town < 100 ? townOf(s, e.town) : null;
  if (T && T.want >= 2 && n.hunger > 120) pool.push('J\'ai le ventre vide depuis hier. Le grenier aussi.');
  if (c.act === 'work' || c.act === 'patrol') { const go = goalOf(s, i); if (go) pool.push(first(go.line)); }
  const st = e.town !== undefined ? standing(s, e.town) : ''; if (st === 'honored' || st === 'hated' || st === 'feared') pool.push(first(ST_FR[st]));
  const f = pool.length ? pool[h % pool.length] : ''; if (f && f.line) c.fact = f; // un fait du pays : le héros l'entend (npc_meet.hear)
  return f && f.line ? f.line : f;
}

// Deux voisins qui bavardent : [réplique de a, réponse de b] tirées de ce qu'ils partagent, ou null (npc_barks garde ses lignes de lien).
export function chatOf(s, a, b, h = 0) {
  if (!knows(s, a, b)) return [sizeUp(s, a, b), strangerReply(s, b)]; // deux inconnus : l'un jauge, l'autre dit d'où il vient et ce qui l'amène
  const ea = s.ext[a] || {}, eb = s.ext[b] || {}; if (ea.town === undefined || ea.town !== eb.town) return null;
  const tn = ea.town, ra = npcRole(getNpc(s, a, N), ea), T = tn < 100 ? townOf(s, tn) : null, pb = personOf(s, b).first, opts = [];
  const pl = plightOf(s, tn, ra); if (pl && pl.line) opts.push([`Tu sais ce qu'on dit ? ${pl.line}`, pl.kind === 'band' ? 'Que la garde s\'en occupe. Moi, je reste chez moi.' : 'Faudrait monter une battue.', { line: pl.line, lvl: pl.harm >= 2 ? 2 : 1 }]);
  const na = getNpc(s, a, N), rn = (ask('realmNews', s, na.gridX, na.gridY) || [])[0]; if (rn && rn.line) opts.push([`Tu as entendu ? ${rn.line}`, rn.lvl >= 2 ? 'Que les dieux nous gardent.' : 'On verra bien.', { line: rn.line, lvl: rn.lvl | 0, id: rn.id }]);
  if (T && T.want >= 2) opts.push(['Encore une soupe sans pain.', `Si le grenier ne se remplit pas, ${pb} partira chez sa sœur.`]);
  if (T && T.cold >= 2) opts.push(['Plus de bois. On brûle les vieilles chaises.', 'Le bûcheron ne descend plus. Il a trop froid, lui aussi.']);
  const m = mourning(s, a); if (m) opts.push([m, 'Je suis là, si tu as besoin.']);
  const st = standing(s, tn); if (st === 'honored') opts.push(['Tu as vu passer l\'étranger ? On lui doit beaucoup.', 'Pour une fois qu\'on nous aide.']);
  if (st === 'feared' || st === 'hated') opts.push(['L\'étranger est revenu.', 'Rentre les petits. Et ne le regarde pas.']);
  const C = chronicle(s), ev = C[(h >>> 2) % C.length], sa = storyOf(s, a);
  if (sa && sa.age - ev.ago >= 6) opts.push([`Tu te souviens de ${ev.fr} ?`, sa.age > 45 ? 'Comme si c\'était hier.' : 'J\'étais trop jeune. Mais mon père en parlait.']);
  const ph = seasonPhase(s); if (ph.k === 1 && ph.toWinter <= 6) opts.push([`L'hiver dans ${ph.toWinter} jours.`, 'Et le grenier qui n\'est pas plein…']);
  return opts.length ? opts[(h >>> 0) % opts.length] : null;
}
