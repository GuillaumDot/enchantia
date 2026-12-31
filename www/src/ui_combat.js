// www/src/ui_combat.js — Lisibilité du combat : barre d'initiative, bannière de tour, journal, aperçu de visée,
// cercles au sol (camp / acteur actif / cible) et trait d'intention ennemie. Lecture seule de l'état ; styles dans ui.css.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { foes, inParty } from './relations.js'; import { tagOf, taleWords } from './fight_tale.js'; import { mateLabel } from './ui_mate_gear.js'; import { ORDERS, orderOf, isMate } from './squad.js';
import { faceOf, reactState } from './combat_react.js';
import { isDown } from './combat_body.js';
import { bodyLine } from './combat_fx.js';
import { talkLine, talkBark } from './restraint_fx.js'; import { npcRole } from './npc_look.js'; import { beastName } from './herd.js';
import { guarding } from './combat_env.js'; import { guardUp } from './guard_up.js'; import { heftLine } from './arm_heft.js'; import { plateOf } from './ui_plate.js';
import { HURT } from './spell_say.js'; import { drawBreathUi, breathLine, breathOpening } from './sf_ui.js'; // Le Souffle : jetons lus, élan, anneau d'appui

const N = {}, M = {}, _h = {}, _v = new THREE.Vector3(), MAX = 16, CHIPS = 7, FACE = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
const ROLE = { bandit: 'Bandit', raider_bow: 'Archer pillard', cultist: 'Cultiste', warlord: 'Chef de guerre', guard: 'Garde', scout: 'Éclaireur', scholar: 'Érudit',
  priest: 'Prêtre', smith: 'Forgeron', farmer: 'Paysan', hunter: 'Chasseur', merchant: 'Marchand', beggar: 'Mendiant', child: 'Enfant', wanderer: 'Vagabond' };
const BEAST = ['Loup', 'Sanglier', 'Ours', 'Cerf'], PART = ['', ' à la tête', ' au bras gauche', ' au bras droit', ' à la jambe gauche', ' à la jambe droite'];
const LIMB = ['son bras gauche', 'son bras droit', 'sa jambe gauche', 'sa jambe droite'], COL = { me: 0xf0d28a, ally: 0x5aa0e0, foe: 0xd8432c };
const REASON = { range: 'Hors de portée', sight: 'Pas de ligne de vue : un obstacle vous sépare', ap: 'PA insuffisants', protected: 'Cible protégée', target: 'Cible invalide' };
const INTO = { fire: ' dans le feu', wall: ' contre l\'obstacle', water: ' vers l\'eau', body: ' sur un autre combattant', drop: ' dans la pente', frost: ' dans le gel', storm: ' par la foudre' };

export function combatName(s, i) {
  return i === s.playerIdx ? 'Vous' : tagOf(s, i, (j) => { // les siens par leur nom ; trois bandits : Bandit 1, 2, 3 (fight_tale.js)
    if (inParty(s, j)) return mateLabel(s, j); const n = getNpc(s, j, N);
    return n.bitFlags & 256 ? beastName(n, s.ext[j]) : ROLE[npcRole(n, s.ext[j])] || 'Inconnu';
  });
}
const H = { name: (s, i) => combatName(s, i), side: (s, i) => side(s, i) };
const side = (s, i) => (i === s.playerIdx ? 'me' : foes(s, s.playerIdx, i) ? 'foe' : 'ally'); // camps : relations.js (garde alliée, rancune)
const el = (tag, cls, parent, txt) => { const e = document.createElement(tag); e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };

