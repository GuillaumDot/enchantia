// www/src/elem_phys.js — Physique propre de l'Air/Vent et du Feu (CORE pur, 0 Three/DOM/aléa).
// Vent déterministe (vx, vz, speed, gust) piloté par climat + heure + pente du relief ; influence feu, évaporation, son et flore.
// Feu local (combustible, chaleur, braises, cendres) qui s'éteint avec le temps, est activé/poussé par le vent et éteint par l'eau.
import { hash2D } from './state.js';
import { getCell } from './grid.js';
import { slopeAt } from './relief.js';
import { windOf, transientOf } from './climate.js';
import { waterDepthAt } from './elem_water.js';

export const ELEM_AIR = Object.freeze({ baseSpd: [0.4, 2.8, 6.2, 11.5], gustAmp: 0.45, ridgeBoost: 0.6 });
export const ELEM_FIRE = Object.freeze({
  fuelMax: 120, burnRate: 1.4, windGain: 0.55, rainQuench: 6.5, waterQuench: 25,
  emberFuel: 18, spreadHeat: 55, spreadWind: 2.2, cap: 48,
});

const WOUT = { vx: 0, vz: 0, speed: 0, gust: 0, dir: 0, fr: 'nord' };
const SL = { sx: 0, sy: 0, slope: 0 };
const fkey = (x, y) => ((x + 4096) << 13) | ((y + 4096) & 8191);

// Vecteur vent local en (x, y) : climat + cycle thermique diurne + canalisation par le relief + rafales déterministes.
export function windVec(s, x = 0, y = 0, out = WOUT) {
  const w = windOf(s);
  const hour = (s.minute | 0) / 60;
  const diurnal = 0.8 + 0.35 * Math.sin(((hour - 6) / 24) * Math.PI * 2);
  let sp = ELEM_AIR.baseSpd[w.f | 0] * Math.max(0.5, diurnal);
  let vx = w.dx, vz = w.dy;
  if (s && s.grid) {
    slopeAt(s.grid, x, y, SL);
    sp *= 1 + Math.min(ELEM_AIR.ridgeBoost, SL.slope * 0.8);
    vx += SL.sx * 0.15; vz += SL.sy * 0.15;
  }
  const len = Math.hypot(vx, vz) || 1;
  vx /= len; vz /= len;
  const phase = (s.tick / 35) + ((hash2D(x >> 3, y >> 3, (s.seed | 0) ^ 0x41a) & 255) / 256) * 6.28;
  const gust = w.f ? Math.max(0, Math.sin(phase) * ELEM_AIR.gustAmp * w.f) : 0;
  const total = +(sp * (1 + gust * 0.35)).toFixed(3);
  out.vx = +(vx * total).toFixed(3);
  out.vz = +(vz * total).toFixed(3);
  out.speed = total;
  out.gust = +gust.toFixed(3);
  out.dir = w.dir;
  out.fr = w.fr;
  return out;
}

// Alignement [-1..+1] entre le vent local en (x0, y0) et la direction vers (x1, y1) : +1 = plein sous le vent, -1 = face au vent.
export function windDrift(s, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
  if (!(d > 0.01)) return 0;
  const w = windVec(s, x0, y0);
  if (!(w.speed > 0.05)) return 0;
  return +((w.vx * dx + w.vz * dy) / (w.speed * d)).toFixed(3);
}

// Registre transitoire des feux actifs (s.wt.fires, zéro impact sur la taille de sauvegarde).
export function firesOf(s) {
  const wt = transientOf(s);
  return wt.fires || (wt.fires = new Map());
}

export function fireState(s, x, y) {
  return s && s.wt && s.wt.fires ? s.wt.fires.get(fkey(x, y)) || null : null;
}

// Allume un feu en (x, y) avec combustible donné. Refuse si la case est sous l'eau.
export function lightFire(s, x, y, fuel = 80) {
  if (!s) return null;
  if (s.grid && waterDepthAt(s, x, y) > 0.04) return null;
  const F = firesOf(s), k = fkey(x, y);
  let f = F.get(k);
  if (!f) {
    if (F.size >= ELEM_FIRE.cap) { const first = F.keys().next().value; F.delete(first); }
    f = { x, y, fuel: 0, heat: 0, stage: 'flame', t: s.tick | 0 };
    F.set(k, f);
  }
  f.fuel = Math.min(ELEM_FIRE.fuelMax, Math.max(f.fuel, fuel));
  f.heat = Math.min(100, Math.max(f.heat, 35 + fuel * 0.4));
  f.stage = f.fuel > ELEM_FIRE.emberFuel ? 'flame' : 'ember';
  return f;
}

