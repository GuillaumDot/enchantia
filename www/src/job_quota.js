// www/src/job_quota.js — Objectifs de métier, rendement attendu & besoins réels du patron (CORE pur, 0 Three/DOM/aléa).
// Chaque métier / patron calcule un objectif journalier concret (ressource + quantité cible) tiré des stocks réels
// du bourg (economy.stockOf) : pénurie de bois, minerai, grain, outils, pain, ou garde/patrouille.
// Suivi en temps réel (done / target, taux de rendement), règlement en fin de journée (prime + réputation ou rappel).
import { getNpc, setNpc } from './state.js';
import { GOODS, GOOD_FR, townOf, stockOf, townWage } from './economy.js';
import { bossTrade, tradeOfPost, tradeFr, shiftOf } from './boss.js';
import { tradeOf } from './livelihood.js';
import { worldOf } from './climate.js';
import { addRepute } from './repute.js';

export const QUOTA = Object.freeze({
  tradeGood: {
    peasant: 'grain', farmer: 'grain', miller: 'bread', baker: 'bread',
    woodcutter: 'wood', carpenter: 'plank', miner: 'ore', smith: 'tool',
    hunter: 'meat', fisher: 'fish', guard: 'patrol', watch: 'patrol',
    mason: 'plank', weaver: 'cloth', brewer: 'ale', herbalist: 'herb',
  },
  baseTarget: {
    grain: 6, bread: 5, meat: 4, fish: 5, ale: 4, wood: 6, plank: 5,
    ore: 5, iron: 4, tool: 3, cloth: 4, herb: 5, coal: 5, patrol: 4,
  },
  lowStock: 10, bonusRate: 1.2, passRate: 1.0, warnRate: 0.6,
  bonusPay: 4, finePay: 2,
});

const N = {};
const GOOD_LABEL = Object.assign({ patrol: 'rondes de garde' }, Object.fromEntries(GOODS.map((k, i) => [k, GOOD_FR[i]])));

function store(s) {
  const w = worldOf(s);
  return w.jq || (w.jq = {});
}

// Analyse les besoins réels du patron (stocks du bourg) et retourne { good, label, urgency, trade, town }.
export function bossNeed(s, bossIdx) {
  const e = (s.ext && s.ext[bossIdx]) || {};
  const town = e.town !== undefined ? e.town : 0;
  const rawTrade = e.trade || (bossIdx >= 0 ? (bossTrade(s, bossIdx) || tradeOf(s, bossIdx)) : 'peasant');
  const trade = tradeOfPost(rawTrade);
  let good = QUOTA.tradeGood[trade] || 'grain';
  let urgency = 1;
  const t = townOf(s, town);
  if (t && good !== 'patrol') {
    const cur = stockOf(s, town, good);
    if (cur < QUOTA.lowStock * 0.5) urgency = 1.5;
    else if (cur < QUOTA.lowStock) urgency = 1.25;
    else {
      const alt = trade === 'peasant' || trade === 'farmer' ? ['grain', 'wood'] :
        trade === 'miner' ? ['ore', 'coal'] :
        trade === 'smith' ? ['tool', 'iron', 'coal'] :
        trade === 'woodcutter' || trade === 'carpenter' ? ['wood', 'plank'] : [good];
      let worst = good, minS = cur;
      for (const k of alt) {
        const sk = stockOf(s, town, k);
        if (sk < minS) { minS = sk; worst = k; }
      }
      good = worst;
      if (minS < QUOTA.lowStock * 0.5) urgency = 1.5; else if (minS < QUOTA.lowStock) urgency = 1.25;
    }
  }
  return { good, label: GOOD_LABEL[good] || good, urgency, trade, town };
}

// Assigne ou retourne l'objectif journalier du travailleur workerIdx sous le patron bossIdx.
export function assignQuota(s, workerIdx, bossIdx) {
  const Q = store(s), cur = Q[workerIdx];
  if (cur && cur.d === s.day && cur.b === bossIdx) return cur;
  const need = bossNeed(s, bossIdx);
  const sh = bossIdx >= 0 ? shiftOf(s, bossIdx) : { z: 1080 };
  const base = QUOTA.baseTarget[need.good] || 5;
  const target = Math.max(2, Math.round(base * need.urgency));
  const q = {
    b: bossIdx, tr: need.trade, g: need.good, tn: need.town,
    tgt: target, done: 0, rate: 0, dl: sh.z || 1080, urg: need.urgency,
    d: s.day | 0, st: 0,
  };
  Q[workerIdx] = q;
  s.events.push({ t: 'quota_new', idx: workerIdx, boss: bossIdx, good: q.g, target: q.tgt, tick: s.tick });
  return q;
}

export function quotaOf(s, workerIdx) {
  const Q = s.w && s.w.jq;
  return Q ? Q[workerIdx] || null : null;
}