function ui(app) {
  if (app.cui !== undefined) return app.cui;
  if (typeof document === 'undefined' || !app.hud || !app.ctx) return (app.cui = null);
  const root = el('div', 'cbt', app.hud.root), U = { root, key: '', logT: [], rings: [], line: null, bannerT: 0, intent: null, intentT: 0 };
  U.init = el('div', 'cbt-init', root); U.banner = el('div', 'cbt-banner', root); U.log = el('div', 'cbt-log', (app.hud.portraits && app.hud.portraits[0].parentNode) || root); // le journal suit les portraits, à gauche : le bas de l'écran reste à la scène
  U.aim = el('div', 'cbt-aim', root); U.tag = el('div', 'cbt-tag', root);
  const ring = new THREE.RingGeometry(0.62, 0.8, 32, 1, Math.PI * 0.72, Math.PI * 1.56).rotateX(-Math.PI / 2); // ouvert sur 100° : le dos
  for (let i = 0; i < MAX; i++) { // pool fixe : zéro allocation en jeu
    const m = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.8 }));
    m.renderOrder = 5; m.visible = false; m.layers.set(5); app.ctx.scene.add(m); U.rings.push(m);
  }
  U.line = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.16).rotateX(-Math.PI / 2).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: 0xd8432c, transparent: true, depthWrite: false, depthTest: false }));
  U.line.renderOrder = 6; U.line.visible = false; U.line.layers.set(5); app.ctx.scene.add(U.line);
  (app.ctx.after || (app.ctx.after = {})).cbt = (dt) => placed(app, U, dt); // après le dessin, comme les paroles et l'étiquette (render3d)
  return (app.cui = U);
}

// L'étiquette d'intention collée à la tête de celui qui agit (couché, à quatre pattes : là où elle est), et les places que le combat prend à
// l'écran : une parole ne passe dessous ni la bulle d'aperçu, ni l'ordre de jeu, ni les portraits et leur journal, et ne se pose pas sur la tête
// du héros, où elle semblerait la sienne (bark_spot.js).
const boxOf = (e) => { const r = e.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.bottom, bw: r.width, bh: r.height } : null; };
function placed(app, U, dt) {
  const c = app.ctx.canvas, im = U.tagOn && app.ctx.entityMeshes.get(U.tagOn);
  const at = (m, d) => { const H = plateOf.head(m, _h); _v.set(H.x, H.y - d, H.z).project(app.ctx.camera); return [(_v.x * 0.5 + 0.5) * c.clientWidth, (-_v.y * 0.5 + 0.5) * c.clientHeight]; };
  if (im) { const [x, y] = at(im, 0); U.tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; }
  const on = !!app.state.combat, aim = U.aim.classList.contains('on'); if (!on && !aim) { app.ctx.hudBoxes = null; U.boxT = 0; return; }
  if ((U.boxT -= dt) > 0 && U.boxAim === aim && !U.aimNew) return; U.boxT = 0.3; U.boxAim = aim; U.aimNew = false; // relu trois fois par seconde, et dès que la bulle change
  const me = on && app.ctx.entityMeshes.get(app.state.playerIdx + 1), top = me && at(me, 0), low = me && at(me, 0.5);
  app.ctx.hudBoxes = [aim && U.aim, on && U.init, on && (U.log.parentNode === U.root ? U.log : U.log.parentNode)].map((e) => e && boxOf(e)).filter(Boolean); if (me) app.ctx.hudBoxes.push({ x: low[0], y: low[1], bw: Math.max(12, (low[1] - top[1]) * 0.6), bh: Math.max(14, low[1] - top[1]) }); // plus étroit que sa tête : ses propres paroles s'y posent
}

function drawInit(U, s, cb) { // ordre de jeu à partir de l'acteur courant ; PV en barre
  let key = cb.turn + ':' + cb.round;
  for (let i = 0; i < cb.n; i++) { const n = getNpc(s, cb.slots[i], N); key += ',' + (n.bitFlags & 1 ? n.hp + 'r' + reactState(s, cb.slots[i]) : isDown(s, cb.slots[i]) ? 'd' + cb.down[cb.slots[i]] : 'x'); }
  if (key === U.key) return; U.key = key;
  let h = `<span class="cbt-round">Tour ${cb.round}</span>`; const L = [];
  for (let k = 0; k < cb.n; k++) { const i = cb.slots[(cb.turn + k) % cb.n]; if (getNpc(s, i, N).bitFlags & 1 || isDown(s, i)) L.push(i); } // les morts quittent la barre
  const more = L.length - CHIPS; if (more > 0) { const me = L.indexOf(s.playerIdx); L.length = CHIPS; if (me >= CHIPS) L[CHIPS - 1] = s.playerIdx; } // la place du héros se voit toujours
  for (let k = 0; k < L.length; k++) {
    const i = L[k], n = getNpc(s, i, N), dead = !(n.bitFlags & 1), dn = dead, rx = dead ? 0 : reactState(s, i); // réaction : prête, aux aguets, en parade, dépensée
    h += `<div class="cbt-chip ${side(s, i)}${k === 0 ? ' now' : ''}${dn ? ' down' : dead ? ' dead' : ''}"><b>${dn ? `À terre · ${cb.down[i]}` : combatName(s, i)}</b><i style="width:${dead ? 0 : Math.round(100 * n.hp / Math.max(1, n.maxHp))}%"></i>${dead ? '' : `<u class="rx r${rx}"></u>`}</div>`;
  }
  U.init.innerHTML = h + (more > 0 ? `<span class="cbt-round">+${more}</span>` : '');
}

