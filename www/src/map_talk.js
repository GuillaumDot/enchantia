// www/src/map_talk.js — Parler cartes avec un habitant (pur, 0 DOM/Three/aléa). Au cartographe : voir ses cartes, les acheter, lui vendre ce
// qu'on a vu le premier, choisir le nom du lieu, partir pour lui dans un blanc de la carte. Au marchand et à l'éclaireur : les cartes qu'ils
// revendent. À n'importe qui : lui vendre la sienne s'il la veut (map_trade.mapWant), lui demander ce qu'il a trouvé. Mêmes prix et mêmes
// règles que les habitants entre eux. Choix « mp:… », branchés sur interact_write (writeChoices, writeChoose).
import { getNpc, setNpc, hash2D } from './state.js';
import { haggle } from './knack_jobs.js';
import { knackUse, KN } from './knack.js';
import { affOf } from './mind_will.js';
import { priceFor } from './mind_trade.js';
import { barterTrade } from './locations.js';
import { voiced } from './voice.js';
import { literacy, garble } from './letters.js';
import { personOf } from './npc_names.js';
import { addMapPin } from './explore.js';
import { questLog, questOf, trackQuest, MAX_QUESTS } from './quests.js';
import { docOf } from './wr_store.js';
import { compose } from './wr_text.js';
import { whereFr } from './wr_tale.js';
import { townNear } from './quest_data.js';
import { spotName } from './wild_spots.js';
import { atlasOf, atelierOf, blanksOf, discover, findOf, firstOf, foundIx, knowName, learn, rename, spotSaid } from './atlas.js';
import { report } from './mapper.js';
import { MAPT, mapStall, mapsOf, mapWant } from './map_trade.js';

const N = {}, NONE = Object.freeze({ only: false, list: [] });
// near, far : cases entre l'atelier et le lieu d'une commande ; pay, by : prime de départ, et un cuivre de plus toutes les `by` cases
export const COMMIS = Object.freeze({ near: 24, far: 190, pay: 8, by: 14 });
const cut = (t, n = 26) => (t.length > n ? t.slice(0, n - 1) + '…' : t), cap = (t) => t[0].toUpperCase() + t.slice(1);
const title = (s, k) => { const r = docOf(s, k); return r ? docOf.fr(r) + (r.x && r.x[3] > 1 ? `, ${r.x[3]}ᵉ éd.` : '') : 'Carte'; };
const purse = (s, i) => getNpc(s, i, N).copper | 0, cu = (n) => `${n} cuivre${n > 1 ? 's' : ''}`;
const buyAt = (s, i, k) => Math.max(1, Math.round(priceFor(s, i, s.playerIdx, k) * haggle(s, s.playerIdx, i)));
const sellAt = (s, i, k) => Math.max(1, Math.round(barterTrade.valueOf(k) * (0.55 + mapWant(s, i, k) / 250) * haggle(s, i, s.playerIdx)));
const wants = (s, i) => (s.ext[i] && s.ext[i].mp ? [] : mapsOf(s, s.playerIdx).filter((k) => mapWant(s, i, k) >= MAPT.min && purse(s, i) >= sellAt(s, i, k) + 2));
const mine = (s, x) => { const f = findOf(s, x); return !!f && !f.p.name && f.who === s.playerIdx && !rename.done(s, x); }; // le sien, sans nom d'avance, pas encore baptisé
// Lieux que le héros a rapportés et peut encore baptiser (sauvé) ; ce qui n'est plus à lui (déjà nommé ailleurs, héros mort : son héritier) en sort.
const queue = (s) => { const T = atlasOf(s), Q = T.n || (T.n = []); for (let j = Q.length - 1; j >= 0; j--) if (!mine(s, Q[j])) Q.splice(j, 1); return Q; };
const deUn = (u) => (u.startsWith('des ') ? 'de ' + u.slice(4) : /^une? /.test(u) ? 'd\'' + u : 'de ' + u); // « parlent d'un étang », « de ruines »
const ask = (s, x, same) => { const { p } = findOf(s, x), [vu, lui] = spotName.seen(p); return `${same ? 'Personne' : cap(spotSaid(p)) + ' : personne'} ne ${vu} avant toi. Quel nom ${lui} donnes-tu ?`; };
const jobOf = (s, i) => { const q = questOf(s, getNpc(s, i, N).entityId); return q && q.mp ? q : null; };
// Ce que le héros a vu et que l'atelier c n'a pas (sauf le lieu d'une commande en cours : il se paie à la remise).
export const heroFinds = (s, c) => atlasOf(s).h.filter((x) => atlasOf(s).d[x] && !c.b.includes(x) && !questLog(s).some((q) => q.mp && q.mp === atlasOf(s).d[x][0]));
const swap = (s, i, k, from, to) => { s.events.push({ t: 'coin', idx: i, tick: s.tick }, { t: 'hand', idx: i, from, to, k: from === i ? 'buy' : 'sell', key: k, pay: 1, tick: s.tick }); knackUse(s, s.playerIdx, 'haggle', KN.pts.trade); };
const pays = (s, a, b, c) => { setNpc(s, a, { copper: purse(s, a) - c }); setNpc(s, b, { copper: purse(s, b) + c }); };
const give = (s, a, b, k) => { const x = s.ext[a].inv, y = s.ext[b].inv; if (!(x[k] -= 1)) delete x[k]; y[k] = (y[k] | 0) + 1; };

