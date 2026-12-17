// www/src/clips_p2.js — Gestes ajoutés par le lot P2 des PNJ (format et bibliothèque : anim_lib.js ; joués par idle_mood.js, gait_env.js,
// talk_more.js). blow_hands : on souffle dans ses mains jointes devant la bouche, puis on les frotte (froid). freeze : sidéré, raide, bras
// serrés, mains remontées devant la poitrine (tenue). sleep_turn : le dormeur se tourne à demi sur le flanc puis se recale sur le dos (lit).
// hand_shoulder : la main droite se pose sur l'épaule de l'autre, le buste penché vers lui (consoler). hands_knees : essoufflé dans une
// montée, les mains sur les genoux, le buste plié (gardé en marchant).
const K = (s) => s.replace(/\n\s*/g, '');
const CUP = 'ua:-1.3,-1,.1 fa:-1.95 ha:.1 ch:.08 hd:.12'; // mains jointes à 4 cm, 0,25 m devant la tête (mesuré en jeu)
const BED = 'hp:-1.57,0,0,0,-.82,0 sp:-.05 ch:0 hd:.1,.3 uaL:.05,-1.4,.15 faL:-1.4 uaR:0,-.5,.3 faR:-.12 thL:-.15,0,.1 shL:.3 thR:0,0,.12 shR:.05';
const SIDE = 'hp:-1.57,.55,0,0,-.78,0 sp:-.1 ch:.08 hd:.18,.1 uaL:-.3,-1.1,.3 faL:-1.2 uaR:-.4,-.6,.2 faR:-.5 thL:-.55,0,.05 shL:.8 thR:-.35,0,.12 shR:.6';
const FRZ = 'ua:-.18,0,-.22 fa:-.95 ha:.15 ch:-.05 nk:-.04 hd:-.06';
const KNEE = 'ua:-.62,0,.12 fa:-.18 ha:.1 ch:.62 nk:-.18 hd:-.22';
export const P2_CLIPS = {
  // Souffler dans ses mains (1,6 s, boucle) : les mains montent, le souffle (buste qui se creuse), on frotte, on repart
  blow_hands: { d: 1.6, loop: 1, in: 0.4, out: 0.4, k: K(`0|${CUP};.35|${CUP} ch:.02;.75|${CUP} ch:.1 hd:.2;
    1.05|ua:-1.35,-1.3,.2 fa:-1.6 ha:.25 ch:.1 hd:.1;1.3|ua:-1.3,-1.2,.15 fa:-1.75 ha:0 ch:.08 hd:.1;1.6|${CUP}`) },
  // Sidéré (1,25 s, boucle) : raide, la respiration rapide (0,8 Hz) soulève à peine la poitrine
  freeze: { d: 1.25, loop: 1, in: 0.12, out: 0.4, k: K(`0|${FRZ};.62|${FRZ} ch:-.08;1.25|${FRZ}`) },
  // Le dormeur se tourne à demi (1,4 s) et se recale sur le dos
  sleep_turn: { d: 1.4, in: 0.4, out: 0.4, k: K(`0|${BED};.35|${SIDE};.7|${SIDE} hd:.2,.05;1.05|hp:-1.57,.2,0,0,-.8,0 sp:-.08 ch:.03 hd:.12,.22;1.4|${BED}`) },
  // Main sur l'épaule (3,6 s) : approche 0,6 s, posée, retirée en 0,5 s
  hand_shoulder: { d: 3.6, in: 0.25, out: 0.35, k: K(`0|uaR:0,0,.05 faR:-.12 ch:0 hd:0;.6|uaR:-1.3,.2,.05 faR:-.35 haR:.15 ch:.12 hd:.12,-.12,.08;
    2.2|uaR:-1.28,.2,.05 faR:-.38 haR:.15 ch:.14 hd:.14,-.1,.1;3.1|uaR:-1.25,.2,.05 faR:-.35 haR:.15 ch:.12 hd:.12,-.12,.08;3.6|uaR:0,0,.05 faR:-.12 ch:0 hd:0`) },
  // Mains sur les genoux (2,4 s, boucle) : le souffle soulève le dos
  hands_knees: { d: 2.4, loop: 1, in: 0.35, out: 0.4, k: K(`0|${KNEE};.6|${KNEE} ch:.56;1.2|${KNEE};1.8|${KNEE} ch:.56;2.4|${KNEE}`) }
};
