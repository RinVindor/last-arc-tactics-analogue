/**
 * Rough terrain (Chapter 10, p.171), and the hook for adding terrain
 * later.
 *
 * "Rough terrain costs twice as much as normal... Rough terrain affects
 * creatures large size or bigger if any square they would occupy is
 * rough terrain." Charge and Sprint can't cross it (helpers/movement-rules.mjs).
 *
 * Where terrain comes from:
 *  - Foundry's own "Modify Movement Cost" region behaviour. Core already
 *    puts its difficulty into each step's cost; this file only adds the
 *    big-creature rule (the worst square under the whole footprint).
 *  - Anything registered with registerTerrainSource (helpers/movement-paths.mjs):
 *    fn(point {x, y, elevation}, action) returning a difficulty (2 = rough).
 *    Weather, spells and future terrain types plug in there; this file
 *    puts their difficulty into the movement cost, and Charge and Sprint
 *    see it as rough.
 *  - Step-by-step costs that aren't terrain (climbable surfaces, Strafe)
 *    use registerMovementCostModifier (helpers/movement.mjs).
 *
 * Who ignores it:
 *  - Light-footed (Grassrunner, Halfling): "suffer no penalty for moving
 *    through rough terrain, though they still may not sprint across such
 *    terrain."
 *  - Surefooted: "You may move through rough terrain at normal speed
 *    (though you still cannot sprint). Characters with the Light-footed
 *    racial trait may now charge and sprint through rough terrain."
 */

import { registerMovementCostModifier } from "./movement.mjs";
import { footprintCentres, terrainDifficultyAt } from "./movement-paths.mjs";
import { hasFeature, hasRaceTrait } from "./gear-rules.mjs";

const EPSILON = 1e-6;

/** Moves through rough terrain at normal cost (Light-footed, Surefooted). */
export function ignoresRoughTerrain(actor) {
  return !!actor && (hasRaceTrait(actor, "Light-footed") || hasFeature(actor, "Surefooted"));
}

/** May charge and sprint through rough terrain (Light-footed and Surefooted together). */
export function chargesThroughRoughTerrain(actor) {
  return !!actor && hasRaceTrait(actor, "Light-footed") && hasFeature(actor, "Surefooted");
}

/** The top-left point of a grid offset. */
function pointOf(offset) {
  if (canvas?.grid?.getTopLeftPoint) return canvas.grid.getTopLeftPoint(offset);
  const size = canvas?.grid?.size || 100;
  return { x: (offset?.j ?? 0) * size, y: (offset?.i ?? 0) * size };
}

/**
 * Each step's terrain cost: the worst difficulty under the creature's
 * whole footprint (regions and registered sources), in place of the one
 * core applied; none at all for a creature that ignores rough terrain.
 */
function terrainCost(tokenDoc, action, from, to, cost, { actor, segment }) {
  if (!to) return undefined;
  const applied = Math.max(EPSILON, Number(segment?.terrain?.difficulty) || 1);
  let wanted = applied;
  if (ignoresRoughTerrain(actor)) {
    wanted = Math.min(applied, 1);
  } else {
    const point = pointOf(to);
    const position = {
      x: point.x, y: point.y,
      width: segment?.width ?? tokenDoc?.width ?? 1, height: segment?.height ?? tokenDoc?.height ?? 1,
      elevation: tokenDoc?.elevation ?? 0
    };
    for (const centre of footprintCentres(position)) wanted = Math.max(wanted, terrainDifficultyAt(centre, action));
  }
  if (Math.abs(wanted - applied) < EPSILON) return undefined;
  return cost / applied * wanted;
}

export function registerTerrainHooks() {
  registerMovementCostModifier(terrainCost);
}
