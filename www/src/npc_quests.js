// www/src/npc_quests.js — Les quêtes des habitants entre eux (pur, 0 DOM/Three/aléa). Le système est celui du héros : même offre
// (quests.questOffer : chaîne de métier ou travail du jour, ou besoin né du monde quand le fil royaume est là), même fiche
// { giver, idx, role, key, n, reward, kind, ch, have, it, x, y, r, place }, même remise, mêmes étapes de chaîne (ext.qs du
// commanditaire) : une étape faite par un voisin ne sera plus proposée au héros, qui reçoit la suivante. Ce qui change : on paie pour
// de vrai (bourse du commanditaire, puis caisse de son bourg), les objets passent de main en main, et une demande prise par un
// habitant n'est plus offerte au héros. Quêtes en cours = s.nq (transitoire : après un chargement, le besoin est simplement reproposé).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { questOffer } from './quests.js';
import { townNear, targetName } from './quest_data.js';
import { nameOf } from './interact_npc.js';
import { itemName } from './interact_env.js';
import { townWage, stockShop } from './economy.js';
import { favor, rollOf } from './mind_will.js';
import { useNeed, PERSONAL } from './need_use.js';

const FL = MATH_CAPS.FLAGS, N = {}, G = {}, T = {};
export const NQ = Object.freeze({ reach: 70, prey: 55, floor: Object.freeze({ wolf: 18, boar: 10, bear: 2, stag: 18, bandit: 10 }), max: 24 });
const match = (k, key) => k === key || (key.endsWith('_') && k.startsWith(key));
const bagOf = (s, i) => { const e = s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 }); return e.inv || (e.inv = {}); };
const map = (s) => s.nq || (s.nq = new Map()); // id du commanditaire -> quête prise (q.by = index du preneur)
const emit = (s, k, q, by, more) => s.events.push({ t: 'npc_quest', k, giver: q.idx, by, key: q.key, kind: q.kind || 'fetch', tick: s.tick, ...more });

// Combien de q.key dans le sac de i (fetch), ou avancement compté (hunt, visit, deliver).
export function npcHave(s, i, q) {
  if ((q.kind || 'fetch') !== 'fetch') return Math.min(q.n, q.have | 0);
  const inv = bagOf(s, i); let c = 0; for (const k in inv) if (match(k, q.key)) c += inv[k] | 0;
  return Math.min(q.n, c);
}

// La demande du commanditaire (id) est-elle déjà prise par un habitant ? -> la quête, ou null. Branché sur questOffer.taken.
export function takenBy(s, giverId) { const q = s.nq && s.nq.get(giverId); return q || null; }

// Commanditaires de demandes ouvertes autour de i : même bourg, ou à moins de NQ.reach cases. Liste du jour par bourg (s.nqc).
export function offersNear(s, i) {
  const me = getNpc(s, i, N), e = s.ext[i] || {}, c = s.nqc && s.nqc.d === s.day ? s.nqc : (s.nqc = { d: s.day, t: new Map() }), tk = e.town ?? -1;
  let L = c.t.get(tk);
  if (!L) {
    L = [];
    for (let j = 0; j < s.npcCount; j++) {
      if (j === i || j === s.playerIdx) continue;
      const g = getNpc(s, j, G); if (!(g.bitFlags & FL.ALIVE) || g.bitFlags & (FL.BEAST | FL.HOSTILE | FL.PLAYER) || !(g.bitFlags & FL.CIVIL)) continue;
      const ej = s.ext[j]; if (!ej || ej.follow) continue;
      if ((tk >= 0 && ej.town === tk) || (tk < 0 && Math.max(Math.abs(g.gridX - me.gridX), Math.abs(g.gridY - me.gridY)) <= NQ.reach)) L.push(j);
    }
    c.t.set(tk, L);
  }
  const out = [];
  for (const j of L) {
    if (j === i) continue;
    const q = questOffer(s, j); if (q && !takenBy(s, q.giver) && !(s.nqr && s.nqr.has(q.giver) && s.nqr.get(q.giver) !== i)) out.push({ j, q });
  }
  return out;
}

// Proies vivantes d'une chasse (q.key : wolf, boar, bear, stag, bandit) près du commanditaire, la plus proche de (x, y) d'abord.
export function preyFor(s, q, x, y, key = q.key) {
  const g = getNpc(s, q.idx, G), out = [];
  for (const j of rollOf(s).kind[key] || []) { // ni compagnons, ni bétail, ni le wyrm (rollOf)
    const n = getNpc(s, j, N); if (!(n.bitFlags & FL.ALIVE) || j === q.by || Math.max(Math.abs(n.gridX - g.gridX), Math.abs(n.gridY - g.gridY)) > NQ.prey) continue;
    out.push([Math.hypot(n.gridX - x, n.gridY - y), j]);
  }
  return out.sort((a, b) => a[0] - b[0]).map((p) => p[1]);
}

// Vivants par espèce (une fois par heure) : on ne chasse pas une espèce jusqu'au dernier (seuils NQ.floor).
export function spareOf(s, key) {
  const h = s.day * 24 + (s.minute / 60 | 0), c = s.nqk && s.nqk.h === h ? s.nqk : (s.nqk = { h, c: {} });
  if (!(key in c.c)) { let k = 0; for (const j of rollOf(s).kind[key] || []) if (getNpc(s, j, N).bitFlags & FL.ALIVE) k++; c.c[key] = k; }
  return c.c[key] - (NQ.floor[key] | 0);
}

