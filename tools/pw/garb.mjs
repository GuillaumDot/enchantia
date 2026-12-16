#!/usr/bin/env node
// tools/pw/garb.mjs — Planche des habitants d'un vrai monde (graine 7) : tenue, coiffe, armure, arme en main (gfx_arms.armMesh à
// Socket_HandR, bouclier à Socket_HandL), avec rôle, bourg et objets sous chaque figure. Pour juger la variété des tenues.
//   node tools/pw/garb.mjs planche.png                                  sélection par défaut (gardes de 5 bourgs, métiers, brigands)
//   node tools/pw/garb.mjs planche.png --who 'guard@rochefer,hunter,carter@saules' --cols 6 --dpr 2
// --who : liste de rôle[@bourg] (clé de settlement.js) ; la première personne vivante qui convient est prise, sans doublon.
import { openGame, shot } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const WHO = opt('--who', 'guard@brumeval,guard@rochefer,guard@saules,guard@havre,guard@carrefour,guard@sylve,hunter@sylve,hunter@rochefer,carter,priest,smith,merchant@brumeval,farmer@ruchers,farmer@rochefer,scholar,beggar,bandit,bandit,warlord,raider_bow')
  .split(','), COLS = +opt('--cols', 10), DPR = +opt('--dpr', 1), SEED = +opt('--seed', 7), out = argv[0] || 'tenues.png';
const g = await openGame({ w: 1500, h: 1000, dpr: DPR, seed: SEED });
const r = await g.page.evaluate(async ([WHO, COLS]) => {
  const im = (m) => import('./src/' + m + '.js'), THREE = await import('./vendor/three.module.min.js');
  const [L, ST, SE, H, A, AR, V] = await Promise.all(['npc_look', 'state', 'settlement', 'gfx_human', 'gfx_arms', 'arms', 'inventory'].map(im));
  const s = window.__app.state, FR = { guard: 'Garde', hunter: 'Chasseur', carter: 'Roulier', priest: 'Prêtre', smith: 'Forgeron', merchant: 'Marchand', farmer: 'Paysan',
    scholar: 'Érudit', beggar: 'Mendiant', bandit: 'Brigand', warlord: 'Chef de bande', raider_bow: 'Archer pillard', scout: 'Éclaireur', king: 'Roi', cultist: 'Sectateur' };
  const town = (id) => SE.SETTLEMENTS.find((t) => t.id === id) || {}, used = new Set(), picks = [];
  for (const w of WHO) {
    const [role, tk] = w.split('@');
    for (let i = 0; i < s.npcCount; i++) {
      const e = s.ext[i], n = ST.getNpc(s, i, {}); if (used.has(i) || !e || !e.gear || i === s.playerIdx || !(n.bitFlags & 1) || n.bitFlags & 256) continue;
      if (L.npcRole(n, e) !== role || (tk && town(e.town).key !== tk)) continue;
      used.add(i); picks.push(i); break;
    }
  }
  const cw = 150, ch = 330, rows = Math.ceil(picks.length / COLS), W = COLS * cw, Hh = rows * ch, cv = document.createElement('canvas');
  cv.style.cssText = 'position:fixed;left:0;top:0;z-index:9999'; document.body.appendChild(cv);
  const bg = document.createElement('div'); bg.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${Hh}px;background:#1c1612;z-index:9998`; document.body.appendChild(bg);
  const rd = new THREE.WebGLRenderer({ canvas: cv, antialias: true }); rd.setSize(W, Hh); rd.setPixelRatio(window.devicePixelRatio); rd.setClearColor(0x1c1612); rd.setScissorTest(true);
  rd.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xfff0d8, 0x3a3028, 2.4)); const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(2, 4, 5); scene.add(sun);
  const labels = [];
  picks.forEach((i, k) => {
    const n = ST.getNpc(s, i, {}), e = s.ext[i], gr = e.gear, look = L.deriveNpcLook(n, e), m = H.buildHumanModel(look), body = m.getObjectByName('Body');
    const hold = (key, sock, off) => {
      const a = key && key !== 'fists' && AR.armOf(key), mesh = a && A.armMesh(key), so = body && body.getObjectByName(sock); if (!mesh || !so) return;
      const up = off || a.len > 1.3 || a.fam === 'bow' || a.fam === 'xbow'; mesh.rotation.x = up ? -0.1 : 2.2; if (off) mesh.position.z = 0.08; so.add(mesh);
    };
    if (!(look.tool && !look.weapon)) hold(gr.weapon, 'Socket_HandR', false); if (look.off) hold(gr.off, 'Socket_HandL', true);
    m.rotation.y = -0.45; const h = look.height || 1;
    const cam = new THREE.PerspectiveCamera(28, cw / (ch - 70), 0.1, 50); cam.position.set(0, 1.25 * h, 5.6); cam.lookAt(0, 1.05 * h, 0);
    const x = (k % COLS) * cw, y = Math.floor(k / COLS) * ch; scene.add(m);
    rd.setViewport(x, Hh - y - ch + 70, cw, ch - 70); rd.setScissor(x, Hh - y - ch + 70, cw, ch - 70); rd.render(scene, cam); scene.remove(m);
    const nm = (key) => (key && key !== 'fists' ? V.itemInfo(key).label : '');
    labels.push({ x, y: y + ch - 68, t: [(FR[L.npcRole(n, e)] || L.npcRole(n, e)) + (town(e.town).name ? ' · ' + town(e.town).name : ''), nm(gr.weapon) + (gr.off ? ' + ' + nm(gr.off) : ''), [nm(gr.armor), nm(gr.head)].filter(Boolean).join(', ')] });
  });
  for (const l of labels) { const d = document.createElement('div'); d.innerHTML = l.t.map((t, j) => `<div style="${j ? 'opacity:.75;font-size:10px' : 'font-weight:600'}">${t}</div>`).join(''); d.style.cssText = `position:fixed;z-index:10000;left:${l.x}px;top:${l.y}px;width:${cw - 6}px;padding:0 3px;text-align:center;font:11px sans-serif;color:#e8dcc0;line-height:1.25`; document.body.appendChild(d); }
  return { W, Hh, n: picks.length };
}, [WHO, COLS]);
await new Promise((res) => setTimeout(res, 500));
console.log(await shot(g.page, out, { x: 0, y: 0, width: Math.min(r.W, 1500), height: Math.min(r.Hh, 1000) }), r.n, 'habitants', g.errors.length ? g.errors : '');
await g.close();
