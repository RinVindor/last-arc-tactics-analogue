/**
 * Reactions that defend: Parry, Block and Shield Bash, and what happens
 * after a successful defence.
 */

import { offerPanache } from "../helpers/class-feature-actions.mjs";
import { LAST_ARC } from "../helpers/config.mjs";
import { rollOptionNotesHtml } from "../apps/roll-options-dialog.mjs";
import {
  itemRules, wornRules, itemRuleSum, breakOnNatural1, addDice, confirmGearRule, hasFeature, damageTakenRules, effectiveDamageType, blockRerollRules
} from "../helpers/gear-rules.mjs";
import { canCounterattack, spendCounterattack, counterattackNote, counterattackTargetRules, disruptionNote } from "../helpers/counterattacks.mjs";
import { checkActionLimit } from "../helpers/action-limits.mjs";
import { afterParry, parryUsedThisTurn, markParryUsed } from "../helpers/guard-talents.mjs";
import { effectiveGrip } from "../helpers/weapon-size.mjs";
import { playItemAnimation, hasMisfortune, postD20Roll, resolveAttackRoll, undoIncomingDamage } from "./core.mjs";
import { rollExplodingDamage } from "./damage.mjs";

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
  // "Once per turn" (Reprise gives it back, helpers/guard-talents.mjs).
  if (parryUsedThisTurn(actor)) return null;
  await markParryUsed(actor);

  const skill = actor.system.weaponSkills[effectiveGrip(weapon, actor).skill];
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
  // Panache (Sabreur): +Chr to turn a failed parry into a success.
  const panache = result.outcome === "miss" ? await offerPanache(actor, { total: result.roll.total, needed: incoming.total, natural: result.natural }) : 0;
  if (panache) {
    result.outcome = "hit";
    lines.push(`<div class="attack-note">${i18n("LASTARC.FeaturePanacheNote", { bonus: panache })}</div>`);
  }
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

  // Panache (Sabreur): +Chr to turn a failed block into a success.
  if (result.outcome === "miss") {
    const panache = await offerPanache(actor, { total: result.roll.total, needed: incoming.total, natural: result.natural });
    if (panache) {
      result = { ...result, outcome: "hit" };
      notes.push(game.i18n.format("LASTARC.FeaturePanacheNote", { bonus: panache }));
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
