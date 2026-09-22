import { LAST_ARC } from "./helpers/config.mjs";

/**
 * Roll the Last Arc: Tactics Analogue core mechanic: 1d20 + modifiers,
 * compared against a GM-set target number.
 *
 * @param {object} options
 * @param {Actor} options.actor        The rolling actor (for chat speaker).
 * @param {string[]} options.parts     Additional formula parts, e.g. ["@mod"].
 * @param {object} options.data        Roll data referenced by `parts`.
 * @param {string} options.flavor      Chat flavour text.
 * @returns {Promise<Roll>}
 */
export async function rollLastArcCheck({ actor, parts = [], data = {}, flavor = "" } = {}) {
  const formula = ["1d20", ...parts].join(" + ");
  const roll = await new Roll(formula, data).evaluate();

  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor
  });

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
 * @param {number} [options.skillTotal]    The rolling skill's total modifier.
 * @param {number} [options.modifier]      An extra flat modifier on the roll itself (e.g. Grab's -5).
 * @param {number|null} [options.fixedDefence]  Overrides the target's real Ref Defence entirely.
 * @param {number} [options.defenceBonus]  Added to the target's real Ref Defence (ignored if fixedDefence is set).
 * @param {string} [options.attackerName]  Name to remember alongside the target's incoming-attack flag.
 * @param {boolean} [options.isRanged]     Whether this is a ranged attack — affects the Prone bonus/penalty below.
 * @returns {Promise<{roll: Roll, natural: number|null, outcome: string, targetDefence: number|null, target: Token|null}>}
 */
async function resolveAttackRoll({ skillTotal = 0, modifier = 0, fixedDefence = null, defenceBonus = 0, attackerName = "", isRanged = false } = {}) {
  const roll = await new Roll("1d20 + @total + @modifier", { total: skillTotal, modifier }).evaluate();
  const natural = roll.dice[0]?.total ?? null;

  const target = Array.from(game.user.targets)[0];
  const targetActor = target?.actor;
  const realDefence = targetActor?.system?.defences?.reflex?.total ?? null;

  // Prone Targets (Chapter 10): melee attacks against a prone target get
  // +5 (easier to hit — lower effective Defence); ranged attacks suffer
  // -5 (harder to hit). Only applies when comparing against the target's
  // real Defence, not a fixed target number (e.g. Suppress, Block).
  let proneAdjustment = 0;
  if (targetActor?.statuses?.has("prone")) proneAdjustment = isRanged ? 5 : -5;

  const targetDefence = (fixedDefence !== null && fixedDefence !== undefined)
    ? fixedDefence
    : (realDefence !== null ? realDefence + defenceBonus + proneAdjustment : null);

  let outcome = "unknown";
  if (natural === 20) outcome = "critical";
  else if (natural === 1) outcome = "fumble";
  else if (targetDefence !== null) outcome = roll.total >= targetDefence ? "hit" : "miss";

  if (targetActor) {
    await targetActor.setFlag(game.system.id, "incomingAttack", { total: roll.total, attackerName });
  }

  return { roll, natural, outcome, targetDefence, target };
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
 * @returns {Promise<{roll: Roll, total: number}>}  `roll` is the base roll (for the caller's own chat message); `total` includes every exploded die.
 */
async function rollExplodingDamage(formula, data = {}, { explodeThreshold = 0, explodeExtraDice = 1, actor = null, flavor = "" } = {}) {
  if (explodeExtraDice <= 1) {
    const roll = await new Roll(applyExplodingModifier(formula, explodeThreshold), data).evaluate();
    return { roll, total: roll.total };
  }

  const roll = await new Roll(formula, data).evaluate();
  let total = roll.total;

  let queue = roll.dice.map(term => ({ faces: term.faces, results: term.results }));
  while (queue.length) {
    const next = [];
    for (const { faces, results } of queue) {
      const threshold = explodeThreshold > 0 ? explodeThreshold : faces;
      const explosionCount = results.filter(r => r.result >= threshold).length;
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

  return { roll, total };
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
 * @returns {Promise<Roll>}
 */
export async function rollWeaponDamage(weapon, { critical = false, ammo = null, target = null } = {}) {
  const actor = weapon.actor;
  const system = weapon.system;

  let attrMod = 0;
  if (actor && !system.ranged) {
    const attrKey = system.attackAttribute;
    attrMod = actor.system.attributes[attrKey]?.mod ?? 0;
    if (system.handedness === "two") attrMod *= 2;
  }
  const damageBonus = (actor ? (actor.system.damageBonus ?? 0) : 0)
    + (system.materialDamageBonus ?? 0)
    + (ammo?.system.damageBonus ?? 0);

  let formula = system.damage.formula;
  if (system.materialDamageDice) formula += ` + ${system.materialDamageDice.replace(/^\+/, "")}`;
  if (critical) formula = doubleDiceFormula(formula);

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
  const { roll, total } = await rollExplodingDamage(
    `${formula} + @attrMod + @damageBonus`,
    { attrMod, damageBonus },
    {
      explodeThreshold: system.damage.explodeThreshold,
      explodeExtraDice: system.damage.explodeExtraDiceActive ? system.damage.explodeExtraDice : 1,
      actor,
      flavor: game.i18n.format("LASTARC.ExplodingDiceFor", { name: weapon.name })
    }
  );

  // Ammo Damage Type override (Chapter 10): a fired Ammunition's own
  // Damage Type, if set, fully replaces the weapon's own damage type for
  // this roll — not just a flavor-text note alongside the weapon's type.
  const effectiveType = ammo?.system.damageType || system.damage.type;
  const typeLabel = game.i18n.localize(LAST_ARC.damageTypes[effectiveType] ?? effectiveType);

  const flavorParts = [game.i18n.format("LASTARC.RollWeaponDamage", { weapon: weapon.name })];
  if (critical) flavorParts.push(game.i18n.localize("LASTARC.CriticalHit"));
  flavorParts.push(game.i18n.format("LASTARC.DamageTypeLabel", { type: typeLabel }));
  if (ammo?.system.damageType) {
    flavorParts.push(game.i18n.localize("LASTARC.AmmoDamageTypeOverridden"));
  }

  const targetActor = target?.actor;
  if (targetActor) {
    const result = await targetActor.applyDamage(total);
    flavorParts.push(game.i18n.format("LASTARC.DamageApplied", {
      name: targetActor.name,
      dealt: result.damageDealt,
      dr: result.damageReduction,
      hpAfter: result.hpAfter,
      hpMax: targetActor.system.resources.hp.max
    }));
    if (result.gaugeShifted) {
      flavorParts.push(game.i18n.format("LASTARC.BreakThresholdBeaten", { name: targetActor.name }));
    }
    if (result.lethalRisk) {
      flavorParts.push(game.i18n.format("LASTARC.LethalRiskWarning", { name: targetActor.name }));
    }
  }

  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: flavorParts.join(" — ")
  });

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
 * @returns {Promise<Roll>}  The attack roll.
 */
export async function rollWeaponAttack(weapon, { ammoUuid = null } = {}) {
  const actor = weapon.actor;
  if (!actor) return null;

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

  const { roll, outcome, targetDefence, target } = await resolveAttackRoll({
    skillTotal: skill?.total ?? 0,
    modifier: weapon.system.materialAtkBonus ?? 0,
    attackerName: actor.name,
    isRanged: !!weapon.system.ranged
  });

  // Consume the shot — a magazine round, or one unit of the picked ammo.
  if (ammo) {
    if (weapon.system.capacity > 0) {
      await weapon.update({ "system.loadedCount": weapon.system.loadedCount - 1 });
    } else {
      await ammo.update({ "system.quantity": ammo.system.quantity - 1 });
    }
  }

  const lines = [`<div class="last-arc-attack">`];
  lines.push(`<strong>${weapon.name}</strong> — ${game.i18n.localize("LASTARC.Attack")}`);
  if (ammo) {
    lines.push(`<div class="attack-target">${game.i18n.format("LASTARC.FiringAmmo", { ammo: ammo.name })}</div>`);
  }
  if (target) {
    lines.push(`<div class="attack-target">${game.i18n.format("LASTARC.AttackVsTarget", {
      target: target.name,
      defence: targetDefence
    })}</div>`);
  }

  const outcomeLabels = {
    critical: "LASTARC.OutcomeCriticalHit",
    fumble: "LASTARC.OutcomeFumble",
    hit: "LASTARC.OutcomeHit",
    miss: "LASTARC.OutcomeMiss",
    unknown: "LASTARC.OutcomeNoTarget"
  };
  lines.push(`<div class="attack-outcome outcome-${outcome}">${game.i18n.localize(outcomeLabels[outcome])}</div>`);

  if (outcome === "critical" && !weapon.system.ranged) {
    lines.push(`<div class="attack-note">${game.i18n.localize("LASTARC.MeleeComboNote")}</div>`);
  }
  lines.push(`</div>`);

  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: lines.join("")
  });

  if (outcome === "critical") {
    await rollWeaponDamage(weapon, { critical: weapon.system.ranged, ammo, target });
  } else if (outcome === "hit") {
    await rollWeaponDamage(weapon, { critical: false, ammo, target });
  }

  return roll;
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
export async function rollSpellCast(spell) {
  const actor = spell.actor;
  if (!actor) return null;

  const system = spell.system;
  const activeKey = Object.entries(system.highArcanaActive).find(([, active]) => active)?.[0] ?? null;
  const cost = (system.manaCost ?? 0) * (activeKey ? 2 : 1);
  const mp = actor.system.resources.mp;

  if (cost > mp.value) {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="last-arc-attack"><div class="attack-outcome outcome-miss">${
        game.i18n.format("LASTARC.NotEnoughMana", { name: spell.name, cost, current: mp.value })
      }</div></div>`
    });
    return null;
  }

  const spent = await actor.spendAction(system.castingTime);
  if (!spent) {
    ui.notifications?.warn(
      game.i18n.format("LASTARC.NoActionAvailable", {
        name: spell.name,
        category: game.i18n.localize(LAST_ARC.actionCategories[system.castingTime] ?? system.castingTime)
      })
    );
    return null;
  }

  if (cost > 0) await actor.update({ "system.resources.mp.value": mp.value - cost });

  const skill = actor.system.skills.spellcraft;
  // Adamant Spell: ignore the Break Gauge penalty on this Spellcraft
  // check specifically (skill.total already has it baked in, so
  // subtracting the penalty value cancels it back out).
  const spellcraftTotal = (activeKey === "adamant")
    ? (skill?.total ?? 0) - (actor.system.breakGauge?.penalty ?? 0)
    : (skill?.total ?? 0);
  const roll = await new Roll("1d20 + @total", { total: spellcraftTotal }).evaluate();

  const target = Array.from(game.user.targets)[0];
  const targetActor = target?.actor;
  const targetDefence = (system.defenceType !== "none")
    ? (targetActor?.system?.defences?.[system.defenceType]?.total ?? null)
    : null;

  let outcome;
  if (system.defenceType === "none") outcome = "hit";
  else if (targetDefence === null) outcome = "unknown";
  else outcome = roll.total >= targetDefence ? "hit" : "miss";

  // Pick the first tier (highest threshold first) whose threshold the
  // roll total meets, or whose threshold is blank (an "any success" tier).
  const tiers = [system.tier1, system.tier2, system.tier3, system.tier4, system.tier5, system.tier6].filter(t => t?.label);
  tiers.sort((a, b) => (b.threshold ?? -Infinity) - (a.threshold ?? -Infinity));
  const reachedTier = (outcome === "hit")
    ? tiers.find(t => t.threshold === null || t.threshold === undefined || roll.total >= t.threshold)
    : null;

  const categoryLabel = game.i18n.localize(LAST_ARC.actionCategories[system.castingTime] ?? system.castingTime);
  const outcomeLabels = { hit: "LASTARC.OutcomeHit", miss: "LASTARC.OutcomeMiss", unknown: "LASTARC.OutcomeNoTarget" };

  const lines = [`<div class="last-arc-attack">`];
  lines.push(`<strong>${spell.name}</strong> — ${categoryLabel}${activeKey ? ` (${game.i18n.localize(LAST_ARC.highArcana[activeKey].label)})` : ""}`);
  if (target && targetDefence !== null) {
    lines.push(`<div class="attack-target">${game.i18n.format("LASTARC.SpellVsDefence", {
      target: target.name,
      defenceType: game.i18n.localize(LAST_ARC.defences[system.defenceType]?.label ?? system.defenceType),
      defence: targetDefence
    })}</div>`);
  }
  if (system.defenceType !== "none") {
    lines.push(`<div class="attack-outcome outcome-${outcome}">${game.i18n.localize(outcomeLabels[outcome])}</div>`);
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

  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: lines.join("")
  });

  if (outcome === "hit") {
    let damageFormula = reachedTier?.damageFormula || (tiers.length === 0 ? system.damage?.formula : "");
    if (damageFormula) {
      // Intensified Spell: double the damage dice.
      if (activeKey === "intensified") damageFormula = doubleDiceFormula(damageFormula);
      // NOTE 7 (Exploding Dice): applies to spell damage too (e.g. the
      // "greedy grimoire"/imp/nymph's MP-restore dice, a bard
      // performance's d6s — all called out in the book as "may
      // explode"). No per-spell threshold/extra-dice override yet (the
      // book only calls out lower-threshold/extra-dice exceptions on
      // equipment, not spells), so this is always the default rule.
      damageFormula = applyExplodingModifier(damageFormula);
      // Pass roll data so formulas can reference the caster's own stats
      // (e.g. "5 + @details.level" for level-scaled healing spells).
      const damageRoll = await new Roll(damageFormula, actor.getRollData()).evaluate();

      const damageFlavorParts = [game.i18n.format("LASTARC.RollSpellDamage", { spell: spell.name })];

      // Auto-apply to the target's HP (Chapter 10) only for spells that
      // actually opposed a Defence (system.defenceType !== "none") — a
      // "none"-defence spell is typically an unopposed heal or buff, and
      // this system doesn't track a separate "healing" damage type, so
      // applying it as damage there would be wrong.
      if (system.defenceType !== "none" && targetActor) {
        const result = await targetActor.applyDamage(damageRoll.total);
        damageFlavorParts.push(game.i18n.format("LASTARC.DamageApplied", {
          name: targetActor.name,
          dealt: result.damageDealt,
          dr: result.damageReduction,
          hpAfter: result.hpAfter,
          hpMax: targetActor.system.resources.hp.max
        }));
        if (result.gaugeShifted) {
          damageFlavorParts.push(game.i18n.format("LASTARC.BreakThresholdBeaten", { name: targetActor.name }));
        }
        if (result.lethalRisk) {
          damageFlavorParts.push(game.i18n.format("LASTARC.LethalRiskWarning", { name: targetActor.name }));
        }
      }

      await damageRoll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor }),
        flavor: damageFlavorParts.join(" — ")
      });
    }
  }

  return roll;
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
export async function rollPerformanceUse(performance) {
  const actor = performance.actor;
  if (!actor) return null;

  const system = performance.system;

  const spent = await actor.spendAction(system.performTime);
  if (!spent) {
    ui.notifications?.warn(
      game.i18n.format("LASTARC.NoActionAvailable", {
        name: performance.name,
        category: game.i18n.localize(LAST_ARC.actionCategories[system.performTime] ?? system.performTime)
      })
    );
    return null;
  }

  const skill = actor.system.skills.perform;
  // Instrument bonus (Chapter 7): only Instrument checks benefit from an
  // equipped Instrument's Performance Bonus — Dance/Oratory don't use
  // one at all.
  let instrumentBonus = 0;
  let instrumentName = "";
  if (system.method === "instrument") {
    const instrument = actor.items.find(i => i.type === "instrument" && i.system.equipped);
    if (instrument) {
      instrumentBonus = instrument.system.performBonus ?? 0;
      instrumentName = instrument.name;
    }
  }

  const roll = await new Roll("1d20 + @total + @instrument", {
    total: skill?.total ?? 0,
    instrument: instrumentBonus
  }).evaluate();

  const target = Array.from(game.user.targets)[0];
  const targetActor = target?.actor;
  const targetWill = system.opposesWill ? (targetActor?.system?.defences?.will?.total ?? null) : null;

  let outcome;
  if (!system.opposesWill) outcome = "hit";
  else if (targetWill === null) outcome = "unknown";
  else outcome = roll.total >= targetWill ? "hit" : "miss";

  // Pick the first tier (highest threshold first) whose threshold the
  // roll total meets, or whose threshold is blank (an "any success" tier).
  const tiers = [system.tier1, system.tier2, system.tier3, system.tier4, system.tier5, system.tier6].filter(t => t?.label);
  tiers.sort((a, b) => (b.threshold ?? -Infinity) - (a.threshold ?? -Infinity));
  const reachedTier = (outcome === "hit")
    ? tiers.find(t => t.threshold === null || t.threshold === undefined || roll.total >= t.threshold)
    : null;

  const methodLabel = game.i18n.localize(LAST_ARC.performMethods[system.method]?.label ?? system.method);
  const outcomeLabels = { hit: "LASTARC.OutcomeHit", miss: "LASTARC.OutcomeMiss", unknown: "LASTARC.OutcomeNoTarget" };

  const lines = [`<div class="last-arc-attack">`];
  lines.push(`<strong>${performance.name}</strong> — ${methodLabel}${instrumentName ? ` (${instrumentName} +${instrumentBonus})` : ""}`);
  if (target && targetWill !== null) {
    lines.push(`<div class="attack-target">${game.i18n.format("LASTARC.PerformVsWill", {
      target: target.name,
      defence: targetWill
    })}</div>`);
  }
  if (system.opposesWill) {
    lines.push(`<div class="attack-outcome outcome-${outcome}">${game.i18n.localize(outcomeLabels[outcome])}</div>`);
  }
  if (reachedTier) {
    lines.push(`<div class="attack-note"><strong>${reachedTier.label}</strong></div>`);
  }
  // Performing in Melee (Chapter 9): a chat-card reminder only — this
  // system doesn't track threatened areas, so the penalty per occupied
  // threatened square is left for the table to apply by hand.
  lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.PerformMeleeReminder", {
    penalty: LAST_ARC.performMethods[system.method]?.meleePenalty ?? -5
  })}</div>`);
  if (system.special) {
    lines.push(`<div class="attack-note">${system.special}</div>`);
  }
  lines.push(`</div>`);

  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: lines.join("")
  });

  if (outcome === "hit") {
    const effectFormula = reachedTier?.damageFormula || (tiers.length === 0 ? system.damage?.formula : "");
    if (effectFormula) {
      // NOTE 7 (Exploding Dice): applies to a performance's damage/drain
      // dice too (Scamp's Nocturne's MP-loss die is explicitly called
      // out as "may explode" in the book; Savage Scherzo's damage dice
      // follow the same universal rule as everything else).
      const explodingFormula = applyExplodingModifier(effectFormula);
      const effectRoll = await new Roll(explodingFormula, actor.getRollData()).evaluate();

      const resource = system.damage?.resource ?? "hp";
      const effectFlavorParts = [game.i18n.format(
        resource === "mp" ? "LASTARC.RollPerformanceMpDrain" : "LASTARC.RollPerformanceDamage",
        { performance: performance.name }
      )];

      if (targetActor) {
        if (resource === "mp") {
          const result = await targetActor.applyMpLoss(effectRoll.total);
          effectFlavorParts.push(game.i18n.format("LASTARC.MpDrained", {
            name: targetActor.name,
            lost: result.mpLost,
            mpAfter: result.mpAfter
          }));
        } else {
          const result = await targetActor.applyDamage(effectRoll.total);
          effectFlavorParts.push(game.i18n.format("LASTARC.DamageApplied", {
            name: targetActor.name,
            dealt: result.damageDealt,
            dr: result.damageReduction,
            hpAfter: result.hpAfter,
            hpMax: targetActor.system.resources.hp.max
          }));
          if (result.gaugeShifted) {
            effectFlavorParts.push(game.i18n.format("LASTARC.BreakThresholdBeaten", { name: targetActor.name }));
          }
          if (result.lethalRisk) {
            effectFlavorParts.push(game.i18n.format("LASTARC.LethalRiskWarning", { name: targetActor.name }));
          }
        }
      }

      await effectRoll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor }),
        flavor: effectFlavorParts.join(" — ")
      });
    }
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
    const roll = await new Roll("1d20 + @total + @modifier", {
      total: skill?.total ?? 0,
      modifier: system.checkModifier ?? 0
    }).evaluate();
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
    const attackerSizeMod = LAST_ARC.grappleSizeModifier[actor.system.details.size] ?? 0;
    const roll = await new Roll("1d20 + @total + @sizeMod + @modifier", {
      total: attackerSkill?.total ?? 0,
      sizeMod: attackerSizeMod,
      modifier: system.checkModifier ?? 0
    }).evaluate();

    if (!targetActor) {
      return { roll, opposedRoll: null, outcome: "unknown", targetDefence: null, target: null, attackerName: null };
    }

    const targetSkill = targetActor.system.weaponSkills.unarmed;
    const targetSizeMod = LAST_ARC.grappleSizeModifier[targetActor.system.details.size] ?? 0;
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

    const blocksUsed = actor.getFlag(game.system.id, "blocksThisRound") ?? 0;
    const skill = actor.system.weaponSkills[system.checkKey];
    const result = await resolveAttackRoll({
      skillTotal: skill?.total ?? 0,
      modifier: (system.checkModifier ?? 0) + (blocksUsed * -5),
      fixedDefence: incoming.total
    });
    await actor.setFlag(game.system.id, "blocksThisRound", blocksUsed + 1);
    return { ...result, opposedRoll: null, attackerName: incoming.attackerName };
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

  const category = action.system.category;
  const spent = await actor.spendAction(category);

  if (!spent) {
    ui.notifications?.warn(
      game.i18n.format("LASTARC.NoActionAvailable", { name: action.name, category: game.i18n.localize(LAST_ARC.actionCategories[category] ?? category) })
    );
    return false;
  }

  const categoryLabel = game.i18n.localize(LAST_ARC.actionCategories[category] ?? category);
  const provokes = action.system.provokesCounterattack
    ? `<div class="attack-note">${game.i18n.localize("LASTARC.ProvokesCounterattack")}</div>`
    : "";
  const description = action.system.description
    ? `<div class="attack-note">${action.system.description}</div>`
    : "";

  const result = await rollActionCheck(action);

  if (!result) {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="last-arc-attack"><strong>${action.name}</strong> — ${categoryLabel}${provokes}${description}</div>`
    });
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
  lines.push(`<div class="attack-outcome outcome-${result.outcome}">${game.i18n.localize(outcomeLabels[result.outcome])}</div>`);
  lines.push(provokes);
  lines.push(description);
  lines.push(`</div>`);

  await result.roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: lines.join("")
  });

  if (result.opposedRoll) {
    await result.opposedRoll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor: result.target?.actor }),
      flavor: game.i18n.format("LASTARC.OpposedRollFrom", { name: result.target?.name ?? "?" })
    });
  }

  // Apply this action's status condition to the target on success
  // (Chapter 10) — e.g. Grab/Grapple both apply "grabbed".
  const status = action.system.appliesStatus;
  if (status !== "none" && ["hit", "critical"].includes(result.outcome) && result.target?.actor) {
    await result.target.actor.toggleStatusEffect(status, { active: true });
  }

  return true;
}
