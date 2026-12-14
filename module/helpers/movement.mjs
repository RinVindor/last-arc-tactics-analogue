/**
 * Movement (Chapter 10, p.160-163 and p.170-171), built on Foundry v14's
 * own token movement (CONFIG.Token.movement.actions, the preMoveToken and
 * moveToken hooks, the token ruler).
 *
 * The book's rules this tracks:
 *  - "Move: You may move a number of squares up to your base speed" as a
 *    secondary action. A primary action can be turned into a secondary,
 *    so a creature can move twice. "If you are mounted..., use the base
 *    speed of the mount."
 *  - "Moving diagonally costs 2 squares" (core's Grid Diagonals setting,
 *    driven by this system's Diagonal Movement Cost setting).
 *  - Fly, swim, climb and burrow use their own speeds. "Climbing:
 *    Characters move at 1/4 speed"; swimming without a swim speed is 1/4
 *    speed too (Athletics, p.63-64). "Crawl: You may move 1 square while
 *    prone" — walking while prone counts as crawling.
 *  - Shift (1 square), Disengage (half speed), Crawl, Charge (up to your
 *    speed) and Sprint (4x your speed) each pay for their own movement.
 *
 * How it plays at the table (user rulings 2026-11-10):
 *  - Only in a running combat, and only on the moving creature's own
 *    turn (a ridden mount moves on its rider's turn, from the rider's
 *    budget). Moves on anyone else's turn are reactions, forced movement
 *    or GM repositioning, and are never charged.
 *  - Moving past what's already paid for spends the Secondary action,
 *    then the Primary (as a second move), automatically.
 *  - By the book (world setting "Splitting Movement", default), taking
 *    a primary or secondary action, or attacking, ends the move in
 *    progress: what's left of it is lost. The Running Attack technick
 *    lets an attack happen partway through ("You may use a primary
 *    action to attack at any point during your secondary action"). Set
 *    to "free", paid movement lasts the whole turn.
 *  - A move that can't be paid for is stopped for players and only warned
 *    about for the GM. The world setting "Movement Limits" switches this
 *    to warn-only or off.
 *
 * Costs are counted in "move squares": one square of walking at your
 * land speed. Other movement types scale to it (flying at 12 with a land
 * speed of 6 costs half a move square per square), so one Move always
 * buys the same budget whatever way the creature then moves. Every grid
 * step goes through the cost modifiers registered with
 * registerMovementCostModifier, which is where terrain plugs in.
 */

import { LAST_ARC } from "./config.mjs";
import { mountRider } from "./riding.mjs";
import { isNamed } from "./item-keys.mjs";
import { hasFeature } from "./gear-rules.mjs";
import { fleeSquares } from "./class-features.mjs";

const SYS = "last-arc-tactics-analogue";
export const MOVEMENT_LIMITS_SETTING = "movementLimits";
export const MOVEMENT_SPLIT_SETTING = "movementSplit";
export const MOVEMENT_STATE_FLAG = "movementTurn";
const EPSILON = 1e-6;

const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));
const round = (n) => Math.round(n * 100) / 100;

/* -------------------------------------------- */
/*  Settings                                     */
/* -------------------------------------------- */

export function registerMovementSettings() {
  game.settings.register(SYS, MOVEMENT_LIMITS_SETTING, {
    name: "LASTARC.SettingMovementLimitsName",
    hint: "LASTARC.SettingMovementLimitsHint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      enforce: "LASTARC.SettingMovementLimitsEnforce",
      warn: "LASTARC.SettingMovementLimitsWarn",
      off: "LASTARC.SettingMovementLimitsOff"
    },
    default: "enforce"
  });
  game.settings.register(SYS, MOVEMENT_SPLIT_SETTING, {
    name: "LASTARC.SettingMovementSplitName",
    hint: "LASTARC.SettingMovementSplitHint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      book: "LASTARC.SettingMovementSplitBook",
      free: "LASTARC.SettingMovementSplitFree"
    },
    default: "book"
  });
}

