// www/src/sf_ui.js — Le Souffle, 8 : ce qu'on en voit à l'écran. Rien au-dessus des têtes : le corps parle, l'écran murmure.
//   jetons     un par combattant, sauf le héros debout (son portrait et son élan le disent déjà) ; dessous, ce qu'il en a compris
//              (« Attaque », « Fort »… en rouge s'il vient sur lui), et rien tant qu'il n'a rien compris ; toucher un jeton ennemi le vise ;
//   phrase     ce que trahit le corps de la cible (sf_read.tellOf), le temps de la lecture, et la réponse que le héros en tire (→ Parer) ;
//   élan       cinq losanges à la place des points d'action : or quand il monte, rouge quand il manque ; au quatrième, le coup décisif ;
//   anneau     il se referme sur le gros bouton : toucher quand il le rejoint (appui facultatif, réglage « Appui au contact ») ;
//   voile      les bords s'assombrissent pendant que le monde retient son souffle.
import { getNpc } from './state.js';
import { MOVES } from './sf_moves.js';
import { elanOf, elanWord, ELAN } from './sf_mods.js';
import { isThreat } from './sf_read.js';
import { sfPress } from './sf_flow.js';
import { bandPlan } from './sf_band.js';
import { loreFr } from './sf_world.js';
import { isDown } from './combat_body.js';
import { spellLine } from './spell_say.js';
import { SPELLS } from './spells.js';

const N = {}, el = (tag, cls, p, txt) => { const e = document.createElement(tag); e.className = cls; if (txt != null) e.textContent = txt; if (p) p.appendChild(e); return e; };
const SHORT = { quick: 'Vif', strike: 'Franc', heavy: 'Fort', final: 'Décisif', feint: 'Feinte', shove: 'Bouscule', guard: 'Garde', dodge: 'Esquive', shoot: 'Tire', cast: 'Sort', talk: 'Parle', care: 'Se soigne', move: 'Approche', flee: 'S\'enfuit', wait: 'Attend', purse: 'Jette sa bourse', bind: 'Ligote', soothe: 'Apaise', help: 'Appelle' };
const FAM = { att: 'Attaque', def: 'Se garde', pas: 'Bouge', voix: 'Parle', soin: 'Se soigne', rien: 'Attend' };
const moveFr = (a) => (a.k === 'cast' && SPELLS[a.sp] ? SPELLS[a.sp].fr : MOVES[a.k].fr);
export const readWord = (r) => (!r || r.lvl < 1 ? '?' : r.lvl > 1 ? (r.k === 'cast' && r.sp ? SPELLS[r.sp].fr : SHORT[r.k] || MOVES[r.k].fr) : FAM[r.fam] || '?');
const CSS = `.sf-hush{position:fixed;inset:0;pointer-events:none;opacity:0;transition:opacity .35s;background:radial-gradient(ellipse at 50% 52%,rgba(0,0,0,0) 42%,rgba(6,4,10,.34) 74%,rgba(4,2,8,.66) 100%)}.sf-hush.on{opacity:1}
#hud.sf .apb,#hud.sf .th-c,#hud.sf .vx-r i,#hud.sf .th-fin{display:none!important}#hud.sf.in-combat .th-b.th-sat{width:52px!important;height:52px!important}#hud.sf.in-combat .th-all{--a:112.5deg}#hud.sf.in-combat .th-l{font-size:11.5px}
#hud.sf .cbt-chip{padding-bottom:2px}.sf-r{display:block;font:italic 10px/1.25 Georgia,serif;color:#b8ab92;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sf-r.hot{color:#ff8a70}.sf-r.sure{font-style:normal;font-weight:bold}.sf-r.sure.cold{color:#8cc0f0}
#hud.sf .cbt-chip.foe{pointer-events:auto}#hud.sf .cbt-chip.sel{box-shadow:0 0 0 1px var(--gold-hi),0 0 9px rgba(240,192,96,.45)}
.sf-tell{position:absolute;top:calc(var(--pad-t) + 50px);left:50%;transform:translateX(-50%);max-width:min(60vw,470px);text-align:center;font:italic 14px/1.3 Georgia,serif;color:#efe4cc;text-shadow:0 1px 2px #000,0 0 7px #000,0 0 3px #000;opacity:0;transition:opacity .3s;pointer-events:none}.sf-tell.on{opacity:.96}.cbt-banner.on~.sf-tell{opacity:0}.sf-tell b{font-style:normal;font-weight:normal;color:var(--gold-hi)}
.sf-el{position:absolute;right:calc(var(--pad-r) + 246px);bottom:calc(var(--pad-b) - 4px);display:none;flex-direction:column;align-items:center;gap:4px;pointer-events:none}#hud.sf.in-combat .sf-el{display:flex}.sf-el i{display:inline-block;width:9px;height:9px;margin:0 4px;transform:rotate(45deg);border:1px solid rgba(201,164,92,.55);background:rgba(8,6,5,.6);transition:background .25s,border-color .25s}
.sf-el i.up{background:linear-gradient(135deg,var(--gold-hi),#b07a2a);border-color:#f7e2b0}.sf-el i.dn{background:linear-gradient(135deg,#ff8a70,#7a2018);border-color:#d8432c}.sf-el.full i.up{box-shadow:0 0 8px rgba(255,220,130,.9)}.sf-el i:nth-child(4){width:11px;height:11px}.sf-el small{font:11px Georgia,serif;color:#d8cbb0;text-shadow:0 1px 2px #000,0 0 4px #000}
.sf-ring{position:absolute;inset:-3px;border-radius:50%;border:2px solid rgba(240,210,138,.75);opacity:0;pointer-events:none}.sf-ring.on{opacity:1}.sf-ring.now{border-color:#fff3c8;border-width:3px;box-shadow:0 0 12px rgba(255,226,150,.9)}
.sf-pop{position:absolute;right:20px;bottom:104px;font:bold 14px Georgia,serif;color:var(--gold-hi);text-shadow:0 1px 2px #000,0 0 6px #000;opacity:0;transition:opacity .2s;pointer-events:none}.sf-pop.on{opacity:1}
#hud.sf .th-b.lit{border-color:#f7e2b0;box-shadow:0 0 0 1px #000,0 0 13px rgba(255,220,130,.75)}`;

