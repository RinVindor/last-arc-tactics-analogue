import { LAST_ARC } from "./helpers/config.mjs";
import { RECURRING_FLAG, buildRecurringEffectData, applyRecurringEffect } from "./helpers/recurring-effects.mjs";
import { hasAdditionalTrait, isIncorporeal } from "./helpers/additional-traits.mjs";
import { getRollOptions, rollOptionNotesHtml } from "./apps/roll-options-dialog.mjs";
import { zodiacRollMode, singleTarget } from "./helpers/zodiac.mjs";
import { critThreshold, itemRules, wornRules, itemRuleSum, wornRuleSum, breakOnNatural1, hpDamageDice, addDice, diceCount, spellcraftBonus, spellMpReduction, spellDamageRules, spellDefenceAdjustment, poisonDefenceBonus, confirmGearRule, hasFeature, classLevelOf, performHealRules, performWhileSilenced, persistentBreakOnNatural1, stepPenalty, explodedDiceCount, damageTakenRules, effectiveDamageType, setDieSize, slayerApplies, blockRerollRules } from "./helpers/gear-rules.mjs";
import { getActorToken, squaresBetween, weaponReach } from "./helpers/threat.mjs";
import { markFightDefensivelyBenefit, attackBlockedByFightDefensively, fightDefensivelyBlockedByMovement } from "./helpers/fight-defensively.mjs";
import { guardianForceBonus, manaCedeFor } from "./helpers/summoning.mjs";
import { resolveItemAnimation } from "./helpers/spell-animations.mjs";
import { aeonOf, aeonDefenceBonus, DRAGONPHASE_TYPES } from "./helpers/aeons.mjs";
import { placeSquareAreaTemplate } from "./helpers/area-template.mjs";
import { coverBonus, areaMissNoDamage, rangePenalty } from "./helpers/cover-range.mjs";
import {
  canCounterattack, spendCounterattack, counterattackNote, counterattackTargetRules, counterattackDamageRules,
  counterattacksRemaining, counterattackLimit, disruptionNote, markProvokingAction, promptForActor, promptForCharge,
  grantNonProvokingMovement, counterattackCurrentTarget
} from "./helpers/counterattacks.mjs";
import { applySpellConditions, applyTimedStatus } from "./helpers/spell-conditions.mjs";
import { activateTrapCurrentTarget } from "./helpers/trap-activation.mjs";
import {
  hasTalent, deadShotMod, hasNotActedYet, backstabApplies, talentCritThreshold, isBowOrCrossbow,
  tierHeals, healersBlessingPerLevel, spellcraftTalentBonus, spellRiderTalents, focusedSpellAvailable,
  spendTalentUse, manaTradeCap, castNaturalMp, grantTurnTempHp,
  talentComboThreshold, meleeStateDamage, afterSpellCast, afterPerformCheck, gorefeast, isRaging, talentState
} from "./helpers/talents.mjs";
import { checkActionLimit, checkAbilityLimit, checkFightDefensivelyLimit } from "./helpers/action-limits.mjs";
import {
  provokePenalty, onAttackHit, condemnedFor, condemnReroll, addleAdjustment, afterSpellResolved, applyPestilence,
  applyLacerate, searingFlameInjury, useChannel, leapingLanceApplies, hyperJumpNoRefPenalty, leapingLanceDamage,
  stabAndGrabAllowed, mugThreshold, offerLancet
} from "./helpers/talent-marks.mjs";
import { guardianBeast } from "./helpers/pets.mjs";
import { offerMountedCombat, mountedSizePenalty, useMountedCombat } from "./helpers/riding.mjs";
import { afterIncomingAttack, afterMeleeDamage, afterParry, afterOwnBlock, useDodge } from "./helpers/guard-talents.mjs";
import { performOptions, spendPerformOptions, afterPerformResolved, finaleBlocked, tenutoNote } from "./helpers/perform-talents.mjs";
import { isNamed } from "./helpers/item-keys.mjs";

// Chapter 7: "a poison fades if it fails to beat the target's Fortitude
// Defence 2 turns in a row" — every book poison uses this same
// threshold, so it's a shared constant rather than repeated at each
// applyRecurringEffect call site (applyPoisonToTarget and
// rollAppliedPoisonAttack, below).
const POISON_FADE_AFTER_MISSES = 2;

/**
 * Play a JB2A (Jules & Ben's Animated Assets) animation for an item that
 * has one configured (system.animation.path — see shared-fields.mjs's
 * animationSchema), via the Sequencer module's API. Entirely optional
 * and best-effort: this system has no hard dependency on either module,
 * so a blank path, an inactive/missing Sequencer, no controlled token
 * for the caster, or Sequencer itself throwing all just skip quietly
 * (a console warning only, never a blocking error or chat message) —
 * called right alongside (not gating) each item's own attack roll, from
 * rollWeaponAttack/rollSpellCast/rollTechnickUse/rollArtilleryAttack.
 *
 * @param {Item} item                 The Weapon/Spell/Technick/Artillery being used.
 * @param {Token|TokenDocument|null} [target]  The user's current target, if any — from the same `target`/`resolvedTarget` each caller already resolved via game.user.targets, so this never re-queries it independently.
 * @returns {Promise<void>}
 */
export async function playItemAnimation(item, target = null) {
  if (!game.modules.get("sequencer")?.active || typeof Sequence === "undefined") return;

  // The item's own path, or (spells) a built-in default — see
  // helpers/spell-animations.mjs.
  const anim = resolveItemAnimation(item);
  if (!anim) return;
  const path = anim.file;

  const actor = item.actor;
  const casterToken = canvas.tokens?.controlled?.find(t => t.actor?.id === actor?.id)
    ?? actor?.getActiveTokens(true, false)?.[0]
    ?? null;
  if (!casterToken) return;

  if (Sequencer.Database?.entryExists && !Sequencer.Database.entryExists(path)) {
    console.warn(`Last Arc | JB2A animation path not found in Sequencer's database: "${path}" (set on ${item.name}) — is the matching JB2A pack installed and active?`);
    return;
  }

  try {
    const sequence = new Sequence();
    const effect = sequence.effect().file(path);
    if (anim.size) effect.size(anim.size, { gridUnits: true });
    else effect.scale(anim.scale || 1);

    if (anim.type === "ranged" && target) {
      effect.atLocation(casterToken).stretchTo(target);
      // A second file on landing (e.g. Fireball's explosion), started a
      // beat before the projectile finishes so the two overlap.
      if (anim.impact && (!Sequencer.Database?.entryExists || Sequencer.Database.entryExists(anim.impact))) {
        effect.waitUntilFinished(-400);
        sequence.effect().file(anim.impact).atLocation(target);
      }
    } else if (anim.type === "melee") {
      effect.atLocation(casterToken);
      if (target) effect.rotateTowards(target);
    } else if (anim.type === "target") {
      effect.atLocation(target ?? casterToken);
    } else {
      effect.atLocation(casterToken);
    }

    await sequence.play();
  } catch (err) {
    console.warn(`Last Arc | Sequencer failed to play animation "${path}" for ${item.name}:`, err);
  }
}

/**
 * Roll a d20-based formula once, or — if the rolling actor is cursed with
 * Misfortune (Chapter 13, Curse: Misfortune: "A target cursed with
 * misfortune must reroll all attack rolls and skill checks, keeping the
 * lower result. Additionally, the cursed creature cannot reroll d20
 * results.") — twice, automatically keeping whichever total is lower.
 * `actor` is optional and ignored (rolls once) when the caller's roll
 * type is outside Misfortune's "attack rolls and skill checks" scope
 * (see rollLastArcCheck's misfortuneApplies flag, and resolveAttackRoll,
 * which always applies it since every one of its callers is an attack).
 * @param {string} formula
 * @param {object} [data]
 * @param {Actor|null} [actor]
 * @param {object} [options]
 * @param {boolean} [options.zodiac]  Apply the Zodiac System's roll-twice rule
 *   against the user's single target (helpers/zodiac.mjs) — set by the
 *   attack, spell and performance rolls.
 * @returns {Promise<Roll>} The kept roll (whichever of the one or two
 *   evaluated rolls applies).
 */
/** Whether this actor is cursed with Misfortune ("cannot reroll d20 results"). */
export function hasMisfortune(actor) {
  return !!actor?.statuses?.has("cursedMisfortune");
}

export async function rollD20Contested(formula, data = {}, actor = null, { zodiac = false } = {}) {
  const first = await new Roll(formula, data).evaluate();
  const misfortune = hasMisfortune(actor);
  const zodiacMode = zodiac ? (zodiacRollMode(actor, singleTarget())?.mode ?? null) : null;
  if (!misfortune && !zodiacMode) return first;

  const second = await new Roll(formula, data).evaluate();
  // Misfortune's "cannot reroll d20 results" outranks a Zodiac keep-higher.
  if (!misfortune && zodiacMode === "higher") return second.total >= first.total ? second : first;
  return second.total <= first.total ? second : first;
}

/**
 * Post an already-evaluated d20-based Roll to chat, attaching a
 * `rerollable` flag (the roll's own already-resolved `formula` string —
 * see Roll#formula, no separate data object needed to redo it) so the
 * generic manual "Reroll" chat-card button (the renderChatMessageHTML
 * hook in last-arc-tactics-analogue.mjs) can offer a keep-the-higher-
 * result reroll. This is the single generic stand-in for the book's
 * whole "Rerolling Skills" framework (Chapter 5) plus every specific
 * named source of a manual reroll (Hero Points, the Torban of Truth,
 * dozens of racial traits/talents/cursed items) — rather than hardcoding
 * each one, the button just lets the player decide to use whichever
 * ability applies, in the moment, the same way the book itself does.
 * The hook itself refuses to offer the button to an actor currently
 * cursed with Misfortune ("cannot reroll d20 results").
 * @param {Roll} roll
 * @param {object} [options]
 * @param {Actor} [options.actor]
 * @param {string} [options.flavor]
 * @returns {Promise<ChatMessage>}
 */
export async function postD20Roll(roll, { actor, flavor = "" } = {}) {
  return roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor,
    flags: {
      [game.system.id]: {
        rerollable: { formula: roll.formula, actorUuid: actor?.uuid ?? null }
      }
    }
  });
}

/**
 * Roll the Last Arc: Tactics Analogue core mechanic: 1d20 + modifiers,
 * compared against a GM-set target number.
 *
 * @param {object} options
 * @param {Actor} options.actor        The rolling actor (for chat speaker).
 * @param {string[]} options.parts     Additional formula parts, e.g. ["@mod"].
 * @param {object} options.data        Roll data referenced by `parts`.
 * @param {string} options.flavor      Chat flavour text.
 * @param {boolean} [options.misfortuneApplies]  Whether Curse: Misfortune's
 *   automatic reroll-keep-lower should apply to this specific check (true
 *   only for real named Skill checks — see rollSkill; left false for
 *   attribute/weapon-skill/defence checks, which the book doesn't call
 *   out as "attack rolls and skill checks").
 * @returns {Promise<Roll>}
 */
export async function rollLastArcCheck({ actor, parts = [], data = {}, flavor = "", misfortuneApplies = false } = {}) {
  const formula = ["1d20", ...parts].join(" + ");
  const roll = await rollD20Contested(formula, data, misfortuneApplies ? actor : null);
  await postD20Roll(roll, { actor, flavor });
  return roll;
}

/**
 * Shared attack-roll resolution: 1d20 + skillTotal + modifier, compared
 * against either a fixed target number, the targeted token's real Ref
 * Defence (plus an optional bonus), or left unresolved if nothing is
 * targeted. Does NOT post to chat — callers build their own flavor text
 * around the result so weapon attacks and action-item checks can each
 * have their own messaging.
 *
 * If there's a target, this also remembers the roll as that target's
 * "most recent incoming attack" (an actor flag), so they can react with
 * a Block action afterward — see the "block" rollType in rollActionCheck.
 *
 * @param {object} options
 * @param {Actor|null} [options.actor]     The rolling actor — used only to check for
 *   Curse: Misfortune (every attack roll is in-scope for its automatic
 *   reroll-keep-lower; see rollD20Contested).
 * @param {number} [options.skillTotal]    The rolling skill's total modifier.
 * @param {number} [options.modifier]      An extra flat modifier on the roll itself (e.g. Grab's -5).
 * @param {number|null} [options.fixedDefence]  Overrides the target's real Ref Defence entirely.
 * @param {number} [options.defenceBonus]  Added to the target's real Ref Defence (ignored if fixedDefence is set).
 * @param {string} [options.attackerName]  Name to remember alongside the target's incoming-attack flag.
 * @param {boolean} [options.isRanged]     Whether this is a ranged attack — affects the Prone bonus/penalty below.
 * @returns {Promise<{roll: Roll, natural: number|null, outcome: string, targetDefence: number|null, target: Token|null}>}
 */
async function resolveAttackRoll({ actor = null, skillTotal = 0, modifier = 0, fixedDefence = null, defenceBonus = 0, attackerName = "", isRanged = false, critThreshold = 20, blockPenalty = 0, rerollOnes = false, weaponUuid = null, damageType = null, targetToken = null, isArea = false, ignoreConcealment = false, noTarget = false, aiming = false } = {}) {
  // A Block or Parry rolls against a fixed number: it has no target, so it
  // mustn't overwrite whatever creature happens to be targeted.
  const target = noTarget ? null : (targetToken ?? Array.from(game.user.targets)[0]);
  const targetActor = target?.actor;

  // Concealment (Chapter 12): "-2 penalty to your attack roll" for
  // concealment, "-5 penalty" for total concealment — and "multiple
  // sources of concealment do not stack," so only the stronger of the
  // two ever applies. Blind (Chapter 13): "All targets have total
  // concealment from the blinded creature" — the attacker's own
  // blindness always wins out over whatever the target's real
  // concealment status is.
  let concealmentPenalty = 0;
  if (actor?.statuses?.has("blinded") || targetActor?.statuses?.has("totalConcealment")) {
    concealmentPenalty = -5;
  } else if (targetActor?.statuses?.has("concealed")) {
    concealmentPenalty = -2;
  }

  // Additional Traits (Chapter 16): Blindsense ("suffers no penalties to
  // attack rolls or skill checks against targets with total
  // concealment") wipes out the -5 penalty entirely, whatever its
  // source (the attacker's own Blind, or the target's real total-
  // concealment status). Lifesense is the same trait restricted to
  // living targets by the book's text — this system has no creature-
  // type field to check that distinction against, so it's treated the
  // same as Blindsense here and left to the GM to disregard against an
  // undead/construct/elemental target if that matters at the table.
  // Scent and Tremorsense instead just cap the penalty at -2 ("reduces
  // the penalties from Concealment and Total Concealment to -2").
  if (hasAdditionalTrait(actor, "blindsense") || hasAdditionalTrait(actor, "lifesense")) {
    concealmentPenalty = 0;
  } else if (hasAdditionalTrait(actor, "scent") || hasAdditionalTrait(actor, "tremorsense")) {
    concealmentPenalty = Math.max(concealmentPenalty, -2);
  }
  // Expert Shot (Hunter): "Your ranged attacks now ignore concealment,
  // except for total concealment."
  if (ignoreConcealment && concealmentPenalty === -2) concealmentPenalty = 0;

  // Provoke / Vendetta: a provoked attacker takes -5 (-2) against the provoker's allies.
  const provoked = provokePenalty(actor, targetActor);
  modifier += provoked.value;

  let roll = await rollD20Contested("1d20 + @total + @modifier", { total: skillTotal, modifier: modifier + concealmentPenalty }, actor, { zodiac: true });
  // Gear that rerolls natural 1s "until a natural 2 or higher is
  // achieved" (Failnaught, Ogre Shield) — not while cursed with
  // Misfortune, which forbids rerolling d20s.
  let rerolledOnes = 0;
  if (rerollOnes && !hasMisfortune(actor)) {
    while (roll.dice[0]?.total === 1 && rerolledOnes < 20) {
      roll = await rollD20Contested("1d20 + @total + @modifier", { total: skillTotal, modifier: modifier + concealmentPenalty }, actor, { zodiac: true });
      rerolledOnes++;
    }
  }
  const natural = roll.dice[0]?.total ?? null;

  const realDefence = targetActor?.system?.defences?.reflex?.total ?? null;

  // Prone Targets (Chapter 10): melee attacks against a prone target get
  // +5 (easier to hit — lower effective Defence); ranged attacks suffer
  // -5 (harder to hit). Only applies when comparing against the target's
  // real Defence, not a fixed target number (e.g. Suppress, Block).
  let proneAdjustment = 0;
  if (targetActor?.statuses?.has("prone")) proneAdjustment = isRanged ? 5 : -5;

  // Guardian Force (Conjurer): +2 Ref near the target's own elemental.
  // Earth Shield (Rasalas): +5 Ref against ranged attacks.
  const aeonBonus = aeonDefenceBonus(targetActor, { defence: "reflex", ranged: isRanged }).value;
  // Cover (p.168-169): +5 Ref, +10 behind improved cover; aiming ignores it.
  const fixed = fixedDefence !== null && fixedDefence !== undefined;
  const cover = fixed ? { value: 0, status: null } : coverBonus(targetActor, { aiming });
  const targetDefence = fixed
    ? fixedDefence
    : (realDefence !== null ? realDefence + defenceBonus + proneAdjustment + guardianForceBonus(targetActor) + aeonBonus + cover.value : null);

  let outcome = "unknown";
  // Gear can widen the critical/combo range (e.g. 19-20) — see
  // helpers/gear-rules.mjs#critThreshold.
  if (natural !== null && natural >= critThreshold) outcome = "critical";
  else if (natural === 1) outcome = "fumble";
  else if (targetDefence !== null) outcome = roll.total >= targetDefence ? "hit" : "miss";

  if (targetActor) {
    await targetActor.setFlag(game.system.id, "incomingAttack", incomingAttackData(roll.total, { actor, attackerName, blockPenalty, weaponUuid, isRanged, damageType, isArea }));
    await markFightDefensivelyBenefit(targetActor);
    if (fixedDefence === null && ["hit", "critical"].includes(outcome)) await onAttackHit(actor, targetActor);
    // Guardian Beast: attacking the owner from within the pet's reach provokes it.
    if (fixedDefence === null) await guardianBeast(actor, targetActor);
    // Mounted Combat: the rider (or a Wyrmtamer's owner) may avoid a hit on the mount (helpers/riding.mjs).
    if (fixedDefence === null) await offerMountedCombat(actor, targetActor, outcome);
    // Opportunist and Shield Ally (helpers/guard-talents.mjs).
    if (fixedDefence === null) await afterIncomingAttack(actor, targetActor, outcome, { isArea });
  }

  return { roll, natural, outcome, targetDefence, target, concealmentPenalty, rerolledOnes, provoked, cover };
}

/** Chat note for a target's cover, or "". */
export function coverNoteHtml(cover, name) {
  if (!cover?.value) return "";
  return `<div class="attack-note">${game.i18n.format(cover.status === "improvedCover" ? "LASTARC.CoverImprovedApplied" : "LASTARC.CoverApplied", { name, bonus: cover.value })}</div>`;
}

/**
 * The incoming-attack record a Block or Parry reacts to: the attack's
 * total, who made it and with what, and (once damage is rolled) the
 * damage it dealt, so a successful Block or Parry can undo it. `damage`
 * is reset to null explicitly because setFlag merges into the old record.
 */
export function incomingAttackData(total, { actor = null, attackerName = "", blockPenalty = 0, weaponUuid = null, isRanged = false, damageType = null, isArea = false, spell = null } = {}) {
  const combat = game.combat;
  return {
    total, attackerName, attackerUuid: actor?.uuid ?? null, blockPenalty, weaponUuid, ranged: isRanged, damageType, area: isArea, damage: null,
    // A spell aimed at this creature (a Ref spell can be blocked; Spelleater negates any): {name, defence, mpCost}.
    spell, statuses: null, turnKey: combat?.started ? `${combat.id}.${combat.round}.${combat.turn}` : null
  };
}

/**
 * Note the damage an attack just dealt on the target's incoming-attack
 * record, if that record is this attacker's (see incomingAttackData).
 */
export async function recordIncomingDamage(attacker, targetActor, result, extraSteps = 0) {
  const incoming = targetActor?.getFlag(game.system.id, "incomingAttack");
  if (!incoming || incoming.damage || !attacker || incoming.attackerUuid !== attacker.uuid || result.immune) return;
  await targetActor.setFlag(game.system.id, "incomingAttack", {
    damage: {
      dealt: result.damageDealt,
      hp: result.hpBefore - result.hpAfter,
      temp: (result.tempBefore ?? 0) - (result.tempAfter ?? 0),
      steps: (result.gaugeShifted ? 1 : 0) + extraSteps,
      // The damage before the target's own resistances and DR, so Shield
      // Ally can hand the hit to the guard instead.
      raw: result.rawAmount ?? 0
    }
  });
  // Counterstrike: damaged by a melee attack (helpers/guard-talents.mjs).
  if (result.damageDealt > 0 && !incoming.ranged && !incoming.spell) await afterMeleeDamage(attacker, targetActor);
}

/**
 * A successful Block or Parry "is treated as if it did not beat your Ref
 * Defence": give back the HP, temporary HP and Break Gauge steps the
 * blocked attack's damage took (rolled automatically when it hit).
 * @returns {Promise<number|null>} The damage it had dealt, or null if none was recorded.
 */
export async function undoIncomingDamage(actor, incoming) {
  const d = incoming?.damage;
  if (!d) return null;
  const hp = actor.system.resources.hp;
  await actor.update({
    "system.resources.hp.value": Math.min(hp.max, hp.value + (d.hp ?? 0)),
    "system.resources.hp.temp": (hp.temp ?? 0) + (d.temp ?? 0),
    "system.breakGauge.value": Math.max(0, (actor.system.breakGauge.value ?? 0) - (d.steps ?? 0)),
    [`flags.${game.system.id}.lastDamage.reduced`]: true
  });
  await actor.setFlag(game.system.id, "incomingAttack", { damage: { ...d, undone: true, hp: 0, temp: 0, steps: 0 } });
  return d.dealt ?? 0;
}

/**
 * The Ref Defence an attack roll is compared against for one more
 * target of the same roll (Cleave, Volley, a Bombard): its real Ref Defence with
 * the Prone adjustment, the same as resolveAttackRoll's first target.
 * Also records the roll as that target's incoming attack, so it can
 * Block or Parry it.
 */
async function resolveExtraTarget(target, roll, { actor = null, isRanged = false, critThreshold = 20, attackerName = "", blockPenalty = 0, weaponUuid = null, damageType = null, isArea = false, aiming = false } = {}) {
  const targetActor = target?.actor;
  const realDefence = targetActor?.system?.defences?.reflex?.total ?? null;
  const prone = targetActor?.statuses?.has("prone") ? (isRanged ? 5 : -5) : 0;
  const cover = coverBonus(targetActor, { aiming });
  const targetDefence = realDefence !== null ? realDefence + prone + guardianForceBonus(targetActor) + cover.value : null;
  const natural = roll.dice[0]?.total ?? null;
  let outcome = "unknown";
  if (natural !== null && natural >= critThreshold) outcome = "critical";
  else if (natural === 1) outcome = "fumble";
  else if (targetDefence !== null) outcome = roll.total >= targetDefence ? "hit" : "miss";
  if (targetActor) {
    await targetActor.setFlag(game.system.id, "incomingAttack", incomingAttackData(roll.total, { actor, attackerName, blockPenalty, weaponUuid, isRanged, damageType, isArea }));
    await markFightDefensivelyBenefit(targetActor);
    if (["hit", "critical"].includes(outcome)) await onAttackHit(actor, targetActor);
    await afterIncomingAttack(actor, targetActor, outcome, { isArea, extraTarget: true });
  }
  return { target, targetDefence, outcome, cover };
}

/**
 * Append Foundry's own native exploding-dice modifier ("x", Foundry's
 * standard notation, confirmed against its dice-modifier documentation)
 * to every plain "NdX" die term in a formula — NOTE 7's core rule,
 * applying to every damage roll in this system by default: a die landing
 * on its own maximum is rerolled and added, cascading automatically
 * until one doesn't. A threshold above 0 overrides that with a lower
 * one instead ("x>=N"), for the rare item that explodes below its own
 * die's max (e.g. the rulebook's Calamity Greatmaul). Flat modifiers and
 * @-references elsewhere in the formula are untouched.
 * @param {string} formula
 * @param {number} [explodeThreshold]  0 = explode only on a die's own max.
 * @returns {string}
 */
function applyExplodingModifier(formula, explodeThreshold = 0) {
  return formula.replace(/(\d+)\s*d\s*(\d+)/gi, (match, num, die) => {
    const mod = explodeThreshold > 0 ? `x>=${explodeThreshold}` : "x";
    return `${num}d${die}${mod}`;
  });
}

