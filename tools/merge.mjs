#!/usr/bin/env node
// tools/merge.mjs — Fusionner des PR par lot, et le prévoir avant.
//   node tools/merge.mjs plan 85 86 89 …   prévision sans rien toucher (copie de travail jetable sur origin/main) : qui passe seul,
//                                           quels fichiers de code se heurtent, modules > 220 lignes après fusion, événements de même
//                                           nom émis par deux fils, commentaires qui avalent du code, points LINK. --test : + suite Node.
//                                           Les conflits de code sont tentés par union (--no-union pour l'éviter) : « à relire ».
//   node tools/merge.mjs run 85 86 …       fusion réelle dans la branche courante (propre), une PR après l'autre, dans cet ordre :
//                                           git merge --no-ff (commit de fusion, pas de squash : GitHub marque la PR fusionnée),
//                                           sw.js / test.html résolus seuls, EXPORTS resynchronisés. Arrêt au premier conflit de code :
//                                           le trancher, `git commit`, puis relancer la même commande (les PR déjà fusionnées sont sautées).
//   node tools/merge.mjs run … --union      idem, et les conflits de code sont tentés par union des deux côtés (fichiers à relire).
//   node tools/merge.mjs resolve [--union] après un `git merge` à la main : résout sw.js et test.html (et le code avec --union).
// Une PR = son numéro (lu avec gh api) ou un nom de branche. Toujours finir par `node tools/check.mjs` (et le soak si grid.edits bouge).
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { ROOT, eventsOf, statesOf, paint, ok, ko, warn } from './lib/repo.mjs';
import { mergeText } from './lib/diff3.mjs';

const LISTS = ['www/sw.js', 'www/test.html'];
const sh = (cwd, cmd, a, opt = {}) => spawnSync(cmd, a, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, ...opt });
const git = (cwd, ...a) => sh(cwd, 'git', a);
const out = (r) => (r.stdout || '').trim();
const [mode, ...rest] = process.argv.slice(2), flags = new Set(rest.filter((a) => a.startsWith('--'))), ids = rest.filter((a) => !a.startsWith('--'));
const slug = (() => { const u = out(git(ROOT, 'remote', 'get-url', 'origin')).replace(/\.git$/, '').split('/'); return u.slice(-2).join('/'); })();

// PR ou branche -> { label, ref, sha, title }
function resolveRef(id) {
  let ref = id, title = '', label = id;
  if (/^\d+$/.test(id)) {
    const r = sh(ROOT, 'gh', ['api', `repos/${slug}/pulls/${id}`, '--jq', '.head.ref + "\\t" + .title']);
    if (r.status) throw new Error(`PR ${id} illisible (gh api) : ${(r.stderr || '').trim().slice(0, 200)}`);
    [ref, title] = out(r).split('\t'); label = `PR ${id}`;
  }
  const f = git(ROOT, 'fetch', '-q', 'origin', ref);
  if (f.status) throw new Error(`git fetch origin ${ref} : ${(f.stderr || '').trim()}`);
  return { label, ref, title, sha: out(git(ROOT, 'rev-parse', 'FETCH_HEAD')) };
}