function drawRings(app, U, s, cb, F, t) {
  const meshes = app.ctx.entityMeshes; let k = 0;
  if (cb) for (let j = 0; j < cb.n && k < MAX; j++) {
    const i = cb.slots[j], n = getNpc(s, i, N), m = meshes.get(n.entityId); if (!m || !(n.bitFlags & 1)) continue;
    const r = U.rings[k++], now = j === cb.turn, aimed = i === F.target || i === F.aim, pulse = now ? 1.12 + Math.sin(t * 6) * 0.1 : aimed ? 1.05 + Math.sin(t * 9) * 0.06 : 0.9;
    r.visible = true; r.position.set(m.position.x, m.position.y + 0.06, m.position.z); r.scale.setScalar(pulse);
    const tone = cb.sfm ? drawBreathUi.tone(s, i) : 0; r.material.color.setHex(tone || (aimed && i !== s.playerIdx ? 0xff7a30 : COL[side(s, i)])); r.material.opacity = now || aimed || tone ? 0.95 : 0.5;
    r.rotation.y = Math.atan2(FACE[faceOf(s, i)][0], FACE[faceOf(s, i)][1]); // l'anneau s'ouvre dans le dos : c'est là qu'il faut frapper
  }
  for (; k < MAX; k++) U.rings[k].visible = false;
  const a = cb && F.phase === 'act' && meshes.get(F.cur + 1), b = a && meshes.get(F.target + 1); // trait d'intention ennemie
  U.line.visible = !!(a && b);
  if (U.line.visible) {
    const dx = b.position.x - a.position.x, dz = b.position.z - a.position.z;
    U.line.material.color.setHex(COL[side(s, F.cur)]); // rouge : on vous en veut ; bleu : un des vôtres
    U.line.position.set(a.position.x, a.position.y + 0.1, a.position.z); U.line.scale.set(Math.hypot(dx, dz), 1, 1); U.line.rotation.y = -Math.atan2(dz, dx);
    U.line.material.opacity = 0.45 + Math.sin(t * 10) * 0.25;
  }
}

// Chaque frame : barre d'initiative, cercles, trait, étiquette d'intention, fondu du journal / bannière.
export function drawCombatUi(app, dt, F) {
  const U = ui(app); if (!U) return false;
  const s = app.state, cb = s.combat, t = (U.time = (U.time || 0) + dt);
  U.root.classList.toggle('on', !!cb); if (!cb) { U.key = ''; F.aim = -1; }
  else if (cb.sfm) drawBreathUi.chips(app, U, s, cb, H); else drawInit(U, s, cb);
  drawBreathUi(app, dt, F, U, H);
  drawRings(app, U, s, cb, F, t);
  const im = cb && F.phase === 'act' && U.intent && U.intent.a === F.cur && app.ctx.entityMeshes.get(F.cur + 1);
  U.tag.classList.toggle('on', !!im); U.tagOn = im ? F.cur + 1 : 0; if (im) U.tag.dataset.side = side(s, F.cur);
  if ((U.bannerT -= dt) <= 0 || app.hud.toast.classList.contains('on')) U.banner.classList.remove('on'); // un mot du geste joué remplace la bannière
  for (let i = U.logT.length - 1; i >= 0; i--) if ((U.logT[i] -= dt) <= 0) { U.logT.splice(i, 1); if (U.log.firstChild) U.log.firstChild.remove(); }
  if (app.hud.reticle.style.display === 'none') U.aim.classList.remove('on');
  return true;
}

// Bannière d'ouverture : qui a pris l'avance (initiative.js : cb.pre = { by, on, sur, first }).
function startLine(s, P) {
  const me = s.playerIdx, f = P ? P.first : -1, sur = P ? P.sur : [];
  if (sur.includes(me)) return ['Embuscade !', `${combatName(s, P.by >= 0 ? P.by : f)} vous a surpris : moitié de PA, pas de parade.`];
  if (sur.length && f === me) return ['Pris sur le vif !', 'Vous frappez le premier ; il ne pare pas ce tour.'];
  if (f >= 0 && f !== me) return ['Combat !', `${combatName(s, f)} agit le premier.`];
  return ['Combat !', ''];
}