const KIND_MAP = {
  farm: 'grain', harvest: 'grain', till: 'grain', sow: 'grain',
  mine: 'ore', ore_iron: 'ore', ore_copper: 'ore', ore_silver: 'ore', ore_gold: 'ore', coal: 'coal',
  chop: 'wood', wood: 'wood', deadwood: 'wood', plank: 'plank',
  fish: 'fish', hunt: 'meat', forge: 'tool', patrol: 'patrol',
};

// Enregistre une avancée de travail en temps réel ; met à jour done et rate.
export function recordWork(s, workerIdx, kindOrGood, amount = 1) {
  const q = quotaOf(s, workerIdx);
  if (!q || q.st || !(amount > 0)) return null;
  const mapped = KIND_MAP[kindOrGood] || kindOrGood;
  const match = mapped === q.g || (q.g === 'plank' && mapped === 'wood') || (q.g === 'iron' && mapped === 'ore') || (q.g === 'coal' && mapped === 'ore');
  if (!match) return q;
  q.done = +(q.done + amount).toFixed(2);
  q.rate = +(q.done / Math.max(1, q.tgt)).toFixed(3);
  s.events.push({ t: 'quota_prog', idx: workerIdx, good: q.g, done: q.done, target: q.tgt, rate: q.rate, tick: s.tick });
  return q;
}

// Règlement en fin de journée : prime + réputation si rendement atteint/dépassé, rappel ou retenue si sous-rendement.
export function settleQuota(s, workerIdx) {
  const q = quotaOf(s, workerIdx);
  if (!q || q.st) return null;
  q.st = 1;
  q.rate = +(q.done / Math.max(1, q.tgt)).toFixed(3);
  let grade = 'fail', deltaPay = 0, deltaRep = 0;
  if (q.rate >= QUOTA.bonusRate) { grade = 'exceed'; deltaPay = QUOTA.bonusPay; deltaRep = 4; }
  else if (q.rate >= QUOTA.passRate) { grade = 'met'; deltaPay = 2; deltaRep = 2; }
  else if (q.rate >= QUOTA.warnRate) { grade = 'warn'; deltaPay = 0; deltaRep = -1; }
  else { grade = 'fail'; deltaPay = -QUOTA.finePay; deltaRep = -3; }
  if (deltaPay > 0) {
    const paid = townWage(s, q.tn, deltaPay);
    if (paid > 0) setNpc(s, workerIdx, { copper: getNpc(s, workerIdx, N).copper + paid });
    deltaPay = paid;
  } else if (deltaPay < 0) {
    const cur = getNpc(s, workerIdx, N).copper;
    const fine = Math.min(cur, -deltaPay);
    if (fine > 0) setNpc(s, workerIdx, { copper: cur - fine });
    deltaPay = -fine;
  }
  if (deltaRep) addRepute(s, q.tn, deltaRep, 0);
  const res = { grade, rate: q.rate, done: q.done, target: q.tgt, good: q.g, deltaPay, deltaRep };
  s.events.push({ t: 'quota_done', idx: workerIdx, boss: q.b, grade, rate: q.rate, deltaPay, tick: s.tick });
  return res;
}

// Réplique du patron énonçant l'objectif du jour ou réagissant au rendement.
export function quotaLine(s, bossIdx, workerIdx) {
  const q = quotaOf(s, workerIdx) || assignQuota(s, workerIdx, bossIdx);
  const lbl = GOOD_LABEL[q.g] || q.g, pct = Math.round(q.rate * 100);
  if (!q.st) {
    const urg = q.urg >= 1.4 ? 'On manque cruellement de ' : q.urg >= 1.2 ? 'Les réserves baissent en ' : 'Pour la journée, il nous faut du ';
    return urg + lbl + ' (' + tradeFr(q.tr) + ') : objectif ' + q.tgt + ' unités (' + q.done + '/' + q.tgt + ', ' + pct + '%).';
  }
  if (q.rate >= QUOTA.bonusRate) return 'Rendement exemplaire (' + q.done + '/' + q.tgt + ' en ' + lbl + ', ' + pct + '%) : voici une prime bien méritée.';
  if (q.rate >= QUOTA.passRate) return 'Objectif tenu (' + q.done + '/' + q.tgt + ' en ' + lbl + '). Bon ouvrage.';
  if (q.rate >= QUOTA.warnRate) return 'Rendement juste (' + q.done + '/' + q.tgt + ' en ' + lbl + ', ' + pct + '%). Il faudra presser demain.';
  return 'Sous-rendement net (' + q.done + '/' + q.tgt + ' en ' + lbl + ', ' + pct + '%) : retenue sur la paie.';
}

// Chaîne courte pour le HUD / fiche de poste.
export function quotaHud(s, workerIdx) {
  const q = quotaOf(s, workerIdx);
  if (!q) return '';
  const lbl = GOOD_LABEL[q.g] || q.g;
  return lbl[0].toUpperCase() + lbl.slice(1) + ' ' + Math.floor(q.done) + '/' + q.tgt + ' (' + Math.round(q.rate * 100) + '%)';
}
