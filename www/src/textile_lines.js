// www/src/textile_lines.js — Ce qui se dit chez le tailleur (pur, sans aléa) : le client qui commande et pourquoi, le tailleur qui prend les
// mesures et dit son prix, l'habit qu'on vient chercher, ce qu'on en pense une fois sur le dos. Les mots viennent du vrai habit (coupe,
// étoffe, teinture, prix), du métier et du sexe de chacun ; la voix s'y ajoute (voice.js, par npc_cross.cross.say).
import { personOf } from './npc_names.js';
import { garb, DYES } from './textile.js';
import { coins } from './barter_lines.js';

const pick = (L, h) => L[(h >>> 0) % L.length], cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t), low = (t) => t[0].toLowerCase() + t.slice(1);
const fem = (s, i) => personOf(s, i).sex === 1, name = (s, i) => personOf(s, i).first;
const one = (g) => (g.fem ? 'une ' : 'un ') + low(g.label), my = (g) => (g.fem ? 'ma ' : 'mon ') + low(g.name), your = (g) => (g.fem ? 'ta ' : 'ton ') + low(g.name); // « une robe lacée de drap rouge garance »
export const tomorrow = (left) => (left > 12 ? 'Repasse dans deux ou trois jours.' : left > 6 ? 'Repasse demain.' : 'Ce sera prêt demain matin.');

// a commande l'habit `code` à b (tailleur) pour qui (lui-même, ou son enfant) : { line, reply }.
export function askLines(s, a, b, who, code, price, left, h = 0) {
  const g = garb(code), kid = who !== a, N = name(s, b);
  const line = kid ? pick([`${name(s, who)} a encore grandi. Il lui faudrait ${one(g)}.`, `C'est pour ${name(s, who)} : ${one(g)}, et de la place pour l'an prochain.`], h)
    : g.at === 'over' ? pick([`Regarde-moi ces coudes. Couds-moi ${one(g)}.`, `${N}, il me faudrait ${one(g)} : ${g.fem ? 'la mienne' : 'le mien'} ne tient plus que par les reprises.`, `J'ai mis de côté. Je voudrais ${one(g)}.`, `On rit de mes pièces, à la taverne. ${cap(one(g))}, tu peux ?`], h)
      : g.at === 'cape' ? pick([`L'hiver vient. Taille-moi ${one(g)}.`, `J'ai froid aux épaules rien que d'y penser. Il me faut ${one(g)}.`], h) : pick([`Il me faudrait ${one(g)}.`, `J'ai toujours la tête nue. Fais-moi ${one(g)}.`], h);
  const dye = DYES[g.code[2]], reply = pick([`Lève les bras. Là. ${cap(coins(price))}. ${tomorrow(left)}`, `${cap(coins(price))}, étoffe comprise. ${tomorrow(left)}`, g.rank ? `Pour la couleur, il faut ${dye[3]}. ${cap(coins(price))}. ${tomorrow(left)}` : `Ne bouge pas, je mesure. ${cap(coins(price))}. ${tomorrow(left)}`], h >>> 4);
  return { line: cap(line), reply };
}
// b (tailleur) remet l'habit à a : { line (dit par b), reply (par a) }.
export function getLines(s, b, a, who, code, h = 0) {
  const g = garb(code), kid = who !== a, F = fem(s, a), her = kid && fem(s, who);
  return { line: kid ? `Voilà pour ${name(s, who)}. J'ai laissé trois doigts d'ourlet : ça grandit vite.` : pick([`Voilà ${your(g)}. Enfile, que je voie.`, `C'est prêt. Tourne-toi… Là. On dirait ${F ? 'une autre' : 'un autre'}.`, `Tiens, ${one(g)}. J'ai doublé les coutures.`], h),
    reply: kid ? pick(['Merci. Tu me sauves l\'hiver.', `${her ? 'Elle' : 'Il'} va encore grimper aux arbres avec.`], h >>> 4) : pick(['Ça tombe bien. Très bien, même.', `Je n'ose plus aller travailler avec. Merci, ${name(s, b)}.`, 'On me reconnaîtra à peine. Tiens, ton dû.', 'C\'est chaud, et ça ne gratte pas. Tu as de l\'or dans les doigts.'], h >>> 4) };
}
// Ce que dit le tailleur (ou le client en chemin) quand on lui demande ce qu'il fait.
export const goLine = (s, g) => {
  const x = garb(g.code), kid = g.i !== undefined && g.i !== g.who; if (g.k === 'get') return kid ? `Je passe chez le tailleur : l'habit de ${name(s, g.i)} est prêt.` : `Je vais chercher ${my(x)} chez le tailleur.`;
  return kid ? `Je vais chez le tailleur : ${name(s, g.i)} ne rentre plus dans rien.` : x.at === 'head' ? 'Je vais me faire faire une coiffe : l\'air est vif.' : x.at === 'cape' ? 'Je vais chez le tailleur avant le froid : il me faut de quoi me couvrir.' : 'Je vais chez le tailleur : je n\'ai plus rien à me mettre qui tienne debout.';
};
export const bookLine = (s, n, cloth) => (cloth < 1 ? 'Plus un bout d\'étoffe : il faut attendre le tisserand.' : n > 1 ? `J'ai ${n} commandes en attente. Mes yeux n'en peuvent plus.` : n ? 'Une commande sur l\'établi, et je suis à toi.' : 'L\'établi est vide. Tu tombes bien.');
