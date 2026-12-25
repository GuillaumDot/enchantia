// www/src/act_rank.js — Ordre et visée du bouton du contexte (pur, 0 DOM/Three/aléa). gameplay.findInteraction réunit toutes les
// actions à portée ; elles passent d'abord par leur rang (PRIO), puis, à rang égal, par la visée (aimAt) : distance au corps du héros
// (fractions de case comprises, là où on le voit) + écart à son regard. La cible déjà montrée garde un petit avantage (AIM.keep) : le
// bouton ne saute pas d'une cible à l'autre à chaque pas de côté.
// Ordre voulu par Guigui (2026-12-17) : les PNJ, puis la fouille et la récupération, puis se servir de l'objet, puis pousser, soulever,
// grimper ; face à une bête sauvage, Attaquer d'abord, Amadouer ensuite (interact_beast.findBeastAction). LINK fil « intérieurs et
// portes » : une porte (it.door, kind 'door', room sub 'door') passe juste après les PNJ (Guigui, 2026-12-17 9h41 : « Pnj avant la
// porte »), avant la fouille ; changer PRIO.door suffit à la placer.
export const PRIO = Object.freeze({
  body: 0, // assis : se lever ; en l'air : descendre, lâcher prise, se poser
  attack: 1, // menace au contact, bête sauvage qui charge : Attaquer (Amadouer au menu)
  urgent: 2, // maison en feu à 3 cases : le seau
  held: 3, // objet empoigné : le lâcher
  halt: 4, // voleur à une serrure, à portée de voix : l'interpeller
  talk: 5, // PNJ : parler, réveiller, coup silencieux ; spectre apparu
  door: 6, // porte : toquer, ouvrir, fermer, crocheter
  loot: 7, // fouille, récupération : dépouille, dépecer, tas au sol, coffre, regarder dedans, prendre, cache des ruines
  use: 8, // se servir : s'asseoir, dormir, feu, lit, établi, panneau, tombe, rempart, enterrer, puits, réserve de bois, chantier
  beast: 9, // bête : Attaquer / Amadouer, caresser, monter, nourrir, observer
  move: 10, // pousser, tirer, soulever, saisir, grimper, monter au chemin de ronde
  world: 11, // récolter, eau, attelage, épave, traces, ruine à examiner
});
export const AIM = Object.freeze({ turn: 0.6, keep: 0.35, near: 0.3 }); // dos tourné : +1,2 case ; cible gardée : -0,35 ; sous les pieds : sans regard

const LOOT = { chest: 1, pickup: 1, search: 1, butcher: 1 }, USE = { rest: 1, grave: 1, nap: 1, sign: 1, board: 1, well: 1, store: 1, site: 1, way: 1, train: 1 }, TAKE = { look: 1, take: 1 };

// Rang d'une action (plus petit = d'abord) ; it.tier (posé par l'appelant) l'emporte.
export function tierOf(it) {
  if (!it) return 99;
  if (it.tier !== undefined) return it.tier;
  const k = it.kind, b = it.sub;
  if (k === 'attack') return PRIO.attack;
  if (k === 'door' || it.door || (k === 'room' && b === 'door')) return PRIO.door;
  if (k === 'halt') return PRIO.halt;
  if (k === 'talk' || k === 'shadow') return PRIO.talk;
  if (LOOT[k]) return PRIO.loot;
  if (USE[k]) return PRIO.use;
  if (k === 'use') return b === 'up' ? PRIO.body : TAKE[b] ? PRIO.loot : PRIO.use;
  if (k === 'climb') return /^(land|down|drop)$/.test(b) ? PRIO.body : PRIO.move;
  if (k === 'heft') return b === 'drop' ? PRIO.held : PRIO.move;
  if (k === 'world') return it.urgent ? PRIO.urgent : PRIO.world;
  if (k === 'ward') return b === 'up' ? PRIO.move : PRIO.use;
  if (k === 'room') return b === 'chest' ? PRIO.loot : PRIO.use;
  if (k === 'ghost') return it.ruin !== undefined ? (it.menu && it.menu[0] && it.menu[0].k === 'dig' ? PRIO.loot : PRIO.world) : it.menu && it.menu.some((m) => m.k === 'listen') ? PRIO.talk : PRIO.use;
  if (k === 'beast') return PRIO.beast;
  return PRIO.world;
}

// Visée de la case (x, y) par p : distance (en cases) au corps, + AIM.turn x (1 - cos de l'écart au regard). look = { id, x, y, fx, fy }
// (corps à l'écran en cases, regard unitaire) posé par l'appelant le temps d'un choix (aimAt.look) ; sans lui, la distance à sa case.
export function aimAt(p, x, y, look = aimAt.look) {
  const me = look && (look.id === undefined || look.id === p.entityId) ? look : null;
  const px = me && Number.isFinite(me.x) ? me.x : p.gridX, py = me && Number.isFinite(me.y) ? me.y : p.gridY;
  const dx = x - px, dy = y - py, d = Math.hypot(dx, dy);
  if (!me || d < AIM.near || !(me.fx || me.fy)) return d;
  return d + AIM.turn * (1 - (dx * me.fx + dy * me.fy) / d);
}
aimAt.look = null;

// Clé stable d'une cible (même être, même objet, même case) : pour garder celle qu'on montre déjà.
export function keyOf(it) {
  if (!it) return '';
  const who = it.idx ?? it.id ?? it.sidx ?? it.rid ?? it.gid ?? it.g ?? '';
  return it.kind + ':' + who + ':' + (who === '' ? it.x + ',' + it.y : '');
}

// La première action : rang le plus petit, puis visée la plus juste (it.aim, sinon it.dist) ; prev = keyOf de la cible montrée.
export function pickTop(L, prev = '') {
  let best = null, bt = 99, ba = 1e9;
  for (const it of L) {
    if (!it) continue;
    const t = tierOf(it), a = (Number.isFinite(it.aim) ? it.aim : Number.isFinite(it.dist) ? it.dist : 1) - (prev && keyOf(it) === prev ? AIM.keep : 0);
    if (t < bt || (t === bt && a < ba)) { best = it; bt = t; ba = a; }
  }
  return best;
}

// Regard et corps du héros pour la visée, depuis son mesh (position monde, cap mv.yaw de loco.js) : { id, x, y, fx, fy }.
export function lookFrom(entityId, wx, wz, yaw, cell = 2) {
  return { id: entityId, x: wx / cell, y: wz / cell, fx: Math.sin(yaw), fy: Math.cos(yaw) };
}
