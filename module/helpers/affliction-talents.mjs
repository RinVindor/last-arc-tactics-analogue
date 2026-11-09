/**
 * Affliction talents (Chapter 15, p.249-255): the parts the system can
 * apply on its own.
 *
 *  - Deathless Countenance (Lichdom): resistant to all physical damage,
 *    but not while incorporeal (helpers/status-immunity.mjs).
 *  - Death Sentence (Lichdom): an all-out action, Spellcraft against the
 *    Will of a living creature within 6 squares; on a success it's
 *    doomed (Curse: Doom counts down on its own). Higher-level targets
 *    get +5 Will, only +2 against an Archlich. 1d4+1 turns before it can
 *    be used again.
 *  - Supernatural Horror (Vampyrism): reroll melee attacks against
 *    living humanoids, keeping the higher (offered on a miss).
 *  - Undying Revenant (Vampyrism): fast healing, lost until the end of
 *    the vampyre's next turn when holy or fire damage beats its Break
 *    Threshold (helpers/status-checks.mjs and LastArcActor#applyDamage).
 *  - Vampyric Seduction (Vampyrism): a secondary action, Persuasion
 *    against the Will of a living humanoid within 12 squares; on a
 *    success the vampyre decides what it does on its next turn. Mind
 *    effect. 1d4+1 turns before it can be used again.
 *
 * Werewolf form isn't tracked, so Carnophage, Controlled Shift,
 * Shadowclaw and Pack Alpha stay table rules, as do Vengeful Spirit,
 * the Archlich's possession and the Vampyre Lord form.
 */

import { LAST_ARC } from "./config.mjs";
import { hasItemNamed } from "./item-keys.mjs";
import { isLivingCreature } from "./creature-category.mjs";
import { isImmuneToEffect, isImmuneToStatus } from "./status-immunity.mjs";
import { getActorToken, squaresBetween } from "./threat.mjs";
import { rollD20Contested, postD20Roll } from "../dice/core.mjs";

const SYS = () => game.system.id;
const i18n = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const hasTalent = (actor, name) => hasItemNamed(actor, "talent", name);

/** Talent cooldowns ("can't be used again for 1d4+1 turns"): {key: {combatId, round}}. */
const COOLDOWN_FLAG = "afflictionCooldowns";
export const REVENANT_SUPPRESSED_FLAG = "revenantSuppressed";

const PHYSICAL = ["slashing", "piercing", "bludgeoning"];

/** Whether the creature is living: not undead or a construct, and not a lich or vampyre. */
export function isLivingTarget(actor) {
  if (!actor || !isLivingCreature(actor)) return false;
  return !hasItemNamed(actor, "affliction", "Lichdom") && !hasItemNamed(actor, "affliction", "Vampyrism");
}

/** Humanoids: characters and NPCs; beasts have a creature category instead. */
export function isHumanoid(actor) {
  return ["character", "npc"].includes(actor?.type);
}

/* -------------------------------------------- */
/*  Deathless Countenance, Undying Revenant      */
/* -------------------------------------------- */

/** Deathless Countenance: resistant to physical damage while not incorporeal. */
export function deathlessCountenance(actor, damageType, incorporeal) {
  return PHYSICAL.includes(damageType) && !incorporeal && hasTalent(actor, "Deathless Countenance");
}

/** Undying Revenant: holy or fire damage that beat the Break Threshold stops the next fast healing. */
export async function revenantHit(actor, damageType, beatsThreshold) {
  if (!beatsThreshold || !["light", "fire"].includes(damageType) || !hasTalent(actor, "Undying Revenant")) return;
  await actor.setFlag(SYS(), REVENANT_SUPPRESSED_FLAG, true);
}

/* -------------------------------------------- */
/*  Supernatural Horror                          */
/* -------------------------------------------- */

/** Supernatural Horror: offer to reroll a missed melee attack on a living humanoid, keeping the higher. */
export async function supernaturalHorrorReroll(actor, targetActor, outcome, ranged) {
  if (ranged || ["hit", "critical"].includes(outcome) || !targetActor) return false;
  if (!hasTalent(actor, "Supernatural Horror") || !isHumanoid(targetActor) || !isLivingTarget(targetActor)) return false;
  try {
    return await foundry.applications.api.DialogV2.confirm({
      window: { title: "Supernatural Horror" },
      content: `<p>${escape(i18n("LASTARC.AfflictionHorrorReroll", { name: targetActor.name }))}</p>`
    });
  } catch (err) {
    return false;
  }
}

/* -------------------------------------------- */
/*  Death Sentence, Vampyric Seduction           */
/* -------------------------------------------- */

function cooldownLeft(actor, key) {
  const combat = game.combat;
  const entry = actor.getFlag(SYS(), COOLDOWN_FLAG)?.[key];
  if (!combat?.started || !entry || entry.combatId !== combat.id) return 0;
  return Math.max(0, entry.round - combat.round);
}

async function startCooldown(actor, key) {
  const combat = game.combat;
  if (!combat?.started) return null;
  const roll = await new Roll("1d4 + 1").evaluate();
  await actor.update({ [`flags.${SYS()}.${COOLDOWN_FLAG}.${key}`]: { combatId: combat.id, round: combat.round + roll.total } });
  return roll.total;
}

