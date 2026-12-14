/**
 * Grid paths for token movement: the squares a move passes through, who
 * stands in them, and whether they're rough terrain. Shared by the
 * movement rules (helpers/movement-rules.mjs), counterattacks
 * (helpers/counterattacks.mjs) and pushes (helpers/forced-movement.mjs).
 *
 * Positions are token top-left points in pixels, like TokenDocument x/y,
 * with the token's width and height in grid spaces.
 */

import { areEnemies } from "./sides.mjs";
import { sizeIndex } from "./riding.mjs";
import { isHelpless } from "./combat-assist.mjs";
import { featureRank } from "./gear-rules.mjs";
import { isRaging } from "./talents.mjs";

const gridSize = () => canvas?.grid?.size || 100;

/** The grid offset {i, j} of a top-left point. */
function offsetOf(point) {
  const size = gridSize();
  if (canvas?.grid?.getOffset) return canvas.grid.getOffset({ x: point.x + size / 2, y: point.y + size / 2 });
  return { i: Math.floor(point.y / size), j: Math.floor(point.x / size) };
}

/** The top-left point of a grid offset. */
function pointOf(offset) {
  const size = gridSize();
  if (canvas?.grid?.getTopLeftPoint) return canvas.grid.getTopLeftPoint(offset);
  return { x: offset.j * size, y: offset.i * size };
}

/**
 * Every square-by-square position from `from` through the waypoints
 * (one entry per grid step, starting with `from`). Teleport segments
 * jump straight to their waypoint.
 * @param {{x, y, width?, height?}} from
 * @param {Array<{x, y, width?, height?, action?}>} waypoints
 * @returns {Array<{x, y, width, height, action, teleport}>}
 */
export function pathPositions(from, waypoints) {
  const width = from.width ?? 1;
  const height = from.height ?? 1;
  const positions = [{ x: from.x, y: from.y, width, height, action: null, teleport: false }];
  let previous = from;
  for (const w of waypoints ?? []) {
    const w2 = { x: w.x ?? previous.x, y: w.y ?? previous.y };
    const action = w.action ?? null;
    const teleport = !!CONFIG.Token?.movement?.actions?.[action]?.teleport;
    const size = { width: w.width ?? width, height: w.height ?? height };
    if (teleport || canvas?.grid?.isGridless || !canvas?.grid?.getDirectPath) {
      positions.push({ ...w2, ...size, action, teleport });
    } else {
      const offsets = canvas.grid.getDirectPath([offsetOf(previous), offsetOf(w2)]);
      for (const offset of offsets.slice(1)) {
        const p = pointOf(offset);
        positions.push({ x: p.x, y: p.y, ...size, action, teleport: false });
      }
    }
    previous = w2;
  }
  // Drop repeats (waypoints that don't move the token).
  return positions.filter((p, i) => i === 0 || p.x !== positions[i - 1].x || p.y !== positions[i - 1].y);
}

/** The positions a Foundry movement passes through (passed waypoints, plus pending ones when asked). */
export function movementPositions(tokenDoc, movement, { pending = false } = {}) {
  const origin = movement?.origin ?? { x: tokenDoc.x, y: tokenDoc.y };
  const from = { x: origin.x, y: origin.y, width: origin.width ?? tokenDoc.width, height: origin.height ?? tokenDoc.height };
  const waypoints = [...(movement?.passed?.waypoints ?? []), ...(pending ? movement?.pending?.waypoints ?? [] : [])];
  return pathPositions(from, waypoints);
}

/**
 * A stand-in for a token at another position, in the shape
 * findThreatening Tokens and squaresBetween read.
 */
export function ghostAt(tokenDoc, position) {
  return {
    document: {
      id: tokenDoc.id, uuid: tokenDoc.uuid, x: position.x, y: position.y,
      width: position.width ?? tokenDoc.width, height: position.height ?? tokenDoc.height,
      disposition: tokenDoc.disposition, flags: tokenDoc.flags, elevation: tokenDoc.elevation
    },
    actor: tokenDoc.actor,
    name: tokenDoc.name
  };
}

/** The grid direction of a single step, as {dx, dy} in -1/0/1. */
export function stepDirection(a, b) {
  return { dx: Math.sign(Math.round((b.x - a.x) / gridSize())), dy: Math.sign(Math.round((b.y - a.y) / gridSize())) };
}

/** Whether a list of positions runs in one straight line in one of the 8 grid directions. */
export function isStraightLine(positions, direction = null) {
  let dir = direction;
  for (let i = 1; i < positions.length; i++) {
    const step = stepDirection(positions[i - 1], positions[i]);
    if (!dir) dir = step;
    else if (step.dx !== dir.dx || step.dy !== dir.dy) return false;
  }
  return true;
}

/** Whether two token footprints (top-left points and sizes in grid spaces) overlap. */
function overlaps(a, b) {
  const size = gridSize();
  const ax2 = a.x + (a.width ?? 1) * size;
  const ay2 = a.y + (a.height ?? 1) * size;
  const bx2 = b.x + (b.width ?? 1) * size;
  const by2 = b.y + (b.height ?? 1) * size;
  const eps = 1;
  return a.x < bx2 - eps && b.x < ax2 - eps && a.y < by2 - eps && b.y < ay2 - eps;
}

