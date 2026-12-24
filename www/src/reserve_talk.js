// www/src/reserve_talk.js — La réserve des habitants dans le dialogue (pur, 0 DOM/Three/aléa). « Qui es-tu ? », « Qu'est-ce qui
// t'occupe ? », « Parle-moi du pays », « Que fais-tu ? », « Quelles nouvelles ? », « De quoi vis-tu ? », « Comment se tient le guet ? »
// passent par le verdict de reserve.js : il dit, élude (« Qui le demande ? »), ment (un nom d'emprunt, une fausse journée) ou refuse.
// Le héros peut alors donner son propre nom, insister, payer, menacer, ou dire « Tu mens » s'il a senti le mensonge (flair : son rang de
// marchandage, son caractère, ce qu'il sait de l'autre) ; il apprend à mieux parler à chaque langue déliée (knack 'haggle'). Le nom
// tu ou travesti se demande ailleurs : un voisin qui le connaît le dira, sauf s'il le protège, le craint ou ne colporte pas.
// Crochets posés par installReserve (sim_core.installSim) : strangerReply.veil (entre habitants), noteTalk.keep (le nom reste tu).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { npcRole } from './npc_look.js';
import { traitsOf } from './hero_traits.js';
import { addOpinion, opinionOf } from './npc_bonds.js';
import { personOf } from './npc_names.js';
import { knowOf, learn, noteTalk, KNOW } from './kin_know.js';
import { knows, strangerReply } from './npc_talk.js';
import { followParts, followOn, askBack } from './talk_thread.js'; // l'essentiel d'abord, puis les questions qui suivent
import { rankOf, knackUse, KN } from './knack.js';
import { asnOf } from './assassins.js';
import { realmChoose } from './interact_realm.js';
import { jobDoes, jobNoun, lifeSay } from './talk_sense.js';
import { carriedNews } from './npc_cross.js';
import { newsFacts } from './npc_news.js';
import { TOPIC, BIT, RSV, rsvOf, secretsOf, openOf, tellOf, smells } from './reserve.js';
import { aliasOf, veilLine, aliasLine, fearName, closeLine, tellTale, loose } from './reserve_say.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, M2 = {};
const GATE = { doing: 'goal', news: 'news', r_life: 'gain', w_ask: 'post' }; // les questions dont la réponse vient d'ailleurs : passer ou couper
const MAIN = { who: 'name', why: 'goal', past: 'past', doing: 'goal', news: 'news', r_life: 'gain', w_ask: 'post', home: 'home', before: 'before', mentor: 'trade', art: 'trade', kin: 'kin', loss: 'past', there: 'past', live: 'gain' }; // ce que vise la question (suites « fo:… » : talk_thread.js)
const mainOf = (k) => MAIN[k] || (/^fo:/.test(k || '') && MAIN[k.slice(3)]) || '';
const TRY = { rs_give: 1, rs_coin: 2, rs_scare: 4, rs_press: 8, rs_lie: 16 };
const OUT = new Set(['bandit', 'raider_bow', 'cultist', 'warlord']);
const NOUN = { smith: ['le forgeron', 'la forgeronne'], farmer: ['le paysan', 'la paysanne'], merchant: ['le marchand', 'la marchande'], guard: ['le garde', 'la garde'],
  hunter: ['le chasseur', 'la chasseresse'], scout: ['l\'éclaireur', 'l\'éclaireuse'], priest: ['le prêtre', 'la prêtresse'], scholar: ['l\'érudit', 'l\'érudite'],
  beggar: ['le mendiant', 'la mendiante'], child: ['le gamin', 'la gamine'], bandit: ['le brigand', 'la brigande'], carter: ['le roulier', 'la roulière'], wanderer: ['le vagabond', 'la vagabonde'] };
