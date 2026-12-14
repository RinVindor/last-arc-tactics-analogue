/**
 * Attack rolls: weapons (melee, ranged, thrown), natural attacks and
 * artillery.
 */

import { blindsideAdjustment, cloakAndDaggerMargin, afterDamageDealt, hasClassFeature } from "../helpers/class-features.mjs";
import { aimReadyAgainst } from "../helpers/combat-assist.mjs";
import { LAST_ARC } from "../helpers/config.mjs";
import { isIncorporeal } from "../helpers/additional-traits.mjs";
import { getRollOptions, rollOptionNotesHtml } from "../apps/roll-options-dialog.mjs";
import {
  critThreshold, itemRules, wornRules, itemRuleSum, wornRuleSum, breakOnNatural1, confirmGearRule, hasFeature, stepPenalty, damageTakenRules
} from "../helpers/gear-rules.mjs";
import { getActorToken, squaresBetween, weaponReach } from "../helpers/threat.mjs";
import { attackBlockedByFightDefensively } from "../helpers/fight-defensively.mjs";
import { placeSquareAreaTemplate } from "../helpers/area-template.mjs";
import { areaMissNoDamage, rangePenalty } from "../helpers/cover-range.mjs";
import {
  canCounterattack, spendCounterattack, counterattackNote, counterattackTargetRules, counterattacksRemaining, counterattackLimit, disruptionNote, promptForActor, promptForCharge
} from "../helpers/counterattacks.mjs";
import {
  hasTalent, hasNotActedYet, backstabApplies, talentCritThreshold, isBowOrCrossbow, talentComboThreshold, gorefeast, isRaging
} from "../helpers/talents.mjs";
import { checkActionLimit } from "../helpers/action-limits.mjs";
import { bowTalentOptions, prepareBowTalents, crossfireTarget } from "../helpers/bow-talents.mjs";
import { condemnedFor, condemnReroll, leapingLanceApplies, hyperJumpNoRefPenalty, hyperJumpNoLungePenalty, lungeReach, stabAndGrabAllowed, mugThreshold } from "../helpers/talent-marks.mjs";
import { mountedSizePenalty } from "../helpers/riding.mjs";
import { tacticalGuardMax, bullRushNote } from "../helpers/technicks.mjs";
import { supernaturalHorrorReroll } from "../helpers/affliction-talents.mjs";
import { offerBackstabStatus, offerBeatdown, encircleApplies, naturesWrathReroll } from "../helpers/combat-talents.mjs";
import { sizeStepsSmaller, vehicleRef, startAttackRun } from "../helpers/naval.mjs";
import { effectiveGrip } from "../helpers/weapon-size.mjs";
import { strikeSpellDamage, battleTrance } from "../helpers/advanced-talents.mjs";
import { playItemAnimation, hasMisfortune, postD20Roll, resolveAttackRoll, coverNoteHtml, incomingAttackData, recordIncomingDamage, resolveExtraTarget, applyTurnEffect } from "./core.mjs";
import { rollExplodingDamage, primaryDieFaces, rollWeaponDamage, damageResultNotes } from "./damage.mjs";
import { rollAppliedPoisonAttack } from "./poison.mjs";
import { ruseHalvesDamage } from "../helpers/skill-actions.mjs";
import { ferociousGuardian } from "../helpers/quick-talents.mjs";
import { chargeMovementNote } from "../helpers/movement-rules.mjs";
import { endMoveForAction } from "../helpers/movement.mjs";
import { acrobaticStrikeBonus, movementTalentsAfterAttack } from "../helpers/movement-talents.mjs";
import { offerBullRush } from "../helpers/forced-movement.mjs";
import { offerFreePickpocket } from "../helpers/pickpocket.mjs";
import { attackerUnseenBy, revealOnAttack } from "../helpers/stealth.mjs";
import { calamityMisses, afterCursedAttack, markCursedAttack } from "../helpers/cursed-gear.mjs";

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
  // By the book, attacking ends a move in progress unless you have Running Attack (helpers/movement.mjs).
  else await endMoveForAction(actor, "primary", { attack: true });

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
  } else if (!hasMisfortune(actor) && await naturesWrathReroll(actor, resolvedNatural.outcome)) {
    // Nature's Wrath (Druid): in Beast Shape, reroll a miss, keeping the second.
    const second = await resolveAttackRoll(naturalArgs);
    naturalNotes.push(game.i18n.format("LASTARC.AtkNoteNaturesWrath", { first: resolvedNatural.roll.total, second: second.roll.total }));
    resolvedNatural = second;
  }
  if (resolvedNatural.provoked?.value) naturalNotes.push(game.i18n.format("LASTARC.AtkNoteProvoked", { penalty: resolvedNatural.provoked.value, sources: resolvedNatural.provoked.sources.join(", ") }));
  if (resolvedNatural.huntersMark?.attack) naturalNotes.push(game.i18n.format("LASTARC.AtkNoteHuntersMark", { bonus: resolvedNatural.huntersMark.attack }));
  naturalNotes.push(...(resolvedNatural.assistNotes ?? []));
  if (resolvedNatural.helpless) naturalNotes.push(game.i18n.format("LASTARC.AtkNoteHelpless", { name: resolvedNatural.target?.name ?? "" }));
  if (resolvedNatural.huntersMark?.defence) naturalNotes.push(game.i18n.format("LASTARC.AtkNoteHuntersMarkDefence", { bonus: resolvedNatural.huntersMark.defence }));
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
    const rollNaturalDamage = () => rollExplodingDamage(
      `${takenFormula} + @attrMod + @misc`,
      { attrMod, misc: attackConfig.misc ?? 0 },
      { actor, explodeExtraDice: (massacre ? 2 : 1) + taken.explodeShift, flavor: game.i18n.format("LASTARC.ExplodingDiceFor", { name: label }) }
    );
    let { roll: damageRoll, total } = await rollNaturalDamage();
    // Ferocious Guardian (Conjurer): reroll against an enemy threatening the summoner, keeping the higher.
    let ferocious = null;
    if (ferociousGuardian(actor, target?.actor ?? null)) {
      const second = await rollNaturalDamage();
      ferocious = { first: total, second: second.total };
      if (second.total > total) ({ roll: damageRoll, total } = second);
    }

    const typeLabel = game.i18n.localize(LAST_ARC.damageTypes[damageType] ?? damageType);
    const damageFlavor = [game.i18n.format("LASTARC.RollWeaponDamage", { weapon: label })];
    if (ferocious) damageFlavor.push(game.i18n.format("LASTARC.FerociousGuardian", ferocious));
    if (massacre) damageFlavor.push(game.i18n.format("LASTARC.GearSources", { sources: "Massacre" }));
    damageFlavor.push(game.i18n.format("LASTARC.DamageTypeLabel", { type: typeLabel }));

    const targetActor = target?.actor ?? null;
    if (targetActor) {
      // Ruse: the creature it was used on deals half damage to the feinter.
      const ruse = ruseHalvesDamage(actor, targetActor);
      if (ruse) damageFlavor.push(game.i18n.format("LASTARC.FeintRuseHalf", { name: targetActor.name }));
      const result = await targetActor.applyDamage(ruse ? Math.floor(total / 2) : total, { damageType });
      await recordIncomingDamage(actor, targetActor, result);
      damageFlavor.push(...await afterDamageDealt(actor, targetActor, result, { damageType, key: damageRoll }));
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

  // Attacking reveals a hidden beast (helpers/stealth.mjs).
  await revealOnAttack(actor);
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

  // The size difference from the current target, filled in (p.174).
  const firstTargetActor = Array.from(game.user.targets).find(t => t.actor && t.actor !== actor)?.actor ?? null;
  const sizeSteps = sizeStepsSmaller(actor, firstTargetActor);
  let dialogResult;
  try {
    dialogResult = await foundry.applications.api.DialogV2.prompt({
      window: { title: game.i18n.format("LASTARC.ArtilleryAttackDialogTitle", { name: artilleryItem.name }) },
      content: `
        <div class="form-group">
          <label>${game.i18n.localize("LASTARC.TargetSizeCategoriesSmaller")}</label>
          <input type="number" name="sizeCategoriesSmaller" value="${sizeSteps}" min="0" step="1">
        </div>
        <div class="form-group">
          <label><input type="checkbox" name="broadside" ${config.count > 1 ? "" : "disabled"}> ${game.i18n.localize("LASTARC.Broadside")}</label>
        </div>
        <div class="form-group">
          <label><input type="checkbox" name="attackRun" ${config.facing === "forward" ? "" : "disabled"}> ${game.i18n.localize("LASTARC.NavalAttackRun")}</label>
        </div>
      `,
      ok: {
        label: game.i18n.localize("LASTARC.RollArtilleryAttack"),
        callback: (evt, button) => ({
          sizeCategoriesSmaller: Math.max(0, parseInt(button.form.elements.sizeCategoriesSmaller.value, 10) || 0),
          broadside: button.form.elements.broadside.checked,
          attackRun: !!button.form.elements.attackRun?.checked
        })
      }
    });
  } catch (err) {
    // Dialog dismissed/cancelled.
    return null;
  }
  if (!dialogResult) return null;
  const { sizeCategoriesSmaller, broadside, attackRun } = dialogResult;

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
  // (An Attack Run lowers it by 2 until the pilot's next turn: helpers/naval.mjs.)
  const vehicleDefence = (targetActor) => (targetActor?.type === "vehicle" ? vehicleRef(targetActor) : null);

  // Attack Run (forward guns): +2 to hit, -2 Ref until the pilot's next turn.
  const modifier = sizePenalty + crewQuality.attack + (config.attackMisc ?? 0) + (attackRun ? 2 : 0);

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
  if (attackRun) lines.push(`<div class="attack-note">${game.i18n.localize("LASTARC.NavalAttackRunNote")}</div>`);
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
  if (attackRun) await startAttackRun(actor);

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

  // Weapon Sizes (p.85): the grip depends on the wielder's size.
  const grip = effectiveGrip(weapon, actor);
  if (grip.tooLarge) {
    ui.notifications?.warn(game.i18n.format("LASTARC.WeaponTooLarge", { name: actor.name, weapon: weapon.name }));
    return null;
  }
  const skillKey = grip.skill;
  const handedness = grip.handedness;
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
    // Furore (Berserker): while raging, Cleave is a primary action.
    if (hasFeature(actor, "Cleave")) {
      const furore = isRaging(actor) && hasClassFeature(actor, "Furore");
      extraOptions.push({ key: "cleave", label: i18n(furore ? "LASTARC.AtkOptCleaveFurore" : "LASTARC.AtkOptCleave") });
    }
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
        hint: i18n(handedness === "two" ? "LASTARC.AtkOptMightyStrikesTwo" : "LASTARC.AtkOptMightyStrikesHint")
      });
    }
    // Tactical Guard: up to -N to hit for +N Ref until your next turn.
    if (tacticalGuardMax(actor)) {
      extraOptions.push({
        key: "tacticalGuard", type: "number", min: 0, max: tacticalGuardMax(actor),
        value: Math.min(tacticalGuardMax(actor), actor.getFlag(game.system.id, "tacticalGuard") ?? 0),
        label: i18n("LASTARC.AtkOptTacticalGuard", { max: tacticalGuardMax(actor) })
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
  // The Aim action (helpers/combat-assist.mjs) ticks it: two minor actions at this target.
  const aimed = ranged && aimReadyAgainst(actor, firstTarget?.actor ?? null);
  if (aimGear || deadlyAim || focusedShot || aimed) {
    const aimSources = [aimed ? i18n("LASTARC.AimAction") : null, aimGear ? weapon.name : null, deadlyAim ? "Deadly Aim" : null, focusedShot ? "Focused Shot" : null].filter(Boolean);
    extraOptions.push({ key: "aiming", label: i18n("LASTARC.AtkOptAiming"), hint: aimSources.join(", "), checked: aimed });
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
  // Sharpshot and Apex Arrow (Shikari, helpers/bow-talents.mjs).
  if (ranged && !counterattack) extraOptions.push(...bowTalentOptions(actor, weapon));

  // Talent options (helpers/talents.mjs). Backstab and Stab and Grab use
  // the dialog's own Flanking box, which is ticked from token positions.
  // Undetected: ticked when the attacker is hidden from its target
  // (helpers/stealth.mjs); high ground stays the player's call.
  const hiddenShotTalents = ranged ? ["Deadly Range", "Ambuscade"].filter(n => hasTalent(actor, n)) : [];
  const unseenByTarget = attackerUnseenBy(actor, Array.from(game.user.targets)[0] ?? null);
  if (hiddenShotTalents.length) extraOptions.push({ key: "hiddenShot", label: i18n("LASTARC.AtkOptHiddenShot"), hint: hiddenShotTalents.join(", "), checked: unseenByTarget });
  const canDoubleHand = !ranged && ["one", "light"].includes(handedness) && hasTalent(actor, "Double Hand");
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
  // Break Blade (Gladiator): a melee or thrown hit may move the weapon -1 step for +1 die.
  const canBreakBlade = (!ranged || !isBowOrCrossbow(weapon)) && !!weapon.system.breakGauge
    && (weapon.system.breakGauge.value ?? 0) < 5 && hasClassFeature(actor, "Break Blade");
  if (canBreakBlade) extraOptions.push({ key: "breakBlade", label: i18n("LASTARC.AtkOptBreakBlade") });

  // Situational modifier and shooting into melee (Chapter 10) come from
  // the Roll Options dialog, which pre-checks "into melee" when an ally
  // of the attacker stands next to the target (or the sheet's Ranged
  // Into Melee toggle is on). Precise Shot makes that penalty 0.
  // Encircle (Shikari): a bow or crossbow within point-blank range flanks.
  const encircle = ranged && encircleApplies(actor, weapon, getActorToken(actor), Array.from(game.user.targets)[0] ?? null);
  const rollOptions = await getRollOptions({
    actor,
    kind: "attack",
    title: weapon.name,
    isRanged: ranged,
    encircle,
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
  // Tactical Guard: only on a primary-action melee attack, not a counterattack.
  const tacticalGuard = (ranged || opt.counterattack) ? 0 : Math.max(0, Math.min(tacticalGuardMax(actor), Number(opt.tacticalGuard) || 0));
  const aiming = !!opt.aiming;
  const barrage = volley && !!opt.barrage;
  const isCounter = !ranged && !!opt.counterattack;
  const flanked = (!ranged || encircle) && !!rollOptions.flanking;
  const hiddenShot = ranged && !!opt.hiddenShot;
  const doubleHand = canDoubleHand && !!opt.doubleHand;
  const manaBurn = canManaBurn && !!opt.manaBurn;
  const breakBlade = canBreakBlade && !!opt.breakBlade;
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
  if (tacticalGuardMax(actor) && !opt.counterattack && tacticalGuard !== (actor.getFlag(game.system.id, "tacticalGuard") ?? 0)) await actor.setFlag(game.system.id, "tacticalGuard", tacticalGuard);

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

  // Sharpshot (a minor action) and Apex Arrow (every creature between you
  // and a point-blank target, ignoring DR): checked and paid for here,
  // once nothing else can call the attack off.
  const bowTalents = ranged ? await prepareBowTalents(actor, weapon, opt, { firstTarget, conflicts: volley }) : { notes: [], extraTargets: [] };
  if (!bowTalents) return null;
  if (bowTalents.sharpshot && volley) { ui.notifications?.warn(i18n("LASTARC.AtkOptionsConflict")); return null; }
  const apexArrow = !!bowTalents.apexArrow;
  if (apexArrow) targets = [firstTarget, ...bowTalents.extraTargets];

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
  // Charge's movement (helpers/movement-rules.mjs): flag a charge with no
  // Charge action, or fewer than 2 squares moved, for the GM.
  const chargeWarning = charging ? chargeMovementNote(actor) : null;
  if (chargeWarning) notes.push(chargeWarning);
  // By the book, attacking ends a move in progress unless you have Running Attack.
  if (!isCounter) await endMoveForAction(actor, "primary", { attack: true });
  // Acrobatic Strike: +2 against a creature juked past this turn (helpers/movement-talents.mjs).
  const acrobaticStrike = ranged ? 0 : acrobaticStrikeBonus(actor, firstTarget);
  if (acrobaticStrike) { optionModifier += acrobaticStrike; notes.push(i18n("LASTARC.AtkNoteAcrobaticStrike", { bonus: signed(acrobaticStrike) })); }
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
    notes.push(i18n("LASTARC.AtkNoteMightyStrikes", { penalty: signed(-mightyStrikes), bonus: signed(mightyStrikes * (handedness === "two" ? 2 : 1)) }));
  }
  if (lunge) notes.push(i18n("LASTARC.AtkNoteLunge", { reach: lungeReach(actor, leapingLance) }));
  if (tacticalGuard) {
    optionModifier -= tacticalGuard;
    notes.push(i18n("LASTARC.AtkNoteTacticalGuard", { penalty: signed(-tacticalGuard), bonus: signed(tacticalGuard) }));
  }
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
  notes.push(...bowTalents.notes);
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
    // Tactical Withdrawal: +5 Ref against counterattacks. Blindside
    // (Assassin): a flanked target is treated as flat-footed.
    defenceBonus: counterTarget.defenceBonus + blindsideAdjustment(actor, firstTarget?.actor ?? null, flanked),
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
  } else if (!hasMisfortune(actor) && await naturesWrathReroll(actor, resolved.outcome)) {
    const second = await resolveAttackRoll(attackArgs);
    notes.push(i18n("LASTARC.AtkNoteNaturesWrath", { first: resolved.roll.total, second: second.roll.total }));
    resolved = second;
  }
  // Supernatural Horror (Vampyrism): reroll a missed melee attack on a
  // living humanoid, keeping the higher result.
  if (!hasMisfortune(actor) && await supernaturalHorrorReroll(actor, resolved.target?.actor ?? null, resolved.outcome, ranged)) {
    const second = await resolveAttackRoll(attackArgs);
    const keep = second.roll.total >= resolved.roll.total ? second : resolved;
    notes.push(i18n("LASTARC.AtkNoteSupernaturalHorror", { first: resolved.roll.total, second: second.roll.total, kept: keep.roll.total }));
    resolved = keep;
  }
  // Crossfire (Shikari): once per turn, a missed shot rerolled against a
  // creature directly between you and the first target.
  if (ranged && !apexArrow && !hasMisfortune(actor) && targets.length <= 1) {
    const cross = await crossfireTarget(actor, weapon, { outcome: resolved.outcome, target: resolved.target, areaAttack });
    if (cross) {
      const newRange = attackerToken ? rangePenalty(actor, weapon, attackerToken, cross) : null;
      const second = await resolveAttackRoll({
        ...attackArgs, targetToken: cross,
        skillTotal: attackArgs.skillTotal - (range?.penalty ?? 0) + (newRange?.penalty ?? 0),
        defenceBonus: blindsideAdjustment(actor, cross.actor ?? null, false)
      });
      notes.push(i18n("LASTARC.AtkNoteCrossfire", { first: resolved.roll.total, name: resolved.target?.name ?? "?", target: cross.name }));
      resolved = second;
    }
  }
  if (resolved.provoked?.value) notes.push(i18n("LASTARC.AtkNoteProvoked", { penalty: resolved.provoked.value, sources: resolved.provoked.sources.join(", ") }));
  if (resolved.huntersMark?.attack) notes.push(i18n("LASTARC.AtkNoteHuntersMark", { bonus: resolved.huntersMark.attack }));
  for (const note of resolved.assistNotes ?? []) notes.push(note);
  if (resolved.helpless) notes.push(i18n("LASTARC.AtkNoteHelpless", { name: resolved.target?.name ?? "" }));
  if (resolved.huntersMark?.defence) notes.push(i18n("LASTARC.AtkNoteHuntersMarkDefence", { bonus: resolved.huntersMark.defence }));
  const { roll, outcome, targetDefence, target, concealmentPenalty } = resolved;
  if (resolved.rerolledOnes) notes.push(i18n("LASTARC.AtkNoteRerolledOnes", { item: weapon.name, count: resolved.rerolledOnes }));

  // Cleave and Volley: the same roll against every other selected target.
  const results = [{ target, targetDefence, outcome }];
  if ((cleaving || volley || apexArrow) && targets.length > 1) {
    for (const t of targets.slice(1)) {
      results.push(await resolveExtraTarget(t, roll, { actor, isRanged: ranged, critThreshold: threshold, attackerName: actor.name, blockPenalty, weaponUuid: weapon.uuid, damageType: attackDamageType, isArea: areaAttack, aiming: ranged && aiming }));
    }
  }

  // Cursed gear (helpers/cursed-gear.mjs): Calamity Greatmaul's natural
  // 15 or less misses; Blood Sword's natural 1; Doom Flail and
  // Traitorous Bow on a miss; Gandring's hunger is tracked.
  const attackNatural = roll.dice[0]?.total ?? null;
  const isHit = (r) => ["critical", "hit"].includes(r.outcome);
  if (results.some(isHit) && await calamityMisses(actor, weapon, attackNatural)) {
    for (const r of results) if (isHit(r)) r.outcome = "miss";
  }
  await markCursedAttack(actor, weapon);
  await afterCursedAttack(actor, weapon, { natural: attackNatural, missed: !isHit(results[0]) });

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
  // Attacking reveals a hidden attacker to everyone in sight and ends
  // Invisibility and Vanish; after a ranged attack, a Snipe button
  // (helpers/stealth.mjs).
  const unseenTargets = new Set(results.filter(r => attackerUnseenBy(actor, r.target)).map(r => r.target));
  await revealOnAttack(actor, { ranged });

  // Charging and fighting defensively last until the start of your next turn.
  if (charging) await applyTurnEffect(actor, "charging", i18n("LASTARC.TurnEffectCharging"), -2);
  // Boar Spear: charging into its reach lets its wielder counterattack.
  if (charging) await promptForCharge(actor);
  // Hyper Jump 1 (Dragoon): no Lunge Ref penalty with a polearm.
  if (lunge && !hyperJumpNoLungePenalty(actor, weapon)) await applyTurnEffect(actor, "lunge", i18n("LASTARC.TurnEffectLunge"), -2);
  if (tacticalGuard) await applyTurnEffect(actor, "tacticalGuard", i18n("LASTARC.TurnEffectTacticalGuard"), tacticalGuard);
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
  // Break Blade: the weapon moves -1 step once, on the attack's first hit.
  let bladeBroken = false;
  for (const r of results) {
    // Brutal Assault (Barbarian): "While raging, whenever you miss with a
    // melee attack... you still deal damage equal to your Str modifier,
    // or x2 your Str modifier if the attack was made with a 2-handed weapon."
    if (!ranged && ["miss", "fumble"].includes(r.outcome) && r.target?.actor && isRaging(actor) && hasTalent(actor, "Brutal Assault")) {
      const str = Math.max(0, actor.system.attributes?.str?.mod ?? 0) * (handedness === "two" ? 2 : 1);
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
    // Bull Rush: a charge that hits may push the target back 1 square.
    const bullRush = charging ? bullRushNote(actor, r.target?.actor) : null;
    // Bull Rush: the card carries a button that pushes the target back (helpers/forced-movement.mjs).
    if (bullRush) offerBullRush(actor, r.target, bullRush);
    // Beatdown (Gladiator): a charge that hits may knock the target prone.
    const beatdown = charging ? await offerBeatdown(actor, r.target?.actor ?? null) : null;
    if (beatdown) ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><strong>Beatdown</strong><div class="attack-note">${beatdown}</div></div>` });
    if (breakBlade && !bladeBroken && (weapon.system.breakGauge?.value ?? 0) < 5) {
      await weapon.update({ "system.breakGauge.value": (weapon.system.breakGauge.value ?? 0) + 1 });
      bladeBroken = true;
      ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><strong>Break Blade</strong><div class="attack-note">${
        i18n("LASTARC.FeatureBreakBlade", { item: foundry.utils.escapeHTML(weapon.name) })}</div></div>` });
    }
    const beatsFort = refFortRules.length && r.target?.actor
      && roll.total >= (r.target.actor.system.defences?.fortitude?.total ?? Infinity);
    // Deadly Aim doesn't stack with Rapid Shot; Barrage adds +2 dice.
    const optionDice = (rapidShot ? 1 : 0) + (twinBothHit ? 1 : 0) + (rapidStrike ? 1 : 0) + (powerAttack ? 1 : 0)
      + (aiming && deadlyAim && !rapidShot ? 1 : 0) + (barrage ? 2 : 0) + (bladeBroken ? 1 : 0);
    // Swarms, Packs and Hordes (Chapter 16): "+2 dice of damage from
    // area attacks" (+4 for a Horde) — Volley and Barrage are area attacks.
    const swarmDice = areaAttack ? (r.target?.actor?.system?.swarmAreaDamageDiceBonus ?? 0) : 0;
    const extraDice = (beatsFort ? refFortRules.reduce((a, x) => a + (Number(x.dice) || 0), 0) : 0) + optionDice + swarmDice;
    // Backstab needs a single target; Opening Shot a ranged attack on a
    // creature that hasn't acted yet this combat.
    const backstab = backstabApplies({
      actor, weapon, ranged, singleTarget: results.length === 1 && !cleaving && !volley && !apexArrow,
      // A target that can't see the attacker is flat-footed against it (helpers/stealth.mjs).
      flanked: flanked || unseenTargets.has(r.target), hidden: hiddenShot, targetActor: r.target?.actor ?? null
    });
    const openingShot = ranged && hasTalent(actor, "Opening Shot") && hasNotActedYet(r.target);
    // Lacerate needs the Backstab to beat Fort as well as Ref.
    // Cloak and Dagger (Assassin): a Backstab that beat Ref by enough treats the target as weak.
    const cloakMargin = backstab ? cloakAndDaggerMargin(actor) : null;
    const cloakWeak = cloakMargin !== null && r.targetDefence !== null && r.targetDefence !== undefined && roll.total - r.targetDefence >= cloakMargin;
    const lacerate = backstab && hasTalent(actor, "Lacerate") && !!r.target?.actor
      && roll.total >= (r.target.actor.system.defences?.fortitude?.total ?? Infinity);
    await rollWeaponDamage(weapon, {
      critical: ranged && r.outcome === "critical",
      ammo, target: r.target, extraDice, charging: charging || leapingLance, cleave: cleaving, aiming,
      flatBonus: mightyStrikes * (handedness === "two" ? 2 : 1),
      counterattack: isCounter,
      backstab, doubleHand, manaBurn, ignoreDR: openingShot || apexArrow, area: areaAttack,
      ignoreDRNote: (apexArrow && !openingShot) ? i18n("LASTARC.TalentApexArrowDR", { name: r.target?.name ?? "" }) : null,
      leapingLance, refMargin: Math.max(0, roll.total - (r.targetDefence ?? roll.total)), lacerate, forceWeak: cloakWeak, regainKey: roll
    });
    // Hyphema / Aphonia (Assassin): a Backstab that beat Ref and Fort may blind or silence.
    if (backstab && r.target?.actor && roll.total >= (r.target.actor.system.defences?.fortitude?.total ?? Infinity)) {
      const note = await offerBackstabStatus(actor, r.target.actor);
      if (note) ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><strong>Backstab</strong><div class="attack-note">${note}</div></div>` });
    }
    // Stab and Grab: the free pickpocket, as a button on its own card (helpers/pickpocket.mjs).
    if (stabAndGrab && r.target) await offerFreePickpocket(actor, r.target);
    // Galvanic / Gelid / Scorching Strike: their own damage roll on a melee hit.
    if (!ranged) await strikeSpellDamage(actor, r.target);

    // Injury Poison (Chapter 7): "attack and contracted via damage or
    // contact" — a weapon this hit was made with may be carrying an
    // Injury poison (see LastArcItem#applyToWeapon); any hit (including a
    // critical) delivers it, applying a persistent recurring effect that
    // automatically attacks the target's Fort Defence at the start of
    // each of their turns from now on (see rollAppliedPoisonAttack).
    if (weapon.system.appliedPoison?.active) await rollAppliedPoisonAttack(weapon, r.target, { ammo });
  }
  const gorefeastNote = await gorefeast(actor, hitActors, cleaving);
  // Battle Trance (Battlemage): a melee combo keeps a strike spell going.
  if (!ranged && outcome === "critical" && !charging && !cleaving) await battleTrance(actor);
  if (gorefeastNote) ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><div class="attack-note">${gorefeastNote}</div></div>` });

  // Rolling Flurry, Strafing Fire, Pinning Shot, Fleche (helpers/movement-talents.mjs).
  await movementTalentsAfterAttack(actor, { weapon, ranged, outcome, results, areaAttack, charging, cleaving });

  // Whether it hit anything (Reprise refunds a use when a Riposte hits).
  roll.lastArcHit = hitActors.length > 0;
  return roll;
}
