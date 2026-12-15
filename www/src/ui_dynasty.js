// www/src/ui_dynasty.js — La mort du héros n'est pas la fin de la partie (côté rendu). Le monde se fige et s'assombrit sur la dépouille ;
// à gauche l'épitaphe et la lignée, à droite ceux qui peuvent reprendre le flambeau : conjoint, enfant, apprenti, compagnon fidèle, chacun
// tel qu'il est (son niveau, son corps, ses poches), ou un inconnu qui arrive dans le même royaume. Un choix au pouce, un fondu, et le
// jeu reprend dans la peau de l'autre. La mort est écrite aussitôt dans la sauvegarde : on ne revient pas en arrière.
import { getNpc } from './state.js';
import { bury, heirs, succeed, newSurvivor, lineage, epitaph, TIES } from './dynasty.js';
import { cleanHero, randomName } from './hero_start.js';
import { saveLocalTlv } from './save.js';
import { refreshPlayerMesh } from './ui_inventory.js';
import { revealFog } from './explore.js';
import { fadeTransition } from './gfx_camera.js';
import { playWakeUp } from './anim3d.js';
import { hapticTap } from './native_bridge.js';

const N = {};
const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const CSS = `.dy{position:fixed;inset:0;z-index:60;display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:18px;align-items:center;
padding:calc(14px + var(--sat)) calc(22px + var(--sar)) calc(14px + var(--sab)) calc(22px + var(--sal));color:var(--enc-text);
background:radial-gradient(ellipse at 50% 55%,rgba(0,0,0,.55) 0%,rgba(0,0,0,.93) 75%);opacity:0;transition:opacity 1.6s}.dy.on{opacity:1}
.dy-l{text-align:center;min-width:0}.dy-l small{display:block;color:var(--enc-dim);font-variant:small-caps;letter-spacing:.3em;font-size:13px}
.dy-l b{display:block;font-weight:normal;font-variant:small-caps;letter-spacing:.14em;font-size:clamp(28px,6vw,44px);color:#f0d9a8;text-shadow:0 0 18px rgba(201,135,58,.35);margin:2px 0 6px}
.dy-l p{margin:0 0 10px;font-style:italic}.dy-line{max-height:30vh;overflow-y:auto;touch-action:pan-y;font-size:12px;color:var(--enc-dim);line-height:1.5;border-top:1px solid var(--enc-border);padding-top:8px}
.dy-line i{display:block;font-style:normal}.dy-line i:last-child{color:var(--enc-text)}
.dy-r{display:flex;flex-direction:column;gap:7px;min-width:0;max-height:100%;overflow-y:auto;touch-action:pan-y}
.dy-r h3{margin:0 0 2px;font-weight:normal;font-variant:small-caps;letter-spacing:.12em;font-size:16px;color:var(--gold-hi)}
.dy-c{display:grid;grid-template-columns:auto 1fr;column-gap:10px;text-align:left;padding:8px 12px;min-height:52px;align-items:center}
.dy-c em{grid-row:1/3;font-style:normal;font-variant:small-caps;letter-spacing:.08em;color:var(--enc-accent);font-size:13px;min-width:74px}
.dy-c b{font-weight:normal;font-size:16px}.dy-c span{font-size:11.5px;color:var(--enc-dim);line-height:1.25}
.dy-c.new{border-style:dashed}.dy-f{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.dy-f input{flex:1;min-width:90px;font:16px Georgia,serif;color:var(--enc-text);background:#15110f;border:1px solid var(--enc-border);border-radius:6px;padding:8px 10px;min-height:44px;-webkit-user-select:text;user-select:text}
.dy-f button.on{border-color:var(--enc-accent);color:#f6dfae}.dy-go{border-color:var(--enc-accent)}`;
const WHAT = { spouse: 'Reprend le fief et la route. La bourse et le sac sont restés sur la dépouille.', child: 'Porte le nom et hérite du fief. Tout reste à prouver.',
  apprentice: 'Connaît le fief et ses gens. Hérite des terres.', companion: 'Ramasse le flambeau là où il est tombé.',
  stranger: 'Arrive dans le même royaume, les mains vides. Le monde, lui, se souvient.' };