const DOES = { smith: 'bat le fer', farmer: 'travaille la terre', merchant: 'tient boutique', guard: 'est du guet', hunter: 'chasse', scout: 'piste et guide', priest: 'sert le temple',
  scholar: 'passe ses jours dans les livres', beggar: 'tend la main', child: 'est d\'une famille d\'ici', bandit: 'vit de la route', carter: 'mène une charrette', wanderer: 'va de bourg en bourg' };
const g = (f, m, w) => (f ? w : m);
const roleOf = (s, i) => npcRole(getNpc(s, i, N), s.ext[i]);
const alive = (s, i, eid) => i >= 0 && i < s.npcCount && getNpc(s, i, M2).bitFlags & FL.ALIVE && M2.entityId === eid;
const tm = (s, i) => traitsOf(s, i).temper.k;

// Compose une réponse en parties [[sujet, texte]] selon ce que i accorde à by. what : la question ('who', 'why', 'past', 'stranger').
export function veil(s, i, parts, what, by = s.playerIdx) {
  const hero = by === s.playerIdx, R = hero ? rsvOf(s, i) : null, role = roleOf(s, i), out = [];
  let hid = null, said = 0;
  for (const [t, text] of parts) {
    if (!text) continue;
    if (!t) { out.push(text); said++; continue; }
    const V = tellOf(s, i, t, by);
    if (V.v === 'tell') { out.push(t === 'name' && V.k === 'fear' ? fearName(s, i) : text); said++; continue; }
    if (R && (V.v === 'lie' || t === mainOf(what) || t === 'name')) { if (V.v === 'lie') R.lie |= BIT[t]; else R.no |= BIT[t]; R.ask = what; } // un détail tu ne s'arrache pas : il viendra avec la confiance
    if (V.v === 'lie') {
      const a = t === 'name' ? aliasOf(s, i, secretsOf(s, i).alias || 1) : null, l = a ? aliasLine(s, i, a) : veilLine(s, i, t, V, role);
      if (l) { out.push(l); if (R && a) s.ext[i].ka = a.k; if (R && smells(s, i)) { R.seen |= BIT[t]; out.push(tellTale(s, i)); } continue; }
    }
    if (t === mainOf(what) || t === 'name' || what === 'stranger') { const l = veilLine(s, i, t, V, role); if (l) out.push(l); else hid = hid || V; }
    else hid = hid || V;
  }
  if (hid && said && what === 'who') out.push(closeLine(s, i, hid.k, hid.v));
  if (R && ((R.no | R.lie) & BIT.name)) s._rsm = { i, eid: getNpc(s, i, N).entityId, day: s.day }; // un nom qu'on cherchera ailleurs
  return out.join(' ');
}

// Choix offerts quand il a tu, éludé ou travesti quelque chose aujourd'hui ; et, chez un autre, demander qui était celui qui se cachait.
export function rsvChoices(s, i, mode = 'root') {
  const me = s.playerIdx; if (mode !== 'root' || me < 0) return [];
  const R = rsvOf(s, i), out = [], p = getNpc(s, me, P);
  if (R.no) {
    if (R.no & BIT.name && !(R.tried & TRY.rs_give)) out.push({ k: 'rs_give', label: `Moi, c'est ${personOf(s, me).first}. Et toi ?` });
    else if (!(R.tried & TRY.rs_press)) out.push({ k: 'rs_press', label: 'Allez, dis-moi.' });
    if (!(R.tried & TRY.rs_coin)) { const c = priceOf(s, i); out.push({ k: 'rs_coin', label: `Une pièce pour ta langue ? (${c} c)`, off: p.copper < c }); }
    if (!(R.tried & TRY.rs_scare)) out.push({ k: 'rs_scare', label: 'Parle, ou tu le regretteras.' });
  }
  if (R.seen && !(R.tried & TRY.rs_lie)) out.push({ k: 'rs_lie', label: 'Tu mens.' });
  const Q = s._rsm; if (Q && Q.i !== i && s.day - Q.day <= 1 && alive(s, Q.i, Q.eid) && !knowOf(s, Q.i)) out.push({ k: 'rs_ask', label: `Tu connais ${descOf(s, Q.i)} ?` });
  return out;
}
// Le prix d'une langue déliée : selon le plus lourd de ce qu'il a tu.
export function priceOf(s, i) {
  const R = rsvOf(s, i), S = secretsOf(s, i); let w = 0;
  for (const t in BIT) if ((R.no | R.lie) & BIT[t]) w = Math.max(w, (S.w[t] | 0) + TOPIC[t]);
  return 3 + 3 * w;
}
function descOf(s, j) {
  const e = s.ext[j] || {}, f = personOf(s, j).sex, a = e.ka ? aliasOf(s, j, e.ka) : null, nn = jobNoun(s, j) || (NOUN[roleOf(s, j)] || NOUN.wanderer)[f ? 1 : 0];
  return a ? (a.k === 1 ? `${g(f, 'celui', 'celle')} qu'on appelle ${a.name}` : `${a.name}, ${nn}`) : `${nn} qui ne dit pas son nom`;
}

