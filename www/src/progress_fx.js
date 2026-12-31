// www/src/progress_fx.js — Ce que la progression donne à voir : une bannière sobre sous la boussole (niveau gagné, palier atteint,
// exploit, arme nommée, bête qui grandit, corps qui change, escouade qui se soude) et les maillages mis à jour (le héros change de
// corps, la bête dressée prend sa taille). Une annonce à la fois, 2,8 s ; les gains répétés d'une même discipline se remplacent.
import { getNpc } from './state.js';
import { bodyRadius } from './body_col.js';
import { DISC, GATES } from './disciplines.js';
import { FEATS } from './feats.js';
import { STAGE_FR, TAME, speciesOf } from './taming.js';
import { MORPHS } from './physique.js';
import { W_STAGE } from './weapon_life.js';
import { cohWord } from './squad_bonds.js';
import { nameOf } from './interact_npc.js'; import { updateFieldGuide } from './explore.js';
import { refreshPlayerMesh } from './ui_inventory.js';
import { ensureProgCss } from './ui_disc.js';
import { knackBanner } from './ui_knack.js'; import { mageBanner } from './spell_say.js'; import { CIRCLES } from './circle.js'; import { routeSpell } from './fx_router.js'; import { spawnDecal } from './vfx3d.js';

const N = {}, SHOW_MS = 2800;
const who = (s, i) => (i === s.playerIdx ? '' : nameOf(getNpc(s, i, N), s.ext[i]));

// Texte d'une annonce pour l'événement e : { key, title, text, cls } ou null si l'événement ne se montre pas.
export function progressText(s, e) {
  const p = s.playerIdx, me = e.idx === p;
  if (e.t === 'disc_up') {
    const fr = DISC[e.d].fr;
    if (!me) return e.tier ? { key: 'up' + e.idx, title: `${who(s, e.idx)} · ${e.tier}`, text: `${fr}, niveau ${e.lvl}.` } : null;
    return { key: 'up' + e.d, title: `${fr} · niveau ${e.lvl}`, text: e.tier ? `Tu es désormais ${e.tier}.` : '' };
  }
  if (e.t === 'fumble' && s.combat && s.combat.sfm) return null; // au Souffle, le journal le dit déjà (« Vous êtes déséquilibré ») : pas de panneau au milieu de la scène
  if (e.t === 'knack_up' || e.t === 'fumble' || e.t === 'knack_trial') return knackBanner(s, e, me ? '' : who(s, e.idx)); // rangs de maîtrise (knack.js)
  if (/^(mage_|rune_cut)/.test(e.t)) return mageBanner(s, e, who(s, e.idx));
  if (e.t === 'talent' && me) return { key: 'talent', title: 'Point de talent', text: 'À dépenser dans Personnage, page Compétences.' };
  if (e.t === 'disc_gate' && me) {
    const fr = DISC[e.d].fr, g = GATES[e.g];
    if (e.open) return { key: 'gate' + e.d, title: `Palier ${g.lvl} ouvert · ${fr}`, text: 'La route reprend.' };
    if (!g) return { key: 'gate' + e.d, title: `${fr} plafonne à ${e.lvl}`, text: 'Tes deux Voies sont engagées.' };
    return { key: 'gate' + e.d, title: `Palier ${g.lvl} · ${fr}`, text: g.kind === 'master' ? `Il te faut la leçon d'un ${e.g ? 'Grand Maître' : 'Maître'}.` : `Il te faut un exploit : ${FEATS[e.d][e.g === 1 ? 0 : 1].toLowerCase()}.` };
  }
  if (e.t === 'feat') return { key: 'feat' + e.d + e.g, cls: 'feat', title: (me ? '' : who(s, e.idx) + ' · ') + (e.g ? 'Exploit de légende' : 'Exploit'), text: e.text + '.' };
  if (e.t === 'weapon_named') return { key: 'wn' + e.uid, cls: 'feat', title: `« ${e.name} »`, text: (me ? 'Ton arme' : `L'arme de ${who(s, e.idx)}`) + ' a gagné son nom.' };
  if (e.t === 'weapon_stage') { const it = s.items.find((x) => x.uid === e.uid); return it && it.owner === p ? { key: 'ws' + e.uid, title: `Arme ${W_STAGE[Math.min(4, e.stage)].toLowerCase()}`, text: 'Elle se fait à ta main.' } : null; }
  if (e.t === 'beast_stage') { const n = getNpc(s, e.idx, N), T = TAME[speciesOf(n, s.ext[e.idx])]; return { key: 'bs' + e.idx, title: `${e.name} · ${STAGE_FR[e.st]}`, text: e.st === 2 && T ? `Nouveau tour : « ${T.order} »` : e.st === 3 ? 'Liée à toi pour la vie.' : '' }; }
  if (e.t === 'bestiary') return { key: 'bst' + e.kind + e.key, title: `Bestiaire · ${updateFieldGuide.fr(e.kind, e.key)}`, text: `${updateFieldGuide.lore(e.kind, e.key).split('. ')[0].replace(/\.$/, '').replace(/^./, (c) => c.toUpperCase())}.` }; // vue de près, combattue : une page de plus au Livre
  if (e.t === 'morph' && me) return { key: 'morph', title: `Corps · ${MORPHS[e.k].fr}`, text: MORPHS[e.k].note + '.' };
  if (e.t === 'cohesion') return { key: 'coh', title: `Escouade · ${cohWord(e.v)}`, text: e.up ? 'Vous vous battez comme un seul.' : 'Le groupe se délite.' };
  if (e.t === 'pair') { const a = who(s, e.a) || 'Toi', b = who(s, e.b) || 'toi'; return { key: 'pair' + e.a + ':' + e.b, title: `${a} et ${b}`, text: e.k === 'amis' ? 'Une amitié est née : ils frappent mieux côte à côte.' : 'La rivalité couve : ils se gênent au combat.' }; }
  if (e.t === 'ritual' && !e.ok) return { key: 'rit', cls: 'feat', title: 'Contrecoup', text: `${CIRCLES[e.elem].fr} : −${e.dmg} PV.` };
  if (e.t === 'ritual_named') return { key: 'rn' + e.elem, cls: 'feat', title: `« ${e.name} »`, text: `Ton ${CIRCLES[e.elem].fr.toLowerCase()} a gagné son nom.` };
  return null;
}

