// www/src/save.js — IStorageAdapter : Seed-Delta TLV v21, Dual-Slot A/B + CRC32 (< 90 Ko), .enc, SafeSpawn, Succession.
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX, ARMOR_MATRIX } from './data_gear.js';
import { kitOf } from './outfit.js';
import { createWorldState, getNpc, setNpc, createPrng, NPC_STRIDE_64 } from './state.js';
import { getCell, checkClearance } from './grid.js'; import { landAt } from './land.js'; import { packItems, unpackItems } from './weapon_life.js';
import { bury, heirs, succeed } from './dynasty.js'; import { keepFight } from './fight_keep.js';
import { groundSave, groundLoad } from './ground.js';
import { lzwUnpack } from './pack.js';
import { flatePack, flateUnpack } from './pack_flate.js'; import { farFog } from './fog_far.js';
import { rcPack, rcUnpack } from './pack_rc.js'; import { colsPack, colsOpen } from './pack_cols.js';

const FL = MATH_CAPS.FLAGS, VERSION = 23, MAGIC = 0x31434e45; // 'ENC1' ; 23 : deux îles, zones à variantes (22 : bourgs nés de la graine ; une partie d'avant n'a plus son monde : écartée, boot.js fait de même)
const GK = (M, v) => Object.keys(M).filter((k) => (M[k].v | 0) === v), GEAR_KEYS = [...GK(WEAPON_MATRIX, 0), ...GK(ARMOR_MATRIX, 0), ...GK(WEAPON_MATRIX, 2), ...GK(ARMOR_MATRIX, 2)]; // v: 2 = ajoutés après coup, à la fin : les indices des anciennes sauvegardes restent justes
const T = { META: 1, NPCS: 2, EDITS: 3, FORGED: 4, RAW: 5, DICT: 6, JSON: 7, FOG: 8, JSONZ: 9, NPCZ: 10, NPCC: 11, EDITC: 12, FOGX: 13, ARMS: 21 }, ZIP = 32, RC = 64; // ZIP + n : le bloc n compressé (pack_flate.js), RC + n : plus serré (pack_rc.js, v24.5) ; NPCC, EDITC : êtres et cases par colonnes ; JSONZ, NPCZ (pack.js), NPCS, EDITS : anciennes sauvegardes, toujours lues // ARMS : pièces, nom et morts des objets forgés (4 octets chacun) ; FOGX : brouillard au loin (fog_far.js), absent tant qu'on n'est pas sorti du carré du départ
let CRC_T = null, turn = 0; // turn : rang de la dernière écriture ou remise à zéro demandée
// Les êtres colonne par colonne (l'octet k de chacun à la suite), puis compressés (pack_flate.js) : 64 o/être -> ~9.
const cols = (u, w, back = false) => { const n = u.length / w, o = new Uint8Array(u.length); for (let i = 0; i < n; i++) for (let k = 0; k < w; k++) if (back) o[i * w + k] = u[k * n + i]; else o[k * n + i] = u[i * w + k]; return o; };