// Le choix k : questions qu'il pourrait taire, puis les manières de lui délier la langue. null si ce n'est pas pour la réserve.
export function rsvChoose(s, i, k) {
  if (s.playerIdx < 0 || i === s.playerIdx) return null;
  if (/^(who|why|past|fo:\w+)$/.test(k)) {
    const L = followParts(s, i, k); if (!L.length) return null;
    const ok = L.every(([t]) => !t || tellOf(s, i, t).v === 'tell'), text = ok ? L.map((x) => x[1]).join(' ') : veil(s, i, L, k) || followParts.no(k);
    followOn(s, i, k, ok || (k === 'who' && !((rsvOf(s, i).no) & BIT.name))); return { text: text + (ok ? askBack(s, i, k) : '') }; // s'il répond, la causerie continue
  }
  const t = GATE[k];
  if (t) {
    const V = tellOf(s, i, t);
    if (V.v === 'tell' && k === 'r_life') { const r = realmChoose(s, i, k); if (r) { r.text = lifeSay(s, i, r.text); followOn(s, i, k); } return r; } // « Je suis paysanne. »
    if (V.v === 'tell' || (k === 'news' && V.v === 'dodge')) return null;
    const R = rsvOf(s, i); R.ask = k; if (V.v === 'lie') R.lie |= BIT[t]; else R.no |= BIT[t];
    let text = veilLine(s, i, t, V, roleOf(s, i)) || 'Je préfère ne pas en parler.';
    if (V.v === 'lie' && smells(s, i)) { R.seen |= BIT[t]; text += ' ' + tellTale(s, i); }
    return { text };
  }
  if (k === 'rs_ask') return { text: askAbout(s, i) };
  if (!TRY[k]) return null;
  const R = rsvOf(s, i), n = getNpc(s, i, N), p = getNpc(s, s.playerIdx, P), T = tm(s, i), e = s.ext[i] || (s.ext[i] = {});
  R.tried |= TRY[k];
  if (k === 'rs_give') { e.hn = 1; return pry(s, i, R, 'give', RSV.give + (opinionOf(s, i) >= 0 ? 0 : -1), 1); } // il sait désormais ton nom (witness.nameKnownBy)
  if (k === 'rs_press') return pry(s, i, R, 'press', RSV.press + (rankOf(s, s.playerIdx, 'haggle') >> 1), 0, () => addOpinion(s, i, -1));
  if (k === 'rs_coin') {
    const c = priceOf(s, i), buy = (/^(greedy|sly|thrifty)$/.test(T) || roleOf(s, i) === 'beggar' || n.copper < 10 || n.moral < 70) && !/^(proud|pious|loyal|stoic)$/.test(T);
    if (!buy) { addOpinion(s, i, T === 'proud' ? -4 : -2); return { text: loose('coinNo', s, i) }; }
    if (p.copper < c) return { text: 'Reviens quand tu auras de quoi.' };
    return pry(s, i, R, 'coin', RSV.coin, 0, null, () => { setNpc(s, s.playerIdx, { copper: p.copper - c }); setNpc(s, i, { copper: n.copper + c }); addOpinion(s, i, 2); }, 'coinRich');
  }
  if (k === 'rs_scare') {
    if (roleOf(s, i) === 'guard') { addOpinion(s, i, -10); return { text: loose('scareLaw', s, i) }; }
    if (/^(bold|hot|proud)$/.test(T) || p.level + 1 < n.level) { addOpinion(s, i, -8); return { text: LOOSE_NO(s, i, T) }; }
    addOpinion(s, i, -15); setNpc(s, i, { moral: Math.max(0, n.moral - 20) });
    return pry(s, i, R, 'scare', RSV.scare, 0, null, null, 'scareNo');
  }
  return bared(s, i, R, e); // rs_lie
}
const LOOSE_NO = (s, i, T) => (T === 'hot' ? 'Essaie donc, pour voir !' : 'Tes menaces ne me font pas peur.');

