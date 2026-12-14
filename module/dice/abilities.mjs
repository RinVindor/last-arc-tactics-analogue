/**
 * Performances and technicks.
 */

import { applyPerformanceEffects, targetsAllies, pickAllyTokens } from "../helpers/performance-effects.mjs";
import { LAST_ARC } from "../helpers/config.mjs";
import { getRollOptions, rollOptionNotesHtml } from "../apps/roll-options-dialog.mjs";
import { performHealRules, performWhileSilenced, persistentBreakOnNatural1 } from "../helpers/gear-rules.mjs";
import { markProvokingAction, promptForActor } from "../helpers/counterattacks.mjs";
import { afterPerformCheck } from "../helpers/talents.mjs";
import { razorDanceBonus, razorDanceAppliesTo, offerPolka } from "../helpers/combat-talents.mjs";
import { checkActionLimit, checkAbilityLimit } from "../helpers/action-limits.mjs";
import { useChannel } from "../helpers/talent-marks.mjs";
import { useMountedCombat } from "../helpers/riding.mjs";
import { useDodge } from "../helpers/guard-talents.mjs";
import { performOptions, spendPerformOptions, afterPerformResolved, finaleBlocked, tenutoNote } from "../helpers/perform-talents.mjs";
import { isNamed } from "../helpers/item-keys.mjs";
import { playItemAnimation, rollD20Contested, postD20Roll } from "./core.mjs";
import { applyExplodingModifier, primaryDieFaces, damageResultNotes } from "./damage.mjs";
import { markDanced } from "../helpers/movement-talents.mjs";
import { applyDosado } from "../helpers/class-features.mjs";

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
  // Waltz and Rolling Flurry key off a Perform Dance check (helpers/movement-talents.mjs).
  if (system.method === "dance") await markDanced(actor);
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
  // Razor Dance (Blade Dancer): a wielded melee weapon's attack bonus on Perform Dance.
  const razor = razorDanceBonus(actor, system.method);
  const roll = presetRoll ?? await rollD20Contested("1d20 + @total + @instrument + @defensive + @medley + @razor", {
    total: (skill?.total ?? 0) + gaugeRelief,
    instrument: instrumentBonus,
    defensive: performDefensivePenalty,
    medley: medleyModifier,
    razor: razor?.attack ?? 0
  }, actor, { zodiac: true });
  if (razor?.attack && !presetRoll) talentOpts.notes.push(game.i18n.format("LASTARC.TalentRazorDance", { item: foundry.utils.escapeHTML(razor.name), bonus: razor.attack }));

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
      // Razor Dance: Savage Scherzo's damage and Scamp's Nocturne's MP loss gain the weapon's damage bonus.
      const razorEffect = razorDanceAppliesTo(performance) ? (razorDanceBonus(actor, "dance")?.damage ?? 0) : 0;

      const resource = system.damage?.resource ?? "hp";
      const effectFlavorParts = [game.i18n.format(
        resource === "mp" ? "LASTARC.RollPerformanceMpDrain" : "LASTARC.RollPerformanceDamage",
        { performance: performance.name }
      )];
      if (effectMultiplier > 1) effectFlavorParts.push(game.i18n.localize("LASTARC.TalentFinaleDouble"));

      const perfTypeLabel = system.damage?.type ? game.i18n.localize(LAST_ARC.damageTypes[system.damage.type] ?? system.damage.type) : "";
      for (const { targetActor } of hits) {
        if (resource === "mp") {
          const result = await targetActor.applyMpLoss((effectRoll.total + razorEffect) * effectMultiplier);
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
        let total = effectRoll.total + razorEffect;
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

  // Performance buffs and debuffs (helpers/performance-effects.mjs): an
  // ally performance on every friendly token the performer keeps ticked,
  // an enemy one on each target whose Will it beat.
  if (reachedTier) {
    const affected = targetsAllies(performance)
      ? ((await pickAllyTokens(actor, performance)) ?? []).map(t => t.actor)
      : hits.map(h => h.targetActor);
    const effectNotes = await applyPerformanceEffects({
      actor, performance, tiers, reachedTier, rollTotal: roll.total, targets: affected,
      multiplier: talentOpts.finale ? 2 : 1
    });
    if (effectNotes.length) {
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><strong>${performance.name}</strong>${
        effectNotes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
    }
  }

  // Talents that start after a Perform check (Flourishes, Samba, Con Anima),
  // then Magnum Opus, Prayer and Divine Intervention (helpers/perform-talents.mjs).
  const performNotes = presetRoll ? [] : await afterPerformCheck(actor, system.method);
  // Dosado (Blade Dancer): a dance that affected one or more enemies.
  if (system.method === "dance" && !targetsAllies(performance) && hits.length) {
    const dosado = await applyDosado(actor);
    if (dosado) performNotes.push(dosado);
  }
  // Polka (Dancer): the dance result in place of Ref until the next turn.
  if (!presetRoll && system.method === "dance") {
    const polka = await offerPolka(actor, roll.total);
    if (polka) performNotes.push(polka);
  }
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