/**
 * Roll a damage formula with NOTE 7's exploding dice applied, honoring a
 * weapon/spell's own explodeThreshold (0 = a die's own max) and
 * explodeExtraDice (how many new dice each explosion adds — 1 is the
 * normal rule).
 *
 * The overwhelmingly common case (extraDice === 1) is rolled in a single
 * evaluation via Foundry's own native "x"/"x>=N" modifier (see
 * applyExplodingModifier above) — one Roll, full dice-tooltip fidelity
 * in the resulting chat card.
 *
 * extraDice > 1 has no native Foundry formula modifier for "add N new
 * dice instead of 1 per explosion" (confirmed against Foundry's own
 * dice-modifier docs — only a plain reroll-and-add-one is built in), so
 * those items are resolved by hand instead: the base formula rolls
 * normally (no modifier — Foundry's own DiceTerm#results, a standard,
 * well-documented property, is read directly instead), then for every
 * individual die result that meets the threshold, extraDice new dice of
 * that same size are rolled and checked the same way, recursively, until
 * nothing new qualifies. Each such follow-up round is posted to chat as
 * its own small roll (reads naturally as "it explodes, so you roll
 * again"); the returned total sums every one of them plus the base roll.
 *
 * @param {string} formula  Full formula, dice terms plus any flat modifiers.
 * @param {object} data
 * @param {object} [options]
 * @param {number} [options.explodeThreshold]  0 = a die's own max.
 * @param {number} [options.explodeExtraDice]  Defaults to 1 (NOTE 7's normal rule).
 * @param {Actor} [options.actor]     For posting any follow-up explosion rolls to chat.
 * @param {string} [options.flavor]   Flavor text for a follow-up explosion roll.
 * @returns {Promise<{roll: Roll, total: number, exploded: number}>}  `roll` is the base roll (for the caller's own chat message); `total` includes every exploded die; `exploded` counts the dice that exploded.
 */
export async function rollExplodingDamage(formula, data = {}, { explodeThreshold = 0, explodeExtraDice = 1, actor = null, flavor = "" } = {}) {
  // An explosion that generates no dice (Shielded Armour) doesn't explode.
  if (explodeExtraDice <= 0) {
    const roll = await new Roll(formula, data).evaluate();
    return { roll, total: roll.total, exploded: 0 };
  }
  if (explodeExtraDice <= 1) {
    const roll = await new Roll(applyExplodingModifier(formula, explodeThreshold), data).evaluate();
    return { roll, total: roll.total, exploded: explodedDiceCount(roll) };
  }

  const roll = await new Roll(formula, data).evaluate();
  let total = roll.total;
  let exploded = 0;

  let queue = roll.dice.map(term => ({ faces: term.faces, results: term.results }));
  while (queue.length) {
    const next = [];
    for (const { faces, results } of queue) {
      const threshold = explodeThreshold > 0 ? explodeThreshold : faces;
      const explosionCount = results.filter(r => r.result >= threshold).length;
      exploded += explosionCount;
      for (let i = 0; i < explosionCount; i++) {
        const extraRoll = await new Roll(`${explodeExtraDice}d${faces}`).evaluate();
        total += extraRoll.total;
        if (actor) {
          await extraRoll.toMessage({
            speaker: ChatMessage.getSpeaker({ actor }),
            flavor: flavor || game.i18n.localize("LASTARC.ExplodingDice")
          });
        }
        next.push({ faces, results: extraRoll.dice[0]?.results ?? [] });
      }
    }
    queue = next;
  }

  return { roll, total, exploded };
}

/**
 * Double the number of dice in the first "NdX" term of a formula, per the
 * ranged Critical Hit rule (Chapter 10: "you roll double the weapon's
 * damage dice"). Bonus flat modifiers are untouched.
 * @param {string} formula
 * @returns {string}
 */
function doubleDiceFormula(formula) {
  return formula.replace(/(\d+)\s*d\s*(\d+)/i, (match, num, die) => `${Number(num) * 2}d${die}`);
}

/**
 * The die size of a formula's first "NdX" term (e.g. "1d8 + 2" -> 8) —
 * used by Drench/Oil's "+2 dice of damage" (Chapter 13), which adds
 * extra dice of the weapon's own primary die size rather than a flat
 * bonus. Returns null if the formula has no dice term to match (an
 * all-flat-modifier weapon, unlikely but not impossible).
 * @param {string} formula
 * @returns {number|null}
 */
function primaryDieFaces(formula) {
  const match = formula.match(/\d+\s*d\s*(\d+)/i);
  return match ? Number(match[1]) : null;
}

/**
 * Roll a weapon's damage.
 *
 * Melee: weapon damage + 1/2 character level + Strength-type modifier
 * (doubled for two-handed weapons) + misc.
 * Ranged: weapon damage + 1/2 character level + misc (no attribute mod).
 * (Chapter 10: Combat Statistics.) Plus any socketed Material's damage
 * bonus/extra dice, and the fired Ammunition's own damage bonus/type
 * override, if any (Chapter 10).
 *
 * If a target Token is supplied (normally the attack's resolved target),
 * the rolled total is also applied to that target's HP automatically,
 * accounting for their Damage Reduction, and their Break Gauge shifts if
 * the hit beats their Break Threshold — see LastArcActor#applyDamage.
 *
 * @param {Item} weapon              The weapon Item being used.
 * @param {object} [options]
 * @param {boolean} [options.critical]  Double the weapon's damage dice (ranged crit).
 * @param {Item|null} [options.ammo]    The specific Ammunition item fired, if any.
 * @param {Token|null} [options.target] The token this damage should be applied to, if any.
 * @param {number} [options.extraDice]  Extra damage dice from the attack (beating Ref and Fort, Rapid Shot).
 * @param {boolean} [options.charging]  Made as part of a Charge (Powerful Charge, mounted-charge weapons, Longinus).
 * @param {boolean} [options.cleave]    Made with the Cleave technick (Ragnarok).
 * @param {boolean} [options.aiming]    The attacker aimed at the target (Sarnga).
 * @param {number} [options.flatBonus]  Extra flat damage from the attack (Mighty Strikes).
 * @param {boolean} [options.backstab]   Backstab applies (each exploding die adds 2 dice).
 * @param {boolean} [options.doubleHand] Double Hand: x2 Str to damage with a 1-handed or light weapon.
 * @param {boolean} [options.manaBurn]   Mana Burn: the target also loses MP equal to half the damage dealt.
 * @param {boolean} [options.ignoreDR]   Ignore the target's DR entirely (Opening Shot).
 * @param {boolean} [options.area]       An area attack (Volley) — Evasive halves it.
 * @returns {Promise<Roll>}
 */
export async function rollWeaponDamage(weapon, { critical = false, ammo = null, target = null, extraDice = 0, charging = false, cleave = false, aiming = false, flatBonus = 0, counterattack = false, backstab = false, doubleHand = false, manaBurn = false, ignoreDR = false, area = false, leapingLance = false, refMargin = 0, lacerate = false, areaMiss = false } = {}) {
  const actor = weapon.actor;
  const system = weapon.system;
  const targetActor = target?.actor ?? null;
  // Leaping Lance (Dragoon): a polearm Lunge counts as a mounted charge.
  const mountedCharge = charging && (!!actor?.system.mounted || leapingLance);
  const gearNotes = [];
  // Counterattack-only weapon rules: Estoc, Fencing Sabre, Swordplay.
  const counter = counterattack ? counterattackDamageRules(weapon) : null;
  if (counter) gearNotes.push(...counter.sources);

  let attrMod = 0;
  if (actor && !system.ranged) {
    const attrKey = system.attackAttribute;
    attrMod = actor.system.attributes[attrKey]?.mod ?? 0;
    if (system.handedness === "two" || doubleHand) attrMod *= 2;
    if (doubleHand) gearNotes.push("Double Hand");
  }
  // Talent states on melee damage (helpers/talents.mjs): Rage ignores 5
  // DR, Heavy Handed doubles Str on a 1-handed weapon while raging, Samba
  // adds Chr, Infernal Strike / Chivalry add their paid die.
  const stateDamage = meleeStateDamage(actor, weapon);
  if (stateDamage.doubleStr && system.handedness !== "two" && !doubleHand) attrMod *= 2;
  gearNotes.push(...stateDamage.sources);
  // Dead Shot (Archer): a bow or crossbow adds Agi (minimum +1) to damage.
  const deadShot = deadShotMod(actor, weapon, attrMod);
  if (deadShot !== null) { attrMod = deadShot; gearNotes.push(`Dead Shot +${deadShot}`); }
  if (backstab) gearNotes.push("Backstab");
  // Dragon Piercer I/II and Dragon Breaker (with Leaping Lance); Massacre
  // (an undead summon against its summoner's Condemned target).
  const lance = leapingLance ? leapingLanceDamage(actor, refMargin) : { drIgnore: 0, explode: 0, sources: [] };
  if (leapingLance) gearNotes.push("Leaping Lance", ...lance.sources);
  const massacre = condemnedFor(actor, targetActor)?.massacre ?? false;
  if (massacre) gearNotes.push("Massacre");
  // Powerful Charge (Chapter 6): "+1/2 your character level" damage while charging.
  const powerfulCharge = charging && hasFeature(actor, "Powerful Charge") ? (actor.system.levelBonus ?? 0) : 0;
  // A damaged weapon's Break Gauge penalty "only appl[ies] to the weapon's
  // damage, though a weapon may never deal less than 1 point" (p.166).
  const weaponCondition = (LAST_ARC.breakGauge[system.breakGauge?.value] ?? LAST_ARC.breakGauge[0]).penalty ?? 0;
  if (weaponCondition) gearNotes.push(game.i18n.format("LASTARC.WeaponConditionNote", { penalty: weaponCondition }));
  const damageBonus = (actor ? (actor.system.damageBonus ?? 0) : 0)
    + (system.totalDamageBonus ?? system.materialDamageBonus ?? 0)
    + (ammo?.system.damageBonus ?? 0)
    + powerfulCharge
    + flatBonus
    + stateDamage.flat
    + weaponCondition;

  let formula = system.damage.formula;
  // Knight's Lance: "when making a mounted charge, this weapon's damage dice become d10's".
  const dieSize = itemRules(weapon, "chargeDieSize").find(r => charging && (!r.mounted || mountedCharge));
  if (dieSize) { formula = setDieSize(formula, Number(dieSize.faces)); gearNotes.push(dieSize.source); }
  if (system.materialDamageDice) formula += ` + ${system.materialDamageDice.replace(/^\+/, "")}`;
  for (const die of stateDamage.dice) formula += ` + ${die}`;
  if (critical) formula = doubleDiceFormula(formula);

  // Ammo Damage Type override (Chapter 10) — resolved here (rather than
  // after the roll, where the rest of this function used to compute it)
  // since Drench/Oil's bonus dice, just below, need to know the
  // effective type before the formula is built. A weapon "treated as
  // holy against targets immune, resistant, or weak to holy" switches
  // to that type against such a target.
  const effectiveType = effectiveDamageType(weapon, ammo?.system.damageType || system.damage.type, targetActor);

  // Gear rules (helpers/gear-rules.mjs): a cursed weapon's fewer dice,
  // extra dice for beating Ref and Fort, "+1 die at maximum HP" /
  // "at or below 1/4 HP" accessories, charge dice (the Mounted Charge
  // talent and Ascalon), and the target's own cursed Daemon Shield.
  const weaponDiceShift = itemRuleSum(weapon, "weaponDamageDice");
  const hpDice = hpDamageDice(actor, effectiveType);
  const chargeRules = itemRules(weapon, "chargeDice").filter(r => charging && (!r.mounted || mountedCharge));
  const chargeDice = chargeRules.reduce((a, r) => a + (Number(r.value) || 0), 0)
    + (mountedCharge && !system.ranged && hasFeature(actor, "Mounted Charge") ? 1 : 0);
  gearNotes.push(...chargeRules.map(r => r.source));
  const taken = damageTakenRules(targetActor, effectiveType);
  formula = addDice(formula, weaponDiceShift + extraDice + hpDice.dice + chargeDice + taken.dice);

  // Drench / Oil (Chapter 13): "+2 dice of damage" to a drenched target
  // from cold/electric (this system's "ice"/"lightning" types) damage,
  // or to an oiled target from fire damage — extra dice of the weapon's
  // own primary die size, added to the formula before NOTE 7's
  // exploding-dice modifier below so they explode too, same as the rest
  // of the roll. Only automated for weapon damage (the richest, most-
  // used damage path); spell/performance damage don't get this bonus
  // automatically yet.
  let bonusDiceLabel = null;
  const isDrenchVulnerable = targetActor?.statuses?.has("drenched") && ["ice", "lightning"].includes(effectiveType);
  const isOilVulnerable = targetActor?.statuses?.has("oiled") && effectiveType === "fire";
  if (isDrenchVulnerable || isOilVulnerable) {
    const faces = primaryDieFaces(formula);
    if (faces) {
      formula += ` + 2d${faces}`;
      bonusDiceLabel = isDrenchVulnerable ? "LASTARC.DrenchBonusDice" : "LASTARC.OilBonusDice";
    }
  }

  // NOTE 7 (Exploding Dice): applied to every weapon damage roll by
  // default (explode on a die's own max, 1 extra die per explosion);
  // explodeThreshold always applies; explodeExtraDice only kicks in when
  // the weapon's own inventory-row toggle is switched on for this roll
  // (system.damage.explodeExtraDiceActive — a per-use switch, not a
  // standing property, since this system doesn't auto-detect which
  // technick is active). `total` — not roll.total — is the real grand
  // total when that triggers follow-up rolls of its own (see
  // rollExplodingDamage); the base chat card below still shows just
  // roll.total, same as any exploded die Foundry itself displays, with
  // the follow-up rolls (if any) posted as their own chat cards right
  // alongside it.
  let { roll, total, exploded } = await rollExplodingDamage(
    `${formula} + @attrMod + @damageBonus`,
    { attrMod, damageBonus },
    {
      explodeThreshold: system.damage.explodeThreshold,
      // Shielded Armour on the target: each explosion generates one fewer die.
      // Backstab: "each explosive damage die generates 2 additional dice, rather than 1".
      // Dragon Breaker and Massacre: the same 2 dice per explosion.
      explodeExtraDice: Math.max(system.damage.explodeExtraDiceActive ? system.damage.explodeExtraDice : (counter?.explodeExtraDice ?? 1), (backstab || massacre) ? 2 : 0, lance.explode) + taken.explodeShift,
      actor,
      flavor: game.i18n.format("LASTARC.ExplodingDiceFor", { name: weapon.name })
    }
  );
  if (weaponCondition) total = Math.max(1, total);
  // An area attack that misses still deals half damage (p.169), with
  // none of the hit's extra effects.
  if (areaMiss) total = Math.floor(total / 2);

  // Ammo Damage Type override (Chapter 10) — effectiveType itself was
  // already resolved above, before the formula was built.
  const typeLabel = game.i18n.localize(LAST_ARC.damageTypes[effectiveType] ?? effectiveType);

  const flavorParts = [game.i18n.format("LASTARC.RollWeaponDamage", { weapon: weapon.name })];
  if (critical) flavorParts.push(game.i18n.localize("LASTARC.CriticalHit"));
  if (areaMiss && targetActor) flavorParts.push(game.i18n.format("LASTARC.AreaMissHalf", { name: targetActor.name }));
  flavorParts.push(game.i18n.format("LASTARC.DamageTypeLabel", { type: typeLabel }));
  if (ammo?.system.damageType) {
    flavorParts.push(game.i18n.localize("LASTARC.AmmoDamageTypeOverridden"));
  }
  if (bonusDiceLabel) {
    flavorParts.push(game.i18n.localize(bonusDiceLabel));
  }
  if (powerfulCharge) gearNotes.push(`Powerful Charge +${powerfulCharge}`);
  if (mountedCharge && !system.ranged && hasFeature(actor, "Mounted Charge")) gearNotes.push("Mounted Charge");
  gearNotes.push(...taken.sources);
  if (gearNotes.length) flavorParts.push(game.i18n.format("LASTARC.GearSources", { sources: [...new Set(gearNotes)].join(", ") }));

  if (targetActor) {
    // Slayer weapons (dragons, undead, fliers...) and Sarnga while aiming
    // treat the target as weak to their damage.
    const slayer = slayerApplies(weapon, targetActor, { aiming });
    // Mighty Charge: a mounted charge's damage moves the target down the
    // Break Gauge if it beats the Threshold before DR.
    const mightyCharge = mountedCharge && hasFeature(actor, "Mighty Charge");
    const result = await targetActor.applyDamage(total, {
      damageType: effectiveType, ranged: !!system.ranged, forceWeak: !!slayer, thresholdBeforeDR: mightyCharge,
      drIgnore: (counter?.drIgnore ?? 0) + stateDamage.drIgnore + lance.drIgnore, thresholdShift: counter?.thresholdShift ?? 0, ignoreDR,
      area
    });
    // Longinus (charging) and Ragnarok (Cleave): each exploding die moves
    // the target a step down the Break Gauge, but not to the bottom
    // unless the damage beat its Threshold.
    let breakSteps = 0;
    const breakRules = itemRules(weapon, "breakPerExplosion").filter(r => (r.when === "charge" && charging) || (r.when === "cleave" && cleave));
    if (!areaMiss && breakRules.length && exploded > 0 && !result.immune) {
      const current = targetActor.system.breakGauge.value;
      const floor = result.beatsThreshold ? 5 : 4;
      const next = Math.max(current, Math.min(floor, current + exploded));
      if (next !== current) {
        await targetActor.update({ "system.breakGauge.value": next });
        flavorParts.push(game.i18n.format("LASTARC.GearBreakPerExplosion", { item: weapon.name, name: targetActor.name, steps: next - current }));
        breakSteps = next - current;
      }
    }
    // Debilitating Injury (Cutthroat): when Backstab moves the target
    // down the Break Gauge, it moves one more step.
    if (backstab && !result.immune && (result.gaugeShifted || breakSteps > 0) && hasTalent(actor, "Debilitating Injury")) {
      const before = targetActor.system.breakGauge.value;
      await targetActor.shiftBreakGauge(1);
      const moved = targetActor.system.breakGauge.value - before;
      breakSteps += moved;
      if (moved) flavorParts.push(game.i18n.format("LASTARC.TalentExtraBreakStep", { talent: "Debilitating Injury", name: targetActor.name }));
    }
    // Hellblade (Reaver): "With Infernal Strike active, a melee hit that
    // moves the target down the Break Gauge moves it one more step."
    if (!system.ranged && !result.immune && (result.gaugeShifted || breakSteps > 0) && talentState(actor, "infernalStrike") && hasTalent(actor, "Hellblade")) {
      const before = targetActor.system.breakGauge.value;
      await targetActor.shiftBreakGauge(1);
      const moved = targetActor.system.breakGauge.value - before;
      breakSteps += moved;
      if (moved) flavorParts.push(game.i18n.format("LASTARC.TalentExtraBreakStep", { talent: "Hellblade", name: targetActor.name }));
    }
    await recordIncomingDamage(actor, targetActor, result, breakSteps);
    if (result.evasive) flavorParts.push(game.i18n.format("LASTARC.TalentEvasiveHalved", { name: targetActor.name }));
    // Mana Burn (Spellbreaker): "on a hit the target also loses MP equal to half the damage dealt".
    if (manaBurn && !areaMiss && !result.immune && result.damageDealt > 0) {
      const mp = targetActor.system.resources?.mp;
      const lost = mp ? Math.min(mp.value ?? 0, Math.floor(result.damageDealt / 2)) : 0;
      if (lost > 0) await targetActor.update({ "system.resources.mp.value": mp.value - lost });
      flavorParts.push(game.i18n.format("LASTARC.TalentManaBurn", { name: targetActor.name, mp: lost }));
    }
    if (ignoreDR && !result.immune) flavorParts.push(game.i18n.format("LASTARC.TalentOpeningShot", { name: targetActor.name }));
    // Lacerate (Cutthroat): a Backstab that beat Ref and Fort bleeds on.
    if (lacerate && backstab && !areaMiss && !result.immune && result.damageDealt > 0) {
      const note = await applyLacerate(actor, targetActor, result.damageDealt);
      if (note) flavorParts.push(note);
    }
    // Lancet (Dragoon): once per encounter, heal the target's Vit score.
    if (!result.immune && !areaMiss) {
      const lancet = await offerLancet(actor, weapon, targetActor, result.damageDealt);
      if (lancet) flavorParts.push(lancet);
    }
    if (result.immune) {
      flavorParts.push(game.i18n.format("LASTARC.DamageImmune", { name: targetActor.name, type: typeLabel }));
    } else {
      flavorParts.push(game.i18n.format("LASTARC.DamageApplied", {
        name: targetActor.name,
        dealt: result.damageDealt,
        dr: result.damageReduction,
        hpAfter: result.hpAfter,
        hpMax: targetActor.system.resources.hp.max
      }));
      if (result.absorbedByTemp > 0) {
        flavorParts.push(game.i18n.format("LASTARC.DamageAbsorbedByTemp", { name: targetActor.name, amount: result.absorbedByTemp }));
      }
      if (result.affinity === "resistant") {
        flavorParts.push(game.i18n.format("LASTARC.DamageResistant", { name: targetActor.name, type: typeLabel }));
      } else if (result.affinity === "weak") {
        flavorParts.push(game.i18n.format("LASTARC.DamageWeakness", { name: targetActor.name, type: typeLabel }));
      }
      if (result.gaugeShifted) {
        flavorParts.push(game.i18n.format("LASTARC.BreakThresholdBeaten", { name: targetActor.name }));
      }
      if (result.lethalRisk) {
        flavorParts.push(game.i18n.format("LASTARC.LethalRiskWarning", { name: targetActor.name }));
      }
      const disrupted = counterattack ? disruptionNote(targetActor, result) : null;
      if (disrupted) flavorParts.push(disrupted);
    }
  }

  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: flavorParts.join(" — ")
  });

  return roll;
}

/**
 * Roll a Beast's Natural Attack (Chapter 16): "may use their horns,
 * claws, fangs, etc." instead of a weapon — a d20 + the Unarmed weapon
 * skill against the target's Reflex Defence, then (on a hit or crit)
 * damage dice looked up from LAST_ARC.naturalAttackDamage by attack
 * type and the beast's own size, plus its chosen attribute's modifier
 * (Str/Agi by default, or Vit/Mnd/Chr for a Special Attack — Chapter
 * 16: "apply the beast's Vit, Mnd, or Chr modifier to unarmed attack
 * rolls, rather than Str or Agi") and its flat misc bonus. Mirrors
 * rollWeaponAttack/rollWeaponDamage as closely as it can — same as a
 * weapon, this now IS an Item (see data/item-natural-attack.mjs), so a
 * Beast with several natural weapons (Bite + two Claws) rolls each one
 * independently, same as its own weapon list entry. NOTE 7 exploding
 * dice, Concealment, Prone, and LastArcActor#applyDamage (Immunity/
 * Resistance/Weakness, Break Gauge, Incorporeal's half-physical-damage)
 * all apply exactly the same way.
 * @param {Item} naturalAttackItem  A "naturalAttack" type Item, embedded on a Beast actor.
 * @returns {Promise<Roll|null>}
 */