// Le blanc que le cartographe voudrait voir rempli : le plus proche que nul ne vise, assez loin pour ne pas y aller lui-même.
export function commisFor(s, i) {
  const c = atelierOf(s, i); if (!c) return null; const n = getNpc(s, i, N), x = n.gridX, y = n.gridY, aim = new Set(((s.w && s.w.av) || []).flatMap((E) => (E.st ? E.tg : []))); // ce que vise un éclaireur en route
  const L = blanksOf(s, c, x, y, COMMIS.far).filter((p) => Math.hypot(p.x - x, p.y - y) >= COMMIS.near && !aim.has(p.id) && !atlasOf(s).h.includes(foundIx(s, p.id)));
  const p = L[(hash2D(i, s.day, 0xc0a) >>> 0) % Math.max(1, Math.min(3, L.length))]; return p ? { p, reward: COMMIS.pay + Math.round(Math.hypot(p.x - x, p.y - y) / COMMIS.by) } : null;
}
commisFor.de = deUn;
function take(s, i) {
  if (questLog(s).length >= MAX_QUESTS) return 'Tu as déjà trop à faire. Reviens quand ton carnet sera plus léger.';
  const o = commisFor(s, i); if (!o) return 'Plus un blanc à portée de marche. Je n\'aurais jamais cru dire ça.';
  const g = getNpc(s, i, N), w = whereFr(o.p.x, o.p.y), q = { giver: g.entityId, idx: i, role: 'mapper', key: '', n: 1, reward: o.reward, done: false, day: s.day, kind: 'visit', ch: 0, have: 0, mp: o.p.id, x: o.p.x, y: o.p.y, r: o.p.r + 1, place: 'le blanc de la carte, ' + w,
    say: `Ma carte est blanche ${w}. Va voir, et reviens me dire.`, who: personOf(s, i).first, at: townNear(g.gridX, g.gridY), ti: 'Un blanc sur la carte', endT: 'Voilà donc ce qu\'il y a là-bas. Tu as de bons yeux.' };
  (s.quests || (s.quests = [])).push(q); if (!questLog(s).some((x) => x.tr)) trackQuest(s, q);
  return `Ici, ${w} : rien, du blanc. Des bergers parlent ${deUn(spotName.un(o.p))}, mais aucun ne sait dire où au juste. Va, regarde bien, reviens. ${cu(o.reward)} à la clé.`;
}
// Commande remise (quest_done) : le lieu entre au livre. Rend 2 si le héros peut le nommer, 1 sinon, 0 si rien n'est remis.
export function commisDone(s, ev) {
  const q = (s.quests || []).find((x) => x.mp && x.done && !x.fail && x.idx === ev.idx && x.end === s.day && !x.mpk); if (!q) return 0;
  q.mpk = 1; const c = atelierOf(s, ev.idx), A = atlasOf(s); let x = foundIx(s, q.mp); if (x < 0 || !A.h.includes(x)) { const f = discover(s, s.playerIdx, q.mp); if (!f) return 0; x = f.x; } // la quête s'est validée du bord, avant qu'il ait vu le lieu : il y était
  if (!c) return 0; learn(s, c, x); const Q = queue(s); // plus d'atelier (parti à sa suite) : le lieu reste au héros, un autre le lui paiera
  if (!mine(s, x)) return 1; if (!Q.includes(x)) Q.push(x); return 2;
}