/** The single targeted creature in range, or null after a warning. */
function targetInRange(actor, talent, range) {
  const token = Array.from(game.user.targets).find(t => t.actor && t.actor !== actor) ?? null;
  if (!token) {
    ui.notifications?.warn(i18n("LASTARC.TalentNeedsTarget", { talent }));
    return null;
  }
  const own = getActorToken(actor);
  if (own && own.document.parent?.id === token.document.parent?.id && squaresBetween(own, token) > range) {
    ui.notifications?.warn(i18n("LASTARC.PlaceTooFar", { range }));
    return null;
  }
  return token;
}

async function spend(actor, name, category) {
  if (!game.combat?.started || await actor.spendAction(category)) return true;
  ui.notifications?.warn(i18n("LASTARC.NoActionAvailable", { name, category: i18n(LAST_ARC.actionCategories[category] ?? category) }));
  return false;
}

/** Shared flow: check, cooldown, action, roll against Will, result note. */
async function willCheck(item, { key, range, skill, category, humanoid, mind, extraWill }) {
  const actor = item.actor;
  const left = cooldownLeft(actor, key);
  if (left > 0) {
    ui.notifications?.warn(i18n("LASTARC.AfflictionCooldown", { talent: item.name, rounds: left }));
    return null;
  }
  const token = targetInRange(actor, item.name, range);
  if (!token) return null;
  const target = token.actor;
  if (!isLivingTarget(target) || (humanoid && !isHumanoid(target))) {
    ui.notifications?.warn(i18n(humanoid ? "LASTARC.AfflictionNeedsLivingHumanoid" : "LASTARC.AfflictionNeedsLiving", { talent: item.name }));
    return null;
  }
  if (!(await spend(actor, item.name, category))) return null;
  const bonus = extraWill?.(actor, target) ?? null;
  const will = (target.system.defences?.will?.total ?? 0) + (bonus?.value ?? 0);
  const roll = await rollD20Contested("1d20 + @total", { total: actor.system.skills?.[skill]?.total ?? 0 }, actor, { zodiac: true });
  const success = roll.total >= will;
  const notes = [i18n("LASTARC.AfflictionVsWill", { target: escape(token.name), will })];
  if (bonus?.value) notes.push(escape(bonus.source));
  const immune = success && mind && isImmuneToEffect(target, "mind");
  if (immune) notes.push(i18n("LASTARC.AfflictionMindImmune", { name: escape(token.name) }));
  const rounds = await startCooldown(actor, key);
  await postD20Roll(roll, {
    actor,
    flavor: `<div class="last-arc-attack"><strong>${escape(item.name)}</strong>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}`
      + `<div class="attack-outcome outcome-${success ? "hit" : "miss"}">${i18n(success ? "LASTARC.OutcomeHit" : "LASTARC.OutcomeMiss")}</div></div>`
  });
  return { actor, token, target, success: success && !immune, rounds };
}

async function chat(actor, title, notes) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${escape(title)}</strong>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
  });
}

/** Higher-level targets: +5 Will against Death Sentence, +2 against an Archlich. */
export function deathSentenceWillBonus(caster, target) {
  const level = (a) => Number(a?.system?.details?.level) || 0;
  if (level(target) <= level(caster)) return null;
  return hasTalent(caster, "Archlich")
    ? { value: 2, source: i18n("LASTARC.HigherLevelTargetTalent", { talent: "Archlich" }) }
    : { value: 5, source: i18n("LASTARC.HigherLevelTarget") };
}

async function useDeathSentence(item) {
  const res = await willCheck(item, { key: "deathSentence", range: 6, skill: "spellcraft", category: "allOut", extraWill: deathSentenceWillBonus });
  if (!res) return null;
  const notes = [];
  if (res.success) {
    if (isImmuneToStatus(res.target, "cursedDoom") || isImmuneToEffect(res.target, "death")) notes.push(i18n("LASTARC.SpellConditionImmune", { name: escape(res.token.name), status: i18n("LASTARC.ConditionCurseDoom") }));
    else {
      if (!res.target.statuses?.has("cursedDoom")) await res.target.toggleStatusEffect("cursedDoom", { active: true });
      notes.push(i18n("LASTARC.AfflictionDeathSentence", { name: escape(res.token.name) }));
    }
  }
  if (res.rounds) notes.push(i18n("LASTARC.AfflictionCooldownStarted", { talent: escape(item.name), rounds: res.rounds }));
  return notes.length ? chat(res.actor, item.name, notes) : null;
}

async function useVampyricSeduction(item) {
  const res = await willCheck(item, { key: "vampyricSeduction", range: 12, skill: "persuasion", category: "secondary", humanoid: true, mind: true });
  if (!res) return null;
  const notes = [];
  if (res.success) notes.push(i18n("LASTARC.AfflictionSeduction", { name: escape(res.token.name), vampyre: escape(res.actor.name) }));
  if (res.rounds) notes.push(i18n("LASTARC.AfflictionCooldownStarted", { talent: escape(item.name), rounds: res.rounds }));
  return notes.length ? chat(res.actor, item.name, notes) : null;
}

/** Talents with their own Use flow (talents.mjs#useTalent). */
export const AFFLICTION_TALENT_USES = {
  "Death Sentence": useDeathSentence,
  "Vampyric Seduction": useVampyricSeduction
};