/** "book": a primary or secondary action ends the move in progress; "free": paid movement lasts all turn. */
export function movementSplitMode() {
  try {
    return game.settings.get(SYS, MOVEMENT_SPLIT_SETTING) ?? "book";
  } catch (err) {
    return "book";
  }
}

export function movementLimitsMode() {
  try {
    return game.settings.get(SYS, MOVEMENT_LIMITS_SETTING) ?? "enforce";
  } catch (err) {
    return "enforce";
  }
}

/* -------------------------------------------- */
/*  Turns                                        */
/* -------------------------------------------- */

/** Identifies the current Combat Tracker turn, or null outside a running combat. */
export function movementTurnKey() {
  const combat = game.combat;
  if (!combat?.started) return null;
  return `${combat.id}.${combat.round}.${combat.turn}`;
}

/** The actor whose actions and budget a token's movement uses: a ridden mount's rider. */
export function movingActor(tokenDoc) {
  const actor = tokenDoc?.actor;
  if (!actor) return null;
  const rider = (typeof game !== "undefined" && game.ready) ? mountRider(actor) : null;
  return (rider && rider !== actor) ? rider : actor;
}

/** Whether it's this token's (or its rider's) turn in the running combat. */
export function isOwnTurn(tokenDoc, actor = movingActor(tokenDoc)) {
  const combat = game.combat;
  const combatant = combat?.started ? combat.combatant : null;
  if (!combatant || !actor) return false;
  if (combatant.tokenId && combatant.tokenId === tokenDoc?.id) return true;
  const turnActor = combatant.actor;
  if (!turnActor) return false;
  return turnActor === actor || turnActor === tokenDoc.actor
    || (!actor.isToken && turnActor.id === actor.id);
}

/* -------------------------------------------- */
/*  Speeds and costs                             */
/* -------------------------------------------- */

/** Squares per grid space on the current scene (scene grid distance, e.g. 5 ft). */
export function gridUnit() {
  return Number(canvas?.scene?.grid?.distance) || 1;
}

/** Vehicles move by their own rules (helpers/naval.mjs): no budget here. */
function trackedActor(actor) {
  return !!actor && actor.type !== "vehicle" && !!actor.system?.speed;
}

/**
 * The speed one Move buys, in squares: land speed, or the best of the
 * other speeds for a creature with no land speed (a fish, a ghost).
 */
export function referenceSpeed(actor) {
  const speed = actor?.system?.speed ?? {};
  const land = Number(speed.land) || 0;
  if (land > 0) return land;
  return Math.max(0, ...Object.keys(LAST_ARC.movementTypes).map(k => Number(speed[k]) || 0));
}

/** Movement types Foundry can't tell apart from walking. */
const WALKING = new Set(["walk", "jump"]);

/**
 * The creature's speed for one of Foundry's movement actions, in
 * squares per Move. Walking while prone is crawling.
 */
export function actionSpeed(actor, action) {
  const speed = actor?.system?.speed ?? {};
  const land = Number(speed.land) || 0;
  const prone = !!actor?.statuses?.has("prone");
  if (WALKING.has(action) && prone) action = "crawl";
  switch (action) {
    case "fly": return Number(speed.fly) || 0;
    case "burrow": return Number(speed.burrow) || 0;
    case "swim": return (Number(speed.swim) || 0) || land / 4;
    case "climb": return (Number(speed.climb) || 0) || land / 4;
    // "Crawl: You may move 1 square while prone."
    case "crawl": return (land > 0 || referenceSpeed(actor) > 0) ? 1 : 0;
    default: return land || (action === "walk" ? 0 : referenceSpeed(actor));
  }
}

/** Speed key on system.speed for a movement action (for messages). */
export function speedKeyFor(action) {
  return { fly: "fly", swim: "swim", climb: "climb", burrow: "burrow" }[action] ?? "land";
}

