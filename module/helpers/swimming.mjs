/**
 * Water (Athletics: Swimming, Chapter 5, p.64): a "Water" Region
 * behaviour the GM draws over a lake, river or sea, set to calm, rough
 * or stormy water.
 *
 * Rules used:
 *  - "A successful Athletics check allows you to swim 1/4 your speed as
 *    a secondary action, or 1/2 your speed as an all-out action." A step
 *    in the water costs as swimming, whatever movement action the token
 *    was set to (helpers/movement.mjs already makes swimming 1/4 speed
 *    without a Swim speed).
 *  - "Roll an Athletics check once each turn to continue swimming.
 *    Should you fail the check, you may not move that turn. Should you
 *    fail by 5 or more, you sink underwater and must hold your breath
 *    until you're able to reach the surface of the water once more."
 *    (helpers/breath.mjs: the Underwater status and Hold Breath.)
 *  - Swim DCs: 10 calm water, 15 rough water, 20 stormy water ("Cannot
 *    Take 10").
 *  - "You may take 10 on all athletics checks except for swimming.
 *    However, you may take 10 to swim if you are trained in athletics."
 *
 * Rulings (defaults offered to the user 2026-11-10):
 *  - One check per turn, when the creature first swims that turn; a
 *    success covers the rest of the turn for water of that DC or lower.
 *    Outside combat, one check per move.
 *  - A creature with a Swim speed swims at that speed with no check.
 *  - A later successful swim check brings an Underwater creature back to
 *    the surface. Leaving the water does too.
 *  - Flying, burrowing and teleporting over water isn't swimming.
 */

import {
  pauseMoveFor, registerMovementCostModifier, actionCostMultiplier, movementTurnKey
} from "./movement.mjs";
import { registerTakeFilter } from "./skill-rules.mjs";
import { sinkUnderwater, surface, UNDERWATER_STATUS } from "./breath.mjs";

const SYS = "last-arc-tactics-analogue";
export const WATER_BEHAVIOR = "waterArea";
const SUCCESS_FLAG = "swimSuccess";
const FAILED_FLAG = "swimFailedTurn";
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));

/** The book's swim DCs. */
export const WATER_KINDS = {
  calm: { dc: 10, label: "LASTARC.WaterCalm" },
  rough: { dc: 15, label: "LASTARC.WaterRough" },
  stormy: { dc: 20, label: "LASTARC.WaterStormy", noTake: true }
};

/** Movement actions that don't swim through the water they pass over. */
const NOT_SWIMMING = new Set(["fly", "burrow", "blink", "displace"]);

/** The swim DC for a behaviour's settings. */
export function swimDC(system) {
  if (!system) return null;
  return system.water === "custom" ? (Number(system.customDC) || 0) : (WATER_KINDS[system.water]?.dc ?? 10);
}

/* -------------------------------------------- */
/*  The Region behaviour                         */
/* -------------------------------------------- */

function behaviorClass() {
  const Base = foundry.data?.regionBehaviors?.RegionBehaviorType;
  if (!Base) return null;
  const { StringField, NumberField } = foundry.data.fields;
  const REGION_EVENTS = CONST.REGION_EVENTS ?? {};
  const MOVE_IN = REGION_EVENTS.TOKEN_MOVE_IN ?? "tokenMoveIn";
  const MOVE_WITHIN = REGION_EVENTS.TOKEN_MOVE_WITHIN ?? "tokenMoveWithin";
  const EXIT = REGION_EVENTS.TOKEN_EXIT ?? "tokenExit";
  return class WaterBehavior extends Base {
    static LOCALIZATION_PREFIXES = ["LASTARC.WaterBehavior"];

    static defineSchema() {
      return {
        water: new StringField({
          required: true, blank: false, initial: "calm",
          choices: () => ({
            ...Object.fromEntries(Object.entries(WATER_KINDS).map(([k, w]) => [k, i18n("LASTARC.WaterChoice", { dc: w.dc, label: i18n(w.label) })])),
            custom: i18n("LASTARC.WaterCustom")
          })
        }),
        customDC: new NumberField({ required: true, integer: true, initial: 10 })
      };
    }

    get dc() {
      return swimDC(this);
    }

    static events = {
      [MOVE_IN]: onTokenMove,
      [MOVE_WITHIN]: onTokenMove,
      [EXIT]: onTokenExit
    };
  };
}

