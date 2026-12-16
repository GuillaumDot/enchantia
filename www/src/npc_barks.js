// www/src/npc_barks.js — Répliques ambiantes des PNJ (barks façon Gothic) : salut au passage selon rôle / heure / météo,
// grognements des bandits, bavardages au coin du feu, ronflements. Bulles DOM (pool de 6) qui suivent la tête du PNJ.
import * as THREE from '../vendor/three.module.min.js';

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
  gift: ['Tiens, pour la route.', 'Prends, tu l\'as bien mérité.'], growl: ['Grrr…', 'Rrrh…'], child: ['Maman !', 'J\'ai peur !'],
  ally: ['On m\'attaque !', 'À moi !', 'Par ici, vite !'], ally_engage: ['Je m\'en occupe !', 'Reste derrière moi !', 'Celui-là est pour moi !'], // recrues (npc_react.cover)
  dread: ['C\'est lui… rentrez !', 'Fermez les volets !', 'Ne le regardez pas.'], // bourg terrorisé (ashes.js)
  feud: ['À la garde ! À l\'assassin !', 'Tu vas le payer !', 'Halte, criminel !'], ally_heal: ['Tiens bon, je te panse.', 'Ne bouge pas.'] // rancune (relations.js), soin (fight_ai.js)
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
  for (let i = 0; i < SLOTS; i++) {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;left:0;top:0;max-width:220px;padding:4px 9px;border-radius:9px;background:rgba(18,14,10,.78);border:1px solid rgba(214,190,140,.35);' +
      'color:#eadfc8;font:italic 13px/1.3 Georgia,serif;text-align:center;text-shadow:0 1px 2px #000;display:none;will-change:transform,opacity';
    layer.appendChild(d); slots.push({ d, mesh: null, life: 0, max: 1 });
  }
  return (ctx.barks = { ctx, layer, slots, cur: 0 });
}

// Bulle au-dessus de la tête du mesh (remplace la bulle précédente du même PNJ). hostile : liseré rouge.
export function showBark(b, mesh, text, hostile = false) {
  if (!b || !mesh || !text) return;
  let s = b.slots.find((x) => x.mesh === mesh && x.life > 0);
  if (!s) s = b.slots[b.cur++ % SLOTS];
  s.mesh = mesh; s.d.textContent = text; s.max = s.life = 2.2 + Math.min(2.5, text.length * 0.045);
  s.d.style.borderColor = hostile ? 'rgba(200,60,40,.7)' : 'rgba(214,190,140,.35)';
  s.d.style.display = 'block';
}

export function stepBarks(b, dt) {
  if (!b) return;
  const hud = document.getElementById('hud'), photo = hud && hud.classList.contains('photo');
  b.layer.style.display = photo ? 'none' : 'block';
  const cam = b.ctx.camera, w = b.ctx.canvas.clientWidth, h = b.ctx.canvas.clientHeight;
  for (const s of b.slots) {
    if (s.life <= 0) continue;
    s.life -= dt;
    if (s.life <= 0 || !s.mesh.visible) { s.life = 0; s.d.style.display = 'none'; s.mesh = null; continue; }
    const k = 1 - s.life / s.max, p = s.mesh.position;
    _v.set(p.x, p.y + 2.25 * (s.mesh.userData.look ? s.mesh.userData.look.height || 1 : 1), p.z).project(cam);
    if (_v.z > 1) { s.d.style.opacity = '0'; continue; }
    const x = (_v.x * 0.5 + 0.5) * w, y = (-_v.y * 0.5 + 0.5) * h;
    s.d.style.transform = `translate3d(${x | 0}px,${(y | 0) - 48}px,0) translate(-50%,-100%)`; // 48 px plus haut : l'étiquette d'interaction (interact_fx) tient juste au-dessus de la tête
    s.d.style.opacity = (k < 0.08 ? k / 0.08 : k > 0.85 ? (1 - k) / 0.15 : 1).toFixed(2);
  }
}
