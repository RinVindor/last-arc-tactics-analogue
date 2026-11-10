/**
 * Climbable surfaces (Athletics, Chapter 5, p.63; Move, p.161): a
 * "Climbable Surface" Region behaviour the GM draws over a cliff, wall
 * or rope, set to one of the book's climbing DCs.
 *
 * Foundry walls can't do this: a wall has no height and either blocks
 * a token or doesn't. So the climbable part of the map is a Region.
 *
 * Rules used:
 *  - "Make an Athletics check to climb up, down, or across a slope,
 *    wall, or other inclined surface." The DC table:
 *      0  Secured rope on a steep incline
 *      5  Secured rope with a wall to brace against
 *      10 Secured rope with nothing to brace against
 *      15 Wall with natural handholds and footholds (or pitons, or holds
 *         cut into ice)
 *      20 Rough surface with very narrow handholds and footholds
 *      25 Arch or ceiling with handholds but no footholds
 *    with cumulative modifiers: -10 parallel walls you can brace against
 *    both, -5 a corner, +5 slick or slippery.
 *  - "Failure means that you make no progress, while failing by 5 or more
 *    causes you to fall from whatever height you are currently at."
 *    "A new check is allowed the turn after a check is failed."
 *  - Climbing is 1/4 speed as a secondary action (half as all-out).
 *    Accelerated Climbing: -5 on the check to climb twice as fast.
 *  - "While climbing, you are unable to move to avoid an attack,
 *    therefore granting opponents a +2 bonus on attack rolls against you.
 *    You are also considered to be flat-footed." The Climbing status
 *    gives -2 Ref Defence (the +2 to attackers) and counts as flat-footed
 *    (helpers/encumbrance.mjs#isFlatFooted).
 *  - "Should you take damage while climbing, you must make a new
 *    Athletics check against the DC of the slope or wall. Failure means
 *    you fall" (LastArcActor#applyDamage posts the card).
 *  - "Catching Yourself When Falling: Make an Athletics check against the
 *    wall or slope's DC to catch yourself. Catching yourself on a wall
 *    increases the DC by +20 while a slope increases the DC by +10."
 *  - Cat Burglar (Thief): "You may move at normal speed when making
 *    Athletics checks to climb... You are no longer considered
 *    flat-footed while performing these actions."
 *
 * Rulings (defaults offered to the user 2026-11-10):
 *  - A creature with a Climb speed climbs at that speed with no check
 *    and doesn't get the Climbing status.
 *  - One check covers a whole move through the surface, against the
 *    highest DC on the path; a success holds for the rest of the turn
 *    for surfaces of that DC or lower.
 *  - The move pauses where the token enters the surface until the check
 *    is rolled. A failure stops it there.
 *  - Flying, burrowing and teleporting through a climb region isn't
 *    climbing.
 *  - The fall height is the token's elevation above the region's bottom
 *    (when the region has one). Without that, the card carries the GM's
 *    Fall button to enter the height by hand.
 */

import {
  pauseMoveFor, registerMovementCostModifier, actionCostMultiplier, movingActor,
  movementTurnKey, grantMovement, gridUnit
} from "./movement.mjs";
import { rollFall, fallButton } from "./forced-movement.mjs";
import { getActorToken } from "./threat.mjs";
import { isNamed } from "./item-keys.mjs";

const SYS = "last-arc-tactics-analogue";
export const CLIMB_BEHAVIOR = "climbSurface";
export const CLIMBING_STATUS = "climbing";
const CLIMB_EFFECT_FLAG = "climbing";
const SUCCESS_FLAG = "climbSuccess";
const FAILED_FLAG = "climbFailedTurn";
const ACCELERATED_FLAG = "climbAccelerated";
const RECHECK_BUTTON = "data-last-arc-climb-recheck";
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));

/** The book's surfaces, in table order. */
export const CLIMB_SURFACES = {
  ropeIncline: { dc: 0, label: "LASTARC.ClimbSurfaceRopeIncline" },
  ropeBrace: { dc: 5, label: "LASTARC.ClimbSurfaceRopeBrace" },
  rope: { dc: 10, label: "LASTARC.ClimbSurfaceRope" },
  handholds: { dc: 15, label: "LASTARC.ClimbSurfaceHandholds" },
  narrow: { dc: 20, label: "LASTARC.ClimbSurfaceNarrow" },
  ceiling: { dc: 25, label: "LASTARC.ClimbSurfaceCeiling" }
};

