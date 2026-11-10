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
import { pickMeleeWeapon } from "../helpers/talent-marks.mjs";
import { effectiveGrip, effectiveHandedness } from "../helpers/weapon-size.mjs";
import { recordGrab, grabRefusedReason, breakFree, dragRefusedReason, drag } from "../helpers/grab.mjs";
import { disableTrapCheck, pickTrap, disableTrap } from "../helpers/traps.mjs";
import { afterAssistAction, aidAnotherCheck, coupDeGraceRefusedReason, coupDeGrace, sprint, aim, disarmOutcome } from "../helpers/combat-assist.mjs";
import { quickDrawCategory, drainBloodRefusedReason, drainBlood, pinTarget } from "../helpers/minor-rules.mjs";
import { SKILL_ACTIONS } from "../helpers/skill-actions.mjs";
import { stealthAfterAction } from "../helpers/stealth.mjs";
import { movementForAction } from "../helpers/movement.mjs";
import { breakableSpellEffects, breakFreeFromSpell } from "../helpers/forced-movement.mjs";
import { movementActionRefusal } from "../helpers/movement-rules.mjs";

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
    let checkKey = system.checkKey;
    let modifier = system.checkModifier ?? 0;
    let defenceBonus = system.targetNumberBonus ?? 0;
    const notes = [];
    let disarmUnarmed = false;
    // Grab: "an unarmed check at a -5 penalty (unless you have either the
    // Pin or Trip technicks)" (p.161).
    if (isNamed(action, "Grab") && modifier < 0 && (hasFeature(actor, "Pin") || hasFeature(actor, "Trip"))) {
      notes.push(game.i18n.format("LASTARC.GrabNoPenalty", { penalty: modifier }));
      modifier = 0;
    }
    // Disarm: an attack roll with the weapon you wield (unarmed with
    // none); the target gets +15 instead of +10 Ref while wielding a
    // two-handed weapon; Improved Disarm adds +5 (p.161, p.69).
    if (isNamed(action, "Disarm")) {
      const weapon = await pickMeleeWeapon(actor);
      checkKey = weapon ? effectiveGrip(weapon, actor).skill : "unarmed";
      disarmUnarmed = !weapon;
      if (weapon) modifier += weapon.system.totalAtkBonus ?? weapon.system.materialAtkBonus ?? 0;
      notes.push(game.i18n.format("LASTARC.DisarmWith", { weapon: weapon?.name ?? game.i18n.localize("LASTARC.WeaponSkillUnarmed") }));
      if (hasFeature(actor, "Improved Disarm")) { modifier += 5; notes.push(game.i18n.localize("LASTARC.DisarmImproved")); }
      const targetActor = Array.from(game.user.targets)[0]?.actor;
      const twoHanded = targetActor?.items?.some(i => i.type === "weapon" && i.system.equipped && effectiveHandedness(i, targetActor) === "two");
      if (twoHanded && defenceBonus < 15) { defenceBonus = 15; notes.push(game.i18n.localize("LASTARC.DisarmTwoHanded")); }
    }
    const skill = actor.system.weaponSkills[checkKey];
    const result = await resolveAttackRoll({
      actor,
      skillTotal: skill?.total ?? 0,
      modifier,
      fixedDefence: system.targetNumber,
      defenceBonus,
      attackerName: actor.name,
      isRanged: checkKey === "ranged"
    });
    return { ...result, opposedRoll: null, attackerName: null, notes, disarmUnarmed };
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
    // The same bonus as a sheet attribute check: modifier, misc, Break
    // Gauge penalty and injury penalties (LastArcActor#rollAttribute).
    const mod = (attr?.mod ?? 0) + (attr?.misc ?? 0) + (actor.system.breakGauge?.penalty ?? 0)
      + (actor.system.injuries?.checkPenalty?.[system.checkKey] ?? 0);
    const roll = await new Roll("1d20 + @mod + @modifier", {
      mod,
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
  // Feint, Standing Up / Kip Up, Escape Bonds, First Aid, Intensive Care,
  // Treat Status: their own flow, which spends its own actions (helpers/skill-actions.mjs).
  const skillAction = Object.entries(SKILL_ACTIONS).find(([name]) => isNamed(action, name))?.[1];
  if (skillAction) {
    if (!checkActionLimit(actor, action.system.category)) return false;
    const used = await skillAction(actor, action.name);
    // Anything but moving, sneaking or interacting ends Invisibility and Vanish (helpers/stealth.mjs).
    if (used) await stealthAfterAction(actor, action.name);
    if (used && action.system.provokesCounterattack) {
      await promptForActor(actor, game.i18n.format("LASTARC.CounterattackReasonAction", { name: actor.name, action: action.name }));
    }
    return !!used;
  }
  const isCounter = isNamed(action, "Counterattack") || isNamed(action, "Activate Trap");
  // Movement actions that can't be taken right now ("You cannot shift while prone").
  const movementRefusal = movementActionRefusal(actor, action);
  if (movementRefusal) { ui.notifications?.warn(movementRefusal); return false; }
  // Quick Draw: draw or sheathe as a minor action, a hidden weapon as a secondary.
  const category = quickDrawCategory(actor, action) ?? action.system.category;
  if (!checkActionLimit(actor, isCounter ? "reaction" : category, { counterattack: isCounter })) return false;
  if (!isCounter) await stealthAfterAction(actor, action.name);

  // Counterattack (a reaction): roll it against the current target with
  // a weapon the actor picks, counted against this turn's allowance.
  if (isNamed(action, "Counterattack")) return counterattackCurrentTarget(actor);
  // Activate Trap (a reaction, in place of a counterattack): trigger one
  // of the actor's traps against the current target.
  if (isNamed(action, "Activate Trap")) return activateTrapCurrentTarget(actor);

  // Break Free (p.162): a "Break Free" action item ends grabs.
  // Break Free also ends Entangle and spells like it (helpers/forced-movement.mjs).
  if (isNamed(action, "Break Free") && !actor.statuses?.has("grabbed") && breakableSpellEffects(actor).length) return breakFreeFromSpell(actor);
  if (isNamed(action, "Break Free")) return breakFree(actor);
  // Grab: "a single creature up to one size category larger than you".
  if (isNamed(action, "Grab")) {
    const refused = grabRefusedReason(actor, Array.from(game.user.targets)[0]?.actor ?? null);
    if (refused) { ui.notifications?.warn(refused); return false; }
  }
  // Coup de Grace: an adjacent, helpless creature, checked before the all-out action is spent.
  const coupTarget = isNamed(action, "Coup de Grace") ? Array.from(game.user.targets)[0] ?? null : null;
  if (isNamed(action, "Coup de Grace")) {
    const refused = coupDeGraceRefusedReason(actor, coupTarget);
    if (refused) { ui.notifications?.warn(refused); return false; }
  }
  // Drain Blood (Vampyrism): a helpless or pinned living creature next to you.
  const drainTarget = isNamed(action, "Drain Blood") ? Array.from(game.user.targets)[0] ?? null : null;
  if (isNamed(action, "Drain Blood")) {
    const refused = drainBloodRefusedReason(actor, drainTarget);
    if (refused) { ui.notifications?.warn(refused); return false; }
  }
  // Drag: a creature you're grabbing, checked before the secondary action is spent.
  const dragTarget = isNamed(action, "Drag") ? Array.from(game.user.targets)[0] ?? null : null;
  if (isNamed(action, "Drag")) {
    const refused = dragRefusedReason(actor, dragTarget?.actor ?? null);
    if (refused) { ui.notifications?.warn(refused); return false; }
  }
  // Disable a Trap: the targeted token's trap, picked before the all-out action is spent.
  let trapToDisable = null;
  if (isNamed(action, "Disable a Trap")) {
    const { reason, traps } = disableTrapCheck(actor, Array.from(game.user.targets)[0] ?? null);
    if (reason) { ui.notifications?.warn(reason); return false; }
    trapToDisable = await pickTrap(traps);
    if (!trapToDisable) return false;
  }
  // Aim needs its target first.
  if (isNamed(action, "Aim") && !Array.from(game.user.targets).some(t => t.actor && t.actor !== actor)) {
    ui.notifications?.warn(game.i18n.localize("LASTARC.AimNoTarget"));
    return false;
  }
  // Aid Another needs the ally targeted first.
  if (isNamed(action, "Aid Another (Skill/Attribute Check)") && !Array.from(game.user.targets).some(t => t.actor && t.actor !== actor)) {
    ui.notifications?.warn(game.i18n.localize("LASTARC.AidCheckNoAlly"));
    return false;
  }

  // Aim's own minor action doesn't disrupt the aim it builds.
  const spent = await actor.spendAction(category, { aim: isNamed(action, "Aim"), attack: isNamed(action, "Attack with a Weapon") });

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
  // Move, Crawl, Shift, Disengage, Charge and Sprint pay for this turn's
  // movement (helpers/movement.mjs).
  await movementForAction(actor, action);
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

  // Coup de Grace, Sprint and Aid Another have their own flow (helpers/combat-assist.mjs).
  if (isNamed(action, "Coup de Grace")) { await coupDeGrace(actor, coupTarget); return true; }
  if (isNamed(action, "Sprint")) { await sprint(actor); return true; }
  if (isNamed(action, "Aim")) { await aim(actor); return true; }
  if (isNamed(action, "Drag")) { await drag(actor, dragTarget); return true; }
  if (isNamed(action, "Drain Blood")) { await drainBlood(actor, drainTarget); return true; }
  if (isNamed(action, "Disable a Trap")) { await disableTrap(actor, trapToDisable); return true; }
  if (isNamed(action, "Aid Another (Skill/Attribute Check)")) { await aidAnotherCheck(actor); return true; }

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
  // Aiding an Attack Roll / a Spellcraft Check, Suppressing an Enemy's Attack.
  const assistNote = await afterAssistAction(action, actor, result);
  if (assistNote) lines.push(`<div class="attack-note">${assistNote}</div>`);
  // A successful Disarm: the weapon drops, or an unarmed disarmer takes it.
  if (isNamed(action, "Disarm") && ["hit", "critical"].includes(result.outcome) && result.target?.actor) {
    const note = await disarmOutcome(actor, result.target, { unarmed: !!result.disarmUnarmed });
    if (note) lines.push(`<div class="attack-note">${note}</div>`);
  }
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
    // Grabbed stacks per grabber, and offers the target a Break Free button.
    if (status === "grabbed") await recordGrab(result.target.actor, actor);
    else await result.target.actor.toggleStatusEffect(status, { active: true });
  }
  // Pin (and Crush): a successful Grapple pins the target.
  if (isNamed(action, "Grapple") && ["hit", "critical"].includes(result.outcome) && result.target?.actor) {
    await pinTarget(actor, result.target);
  }

  return true;
}
