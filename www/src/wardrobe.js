// www/src/wardrobe.js — La garde-robe de chaque état (pur, rendu et choix du tailleur) : ce que porte un laboureur, une aubergiste, un
// clerc, un marchand, un enfant, un brigand… Chaque métier a plusieurs mises, pour l'homme et pour la femme, selon la bourse ; chacun
// tire la sienne une fois pour toutes de son identifiant : deux paysans ne se ressemblent plus, et on reconnaît encore un paysan.
// Le guet, la troupe et le roi gardent leur livrée. Un habit cousu par un tailleur (ext.vt, textile.js) passe avant la mise du métier,
// avec sa vraie teinture ; usé, il se rapièce. Appelé par signs.signLook, quand le métier et la richesse sont connus.
import { GARB } from './garb.js';
import { DYES, WEAVES, wornOf, cutOf } from './textile.js';

const hs = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const pick = (a, h) => a[h % a.length], FUR = 0x4a3a2c;
// Une mise par ligne : sexe (h, f, x) surcouche coiffes poids [richesse mini] [épaules] [t : tablier noué dessus].
const P = (t) => t.trim().split('\n').map((l) => { const [sx, over, heads, n, w = '0', cape = '-', apr = ''] = l.trim().split(/\s+/); return { sx, over, heads: heads.split(','), n: +n, w: +w, cape, apr: apr === 't' ? 1 : 0 }; });
const LAND = `h smock straw,tuque,none 3
h tunic felt,tuque,none 2
h vest straw,cap,none 2
h none straw,none 1
h surcot chaperon,hood 1 1.3
f gown biggin,veil,none 3 0 shawl t
f gown straw,biggin 2
f tunic biggin,straw 1 0 shawl
f surcot veil,biggin 2 1.2`;
const SETS = {
  peasant: LAND, farmer: LAND, site: LAND, wanderer: LAND,
  logger: `h tunic tuque,fur,hood 3
h vest tuque,bandana,none 2
h none tuque,cap 1
h smock tuque,felt 1
f tunic tuque,hood 2 0 shawl
f gown biggin,hood 2 0 shawl`,
  fisher: `h smock tuque,cap,bandana 3
h vest bandana,tuque,none 2
h tunic hood,cap 1
f gown bandana,biggin 3 0 shawl t
f smock bandana,tuque 1`,
  miner: `h vest cap,bandana,none 2
h smock cap,tuque 2
h none cap,bandana 2
f smock bandana,biggin 2
f gown biggin,bandana 2 0 - t`,
  mason: `h tunic cap,bandana,none 3
h vest cap,none 2
h smock felt,cap 1
f smock bandana,biggin 1
f tunic biggin,bandana 1`,
  hunter: `x vest fur,hood,felt 3
x tunic hood,felt 2
h surcot felt,hood 1 1.2
f surcot hood,felt 1`,
  scout: `x vest hood,felt 2
x tunic hood,felt,tuque 2
h doublet felt,none 1 1.4`,
  groom: `h vest cap,felt,none 3
h tunic tuque,cap 2
h smock straw,felt 1
f tunic biggin,straw 1
f gown biggin,none 1 0 - t`,
  home: `f gown biggin,veil,none 4 0 shawl t
f gown none,biggin 2
f surcot veil,biggin 2 0 shawl
h tunic none,cap 2
h vest none,tuque 2
h smock none,biggin 1`,
  miller: `h smock tuque,cap,none 3
h vest cap,none 1
f gown biggin,veil 2 0 - t
f smock biggin 1`,
  innkeeper: `h vest none,cap 2
h doublet none,felt 2 1.8
h tunic none,biggin 1
f gown none,veil,biggin 4 0 - t
f surcot veil 1`,
  merchant: `h coat chaperon,felt 3 2.1
h doublet felt,chaperon,none 2 1.8
h surcot chaperon,cap 2
h vest cap,felt 1
f gown veil,none 3 0 capelet
f coat veil 2 2.2
f surcot veil,felt 1`,
  carter: `h smock felt,straw 2
h vest cap,felt 2
h tunic hood,tuque 1
f smock felt,straw 1
f tunic hood,biggin 1 0 shawl`,
  priest: `h habit none,hood 3
h robe none,hood 2
f habit veil 3
f robe veil,hood 1`,
  herbalist: `h habit none,straw 1
h robe none,hood 2
f gown veil,straw,biggin 3 0 shawl t
f robe hood,veil 1`,
  mage: `h robe cowl,circlet,none 3
h coat chaperon,biggin 2
h habit cowl,none 1
f robe circlet,cowl,none 2
f gown veil,circlet 2 0 capelet`,
  tailor: `h doublet biggin,none,chaperon 3
h coat chaperon 1 2
h surcot biggin,felt 1
f gown veil,none 3
f surcot veil,biggin 2`,
  weaver: `h smock none,biggin,cap 2
h tunic none,tuque 2
h surcot chaperon,none 1
f gown biggin,veil 3 0 shawl t
f surcot biggin,veil 1`,
  dyer: `h tunic bandana,none 2
h vest bandana,cap 1
f tunic bandana,biggin 2
f vest bandana 1`,
  beggar: `x rags none,hood 4
h smock none,tuque 1
h habit none 1
f rags bandana,none 1 0 shawl
f gown none 1 0 shawl`,
  bandit: `x rags bandana,none,hood 3
x vest bandana,skullcap,none 3
x tunic hood,tuque 1
h doublet felt,bandana 1
h smock bandana,tuque 1`,
  raider_bow: `x rags hood,bandana 2
x vest hood,felt 2
x tunic hood,bandana 1`,
  cultist: `x robe cowl 2
x habit cowl 1`,
  mayor: `h coat chaperon,felt 3
h robe cap,chaperon 1
f coat veil 1
f gown veil,none 2 0 capelet`,
  consort: `f gown circlet,veil 3 0 capelet
f coat circlet 1
h coat circlet 1`,
  dowager: `x robe veil,circlet 1 0 capelet
f gown veil,circlet 2 0 capelet`,
  child: `h smock tuque,none 3
h tunic none,cap 2
h vest none,cap 1
h none none,tuque 1
h doublet none,felt 1 2
f gown none,tuque 4
f smock none,tuque 1
f tunic none 1
f surcot none 1 1.4`
};
const KEEP = /^(guard|king|prince|warlord|smith)$/, READY = {}; // livrée, plates, tablier de forge : la pièce qui les dit ne change pas
const FORGE = [['none', 'none', 'skullcap', 'bandana', 'bandana', 'biggin', 'cap'], ['bandana', 'biggin', 'veil', 'none']];
const rowsOf = (k) => READY[k] || (READY[k] = P(SETS[k]));
const setKey = (trade, role) => (role === 'bandit' || role === 'raider_bow' || role === 'cultist' || role === 'child' || role === 'beggar' || role === 'consort' || role === 'dowager' || role === 'carter' ? role : SETS[trade] ? trade : SETS[role] ? role : role === 'scholar' ? 'mage' : 'peasant');

