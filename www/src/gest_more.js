// www/src/gest_more.js — Gestes des interactions venues après la PR 83, et la main qui s'affirme avec la maîtrise (pur : 0 Three, 0 DOM,
// 0 aléa). actMore complète gesture.actGesture (même forme : [clip, hauteur de la main sur la cible, durée de la tenue, distance
// d'arrêt]) ; il répond aussi pour les verbes que les PNJ prennent au héros (cerveau commun). rankStyle dit comment un rang de
// maîtrise (fil « rangs » : knack.rankOf, 0 novice … 4 génie) se voit : la cadence, l'hésitation d'un novice, l'éclat d'un génie.

// Interactions des fils voisins (points LINK : les noms sont ceux de leurs PR, inertes tant qu'elles ne sont pas fusionnées)
//  - serrures (fil Nuit) : { kind: 'room', sub: 'pick' } ; guet : { kind: 'ward', sub: 'gate' | 'top' }
//  - objets lourds (fil Objets) : { kind: 'heft', o: 'push' | 'pull' } ; charrettes (fil Rouliers) : { kind: 'world', sub: 'cart', o: 'push' }
//  - écrits (fil Écrits) : { kind: 'doc', o: 'write' }
const BY_SUB = { pick: ['pick_lock', -1, 2.6, 0.7], gate: ['call_out', -1, 0, 9], top: ['shade_eyes', -1, 0, 9], lectern: ['write_desk', -1, 3, 0.8], bell: ['ring_bell', -1, 4.2, 0.8], winch: ['crank', -1, 4.8, 0.9] };
const BY_OPT = { listen: ['listen_door', -1, 0, 0.6], write: ['write_desk', -1, 3.5, 9], seal: ['seal_letter', -1, 0, 9], post: ['post_notice', -1, 0, 0.8], light: ['light_torch', -1, 0, 9],
  hug: ['hug', -1, 0, 0.7], halt: ['call_out', -1, 0, 9], trade: ['handshake', -1, 0, 1], hire: ['handshake', -1, 0, 1], gift: ['give', 1.1, 0, 1], turnin: ['give', 1.1, 0, 1], rob: ['filch', -1, 0, 0.7], steal: ['filch', -1, 0, 0.7],
  marry: ['propose', -1, 3, 1.1], bury: ['dig', -1, 3, 1.1], spit: ['spit', -1, 0, 9], beg: ['beg_mercy', -1, 3, 1.2], bell: ['ring_bell', -1, 4.2, 0.8], crank: ['crank', -1, 4.8, 0.9], winch: ['crank', -1, 4.8, 0.9] };

export function actMore(kind, o, sub, tall) {
  if (kind === 'well') return ['crank', -1, 4.8, 0.9]; // le puits (well_use.js) : on tourne la manivelle du treuil, comme l'habitant (water_goals.js)
  if (kind === 'heft') return o === 'push' ? ['push_heavy', -1, 2.5, 1] : o === 'pull' ? ['pull_drag', -1, 2.5, 1] : null; // l'objet bouge pendant la tenue ; soulever, porter, poser : gfx_tote.js
  if (sub === 'cart' && o === 'push') return ['push_heavy', -1, 3, 1.1]; // épaule à la ridelle, on pousse la charrette embourbée
  if (sub === 'under' || kind === 'drain') return o === 'ug_shut' ? ['set_down', -1, 0, 0.95] : ['lift_arms', -1, 0, 0.95]; // la grille d'un égout, les pierres d'une bouche : à deux mains (sewer_fx.js)
  if (kind === 'doc' && o === 'write') return ['write_desk', -1, 3.5, 9];
  if (kind === 'job') return sub ? [sub, -1, 3.2, 9] : null; // à l'ouvrage du patron : la boucle du métier, tenue 3 s, relancée toutes les 3 min de jeu (boss_day.js)
  if (kind === 'room' || kind === 'ward' || kind === 'world') { const g = BY_SUB[sub]; if (g) return g; }
  return (o && BY_OPT[o]) || null;
}

// Clé d'arme ou d'outil d'un geste, pour knack.rankOf (null : l'arme tenue). Les gestes absents d'ici ne dépendent pas de la maîtrise.
const KEY = { chop: 'hatchet', mine: 'pickaxe', harvest: 'sickle', gather: 'sickle', butcher: 'knife', fish_cast: 'rod', saw: 'saw', hoe: 'hoe', dig: 'shovel', sow: 'hoe', build: 'hammer',
  forge_hammer: 'hammer', forge_strike: 'hammer', sharpen: 'whetstone', stir: 'pot', pick_lock: 'lockpick', use: 'bandage', milk: 'bucket', write_desk: 'quill', write_sit: 'quill', bow_draw: 'bow' };
const FIGHT = /^(attack_\w+|slash_back|chop_down|thrust|stab|punch_[lr]|kick|shield_bash|throw|finish_down|block|parry|dodge_\w+)$/;
export function rankKey(clip) { clip = (clip || '').split('@')[0]; if (FIGHT.test(clip || '')) return /^(punch_[lr]|kick)$/.test(clip) ? 'fists' : ''; return KEY[clip] || null; }

// rank : 0 novice, 1 débutant, 2 manieur, 3 doué, 4 génie. rate : cadence du geste ; fumble : un raté peut le déséquilibrer
// (geste « stumble », sur l'événement « fumble » du fil Rangs) ; flair : après un coup qui tue, il fait tournoyer sa lame (« flourish »).
const STYLES = [{ rate: 0.82, fumble: 1, flair: 0 }, { rate: 0.9, fumble: 1, flair: 0 }, { rate: 1, fumble: 0, flair: 0 }, { rate: 1.08, fumble: 0, flair: 0 }, { rate: 1.16, fumble: 0, flair: 1 }];
export function rankStyle(rank) { const r = rank === null || rank === undefined || !Number.isFinite(+rank) ? 2 : Math.max(0, Math.min(4, Math.round(+rank))); return STYLES[r]; }