export function calcCrc32(bytes, len = bytes.length) {
  if (!CRC_T) { CRC_T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC_T[n] = c >>> 0; } }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < len; i++) c = CRC_T[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

// Champs d'ext les plus fréquents, écrits sous une lettre (~10 Ko de moins sur un monde habité) ; une sauvegarde sans alias se relit telle quelle.
const ALIAS = { ageDays: 'A', hearth: 'H', house: 'U', home: 'O', work: 'W', traits: 'T', perks: 'P', spouse: 'S', town: 'N', lead: 'L', kind: 'K', points: 'Q', fam: 'F', den: 'D', grp: 'G', cls: 'C', age: 'Y', sex: 'X', wf: 'V', xp: 'Z' };
const beastAt = (s, i) => !!(s.dv.getUint32(i * 64 + 32, true) & 256), denOf = (w, grp) => { const g = w && w.cz && w.cz.g && w.cz.g[grp]; return g && g.p ? g.p : null; }; // bête d'un groupe et gîte de sa fiche
// Un bloc au plus petit : tel quel, deflate (petits blocs) ou pack_rc.js.
function squeeze(tag, u8) { let t = tag, z = u8; if (u8.length <= 48) return [t, z]; const r = rcPack(u8); if (r.length < z.length) { t = tag + RC; z = r; }
  if (u8.length < 8192) { const f = flatePack(u8); if (f.length < z.length) { t = tag + ZIP; z = f; } } return [t, z]; }
const jsonBytes = (json) => new TextEncoder().encode(JSON.stringify(colsPack(json, ['ext']) || json)); // listes de fiches rangées par colonnes (pack_cols.js) ; l'ordre des champs d'un être n'est pas gardé (decode le change déjà)
function encode(s, seq, hold = false) { // hold : les blocs avant compression (photo de la partie, saveLocalTlv la compresse ensuite)
  if (s.blocked) keepFight(s); // partie en cours : le combat est photographié, ou sa vieille photo effacée ; une partie importée, pas encore ouverte, garde la sienne
  const parts = [], dict = [], dIdx = new Map(), raw = [];
  const push = (tag, u8) => parts.push(hold ? [tag, u8] : squeeze(tag, u8));
  const meta = new DataView(new ArrayBuffer(40));
  [[0, s.seed], [4, s.tick], [8, s.day], [12, s.itemUid], [16, s.cap]].forEach(([o, v]) => meta.setUint32(o, v >>> 0, true));
  meta.setUint16(20, s.minute, true); meta.setUint8(22, s.season); meta.setUint8(23, s.weather); meta.setUint16(24, s.year, true);
  meta.setUint16(26, s.milestones, true); meta.setInt16(28, s.playerIdx, true); meta.setUint16(30, s.npcCount, true);
  meta.setUint8(32, s.guide.herb); meta.setUint8(33, s.guide.beast); meta.setUint8(34, s.gen || landAt.gen()); meta.setUint32(36, s.guide.fauna >>> 0, true); // 36 : espèces à fiche (fauna.js), 0 dans une partie d'avant ; 34 : génération du terrain (land.js) de CETTE partie, lue par boot.js : une partie importée n'est pas celle de la page ; 35 libre
  push(T.META, new Uint8Array(meta.buffer));
  push(T.NPCC, cols(new Uint8Array(s.npcBuf, 0, s.npcCount * NPC_STRIDE_64), NPC_STRIDE_64));
  const sc = s.wt && s.wt.scorch && s.wt.scorch.size ? s.wt.scorch : null, kept = sc ? [...s.grid.edits].filter((e) => !sc.has(e[0])) : [...s.grid.edits]; // l'herbe brûlée par un feu du monde repousse (fire.js) : elle ne pèse rien ici
  const ed = new DataView(new ArrayBuffer(kept.length * 8)); let o = 0;
  for (const [k, v] of kept) { ed.setUint32(o, k, true); ed.setUint32(o + 4, v, true); o += 8; }
  push(T.EDITC, cols(new Uint8Array(ed.buffer), 8));
  const items = s.items.slice(-MATH_CAPS.FORGED_CAP), fd = new DataView(new ArrayBuffer(items.length * 12));
  items.forEach((it, i) => {
    const b = i * 12; fd.setUint16(b, Math.max(0, GEAR_KEYS.indexOf(it.key)), true); fd.setUint8(b + 2, it.q); fd.setUint8(b + 3, it.stage);
    fd.setUint8(b + 4, Math.min(255, it.xp)); fd.setUint8(b + 5, it.patina); fd.setInt16(b + 6, it.owner, true); fd.setUint32(b + 8, it.mark >>> 0, true);
  });
  push(T.FORGED, new Uint8Array(fd.buffer)); push(T.ARMS, packItems(items));
  const ext = s.ext.map((e, ei) => {
    if (!e) return 0;
    const { inv, ...rest } = e;
    for (const k in inv) {
      if (!(inv[k] > 0)) continue;
      if (!dIdx.has(k)) { if (dict.length >= 255) continue; dIdx.set(k, dict.length); dict.push(k); }
      raw.push([ei, dIdx.get(k), Math.min(65535, inv[k])]);
    }
    if (rest.perks && !rest.perks.length) delete rest.perks; if (rest.traits && !rest.traits.length) delete rest.traits; // valeurs par défaut omises
    if (rest.points === 0) delete rest.points; if (rest.xp === 0) delete rest.xp; if (rest.spells && !Object.keys(rest.spells).length) delete rest.spells; //  (monde entier habité : < 90 Ko)
    if (rest.den && rest.home && rest.den[0] === rest.home[0] && rest.den[1] === rest.home[1]) delete rest.home; // bête : foyer = tanière
    if (beastAt(s, ei) && rest.grp !== undefined) { const p = denOf(s.w, rest.grp); if (rest.lead === -1) delete rest.lead; if (p && rest.den && !rest.home && p[0] === rest.den[0] && p[1] === rest.den[1]) delete rest.den; } // bête d'un groupe : sans meneur, au gîte de sa fiche (s.w.cz) : relus au chargement
    const kit = kitOf.gear(s, ei); // tenue de métier (outfit.js) : déduite au chargement, seul ce qui s'en écarte est écrit (~9 Ko de moins)
    if (kit && kitOf.same(rest.gear, kit)) delete rest.gear;
    else if (rest.gear && rest.gear.weapon === 'fists' && rest.gear.armor == null && Object.keys(rest.gear).length === 2) { if (kit) rest.gw = 'fists|'; delete rest.gear; } // dépouillé : à écrire
    else if (rest.gear) { const w = kitOf.pack(rest.gear); if (w) { rest.gw = w; delete rest.gear; } } // arme|armure|bouclier|coiffe|sac : ~8 Ko de moins
    for (const k of ['calm', 'rest', 'prov']) if (rest[k] <= s.tick) delete rest[k]; // délais échus : sans effet (toujours comparés à s.tick)
    if (rest.calm >= 1e12) { delete rest.calm; rest.cz = 1; } // bétail et chevaux à jamais paisibles : 1 octet au lieu de 13 (~1,5 Ko)
    for (const k in ALIAS) if (k in rest && !(ALIAS[k] in rest)) { rest[ALIAS[k]] = rest[k]; delete rest[k]; } // noms de champs courts dans le fichier
    return rest;
  });
  const rv = new DataView(new ArrayBuffer(raw.length * 5)); // bruts 5 octets
  raw.forEach(([i, k, n], j) => { rv.setUint16(j * 5, i, true); rv.setUint8(j * 5 + 2, k); rv.setUint16(j * 5 + 3, n, true); });
  push(T.DICT, new TextEncoder().encode(dict.join('\n')));
  push(T.RAW, new Uint8Array(rv.buffer));
  const json = { ext, structures: s.structures, fields: s.fields, pens: s.pens, domains: s.domains, pins: s.pins, settings: s.settings, cut: s.cut, quests: (s.quests || []).slice(-24), soc: s.soc,
    nodes: s.nodes && s.nodes.map((n) => [n.pop, Math.round(n.food), Math.round(n.unrest), n.ashTithe]), log: (s.eventLog || []).slice(-8), w: s.w, gnd: groundSave(s), kit: 2 }; // gnd : objets laissés au sol (ground.js) ; kit : tenues de métier déduites, 2 : sacs compris (outfit.js)
  push(T.JSON, jsonBytes(json)); // 6 fois plus petit une fois rangé et compressé
  push(T.FOG, hold ? s.fog.slice() : s.fog); if (s.fogx && s.fogx.size) push(T.FOGX, farFog.pack(s));
  return hold ? parts : seal(parts, seq);
}
function seal(parts, seq) { // en-tête, blocs, CRC
  const size = 10 + parts.reduce((a, [, u]) => a + 5 + u.length, 0) + 4, out = new Uint8Array(size), dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIC, true); dv.setUint16(4, VERSION, true); dv.setUint32(6, seq, true);
  let p = 10;
  for (const [tag, u] of parts) { dv.setUint8(p, tag); dv.setUint32(p + 1, u.length, true); out.set(u, p + 5); p += 5 + u.length; }
  dv.setUint32(p, calcCrc32(out, p), true);
  return out;
}

