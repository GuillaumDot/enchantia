// www/src/vault_ui.js — Le héros court vers une barrière : il la passe, sans bouton et sans s'arrêter. Appelé au moment du pas (input_move.js),
// avec la vraie direction du stick. Au pas, rien ne part tout seul : on bute, puis on enjambe (ui_climb.climbBump, bouton « Enjamber »).
import { vaultPlan, vaultGo, vaulting } from './vault.js';
import { stepVaultFx } from './vault_fx.js';

export const VUI = Object.freeze({ see: 0.55, turn: 0.3, tour: 6 }); // sur une case où l'on passe, ce qui se saute quand même (m, rad) ; trajet au tap : cases de détour qui valent un passage par-dessus

// Le pas du héros p vers d (case voisine) ; (wx, wy) : où pointe vraiment le stick. { x, y } la case où il retombe, ou null : un pas ordinaire.
export function vaultStep(app, p, d, wx, wy, run) {
  const s = app.state, i = s.playerIdx; if (s.combat || !s.blocked) return null;
  const x = p.gridX, y = p.gridY, wall = s.blocked(x + d.dx, y + d.dy) || (d.dx && d.dy && (s.blocked(x + d.dx, y) || s.blocked(x, y + d.dy)));
  const v = vaultPlan(s, i, wx, wy, run); if (!v) return null;
  if (!wall && (v.h < VUI.see || Math.acos(Math.min(1, (v.ux * wx + v.uy * wy) / Math.hypot(wx, wy))) > VUI.turn)) return null; // la voie est libre : seulement ce qui est droit devant
  vaultGo(s, i, v); s.events.push({ t: 'move', idx: i, x: v.tx, y: v.ty, tick: s.tick }); stepVaultFx(app); return { x: v.tx, y: v.ty };
}
vaultStep.busy = (app) => { // il est encore au-dessus : le pas suivant attend que son corps ait fini
  const s = app.state, i = s.playerIdx; if (!vaulting(s, i)) return false; stepVaultFx(app); const m = app.ctx && app.ctx.entityMeshes && app.ctx.entityMeshes.get(i + 1); if (!m || m.userData.vlt !== null) return true;
  delete s.up.vt[i]; return false;
};

// Trajet au tap : le chemin P (cases [x, y]) fait un long détour et la barrière est là : par-dessus.
vaultStep.tour = (app, p, P, tap) => {
  const dx = tap.x - p.gridX, dy = tap.y - p.gridY, dist = Math.max(Math.abs(dx), Math.abs(dy)), n = P.length; if (dist < 2) return null;
  const end = n ? P[n - 1] : null, gap = end ? Math.max(Math.abs(end[0] - tap.x), Math.abs(end[1] - tap.y)) : 9; if (gap <= 1 && n < dist + VUI.tour) return null; // un but plein (maison, puits) : le chemin s'arrête à côté (collide.pathTo), ce n'est pas un chemin manqué
  return vaultStep(app, p, { dx: Math.sign(dx), dy: Math.sign(dy) }, dx, dy, false);
};