export function combatBanner(app, e, end) {
  const U = ui(app); if (!U) return false; const s = app.state;
  let big = '', small = '', kept = false;
  if (e.t === 'combat_start') { [big, small] = s.settings.souffle ? breathOpening(s, s.combat && s.combat.pre, (i) => combatName(s, i)) : startLine(s, s.combat && s.combat.pre); U.open = [big, small]; }
  else if (e.t === 'turn' && U.open) { [big, small] = U.open; if (e.player) small += (small ? ' ' : '') + 'À vous.'; U.open = null; kept = true; } // le premier tour ne masque pas qui a pris l'avance
  else if (e.t === 'nomercy') { big = 'Pas de quartier !'; small = `${combatName(s, e.idx)} refuse votre reddition : battez-vous, ou fuyez.`; } // surrender.js
  else if (e.t === 'combat_end') { const p = getNpc(s, s.playerIdx, N); if (!e.rounds && !(end && end.k === 'ceded')) return false; const w = end && taleWords(end); big = w ? w.title : p.bitFlags & 1 ? 'Combat terminé' : 'Défaite'; small = w ? w.sub : ''; }
  else if (e.player) { big = 'À vous'; small = ''; } // pas de mode d'emploi (hints.js : un seul indice dans tout le jeu) ; les PA sont sur le gros bouton
  else { big = `Tour : ${combatName(s, e.idx)}`; small = ''; }
  if (e.t !== 'combat_start') U.aim.classList.remove('on');
  U.banner.className = 'cbt-banner on ' + (e.t === 'turn' ? (e.player ? 'me' : side(s, e.idx)) : 'big');
  U.banner.innerHTML = `<b>${big}</b>${small ? `<small>${small}</small>` : ''}`; U.bannerT = e.t === 'turn' && !kept ? (e.player && small ? 1.8 : 1.1) : kept ? 2.6 : 2;
  return true;
}

