// www/src/interact_write.js — Ce qu'on dit aux gens de plume, et à ceux qui savent lire (pur, 0 DOM/Three/aléa). On achète la copie
// d'un écrit (son papier et son fusain s'en vont avec), on le lit sur place, on se le fait lire si l'on ne sait pas, on apprend ses
// lettres chez un lettré, on achète du papier à l'écrivain public, on demande à l'éclaireur d'où il revient. Branché dans
// interact_npc.js par deux appels : writeChoices (sujets, ou liste à part en mode 'w_docs') et writeChoose (null si ce n'est pas le sien).
import { getNpc, setNpc } from './state.js';
import { literacy, lessonLetters, garble, LIT } from './letters.js';
import { docOf, docsIn, authorName } from './wr_store.js';
import { compose } from './wr_text.js';
import { place } from './wr_tale.js';
import { docsOf, penOf, obtainDoc } from './scribes.js';
import { explorerState } from './explorers.js';
import { readDoc } from './writings.js';
import { mapChoices, mapChoose } from './map_talk.js';

const N = {}, P = {}, TEACH = { clerk: 1, scribe: 1, copyist: 1, chronicler: 1 }, PAPER = 3;
const cut = (t, n = 24) => (t.length > n ? t.slice(0, n - 1) + '…' : t);

// Sujets ajoutés à la conversation. { only, list } : only = la liste remplace tout (mode propre à ce module).
export function writeChoices(s, i, mode = 'root') {
  const mp = mapChoices(s, i, mode); if (mp.only) return mp; // cartes, découvertes, commandes du cartographe (map_talk.js)
  const me = getNpc(s, s.playerIdx, P), docs = mode === 'root' || mode === 'w_docs' ? docsOf(s, i) : [], out = [];
  if (mode === 'w_docs') {
    for (const d of docs) {
      out.push({ k: 'w_read:' + d.k, label: `Lire « ${cut(d.title)} »` });
      out.push({ k: 'w_buy:' + d.k, label: `Acheter une copie — ${d.price} c`, off: me.copper < d.price });
    }
    out.push({ k: 'back', label: 'Merci.' });
    return { only: true, list: out };
  }
  if (mode !== 'root') return { only: false, list: out }; out.push(...mp.list);
  const n = getNpc(s, i, N); if ((n.ageLife & 7) < 3) return { only: false, list: out };
  const p = penOf(s, i), L = literacy(s, i), mine = literacy(s, s.playerIdx);
  if (p && p.k === 'explorer') { const st = explorerState(s, i); out.push({ k: 'w_trip', label: st && st.st ? 'Où vas-tu comme ça ?' : 'D\'où reviens-tu ?' }); }
  if (docs.length) out.push({ k: 'w_docs', label: p && p.k === 'explorer' ? 'Ta carte, ton journal ?' : 'Tes écrits ?' });
  if (L >= 3 && mine < L && (p && TEACH[p.k] || L >= 4)) out.push({ k: 'w_lesson', label: `Apprends-moi les lettres (${LIT.price} c)`, off: me.copper < LIT.price || (s.ext[s.playerIdx] || {}).lsd === s.day });
  if (p && (p.k === 'scribe' || p.k === 'clerk')) out.push({ k: 'w_paper', label: `Vends-moi papier et fusain (${PAPER} c)`, off: me.copper < PAPER });
  if (L >= 2 && mine < 2 && docsIn(s, s.playerIdx).length) out.push({ k: 'w_readme', label: 'Tu peux me lire ceci ?' });
  return { only: false, list: out };
}

