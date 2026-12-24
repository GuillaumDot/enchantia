// www/src/npc_news.js — Ce qu'un PNJ sait et en dit (pur, 0 DOM/Three/aléa). Un habitant ne connaît que ce qui est arrivé jusqu'à lui :
// ce qui pèse sur son bourg (causes.js : meute, monstre, bande), les vivres et le bois qui manquent (economy.js), les deuils de sa
// maison, ce que son bourg pense du héros (repute.js, rumeurs arrivées), la saison qui tourne (climate.js), les nouvelles que des gens
// ont apportées jusqu'à son lieu (tidings.js : crises, morts, méfaits, avec qui l'a dit), la peur du Roi des Cendres. Chaque métier regarde d'abord ce qui le touche : le garde la bande, le chasseur les bêtes, le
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
import { legendGroup } from './lgd_life.js';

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
      const e = s.ext[i]; if (!e || e.grp === undefined || e.farm !== undefined || e.tamed || e.follow || legendGroup(s, e.grp)) continue;
      const n = getNpc(s, i, M); if (!(n.bitFlags & FL.ALIVE)) continue;
      const sp = e.boss ? 'wyrm' : n.bitFlags & FL.BEAST ? e.kind || SP[n.beastVar & 3] : n.bitFlags & FL.HOSTILE ? 'bandit' : '';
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
// Ce que l'habitant i sait, du plus pressant au plus banal : [{ line, lvl (0 rien, 1 utile, 2 important), id (fait du royaume) }]. Chaque métier
// regarde d'abord ce qui le touche ; les faits du royaume ne sont que ceux arrivés jusqu'à sa case (realm_news.js).
export function newsFacts(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, role = npcRole(n, e), tn = e.town, F = [], x = n.gridX, y = n.gridY;
  const add = (line, lvl = 1, id = '') => { if (line && !F.some((f) => f.line === line)) F.push({ line, lvl, id }); };
  if (OUT.has(role)) { const c = ask('causeOf', s, i); add(c && c.line ? 'Tu veux des nouvelles ? ' + c.line : ''); add(seasonLine(s, role), 0); return F; }
  add(mourning(s, i));
  const R = ask('realmNews', s, x, y) || [], H = (ask('heardHere', s, x, y) || []).concat(newsFacts.more ? newsFacts.more(s, i) : []); for (const r of R.concat(H)) if (r && r.lvl >= 2) add(r.line, 2, r.id); // ce que des gens ont apporté jusqu'ici (tidings.js)
  const pl = plightOf(s, tn, role); if (pl && pl.line) add(pl.line, pl.harm >= 2 ? 2 : 1); else if (/^(hunter|guard|farmer|scout)$/.test(role)) add(wildNear(s, tn, role)); // sans registre des causes : ce qui vit autour
  const T = tn !== undefined && tn < 100 ? townOf(s, tn) : null;
  if (role === 'merchant' && T) add(marketReport.say(s, tn));
  if (role === 'priest' && tn !== undefined) { const k = sickHere(s, tn); if (k) add(`${k > 1 ? k + ' malades' : 'Un malade'} au bourg. Si tu as des herbes, apporte-les.`); }
  if (T && T.want >= 2) add('Le grenier est vide. On saute des repas depuis des jours.');
  if (T && T.cold >= 2) add('Plus une bûche au bourg. Les vieux ont froid la nuit.');
  if (role === 'farmer' || role === 'hunter') add(seasonLine(s, role), 0);
  for (const r of R.concat(newsFacts.more ? newsFacts.more(s, i) : [])) if (r && r.lvl < 2) add(r.line, r.lvl | 0, r.id); // newsFacts.more : ce qu'il a appris en route (npc_cross.js)
  if (tn !== undefined) { const st = standing(s, tn); if (ST_FR[st]) add(ST_FR[st], 0); }
  const un = ask('unrestOf', s, tn); if (un && un.line) add(un.line, un.lvl || 2); // complot, grogne (royaume vivant)
  const k = ask('kingOf', s); if (k && k.line && role === 'guard') add(k.line);
  const zl = ask('zoneLine', s, i); if (zl) add(zl.line, zl.lvl, zl.id); // l'état du pays (zone_say.js)
  add(ashLine(s), 2); for (const f of H) if (f.lvl < 2) add(f.line, f.lvl, f.id); add(seasonLine(s, role), 0);
  if (F.length < 2) add(wildNear(s, tn, role));
  return F;
}
// La réponse à « Quelles nouvelles ? » : deux faits au plus. told (facultatif) reçoit les faits dits, pour que le héros les « entende ».
export function talkNews(s, i, told) {
  const K = s._mt && s._mt.told, kid = npcRole(getNpc(s, i, N), s.ext[i]) === 'child', F0 = newsFacts(s, i), F1 = kid ? F0.filter((f) => !/^r:/.test(f.id)) : F0, F = F1.length ? F1 : F0, nw = (f) => !(K && K.has(f.id || f.line)), use = F.filter(nw).concat(F.filter((f) => !nw(f))).filter((f, x, A) => !A.slice(0, x).some((o) => o.line.slice(0, 14) === f.line.slice(0, 14))).slice(0, 2); // ce que le héros ne sait pas encore d'abord ; jamais deux fois la même tournure
  const big = use.filter((f) => f.lvl), say = big.length ? big : use.slice(0, 1); // un détail ne se glisse pas à côté d'une vraie nouvelle
  if (told) told.push(...say);
  if (say.length) return (big.length ? '' : 'Rien de bien neuf. ') + say.map((f) => (talkNews.say ? talkNews.say(s, i, f) : f.line)).join(' ');
  if (OUT.has(npcRole(getNpc(s, i, N), s.ext[i]))) return 'Les nouvelles, c\'est nous qui les faisons.';
  const st = storyOf(s, i), C = chronicle(s).filter((ev) => st && st.age - ev.ago >= 6), ev = C[hash2D(i, s.day, s.seed | 0) % Math.max(1, C.length)];
  return ev ? `Rien de neuf. Rien de pire que ${ev.fr}, en tout cas.` : 'Rien de neuf. Et c\'est tant mieux.';
}
talkNews.mourning = mourning; talkNews.plight = (s, tn, role) => askAt('townPlight', 'say', s, tn) || (plightOf(s, tn, role) || {}).line || '';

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
  const hn = (ask('heardHere', s, n.gridX, n.gridY, 1, 1) || [])[0]; if (hn) pool.push(hn); // ce qu'un roulier, une lettre ou la Gazette a apporté ici
  const T = e.town !== undefined && e.town < 100 ? townOf(s, e.town) : null;
  if (T && T.want >= 2 && n.hunger > 120) pool.push('J\'ai le ventre vide depuis hier. Le grenier aussi.');
  if (c.act === 'work' || c.act === 'patrol') { const go = goalOf(s, i); if (go) pool.push(first(go.line)); }
  const st = e.town !== undefined ? standing(s, e.town) : ''; if (st === 'honored' || st === 'hated' || st === 'feared') pool.push(first(ST_FR[st]));
  const zl = ask('zoneLine', s, i); if (zl && zl.lvl) pool.push(zl); // un pays occupé ou corrompu se dit au passage
  const vw = barkOf.more ? barkOf.more(s, i, c) : ''; if (vw) pool.push(vw); // ce qu'il pense le plus fort (views_talk.js)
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
  const hn = (ask('heardHere', s, na.gridX, na.gridY, 1, 1) || [])[0]; if (hn) opts.push([`Tu sais la nouvelle ? ${hn.line}`, hn.lvl >= 2 ? 'Misère. On n\'est plus en sûreté nulle part.' : 'Faut voir.', hn]);
  if (T && T.want >= 2) opts.push(['Encore une soupe sans pain.', `Si le grenier ne se remplit pas, ${pb} partira chez sa sœur.`]);
  if (T && T.cold >= 2) opts.push(['Plus de bois. On brûle les vieilles chaises.', 'Le bûcheron ne descend plus. Il a trop froid, lui aussi.']);
  const m = mourning(s, a); if (m) opts.push([m, 'Je suis là, si tu as besoin.']);
  const st = standing(s, tn); if (st === 'honored') opts.push(['Tu as vu passer l\'étranger ? On lui doit beaucoup.', 'Pour une fois qu\'on nous aide.']);
  if (st === 'feared' || st === 'hated') opts.push(['L\'étranger est revenu.', 'Rentre les petits. Et ne le regarde pas.']);
  if (chatOf.more) opts.push(...chatOf.more(s, a, b, h)); // un souvenir commun, le héros du pays (memo_tick.js)
  const C = chronicle(s), ev = C[(h >>> 2) % C.length], sa = storyOf(s, a);
  if (sa && sa.age - ev.ago >= 6) opts.push([`Tu te souviens de ${ev.fr} ?`, sa.age > 45 ? 'Comme si c\'était hier.' : 'J\'étais trop jeune. Mais mon père en parlait.']);
  const ph = seasonPhase(s); if (ph.k === 1 && ph.toWinter <= 6) opts.push([`L'hiver dans ${ph.toWinter} jours.`, 'Et le grenier qui n\'est pas plein…']);
  return opts.length ? opts[(h >>> 0) % opts.length] : null;
}