// Les choix du dialogue : à la racine, ou les cartes (mp_maps), la vente (mp_sell), le baptême (mp_name).
export function mapChoices(s, i, mode = 'root') {
  const me = s.playerIdx, e = s.ext[i]; if (me < 0 || !e) return NONE; const c = atelierOf(s, i), back = { k: 'mp:end', label: 'Rien de plus.' };
  if (mode === 'mp_maps') return { only: true, list: mapStall(s, i).slice(0, 3).flatMap((k) => [{ k: 'mp:see:' + k, label: `Voir « ${cut(title(s, k), 34)} »` }, { k: 'mp:buy:' + k, label: `L'acheter — ${buyAt(s, i, k)} c`, off: purse(s, me) < buyAt(s, i, k) }]).concat(back) };
  if (mode === 'mp_sell') return { only: true, list: wants(s, i).slice(0, 4).map((k) => ({ k: 'mp:off:' + k, label: `${cut(title(s, k), 34)} — ${sellAt(s, i, k)} c` })).concat(back) };
  const Q = queue(s); if (mode === 'mp_name' && c && Q.length) return { only: true, list: names(s, Q[0]).map(([code, n]) => ({ k: `mp:nm:${Q[0]}:${code}`, label: cap(n) })).concat({ k: 'mp:end', label: 'J\'y réfléchis encore.' }) };
  if (mode !== 'root' || (getNpc(s, i, N).ageLife & 7) < 3) return NONE;
  const list = [];
  if (c) {
    const L = heroFinds(s, c); if (L.length) list.push({ k: 'mp:find', label: L.length > 1 ? `J'ai vu ${L.length} lieux qui manquent à ta carte` : 'J\'ai vu un lieu qui manque à ta carte' });
    if (Q.length) list.push({ k: 'mp:name', label: 'Je veux donner son nom à ce lieu' });
    if (c.ow) list.push({ k: 'mp:owe', label: `Tu me dois ${cu(c.ow)}` });
    if (!questOf(s, getNpc(s, i, N).entityId)) list.push({ k: 'mp:job', label: 'Il te reste des blancs sur la carte ?' });
    list.push({ k: 'mp:land', label: 'Qu\'y a-t-il de curieux, par ici ?' });
  } else if ((e.fd || []).length) list.push({ k: 'mp:hear', label: 'Tu as découvert quelque chose ?' });
  if (mapStall(s, i).length) list.push({ k: 'mp:maps', label: c ? 'Montre-moi tes cartes' : 'Tu vends des cartes ?' });
  if (wants(s, i).length) list.push({ k: 'mp:sell', label: 'J\'ai une carte à te vendre' });
  return { only: false, list };
}
// Les noms possibles pour la découverte x : le sien (code « me »), et trois que le lieu inspire (leur rang) ; s'il n'en reste aucun de libre, celui
// qu'elle porte (code « = »), pour que le suivant de la liste ne reste pas sans nom derrière elle.
function names(s, x) {
  const f = findOf(s, x), A = atlasOf(s), me = firstOf(s, s.playerIdx), used = new Set(A.d.map((r, k) => (k === x ? '' : (findOf(s, k) || {}).name))), T = spotName.tails(f.p.k), h = hash2D(x, f.p.id, s.seed) >>> 0, out = [['me', spotName(f.p, me)]];
  for (let j = 0; j < T && out.length < 4; j++) { const code = (h + j) % T, n = spotName(f.p, code); if (!used.has(n) && !out.some((o) => o[1] === n)) out.push([code, n]); }
  const L = out.filter((o) => !used.has(o[1])); return L.length ? L : [['=', f.name]];
}

