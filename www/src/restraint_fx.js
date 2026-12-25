// www/src/restraint_fx.js — Ce que l'on voit de la retenue au combat (restraint.js, combat_talk.js) : la ligne du journal, la réplique
// au-dessus de la tête, le geste (montrer du doigt, rire, tracer un cercle, s'agenouiller, hausser les épaules). Rien ne change l'état.
import { getNpc } from './state.js';
import { showBark } from './npc_barks.js';
import { sayOf } from './combat_talk.js'; import { mercyLine } from './surrender.js';
import { retortOf, beatOf } from './cine_beats.js';

const N = {}, BEAST = 256;
// [le héros agit, on agit sur le héros, entre autres] ; # = celui qui subit
const TRICK = { dazzle: ['éblouissez #', 'vous éblouit', 'éblouit #'], frost: ['gelez les pieds de #', 'vous gèle les pieds', 'gèle les pieds de #'],
  disarm: ['faites sauter l\'arme de #', 'fait sauter votre arme', 'fait sauter l\'arme de #'], flames: ['faites danser des flammes devant #', 'fait danser des flammes devant vous', 'fait danser des flammes devant #'] };
const VERB = { reason: ['raisonnez #', 'vous raisonne', 'raisonne #'], mock: ['narguez #', 'vous nargue', 'nargue #'], bluff: ['tentez d\'intimider #', 'tente de vous intimider', 'tente d\'intimider #'] };
const GEST = { reason: 'point', mock: 'laugh', trick: 'cast', bluff: 'war_cry', accept: 'nod', yield: 'kneel', enrage: 'war_cry', spurn: 'shrug', shaken: 'shiver', nomercy: 'war_cry', hunt: 'point' };
const q = (l) => (l ? ` : « ${l} »` : '');

// Ligne du journal de combat (ui_combat.line) pour talk, yield, enrage, spurn, robbed, shaken ; null sinon. A(i) = nom, me(i) = c'est le héros.
export function talkLine(s, e, A, me) {
  const D = (i) => (me(i) ? 'vous' : A(i)), cls = (i) => (me(i) ? 'me' : 'foe');
  const V = (a, d, p) => (me(a) ? 'Vous ' + p[0].replace('#', A(d)) : me(d) ? A(a) + ' ' + p[1] : A(a) + ' ' + p[2].replace('#', A(d))); // « X vous nargue », jamais « nargue vous »
  switch (e.t) {
    case 'talk': {
      if (e.k === 'accept') return e.fx === 'hunt' ? ['foe', `${A(e.a)} ${me(e.d) ? 'vous laisse' : 'laisse ' + A(e.d)} filer${q(e.line)}`] : e.line ? ['dim', `${A(e.a)}${q(e.line)}`] : null;
      if (e.fx === 'backfire') return ['dead', `Le tracé se retourne contre ${D(e.a)} : −2 PA`];
      if (e.k === 'trick') return e.ok ? [cls(e.a), `${V(e.a, e.d, TRICK[e.fx] || TRICK.frost)}${q(e.line)}`] : ['dim', `Le tour ${me(e.a) ? 'vous échappe' : 'de ' + A(e.a) + ' échoue'}`];
      if (e.k === 'bluff' && getNpc(s, e.a, N).bitFlags & BEAST) return [cls(e.a), `${A(e.a)} gronde et charge pour rire${e.ok ? '' : ` : ${me(e.d) ? 'vous ne bronchez pas' : A(e.d) + ' ne bronche pas'}`}`];
      return [e.ok ? cls(e.a) : 'dim', `${V(e.a, e.d, VERB[e.k] || VERB.reason)}${q(e.line)}${e.ok ? '' : ' (sans effet)'}`];
    }
    case 'yield': return ['dead', me(e.idx) ? 'Vous baissez les armes.' : `${A(e.idx)} baisse les armes et se rend.`];
    case 'nomercy': return [me(e.d) ? 'dead' : 'foe', getNpc(s, e.idx, N).bitFlags & BEAST ? `${A(e.idx)} a faim : il n'écoute rien` : `${A(e.idx)} refuse ${me(e.d) ? 'votre reddition' : 'la grâce à ' + A(e.d)}${q(e.line)}`];
    case 'enrage': return ['foe', `${A(e.idx)}${q(sayOf('enrage', e.idx + e.tick))} Fini de jouer.`];
    case 'spurn': return ['dim', `${A(e.idx)} tourne le dos${q(sayOf('spurn', e.idx + e.tick))}`];
    case 'robbed': return ['dead', `${A(e.by)} empoche ${e.c} pièce${e.c > 1 ? 's' : ''} de ${me(e.idx) ? 'votre' : 'sa'} bourse`];
    case 'shaken': return ['dead', me(e.idx) ? 'Votre cran vacille : −2 PA' : `${A(e.idx)} tremble : −2 PA`];
  }
  return null;
}

// Geste de celui qui parle (anim_live) : nom de clip ou ''. Une bête n'a pas ces gestes (son grondement est dans son cri).
export function talkGesture(s, e) {
  const i = e.t === 'talk' ? e.a : e.idx; if (i < 0 || getNpc(s, i, N).bitFlags & BEAST) return '';
  return GEST[e.t === 'talk' ? (e.fx === 'backfire' ? 'shaken' : e.k) : e.t] || '';
}

// Réplique au-dessus de la tête, celle du héros comme celle des autres (ui_combat.combatLog) ; mesh(i) = maillage de l'être i. Qui a voulu
// intimider, narguer ou raisonner sans effet reçoit une riposte, quand le plan passe sur elle (cine_beats.retortOf).
export function talkBark(app, e, mesh) {
  const s = app.state, b = app.ctx && app.ctx.barks; if (!b) return false;
  const i = e.t === 'talk' ? e.a : e.idx, m = i >= 0 ? mesh(i) : null; if (!m || getNpc(s, i, N).bitFlags & BEAST) return false;
  const l = e.t === 'talk' ? e.line : e.t === 'yield' ? sayOf('yield', i + e.tick) : e.t === 'enrage' || e.t === 'spurn' ? sayOf(e.t, i + e.tick) : e.t === 'nomercy' ? e.line : e.t === 'hunt' ? mercyLine('chase', i + e.tick) : '';
  if (!l) return false; showBark(b, m, l, e.t === 'enrage' || e.t === 'nomercy' || e.t === 'hunt' || (e.t === 'talk' && (e.k === 'mock' || e.k === 'bluff')), 0, -1, false, e.t === 'talk' && e.d >= 0 && e.d !== s.playerIdx);
  const r = retortOf(s, e), md = r && mesh(e.d); if (md) showBark(b, md, r, true, beatOf.late(s, e));
  return true;
}