function build(app, U) {
  const hud = app.hud, st = el('style', '', document.head); st.textContent = CSS; const B = (U.sf = { hush: el('div', 'sf-hush'), tell: el('div', 'sf-tell', U.root), gauge: el('div', 'sf-el', hud.root), pop: el('div', 'sf-pop', hud.cluster || hud.root), ring: null, key: '', tk: '', ek: '', popT: 0 });
  hud.root.insertBefore(B.hush, hud.root.firstChild); const row = el('span', '', B.gauge); B.gems = Array.from({ length: ELAN.max }, () => el('i', '', row)); B.word = el('small', '', B.gauge); B.gauge.setAttribute('role', 'status');
  if (hud.th && hud.th.main) B.ring = el('u', 'sf-ring', hud.th.main);
  U.init.addEventListener('pointerdown', (e) => { const c = e.target.closest && e.target.closest('.cbt-chip.foe'), F = app.cflow; if (!c || !F || !app.state.combat || !app.state.combat.sfm) return; e.stopPropagation(); F.aim = +c.dataset.i; if (app.tac) app.tac.t = 0; B.key = ''; });
  return B;
}

// Jetons des combattants : le héros, ceux qui viennent sur lui, les autres, les siens. H : { name, side } de ui_combat.js.
drawBreathUi.chips = (app, U, s, cb, H) => {
  const B = U.sf || build(app, U), br = cb.br, me = s.playerIdx, sel = app.tac ? app.tac.tg : -1, L = []; let key = (br && br.n) + ':' + (br && br.ph) + sel;
  for (let k = 0; k < cb.n; k++) { const i = cb.slots[k], n = getNpc(s, i, N), up = n.bitFlags & 1; if ((!up && !isDown(s, i)) || (i === me && up)) continue; const r = br && br.rd && br.rd[i]; key += ',' + i + ':' + n.hp + (up ? '' : 'd') + elanOf(s, i); L.push([i === me ? 0 : H.side(s, i) === 'foe' ? (r && r.on === me ? 1 : 2) : 3, i]); }
  if (key === B.key) return; B.key = key; L.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const more = L.length - 7; if (more > 0) L.length = 7;
  U.init.innerHTML = L.map(([o, i]) => { const n = getNpc(s, i, N), dn = isDown(s, i), r = br && br.rd && br.rd[i], a = br && br.A && br.A[i], play = br && br.ph !== 'read';
    const mine = r && (r.on === me || i === sel), w0 = dn || i === me ? '' : play ? (mine && a && br.ph === 'play' ? (a.k === 'cast' ? moveFr(a) : SHORT[a.k]) : '') : readWord(r), w = !w0 || w0 === '?' ? '\u00a0' : w0, hot = r && r.on === me && isThreat(r); // pendant l'action : seulement qui vient sur lui, ou sa cible
    return `<div class="cbt-chip ${H.side(s, i)}${dn ? ' down' : ''}${i === sel ? ' sel' : ''}" data-i="${i}"><b>${dn ? `À terre · ${cb.down[i]}` : H.name(s, i)}</b><i style="width:${dn ? 0 : Math.round(100 * n.hp / Math.max(1, n.maxHp))}%"></i><span class="sf-r${hot ? ' hot' : ' cold'}${r && r.lvl > 1 ? ' sure' : ''}">${w}</span></div>`; }).join('') + (more > 0 ? `<span class="cbt-round">+${more}</span>` : '');
};
// Couleur du cercle au sol : rouge vif, il vient sur le héros ; bleu, il se garde ; 0, rien de compris (ui_combat.drawRings).
drawBreathUi.tone = (s, i) => { const br = s.combat && s.combat.br, r = br && br.ph === 'read' && br.rd[i]; return !r || r.mate || r.lvl < 1 ? 0 : r.on === s.playerIdx && isThreat(r) ? 0xff3a1c : r.fam === 'def' ? 0x86a8c8 : 0; };

