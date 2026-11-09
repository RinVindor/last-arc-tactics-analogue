/**
 * Poisons and recurring effects: poison attacks, applied poisons, and
 * the start-of-turn trigger and removal checks for recurring effects.
 */

import { LAST_ARC } from "../helpers/config.mjs";
import { RECURRING_FLAG, buildRecurringEffectData, applyRecurringEffect } from "../helpers/recurring-effects.mjs";
import { itemRuleSum, poisonDefenceBonus } from "../helpers/gear-rules.mjs";
import { rollD20Contested } from "./core.mjs";
import { applyExplodingModifier } from "./damage.mjs";

// Chapter 7: "a poison fades if it fails to beat the target's Fortitude
// Defence 2 turns in a row" — every book poison uses this same
// threshold, so it's a shared constant rather than repeated at each
// applyRecurringEffect call site (applyPoisonToTarget and
// rollAppliedPoisonAttack, below).
const POISON_FADE_AFTER_MISSES = 2;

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
