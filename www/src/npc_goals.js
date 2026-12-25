// www/src/npc_goals.js — Ce que chacun est en train de poursuivre, et donc pourquoi il est là (pur, 0 DOM/Three/aléa). Rien n'est tiré
// au hasard : le but sort de l'état du monde. Un forgeron bat des outils parce que le bourg en manque, un marchand cherche ce qui est
// rare, un fermier compte les jours jusqu'à la moisson, un garde guette la bande qui rançonne la route ou le héros qu'on recherche,
// un chasseur aguerri descend en ville parce que le meilleur forgeron de l'île y travaille, qu'un mage y enseigne, ou que les peaux s'y
// vendent mieux. Quand le fil « royaume vivant » dit pourquoi un être est ici (errand.whyHere), sa raison passe avant la nôtre.
// goalOf(s, i) -> { k, line, town, of } ; line à la 1re personne, prête à dire. Cache du jour s._gl (meilleurs artisans), transitoire.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { illOf } from './body.js';
import { duesOf } from './justice.js';
import { townOf, goodPrice, GOODS, GOOD_FR } from './economy.js';
import { SETTLEMENTS } from './settlement.js';
import { personOf } from './npc_names.js';
import { storyOf, deP, aP, placeById } from './npc_story.js';
import { ask } from './talk_links.js';
import { jobGoal } from './talk_sense.js';

const FL = MATH_CAPS.FLAGS, N = {}, M = {}, P = {};
const G = Object.fromEntries(GOODS.map((k, i) => [k, i]));
const TOWNS = SETTLEMENTS.filter((t) => t.r > 0);
const OUT = new Set(['bandit', 'raider_bow', 'cultist', 'warlord']);
const BAND_WAS = { ruin: 'des paysans ruinés', desert: 'des soldats de la garde', banned: 'des bannis', hunger: 'des affamés', merc: 'des mercenaires sans solde, près' };
const WEAPON = { hunter: 'un arc de frêne', scout: 'une dague courte', guard: 'une lance neuve', bandit: 'une hache', merchant: 'une épée pour la route' };
const SITE_JOB = { inn: 'Je tiens le relais : les rouliers ont soif et faim, été comme hiver.', lumber: 'On abat le bois que réclament les bourgs.', shrine: 'Je suis venu prier à l\'autel.',
  fisher: 'Je pêche au lac ; le poisson sec se vend bien l\'hiver.', mine: 'On tire le minerai de la montagne.', nomad: 'On roule d\'un bourg à l\'autre avec nos charrettes.',
  hunt: 'Le pavillon reçoit les chasseurs ; je tiens les chiens et les peaux.', hermit: 'Je vis loin de tout, et ça me va.', graves: 'Je garde les morts du Champ des Stèles.' };

const alive = (s, i) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, M).bitFlags & FL.ALIVE);
const nm = (s, i) => personOf(s, i).full;

// Les meilleurs de l'île, recalculés une fois par jour : forgeron (niveau), mage (sorts connus), prêtre guérisseur. { smith, mage, priest } = index ou -1.
export function bestOf(s) {
  if (s._gl && s._gl.d === s.day && s._gl.n === s.npcCount) return s._gl;
  const B = { d: s.day, n: s.npcCount, smith: -1, mage: -1, priest: -1 }, lv = { smith: -1, mage: -1, priest: -1 };
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, M); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.PLAYER | FL.HOSTILE)) continue;
    const e = s.ext[i], r = npcRole(n, e), k = r === 'smith' ? 'smith' : r === 'scholar' && e && e.spells && Object.keys(e.spells).length ? 'mage' : r === 'priest' ? 'priest' : '';
    if (k && e && e.town !== undefined && n.level > lv[k]) { lv[k] = n.level; B[k] = i; }
  }
  return (s._gl = B);
}
// Le bourg où une marchandise se vend le mieux (good : clé de GOODS) : { id, price }.
function dearest(s, good) {
  let best = null;
  for (const t of TOWNS) { const p = goodPrice(s, t.id, G[good]); if (!best || p > best.price) best = { id: t.id, price: p }; }
  return best;
}
function rare(s, id) { // le bien qui manque le plus au bourg id, ou null
  const t = townOf(s, id); if (!t) return null;
  let k = -1, worst = 1.4; for (const g of [1, 0, 2, 5, 8, 9]) { const r = goodPrice(s, id, g) / [1, 3, 4, 3, 2, 1, 2, 5, 12, 14, 4, 3][g]; if (r > worst) { worst = r; k = g; } }
  return k < 0 ? null : { g: k, fr: GOOD_FR[k] };
}
const days = (n) => (n <= 1 ? 'demain' : `dans ${n} jours`);
const goal = (k, line, town = -1, of = -1) => ({ k, line, town, of });

