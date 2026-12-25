// www/src/duo.js — Les gestes à deux, la partie pure (ni rendu, ni page, ni aléa ; duo_fx.js les joue sur les corps, duo_near.js tient la
// bonne distance). Un événement du cœur donne une scène : qui, avec qui, et une suite de temps ; à chaque temps les deux mains se
// rejoignent au même instant, ou l'un parle et l'autre répond.
//  Scène : { a, b (indices), k: la paire, rank, gap (m entre les corps), beats, fin: [geste d'adieu de a, de b] }
//  Temps : { k: 'pass' (from 0 : a donne à b, 1 : b donne à a ; item : clé du sac, 'copper' = la bourse), 'shake', 'care' (a soigne b),
//            'say' (ca, cb : ce que fait chacun, sans se toucher) ; hit : l'instant du contact, len : quand passe le temps suivant }
// Sens convenu avec le troc : npc_trade { idx: le vendeur, from: l'acheteur, c, item? } ; gift { idx: qui reçoit, from: qui donne, item, n,
// why: 'gift' | 'lend' | 'back' } ; barter { a, b, give, gn, take, tn } (a donne give, b donne take). hand { from, to, key, k, pay } : la
// main du héros ou vers lui (pay : 1, celui qui reçoit règle d'abord ; key absente : rien ne passe que la poignée de main).
export const DUO = Object.freeze({ max: 3, gap: 1, low: 0.85, far: 3.2, come: 5.2, touch: 1.45, over: 1.85, overHero: 3.8, lean: 0.6, near: 3.2, sign: 1.1, end: 0.7, lag: 4.6, turn: 0.45, arrive: 0.15, h: 1.08, hOver: 1.24, talk: [1.2, 1.4], wait: 1.1, beat: [3.4, 2.4] });
const ok = (i) => typeof i === 'number' && i >= 0;
const pass = (from, item) => ({ k: 'pass', from, item: item || 'parcel', hit: 0.6, len: 1.15 });
const shake = () => ({ k: 'shake', hit: 0.4, len: 1.55 });
const say = (ca, cb, len = 1.7) => ({ k: 'say', ca, cb, hit: 0.5, len });
const care = (item) => ({ k: 'care', item: item || '', hit: 0.6, len: 1.9 });
const mk = (a, b, rank, beats, fin) => { const z = beats[beats.length - 1]; if (z.k === 'pass') z.len = 1.6; return pair(a, b, rank, beats, fin); }; // le dernier objet reste en vue le temps qu'il soit rangé
const pair = (a, b, rank, beats, fin) => (ok(a) && ok(b) && a !== b ? { a, b, k: a < b ? a + ':' + b : b + ':' + a, rank, gap: beats.some((q) => q.k !== 'say') ? DUO.gap : DUO.wait, beats, fin: fin || null } : null);

