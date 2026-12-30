// www/src/crowd_say.js — Ce qu'on dit et ce qu'on fait dans la foule (pur : ni rendu, ni aléa). Un événement (jostle, giveway, fright, throng,
// uphand) devient une phrase selon le caractère, et des ordres de geste (format : gest_events.js). Rien ici ne décide : jostle.js, fright.js
// et throng.js ont déjà choisi.
//   crowdLine(e, h, caractère, héros ?) → la réplique, ou ''     crowdGest(e, h, G, P) → [ordres]     crowdToast(e, P, nom) → un mot au héros, ou ''
const L = {
  jostle: { huff: ['Hé, doucement !', 'Poussez pas !', 'On ne passe pas à travers les gens.', 'Regarde où tu marches.'], shove: ['Tu cherches quoi, là ?', 'Pousse-toi !', 'Encore une fois et tu manges le pavé.'],
    cower: ['Pardon, pardon…', 'Je… je vous laisse passer.', 'Excusez-moi.'], warn: ['Du calme, là. On ne bouscule pas.', 'Tiens-toi tranquille.'], sorry: ['Pardon !', 'Désolé, je ne t\'avais pas vu.', 'Oh, excuse-moi.'] },
  giveway: { lord: ['Place, place !', 'Après vous.'], law: ['Laissez passer la garde.'], run: ['Holà !', 'Attention !'], load: ['Passe, passe.', 'Il est chargé, laissez-le.'], old: ['Passe devant, l\'ancien.', 'Prenez votre temps.'] },
  panic: { cry: ['Fuyez !', 'Rentrez ! Vite !'], steel: ['Il a sorti sa lame !', 'Il est armé !'], dead: ['À l\'aide ! Il est mort !', 'On l\'a tué !'], blast: ['Par tous les dieux !', 'À couvert !'], fall: ['Ça s\'effondre !'], fire: ['Au feu !'], cart: ['Écartez-vous !', 'Il va nous écraser !'], fight: ['Ils se battent !', 'Appelez la garde !'] },
  wary: { cry: ['Qu\'est-ce qui se passe ?', 'Tu as entendu ?'], steel: ['Range ça…', 'Je n\'aime pas ça.'], fight: ['Restons pas là.'], dead: ['Oh non…'] }, calm: { '': ['C\'est fini ?', 'Ouf. J\'ai eu peur.', 'On peut ressortir ?'] },
  in: { fall: ['Rien de cassé ?', 'Il est tombé tout seul ?', 'Quelle gamelle !'], fight: ['Vas-y, cogne !', 'Séparez-les !', 'Deux cuivres sur le grand.'], row: ['Ça chauffe, par ici.', 'Qu\'est-ce qu\'il lui a fait ?'], cart: ['Quel gâchis.', 'Regarde-moi ça, tout par terre.'], dead: ['Pauvre homme.', 'Qui a fait ça ?', 'Écartez-vous, laissez-le.'] },
  out: { '': ['Bon, y a plus rien à voir.', 'Allez, au travail.', 'Circulons.'] },
  uphand: { go: ['Attends, je t\'aide.', 'Bouge pas, j\'arrive.'], up: ['Allez, debout.', 'Et voilà. Ça va ?', 'Hop, sur tes pieds.'], mock: ['Ha ! Quelle chute !', 'Il tient plus debout !', 'Le pavé est dur, hein ?'] }
};
const OWN = { grim: { fall: 'Ça devait arriver.', dead: 'Un de moins.' }, pious: { dead: 'Que les dieux l\'accueillent.', fight: 'Cessez, au nom du ciel !' }, greedy: { cart: 'Y a rien à ramasser ?' }, gentle: { fall: 'Tu t\'es fait mal ?', fight: 'Arrêtez, je vous en prie !' }, proud: { huff: 'Sais-tu seulement à qui tu parles ?' }, stoic: { huff: 'Doucement.' } };
const pick = (l, h) => (l && l.length ? l[h % l.length] : '');
const SHARE = { giveway: 22, wary: 25, in: 38, out: 14, calm: 60, panic: 45 }; // sur cent : tout le monde ne parle pas à la fois