// Le chasseur aguerri : pourquoi descendre en ville cette semaine (acheter chez le meilleur forgeron, apprendre la magie, vendre ses peaux).
function hunterErrand(s, i, n, e, role, st) {
  const B = bestOf(s), wk = Math.floor(s.day / 7), h = hash2D(n.entityId | 0, wk, s.seed | 0) >>> 0, opts = [];
  if (B.smith >= 0 && n.level >= 6) opts.push('buy');
  if (B.mage >= 0 && (h >>> 4) % 3 === 0) opts.push('learn');
  opts.push('sell');
  const k = opts[h % opts.length], here = e.town;
  if (k === 'buy') { const sm = s.ext[B.smith], tw = sm.town; return goal('buy', `${tw === here ? 'Je ne bouge pas d\'ici' : 'Je descends ' + aP(tw)} : ${nm(s, B.smith)} y forge, ${sm.sex ? 'la meilleure forgeronne' : 'le meilleur forgeron'} de l'île. Il me faut ${WEAPON[role] || 'une arme qui ne casse pas'}.`, tw, B.smith); }
  if (k === 'learn') { const tw = s.ext[B.mage].town; return goal('learn', `On dit que ${nm(s, B.mage)}, ${aP(tw)}, enseigne la magie à qui paie. J'y vais avant l'hiver : une flèche ne suffit pas contre tout.`, tw, B.mage); }
  const d = dearest(s, 'cloth'); return goal('sell', d && d.id !== here ? `Mes peaux se vendent mieux ${aP(d.id)} : ${Math.round(d.price)} cuivres la pièce. J'y porte ce que j'ai tanné.` : 'Je tanne mes peaux ; elles partiront au marché.', d ? d.id : -1);
}