export async function rollNaturalAttack(naturalAttackItem, { skipDialog = false, counterattack = false } = {}) {
  const actor = naturalAttackItem?.actor;
  if (!actor || actor.type !== "beast") return null;
  if (attackBlockedByFightDefensively(actor)) return null;
  // Asleep, petrified, paralysed this turn, or Fear: no attacks at all.
  if (!checkActionLimit(actor, counterattack ? "reaction" : "primary", { counterattack })) return null;

  const attackConfig = naturalAttackItem.system;
  const attackType = attackConfig?.attackType;
  if (!attackType || attackType === "none") {
    ui.notifications?.warn(game.i18n.format("LASTARC.NoNaturalAttackConfigured", { name: actor.name }));
    return null;
  }

  const damageTable = LAST_ARC.naturalAttackDamage[attackType];
  const size = actor.system.details.size;
  // attackMisc: a statblock's own printed attack bonus above Unarmed (Aeons).
  const skill = { total: (actor.system.weaponSkills.unarmed?.total ?? 0) + (attackConfig.attackMisc ?? 0) };

  const extraOptions = [{
    key: "counterattack",
    label: game.i18n.localize("LASTARC.AtkOptCounterattack"),
    hint: game.i18n.format("LASTARC.AtkOptCounterattackLeft", { left: counterattacksRemaining(actor), limit: counterattackLimit(actor) }),
    checked: counterattack
  }];
  const rollOptions = await getRollOptions({ actor, kind: "attack", title: naturalAttackItem.name, isRanged: false, skipDialog, extraOptions });
  if (!rollOptions) return null;
  const isCounter = !!rollOptions.extra?.counterattack;
  if (isCounter && !canCounterattack(actor, { warn: true })) return null;
  const counterTarget = isCounter ? counterattackTargetRules(Array.from(game.user.targets)[0]?.actor ?? null) : { defenceBonus: 0, notes: [] };
  if (isCounter) await spendCounterattack(actor);

  const naturalArgs = {
    actor,
    skillTotal: skill?.total ?? 0,
    modifier: rollOptions.modifier,
    defenceBonus: counterTarget.defenceBonus,
    attackerName: actor.name,
    isRanged: false,
    damageType: attackConfig.damageType || damageTable?.type || "bludgeoning"
  };
  let resolvedNatural = await resolveAttackRoll(naturalArgs);
  const naturalNotes = [];
  // Condemn: the summoner's undead may reroll a miss against the Condemned target.
  if (!hasMisfortune(actor) && await condemnReroll(actor, resolvedNatural.target?.actor ?? null, resolvedNatural.outcome)) {
    const second = await resolveAttackRoll(naturalArgs);
    naturalNotes.push(game.i18n.format("LASTARC.AtkNoteCondemnReroll", { first: resolvedNatural.roll.total, second: second.roll.total }));
    resolvedNatural = second;
  }
  if (resolvedNatural.provoked?.value) naturalNotes.push(game.i18n.format("LASTARC.AtkNoteProvoked", { penalty: resolvedNatural.provoked.value, sources: resolvedNatural.provoked.sources.join(", ") }));
  const { roll, outcome, targetDefence, target, concealmentPenalty, cover } = resolvedNatural;

  const label = naturalAttackItem.name || game.i18n.localize(LAST_ARC.naturalAttackTypes[attackType] ?? attackType);
  const lines = [`<div class="last-arc-attack">`];
  lines.push(`<strong>${actor.name}</strong> — ${label}`);
  if (target) {
    lines.push(`<div class="attack-target">${game.i18n.format("LASTARC.AttackVsTarget", {
      target: target.name,
      defence: targetDefence
    })}</div>`);
  }
  if (concealmentPenalty) {
    lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.ConcealmentPenaltyApplied", { penalty: concealmentPenalty })}</div>`);
  }
  if (target) lines.push(coverNoteHtml(cover, target.name));
  if (isCounter) lines.push(rollOptionNotesHtml({ notes: [counterattackNote(actor), ...counterTarget.notes] }));
  if (naturalNotes.length) lines.push(rollOptionNotesHtml({ notes: naturalNotes }));

  const outcomeLabels = {
    critical: "LASTARC.OutcomeCriticalHit",
    fumble: "LASTARC.OutcomeFumble",
    hit: "LASTARC.OutcomeHit",
    miss: "LASTARC.OutcomeMiss",
    unknown: "LASTARC.OutcomeNoTarget"
  };
  lines.push(`<div class="attack-outcome outcome-${outcome}">${game.i18n.localize(outcomeLabels[outcome])}</div>`);
  lines.push(`</div>`);

  await postD20Roll(roll, { actor, flavor: lines.join("") });
  await playItemAnimation(naturalAttackItem, target);

  if (outcome === "critical" || outcome === "hit") {
    let attrKey = attackConfig.damageAttribute || "str";
    // Incorporeal (Chapter 16 Additional Trait): "may use their Agi in
    // place of Str to calculate unarmed attack and damage rolls, if
    // higher" — only relevant to a plain Str-based natural attack, not
    // a Special Attack already using Vit/Mnd/Chr.
    if (attrKey === "str" && isIncorporeal(actor)
      && (actor.system.attributes.agi?.mod ?? -Infinity) > (actor.system.attributes.str?.mod ?? 0)) {
      attrKey = "agi";
    }
    const attrMod = actor.system.attributes[attrKey]?.mod ?? 0;
    const count = Math.max(1, attackConfig.count || 1);
    const baseDie = attackConfig.damageFormula || damageTable?.bySize?.[size] || "1";
    const formula = count > 1 ? `${count} * (${baseDie})` : baseDie;
    const damageType = attackConfig.damageType || damageTable?.type || "bludgeoning";
    // The target's own gear: Daemon Shield (+1 die), Shielded Armour (no explosions).
    const taken = damageTakenRules(target?.actor ?? null, damageType);
    // Focus Aggression (the summoner's Evoker talent): +1 damage die.
    const extraDice = taken.dice + (actor.getFlag(game.system.id, "focusAggression") ? 1 : 0);
    const takenFormula = extraDice ? `${formula} + ${extraDice}d${primaryDieFaces(formula) ?? 6}` : formula;

    // Massacre: an undead summon against its summoner's Condemned target.
    const massacre = condemnedFor(actor, target?.actor ?? null)?.massacre ?? false;
    const { roll: damageRoll, total } = await rollExplodingDamage(
      `${takenFormula} + @attrMod + @misc`,
      { attrMod, misc: attackConfig.misc ?? 0 },
      { actor, explodeExtraDice: (massacre ? 2 : 1) + taken.explodeShift, flavor: game.i18n.format("LASTARC.ExplodingDiceFor", { name: label }) }
    );

    const typeLabel = game.i18n.localize(LAST_ARC.damageTypes[damageType] ?? damageType);
    const damageFlavor = [game.i18n.format("LASTARC.RollWeaponDamage", { weapon: label })];
    if (massacre) damageFlavor.push(game.i18n.format("LASTARC.GearSources", { sources: "Massacre" }));
    damageFlavor.push(game.i18n.format("LASTARC.DamageTypeLabel", { type: typeLabel }));

    const targetActor = target?.actor ?? null;
    if (targetActor) {
      const result = await targetActor.applyDamage(total, { damageType });
      await recordIncomingDamage(actor, targetActor, result);
      if (result.immune) {
        damageFlavor.push(game.i18n.format("LASTARC.DamageImmune", { name: targetActor.name, type: typeLabel }));
      } else {
        damageFlavor.push(game.i18n.format("LASTARC.DamageApplied", {
          name: targetActor.name,
          dealt: result.damageDealt,
          dr: result.damageReduction,
          hpAfter: result.hpAfter,
          hpMax: targetActor.system.resources.hp.max
        }));
        if (result.absorbedByTemp > 0) {
          damageFlavor.push(game.i18n.format("LASTARC.DamageAbsorbedByTemp", { name: targetActor.name, amount: result.absorbedByTemp }));
        }
        if (result.affinity === "resistant") {
          damageFlavor.push(game.i18n.format("LASTARC.DamageResistant", { name: targetActor.name, type: typeLabel }));
        } else if (result.affinity === "weak") {
          damageFlavor.push(game.i18n.format("LASTARC.DamageWeakness", { name: targetActor.name, type: typeLabel }));
        }
        if (result.gaugeShifted) {
          damageFlavor.push(game.i18n.format("LASTARC.BreakThresholdBeaten", { name: targetActor.name }));
        }
        if (result.lethalRisk) {
          damageFlavor.push(game.i18n.format("LASTARC.LethalRiskWarning", { name: targetActor.name }));
        }
        const disrupted = isCounter ? disruptionNote(targetActor, result) : null;
        if (disrupted) damageFlavor.push(disrupted);
      }
    }

    await damageRoll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor }),
      flavor: damageFlavor.join(" — ")
    });
  }

  return roll;
}

/**
 * Roll an "artillery" item's attack (Chapter 11, p.174) — one of a
 * "vehicle" actor's mounted Gun Deck/Forward Guns weapons. Opens a small
 * Dialog first to gather the two things the book's own text can't be
 * read off the item/actor alone:
 *  - How many size categories smaller the target is than this vessel
 *    ("Attack rolls made against any target that is 2 or more size
 *    categories smaller... suffer a -5 penalty, as well as an
 *    additional -5 for each additional size category smaller" — a
 *    Swivel Gun's reducedSizePenalty instead uses -2 per step).
 *  - Broadside: fires every copy of this SAME item at once ("the
 *    damage from any successful attacks made by that gun deck are
 *    combined for the sake of overcoming DR and threshold") — a
 *    simplification of the book's real Broadside action (which combines
 *    EVERY item on a whole gun deck, potentially several different
 *    artillery pieces); this system has no cross-item grouping to know
 *    which items share a deck beyond their own gunDeck/facing fields,
 *    so Broadside here only ever combines one item's own `count` copies
 *    with themselves. Attack Run/Ram/Boarding Action stay entirely
 *    GM-narrated (Chapter 11's own action-economy text), same as this
 *    system's other un-automatable special actions.
 *
 * Damage has no attribute modifier ("Artillery pieces have no attribute
 * damage modifier, but otherwise gain 1/2 your level to damage") —
 * `vehicle.system.details.gunnerLevel` stands in for "your level" here,
 * since a vehicle isn't crewed by one fixed Actor this system can read
 * a real level off; see actor-vehicle.mjs's own comment on that field.
 *
 * If the current target is itself a "vehicle" actor, its flat Ref
 * Defence (or reflexFlatFooted, if system.defences.pilotAtHelm is off)
 * is used directly as a fixedDefence override — vehicles store their
 * Defences as flat entered totals rather than the {total} shape every
 * other attack roll in this system already expects off a character/
 * NPC/beast target (see actor-vehicle.mjs), so resolveAttackRoll's own
 * generic auto-detection is bypassed here rather than reading it wrong.
 *
 * @param {Item} artilleryItem  The "artillery" Item being fired.
 * @returns {Promise<Roll|null>}  The attack roll, or null if cancelled/misconfigured.
 */
export async function rollArtilleryAttack(artilleryItem) {
  const actor = artilleryItem?.actor;
  if (!actor || actor.type !== "vehicle") return null;

  const config = artilleryItem.system;
  const crewQualityKey = actor.system.details.crewQuality;
  const crewQuality = LAST_ARC.crewQuality[crewQualityKey] ?? LAST_ARC.crewQuality.standard;

  let dialogResult;
  try {
    dialogResult = await foundry.applications.api.DialogV2.prompt({
      window: { title: game.i18n.format("LASTARC.ArtilleryAttackDialogTitle", { name: artilleryItem.name }) },
      content: `
        <div class="form-group">
          <label>${game.i18n.localize("LASTARC.TargetSizeCategoriesSmaller")}</label>
          <input type="number" name="sizeCategoriesSmaller" value="0" min="0" step="1">
        </div>
        <div class="form-group">
          <label><input type="checkbox" name="broadside" ${config.count > 1 ? "" : "disabled"}> ${game.i18n.localize("LASTARC.Broadside")}</label>
        </div>
      `,
      ok: {
        label: game.i18n.localize("LASTARC.RollArtilleryAttack"),
        callback: (evt, button) => ({
          sizeCategoriesSmaller: Math.max(0, parseInt(button.form.elements.sizeCategoriesSmaller.value, 10) || 0),
          broadside: button.form.elements.broadside.checked
        })
      }
    });
  } catch (err) {
    // Dialog dismissed/cancelled.
    return null;
  }
  if (!dialogResult) return null;
  const { sizeCategoriesSmaller, broadside } = dialogResult;

  const sizePenaltyStep = config.reducedSizePenalty ? 2 : 5;
  const sizePenalty = sizeCategoriesSmaller >= 2 ? -sizePenaltyStep * (sizeCategoriesSmaller - 1) : 0;

  // A Bombard "targets all creatures in a 2x2 square in standard scale —
  // this is an area attack": place that area on the scene and roll once
  // against every token inside it, the same way an area Volley does.
  // Cancelling the placement cancels the attack. With no scene to draw
  // on, falls back to the user's selected targets.
  const isArea = !!config.isAreaAttack;
  let targets = Array.from(game.user.targets);
  if (isArea && canvas?.ready && canvas.scene) {
    const placed = await placeSquareAreaTemplate(artilleryItem, { width: 2, height: 2 });
    if (!placed) return null;
    targets = placed.targeted;
    if (!targets.length) ui.notifications?.warn(game.i18n.format("LASTARC.AreaNoTargets", { name: artilleryItem.name }));
  }
  if (!isArea) targets = targets.slice(0, 1);

  // A vehicle target is hit against its helm-dependent Ref (Chapter 15).
  const vehicleDefence = (targetActor) => (targetActor?.type === "vehicle"
    ? (targetActor.system.defences.pilotAtHelm ? targetActor.system.defences.reflex.total : targetActor.system.defences.reflexFlatFooted)
    : null);

  const modifier = sizePenalty + crewQuality.attack + (config.attackMisc ?? 0);

  // Area attacks can't crit (the same rule as Volley).
  const critThreshold = isArea ? 21 : 20;
  const { roll, outcome, targetDefence, target: resolvedTarget, concealmentPenalty, cover: artilleryCover } = await resolveAttackRoll({
    actor,
    skillTotal: 0,
    modifier,
    fixedDefence: vehicleDefence(targets[0]?.actor),
    attackerName: actor.name,
    isRanged: true,
    critThreshold,
    targetToken: targets[0] ?? null,
    isArea
  });

  const results = [{ target: resolvedTarget, targetDefence, outcome }];
  for (const t of targets.slice(1)) {
    const fixed = vehicleDefence(t.actor);
    if (fixed === null) {
      results.push(await resolveExtraTarget(t, roll, { actor, isRanged: true, critThreshold, attackerName: actor.name, isArea }));
    } else {
      const natural = roll.dice[0]?.total ?? null;
      const hit = natural === 1 ? "fumble" : (roll.total >= fixed ? "hit" : "miss");
      results.push({ target: t, targetDefence: fixed, outcome: hit });
    }
  }

  const lines = [`<div class="last-arc-attack">`];
  lines.push(`<strong>${actor.name}</strong> — ${artilleryItem.name}${broadside ? ` (${game.i18n.localize("LASTARC.Broadside")})` : ""}`);
  if (sizePenalty) lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.ArtillerySizePenaltyApplied", { penalty: sizePenalty })}</div>`);
  if (resolvedTarget) lines.push(coverNoteHtml(artilleryCover, resolvedTarget.name));
  if (resolvedTarget) {
    lines.push(`<div class="attack-target">${game.i18n.format("LASTARC.AttackVsTarget", {
      target: resolvedTarget.name,
      defence: targetDefence
    })}</div>`);
  }
  if (concealmentPenalty) {
    lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.ConcealmentPenaltyApplied", { penalty: concealmentPenalty })}</div>`);
  }

  const outcomeLabels = {
    critical: "LASTARC.OutcomeCriticalHit",
    fumble: "LASTARC.OutcomeFumble",
    hit: "LASTARC.OutcomeHit",
    miss: "LASTARC.OutcomeMiss",
    unknown: "LASTARC.OutcomeNoTarget"
  };
  lines.push(`<div class="attack-outcome outcome-${outcome}">${game.i18n.localize(outcomeLabels[outcome])}</div>`);
  for (const r of results.slice(1)) {
    lines.push(`<div class="attack-target">${game.i18n.format("LASTARC.AtkExtraTarget", {
      target: r.target.name, defence: r.targetDefence ?? "?", outcome: game.i18n.localize(outcomeLabels[r.outcome])
    })}</div>`);
  }
  if (results.length > 1) lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.AreaTargetsResolved", { count: results.length })}</div>`);
  lines.push(`</div>`);

  await postD20Roll(roll, { actor, flavor: lines.join("") });
  await playItemAnimation(artilleryItem, resolvedTarget);

  const hits = results.filter(r => r.outcome === "critical" || r.outcome === "hit");
  // An area attack that misses still deals half damage (none behind
  // improved cover or with Evasive), p.169.
  const areaMisses = isArea
    ? results.filter(r => r.outcome === "miss" && r.target?.actor && !areaMissNoDamage(r.target.actor))
    : [];
  if (hits.length || areaMisses.length) {
    const count = Math.max(1, config.count || 1);
    const baseFormula = config.damage || "1d6";
    const formula = (broadside && count > 1) ? `${count} * (${baseFormula})` : baseFormula;
    const gunnerBonus = Math.floor((actor.system.details.gunnerLevel ?? 0) / 2);

    // One damage roll, applied to every creature the attack hit.
    const { roll: damageRoll, total } = await rollExplodingDamage(
      `${formula} + @damageMod + @gunnerBonus + @misc`,
      { damageMod: crewQuality.damage, gunnerBonus, misc: config.damageMisc ?? 0 },
      { actor, flavor: game.i18n.format("LASTARC.ExplodingDiceFor", { name: artilleryItem.name }) }
    );

    const damageType = config.damageType || "bludgeoning";
    const typeLabel = game.i18n.localize(LAST_ARC.damageTypes[damageType] ?? damageType);
    const damageFlavor = [game.i18n.format("LASTARC.RollWeaponDamage", { weapon: artilleryItem.name })];
    damageFlavor.push(game.i18n.format("LASTARC.DamageTypeLabel", { type: typeLabel }));

    for (const r of [...hits, ...areaMisses]) {
      const targetActor = r.target?.actor;
      if (!targetActor) continue;
      const half = areaMisses.includes(r);
      // Swarms, Packs and Hordes (Chapter 16): "+2 dice of damage from
      // area attacks" (+4 for a Horde), rolled for that target alone.
      let dealtTotal = total;
      const swarmDice = isArea ? (targetActor.system?.swarmAreaDamageDiceBonus ?? 0) : 0;
      if (swarmDice > 0) {
        const faces = primaryDieFaces(baseFormula) ?? 6;
        const extraRoll = await rollExplodingDamage(`${swarmDice}d${faces}`, {}, { actor, flavor: game.i18n.format("LASTARC.ExplodingDiceFor", { name: artilleryItem.name }) });
        dealtTotal += extraRoll.total;
        damageFlavor.push(game.i18n.format("LASTARC.AreaExtraDice", { name: targetActor.name, dice: `${swarmDice}d${faces}`, roll: extraRoll.total }));
      }
      if (half) {
        dealtTotal = Math.floor(dealtTotal / 2);
        damageFlavor.push(game.i18n.format("LASTARC.AreaMissHalf", { name: targetActor.name }));
      }
      const result = await targetActor.applyDamage(dealtTotal, { damageType, area: isArea });
      if (result.evasive) damageFlavor.push(game.i18n.format("LASTARC.TalentEvasiveHalved", { name: targetActor.name }));
      if (result.immune) {
        damageFlavor.push(game.i18n.format("LASTARC.DamageImmune", { name: targetActor.name, type: typeLabel }));
        continue;
      }
      damageFlavor.push(game.i18n.format("LASTARC.DamageApplied", {
        name: targetActor.name,
        dealt: result.damageDealt,
        dr: result.damageReduction,
        hpAfter: result.hpAfter,
        hpMax: targetActor.system.resources.hp.max
      }));
      if (result.gaugeShifted) {
        damageFlavor.push(game.i18n.format("LASTARC.BreakThresholdBeaten", { name: targetActor.name }));
      }
      if (result.lethalRisk) {
        damageFlavor.push(game.i18n.format("LASTARC.LethalRiskWarning", { name: targetActor.name }));
      }
    }

    await damageRoll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor }),
      flavor: damageFlavor.join(" — ")
    });
  }

  return roll;
}

/**
 * Resolve a weapon attack: roll 1d20 + weapon skill, compare against the
 * user's targeted token's Reflex Defence, and automatically roll damage
 * on a hit. Handles automatic hits/misses and ranged critical hits
 * (Chapter 10: Combat Statistics).
 *
 * If this weapon has a magazine (capacity > 0 — crossbows, firearms),
 * fires from its loaded batch, refusing if empty (Reload/Load first).
 * Otherwise, if a specific Ammunition was picked from the per-shot
 * dropdown (bows), fires that, consuming one unit of it. Weapons with no
 * accepted ammo types configured skip ammo tracking entirely.
 *
 * @param {Item} weapon  The weapon Item being used.
 * @param {object} [options]
 * @param {string|null} [options.ammoUuid]  UUID of the Ammunition item selected for this shot (ignored for capacity weapons, which use their loaded ammo instead).
 * @param {boolean} [options.skipDialog]  Skip the Roll Options dialog and use its defaults (shift-click).
 * @returns {Promise<Roll>}  The attack roll.
 */