export function crowdLine(e, h, temper = '') {
  const k = e.t === 'jostle' || e.t === 'uphand' ? e.how : e.t === 'giveway' ? e.why : e.how, T = e.t === 'jostle' || e.t === 'uphand' || e.t === 'giveway' ? L[e.t] : L[e.how]; if (!T) return '';
  const part = SHARE[e.t] ?? SHARE[e.how]; if (part !== undefined && (h >>> 9) % 100 >= part) return '';
  const w = e.t === 'fright' || e.t === 'throng' ? (T[e.why] ? e.why : '') : k, own = (OWN[temper] || {})[w]; return own && (h >>> 4) & 1 ? own : pick(T[w], h);
}
const SEE = { fall: ['laugh', 'gasp', 'whisper', 'point'], fight: ['fist_pump', 'gasp', 'call_out', 'arms_crossed', 'shake_head'], row: ['whisper', 'arms_crossed', 'look_around'], cart: ['shake_head', 'point', 'hands_hips'], dead: ['gasp', 'mourn', 'shake_head', 'whisper'] };

export function crowdGest(e, h, G) {
  const i = e.idx, b = e.by; if (!(i >= 0)) return [];
  if (e.t === 'jostle') return e.how === 'look' ? [G(i, 'look_back', null, b, { cd: 3 })] : e.how === 'huff' ? [G(i, h & 1 ? 'shake_head' : 'open_hand', null, b, { cd: 3 })] : e.how === 'shove' ? [G(i, 'push', null, b, { cd: 3, act: 1 })]
    : e.how === 'warn' ? [G(i, 'halt', null, b, { cd: 4 })] : e.how === 'sorry' ? [G(i, 'raise_hand', null, b, { cd: 3 })] : [G(i, 'calm_hands', null, b, { cd: 3 })];
  if (e.t === 'giveway') return (e.why === 'lord' ? [G(i, 'bow_curt', null, b, { cd: 6, late: 0.35 })] : e.why === 'steel' ? [G(i, 'calm_hands', null, b, { cd: 6 })] : e.why === 'run' ? [G(i, 'startle', null, b, { cd: 6 })] : e.why === 'old' || e.why === 'load' ? [G(i, 'open_hand', null, b, { cd: 6, late: 0.2 })] : []);
  if (e.t === 'fright') return e.how === 'panic' ? [G(i, h & 1 ? 'startle' : 'gasp', null, b, { cd: 6, fc: [e.x, e.y] })] : e.how === 'wary' ? [G(i, h & 1 ? 'look_around' : 'back_off', null, b, { cd: 6, fc: [e.x, e.y] })] : [G(i, 'wipe_brow', null, -1, { cd: 8 })];
  if (e.t === 'throng') return e.how === 'in' ? [G(i, pick(SEE[e.why] || SEE.fall, h), null, -1, { cd: 4, fc: [e.x, e.y], late: (h % 9) / 10 })] : [G(i, h & 1 ? 'shrug' : 'shake_head', null, -1, { cd: 5 })];
  if (e.t === 'uphand') return e.how === 'up' ? [G(i, 'help_up', null, e.to, { cd: 3, act: 1 })] : e.how === 'mock' ? [G(i, h & 1 ? 'laugh' : 'point', null, e.to, { cd: 5 })] : [];
  return [];
}
export function crowdToast(e, P, name = 'Quelqu\'un') {
  if (e.t === 'blend') return e.on ? 'Tu te fonds dans la foule.' : '';
  if (e.t === 'uphand' && e.to === P && e.how === 'up') return `${name} t'aide à te relever.`;
  return e.t === 'jostle' && e.by === P && e.how === 'shove' ? `${name} te repousse.` : '';
}