/**
 * Cost multiplier for a movement action: how many move squares one
 * square of it costs. 1 when it can't be worked out (speed 0 is refused
 * separately, with a reason, in checkMovement).
 */
export function actionCostMultiplier(actor, action) {
  const ref = referenceSpeed(actor);
  const own = actionSpeed(actor, action);
  if (!(ref > 0) || !(own > 0)) return 1;
  return ref / own;
}

const COST_MODIFIERS = [];

/**
 * Add a step-by-step movement cost modifier: fn(tokenDoc, action, from,
 * to, cost, {actor, segment}) returning the new cost (in grid distance
 * units, like the cost passed in) or undefined to leave it. `from` and
 * `to` are grid offsets ({i, j, k}). Runs only in a running combat, after
 * the movement type's own multiplier. Terrain, Strafe and climbing
 * surfaces plug in here.
 * @returns {Function} the same fn, to unregister with unregisterMovementCostModifier
 */
export function registerMovementCostModifier(fn) {
  if (typeof fn === "function" && !COST_MODIFIERS.includes(fn)) COST_MODIFIERS.push(fn);
  return fn;
}

export function unregisterMovementCostModifier(fn) {
  const index = COST_MODIFIERS.indexOf(fn);
  if (index >= 0) COST_MODIFIERS.splice(index, 1);
}

/** Whether the token's movement is being costed by this system right now. */
function costing(tokenDoc) {
  if (!game.combat?.started) return false;
  if (movementLimitsMode() === "off") return false;
  return trackedActor(movingActor(tokenDoc));
}

/**
 * Set a property on a movement action's config. Foundry locks the
 * resolved configs after init, so this runs during init; a config that
 * is already locked (one added late by a module) is left alone.
 */
function setActionProperty(config, property, value) {
  try {
    config[property] = value;
    return config[property] === value;
  } catch (err) {
    console.warn(`Last Arc | movement action config is read-only, leaving its ${property} as it is`, err);
    return false;
  }
}

/**
 * Wrap every movement action's cost function. This runs in init, while
 * the configs are still plain descriptors: an action with only a
 * costMultiplier gets a cost function that applies it, since Foundry
 * ignores costMultiplier once getCostFunction is set. Foundry's base
 * cost already holds terrain difficulty from Modify Movement Cost
 * regions, and the diagonal rule.
 */
function wrapCostFunctions() {
  const actions = CONFIG.Token?.movement?.actions ?? {};
  for (const [key, config] of Object.entries(actions)) {
    if (!config || config.teleport || config.lastArcWrapped) continue;
    const original = config.getCostFunction;
    const costMultiplier = Number(config.costMultiplier ?? 1);
    const fallback = (Number.isFinite(costMultiplier) && costMultiplier !== 1) ? () => (cost) => cost * costMultiplier : null;
    const wrapped = function (token, options) {
      const base = typeof original === "function" ? original.call(this, token, options) : (fallback?.() ?? null);
      if (!costing(token)) return base ?? ((cost) => cost);
      const actor = movingActor(token);
      // Climb, crawl and jump carry core's own x2; the book's speeds
      // replace it (jumping is Athletics, so it's costed as walking), so
      // start from the plain terrain cost.
      const ownSpeedRule = ["climb", "crawl", "swim", "jump"].includes(key);
      const multiplier = actionCostMultiplier(actor, key);
      return (baseCost, from, to, distance, segment) => {
        let cost = (ownSpeedRule || !base) ? baseCost : base(baseCost, from, to, distance, segment);
        cost *= multiplier;
        for (const modifier of COST_MODIFIERS) {
          try {
            const next = modifier(token, key, from, to, cost, { actor, segment, distance });
            if (Number.isFinite(next) || next === Infinity) cost = next;
          } catch (err) {
            console.error("Last Arc | movement cost modifier failed", err);
          }
        }
        return cost;
      };
    };
    if (setActionProperty(config, "getCostFunction", wrapped)) setActionProperty(config, "lastArcWrapped", true);
  }
}

