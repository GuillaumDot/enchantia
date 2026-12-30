// www/src/amity_rule.js — Ce que décident les maires et le roi (pur, 0 DOM/Three/aléa). Chaque maire regarde ses voisins et ses
// partenaires tous les RULE.pace jours et fait une chose, selon son tempérament et l'état de son bourg : fermer ses portes à un
// bourg avec qui l'on est brouillé, les rouvrir, envoyer un émissaire demander la paix, proposer un pacte de commerce à qui l'on
// s'entend, un pacte d'entraide à un ami. Le maire d'en face répond selon l'entente et son propre caractère (answerOf). Le roi, à
// son conseil, tranche les querelles dont la nouvelle est arrivée à sa cour (trêve imposée, chacun selon son humeur) et accorde une
// charte : franchise au bourg qui gronde (roi juste ou fastueux), marché payant au bourg riche (roi avare ou guerrier).
import { SETTLEMENTS } from './settlement.js';
import { townOf } from './economy.js';
import { mayorOf } from './mayor.js';
import { CROWN, kingOf, chronicle } from './crown.js';
import { temperOf, ledger } from './crown_rule.js';
import { newsAt } from './tidings.js';
import { AMITY, WHY, tie, warm, tiesOf, pairOf, pactOf, banned, charterOf, nearOf, townIds, tiesWith } from './amity.js';
import { PACT, sign, shut, lift, grant } from './amity_pact.js';
import { temperKey } from './amity_cause.js';

export const RULE_TOWN = Object.freeze({ pace: 3, hold: 20, fresh: 10, peace: 8, snub: -3, fine: 20, fee: 60, rich: 12, angry: 30, calm: 10, deals: 600, goods: 600, sulk: 9, ruled: [15, 12, 8, 20] }); // jours entre deux gestes d'un maire, portes fermées au plus, fraîcheur d'une querelle à la cour, chaleur d'une paix, d'un refus, amende, droit de marché, caisse par habitant, colère, apaisement, commerce qu'on ne veut pas perdre, commerce qui vaut un pacte, jours de bouderie après un refus, chaleur de l'arrêt selon l'humeur du roi
const HARD = /^(hot|grim|proud|wary)$/, MILD = /^(gentle|jovial|dreamy|pious)$/;
const hungry = (s, id) => { const t = townOf(s, id); return !!t && t.want >= 2; };
const sulk = (s, a, b) => { const D = tiesOf(s), d = D.q && D.q[pairOf(a, b)]; return d !== undefined && s.day - d < RULE_TOWN.sulk; }; // éconduit il y a peu : on ne renvoie personne

// Ce que le maire du bourg id voudrait faire aujourd'hui : null, { k: 'open' | 'shut', to } ou { k: 'envoy', kind 1 | 2 | 4, to }.
export function wishOf(s, id) {
  if (mayorOf(s, id) < 0) return null;
  const near = nearOf(id), L = tiesWith(s, id).filter((x) => (near.includes(x.id) || x.vol > 0 || x.ban) && !(wishOf.war && wishOf.war(s, id, x.id))), k = temperKey(s, id), hard = HARD.test(k), mild = MILD.test(k), starve = hungry(s, id);
  for (const x of L) if (x.ban && x.ban[0] === id && (x.v > AMITY.cold || s.day - x.ban[2] >= RULE_TOWN.hold || starve)) return { k: 'open', to: x.id }; // le ventre creux n'a pas de fierté
  const w = L[0]; if (!w) return null; const truce = w.pact && w.pact[2] === 3;
  if (!truce && !w.ban && w.v <= AMITY.feud + (hard ? 10 : mild ? -25 : 0) && !starve) return { k: 'shut', to: w.id };
  const weary = mild || starve || (!hard && (w.v <= AMITY.feud || !!w.ban || w.vol >= RULE_TOWN.deals)); // qui veut la paix : le doux, l'affamé, celui que la brouille prive de ses échanges
  if (!truce && w.v <= AMITY.cold && weary && !sulk(s, id, w.id) && !(w.ban && w.ban[0] === id && (hard || s.day - w.ban[2] < RULE_TOWN.hold / 3))) return { k: 'envoy', kind: 4, to: w.id };
  for (let i = L.length - 1; i >= 0; i--) {
    const x = L[i], p = x.pact, ends = p ? p[3] - s.day <= 2 : true; if (x.ban || x.v < AMITY.warm || sulk(s, id, x.id)) continue;
    if (x.v >= AMITY.bond && (!p || p[2] !== 2 || ends)) return { k: 'envoy', kind: 2, to: x.id };
    if (x.vol >= RULE_TOWN.goods && (!p || p[2] === 3 || (p[2] === 1 && ends))) return { k: 'envoy', kind: 1, to: x.id }; // on ne signe qu'avec qui l'on commerce déjà
  }
  return null;
}
// Le tour des maires (amity_tick.amityDay) : chacun son jour. `send(s, from, to, kind)` fait partir l'émissaire (amity_envoy.js).
// Rend [[bourg, geste, vers qui]].
export function mayorsMove(s, send) {
  const out = [], Q = tiesOf(s).q; if (Q) for (const p in Q) if (s.day - Q[p] >= RULE_TOWN.sulk) delete Q[p];
  for (const id of townIds()) {
    if ((s.day + id) % RULE_TOWN.pace) continue; const w = wishOf(s, id); if (!w) continue;
    const ok = w.k === 'shut' ? shut(s, id, w.to) : w.k === 'open' ? lift(s, id, w.to, 'mayor') > 0 : !!(send && send(s, id, w.to, w.kind));
    if (ok) out.push([id, w.k === 'envoy' ? 'envoy' + w.kind : w.k, w.to]);
  }
  return out;
}

