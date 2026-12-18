#!/usr/bin/env node
// tools/pr.mjs — Pousser la branche et ouvrir (ou mettre à jour) sa PR en une commande, puis suivre la CI.
//   node tools/pr.mjs --title "Titre" --body /tmp/corps.md   pousse (4 essais), crée la PR ou met à jour celle de la branche,
//                                                            assigne le propriétaire du dépôt, demande sa relecture s'il n'est pas l'auteur
//   node tools/pr.mjs --body /tmp/corps.md                   met à jour le corps seul (titre gardé)
//   node tools/pr.mjs --ci [N]                               état des jobs CI de la PR N (défaut : celle de la branche), un par ligne
// Le corps doit commencer par les lignes d'attribution données au fil (<!-- claude-projects-attribution ... -->) : l'outil refuse sinon.
// Passe par `gh api` (REST), seul chemin ouvert ici (gh pr et GraphQL sont refusés). Ne pousse jamais sur main.
import { spawnSync } from 'child_process';
import fs from 'fs';
import { ROOT } from './lib/repo.mjs';

const argv = process.argv, has = (k) => argv.includes(k), arg = (k, d) => { const i = argv.indexOf(k); return i > 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const sh = (cmd, a, input) => spawnSync(cmd, a, { cwd: ROOT, encoding: 'utf8', input });
const die = (m) => { console.error('✗ ' + m); process.exit(1); };
const api = (method, url, body) => {
  const r = sh('gh', ['api', '-X', method, url].concat(body ? ['--input', '-'] : []), body ? JSON.stringify(body) : undefined);
  if (r.status) return { err: (r.stderr || r.stdout).trim().split('\n')[0] };
  try { return { v: JSON.parse(r.stdout || 'null') }; } catch { return { v: r.stdout }; }
};
const url = sh('git', ['remote', 'get-url', 'origin']).stdout.trim(), m = /github\.com[/:]([^/]+)\/([^/.]+)/.exec(url);
if (!m) die('remote origin illisible : ' + url);
const R = `repos/${m[1]}/${m[2]}`, branch = sh('git', ['rev-parse', '--abbrev-ref', 'HEAD']).stdout.trim();
const prOf = () => { const r = api('GET', `${R}/pulls?state=open&head=${m[1]}:${branch}`); return r.v && r.v[0]; };

if (has('--ci')) { // jobs de la CI sur la tête de la PR
  const n = arg('--ci', null), pr = n ? api('GET', `${R}/pulls/${n}`).v : prOf();
  if (!pr || !pr.head) die('PR introuvable');
  const runs = api('GET', `${R}/commits/${pr.head.sha}/check-runs?per_page=100`).v || { check_runs: [] };
  console.log(`PR ${pr.number} ${pr.head.sha.slice(0, 7)} ${pr.mergeable_state || ''}`);
  for (const c of runs.check_runs) console.log(`${c.conclusion === 'success' ? '✓' : ['skipped', 'neutral'].includes(c.conclusion) ? '·' : c.conclusion ? '✗' : '…'} ${c.name.padEnd(10)} ${c.conclusion || c.status}${c.conclusion && !['success', 'skipped', 'neutral'].includes(c.conclusion) ? '  ' + c.html_url : ''}`);
  process.exit(runs.check_runs.some((c) => c.conclusion && !['success', 'skipped', 'neutral'].includes(c.conclusion)) ? 1 : 0);
}

if (!branch || branch === 'main' || branch === 'HEAD') die(`branche « ${branch} » : partir d'une branche de fil, jamais de main`);
const bodyFile = arg('--body', null), title = arg('--title', null);
const body = bodyFile ? fs.readFileSync(bodyFile, 'utf8') : null;
if (bodyFile && !body.trim()) die('corps vide : ' + bodyFile);
let pr = prOf();
if (!pr && (!title || !body)) die('pas encore de PR pour ' + branch + ' : --title et --body sont requis');
if (body && !/^<!-- claude-projects-attribution: /.test(body.trimStart())) die('le corps doit commencer par les lignes d\'attribution du fil (<!-- claude-projects-attribution ... -->)');
if (sh('git', ['status', '--porcelain', '--untracked-files=no']).stdout.trim()) console.log('! fichiers suivis modifiés non commités : ils ne partent pas');

// Push avec 4 essais (2, 4, 8, 16 s) sur erreur réseau.
for (let k = 0, wait = 2; ; k++, wait *= 2) {
  const r = sh('git', ['push', '-u', 'origin', branch]);
  if (!r.status) { console.log('✓ poussé : ' + branch); break; }
  const e = r.stderr || '';
  if (/rejected|non-fast-forward|fetch first/.test(e)) die('push refusé (la branche distante a des commits) : git fetch origin ' + branch + ' && git merge --no-edit FETCH_HEAD, puis relancer\n' + e);
  if (k === 3) die('push impossible après 4 essais :\n' + e);
  console.log(`… push raté, nouvel essai dans ${wait} s`); spawnSync('sleep', [String(wait)]);
}

if (pr) {
  const patch = Object.assign({}, title ? { title } : {}, body ? { body } : {});
  if (Object.keys(patch).length) { const r = api('PATCH', `${R}/pulls/${pr.number}`, patch); if (r.err) die('mise à jour refusée : ' + r.err); }
  console.log(`✓ PR ${pr.number} mise à jour : ${pr.html_url}`);
} else {
  const r = api('POST', `${R}/pulls`, { title, body, head: branch, base: arg('--base', 'main'), draft: has('--draft') });
  if (r.err) die('création refusée : ' + r.err);
  pr = r.v; console.log(`✓ PR ${pr.number} ouverte : ${pr.html_url}`);
  const owner = m[1].toLowerCase() === 'guillaumdot' ? 'GuillaumDot' : m[1];
  const a = api('POST', `repos/${m[1]}/${m[2]}/issues/${pr.number}/assignees`, { assignees: [owner] });
  console.log(a.err ? '! assignation : ' + a.err : '✓ assignée à ' + owner);
  if ((pr.user && pr.user.login || '').toLowerCase() !== owner.toLowerCase()) {
    const q = api('POST', `${R}/pulls/${pr.number}/requested_reviewers`, { reviewers: [owner] });
    console.log(q.err ? '! relecture : ' + q.err : '✓ relecture demandée à ' + owner);
  }
}
console.log(`Ensuite : subscribe_pr_activity (PR ${pr.number}) ; état CI : node tools/pr.mjs --ci ${pr.number}`);
