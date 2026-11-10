/**
 * Area of Effect template placement (Chapter 8/9 area-effect spells and
 * performances) — places a Region on the active scene, sized from an
 * item's system.area (shape/size in squares), then auto-targets every
 * token whose centre point falls inside it.
 *
 * This is the Foundry v14 Region-document rewrite of what used to be a
 * hand-rolled MeasuredTemplate placeable (mouse listeners for drag/
 * rotate/confirm/cancel, a PIXI `.shape.contains()` hit-test, etc). That
 * approach worked, but every placement logged a cluster of core
 * deprecation warnings confirmed live in this project's own testing:
 * `Scene#templates`, `MeasuredTemplateDocument`, `core.gridTemplates`
 * and `core.coneTemplateType` are all deprecated as of v14 in favor of
 * the Region document, with backward-compatible support slated for
 * removal in v16. Since this system only ever targets v14+
 * (system.json's compatibility.minimum), there's no reason to keep
 * building on an API that's already on its way out — hence this rewrite.
 *
 * The whole interactive placement workflow (drag to position, mouse-
 * wheel to rotate, left-click to confirm, right-click/Escape to cancel)
 * is now handled entirely by one core call, `RegionLayer#placeRegion()`
 * — confirmed via the League of Foundry Developers' `foundry-vtt-types`
 * declarations (`src/foundry/client/canvas/layers/regions.d.mts`), a
 * community-maintained but core-JSDoc-derived source, cross-checked
 * against dnd5e's own already-migrated `TemplatePlacement` class
 * (`module/canvas/api/base-placement.mjs`), which calls the plural
 * `placeRegions()` for the same purpose. No hand-rolled placeable
 * subclass is needed any more.
 *
 * Shape data is a genuinely different schema, not just a renamed one.
 * `BaseShapeData` subclasses (`CircleShapeData`, `ConeShapeData`,
 * `LineShapeData` — Regions have no "ray" type, `LineShapeData` is its
 * replacement) all take radius/length/width in **pixels**, whereas the
 * old `MeasuredTemplateDocument.distance` field was in scene
 * distance-units (feet). Cross-deriving from dnd5e's real
 * `TemplatePlacement#createShapeData` (which multiplies a distance-unit
 * size by `grid.size / grid.distance` to get pixels) against this
 * system's own `item.system.area.size`, which is already a plain count
 * of squares rather than feet, collapses that conversion to simply
 * `squares * canvas.scene.grid.size` — using `grid.size` (pixels per
 * square) directly, not `grid.distance` (feet per square), which would
 * be the wrong multiplier here.
 *
 * Token targeting no longer needs a hand-rolled PIXI shape-containment
 * check either: `RegionDocument#testPoint(point)` is a real, built-in
 * per-region point test (confirmed via
 * `src/foundry/client/documents/region.d.mts`), so each token's centre
 * is tested against the placed region directly. Applying the result to
 * the user's targets still goes through `canvas.tokens.setTargets(ids)`
 * — the same v14 API this file already adopted when the old
 * `game.user.updateTokenTargets` call broke (core issue #10613,
 * "V13 Prototype 2").
 */

import { areaChoiceBeforePlacing, sideFilterStep, leaveOutStep } from "./area-options.mjs";

const SYSTEM_ID = "last-arc-tactics-analogue";

/**
 * Re-target when an area-template Region's geometry changes — e.g. the GM
 * drags it, or cuts a Grid Space "Hole" (v14.370 Region Layer) to exclude
 * allies. Only the user who placed the template has their targets updated,
 * since targets are per-user. Regions not placed by placeAreaTemplate are
 * ignored (no flag).
 */
Hooks.on("updateRegion", (region, changes) => {
  const info = region.getFlag(SYSTEM_ID, "areaTemplate");
  if (!info || info.userId !== game.user.id) return;
  if (!("shapes" in changes) && !("elevation" in changes)) return;
  if (region.parent !== canvas.scene) return;
  targetTokensInRegion(region);
});

const SHAPE_TO_REGION_TYPE = {
  circle: "circle",
  cone: "cone",
  ray: "line"
};

/**
 * Build pixel-based BaseShapeData for an item's area, positioned at the
 * origin — RegionLayer#placeRegion positions/rotates the live preview
 * itself, so the shape only needs its size/orientation baked in here.
 * @param {Item} item  A "spell" or "performance" Item with a system.area field.
 * @returns {object}  A single shapes[] entry for RegionDocument.CreateData.
 */
function buildShapeData(item, area = item.system.area) {
  const gridSize = canvas.scene.grid.size || 100;

  // Enlarged Spell (High Arcana, Chapter 8) doubles the spell's targeted
  // area. Only spells carry highArcanaActive — always undefined/falsy on
  // a performance, so this simply never triggers there.
  const enlarged = item.type === "spell" && item.system.highArcanaActive?.enlarged;
  const squares = enlarged ? area.size * 2 : area.size;
  const radius = squares * gridSize;

  const shapeType = SHAPE_TO_REGION_TYPE[area.shape] ?? "circle";

  if (shapeType === "cone") {
    return { type: "cone", x: 0, y: 0, radius, angle: CONFIG.MeasuredTemplate?.defaults?.angle ?? 53, rotation: 0 };
  }
  if (shapeType === "line") {
    return { type: "line", x: 0, y: 0, length: radius, width: gridSize, rotation: 0 };
  }
  return { type: "circle", x: 0, y: 0, radius };
}

