// www/src/ui_greet.js — L'accueil avant le dialogue (disposition.js) : il dort (le réveiller ?), il est hostile, il refuse de parler, il
// ignore le héros (on peut insister), il sursaute, il a peur, il se méfie, il est content. Le geste de l'habitant (rien s'il l'ignore :
// il ne se tourne même pas), puis un toast ou le dialogue, précédé de sa première réaction. Retourne le texte du toast ('' si dialogue).
import { getNpc } from './state.js';
import { playAction } from './anim3d.js';
import { interact } from './gameplay.js';
import { openDialog } from './ui_dialog.js';
import { dispositionOf, wakeUp } from './disposition.js';
import { addOpinion } from './npc_bonds.js';

const N = {};
// face(mesh) : tourne l'habitant vers le héros (interact_fx).
export function greetTalk(app, it, pm, face) {
  const s = app.state, idx = it.idx, n = getNpc(s, idx, N), nm = app.ctx.entityMeshes.get(n.entityId), d = dispositionOf(s, idx);
  const k = d.k, name = openDialog.nameOf(n, s.ext[idx]), say = d.line.replace('{n}', name), dom = typeof document !== 'undefined';
  s.events.push({ t: 'dispo', idx, k, by: s.playerIdx });
  if (nm && d.gesture) { if (face) face(nm); playAction(nm, d.gesture); }
  if (pm) playAction(pm, 'talk');
  if (k === 'asleep') {
    if (!dom) return say;
    openDialog.sheet(app, { title: name, sub: '', text: say, x: n.gridX, y: n.gridY, menu: [{ k: 'wake', label: 'Réveiller' }], bye: 'Laisser dormir.',
      onPick: () => {
        const w = wakeUp(s, idx); if (nm) playAction(nm, 'yawn');
        if (!w.talk) return w.line; // de méchante humeur : il se retourne et se rendort à moitié
        addOpinion(s, idx, 0); queueMicrotask(() => openDialog(app, idx, '', w.line)); return '';
      } });
    return '';
  }
  if (!d.talk) return say; // hostile, peur, refus, ignoré : pas de dialogue
  addOpinion(s, idx, 0); // il le connaît désormais (ext.op posé)
  const line = interact(s, null, it);
  if (!dom) return say ? say + ' ' + line : line;
  openDialog(app, idx, line.replace(/^« | »$/g, ''), say); return '';
}
