#!/usr/bin/env node
// tools/credits.mjs — Écrit www/credits.html (page Crédits du jeu, servie hors ligne par sw.js, lue par l'onglet Système > Crédits)
// à partir de docs/CREDITS_AUDIO.md (table écrite par `tools/audio_import.mjs --credits`). Les sons CC-BY-SA / CC-BY exigent auteur,
// source, licence et mention des modifications : la page les donne par auteur, avec la liste des fichiers.
//   node tools/credits.mjs           réécrit www/credits.html
//   node tools/credits.mjs --check   code 1 si la page n'est plus à jour (CI possible)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MD = path.join(ROOT, 'docs/CREDITS_AUDIO.md'), OUT = path.join(ROOT, 'www/credits.html'), MOD = path.join(ROOT, 'www/src/credits_text.js');
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const link = (t) => esc(t).replace(/(https?:\/\/[^\s,)]+)/g, '<a href="$1" rel="noopener">$1</a>');

export function creditsHtml(md) {
  const groups = new Map(), short = (L) => { const m = new Map(); for (const f of L) { const r = /^(.*?)_(\d+)\.mp3$/.exec(f) || [0, f.replace(/\.mp3$/, ''), 0]; if (!m.has(r[1])) m.set(r[1], []); m.get(r[1]).push(+r[2]); } return [...m].map(([k, n]) => (n.length > 1 ? `${k} ×${n.length}` : n[0] ? `${k}_${n[0]}` : k)).join(', '); }; // « beast_cow_idle ×5 »
  for (const l of md.split('\n')) {
    const m = /^\| ([\w.-]+\.mp3) \| ([^|]*) \| (.*) \|$/.exec(l);
    if (m) { const k = m[3].trim(); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m[1]); continue; }
  }
  const order = [...groups].sort((a, b) => b[1].length - a[1].length);
  const sec = order.map(([who, files]) => `<h3>${link(who)}</h3>\n<p class="f">${files.length} fichier${files.length > 1 ? 's' : ''} : ${short(files)}</p>`).join('\n');
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Enchantia — Crédits</title>
<style>body{background:#0b0c10;color:#e8dcc4;font:15px/1.55 Georgia,serif;max-width:760px;margin:0 auto;padding:max(16px,env(safe-area-inset-top)) 18px 48px}h1{font-weight:normal}h2{font-size:17px;margin-top:28px;color:#d08a3a}h3{font-size:15px;margin:18px 0 4px}a{color:#d08a3a;word-break:break-all}.f{font-size:12.5px;opacity:.8;margin:0}</style>
</head>
<body>
<main class="credits">
<h1>Crédits — Enchantia</h1>
<h2>Le jeu</h2>
<p>Code, monde, modèles 3D (générés par script, sans asset tiers), textures, icônes et musique synthétisée : création originale. Code source : <a href="https://github.com/GuillaumDot/enchantia" rel="noopener">github.com/GuillaumDot/enchantia</a>.</p>
<h2>Logiciels</h2>
<p>three.js, GLTFLoader et SkeletonUtils — © 2010-2026 three.js authors, licence MIT (<a href="https://github.com/mrdoob/three.js" rel="noopener">https://github.com/mrdoob/three.js</a>).</p>
<p>Anatomie des têtes (forme, traits, place des lèvres) : maillage et variantes de MakeHuman — © The MakeHuman team, versés au domaine public, CC0 1.0 (<a href="https://static.makehumancommunity.org/" rel="noopener">https://static.makehumancommunity.org/</a>). Réduits, greffés sur les corps du jeu et repeints.</p>
<h2>Police</h2>
<p>IM Fell English SC — © 2010 Igino Marini, SIL Open Font License 1.1 (texte complet : <a href="./fonts/OFL.txt">fonts/OFL.txt</a>).</p>
<h2>Sons et voix</h2>
<p>Vrais enregistrements libres. Modifications faites pour le jeu : coupés, silences retirés, fondus, niveau ramené, parfois hauteur changée (« @0.88 » dans la table des sources), boucles recousues, convertis en MP3. Les fichiers tirés d'œuvres sous CC-BY-SA 3.0 restent sous CC-BY-SA 3.0 (<a href="https://creativecommons.org/licenses/by-sa/3.0/" rel="noopener">https://creativecommons.org/licenses/by-sa/3.0/</a>), modifications comprises ; ceux sous CC-BY 3.0 sous CC-BY 3.0 (<a href="https://creativecommons.org/licenses/by/3.0/" rel="noopener">https://creativecommons.org/licenses/by/3.0/</a>) ; ceux sous CC-BY 4.0 sous CC-BY 4.0 (<a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">https://creativecommons.org/licenses/by/4.0/</a>) ; celui sous CC-BY-SA 4.0 sous CC-BY-SA 4.0 (<a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noopener">https://creativecommons.org/licenses/by-sa/4.0/</a>), modifications comprises. Là où la table dit « CC-BY 3.0 ou 4.0 », la version est celle de la page d'origine à la date du dépôt (lien dans la table). Fichier par fichier, la source d'origine est dans docs/CREDITS_AUDIO.md du dépôt.</p>
${sec}
</main>
<p class="back"><a href="./">← Retour au jeu</a></p>
</body>
</html>
`;
}

// Le même contenu pour l'onglet du jeu, sans réseau (un module : rien à aller chercher, hors ligne comme dans Capacitor).
export function creditsModule(html) {
  const inner = html.slice(html.indexOf('<main class="credits">') + 22, html.indexOf('</main>')).replace(/<h1>[^<]*<\/h1>\n?/, '').trim();
  return '// www/src/credits_text.js — Écrit par tools/credits.mjs depuis docs/CREDITS_AUDIO.md : ne pas modifier à la main.\n' +
    '// Contenu de www/credits.html (sans titre), posé par ui_credits.js dans l\'onglet Système > Crédits.\n' +
    `export const CREDITS_HTML = ${JSON.stringify(inner)};\n`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const html = creditsHtml(fs.readFileSync(MD, 'utf8')), mod = creditsModule(html), rd = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');
  if (process.argv.includes('--check')) { if (rd(OUT) !== html || rd(MOD) !== mod) { console.error('crédits pas à jour : node tools/credits.mjs'); process.exit(1); } console.log('crédits à jour'); }
  else { fs.writeFileSync(OUT, html); fs.writeFileSync(MOD, mod); console.log(`www/credits.html et www/src/credits_text.js écrits (${(html.length / 1024).toFixed(1)} Ko)`); }
}
