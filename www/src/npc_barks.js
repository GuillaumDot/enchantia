// www/src/npc_barks.js — Répliques ambiantes des PNJ (barks façon Gothic) : salut au passage selon rôle / heure / météo,
// grognements des bandits, bavardages au coin du feu, ronflements. Bulles DOM (pool de 6) qui suivent la tête du PNJ : la parole sur
// un fondu léger, le prénom juste dessous s'il est connu (ui_plate.js), rien d'autre pour un inconnu.
import * as THREE from '../vendor/three.module.min.js';
import { plateOf, sideClass, idxOfMesh } from './ui_plate.js';
import { caught } from './listen.js';
import { barkSpots } from './bark_spot.js';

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
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:3';
  document.body.appendChild(layer);
  const slots = [];
  for (let i = 0; i < SLOTS; i++) { // parole sur un fondu léger, prénom dessous s'il est connu (ui_book.css .bark)
    const d = document.createElement('div'); d.className = 'bark'; d.innerHTML = '<i class="bk-l" hidden></i><span class="bk-t"></span><b class="bk-n"></b>';
    layer.appendChild(d); slots.push({ d, l: d.firstChild, t: d.children[1], n: d.lastChild, mesh: null, idx: -1, tg: false, life: 0, max: 1 });
  }
  const b = { ctx, layer, slots, cur: 0, s: null, tg: -1, step: (dt) => stepBarks(b, dt) }; return (ctx.barks = b);
}

// Bulle au-dessus de la tête du mesh (remplace la bulle précédente du même PNJ). hostile : liseré rouge. Le héros n'en lit que ce qu'il
// entend (listen.caught : mur, distance, sommeil) ; to : l'habitant à qui il parle, il faut alors l'écouter ; showBark.HEARD : déjà jugé.
export function showBark(b, mesh, text, hostile = false, wait = 0, to = -1) { // wait (s) : la parole vient plus tard (riposte au combat, cine_beats)
  if (!b || !mesh || !text) return;
  if (wait > 0) { (b.later || (b.later = [])).push({ mesh, text, hostile, wait, to }); return; }
  if (b.hush && to !== showBark.HEARD && !hostile && Math.hypot(mesh.position.x - b.hush[0], mesh.position.z - b.hush[1]) < b.hush[2]) return; // autour d'une assemblée, on se tait (moot_fx.js) : b.hush = [x, z, rayon] en mètres
  if (b.s && to !== showBark.HEARD) { text = caught(b.s, idxOfMesh(mesh), text, hostile, to); if (!text) return; }
  let s = b.slots.find((x) => x.mesh === mesh && x.life > 0);
  if (!s) s = b.slots[b.cur++ % SLOTS];
  const idx = idxOfMesh(mesh), pl = plateOf(b.s, idx); // le prénom ne s'affiche que si le héros le connaît (kin_know.js)
  s.mesh = mesh; s.idx = idx; s.t.textContent = text; s.max = s.life = 2.2 + Math.min(2.5, text.length * 0.045);
  s.n.textContent = pl && pl.known ? pl.name : ''; s.n.className = 'bk-n ' + (pl ? sideClass(pl.side) : '');
  s.d.className = hostile ? 'bark hot' : 'bark'; s.tg = false; s.n.hidden = false;
  s.d.style.display = 'block'; s.d.style.opacity = '0'; s.bw = 0; s.off = null; s.side = ''; s.vis = 0; // invisible tant qu'elle n'est pas posée sur sa tête (sinon une image à la place de la parole d'avant) ; taille mesurée à la première image
}

showBark.HEARD = -2;