// Ce que l'événement e dit aux deux corps (null : rien, ou pas une scène à deux). P : le héros.
export function duoOf(e, P = -1) {
  switch (e.t) {
    // --- on paie, on reçoit ---
    case 'npc_trade': return mk(e.idx, e.from, e.item ? 2 : 1, e.item ? [pass(1, 'copper'), pass(0, e.item)] : [pass(1, 'copper')]);
    case 'crafted_for': return mk(e.idx, e.by, 3, [pass(1, 'copper'), pass(0, e.key)]);
    case 'market_buy': return mk(e.seller, e.idx, 3, e.paid > 0 ? [pass(1, 'copper'), pass(0, 'bread')] : e.parts > 0 ? [pass(0, 'bread')] : [say('shake_head', 'shrug_small')]);
    case 'gift': return mk(e.from, e.idx, 3, [pass(0, e.item)], e.why === 'back' ? ['nod', null] : [null, e.why === 'lend' ? 'nod' : 'bow_curt']);
    case 'barter': return mk(e.a, e.b, 3, [pass(0, e.give), pass(1, e.take)]);
    case 'share': return mk(e.a, e.b, 3, [pass(0, e.key)]);
    case 'mate_given': return mk(e.from, e.idx, 3, [pass(0, e.key)]);
    case 'skin_share': return mk(e.from, e.idx, 3, [pass(0, 'water')]);
    case 'alms': return mk(e.idx, e.to, 3, [pass(0, 'copper')], [null, 'bow_curt']);
    case 'hand': return mk(e.from, e.to, 4, (e.pay ? [pass(1, 'copper')] : []).concat(e.k === 'heal' ? [care('bandage')] : e.k === 'hire' ? [pass(0, 'copper'), shake()] : e.key ? [pass(0, e.key)] : [shake()]), e.k === 'gift' ? [null, 'bow_curt'] : null);
    // --- soigner, apprendre, commander, s'engager ---
    case 'care': return mk(e.a, e.d, 3, [care(e.k === 'potion' ? 'potion' : 'bandage')]);
    case 'npc_lesson': case 'lesson': case 'knack_lesson': return mk(e.by, e.idx, 3, [say('point', 'nod')], [null, 'nod']);
    case 'quest_done': return mk(e.idx, P, 2, [shake()], e.major ? [null, 'fist_pump'] : null);
    case 'npc_quest': return e.k === 'take' ? mk(e.giver, e.by, 2, [say('point', 'nod')]) : e.k !== 'done' ? null
      : mk(e.by, e.giver, 2, (e.key && e.kind !== 'hunt' && e.kind !== 'visit' ? [pass(0, e.key)] : []).concat(e.paid > 0 ? [pass(1, 'copper')] : [shake()]));
    case 'job_hire': return mk(e.by, e.idx, 3, [shake()]);
    case 'job_fire': return mk(e.by, e.idx, 3, [say('point', 'shrug_small')]);
    case 'apprentice': return e.k === 'start' || e.k === 'done' ? mk(e.by, e.idx, 3, [shake()], e.k === 'done' ? [null, 'bow_curt'] : null) : null;
    case 'road_join': return mk(e.idx, e.by, 3, [shake()]);
    // --- se dire ---
    case 'memo_told': return mk(e.by, e.to, 1, [say('whisper', 'nod_slow', 2.2)]);
    case 'judged': return mk(e.by, e.idx, 2, [say('point', 'bow_curt')]);
    default: return null;
  }
}
duoOf.reads = ['npc_trade', 'crafted_for', 'market_buy', 'gift', 'barter', 'share', 'mate_given', 'skin_share', 'alms', 'hand', 'care', 'npc_lesson', 'lesson', 'knack_lesson', 'quest_done', 'npc_quest', 'job_hire', 'job_fire', 'apprentice', 'road_join', 'memo_told', 'judged'];

// Un lot d'événements -> { L: les scènes, une par couple (la plus parlante : l'objet forgé avant les pièces qui l'ont payé), used: les événements lus }.
export function duoList(ev, P = -1) {
  const by = new Map(), used = new Set(), coin = new Set();
  for (const e of ev) {
    const d = duoOf(e, P); if (!d) continue;
    used.add(e); const o = by.get(d.k); if (!o || d.rank > o.rank) by.set(d.k, d);
    if (e.t === 'hand') { coin.add(e.from); coin.add(e.to); }
  }
  if (coin.size) for (const e of ev) if (e.t === 'coin' && coin.has(e.idx)) used.add(e); // le signe de tête du marchand est déjà dans la scène
  return { L: [...by.values()], used };
}

// Une image de la scène D = { beats, ph: 'near' | 'act' | 'sign' | 'end' | 'over' | 'cut', t, i }. q = { stop: ce qui coupe net, still: tous deux
// arrivés et arrêtés, faced: tournés l'un vers l'autre, d: m entre les corps }. fresh : 1 à l'image où une phase (ou un temps) commence.
export function duoStep(D, q, dt) {
  const go = (ph) => { D.ph = ph; D.t = 0; D.fresh = 1; return ph; };
  if (D.ph === 'over' || D.ph === 'cut') return D.ph;
  if (q.stop) return go('cut');
  D.t += dt; const B = D.beats[D.i], hands = B && B.k !== 'say', reach = q.d <= (D.touch || DUO.touch); // D.touch : par-dessus un comptoir, le bras plus tendu
  if (D.ph === 'near') {
    if (q.still && q.faced && (reach || (!hands && q.d <= DUO.far))) return go('act');
    if (D.t > DUO.near) return go(reach || (!hands && q.d <= DUO.far) ? 'act' : 'sign'); // le temps a passé : de près on le fait quand même, de loin un signe de tête
  } else if (D.ph === 'act') {
    if (D.t < B.len) return D.ph;
    D.i++; if (D.i >= D.beats.length || (D.beats[D.i].k !== 'say' && !reach)) return go('end');
    return go('act');
  } else if (D.t > (D.ph === 'sign' ? DUO.sign : DUO.end)) return go('over');
  return D.ph;
}
duoStep.open = (sc) => Object.assign(sc, { ph: 'near', t: 0, i: 0, fresh: 1 });