/** Only offer fly and burrow to creatures that have that speed. */
function limitSelectableActions() {
  const actions = CONFIG.Token?.movement?.actions ?? {};
  for (const key of ["fly", "burrow"]) {
    const config = actions[key];
    if (!config) continue;
    const original = config.canSelect;
    setActionProperty(config, "canSelect", (token) => {
      const ok = typeof original === "function" ? original(token) : (original ?? true);
      if (!ok) return false;
      const actor = token?.actor ?? (token?.parent?.documentName === "Actor" ? token.parent : null);
      if (!trackedActor(actor)) return true;
      return (Number(actor.system.speed?.[key]) || 0) > 0;
    });
  }
}

/* -------------------------------------------- */
/*  The turn's budget                            */
/* -------------------------------------------- */

/**
 * This turn's movement state: {key, paid, used, mode, spent}.
 *  - paid / used: normal move squares bought this turn and used so far.
 *  - mode: a special movement bought by an action (Shift, Disengage,
 *    Charge, Sprint...): {kind, budget, used, unit: "cost"|"spaces", ...}.
 *    It's used up first, and ends when it runs out.
 *  - spent: actions the system spent automatically for movement.
 */
export function movementState(actor) {
  const key = movementTurnKey();
  const stored = actor?.getFlag(SYS, MOVEMENT_STATE_FLAG);
  if (key && stored?.key === key) return foundry.utils.deepClone(stored);
  return { key, paid: 0, used: 0, mode: null, spent: [] };
}

async function saveState(actor, state) {
  if (!actor?.isOwner || !state?.key) return;
  await actor.setFlag(SYS, MOVEMENT_STATE_FLAG, state);
}

/** How many more Moves the actor's action economy can still pay for (Secondary, then Primary). */
export function movesLeft(actor) {
  const econ = actor?.system?.actionEconomy;
  if (!econ) return 0;
  return (econ.secondaryUsed ? 0 : 1) + (econ.primaryUsed ? 0 : 1);
}

function modeLeft(mode) {
  if (!mode) return 0;
  return Math.max(0, (mode.budget ?? 0) - (mode.used ?? 0));
}

/**
 * The movement this actor still has this turn, in move squares:
 * {mode, paid, buyable, total}. `mode` is what's left of an action's
 * special movement, `paid` normal movement already paid for, `buyable`
 * what the remaining actions would buy.
 */
export function movementLeft(actor, state = movementState(actor)) {
  const mode = state.mode?.unit === "spaces" ? 0 : modeLeft(state.mode);
  const paid = Math.max(0, (state.paid ?? 0) - (state.used ?? 0));
  const buyable = movesLeft(actor) * referenceSpeed(actor);
  return { mode, modeSpaces: state.mode?.unit === "spaces" ? modeLeft(state.mode) : 0, paid, buyable, total: mode + paid + buyable };
}

/**
 * Add paid movement this turn (a Move action, or a talent's free move
 * such as Waltz or Blitz).
 * @param {Actor} actor
 * @param {number} squares  move squares
 */
export async function grantMovement(actor, squares, { source = "" } = {}) {
  if (!actor?.isOwner || !(squares > 0)) return;
  const state = movementState(actor);
  if (!state.key) return;
  state.paid = (state.paid ?? 0) + squares;
  if (source) state.sources = [...(state.sources ?? []), { source, squares }];
  await saveState(actor, state);
}

/**
 * Start a special movement bought by an action. Replaces any unfinished
 * one. Options: unit ("cost" or "spaces"), straight, minSquares,
 * noRough, noProvoke, noThreatenedEntry.
 */
export async function startMovementMode(actor, kind, budget, options = {}) {
  if (!actor?.isOwner) return;
  const state = movementState(actor);
  if (!state.key) return;
  const token = actor.getActiveTokens?.(true, true)?.[0] ?? null;
  state.mode = {
    kind, budget, used: 0, unit: options.unit ?? "cost",
    origin: token ? { x: token.x, y: token.y } : null,
    ...options
  };
  await saveState(actor, state);
}