export async function rollWeaponAttack(weapon, { ammoUuid = null, skipDialog = false, counterattack = false, counterTalent = null, flatFootedTarget = false } = {}) {
  const actor = weapon.actor;
  if (!actor) return null;
  if (attackBlockedByFightDefensively(actor)) return null;
  // Asleep, petrified, paralysed this turn, or Fear: no attacks at all.
  if (!checkActionLimit(actor, counterattack ? "reaction" : "primary", { counterattack })) return null;

  let ammo = null;
  if (weapon.system.capacity > 0) {
    if (weapon.system.loadedCount <= 0) {
      ui.notifications?.warn(game.i18n.format("LASTARC.WeaponEmpty", { name: weapon.name }));
      return null;
    }
    ammo = weapon.system.loadedAmmo;
  } else if (ammoUuid) {
    ammo = fromUuidSync(ammoUuid);
    if (ammo && (ammo.system.quantity ?? 0) <= 0) {
      ui.notifications?.warn(game.i18n.format("LASTARC.NoAmmoAvailable", { name: ammo.name }));
      return null;
    }
  }

  const skillKey = weapon.system.skill;
  const skill = actor.system.weaponSkills[skillKey];

  // Severed Arm (Chapter 10, p.164): "can't use 2-handed weapons".
  if (skillKey === "twoHanded" && (actor.system.injuries?.severedArm ?? 0) > 0) {
    ui.notifications?.warn(game.i18n.format("LASTARC.InjuryNoTwoHanded", { name: actor.name, weapon: weapon.name }));
    return null;
  }

  // Weapon Category proficiency (Chapter 7) — a separate, finer-grained
  // layer from the broad Weapon Skill above: stacks its own flat
  // nonProficientWeaponPenalty on top when the wielder hasn't taken the
  // matching "Weapon Proficiency (<category>)" technick (see
  // LastArcActor#_prepareCharacterData's weaponCategoryProficiencies).
  const categoryProficiency = actor.system.weaponCategoryProficiencies?.[weapon.system.category];
  const categoryPenalty = categoryProficiency && !categoryProficiency.effectiveProficient
    ? LAST_ARC.nonProficientWeaponPenalty
    : 0;

  // Two-Weapon Fighting (Chapter 6): only while the player has flipped
  // on the actor's per-turn "Dual Wielding" toggle — see
  // actor-character.mjs's dualWielding field for why this stays manual.
  const dualWieldPenalty = actor.system.dualWielding ? (actor.system.dualWieldPenalty ?? 0) : 0;

  const ranged = !!weapon.system.ranged;
  let targets = Array.from(game.user.targets);
  let firstTarget = targets[0] ?? null;
  const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);
  const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

  // ----- Attack options this weapon and actor can use (Chapter 6/10) -----
  // Charge: +2 to hit (+2 more with Powerful Charge), -2 Ref until your
  // next turn. Fight Defensively: -5 to hit (War-Door: -2) for +2 Ref
  // (+5 trained in Acrobatics). Cleave and Volley roll once against
  // every selected target. Rapid Shot: -2 (-5 under 13 Str) for +1 die.
  const chargeBonus = 2 + (hasFeature(actor, "Powerful Charge") ? 2 : 0);
  const fightDefRules = wornRules(actor, "fightDefensively");
  const fightDefPenalty = fightDefRules.length ? Math.max(...fightDefRules.map(r => Number(r.value) || 0)) : -5;
  const fightDefRef = actor.system.skills?.acrobatics?.trained ? 5 : 2;
  const rapidShotPenalty = (actor.system.attributes?.str?.total ?? 10) >= 13 ? -2 : -5;
  const volleyPenalty = stepPenalty(hasFeature(actor, "Volley II") ? -2 : -5, itemRuleSum(weapon, "volleyStep"));
  const ammoSaver = itemRules(weapon, "ammoSaver")[0] ?? null;
  // Comitatus: "When using the Volley talent, you may target a 2x4 area,
  // rather than the normal 2x2."
  const volleyAreaRule = itemRules(weapon, "volleyArea")[0] ?? null;
  const canUnseat = !ranged && weapon.system.category === "polearms" && hasFeature(actor, "Unseat");
  const rapidStrikePenalty = (actor.system.attributes?.agi?.total ?? 10) >= 13 ? -2 : -5;
  const powerAttackActive = !!actor.getFlag(game.system.id, "powerAttack");
  // Mighty Strikes: -1/+1, rising by 1 at 4th level and every 4 levels (max 5).
  const mightyStrikesMax = Math.min(5, 1 + Math.floor((actor.system.details?.level ?? 1) / 4));
  const unseatAnyAttack = itemRules(weapon, "unseatAnyAttack").length > 0;

  const extraOptions = [];
  if (!ranged) {
    const mountedGear = [
      ...itemRules(weapon, "chargeDice"), ...itemRules(weapon, "chargeDieSize"),
      ...itemRules(weapon, "breakPerExplosion").filter(r => r.when === "charge")
    ].map(r => r.source);
    if (actor.system.mounted && hasFeature(actor, "Mounted Charge")) mountedGear.push("Mounted Charge");
    extraOptions.push({
      key: "charge",
      label: i18n("LASTARC.AtkOptCharge", { bonus: signed(chargeBonus) }),
      hint: mountedGear.length ? i18n("LASTARC.AtkOptChargeGear", { sources: [...new Set(mountedGear)].join(", ") }) : ""
    });
    if (hasFeature(actor, "Cleave")) extraOptions.push({ key: "cleave", label: i18n("LASTARC.AtkOptCleave") });
    // Whirlwind Attack: Cleave against every creature adjacent to you, or
    // (reach weapon) every creature 2 squares away.
    if (hasFeature(actor, "Whirlwind Attack")) {
      extraOptions.push({ key: "whirlwind", label: i18n("LASTARC.AtkOptWhirlwind") });
      if (weaponReach(weapon) >= 2) extraOptions.push({ key: "whirlwindReach", label: i18n("LASTARC.AtkOptWhirlwindReach") });
    }
    // Rapid Strike: -2 to hit (-5 under 13 Agi) for +1 damage die.
    if (hasFeature(actor, "Rapid Strike")) extraOptions.push({ key: "rapidStrike", label: i18n("LASTARC.AtkOptRapidStrike", { penalty: signed(rapidStrikePenalty) }) });
    // Power Attack: two minor actions for +1 die on melee attacks until the end of the turn.
    if (hasFeature(actor, "Power Attack")) {
      extraOptions.push(powerAttackActive
        ? { key: "powerAttack", label: i18n("LASTARC.AtkOptPowerAttackActive"), checked: true }
        : { key: "powerAttack", label: i18n("LASTARC.AtkOptPowerAttack") });
    }
    // Mighty Strikes: up to -N to hit for +N damage (+2N two-handed) until your next turn.
    if (hasFeature(actor, "Mighty Strikes")) {
      extraOptions.push({
        key: "mightyStrikes", type: "number", min: 0, max: mightyStrikesMax,
        value: Math.min(mightyStrikesMax, actor.getFlag(game.system.id, "mightyStrikes") ?? 0),
        label: i18n("LASTARC.AtkOptMightyStrikes", { max: mightyStrikesMax }),
        hint: i18n(weapon.system.handedness === "two" ? "LASTARC.AtkOptMightyStrikesTwo" : "LASTARC.AtkOptMightyStrikesHint")
      });
    }
    // Lunge: +1 reach for this attack, -2 Ref until your next turn.
    if (hasFeature(actor, "Lunge")) extraOptions.push({ key: "lunge", label: i18n("LASTARC.AtkOptLunge") });
    // Counterattack (a reaction): "once per turn... a single melee
    // attack". Unarmed counterattacks need Brawler I.
    if (skillKey !== "unarmed" || hasFeature(actor, "Brawler I")) {
      const hints = [i18n("LASTARC.AtkOptCounterattackLeft", { left: counterattacksRemaining(actor), limit: counterattackLimit(actor) })];
      if (canUnseat && !unseatAnyAttack) hints.push(i18n("LASTARC.AtkOptCounterattackUnseat"));
      extraOptions.push({ key: "counterattack", label: i18n("LASTARC.AtkOptCounterattack"), hint: hints.join(" "), checked: counterattack });
    }
  }
  // Already fighting defensively from the Fight Defensively action (the
  // no-attack +5/+10 Ref): any attack, counterattacks included, drops it
  // to the attacking value (+2/+5) — rolling with this box ticked does that.
  const fightDefNoAttack = !!actor.getFlag(game.system.id, "fightingDefensivelyNoAttack");
  extraOptions.push({
    key: "fightDefensively",
    label: i18n("LASTARC.AtkOptFightDefensively", { penalty: signed(fightDefPenalty), ref: fightDefRef }),
    hint: fightDefNoAttack ? i18n("LASTARC.AtkOptFightDefensivelyAttackedHint", { ref: fightDefRef }) : "",
    checked: !!actor.getFlag(game.system.id, "fightingDefensively")
  });
  // Aiming: Sarnga ("your target is treated as weak"), Deadly Aim (+1
  // die), Focused Shot (reroll the attack, keeping the second result).
  const aimGear = itemRules(weapon, "weakWhenAiming").length > 0;
  const deadlyAim = ranged && hasFeature(actor, "Deadly Aim");
  const focusedShot = ranged && hasFeature(actor, "Focused Shot");
  if (aimGear || deadlyAim || focusedShot) {
    const aimSources = [aimGear ? weapon.name : null, deadlyAim ? "Deadly Aim" : null, focusedShot ? "Focused Shot" : null].filter(Boolean);
    extraOptions.push({ key: "aiming", label: i18n("LASTARC.AtkOptAiming"), hint: aimSources.join(", ") });
  }
  if (ranged && hasFeature(actor, "Rapid Shot")) {
    extraOptions.push({ key: "rapidShot", label: i18n("LASTARC.AtkOptRapidShot", { penalty: signed(rapidShotPenalty) }) });
    if (ammoSaver?.rapidShotMp) extraOptions.push({ key: "saveRapidShot", label: i18n("LASTARC.AtkOptAmmoSaver", { item: weapon.name, mp: ammoSaver.rapidShotMp, option: "Rapid Shot" }) });
  }
  if (ranged && hasFeature(actor, "Volley I")) {
    extraOptions.push({ key: "volley", label: i18n("LASTARC.AtkOptVolley", { penalty: signed(volleyPenalty) }) });
    if (volleyAreaRule) extraOptions.push({ key: "volleyWide", label: i18n("LASTARC.AtkOptVolleyWide", { item: weapon.name, width: volleyAreaRule.width ?? 2, height: volleyAreaRule.height ?? 4 }) });
    if (ammoSaver?.volleyMp) extraOptions.push({ key: "saveVolley", label: i18n("LASTARC.AtkOptAmmoSaver", { item: weapon.name, mp: ammoSaver.volleyMp, option: "Volley" }) });
    // Barrage: Volley on a single square for +2 dice, and it can crit.
    if (hasFeature(actor, "Barrage")) extraOptions.push({ key: "barrage", label: i18n("LASTARC.AtkOptBarrage") });
  }

  // Talent options (helpers/talents.mjs). Backstab and Stab and Grab use
  // the dialog's own Flanking box, which is ticked from token positions.
  // Being undetected or on high ground isn't tracked, so the player says so.
  const hiddenShotTalents = ranged ? ["Deadly Range", "Ambuscade"].filter(n => hasTalent(actor, n)) : [];
  if (hiddenShotTalents.length) extraOptions.push({ key: "hiddenShot", label: i18n("LASTARC.AtkOptHiddenShot"), hint: hiddenShotTalents.join(", ") });
  const canDoubleHand = !ranged && ["one", "light"].includes(weapon.system.handedness) && hasTalent(actor, "Double Hand");
  if (canDoubleHand) extraOptions.push({ key: "doubleHand", label: i18n("LASTARC.AtkOptDoubleHand") });
  // Stab and Grab (Thief): a Light weapon attack on a flanked or flat-footed target, then a free pickpocket.
  const canStabAndGrab = !ranged && skillKey === "lightWeapon" && hasTalent(actor, "Stab and Grab");
  if (canStabAndGrab) {
    const mug = mugThreshold(actor);
    extraOptions.push({ key: "stabAndGrab", label: i18n("LASTARC.AtkOptStabAndGrab"), hint: mug ? i18n("LASTARC.AtkOptStabAndGrabMug", { talent: mug.source, range: mug.threshold }) : "" });
  }
  // Mana Burn: "a melee or thrown attack" — any ranged weapon that isn't a bow or crossbow is thrown.
  const canManaBurn = (!ranged || !isBowOrCrossbow(weapon)) && hasTalent(actor, "Mana Burn");
  if (canManaBurn) extraOptions.push({ key: "manaBurn", label: i18n("LASTARC.AtkOptManaBurn") });

  // Situational modifier and shooting into melee (Chapter 10) come from
  // the Roll Options dialog, which pre-checks "into melee" when an ally
  // of the attacker stands next to the target (or the sheet's Ranged
  // Into Melee toggle is on). Precise Shot makes that penalty 0.
  const rollOptions = await getRollOptions({
    actor,
    kind: "attack",
    title: weapon.name,
    isRanged: ranged,
    skipDialog,
    extraOptions
  });
  if (!rollOptions) return null;
  const opt = rollOptions.extra ?? {};
  const charging = !ranged && !!opt.charge;
  const cleave = !ranged && !!opt.cleave;
  const rapidShot = ranged && !!opt.rapidShot;
  const volley = ranged && !!opt.volley;
  const whirlwind = !ranged && (!!opt.whirlwind || !!opt.whirlwindReach);
  const cleaving = cleave || whirlwind;
  const rapidStrike = !ranged && !!opt.rapidStrike;
  const powerAttack = !ranged && !!opt.powerAttack;
  const mightyStrikes = ranged ? 0 : Math.max(0, Math.min(mightyStrikesMax, Number(opt.mightyStrikes) || 0));
  const lunge = !ranged && !!opt.lunge;
  const aiming = !!opt.aiming;
  const barrage = volley && !!opt.barrage;
  const isCounter = !ranged && !!opt.counterattack;
  const flanked = !ranged && !!rollOptions.flanking;
  const hiddenShot = ranged && !!opt.hiddenShot;
  const doubleHand = canDoubleHand && !!opt.doubleHand;
  const manaBurn = canManaBurn && !!opt.manaBurn;
  const stabAndGrab = canStabAndGrab && !!opt.stabAndGrab;
  // Leaping Lance (Dragoon): a polearm Lunge counts as a mounted charge.
  const leapingLance = leapingLanceApplies(actor, weapon, lunge);
  if ((charging && cleaving) || (rapidShot && volley)) {
    ui.notifications?.warn(i18n("LASTARC.AtkOptionsConflict"));
    return null;
  }
  // Book restrictions: Rapid Strike not while charging or with Power
  // Attack; Lunge not while charging, prone, or on a counterattack;
  // Whirlwind Attack is a way of using Cleave (it counts as one).
  if (rapidStrike && (charging || powerAttack)) { ui.notifications?.warn(i18n("LASTARC.AtkOptRapidStrikeConflict")); return null; }
  if (lunge && (charging || opt.counterattack || actor.statuses?.has("prone"))) { ui.notifications?.warn(i18n("LASTARC.AtkOptLungeConflict")); return null; }
  // Stab and Grab: one target that is flanked, flat-footed, or denied its Agi.
  if (stabAndGrab) {
    if (opt.counterattack || cleaving || charging) { ui.notifications?.warn(i18n("LASTARC.AtkOptStabAndGrabConflict")); return null; }
    if (!stabAndGrabAllowed(firstTarget?.actor ?? null, flanked)) { ui.notifications?.warn(i18n("LASTARC.AtkOptStabAndGrabTarget")); return null; }
    targets = targets.slice(0, 1);
  }
  // A counterattack is one melee attack against one enemy: no charging
  // into it, and no Cleave or Whirlwind Attack.
  if (isCounter) {
    if (charging || cleaving) { ui.notifications?.warn(i18n("LASTARC.AtkOptCounterattackConflict")); return null; }
    if (!canCounterattack(actor, { warn: true })) return null;
    targets = targets.slice(0, 1);
    firstTarget = targets[0] ?? null;
  }

  // Power Attack's two minor actions, spent the first time it's chosen this turn.
  if (powerAttack && !powerAttackActive) {
    const econ = actor.system.actionEconomy ?? {};
    const free = [econ.minorUsed, econ.secondaryUsed, econ.primaryUsed].filter(u => !u).length;
    if (free < 2) { ui.notifications?.warn(i18n("LASTARC.AtkOptPowerAttackNoActions")); return null; }
    await actor.spendAction("minor");
    await actor.spendAction("minor");
    await actor.setFlag(game.system.id, "powerAttack", true);
  }
  if (mightyStrikes !== (actor.getFlag(game.system.id, "mightyStrikes") ?? 0)) await actor.setFlag(game.system.id, "mightyStrikes", mightyStrikes);

  // Whirlwind Attack: every creature adjacent (or 2 squares away with reach).
  if (whirlwind) {
    const me = getActorToken(actor);
    const ring = opt.whirlwindReach ? 2 : 1;
    targets = me && canvas?.ready
      ? canvas.tokens.placeables.filter(t => t !== me && t.actor && !t.document.hidden && Math.round(squaresBetween(me, t)) === ring)
      : [];
    firstTarget = targets[0] ?? null;
    if (!targets.length) { ui.notifications?.warn(i18n("LASTARC.AtkOptWhirlwindNoTargets")); return null; }
  }

  // Ammunition: Rapid Shot uses 2, Volley 5; Pinaka can spend MP to use 1.
  // Twin-Shot: "each attack consumes both bolts".
  const twinShot = itemRules(weapon, "twinShot").length > 0;
  let ammoNeeded = volley ? 5 : ((rapidShot || twinShot) ? 2 : 1);
  let mpSpent = 0;
  if (volley && opt.saveVolley && ammoSaver?.volleyMp) mpSpent = Number(ammoSaver.volleyMp);
  else if (rapidShot && opt.saveRapidShot && ammoSaver?.rapidShotMp) mpSpent = Number(ammoSaver.rapidShotMp);
  if (mpSpent) {
    if ((actor.system.resources.mp.value ?? 0) < mpSpent) {
      ui.notifications?.warn(i18n("LASTARC.NotEnoughMana", { name: weapon.name, cost: mpSpent, current: actor.system.resources.mp.value }));
      return null;
    }
    ammoNeeded = 1;
  }
  if (ammo) {
    const available = weapon.system.capacity > 0 ? weapon.system.loadedCount : (ammo.system.quantity ?? 0);
    if (available < ammoNeeded) {
      ui.notifications?.warn(i18n("LASTARC.NotEnoughAmmo", { name: weapon.name, count: ammoNeeded }));
      return null;
    }
  }
  // Volley (Archer, Chapter 3): "target a 2x2 square area" — an area
  // attack, so place that area on the scene and roll against every token
  // inside it, the same way area spells and performances do (see
  // helpers/area-template.mjs). Barrage narrows it to a single square,
  // and Comitatus may widen it to 2x4. Cancelling the placement cancels
  // the attack before anything is spent. With no scene to draw on, the
  // user's own selected targets are used instead, as before.
  const areaAttack = volley;
  if (areaAttack && canvas?.ready && canvas.scene) {
    const size = barrage ? { width: 1, height: 1 }
      : (opt.volleyWide && volleyAreaRule) ? { width: Number(volleyAreaRule.width) || 2, height: Number(volleyAreaRule.height) || 4 }
        : { width: 2, height: 2 };
    const placed = await placeSquareAreaTemplate(weapon, size);
    if (!placed) return null;
    targets = placed.targeted;
    firstTarget = targets[0] ?? null;
    if (!targets.length) ui.notifications?.warn(i18n("LASTARC.AreaNoTargets", { name: weapon.name }));
  }

  if (mpSpent) await actor.update({ "system.resources.mp.value": actor.system.resources.mp.value - mpSpent });

  // Attacking from a threatened square provokes with a ranged weapon
  // (Safe Shot: not with bows and crossbows) or unarmed (Brawler I: no
  // longer provokes). A counterattack itself never provokes.
  if (!isCounter) {
    const safeShot = ranged && ["bows", "crossbows"].includes(weapon.system.category) && hasFeature(actor, "Safe Shot");
    if (ranged && !safeShot) {
      await promptForActor(actor, i18n("LASTARC.CounterattackReasonRanged", { name: actor.name, weapon: weapon.name }));
    } else if (!ranged && skillKey === "unarmed" && !hasFeature(actor, "Brawler I")) {
      await promptForActor(actor, i18n("LASTARC.CounterattackReasonUnarmed", { name: actor.name }));
    }
  }

  const notes = [];
  let optionModifier = 0;
  if (charging) { optionModifier += chargeBonus; notes.push(i18n("LASTARC.AtkNoteCharge", { bonus: signed(chargeBonus) })); }
  if (opt.fightDefensively) {
    optionModifier += fightDefPenalty;
    notes.push(i18n("LASTARC.AtkNoteFightDefensively", { penalty: signed(fightDefPenalty), ref: fightDefRef }));
    if (fightDefNoAttack) notes.push(i18n("LASTARC.AtkNoteFightDefensivelyAttacked", { ref: fightDefRef }));
  }
  if (rapidShot) { optionModifier += rapidShotPenalty; notes.push(i18n("LASTARC.AtkNoteRapidShot", { penalty: signed(rapidShotPenalty) })); }
  if (volley) { optionModifier += volleyPenalty; notes.push(i18n("LASTARC.AtkNoteVolley", { penalty: signed(volleyPenalty) })); }
  if (volley && opt.volleyWide && volleyAreaRule && !barrage) notes.push(i18n("LASTARC.AtkNoteVolleyWide", { item: weapon.name, width: volleyAreaRule.width ?? 2, height: volleyAreaRule.height ?? 4 }));
  if (cleaving) notes.push(i18n(whirlwind ? "LASTARC.AtkNoteWhirlwind" : "LASTARC.AtkNoteCleave"));
  if (rapidStrike) { optionModifier += rapidStrikePenalty; notes.push(i18n("LASTARC.AtkNoteRapidStrike", { penalty: signed(rapidStrikePenalty) })); }
  if (powerAttack) notes.push(i18n("LASTARC.AtkNotePowerAttack"));
  if (mightyStrikes) {
    optionModifier -= mightyStrikes;
    notes.push(i18n("LASTARC.AtkNoteMightyStrikes", { penalty: signed(-mightyStrikes), bonus: signed(mightyStrikes * (weapon.system.handedness === "two" ? 2 : 1)) }));
  }
  if (lunge) notes.push(i18n("LASTARC.AtkNoteLunge"));
  // Leaping Lance: the mounted charge's +2 to hit (more with Powerful Charge).
  if (leapingLance) { optionModifier += chargeBonus; notes.push(i18n("LASTARC.AtkNoteLeapingLance", { bonus: signed(chargeBonus) })); }
  if (stabAndGrab) notes.push(i18n("LASTARC.AtkNoteStabAndGrab"));
  // Mana Burn: "Take -5 on a melee or thrown attack".
  if (manaBurn) { optionModifier -= 5; notes.push(i18n("LASTARC.AtkNoteManaBurn")); }
  if (doubleHand) notes.push(i18n("LASTARC.AtkNoteDoubleHand"));
  if (hiddenShot) notes.push(i18n("LASTARC.AtkNoteHiddenShot"));
  if (flanked) notes.push(i18n("LASTARC.AtkNoteFlanked"));
  if (aiming) notes.push(i18n("LASTARC.AtkNoteAiming") + (deadlyAim && !rapidShot ? ` ${i18n("LASTARC.AtkNoteDeadlyAim")}` : ""));
  if (barrage) notes.push(i18n("LASTARC.AtkNoteBarrage"));
  if (mpSpent) notes.push(i18n("LASTARC.AtkNoteMpSpent", { item: weapon.name, mp: mpSpent }));
  const counterTarget = isCounter ? counterattackTargetRules(firstTarget?.actor ?? null) : { defenceBonus: 0, notes: [] };
  if (isCounter) {
    await spendCounterattack(actor);
    notes.push(counterattackNote(actor), ...counterTarget.notes);
    // A counterattack a talent grants (Riposte, Inquartata, Strikeback...).
    if (counterTalent) notes.push(i18n("LASTARC.AtkNoteCounterTalent", { talent: counterTalent }));
  }
  // Inquartata: the counterattack treats its target as flat-footed (no Agi bonus to Ref).
  if (isCounter && flatFootedTarget && firstTarget?.actor) {
    const agi = Math.max(0, firstTarget.actor.system.defences?.reflex?.attrMod ?? 0);
    counterTarget.defenceBonus -= agi;
    notes.push(i18n("LASTARC.AtkNoteFlatFootedTarget", { name: firstTarget.name, value: agi }));
  }

  // Mounted Archery (Chapter 6) — only for ranged weapons, only while
  // the actor's "mounted" toggle is on (see actor-character.mjs). A bow
  // built for mounted combat (Recurve Bow) improves it a step.
  let mountedPenalty = (ranged && actor.system.mounted) ? (actor.system.mountedRangedPenalty ?? 0) : 0;
  mountedPenalty = stepPenalty(mountedPenalty, itemRuleSum(weapon, "mountedRangedStep"));
  if (mountedPenalty) notes.push(i18n("LASTARC.AtkNoteMounted", { penalty: signed(mountedPenalty) }));
  // Reach Weapons & Mounts (p.170): a size gap between a mount and the
  // creature on the other end of a melee attack (helpers/riding.mjs).
  const mountedSize = (!ranged && firstTarget?.actor) ? mountedSizePenalty(actor, firstTarget.actor, weapon).penalty : 0;
  if (mountedSize) notes.push(i18n("LASTARC.AtkNoteMountedSize", { penalty: signed(mountedSize) }));

  // A reach weapon against an adjacent target: -5, -2 with Pole Fighter,
  // a step better again with Brandestoc.
  let reachPenalty = 0;
  const attackerToken = getActorToken(actor);
  if (!ranged && firstTarget && attackerToken && weaponReach(weapon) >= 2 && squaresBetween(attackerToken, firstTarget) <= 1) {
    reachPenalty = stepPenalty(hasFeature(actor, "Pole Fighter") ? -2 : -5, itemRuleSum(weapon, "reachAdjacentStep"));
    if (reachPenalty) notes.push(i18n("LASTARC.AtkNoteReachAdjacent", { penalty: signed(reachPenalty) }));
  }

  // Range increments (p.103): -2 / -5 / -10 past point-blank range, by
  // the weapon's size (helpers/cover-range.mjs). Farshot steps it down.
  const range = (ranged && firstTarget && attackerToken) ? rangePenalty(actor, weapon, attackerToken, firstTarget) : null;
  if (range && (range.penalty || range.beyond || range.farshot)) {
    notes.push(i18n(range.beyond ? "LASTARC.AtkNoteRangeBeyond" : "LASTARC.AtkNoteRange", {
      penalty: signed(range.penalty), distance: range.distance, band: i18n(`LASTARC.RangeBand_${range.band}`)
    }) + (range.farshot ? " (Farshot)" : ""));
  }

  // Appleshot: each non-critical hit on the same target widens its crit
  // range against that target by 1, until a crit or a new target.
  const stacking = itemRuleSum(weapon, "stackingCrit");
  const appleshot = stacking ? (weapon.getFlag(game.system.id, "stackingCrit") ?? null) : null;
  const firstTargetId = firstTarget?.document?.uuid ?? null;
  const stackBonus = (appleshot && firstTargetId && appleshot.targetId === firstTargetId) ? (appleshot.bonus ?? 0) : 0;
  // Volley is an area attack, which can't crit.
  // Deadly Range and Eagle Eye Shot: ranged crits on 19-20.
  const talentCrit = talentCritThreshold(actor, { ranged, hidden: hiddenShot, aiming });
  // Frenzy, Effusion and the Flourishes widen the melee combo range.
  if (!ranged) {
    const combo = talentComboThreshold(actor, weapon);
    if (combo.threshold < talentCrit.threshold) talentCrit.threshold = combo.threshold;
    talentCrit.sources.push(...combo.sources);
    // Mug I/II: Stab and Grab combos on 19-20 / 18-20.
    const mug = stabAndGrab ? mugThreshold(actor) : null;
    if (mug) { talentCrit.threshold = Math.min(talentCrit.threshold, mug.threshold); talentCrit.sources.push(mug.source); }
  }
  const threshold = (volley && !barrage) ? 21 : Math.max(2, Math.min(critThreshold(actor, { ranged, weapon, ammo }), talentCrit.threshold) - stackBonus);
  if (talentCrit.sources.length && !(volley && !barrage)) notes.push(i18n("LASTARC.AtkNoteTalentCrit", { sources: talentCrit.sources.join(", "), range: threshold }));
  if (stackBonus) notes.push(i18n("LASTARC.AtkNoteStackingCrit", { item: weapon.name, range: threshold, name: firstTarget.name }));

  const blockPenalty = itemRuleSum(weapon, "blockPenalty");
  const attackDamageType = ammo?.system.damageType || weapon.system.damage.type;
  const attackArgs = {
    actor,
    // Double Hand: a 1-handed or light weapon used with the 2-handed skill.
    skillTotal: ((doubleHand ? actor.system.weaponSkills.twoHanded : skill)?.total ?? 0) + categoryPenalty + dualWieldPenalty + mountedPenalty + mountedSize + reachPenalty + (range?.penalty ?? 0),
    modifier: (weapon.system.totalAtkBonus ?? weapon.system.materialAtkBonus ?? 0) + rollOptions.modifier + optionModifier,
    attackerName: actor.name,
    isRanged: ranged,
    // Gear rules (helpers/gear-rules.mjs): a wider crit/combo range, and
    // a penalty this weapon imposes on the target's Block against it.
    critThreshold: threshold,
    blockPenalty,
    rerollOnes: itemRules(weapon, "rerollNatural1").length > 0,
    weaponUuid: weapon.uuid,
    damageType: attackDamageType,
    targetToken: firstTarget,
    isArea: areaAttack,
    // Tactical Withdrawal: +5 Ref against counterattacks.
    defenceBonus: counterTarget.defenceBonus,
    // Expert Shot: ranged attacks ignore (non-total) concealment.
    ignoreConcealment: ranged && hasTalent(actor, "Expert Shot"),
    // Aim (p.161): "your next ranged attack ignores the target's cover".
    aiming: ranged && aiming
  };
  let resolved = await resolveAttackRoll(attackArgs);
  // Twin-Shot: roll twice; either roll that beats the target's Ref hits,
  // and both hitting adds a damage die.
  let twinBothHit = false;
  if (twinShot) {
    const second = await resolveAttackRoll(attackArgs);
    const rank = (r) => ({ critical: 4, hit: 3, unknown: 2, miss: 1, fumble: 0 }[r.outcome] ?? 0) * 1000 + r.roll.total;
    const isHit = (r) => ["hit", "critical"].includes(r.outcome);
    twinBothHit = isHit(resolved) && isHit(second);
    notes.push(i18n("LASTARC.AtkNoteTwinShot", { item: weapon.name, first: resolved.roll.total, second: second.roll.total }) + (twinBothHit ? ` ${i18n("LASTARC.AtkNoteTwinShotBoth")}` : ""));
    const kept = rank(second) > rank(resolved) ? second : resolved;
    resolved = kept;
    if (kept.target?.actor) {
      await kept.target.actor.setFlag(game.system.id, "incomingAttack", incomingAttackData(kept.roll.total, { actor, attackerName: actor.name, blockPenalty, weaponUuid: weapon.uuid, isRanged: ranged, damageType: attackDamageType, isArea: areaAttack }));
    }
  }
  // Focused Shot: after aiming, reroll a missed shot, keeping the second result.
  // Not while cursed with Misfortune ("cannot reroll d20 results").
  if (focusedShot && aiming && !hasMisfortune(actor) && !["hit", "critical"].includes(resolved.outcome)
      && await confirmGearRule({ source: "Focused Shot", label: i18n("LASTARC.FocusedShotPrompt", { total: resolved.roll.total }) })) {
    const second = await resolveAttackRoll(attackArgs);
    notes.push(i18n("LASTARC.AtkNoteFocusedShot", { first: resolved.roll.total, second: second.roll.total }));
    resolved = second;
  }
  // Condemn (Necromancer): the summoner's undead may reroll a missed
  // attack against the Condemned target, keeping the second result.
  if (!hasMisfortune(actor) && await condemnReroll(actor, resolved.target?.actor ?? null, resolved.outcome)) {
    const second = await resolveAttackRoll(attackArgs);
    notes.push(i18n("LASTARC.AtkNoteCondemnReroll", { first: resolved.roll.total, second: second.roll.total }));
    resolved = second;
  }
  if (resolved.provoked?.value) notes.push(i18n("LASTARC.AtkNoteProvoked", { penalty: resolved.provoked.value, sources: resolved.provoked.sources.join(", ") }));
  const { roll, outcome, targetDefence, target, concealmentPenalty } = resolved;
  if (resolved.rerolledOnes) notes.push(i18n("LASTARC.AtkNoteRerolledOnes", { item: weapon.name, count: resolved.rerolledOnes }));

  // Cleave and Volley: the same roll against every other selected target.
  const results = [{ target, targetDefence, outcome }];
  if ((cleaving || volley) && targets.length > 1) {
    for (const t of targets.slice(1)) {
      results.push(await resolveExtraTarget(t, roll, { actor, isRanged: ranged, critThreshold: threshold, attackerName: actor.name, blockPenalty, weaponUuid: weapon.uuid, damageType: attackDamageType, isArea: areaAttack, aiming: ranged && aiming }));
    }
  }

  // A fragile weapon moves down its own Break Gauge on a natural 1.
  if (roll.dice[0]?.total === 1 && await breakOnNatural1(weapon)) {
    ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><div class="attack-note">${
      game.i18n.format("LASTARC.GearBreakNatural1", { item: weapon.name })}</div></div>` });
  }

  // Low Blow (Champion): "A natural 1 on a melee attack moves the target -1 step on the Break Gauge."
  const lowBlowTarget = target?.actor ?? null;
  if (!ranged && roll.dice[0]?.total === 1 && lowBlowTarget && hasTalent(actor, "Low Blow")) {
    const before = lowBlowTarget.system.breakGauge.value;
    await lowBlowTarget.shiftBreakGauge(1);
    if (lowBlowTarget.system.breakGauge.value !== before) {
      ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><div class="attack-note">${
        i18n("LASTARC.TalentExtraBreakStep", { talent: "Low Blow", name: target.name })}</div></div>` });
    }
  }

  // Consume the shot — magazine rounds, or units of the picked ammo.
  if (ammo) {
    if (weapon.system.capacity > 0) {
      await weapon.update({ "system.loadedCount": weapon.system.loadedCount - ammoNeeded });
    } else {
      await ammo.update({ "system.quantity": ammo.system.quantity - ammoNeeded });
    }
  }

  // Snipe: a Stealth check to stay hidden right after this attack takes -10.
  if (ranged) await actor.setFlag(game.system.id, "rangedAttackThisTurn", true);

  // Charging and fighting defensively last until the start of your next turn.
  if (charging) await applyTurnEffect(actor, "charging", i18n("LASTARC.TurnEffectCharging"), -2);
  // Boar Spear: charging into its reach lets its wielder counterattack.
  if (charging) await promptForCharge(actor);
  if (lunge) await applyTurnEffect(actor, "lunge", i18n("LASTARC.TurnEffectLunge"), -2);
  // Leaping Lance: the charge's -2 Ref stacks with Lunge's (Hyper Jump 2: no charge penalty).
  if (leapingLance && !hyperJumpNoRefPenalty(actor)) await applyTurnEffect(actor, "charging", i18n("LASTARC.TurnEffectCharging"), -2);
  if (opt.fightDefensively) {
    await applyTurnEffect(actor, "fightingDefensively", i18n("LASTARC.TurnEffectFightingDefensively"), fightDefRef);
    await actor.setFlag(game.system.id, "fightingDefensively", true);
    if (fightDefNoAttack) await actor.unsetFlag(game.system.id, "fightingDefensivelyNoAttack");
  }

  const outcomeLabels = {
    critical: "LASTARC.OutcomeCriticalHit",
    fumble: "LASTARC.OutcomeFumble",
    hit: "LASTARC.OutcomeHit",
    miss: "LASTARC.OutcomeMiss",
    unknown: "LASTARC.OutcomeNoTarget"
  };

  const lines = [`<div class="last-arc-attack">`];
  lines.push(`<strong>${weapon.name}</strong> — ${game.i18n.localize("LASTARC.Attack")}`);
  if (ammo) {
    lines.push(`<div class="attack-target">${game.i18n.format("LASTARC.FiringAmmo", { ammo: ammo.name })}${ammoNeeded > 1 ? ` ×${ammoNeeded}` : ""}</div>`);
  }
  if (target) {
    lines.push(`<div class="attack-target">${game.i18n.format("LASTARC.AttackVsTarget", {
      target: target.name,
      defence: targetDefence
    })}</div>`);
  }
  if (concealmentPenalty) {
    lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.ConcealmentPenaltyApplied", { penalty: concealmentPenalty })}</div>`);
  }
  if (target) lines.push(coverNoteHtml(resolved.cover, target.name));
  lines.push(rollOptionNotesHtml(rollOptions));
  lines.push(rollOptionNotesHtml({ notes }));

  lines.push(`<div class="attack-outcome outcome-${outcome}">${game.i18n.localize(outcomeLabels[outcome])}</div>`);
  for (const r of results.slice(1)) {
    lines.push(`<div class="attack-target">${i18n("LASTARC.AtkExtraTarget", {
      target: r.target.name, defence: r.targetDefence ?? "?", outcome: game.i18n.localize(outcomeLabels[r.outcome])
    })}</div>`);
    lines.push(coverNoteHtml(r.cover, r.target.name));
  }

  // Charge and Cleave attacks "cannot combo".
  if (outcome === "critical" && !ranged) {
    lines.push(`<div class="attack-note">${game.i18n.localize((charging || cleaving) ? "LASTARC.AtkNoteNoCombo" : "LASTARC.MeleeComboNote")}</div>`);
  }

  // Unseat (Chapter 6): a polearm counterattack (any attack with a
  // Halberd) that beats a mounted target's Ref and Fort dismounts it and
  // knocks it prone; its Ride check to stay in the saddle is against
  // this roll. Ecranche gives its wearer +5 Fort against it.
  const unseated = [];
  if (canUnseat && (opt.counterattack || unseatAnyAttack)) {
    for (const r of results) {
      const ta = r.target?.actor;
      if (!ta?.system?.mounted || !["hit", "critical"].includes(r.outcome)) continue;
      const fort = (ta.system.defences?.fortitude?.total ?? Infinity) + wornRuleSum(ta, "defenceVsUnseat");
      if (roll.total < fort) continue;
      unseated.push(r.target);
      lines.push(`<div class="attack-note">${i18n("LASTARC.AtkNoteUnseat", { name: r.target.name, dc: roll.total })}</div>`);
    }
  }
  lines.push(`</div>`);

  await postD20Roll(roll, { actor, flavor: lines.join("") });
  await playItemAnimation(weapon, target);

  for (const t of unseated) {
    await t.actor.update({ "system.mounted": false });
    await t.actor.toggleStatusEffect("prone", { active: true });
  }

  // Appleshot's running bonus against this target.
  if (stacking && firstTargetId) {
    let bonus = (appleshot?.targetId === firstTargetId) ? (appleshot.bonus ?? 0) : 0;
    if (outcome === "critical") bonus = 0;
    else if (outcome === "hit") bonus += stacking;
    await weapon.setFlag(game.system.id, "stackingCrit", { targetId: firstTargetId, bonus });
  }

  // Damage for every target the roll hit. Beating both Ref and Fort with
  // a weapon that rewards it (e.g. Golden Axe's +2 damage dice).
  const refFortRules = itemRules(weapon, "beatRefFortDice");
  // Gorefeast: the creatures this attack hit, for its temporary HP.
  const hitActors = [];
  for (const r of results) {
    // Brutal Assault (Barbarian): "While raging, whenever you miss with a
    // melee attack... you still deal damage equal to your Str modifier,
    // or x2 your Str modifier if the attack was made with a 2-handed weapon."
    if (!ranged && ["miss", "fumble"].includes(r.outcome) && r.target?.actor && isRaging(actor) && hasTalent(actor, "Brutal Assault")) {
      const str = Math.max(0, actor.system.attributes?.str?.mod ?? 0) * (weapon.system.handedness === "two" ? 2 : 1);
      if (str > 0) {
        const res = await r.target.actor.applyDamage(str, { damageType: weapon.system.damage.type });
        ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><strong>Brutal Assault</strong><div class="attack-note">${
          damageResultNotes(r.target.actor, res, game.i18n.localize(LAST_ARC.damageTypes[weapon.system.damage.type] ?? "")).join(" — ")}</div></div>` });
      }
    }
    if (!["critical", "hit"].includes(r.outcome)) {
      // Volley/Barrage: an area attack that misses still deals half
      // damage, or none behind improved cover or with Evasive (p.169).
      if (areaAttack && r.outcome === "miss" && r.target?.actor && !areaMissNoDamage(r.target.actor)) {
        const swarm = r.target.actor.system?.swarmAreaDamageDiceBonus ?? 0;
        await rollWeaponDamage(weapon, { ammo, target: r.target, extraDice: swarm, area: true, areaMiss: true });
      }
      continue;
    }
    if (r.target?.actor) hitActors.push(r.target.actor);
    const beatsFort = refFortRules.length && r.target?.actor
      && roll.total >= (r.target.actor.system.defences?.fortitude?.total ?? Infinity);
    // Deadly Aim doesn't stack with Rapid Shot; Barrage adds +2 dice.
    const optionDice = (rapidShot ? 1 : 0) + (twinBothHit ? 1 : 0) + (rapidStrike ? 1 : 0) + (powerAttack ? 1 : 0)
      + (aiming && deadlyAim && !rapidShot ? 1 : 0) + (barrage ? 2 : 0);
    // Swarms, Packs and Hordes (Chapter 16): "+2 dice of damage from
    // area attacks" (+4 for a Horde) — Volley and Barrage are area attacks.
    const swarmDice = areaAttack ? (r.target?.actor?.system?.swarmAreaDamageDiceBonus ?? 0) : 0;
    const extraDice = (beatsFort ? refFortRules.reduce((a, x) => a + (Number(x.dice) || 0), 0) : 0) + optionDice + swarmDice;
    // Backstab needs a single target; Opening Shot a ranged attack on a
    // creature that hasn't acted yet this combat.
    const backstab = backstabApplies({
      actor, weapon, ranged, singleTarget: results.length === 1 && !cleaving && !volley,
      flanked, hidden: hiddenShot, targetActor: r.target?.actor ?? null
    });
    const openingShot = ranged && hasTalent(actor, "Opening Shot") && hasNotActedYet(r.target);
    // Lacerate needs the Backstab to beat Fort as well as Ref.
    const lacerate = backstab && hasTalent(actor, "Lacerate") && !!r.target?.actor
      && roll.total >= (r.target.actor.system.defences?.fortitude?.total ?? Infinity);
    await rollWeaponDamage(weapon, {
      critical: ranged && r.outcome === "critical",
      ammo, target: r.target, extraDice, charging: charging || leapingLance, cleave: cleaving, aiming,
      flatBonus: mightyStrikes * (weapon.system.handedness === "two" ? 2 : 1),
      counterattack: isCounter,
      backstab, doubleHand, manaBurn, ignoreDR: openingShot, area: areaAttack,
      leapingLance, refMargin: Math.max(0, roll.total - (r.targetDefence ?? roll.total)), lacerate
    });
    if (stabAndGrab && r.target) {
      ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><strong>Stab and Grab</strong><div class="attack-note">${
        i18n("LASTARC.TalentStabAndGrabPickpocket", { name: r.target.name })}</div></div>` });
    }

    // Injury Poison (Chapter 7): "attack and contracted via damage or
    // contact" — a weapon this hit was made with may be carrying an
    // Injury poison (see LastArcItem#applyToWeapon); any hit (including a
    // critical) delivers it, applying a persistent recurring effect that
    // automatically attacks the target's Fort Defence at the start of
    // each of their turns from now on (see rollAppliedPoisonAttack).
    if (weapon.system.appliedPoison?.active) await rollAppliedPoisonAttack(weapon, r.target, { ammo });
  }
  const gorefeastNote = await gorefeast(actor, hitActors, cleaving);
  if (gorefeastNote) ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><div class="attack-note">${gorefeastNote}</div></div>` });

  // Whether it hit anything (Reprise refunds a use when a Riposte hits).
  roll.lastArcHit = hitActors.length > 0;
  return roll;
}

/**
 * A Ref Defence change that lasts until the start of the actor's next
 * turn (charging's -2, fighting defensively's +2/+5), as an Active
 * Effect that LastArcActor#resetActions removes. Replaces an earlier one
 * of the same kind rather than stacking.
 */
async function applyTurnEffect(actor, key, name, refValue) {
  const flag = game.system.id;
  const existing = actor.effects.filter(e => e.getFlag(flag, "turnEffect") === key).map(e => e.id);
  if (existing.length) await actor.deleteEmbeddedDocuments("ActiveEffect", existing);
  await actor.createEmbeddedDocuments("ActiveEffect", [{
    name,
    img: key === "charging" ? "icons/svg/wingfoot.svg" : "icons/svg/shield.svg",
    changes: [{ key: "system.defences.reflex.misc", mode: 2, value: String(refValue) }],
    flags: { [flag]: { turnEffect: key } }
  }]);
  if (key === "charging") await actor.setFlag(flag, "charging", true);
}

/**
 * Parry (the Sabreur's class feature, Chapter 3): once per turn, as a
 * reaction, with a sword or knife on the 1-handed or Light skill, an
 * opposed attack roll against the attack that just targeted you; beating
 * it negates the attack's damage and effects (not against area effects).
 * The weapon's own parry gear applies (a Main-Gauche's +2; a Sword
 * Breaker breaks the attacker's weapon a step when it wins by 5 or
 * more), and the attacker's "-2 to block or parry this weapon".
 * @param {Item} weapon  The sword or knife parrying.
 */
export async function rollParry(weapon) {
  const actor = weapon.actor;
  if (!actor) return null;
  // A reaction: not while flat-footed, asleep, petrified or paralysed this turn.
  if (!checkActionLimit(actor, "reaction")) return null;
  const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
  if (!["swords", "knives"].includes(weapon.system.category) || !["oneHanded", "lightWeapon"].includes(weapon.system.skill)) {
    ui.notifications?.warn(i18n("LASTARC.ParryWrongWeapon", { name: weapon.name }));
    return null;
  }
  const incoming = actor.getFlag(game.system.id, "incomingAttack");
  if (!incoming) {
    ui.notifications?.warn(i18n("LASTARC.OutcomeNoIncomingAttack"));
    return null;
  }
  // "Not against area effects" (Volley, Barrage, a Bombard), and a spell isn't an attack you can parry.
  if (incoming.area || incoming.spell) {
    ui.notifications?.warn(i18n("LASTARC.ParryAreaAttack", { name: incoming.attackerName ?? "?" }));
    return null;
  }

  const skill = actor.system.weaponSkills[weapon.system.skill];
  const parryBonus = itemRuleSum(weapon, "parryBonus");
  const result = await resolveAttackRoll({
    actor,
    skillTotal: skill?.total ?? 0,
    modifier: (weapon.system.totalAtkBonus ?? weapon.system.materialAtkBonus ?? 0) + parryBonus + (incoming.blockPenalty ?? 0),
    fixedDefence: incoming.total,
    noTarget: true,
    rerollOnes: itemRules(weapon, "rerollNatural1").length > 0
  });

  const lines = [`<div class="last-arc-attack">`, `<strong>${weapon.name}</strong> — ${i18n("LASTARC.Parry")}`];
  lines.push(`<div class="attack-target">${i18n("LASTARC.BlockingAttackFrom", { name: incoming.attackerName ?? "?" })}</div>`);
  if (parryBonus) lines.push(`<div class="attack-note">${i18n("LASTARC.GearNote", { item: weapon.name, effect: `${parryBonus >= 0 ? "+" : ""}${parryBonus}` })}</div>`);
  if (incoming.blockPenalty) lines.push(`<div class="attack-note">${i18n("LASTARC.ParryPenaltyNote", { penalty: incoming.blockPenalty })}</div>`);
  const success = ["hit", "critical"].includes(result.outcome);
  lines.push(`<div class="attack-outcome outcome-${success ? "hit" : "miss"}">${i18n(success ? "LASTARC.ParrySuccess" : "LASTARC.ParryFail")}</div>`);
  if (success) for (const note of await onSuccessfulDefence(actor, incoming)) lines.push(`<div class="attack-note">${note}</div>`);

  // Sword Breaker: beating a melee weapon attack by the margin breaks it a step.
  const breakRule = itemRules(weapon, "parryBreak")[0];
  let broken = null;
  if (success && breakRule && incoming.weaponUuid && !incoming.ranged
      && result.roll.total >= incoming.total + (Number(breakRule.margin) || 5)) {
    broken = await fromUuid(incoming.weaponUuid);
    if (broken?.system?.breakGauge) {
      await broken.update({ "system.breakGauge.value": Math.min(5, (broken.system.breakGauge.value ?? 0) + 1) });
      lines.push(`<div class="attack-note">${i18n("LASTARC.ParryBreak", { item: weapon.name, weapon: broken.name })}</div>`);
    }
  }
  lines.push(`</div>`);
  await postD20Roll(result.roll, { actor, flavor: lines.join("") });
  // Riposte (Sabreur): a counterattack after parrying a melee attack.
  if (success) await afterParry(actor, incoming);
  return result.roll;
}

/**
 * After a successful Block or Parry: undo the blocked attack's damage,
 * then the shield's effects on the attacker — Bone Shield's 60% chance
 * of a Break Gauge step (a death effect) and the Daemon Shield's half
 * of the damage back as unaspected damage against a melee attacker.
 * @returns {Promise<string[]>} Chat-card notes.
 */
export async function onSuccessfulDefence(actor, incoming, shield = null) {
  const notes = [];
  const dealt = await undoIncomingDamage(actor, incoming);
  if (dealt) notes.push(game.i18n.format("LASTARC.DefenceUndoneDamage", { name: actor.name, dealt }));
  const attacker = incoming?.attackerUuid ? await fromUuid(incoming.attackerUuid) : null;
  if (!shield || !attacker || attacker === actor) return notes;

  for (const rule of itemRules(shield, "blockBreakChance")) {
    const roll = await new Roll("1d100").evaluate();
    const moved = roll.total <= (Number(rule.chance) || 0);
    if (moved) await attacker.update({ "system.breakGauge.value": Math.min(5, (attacker.system.breakGauge?.value ?? 0) + 1) });
    notes.push(game.i18n.format(moved ? "LASTARC.BlockBreakChanceHit" : "LASTARC.BlockBreakChanceMiss", { item: rule.source, name: attacker.name, roll: roll.total, chance: rule.chance }));
  }
  for (const rule of itemRules(shield, "blockReflect")) {
    if (incoming.ranged || !dealt) continue;
    const amount = Math.floor(dealt * (Number(rule.fraction) || 0.5));
    if (amount <= 0) continue;
    const res = await attacker.applyDamage(amount, { damageType: "unaspected" });
    notes.push(game.i18n.format("LASTARC.BlockReflect", { item: rule.source, name: attacker.name, amount, dealt: res.damageDealt }));
  }
  return notes;
}

/** Shield Bash damage dice by the shield's size (Chapter 6). */
const SHIELD_BASH_DICE = { fine: "1d2", diminutive: "1d3", tiny: "1d4", small: "1d6", medium: "1d8", large: "1d10", huge: "2d6", gargantuan: "2d8", colossal: "2d10" };

/**
 * Shield Bash (Chapter 6): a counterattack with your equipped shield,
 * dealing blunt damage by its size (tiny 1d4, small 1d6, medium 1d8,
 * large 1d10). Beating both the target's Ref and Fort disrupts the
 * action that provoked it (a stun). It adds to your cumulative block
 * penalty, unless you have Improved Shield Bash. Shield gear changes
 * the dice and type (Ogre Shield, Orcish Madu, Spiked Pavis, Daemon
 * Shield), and Ecranche can't bash while mounted.
 * @param {Item} shield  The equipped shield.
 */
export async function rollShieldBash(shield) {
  const actor = shield.actor;
  if (!actor) return null;
  // A counterattack with the shield (Rapid Counter allows it while flat-footed).
  if (!checkActionLimit(actor, "reaction", { counterattack: true })) return null;
  const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
  if (!hasFeature(actor, "Shield Bash")) {
    ui.notifications?.warn(i18n("LASTARC.ShieldBashNeedsTechnick", { name: actor.name }));
    return null;
  }
  if (!shield.system.equipped) {
    ui.notifications?.warn(i18n("LASTARC.ShieldBashNotEquipped", { name: shield.name }));
    return null;
  }
  if (actor.system.mounted && itemRules(shield, "noShieldBashMounted").length) {
    ui.notifications?.warn(i18n("LASTARC.ShieldBashMounted", { name: shield.name }));
    return null;
  }
  // A shield bash is a counterattack, so it uses this turn's allowance.
  if (!canCounterattack(actor, { warn: true })) return null;
  const counterTarget = counterattackTargetRules(Array.from(game.user.targets)[0]?.actor ?? null);
  await spendCounterattack(actor);

  const skill = actor.system.weaponSkills[actor.system.equippedShieldSkill || shield.system.skill || "oneHanded"];
  const result = await resolveAttackRoll({
    actor,
    skillTotal: skill?.total ?? 0,
    modifier: (actor.system.shieldSkillCheckPenalty ?? 0) + (shield.system.blockBonus ?? 0),
    defenceBonus: counterTarget.defenceBonus,
    attackerName: actor.name,
    weaponUuid: shield.uuid,
    damageType: itemRules(shield, "shieldBashType")[0]?.damageType ?? "bludgeoning"
  });
  const { roll, outcome, target, targetDefence } = result;

  // Shield bashing counts toward the cumulative block penalty.
  if (!hasFeature(actor, "Improved Shield Bash")) {
    await actor.setFlag(game.system.id, "blocksThisRound", (actor.getFlag(game.system.id, "blocksThisRound") ?? 0) + 1);
  }

  const outcomeLabels = { critical: "LASTARC.OutcomeCriticalHit", fumble: "LASTARC.OutcomeFumble", hit: "LASTARC.OutcomeHit", miss: "LASTARC.OutcomeMiss", unknown: "LASTARC.OutcomeNoTarget" };
  const lines = [`<div class="last-arc-attack">`, `<strong>${shield.name}</strong> — ${i18n("LASTARC.ShieldBash")}`];
  if (target) lines.push(`<div class="attack-target">${i18n("LASTARC.AttackVsTarget", { target: target.name, defence: targetDefence })}</div>`);
  lines.push(rollOptionNotesHtml({ notes: [counterattackNote(actor), ...counterTarget.notes] }));
  lines.push(`<div class="attack-outcome outcome-${outcome}">${i18n(outcomeLabels[outcome])}</div>`);
  const hit = ["hit", "critical"].includes(outcome);
  if (hit && target?.actor && roll.total >= (target.actor.system.defences?.fortitude?.total ?? Infinity)) {
    lines.push(`<div class="attack-note">${i18n("LASTARC.ShieldBashDisrupt", { name: target.name })}</div>`);
  }
  lines.push(`</div>`);
  await postD20Roll(roll, { actor, flavor: lines.join("") });
  await playItemAnimation(shield, target);
  if (!hit) return roll;

  const targetActor = target?.actor ?? null;
  const baseType = itemRules(shield, "shieldBashType")[0]?.damageType ?? "bludgeoning";
  const damageType = effectiveDamageType(shield, baseType, targetActor);
  const taken = damageTakenRules(targetActor, damageType);
  const formula = addDice(SHIELD_BASH_DICE[shield.system.size] ?? "1d6", itemRuleSum(shield, "shieldBashDice") + taken.dice);
  const attrMod = actor.system.attributes.str?.mod ?? 0;
  const { roll: dmg, total } = await rollExplodingDamage(`${formula} + @attrMod + @damageBonus`,
    { attrMod, damageBonus: actor.system.damageBonus ?? 0 },
    { explodeExtraDice: 1 + taken.explodeShift, actor, flavor: i18n("LASTARC.ExplodingDiceFor", { name: shield.name }) });

  const typeLabel = game.i18n.localize(LAST_ARC.damageTypes[damageType] ?? damageType);
  const flavorParts = [i18n("LASTARC.ShieldBashDamage", { name: shield.name }), i18n("LASTARC.DamageTypeLabel", { type: typeLabel })];
  if (taken.sources.length) flavorParts.push(i18n("LASTARC.GearSources", { sources: taken.sources.join(", ") }));
  if (targetActor) {
    const applied = await targetActor.applyDamage(total, { damageType });
    flavorParts.push(applied.immune
      ? i18n("LASTARC.DamageImmune", { name: targetActor.name, type: typeLabel })
      : i18n("LASTARC.DamageApplied", { name: targetActor.name, dealt: applied.damageDealt, dr: applied.damageReduction, hpAfter: applied.hpAfter, hpMax: targetActor.system.resources.hp.max }));
    const disrupted = disruptionNote(targetActor, applied);
    if (disrupted) flavorParts.push(disrupted);
  }
  await dmg.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: flavorParts.join(" — ") });
  return roll;
}

/**
 * Roll a poison's own attack: a fixed "d20+##" formula representing the
 * poison's potency (Chapter 7), NOT a character skill check — no
 * exploding dice, critical, or fumble — compared against the current
 * target's chosen Defence (Fortitude by default). Every poison delivery
 * method (Injury, Contact, Ingested, Inhaled) ends up applying a
 * recurring effect rather than rolling this directly anymore — this is
 * now called exclusively from triggerRecurringEffect, below, each time
 * a recurring effect (poison's own automatic per-turn check, and any
 * future Disease/spell-DoT reusing this same engine) fires.
 * @param {string} formula
 * @param {Token|object|null} [targetOverride]  Use this instead of the user's current first target — either a real Token, or any object exposing `.actor` (a recurring effect's trigger passes a pseudo-target `{actor, name}` representing the effect's own owner).
 * @param {string} [defenceKey]  Which Defence to compare against — "fortitude" (default; every book poison), "reflex", or "will".
 * @returns {Promise<{roll: Roll, outcome: string, targetDefence: number|null, target: Token|object|null}>}
 */
async function resolvePoisonAttack(formula, targetOverride = null, defenceKey = "fortitude") {
  const roll = await new Roll(formula || "1d20").evaluate();
  const target = targetOverride ?? Array.from(game.user.targets)[0] ?? null;
  const targetActor = target?.actor ?? null;
  // Gear rules: armour that adds Fort against poison (Wooden Breastplate).
  const poisonBonus = (defenceKey === "fortitude" && targetActor) ? poisonDefenceBonus(targetActor).value : 0;
  const baseDefence = targetActor?.system?.defences?.[defenceKey]?.total ?? null;
  const targetDefence = baseDefence === null ? null : baseDefence + poisonBonus;
  const outcome = targetDefence !== null ? (roll.total >= targetDefence ? "hit" : "miss") : "unknown";
  return { roll, outcome, targetDefence, target };
}

/**
 * Roll a poison's effect: its own damage/MP-loss dice, if it has any
 * (Chapter 7's "2d6"/"4d6 MP" etc., NOTE 7 exploding dice applied same
 * as any other damage roll), applied automatically to the current
 * target's HP or MP; always posts the poison's full effect text and
 * Medicine removal DC as a reminder regardless, since several book
 * poisons are Break-Gauge/status-only with no dice of their own (e.g.
 * Basilisk Venom). Break-Gauge poisons push the target `breakGaugeSteps`
 * toward Broken; `half` (a missed trigger on a poison whose missEffect
 * is "half") halves both the rolled effect and the steps, rounded down.
 * Bespoke status riders in the effect text are still applied by hand.
 * Persistent steps are tallied onto the source recurring `effect` (so
 * they lift when it ends), and a gauge-threshold `gaugeStatus` rider is
 * applied once the target's gauge reaches `gaugeStatusAt`.
 * @param {object} data  {name, effectFormula, effectResource, effectText, removalDC, breakGaugeSteps?, breakGaugePersistent?, gaugeStatus?, gaugeStatusAt?, half?}
 * @param {object} [options]
 * @param {Actor|null} [options.actor]    For chat speaker/roll data.
 * @param {Token|null} [options.target]   Defaults to the user's current first target.
 * @returns {Promise<Roll|null>}
 */
export async function rollPoisonEffect(data, { actor = null, target = null, effect = null } = {}) {
  target = target ?? Array.from(game.user.targets)[0] ?? null;
  const targetActor = target?.actor ?? null;

  const lines = [`<div class="last-arc-attack">`];
  lines.push(`<strong>${data.name}</strong> — ${game.i18n.localize(data.half ? "LASTARC.PoisonEffectHalf" : "LASTARC.PoisonEffect")}`);

  let roll = null;
  if (data.effectFormula) {
    const formula = applyExplodingModifier(data.effectFormula);
    roll = await new Roll(formula, actor?.getRollData() ?? {}).evaluate();
    const amount = data.half ? Math.floor(roll.total / 2) : roll.total;
    if (data.half) lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.PoisonHalvedAmount", { rolled: roll.total, amount })}</div>`);

    if (targetActor && amount > 0) {
      if (data.effectResource === "mp") {
        const result = await targetActor.applyMpLoss(amount);
        lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.MpDrained", {
          name: targetActor.name,
          lost: result.mpLost,
          mpAfter: result.mpAfter
        })}</div>`);
      } else {
        // Sleep (Chapter 13): "Any damage wakes the creature, unless
        // the damage is from a poison or effect that was applied to
        // the target beforehand" — this function is exactly that case
        // (a poison/recurring effect's own damage), so it never wakes
        // a sleeping target, unlike ordinary weapon/spell damage.
        const result = await targetActor.applyDamage(amount, { wakesSleeper: false });
        lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.DamageApplied", {
          name: targetActor.name,
          dealt: result.damageDealt,
          dr: result.damageReduction,
          hpAfter: result.hpAfter,
          hpMax: targetActor.system.resources.hp.max
        })}</div>`);
        if (result.absorbedByTemp > 0) {
          lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.DamageAbsorbedByTemp", { name: targetActor.name, amount: result.absorbedByTemp })}</div>`);
        }
        if (result.gaugeShifted) {
          lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.BreakThresholdBeaten", { name: targetActor.name })}</div>`);
        }
        if (result.lethalRisk) {
          lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.LethalRiskWarning", { name: targetActor.name })}</div>`);
        }
      }
    }
  }

  // Break-Gauge poisons (e.g. Basilisk Venom): push the target toward
  // Broken (higher gauge value = more broken, see LAST_ARC.breakGauge).
  const rawSteps = Number(data.breakGaugeSteps) || 0;
  const steps = data.half ? Math.floor(rawSteps / 2) : rawSteps;
  if (targetActor && steps > 0 && typeof targetActor.shiftBreakGauge === "function") {
    const before = targetActor.system.breakGauge?.value ?? 0;
    await targetActor.shiftBreakGauge(steps);
    const after = targetActor.system.breakGauge?.value ?? before;
    const moved = after - before;
    lines.push(`<div class="attack-note">${game.i18n.format(data.breakGaugePersistent ? "LASTARC.PoisonBreakGaugeShiftPersistent" : "LASTARC.PoisonBreakGaugeShift", {
      name: targetActor.name, steps: moved,
      label: game.i18n.localize(LAST_ARC.breakGauge[after]?.label ?? "")
    })}</div>`);
    // Persistent steps live on the recurring effect itself, so removing or
    // fading the poison lifts them (see LastArcActor's injuries tally).
    if (moved > 0 && data.breakGaugePersistent && effect?.parent) {
      const prev = effect.flags?.[game.system.id]?.[RECURRING_FLAG]?.persistentSteps ?? 0;
      await effect.update({ [`flags.${game.system.id}.${RECURRING_FLAG}.persistentSteps`]: prev + moved });
    }
  }

  // Gauge-threshold rider ("4 or more steps down... they become petrified").
  // Checked on every effect roll, so a gauge already that low from other
  // sources still triggers it.
  if (targetActor && data.gaugeStatus) {
    const gauge = targetActor.system.breakGauge?.value ?? 0;
    if (gauge >= (data.gaugeStatusAt ?? 4) && !targetActor.statuses?.has(data.gaugeStatus)) {
      const statusCfg = CONFIG.statusEffects.find?.(e => e.id === data.gaugeStatus);
      const statusLabel = game.i18n.localize(statusCfg?.name ?? data.gaugeStatus);
      if (statusCfg) {
        await targetActor.toggleStatusEffect(data.gaugeStatus, { active: true });
        lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.PoisonGaugeStatusApplied", { name: targetActor.name, status: statusLabel, at: data.gaugeStatusAt })}</div>`);
      } else {
        lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.PoisonGaugeStatusUnknown", { name: targetActor.name, status: data.gaugeStatus })}</div>`);
      }
    }
  }

  if (data.effectText) lines.push(`<div class="attack-note">${data.effectText}</div>`);
  if (data.removalDC !== null && data.removalDC !== undefined) {
    lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.PoisonRemovalDC", { dc: data.removalDC })}</div>`);
  }
  lines.push(`</div>`);

  if (roll) {
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: lines.join("") });
  } else {
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: lines.join("") });
  }

  return roll;
}