function decode(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), end = bytes.length - 4;
  if (bytes.length < 14 || dv.getUint32(0, true) !== MAGIC || dv.getUint16(4, true) !== VERSION) return null;
  if (calcCrc32(bytes, end) !== dv.getUint32(end, true)) return null;
  const tags = {};
  for (let p = 10; p < end;) { const t = dv.getUint8(p), l = dv.getUint32(p + 1, true); const u = bytes.subarray(p + 5, p + 5 + l); if (t < ZIP) tags[t] = u; else if (!(tags[t & 31] = t < RC ? flateUnpack(u) : rcUnpack(u))) return null; p += 5 + l; }
  const m = new DataView(tags[T.META].slice().buffer);
  const s = createWorldState(m.getUint32(0, true), Math.max(m.getUint32(16, true), createWorldState.CAP)); // une partie d'avant (768 places) gagne les places d'aujourd'hui
  Object.assign(s, { tick: m.getUint32(4, true), day: m.getUint32(8, true), itemUid: m.getUint32(12, true), minute: m.getUint16(20, true),
    season: m.getUint8(22), weather: m.getUint8(23), year: m.getUint16(24, true), milestones: m.getUint16(26, true), playerIdx: m.getInt16(28, true),
    npcCount: m.getUint16(30, true), gen: m.byteLength > 34 ? m.getUint8(34) || 1 : 1, guide: { herb: m.getUint8(32), beast: m.getUint8(33), fauna: m.byteLength >= 40 ? m.getUint32(36, true) : 0 } });
  new Uint8Array(s.npcBuf).set(tags[T.NPCC] || tags[T.NPCZ] ? cols(tags[T.NPCC] || lzwUnpack(tags[T.NPCZ]), NPC_STRIDE_64, true) : tags[T.NPCS]);
  const ed = new DataView((tags[T.EDITC] ? cols(tags[T.EDITC], 8, true) : tags[T.EDITS].slice()).buffer);
  for (let o = 0; o < ed.byteLength; o += 8) s.grid.edits.set(ed.getUint32(o, true), ed.getUint32(o + 4, true));
  const fd = new DataView(tags[T.FORGED].slice().buffer);
  for (let b = 0; b < fd.byteLength; b += 12) s.items.push({ uid: s.items.length + 1, key: GEAR_KEYS[fd.getUint16(b, true)], q: fd.getUint8(b + 2), stage: fd.getUint8(b + 3),
    xp: fd.getUint8(b + 4), patina: fd.getUint8(b + 5), owner: fd.getInt16(b + 6, true), mark: fd.getUint32(b + 8, true) });
  unpackItems(s.items, tags[T.ARMS]);
  const jb = tags[T.JSONZ] ? lzwUnpack(tags[T.JSONZ]) : tags[T.JSON]; if (!jb) return null;
  const j = colsOpen(JSON.parse(new TextDecoder().decode(jb)));
  const worn = j.kit ? j.ext.map((e) => !!e && !e.gear && !e.gw) : []; // sans tenue écrite : celle du métier (outfit.js) ; anciennes sauvegardes : tout est écrit
  s.ext = j.ext.map((e) => (e ? { perks: [], traits: [], spells: {}, points: 0, xp: 0, gear: { weapon: 'fists', armor: null }, ...e, inv: {} } : undefined));
  for (const e of s.ext) if (e) for (const k in ALIAS) if (ALIAS[k] in e) { e[k] = e[ALIAS[k]]; delete e[ALIAS[k]]; }
  for (const e of s.ext) if (e && e.gw) { e.gear = kitOf.unpack(e.gw); delete e.gw; }
  s.ext.forEach((e, i) => { if (!e || e.grp === undefined || !beastAt(s, i)) return; const p = denOf(j.w, e.grp); if (e.lead === undefined) e.lead = -1; if (!e.den && p) e.den = [p[0], p[1]]; });
  for (const e of s.ext) if (e && e.den && !e.home) e.home = [e.den[0], e.den[1]];
  for (const e of s.ext) if (e && e.cz) { e.calm = 1e12; delete e.cz; }
  for (const e of s.ext) if (e) for (const [a, b] of [['kn', 'kw'], ['rs', 'rq']]) if (typeof e[a] === 'number') { if (e[b] === undefined) e[b] = e[a]; delete e[a]; } // anciennes sauvegardes : deux modules sous un même nom
  // (ext.kn : ce qu'on sait d'un habitant, kin_know.js, contre ses points de maîtrise, knack.js ; ext.rs : rituels d'affilée, circle.js, contre le bas-côté d'un cavalier, riders.js)
  const dict = new TextDecoder().decode(tags[T.DICT]).split('\n'), rv = new DataView(tags[T.RAW].slice().buffer);
  for (let o = 0; o < rv.byteLength; o += 5) { const e = s.ext[rv.getUint16(o, true)]; if (e) e.inv[dict[rv.getUint8(o + 2)]] = rv.getUint16(o + 3, true); }
  Object.assign(s, { structures: j.structures, fields: j.fields, pens: j.pens, domains: j.domains, pins: j.pins, settings: j.settings, eventLog: j.log, cut: j.cut || {}, quests: j.quests || [], soc: j.soc || undefined, w: j.w || undefined }); // quêtes, société, monde vivant : absents des anciennes sauvegardes v21
  groundLoad(s, j.gnd); // objets au sol ; les tas des anciennes sauvegardes (rangés dans structures) y sont repris
  s.grid.cut = s.cut; // ressources récoltées (souches, gravats ; repousse interact_env)
  worn.forEach((w, i) => { const g = w ? kitOf.gear(s, i) : null; if (g) s.ext[i].gear = g; });
  if ((j.kit | 0) < 2) s.ext.forEach((e, i) => { const g = e && !worn[i] && i !== s.playerIdx && e.gear.bag === undefined ? kitOf.gear(s, i) : null; if (g && g.bag) e.gear.bag = g.bag; }); // d'avant les sacs portés : chacun reprend celui de son métier
  if (j.nodes) s.savedNodes = j.nodes;
  s.fog.set(tags[T.FOG]); farFog.load(s, tags[T.FOGX]);
  return { state: s, seq: dv.getUint32(6, true) };
}

