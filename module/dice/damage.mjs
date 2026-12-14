/**
 * Damage rolls: exploding dice, criticals and weapon damage, plus the
 * per-target damage notes shared by spells and performances.
 */

import { daemonStaffFor, rerollOnesFormula, daemonStaffBacklash, afterCursedDamage } from "../helpers/cursed-gear.mjs";
import { avengerDice, wrothDrIgnore, afterDamageDealt, ignoresItemCondition } from "../helpers/class-features.mjs";
import { markOfDeathSteps } from "../helpers/class-feature-actions.mjs";
import { LAST_ARC } from "../helpers/config.mjs";
import {
  itemRules, itemRuleSum, hpDamageDice, addDice, hasFeature, explodedDiceCount, damageTakenRules, effectiveDamageType, setDieSize, slayerApplies
} from "../helpers/gear-rules.mjs";
import { counterattackDamageRules, disruptionNote } from "../helpers/counterattacks.mjs";
import { hasTalent, deadShotMod, meleeStateDamage, talentState } from "../helpers/talents.mjs";
import { condemnedFor, applyLacerate, leapingLanceDamage, offerLancet } from "../helpers/talent-marks.mjs";
import { recordIncomingDamage } from "./core.mjs";
import { effectiveHandedness } from "../helpers/weapon-size.mjs";
import { performanceDamageDice } from "../helpers/performance-effects.mjs";
import { brawlerDamageSteps, stepDieUp, rangedCritMultiplier, multiplyDiceFormula } from "../helpers/technicks.mjs";
import { retractableClaws, feedbackTempMp } from "../helpers/minor-rules.mjs";
import { ruseHalvesDamage } from "../helpers/skill-actions.mjs";
import { combinedHitFor, refundCombinedHit } from "../helpers/combined-hits.mjs";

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
export function applyExplodingModifier(formula, explodeThreshold = 0) {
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
export function doubleDiceFormula(formula) {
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
export function primaryDieFaces(formula) {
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
export async function rollWeaponDamage(weapon, { critical = false, ammo = null, target = null, extraDice = 0, charging = false, cleave = false, aiming = false, flatBonus = 0, counterattack = false, backstab = false, doubleHand = false, manaBurn = false, ignoreDR = false, area = false, leapingLance = false, refMargin = 0, lacerate = false, areaMiss = false, forceWeak = false, regainKey = null, ignoreDRNote = null } = {}) {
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
    if (effectiveHandedness(weapon, actor) === "two" || doubleHand) attrMod *= 2;
    if (doubleHand) gearNotes.push("Double Hand");
  }
  // Talent states on melee damage (helpers/talents.mjs): Rage ignores 5
  // DR, Heavy Handed doubles Str on a 1-handed weapon while raging, Samba
  // adds Chr, Infernal Strike / Chivalry add their paid die.
  const stateDamage = meleeStateDamage(actor, weapon);
  if (stateDamage.doubleStr && effectiveHandedness(weapon, actor) !== "two" && !doubleHand) attrMod *= 2;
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
  // Poor Equipment (Gladiator) ignores it on the weapons chosen.
  const weaponCondition = ignoresItemCondition(actor, weapon) ? 0 : (LAST_ARC.breakGauge[system.breakGauge?.value] ?? LAST_ARC.breakGauge[0]).penalty ?? 0;
  if (weaponCondition) gearNotes.push(game.i18n.format("LASTARC.WeaponConditionNote", { penalty: weaponCondition }));
  const damageBonus = (actor ? (actor.system.damageBonus ?? 0) : 0)
    + (system.totalDamageBonus ?? system.materialDamageBonus ?? 0)
    + (ammo?.system.damageBonus ?? 0)
    + powerfulCharge
    + flatBonus
    + stateDamage.flat
    + weaponCondition;

  let formula = system.damage.formula;
  // Retractable Claws (Nasha): unarmed attacks deal 1d6 slashing.
  const claws = retractableClaws(actor, weapon, formula);
  if (claws) { formula = claws.formula; gearNotes.push("Retractable Claws"); }
  // Brawler I/II/III: unarmed damage +1 die step per rank while holding no items.
  const brawlerSteps = brawlerDamageSteps(actor, weapon);
  if (brawlerSteps) { formula = stepDieUp(formula, brawlerSteps); gearNotes.push(`Brawler +${brawlerSteps} die step${brawlerSteps > 1 ? "s" : ""}`); }
  // Knight's Lance: "when making a mounted charge, this weapon's damage dice become d10's".
  const dieSize = itemRules(weapon, "chargeDieSize").find(r => charging && (!r.mounted || mountedCharge));
  if (dieSize) { formula = setDieSize(formula, Number(dieSize.faces)); gearNotes.push(dieSize.source); }
  if (system.materialDamageDice) formula += ` + ${system.materialDamageDice.replace(/^\+/, "")}`;
  for (const die of stateDamage.dice) formula += ` + ${die}`;
  // Triple Crit: x3 weapon damage dice on a ranged critical hit.
  if (critical) {
    const times = rangedCritMultiplier(actor);
    formula = times === 2 ? doubleDiceFormula(formula) : multiplyDiceFormula(formula, times);
    if (times === 3) gearNotes.push("Triple Crit");
  }
  // Valor Minne / Arrow Aubade: +1dN on successful melee / ranged attacks.
  const performanceDice = performanceDamageDice(actor, !!system.ranged);
  for (const die of performanceDice) formula += ` + ${die}`;
  // Avenger (Paladin): +1 die on melee attacks per fallen ally (max 5).
  const avenger = system.ranged ? 0 : avengerDice(actor);
  if (avenger > 0) {
    formula = addDice(formula, avenger);
    gearNotes.push(game.i18n.format("LASTARC.FeatureAvengerNote", { dice: avenger }));
  }
  if (forceWeak) gearNotes.push("Cloak and Dagger");
  if (performanceDice.length) gearNotes.push(game.i18n.format("LASTARC.PerfDamageNote", { dice: performanceDice.join(" + ") }));

  // Ammo Damage Type override (Chapter 10) — resolved here (rather than
  // after the roll, where the rest of this function used to compute it)
  // since Drench/Oil's bonus dice, just below, need to know the
  // effective type before the formula is built. A weapon "treated as
  // holy against targets immune, resistant, or weak to holy" switches
  // to that type against such a target.
  const effectiveType = effectiveDamageType(weapon, ammo?.system.damageType || claws?.type || system.damage.type, targetActor);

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
  // Daemon Staff: dark damage rerolls 1s until 2+ (helpers/cursed-gear.mjs).
  const daemonStaff = daemonStaffFor(actor, { weapon, damageType: effectiveType });
  if (daemonStaff) formula = rerollOnesFormula(formula);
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
  if (daemonStaff) await daemonStaffBacklash(actor, daemonStaff, roll);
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
    // Ruse: the creature it was used on deals half damage to the feinter.
    const ruse = ruseHalvesDamage(actor, targetActor);
    if (ruse) flavorParts.push(game.i18n.format("LASTARC.FeintRuseHalf", { name: targetActor.name }));
    // Blade Flurry / Collaborator: an earlier hit lands together with this one (helpers/combined-hits.mjs).
    const combined = combinedHitFor(actor, weapon, targetActor);
    if (combined) flavorParts.push(await refundCombinedHit(actor, targetActor, combined));
    const result = await targetActor.applyDamage((ruse ? Math.floor(total / 2) : total) + (combined?.raw ?? 0), {
      damageType: effectiveType, ranged: !!system.ranged, forceWeak: !!slayer || forceWeak, thresholdBeforeDR: mightyCharge,
      drIgnore: (counter?.drIgnore ?? 0) + stateDamage.drIgnore + lance.drIgnore + (system.ranged ? 0 : wrothDrIgnore(actor)), thresholdShift: counter?.thresholdShift ?? 0, ignoreDR,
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
    // Mark of Death (Assassin): a Backstab on the marked target moves it
    // a step further for every 10 (5) points the damage beat its Threshold.
    if (backstab && !areaMiss) {
      const death = await markOfDeathSteps(actor, targetActor, result);
      breakSteps += death.steps;
      if (death.note) flavorParts.push(death.note);
    }
    await recordIncomingDamage(actor, targetActor, result, breakSteps);
    // Warmage, Life Cycle, Arcane Acumen, Martyr (helpers/class-features.mjs): once per attack.
    flavorParts.push(...await afterDamageDealt(actor, targetActor, result, { damageType: effectiveType, key: regainKey ?? roll }));
    // Daemon Spear, Double-Edge, Gandring, Tyrfing (helpers/cursed-gear.mjs).
    if (!areaMiss) flavorParts.push(...await afterCursedDamage(actor, weapon, targetActor, result));
    if (result.evasive) flavorParts.push(game.i18n.format("LASTARC.TalentEvasiveHalved", { name: targetActor.name }));
    // Mana Burn (Spellbreaker): "on a hit the target also loses MP equal to half the damage dealt".
    if (manaBurn && !areaMiss && !result.immune && result.damageDealt > 0) {
      const mp = targetActor.system.resources?.mp;
      const lost = mp ? Math.min(mp.value ?? 0, Math.floor(result.damageDealt / 2)) : 0;
      if (lost > 0) await targetActor.update({ "system.resources.mp.value": mp.value - lost });
      flavorParts.push(game.i18n.format("LASTARC.TalentManaBurn", { name: targetActor.name, mp: lost }));
      // Feedback (Spellbreaker): the MP lost becomes your temporary MP.
      const feedback = await feedbackTempMp(actor, lost);
      if (feedback) flavorParts.push(feedback);
    }
    if (ignoreDR && !result.immune) flavorParts.push(ignoreDRNote ?? game.i18n.format("LASTARC.TalentOpeningShot", { name: targetActor.name }));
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
 * Chat-card notes for one applyDamage result (dealt/DR/HP, temp HP,
 * resistance/weakness, Break threshold, lethal risk, immunity) — shared
 * by spell and performance damage, applied per target.
 * @param {Actor} targetActor
 * @param {object} result  LastArcActor#applyDamage's return value.
 * @param {string} typeLabel  Localized damage type, for immunity/affinity notes.
 * @returns {string[]}
 */
export function damageResultNotes(targetActor, result, typeLabel) {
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