// i prend la demande de j (même offre que pour le héros). -> la quête, ou null si elle n'est plus là.
export function npcTake(s, i, j) {
  if (s.nq && s.nq.size >= NQ.max) return null;
  const q = questOffer(s, j); if (!q || takenBy(s, q.giver)) return null;
  const g = getNpc(s, j, G), ej = s.ext[j];
  if (!q.ch) ej.questDay = s.day; // le travail du jour est pris (comme acceptQuest)
  q.who = ''; q.at = townNear(g.gridX, g.gridY); q.by = i; q.byId = getNpc(s, i, T).entityId; q.t0 = s.day * 1440 + s.minute;
  map(s).set(q.giver, q); if (s.nqr) s.nqr.delete(q.giver);
  emit(s, 'take', q, i);
  return q;
}

// Réserver la demande de giverId le temps d'aller la prendre (un seul habitant fait le chemin) ; tout lâcher à la fin du plan.
export const claim = (s, giverId, i) => { (s.nqr || (s.nqr = new Map())).set(giverId, i); };
export const unclaim = (s, i) => { if (s.nqr) for (const [k, v] of s.nqr) if (v === i) s.nqr.delete(k); };

// Fin manquée : 1 commanditaire mort ou disparu, 2 abandon (il ne proposera rien avant demain, comme pour le héros), 3 preneur mort.
export function npcDrop(s, q, why = 2) {
  if (!q || q.done) return false;
  q.done = true; q.fail = why; map(s).delete(q.giver);
  if (why === 2 && getNpc(s, q.idx, G).entityId === q.giver) (s.ext[q.idx] || {}).qNo = s.day;
  if (why === 2) favor(s, q.idx, q.by, -4); // une parole non tenue
  emit(s, 'fail', q, q.by, { why });
  return true;
}

// Le commanditaire est-il toujours là ? (sinon la quête tombe)
export const giverOk = (s, q) => { const g = getNpc(s, q.idx, G); return g.entityId === q.giver && !!(g.bitFlags & FL.ALIVE); };

// Remise : les objets passent au commanditaire, il paie de sa bourse (puis la caisse du bourg), l'étape de chaîne est validée.
export function npcTurnIn(s, i, q) {
  if (!giverOk(s, q)) { npcDrop(s, q, 1); return { ok: false, text: 'Il n\'est plus là.' }; }
  if (npcHave(s, i, q) < q.n) return { ok: false, text: 'Pas encore.' };
  const g = getNpc(s, q.idx, G), eg = s.ext[q.idx], gin = bagOf(s, q.idx), inv = bagOf(s, i);
  if ((q.kind || 'fetch') === 'fetch') { let left = q.n; for (const k of Object.keys(inv)) if (left > 0 && match(k, q.key)) { const t = Math.min(left, inv[k] | 0); inv[k] -= t; gin[k] = (gin[k] | 0) + t; left -= t; if (!inv[k]) delete inv[k]; if (eg && eg.town !== undefined && !PERSONAL.has(q.use)) stockShop(s, q.idx, { [k]: 0 }); } } // il s'en sert : peaux, planches, minerai rejoignent le stock du bourg (economy.js)
  const own = Math.min(q.reward, g.copper | 0), town = eg && eg.town !== undefined && eg.site === undefined ? eg.town : -1, rest = q.reward - own, more = rest > 0 && town >= 0 ? townWage(s, town, rest) : 0;
  setNpc(s, q.idx, { copper: (g.copper | 0) - own });
  const me = getNpc(s, i, T); setNpc(s, i, { copper: (me.copper | 0) + own + more, esteem: Math.min(255, me.esteem + 2) });
  for (const k in q.it || {}) { const t = Math.min(q.it[k], gin[k] | 0); if (t > 0) { gin[k] -= t; inv[k] = (inv[k] | 0) + t; } } // rien ne sort de nulle part : il donne ce qu'il a
  if (q.ch) eg.qs = Math.max(eg.qs | 0, q.ch);
  if (q.use) useNeed(s, q, q.idx); // réparer, se loger, soigner, livrer : ce qu'on rapporte sert (need_use.js)
  favor(s, q.idx, i, q.ch ? 20 : 12); if (own + more < q.reward) favor(s, i, q.idx, -Math.ceil((q.reward - own - more) / 2));
  q.done = true; q.end = s.day; map(s).delete(q.giver);
  emit(s, 'done', q, i, { paid: own + more, x: me.gridX, y: me.gridY });
  return { ok: true, paid: own + more, text: own + more >= q.reward ? 'Marché tenu.' : 'Je n\'ai pas tout, prends ce que j\'ai.' };
}

// Ce que le preneur dirait de sa quête (1re personne), pour les dialogues.
export function npcQuestLine(s, q) {
  const who = nameOf(getNpc(s, q.idx, G), s.ext[q.idx]), k = q.kind || 'fetch';
  if (k === 'hunt') return `J'ai promis d'abattre ${q.n} ${targetName(q.key, q.n)} pour ${who}. J'en suis à ${q.have | 0}.`;
  if (k === 'visit') return `On m'envoie voir ${q.place}, puis je rends compte.`;
  if (k === 'deliver') return `Je porte un colis jusqu'à ${q.place}.`;
  return `Il me faut ${q.n} × ${itemName(q.key === 'ore_' ? 'ore_iron' : q.key)} pour ${who}.`;
}
