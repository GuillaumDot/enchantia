// www/src/interact_ward.js — Les gestes du héros avec le guet (pur, 0 DOM/Three/aléa) : monter au chemin de ronde par l'escalier d'une
// tour (si le guet le permet, ou si personne ne regarde), scruter l'horizon d'en haut, redescendre à une tour ; appeler le guet devant
// une herse close ; parler au garde : comment se tient le guet, payer un renfort, demander la permission de monter.
// findWardAction propose (gameplay.findInteraction), useWard exécute ; wardChoices / wardChoose s'ajoutent au dialogue d'un garde.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { wd, wardOf, wardState, placeById, WARD, LEVEL_FR, UPGRADE_FR, fundWard, night } from './ward.js';
import { postsOf } from './ward_posts.js';
import { upOf, goUp, goDown } from './ward_wall.js';
import { sightOf, raiseAlarm } from './ward_watch.js';
import { stepLookout, dirFr } from './lookout.js';
import { visOf, seeRange, moonOf } from './light.js';
import { shutGateNear, gateMenu, gateChoose } from './ward_gate.js';
import { GATES } from './interiors.js';
import { revealFog } from './explore.js';
import { soc, standing, addRepute, placeName } from './repute.js';
import { isPredator } from './beast_mood.js'; import { beastKind } from './herd.js'; import { FAUNA, faunaName } from './fauna.js';
import { fearOf, filterOf, admitOf, clearHero, FEE, FILTER_FR } from './gate_rule.js';
import { adaptLine } from './ward_adapt.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));

// Un garde éveillé du lieu regarde-t-il le héros (6 cases) ? -> index, ou -1. Le héros a la permission du jour : personne ne l'arrête.
function watcher(s, id, p) {
  if (s.wd && s.wd.perm && s.wd.perm[id] === s.day) return -1;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== id || e.qt === undefined || i === s.playerIdx) continue;
    const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.ASLEEP)) !== FL.ALIVE || cheb(n, p.gridX, p.gridY) > 6) continue;
    return i;
  }
  return -1;
}

// Geste du guet à portée du héros p : { kind: 'ward', sub, label, ... } ou null.
export function findWardAction(s, p) {
  const u = upOf(s, s.playerIdx);
  if (u) {
    const menu = [{ k: 'w_look', label: 'Scruter les alentours' }];
    if (!(s.wd.al[u.p] > s.tick) && wardOf(s, u.p).kind !== 'camp' && stepLookout.from(s, sightOf.menace)) menu.push({ k: 'w_alarm', label: 'Donner l\'alerte' });
    const by = goDown.near(s, u); if (by) menu.push({ k: 'w_down', label: 'Descendre' });
    return { kind: 'ward', sub: 'top', label: u.k < 0 ? 'Tour de guet …' : 'Chemin de ronde …', x: p.gridX, y: p.gridY, p: u.p, menu,
      text: u.k < 0 ? 'Du haut de la tour, le pays s\'étend jusqu\'aux bois.' : by ? 'Un escalier descend juste là.' : 'Le chemin de ronde fait le tour des murs, à travers les tours. On ne descend que par les escaliers.' };
  }
  const g = shutGateNear(s, p.gridX, p.gridY);
  if (g) { const m = gateMenu(s, g); return { kind: 'ward', sub: 'gate', label: 'Appeler le guet …', x: g.x, y: g.y, g: g.id, menu: m.menu, text: m.text }; }
  const W = wd(s);
  for (const id in W.P) {
    const P = W.P[id], t = placeById(+id); if (!t || Math.abs(t.x - p.gridX) > t.r + 30 || Math.abs(t.y - p.gridY) > t.r + 30) continue;
    for (const q of P.ups) if (cheb(p, q.x, q.y) <= 1) return { kind: 'ward', sub: 'up', label: q.k === 'tower' ? 'Monter à la tour' : 'Monter au chemin de ronde', x: q.x, y: q.y, p: +id, post: q };
  }
  return null;
}