// Résout les conflits de `cwd` : sw.js / test.html toujours ; les autres fichiers seulement avec union (fusion mot à mot des deux
// côtés : deux pas ajoutés dans sim_core, deux imports au même endroit). Rend { left, unioned } (encore en conflit, unis à relire).
export function resolveLists(cwd, union = false) {
  const unmerged = () => [...new Set(out(git(cwd, 'diff', '--name-only', '--diff-filter=U')).split('\n').filter(Boolean))], unioned = [];
  for (const f of unmerged().filter((x) => LISTS.includes(x) || (union && /\.(m?js|html|css|md)$/.test(x)))) {
    const v = (n) => { const r = git(cwd, 'show', `:${n}:${f}`); return r.status ? '' : r.stdout; };
    const r = mergeText(v(1), v(2), v(3)), list = LISTS.includes(f);
    if (r.conflicts) { warn(`${f} : ${r.conflicts} zone(s) à trancher à la main`); if (list) fs.writeFileSync(path.join(cwd, f), r.text); continue; }
    const bad = /\.(m?js|html)$/.test(f) ? syntaxOf(cwd, f, r.text) : null;
    if (bad) { warn(`${f} : fusion automatique invalide (${bad}), laissée en conflit`); continue; }
    fs.writeFileSync(path.join(cwd, f), r.text); git(cwd, 'add', f);
    if (list) ok(`${f} résolu (listes et blocs de tests réunis)`); else { unioned.push(f); warn(`${f} résolu par union des deux côtés : À RELIRE (ordre des appels, doublons)`); }
  }
  return { left: unmerged(), unioned };
}
function syntaxOf(cwd, f, text) {
  const tmp = path.join(os.tmpdir(), `mg_${process.pid}.mjs`);
  fs.writeFileSync(tmp, f.endsWith('.html') ? ((text.match(/<script type="module">([\s\S]*?)<\/script>/) || [])[1] || '') : text);
  const r = sh(cwd, process.execPath, ['--check', tmp]); fs.rmSync(tmp, { force: true });
  return r.status ? (r.stderr || '').split('\n').find((l) => /Error/.test(l)) || 'syntaxe' : null;
}
// EXPORTS = exports réels après fusion (deux fils ont pu toucher le même module).
function syncExports(cwd) {
  const r = sh(cwd, process.execPath, [path.join(cwd, 'tools', 'addmod.mjs'), '--sync']);
  if (r.status) warn('EXPORTS : ' + (r.stdout + r.stderr).trim().split('\n').pop());
  return /synchronisés/.test(r.stdout);
}

// Fusionne une PR dans cwd. Rend { ok, files } (files = conflits de code restants).
function mergeOne(cwd, p, commit, union) {
  const msg = `Fusion de la ${p.label}${p.title ? ` (${p.title})` : ''}`;
  if (git(cwd, 'merge-base', '--is-ancestor', p.sha, 'HEAD').status === 0) { ok(`${p.label} déjà fusionnée, sautée`); return { ok: true, skip: true, files: [] }; }
  const m = git(cwd, 'merge', '--no-ff', '--no-commit', p.sha);
  if (m.status && /overwritten by merge/.test(m.stderr || '')) return { ok: false, files: [], err: 'git refuse la fusion, des fichiers de la copie diffèrent (prévoir depuis main : tools/ est recopié dans la copie jetable) : ' + (m.stderr.match(/^\s+(\S+)$/m) || ['', '?'])[1] };
  const { left, unioned } = m.status ? resolveLists(cwd, union) : { left: [], unioned: [] };
  if (left.length) return { ok: false, files: left, unioned };
  if (fs.existsSync(path.join(cwd, 'tools', 'addmod.mjs')) && syncExports(cwd)) git(cwd, 'add', 'www/test.html');
  const c = commit(msg + (unioned.length ? `\n\nRésolu par union des deux côtés (relu) : ${unioned.join(', ')}` : '')); if (c.status) return { ok: false, files: [], err: (c.stderr || c.stdout).trim() };
  ok(`${p.label} fusionnée${unioned.length ? ' (union à relire : ' + unioned.join(', ') + ')' : m.status ? ' (listes résolues seules)' : ''}`);
  return { ok: true, files: [], unioned };
}

if (mode === 'resolve') {
  const { left } = resolveLists(ROOT, flags.has('--union'));
  left.length ? (ko('encore en conflit : ' + left.join(', ')), process.exit(2)) : ok('plus de conflit : relire, puis git commit');
  process.exit(0);
}