function line(s, e) {
  const A = (i) => combatName(s, i), me = (i) => i === s.playerIdx, vs = (a, d, you, he) => (me(a) ? `${A(a)} ${you} ${A(d)}` : me(d) ? `${A(a)} vous ${he}` : `${A(a)} ${he} ${A(d)}`); // « le loup vous touche »
  if (e.t === 'hit' && /^(fire|frost|storm|leech)$/.test(e.env || '')) return [me(e.d) ? 'foe' : me(e.a) ? 'me' : 'dim', `${A(e.d)} ${HURT[e.env][me(e.d) ? 0 : 1]} : ${e.dmg}`]; // sort ou brasier
  if (e.t === 'hit') return [me(e.a) ? 'me' : side(s, e.a), `${vs(e.a, e.d, 'touchez', 'touche')}${PART[e.part] || ''} : ${e.dmg}${e.crit ? ' — CRITIQUE' : ''}`];
  if (e.t === 'miss') { if (e.far) return ['dim', `${A(e.a)} ${me(e.a) ? 'frappez' : 'frappe'} dans le vide`]; if (!guarding(s, e.d)) return ['dim', vs(e.a, e.d, 'ratez', 'rate')]; const g = guardUp(s, e.d); return [me(e.d) ? 'me' : 'dim', `${A(e.d)} ${me(e.d) ? g.you : g.he} le coup${me(e.a) ? '' : ' de ' + A(e.a)}`]; } // la Parade a tenu : bloqué, paré, esquivé (guard_up.js)
  if (e.t === 'block') return [me(e.d) ? 'me' : 'dim', `${e.by === 'shield' ? (me(e.d) ? 'Votre bouclier pare' : `Le bouclier (${A(e.d)}) pare`) : me(e.d) ? 'Votre casque amortit' : `Le casque (${A(e.d)}) amortit`} : −${e.saved}`];
  if (e.t === 'shove') return e.sp && !e.into ? null : [me(e.a) ? 'me' : side(s, e.a), e.ok ? `${vs(e.a, e.d, 'poussez', 'pousse')}${INTO[e.into] || ''}` : `${A(e.d)} ${me(e.d) ? 'tenez' : 'tient'} bon face à la poussée`];
  if (e.t === 'guard') return [me(e.idx) ? 'me' : 'dim', `${A(e.idx)} ${me(e.idx) ? 'levez' : 'lève'} ${me(e.idx) ? 'votre' : 'sa'} garde`];
  if (e.t === 'throw') return [me(e.a) ? 'me' : side(s, e.a), `${A(e.a)} ${me(e.a) ? 'lancez' : 'lance'} une pierre sur ${me(e.d) ? 'vous' : A(e.d)}`];
  if (e.t === 'stagger') return ['dim', `${A(e.idx)} ${me(e.idx) ? 'êtes déséquilibré' : 'est déséquilibré'} : −${e.ap} PA`];
  if (e.t === 'squad_join') return e.foe ? ['foe', `Des renforts : ${A(e.idx)} !`] : ['ally', `${A(e.idx)} vous rejoint !`];
  if (e.t === 'relay') return ['ally', `${A(e.idx)} prend ${me(e.a) ? 'votre place' : `la place de ${A(e.a)}`}`];
  if (e.t === 'squad_back') return ['ally', `${A(e.idx)} est à vos côtés`];
  if (e.t === 'rout') return ['dim', `${A(e.idx)} prend la fuite !`];
  if (e.t === 'care') return ['dim', `${A(e.a)} ${e.d === undefined || e.d === e.a ? (e.k === 'tourniquet' ? (me(e.a) ? 'posez un garrot' : 'se pose un garrot') : me(e.a) ? 'pansez vos plaies' : 'panse ses plaies') : `${me(e.a) ? 'pansez' : 'panse'} ${me(e.d) ? 'vos plaies' : A(e.d)}`}`];
  if (e.t === 'death') return ['dead', e.late ? (me(e.idx) ? 'Personne ne vous a relevé.' : `${A(e.idx)} ne se relèvera pas.`) : me(e.idx) ? 'Vous tombez.' : `${A(e.idx)} est mort.`];
  if (e.t === 'sever') return ['dead', `${A(e.idx)} perd ${LIMB[e.limb] || 'un membre'} !`];
  if (e.t === 'intent_ai') return [side(s, e.a), `${A(e.a)} ${e.kind === 'attack' ? 'attaque' : e.kind === 'parley' ? 'retient ses coups contre' : 's\'approche de'} ${me(e.d) ? 'vous' : A(e.d)}${e.kind === 'attack' ? ` (${e.hit}%)` : ''}`];
  return talkLine(s, e, A, me) || breathLine(s, e, A, me) || bodyLine(s, e, A, me); // blessures, réactions, sol : combat_fx.js
}

export function combatLog(app, e) {
  const U = ui(app); if (!U) return false; const s = app.state;
  if (e.t === 'intent_ai') { U.intent = e; U.tag.textContent = e.kind === 'attack' ? `⚔ ${e.hit}% → ${combatName(s, e.d)}` : e.kind === 'parley' ? `🗨 → ${combatName(s, e.d)}` : `➜ ${combatName(s, e.d)}`; }
  talkBark(app, e, (i) => app.ctx.entityMeshes.get(i + 1)); // le plus fort qui raisonne ou nargue : sa réplique au-dessus de sa tête (restraint_fx.js)
  if (!s.combat && e.t !== 'death') return false;
  if (s.combat && s.combat.sfm && !combatLog.mine(s, e)) return false; const l = line(s, e); if (!l) return false; if (s.combat && s.combat.sfm) l[1] = l[1].replace(/ : −\d+ PA$/, ''); // Le Souffle n'a pas de PA à perdre
  el('div', 'cbt-l ' + l[0], U.log, l[1]); U.logT.push(3.6);
  while (U.log.childNodes.length > 2) { U.log.firstChild.remove(); U.logT.shift(); } // deux lignes, qui s'effacent : le combat se lit sur la scène
  return true;
}