/** Tokens (other than the mover and anything riding with it) whose space overlaps a position. */
export function tokensAt(tokenDoc, position, { ignore = [] } = {}) {
  if (!canvas?.ready) return [];
  return canvas.tokens.placeables.filter(t => {
    const doc = t.document;
    if (doc.id === tokenDoc.id || ignore.includes(doc.id) || doc.hidden) return false;
    if (!t.actor) return false;
    return overlaps(position, doc);
  });
}

/** A creature that's no obstacle: dead, unconscious, helpless, or at 0 HP. */
export function noObstacle(actor) {
  if (!actor) return true;
  if (actor.statuses?.has("dead") || isHelpless(actor)) return true;
  const hp = actor.system?.resources?.hp;
  return !!(hp && typeof hp.value === "number" && hp.max > 0 && hp.value <= 0);
}

/**
 * Moving Through Occupied Squares (p.171): "You may move through a
 * square occupied by any character or creature that does not consider
 * you an enemy", or one that's no obstacle, and "characters that are 2
 * sizes larger or smaller than a creature may move through their space".
 */
export function canPassThrough(moverDoc, otherToken) {
  const other = otherToken.actor;
  if (noObstacle(other)) return true;
  if (!areEnemies(moverDoc.object ?? { document: moverDoc, actor: moverDoc.actor }, otherToken)) return true;
  if (warpathAllows(moverDoc.actor, other)) return true;
  return Math.abs(sizeIndex(moverDoc.actor) - sizeIndex(other)) >= 2;
}

/**
 * Warpath (Berserker): while raging, move through enemies 1 size smaller
 * (2nd level), the same size (6th) or up to 1 size larger (10th).
 * Ending the move in their space is still not allowed (canEndIn).
 */
export function warpathAllows(mover, other) {
  const rank = Math.min(3, featureRank(mover, "Warpath"));
  if (rank <= 0 || !isRaging(mover)) return false;
  return sizeIndex(other) - sizeIndex(mover) <= rank - 2;
}

/** "You cannot end your movement in another creature's fighting space unless the creature is dead or unconscious." */
export function canEndIn(otherToken) {
  const other = otherToken.actor;
  return !!other && (other.statuses?.has("dead") || other.statuses?.has("unconscious")
    || ((other.system?.resources?.hp?.max ?? 0) > 0 && (other.system?.resources?.hp?.value ?? 1) <= 0));
}

/* -------------------------------------------- */
/*  Terrain                                      */
/* -------------------------------------------- */

const TERRAIN_SOURCES = [];

/**
 * Add a source of terrain difficulty: fn(point {x, y, elevation},
 * action) returning a multiplier (1 = normal, 2 = rough) or undefined.
 * Foundry's Modify Movement Cost regions are always read; this is for
 * terrain that isn't a region behaviour (weather, spells).
 */
export function registerTerrainSource(fn) {
  if (typeof fn === "function" && !TERRAIN_SOURCES.includes(fn)) TERRAIN_SOURCES.push(fn);
  return fn;
}

/** The movement cost multiplier of the terrain at a point, for a movement action (1 = normal). */
export function terrainDifficultyAt(point, action = "walk") {
  let difficulty = 1;
  for (const region of canvas?.scene?.regions ?? []) {
    const behaviors = region.behaviors?.filter(b => b.type === "modifyMovementCost" && !b.disabled) ?? [];
    if (!behaviors.length) continue;
    let inside = false;
    try { inside = region.testPoint({ x: point.x, y: point.y, elevation: point.elevation ?? 0 }); } catch (err) { inside = false; }
    if (!inside) continue;
    for (const behavior of behaviors) {
      const value = Number(behavior.system?.difficulties?.[action] ?? behavior.system?.difficulties?.walk);
      if (Number.isFinite(value) && value > difficulty) difficulty = value;
    }
  }
  for (const source of TERRAIN_SOURCES) {
    try {
      const value = Number(source(point, action));
      if (Number.isFinite(value) && value > difficulty) difficulty = value;
    } catch (err) {
      console.error("Last Arc | terrain source failed", err);
    }
  }
  return difficulty;
}

/** The centre points of every square a position covers. */
export function footprintCentres(position) {
  const size = gridSize();
  const centres = [];
  for (let dx = 0; dx < Math.max(1, Math.round(position.width ?? 1)); dx++) {
    for (let dy = 0; dy < Math.max(1, Math.round(position.height ?? 1)); dy++) {
      centres.push({ x: position.x + (dx + 0.5) * size, y: position.y + (dy + 0.5) * size, elevation: position.elevation ?? 0 });
    }
  }
  return centres;
}

/**
 * Rough Terrain (p.171): "costs twice as much as normal... Rough terrain
 * affects creatures large size or bigger if any square they would occupy
 * is rough terrain."
 */
export function isRoughAt(position, action = "walk") {
  return footprintCentres(position).some(c => terrainDifficultyAt(c, action) > 1);
}