function banner(app) {
  if (app.pgToast) return app.pgToast;
  ensureProgCss();
  const el = document.createElement('div'); el.className = 'pg-toast'; el.innerHTML = '<b></b><small></small>'; document.body.appendChild(el);
  return (app.pgToast = { el, q: [], busy: false });
}

function next(app) {
  const B = app.pgToast, m = B.q.shift();
  if (!m) { B.busy = false; B.el.classList.remove('on'); return; }
  B.busy = true; B.el.className = 'pg-toast on ' + (m.cls || ''); B.el.firstChild.textContent = m.title; B.el.lastChild.textContent = m.text || '';
  setTimeout(() => { B.el.classList.remove('on'); setTimeout(() => next(app), 380); }, SHOW_MS);
}

// Reçoit chaque lot d'événements (main.onEvents).
export function feedProgressFx(app, ev) {
  const s = app.state; let B = null;
  for (const e of ev) {
    if (e.t === 'morph' && e.idx === s.playerIdx) refreshPlayerMesh(app); // le corps change : nouveau maillage du héros
    if ((e.t === 'beast_stage' || (e.t === 'lgd' && e.k === 'rise')) && app.ctx && app.ctx.entityMeshes) { const m = app.ctx.entityMeshes.get(e.idx + 1); if (m) m.scale.setScalar(bodyRadius.stageK(m.userData.kind, getNpc(s, e.idx, N).stage, (s.ext[e.idx] || {}).lgd)); } // sa taille, pas son dressage (e.st)
    if (e.t === 'ritual' && app.ctx && app.ctx.entityMeshes) { const m = app.ctx.entityMeshes.get(e.idx + 1); if (m) { routeSpell(app, m, 'circle_' + e.elem); if (e.ok) spawnDecal(app.ctx.vfx, { fire: 6, blood: 5, poison: 5 }[e.elem] || 4, m.position.x, m.position.z, 6, { y: m.position.y, life: 8 }); } }
    const m = progressText(s, e); if (!m || typeof document === 'undefined') continue;
    B = B || banner(app);
    const k = B.q.findIndex((x) => x.key === m.key); if (k >= 0) B.q[k] = m; else if (B.q.length < 6) B.q.push(m);
  }
  if (B && !B.busy) next(app);
}
