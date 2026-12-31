// www/src/wr_text.js — Le texte d'un écrit, recomposé à la lecture depuis son petit enregistrement (pur, 0 DOM/Three/aléa). Même
// écrit, même texte, toujours : les tournures varient par la graine de l'écrit, jamais au hasard. Chaque sorte a sa voix : le bon sec du
// marchand, le rôle chiffré du clerc, la supplique que l'écrivain public tient pour ceux qui ne savent pas signer, l'avis de la garde.
// Les récits (chronique, journal, grimoire, carte, recette, abécédaire) sont dans wr_tale.js. Sortie : { title, lines[], sign }.
// Faits (r.f) : bon [attelage, de, vers, (marchandise, quantité) x3, cuivres] ; cpt [bourg, caisse, (marchandise, stock, prix) x6] ;
// dime [palier, trésor, (bourg, cuivres) x6] ; sup [bourg, jours de grain, manque, caisse, colère] ; avis [qui 0 héros / 1 chef, bourg,
// gravité, prime] ; let [destinataire (lieu), sujet, valeur].
import { GOOD_FR } from './economy.js';
import { KINDS, docOf } from './wr_store.js';
import { tale, place, deP, aP } from './wr_tale.js';

const TAX = ['aucune dîme', 'une dîme légère', 'la dîme ordinaire', 'une lourde dîme', 'une dîme écrasante'];
const WANT = ['', 'de quelques denrées', 'de quoi manger', 'de tout'];
const GRAVE = ['', 'menus larcins', 'vol et rixe', 'sang versé', 'meurtre'];
const pick = (r, arr, k = 0) => arr[(docOf.hash(r) >>> (k * 3)) % arr.length];
const good = (k) => GOOD_FR[k] || 'marchandises';

function bon(r) {
  const f = r.f, goods = []; for (let j = 3; j + 1 < f.length && goods.length < 3; j += 2) if (f[j + 1] > 0) goods.push(`${f[j + 1]} ${good(f[j])}`);
  const coin = f[9] | 0;
  return { title: `Bon de livraison, attelage n° ${f[0]}`,
    lines: [`Parti ${deP(f[1])} le jour ${r.d}, pour ${place(f[2])}.`, goods.length ? `Chargé : ${goods.join(', ')}.` : 'Chargé à vide : l\'attelage va chercher sa charge.',
      coin ? `Payé au bourg : ${coin} cuivres, la bourse du roulier fait foi.` : 'Rien payé d\'avance.',
      pick(r, ['Le roulier remettra ce bon à l\'arrivée.', 'Qu\'on rende le reçu au marché du départ.', 'Toute mesure manquante sera retenue sur ses gages.'])],
    sign: r.n + (r.r ? ', ' + r.r : '') };
}

function cpt(r) {
  const f = r.f, lines = [`Comptes tenus ${aP(f[0])}, au jour ${r.d}.`], low = [];
  for (let j = 2; j + 2 < f.length; j += 3) { lines.push(`${good(f[j])[0].toUpperCase() + good(f[j]).slice(1)} : ${f[j + 1]} en réserve, ${f[j + 2]} c la mesure.`); if (f[j + 1] < 5) low.push(good(f[j])); }
  lines.push(`En caisse du bourg : ${f[1]} cuivres.`);
  if (low.length) lines.push(`Il manque ${low.join(' et ')} : qui en apporte sera bien payé.`);
  return { title: 'Livre de comptes', lines, sign: r.n + (r.r ? ', ' + r.r : '') };
}

function dime(r) {
  const f = r.f, crown = f[0] >= 0, lines = [crown ? `Rôle arrêté au jour ${r.d}. Le conseil lève ${TAX[f[0]] || TAX[2]}.` : `Caisses des bourgs, relevées au jour ${r.d}.`];
  for (let j = 2; j + 1 < f.length; j += 2) lines.push(crown ? `${place(f[j])} a versé ${f[j + 1]} cuivres.` : `${place(f[j])} : ${f[j + 1]} cuivres en caisse.`);
  if (crown) lines.push(`Au trésor du roi : ${f[1]} cuivres.`, f[1] < 200 ? 'Le trésor est maigre : la solde des troupes tient mal.' : 'Le trésor tient : la troupe est payée.');
  return { title: crown ? 'Rôle de la dîme' : 'Registre des caisses', lines, sign: r.n + (r.r ? ', ' + r.r : '') };
}

function sup(r) {
  const [tn, grain, want, cash, ire] = r.f, lines = [`À notre seigneur le roi, les gens ${deP(tn)} supplient humblement.`];
  if (grain < 10) lines.push(grain <= 1 ? 'Le grain est fini : on mange les semences.' : `Le grain ne tiendra pas ${grain} jours.`);
  if (want >= 1) lines.push(`On manque ${WANT[want] || 'de tout'}.`);
  if (cash < 20) lines.push('La caisse du bourg est vide : les gages ne sont plus payés.');
  if (ire >= 2) lines.push(ire >= 3 ? 'La colère gronde sur la place : qu\'on nous entende avant qu\'il soit trop tard.' : 'On murmure contre la dîme.');
  if (lines.length === 1) lines.push('Tout va comme il peut. Qu\'on n\'alourdisse pas la dîme.');
  lines.push(`Écrit pour eux par ${r.n}, qui tient la plume pour ceux qui ne savent pas.`);
  return { title: 'Supplique au roi', lines, sign: '+ + +  (les marques de ceux qui ne savent pas signer)' };
}

function avis(r) {
  const [who, tn, lvl, prize] = r.f, them = who ? r.v || 'le chef des Écorcheurs' : 'un vagabond armé, venu des routes';
  return { title: 'Avis de recherche',
    lines: [`La garde ${deP(tn)} recherche ${them}.`, `Pour ${GRAVE[lvl] || 'méfaits'}.`, prize ? `Prime : ${prize} cuivres, à toucher au poste de garde.` : 'Qu\'on le signale au poste de garde.',
      who ? 'Il tient les bois avec sa bande et rançonne la route.' : 'Il a été vu de près : on le reconnaîtra.'],
    sign: r.n + (r.r ? ', ' + r.r : '') };
}

function letter(r) {
  const [to, what, v] = r.f;
  if (what === 2) return { title: 'Lettre', lines: [`Sous ${place(to)}.`, 'Le sel et l\'argent sont derrière le mur refait, au fond du second boyau. Descends de nuit, sans lumière, et ne dis rien à l\'octroi.'], sign: r.n }; // trouvée sur le mort de la vieille galerie (drain_finds.js)
  return { title: 'Lettre', lines: [`Pour ${place(to)}.`, what === 1 ? `Envoyez-nous ${v} mesures de grain, le nôtre ne passera pas la saison.` : 'Tout va bien ici. Le chemin est sûr, venez quand vous voudrez.'], sign: r.n };
}

// Le texte complet d'un écrit (titre, lignes, signature, copiste).
export function compose(s, r) {
  const fn = { bon, cpt, dime, sup, avis, let: letter }[r.k];
  const out = fn ? fn(r) : tale(s, r);
  if (!out.title) out.title = (KINDS[r.k] || KINDS.let).fr;
  if (r.c) out.copy = `Copié de la main de ${r.c}.`;
  return out;
}
