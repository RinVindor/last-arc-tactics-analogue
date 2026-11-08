/**
 * Status action limits (Chapter 10 / Chapter 13): what a creature's
 * statuses stop it from doing, checked at the one place every action is
 * paid for (LastArcActor#spendAction) plus the reactions that don't go
 * through it (Parry, Shield Bash).
 *
 *  - Asleep, Petrified: "no actions". Paralysis: on a turn its 25% roll
 *    comes up (checkParalysisStartOfTurn sets the flag), "unable to act
 *    until the next turn". Fear: "can take no actions on its next turn"
 *    (helpers/spell-conditions.mjs sets SKIP_TURN_FLAG; the creature's
 *    next turn start turns it into ACTIONLESS_FLAG for that turn).
 *  - Flat-footed (and asleep/petrified, which count as flat-footed):
 *    "may not use reactions". Rapid Counter's counterattacks while
 *    flat-footed are handled in helpers/counterattacks.mjs.
 *  - Grabbed: "cannot fight, cast, or perform defensively". Casting and
 *    performing defensively are already refused in the roll options
 *    dialog; the Fight Defensively action is refused here.
 *  - Toad: "can't use class features, talents, spells, technicks, or
 *    other abilities" — spells, performances and technicks are refused.
 */

import { hasFeature } from "./gear-rules.mjs";
import { isFlatFooted } from "./encumbrance.mjs";

const SYSTEM_ID = "last-arc-tactics-analogue";

/** Set by Fear on its target: no actions on its next turn. */
export const SKIP_TURN_FLAG = "skipNextTurn";
/** The turn key (combat.round.turn) a Fear-struck creature can't act in. */
export const ACTIONLESS_FLAG = "actionlessTurn";
/** A surprised creature's round-1 turn: {key, allowed: "single"|"none"} (helpers/turn-order.mjs). */
export const SURPRISE_TURN_FLAG = "surpriseTurn";
/** Set by checkParalysisStartOfTurn when paralysis takes the turn. */
const PARALYSIS_FLAG = "paralysisFlatFooted";

const i18n = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

function statusName(id) {
  const effects = CONFIG.statusEffects;
  const cfg = Array.isArray(effects) ? effects.find(e => e.id === id) : effects?.[id];
  return cfg?.name ? game.i18n.localize(cfg.name) : id;
}

function turnKey() {
  const combat = game.combat;
  return combat?.started ? `${combat.id}.${combat.round}.${combat.turn}` : null;
}

/**
 * Why this actor can't take an action of this category right now, or
 * null if it can.
 * @param {Actor} actor
 * @param {string} category  A LAST_ARC.actionCategories key.
 * @param {object} [options]
 * @param {boolean} [options.counterattack]  Rapid Counter: "you may make
 *   counterattacks while flat-footed".
 * @returns {string|null}  A localized reason.
 */
export function actionLimitReason(actor, category, { counterattack = false } = {}) {
  if (!actor) return null;
  const statuses = actor.statuses ?? new Set();

  for (const id of ["asleep", "petrified"]) {
    if (statuses.has(id)) return i18n("LASTARC.ActionLimitNoActions", { name: actor.name, status: statusName(id) });
  }
  if (statuses.has("paralysed") && actor.getFlag(SYSTEM_ID, PARALYSIS_FLAG)) {
    return i18n("LASTARC.ActionLimitNoActions", { name: actor.name, status: statusName("paralysed") });
  }
  const actionless = actor.getFlag(SYSTEM_ID, ACTIONLESS_FLAG);
  if (actionless && actionless === turnKey()) {
    return i18n("LASTARC.ActionLimitFear", { name: actor.name });
  }
  // Surprise round (p.167): "only a single primary, secondary, or minor
  // action" for a surprised creature acting before all its attackers,
  // otherwise "no actions on their turn".
  const surprise = actor.getFlag(SYSTEM_ID, SURPRISE_TURN_FLAG);
  if (surprise?.key && surprise.key === turnKey() && category !== "reaction") {
    if (surprise.allowed === "none") return i18n("LASTARC.ActionLimitSurprisedNone", { name: actor.name });
    const econ = actor.system?.actionEconomy ?? {};
    if (category === "allOut" || econ.primaryUsed || econ.secondaryUsed || econ.minorUsed) {
      return i18n("LASTARC.ActionLimitSurprised", { name: actor.name });
    }
  }
  if (category === "reaction" && isFlatFooted(actor) && !(counterattack && hasFeature(actor, "Rapid Counter"))) {
    return i18n("LASTARC.ActionLimitNoReactions", { name: actor.name, status: statusName("flatFooted") });
  }
  return null;
}

/**
 * Check, and warn when refused.
 * @returns {boolean} Whether the action may go ahead.
 */
export function checkActionLimit(actor, category, options = {}) {
  const reason = actionLimitReason(actor, category, options);
  if (reason) ui.notifications?.warn(reason);
  return !reason;
}

/**
 * Toad: no spells, performances or technicks.
 * @param {Actor} actor
 * @param {string} kind  "spell" | "performance" | "technick"
 * @returns {boolean} Whether the ability may be used.
 */
export function checkAbilityLimit(actor, kind) {
  if (!actor?.statuses?.has("toad")) return true;
  ui.notifications?.warn(i18n("LASTARC.ActionLimitToad", {
    name: actor.name, ability: i18n(`LASTARC.ActionLimitAbility.${kind}`)
  }));
  return false;
}

/** Grabbed: "cannot fight defensively". */
export function checkFightDefensivelyLimit(actor) {
  if (!actor?.statuses?.has("grabbed")) return true;
  ui.notifications?.warn(i18n("LASTARC.ActionLimitGrabbedDefensive", { name: actor.name }));
  return false;
}

/**
 * Start of a creature's turn: Fear's "no actions on its next turn" takes
 * hold for this turn, with a chat note.
 * @param {Actor} actor  The actor whose turn is starting.
 */
export async function startOfTurnActionLimits(actor) {
  if (!actor?.isOwner) return;
  if (actor.getFlag(SYSTEM_ID, ACTIONLESS_FLAG)) await actor.unsetFlag(SYSTEM_ID, ACTIONLESS_FLAG);
  if (!actor.getFlag(SYSTEM_ID, SKIP_TURN_FLAG)) return;
  await actor.unsetFlag(SYSTEM_ID, SKIP_TURN_FLAG);
  const key = turnKey();
  if (!key) return;
  await actor.setFlag(SYSTEM_ID, ACTIONLESS_FLAG, key);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${actor.name}</strong><div class="attack-outcome outcome-miss">${
      i18n("LASTARC.ActionLimitFearTurn", { name: actor.name })}</div></div>`
  });
}
