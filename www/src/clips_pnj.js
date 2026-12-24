// www/src/clips_pnj.js — Gestes du quotidien ajoutés par le lot PNJ (format et bibliothèque : anim_lib.js ; joués par idle_vary.js et le
// métier de forgeron). foot_reset : à l'arrêt, le pied libre se soulève à peine et se replace (droit ; « @l » : gauche), le bassin seul. forge_strike :
// la frappe du forgeron, quatre coups puis le fer retourné à la pince : armé 0,45 s (le buste se vrille), impact 0,08 s, rebond du marteau
// 0,25 s, retour 0,32 s ; la main gauche tient la pince sur l'enclume, jambe gauche devant.
const K = (s) => s.replace(/\n\s*/g, '');
const LEGS = 'hp:0,0,0,0,.01 thL:-.25 shL:.34 ftL:-.08 thR:.12 shR:.2 ftR:-.16', TONGS = 'uaL:-.55,0,.12 faL:-1.05 haL:0,0,.2';
const MID = 'uaR:-1.2,0,.25 faR:-1.3 ch:.08,0 sp:.04,0', TOP = 'uaR:-2.2,0,.35 faR:-1.75 ch:.02,.22 sp:0,.1 hd:.1';
const HIT = 'uaR:-.75,0,.15 faR:-.35 ch:.2,-.04 sp:.08,-.02 hd:.3', REB = 'uaR:-1.05,0,.2 faR:-.75 ch:.14,0 sp:.06,0 hd:.25';
const strike = (t) => `${t ? t + '|' + MID + ';' : ''}${+(t + 0.45).toFixed(2)}|${TOP};${+(t + 0.53).toFixed(2)}|${HIT};${+(t + 0.78).toFixed(2)}|${REB}`;
export const PNJ_CLIPS = {
  // Le pied droit se replace (0,45 s, bassin et jambes seulement)
  foot_reset: { d: 0.45, in: 0.12, out: 0.18, k: K(`0|thR:0 shR:0 ftR:0;
.06|thR:-.08,0,.01 shR:.05 ftR:0;
.15|thR:-.3,0,.05 shR:.55 ftR:-.15;
.22|thR:-.2,0,.06 shR:.42 ftR:-.2;
.3|thR:-.08,0,.08 shR:.15 ftR:-.02;
.38|thR:-.03,0,.04 shR:.06 ftR:.04;
.45|thR:0 shR:0 ftR:0`) },
  // Frappe de forge : 4 coups (1,1 s) puis le fer retourné (0,8 s)
  forge_strike: { d: 5.2, loop: 1, in: 0.3, ev: '.53:impact 1.63:impact 2.73:impact 3.83:impact',
    k: K(`0|${LEGS} ${TONGS} ${MID};${strike(0)};${strike(1.1)};${strike(2.2)};${strike(3.3)};4.4|${MID} ${TONGS};
      4.65|uaL:-.85,0,.12 faL:-1.35 haL:0,0,1.4 hd:.2;4.95|uaL:-.6,0,.12 faL:-1.1 haL:0,0,-.2;5.2|${LEGS} ${TONGS} ${MID}`) }
};