// Au Souffle tout part ensemble : le journal ne dit que ce qui arrive au héros, par lui ou sous sa main, et ce qui change le combat (mort, fuite, renfort).
// Le reste se lit sur les corps et les chiffres au-dessus des têtes.
combatLog.mine = (s, e) => { const me = s.playerIdx; return e.t !== 'guard' && (e.a === me || e.d === me || e.idx === me || e.by === me || /^(death|sever|rout|squad_join|relay|squad_back|sf_lead|sf_crowd|sf_away|sf_learn|sf_know|nomercy)$/.test(e.t)); };
// Bulle d'aperçu au réticule (tap 1), deux lignes : qui, puis chances, dégâts, coût ou raison du refus. Ce que disent déjà le gros bouton (le geste)
// et la rangée de losanges (ce qu'il restera) n'y est pas répété.
export function showAim(app, o) {
  const U = ui(app); if (!U) return o; const s = app.state, r = app.hud.reticle.getBoundingClientRect();
  if (!o) { U.aim.classList.remove('on'); return o; }
  let h; const wait = o.mine ? '' : '<br><small>Attendez votre tour</small>';
  if (o.kind === 'attack') {
    const pv = o.pv, more = [o.blk ? `🛡 pare <b>${o.blk}%</b>` : '', heftLine(pv), ...(pv.notes || []), pv.read].filter(Boolean);
    h = `<b class="${side(s, o.idx)}">${combatName(s, o.idx)}</b> <span>PV ${o.hp}/${o.maxHp}</span><br>`
      + (o.plan && o.plan.n ? (o.plan.k === 'join' ? `Y aller et frapper : <b>${o.plan.ap} PA</b>` : `<em>Trop loin pour frapper ce tour</em>`) : pv.reason && pv.reason !== 'ap' ? `<em>${pv.reason === 'range' && o.melee ? 'Trop loin : il faut être côte à côte' : REASON[pv.reason] || pv.reason}${pv.reason === 'range' ? ` (${o.dist} cases)` : ''}</em>`
        : `<b>${pv.hit}%</b> · <b>${pv.min}–${pv.max}</b> dégâts · ${pv.reason === 'ap' ? `<em>${pv.ap} PA requis</em>` : s.combat && s.combat.sfm ? '' : `<b>${pv.ap} PA</b>`}${more.length ? `<br><i class="kn-read">${more.join(' · ')}</i>` : ''}`)
      + (o.mine && !o.fight ? '<br><small>Retouchez pour engager le combat</small>' : wait);
  } else if (o.kind === 'mate') { // un des vôtres : son état, son ordre
    h = `<b class="ally">${combatName(s, o.idx)}</b> <span>PV ${o.hp}/${o.maxHp}</span>${o.bleed ? ' <em>saigne</em>' : ''}<br>${o.order ? `Ordre : <b>${(ORDERS.find((q) => q.k === o.order) || ORDERS[0]).label.replace('…', '')}</b><small>${o.inn ? '' : ' · loin de la mêlée'} · retouchez : ses ordres</small>` : `<small>${o.inn ? 'Il se bat à vos côtés' : 'Il ne prend pas part au combat'}</small>`}`;
  } else {
    const k = o.risk || { opp: 0, watch: 0 };
    h = (!o.cells ? (o.ap > 0 ? 'Aucun chemin jusque-là' : 'Plus de points pour marcher') : `<b>${o.cells} case${o.cells > 1 ? 's' : ''}</b> · <b>${o.cost} PA</b>${o.done ? '' : ` <em>sur ${o.all}</em>`}`)
      + (k.opp ? `<br><em>⚠ ${k.opp} coup${k.opp > 1 ? 's' : ''} gratuit${k.opp > 1 ? 's' : ''} : vous quittez le contact</em>` : '') + (k.watch ? `<br><em>⚠ ${k.watch} ennemi${k.watch > 1 ? 's vous guettent' : ' vous guette'}</em>` : '') + wait;
  }
  U.aim.innerHTML = h; U.aim.classList.add('on');
  const w = U.aim.offsetWidth / 2 + 8, x = Math.max(w, Math.min(innerWidth - w, r.left + r.width / 2)), P = app.hud.apx && app.hud.apx.box.getBoundingClientRect(), low = P && P.width && x + w > P.left && x - w < P.right ? P.top - 4 : innerHeight - 8, y = Math.max(U.aim.offsetHeight + 8, Math.min(low, r.top - 8)); // la bulle ne sort jamais de l'écran, ni ne couvre les points d'action
  U.aim.style.transform = `translate(${x | 0}px,${y | 0}px) translate(-50%,-100%)`; U.aimNew = true;
  return o;
}
