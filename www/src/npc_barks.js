// www/src/npc_barks.js — Répliques ambiantes des PNJ (barks façon Gothic) : salut au passage selon rôle / heure / météo,
// grognements des bandits, bavardages au coin du feu, ronflements. Bulles DOM (pool de 6) qui suivent la tête du PNJ : une bulle à pointe, le
// prénom en tête s'il est connu (ui_plate.js), rien pour un inconnu. Le temps de lire, l'ordre et l'habit : bark_read.js ; la place : bark_spot.js.
import * as THREE from '../vendor/three.module.min.js';
import { plateOf, sideClass, idxOfMesh } from './ui_plate.js';
import { caught } from './listen.js';
import { SPOT, barkSpots } from './bark_spot.js';
import { READ, readTime, takeSlot, turnOf, showable, dressOf, glue } from './bark_read.js'; import { MATH_CAPS } from './data_world.js'; import { getNpc } from './state.js';

const GREET = {
  smith: ['Pas le temps, j\'ai trois lames à finir pour la milice.', 'Si tu casses ton arme, tu sais où me trouver.', 'Le fer de la mine est plein de scories, ces temps-ci.'],
  farmer: ['Les corbeaux ont encore pillé les semis.', 'Encore une saison comme ça et on mange l\'écorce.', 'Tu viens aider ? Non ? Alors pousse-toi.'],
  guard: ['Je t\'ai à l\'œil, étranger.', 'Pas d\'histoires dans le hameau.', 'Circule.'],
  merchant: ['Approche, j\'ai ce qu\'il te faut… si tu as le cuivre.', 'Du sel, des peaux, de l\'huile de lampe !', 'Les routes sont pas sûres, les prix montent.'],
  beggar: ['Une pièce, voyageur ? Rien qu\'une…', 'Les dieux te le rendront… peut-être.', 'J\'avais une ferme, avant.'],
  priest: ['Que la flamme te garde.', 'Les morts ne dorment pas bien, par ici.', 'Prie avant de prendre la route.'],
  scholar: ['Fascinant… non, pas toi. Ce grimoire.', 'Ne touche à rien.'],
  scout: ['Des traces de loups au nord. Beaucoup.', 'Reste sur le sentier.'],
  hunter: ['Le gibier se fait rare.', 'Bonne peau, ce cerf. Tu en veux ?'],
  child: ['T\'as une vraie épée ?!', 'Maman dit de pas parler aux étrangers.', 'Tu joues avec nous ?'],
  bandit: ['T\'es perdu, toi ?', 'Encore un pas et t\'es mort.', 'Pose ta bourse et dégage.'],
  raider_bow: ['J\'ai une flèche avec ton nom dessus.', 'Fais demi-tour.'],
  cultist: ['Le Roi des Cendres voit tout.', 'Ta chair brûlera comme les autres.'],
  warlord: ['Ici, c\'est mon territoire.', 'Tu veux mourir aujourd\'hui ?'],
  any: ['Salut.', 'Hm.', 'Belle journée… pour l\'instant.', 'T\'es pas d\'ici, toi.']
};
const TIME = {
  morning: ['Le jour se lève…', 'Déjà debout ?'], evening: ['Bonsoir.', 'La nuit tombe, rentre pas trop tard.'],
  night: ['Qui va là ?!', 'Il est tard pour traîner dehors.', 'Montre ton visage !'], rain: ['Saleté de pluie.', 'Tout est trempé…'],
  snow: ['Ce froid me ronge les os.', 'Encore de la neige…'], sleep: ['Zzz…', 'Mmh… laisse-moi dormir…']
};
const CHAT = [ // bavardages entre PNJ au coin du feu (2 répliques qui s'enchaînent)
  ['T\'as vu le prix du pain ?', 'M\'en parle pas. Le bailli se sert avant nous.'], ['Il paraît qu\'une crypte s\'est ouverte.', 'J\'irai pas. Personne y va.'],
  ['Les loups ont pris deux brebis.', 'Faudrait monter une battue.'], ['Encore une dîme pour le Roi des Cendres…', 'Parle moins fort, idiot.'],
  ['Ma femme veut qu\'on parte vers le sud.', 'Le sud ? Y a que des bandits.'], ['Tu crois qu\'il va neiger ?', 'Mon genou dit oui.'],
  ['La forge a tourné toute la nuit.', 'La milice s\'arme. Ça sent pas bon.'], ['T\'as entendu les cloches hier ?', 'C\'était pour le vieux Hal.']
];
const MOOD = { // humeur du moment (needs.js) : la faim, le froid, la fatigue et le moral s'entendent
  hungry: ['J\'ai le ventre creux…', 'Si t\'as un quignon de pain, je dis pas non.', 'On saute des repas, ces temps-ci.'],
  cold: ['J\'ai les doigts gelés.', 'Vivement le feu.'], tired: ['Je tiens plus debout.', 'Quelle journée…'],
  glad: ['Belle journée, pas vrai ?', 'Ça va plutôt bien, ma foi.'], low: ['Laisse-moi.', 'À quoi bon…']
};
const TONE = { // opinion du joueur (npc_bonds.js)
  warm: ['Content de te voir !', 'Te voilà ! Le bourg te doit une fière chandelle.', 'Si t\'as besoin, tu demandes.'],
  cold: ['On sait ce que t\'as fait.', 'T\'approche pas trop.', 'Les gens parlent de toi. Pas en bien.'],
  fear: ['Pitié, me fais pas de mal !', 'Je… je veux pas d\'ennuis.', 'Va-t\'en… s\'il te plaît.']
};
const ALARM = { // réactions (npc_react.js)
  beast: ['Au loup ! Au loup !', 'Une bête ! Rentrez tous !', 'Aux abris !'], bandit: ['Des brigands !', 'La garde ! La garde !', 'Ils arrivent ! Fuyez !'],
  guard: ['Aux armes !', 'Halte, vermine !', 'Pour le bourg !'], guard_beast: ['Arrière, sale bête !', 'Elle est à moi !', 'Restez derrière !'],
  rout: ['Le chef est mort ! Fuyez !', 'Sauve qui peut !', 'J\'y laisserai pas ma peau !'], mourn: ['Non… pas toi…', 'Que la flamme te garde.', '…'],
  gift: ['Tiens, pour la route.', 'Prends, tu l\'as bien mérité.'], growl: ['Grrr…', 'Rrrh…'], yelp: ['Kaï ! Kaï !', 'Aouh…'], child: ['Maman !', 'J\'ai peur !'],
  ally: ['On m\'attaque !', 'À moi !', 'Par ici, vite !'], ally_engage: ['Je m\'en occupe !', 'Reste derrière moi !', 'Celui-là est pour moi !'], // recrues (npc_react.cover)
  dread: ['C\'est lui… rentrez !', 'Fermez les volets !', 'Ne le regardez pas.'], // bourg terrorisé (ashes.js)
  feud: ['À la garde ! À l\'assassin !', 'Tu vas le payer !', 'Halte, criminel !'], ally_heal: ['Tiens bon, je te panse.', 'Ne bouge pas.'], squad_join: ['J\'arrive !', 'Tenez bon !', 'Me voilà !'], squad_back: ['Je te couvre.', 'Je suis là.'], kin_join: ['Par ici, vous autres !', 'Ils sont là !', 'À la curée !'] // rancune (relations.js), soin (fight_ai.js)
};
const BOND = { // bavardages selon le lien (npc_bonds.bondOf)
  kin: [['T\'as rentré le bois ?', 'Oui, oui. Comme hier.'], ['Les petits dorment ?', 'Enfin. Parle bas.'], ['On tiendra l\'hiver ?', 'On a toujours tenu.']],
  rival: [['Ta clôture mord sur mon champ.', 'C\'est ton champ qui a rétréci.'], ['Encore toi.', 'Le feu est à tout le monde.'], ['Tu me dois trois cuivres.', 'Dans tes rêves.']],
  friend: [['Je t\'ai gardé une part.', 'T\'es un frère.'], ['Tu te souviens de la crue ?', 'Comme si c\'était hier.']]
};
const _v = new THREE.Vector3(), SLOTS = 6;