/**
 * Administer a poison Item directly to the user's current target
 * (Contact/Ingested/Inhaled's own "Apply Poison" button — Injury goes
 * through applyToWeapon/promptApplyToWeapon instead, since it needs a
 * weapon to land a hit with first). Per Chapter 7's own wording, a
 * landed poison doesn't roll its attack immediately — it applies a
 * persistent recurring effect that automatically attacks the target's
 * Fort Defence "at the start of each of the target's turns until
 * removed" (see triggerRecurringEffect and the updateCombat hook in
 * last-arc-tactics-analogue.mjs).
 * @param {Item} poison  A "gear" Item with system.category "poison".
 * @returns {Promise<ActiveEffect|null>}
 */
export async function applyPoisonToTarget(poison) {
  if (poison.type !== "gear" || poison.system.category !== "poison") return null;
  const actor = poison.actor ?? null;

  const target = Array.from(game.user.targets)[0] ?? null;
  const targetActor = target?.actor ?? null;
  if (!targetActor) {
    ui.notifications?.warn(game.i18n.localize("LASTARC.NoTargetForPoison"));
    return null;
  }

  const effect = await applyRecurringEffect(targetActor, buildRecurringEffectData({
    kind: "poison",
    sourceName: poison.name,
    attackFormula: poison.system.poison.attackFormula,
    defenceKey: "fortitude",
    effectFormula: poison.system.poison.effectFormula,
    effectResource: poison.system.poison.effectResource,
    effectText: poison.system.description,
    missEffect: poison.system.poison.missEffect,
    breakGaugeSteps: poison.system.poison.breakGaugeSteps,
    breakGaugePersistent: poison.system.poison.breakGaugePersistent,
    gaugeStatus: poison.system.poison.gaugeStatus,
    gaugeStatusAt: poison.system.poison.gaugeStatusAt,
    removalSkill: "medicine",
    removalDC: poison.system.poison.removalDC,
    fadeAfterConsecutiveMisses: POISON_FADE_AFTER_MISSES
  }));

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack">${game.i18n.format("LASTARC.PoisonAppliedToTarget", { poison: poison.name, target: targetActor.name })}</div>`
  });

  return effect;
}