/** The special movement the actor is in the middle of, if any. */
export function activeMovementMode(actor) {
  const mode = movementState(actor).mode;
  return (mode && modeLeft(mode) > EPSILON) ? mode : null;
}

/**
 * What an action from the Actions list buys (the action itself has
 * already been spent by useCombatAction).
 */
export async function movementForAction(actor, action) {
  if (!trackedActor(actor) || !movementTurnKey()) return;
  const ref = referenceSpeed(actor);
  const land = Number(actor.system.speed?.land) || ref;
  if (isNamed(action, "Move")) return grantMovement(actor, ref, { source: action.name });
  if (isNamed(action, "Crawl")) return startMovementMode(actor, "crawl", 1, { unit: "spaces" });
  if (isNamed(action, "Shift")) return startMovementMode(actor, "shift", 1, { unit: "spaces", noProvoke: true });
  if (isNamed(action, "Disengage")) {
    // "Move up to half your speed" (half of the speed a Move buys), plus Flee (Purloiner).
    return startMovementMode(actor, "disengage", Math.floor((land > 0 ? land : ref) / 2) + fleeSquares(actor), { noProvoke: true, noThreatenedEntry: true });
  }
  if (isNamed(action, "Charge")) return startMovementMode(actor, "charge", ref, { straight: true, minSquares: 2, noRough: true, noEnemies: true });
  if (isNamed(action, "Sprint")) return startMovementMode(actor, "sprint", ref * 4, { straight: true, noRough: true });
}

/* -------------------------------------------- */
/*  Other actions end the move                   */
/* -------------------------------------------- */

const ACTION_SPENT_HANDLERS = [];

/**
 * Run fn(actor, category, options) after every action the actor spends
 * (LastArcActor#spendAction awaits these). Options: movement (spent by
 * the movement budget itself), attack.
 */
export function registerActionSpentHandler(fn) {
  if (typeof fn === "function" && !ACTION_SPENT_HANDLERS.includes(fn)) ACTION_SPENT_HANDLERS.push(fn);
  return fn;
}

/** Called by LastArcActor#spendAction once an action has been spent. */
export async function actionSpent(actor, category, options = {}) {
  for (const fn of ACTION_SPENT_HANDLERS) {
    try { await fn(actor, category, options); } catch (err) { console.error("Last Arc | action-spent handler failed", err); }
  }
  Hooks.callAll("lastArcActionSpent", actor, category, options);
}

/**
 * By the book, a primary or secondary action (or an attack) ends the
 * move in progress: unused paid movement and an unfinished Charge,
 * Sprint or Disengage are lost. Running Attack keeps it through an
 * attack.
 */
export async function endMoveForAction(actor, category = "primary", { movement = false, attack = false } = {}) {
  if (movement || !["primary", "secondary", "allOut"].includes(category)) return;
  if (movementSplitMode() !== "book" || movementLimitsMode() === "off") return;
  if (!actor?.isOwner || !trackedActor(actor) || mountRider(actor)) return;
  const state = movementState(actor);
  if (!state.key) return;
  if (attack && hasFeature(actor, "Running Attack")) return;
  const paidLeft = (state.paid ?? 0) - (state.used ?? 0);
  const modeLive = !!state.mode && !state.mode.finished && modeLeft(state.mode) > EPSILON;
  if (paidLeft <= EPSILON && !modeLive) return;
  state.paid = Math.min(state.paid ?? 0, state.used ?? 0);
  if (modeLive) state.mode.finished = true;
  await saveState(actor, state);
  ui.notifications?.info(i18n("LASTARC.MoveEndedByAction", { name: actor.name, squares: round(Math.max(0, paidLeft)) }));
}

/* -------------------------------------------- */
/*  Checking and charging moves                  */
/* -------------------------------------------- */

/** Move squares in a measured section (Foundry costs are in grid distance). */
function sectionSquares(section) {
  return (Number(section?.cost) || 0) / gridUnit();
}

