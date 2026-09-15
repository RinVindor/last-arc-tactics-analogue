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
 * (Chapter 10: Combat Statistics.)
 *
 * @param {Item} weapon              The weapon Item being used.
 * @param {object} [options]
 * @param {boolean} [options.critical]  Double the weapon's damage dice (ranged crit).
 * @returns {Promise<Roll>}
 */
export async function rollWeaponDamage(weapon, { critical = false } = {}) {
  const actor = weapon.actor;
  const system = weapon.system;

  let attrMod = 0;
  if (actor && !system.ranged) {
    const attrKey = system.attackAttribute;
    attrMod = actor.system.attributes[attrKey]?.mod ?? 0;
    if (system.handedness === "two") attrMod *= 2;
  }
  const damageBonus = actor ? (actor.system.damageBonus ?? 0) : 0;

  let formula = system.damage.formula;
  if (critical) formula = doubleDiceFormula(formula);

  const roll = await new Roll(`${formula} + @attrMod + @damageBonus`, { attrMod, damageBonus }).evaluate();

  const flavorParts = [game.i18n.format("LASTARC.RollWeaponDamage", { weapon: weapon.name })];
  if (critical) flavorParts.push(game.i18n.localize("LASTARC.CriticalHit"));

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
 * @param {Item} weapon  The weapon Item being used.
 * @returns {Promise<Roll>}  The attack roll.
 */
export async function rollWeaponAttack(weapon) {
  const actor = weapon.actor;
  if (!actor) return null;

  const skillKey = weapon.system.skill;
  const skill = actor.system.skills[skillKey];

  const roll = await new Roll("1d20 + @total", { total: skill?.total ?? 0 }).evaluate();
  const natural = roll.dice[0]?.total ?? null;

  const target = Array.from(game.user.targets)[0];
  const targetActor = target?.actor;
  const targetDefence = targetActor?.system?.defences?.reflex?.total ?? null;

  let outcome = "unknown";
  if (natural === 20) outcome = "critical";
  else if (natural === 1) outcome = "fumble";
  else if (targetDefence !== null) outcome = roll.total >= targetDefence ? "hit" : "miss";

  const lines = [`<div class="last-arc-attack">`];
  lines.push(`<strong>${weapon.name}</strong> — ${game.i18n.localize("LASTARC.Attack")}`);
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
    await rollWeaponDamage(weapon, { critical: weapon.system.ranged });
  } else if (outcome === "hit") {
    await rollWeaponDamage(weapon, { critical: false });
  }

  return roll;
}