/** Movement actions that don't climb a surface they pass over. */
const NOT_CLIMBING = new Set(["fly", "burrow", "blink", "displace"]);

/** The DC for a behaviour's settings. */
export function climbDC(system) {
  if (!system) return null;
  let dc = system.surface === "custom" ? (Number(system.customDC) || 0) : (CLIMB_SURFACES[system.surface]?.dc ?? 15);
  if (system.parallel) dc -= 10;
  if (system.corner) dc -= 5;
  if (system.slick) dc += 5;
  return dc;
}

/* -------------------------------------------- */
/*  The Region behaviour                         */
/* -------------------------------------------- */

function behaviorClass() {
  const Base = foundry.data?.regionBehaviors?.RegionBehaviorType;
  if (!Base) return null;
  const { StringField, NumberField, BooleanField } = foundry.data.fields;
  const REGION_EVENTS = CONST.REGION_EVENTS ?? {};
  const MOVE_IN = REGION_EVENTS.TOKEN_MOVE_IN ?? "tokenMoveIn";
  const MOVE_WITHIN = REGION_EVENTS.TOKEN_MOVE_WITHIN ?? "tokenMoveWithin";
  const EXIT = REGION_EVENTS.TOKEN_EXIT ?? "tokenExit";
  return class ClimbSurfaceBehavior extends Base {
    static LOCALIZATION_PREFIXES = ["LASTARC.ClimbSurfaceBehavior"];

    static defineSchema() {
      return {
        surface: new StringField({
          required: true, blank: false, initial: "handholds",
          choices: () => ({
            ...Object.fromEntries(Object.entries(CLIMB_SURFACES).map(([k, s]) => [k, i18n("LASTARC.ClimbSurfaceChoice", { dc: s.dc, label: i18n(s.label) })])),
            custom: i18n("LASTARC.ClimbSurfaceCustom")
          })
        }),
        customDC: new NumberField({ required: true, integer: true, initial: 15 }),
        kind: new StringField({
          required: true, blank: false, initial: "wall",
          choices: () => ({ wall: i18n("LASTARC.ClimbKindWall"), slope: i18n("LASTARC.ClimbKindSlope") })
        }),
        parallel: new BooleanField({ initial: false }),
        corner: new BooleanField({ initial: false }),
        slick: new BooleanField({ initial: false })
      };
    }

    /** The surface's Athletics DC, with its modifiers. */
    get dc() {
      return climbDC(this);
    }

    static events = {
      [MOVE_IN]: onTokenMove,
      [MOVE_WITHIN]: onTokenMove,
      [EXIT]: onTokenExit
    };
  };
}

/* -------------------------------------------- */
/*  Finding surfaces                             */
/* -------------------------------------------- */

/** Active climb behaviours on a scene, with their regions. */
export function climbBehaviors(scene = canvas?.scene) {
  const found = [];
  for (const region of scene?.regions ?? []) {
    for (const behavior of region.behaviors ?? []) {
      if (behavior.type === CLIMB_BEHAVIOR && !behavior.disabled) found.push({ region, behavior });
    }
  }
  return found;
}

/** The highest climb DC at a point (null when it isn't on a climbable surface). */
export function climbSurfaceAt(point, elevation = 0, scene = canvas?.scene) {
  let best = null;
  for (const { region, behavior } of climbBehaviors(scene)) {
    let inside = false;
    try { inside = region.testPoint({ x: point.x, y: point.y, elevation }); } catch (err) { inside = false; }
    if (!inside) continue;
    const dc = climbDC(behavior.system);
    if (!best || dc > best.dc) best = { dc, kind: behavior.system.kind, region, behavior };
  }
  return best;
}

/** The centre point of a grid offset. */
function centreOf(offset) {
  if (canvas?.grid?.getCenterPoint) return canvas.grid.getCenterPoint(offset);
  const size = canvas?.grid?.size || 100;
  return { x: ((offset?.j ?? 0) + 0.5) * size, y: ((offset?.i ?? 0) + 0.5) * size };
}

/** The centre of a waypoint (top-left x/y of a token of that size). */
function waypointCentre(w, tokenDoc) {
  const size = canvas?.grid?.size || 100;
  const width = w.width ?? tokenDoc?.width ?? 1;
  const height = w.height ?? tokenDoc?.height ?? 1;
  return { x: w.x + (width * size) / 2, y: w.y + (height * size) / 2 };
}