function waypointsOf(movement) {
  return [...(movement?.passed?.waypoints ?? []), ...(movement?.pending?.waypoints ?? [])];
}

/** Whether this move is one the system should budget at all. */
function budgeted(tokenDoc, movement, operation) {
  if (movementLimitsMode() === "off") return false;
  if (!game.combat?.started) return false;
  if (operation?.lastArcForced || operation?.lastArcFreeMove || operation?.lastArcRideFollow) return false;
  if (["config", "paste", "undo"].includes(movement?.method)) return false;
  const actor = movingActor(tokenDoc);
  if (!trackedActor(actor)) return false;
  if (!isOwnTurn(tokenDoc, actor)) return false;
  // Teleport and displacement aren't walking (Teleport has its own rules).
  const waypoints = waypointsOf(movement);
  if (waypoints.length && waypoints.every(w => CONFIG.Token.movement.actions[w.action]?.teleport)) return false;
  return true;
}

const MOVEMENT_CHECKS = [];

/**
 * Add a check run before a budgeted move: fn(tokenDoc, movement,
 * {actor, state, squares, spaces}) returning a refusal reason (string),
 * or nothing to allow it. Used for straight lines, occupied squares and
 * the other per-path rules.
 */
export function registerMovementCheck(fn) {
  if (typeof fn === "function" && !MOVEMENT_CHECKS.includes(fn)) MOVEMENT_CHECKS.push(fn);
  return fn;
}

/**
 * Whether a move fits this turn's movement.
 * @returns {{ok: boolean, reason?: string}|null}  null when it isn't budgeted
 */
export function checkMovement(tokenDoc, movement, operation) {
  if (!budgeted(tokenDoc, movement, operation)) return null;
  // A paused move continuing was already checked when it started.
  if (movement?.chain?.length) return null;
  const actor = movingActor(tokenDoc);
  const name = actor.name;
  for (const w of waypointsOf(movement)) {
    if (CONFIG.Token.movement.actions[w.action]?.teleport) continue;
    if (!(actionSpeed(actor, w.action) > 0)) {
      if (!(referenceSpeed(actor) > 0)) return { ok: false, reason: i18n("LASTARC.MoveSpeedZero", { name }) };
      const label = game.i18n.localize(LAST_ARC.movementTypes[speedKeyFor(w.action)] ?? w.action);
      return { ok: false, reason: i18n("LASTARC.MoveNoSpeedOfType", { name, type: label }) };
    }
  }
  const state = movementState(actor);
  const squares = sectionSquares(movement.passed) + sectionSquares(movement.pending);
  const spaces = (Number(movement.passed?.spaces) || 0) + (Number(movement.pending?.spaces) || 0);
  for (const check of MOVEMENT_CHECKS) {
    let reason = null;
    try { reason = check(tokenDoc, movement, { actor, state, squares, spaces, operation }); } catch (err) { console.error("Last Arc | movement check failed", err); }
    if (reason) return { ok: false, reason };
  }
  const left = movementLeft(actor, state);
  // A shift or crawl covers its squares outright; anything beyond needs normal movement.
  let needed = squares;
  if (left.modeSpaces > 0 && spaces > 0) {
    const covered = Math.min(spaces, left.modeSpaces);
    needed = squares * (1 - covered / spaces);
  }
  if (needed <= left.total + EPSILON) return { ok: true, squares, needed };
  return {
    ok: false,
    reason: i18n("LASTARC.MoveTooFar", { name, squares: round(needed), left: round(left.total) })
  };
}

/**
 * Charge a finished move against this turn: the action's special
 * movement first, then paid movement, spending the Secondary and then
 * the Primary action when more is needed.
 */