const pick = (a, h) => a[(h >>> 0) % a.length];

// Réplique quand le joueur s'approche. ctx : { role, act, hour, weather, hostile, h } -> texte.
export function pickBark(c) {
  if (c.act === 'sleep') return pick(TIME.sleep, c.h);
  if (c.tone === 'fear' && !c.hostile) return pick(TONE.fear, c.h);
  const pool = [...(GREET[c.role] || GREET.any)];
  if (!c.hostile && TONE[c.tone]) pool.push(...TONE[c.tone], ...TONE[c.tone], ...TONE[c.tone]);
  if (!c.hostile && MOOD[c.mood] && c.role !== 'guard') pool.push(...MOOD[c.mood]);
  if (!c.hostile) {
    if (c.hour >= 5 && c.hour < 9) pool.push(...TIME.morning);
    if (c.hour >= 19 && c.hour < 22) pool.push(...TIME.evening);
    if ((c.hour >= 22 || c.hour < 5) && (c.role === 'guard' || c.act === 'watch')) pool.push(...TIME.night, ...TIME.night);
    if (c.weather === 2 || c.weather === 3) pool.push(...TIME.rain);
    if (c.weather === 4) pool.push(...TIME.snow);
  }
  return pick(pool, c.h);
}
pickBark.chat = (h, bond) => { const b = BOND[bond]; return b && (h >>> 3) % 3 ? b[(h >>> 0) % b.length] : CHAT[(h >>> 0) % CHAT.length]; }; // lien connu : 2 fois sur 3 une réplique qui lui ressemble
pickBark.alarm = (kind, h) => pick(ALARM[kind] || ALARM.beast, h);