export function drawBreathUi(app, dt, F, U, H) {
  const s = app.state, cb = s.combat, on = !!(cb && cb.sfm), B = U.sf || (on ? build(app, U) : null); if (!B) return; app.hud.root.classList.toggle('sf', on);
  const br = on && cb.br, read = !!br && br.ph === 'read' && F.phase === 'play', me = s.playerIdx; B.hush.classList.toggle('on', read);
  if ((B.popT -= dt) <= 0) B.pop.classList.remove('on'); if (!on) { B.tell.classList.remove('on'); if (B.ring) B.ring.classList.remove('on'); B.key = ''; return; }
  const tg = app.tac ? app.tac.tg : -1, r = read && tg >= 0 ? br.rd[tg] : null, lit = r && app.tac.list && app.tac.list.find((a) => (a.lit || a.now) && !a.off), tk = r ? br.n + ':' + tg + (lit ? lit.key : '') : ''; // la phrase de la cible, et la réponse qu'elle appelle
  if (tk !== B.tk) { B.tk = tk; if (r) { const g = bandPlan.say(s); B.tell.innerHTML = (g ? `<b>${g}</b><br>` : '') + (r.tell ? `<b>${H.name(s, tg)}.</b> ${r.tell}` : `<b>${H.name(s, tg)}.</b> Vous n'avez rien vu venir.`) + (lit ? ` <b>→\u00a0${lit.label}</b>` : ''); } B.tell.classList.toggle('on', !!r); }
  const e = elanOf(s, me), ek = String(e); if (ek !== B.ek) { B.ek = ek; B.gems.forEach((g, i) => { g.className = i < Math.abs(e) ? (e > 0 ? 'up' : 'dn') : ''; }); B.word.textContent = e >= ELAN.fin ? 'Coup décisif' : elanWord(e); B.gauge.classList.toggle('full', e >= ELAN.fin); }
  if (B.ring) { const l = s.settings.sfRing === false ? -1 : sfPress.left(app), show = l >= 0 && l < 0.75; B.ring.classList.toggle('on', show); if (show) { B.ring.style.scale = (1 + l * 1.7).toFixed(3); B.ring.classList.toggle('now', l <= 0.24); } }
}
const pop = (app, txt) => { const U = app.cui, B = U && U.sf; if (!B) return; B.pop.textContent = txt; B.pop.classList.add('on'); B.popT = 0.9; };

