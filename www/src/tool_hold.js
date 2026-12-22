// www/src/tool_hold.js — Quel outil est en main cette image, et comment il paraît (pur : ne touche qu'à l'échelle de l'objet ; gfx_grip.work
// l'appelle). L'outil suit le geste (grip.WORK_TOOL), mais on ne le range pas pour souffler, hocher la tête ou dire une phrase : un geste
// qui laisse le bras droit à la tenue garde l'outil de la tenue ; un souffle ou une phrase garde celui qu'on avait (G.hld : tenu d'une main,
// le long manche debout, gfx_grip_heft.carryUp). Il paraît et s'efface en 0,25 s au lieu d'éclore dans la main.
import { workTool } from './grip.js';

export const THOLD = Object.freeze({ fade: 0.25, butt: -0.03 }); // s ; talon des outils du kit (m)
const KEEP = /^(breath_|talk_tool)/, sm = (x) => x * x * (3 - 2 * x), live = (e) => (e && !e.out ? e.D : null);

// F : anim_flow ; u.gripTool : outil imposé (planches) ; G : état de la prise { armed, hand, wk : l'outil monté }. Rend la sorte d'outil, '' si aucun.
export function toolNow(F, u, G) {
  G.hld = 0; if (G.armed) return ''; if (u.gripTool) return u.gripTool; if (!F) return '';
  const A = live(F.act), S = live(F.stance), D = A && (!S || !A.mask || A.mask.ar) ? A : S; if (!D) return ''; // le bras droit que ce geste ne prend pas reste à la tenue, l'outil avec
  if (KEEP.test(D.name)) { const k = D === A && S && !KEEP.test(S.name) ? tool(S.name, G) : G.wk || ''; G.hld = k ? 1 : 0; return k; }
  return tool(D.name, G);
}
// L'outil de rôle (ToolMount : la houe du paysan, le bâton) quitte la main qui porte une caisse ou un seau (hand_item.js), et y revient ensuite. G.tmHid : celui qu'on a rangé.
toolNow.role = (G, tm, full) => {
  if (G.tmHid && (!full || G.tmHid !== tm)) { G.tmHid.visible = true; G.tmHid = null; } if (full && tm && tm.visible) { tm.visible = false; G.tmHid = tm; }
};
function tool(a, G) { if (a !== G.wa) { G.wa = a; G.wt = workTool(a, G.hand); } return G.wt || ''; } // relu quand le geste change

const size = (o) => o.scale.setScalar(Math.max(0.001, sm(o.userData.fd)));
export function fadeIn(G, o) { const U = o.userData; if (G.wx === o) G.wx = null; else U.fd = 0; if (U.butt === undefined) U.butt = THOLD.butt; size(o); } // celui qui s'effaçait revient : il repart d'où il en est
export function fadeOut(G, o) { if (G.wx && G.wx !== o) G.wx.removeFromParent(); G.wx = o; }
export function fadeStep(G, dt) { // par image : G.wo paraît, G.wx s'efface dans la main
  const o = G.wo, x = G.wx, k = (dt || 0) / THOLD.fade;
  if (o && o.userData.fd < 1) { o.userData.fd = Math.min(1, o.userData.fd + k); size(o); }
  if (x && (x.userData.fd = Math.max(0, (x.userData.fd ?? 1) - k)) > 0) size(x); else if (x) { x.removeFromParent(); x.scale.setScalar(1); G.wx = null; }
}