/**
 * Trigger an Injury poison applied to a weapon (see item-weapon.mjs's
 * `appliedPoison` and LastArcItem#applyToWeapon) the moment that weapon
 * lands a hit: applies a persistent recurring effect to the target (same
 * "until removed, attacks each of the target's turns" behavior as
 * applyPoisonToTarget above — see triggerRecurringEffect), and clears
 * the weapon's applied-poison snapshot either way (single application:
 * the injury either delivered the poison or it didn't, hit or miss).
 * @param {Item} weapon  The weapon Item that just hit.
 * @param {Token|null} target  The attack's resolved target.
 * @returns {Promise<void>}
 */
export async function rollAppliedPoisonAttack(weapon, target, { ammo = null } = {}) {
  const applied = weapon.system.appliedPoison;
  if (!applied?.active) return;

  const targetActor = target?.actor ?? null;
  if (targetActor) {
    await applyRecurringEffect(targetActor, buildRecurringEffectData({
      kind: "poison",
      sourceName: applied.name,
      // Gear rules: a weapon that strengthens poisons applied to it.
      // The weapon's poison bonus, plus the fired ammunition's (Poisoned Arrows).
      attackFormula: (() => { const b = itemRuleSum(weapon, "poisonAttack") + itemRuleSum(ammo, "poisonAttack"); return b ? `${applied.attackFormula || "1d20"} + ${b}` : applied.attackFormula; })(),
      defenceKey: "fortitude",
      effectFormula: applied.effectFormula,
      effectResource: applied.effectResource,
      effectText: applied.effectText,
      missEffect: applied.missEffect,
      breakGaugeSteps: applied.breakGaugeSteps,
      breakGaugePersistent: applied.breakGaugePersistent ?? true,
      gaugeStatus: applied.gaugeStatus ?? "",
      gaugeStatusAt: applied.gaugeStatusAt ?? 4,
      removalSkill: "medicine",
      removalDC: applied.removalDC,
      fadeAfterConsecutiveMisses: POISON_FADE_AFTER_MISSES
    }));

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: weapon.actor }),
      content: `<div class="last-arc-attack">${game.i18n.format("LASTARC.PoisonAppliedToTarget", { poison: applied.name, target: targetActor.name })}</div>`
    });
  }

  // Single application — spent the moment it triggers, hit or miss.
  await weapon.update({
    "system.appliedPoison": {
      active: false, uuid: "", name: "", attackFormula: "", effectFormula: "",
      effectResource: "hp", effectText: "", missEffect: "none", breakGaugeSteps: 0,
      breakGaugePersistent: true, gaugeStatus: "", gaugeStatusAt: 4, removalDC: null
    }
  });
}

/**
 * Fire one recurring effect's automatic per-turn trigger (see
 * helpers/recurring-effects.mjs and the updateCombat hook in
 * last-arc-tactics-analogue.mjs): rolls its attackFormula against its
 * own owner's chosen Defence — always the effect's own actor, never
 * game.user.targets, since a recurring effect is self-inflicted on
 * whoever's carrying it — and rolls its effect (damage/MP-loss) on a
 * hit, same as the original landing check used to.
 * @param {ActiveEffect} effect  Must carry the RECURRING_FLAG payload (see getActiveRecurringEffects).
 * @returns {Promise<{outcome: string}|null>}
 */
export async function triggerRecurringEffect(effect) {
  const actor = effect?.parent;
  const data = effect?.flags?.[game.system.id]?.[RECURRING_FLAG];
  if (!actor || !data) return null;

  // A recurring effect always attacks its own carrier — a minimal
  // duck-typed pseudo-target (just needs `.actor`, same contract
  // rollPoisonEffect already expects) stands in for a real Token here.
  const pseudoTarget = { actor, name: actor.name };
  const defenceKey = data.defenceKey || "fortitude";
  const { roll, outcome, targetDefence } = await resolvePoisonAttack(data.attackFormula, pseudoTarget, defenceKey);

  const defenceLabel = game.i18n.localize(LAST_ARC.defences[defenceKey]?.label ?? defenceKey);
  const outcomeLabels = { hit: "LASTARC.OutcomeHit", miss: "LASTARC.OutcomeMiss", unknown: "LASTARC.OutcomeNoTarget" };
  const lines = [`<div class="last-arc-attack">`];
  lines.push(`<strong>${data.sourceName}</strong> — ${game.i18n.format("LASTARC.RecurringEffectTrigger", { name: actor.name })}`);
  if (targetDefence !== null) {
    lines.push(`<div class="attack-target">${game.i18n.format("LASTARC.RecurringVsDefence", {
      target: actor.name,
      defenceType: defenceLabel,
      defence: targetDefence
    })}</div>`);
  }
  lines.push(`<div class="attack-outcome outcome-${outcome}">${game.i18n.localize(outcomeLabels[outcome])}</div>`);
  lines.push(`</div>`);

  await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: lines.join("") });

  // A hit applies the full effect; a miss applies half if the poison
  // carries an "otherwise, half damage/effect" clause (missEffect "half").
  const halfOnMiss = outcome === "miss" && data.missEffect === "half";
  if (outcome === "hit" || halfOnMiss) {
    await rollPoisonEffect({
      name: data.sourceName,
      effectFormula: data.effectFormula,
      effectResource: data.effectResource,
      effectText: data.effectText,
      removalDC: data.removalDC,
      breakGaugeSteps: data.breakGaugeSteps ?? 0,
      breakGaugePersistent: data.breakGaugePersistent ?? true,
      gaugeStatus: data.gaugeStatus ?? "",
      gaugeStatusAt: data.gaugeStatusAt ?? 4,
      half: halfOnMiss
    }, { actor, target: pseudoTarget, effect });
  }

  // Fading (Chapter 7): a poison — or anything else built with a
  // fadeAfterConsecutiveMisses threshold — that fails to beat
  // defenceKey that many trigger checks in a row loses its hold and
  // fades on its own, no removal check needed. A hit resets the streak
  // back to 0 (still resisting it just barely counts as "taking hold").
  let faded = false;
  if (data.fadeAfterConsecutiveMisses) {
    if (outcome === "miss") {
      const consecutiveMisses = (data.consecutiveMisses ?? 0) + 1;
      if (consecutiveMisses >= data.fadeAfterConsecutiveMisses) {
        await ChatMessage.create({
          speaker: ChatMessage.getSpeaker({ actor }),
          content: `<div class="last-arc-attack">${game.i18n.format("LASTARC.RecurringEffectFaded", { name: data.sourceName, actor: actor.name })}</div>`
        });
        await effect.delete();
        faded = true;
      } else {
        await effect.update({ [`flags.${game.system.id}.${RECURRING_FLAG}.consecutiveMisses`]: consecutiveMisses });
      }
    } else if (data.consecutiveMisses) {
      // Broke the streak — reset so future misses start counting fresh.
      await effect.update({ [`flags.${game.system.id}.${RECURRING_FLAG}.consecutiveMisses`]: 0 });
    }
  }

  return { outcome, faded };
}

/**
 * Attempt to remove a recurring effect from its owner (Chapter 7's
 * Medicine-check removal, generalized to whichever skill the effect's
 * own removalSkill names): rolls 1d20 + that skill's total against the
 * effect's removalDC, posts the outcome to chat, and deletes the effect
 * on a success. Always posts something, even with no removalDC set (a
 * malformed/manually-authored effect), so the button never fails silently.
 * @param {Actor} actor
 * @param {string} effectId
 * @returns {Promise<boolean>}  Whether the effect was actually removed.
 */
export async function tryRemoveRecurringEffect(actor, effectId) {
  const effect = actor?.effects.get(effectId);
  const data = effect?.flags?.[game.system.id]?.[RECURRING_FLAG];
  if (!effect || !data) return false;

  const skillKey = data.removalSkill || "medicine";
  const skill = actor.system.skills?.[skillKey];
  const skillLabel = game.i18n.localize(LAST_ARC.skills[skillKey]?.label ?? skillKey);
  const dc = data.removalDC;

  // A Skill check, so Curse: Misfortune keeps the lower of two.
  const roll = await rollD20Contested("1d20 + @total", { total: skill?.total ?? 0 }, actor);
  const success = (dc !== null && dc !== undefined) ? roll.total >= dc : false;

  const lines = [`<div class="last-arc-attack">`];
  lines.push(`<strong>${data.sourceName}</strong> — ${game.i18n.format("LASTARC.RecurringRemovalAttempt", { skill: skillLabel })}`);
  if (dc !== null && dc !== undefined) {
    lines.push(`<div class="attack-target">${game.i18n.format("LASTARC.RecurringRemovalVsDC", { dc })}</div>`);
    lines.push(`<div class="attack-outcome outcome-${success ? "hit" : "miss"}">${game.i18n.localize(success ? "LASTARC.RecurringRemovalSuccess" : "LASTARC.RecurringRemovalFailure")}</div>`);
  } else {
    lines.push(`<div class="attack-outcome outcome-unknown">${game.i18n.localize("LASTARC.RecurringRemovalNoDC")}</div>`);
  }
  lines.push(`</div>`);

  await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: lines.join("") });

  if (success) await effect.delete();

  return success;
}

/**
 * Cast a spell (Chapter 8): checks Mana Points and action-economy
 * availability before spending either (so a failed pre-check never
 * wastes a resource), then rolls a Spellcraft check. Spells aren't
 * attacks (no natural 20/1 auto-success/fail), so this compares the
 * check straight against the target's chosen Defence, if any. On
 * success, evaluates the spell's effect tiers (tier1 -> tier6, highest
 * threshold met first) and rolls that tier's damage formula if it has
 * one; falls back to the spell's flat damage formula if no tier has a
 * label set. Also surfaces the spell's "Special" text (exceptions/
 * conditions that don't fit the tier model) if set.
 *
 * If exactly one High Arcana is toggled active on this spell (Chapter
 * 8 — "cannot be stacked", enforced when toggling on the sheet), this
 * doubles the Mana Cost and applies whichever of the two automatable
 * effects matches (Adamant ignores the Break Gauge penalty on this
 * roll; Intensified doubles the reached tier's damage dice). The other
 * four (Distant/Enlarged/Lingering/Multi) affect range, area, duration,
 * or extra targets — not things this system tracks as real numbers —
 * so those just get flagged in the chat card as a manual reminder.
 *
 * @param {Item} spell  The spell Item being cast.
 * @returns {Promise<Roll|null>}  The Spellcraft roll, or null if uncastable.
 */
/**
 * "Special: Higher-level targets gain a +5 bonus to their defence against
 * this spell" (the spells whose Special line says so, Chapter 8): +5 to a
 * target whose level is above the caster's. Goety (Occultist) makes it +2
 * against the caster's black magick, Overawe (Illusionist) +2 against
 * blue magick.
 * @returns {{value: number, source: string}|null}
 */
export function higherLevelSpellBonus(caster, targetActor, spell) {
  if (!caster || !targetActor || !spell) return null;
  const text = `${spell.system?.special ?? ""} ${spell.system?.description ?? ""}`;
  if (!/higher-level targets gain a \+5/i.test(text)) return null;
  const level = (a) => Number(a.system?.details?.level) || 0;
  if (level(targetActor) <= level(caster)) return null;
  const school = spell.system?.school;
  if (school === "black" && hasFeature(caster, "Goety")) return { value: 2, source: game.i18n.format("LASTARC.HigherLevelTargetTalent", { talent: "Goety" }) };
  if (school === "blue" && hasFeature(caster, "Overawe")) return { value: 2, source: game.i18n.format("LASTARC.HigherLevelTargetTalent", { talent: "Overawe" }) };
  return { value: 5, source: game.i18n.localize("LASTARC.HigherLevelTarget") };
}

/**
 * A target's Defence against `spell` from `caster`, with every adjustment
 * spells get: the caster's and target's gear, an Aeon's own Defence
 * against spells, Addle, and the higher-level target bonus.
 * @returns {{total: number|null, value: number, sources: string[]}}
 */
export function spellDefenceOf(caster, targetActor, spell, defence) {
  const base = targetActor?.system?.defences?.[defence]?.total;
  const adj = spellDefenceAdjustment(caster, targetActor, spell.system.school, defence);
  const out = { value: adj.value, sources: [...adj.sources] };
  const aeon = aeonDefenceBonus(targetActor, { defence, spell: true });
  out.value += aeon.value;
  out.sources.push(...aeon.sources);
  const addle = addleAdjustment(caster, targetActor);
  if (addle) { out.value += addle; out.sources.push("Addle"); }
  const higher = higherLevelSpellBonus(caster, targetActor, spell);
  if (higher) { out.value += higher.value; out.sources.push(higher.source); }
  // Cover (p.168): +5/+10 against spells that target Ref.
  if (defence === "reflex") {
    const cover = coverBonus(targetActor);
    if (cover.value) {
      out.value += cover.value;
      out.sources.push(`${game.i18n.localize(cover.status === "improvedCover" ? "LASTARC.ConditionImprovedCover" : "LASTARC.ConditionCover")} +${cover.value}`);
    }
  }
  out.total = (base === undefined || base === null) ? null : base + out.value;
  return out;
}