/* -------------------------------------------- */
/*  Finding water                                */
/* -------------------------------------------- */

/** The hardest water at a point: {dc, stormy, region, behavior}, or null. */
export function waterAt(point, elevation = 0, scene = canvas?.scene) {
  let best = null;
  for (const region of scene?.regions ?? []) {
    for (const behavior of region.behaviors ?? []) {
      if (behavior.type !== WATER_BEHAVIOR || behavior.disabled) continue;
      let inside = false;
      try { inside = region.testPoint({ x: point.x, y: point.y, elevation }); } catch (err) { inside = false; }
      if (!inside) continue;
      const dc = swimDC(behavior.system);
      if (!best || dc > best.dc) best = { dc, stormy: behavior.system.water === "stormy", region, behavior };
    }
  }
  return best;
}

function centreOf(offset) {
  if (canvas?.grid?.getCenterPoint) return canvas.grid.getCenterPoint(offset);
  const size = canvas?.grid?.size || 100;
  return { x: ((offset?.j ?? 0) + 0.5) * size, y: ((offset?.i ?? 0) + 0.5) * size };
}

function tokenCentre(tokenDoc) {
  const size = canvas?.grid?.size || 100;
  return { x: tokenDoc.x + (tokenDoc.width * size) / 2, y: tokenDoc.y + (tokenDoc.height * size) / 2 };
}

/** Has a Swim speed: swims without a check (ruling). */
export function hasSwimSpeed(actor) {
  return (Number(actor?.system?.speed?.swim) || 0) > 0;
}

/** A step into water costs as swimming. */
function swimCost(tokenDoc, action, from, to, cost, { actor }) {
  if (!to || NOT_SWIMMING.has(action) || action === "swim") return undefined;
  if (!waterAt(centreOf(to), tokenDoc?.elevation ?? 0)) return undefined;
  const own = actionCostMultiplier(actor, action) || 1;
  const wanted = actionCostMultiplier(actor, "swim");
  if (Math.abs(own - wanted) < 1e-6) return undefined;
  return cost / own * wanted;
}

/* -------------------------------------------- */
/*  Checks                                       */
/* -------------------------------------------- */

/** The swim check being rolled, for the Take 10 filter. */
let pendingSwim = null;

/** Take 10 to swim only when trained, never in stormy water; never Take 20. */
function swimTakeFilter(actor, skill, options) {
  if (skill !== "athletics" || !pendingSwim || pendingSwim.actorId !== actor?.id) return undefined;
  if (pendingSwim.stormy || !actor.system?.skills?.athletics?.trained) return [];
  return options.filter(n => n === 10);
}

/** Roll a swim check. @returns {Promise<{total, ok, sink}|null>} */
async function swimCheck(actor, water) {
  pendingSwim = { actorId: actor.id, stormy: !!water.stormy };
  let roll = null;
  try {
    roll = await actor.rollSkill("athletics");
  } finally {
    pendingSwim = null;
  }
  const total = roll?.total;
  if (!Number.isFinite(total)) return null;
  return { total, ok: total >= water.dc, sink: total <= water.dc - 5 };
}

function swimChat(actor, title, notes) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${escape(title)}</strong>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
  });
}

/**
 * Roll the swim check and apply it: surface on a success, sink on a
 * failure by 5 or more.
 * @returns {Promise<boolean|null>} whether the creature may move on (null if cancelled)
 */
export async function resolveSwim(actor, water) {
  const result = await swimCheck(actor, water);
  if (!result) return null;
  const key = movementTurnKey();
  const title = i18n("LASTARC.SwimTitle", { name: actor.name, dc: water.dc });
  if (result.ok) {
    const notes = [i18n("LASTARC.SwimSuccess", { name: escape(actor.name), total: result.total })];
    if (actor.statuses?.has(UNDERWATER_STATUS)) {
      await surface(actor);
      notes.push(i18n("LASTARC.SwimSurfaces", { name: escape(actor.name) }));
    }
    if (key) await actor.setFlag(SYS, SUCCESS_FLAG, { turn: key, dc: water.dc });
    await swimChat(actor, title, notes);
    return true;
  }
  if (key) await actor.setFlag(SYS, FAILED_FLAG, key);
  const notes = [i18n("LASTARC.SwimFail", { name: escape(actor.name), total: result.total })];
  if (result.sink) {
    await sinkUnderwater(actor);
    notes.push(i18n("LASTARC.SwimSink", { name: escape(actor.name) }));
  }
  await swimChat(actor, title, notes);
  return false;
}