/** Grid steps of a path (waypoints) that land on a climbable surface, with the highest DC among them. */
function climbStepsOnPath(waypoints, tokenDoc) {
  let steps = 0;
  let best = null;
  const points = waypoints.map(w => ({ ...waypointCentre(w, tokenDoc), elevation: w.elevation ?? tokenDoc?.elevation ?? 0, action: w.action }));
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1];
    const to = points[index];
    if (NOT_CLIMBING.has(to.action) || CONFIG.Token?.movement?.actions?.[to.action]?.teleport) continue;
    let offsets = [];
    try { offsets = canvas.grid.getDirectPath([from, to]).slice(1); } catch (err) { offsets = []; }
    for (const offset of offsets) {
      const surface = climbSurfaceAt(centreOf(offset), to.elevation);
      if (!surface) continue;
      steps++;
      if (!best || surface.dc > best.dc) best = surface;
    }
  }
  return { steps, best };
}

/* -------------------------------------------- */
/*  Who climbs, and how fast                     */
/* -------------------------------------------- */

/** Has a Climb speed: climbs without a check (ruling). */
export function hasClimbSpeed(actor) {
  return (Number(actor?.system?.speed?.climb) || 0) > 0;
}

/** Cat Burglar (Thief talent): normal speed and not flat-footed while climbing. */
export function isCatBurglar(actor) {
  return !!actor?.items?.some(i => ["talent", "technick", "classFeature"].includes(i.type) && isNamed(i, "Cat Burglar"));
}

/** Whether this turn's climbing is accelerated (chosen on this turn's check). */
function acceleratedNow(actor) {
  const key = movementTurnKey();
  return !!key && actor?.getFlag(SYS, ACCELERATED_FLAG) === key;
}

/**
 * Move squares one square of climbing costs this creature: its climb
 * speed's own multiplier, normal speed for Cat Burglar, and twice as
 * fast with Accelerated Climbing (never faster than walking).
 */
export function climbCostMultiplier(actor) {
  if (hasClimbSpeed(actor)) return actionCostMultiplier(actor, "climb");
  if (isCatBurglar(actor)) return 1;
  const base = actionCostMultiplier(actor, "climb");
  return acceleratedNow(actor) ? Math.max(1, base / 2) : base;
}

/**
 * Cost modifier: a step onto a climbable surface costs as climbing,
 * whatever movement action the token was set to.
 */
function climbCost(tokenDoc, action, from, to, cost, { actor }) {
  if (!to || NOT_CLIMBING.has(action)) return undefined;
  const elevation = tokenDoc?.elevation ?? 0;
  if (!climbSurfaceAt(centreOf(to), elevation)) return undefined;
  const own = actionCostMultiplier(actor, action) || 1;
  const wanted = climbCostMultiplier(actor);
  if (Math.abs(own - wanted) < 1e-6) return undefined;
  return cost / own * wanted;
}

/* -------------------------------------------- */
/*  The Climbing status                          */
/* -------------------------------------------- */

/** Register the Climbing status (called at init). */
export function registerClimbingStatus() {
  const config = {
    id: CLIMBING_STATUS,
    name: "LASTARC.ConditionClimbing",
    img: "icons/svg/upgrade.svg",
    // "+2 bonus on attack rolls against you" as -2 Ref Defence.
    changes: [{ key: "system.defences.reflex.misc", mode: CONST.ACTIVE_EFFECT_CHANGE_TYPES?.ADD ?? 2, value: "-2" }]
  };
  if (Array.isArray(CONFIG.statusEffects)) {
    const index = CONFIG.statusEffects.findIndex(e => e.id === config.id);
    if (index >= 0) CONFIG.statusEffects[index] = { ...CONFIG.statusEffects[index], ...config };
    else CONFIG.statusEffects.push(config);
  } else {
    CONFIG.statusEffects[config.id] = { ...(CONFIG.statusEffects[config.id] ?? {}), ...config };
  }
}

/** The surface a climbing creature is on: {dc, kind}, kept on its Climbing effect. */
export function climbingSurface(actor) {
  for (const effect of actor?.effects ?? []) {
    const data = effect.getFlag?.(SYS, CLIMB_EFFECT_FLAG);
    if (data && effect.statuses?.has(CLIMBING_STATUS)) return data;
  }
  return null;
}