// Réponse au choix k (« mp:… »), ou null si ce n'est pas un choix d'ici.
export function mapChoose(s, i, k) {
  if (!k.startsWith('mp:')) return null;
  const me = s.playerIdx, [, act, key, code] = k.split(':'), c = atelierOf(s, i), Q = queue(s), h = hash2D(i, s.day * 24 + (s.minute / 60 | 0), k.length) >>> 0, say = (t, mode = 'root') => ({ text: voiced(s, i, t, h), mode });
  if (act === 'end') return { text: 'Autre chose ?', mode: 'root' };
  if (c && !/^(owe|name|nm)$/.test(act) && affOf(s, i, me) <= -40) return say('Pour toi, je n\'ai ni carte ni encre.'); // ni à voir, ni à vendre ; mais ce qu'il doit, il le doit, et le nom revient à qui a vu
  if (act === 'maps') return say(c ? `${c.no === 1 ? 'La première édition' : `La ${c.no}ᵉ édition`}, de ma main. ${c.b.length ? `${c.b.length} lieu${c.b.length > 1 ? 'x sauvages' : ' sauvage'} au livre, et j'en apprends tous les jours.` : 'Les routes sont justes. Hors des routes, c\'est encore tout blanc.'}` : 'J\'en ai, oui. Du vrai papier, de la vraie encre.', 'mp_maps');
  if (act === 'sell') return say('Fais voir.', 'mp_sell');
  if (act === 'see') { const r = docOf(s, key); if (!r) return say('Je ne l\'ai plus.'); const lit = literacy(s, me), t = compose(s, r); return { text: lit ? [t.title, ...t.lines.slice(0, 4)].map((l, j) => garble(l, lit, j)).join('\n') : 'Des traits, des croix, des noms que vous ne savez pas lire. Mais les routes, elles, se reconnaissent.', mode: 'mp_maps' }; }
  if (act === 'buy') {
    const p = buyAt(s, i, key); if (!((s.ext[i].inv[key] | 0) > 0)) return say('Je ne l\'ai plus.'); if (purse(s, me) < p) return say('Le papier et les jambes se paient. Reviens avec de quoi.', 'mp_maps');
    pays(s, me, i, p); give(s, i, me, key); swap(s, i, key, i, me); return say(`${cap(cu(p))}. Déplie-la au sec, et suis les traits.`, 'mp_maps');
  }
  if (act === 'off') {
    if (!wants(s, i).includes(key)) return say('Non, finalement.'); const p = sellAt(s, i, key);
    pays(s, i, me, p); give(s, me, i, key); swap(s, i, key, me, i); return say(`Voilà ${cu(p)}. Elle me servira.`, wants(s, i).length ? 'mp_sell' : 'root');
  }
  if (act === 'hear') { const f = findOf(s, (s.ext[i].fd || []).slice(-1)[0]); if (!f) return say('Rien de neuf.'); const nu = knowName(s, f.x); pin(s, f); return say(`${cap(spotSaid(f.p))}. On dit ${f.name}${nu ? '. Je te le marque' : ''}.`); }
  if (!c) return say('Ce n\'est pas à moi qu\'il faut demander ça.');
  if (act === 'find') {
    const L = heroFinds(s, c), r = L.length ? report(s, me, c, L) : null; if (!r) return say('Ça, je l\'ai déjà.');
    for (const x of L) if (mine(s, x) && !Q.includes(x)) Q.push(x); if (r.paid) s.events.push({ t: 'coin', idx: i, tick: s.tick }); const f = findOf(s, r.best); // il note le lieu, pas un nom : s'il en a un, c'est qu'un autre l'a donné ailleurs
    const pay = !r.owe ? `${cap(cu(r.paid))} pour ta peine.` : r.paid ? `${cap(cu(r.paid))} tout de suite ; je t'en dois encore ${r.owe}, c'est noté.` : `La caisse est vide : je te dois ${cu(r.owe)}, c'est noté.`;
    return say(`${cap(spotSaid(f.p))}… Attends, je note. ${pay}${Q.length ? ' ' + ask(s, Q[0], Q[0] === r.best) : ''}`, Q.length ? 'mp_name' : 'root');
  }
  if (act === 'owe') { const p = report.owed(s, c); if (p) s.events.push({ t: 'coin', idx: i, tick: s.tick }); return say(!p ? 'La caisse est toujours vide. Je n\'oublie pas.' : c.ow ? `Voilà déjà ${cu(p)}. Le reste viendra.` : `Voilà : ${cu(p)}. Nous sommes quittes.`); }
  if (act === 'name') return Q.length ? say(`${cap(spotSaid(findOf(s, Q[0]).p))}. Je t'écoute.`, 'mp_name') : say('Quel lieu ?');
  if (act === 'nm') {
    const x = +key; if (Q[0] !== x) return say('C\'est trop tard, l\'encre est sèche.', Q.length ? 'mp_name' : 'root');
    const n = rename(s, x, code === '=' ? atlasOf(s).d[x][3] : code === 'me' ? firstOf(s, me) : +code); knowName(s, x); queue(s); s.events.push({ t: 'spot', k: 'named', idx: me, id: findOf(s, x).p.id, name: n, tick: s.tick }); // « me » : son prénom, fût-il fait de chiffres ; sinon un rang
    return say(`${cap(n)}. C'est écrit, et ce sera écrit sur toutes les cartes de l'île.${Q.length ? ` Et ${spotSaid(findOf(s, Q[0]).p)} ?` : ''}`, Q.length ? 'mp_name' : 'root');
  }
  if (act === 'job') { const o = jobOf(s, i); return say(o ? `Je t'attends toujours : ${o.place}.` : take(s, i)); }
  if (act === 'land') { // un lieu de son livre, le plus proche que le héros ignore : un par jour, pour rien ; le reste est sur la carte
    const n = getNpc(s, i, N), L = c.b.filter((x) => !atlasOf(s).k.includes(x)).map((x) => findOf(s, x)).filter(Boolean).sort((a, b) => Math.hypot(a.p.x - n.gridX, a.p.y - n.gridY) - Math.hypot(b.p.x - n.gridX, b.p.y - n.gridY));
    if (!L.length) return say('Tu en sais autant que mon livre, à présent.'); if (c.tip === s.day) return say('Le reste est sur mes cartes. Il faut bien que je mange.');
    c.tip = s.day; const f = L[0]; knowName(s, f.x); return say(`${cap(f.name)}, ${whereFr(f.p.x, f.p.y)}. ${pin(s, f) ? 'Je te le marque.' : 'Tu trouveras.'}`);
  }
  return null;
}
const pin = (s, f) => !(s.pins || []).some((p) => p.x === f.p.x && p.y === f.p.y) && addMapPin(s, f.p.x, f.p.y, 0, f.bare).ok;