async function chargeMovement(tokenDoc, movement) {
  const actor = movingActor(tokenDoc);
  if (!actor?.isOwner) return;
  const state = movementState(actor);
  if (!state.key) return;
  let squares = sectionSquares(movement.passed);
  const spaces = Number(movement.passed?.spaces) || 0;
  if (!(squares > 0) && !(spaces > 0)) return;

  const mode = state.mode;
  if (mode && modeLeft(mode) > EPSILON) {
    if (mode.unit === "spaces") {
      const take = Math.min(spaces, modeLeft(mode));
      mode.used = (mode.used ?? 0) + take;
      squares = spaces > 0 ? squares * (1 - take / spaces) : 0;
    } else {
      const take = Math.min(squares, modeLeft(mode));
      mode.used = (mode.used ?? 0) + take;
      squares -= take;
    }
    mode.moved = (mode.moved ?? 0) + spaces;
    if (modeLeft(mode) <= EPSILON) mode.finished = true;
  }

  state.used = (state.used ?? 0) + Math.max(0, squares);
  const ref = referenceSpeed(actor);
  const spentNow = [];
  while (state.used > (state.paid ?? 0) + EPSILON && ref > 0) {
    const econ = actor.system.actionEconomy;
    const category = !econ?.secondaryUsed ? "secondary" : (!econ?.primaryUsed ? "primary" : null);
    if (!category) break;
    // Spent as a secondary action either way (a primary turned into one).
    const ok = await actor.spendAction("secondary", { movement: true });
    if (!ok) break;
    state.paid = (state.paid ?? 0) + ref;
    spentNow.push(category);
  }
  state.spent = [...(state.spent ?? []), ...spentNow];
  await saveState(actor, state);
  if (spentNow.length) {
    const labels = spentNow.map(c => game.i18n.localize(LAST_ARC.actionCategories?.[c] ?? c)).join(", ");
    ui.notifications?.info(i18n("LASTARC.MoveSpentAction", { name: actor.name, actions: labels }));
  }
  Hooks.callAll("lastArcMovementCharged", tokenDoc, movement, { actor, state });
}

/** Ctrl+Z on a move gives its movement back. */
async function refundMovement(tokenDoc, movement) {
  const actor = movingActor(tokenDoc);
  if (!actor?.isOwner) return;
  const state = movementState(actor);
  if (!state.key) return;
  const squares = sectionSquares(movement.passed);
  if (!(squares > 0)) return;
  state.used = Math.max(0, (state.used ?? 0) - squares);
  await saveState(actor, state);
}

/* -------------------------------------------- */
/*  Pausing a move                               */
/* -------------------------------------------- */

/**
 * Pause a token's movement in progress (wraps TokenDocument#pauseMovement).
 * Only works on the client moving the token (in a moveToken hook or a
 * region event of that user).
 * @returns {Function|null} a function that resumes it, or null if nothing was paused
 */
export function pauseMove(tokenDoc) {
  try {
    const resume = tokenDoc?.pauseMovement?.();
    return typeof resume === "function" ? resume : null;
  } catch (err) {
    console.error("Last Arc | pausing movement failed", err);
    return null;
  }
}

/**
 * Pause a token's movement while `task` runs (a climb check, a trap),
 * then resume it, or stop it for good when the task returns false.
 * @param {TokenDocument} tokenDoc
 * @param {() => Promise<boolean|void>} task
 * @returns {Promise<boolean>} whether the movement goes on
 */
export async function pauseMoveFor(tokenDoc, task) {
  const resume = pauseMove(tokenDoc);
  let goOn = true;
  try {
    goOn = (await task()) !== false;
  } catch (err) {
    console.error("Last Arc | paused movement task failed", err);
  }
  if (goOn) resume?.();
  else tokenDoc?.stopMovement?.();
  return goOn;
}

/* -------------------------------------------- */
/*  Ruler                                        */
/* -------------------------------------------- */

const RULER_COLORS = { extra: 0xe0b020, over: 0xcc3333 };

