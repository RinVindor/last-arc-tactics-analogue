/**
 * Combat actions (Fight Defensively, Grab, Disarm and the rest) and
 * their checks.
 */

import { LAST_ARC } from "../helpers/config.mjs";
import { hasFeature } from "../helpers/gear-rules.mjs";
import { fightDefensivelyBlockedByMovement } from "../helpers/fight-defensively.mjs";
import { promptForActor, grantNonProvokingMovement, counterattackCurrentTarget } from "../helpers/counterattacks.mjs";
import { activateTrapCurrentTarget } from "../helpers/trap-activation.mjs";
import { checkActionLimit, checkFightDefensivelyLimit } from "../helpers/action-limits.mjs";
import { afterOwnBlock } from "../helpers/guard-talents.mjs";
import { isNamed } from "../helpers/item-keys.mjs";
import { playItemAnimation, rollD20Contested, postD20Roll, resolveAttackRoll, applyTurnEffect } from "./core.mjs";
import { blockRefusedReason, rollBlock } from "./defence.mjs";

/**
 * Roll the mechanical check behind a combat action Item that has its
 * rollType set (e.g. Disarm, Grab, Suppressing an Enemy's Attack, Aiding
 * an Attack Roll, Aiding a Spellcraft Check, Break an Object, Grapple,
 * Block). Does not spend the action-economy slot — that's handled by
 * useCombatAction, regardless of the roll's outcome.
 *
 * @param {Item} action
 * @returns {Promise<{roll: Roll|null, opposedRoll: Roll|null, outcome: string, targetDefence: number|null, target: Token|null, attackerName: string|null}|null>}
 *   null if this action has no roll behind it (rollType "none").
 */
async function rollActionCheck(action) {
  const actor = action.actor;
  const system = action.system;

  if (system.rollType === "attack") {
    const skill = actor.system.weaponSkills[system.checkKey];
    const result = await resolveAttackRoll({
      actor,
      skillTotal: skill?.total ?? 0,
      modifier: system.checkModifier ?? 0,
      fixedDefence: system.targetNumber,
      defenceBonus: system.targetNumberBonus ?? 0,
      attackerName: actor.name,
      isRanged: system.checkKey === "ranged"
    });
    return { ...result, opposedRoll: null, attackerName: null };
  }

  if (system.rollType === "skillCheck") {
    const skill = actor.system.skills[system.checkKey];
    const dc = system.targetNumber;
    // A real named Skill check, so Curse: Misfortune keeps the lower of two.
    const roll = await rollD20Contested("1d20 + @total + @modifier", {
      total: skill?.total ?? 0,
      modifier: system.checkModifier ?? 0
    }, actor);
    const outcome = (dc !== null && dc !== undefined) ? (roll.total >= dc ? "hit" : "miss") : "unknown";
    return { roll, opposedRoll: null, outcome, targetDefence: dc, target: null, attackerName: null };
  }

  if (system.rollType === "attributeCheck") {
    const attr = actor.system.attributes[system.checkKey];
    const dc = system.targetNumber;
    const roll = await new Roll("1d20 + @mod + @modifier", {
      mod: attr?.mod ?? 0,
      modifier: system.checkModifier ?? 0
    }).evaluate();
    const outcome = (dc !== null && dc !== undefined) ? (roll.total >= dc ? "hit" : "miss") : "unknown";
    return { roll, opposedRoll: null, outcome, targetDefence: dc, target: null, attackerName: null };
  }

  if (system.rollType === "opposedGrapple") {
    const target = Array.from(game.user.targets)[0];
    const targetActor = target?.actor;

    const attackerSkill = actor.system.weaponSkills.unarmed;
    const attackerSizeItem = actor.items.find(i => i.type === "size") ?? null;
    const attackerSizeMod = attackerSizeItem?.system.grappleModifier ?? 0;
    const roll = await new Roll("1d20 + @total + @sizeMod + @modifier", {
      total: attackerSkill?.total ?? 0,
      sizeMod: attackerSizeMod,
      modifier: system.checkModifier ?? 0
    }).evaluate();

    if (!targetActor) {
      return { roll, opposedRoll: null, outcome: "unknown", targetDefence: null, target: null, attackerName: null };
    }

    const targetSkill = targetActor.system.weaponSkills.unarmed;
    const targetSizeItem = targetActor.items.find(i => i.type === "size") ?? null;
    const targetSizeMod = targetSizeItem?.system.grappleModifier ?? 0;
    const opposedRoll = await new Roll("1d20 + @total + @sizeMod", {
      total: targetSkill?.total ?? 0,
      sizeMod: targetSizeMod
    }).evaluate();

    const outcome = roll.total > opposedRoll.total ? "hit" : "miss";
    return { roll, opposedRoll, outcome, targetDefence: opposedRoll.total, target, attackerName: null };
  }

  if (system.rollType === "block") {
    const incoming = actor.getFlag(game.system.id, "incomingAttack");
    if (!incoming) {
      return { roll: null, opposedRoll: null, outcome: "noIncoming", targetDefence: null, target: null, attackerName: null };
    }
    const refused = blockRefusedReason(actor, incoming);
    if (refused) {
      ui.notifications?.warn(refused);
      return { roll: null, opposedRoll: null, outcome: "noIncoming", targetDefence: null, target: null, attackerName: null };
    }
    const block = await rollBlock(actor, incoming, { checkModifier: system.checkModifier ?? 0, checkKey: system.checkKey });
    // Strikeback, Beat Rush, Negate Spell (helpers/guard-talents.mjs).
    block.notes.push(...await afterOwnBlock(actor, incoming, block.blocked));
    return { ...block.result, opposedRoll: null, attackerName: incoming.attackerName, notes: block.notes };
  }

  return null;
}