const SEEN = { brigand: ['un brigand', 'brigands'], wolf: ['un loup', 'loups'], bear: ['un ours', 'ours'], wyrm: ['le wyrm', 'wyrms'] }; // la faune : sa fiche (fauna.js)
// Ce qu'on voit d'en haut : bêtes et brigands à portée de vue (quelques lignes), et la carte se dévoile.
function lookOut(s, p, id, up) {
  const R = Math.max(sightOf(s, id, up) + 4, stepLookout.far(s, upOf(s, s.playerIdx) || { k: up < 0 ? -1 : 0 })), seen = {}; // d'en haut, la nuit, on ne distingue que ce qui est éclairé (light.js)
  revealFog(s, p.gridX, p.gridY, R + 6);
  for (let j = 0; j < s.npcCount; j++) {
    if (j === s.playerIdx) continue;
    const n = getNpc(s, j, N); if (!(n.bitFlags & FL.ALIVE) || cheb(n, p.gridX, p.gridY) > seeRange(R, visOf(s, j))) continue;
    const k = n.bitFlags & FL.HOSTILE && !(n.bitFlags & FL.BEAST) ? 'brigand' : isPredator(n, s.ext[j]) ? (s.ext[j] && s.ext[j].boss ? 'wyrm' : beastKind(n, s.ext[j])) : '';
    if (!k) continue; const d = dirFr(n.gridX - p.gridX, n.gridY - p.gridY), key = k + '|' + d; seen[key] = (seen[key] | 0) + 1;
  }
  const lines = Object.keys(seen).map((key) => { const [k, d] = key.split('|'), c = seen[key]; return `${c > 1 ? c + ' ' + (SEEN[k] || [0, FAUNA[k].frs])[1] : (SEEN[k] || [faunaName.un(k)])[0]} ${d}`; });
  return lines.length ? `Tu repères ${lines.slice(0, 4).join(', ')}.` : night(s) ? `Rien ne bouge dans la nuit${moonOf(s) > 0.6 ? ', sous la lune' : ' noire'}, à portée de lanterne.` : 'Rien d\'inquiétant à l\'horizon.';
}

const HALT = '« Halte ! Le chemin de ronde est au guet. Demande la permission au sergent. »';
// Exécute le geste -> { ok, text }.
export function useWard(s, idx, it, opt) {
  const p = getNpc(s, idx, P);
  if (it.sub === 'gate') { const G = GATES[it.g - 1]; return G ? gateChoose(s, G, opt || 'g_leave') : { ok: false, text: '' }; }
  if (it.sub === 'up') {
    const w = watcher(s, it.p, p);
    if (w >= 0) return { ok: false, text: HALT, by: w };
    if (!goUp(s, idx, it.p, it.post)) return { ok: false, text: 'Un guetteur occupe le haut de l\'escalier.' };
    return { ok: true, text: it.post.k === 'tower' ? 'Tu grimpes l\'échelle jusqu\'à la plate-forme.' : 'Tu montes l\'escalier jusqu\'au chemin de ronde.' };
  }
  if (it.sub === 'top') {
    const u = upOf(s, idx); if (!u) return { ok: false, text: '' };
    if (opt === 'w_down') return goDown(s, idx) ? { ok: true, text: 'Tu redescends au pied du mur.' } : { ok: false, text: '' };
    if (opt === 'w_alarm') { // ce que le héros a vu d'en haut, il le crie : le lieu s'éveille, et s'en souvient
      const z = stepLookout.from(s, sightOf.menace); if (!z || !raiseAlarm(s, u.p, idx, z.tg, z.what)) return { ok: false, text: 'Fausse alerte : plus rien ne bouge.' };
      const q = getNpc(s, z.tg, N); addRepute(s, u.p, 2, 0); return { ok: true, text: `« Aux armes ! ${dirFr(q.gridX - p.gridX, q.gridY - p.gridY).replace(/^./, (c) => c.toUpperCase())} ! » Tout ${placeName(u.p)} t'a entendu.` };
    }
    return { ok: true, text: lookOut(s, p, u.p, u.k < 0 ? -1 : 1) };
  }
  return { ok: false, text: '' };
}
useWard.halt = (s, idx, it) => (watcher(s, it.p, getNpc(s, idx, P)) >= 0 ? HALT : ''); // avant la première marche (stair_ward.js)
const onWatchOk = (s, id) => !!(s.wd && s.wd.perm && s.wd.perm[id] === s.day);