// Les mises permises à qui l'on est : métier, rôle, sexe (1 femme), richesse 0..4. Rend des lignes { over, heads, n, w, cape, apr }.
export function setsFor(trade, role, sex, wealth) {
  const R = rowsOf(setKey(trade, role)), ok = (r) => r.sx === 'x' || (r.sx === 'f') === !!sex, A = R.filter((r) => ok(r) && wealth >= r.w); return A.length ? A : R.filter(ok).length ? R.filter(ok) : rowsOf('peasant').filter(ok);
}
export function drawSet(A, h) { let t = 0; for (const r of A) t += r.n; let k = h % t; for (const r of A) { k -= r.n; if (k < 0) return r; } return A[0]; }

// Habille L (npc_look, après garb.js) : la mise du métier, puis ce qu'un tailleur a vraiment cousu pour lui.
export function dressLook(L, npc, ext, trade, wealth, day = 0) {
  const role = L.role, id = npc.entityId | 0, h = (k) => hs(id, 1300 + k), me = npc.bitFlags & 2, soldier = ext && ext.unit !== undefined;
  if (role === 'beast') return L;
  if (!me && !(role === 'wanderer') && !KEEP.test(role) && !soldier && (role !== 'child' || L.over === 'none')) {
    const r = drawSet(setsFor(trade, role, L.sex, wealth), h(1)), G = ext && ext.town != null ? GARB[ext.town | 0] : null, helm = ext && ext.gear && ext.gear.head;
    L.over = r.over; if (!helm && !(G && h(2) % 4 === 0 && L.head !== 'none' && r.heads.length > 1 && role !== 'child')) L.head = pick(r.heads, h(3)); // une fois sur quatre, la coiffe du pays (garb.js)
    if (r.apr && L.armor < 1 && h(4) % 5 < 3) { L.apr = 1; L.apron = 2; }
    if (r.cape !== '-' && (L.cloak ? h(5) % 4 : h(5) % 3 === 0)) { L.wrap = r.cape; if (!L.cloak) L.cloak = G ? pick(G.earth, h(6)) : 0x5a4632; if (r.cape === 'shawl') { L.fur = 0; if (L.cloak === FUR) L.cloak = 0x5a4632; } }
    else if (L.cloak && wealth >= 2.2 && h(5) & 1) L.wrap = 'capelet'; // mantelet à col de fourrure des gens aisés
    if (trade === 'tailor' || trade === 'dyer') L.overCol = pick(G ? G.dye : [0x6a2a24, 0x2e3e5a], h(7)); // ils portent leur enseigne
    if (/^(tuque|felt|chaperon|veil|biggin)$/.test(L.head)) L.headCol = L.head === 'chaperon' || L.head === 'tuque' ? pick(G ? G.dye.concat(G.earth) : [0x6a2a24, 0x5a4632, 0x2e3e5a], h(8)) : 0;
    if (/^(tool_)?(hoe)$/.test(L.tool || '') && !/^(peasant|farmer|site)$/.test(trade)) L.tool = null; // la houe et la hotte aux champs, pas à l'atelier
    if (L.back === 'basket' && /^(tailor|weaver|dyer|miller|mason|home)$/.test(trade)) L.back = 'none';
    if (trade === 'innkeeper') { L.back = 'none'; if (L.tool === 'lantern') L.tool = null; } // il est chez lui : ni ballot ni lanterne
  }
  if (!me && role === 'smith') { L.head = pick(FORGE[L.sex], h(3)); L.headCol = L.head === 'bandana' ? pick([0x5a2a22, 0x3a3430, 0x4a4030], h(8)) : 0; if (h(4) % 5 > 2) L.bare = 0; } // le tablier de cuir reste ; la coiffe et les manches changent
  if (!me && (role === 'guard' || soldier)) { // la livrée reste : cape, mantelet ou rien par-dessus ; l'un ou l'autre va sans cotte, l'armure à nu sous ses couleurs
    if (h(5) % 3 === 0) { L.wrap = 'capelet'; L.fur = 0; if (!L.cloak) L.cloak = 0x3a3430; }
    if (L.cloak && L.armor && h(6) % 4 === 0) L.over = 'none';
  }
  const W = ext && ext.vt ? wornOf(ext, !!me) : null; if (!W) return L;
  if (W.over && (role !== 'smith') && !KEEP.test(role) && !soldier) { const g = W.over.g; L.over = g.piece; L.overCol = g.col; L.vt = 1; if (me) L.poor = 0; if (L.apr && !/^(gown|surcot|tunic|robe)$/.test(g.piece)) L.apr = L.apron = 0; if (wornOf.age(W.over, day) >= WEARS.patch) L.pat = 5; else if (L.pat === 5) L.pat = 0; }
  if (W.head && !(ext.gear && ext.gear.head)) { L.head = W.head.g.piece; L.headCol = W.head.g.col; L.hk = 1; }
  if (W.cape) { const g = W.cape.g; L.cloak = g.col; L.ck = 1; L.fur = 0; L.wrap = g.piece === 'cloak' ? '' : g.piece; }
  return L;
}
// patch : jours avant qu'un habit se rapièce ; life : jours avant qu'on en veuille un neuf, par métier (le fond de mine use plus que le comptoir)
export const WEARS = Object.freeze({ patch: 60, life: Object.freeze({ miner: 45, logger: 50, mason: 50, peasant: 55, farmer: 55, fisher: 55, groom: 55, child: 40, dyer: 45, merchant: 90, mage: 100, priest: 100, mayor: 90 }), base: 70 });

