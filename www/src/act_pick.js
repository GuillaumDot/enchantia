// www/src/act_pick.js — Épure des touches (pur, 0 DOM) : parmi tous les gestes possibles, lesquels montrer sous le pouce droit.
// Combat : un gros bouton (Frapper, ou Finir le tour quand plus rien ne se joue), trois à côté à places fixes (la garde, la voix,
// le geste du moment), le reste dans le volet « Tout ». Une case visée : le gros bouton devient « Avancer ». Hors combat : le gros bouton fait ce qui est devant le héros, autour ne
// reste que ce qui sert maintenant ; rien de grisé à l'écran. La voix choisit seule son meilleur mot (intimider à chances égales).
export const PICK = Object.freeze({ side: 3, sure: 60, fair: 35 });
export const WAIT = Object.freeze({ key: 'wait', grp: 'end', label: 'Finir le tour', ap: 0, icon: 'icon_wait' });
const CTX = ['help', 'cling', 'door', 'lob', 'shove', 'use']; // le geste du moment, dans cet ordre : relever ou panser, s'accrocher à la wyrm, porte, lancer, pousser, objet
const VOICE = { bluff: 0, reason: 1, mock: 2, trick: 3 }; // à chances égales : intimider d'abord ; céder n'est jamais le mot par défaut

export const canDo = (a, ap) => !!a && !a.off && (a.ap | 0) <= ap;
// Chance en mots et en ton (couleur du bouton) : sûr, jouable, risqué.
export const oddsOf = (p) => (p == null ? '' : p >= PICK.sure ? 'sure' : p >= PICK.fair ? 'fair' : 'poor');

// Le meilleur mot contre la cible : opts = [{ key: reason|mock|bluff|trick|yield, pv: { ok, hit, reason } }] (ui_talk.talkOptions).
export function bestVoice(opts) {
  let best = null, bs = -1;
  for (const o of opts) {
    if (!(o.key in VOICE) || (!o.pv.ok && o.pv.reason !== 'ap')) continue;
    const sc = (o.pv.hit | 0) * 4 - VOICE[o.key];
    if (sc > bs) { bs = sc; best = o; }
  }
  return best || opts.find((o) => o.key === 'yield') || null;
}

// list = tous les gestes du tour [{ key, grp: go|strike|guard|voice|help|cling|door|lob|shove|use, label, ap, off, hit?, best? }], ap = PA restants.
// -> { main, side: [≤ 3], rest: [le reste, pour le volet], more: un geste du volet est jouable }
// mine faux (le tour d'un autre) : le gros bouton accélère le jeu, ou lui rend son allure ; rien d'autre, l'écran est à la scène.
export function pickCombat(list, ap, mine = true, fast = false) {
  if (!mine) return { main: pickCombat.fast[fast ? 1 : 0], side: [], rest: [], more: false };
  const strike = list.find((a) => a.grp === 'strike'), go = list.find((a) => a.grp === 'go'), main = canDo(go, ap) ? go : canDo(strike, ap) ? strike : WAIT, side = [];
  const guard = list.find((a) => a.grp === 'guard'), voice = list.find((a) => a.grp === 'voice' && a.best);
  if (guard) side.push(guard); // place fixe, même grisée : on voit que la garde est levée
  if (voice && (canDo(voice, ap) || voice.near)) side.push(voice);
  for (const g of CTX) {
    if (side.length >= PICK.side) break;
    const a = list.find((x) => x.grp === g && canDo(x, ap)); if (a) side.push(a);
  }
  const rest = list.filter((a) => a !== main && !side.includes(a));
  return { main, side, rest, more: rest.some((a) => canDo(a, ap)) };
}

pickCombat.fast = [Object.freeze({ key: 'fast', grp: 'end', label: 'Accélérer', ap: 0, icon: 'icon_wait' }), Object.freeze({ key: 'fast', grp: 'end', label: 'Ralentir', ap: 0, icon: 'icon_wait', lit: true })];

// Mot d'action : « Prendre la lanterne » et « Prendre » disent la même chose.
const verb = (l) => String(l || '').toLowerCase().replace(/[^a-zàâçéèêëîïôûùüÿœ' ].*$/, '').trim().split(' ')[0];
export const sameVerb = (a, b) => !!a && !!b && verb(a) === verb(b);

// Hors combat : o = { ctx: étiquette du bouton du contexte | '', ctxAttack, foe, grip: étiquette | '', gripEnd, use, wield }.
// -> { main: 'ctx' | 'attack' | '', side: ['attack' | 'grip' | 'use' | 'wield'] }
export function pickExplore(o) {
  const main = o.ctx ? 'ctx' : o.foe ? 'attack' : '', side = [];
  if (o.foe && main !== 'attack' && !o.ctxAttack) side.push('attack');
  if (o.grip && (o.gripEnd || !sameVerb(o.grip, o.ctx))) side.push('grip');
  if (o.wield) side.push('wield');
  if (o.use) side.push('use');
  return { main, side: side.slice(0, PICK.side) };
}