async function startClimbing(actor, surface) {
  if (!actor?.isOwner) return;
  const data = { dc: surface.dc, kind: surface.kind ?? "wall" };
  const existing = actor.effects.find(e => e.statuses?.has(CLIMBING_STATUS));
  if (existing) {
    await existing.setFlag(SYS, CLIMB_EFFECT_FLAG, data);
    return;
  }
  await actor.toggleStatusEffect(CLIMBING_STATUS, { active: true });
  const effect = actor.effects.find(e => e.statuses?.has(CLIMBING_STATUS));
  await effect?.setFlag(SYS, CLIMB_EFFECT_FLAG, data);
}

async function stopClimbing(actor) {
  if (!actor?.isOwner || !actor.statuses?.has(CLIMBING_STATUS)) return;
  await actor.toggleStatusEffect(CLIMBING_STATUS, { active: false });
}

/* -------------------------------------------- */
/*  Checks                                       */
/* -------------------------------------------- */

/** The pending climb, for the Accelerated Climbing box in the skill dialog. */
let pendingClimb = null;

/**
 * Accelerated Climbing as a box in the Athletics dialog
 * (LastArcActor#rollSkill), only while a climb check is being made.
 */
export function climbCheckRules(actor, skillKey) {
  if (skillKey !== "athletics" || !pendingClimb || pendingClimb.actorId !== actor?.id || !pendingClimb.offerAccelerated) return [];
  return [{ source: i18n("LASTARC.ClimbAccelerated"), value: -5, label: i18n("LASTARC.ClimbAcceleratedLabel"), checked: false, climbAccelerated: true }];
}

/** Whether the last climb dialog had Accelerated Climbing ticked (read once). */
export function noteClimbPicked(actor, picked = []) {
  if (pendingClimb && pendingClimb.actorId === actor?.id) pendingClimb.accelerated = picked.some(r => r.climbAccelerated);
}

/**
 * Roll an Athletics check against a DC.
 * @returns {Promise<{total: number, dc: number, ok: boolean, fall: boolean, accelerated: boolean}|null>} null if cancelled
 */
async function athleticsAgainst(actor, dc, { offerAccelerated = false } = {}) {
  pendingClimb = { actorId: actor.id, offerAccelerated, accelerated: false };
  let roll = null;
  let accelerated = false;
  try {
    roll = await actor.rollSkill("athletics");
  } finally {
    accelerated = !!pendingClimb?.accelerated;
    pendingClimb = null;
  }
  const total = roll?.total;
  if (!Number.isFinite(total)) return null;
  return { total, dc, ok: total >= dc, fall: total <= dc - 5, accelerated };
}

/** A short chat card about a climb. */
function climbChat(actor, title, notes) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${escape(title)}</strong>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
  });
}

/** Squares above the region's bottom the token is at (0 when the region has no bottom). */
function heightAbove(tokenDoc, region) {
  const bottom = Number(region?.elevation?.bottom);
  if (!Number.isFinite(bottom)) return 0;
  const above = (Number(tokenDoc?.elevation) || 0) - bottom;
  return above > 0 ? Math.floor(above / gridUnit()) : 0;
}

/**
 * Falling off a surface: first the check to catch yourself (DC +20 on a
 * wall, +10 on a slope), then the fall.
 * @returns {Promise<string[]>} chat notes
 */
async function fallFrom(actor, tokenDoc, surface, region = null) {
  const notes = [];
  const catchDC = surface.dc + (surface.kind === "slope" ? 10 : 20);
  notes.push(i18n("LASTARC.ClimbCatchAsk", { name: escape(actor.name), dc: catchDC }));
  const caught = await athleticsAgainst(actor, catchDC);
  if (caught?.ok) {
    notes.push(i18n("LASTARC.ClimbCaught", { name: escape(actor.name), total: caught.total }));
    return notes;
  }
  if (caught) notes.push(i18n("LASTARC.ClimbNotCaught", { name: escape(actor.name), total: caught.total }));
  await stopClimbing(actor);
  const squares = heightAbove(tokenDoc, region);
  if (squares > 0) {
    await rollFall(actor, squares);
    notes.push(i18n("LASTARC.ClimbFell", { name: escape(actor.name), squares }));
  } else {
    notes.push(i18n("LASTARC.ClimbFellUnknown", { name: escape(actor.name) }) + (tokenDoc ? fallButton(tokenDoc) : ""));
  }
  return notes;
}