export function createBarks(ctx) {
  if (typeof document === 'undefined') return null;
  const layer = document.createElement('div');
  layer.className = 'enc-barks';
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:3;padding:0 var(--sar) 0 var(--sal)'; // les marges de l'encoche, relues par stepBarks.hud
  document.body.appendChild(layer);
  const slots = [];
  for (let i = 0; i < SLOTS; i++) { // la bulle et sa pointe ; le prénom, puis la parole (ui_book.css .bark)
    const d = document.createElement('div'); d.className = 'bark'; d.innerHTML = '<div class="bk-w"><div class="bk-c"><b class="bk-n"></b><span class="bk-t"></span></div><i class="bk-l"></i></div>';
    const w = d.firstChild, c = w.firstChild; layer.appendChild(d); slots.push({ d, w, n: c.firstChild, t: c.lastChild, l: w.lastChild, mesh: null, idx: -1, tg: false, life: 0, text: '', q: [] });
  }
  const b = { ctx, layer, slots, t: 0, s: null, tg: -1, tk: -1, pad: [SPOT.edge, SPOT.edge], step: (dt) => stepBarks(b, dt) }; return (ctx.barks = b);
}

// Bulle au-dessus de la tête du mesh. S'il parle déjà, la suite attend que sa phrase soit lue (bark_read.turnOf). hostile : liseré rouge ; 'cry' : un
// cri d'alarme, qui passe devant comme une menace, sans le rouge. Le héros n'en lit que ce qu'il entend (listen.caught : mur, distance, sommeil) ;
// to : l'habitant à qui il parle, il faut alors l'écouter ; showBark.HEARD : entre habitants, déjà jugé (low : il n'en saisit que des bribes) ;
// by : dit à un autre que le héros, mais assez fort pour lui parvenir (l'habit seul change).
export function showBark(b, mesh, text, hostile = false, wait = 0, to = -1, low = false, by) { // wait (s) : la parole vient plus tard (riposte au combat, cine_beats)
  if (!b || !mesh || !text) return;
  if (wait > 0) { (b.later || (b.later = [])).push({ mesh, text, hostile, wait, to, low, by }); return; }
  const idx = idxOfMesh(mesh), me = b.s ? b.s.playerIdx : -1;
  if (b.hush && b.hush[3] && to !== showBark.HEARD && !(me >= 0 && (to === me || idx === me)) && !hostile && Math.hypot(mesh.position.x - b.hush[0], mesh.position.z - b.hush[1]) < b.hush[2]) return; // autour d'une assemblée, on se tait (moot_fx.js) : b.hush = [x, z, rayon] en mètres
  if (b.s && to !== showBark.HEARD) { const t = caught(b.s, idx, text, hostile, to); if (!t) return; low = t !== text; text = t; }
  if (mesh.userData.unseen) mesh.userData.call = Math.max(2.5, readTime(text)); // on l'interpelle dans son dos : il l'entend, donc il le voit (view_fx.js)
  const q = { mesh, idx, text, hot: !!hostile && hostile !== 'cry', cry: hostile === 'cry', by: idx !== me && (by ?? (to === showBark.HEARD || (to >= 0 && to !== me))), low: !!low, at: b.t, fi: !!(b.s && b.s.combat) };
  const s = b.slots.find((x) => x.mesh === mesh && x.life > 0), turn = s ? turnOf(s, q) : 'now', z = s && s.q[s.q.length - 1];
  if (turn === 'same') { s.life = Math.max(s.life, readTime(text) * READ.keep); if (!(mesh.userData.talkT > 0)) s.said = 0; } // il se répète : sa voix aussi
  else if (turn === 'wait') { if (z && z.at === q.at) s.q.pop(); s.q.push(q); if (s.q.length > READ.queue) s.q.shift(); } else open(b, s || b.slots[takeSlot(b.slots)], q);
}
showBark.HEARD = -2;
showBark.there = (m) => !!m && (m.visible || !!m.userData.unseen); // là, montré ou seulement hors de la vue du héros (view_fx.js) : à qui parle au héros ou crie, c'est l'oreille qui dit s'il est entendu (caught, hearing.js)

