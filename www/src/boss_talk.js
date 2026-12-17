// www/src/boss_talk.js — Demander une place, tenir son contrat, faire route ensemble : les répliques du dialogue (pur, 0 DOM/Three/aléa).
// Branché sur interact_npc (npcChoices / npcChoose) comme les autres fournisseurs : { only, list } puis un choix 'jb:…' ou 'rd:…'.
// « Y a-t-il de la place pour travailler ? » à tout habitant qui tient un métier (boss.roomAt : place, ouvrage, bourg qui paie) ; le
// patron dit ses conditions (ses heures, le gage selon ton rang au geste du métier, sa patience) ; on accepte ou non. Employé : la
// tâche du jour, les heures, l'argent dû, partir. Celui qui fait route (travel_with.js) : où il va, faire route avec lui, le laisser.
import { getNpc } from './state.js';
import { POST, heroJob, bossTrade, askRoom, hireAt, shiftOf, hhmm, wageOf, tolOf, tradeFr } from './boss.js';
import { YES, NO, IDLE, busyLine, terms, QUIT } from './boss_lines.js';
import { bossName, giveMission, payOwed, endJob, atWork, useJob } from './boss_day.js';
import { rankOf } from './knack.js';
import { roadChoices, roadChoose } from './travel_with.js';

const B = {};
const termsOf = (s, b, t) => { const sh = shiftOf(s, b); return terms(hhmm, { a: sh.a, l0: sh.l0, l1: sh.l1, z: sh.z, pay: wageOf(s, t, (s.ext[b] || {}).town, rankOf(s, s.playerIdx, POST[t][1])), tol: tolOf(s, b) }); };
const mine = (s, i) => { const h = heroJob(s); return h && h.b === i && getNpc(s, i, B).entityId === h.be ? h : null; };

// Choix du dialogue avec i : mode 'job' (les conditions sont dites : accepter ?), 'road' (il a dit où il va), sinon ceux de la racine.
export function bossChoices(s, i, mode) {
  const rd = roadChoices(s, i, mode); if (rd.only) return rd;
  if (mode === 'job') return { only: true, list: [{ k: 'jb:yes', label: 'Marché conclu : je commence.' }, { k: 'jb:no', label: 'Je vais réfléchir.' }] };
  if (mode !== 'root') return { only: false, list: [] };
  const h = mine(s, i), L = [];
  if (h) {
    if (h.ph === 1 && !(s.wt && s.wt.jw) && atWork(s, h)) L.push({ k: 'jb:work', label: 'Je me mets au travail.' }); // le patron à côté : « Parler » passe avant « Travailler » au bouton
    L.push({ k: 'jb:today', label: 'Qu\'y a-t-il à faire aujourd\'hui ?' }, { k: 'jb:terms', label: 'Rappelle-moi nos conditions.' });
    if (h.ow > 0) L.push({ k: 'jb:pay', label: `Tu me dois ${h.ow} cuivre${h.ow > 1 ? 's' : ''}.` });
    L.push({ k: 'jb:quit', label: 'Je m\'en vais : je ne travaille plus pour toi.' });
  } else if (bossTrade(s, i)) L.push({ k: 'jb:ask', label: 'Y a-t-il de la place pour travailler ?' });
  return { only: false, list: L.concat(rd.list) };
}

// Réponse au choix k, ou null si ce n'est pas un choix d'ici.
export function bossChoose(s, i, k) {
  if (k.startsWith('rd:')) return roadChoose(s, i, k);
  if (!k.startsWith('jb:')) return null;
  const hero = s.playerIdx, h = mine(s, i);
  if (k === 'jb:ask' || k === 'jb:yes') {
    const R = askRoom(s, hero, i);
    if (!R.ok) {
      const o = heroJob(s);
      return { text: R.why === 'busy' && o ? busyLine(bossName(s, o.b)) : R.why === 'idle' ? IDLE[R.t] || NO.none : NO[R.why] || NO.none, mode: 'root' };
    }
    if (k === 'jb:ask') return { text: `${YES[R.t]} ${termsOf(s, i, R.t)}`, mode: 'job' };
    hireAt(s, hero, i, R.t); const n = heroJob(s), sh = shiftOf(s, i);
    s.events.push({ t: 'job_take', idx: hero, by: i, k: R.t, tick: s.tick });
    return { text: n.ph === 2 ? `Bien. Sois là demain à ${hhmm(sh.a)}, pas plus tard.` : n.ph === 1 ? `Bien. Au travail, ${tradeFr(R.t).toLowerCase()} : l'ouvrage est là.` : `Bien. On commence à ${hhmm(sh.a)}. Sois à l'heure.`, mode: 'root' };
  }
  if (k === 'jb:work') { const r = useJob(s); return { text: r.ok ? 'Bien. Au travail.' : r.text, close: r.ok, mode: 'root' }; }
  if (k === 'jb:no') return { text: 'Comme tu veux. La place ne t\'attendra pas.', mode: 'root' };
  if (!h) return { text: 'Tu ne travailles pas pour moi.', mode: 'root' };
  if (k === 'jb:terms') return { text: termsOf(s, i, bossTrade(s, i) || 'smith') + (h.st ? ` Tu en es à ${h.st} avertissement${h.st > 1 ? 's' : ''}.` : '') };
  if (k === 'jb:pay') { const p = payOwed(s, h); return { text: p ? (h.ow > 0 ? `C'est tout ce que j'ai : ${p}. Le reste plus tard.` : 'Nous voilà quittes.') : 'La caisse est vide. Je te paierai dès que je pourrai.' }; }
  if (k === 'jb:quit') { endJob(s, h, 'quit'); return { text: QUIT.yes, mode: 'root' }; }
  if (k === 'jb:today') {
    const q = (s.quests || []).find((x) => x.jb && x.giver === h.be && !x.done);
    if (q) return { text: q.say };
    if (h.ph === 1 && atWork(s, h)) { const g = giveMission(s, h); if (g) return { text: g.say }; }
    if (h.ph === 2) return { text: `La journée est finie. Demain, ${hhmm(shiftOf(s, i).a)}.` };
    return { text: h.ph === 0 ? `On commence à ${hhmm(shiftOf(s, i).a)}.` : 'Prends ta place et fais ton ouvrage. Je te dirai s\'il y a autre chose.' };
  }
  return null;
}
