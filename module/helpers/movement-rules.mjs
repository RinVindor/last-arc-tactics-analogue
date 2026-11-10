/**
 * The per-path movement rules (Chapter 10, p.160-171; Acrobatics p.61),
 * checked before a move on the creature's own turn in combat (see
 * helpers/movement.mjs for the budget and when moves are checked):
 *
 *  - Moving Through Occupied Squares (p.171): you can pass through a
 *    creature that doesn't consider you an enemy, one that's no obstacle
 *    (dead, unconscious, helpless), or one 2+ sizes bigger or smaller;
 *    you can't end in another creature's space unless it's dead or
 *    unconscious.
 *  - Charge: "in a straight line", at least 2 squares, not through
 *    rough terrain or enemies (Improved Charge: no straight line;
 *    Light-footed with Surefooted: rough terrain allowed).
 *  - Sprint: "in a straight line", not through rough terrain.
 *  - Disengage: "You cannot move into a threatened square this way."
 *  - Shift: "You cannot shift while prone."
 *  - Juke (Acrobatics, trained only): a DC 15 check to move through a
 *    threatened area without provoking, +5 for each additional enemy
 *    juked the same turn, +10 at full speed instead of half. Offered on
 *    the counterattack card a move raises, to the mover's owner; success
 *    takes the counterattack buttons off the card.
 *
 * A straight line is one run of squares in one of the 8 grid directions
 * (user ruling, 2026-11-10).
 */

import { registerMovementCheck, movementState, movementTurnKey, referenceSpeed, MOVEMENT_STATE_FLAG, movingActor, movementLimitsMode } from "./movement.mjs";
import { movementPositions, ghostAt, tokensAt, canPassThrough, canEndIn, isStraightLine, stepDirection, isRoughAt } from "./movement-paths.mjs";
import { findThreateningTokens } from "./threat.mjs";
import { rideTokens } from "./riding.mjs";
import { areEnemies } from "./sides.mjs";
import { hasFeature } from "./gear-rules.mjs";
import { isNamed } from "./item-keys.mjs";
import { rollD20Contested, postD20Roll } from "../dice/core.mjs";
import { chargesThroughRoughTerrain } from "./terrain.mjs";

const SYS = "last-arc-tactics-analogue";
const CARD_FLAG = "counterattackPrompt";
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));

/** Token ids that move together with this one (a rider and its mount). */
function companions(tokenDoc) {
  const tokens = rideTokens(tokenDoc.actor);
  if (!tokens) return [];
  return [tokens.rider?.id, tokens.mount?.id].filter(id => id && id !== tokenDoc.id);
}

/** The special movement still running for this move, if any. */
function liveMode(state) {
  const mode = state?.mode;
  if (!mode || mode.finished) return null;
  return ((mode.budget ?? 0) - (mode.used ?? 0)) > 1e-6 ? mode : null;
}

/* -------------------------------------------- */
/*  Checks                                       */
/* -------------------------------------------- */

/** Moving Through Occupied Squares (p.171). */
function occupiedSquaresCheck(tokenDoc, movement) {
  const positions = movementPositions(tokenDoc, movement, { pending: true });
  if (positions.length < 2) return null;
  const ignore = companions(tokenDoc);
  const last = positions.length - 1;
  for (let i = 1; i < last; i++) {
    if (positions[i].teleport) continue;
    const blocker = tokensAt(tokenDoc, positions[i], { ignore }).find(t => !canPassThrough(tokenDoc, t));
    if (blocker) return i18n("LASTARC.MovePassBlocked", { name: tokenDoc.name, other: blocker.name });
  }
  const occupant = tokensAt(tokenDoc, positions[last], { ignore }).find(t => !canEndIn(t));
  if (occupant) return i18n("LASTARC.MoveEndOccupied", { name: tokenDoc.name, other: occupant.name });
  return null;
}