function open(b, s, q, rest = []) {
  const pl = plateOf(b.s, q.idx), same = s.mesh === q.mesh && s.life > 0; // le prénom ne s'affiche que si le héros le connaît (kin_know.js)
  s.life = readTime.among(q.text, b.slots.filter((x) => x !== s && x.life > 0 && x.on).map((x) => x.life)); Object.assign(s, q, { q: rest, age: 0, held: 0, tg: false, bw: 0, fit: 0, vis: 0, said: 0 }); if (q.tk) { const u = q.mesh.userData; u.talkT = Math.max(u.talkT || 0, 2.2); } // la voix et la bouche avec la bulle (audio_life.js)
  if (!same) { s.off = null; s.side = ''; s.on = 0; s.put = 0; } // la suite d'une phrase s'ouvre là où était la phrase
  s.t.textContent = glue(q.text); s.n.textContent = pl && pl.known ? pl.name : ''; s.n.className = 'bk-n ' + (pl ? sideClass(pl.side) : ''); s.n.hidden = false; s.d.className = dressOf(s);
  s.d.style.display = 'block'; s.d.style.opacity = '0'; // invisible tant qu'elle n'est pas posée sur sa tête ; taille mesurée à la première image
}
const shut = (s) => { s.life = 0; s.q = []; s.on = 0; s.mesh = null; s.d.style.display = 'none'; };
const able = (S, i, q) => { if (!S || !(i >= 0)) return true; const f = getNpc(S, i, N).bitFlags; return !!(f & FL.ALIVE) && (!S.combat || q.fi || q.hot || q.cry); }; // un mort ne finit pas sa phrase ; un combat qui éclate coupe la causerie