// Où se tenir : A et B (m) à `gap` l'un de l'autre, sur la ligne qui les joint. mv : 0 personne ne bouge, 1 A seul, 2 B seul, 3 chacun la
// moitié. Rend [ax, az, bx, bz], ou null s'il faudrait plus de `step` m à l'un d'eux.
duoStep.place = (ax, az, bx, bz, gap, mv, step = 1.9) => {
  const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz), e = d - gap; if (d < 0.05 || !mv || Math.abs(e) < 0.12) return [ax, az, bx, bz];
  const ka = mv === 3 ? 0.5 : mv === 1 ? 1 : 0, kb = mv === 3 ? 0.5 : mv === 2 ? 1 : 0, u = dx / d, w = dz / d;
  return Math.abs(e) * Math.max(ka, kb) > step ? null : [ax + u * e * ka, az + w * e * ka, bx - u * e * kb, bz - w * e * kb];
};

// Ce que fait celui qui attend chez l'autre (verbe de son but), au k-ième temps : [son geste, la réponse de l'autre]. Jamais ceux de son métier.
const WAITS = { stall: [['point', 'nod'], ['chin_stroke', 'point'], ['nod', 'chin_stroke'], ['check_purse', 'nod_slow'], ['look_around', null]], swap: [['point', 'chin_stroke'], ['shrug_small', 'nod']], repay: [['nod', 'nod_slow']], fair: [['look_around', null]], shop: [['point', 'nod'], ['chin_stroke', 'shrug_small'], ['check_purse', 'nod']], buy: [['point', 'nod'], ['check_purse', 'nod']], sell: [['nod', 'chin_stroke'], ['shrug_small', 'nod']],
  order: [['point', 'nod'], ['nod_slow', 'point'], ['chin_stroke', 'nod'], ['check_purse', 'nod_slow'], ['look_around', null]], learn: [['nod_slow', 'point'], ['chin_stroke', 'nod'], ['nod', 'shrug_small'], ['scratch_head', 'point']],
  heal: [['hold_wound', 'nod_slow'], ['nod', 'point']], nurse: [['nod_slow', 'nod'], ['calm_hands', 'nod']], alms: [['check_purse', null]], beg: [['bow_curt', 'chin_stroke'], ['nod_slow', 'shrug_small']], turn: [['nod', 'nod_slow'], ['bow_curt', 'nod']], take: [['nod_slow', 'point']], ask: [['calm_hands', 'nod'], ['nod', 'chin_stroke']] };
export function waitBeat(verb, i, k) { const L = WAITS[verb]; return L ? L[(i + k) % L.length] : null; }
// Le clip tenu à l'ouvrage d'un but à lui (il coupe du bois, prie, pêche) : le geste de la chose, pas celui de son métier. '' : debout, il attend.
const HOLDS = { chop: 'chop', mine: 'mine', gather: 'gather', deadwood: 'gather', fish: 'fish_wait', butcher: 'butcher', pray: 'pray', rig: 'build',
  tr_fists: 'guard_box', tr_dagger: 'guard_blade', tr_blade: 'guard_blade', tr_heavy: 'guard_heavy', tr_pole: 'guard_pole', tr_staff: 'guard_pole', tr_ranged: 'idle' }; // tr_* : en garde devant le mannequin entre deux coups (train_life.js)
waitBeat.hold = (verb) => HOLDS[verb] || (WAITS[verb] ? 'idle' : '');

// L'adieu selon ce que l'habitant pense du héros : [lui, le héros] ; left : c'est lui qui coupe et s'en va.
waitBeat.bye = (tone, h, left) => (tone === 'cold' || tone === 'fear' ? [left ? null : 'nod_curt', left ? 'shrug_small' : 'nod_curt'] : tone === 'warm' ? [['wave', 'bow_curt', 'wave_low'][h % 3], h & 4 ? 'wave_low' : 'nod'] : [left ? 'wave_low' : ['nod', 'wave_low', 'nod_slow'][h % 3], 'nod']);
