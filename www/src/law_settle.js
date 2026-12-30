// www/src/law_settle.js — Payé une fois, réglé pour tous (pur, 0 DOM/Three/aléa). Une amende payée, une peine purgée, une corvée faite : l'affaire est
// close dans tout le bourg. Les méfaits du même ordre encore en chemin (témoins qui courent, preuves, actes sans visage, secrets) ne rouvrent rien ;
// plus grave que ce qui est payé, l'acte reste dû. Tous les gardes du bourg rangent leur rancune, pas seulement celui qui a pris les pièces ;
// le bannissement tombe avec l'amende, la lame retourne au fourreau. Appelé par justice.js (clear) ; calm sert aussi à la reddition (blood_toll.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { soc, DEEDS } from './repute.js';
import { setWield } from './wield.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, KEYS = Object.keys(DEEDS);
export const SETTLE = Object.freeze({ see: 14, say: 8, exile: 10, max: 150 }); // gardes d'ailleurs qui ont vu payer ; portée de la parole ; rachat d'un jour de bannissement, au plus
const weight = (k) => (DEEDS[k] ? DEEDS[k][2] : 0), cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

// settle.calm : plus un garde du bourg tn n'en veut au héros (all : ses habitants non plus). Rend ceux qui lâchent prise.
function calm(s, tn, all = false) {
  const out = [], h = s.playerIdx; if (h < 0) return out; const p = getNpc(s, h, P);
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i], r = s.react && s.react[i], hot = r && r.act === 'engage' && r.tg === h; if (i === h || !e || (!e.feud && !e.hunt && !hot)) continue;
    const n = getNpc(s, i, N); if (n.faction !== 1 || n.bitFlags & (FL.HOSTILE | FL.BEAST) || (!all && ((e.cls ?? n.primaryDisc) & 7) !== 0)) continue;
    if (e.town !== tn && cheb(n, p) > SETTLE.see) continue;
    delete e.feud; delete e.hunt; if (hot) delete s.react[i]; if (s.th) delete s.th[i]; out.push(i);
  }
  return out;
}

// Le lieu tn est quitte jusqu'à la gravité lvl. by : le garde qui a reçu le paiement (il le dit aux autres).
export function settle(s, tn, lvl = 1, by = -1) {
  const S = soc(s), paid = (t, k) => t === tn && weight(k) <= lvl;
  S.cr = S.cr.filter((c) => !paid(c.tn, c.k)); S.ev = S.ev.filter((e) => !paid(e[3], KEYS[e[2]]));
  if (S.sc) S.sc = S.sc.filter((c) => !paid(c.tn, c.k)); if (S.an) S.an = S.an.filter((a) => !paid(a[0], KEYS[a[1]]));
  if (s.playerIdx >= 0) setWield(s, s.playerIdx, 0); // payé, la lame au fourreau : sinon le garde d'à côté écrit aussitôt un désordre (unease.js)
  if (S.wy) delete S.wy[tn]; if (S.wv) delete S.wv[tn];
  const L = calm(s, tn, lvl <= 1), g = by >= 0 ? getNpc(s, by, P) : null, o = g ? L.find((i) => i !== by && cheb(getNpc(s, i, N), getNpc(s, by, P)) <= SETTLE.say) : undefined;
  if (o !== undefined) s.events.push({ t: 'job_say', idx: by, to: o, text: 'C\'est réglé. Laissez passer.', tick: s.tick });
  s.events.push({ t: 'settled', town: tn, lvl, n: L.length, tick: s.tick });
  return L.length;
}
settle.calm = calm;

// Banni et revenu avant l'heure : ce qu'il en coûte de rester (gravité, amende). Un jour : une broutille ; un exil : la geôle, ou le rachat.
export const exileDue = (left) => (left > 1 ? { lvl: 2, fine: Math.min(SETTLE.max, SETTLE.exile * left) } : { lvl: 1, fine: SETTLE.exile });