// La réponse du maire de `to` à l'émissaire de `from` : la paix se refuse quand on est dur et très fâché (sauf le ventre creux) ;
// le commerce se jure dès qu'on ne se regarde pas de travers ; l'entraide ne se jure qu'entre amis.
export function answerOf(s, from, to, kind) {
  if (mayorOf(s, to) < 0) return false; const q = answerOf.more ? answerOf.more(s, from, to, kind) : undefined; if (q !== undefined) return q; const v = tie(s, from, to), k = temperKey(s, to), hard = HARD.test(k), starve = hungry(s, to);
  if (kind === 4) return !(hard && v <= AMITY.feud - 10 && !starve);
  if (banned(s, from, to)) return false;
  return kind === 2 ? v >= AMITY.warm + 10 : v >= (hard ? 10 : 0) || starve;
}
// L'entretien a eu lieu (amity_envoy.heard, amity_talk pour le héros) : on applique la réponse. o = { carry: qui rapporte la nouvelle, gift }.
export function settle(s, from, to, kind, ok, o = {}) {
  const q = settle.more ? settle.more(s, from, to, kind, ok, o) : undefined; if (q !== undefined) return q; // exigence, alliance, paix d'une guerre (war_peace.js)
  if (!ok) { const D = tiesOf(s); (D.q || (D.q = {}))[pairOf(from, to)] = s.day; warm(s, from, to, kind === 4 ? RULE_TOWN.snub * 2 : RULE_TOWN.snub, WHY.snub); return null; }
  if (kind === 4) { warm(s, from, to, RULE_TOWN.peace + ((o.gift | 0) >= 10 ? 3 : 0), WHY.envoy); lift(s, from, to, 'envoy'); return sign(s, from, to, PACT.truce, { at: to, carry: o.carry, why: WHY.peace }); }
  return sign(s, from, to, kind, { at: to, carry: o.carry });
}

// Le conseil du roi (tous les CROWN.council jours, R.cn === s.day) : d'abord la pire querelle connue à sa cour entre deux bourgs
// dont il tient au moins un ; sinon une charte. Rend { k: 'peace', a, b } | { k: 'charter', town, kind } | null.
export function crownRule(s, R, ctx = {}) {
  if (!R || R.cn !== s.day || kingOf(s) < 0) return null;
  const tm = temperOf(s, R), held = ctx.held || {}; let w = null;
  for (const x of newsAt(s, CROWN.seat, 0)) {
    const t = x.t; if (s.day - t.d > RULE_TOWN.fresh || !((t.k === 'ban' && !t.a[2]) || t.k === 'fray')) continue;
    const a = t.a[0], b = t.a[1], p = pactOf(s, a, b), v = tie(s, a, b); if (a === b || !(held[a] || held[b]) || (wishOf.war && wishOf.war(s, a, b)) || (p && p[2] === 3) || (v > AMITY.cold && !banned(s, a, b))) continue;
    if (!w || v < w.v) w = { a, b, v };
  }
  if (w) {
    lift(s, w.a, w.b, 'king'); warm(s, w.a, w.b, RULE_TOWN.ruled[tm], tm === 3 ? WHY.feast : WHY.ruled); sign(s, w.a, w.b, PACT.truce, { at: CROWN.seat, why: WHY.ruled });
    if (tm === 1) for (const id of [w.a, w.b]) { const t = townOf(s, id), f = t ? Math.max(0, Math.min(RULE_TOWN.fine, Math.floor(t.c * 0.05))) : 0; if (f > 0) { t.c -= f; R.c += f; ledger(s, R, 1, f); } } // le roi avare fait payer la discorde
    if (tm === 2) for (const id of [w.a, w.b]) { const u = R.ur && R.ur[id]; if (u) u[0] = Math.min(100, u[0] + 3); } // le roi guerrier menace : on obéit en grondant
    chronicle(s, R, 'peace', w.a);
    return { k: 'peace', a: w.a, b: w.b, tm };
  }
  if (charterOf(s, s.w.dpl && s.w.dpl.c ? s.w.dpl.c[0] : -1)) return null;
  let best = -1, bv = 0;
  for (const key in held) {
    const id = +key, t = townOf(s, id), T = SETTLEMENTS[id]; if (!t || !T || !(T.r > 0) || id === CROWN.seat || mayorOf(s, id) < 0) continue;
    const u = R.ur && R.ur[id], v = tm === 0 || tm === 3 ? (u ? u[0] : 0) - RULE_TOWN.angry : t.c / Math.max(1, t.pop | 0) - RULE_TOWN.rich;
    if (v > bv) { bv = v; best = id; }
  }
  if (best < 0) return null;
  const kind = tm === 0 || tm === 3 ? 1 : 2, t = townOf(s, best);
  if (kind === 2) { const fee = Math.max(0, Math.min(RULE_TOWN.fee, Math.floor(t.c * 0.1))); t.c -= fee; R.c += fee; ledger(s, R, 1, fee); }
  else { const u = R.ur[best]; if (u) u[0] = Math.max(0, u[0] - RULE_TOWN.calm); }
  grant(s, best, kind); chronicle(s, R, 'charter', best);
  return { k: 'charter', town: best, kind };
}