/* -------------------------------------------- */
/*  Moving through water                         */
/* -------------------------------------------- */

const checkedMoves = new Set();

function skippedMove(movement, operation) {
  if (["config", "paste", "undo"].includes(movement?.method)) return true;
  return !!(operation?.lastArcForced || operation?.lastArcRideFollow);
}

/** Region event: a token moved into, or within, water. */
async function onTokenMove(event) {
  if (!event.user?.isSelf) return;
  const tokenDoc = event.data?.token;
  const movement = event.data?.movement;
  const actor = tokenDoc?.actor;
  if (!tokenDoc || !actor?.isOwner) return;
  if (skippedMove(movement, event.data?.operation)) return;
  const pending = movement?.pending?.waypoints ?? [];
  const action = pending[0]?.action ?? tokenDoc.movementAction;
  if (NOT_SWIMMING.has(action) || CONFIG.Token?.movement?.actions?.[action]?.teleport) return;
  if (hasSwimSpeed(actor)) return;

  const moveId = movement?.id;
  if (moveId) {
    if (checkedMoves.has(moveId)) return;
    checkedMoves.add(moveId);
    if (checkedMoves.size > 200) checkedMoves.delete(checkedMoves.values().next().value);
  }

  // The hardest water on what's left of the path.
  const here = { dc: swimDC(this), stormy: this.water === "stormy" };
  let water = here;
  for (const w of pending) {
    const size = canvas?.grid?.size || 100;
    const point = { x: w.x + ((w.width ?? tokenDoc.width) * size) / 2, y: w.y + ((w.height ?? tokenDoc.height) * size) / 2 };
    const found = waterAt(point, w.elevation ?? tokenDoc.elevation ?? 0);
    if (found && found.dc > water.dc) water = found;
  }

  const key = movementTurnKey();
  const success = actor.getFlag(SYS, SUCCESS_FLAG);
  if (key && success?.turn === key && success.dc >= water.dc) return;

  await pauseMoveFor(tokenDoc, async () => {
    // "Should you fail the check, you may not move that turn."
    if (key && actor.getFlag(SYS, FAILED_FLAG) === key) {
      ui.notifications?.warn(i18n("LASTARC.SwimNoMoveThisTurn", { name: actor.name }));
      return false;
    }
    return (await resolveSwim(actor, water)) === true;
  });
}

/** Region event: leaving the water brings an Underwater creature up. */
async function onTokenExit(event) {
  if (!event.user?.isSelf) return;
  const tokenDoc = event.data?.token;
  const actor = tokenDoc?.actor;
  if (!actor?.isOwner || !actor.statuses?.has(UNDERWATER_STATUS)) return;
  if (waterAt(tokenCentre(tokenDoc), tokenDoc.elevation ?? 0, tokenDoc.parent)) return;
  await surface(actor);
}

/* -------------------------------------------- */
/*  Hooks                                        */
/* -------------------------------------------- */

export function registerSwimmingHooks() {
  Hooks.once("init", () => {
    const Behavior = behaviorClass();
    if (Behavior && CONFIG.RegionBehavior) {
      CONFIG.RegionBehavior.dataModels[WATER_BEHAVIOR] = Behavior;
      CONFIG.RegionBehavior.typeLabels ??= {};
      CONFIG.RegionBehavior.typeLabels[WATER_BEHAVIOR] = "LASTARC.WaterType";
      CONFIG.RegionBehavior.typeIcons ??= {};
      CONFIG.RegionBehavior.typeIcons[WATER_BEHAVIOR] = "fa-solid fa-water";
    }
  });
  registerMovementCostModifier(swimCost);
  registerTakeFilter(swimTakeFilter);
}