// Par image, APRÈS le dessin (render3d.renderFrame, ctx.after) : la tête et la caméra sont celles que l'on voit, la bulle n'a pas une image de retard.
export function stepBarks(b, dt) {
  if (!b) return; dt = Math.max(0, dt); b.t += dt; // la première image d'une partie peut porter un temps négatif
  if (b.later && b.later.length) for (let i = b.later.length - 1; i >= 0; i--) { const L = b.later[i]; if ((L.wait -= dt) <= 0) { b.later.splice(i, 1); showBark(b, L.mesh, L.text, L.hostile, 0, L.to, L.low, L.by); } }
  const hud = document.getElementById('hud'), photo = hud && hud.classList.contains('photo');
  b.layer.style.display = photo ? 'none' : 'block'; if (photo) { for (const s of b.slots) if (s.life > 0) shut(s); return; } // rien ne ressort d'un bloc à la sortie du mode photo
  const cam = b.ctx.camera, w = (b.ctx.vw || b.ctx.canvas.clientWidth), h = (b.ctx.vh || b.ctx.canvas.clientHeight), on = PLACED, tk = b.ctx.talkBody ? b.ctx.talkBody.idx : -1; on.length = 0;
  if (tk !== b.tk) { b.tk = tk; b.hbT = 0.05; for (const s of b.slots) if (tk >= 0 && s.life > 0 && s.idx === tk) { s.q = []; s.life = Math.min(s.life, READ.out); s.held = READ.hold; } } // le dialogue s'ouvre : ce qu'il disait en passant s'efface devant sa réplique
  for (const s of b.slots) {
    if (s.life <= 0) continue;
    const M = s.idx >= 0 && b.ctx.entityMeshes && b.ctx.entityMeshes.get(s.idx + 1); if (M && M !== s.mesh) { s.mesh = M; s.off = null; } // son corps a été refait : elle suit le nouveau
    while (s.q.length && (b.t - s.q[0].at > READ.stale || s.q[0].text === s.text || !able(b.s, s.idx, s.q[0]))) s.q.shift();
    for (const q of s.q) if (q.tk === undefined) q.tk = s.mesh.userData.talkT > 0; // elle a une voix : elle partira avec sa bulle
    if (s.q.length && turnOf(s, s.q[0]) === 'now') open(b, s, s.q[0], s.q.slice(1));
    if (s.on) s.age += dt; if (s.on || s.held >= READ.hold) s.life -= dt; else s.held += dt; // sans place à l'écran, elle n'use pas son temps tout de suite
    if (s.life <= 0 && s.q.length && s.mesh.visible) open(b, s, s.q[0], s.q.slice(1)); // sa phrase s'est usée sans être vue : la suite, elle, se dit encore
    if (s.life > 0 && !s.mesh.visible && s.mesh.userData.call > 0) { s.on = 0; continue; } if (s.life <= 0 || !s.mesh.visible) { shut(s); continue; } // call : il va paraître, sa parole l'attend
    const p = s.mesh.position, H = plateOf.head(s.mesh, _h), O = s.off || (s.off = { x: H.x - p.x, y: H.y - p.y, z: H.z - p.z }), a = Math.min(1, dt * 7); // elle suit le corps au pixel, et la tête sans trembler à chaque coup de marteau
    O.x += (H.x - p.x - O.x) * a; O.y += (H.y - p.y - O.y) * a; O.z += (H.z - p.z - O.z) * a;
    _v.set(p.x + O.x, p.y + O.y, p.z + O.z).project(cam); const x = (_v.x * 0.5 + 0.5) * w, y = (-_v.y * 0.5 + 0.5) * h; if (_v.z > 1) { s.on = 0; s.put = 0; s.vis = 0; s.d.style.opacity = '0'; continue; }
    _v.set(p.x + O.x, p.y + O.y - 0.34, p.z + O.z).project(cam);
    const tg = s.idx >= 0 && s.idx === b.tg; if (s.tg !== tg) { s.tg = tg; s.n.hidden = tg; s.bw = 0; } // la cible porte déjà son prénom (interact_fx) : la parole monte au-dessus
    if (!s.bw) size(s);
    s.hx = x; s.hy = y; s.hr = Math.max(3, ((-_v.y * 0.5 + 0.5) * h - y) / 2); s.up = tg && (s.n.textContent || !document.body.classList.contains('diorama')) ? 20 : 0; if (s.hx < -SPOT.off || s.hx > w + SPOT.off || s.hy < -SPOT.off || s.hy > h + SPOT.off) { s.on = 0; paint(b, s, dt, w, h); } else on.push(s); // hors de l'écran : elle ne prend la place de personne. Un inconnu n'a rien au-dessus de la tête (ui.css) : elle reste contre lui
  }
  if (!on.length) { b.hb = null; b.tbT = 0; return; } // les places de l'interface seront relues pour la prochaine parole
  for (const s of showable(on)) { s.on = 0; paint(b, s, dt, w, h); }
  for (const s of barkSpots(on, w, h, [b.ctx.tagBox, stepBarks.toast(b, hud, dt), b.ctx.sayBox, ...(b.ctx.hudBoxes || [b.ctx.hudSquad]), ...(b.ctx.slateBox || []), ...stepBarks.hud(b, dt)].filter(Boolean), b.pad)) paint(b, s, dt, w, h);
}
// La bulle serrée sur ses lignes : un texte coupé garderait sinon toute la largeur permise. Mesurée une fois par parole, puis elle éclot.
function size(s) {
  if (!s.fit) { s.w.classList.remove('in'); const st = s.t.style, r = document.createRange(); st.width = ''; st.maxWidth = glue.widthOf(s.text) + 'px'; r.selectNodeContents(s.t); const q = r.getBoundingClientRect().width; if (q > 0) st.width = Math.ceil(q) + 'px'; }
  s.bw = s.d.offsetWidth || 1; s.bh = s.d.offsetHeight; if (!s.fit) { s.fit = 1; s.w.classList.add('in'); }
}
// Posée à sa place : collée à la tête ; quand la place change (au-dessus, à côté), elle y glisse. Elle entre et sort en fondu ; sans place (sous la
// réplique d'un dialogue, ctx.sayBox, lue à chaque image : dlg_spot.js), elle s'efface trois fois plus vite.
function paint(b, s, dt, w, h) {
  const st = s.d.style; s.vis = Math.max(0, Math.min(1, s.vis + (s.on && s.life > READ.out ? dt / READ.in : -dt / READ.out * (s.on ? 1 : 3))));
  const wx = s.x, wy = s.y; if (s.on) { const k = s.put ? 1 - Math.exp(-dt * READ.glide) : 1; if (!s.put) s.gx = s.gy = 0; s.gx += (s.x - s.hx - s.gx) * k; s.gy += (s.y - s.hy - s.gy) * k; s.put = 1; }
  if (!s.on && (s.hx < -30 || s.hx > w + 30 || s.hy < -30 || s.hy > h + 30)) s.vis = 0; // il est sorti de l'écran : rien ne reste au bord
  st.opacity = s.vis.toFixed(2); if (!s.vis || !s.put) { if (!s.on) s.put = 0; return; }
  const e = s.bw / 2, Q = b.ctx.sayBox; s.x = Math.max(e + b.pad[0], Math.min(w - e - b.pad[1], s.hx + s.gx)); s.y = s.hy + s.gy;
  if (Q && stepBarks.under(s, Q)) { // la réplique vient de se poser là (texte neuf, changement de côté) : la parole ne reste pas dessous le temps d'un fondu ni d'un glissement
    s.vis = 0; st.opacity = '0'; if (!s.on) { s.put = 0; return; } s.gx = wx - s.hx; s.gy = wy - s.hy; s.x = Math.max(e + b.pad[0], Math.min(w - e - b.pad[1], wx)); s.y = wy; // elle renaît à sa nouvelle place
  }
  st.transform = `translate3d(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px,0) translate(-50%,-100%)`;
  const [tx, ty, l, an] = barkSpots.tail(s), T = `translate(${(tx - s.x + s.bw / 2).toFixed(1)}px,${(ty - s.y + s.bh).toFixed(1)}px) rotate(${an.toFixed(2)}rad) scaleX(${(l / 10).toFixed(2)})`; if (s.lt !== T) s.l.style.transform = s.lt = T; // la pointe vers sa bouche
}
stepBarks.under = (s, Q) => Math.abs(s.x - Q.x) < (s.bw + Q.bw) / 2 && s.y > Q.y - Q.bh && s.y - s.bh < Q.y; // Q : { x : milieu, y : bas, bw, bh }
// Ce que l'interface occupe déjà (portrait, Sceau, boutons du pouce, réplique et réponses d'un dialogue ouvert) : une parole ne passe pas dessous. Relu deux fois par seconde.
stepBarks.hud = (b, dt) => {
  if (b.hb && (b.hbT -= dt) > 0) return b.hb; b.hbT = 0.5; b.hb = []; const p = getComputedStyle(b.layer); b.pad = [p.paddingLeft, p.paddingRight].map((v) => Math.max(SPOT.edge, parseFloat(v) || 0));
  for (const e of document.querySelectorAll('#hud .hud-hero .pp-face, #hud .hud-seal, #hud .hud-minimap, #hud .hud-cluster > *, #hud .hud-left > *, .dlg.on > :not(.pin)')) {
    const r = e.getBoundingClientRect(); if (r.width < 9 || r.height < 9) continue; const c = getComputedStyle(e); if (c.visibility !== 'hidden' && +c.opacity > 0.1) b.hb.push({ x: r.left + r.width / 2, y: r.bottom, bw: r.width, bh: r.height, soft: !e.closest('.dlg') });
  }
  return b.hb;
};
// La place du bandeau tant qu'il est à l'écran (une annonce de pays tient deux lignes) : une parole passe à côté, jamais dessous. Relu quatre fois par seconde.
stepBarks.toast = (b, hud, dt) => {
  const T = b.toast || (b.toast = hud && hud.querySelector('.hud-toast')); if (!T || !T.classList.contains('on')) { b.tbT = 0; return null; }
  if ((b.tbT = (b.tbT || 0) - dt) <= 0) { const r = T.getBoundingClientRect(); b.tbT = 0.25; b.tb = r.width ? { x: r.left + r.width / 2, y: r.bottom, bw: r.width, bh: r.height } : null; }
  return b.tb;
};
const PLACED = [], _h = {}, N = {}, FL = MATH_CAPS.FLAGS;