export async function rollSpellCast(spell, { skipDialog = false, doomfire = false, actionOverride = null, spellcraftModifier = 0, castNote = null } = {}) {
  const actor = spell.actor;
  if (!actor) return null;

  // Doomfire (Warlock): a red magick fire spell may be cast as black
  // magick dealing dark damage instead. Asked first, then the spell is
  // cast as that (unsaved) copy.
  if (!doomfire && spell.system.school === "red" && spell.system.damage?.type === "fire" && hasTalent(actor, "Doomfire")
      && !actor.statuses?.has("silenced")
      && await confirmGearRule({ source: "Doomfire", label: game.i18n.format("LASTARC.DoomfirePrompt", { spell: spell.name }) })) {
    const dark = spell.clone({ "system.school": "black", "system.damage.type": "dark" }, { keepId: true });
    return rollSpellCast(dark, { skipDialog, doomfire: true, actionOverride, spellcraftModifier, castNote });
  }

  // Silence (Chapter 13): "may not use any skills that require
  // vocalization; such as Spellcraft..." — refused with a warning
  // rather than silently proceeding, spending nothing.
  if (actor.statuses?.has("silenced")) {
    ui.notifications?.warn(game.i18n.format("LASTARC.SilencedCannotCast", { name: actor.name }));
    return null;
  }
  // Toad: no spells. Asleep/petrified/paralysed/Fear: no actions. Checked
  // before the roll options dialog, so nothing is asked or spent.
  if (!checkAbilityLimit(actor, "spell")) return null;
  // Swift Spell casts as a minor action; Dual Cast and Counterspell have
  // already paid for theirs ("none").
  const castCategory = actionOverride ?? spell.system.castingTime;
  if (castCategory !== "none" && !checkActionLimit(actor, castCategory)) return null;

  const system = spell.system;
  const activeKey = Object.entries(system.highArcanaActive).find(([, active]) => active)?.[0] ?? null;
  // Gear rules: a Sage's Ring style MP discount (never below 0).
  const cost = Math.max(0, (system.manaCost ?? 0) * (activeKey ? 2 : 1) - spellMpReduction(actor).value);
  const mp = actor.system.resources.mp;
  // Mana Cede (Evoker): an Aeon short on MP draws the rest from its summoner.
  const ceded = manaCedeFor(actor, cost);

  if (cost > mp.value && !ceded) {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="last-arc-attack"><div class="attack-outcome outcome-miss">${
        game.i18n.format("LASTARC.NotEnoughMana", { name: spell.name, cost, current: mp.value })
      }</div></div>`
    });
    return null;
  }

  // Situational modifier and casting defensively (Chapter 8, p.140):
  // asked before anything is spent, so cancelling costs no action or MP.
  // Mana Shield / Amplification (Thaumaturge): trade -1 Spellcraft per
  // 5 MP spent (max -5, shared) for Ref Defence or damage.
  const manaCap = manaTradeCap(cost);
  const manaOptions = [];
  if (manaCap > 0 && hasTalent(actor, "Mana Shield")) manaOptions.push({ key: "manaShield", type: "number", value: 0, min: 0, max: manaCap, label: game.i18n.format("LASTARC.CastOptManaShield", { max: manaCap }) });
  if (manaCap > 0 && hasTalent(actor, "Amplification") && (system.damage?.formula || [system.tier1, system.tier2, system.tier3, system.tier4, system.tier5, system.tier6].some(t => t?.damageFormula))) {
    manaOptions.push({ key: "amplification", type: "number", value: 0, min: 0, max: manaCap, label: game.i18n.format("LASTARC.CastOptAmplification", { max: manaCap }) });
  }
  const rollOptions = await getRollOptions({ actor, kind: "spell", title: spell.name, skipDialog, extraOptions: manaOptions });
  if (!rollOptions) return null;
  const manaShield = Math.max(0, Math.min(manaCap, Number(rollOptions.extra?.manaShield) || 0));
  const amplification = Math.max(0, Math.min(manaCap, Number(rollOptions.extra?.amplification) || 0));
  if (manaShield + amplification > manaCap) {
    ui.notifications?.warn(game.i18n.format("LASTARC.CastOptManaTradeCap", { max: manaCap }));
    return null;
  }

  const spent = castCategory === "none" || await actor.spendAction(castCategory);
  if (!spent) {
    ui.notifications?.warn(
      game.i18n.format("LASTARC.NoActionAvailable", {
        name: spell.name,
        category: game.i18n.localize(LAST_ARC.actionCategories[castCategory] ?? castCategory)
      })
    );
    return null;
  }

  // Casting in a threatened area without casting defensively provokes a
  // counterattack from every threatening creature (Chapter 8, p.140).
  if (rollOptions.provokes) {
    await markProvokingAction(actor, spell.name);
    await promptForActor(actor, game.i18n.format("LASTARC.CounterattackReasonCast", { name: actor.name, action: spell.name }));
  } else if (rollOptions.defensively && rollOptions.threatCount > 0) {
    // Counterspell answers even a defensive cast (helpers/spell-talents.mjs).
    await promptForActor(actor, game.i18n.format("LASTARC.CounterspellReasonDefensive", { name: actor.name, action: spell.name }), { counterspellOnly: true });
  }

  if (ceded) {
    await actor.update({ "system.resources.mp.value": 0 });
    await ceded.summoner.update({ "system.resources.mp.value": ceded.summoner.system.resources.mp.value - ceded.amount });
    ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><div class="attack-note">${
      game.i18n.format("LASTARC.ManaCedeCard", { name: ceded.summoner.name, amount: ceded.amount, spell: spell.name })}</div></div>` });
  } else if (cost > 0) await actor.update({ "system.resources.mp.value": mp.value - cost });

  const skill = actor.system.skills.spellcraft;
  // Adamant Spell: ignore the Break Gauge penalty on this Spellcraft
  // check specifically (skill.total already has it baked in, so
  // subtracting the penalty value cancels it back out).
  let spellcraftTotal = (activeKey === "adamant")
    ? (skill?.total ?? 0) - (actor.system.breakGauge?.penalty ?? 0)
    : (skill?.total ?? 0);
  // Situational modifier + casting defensively (from the dialog above).
  spellcraftTotal += rollOptions.modifier;
  // Gear rules: robes that add Spellcraft for one school of magick.
  const schoolBonus = spellcraftBonus(actor, system.school);
  spellcraftTotal += schoolBonus.value;
  // Talents: Verdant Force II; Mana Shield and Amplification's penalty.
  const talentSpellcraft = spellcraftTalentBonus(actor, system.school);
  spellcraftTotal += talentSpellcraft.value - manaShield - amplification;
  // Provoke / Vendetta: -5 (-2) when a provoked caster targets the provoker's allies.
  const spellProvoked = Array.from(game.user.targets).map(t => provokePenalty(actor, t.actor)).reduce((a, b) => (b.value < a.value ? b : a), { value: 0, sources: [] });
  spellcraftTotal += spellProvoked.value;
  // Dual Cast's -5 (-2), from helpers/spell-talents.mjs.
  spellcraftTotal += spellcraftModifier;
  // Spellcraft is a real named Skill check (LAST_ARC.skills.spellcraft),
  // so it's in-scope for Curse: Misfortune's automatic reroll-keep-lower,
  // same as rollSkill.
  const roll = await rollD20Contested("1d20 + @total", { total: spellcraftTotal }, actor, { zodiac: true });
  const natural = roll.dice[0]?.total ?? null;
  // castTotal is the Spellcraft result every Defence and tier is checked
  // against: the roll, plus Focused Spell's +5 when it's used below.
  let castTotal = roll.total;

  // Area of Effect (Chapter 8): an area spell — or one cast with Multi
  // High Arcana — resolves against EVERY targeted token (the area
  // template auto-targets everything under it, see helpers/area-
  // template.mjs). One Spellcraft roll, checked against each target's
  // own Defence; anything else only ever uses the first target.
  const isArea = !!(system.area?.shape && system.area.shape !== "none");
  const multiTarget = isArea || activeKey === "multi";
  const allTargets = Array.from(game.user.targets);
  // "Should you cast this spell on an unwilling target, the check must
  // beat the target's Will Defence" (Phase, Teleport): a willing target —
  // the caster, or a token on the caster's side — is affected without
  // the Defence check. A spell that can target "You" falls back to the
  // caster's own token when nothing is targeted.
  const unwillingOnly = /cast this spell on an unwilling target, the check must beat/i.test(system.special ?? "");
  const casterToken = actor.getActiveTokens?.()[0] ?? null;
  const chosenTargets = multiTarget ? allTargets : allTargets.slice(0, 1);
  if (!chosenTargets.length && unwillingOnly && /^\s*you\b/i.test(system.target ?? "") && casterToken) chosenTargets.push(casterToken);
  const isWilling = (token) => !!token && (token.actor === actor
    || (casterToken && token.document?.disposition === casterToken.document?.disposition));
  const target = chosenTargets[0];

  // Dragonphase (Fomalhaut): casting a spell sets (or clears) its
  // resistance to that spell's element.
  if (aeonOf(actor)?.dragonphase) {
    const element = DRAGONPHASE_TYPES.includes(system.damage?.type) ? system.damage.type : null;
    if ((actor.getFlag(game.system.id, "dragonphase") ?? null) !== element) await actor.setFlag(game.system.id, "dragonphase", element);
  }

  const gearNotes = [
    ...schoolBonus.sources.map(s => game.i18n.format("LASTARC.GearNote", { item: s, effect: `+${schoolBonus.value} Spellcraft` })),
    ...talentSpellcraft.sources.map(s => game.i18n.format("LASTARC.TalentNote", { talent: s }))
  ];
  if (manaShield) gearNotes.push(game.i18n.format("LASTARC.CastNoteManaShield", { value: manaShield }));
  if (spellProvoked.value) gearNotes.push(game.i18n.format("LASTARC.AtkNoteProvoked", { penalty: spellProvoked.value, sources: spellProvoked.sources.join(", ") }));
  if (doomfire) gearNotes.push(game.i18n.localize("LASTARC.CastNoteDoomfire"));
  if (castNote) gearNotes.push(castNote);
  if (amplification) gearNotes.push(game.i18n.format("LASTARC.CastNoteAmplification", { penalty: amplification, bonus: amplification * 2 }));

  // Focused Spell (Arcanist): +5, chosen after seeing the roll. Offered
  // only when it would turn a miss into a hit or reach a higher tier.
  const focus = focusedSpellAvailable(actor);
  if (focus) {
    const defenceOfTarget = (token) => {
      const ta = token?.actor;
      if (system.defenceType === "none" || !ta) return null;
      return spellDefenceOf(actor, ta, spell, system.defenceType).total;
    };
    const flips = chosenTargets.some(t => {
      if (unwillingOnly && isWilling(t)) return false;
      const d = defenceOfTarget(t);
      return d !== null && castTotal < d && castTotal + 5 >= d;
    });
    const tierThresholds = [system.tier1, system.tier2, system.tier3, system.tier4, system.tier5, system.tier6]
      .filter(t => t?.label && t.threshold !== null && t.threshold !== undefined).map(t => t.threshold);
    const higherTier = tierThresholds.some(th => castTotal < th && castTotal + 5 >= th);
    if ((flips || higherTier) && await confirmGearRule({ source: "Focused Spell", label: game.i18n.format("LASTARC.FocusedSpellPrompt", { total: castTotal, focused: castTotal + 5 }) })) {
      await spendTalentUse(actor, "focusedSpell", focus.per);
      castTotal += 5;
      gearNotes.push(game.i18n.format("LASTARC.CastNoteFocusedSpell", { total: castTotal }));
    }
  }
  // Trial of Faith / Divine Favour: a natural 1 / 20 gives MP.
  const naturalMpNote = await castNaturalMp(actor, natural);
  if (naturalMpNote) gearNotes.push(naturalMpNote);

  // Per-target resolution: Defence (with gear/Aeon adjustments), outcome,
  // and Mirror Shield evasion.
  const entries = [];
  for (const token of (chosenTargets.length ? chosenTargets : [null])) {
    const targetActor = token?.actor ?? null;
    const notes = [];
    // Gear rules: the target's own Defences against spells, and the
    // caster's gear lowering that Defence for its school.
    // Earth Shield / Arcane Supremacy (an Aeon's own Defence against
    // spells), Addle, and higher-level targets: see spellDefenceOf.
    const defenceGear = (system.defenceType !== "none" && targetActor)
      ? spellDefenceOf(actor, targetActor, spell, system.defenceType)
      : { value: 0, sources: [], total: null };
    const targetDefence = (system.defenceType !== "none") ? defenceGear.total : null;
    if (defenceGear.value) notes.push(game.i18n.format("LASTARC.GearDefenceNote", { items: defenceGear.sources.join(", "), value: defenceGear.value >= 0 ? `+${defenceGear.value}` : `${defenceGear.value}` }));

    let outcome;
    if (system.defenceType === "none") outcome = "hit";
    else if (unwillingOnly && isWilling(token)) outcome = "hit";
    else if (targetDefence === null) outcome = "unknown";
    else outcome = castTotal >= targetDefence ? "hit" : "miss";

    // Mirror Shield / Mirror Mail: a 20% chance each (they stack) for the
    // target to be unaffected by a spell, including an ally's.
    const evasion = targetActor ? wornRuleSum(targetActor, "spellEvasion", "chance") : 0;
    if (outcome === "hit" && evasion > 0) {
      const evadeRoll = await new Roll("1d100").evaluate();
      const evaded = evadeRoll.total <= evasion;
      notes.push(game.i18n.format(evaded ? "LASTARC.SpellEvaded" : "LASTARC.SpellNotEvaded", {
        name: token.name, roll: evadeRoll.total, chance: evasion,
        items: wornRules(targetActor, "spellEvasion").map(r => r.source).join(", ")
      }));
      if (evaded) outcome = "evaded";
    }
    entries.push({ token, targetActor, targetDefence, outcome, notes });
  }
  const anyHit = entries.some(e => e.outcome === "hit");
  const hits = entries.filter(e => e.outcome === "hit" && e.targetActor);
  // Each creature this spell is aimed at can react to it like an attack:
  // Block a Ref spell, Spelleater, Shield Ally (helpers/guard-talents.mjs).
  if (system.defenceType !== "none") {
    for (const e of entries) {
      if (!e.targetActor || e.targetActor === actor || isWilling(e.token)) continue;
      await e.targetActor.setFlag(game.system.id, "incomingAttack", incomingAttackData(castTotal, {
        actor, attackerName: actor.name, damageType: system.damage?.type || null, isArea,
        spell: { name: spell.name, defence: system.defenceType, mpCost: cost }
      }));
      if (e.outcome === "hit") await afterIncomingAttack(actor, e.targetActor, "hit", { isArea, extraTarget: true });
    }
  }

  // Pick the first tier (highest threshold first) whose threshold the
  // roll total meets, or whose threshold is blank (an "any success" tier).
  // The tier depends only on the roll, so it's shared by every target hit.
  const tiers = [system.tier1, system.tier2, system.tier3, system.tier4, system.tier5, system.tier6].filter(t => t?.label);
  tiers.sort((a, b) => (b.threshold ?? -Infinity) - (a.threshold ?? -Infinity));
  const reachedTier = anyHit
    ? tiers.find(t => t.threshold === null || t.threshold === undefined || castTotal >= t.threshold)
    : null;

  const categoryLabel = game.i18n.localize(LAST_ARC.actionCategories[system.castingTime] ?? system.castingTime);
  const outcomeLabels = { hit: "LASTARC.OutcomeHit", miss: "LASTARC.OutcomeMiss", unknown: "LASTARC.OutcomeNoTarget", evaded: "LASTARC.OutcomeSpellEvaded" };

  const lines = [`<div class="last-arc-attack">`];
  lines.push(`<strong>${spell.name}</strong> — ${categoryLabel}${activeKey ? ` (${game.i18n.localize(LAST_ARC.highArcana[activeKey].label)})` : ""}`);
  if (entries.length > 1) lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.AreaTargetsResolved", { count: entries.length })}</div>`);
  lines.push(rollOptionNotesHtml(rollOptions));
  for (const note of gearNotes) lines.push(`<div class="attack-note">${note}</div>`);
  for (const e of entries) {
    if (e.token && e.targetDefence !== null) {
      lines.push(`<div class="attack-target">${game.i18n.format("LASTARC.SpellVsDefence", {
        target: e.token.name,
        defenceType: game.i18n.localize(LAST_ARC.defences[system.defenceType]?.label ?? system.defenceType),
        defence: e.targetDefence
      })}</div>`);
    }
    for (const note of e.notes) lines.push(`<div class="attack-note">${note}</div>`);
    if (system.defenceType !== "none" || e.outcome === "evaded") {
      lines.push(`<div class="attack-outcome outcome-${e.outcome === "evaded" ? "miss" : e.outcome}">${game.i18n.localize(outcomeLabels[e.outcome])}</div>`);
    }
  }
  if (reachedTier) {
    lines.push(`<div class="attack-note"><strong>${reachedTier.label}</strong></div>`);
  }
  if (["distant", "enlarged", "lingering", "multi"].includes(activeKey)) {
    const reminderKeys = {
      distant: "LASTARC.HighArcanaReminderDistant",
      enlarged: "LASTARC.HighArcanaReminderEnlarged",
      lingering: "LASTARC.HighArcanaReminderLingering",
      multi: "LASTARC.HighArcanaReminderMulti"
    };
    lines.push(`<div class="attack-note">${game.i18n.localize(reminderKeys[activeKey])}</div>`);
  }
  if (system.special) {
    lines.push(`<div class="attack-note">${system.special}</div>`);
  }
  lines.push(`</div>`);

  await postD20Roll(roll, { actor, flavor: lines.join("") });
  await playItemAnimation(spell, target);

  // A tier that moves its target "+N steps on the Break Gauge" (healing
  // magick) moves each target hit up the gauge; an Empyrean Sceptre adds
  // a step to white magick that does. Not for spells on items ("the
  // target item").
  // Healing white magick (a tier that "is healed"): Healer's Blessing
  // adds HP per character level to the roll, Benediction also moves each
  // target +1 step on the Break Gauge, and Seraph's Pact gives the caster
  // temporary HP when an ally is the target.
  const healing = system.school === "white" && tierHeals(reachedTier);
  const talentCastNotes = [];
  if (healing && hasTalent(actor, "Benediction")) {
    for (const { targetActor } of hits) {
      const before = targetActor.system.breakGauge.value;
      await targetActor.shiftBreakGauge(-1);
      if (targetActor.system.breakGauge.value !== before) talentCastNotes.push(game.i18n.format("LASTARC.TalentBenediction", { name: targetActor.name }));
    }
  }
  if (system.school === "white" && hits.length && hasTalent(actor, "Seraph's Pact")
      && entries.some(e => e.outcome === "hit" && e.targetActor && e.targetActor !== actor && isWilling(e.token))) {
    const note = await grantTurnTempHp(actor, classLevelOf(actor, "Bishop"), "Seraph's Pact");
    if (note) talentCastNotes.push(note);
  }
  if (talentCastNotes.length) {
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack">${
      talentCastNotes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
  }

  const recovery = hits.length && reachedTier?.label
    && !/target item/i.test(reachedTier.label)
    ? reachedTier.label.match(/moved?\s+\+(\d+)\s+steps?\s+(?:up\s+|on\s+)?the Break Gauge/i) : null;
  if (recovery) {
    const bonus = wornRules(actor, "spellBreakRecovery").filter(r => r.school === system.school);
    const steps = Number(recovery[1]) + bonus.reduce((a, r) => a + (Number(r.value) || 0), 0);
    for (const { targetActor } of hits) {
      const before = targetActor.system.breakGauge.value;
      for (let i = 0; i < steps; i++) await targetActor.shiftBreakGauge(-1);
      const moved = before - targetActor.system.breakGauge.value;
      ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><div class="attack-note">${
        game.i18n.format("LASTARC.SpellBreakRecovery", { name: targetActor.name, steps: moved })
      }${bonus.length ? ` (${bonus.map(r => r.source).join(", ")} +${bonus.reduce((a, r) => a + (Number(r.value) || 0), 0)})` : ""}</div></div>` });
    }
  }

  // Area Effects (Chapter 10, p.168): a target the area spell missed
  // still takes half damage (none from behind improved cover, p.169),
  // without the spell's other effects.
  const areaMisses = (isArea && system.defenceType !== "none")
    ? entries.filter(e => e.outcome === "miss" && e.targetActor && !areaMissNoDamage(e.targetActor))
    : [];
  if (anyHit || areaMisses.length) {
    let damageFormula = reachedTier?.damageFormula || (tiers.length === 0 ? system.damage?.formula : "");
    if (damageFormula) {
      // Intensified Spell: double the damage dice.
      if (activeKey === "intensified") damageFormula = doubleDiceFormula(damageFormula);
      // Aeon affinity (Chapter 13, e.g. Sirius's Immolator): spells of
      // the Aeon's school that deal its damage type roll d8s, not d6s.
      // Set on the summoned Aeon actor by helpers/summoning.mjs.
      const dieUpgrade = actor.getFlag(game.system.id, "spellDieUpgrade");
      if (dieUpgrade && dieUpgrade.school === system.school && dieUpgrade.damageType === system.damage?.type) {
        damageFormula = damageFormula.replace(/(\d*)d6(?!\d)/g, "$1d8");
      }
      // Gear rules: wands and staves for this school and damage type,
      // "+1 die at maximum HP / at or below 1/4 HP" accessories, and
      // situational ones (e.g. outdoors) the caster confirms. These are
      // the caster's own, so they go into the one shared roll.
      const spellGear = spellDamageRules(actor, system.school, system.damage?.type);
      let gearDice = spellGear.dice + hpDamageDice(actor, system.damage?.type).dice;
      for (const rule of spellGear.situational) {
        if (await confirmGearRule(rule)) gearDice += Number(rule.dice) || 0;
      }
      damageFormula = addDice(damageFormula, gearDice);
      if (spellGear.perDie) damageFormula += ` + ${spellGear.perDie * diceCount(damageFormula)}`;
      const faces = primaryDieFaces(damageFormula);
      // Healer's Blessing I/II: +1/+2 HP per character level on white magick heals.
      const blessing = healing ? healersBlessingPerLevel(actor) : 0;
      if (blessing) damageFormula += ` + ${blessing * (actor.system.details?.level ?? 0)}`;
      // Amplification: double the Spellcraft penalty taken, as bonus damage.
      if (amplification && !healing) damageFormula += ` + ${amplification * 2}`;
      // NOTE 7 (Exploding Dice): applies to spell damage too.
      // Pass roll data so formulas can reference the caster's own stats
      // (e.g. "5 + @details.level" for level-scaled healing spells).
      const damageRoll = await new Roll(applyExplodingModifier(damageFormula), actor.getRollData()).evaluate();

      const damageFlavorParts = [game.i18n.format("LASTARC.RollSpellDamage", { spell: spell.name })];
      if (blessing) damageFlavorParts.push(game.i18n.format("LASTARC.TalentHealersBlessing", { hp: blessing * (actor.system.details?.level ?? 0) }));
      if (amplification && !healing) damageFlavorParts.push(game.i18n.format("LASTARC.CastNoteAmplificationDamage", { bonus: amplification * 2 }));
      const penetrating = hasTalent(actor, "Penetrating Spell");

      // Auto-apply to each target hit (Chapter 10) only for spells that
      // actually opposed a Defence (system.defenceType !== "none") — a
      // "none"-defence spell is typically an unopposed heal or buff, and
      // this system doesn't track a separate "healing" damage type, so
      // applying it as damage there would be wrong.
      if (system.defenceType !== "none") {
        const spellTypeLabel = system.damage?.type ? game.i18n.localize(LAST_ARC.damageTypes[system.damage.type] ?? system.damage.type) : "";
        const damaged = [...hits.map(h => ({ targetActor: h.targetActor, half: false })),
          ...areaMisses.map(m => ({ targetActor: m.targetActor, half: true }))];
        for (const { targetActor, half } of damaged) {
          const parts = [];
          if (half) parts.push(game.i18n.format("LASTARC.AreaMissHalf", { name: targetActor.name }));
          // Target-specific extra dice, rolled separately per target:
          // "takes +N dice" gear on the target, and Swarms/Packs/Hordes
          // (Chapter 16) "+2 dice of damage from area attacks" (+4 Horde).
          const extraDice = damageTakenRules(targetActor, system.damage?.type).dice
            + (isArea ? (targetActor.system?.swarmAreaDamageDiceBonus ?? 0) : 0);
          let total = damageRoll.total;
          if (extraDice > 0 && faces) {
            const extraRoll = await new Roll(applyExplodingModifier(`${extraDice}d${faces}`)).evaluate();
            total += extraRoll.total;
            parts.push(game.i18n.format("LASTARC.AreaExtraDice", { name: targetActor.name, dice: `${extraDice}d${faces}`, roll: extraRoll.total }));
          }
          // Arcane Supremacy (Fomalhaut): area spells that hit deal half.
          const halved = isArea && aeonOf(targetActor)?.halveAreaDamage;
          if (halved) parts.push(game.i18n.format("LASTARC.AeonAreaHalved", { name: targetActor.name }));
          if (half) total = Math.floor(total / 2);
          const result = await targetActor.applyDamage(halved ? Math.floor(total / 2) : total, {
            damageType: system.damage?.type || null, area: isArea,
            // Penetrating Spell (Arcanist): "treat their Break Threshold as 5 lower".
            thresholdShift: penetrating ? -5 : 0
          });
          parts.push(...damageResultNotes(targetActor, result, spellTypeLabel));
          await recordIncomingDamage(actor, targetActor, result);
          if (penetrating && !result.immune) parts.push(game.i18n.format("LASTARC.TalentPenetratingSpell", { name: targetActor.name }));
          // Enfeeble (Occultist): black magick that moves a target down the
          // Break Gauge moves it one more step.
          if (half) { damageFlavorParts.push(parts.join(" — ")); continue; }
          if (system.school === "black" && result.gaugeShifted && hasTalent(actor, "Enfeeble")) {
            const before = targetActor.system.breakGauge.value;
            await targetActor.shiftBreakGauge(1);
            if (targetActor.system.breakGauge.value !== before) parts.push(game.i18n.format("LASTARC.TalentExtraBreakStep", { talent: "Enfeeble", name: targetActor.name }));
          }
          // Searing Flame (Warlock): the step a fire spell (or Doomfire's
          // dark one) moves its target down the gauge is an Injury.
          if (result.gaugeShifted && hasTalent(actor, "Searing Flame")
              && ((system.school === "red" && system.damage?.type === "fire") || doomfire)) {
            parts.push(await searingFlameInjury(actor, targetActor));
          }
          damageFlavorParts.push(parts.join(" — "));
        }
      }

      await damageRoll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor }),
        flavor: damageFlavorParts.join(hits.length + areaMisses.length > 1 ? "<br>" : " — ")
      });
    }
  }

  // Spell conditions (Chapter 8/13): the statuses the reached tier puts
  // on or takes off each target hit — after damage, so a spell that both
  // damages and puts to sleep doesn't wake its own target. A "beat both
  // Ref and Fort" rider checks the same Spellcraft total against each
  // named Defence, with the same gear/Aeon adjustments as the primary.
  const defenceOf = (targetActor, defence) => spellDefenceOf(actor, targetActor, spell, defence).total;
  if (hits.length && reachedTier) {
    const conditionNotes = await applySpellConditions({ caster: actor, spell, tier: reachedTier, rollTotal: castTotal, hits, defenceOf });
    // Remember what it put on each target, for Spelleater and Rampart.
    for (const [targetActor, statuses] of conditionNotes.applied ?? []) {
      const inc = targetActor.getFlag(game.system.id, "incomingAttack");
      if (inc?.attackerUuid === actor.uuid && targetActor.isOwner) await targetActor.setFlag(game.system.id, "incomingAttack", { statuses });
    }
    // Pestilence (Necromancer): black magick statuses on living creatures deal 1d6 each per turn.
    if (system.school === "black") conditionNotes.push(...await applyPestilence(actor, conditionNotes.applied));
    if (conditionNotes.length) {
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="last-arc-attack"><strong>${game.i18n.format("LASTARC.SpellConditionTitle", { spell: spell.name })}</strong>${
          conditionNotes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
      });
    }
  }

  // Talent riders (Thunderclap, Galeforce, Geoburst): a damaging spell of
  // the right school and type that beats the target's Ref and Fort.
  const dealsDamage = !!(reachedTier?.damageFormula || (tiers.length === 0 && system.damage?.formula));
  const riders = (hits.length && dealsDamage && system.defenceType !== "none")
    ? spellRiderTalents(actor, system.school, system.damage?.type) : [];
  if (riders.length) {
    const riderNotes = [];
    for (const { targetActor } of hits) {
      const ref = defenceOf(targetActor, "reflex");
      const fort = defenceOf(targetActor, "fortitude");
      if (ref === null || fort === null || castTotal < ref || castTotal < fort) continue;
      if (!targetActor.isOwner) { riderNotes.push(game.i18n.format("LASTARC.SpellConditionNoPermission", { name: targetActor.name })); continue; }
      for (const rider of riders) {
        riderNotes.push(`${rider.talent}: ${await applyTimedStatus(targetActor, rider.status, actor, rider.turns)}`);
      }
    }
    if (riderNotes.length) {
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack">${
        riderNotes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
    }
  }

  // Addle and Fascinate on the targets this spell missed; a provoked
  // caster whose spell hits its provoker is no longer provoked.
  const markNotes = await afterSpellResolved(actor, spell, castTotal, entries);
  for (const { targetActor } of hits) await onAttackHit(actor, targetActor);
  if (markNotes.length) {
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack">${
      markNotes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
  }

  // Mana Shield: the Spellcraft penalty taken, as Ref until your next turn.
  if (manaShield) await applyTurnEffect(actor, "manaShield", "Mana Shield", manaShield);
  // Effusion: melee combos widen until your next turn after red magick.
  await afterSpellCast(actor, spell);

  return roll;
}

/**
 * Chat-card notes for one applyDamage result (dealt/DR/HP, temp HP,
 * resistance/weakness, Break threshold, lethal risk, immunity) — shared
 * by spell and performance damage, applied per target.
 * @param {Actor} targetActor
 * @param {object} result  LastArcActor#applyDamage's return value.
 * @param {string} typeLabel  Localized damage type, for immunity/affinity notes.
 * @returns {string[]}
 */
function damageResultNotes(targetActor, result, typeLabel) {
  if (result.immune) return [game.i18n.format("LASTARC.DamageImmune", { name: targetActor.name, type: typeLabel })];
  const notes = [];
  if (result.evasive) notes.push(game.i18n.format("LASTARC.TalentEvasiveHalved", { name: targetActor.name }));
  notes.push(game.i18n.format("LASTARC.DamageApplied", {
    name: targetActor.name,
    dealt: result.damageDealt,
    dr: result.damageReduction,
    hpAfter: result.hpAfter,
    hpMax: targetActor.system.resources.hp.max
  }));
  if (result.absorbedByTemp > 0) notes.push(game.i18n.format("LASTARC.DamageAbsorbedByTemp", { name: targetActor.name, amount: result.absorbedByTemp }));
  if (result.affinity === "resistant") notes.push(game.i18n.format("LASTARC.DamageResistant", { name: targetActor.name, type: typeLabel }));
  else if (result.affinity === "weak") notes.push(game.i18n.format("LASTARC.DamageWeakness", { name: targetActor.name, type: typeLabel }));
  if (result.gaugeShifted) notes.push(game.i18n.format("LASTARC.BreakThresholdBeaten", { name: targetActor.name }));
  if (result.lethalRisk) notes.push(game.i18n.format("LASTARC.LethalRiskWarning", { name: targetActor.name }));
  return notes;
}

/**
 * Use a bardic performance (Chapter 9): spends the configured action,
 * rolls a Perform check (1d20 + the Perform skill, plus an equipped
 * Instrument's Performance Bonus for Instrument-method performances),
 * compares it against the target's Will Defence for an opposed
 * performance, and rolls/applies its damage or MP-drain tier the same
 * way rollSpellCast resolves a spell's effect tiers.
 *
 * @param {Item} performance  The performance Item being used.
 * @returns {Promise<Roll|null>}
 */
export async function rollPerformanceUse(performance, { skipDialog = false, presetRoll = null, actionOverride = null, extraModifier = 0, extraNote = null } = {}) {
  const actor = performance.actor;
  if (!actor) return null;
  if (!checkAbilityLimit(actor, "performance")) return null;
  // Medley plays its later performances on the first one's check, for no
  // further action ("none"); Finale's performances can't be played again.
  const performCategory = actionOverride ?? performance.system.performTime;
  if (performCategory !== "none" && !checkActionLimit(actor, performCategory)) return null;
  const finaleBlock = finaleBlocked(actor, performance);
  if (finaleBlock) { ui.notifications?.warn(finaleBlock); return null; }

  const system = performance.system;

  // Silence (Chapter 13) names "Perform Instrument, Perform Oratory,
  // etc." as vocalization-dependent — but not Dance, which is a
  // physical performance, so only those two methods are refused here.
  if (actor.statuses?.has("silenced") && system.method !== "dance" && !performWhileSilenced(actor, system.method)) {
    ui.notifications?.warn(game.i18n.format("LASTARC.SilencedCannotPerform", { name: actor.name }));
    return null;
  }

  // Situational modifier and performing defensively (Chapter 9): asked
  // before the action is spent, so cancelling costs nothing.
  // Finale and Battle Voice are ticked here (helpers/perform-talents.mjs).
  const rollOptions = presetRoll
    ? { modifier: 0, notes: [], provokes: false, extra: {} }
    : await getRollOptions({ actor, kind: "perform", title: performance.name, method: system.method, skipDialog, extraOptions: performOptions(actor, performance) });
  if (!rollOptions) return null;

  const spent = performCategory === "none" || await actor.spendAction(performCategory);
  if (!spent) {
    ui.notifications?.warn(
      game.i18n.format("LASTARC.NoActionAvailable", {
        name: performance.name,
        category: game.i18n.localize(LAST_ARC.actionCategories[performCategory] ?? performCategory)
      })
    );
    return null;
  }
  const talentOpts = await spendPerformOptions(actor, performance, rollOptions.extra ?? {});

  // Performing in a threatened area without performing defensively
  // provokes, the same as casting (Chapter 9, p.156).
  if (rollOptions.provokes) {
    await markProvokingAction(actor, performance.name);
    await promptForActor(actor, game.i18n.format("LASTARC.CounterattackReasonPerform", { name: actor.name, action: performance.name }));
  } else if (rollOptions.defensively && rollOptions.threatCount > 0) {
    await promptForActor(actor, game.i18n.format("LASTARC.CounterspellReasonDefensive", { name: actor.name, action: performance.name }), { counterspellOnly: true });
  }

  // A Perform field for this method (Dance, Instrument, Oratory), if the
  // actor has added one, is the skill being rolled (Chapter 5).
  const performField = (actor.system.skillFieldTotals ?? []).find(f => f.skill === "perform" && f.field === system.method);
  const skill = performField ?? actor.system.skills.perform;
  // Instrument bonus (Chapter 7): only Instrument checks benefit from an
  // equipped Instrument's Performance Bonus — Dance/Oratory don't use
  // one at all.
  let instrumentBonus = 0;
  let instrumentName = "";
  if (system.method === "instrument") {
    const instrument = actor.items.find(i => i.type === "instrument" && i.system.equipped);
    if (instrument) {
      instrumentBonus = instrument.system.totalPerformBonus ?? instrument.system.performBonus ?? 0;
      instrumentName = instrument.name;
    }
  }

  // Situational modifier + performing defensively (from the dialog above).
  // Battle Voice: no penalties at all on this Perform Instrument check
  // (the dialog's, Medley's, and the Break Gauge's).
  const battleVoice = !!talentOpts.battleVoice;
  const performDefensivePenalty = battleVoice ? Math.max(0, rollOptions.modifier) : rollOptions.modifier;
  const medleyModifier = battleVoice ? Math.max(0, extraModifier) : extraModifier;
  const gaugeRelief = battleVoice ? -Math.min(0, actor.system.breakGauge?.penalty ?? 0) : 0;

  // Perform is a real named Skill check (LAST_ARC.skills.perform), so
  // it's in-scope for Curse: Misfortune's automatic reroll-keep-lower —
  // and this is the roll the Torban of Truth's own example ("reroll
  // natural 1's on Perform Instrument checks") hooks into via the
  // generic manual "Reroll" button below (see postD20Roll).
  const roll = presetRoll ?? await rollD20Contested("1d20 + @total + @instrument + @defensive + @medley", {
    total: (skill?.total ?? 0) + gaugeRelief,
    instrument: instrumentBonus,
    defensive: performDefensivePenalty,
    medley: medleyModifier
  }, actor, { zodiac: true });

  // Area of Effect (Chapter 9): an area performance resolves against
  // EVERY targeted token (auto-targeted by its area template) — one
  // Perform roll, checked against each target's own Will Defence.
  // Anything else only ever uses the first target.
  const isArea = !!(system.area?.shape && system.area.shape !== "none");
  const allTargets = Array.from(game.user.targets);
  const chosenTargets = isArea ? allTargets : allTargets.slice(0, 1);
  const entries = (chosenTargets.length ? chosenTargets : [null]).map(token => {
    const targetActor = token?.actor ?? null;
    const targetWill = system.opposesWill ? (targetActor?.system?.defences?.will?.total ?? null) : null;
    let outcome;
    if (!system.opposesWill) outcome = "hit";
    else if (targetWill === null) outcome = "unknown";
    else outcome = roll.total >= targetWill ? "hit" : "miss";
    return { token, targetActor, targetWill, outcome };
  });
  const anyHit = entries.some(e => e.outcome === "hit");
  const hits = entries.filter(e => e.outcome === "hit" && e.targetActor);

  // Pick the first tier (highest threshold first) whose threshold the
  // roll total meets, or whose threshold is blank (an "any success" tier).
  const tiers = [system.tier1, system.tier2, system.tier3, system.tier4, system.tier5, system.tier6].filter(t => t?.label);
  tiers.sort((a, b) => (b.threshold ?? -Infinity) - (a.threshold ?? -Infinity));
  const reachedTier = anyHit
    ? tiers.find(t => t.threshold === null || t.threshold === undefined || roll.total >= t.threshold)
    : null;

  const methodLabel = game.i18n.localize(LAST_ARC.performMethods[system.method]?.label ?? system.method);
  const outcomeLabels = { hit: "LASTARC.OutcomeHit", miss: "LASTARC.OutcomeMiss", unknown: "LASTARC.OutcomeNoTarget" };

  const lines = [`<div class="last-arc-attack">`];
  lines.push(`<strong>${performance.name}</strong> — ${methodLabel}${instrumentName ? ` (${instrumentName} +${instrumentBonus})` : ""}`);
  if (entries.length > 1) lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.AreaTargetsResolved", { count: entries.length })}</div>`);
  for (const e of entries) {
    if (e.token && e.targetWill !== null) {
      lines.push(`<div class="attack-target">${game.i18n.format("LASTARC.PerformVsWill", {
        target: e.token.name,
        defence: e.targetWill
      })}</div>`);
    }
    if (system.opposesWill) {
      lines.push(`<div class="attack-outcome outcome-${e.outcome}">${game.i18n.localize(outcomeLabels[e.outcome])}</div>`);
    }
  }
  if (reachedTier) {
    lines.push(`<div class="attack-note"><strong>${reachedTier.label}</strong></div>`);
  }
  // Performing in Melee (Chapter 9): threats and the defensive penalty
  // are counted by the Roll Options dialog above.
  lines.push(rollOptionNotesHtml(rollOptions));
  for (const note of [extraNote, ...talentOpts.notes, tenutoNote(actor, system.method)].filter(Boolean)) lines.push(`<div class="attack-note">${note}</div>`);
  if (system.special) {
    lines.push(`<div class="attack-note">${system.special}</div>`);
  }
  lines.push(`</div>`);

  // A Medley's later performances share the first one's roll.
  if (presetRoll) await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: lines.join("") });
  else await postD20Roll(roll, { actor, flavor: lines.join("") });

  // Bloodstring Lyre: heal 1 HP for each creature the performance
  // affects (the selected targets), and a natural 1 on the Instrument
  // check costs a persistent Break Gauge step for the encounter.
  const performHeal = performHealRules(actor, system.method);
  const affected = game.user.targets.size;
  if (anyHit && performHeal.value && affected) {
    const hp = actor.system.resources.hp;
    const healed = Math.min(hp.max - hp.value, performHeal.value * affected);
    if (healed > 0) await actor.update({ "system.resources.hp.value": hp.value + healed });
    ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><div class="attack-note">${
      game.i18n.format("LASTARC.GearPerformHeal", { item: performHeal.sources.join(", "), name: actor.name, hp: Math.max(0, healed), count: affected })}</div></div>` });
  }
  const persistentSource = presetRoll ? null : await persistentBreakOnNatural1(actor, system.method, roll.dice[0]?.total);
  if (persistentSource) {
    ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><div class="attack-note">${
      game.i18n.format("LASTARC.GearPersistentBreak", { item: persistentSource, name: actor.name })}</div></div>` });
  }

  if (anyHit) {
    const effectFormula = reachedTier?.damageFormula || (tiers.length === 0 ? system.damage?.formula : "");
    if (effectFormula) {
      // NOTE 7 (Exploding Dice): applies to a performance's damage/drain
      // dice too (Scamp's Nocturne's MP-loss die is explicitly called
      // out as "may explode" in the book; Savage Scherzo's damage dice
      // follow the same universal rule as everything else).
      const effectRoll = await new Roll(applyExplodingModifier(effectFormula), actor.getRollData()).evaluate();
      const faces = primaryDieFaces(effectFormula);
      // Finale: "double the effect of your bardic performance(s)".
      const effectMultiplier = talentOpts.finale ? 2 : 1;

      const resource = system.damage?.resource ?? "hp";
      const effectFlavorParts = [game.i18n.format(
        resource === "mp" ? "LASTARC.RollPerformanceMpDrain" : "LASTARC.RollPerformanceDamage",
        { performance: performance.name }
      )];
      if (effectMultiplier > 1) effectFlavorParts.push(game.i18n.localize("LASTARC.TalentFinaleDouble"));

      const perfTypeLabel = system.damage?.type ? game.i18n.localize(LAST_ARC.damageTypes[system.damage.type] ?? system.damage.type) : "";
      for (const { targetActor } of hits) {
        if (resource === "mp") {
          const result = await targetActor.applyMpLoss(effectRoll.total * effectMultiplier);
          effectFlavorParts.push(game.i18n.format("LASTARC.MpDrained", {
            name: targetActor.name,
            lost: result.mpLost,
            mpAfter: result.mpAfter
          }));
          continue;
        }
        const parts = [];
        // Swarms, Packs, and Hordes (Chapter 16): "take +2 dice of damage
        // from area attacks" (+4 for a Horde) — rolled per target.
        const extraDice = isArea ? (targetActor.system?.swarmAreaDamageDiceBonus ?? 0) : 0;
        let total = effectRoll.total;
        if (extraDice > 0 && faces) {
          const extraRoll = await new Roll(applyExplodingModifier(`${extraDice}d${faces}`)).evaluate();
          total += extraRoll.total;
          parts.push(game.i18n.format("LASTARC.AreaExtraDice", { name: targetActor.name, dice: `${extraDice}d${faces}`, roll: extraRoll.total }));
        }
        total *= effectMultiplier;
        const result = await targetActor.applyDamage(total, { damageType: system.damage?.type || null, area: isArea });
        parts.push(...damageResultNotes(targetActor, result, perfTypeLabel));
        effectFlavorParts.push(parts.join(" — "));
      }

      await effectRoll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor }),
        flavor: effectFlavorParts.join(hits.length > 1 ? "<br>" : " — ")
      });
    }
  }

  // Talents that start after a Perform check (Flourishes, Samba, Con Anima),
  // then Magnum Opus, Prayer and Divine Intervention (helpers/perform-talents.mjs).
  const performNotes = presetRoll ? [] : await afterPerformCheck(actor, system.method);
  performNotes.push(...await afterPerformResolved(actor, performance, { roll, entries, presetRoll: !!presetRoll }));
  if (performNotes.length) {
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack">${
      performNotes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
  }

  return roll;
}