// Exécute un sujet d'écrits ; null si k n'en est pas un.
export function writeChoose(s, i, k) {
  if (k.startsWith('mp:')) return mapChoose(s, i, k);
  if (!k.startsWith('w_')) return null;
  const n = getNpc(s, i, N), me = getNpc(s, s.playerIdx, P), e = s.ext[i], hero = s.ext[s.playerIdx];
  if (k === 'w_docs') { const p = penOf(s, i); return { text: p && p.k === 'explorer' ? 'Tout ce que j\'ai vu est là. Une copie se paie : le papier ne pousse pas sur les routes.' : 'Voilà ce que j\'ai écrit. Lis, si tu sais.', mode: 'w_docs' }; }
  if (k.startsWith('w_read:')) {
    const d = docsOf(s, i).find((x) => x.k === k.slice(7)); if (!d) return { text: 'Je n\'ai plus rien de tel.', mode: 'root' };
    const r = { i: (n.entityId ^ s.day) | 0, k: d.k, a: i, n: authorName(s, i), d: s.day, t: d.t, f: d.f, q: d.q, v: d.v, g: d.g }, t = compose(s, r), lit = literacy(s, s.playerIdx);
    const lines = [t.title, ...t.lines.slice(0, 5)].map((l, j) => garble(l, lit, j)).join('\n');
    return { text: lit ? lines : 'Des lignes serrées, des signes que vous ne savez pas lire. ' + (literacy(s, i) >= 2 ? '« Tu veux que je te le lise ? Achète-le d\'abord. »' : ''), mode: 'w_docs' };
  }
  if (k.startsWith('w_buy:')) {
    const d = docsOf(s, i).find((x) => x.k === k.slice(6)); if (!d) return { text: 'Je n\'ai plus rien de tel.', mode: 'root' };
    if (me.copper < d.price) return { text: 'Le papier se paie. Reviens avec de quoi.', mode: 'w_docs' };
    const o = obtainDoc(s, i, d.k, s.playerIdx, 'buy');
    if (!o.ok) return { text: o.why === 'materials' ? `Je n'ai plus de ${{ paper: 'papier', charcoal: 'fusain', leather: 'cuir pour la reliure' }[o.need] || 'quoi écrire'}. Repasse demain.` : 'Pas maintenant.', mode: 'w_docs' };
    setNpc(s, s.playerIdx, { copper: me.copper - d.price }); setNpc(s, i, { copper: getNpc(s, i, N).copper + d.price }); s.events.push({ t: 'coin', idx: i, tick: s.tick });
    return { text: `Voilà ta copie, de ma main. ${d.price} cuivres. Prends-en soin : le papier craint l'eau et le feu.`, mode: 'w_docs' };
  }
  if (k === 'w_lesson') return { text: lessonLetters(s, i).text };
  if (k === 'w_paper') {
    if ((e.inv.paper | 0) < 2 || (e.inv.charcoal | 0) < 1) return { text: 'J\'ai tout usé à écrire pour les autres. Repasse demain.' };
    if (me.copper < PAPER) return { text: `${PAPER} cuivres. Le roseau se coupe, le fusain se brûle, rien n'est gratuit.` };
    e.inv.paper -= 2; e.inv.charcoal -= 1; hero.inv.paper = (hero.inv.paper | 0) + 2; hero.inv.charcoal = (hero.inv.charcoal | 0) + 1;
    setNpc(s, s.playerIdx, { copper: me.copper - PAPER }); setNpc(s, i, { copper: n.copper + PAPER });
    return { text: 'Deux feuilles de roseau battu et un bâton de fusain. N\'appuie pas trop, le papier se perce.' };
  }
  if (k === 'w_readme') {
    const key = docsIn(s, s.playerIdx).slice(-1)[0], r = key && docOf(s, key); if (!r) return { text: 'Lire quoi ?' };
    const t = compose(s, r); readDoc(s, s.playerIdx, key, 1); // ce qu'on vous lit, vous le savez (carte reportée, recette retenue si l'on sait lire)
    return { text: `« ${t.title}. » ` + t.lines.slice(0, 4).join(' ') + (t.sign ? ` Signé : ${t.sign}.` : '') };
  }
  if (k === 'w_trip') {
    const st = explorerState(s, i); if (!st) return { text: 'Je vais où mes pieds me portent.' };
    if (st.st) return { text: `Je pars voir ${st.say || place(st.to)}. Ce qu'on n'a jamais vu, on ne le met pas sur une carte.` };
    const d = docsOf(s, i).find((x) => x.k === 'jrn'), r = d && { i: n.entityId | 0, k: 'jrn', a: i, n: '', d: s.day, t: d.t, f: [1, st.home, ...st.last] };
    const last = r ? compose(s, r).lines.slice(-1)[0] : '';
    return { text: st.trips ? `${last.replace(/^J\d+ — /, '')} Je repars dans ${Math.max(0, st.nx - s.day) || 'quelques'} jours. Une copie de ma carte, si tu veux.` : 'Je n\'ai encore couru que mon coin de pays. Bientôt, je pars.' };
  }
  return null; // une autre clé en « w_ » : le garde (interact_ward.js)
}
