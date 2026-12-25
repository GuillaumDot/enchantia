// www/src/moot_tick.js — Branche les réunions et la justice publique sur le cœur (pur, 0 DOM/Three/aléa), appelé par law_tick :
//   installMoots(s)      crochets : la foule (moot_go.js), le jugement (trial.js), les mots des nouvelles (moot_news.js), les pris vivants ;
//   stepMootLife(s, clk, edits)  chaque minute : l'agenda (moot.js), ceux que l'on mène (trial_end.js) ; à l'aube : qui convoque son monde
//                        (moot_say.js, moot_band.js). edits : les lois changées ce matin (laws.lawsDay).
import { stepMoots, mtOf } from './moot.js';
import { installMootGo } from './moot_go.js';
import { mootsDay, noteEdicts } from './moot_say.js';
import { installTrial } from './trial.js';
import { stepLed } from './trial_end.js';
import './trial_rope.js';
import { installMootNews } from './moot_news.js';
import { bandsDay, bandTap } from './moot_band.js';
import { installTrialSrc } from './trial_src.js';
import { installTrialMe, stepMe } from './trial_me.js';
import './trial_voice.js';

export function installMoots(s) {
  if (s.w) mtOf(s); s._moot = undefined; installMootGo(s); installTrial(); installTrialSrc(); installTrialMe(s); installMootNews(s);
  if (!(s.taps || (s.taps = [])).includes(bandTap)) s.taps.push(bandTap); return s;
}
export function stepMootLife(s, clk, edits = []) {
  if (!clk || !s.w) return 0; let k = 0;
  if (clk === 2) { noteEdicts(s, edits); k += mootsDay(s) + bandsDay(s); }
  stepMe(s); k += stepMoots(s); stepLed(s); return k;
}
