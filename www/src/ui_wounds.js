// www/src/ui_wounds.js — Fiche : « Marques », ce que les autres voient sur le héros (wound_seen.seenText) et ce qu'il peut y faire
// lui-même : panser la pire plaie (un bandage du Sac), la recoudre (aiguille et fil, sewing.js), recoudre ses accrocs (lin ou laine, du cuir sur une armure de cuir), et le
// rappel que le sang ne part qu'à l'eau (« Laver ses habits » au bord d'une rivière). Personne ne le fait à sa place, hors recrue et prêtre.
import { marksOf, mendNeed, mendMarks, ZONE_FR } from './wounds.js';
import { seenText } from './wound_seen.js';
import { useItem, itemInfo } from './inventory.js';
import { stitchNeed, stitchWound } from './sewing.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const name = (k) => ((itemInfo(k) || {}).label || k).toLowerCase();

// col : colonne de la fiche ; redo() : redessine la fiche après un geste. Retourne la section.
export function renderWounds(col, app, idx, redo) {
  const s = app.state, e = s.ext[idx] || {}, inv = e.inv || {}, m = marksOf(e, {}), box = h('section', 'sh-box sh-marks', col); h('h4', '', box, 'Marques');
  const seen = seenText(s, idx, 4);
  h('p', seen ? '' : 'muted', box, seen ? 'Ce que les autres voient : ' + seen[0].toLowerCase() + seen.slice(1) + '.' : 'Rien qui se remarque.');
  if (idx !== s.playerIdx) return box;
  const open = m.cut.findIndex((v, z) => v >= 2 && !m.band[z]), torn = m.tear.map((v, z) => (v ? z : -1)).filter((z) => z >= 0);
  const tell = (o) => { if (s.net) s.net.tell(o); }, act = (label, sub, off, fn) => { const b = h('button', 'sh-perk buy' + (off ? ' off' : ''), box); h('b', '', b, label); h('small', '', b, sub); b.disabled = !!off; b.onclick = () => { const t = fn(); if (t && app.hud && app.hud.toast) { app.hud.toast.textContent = t; app.hud.toast.classList.add('on'); setTimeout(() => app.hud.toast.classList.remove('on'), 2600); } if (redo) redo(); }; };
  if (open >= 0) act('Panser', `Plaie ${ZONE_FR[open]} — bandages : ${inv.bandage | 0}`, !(inv.bandage > 0), () => (tell({ k: 'use', key: 'bandage' }), useItem(s, idx, 'bandage'), 'Plaie pansée.'));
  const st = stitchNeed(s, idx); // une aiguille et un brin de fil : la plaie se referme d'un cran et ne saigne plus
  if (st >= 0) act('Recoudre la plaie', `${ZONE_FR[st]} — aiguilles : ${inv.needle | 0}, fil : ${inv.thread | 0}`, !(inv.needle > 0 && inv.thread > 0), () => (tell({ k: 'stitch' }), stitchWound(s, idx).text));
  if (torn.length) {
    const need = torn.map((z) => mendNeed(e, z, m.tear[z])), what = [...new Set(need.map(([k]) => k.map(name).join(' ou ')))].join(', ');
    const can = need.some(([k, q]) => k.some((x) => (inv[x] | 0) >= q));
    act('Recoudre', `${torn.length} accroc${torn.length > 1 ? 's' : ''} — ${what}`, !can, () => { tell({ k: 'mend' }); const r = mendMarks(s, idx, inv); return r.n ? `${r.n} accroc${r.n > 1 ? 's' : ''} recousu${r.n > 1 ? 's' : ''}.` : 'Il manque ' + name(r.miss) + '.'; });
  }
  if (m.blood.some((v) => v)) h('p', 'muted sh-tip', box, 'Le sang ne part qu\'à l\'eau : « Laver ses habits » au bord d\'une rivière.');
  return box;
}