/** Charge, Sprint and Disengage restrictions while that movement is running. */
function modeCheck(tokenDoc, movement, { actor, state }) {
  const mode = liveMode(state);
  if (!mode) return null;
  const positions = movementPositions(tokenDoc, movement, { pending: true });
  if (positions.length < 2) return null;
  const name = tokenDoc.name;
  const label = i18n(`LASTARC.MoveMode_${mode.kind}`);
  const straight = mode.straight && !(mode.kind === "charge" && hasFeature(actor, "Improved Charge"));
  if (straight && !isStraightLine(positions, mode.dir ?? null)) return i18n("LASTARC.MoveNotStraight", { name, mode: label });
  // Light-footed and Surefooted together may charge and sprint through it (helpers/terrain.mjs).
  if (mode.noRough && !chargesThroughRoughTerrain(actor) && positions.slice(1).some(p => isRoughAt({ ...p, elevation: tokenDoc.elevation }, p.action ?? tokenDoc.movementAction ?? "walk"))) {
    return i18n("LASTARC.MoveNoRough", { name, mode: label });
  }
  // Charge: "You cannot move through... enemies" (any living enemy, not
  // just the ones that block a normal move).
  if (mode.noEnemies) {
    const ignore = companions(tokenDoc);
    const mover = tokenDoc.object ?? { document: tokenDoc, actor: tokenDoc.actor };
    for (const p of positions.slice(1)) {
      const enemy = tokensAt(tokenDoc, p, { ignore }).find(t => !t.actor?.statuses?.has("dead") && areEnemies(mover, t));
      if (enemy) return i18n("LASTARC.MoveNoEnemies", { name, mode: label, other: enemy.name });
    }
  }
  if (mode.noThreatenedEntry) {
    for (const p of positions.slice(1)) {
      if (findThreateningTokens(ghostAt(tokenDoc, p)).length) return i18n("LASTARC.MoveDisengageThreatened", { name });
    }
  }
  return null;
}

/** Remember a straight-line movement's direction after its first step. */
async function rememberDirection(tokenDoc, movement, { actor, state }) {
  const mode = state?.mode;
  if (!mode?.straight || mode.dir || !actor?.isOwner) return;
  const positions = movementPositions(tokenDoc, movement);
  if (positions.length < 2) return;
  const fresh = movementState(actor);
  if (!fresh.mode || fresh.mode.kind !== mode.kind) return;
  fresh.mode.dir = stepDirection(positions[0], positions[1]);
  await actor.setFlag(SYS, MOVEMENT_STATE_FLAG, fresh);
}

/* -------------------------------------------- */
/*  Actions                                      */
/* -------------------------------------------- */

/**
 * Why a movement action can't be used right now (checked before it's
 * spent), or null.
 */
export function movementActionRefusal(actor, action) {
  if (isNamed(action, "Shift") && actor?.statuses?.has("prone")) return i18n("LASTARC.ShiftProne", { name: actor.name });
  return null;
}

/**
 * Charge: a note for the attack card when the charge's movement doesn't
 * look right (fewer than 2 squares, or no Charge action this turn).
 * Only a note: the GM has the final say.
 */
export function chargeMovementNote(actor) {
  if (!movementTurnKey() || movementLimitsMode() === "off") return null;
  const mode = movementState(actor).mode;
  if (!mode || mode.kind !== "charge") return i18n("LASTARC.ChargeNoAction", { name: actor.name });
  if ((mode.moved ?? 0) < (mode.minSquares ?? 2)) return i18n("LASTARC.ChargeTooShort", { name: actor.name, squares: mode.moved ?? 0 });
  return null;
}

/* -------------------------------------------- */
/*  Juke                                         */
/* -------------------------------------------- */

/** Whether a creature can juke (Acrobatics is trained only). */
export function canJuke(actor) {
  return !!actor?.system?.skills?.acrobatics?.trained;
}

/** Token ids of enemies the actor has tried to juke this turn (each raises the DC). */
export function jukedThisTurn(actor) {
  const state = movementState(actor);
  return state.juked ?? [];
}