export function feedFire(s, x, y, amount = 30) {
  const f = fireState(s, x, y);
  if (!f) return lightFire(s, x, y, amount);
  f.fuel = Math.min(ELEM_FIRE.fuelMax, f.fuel + Math.max(0, amount));
  f.heat = Math.min(100, f.heat + amount * 0.5);
  f.stage = f.fuel > ELEM_FIRE.emberFuel ? 'flame' : 'ember';
  return f;
}

export function extinguishFire(s, x, y, power = 100) {
  const F = firesOf(s), k = fkey(x, y), f = F.get(k);
  if (!f) return false;
  f.heat = Math.max(0, f.heat - power);
  f.fuel = Math.max(0, f.fuel - power * 0.6);
  if (f.heat <= 1 || f.fuel <= 0.5) { F.delete(k); return true; }
  f.stage = f.fuel > ELEM_FIRE.emberFuel ? 'flame' : 'ember';
  return false;
}

// Pas temporel des feux (dtMin en minutes de jeu) : le combustible diminue, le vent attise et propage sous le vent,
// la pluie et l'eau éteignent. Retourne le nombre de feux éteints sur ce pas.
export function stepElemFire(s, dtMin = 10) {
  const F = s && s.wt && s.wt.fires;
  if (!F || !F.size) return 0;
  const dt = Math.max(0.05, dtMin) / 10;
  const rain = s.weather === 2 ? 1 : s.weather === 3 ? 1.8 : 0;
  let outCount = 0;
  const toSpread = [];
  for (const [k, f] of F) {
    const w = windVec(s, f.x, f.y);
    const wd = s.grid ? waterDepthAt(s, f.x, f.y) : 0;
    const windK = 1 + Math.min(1.8, (w.speed / 10) * ELEM_FIRE.windGain);
    f.fuel -= ELEM_FIRE.burnRate * windK * dt;
    const wet = rain > 0 && !(s.grid && (getCell(s.grid, f.x, f.y) >> 23) & 1) ? rain : 0; // sous un toit, la pluie ne l'atteint pas
    if (wet > 0) {
      f.heat -= ELEM_FIRE.rainQuench * wet * dt;
      f.fuel -= ELEM_FIRE.rainQuench * 0.4 * wet * dt;
    }
    if (wd > 0.04) {
      f.heat -= ELEM_FIRE.waterQuench * dt;
      f.fuel = 0;
    }
    if (f.fuel > ELEM_FIRE.emberFuel && wet === 0) {
      f.heat = Math.min(100, f.heat + (4 * windK - 2.5) * dt);
      f.stage = 'flame';
      if (!f.own && f.heat >= ELEM_FIRE.spreadHeat && w.speed >= ELEM_FIRE.spreadWind && F.size < ELEM_FIRE.cap) { // un foyer (f.own : hearth.js) est ceint de pierres : il ne gagne pas l'herbe
        const sx = f.x + Math.sign(Math.round(w.vx)), sy = f.y + Math.sign(Math.round(w.vz));
        if ((sx !== f.x || sy !== f.y) && s.grid) {
          const v = getCell(s.grid, sx, sy), surf = v & 15, cov = (v >> 10) & 3;
          if ((surf === 0 || surf === 5 || cov === 1 || cov === 2) && waterDepthAt(s, sx, sy) <= 0.02) {
            if ((hash2D(sx, sy, (s.tick | 0) ^ 0xf12e) & 15) < 3) toSpread.push([sx, sy, Math.min(45, f.fuel * 0.5)]);
          }
        }
      }
    } else if (f.fuel > 0) {
      f.stage = 'ember';
      f.heat = Math.max(5, f.heat - 6 * dt);
    }
    if (f.fuel <= 0 || f.heat <= 1) {
      f.stage = 'ash';
      F.delete(k);
      outCount++;
      if (f.own) f.own.out = 1; // le feu de camp qui le tenait est mort : cendres, jusqu'à ce qu'on le rallume (hearth.js)
      s.events.push({ t: 'fire_out', x: f.x, y: f.y, camp: f.own ? 1 : 0, why: wd > 0.04 ? 'water' : wet > 0 ? 'rain' : 'fuel', tick: s.tick });
    }
  }
  for (let i = 0; i < toSpread.length; i++) lightFire(s, toSpread[i][0], toSpread[i][1], toSpread[i][2]);
  return outCount;
}