function idb() {
  return new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return res(null);
    const r = indexedDB.open('enchantia', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('slots');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function slotIO(mode, key, val) {
  const db = await idb();
  if (!db) return mode === 'get' ? (globalThis.__encMem || {})[key] : ((globalThis.__encMem = globalThis.__encMem || {})[key] = mode === 'del' ? undefined : val.slice());
  return new Promise((res, rej) => {
    const tx = db.transaction('slots', mode === 'get' ? 'readonly' : 'readwrite'), st = tx.objectStore('slots');
    const r = mode === 'get' ? st.get(key) : mode === 'del' ? st.delete(key) : st.put(val, key);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}

// calm : en cours de jeu (autosave.js). La partie est photographiée d'un coup, puis compressée gros bloc par gros bloc, la main rendue entre deux : aucune image ne porte toute l'écriture.
export async function saveLocalTlv(s, calm = false) {
  s.saveSeq = (s.saveSeq | 0) + 1; const seq = s.saveSeq, slot = seq & 1 ? 'A' : 'B', my = ++turn; let bytes;
  if (!calm) bytes = encode(s, seq); else { const parts = []; for (const [t, u] of encode(s, seq, true)) { if (u.length > 4096) await new Promise((r) => setTimeout(r, 0)); parts.push(squeeze(t, u)); } bytes = seal(parts, seq); }
  if (my !== turn) return { ok: false, stale: true, size: bytes.length, slot, bytes }; // entre-temps : partie effacée, remplacée ou réécrite d'un coup (quitter) ; cette photo plus vieille ne revient pas dessus
  if (bytes.length > MATH_CAPS.SAVE_MAX_BYTES) s.events.push({ t: 'save_oversize', size: bytes.length, tick: s.tick });
  await slotIO('put', slot, bytes);
  return { ok: true, size: bytes.length, slot, bytes };
}
// Le JSON d'une sauvegarde, en clair (tests, outils) : bloc JSON décompressé (ou JSONZ, JSON en clair des anciennes).
saveLocalTlv.text = (bytes) => { const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let p = 10; p < bytes.length - 4;) { const t = dv.getUint8(p), l = dv.getUint32(p + 1, true), b = bytes.subarray(p + 5, p + 5 + l); p += 5 + l; if (t !== T.JSONZ && (t & 31) !== T.JSON) continue;
    const txt = new TextDecoder().decode(t === T.JSONZ ? lzwUnpack(b) : t === T.JSON ? b : t < RC ? flateUnpack(b) : rcUnpack(b)); return txt.includes('"~') ? JSON.stringify(colsOpen(JSON.parse(txt))) : txt; } // tel qu'avant le rangement par colonnes
  return ''; };
saveLocalTlv.weigh = (json) => squeeze(T.JSON, jsonBytes(json))[1].length; // octets du bloc JSON dans le fichier (tools/savesize.mjs)

export async function loadLocalTlv(bytes = null) {
  if (bytes) { const d = decode(bytes); return d ? d.state : null; }
  const cands = [await slotIO('get', 'A'), await slotIO('get', 'B')].map((b) => (b ? decode(new Uint8Array(b)) : null)).filter(Boolean);
  if (!cands.length) return null;
  cands.sort((a, b) => b.seq - a.seq);
  cands[0].state.saveSeq = cands[0].seq;
  return cands[0].state;
}
// Une partie d'une autre version dort dans un emplacement (écartée par decode) : le titre le dit au lieu de griser « Continuer » sans un mot.
loadLocalTlv.stale = async () => { for (const k of ['A', 'B']) { const b = await slotIO('get', k), u = b && new Uint8Array(b); if (u && u.length >= 14 && !decode(u) && new DataView(u.buffer, u.byteOffset).getUint32(0, true) === MAGIC) return true; } return false; };

function xorStream(bytes) {
  const r = createPrng(0xE7C4A9), out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ ((r() * 256) | 0);
  return out;
}

export function exportSaveFile(s) { // octets du fichier .enc ; le partage ou le téléchargement est l'affaire de l'interface (ui_system.js)
  return xorStream(encode(s, (s.saveSeq | 0) + 1));
}

export async function importSaveFile(fileOrBytes) {
  const buf = fileOrBytes instanceof Uint8Array ? fileOrBytes : new Uint8Array(await fileOrBytes.arrayBuffer());
  const d = decode(xorStream(buf));
  return d ? d.state : null;
}

export function resolveSafeSpawn(s, x, y) {
  const winter = s.season === 1;
  if (winter) { // WinterSpawnSafety : abri ou feu le plus proche
    const shelter = s.structures.find((m) => (m.kind === 'campfire' || m.kind === 'bed') && !m.broken);
    if (shelter) { x = shelter.x + 1; y = shelter.y; }
  }
  for (let r = 0; r < 60; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const v = getCell(s.grid, x + dx, y + dy);
    if (winter && (v & 15) === 7) continue;
    if (checkClearance(s.grid, x + dx, y + dy, MATH_CAPS.CLEARANCE)) return { x: x + dx, y: y + dy };
  }
  return { x, y };
}

export async function resetCampaign() { turn++; await slotIO('del', 'A'); await slotIO('del', 'B'); return true; }

export function handleSuccession(s, deadIdx) { // héritier d'office (sans écran) : la coutume choisit, la dépouille et la tombe restent (dynasty.js)
  bury(s, deadIdx);
  const h = heirs(s, deadIdx)[0];
  if (!h) { s.events.push({ t: 'dynasty_end', tick: s.tick }); return { ok: false, permadeath: true }; }
  return succeed(s, deadIdx, h.idx, h.tie);
}