if (mode === 'run') {
  if (out(git(ROOT, 'status', '--porcelain', '--untracked-files=no'))) { ko('copie de travail modifiée : committer ou ranger avant'); process.exit(1); }
  for (const id of ids) {
    const p = resolveRef(id), r = mergeOne(ROOT, p, (msg) => git(ROOT, 'commit', '-q', '-m', msg), flags.has('--union'));
    if (!r.ok) { ko(`${p.label} : conflits à trancher dans ${r.files.join(', ') || r.err}`); console.log('Ensuite : trancher, git add, git commit, puis relancer la même commande.'); process.exit(2); }
  }
  if (flags.has('--check')) process.exit(sh(ROOT, process.execPath, [path.join(ROOT, 'tools', 'check.mjs')], { stdio: 'inherit' }).status);
  console.log('Ensuite : node tools/check.mjs (et --soak 7 70 si une mécanique écrit dans grid.edits ou la sauvegarde).');
  process.exit(0);
}

if (mode !== 'plan' || !ids.length) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 11).join('\n')); process.exit(mode ? 1 : 0); }

// --- plan : copie jetable sur origin/main, chaque PR fusionnée à son tour, les PR en conflit de code mises de côté ---
git(ROOT, 'fetch', '-q', 'origin', 'main');
const main = out(git(ROOT, 'rev-parse', 'FETCH_HEAD')), wt = path.join(os.tmpdir(), `enchantia-plan-${process.pid}`);
git(ROOT, 'worktree', 'add', '-q', '--detach', wt, main);
fs.cpSync(path.join(ROOT, 'tools'), path.join(wt, 'tools'), { recursive: true });
const idc = ['-c', 'user.name=plan', '-c', 'user.email=plan@localhost'];
const mainEv = new Set(), mainSt = {}, P = [], report = [];
for (const f of out(git(wt, 'ls-files', 'www/src')).split('\n')) { const t = fs.readFileSync(path.join(wt, f), 'utf8'); for (const e of eventsOf(t)) mainEv.add(e); for (const k of statesOf(t)) (mainSt[k] = mainSt[k] || new Set()).add(f); }
try {
  for (const id of ids) {
    const p = resolveRef(id); P.push(p);
    p.files = out(git(ROOT, 'diff', '--name-only', `${main}...${p.sha}`)).split('\n').filter(Boolean);
    p.added = out(git(ROOT, 'diff', '--name-only', '--diff-filter=A', `${main}...${p.sha}`, '--', 'www/src')).split('\n').filter(Boolean).map((f) => path.basename(f, '.js'));
    p.ev = new Set(); for (const f of p.files.filter((x) => x.startsWith('www/src/'))) { const r = git(ROOT, 'show', `${p.sha}:${f}`); if (!r.status) for (const e of eventsOf(r.stdout)) if (!mainEv.has(e)) p.ev.add(e); }
    p.st = {}; for (const f of p.files.filter((x) => x.startsWith('www/src/'))) { const r = git(ROOT, 'show', `${p.sha}:${f}`); if (!r.status) for (const k of statesOf(r.stdout)) if (!(mainSt[k] && mainSt[k].has(f))) (p.st[k] = p.st[k] || []).push(path.basename(f)); } // états du corps que la PR se met à écrire
    p.behind = +out(git(ROOT, 'rev-list', '--count', `${p.sha}..${main}`));
    const r = mergeOne(wt, p, (msg) => git(wt, ...idc, 'commit', '-q', '-m', msg), !flags.has('--no-union'));
    p.ok = r.ok; p.conf = r.files.length || r.ok ? r.files : [r.err || 'fusion impossible']; p.unioned = r.unioned || [];
    if (!r.ok) { git(wt, 'merge', '--abort'); ko(`${p.label} : ${r.files.length ? 'conflit de code dans ' + r.files.join(', ') : r.err || 'fusion impossible'} (mise de côté pour la suite de la prévision)`); }
  }
  const shared = {}; for (const p of P) for (const f of p.files) if (!LISTS.includes(f)) (shared[f] = shared[f] || []).push(p.label);
  const evBy = {}; for (const p of P) for (const e of p.ev) (evBy[e] = evBy[e] || []).push(p.label);
  report.push(`# Prévision de fusion (${new Date().toISOString().slice(0, 16)} UTC, base origin/main ${main.slice(0, 7)})`, '');
  report.push('| PR | branche | en retard sur main | fichiers | nouveaux modules | fusion |', '|---|---|---|---|---|---|');
  for (const p of P) report.push(`| ${p.label} | ${p.ref} | ${p.behind} commits | ${p.files.length} | ${p.added.length} | ${p.ok ? (p.unioned.length ? 'passe par union, à relire : ' + p.unioned.join(', ') : 'passe (listes résolues seules)') : 'conflit : ' + p.conf.join(', ')} |`);
  const hot = Object.entries(shared).filter(([, v]) => v.length > 1).sort((a, b) => b[1].length - a[1].length);
  report.push('', `## Fichiers touchés par plusieurs PR (${hot.length}) : à relire à la fusion même sans conflit`, '', ...hot.map(([f, v]) => `- ${f} : ${v.join(', ')}`));
  const evd = Object.entries(evBy).filter(([, v]) => v.length > 1);
  report.push('', `## Événements de même nom nouveaux dans plusieurs PR (${evd.length}) : vérifier qu'ils ont le même sens`, '', ...(evd.length ? evd.map(([e, v]) => `- \`${e}\` : ${v.join(', ')}`) : ['- aucun']));
  const std = []; for (const p of P) for (const k in p.st) { const el = [...(mainSt[k] || [])].filter((f) => !p.files.includes(f)).map((f) => path.basename(f)), ot = P.filter((q) => q !== p && q.st[k]).map((q) => q.label); if (el.length || ot.length) std.push(`- \`u.${k}\` : ${p.label} (${p.st[k].join(', ')})${el.length ? ' ; déjà sur main : ' + el.slice(0, 6).join(', ') + (el.length > 6 ? '…' : '') : ''}${ot.length ? ' ; aussi ' + ot.join(', ') : ''}`); }
  report.push('', `## États posés sur le corps (u.nom) qu'une PR se met à écrire et qu'un autre écrit déjà (${std.length}) : même sens, ou renommer`, '', ...(std.length ? std : ['- aucun']));
  const chk = sh(wt, process.execPath, [path.join(wt, 'tools', 'check.mjs'), '--fast', '--base', main], { env: { ...process.env, NO_COLOR: '1' } });
  report.push('', '## Règles sur le résultat de toutes les fusions qui passent (tools/check.mjs --fast)', '', '```', out(chk) || `(aucune sortie, code ${chk.status}) ${(chk.stderr || chk.error || '').toString().slice(0, 400)}`, '```');
  if (fs.existsSync(path.join(wt, 'tools', 'links.mjs'))) report.push('', out(sh(wt, process.execPath, [path.join(wt, 'tools', 'links.mjs'), '--md'])));
  if (flags.has('--test')) { const t = sh(wt, process.execPath, [path.join(wt, 'tools', 'test.mjs'), '--quiet']); report.push('', '## Suite test.html sous Node', '', '```', out(t).split('\n').slice(-30).join('\n'), '```'); }
} finally {
  if (!flags.has('--keep')) git(ROOT, 'worktree', 'remove', '--force', wt); else console.log('copie gardée : ' + wt);
}
const txt = report.join('\n'), dest = rest.find((a) => a.startsWith('--out='));
if (dest) { fs.writeFileSync(dest.slice(6), txt + '\n'); ok('rapport écrit : ' + dest.slice(6)); } else console.log('\n' + txt);
const nOk = P.filter((p) => p.ok).length, nU = P.filter((p) => p.ok && p.unioned.length).length;
console.log(paint(36, `\n${nOk}/${P.length} PR passent dans cet ordre (${nOk - nU} sans toucher au code, ${nU} par union à relire).`));