// Délier la langue : un bonus de confiance pour la journée, puis la même question reposée. Réussi si ce qu'elle visait se dit enfin.
function pry(s, i, R, how, bonus, keep = 0, onFail = null, onWin = null, no = how + 'No') {
  const H = R.no | R.lie, m = BIT[mainOf(R.ask)], t = H & m ? mainOf(R.ask) : Object.keys(BIT).find((x) => H & BIT[x]) || 'name'; R.d += bonus; // ce qu'il a tu de plus important
  if (tellOf(s, i, t).v !== 'tell') { R.d -= bonus - keep; if (onFail) onFail(); return { text: loose(no, s, i) }; }
  if (onWin) onWin();
  const me = s.playerIdx; knackUse(s, me, 'haggle', KN.pts.trade); s.events.push({ t: 'pried', by: i, how, tick: s.tick }); // il apprend à délier les langues
  const named = t === 'name' && learn(s, i, KNOW.name);
  R.no &= ~BIT[t]; R.lie &= ~BIT[t];
  const r = rsvChoose.run ? rsvChoose.run(s, i, R.ask) : null, text = (r && r.text) || '';
  return { text: loose(how, s, i) + (named && !/m'appelle/.test(text) ? `On m'appelle ${personOf(s, i).full}. ` : '') + text };
}

// « Tu mens. » : celui qui a peur ou qui t'aime avoue (l'agent des Écorcheurs, le tueur à gages, le vrai nom) ; les autres se fâchent.
function bared(s, i, R, e) {
  const O = openOf(s, i), S = secretsOf(s, i), me = s.playerIdx;
  if (!((O.fear >= 2 && O.soft) || opinionOf(s, i) >= 30)) { addOpinion(s, i, -6); e.wy = s.day; R.d -= 2; return { text: loose('baredNo', s, i) }; } // vexé, et sur ses gardes
  knackUse(s, me, 'haggle', KN.pts.trade); s.events.push({ t: 'pried', by: i, how: 'lie', tick: s.tick }); R.d += 4;
  if (R.seen & BIT.name && learn(s, i, KNOW.name)) return { text: loose('bared', s, i) + `Mon vrai nom, c'est ${personOf(s, i).full}.` };
  if (R.seen & BIT.goal && S.k.goal === 'agent') { const K = s.w && s.w.rk; if (K && !(K.kn || []).includes(i)) (K.kn || (K.kn = [])).push(i); return { text: loose('bared', s, i) + 'Les hommes des bois me paient pour compter les gardes. Je n\'avais plus rien, tu comprends ?' }; }
  if (R.seen & BIT.goal && S.k.goal === 'asn') {
    const c = asnOf(s).c.find((x) => x[0] === i); if (!c) return { text: loose('bared', s, i) + 'La nuit, j\'ai un autre métier. Oublie ce que tu sais.' };
    s.events.push({ t: 'asn_bared', by: i, target: c[1], tick: s.tick });
    return { text: loose('bared', s, i) + `On m'a payé pour ${personOf(s, c[1]).first}. Ne te mets pas en travers.` };
  }
  if (S.k.before === 'deserter' && R.seen & BIT.before) return { text: loose('bared', s, i) + 'J\'ai jeté ma lance pendant la guerre. Si le bailli l\'apprend, on me pend.' };
  R.no |= R.seen; R.seen = 0; const r = rsvChoose.run ? rsvChoose.run(s, i, R.ask || 'who') : null;
  return { text: loose('bared', s, i) + ((r && r.text) || '') };
}

// « Tu connais… ? » : b parle de celui qui a tu son nom, s'il le connaît et s'il veut bien.
function askAbout(s, b) {
  const Q = s._rsm; if (!Q || !alive(s, Q.i, Q.eid)) return 'De qui tu parles ?';
  const m = Q.i, em = s.ext[m] || {}, eb = s.ext[b] || {}, pm = personOf(s, m), f = pm.sex, rm = roleOf(s, m), rb = roleOf(s, b);
  if (!knows(s, b, m)) return `Jamais ${g(f, 'vu', 'vue')}. ${g(f, 'Il', 'Elle')} n'est pas d'ici.`;
  const kin = em.spouse === b || eb.spouse === m || em.kin === b || eb.kin === m || (em.parents || []).includes(b) || (eb.parents || []).includes(m);
  if (kin || (OUT.has(rm) && OUT.has(rb))) return `Laisse-${g(f, 'le', 'la')} tranquille.`;
  const V = tellOf(s, b, 'others'); if (V.v === 'deny' || V.v === 'lie') return veilLine(s, b, 'others', V, rb) || 'Je ne sais rien.';
  if ((OUT.has(rm) || em.asn) && rb !== 'guard' && openOf(s, b).soft && V.m < 2) return 'Je ne veux pas d\'ennuis avec ces gens-là.';
  learn(s, m, KNOW.name); s._rsm = null;
  const a = em.ka ? aliasOf(s, m, em.ka) : null, st = secretsOf(s, m);
  const rumor = (/^(jovial|curious|greedy)$/.test(tm(s, b)) && (st.k.before === 'deserter' || st.k.before === 'poacher')) ? (st.k.before === 'deserter' ? ` On dit qu'${g(f, 'il', 'elle')} a déserté pendant la guerre.` : ` On dit que les bois du seigneur n'ont pas de secret pour ${g(f, 'lui', 'elle')}.`) : '';
  return (a ? (a.k === 2 ? `${a.name} ? Ce n'est pas son nom. ` : `${a.name} ? `) : '') + `C'est ${pm.full}. ${g(f, 'Il', 'Elle')} ${jobDoes(s, m) || DOES[rm] || DOES.wanderer}.${rumor}`;
}

// Entre habitants : d'où l'on vient et ce qui amène, selon ce qu'on accorde à celui qui aborde.
function strangerVeil(s, j, parts, by) {
  const out = [];
  for (const [t, text] of parts) {
    if (!text) continue; const V = tellOf(s, j, t, by);
    if (V.v === 'tell') out.push(text); else if (V.v === 'lie') { const l = veilLine(s, j, t, V); if (l) out.push(l); }
    else if (t === 'home') out.push(V.v === 'deny' ? 'Ça ne te regarde pas.' : veilLine(s, j, t, V) || 'D\'ici et d\'ailleurs.');
  }
  return out.join(' ');
}

export function installReserve() {
  strangerReply.veil = strangerVeil;
  noteTalk.keep = (s, i) => tellOf(s, i, 'name').v !== 'tell';
  newsFacts.more = carriedNews; // ce qu'il a appris en croisant quelqu'un sur la route (npc_cross.js)
}
rsvChoose.run = null; // la question reposée passe par npcChoose (interact_npc.js le pose : pas d'import croisé)