/** Token ids of enemies the actor successfully juked past this turn (Acrobatic Strike). */
export function jukedPastThisTurn(actor) {
  return movementState(actor).jukedPast ?? [];
}

/**
 * The Juke DC for getting past these enemies: 15, +5 for each enemy
 * past the first juked this turn, +10 at full speed.
 */
export function jukeDC(actor, enemyCount, fullSpeed) {
  const before = jukedThisTurn(actor).length;
  return 15 + 5 * Math.max(0, before + enemyCount - 1) + (fullSpeed ? 10 : 0);
}

/** Roll a juke for a counterattack card; on success the card's counterattack buttons go. */
async function rollJuke(message) {
  const data = message.getFlag(SYS, CARD_FLAG);
  const provokerDoc = fromUuidSync(data?.provokerUuid);
  const actor = provokerDoc ? movingActor(provokerDoc) : null;
  if (!actor?.isOwner || !data?.move || data.move.juke) return;
  const enemies = data.threatenerUuids ?? [];
  if (!enemies.length) return;
  const dc = jukeDC(actor, enemies.length, data.move.fullSpeed);
  const total = Number(actor.system.skills?.acrobatics?.total) || 0;
  const roll = await rollD20Contested("1d20 + @total", { total }, actor, { zodiac: true });
  await postD20Roll(roll, { actor, flavor: `<div class="last-arc-attack"><strong>${i18n("LASTARC.JukeTitle")}</strong> — ${i18n("LASTARC.CheckVsDC", { dc })}</div>` });
  const passed = roll.total >= dc;
  const state = movementState(actor);
  if (state.key) {
    const ids = enemies.map(uuid => fromUuidSync(uuid)?.id).filter(Boolean);
    state.juked = [...new Set([...(state.juked ?? []), ...ids])];
    if (passed) state.jukedPast = [...new Set([...(state.jukedPast ?? []), ...ids])];
    await actor.setFlag(SYS, MOVEMENT_STATE_FLAG, state);
  }
  const note = passed ? i18n("LASTARC.JukePassed", { name: escape(actor.name), dc }) : i18n("LASTARC.JukeFailed", { name: escape(actor.name), dc });
  const content = message.content.replace(/<\/div>\s*$/, `<div class="attack-note">${note}</div></div>`);
  await message.update({
    content,
    [`flags.${SYS}.${CARD_FLAG}.move.juke`]: passed ? "passed" : "failed",
    ...(passed ? { [`flags.${SYS}.${CARD_FLAG}.threatenerUuids`]: [] } : {})
  });
}

/* -------------------------------------------- */
/*  Hooks                                        */
/* -------------------------------------------- */

export function registerMovementRuleHooks() {
  registerMovementCheck(occupiedSquaresCheck);
  registerMovementCheck(modeCheck);
  Hooks.on("lastArcMovementCharged", (tokenDoc, movement, context) => { rememberDirection(tokenDoc, movement, context); });

  // A Juke button for the mover on the counterattack card their move raised.
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const data = message.getFlag(SYS, CARD_FLAG);
    if (!data?.move || data.move.juke || !(data.threatenerUuids ?? []).length) return;
    if (data.key !== movementTurnKey()) return;
    const provokerDoc = fromUuidSync(data.provokerUuid);
    const actor = provokerDoc ? movingActor(provokerDoc) : null;
    if (!actor?.isOwner || !canJuke(actor)) return;
    const content = html.querySelector?.(".message-content") ?? html;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "last-arc-reroll-button last-arc-juke-button";
    const dc = jukeDC(actor, data.threatenerUuids.length, data.move.fullSpeed);
    button.textContent = i18n("LASTARC.JukeButton", { name: provokerDoc.name, dc });
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      await rollJuke(message);
    });
    content?.appendChild?.(button);
  });
}

/** Whether a move covered more than half the creature's speed (a juke at full speed). */
export function movedAtFullSpeed(actor, squares) {
  return squares > Math.floor(referenceSpeed(actor) / 2);
}
