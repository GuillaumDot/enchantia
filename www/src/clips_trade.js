// www/src/clips_trade.js — Gestes de chaque métier qui n'en avaient pas (format : anim_lib.js ; boucles tenues 20 min par gesture.js) :
// le meunier porte le sac à l'épaule et verse le grain, le forgeron souffle au soufflet et trempe le fer, le maçon taille et pose la
// pierre, le pêcheur ravaude son filet assis, le hale et vide le poisson, le bûcheron empile, le mineur pique à genoux, le chasseur
// racle la peau et empenne ses flèches, le palefrenier étrille et cure l'écurie, on fourche le foin, le marchand compte et pèse,
// l'aubergiste verse, le prêtre bénit, l'herboriste pile et pend ses simples, le mage trace ses runes et médite, le soldat s'exerce,
// la maison bat les tapis et file la laine, le mendiant agite sa sébile, le roulier vérifie la roue et serre la charge.
import { KNEE1 } from './clips_move.js';
const K = (s) => s.replace(/\n\s*/g, '');
const LEGS = 'thL:-.3 shL:.35 thR:.2 shR:.28', SL = 'hp:0,0,0,0,-.71,0 th:-2.23,0,.24 sh:2.55 ft:-.31'; // appuis décalés ; jambes de l'assis par terre
const LOW = 'hp:0,0,0,0,-.35,-.11 th:-1.15,0,.17 sh:1.9 ft:-.76', SEAT = { in: 0.4, out: 0.4 }; // accroupi ; une tenue se prend sans hâte
export const TRADE_CLIPS = {
  // Meunier : le sac sur l'épaule droite, la tête penchée de l'autre côté (gardé en marchant) ; verser le grain dans la trémie
  carry_sack: { d: 2.2, loop: 1, k: '0|ch:0,0,.08 hd:.05,0,.12 uaR:-2.55,-.4,.35 faR:-2.1 haR:.3 uaL:-.2,-.3,.05 faL:-.3;1.1|ch:0,0,.1 uaR:-2.58,-.4,.35 faR:-2.15 hd:.07,0,.13' },
  pour_grain: { d: 2.4, loop: 1, ev: '.9:rustle', k: K(`0|sp:.15 ch:.1 hd:.25 ua:-1.3,-.35,.1 fa:-1.1 ha:-.2 ${LEGS};.8|sp:.3 ch:.2 ua:-1.6,-.3,.1 fa:-.7 ha:.4;
    1.6|sp:.28 ch:.18 ua:-1.55,-.3,.1 fa:-.75 ha:.45;2.1|sp:.15 ch:.1 ua:-1.3,-.35,.1 fa:-1.1 ha:-.2`) },
  // Forgeron : la main droite pèse sur le levier du soufflet, l'autre sur la hanche ; tremper le fer au bout des pinces
  pump_bellows: { d: 1, loop: 1, ev: '.5:swish', k: '0|sp:.1 ch:.05 hd:.15 uaR:-1.4,-.2,.1 faR:-.9 uaL:.18,-.9,.62 faL:-1.45;.5|sp:.25 ch:.12 hd:.2 uaR:-.8,-.2,.1 faR:-.45' },
  quench: { d: 2.4, loop: 1, ev: '.7:squirt', k: K(`0|hp:0,0,0,0,-.04 sp:.3 ch:.15 hd:.3 ua:-1.1,-.3,.05 fa:-.8 ${LEGS};.7|hp:0,0,0,0,-.1 sp:.55 ch:.3 hd:.35 ua:-.7,-.3,.05 fa:-.3;
    1.5|sp:.52 ch:.28 hd:.3 ua:-.72,-.3,.05 fa:-.32;2|sp:.3 ch:.15 ua:-1.1,-.3,.05 fa:-.8`) },
  // Maçon : la main gauche tient le ciseau, le maillet frappe à petits coups ; poser une pierre, la caler à la truelle
  chisel: { d: 0.6, loop: 1, ev: '.3:poke', k: '0|sp:.3 ch:.15 hd:.3 uaL:-1.05,-.35,.05 faL:-1.1 uaR:-1.5,-.1,.15 faR:-1.8;.3|uaR:-1.15,-.25,.05 faR:-1.15;.42|uaR:-1.2,-.25,.05 faR:-1.25' },
  lay_stone: { d: 2.6, loop: 1, ev: '1.7:poke 2.3:poke', k: K(`0|hp:0,0,0,0,-.08,-.03 sp:.7 ch:.3 hd:-.2 th:-.4 sh:.5 ua:-1.3,-.3,.05 fa:-.7;.9|sp:.85 ch:.35 ua:-1.05,-.3,.05 fa:-.4;
    1.4|sp:.7 uaL:-.9,-.3,.05 faL:-.6 uaR:-1.2,-.2,.05 faR:-1.3;1.7|uaR:-1,-.25,.05 faR:-.8;2|uaR:-1.2,-.2,.05 faR:-1.3;2.3|uaR:-1,-.25,.05 faR:-.8`) },
  // Pêcheur : assis, il ravaude le filet sur ses genoux ; debout, il hale main sur main ; à genoux, il vide le poisson
  mend_net: { d: 2.2, loop: 1, ...SEAT, k: K(`0|${SL} sp:.35 ch:.2 hd:.35 uaL:-1,-.4,.05 faL:-1.2 uaR:-1.05,-.35,.05 faR:-1.1;.5|uaR:-1.2,-.2,.15 faR:-1.4 haR:.3;
    1|uaR:-1.05,-.35,.05 faR:-1.1;1.5|uaL:-1.15,-.3,.1 faL:-1.35 haL:-.2;2|uaL:-1,-.4,.05 faL:-1.2`) },
  haul_net: { d: 1.4, loop: 1, ev: '.35:grip 1.05:grip', k: K(`0|hp:0,0,0,0,-.05,-.04 sp:-.1 ch:-.05 hd:.1 uaL:-1.5,-.2,.1 faL:-.3 uaR:-.6,-.3,.1 faR:-1.2 ${LEGS};
    .7|sp:-.15 uaL:-.6,-.3,.1 faL:-1.2 uaR:-1.5,-.2,.1 faR:-.3`) },
  gut_fish: { d: 1.2, loop: 1, ...SEAT, ev: '.5:cut', k: `0|${KNEE1} sp:.5 ch:.25 hd:.4 uaL:-.9,-.3,.05 faL:-.7 uaR:-.85,-.3,.05 faR:-1;.5|uaR:-1.05,-.35,.05 faR:-.6;.8|uaR:-.85,-.3,.05 faR:-1` },
  // Bûcheron : prendre une bûche à terre, la lever contre soi, la poser sur la pile à côté
  stack_logs: { d: 2.8, loop: 1, ev: '.4:v_grunt 1.9:thud', k: K(`0|hp:0,0,0,0,-.18,-.05 sp:.75 ch:.3 hd:-.2 th:-.7 sh:.9 ft:-.2 ua:-1.2,-.25,.1 fa:-.4;
    .8|hp:0,0,0,0,-.03 sp:.15 ch:.05 hd:0 th:0 sh:0 ft:0 ua:-.6,-.35,.1 fa:-1.4;1.5|hp:0,-.4 sp:.2,-.3 ch:.1,-.2 ua:-1.1,-.35,.1 fa:-.9;
    1.9|hp:0,-.4 sp:.35,-.3 ua:-1.2,-.3,.1 fa:-.6;2.4|hp:0,-.1 sp:.3,-.05 ua:-.9,-.3,.1 fa:-.5`) },
  // Mineur : un genou à terre, le pic frappe au ras du sol
  pick_low: { d: 1.3, loop: 1, ...SEAT, ev: '.55:impact', k: `0|${KNEE1} sp:.15 ch:.05 ua:-2.1,-.2,.35 fa:-1.6;.55|sp:.55 ch:.3 hd:.1 ua:-1.2,-.4,.05 fa:-.35;.8|sp:.5 ch:.28 ua:-1.15,-.4,.05 fa:-.45` },
  // Chasseur : racler la peau tendue sur son cadre ; assis, empenner une flèche
  skin_hide: { d: 1.2, loop: 1, ev: '.5:scrape', k: `0|sp:.25 ch:.15 hd:.2 ua:-1.45,-.3,.1 fa:-.9 ${LEGS};.6|sp:.45 ch:.25 ua:-1.1,-.35,.05 fa:-.35;.9|sp:.35 ua:-1.3,-.3,.1 fa:-.7` },
  fletch: { d: 2, loop: 1, ...SEAT, k: K(`0|${SL} sp:.35 ch:.2 hd:.4 uaL:-.85,-.4,.05 faL:-1.5 uaR:-.8,-.3,.05 faR:-1.55;.5|uaR:-.9,-.2,.1 faR:-1.45 haR:.25;
    1|uaR:-.8,-.3,.05 faR:-1.55 hd:.42,.05;1.5|uaL:-.85,-.35,.08 faL:-1.55 haL:-.2`) },
  // Palefrenier : la main gauche à plat sur le flanc, l'étrille tourne ; curer l'écurie à la fourche ; fourcher le foin haut
  curry_horse: { d: 1.6, loop: 1, ev: '.4:brush 1.2:brush', k: K(`0|sp:.1,.15 ch:.05,.1 hd:.05,.2 uaR:-1.55,-.6,.2 faR:-.4 uaL:-1.2,-.3,.4 faL:-.3 haL:.4 ${LEGS};
    .4|uaR:-1.45,-.1,.35 faR:-.3 ch:.05,.2;.8|uaR:-1.3,-.4,.2 faR:-.6;1.2|uaR:-1.5,-.2,.3 faR:-.35 ch:.05,.15`) },
  muck_out: { d: 1.6, loop: 1, ev: '.45:drag', k: K(`0|hp:0,0,0,0,-.06 sp:.45,.1 ch:.2 hd:-.05 uaL:-1,-.4,.05 faL:-.5 uaR:-.4,-.5,.05 faR:-1 ${LEGS};
    .45|hp:0,0,0,0,-.1 sp:.6,.12 uaL:-.85,-.4,.05 faL:-.3 uaR:-.35,-.5,.05 faR:-.85;1|hp:0,-.25 sp:.25,-.3 ch:.1,-.3 uaL:-1.2,.1,.3 faL:-.5 uaR:-.6,-.3,.2 faR:-1.2`) },
  pitch_hay: { d: 1.8, loop: 1, ev: '1:rustle', k: K(`0|hp:0,0,0,0,-.06 sp:.45,.1 ch:.2 hd:-.05 uaL:-1,-.4,.05 faL:-.5 uaR:-.4,-.5,.05 faR:-1 ${LEGS};.5|sp:.55,.15 uaL:-.85,-.4,.05 faL:-.35 uaR:-.3,-.5,.05 faR:-.9;
    1|hp:0,-.15 sp:-.05,-.25 ch:-.1,-.2 hd:-.15 uaL:-2.2,-.2,.3 faL:-.7 uaR:-1.3,-.3,.2 faR:-1.3;1.4|sp:.2,-.1 ch:.05 hd:0 uaL:-1.4,-.3,.1 faL:-.5 uaR:-.6,-.4,.05 faR:-1.1`) },
  // Marchand : les pièces dans la paume gauche, la droite les fait passer une à une ; la balance levée, on ajoute un poids
  count_coins: { d: 1.6, loop: 1, ev: '.4:click 1:click', k: K(`0|hd:.3 ch:.05 uaL:-.6,-.4,.05 faL:-1.4 haL:.2 uaR:-.55,-.35,.05 faR:-1.55;.4|uaR:-.6,-.3,.1 faR:-1.65 haR:.3;
    .7|uaR:-.5,-.4,.05 faR:-1.45 haR:0;1|uaR:-.62,-.3,.1 faR:-1.66 haR:.3;1.3|uaR:-.5,-.4,.05 faR:-1.45 haR:0`) },
  weigh_goods: { d: 2.2, loop: 1, ev: '.7:click', k: K(`0|hd:.05 ch:-.02 uaL:-1.5,-.1,.3 faL:-.9 uaR:-.9,-.3,.05 faR:-1;.7|uaR:-1.2,-.2,.15 faR:-.9 haR:.3;
    1.2|uaR:-1.1,-.25,.1 faR:-1.1 hd:-.05,.1;1.7|uaL:-1.45,-.1,.3 faL:-.95 uaR:-.85,-.3,.05 faR:-1.1 hd:.05`) },
  // Aubergiste : le pichet penche sur la chope tenue de l'autre main
  pour_ale: { d: 2, loop: 1, ev: '.6:squirt', k: '0|hd:.25 ch:.05 uaL:-.7,-.35,.05 faL:-1.3 uaR:-1,-.3,.1 faR:-1.2 haR:0;.6|uaR:-1.15,-.3,.15 faR:-1 haR:.6;1.3|uaR:-1.12,-.3,.15 faR:-1.02 haR:.65;1.7|uaR:-1,-.3,.1 faR:-1.2 haR:0' },
  // Prêtre : la main droite levée trace le signe sur l'assistance
  bless: { d: 2.6, loop: 1, k: K(`0|hd:-.05 ch:-.03 uaL:-.45,-.4,.05 faL:-1.4 uaR:-1.7,-.3,.15 faR:-.9 haR:-.3;.6|uaR:-1.45,-.3,.15 faR:-.85;1.1|uaR:-1.6,-.5,.05 faR:-.85;
    1.5|uaR:-1.6,-.05,.3 faR:-.85;2.1|uaR:-1.7,-.3,.15 faR:-.9`) },
  // Herboriste : le mortier contre le ventre, le pilon tourne ; nouer une botte de simples à la poutre, puis redescendre les bras
  grind_mortar: { d: 1.2, loop: 1, ev: '.6:grip', k: '0|sp:.2 ch:.12 hd:.35 uaL:-.5,-.4,.05 faL:-1.4 uaR:-.75,-.35,.05 faR:-1.15;.3|uaR:-.85,-.2,.15 faR:-1.05;.6|uaR:-.8,-.35,.05 faR:-.95;.9|uaR:-.7,-.5,-.05 faR:-1.1' },
  hang_herbs: { d: 3.2, loop: 1, ev: '1.3:rustle', k: K(`0|hd:.1 ua:-.6,-.35,.05 fa:-1.3;.8|hd:-.3 ch:-.08 ua:-2.5,-.2,.2 fa:-.6 ha:.2;1.3|uaR:-2.65,-.1,.25 faR:-.4 haR:.4;
    1.8|uaL:-2.6,-.3,.15 faL:-.5;2.4|hd:-.25 ua:-2.45,-.2,.2 fa:-.7;3|hd:.1 ch:0 ua:-.6,-.35,.05 fa:-1.3 ha:0`) },
  // Mage : la main droite trace une rune dans l'air, la gauche ouverte contre la poitrine ; assis, il médite
  trace_rune: { d: 2.4, loop: 1, ev: '.6:invoke', k: K(`0|hd:-.02 ch:-.03 uaL:-.7,-.4,.1 faL:-1.2 haL:-.3 uaR:-1.5,-.4,.1 faR:-.5;.6|uaR:-1.7,-.1,.3 faR:-.4;
    1.2|uaR:-1.3,-.1,.35 faR:-.45;1.8|uaR:-1.45,-.55,.05 faR:-.5`) },
  meditate: { d: 4, loop: 1, ...SEAT, k: `0|${SL} sp:-.02 ch:-.03 hd:.12 ua:-.45,-.25,.2 fa:-.9 ha:-.1;2|sp:-.04 ch:-.07 hd:.08;3.2|sp:-.02 ch:-.04 hd:.12` },
  // Soldat : l'exercice, le pas en avant et l'estoc, le retour en garde
  drill: { d: 1.6, loop: 1, ev: '.5:whoosh_s .55:scuff', k: K(`0|hp:0,-.25 sp:0,-.15 ch:0,-.1 uaR:-.5,-.4,.1 faR:-1.3 uaL:-.9,-.2,.2 faL:-.9 ${LEGS};
    .55|hp:0,.15,0,0,-.05,.08 sp:.15,.1 ch:.1,.15 uaR:-1.55,-.1,.1 faR:-.05 uaL:-.6,-.3,.1 faL:-1.2 thL:-.55 shL:.6;1.1|hp:0,-.2 sp:0,-.1 uaR:-.6,-.35,.1 faR:-1.2 uaL:-.85,-.2,.2 faL:-.9 thL:-.3 shL:.35`) },
  // Maison : battre le tapis pendu ; filer la laine au fuseau, la quenouille haute
  beat_rug: { d: 1, loop: 1, ev: '.45:shove', k: `0|sp:-.05,-.1 ch:-.05,-.15 uaR:-2.2,-.2,.35 faR:-1.3 uaL:-.3,-.5,.05 faL:-.6 ${LEGS};.45|sp:.15,.1 ch:.12,.15 uaR:-1.3,-.4,.05 faR:-.3;.7|uaR:-1.6,-.3,.2 faR:-.9` },
  spin_wool: { d: 2, loop: 1, k: '0|hd:.15 uaL:-1.9,-.3,.2 faL:-1.1 uaR:-.6,-.4,.05 faR:-1.2;.5|uaR:-.7,-.3,.1 faR:-1.1 haR:.4;1|uaR:-.6,-.4,.05 faR:-1.2 haR:-.3;1.5|uaL:-1.95,-.3,.2 faL:-1.05 haR:.4' },
  // Mendiant : assis, il agite sa sébile vers les passants et suit des yeux
  rattle_cup: { d: 2.4, loop: 1, ...SEAT, ev: '.25:click .5:click', k: K(`0|${SL} sp:.35 ch:.2 hd:.2 uaL:-.6,-.35,.05 faL:-1.3 uaR:-1.15,-.2,.1 faR:-.6 haR:.2;.25|uaR:-1.2,-.15,.1 faR:-.55 haR:-.2;
    .5|uaR:-1.15,-.2,.1 faR:-.6 haR:.2;1.4|hd:.1,.2;2.2|hd:.2,0`) },
  // Roulier : accroupi près de la roue, il tâte le moyeu ; debout, il serre la corde sur la charge
  check_wheel: { d: 2.8, loop: 1, ...SEAT, k: K(`0|${LOW} sp:.42 ch:.14 hd:.1,.2 uaR:-1.2,-.2,.3 faR:-.5 uaL:-.7,-.2,.05 faL:-.9;1|uaR:-1.35,-.1,.4 faR:-.3 haR:.3;1.6|hd:.1,-.1;
    2.2|uaR:-1.2,-.2,.3 faR:-.5 haR:0 hd:.1,.2`) },
  tie_load: { d: 1.4, loop: 1, ev: '.5:grip', k: K(`0|sp:-.05 ch:-.05 hd:-.1 uaL:-1.9,-.2,.15 faL:-.6 uaR:-1.75,-.2,.15 faR:-.8 ${LEGS};.5|hp:0,0,0,0,-.04,-.05 sp:-.15 ch:-.1 uaL:-1.4,-.25,.1 faL:-1.1 uaR:-1.3,-.25,.1 faR:-1.2;
    .9|sp:-.08 uaL:-1.85,-.2,.15 faL:-.65 uaR:-1.7,-.2,.15 faR:-.85`) }
};