/* -------------------------------------------- */
/*  Moving onto a surface                        */
/* -------------------------------------------- */

const checkedMoves = new Set();

/** Moves the system never treats as climbing (GM repositioning, forced movement). */
function skippedMove(movement, operation) {
  if (["config", "paste", "undo"].includes(movement?.method)) return true;
  return !!(operation?.lastArcForced || operation?.lastArcRideFollow);
}

/** Region event: a token moved into, or within, a climbable surface. */
async function onTokenMove(event) {
  if (!event.user?.isSelf) return;
  const tokenDoc = event.data?.token;
  const movement = event.data?.movement;
  const actor = movingActor(tokenDoc) ?? tokenDoc?.actor;
  if (!tokenDoc || !actor?.isOwner) return;
  if (skippedMove(movement, event.data?.operation)) return;
  const pending = movement?.pending?.waypoints ?? [];
  const action = pending[0]?.action ?? tokenDoc.movementAction;
  if (NOT_CLIMBING.has(action) || CONFIG.Token?.movement?.actions?.[action]?.teleport) return;

  // One check per move.
  const moveId = movement?.id;
  if (moveId) {
    if (checkedMoves.has(moveId)) return;
    checkedMoves.add(moveId);
    if (checkedMoves.size > 200) checkedMoves.delete(checkedMoves.values().next().value);
  }

  // The highest DC on what's left of the path (and this surface).
  const here = { dc: climbDC(this), kind: this.kind, region: event.region ?? this.parent?.parent };
  const start = { x: tokenDoc.x, y: tokenDoc.y, width: tokenDoc.width, height: tokenDoc.height, elevation: tokenDoc.elevation, action };
  const onPath = climbStepsOnPath([start, ...pending], tokenDoc);
  const surface = (onPath.best && onPath.best.dc > here.dc) ? onPath.best : here;

  // A Climb speed climbs without a check (ruling).
  if (hasClimbSpeed(actor)) return;

  const key = movementTurnKey();
  // Already climbed something at least this hard this turn.
  const success = actor.getFlag(SYS, SUCCESS_FLAG);
  if (key && success?.turn === key && success.dc >= surface.dc) {
    await startClimbing(actor, surface);
    return;
  }

  await pauseMoveFor(tokenDoc, async () => {
    // "A new check is allowed the turn after a check is failed."
    if (key && actor.getFlag(SYS, FAILED_FLAG) === key) {
      ui.notifications?.warn(i18n("LASTARC.ClimbRetryNextTurn", { name: actor.name }));
      return false;
    }
    const result = await athleticsAgainst(actor, surface.dc, { offerAccelerated: !isCatBurglar(actor) });
    if (!result) return false;
    const title = i18n("LASTARC.ClimbTitle", { name: actor.name, dc: surface.dc });
    if (result.ok) {
      await startClimbing(actor, surface);
      const notes = [i18n("LASTARC.ClimbSuccess", { name: escape(actor.name), total: result.total })];
      if (key) await actor.setFlag(SYS, SUCCESS_FLAG, { turn: key, dc: surface.dc });
      if (result.accelerated && key) {
        await actor.setFlag(SYS, ACCELERATED_FLAG, key);
        // This move was measured at the normal climbing cost: give the
        // difference back for its climbing steps.
        const before = actionCostMultiplier(actor, "climb");
        const refund = Math.max(0, onPath.steps * (before - Math.max(1, before / 2)));
        if (refund > 0) await grantMovement(actor, refund, { source: i18n("LASTARC.ClimbAccelerated") });
        notes.push(i18n("LASTARC.ClimbAcceleratedNote", { name: escape(actor.name) }));
      }
      await climbChat(actor, title, notes);
      return true;
    }
    if (key) await actor.setFlag(SYS, FAILED_FLAG, key);
    if (!result.fall) {
      await climbChat(actor, title, [i18n("LASTARC.ClimbNoProgress", { name: escape(actor.name), total: result.total })]);
      return false;
    }
    const notes = [i18n("LASTARC.ClimbFall", { name: escape(actor.name), total: result.total })];
    notes.push(...await fallFrom(actor, tokenDoc, surface, surface.region));
    await climbChat(actor, title, notes);
    return false;
  });
}