const KNOWS = { quick: 'il attend votre coup vif', strike: 'il attend votre coup franc', heavy: 'il attend votre grand coup', guard: 'il sait que vous parez', dodge: 'il sait que vous esquivez', feint: 'il guette vos feintes', shove: 'il se méfie de votre épaule' };
// Les mots du journal, et ce que l'écran répond aux événements du Souffle.
const GROUNDED = { gfeign: ['Vous ne respirez plus. Ils y croient', 'Un frisson vous trahit'], gcrawl: ['Vous rampez hors de leur portée', 'Rien où ramper'], gbeg: ['Vous implorez', 'Vous implorez'], gkick: ['Vous ruez, et vous voilà debout', 'Vous retombez : c\'est fini'] };
export function breathLine(s, e, A, me) {
  const you = (i, a, b) => `${A(i)} ${me(i) ? a : b}`, of = (i) => (me(i) ? 'vous' : A(i));
  if (e.t === 'sf_cut') return [me(e.a) ? 'me' : me(e.d) ? 'foe' : 'dim', `${you(e.a, 'coupez', 'coupe')} ${me(e.d) ? 'votre geste' : 'le geste de ' + A(e.d)}`];
  if (e.t === 'sf_clash') return [me(e.a) ? 'me' : 'dim', `Les fers se croisent : ${me(e.a) ? 'vous passez' : A(e.a) + ' passe'}`];
  if (e.t === 'sf_dodge') return [me(e.idx) ? 'me' : 'dim', `${you(e.idx, 'esquivez', 'esquive')} ${e.x >= 0 ? 'et prend le flanc'.replace('prend', me(e.idx) ? 'prenez' : 'prend') : ''}`.trim()];
  if (e.t === 'sf_break') return [me(e.a) ? 'me' : 'dim', `La garde ${me(e.d) ? 'que vous teniez' : 'de ' + A(e.d)} ne tient pas`];
  if (e.t === 'sf_rip') return [me(e.a) ? 'me' : 'foe', `${you(e.a, 'ripostez', 'riposte')}`];
  if (e.t === 'sf_pair') return ['ally', `${A(e.a)} et ${of(e.b)}, à deux sur ${of(e.d)}`]; if (e.t === 'sf_sweep') return ['dim', `Le geste emporte aussi ${of(e.d)}`];
  if (e.t === 'sf_swap') return [me(e.idx) ? 'me' : 'dim', `${you(e.idx, 'changez', 'change')} d'arme`]; if (e.t === 'sf_ground') return [me(e.idx) ? (e.ok ? 'me' : 'foe') : 'dim', GROUNDED[e.k][e.ok ? 0 : 1]]; if (e.t === 'sf_lead') return ['ally', `${A(e.d)} tombe : les siens vacillent`]; if (e.t === 'sf_know') return ['foe', `${A(e.idx)} vous connaît : ${KNOWS[e.k] || 'il a vu votre main'}`];
  if (e.t === 'sf_chase') return [me(e.d) ? 'foe' : 'dim', `${A(e.idx)} court après ${of(e.d)}`]; if (e.t === 'sf_away') return ['me', e.fn > 1 ? 'Vous les semez enfin' : 'Vous leur échappez'];
  if (e.t === 'sf_purse') return [me(e.idx) ? 'me' : 'dim', `${you(e.idx, 'jetez', 'jette')} ${e.c} cuivre${e.c > 1 ? 's' : ''} par terre${e.by >= 0 ? ` : ${me(e.by) ? 'vous les ramassez' : A(e.by) + ' se baisse'}` : ', personne n\'en veut'}`];
  if (e.t === 'bound') return [me(e.by) ? 'me' : 'dim', `${you(e.by, 'liez', 'lie')} ${me(e.idx) ? 'vos mains' : A(e.idx)}`]; if (e.t === 'sf_tame') return [e.k === 'no' ? 'dim' : 'me', { fed: `${A(e.d)} mange, et vous oublie`, calm: `${A(e.d)} baisse les yeux et s'écarte`, tamed: `${A(e.d)} se range à vos côtés`, no: `${A(e.d)} n'écoute rien` }[e.k] || ''];
  if (e.t === 'sf_crowd') return e.first || e.k < 0 ? [e.k > 0 ? 'me' : 'foe', e.k > 0 ? 'La foule est avec vous' : 'La foule gronde contre vous'] : null; if (e.t === 'sf_part') return ['dim', `${A(e.d)} baisse les bras`];
  if (e.t === 'sf_help' && me(e.idx)) return ['me', e.n ? 'Votre cri porte : on vient' : 'Votre cri se perd']; if (e.t === 'sf_bet') return ['dim', e.k === 'on' ? `On parie : ${e.c} cuivres` : `${A(e.a)} empoche ses ${e.c} cuivres de pari`];
  if (e.t === 'sf_crash') return [me(e.by) ? 'me' : 'dim', `${e.d >= 0 ? A(e.d) + ' renverse' : A(e.by) + ' fait voler'} ${e.le || 'le décor'}${e.el === 'fire' ? ' : les braises se répandent' : e.el === 'water' ? ' : l\'eau se répand' : ''}`];
  if (e.t === 'sf_learn') return ['ally', e.k > 2 ? `Vous lisez ce style à livre ouvert (${loreFr(e.style)})` : e.k > 1 ? `Ce style vous est familier (${loreFr(e.style)})` : `Vous commencez à lire ce style (${loreFr(e.style)})`]; return spellLine(s, e, A, me);
}
export function feedBreathUi(app, ev) { for (const e of ev) if (e.t === 'sf_press' && e.p) pop(app, e.p > 1 ? 'Parfait' : 'Juste'); else if (e.t === 'sf_cut' && e.a === app.state.playerIdx) pop(app, 'Devancé !'); }
export const breathOpening = (s, P, name) => { const me = s.playerIdx, sur = (P && P.sur) || []; if (sur.includes(me)) return ['Embuscade !', `${name(P.by >= 0 ? P.by : P.first)} vous a surpris : vous ne lirez rien de ce premier souffle.`]; return sur.length ? ['Pris sur le vif !', 'Son premier geste partira en retard.'] : ['Combat !', '']; };