function roleGoal(s, i, n, e, role, st) {
  const tn = e.town, T = tn !== undefined && tn < 100 ? townOf(s, tn) : null, plight = tn !== undefined ? ask('townPlight', s, tn) : null, worst = plight && plight[0];
  if (OUT.has(role)) {
    const c = ask('causeOf', s, i);
    if (c && c.kind === 'band') { const o = c.origin ? ` On était ${BAND_WAS[c.origin.why] || 'd\'honnêtes gens'} ${deP(c.origin.town)}.` : '';
      return goal('band', (c.doing === 'ambush' ? `On guette les attelages, ${c.where}.` : c.doing === 'racket' ? `On vit sur le dos ${deP(c.town)} : ils paient, ou ils pleurent.` : c.doing === 'hide' ? 'On se terre. Plus rien à prendre, et la garde guette.' : 'On cherche une route plus passante.') + o, c.town, -1); }
    return goal('loot', st.marks.some((m) => m.how === 'ruined') ? `Depuis ${st.marks.find((m) => m.how === 'ruined').fr}, la route est tout ce qui nous reste.` : 'La route nourrit ceux qui savent attendre.');
  }
  if (e.town >= 100) { const S = SITE_JOB[(placeById(e.town) || {}).kind]; if (S) return goal('site', S, e.town); }
  const jg = T && !(worst && /^(pack|apex|bear|band)$/.test(worst.kind)) ? jobGoal(s, i) : null; if (jg) return goal(jg.k, jg.line, tn); // le vrai métier (talk_sense.js) : bûcheron, pêcheur, aubergiste…
  if (role === 'smith' && T) {
    if (T.g[G.tool] < 2 + T.pop / 8) return goal('tools', T.g[G.iron] >= 1 ? 'Le bourg manque d\'outils : je bats des faucilles et des socs avant les labours.' : `Le bourg manque d'outils et je n'ai plus de fer. J'attends le minerai ${deP(7)}.`, tn);
    if (bestOf(s).smith === i) return goal('best', 'Les chasseurs viennent de loin pour mes lames. Je n\'en livre qu\'une par semaine, et pas à n\'importe qui.', tn);
    return goal('guard', 'La garde attend ses lances. Le reste du temps, je ferre et je répare.', tn);
  }
  if (role === 'merchant' && T) {
    const r = rare(s, tn), road = worst && worst.kind === 'band' ? worst : null;
    if (road) return goal('road', `Les charrettes n'arrivent plus : ${road.line.charAt(0).toLowerCase() + road.line.slice(1)}`, tn);
    if (r) { const d = TOWNS.filter((t) => t.id !== tn).map((t) => ({ id: t.id, p: goodPrice(s, t.id, r.g) })).sort((a, b) => a.p - b.p)[0]; return goal('buy', `On manque ${/^[aeéèêiîoôuh]/i.test(r.fr) ? 'd\'' : 'de '}${r.fr}. ${d ? 'J\'en fais venir ' + deP(d.id) + ', où ça ne vaut presque rien.' : 'Je paie bien qui m\'en apporte.'}`, tn); }
    return goal('sell', 'Les étals sont pleins : je vends, j\'économise, et j\'attends la belle occasion.', tn);
  }
  if (role === 'farmer' && T) {
    if (worst && (worst.kind === 'pack' || worst.kind === 'apex' || worst.kind === 'bear')) return goal('guard', `Je garde mes bêtes : ${worst.line.charAt(0).toLowerCase() + worst.line.slice(1)}`, tn);
    if (s.season === 1) return goal('winter', 'La terre dort. Je répare les clôtures et je compte ce qui reste au grenier.', tn);
    const f = T.f && T.f.length ? Math.max(...T.f) : 0, left = Math.ceil((100 - f) / 12.5), dry = s.w && s.w.cl ? s.w.cl.dry | 0 : 0;
    return goal('harvest', dry > 5 ? 'Il ne pleut plus. Si ça dure, le blé grillera sur pied.' : `La moisson, c'est ${days(left)}. D'ici là, on désherbe et on prie pour qu'il ne grêle pas.`, tn);
  }
  if (role === 'guard') {
    const d = tn !== undefined ? duesOf(s, tn) : null, u = ask('unitOf', s, i);
    if (d && d.lvl >= 2) return goal('hunt_you', 'On cherche quelqu\'un qui te ressemble. Je garde l\'œil ouvert.', tn);
    if (worst) return goal('watch', `On double la garde : ${worst.line.charAt(0).toLowerCase() + worst.line.slice(1)}`, tn);
    return goal('post', `${u && u.name ? 'Je sers dans ' + u.name + '. ' : ''}Je tiens ma porte et je fais ma ronde : le bourg paie pour dormir tranquille.`, tn);
  }
  if (role === 'priest') {
    let sick = 0; for (let j = 0; j < s.npcCount; j++) { const q = s.ext[j]; if (q && q.town === tn && illOf(getNpc(s, j, M)).sev && alive(s, j)) sick++; }
    if (sick) return goal('nurse', `Je veille ${sick > 1 ? sick + ' malades' : 'un malade'} au bourg. La fièvre n'attend pas.`, tn);
    const w = st.marks.find((m) => m.k === 'winter' || m.k === 'fever'); return goal('pray', w ? `Je prie pour ceux que ${w.fr} a pris. Il en reste qui n'ont pas de tombe.` : 'J\'entretiens le temple et je bénis ceux qui partent sur la route.', tn);
  }
  if (role === 'scholar') return goal('study', e.spells && Object.keys(e.spells).length ? 'Je m\'exerce aux flammes, loin des granges. Le bourg tolère ma lampe tant qu\'elle ne met le feu à rien.' : 'J\'étudie les vieux textes et les pierres du pays.', tn);
  if (role === 'hunter' || role === 'scout') return hunterErrand(s, i, n, e, role, st);
  if (role === 'beggar') { const m = st.marks.find((x) => x.how === 'ruined' || x.how === 'lost'); return goal('beg', `Je demande de quoi manger. ${m ? `J'avais une maison avant ${m.fr}.` : 'J\'avais une maison, avant.'}`, tn); }
  if (role === 'child') { const par = e.parents ? e.parents.find((j) => alive(s, j)) : undefined; return goal('play', par !== undefined ? `Je joue ! ${personOf(s, par).sex ? 'Maman' : 'Papa'} a dit de pas aller dans les bois.` : 'Je joue. Personne ne me dit plus rien, maintenant.', tn); }
  return goal('live', 'Je vis de mon travail, comme tout le monde ici.', tn);
}

// Le but du moment de l'être i (voir l'en-tête). Ordre : ce que le royaume dit de sa présence, ses urgences de corps, puis son métier.
export function goalOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}; if (n.bitFlags & (FL.BEAST | FL.PLAYER)) return null;
  const role = npcRole(n, e), st = storyOf(s, i);
  const w = ask('whyHere', s, i); if (w && w.line) return goal(w.k || 'errand', w.line, w.town ?? -1, w.of ?? -1);
  if (e.follow) return goal('follow', 'Je te suis. Où tu vas, je vais.');
  if (s.arrest && s.arrest.by === i) return goal('arrest', 'Je fais mon devoir.');
  if (n.bitFlags & FL.EMPLOYEE && s.domains && (s.domains[n.domainId - 1] || {}).owner === s.playerIdx) return goal('serve', 'Je travaille pour toi. Les gages tombent, l\'ouvrage avance.');
  const ill = illOf(n), hurt = n.hp < n.maxHp * 0.5 || n.injuryFlags & 32;
  if (ill.sev >= 3 || hurt) { const pr = bestOf(s).priest; return goal('heal', `${hurt ? 'Je suis mal en point' : 'La ' + ill.name.toLowerCase() + ' me tient'}. ${pr >= 0 && pr !== i ? `Je vais voir ${nm(s, pr)} ${aP(s.ext[pr].town)}.` : 'Je me soigne comme je peux.'}`, -1, pr); }
  if (e.town !== undefined && e.town < 100 && n.hunger > 150) { const T = townOf(s, e.town); if (T && T.want >= 2) return goal('food', 'Le grenier est vide. Je cherche de quoi manger, n\'importe quoi.', e.town); }
  return roleGoal(s, i, n, e, role, st);
}
goalOf.bestOf = bestOf;
