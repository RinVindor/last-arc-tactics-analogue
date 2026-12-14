/**
 * Spellcasting: the cast roll, spell defences and the higher-level
 * target bonus.
 */

import { canUseHighArcana } from "../helpers/high-arcana.mjs";
import { hasRaceTrait } from "../helpers/hero-points.mjs";
import { afterDamageDealt, hasClassFeature, sacredShieldBonus } from "../helpers/class-features.mjs";
import { offerBloodMagick, offerDarkRenewal, enspellCategory } from "../helpers/combat-talents.mjs";
import { aidSpellBonus } from "../helpers/combat-assist.mjs";
import { LAST_ARC } from "../helpers/config.mjs";
import { getRollOptions, rollOptionNotesHtml } from "../apps/roll-options-dialog.mjs";
import {
  wornRules, wornRuleSum, hpDamageDice, addDice, diceCount, spellcraftBonus, spellMpReduction, spellDamageRules, spellDefenceAdjustment, confirmGearRule, hasFeature, classLevelOf, damageTakenRules
} from "../helpers/gear-rules.mjs";
import { manaCedeFor } from "../helpers/summoning.mjs";
import { aeonOf, aeonDefenceBonus, DRAGONPHASE_TYPES } from "../helpers/aeons.mjs";
import { coverBonus, areaMissNoDamage } from "../helpers/cover-range.mjs";
import { markProvokingAction, promptForActor } from "../helpers/counterattacks.mjs";
import { applySpellConditions, applyTimedStatus, parseSpellConditions } from "../helpers/spell-conditions.mjs";
import { isImmuneToEffect, secondaryEffectsBlockedBy } from "../helpers/status-immunity.mjs";
import { refVsSpellsBonus } from "../helpers/performance-effects.mjs";
import { applySpellEffects, applySpellBreakSteps, spellMakesStepsPersistent, addPersistentSpellSteps, clearPersistentSpellSteps } from "../helpers/spell-effects.mjs";
import {
  hasTalent, tierHeals, healersBlessingPerLevel, spellcraftTalentBonus, spellRiderTalents, focusedSpellAvailable, spendTalentUse, manaTradeCap, castNaturalMp, grantTurnTempHp, afterSpellCast
} from "../helpers/talents.mjs";
import { checkActionLimit, checkAbilityLimit } from "../helpers/action-limits.mjs";
import { provokePenalty, onAttackHit, addleAdjustment, afterSpellResolved, applyPestilence, searingFlameInjury } from "../helpers/talent-marks.mjs";
import { afterIncomingAttack } from "../helpers/guard-talents.mjs";
import { playItemAnimation, rollD20Contested, postD20Roll, incomingAttackData, recordIncomingDamage, applyTurnEffect } from "./core.mjs";
import { applyExplodingModifier, doubleDiceFormula, primaryDieFaces, damageResultNotes } from "./damage.mjs";
import { daemonStaffFor, rerollOnesFormula, daemonStaffBacklash } from "../helpers/cursed-gear.mjs";
import { largeTargetDice } from "../helpers/minor-rules.mjs";
import { dispelDefenceShift, markDispellableStatuses, dispelTarget } from "../helpers/dispel.mjs";
import { isNamed } from "../helpers/item-keys.mjs";
import { chainTargets } from "../helpers/area-options.mjs";
import { manaBladeOptions, useManaBlade, itemSpellRule, castOnItem } from "../helpers/quick-talents.mjs";
import { applySpellMovement, offerTeleport, isTeleportSpell, offerSpellBreakFree } from "../helpers/forced-movement.mjs";
import { isZoneSpell, placeSpellZone } from "../helpers/spell-zones.mjs";
import { areAllies } from "../helpers/sides.mjs";
import { castIlluminate } from "../helpers/light.mjs";
import { revealOnAttack, castInvisibility } from "../helpers/stealth.mjs";
import { isStrikeSpell, startStrikeSpell, offerNecroticHealing, afterBanish } from "../helpers/advanced-talents.mjs";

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
  let base = targetActor?.system?.defences?.[defence]?.total;
  // Strength of Spirit (Gnome): Will in place of Fort against spells, if higher.
  const will = targetActor?.system?.defences?.will?.total;
  const spirit = defence === "fortitude" && Number.isFinite(will) && Number.isFinite(base) && will > base && hasRaceTrait(targetActor, "Strength of Spirit");
  if (spirit) base = will;
  const adj = spellDefenceAdjustment(caster, targetActor, spell.system.school, defence);
  const out = { value: adj.value, sources: [...adj.sources] };
  if (spirit) out.sources.push("Strength of Spirit (Will)");
  const aeon = aeonDefenceBonus(targetActor, { defence, spell: true });
  out.value += aeon.value;
  out.sources.push(...aeon.sources);
  const addle = addleAdjustment(caster, targetActor);
  if (addle) { out.value += addle; out.sources.push("Addle"); }
  const higher = higherLevelSpellBonus(caster, targetActor, spell);
  if (higher) { out.value += higher.value; out.sources.push(higher.source); }
  // Dispel on an ally: "their Will Defence is treated as 5 lower".
  const dispelShift = dispelDefenceShift(caster, targetActor, spell, defence);
  if (dispelShift) { out.value += dispelShift.value; out.sources.push(dispelShift.source); }
  // Cover (p.168): +5/+10 against spells that target Ref.
  if (defence === "reflex") {
    // Chanter's Etude: Ref Defence against spells.
    const etude = refVsSpellsBonus(targetActor);
    if (etude) { out.value += etude; out.sources.push(`Chanter's Etude +${etude}`); }
    // Sacred Shield (Paladin): +half class level Ref next to an allied paladin, spells too.
    const sacredShield = sacredShieldBonus(targetActor);
    if (sacredShield.value) { out.value += sacredShield.value; out.sources.push(`Sacred Shield (${sacredShield.source}) +${sacredShield.value}`); }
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
  // Enspell (Battlemage): the three Strike spells as a minor action.
  let castCategory = actionOverride ?? enspellCategory(actor, spell, spell.system.castingTime);
  if (castCategory !== "none" && !checkActionLimit(actor, castCategory)) return null;

  const system = spell.system;
  // Only a High Arcana the caster has learned (helpers/high-arcana.mjs).
  let activeKey = Object.entries(system.highArcanaActive).find(([, active]) => active)?.[0] ?? null;
  if (activeKey && !canUseHighArcana(actor, activeKey)) {
    ui.notifications?.warn(game.i18n.format("LASTARC.HighArcanaNotLearned", { name: actor.name, arcana: game.i18n.localize(LAST_ARC.highArcana[activeKey].label) }));
    activeKey = null;
  }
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
  // Surecast (Archmage): a spell of a primary action or less may be cast
  // defensively as an all-out action, with no penalty for doing so.
  const canSurecast = ["primary", "secondary", "minor"].includes(castCategory) && hasClassFeature(actor, "Surecast");
  // Mana Blade (Spellblade): cast red magick through a melee weapon.
  manaOptions.push(...manaBladeOptions(actor, spell));
  if (canSurecast) manaOptions.push({ key: "surecast", label: game.i18n.localize("LASTARC.CastOptSurecast") });
  const rollOptions = await getRollOptions({ actor, kind: "spell", title: spell.name, skipDialog, extraOptions: manaOptions });
  if (!rollOptions) return null;
  if (canSurecast && rollOptions.extra?.surecast) {
    if (!checkActionLimit(actor, "allOut")) return null;
    castCategory = "allOut";
    if (rollOptions.defensively) rollOptions.modifier -= rollOptions.defensivePenalty;
    rollOptions.defensively = true;
    rollOptions.provokes = false;
    rollOptions.notes = [...rollOptions.notes.filter(n => n !== rollOptions.castNote), game.i18n.localize("LASTARC.CastNoteSurecast")];
  }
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
  // Aiding a Spellcraft Check: an ally's +2 (helpers/combat-assist.mjs).
  const aided = await aidSpellBonus(actor);
  spellcraftTotal += aided.value;
  if (aided.note) rollOptions.notes.push(aided.note);
  // Mana Blade: the weapon's attack bonus, and (two minor actions) its damage dice.
  const manaBlade = await useManaBlade(actor, spell, rollOptions.extra);
  spellcraftTotal += manaBlade.check;
  rollOptions.notes.push(...manaBlade.notes);
  // Spellcraft is a real named Skill check (LAST_ARC.skills.spellcraft),
  // so it's in-scope for Curse: Misfortune's automatic reroll-keep-lower,
  // same as rollSkill.
  let roll = await rollD20Contested("1d20 + @total", { total: spellcraftTotal }, actor, { zodiac: true });
  let natural = roll.dice[0]?.total ?? null;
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
    || (casterToken && areAllies(casterToken, token)));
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

  // Blood Magick (Warlock): reroll a black magick check (keeping the
  // second), then lose 2d6 HP. Offered when the check misses a target,
  // or, with no target to beat, falls short of the first tier.
  if (system.school === "black") {
    const defended = chosenTargets.filter(t => t?.actor && system.defenceType !== "none" && !(unwillingOnly && isWilling(t)));
    const missed = defended.some(t => castTotal < spellDefenceOf(actor, t.actor, spell, system.defenceType).total);
    const firstTier = [system.tier1, system.tier2, system.tier3, system.tier4, system.tier5, system.tier6]
      .find(t => t?.label && t.threshold !== null && t.threshold !== undefined)?.threshold ?? null;
    const worthIt = missed || (!defended.length && firstTier !== null && castTotal < firstTier);
    const blood = await offerBloodMagick(actor, spell, castTotal, worthIt,
      () => rollD20Contested("1d20 + @total", { total: spellcraftTotal }, actor, { zodiac: true }));
    if (blood) {
      roll = blood.roll;
      natural = roll.dice[0]?.total ?? null;
      castTotal = roll.total;
      gearNotes.push(blood.note);
    }
  }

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

  // Chain Lightning: each target whose Ref the check beats sends the
  // spell on to the closest creature within 2 squares (helpers/area-options.mjs).
  if (chosenTargets[0]?.actor && system.defenceType !== "none") {
    const jumps = chainTargets(actor, spell, chosenTargets[0], castTotal, (a) => spellDefenceOf(actor, a, spell, system.defenceType).total);
    if (jumps.length) {
      chosenTargets.push(...jumps);
      gearNotes.push(game.i18n.format("LASTARC.ChainJumps", { names: jumps.map(t => t.name).join(", ") }));
    }
  }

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
      // Magickal healing that moves the target up the gauge ends Maim's persistence.
      await clearPersistentSpellSteps(targetActor);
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
    // Galvanic / Gelid / Scorching Strike roll their dice on each melee hit instead (helpers/advanced-talents.mjs).
    if (isStrikeSpell(spell)) damageFormula = "";
    if (damageFormula) {
      // Intensified Spell: double the damage dice.
      if (activeKey === "intensified") damageFormula = doubleDiceFormula(damageFormula);
      if (manaBlade.dice && system.defenceType !== "none") damageFormula += ` + ${manaBlade.dice}`;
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
      // Daemon Staff: a black magick spell's dark damage rerolls 1s (helpers/cursed-gear.mjs).
      const daemonStaff = healing ? null : daemonStaffFor(actor, { spell, damageType: system.damage?.type || null });
      if (daemonStaff) damageFormula = rerollOnesFormula(damageFormula);
      const damageRoll = await new Roll(applyExplodingModifier(damageFormula), actor.getRollData()).evaluate();
      if (daemonStaff) await daemonStaffBacklash(actor, daemonStaff, damageRoll);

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
        const damaged = [...hits.map(h => ({ token: h.token, targetActor: h.targetActor, half: false })),
          ...areaMisses.map(m => ({ token: m.token, targetActor: m.targetActor, half: true }))];
        for (const { token, targetActor, half } of damaged) {
          const parts = [];
          if (half) parts.push(game.i18n.format("LASTARC.AreaMissHalf", { name: targetActor.name }));
          // Target-specific extra dice, rolled separately per target:
          // "takes +N dice" gear on the target, and Swarms/Packs/Hordes
          // (Chapter 16) "+2 dice of damage from area attacks" (+4 Horde).
          // "Targets that occupy more than one square within the area of
          // effect take +1 die of damage" (helpers/minor-rules.mjs).
          const extraDice = damageTakenRules(targetActor, system.damage?.type).dice
            + (isArea ? (targetActor.system?.swarmAreaDamageDiceBonus ?? 0) + largeTargetDice(spell, token) : 0);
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
          // Soul Eater, Arcane Acumen, Warmage, Life Cycle, Martyr (helpers/class-features.mjs).
          parts.push(...await afterDamageDealt(actor, targetActor, result, { damageType: system.damage?.type || null, spell: true, key: damageRoll }));
          if (penetrating && !result.immune) parts.push(game.i18n.format("LASTARC.TalentPenetratingSpell", { name: targetActor.name }));
          // Enfeeble (Occultist): black magick that moves a target down the
          // Break Gauge moves it one more step.
          if (half) { damageFlavorParts.push(parts.join(" — ")); continue; }
          const gaugeBefore = targetActor.system.breakGauge.value - (result.gaugeShifted ? 1 : 0);
          if (system.school === "black" && result.gaugeShifted && hasTalent(actor, "Enfeeble")) {
            const before = targetActor.system.breakGauge.value;
            await targetActor.shiftBreakGauge(1);
            if (targetActor.system.breakGauge.value !== before) parts.push(game.i18n.format("LASTARC.TalentExtraBreakStep", { talent: "Enfeeble", name: targetActor.name }));
          }
          // Dark Renewal (Occultist): once per encounter, move up as many steps as the target moved down.
          if (system.school === "black" && result.gaugeShifted) {
            const renewal = await offerDarkRenewal(actor, Math.max(1, targetActor.system.breakGauge.value - gaugeBefore));
            if (renewal) parts.push(renewal);
          }
          // Searing Flame (Warlock): the step a fire spell (or Doomfire's
          // dark one) moves its target down the gauge is an Injury.
          if (result.gaugeShifted && hasTalent(actor, "Searing Flame")
              && ((system.school === "red" && system.damage?.type === "fire") || doomfire)) {
            parts.push(await searingFlameInjury(actor, targetActor));
          }
          // Maim: the steps this spell moved the target down are persistent.
          if (result.gaugeShifted && spellMakesStepsPersistent(spell)) {
            const note = await addPersistentSpellSteps(targetActor, spell, Math.max(1, targetActor.system.breakGauge.value - gaugeBefore));
            if (note) parts.push(note);
          }
          damageFlavorParts.push(parts.join(" — "));
        }
      }

      await damageRoll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor }),
        flavor: damageFlavorParts.join(hits.length + areaMisses.length > 1 ? "<br>" : " — ")
      });
      // Necrotic Healing: heal buttons for the undead and zombified it hit.
      if (healing) await offerNecroticHealing(actor, spell, reachedTier, hits, damageRoll.total);
    }
  }

  // Spell conditions (Chapter 8/13): the statuses the reached tier puts
  // on or takes off each target hit — after damage, so a spell that both
  // damages and puts to sleep doesn't wake its own target. A "beat both
  // Ref and Fort" rider checks the same Spellcraft total against each
  // named Defence, with the same gear/Aeon adjustments as the primary.
  const defenceOf = (targetActor, defence) => spellDefenceOf(actor, targetActor, spell, defence).total;
  let conditionSkipped = new Set();
  if (hits.length && reachedTier) {
    const conditionNotes = await applySpellConditions({ caster: actor, spell, tier: reachedTier, rollTotal: castTotal, hits, defenceOf });
    conditionSkipped = conditionNotes.skipped ?? conditionSkipped;
    // Remember what it put on each target, for Spelleater and Rampart.
    for (const [targetActor, statuses] of conditionNotes.applied ?? []) {
      const inc = targetActor.getFlag(game.system.id, "incomingAttack");
      if (inc?.attackerUuid === actor.uuid && targetActor.isOwner) await targetActor.setFlag(game.system.id, "incomingAttack", { statuses });
    }
    // "May be dispelled": remember which statuses this spell put on (helpers/dispel.mjs).
    await markDispellableStatuses(actor, spell, conditionNotes.applied);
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

  // Pushes (Aqua Blast, Tidal Wave, Torrent), Gravity's landing and
  // Teleport's destination (helpers/forced-movement.mjs).
  if (reachedTier) {
    const moveNotes = await applySpellMovement({ caster: actor, spell, tier: reachedTier, rollTotal: castTotal, hits, defenceOf });
    if (moveNotes.length) {
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><strong>${spell.name}</strong>${
        moveNotes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
    }
    if (isTeleportSpell(spell)) await offerTeleport({ caster: actor, spell, tier: reachedTier, hits, selfTarget: !hits.length });
    // Overgrowth: its briar as a region on the map (helpers/spell-zones.mjs).
    if (isZoneSpell(spell)) {
      const note = await placeSpellZone({ caster: actor, spell, tier: reachedTier });
      if (note) await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><strong>${spell.name}</strong><div class="attack-note">${note}</div></div>` });
    }
  }

  // Spell buffs and debuffs (helpers/spell-effects.mjs): bonuses,
  // penalties, speed and DR as timed effects, the "Otherwise" penalty on
  // the creatures an area spell missed, and Sap's Break Gauge steps.
  // Not on a target the conditions skipped (immune to the effect kind,
  // summoned, "instead removes"), nor one immune or resistant to the
  // damage type.
  const effectTier = reachedTier ?? (areaMisses.length
    ? tiers.find(t => t.threshold === null || t.threshold === undefined || castTotal >= t.threshold) : null);
  if (effectTier && (hits.length || areaMisses.length)) {
    const { effectKinds } = parseSpellConditions(effectTier.label ?? "", system.special ?? "");
    const skip = new Set(conditionSkipped);
    const effectNotes = [];
    for (const { targetActor } of [...hits, ...areaMisses]) {
      const kind = effectKinds.find(k => isImmuneToEffect(targetActor, k));
      if (!kind || skip.has(targetActor)) continue;
      skip.add(targetActor);
      effectNotes.push(game.i18n.format("LASTARC.SpellConditionEffectImmune", { name: targetActor.name, kind: game.i18n.localize(`LASTARC.EffectKind_${kind}`) }));
    }
    const blockedBy = (targetActor) => secondaryEffectsBlockedBy(targetActor, system.damage?.type || null);
    effectNotes.push(...await applySpellEffects({ caster: actor, spell, tier: effectTier, rollTotal: castTotal, hits: reachedTier ? hits : [], misses: areaMisses, defenceOf, skip, blockedBy }));
    if (reachedTier) effectNotes.push(...await applySpellBreakSteps({ spell, tier: reachedTier, rollTotal: castTotal, hits, defenceOf, skip }));
    if (effectNotes.length) {
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><strong>${spell.name}</strong>${
        effectNotes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
    }
    // Entangle: a Break Free button for each target (helpers/forced-movement.mjs).
    if (reachedTier) await offerSpellBreakFree(actor, spell, hits);
  }

  // Casting reveals a hidden caster to everyone in sight and ends its
  // Invisibility and Vanish (helpers/stealth.mjs).
  await revealOnAttack(actor, { spell: true });
  // Invisibility: Concealed and the Stealth bonus for the encounter, on
  // the target (or the caster with nothing targeted).
  if (isNamed(spell, "Invisibility") && reachedTier) {
    const targets = hits.length ? hits.map(h => h.targetActor) : (entries.some(e => e.targetActor) ? [] : [actor]);
    const notes = await castInvisibility(actor, spell, reachedTier, targets);
    if (notes.length) await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><strong>${spell.name}</strong>${
      notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
  }

  // Illuminate: the caster's lit radius for the encounter (helpers/light.mjs).
  if (isNamed(spell, "Illuminate") && reachedTier) {
    const note = await castIlluminate(actor, spell, reachedTier);
    if (note) await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><strong>${spell.name}</strong><div class="attack-note">${note}</div></div>` });
  }

  // Dispel: every dispellable effect on each target it hit ends (helpers/dispel.mjs).
  if (isNamed(spell, "Dispel") && reachedTier && hits.length) {
    const dispelNotes = [];
    for (const { token, targetActor } of hits) {
      dispelNotes.push(...await dispelTarget({ caster: actor, token: token ?? { actor: targetActor, name: targetActor.name }, castTotal, defenceOf }));
    }
    if (dispelNotes.length) {
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><strong>${spell.name}</strong>${
        dispelNotes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
    }
  }

  // Corrode / Mend: an item's Break Gauge (helpers/quick-talents.mjs).
  if (reachedTier && itemSpellRule(reachedTier)) {
    const itemNotes = await castOnItem(actor, spell, reachedTier, castTotal);
    if (itemNotes.length) {
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><strong>${spell.name}</strong>${
        itemNotes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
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
      // Resistance or immunity to the damage type blocks its secondary effects (p.169).
      const blockedBy = secondaryEffectsBlockedBy(targetActor, system.damage?.type);
      if (blockedBy) {
        riderNotes.push(game.i18n.format(blockedBy === "immune" ? "LASTARC.SpellConditionDamageImmune" : "LASTARC.SpellConditionDamageResistant", { name: targetActor.name }));
        continue;
      }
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
  // Galvanic / Gelid / Scorching Strike, and Banish (or Control Summon).
  if (anyHit) await startStrikeSpell(actor, spell, reachedTier);
  if (hits.length) await afterBanish(actor, spell, hits);

  return roll;
}