/**
 * Use a technick: spends the appropriate action-economy slot (unless
 * its Action is "passive" — see item-technick.mjs) and its Mana Point
 * cost (if any), posting a warning and refusing to activate if either
 * isn't available. Technicks cover too wide a range of bespoke effects
 * to auto-resolve mechanically (see the item's Description), so this
 * just announces the activation.
 *
 * @param {Item} technick  The technick Item being used.
 * @returns {Promise<boolean>}  Whether the technick was successfully activated.
 */
export async function rollTechnickUse(technick) {
  const actor = technick.actor;
  if (!actor) return false;
  if (!checkAbilityLimit(actor, "technick")) return false;
  if (technick.system.actionType !== "passive" && !checkActionLimit(actor, technick.system.actionType)) return false;
  // Channel is automated, with Manafont and Divine Preservation (helpers/talent-marks.mjs).
  if (isNamed(technick, "Channel")) return useChannel(technick);
  // Dodge is rolled against the incoming attack, with Inquartata (helpers/guard-talents.mjs).
  if (isNamed(technick, "Dodge")) return useDodge(technick);
  // Mounted Combat is rolled against the attack on your mount (helpers/riding.mjs).
  if (isNamed(technick, "Mounted Combat")) return useMountedCombat(technick);

  const system = technick.system;
  const cost = system.manaCost ?? 0;
  const mp = actor.system.resources.mp;

  if (cost > mp.value) {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="last-arc-attack"><div class="attack-outcome outcome-miss">${
        game.i18n.format("LASTARC.NotEnoughMana", { name: technick.name, cost, current: mp.value })
      }</div></div>`
    });
    return false;
  }

  if (system.actionType !== "passive") {
    const spent = await actor.spendAction(system.actionType);
    if (!spent) {
      ui.notifications?.warn(
        game.i18n.format("LASTARC.NoActionAvailable", {
          name: technick.name,
          category: game.i18n.localize(LAST_ARC.actionCategories[system.actionType] ?? system.actionType)
        })
      );
      return false;
    }
  }

  if (cost > 0) await actor.update({ "system.resources.mp.value": mp.value - cost });

  const description = technick.system.description
    ? `<div class="attack-note">${technick.system.description}</div>`
    : "";

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${technick.name}</strong> — ${
      game.i18n.localize("LASTARC.TechnickActivated")
    }${description}</div>`
  });

  // Most technicks have no roll/target of their own (see this
  // function's header) — the user's current target (if any) is only
  // read here, for the rarer offensive technick whose animation is
  // configured as "ranged"/"melee" rather than "self".
  await playItemAnimation(technick, Array.from(game.user.targets)[0] ?? null);

  return true;
}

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
 * Whether a shield can block this incoming attack: a spell only when it
 * targets Ref, unless the shield blocks spells against any Defence
 * (Svalinn). Parry never meets spells.
 * @returns {string|null} why not
 */
export function blockRefusedReason(actor, incoming) {
  if (!incoming?.spell || incoming.spell.defence === "reflex") return null;
  const shield = actor.items.find(i => i.type === "armor" && i.system.category === "shield" && i.system.equipped);
  if (/block attacks and spells that target\s+any defence/i.test(String(shield?.system?.description ?? ""))) return null;
  return game.i18n.format("LASTARC.BlockSpellWrongDefence", { spell: incoming.spell.name ?? "?" });
}

/**
 * Block (Chapter 10): an opposed roll with the equipped shield against an
 * incoming attack's total, with the cumulative per-block penalty, the
 * shield's rerolls and its effects on a success. `protecting` is the
 * creature the attack was aimed at when blocking for someone else
 * (Shield Ally, Deflect); a success undoes the damage it took.
 * @returns {Promise<{result: object, blocked: boolean, notes: string[], shield: Item|null}>}
 */
export async function rollBlock(actor, incoming, { protecting = null, checkModifier = 0, checkKey = null, extraModifier = 0 } = {}) {
  // Ecranche: no cumulative block penalty while making a mounted charge.
  const shield = actor.items.find(i => i.type === "armor" && i.system.category === "shield" && i.system.equipped);
  const chargeExempt = !!actor.getFlag(game.system.id, "charging") && !!actor.system.mounted
    && wornRules(actor, "noChargeBlockPenalty").length > 0;
  const blocksUsed = chargeExempt ? 0 : (actor.getFlag(game.system.id, "blocksThisRound") ?? 0);
  // Which Weapon Skill resolves this roll: the equipped shield's own
  // size-derived skill (Chapter 7's Shield Sizes, LastArcActor's
  // equippedShieldSkill) takes precedence over this Action item's own
  // static checkKey, which only serves as a fallback (this Action
  // itself is "Requires a shield", so equippedShieldSkill should
  // normally be set whenever this roll actually happens).
  const skillKey = actor.system.equippedShieldSkill || checkKey || "shield";
  const skill = actor.system.weaponSkills[skillKey];
  // Shield Proficiency (Chapter 6): ignores the flat -5 shield skill
  // check penalty, and reduces the cumulative per-block penalty step
  // from -10 to -5 (-2 with the Shield Expert talent) — see
  // LastArcActor#_prepareCharacterData's shieldSkillCheckPenalty and
  // blockPenaltyStep.
  const blockArgs = {
    actor,
    skillTotal: skill?.total ?? 0,
    modifier: checkModifier + extraModifier + (actor.system.shieldSkillCheckPenalty ?? 0) + (actor.system.equippedShieldBlockBonus ?? 0) + (incoming.blockPenalty ?? 0) + (blocksUsed * (actor.system.blockPenaltyStep ?? -10)),
    fixedDefence: incoming.total,
    noTarget: true,
    // Ogre Shield: reroll natural 1s on block attempts.
    rerollOnes: itemRules(shield, "rerollNatural1").length > 0
  };
  let result = await resolveAttackRoll(blockArgs);
  const notes = [];
  const blocked = (r) => ["hit", "critical"].includes(r.outcome);

  // Shield rerolls on a failed block: Aspis while fighting defensively
  // and Heater Shield once per encounter keep the second roll; the
  // elemental shields keep the higher roll against their damage type.
  const rerolls = shield ? blockRerollRules(actor, shield, incoming) : [];
  if (!blocked(result) && rerolls.length && !hasMisfortune(actor)) {
    const rule = rerolls.find(r => r.keep === "higher") ?? rerolls[0];
    const ok = await confirmGearRule({ source: rule.source, label: game.i18n.format("LASTARC.BlockRerollPrompt", {
      item: rule.source, total: result.roll.total,
      keep: game.i18n.localize(rule.keep === "higher" ? "LASTARC.KeepHigher" : "LASTARC.KeepSecond")
    }) });
    if (ok) {
      const second = await resolveAttackRoll(blockArgs);
      if (rule.when === "oncePerEncounter") await shield.setFlag(game.system.id, "blockRerollUsed", game.combat?.id ?? "none");
      notes.push(game.i18n.format("LASTARC.BlockRerolled", { item: rule.source, first: result.roll.total, second: second.roll.total }));
      if (rule.keep !== "higher" || second.roll.total > result.roll.total) result = second;
    }
  }

  // Duelling Buckler: a natural 19-20 adds no cumulative penalty.
  const natural = result.roll?.dice[0]?.total ?? 0;
  const freeBlock = itemRules(shield, "blockNoPenaltyOnNatural").some(r => natural >= (Number(r.min) || 20));
  if (!chargeExempt && !freeBlock) await actor.setFlag(game.system.id, "blocksThisRound", (actor.getFlag(game.system.id, "blocksThisRound") ?? 0) + 1);
  if (freeBlock) notes.push(game.i18n.format("LASTARC.BlockNoPenalty", { item: shield.name }));
  // A fragile shield (Bronze Pelta) moves down its own Break Gauge on a natural 1.
  if (shield && natural === 1) await breakOnNatural1(shield);

  // Blocking for someone else: the caller undoes their damage (through the GM if need be).
  if (blocked(result) && !protecting) notes.push(...await onSuccessfulDefence(actor, incoming, shield));
  return { result, blocked: blocked(result), notes, shield };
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