// Ce que i voudrait se faire coudre à la place `at` : un code (textile.js), ou ''. dyes : lettres que le bourg sait teindre ; h : son humeur du jour.
export function wishFor(trade, role, sex, wealth, at, dyes, h, now = '') {
  const r = drawSet(setsFor(trade, role, sex, wealth), h), L = at === 'over' ? [r.over] : at === 'head' ? r.heads : [r.cape !== '-' ? r.cape : sex ? 'shawl' : wealth >= 2.2 ? 'capelet' : 'cloak'];
  let c = ''; for (let k = 0; k < 6 && !c; k++) { c = cutOf(L[((h >>> 5) + k) % L.length]); if (!c && at === 'over') c = cutOf(drawSet(setsFor(trade, role, sex, wealth), h + 7 * k + 1).over); }
  if (!c) return at === 'over' ? (sex ? 'g' : 't') + '10' : '';
  const w = c === 'n' || c === 'w' || (c === 'b' && wealth < 2) ? 0 : wealth >= 2.4 && c !== 'y' ? 2 : 1; // le lin aux coiffes et aux sarraus, le drap aux bourses pleines
  const can = dyes.filter((d) => DYES[d][2] <= (wealth >= 2.4 ? 2 : wealth >= 1 ? 1 : 0)), d = c === 'n' || c === 'w' ? '0' : can.length ? can[(h >>> 11) % can.length] : '1', code = c + w + d;
  return code === now ? c + w + (can[((h >>> 11) + 1) % Math.max(1, can.length)] || '2') : code;
}
wishFor.weaves = WEAVES.length;
