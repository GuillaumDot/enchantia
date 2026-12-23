#!/usr/bin/env node
// tools/voice_plan.mjs — Voix des habitants et cris des bêtes : la table des prises (tools/voice_plan.json), lue par tools/audio_import.mjs.
// Une prise = [source, auteur (indice dans « who »), origine]. Source = '<racine>:<chemin dans le dépôt>[@vitesse][#début-fin en s]'. Les racines
// (« roots ») sont des clones publics rangés sous <--src>/voix/<dépôt> ; 0 A.D. (Z) et Flare (F) gardent les racines d'audio_import. Une banque
// vp_<id> = une seule personne (« banks » : sexe, parler du jeu, langue d'origine, hauteur). Les niveaux se règlent ici, par famille, jamais dans
// le jeu : repos des bêtes -21 dB, alerte et blessure -18, attaque -17 ; phrases -19 ; soupir -26, ronflement -24.
//   node tools/audio_import.mjs --only '^(vp_|vo_|beast_|amb_owl|amb_wolf_howl)' --banks --credits     (ré)importe tout
//   node tools/voice_plan.mjs            résumé : clés, prises, licences, dépôts
//   node tools/voice_plan.mjs --fetch    où trouver chaque dépôt et les fichiers à en tirer (rien n'est dans git)
import { readFileSync } from 'fs';

const J = JSON.parse(readFileSync(new URL('./voice_plan.json', import.meta.url), 'utf8'));
export const VOICE_ROOTS = Object.fromEntries(Object.entries(J.roots).map(([k, v]) => [k, v.dir]));
export const VOICE_BANKS = J.banks;
const VO = { pain: -18, oldpain: -19, effort: -20, attack: -18, death: -18, fear: -18, laugh: -20, chuckle: -21, cough: -20, sneeze: -20, sigh: -26, yawn: -24, sob: -22, gasp: -23, hum: -24, groan: -21, snore: -24,
  whistle: -22, baby: -20, drunk: -22, throat: -23 };
const ST = { idle: -21, alert: -20, attack: -19, hurt: -19.5, death: -19.5 }, YARD = { rooster: -19, chick: -24, lamb: -21, calf: -21, puppy: -22, kid: -21 };
// Ces prises-là sortaient plus fort que les cris qu'elles remplacent (énergie d'un coup, fichiers et banc du moteur) : ramenées à leur niveau, en dB.
const SOFT = { beast_hound_attack: -6, beast_cow_attack: -1, beast_stag_idle: -3.5, beast_stag_death: -3.5, beast_horse_hurt: -3.5, beast_boar_alert: -3, beast_chicken_attack: -3.5, beast_lynx_alert: -5, beast_fox_idle: -3, beast_lynx_attack: -2,
  beast_bear_attack: -2.5, beast_horse_attack: -1.5, beast_chicken_death: -1.5, beast_lynx_hurt: -1.5, beast_wolf_hurt: -1.5, beast_boar_death: -1.5, beast_wolf_alert: -1, beast_horse_alert: -1, amb_wolf_howl: -2 };
// Réglage d'import d'une clé. Tout est en 22 050 Hz, 40 kbit/s mono : la voix et la chaîne 3D du jeu n'ont rien au-dessus de 10 kHz.
export function voiceOpts(key) {
  const o = { sr: 22050, kbps: 40, fin: 0.005, tail: 0.03 }; let m;
  if (/^vp_/.test(key)) return { ...o, db: -19, fin: 0.008 }; // 0 A.D. : fichiers coupés à ras, un fondu de 8 ms à l'entrée
  if ((m = /^vo_([a-z]+)/.exec(key))) return { ...o, db: VO[m[1]] ?? -20, tail: /sigh|yawn|snore|hum/.test(m[1]) ? 0.06 : 0.03 };
  if ((m = /^beast_[a-z]+_(idle|alert|attack|hurt|death)$/.exec(key))) return { ...o, db: ST[m[1]] + (SOFT[key] || 0) };
  if ((m = /^beast_([a-z]+)$/.exec(key))) return { ...o, db: YARD[m[1]] ?? -21 };
  return { ...o, db: (key === 'amb_owl' ? -18 : -17) + (SOFT[key] || 0), tail: key === 'amb_owl' ? 0.3 : 0.6 }; // la chouette et le loup au loin : niveaux des prises qu'ils remplacent
}
export const VOICE_PLAN = J.rows.map((r) => [r.key, r.takes.map((t) => t[0]), voiceOpts(r.key)]);
const TAKE = new Map(); for (const r of J.rows) for (const t of r.takes) TAKE.set(t[0], t);
const where = (spec) => { const k = spec.slice(0, spec.indexOf(':')), R = J.roots[k]; return (R ? R.name + ' : ' : '') + spec.slice(k.length + 1); };
// Auteur et licence d'une source ('' : pas une voix, audio_plan.mjs répond) ; voiceWho.src : dépôt, chemin, coupe et page d'origine.
export const voiceWho = (spec) => { const t = TAKE.get(spec); return t ? J.who[t[1]] : ''; };
voiceWho.src = (spec) => { const t = TAKE.get(spec); return t ? where(spec) + (t[2] ? ' · ' + t[2] : '') : ''; };
voiceWho.repos = () => Object.values(J.roots).map((r) => `${r.url.replace(/^https?:\/\//, '')} (${r.name})`).join(', ');

if (process.argv[1] && process.argv[1].endsWith('voice_plan.mjs')) {
  const n = (re) => J.rows.filter((r) => re.test(r.key)), cnt = (L) => `${L.length} clés, ${L.reduce((a, r) => a + r.takes.length, 0)} prises`, lic = {}, rep = {};
  for (const t of TAKE.values()) { const l = J.who[t[1]].split(' — ').pop(), k = t[0].slice(0, t[0].indexOf(':')); lic[l] = (lic[l] || 0) + 1; (rep[k] = rep[k] || new Set()).add(t[0].slice(k.length + 1).split(/[@#]/)[0]); }
  if (process.argv.includes('--fetch')) { for (const k in rep) { const R = J.roots[k]; console.log(`\n# ${k} : ${R ? `${R.name}, ${R.url} -> <src>/${R.dir}` : k === 'Z' ? '0 A.D., github.com/0ad/0ad -> <src>/zad (binaries/data/mods/public/audio)' : 'Flare, github.com/flareteam/flare-game -> <src>/flare (mods/fantasycore)'}\n${[...rep[k]].sort().join('\n')}`); } }
  else { console.log(`phrases ${cnt(n(/^vp_/))} (${Object.keys(J.banks).length} personnes : ${Object.entries(J.banks).map(([k, b]) => `${k} ${b.tongue}/${b.lang}`).join(', ')})`);
    console.log(`sans mots ${cnt(n(/^vo_/))} · bêtes ${cnt(n(/^beast_/))} · nuit ${cnt(n(/^amb_/))}`); console.log('licences :', Object.entries(lic).map(([k, v]) => `${k} ×${v}`).join(', '));
    console.log('dépôts :', Object.entries(rep).map(([k, v]) => `${k} ×${v.size}`).join(', ')); }
}