// Par image, APRÈS le dessin (render3d.renderFrame, ctx.after) : la tête et la caméra sont celles que l'on voit, la bulle n'a pas une image de retard.
export function stepBarks(b, dt) {
  if (!b) return;
  if (b.later && b.later.length) for (let i = b.later.length - 1; i >= 0; i--) { const L = b.later[i]; if ((L.wait -= dt) <= 0) { b.later.splice(i, 1); showBark(b, L.mesh, L.text, L.hostile, 0, L.to); } }
  const hud = document.getElementById('hud'), photo = hud && hud.classList.contains('photo');
  b.layer.style.display = photo ? 'none' : 'block';
  const cam = b.ctx.camera, w = b.ctx.canvas.clientWidth, h = b.ctx.canvas.clientHeight, on = PLACED; on.length = 0;
  for (const s of b.slots) {
    if (s.life <= 0) continue;
    s.life -= dt; const M = s.idx >= 0 && b.ctx.entityMeshes && b.ctx.entityMeshes.get(s.idx + 1); if (M && M !== s.mesh) { s.mesh = M; s.off = null; } // son corps a été refait : elle suit le nouveau
    if (s.life <= 0 || !s.mesh.visible) { s.life = 0; s.d.style.display = 'none'; s.mesh = null; continue; }
    const p = s.mesh.position, H = plateOf.head(s.mesh, _h), O = s.off || (s.off = { x: H.x - p.x, y: H.y - p.y, z: H.z - p.z }), a = Math.min(1, dt * 7); // elle suit le corps au pixel, et la tête sans trembler à chaque coup de marteau
    O.x += (H.x - p.x - O.x) * a; O.y += (H.y - p.y - O.y) * a; O.z += (H.z - p.z - O.z) * a;
    _v.set(p.x + O.x, p.y + O.y, p.z + O.z).project(cam); const x = (_v.x * 0.5 + 0.5) * w, y = (-_v.y * 0.5 + 0.5) * h; if (_v.z > 1) { s.d.style.opacity = '0'; continue; }
    _v.set(p.x + O.x, p.y + O.y - 0.34, p.z + O.z).project(cam);
    const tg = s.idx >= 0 && s.idx === b.tg; if (s.tg !== tg) { s.tg = tg; s.n.hidden = tg; s.bw = 0; } // la cible porte déjà son prénom (interact_fx) : la parole monte au-dessus
    if (!s.bw) { s.bw = s.d.offsetWidth || 1; s.bh = s.d.offsetHeight; }
    s.hx = x; s.hy = y; s.hr = Math.max(3, ((-_v.y * 0.5 + 0.5) * h - y) / 2); s.up = tg ? 24 : 0; on.push(s);
  }
  for (const s of barkSpots(on, w, h, [b.ctx.tagBox, stepBarks.toast(b, hud, dt), ...(b.ctx.hudBoxes || [b.ctx.hudSquad])].filter(Boolean))) {
    const k = 1 - s.life / s.max, st = s.d.style; s.vis = Math.max(0, Math.min(1, (s.vis || 0) + (s.on ? dt : -dt) / 0.15));
    st.opacity = (s.on ? Math.min(s.vis, k < 0.08 ? k / 0.08 : k > 0.85 ? (1 - k) / 0.15 : 1) : 0).toFixed(2); if (!s.on) continue;
    st.transform = `translate3d(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px,0) translate(-50%,-100%)`;
    s.l.hidden = !s.tl; if (s.tl) { const [tx, ty, l, an] = s.tl; s.l.style.width = l.toFixed(1) + 'px'; s.l.style.transform = `translate(${(tx - s.x + s.bw / 2).toFixed(1)}px,${(ty - s.y + s.bh).toFixed(1)}px) rotate(${an.toFixed(3)}rad)`; } // la pointe vers sa bouche
  }
}
// La place du bandeau tant qu'il est à l'écran (une annonce de pays tient deux lignes) : une parole passe à côté, jamais dessous. Relu quatre fois par seconde.
stepBarks.toast = (b, hud, dt) => {
  const T = b.toast || (b.toast = hud && hud.querySelector('.hud-toast')); if (!T || !T.classList.contains('on')) { b.tbT = 0; return null; }
  if ((b.tbT = (b.tbT || 0) - dt) <= 0) { const r = T.getBoundingClientRect(); b.tbT = 0.25; b.tb = r.width ? { x: r.left + r.width / 2, y: r.bottom, bw: r.width, bh: r.height } : null; }
  return b.tb;
};
const PLACED = [], _h = {};