// Sujets d'un garde du guet dans le dialogue (interact_npc) : comment se tient le guet, renfort, permission de monter.
export function wardChoices(s, i) {
  const e = s.ext[i], n = getNpc(s, i, N); if (!e || e.qt === undefined || n.bitFlags & FL.HOSTILE || e.town === undefined) return [];
  const w = wardOf(s, e.town), out = [{ k: 'w_ask', label: 'Comment se tient le guet ?' }];
  if (w.u < 3) out.push({ k: 'w_fund', label: `Payer ${UPGRADE_FR[w.u + 1]} (${WARD.fund[w.u + 1]} c)`, off: getNpc(s, s.playerIdx, P).copper < WARD.fund[w.u + 1] });
  if (postsOf(s, e.town).ups.length && !onWatchOk(s, e.town)) out.push({ k: 'w_perm', label: 'Puis-je monter sur le rempart ?' });
  if (filterOf(s, e.town) >= 2 && admitOf(s, e.town, s.playerIdx) === 1) { const f = FEE[filterOf(s, e.town)]; out.push({ k: 'w_pass', label: f ? `Se présenter (droit de passage ${f} c)` : 'Se présenter', off: getNpc(s, s.playerIdx, P).copper < f }); } // filtrage à l'entrée (gate_rule.js)
  return out;
}
export function wardChoose(s, i, k) {
  if (!/^w_(ask|fund|perm|pass)$/.test(k)) return null;
  const e = s.ext[i], id = e.town, w = wardOf(s, id), st = wardState(s, id), t = placeById(id);
  if (k === 'w_ask') {
    const q = ['la première veille', 'la seconde veille', 'la garde de jour'][e.qt] || 'la veille', last = st.d && s.day - st.d <= 3 ? ` On a sonné l'alerte ${s.day === st.d ? 'cette nuit' : 'il y a ' + (s.day - st.d) + ' jours'}.` : '';
    const b = s.w && s.w.bg && s.w.bg[id], ago = b ? s.day - b[0] : 9, when = ago <= 0 ? 'cette nuit' : ago === 1 ? 'la nuit dernière' : `il y a ${ago} nuits`; // cambriolage (burglary.js)
    const thief = ago <= 4 ? (b[2] ? ` On a surpris un voleur des repaires ${when}.` : ` Un voleur a forcé une maison ${when}. On double les rondes.`) : '';
    const why = {}, fear = fearOf(s, id, why), top = why.top, lvl = filterOf(s, id), cause = !top ? '' : top.k === 'camp' ? ` Les brigands du ${top.name} ne sont pas loin.` : top.k === 'road' ? ' Des bandes rançonnent nos routes.' : top.k === 'thief' ? ' On a eu un voleur.' : top.k === 'alarm' ? ' On vient de sonner l\'alerte.' : '';
    const gate = fear < 20 ? '' : ` Aux entrées, ${FILTER_FR[lvl]}.${cause}`;
    return { text: `${placeName(id)} a ${LEVEL_FR[w.lvl]}. Je prends ${q}.${w.bar ? ` Les portes ferment à ${WARD.curfew} h, jusqu'à l'aube.` : ''}${w.u ? ` On a ${UPGRADE_FR.slice(1, w.u + 1).join(', ')}.` : ''}${last}${thief}${gate}${adaptLine(s, id)}${t && t.walls && t.walls.length ? ' Rien ne passe le rempart sans qu\'on le voie.' : ''}` };
  }
  if (k === 'w_pass') { // le héros se présente : nom, affaire, droit de passage ; il entre jusqu'au soir
    const f = FEE[filterOf(s, id)], p = getNpc(s, s.playerIdx, P); if (p.copper < f) return { text: 'Pas un sou ? Alors tu attends dehors.' };
    if (f) { setNpc(s, s.playerIdx, { copper: p.copper - f }); const n = getNpc(s, i, N); setNpc(s, i, { copper: n.copper + f }); }
    clearHero(s, id); return { text: f ? `Le garde empoche ${f} cuivres. « C'est bon, passe. Et pas d'histoires. »` : '« Bon. Passe, mais je t\'ai à l\'œil. »' };
  }
  if (k === 'w_fund') { const r = fundWard(s, id); if (r.ok) addRepute(s, id, 4, 0); return { text: r.ok ? `${r.text} Merci pour le bourg.` : r.text }; }
  const L = soc(s).law[id], sd = standing(s, id);
  if ((L && L[0] >= 1) || sd === 'hated' || sd === 'disliked' || sd === 'feared') return { text: 'Toi, sur nos murs ? Sûrement pas.' };
  (wd(s).perm || (wd(s).perm = {}))[id] = s.day;
  return { text: 'Monte si tu veux, mais ne gêne pas la ronde. Et pas de lanterne au créneau.' };
}