/**
 * Every token on the canvas whose centre point falls inside a placed
 * region, via RegionDocument#testPoint (real core API — see this file's
 * header comment), then applied as the current user's targets.
 * @param {RegionDocument} region
 * @returns {Token[]}
 */
function targetTokensInRegion(region) {
  const targeted = canvas.tokens.placeables.filter(token => {
    const center = token.center;
    return region.testPoint({ x: center.x, y: center.y, elevation: token.document.elevation ?? 0 });
  });
  canvas.tokens.setTargets(targeted.map(t => t.id));
  return targeted;
}

/**
 * Let the user place a Region preview, then auto-target every token
 * inside it. Shared by placeAreaTemplate (spells, performances, inhaled
 * poisons) and placeSquareAreaTemplate (area weapon attacks).
 * @param {string} name     The Region's name.
 * @param {object} shape    A single shapes[] entry (see buildShapeData).
 * @param {string} itemUuid The item the template was placed for.
 * @returns {Promise<{region: RegionDocument, targeted: Token[]}|null>}  null if cancelled.
 */
async function placeRegionAndTarget(name, shape, itemUuid) {
  const region = await canvas.regions.placeRegion({
    name,
    color: game.user.color,
    shapes: [shape],
    visibility: CONST.REGION_VISIBILITY.ALWAYS,
    highlightMode: "coverage",
    displayMeasurements: true,
    flags: { [SYSTEM_ID]: { areaTemplate: { userId: game.user.id, itemUuid } } }
  });

  if (!region) return null;

  const targeted = targetTokensInRegion(region);
  if (targeted.length) {
    ui.notifications?.info(game.i18n.format("LASTARC.AreaTemplateTargeted", {
      count: targeted.length,
      names: targeted.map(t => t.name).join(", ")
    }));
  }
  return { region, targeted };
}

/**
 * Place an area-of-effect Region for a spell or performance item, using
 * its system.area {shape, size (in squares)}, then auto-target every
 * token that ends up inside it. No-ops with a warning if the item has no
 * area configured, or there's no active scene to draw on.
 *
 * @param {Item} item  A "spell" or "performance" Item with a system.area field.
 * @returns {Promise<RegionDocument|null>}
 */
export async function placeAreaTemplate(item) {
  // Fortissimo's single target / Monologue's cone (helpers/area-options.mjs).
  const choice = await areaChoiceBeforePlacing(item);
  if (choice.skip) return null;
  const area = choice.area ?? item.system.area;
  if (!area || area.shape === "none" || area.size <= 0) {
    ui.notifications?.warn(game.i18n.format("LASTARC.NoAreaConfigured", { name: item.name }));
    return null;
  }

  if (!canvas?.ready || !canvas.scene) {
    ui.notifications?.warn(game.i18n.localize("LASTARC.NoActiveScene"));
    return null;
  }

  const placed = await placeRegionAndTarget(item.name, buildShapeData(item, area), item.uuid);
  if (placed) {
    // "All enemies" / "all allies": the other side is left out, then
    // Pianissimo / Spellshape may leave out more.
    const targeted = await sideFilterStep(item, placed.region, placed.targeted);
    await leaveOutStep(item, placed.region, targeted);
  }
  return placed?.region ?? null;
}

/**
 * Place a rectangular area of `width` x `height` squares for an area
 * weapon attack (Volley's 2x2, Comitatus' 2x4, Barrage's single square,
 * a Bombard's 2x2), then auto-target every token inside it. The preview
 * snaps to the grid and the mouse wheel rotates it, like every other
 * placeRegion preview (a 2x4 area can be turned to run either way).
 *
 * @param {Item} item  The weapon or artillery Item making the attack.
 * @param {object} [size]
 * @param {number} [size.width]   Squares across.
 * @param {number} [size.height]  Squares down.
 * @returns {Promise<{region: RegionDocument, targeted: Token[]}|null>}
 *   null if there is no scene to draw on (a warning is shown) or the
 *   user cancelled the placement.
 */
export async function placeSquareAreaTemplate(item, { width = 2, height = 2 } = {}) {
  if (!canvas?.ready || !canvas.scene) {
    ui.notifications?.warn(game.i18n.localize("LASTARC.NoActiveScene"));
    return null;
  }
  const gridSize = canvas.scene.grid.size || 100;
  const shape = {
    type: "rectangle", x: 0, y: 0,
    width: Math.max(1, width) * gridSize,
    height: Math.max(1, height) * gridSize,
    rotation: 0
  };
  return placeRegionAndTarget(item.name, shape, item.uuid);
}