/** Region event: leaving a surface ends Climbing, unless the token is still on another one. */
async function onTokenExit(event) {
  if (!event.user?.isSelf) return;
  const tokenDoc = event.data?.token;
  const actor = tokenDoc?.actor;
  if (!actor?.isOwner || !actor.statuses?.has(CLIMBING_STATUS)) return;
  const size = canvas?.grid?.size || 100;
  const centre = { x: tokenDoc.x + (tokenDoc.width * size) / 2, y: tokenDoc.y + (tokenDoc.height * size) / 2 };
  if (climbSurfaceAt(centre, tokenDoc.elevation ?? 0, tokenDoc.parent)) return;
  await stopClimbing(actor);
}

/* -------------------------------------------- */
/*  Taking damage while climbing                 */
/* -------------------------------------------- */

/**
 * "Should you take damage while climbing, you must make a new Athletics
 * check against the DC of the slope or wall": a card with the check's
 * button, for whoever owns the climber (LastArcActor#applyDamage).
 */
export async function climbDamageCard(actor) {
  const surface = climbingSurface(actor);
  if (!surface) return null;
  const tokenDoc = getActorToken(actor)?.document ?? null;
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${escape(i18n("LASTARC.ClimbHitTitle", { name: actor.name }))}</strong>`
      + `<div class="attack-note">${i18n("LASTARC.ClimbHitNote", { name: escape(actor.name), dc: surface.dc })}</div>`
      + `<button type="button" class="last-arc-reroll-button" ${RECHECK_BUTTON}="${actor.uuid}" data-token="${tokenDoc?.uuid ?? ""}">${i18n("LASTARC.ClimbHitButton", { dc: surface.dc })}</button></div>`
  });
}

async function recheckFromCard(actor, tokenDoc) {
  const surface = climbingSurface(actor);
  if (!surface) {
    ui.notifications?.info(i18n("LASTARC.ClimbNotClimbing", { name: actor.name }));
    return;
  }
  const result = await athleticsAgainst(actor, surface.dc);
  if (!result) return;
  const title = i18n("LASTARC.ClimbTitle", { name: actor.name, dc: surface.dc });
  if (result.ok) {
    await climbChat(actor, title, [i18n("LASTARC.ClimbHeld", { name: escape(actor.name), total: result.total })]);
    return;
  }
  // "Failure means you fall from your current height."
  const size = canvas?.grid?.size || 100;
  const centre = tokenDoc ? { x: tokenDoc.x + (tokenDoc.width * size) / 2, y: tokenDoc.y + (tokenDoc.height * size) / 2 } : null;
  const region = centre ? climbSurfaceAt(centre, tokenDoc.elevation ?? 0, tokenDoc.parent)?.region : null;
  const notes = [i18n("LASTARC.ClimbLostGrip", { name: escape(actor.name), total: result.total })];
  notes.push(...await fallFrom(actor, tokenDoc, surface, region));
  await climbChat(actor, title, notes);
}

/* -------------------------------------------- */
/*  Hooks                                        */
/* -------------------------------------------- */

export function registerClimbingHooks() {
  Hooks.once("init", () => {
    const Behavior = behaviorClass();
    if (Behavior && CONFIG.RegionBehavior) {
      CONFIG.RegionBehavior.dataModels[CLIMB_BEHAVIOR] = Behavior;
      CONFIG.RegionBehavior.typeLabels ??= {};
      CONFIG.RegionBehavior.typeLabels[CLIMB_BEHAVIOR] = "LASTARC.ClimbSurfaceType";
      CONFIG.RegionBehavior.typeIcons ??= {};
      CONFIG.RegionBehavior.typeIcons[CLIMB_BEHAVIOR] = "fa-solid fa-person-hiking";
    }
    registerClimbingStatus();
  });
  registerMovementCostModifier(climbCost);

  Hooks.on("renderChatMessageHTML", (message, html) => {
    for (const button of html.querySelectorAll?.(`[${RECHECK_BUTTON}]`) ?? []) {
      const actor = fromUuidSync(button.getAttribute(RECHECK_BUTTON));
      if (!actor?.isOwner) { button.remove(); continue; }
      const tokenUuid = button.dataset.token;
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        if (button.disabled) return;
        button.disabled = true;
        const tokenDoc = tokenUuid ? fromUuidSync(tokenUuid) : getActorToken(actor)?.document ?? null;
        await recheckFromCard(actor, tokenDoc);
        button.disabled = false;
      });
    }
  });
}