function finish(app, el, r) { // fondu : on rouvre les yeux dans la peau de l'autre
  if (!r || !r.ok) return false;
  const s = app.state;
  fadeTransition(() => {
    if (app.buildMeshes) app.buildMeshes();
    const m = refreshPlayerMesh(app); if (m) playWakeUp(m);
    const p = getNpc(s, s.playerIdx, N); revealFog(s, p.gridX, p.gridY, 10);
    if (app.ctx) app.ctx.needsResync = true;
    Object.assign(app, { dead: false, move: null, acc: 0, last: performance.now() });
    el.remove(); saveLocalTlv(s).catch(() => {});
  }, '#000', 900);
  return true;
}

function stranger(app, el, box, dead) { // l'inconnu : un nom, un corps, et la route
  const s = app.state, hero = { name: '', sex: 0 }; let salt = (s.tick ^ s.day * 97) >>> 0;
  box.textContent = ''; h('h3', '', box, 'Un inconnu sur la route');
  const f = h('div', 'dy-f', box), name = h('input', '', f), dice = h('button', '', f, '⚄');
  Object.assign(name, { type: 'text', maxLength: 16, placeholder: 'Son nom', autocomplete: 'off', spellcheck: false });
  const sex = ['Homme', 'Femme'].map((t, i) => { const b = h('button', i ? '' : 'on', f, t); b.onclick = () => { hero.sex = i; sex.forEach((q, j) => q.classList.toggle('on', j === i)); }; return b; });
  name.oninput = () => { hero.name = name.value; };
  dice.onclick = () => { salt = (salt + 1) >>> 0; hero.name = name.value = randomName(hero.sex, salt); };
  const go = h('button', 'dy-c dy-go', box); h('em', '', go, 'Vagabond'); h('b', '', go, 'Prendre la route'); h('span', '', go, WHAT.stranger);
  go.onclick = () => { go.disabled = true; const c = cleanHero(Object.assign(hero, { skin: salt % 6, hair: ['short', 'long', 'wild', 'pony'][salt % 4], hairCol: salt % 9, beard: salt % 2 ? 'short' : 'none' }), salt); if (!finish(app, el, newSurvivor(s, c, dead))) go.disabled = false; };
}

// Le héros vient de mourir (ev = événement 'death') ou la partie a été rouverte sur sa dépouille (ev nul). Retourne la notice du mort.
export function openSuccession(app, ev) {
  const s = app.state, dead = s.playerIdx;
  if (app.dead || dead < 0) return null;
  const rec = bury(s, dead, ev);
  Object.assign(app, { dead: true, move: null }); hapticTap('heavy');
  saveLocalTlv(s).catch(() => {}); // la mort est écrite
  if (typeof document === 'undefined') return rec;
  if (!document.getElementById('dy-css')) { const st = h('style', '', document.head, CSS); st.id = 'dy-css'; }
  const el = h('div', 'dy', document.body), L = h('div', 'dy-l', el), R = h('div', 'dy-r', el), line = lineage(s);
  h('small', '', L, 'Ci-gît'); h('b', '', L, rec.n); h('p', '', L, `Mort ${rec.w}, au jour ${rec.d} de l'an ${rec.yr}.`);
  const ln = h('div', 'dy-line', L); for (const t of line) h('i', '', ln, t);
  h('h3', '', R, 'Qui reprend le flambeau ?');
  for (const c of heirs(s, dead).slice(0, 4)) {
    const b = h('button', 'dy-c', R); h('em', '', b, TIES[c.tie][0]); h('b', '', b, `${c.name} · niveau ${c.level}`); h('span', '', b, WHAT[c.tie]);
    b.onclick = () => { b.disabled = true; if (!finish(app, el, succeed(s, dead, c.idx, c.tie))) b.disabled = false; };
  }
  const nb = h('button', 'dy-c new', R); h('em', '', nb, TIES.stranger[0]); h('b', '', nb, 'Un nouveau venu'); h('span', '', nb, WHAT.stranger);
  nb.onclick = () => stranger(app, el, R, dead);
  requestAnimationFrame(() => el.classList.add('on'));
  return rec;
}
openSuccession.epitaph = epitaph;