/**
 * Use a combat action Item (Chapter 10): spend the matching Primary/
 * Secondary/Minor/All-Out slot from the actor's turn (applying the
 * book's downgrade rules — see LastArcActor#spendAction), or spend
 * nothing for a Reaction. If the action has a rollType set, also makes
 * that roll and reports the outcome; otherwise just posts a reference
 * card. On a successful roll, also applies the action's configured
 * status condition (Grabbed/Prone) to the target, if any.
 * Warns instead of posting if no matching action was available this turn.
 *
 * @param {Item} action  The action Item being used.
 * @returns {Promise<boolean>}  Whether the action was actually available and used.
 */
export async function useCombatAction(action) {
  const actor = action.actor;
  if (!actor) return false;

  // Fight Defensively allows only a shift: blocked after moving more than 1 square this turn.
  if (isNamed(action, "Fight Defensively") && fightDefensivelyBlockedByMovement(actor)) return false;
  // Grabbed: "cannot fight, cast, or perform defensively".
  if (isNamed(action, "Fight Defensively") && !checkFightDefensivelyLimit(actor)) return false;
  // Statuses that stop this action (asleep, flat-footed for a reaction...):
  // refused with the reason, before anything is spent.
  const isCounter = isNamed(action, "Counterattack") || isNamed(action, "Activate Trap");
  if (!checkActionLimit(actor, isCounter ? "reaction" : action.system.category, { counterattack: isCounter })) return false;

  // Counterattack (a reaction): roll it against the current target with
  // a weapon the actor picks, counted against this turn's allowance.
  if (isNamed(action, "Counterattack")) return counterattackCurrentTarget(actor);
  // Activate Trap (a reaction, in place of a counterattack): trigger one
  // of the actor's traps against the current target.
  if (isNamed(action, "Activate Trap")) return activateTrapCurrentTarget(actor);

  const category = action.system.category;
  const spent = await actor.spendAction(category);

  if (!spent) {
    ui.notifications?.warn(
      game.i18n.format("LASTARC.NoActionAvailable", { name: action.name, category: game.i18n.localize(LAST_ARC.actionCategories[category] ?? category) })
    );
    return false;
  }

  // Shift and Disengage move without provoking; provoking actions (Grab
  // unless you have Brawler I, Stand Up, Use Item from Inventory...)
  // offer every threatening creature a counterattack.
  await grantNonProvokingMovement(actor, action.name);
  if (action.system.provokesCounterattack && !(isNamed(action, "Grab") && hasFeature(actor, "Brawler I"))) {
    await promptForActor(actor, game.i18n.format("LASTARC.CounterattackReasonAction", { name: actor.name, action: action.name }));
  }

  const categoryLabel = game.i18n.localize(LAST_ARC.actionCategories[category] ?? category);
  const provokes = action.system.provokesCounterattack
    ? `<div class="attack-note">${game.i18n.localize("LASTARC.ProvokesCounterattack")}</div>`
    : "";
  const description = action.system.description
    ? `<div class="attack-note">${action.system.description}</div>`
    : "";

  const result = await rollActionCheck(action);

  // Fight Defensively (Chapter 10) without attacking: +5 Ref until your
  // next turn (+10 trained in Acrobatics); attacks made defensively use
  // the attack's Roll Options instead. Shields that work "when fighting
  // defensively" (Aspis) check the same flag.
  if (isNamed(action, "Fight Defensively")) {
    const ref = actor.system.skills?.acrobatics?.trained ? 10 : 5;
    await applyTurnEffect(actor, "fightingDefensively", game.i18n.localize("LASTARC.TurnEffectFightingDefensively"), ref);
    await actor.setFlag(game.system.id, "fightingDefensively", true);
    await actor.setFlag(game.system.id, "fightingDefensivelyNoAttack", true);
  }

  if (!result) {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="last-arc-attack"><strong>${action.name}</strong> — ${categoryLabel}${provokes}${description}</div>`
    });
    // No rollType configured (a reference-card-only action, e.g.
    // Counterattack/Activate Trap) — still fires on Use, against
    // whatever's currently targeted, same as a "self"-type animation
    // would with nothing targeted at all.
    await playItemAnimation(action, Array.from(game.user.targets)[0] ?? null);
    return true;
  }

  if (!result.roll) {
    // e.g. Block with no incoming attack on record to react to.
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="last-arc-attack"><strong>${action.name}</strong> — ${categoryLabel}<div class="attack-outcome outcome-miss">${
        game.i18n.localize("LASTARC.OutcomeNoIncomingAttack")
      }</div></div>`
    });
    return true;
  }

  const outcomeLabels = {
    critical: "LASTARC.OutcomeCriticalHit",
    fumble: "LASTARC.OutcomeFumble",
    hit: "LASTARC.OutcomeHit",
    miss: "LASTARC.OutcomeMiss",
    unknown: "LASTARC.OutcomeNoTarget"
  };

  const lines = [`<div class="last-arc-attack">`];
  lines.push(`<strong>${action.name}</strong> — ${categoryLabel}`);
  if (result.attackerName) {
    lines.push(`<div class="attack-target">${game.i18n.format("LASTARC.BlockingAttackFrom", { name: result.attackerName })}</div>`);
  } else if (result.target) {
    lines.push(`<div class="attack-target">${game.i18n.format("LASTARC.AttackVsTarget", {
      target: result.target.name,
      defence: result.targetDefence
    })}</div>`);
  } else if (result.targetDefence !== null && result.targetDefence !== undefined) {
    lines.push(`<div class="attack-target">${game.i18n.format("LASTARC.CheckVsDC", { dc: result.targetDefence })}</div>`);
  }
  if (result.concealmentPenalty) {
    lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.ConcealmentPenaltyApplied", { penalty: result.concealmentPenalty })}</div>`);
  }
  lines.push(`<div class="attack-outcome outcome-${result.outcome}">${game.i18n.localize(outcomeLabels[result.outcome])}</div>`);
  for (const note of result.notes ?? []) lines.push(`<div class="attack-note">${note}</div>`);
  lines.push(provokes);
  lines.push(description);
  lines.push(`</div>`);

  await postD20Roll(result.roll, { actor, flavor: lines.join("") });
  await playItemAnimation(action, result.target);

  if (result.opposedRoll) {
    await result.opposedRoll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor: result.target?.actor }),
      flavor: game.i18n.format("LASTARC.OpposedRollFrom", { name: result.target?.name ?? "?" })
    });
  }

  // A failed Disarm provokes, unless you have Improved Disarm.
  if (isNamed(action, "Disarm") && ["miss", "fumble"].includes(result.outcome) && !hasFeature(actor, "Improved Disarm")) {
    await promptForActor(actor, game.i18n.format("LASTARC.CounterattackReasonDisarm", { name: actor.name }));
  }

  // Apply this action's status condition to the target on success
  // (Chapter 10) — e.g. Grab/Grapple both apply "grabbed".
  const status = action.system.appliesStatus;
  if (status !== "none" && ["hit", "critical"].includes(result.outcome) && result.target?.actor) {
    await result.target.actor.toggleStatusEffect(status, { active: true });
  }

  return true;
}