function rulerClass() {
  const Base = foundry.canvas?.placeables?.tokens?.TokenRuler;
  if (!Base) return null;
  return class LastArcTokenRuler extends Base {
    /** {paidLeft, total, actor} for the user's own planned move on their turn, else null. */
    #budget() {
      const doc = this.token?.document;
      if (!doc || !costing(doc)) return null;
      const actor = movingActor(doc);
      if (!isOwnTurn(doc, actor)) return null;
      const left = movementLeft(actor);
      return { free: left.mode + left.paid, total: left.total, actor };
    }

    /** Move squares from the token's current position to this planned waypoint. */
    #plannedSquares(waypoint) {
      let first = waypoint;
      while (first.previous && first.previous.stage === "planned") first = first.previous;
      const base = (first.previous ? first.previous.measurement?.cost : first.measurement?.cost) ?? 0;
      return ((waypoint.measurement?.cost ?? 0) - base) / gridUnit();
    }

    #style(waypoint, style) {
      if (waypoint.stage !== "planned" || (waypoint.userId && waypoint.userId !== game.user.id)) return style;
      if (waypoint.actionConfig?.teleport) return style;
      const budget = this.#budget();
      if (!budget) return style;
      const squares = this.#plannedSquares(waypoint);
      if (squares <= budget.free + EPSILON) return style;
      style.color = squares <= budget.total + EPSILON ? RULER_COLORS.extra : RULER_COLORS.over;
      return style;
    }

    _getSegmentStyle(waypoint) {
      return this.#style(waypoint, super._getSegmentStyle(waypoint));
    }

    _getGridHighlightStyle(waypoint, offset) {
      return this.#style(waypoint, super._getGridHighlightStyle(waypoint, offset));
    }

    _getWaypointLabelContext(waypoint, state) {
      const context = super._getWaypointLabelContext(waypoint, state);
      // Every planned waypoint gets the note, so each leg of a long drag
      // shows what it leaves (play-test 2026-11-11: only labelling the
      // last waypoint showed nothing while dragging).
      if (!context || waypoint.stage !== "planned") return context;
      if (waypoint.userId && waypoint.userId !== game.user.id) return context;
      const budget = this.#budget();
      const field = context.distance ?? context.cost;
      if (!budget || !field) return context;
      const left = round(budget.total - this.#plannedSquares(waypoint));
      const note = left >= 0 ? i18n("LASTARC.MoveRulerLeft", { left }) : i18n("LASTARC.MoveRulerOver", { over: round(-left) });
      field.total = `${field.total} · ${note}`;
      return context;
    }
  };
}

/* -------------------------------------------- */
/*  Hooks                                        */
/* -------------------------------------------- */

export function registerMovementHooks() {
  registerActionSpentHandler(endMoveForAction);
  Hooks.once("init", () => {
    registerMovementSettings();
    const Ruler = rulerClass();
    if (Ruler) CONFIG.Token.rulerClass = Ruler;
    // Foundry locks the movement action configs once init is over, so
    // they're wrapped here, not in setup.
    wrapCostFunctions();
    limitSelectableActions();
  });

  // Refuse (or warn about) a move the turn can't pay for. Runs only on
  // the client that's moving the token.
  Hooks.on("preMoveToken", (tokenDoc, movement, operation) => {
    const result = checkMovement(tokenDoc, movement, operation);
    if (!result || result.ok) return;
    ui.notifications?.warn(result.reason);
    if (movementLimitsMode() === "warn" || game.user.isGM) return;
    return false;
  });

  // Charge the move once it's made, on the client that made it.
  Hooks.on("moveToken", (tokenDoc, movement, operation, user) => {
    if (user?.id !== game.user.id) return;
    if (movement?.method === "undo") {
      if (game.combat?.started && isOwnTurn(tokenDoc)) refundMovement(tokenDoc, movement);
      return;
    }
    if (!budgeted(tokenDoc, movement, operation)) return;
    chargeMovement(tokenDoc, movement);
  });
}

/* -------------------------------------------- */
/*  Chat                                         */
/* -------------------------------------------- */

/** A short chat line about a movement rule. */
export function movementChat(actor, title, notes) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${escape(actor.name)}</strong> — ${escape(title)}${
      notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
  });
}
