/**
 * Fight Defensively table rulings (Chapter 10, plus playtest feedback).
 *
 *  - Fight Defensively without attacking gives the higher Ref bonus
 *    (+5, +10 trained in Acrobatics). Attacking afterwards (counterattacks
 *    included) drops it to the attacking value (see rollWeaponAttack) —
 *    but once that higher bonus has actually been tested by an incoming
 *    attack, the character has benefited from it and can't attack at all
 *    until their next turn.
 *  - "You may only shift, not move your full speed": up to 1 square of
 *    movement in the turn is fine, before or after fighting defensively.
 *    Anything past 1 square ends Fight Defensively, and the action can't
 *    be taken after already moving more than 1 square.
 *
 * Movement is counted per actor in squares (using the grid's diagonal rule), only while a
 * combat is running, and resets with the rest of the turn state in
 * LastArcActor#resetActions.
 */

const SYSTEM_ID = "last-arc-tactics-analogue";
export const SHIFT_SQUARES = 1;

const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

/** Called when an attack is resolved against an actor: the no-attack bonus has now been relied on. */
export async function markFightDefensivelyBenefit(targetActor) {
  if (!targetActor?.isOwner) return;
  if (!targetActor.getFlag(SYSTEM_ID, "fightingDefensivelyNoAttack")) return;
  if (targetActor.getFlag(SYSTEM_ID, "fightingDefensivelyBenefited")) return;
  await targetActor.setFlag(SYSTEM_ID, "fightingDefensivelyBenefited", true);
}

/** True (after warning) if the actor can't attack because they benefited from the no-attack Ref bonus. */
export function attackBlockedByFightDefensively(actor) {
  if (!actor?.getFlag(SYSTEM_ID, "fightingDefensivelyBenefited")) return false;
  ui.notifications?.warn(i18n("LASTARC.FightDefNoAttackAfterBenefit", { name: actor.name }));
  return true;
}

/** True (after warning) if the actor has already moved too far this turn to fight defensively. */
export function fightDefensivelyBlockedByMovement(actor) {
  const moved = actor?.getFlag(SYSTEM_ID, "squaresMovedThisTurn") ?? 0;
  if (moved <= SHIFT_SQUARES) return false;
  ui.notifications?.warn(i18n("LASTARC.FightDefTooMuchMovement", { name: actor.name, squares: moved }));
  return true;
}

/** Remove Fight Defensively (effect and flags) from an actor. */
export async function endFightDefensively(actor, reasonKey) {
  const existing = actor.effects.filter(e => e.getFlag(SYSTEM_ID, "turnEffect") === "fightingDefensively").map(e => e.id);
  if (existing.length) await actor.deleteEmbeddedDocuments("ActiveEffect", existing);
  await actor.unsetFlag(SYSTEM_ID, "fightingDefensively");
  await actor.unsetFlag(SYSTEM_ID, "fightingDefensivelyNoAttack");
  await actor.unsetFlag(SYSTEM_ID, "fightingDefensivelyBenefited");
  if (reasonKey) {
    ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="attack-note">${i18n(reasonKey, { name: actor.name })}</div>`
    });
  }
}

/**
 * Squares between two top-left positions, measured the way the world's
 * grid measures movement (core.gridDiagonals, driven by this system's
 * Diagonal Movement Cost setting: 2 by default). A single step into any
 * of the 8 neighbouring squares counts as 1, so a diagonal shift stays
 * legal. Falls back to diagonals as 1 on a gridless scene.
 */
export function squaresMoved(from, to) {
  const size = canvas.grid?.size || 100;
  const dest = { x: to.x ?? from.x, y: to.y ?? from.y };
  const steps = Math.round(Math.max(Math.abs(dest.x - from.x), Math.abs(dest.y - from.y)) / size);
  if (steps <= 1) return steps;
  if (canvas.grid?.measurePath && !canvas.grid.isGridless) {
    const { distance } = canvas.grid.measurePath([from, dest]);
    return Math.round(distance / (canvas.scene.grid.distance || 1));
  }
  return steps;
}

export function registerFightDefensivelyHooks() {
  // Measure on the client that moved the token, before the move applies.
  Hooks.on("preUpdateToken", (tokenDoc, changes, options) => {
    if (!("x" in changes) && !("y" in changes)) return;
    if (!game.combat?.started) return;
    const squares = squaresMoved({ x: tokenDoc.x, y: tokenDoc.y }, changes);
    if (squares > 0) options.lastArcSquaresMoved = squares;
  });

  Hooks.on("updateToken", async (tokenDoc, changes, options, userId) => {
    if (userId !== game.user.id || !options.lastArcSquaresMoved) return;
    const actor = tokenDoc.actor;
    if (!actor?.isOwner) return;
    const total = (actor.getFlag(SYSTEM_ID, "squaresMovedThisTurn") ?? 0) + options.lastArcSquaresMoved;
    await actor.setFlag(SYSTEM_ID, "squaresMovedThisTurn", total);
    if (total > SHIFT_SQUARES && actor.getFlag(SYSTEM_ID, "fightingDefensively")) {
      await endFightDefensively(actor, "LASTARC.FightDefEndedByMovement");
    }
  });
}
