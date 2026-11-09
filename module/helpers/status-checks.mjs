/**
 * Turn-based automatic checks for the handful of Chapter 13 Status
 * Effects that roll a percentage chance (or count down) at the start
 * or end of the afflicted creature's own turn: Confusion (60% start-
 * of-turn), Paralysis (25% start-of-turn), Drench/Oil/Sleep (25% end-
 * of-turn removal each), and Curse: Doom (1d4+1 turn countdown to
 * death). Every other status in this system (Blind, the rest of
 * Curse, Disease, Silence, Slow, Toad, Zombify, Petrify in petrify.mjs) either has no
 * per-turn roll of its own, or its automation lives directly in
 * actor.mjs/dice.mjs at the moment it actually matters (a Defence
 * calc, a heal, a damage roll, a cast).
 *
 * Wired into the updateCombat/preUpdateCombat hooks in
 * last-arc-tactics-analogue.mjs. Every function here is a no-op if the
 * actor doesn't currently have the relevant status, so callers can
 * just call all of them for whichever actor's turn is starting/ending
 * without checking first.
 */

import { hasAdditionalTrait } from "./additional-traits.mjs";
import { hasItemNamed } from "./item-keys.mjs";
import { getActorToken, squaresBetween } from "./threat.mjs";

const FLAG_DOOM_TURNS = "curseDoomTurnsRemaining";
const FLAG_PARALYSIS_FLATFOOTED = "paralysisFlatFooted";

/** Whether a wall blocks sight between two tokens' centres. */
function sightBlocked(a, b) {
  try {
    const backend = CONFIG.Canvas?.polygonBackends?.sight;
    if (!backend?.testCollision) return false;
    return !!backend.testCollision(a.center, b.center, { type: "sight", mode: "any" });
  } catch (err) {
    return false;
  }
}

/**
 * The nearest ally a confused creature can see: a token with the same
 * disposition, not hidden or dead, with no wall blocking sight.
 * @param {Actor} actor
 * @returns {Token|null} null when there's none, so it attacks itself
 */
export function confusionTarget(actor) {
  const own = getActorToken(actor);
  if (!own || !canvas?.tokens?.placeables) return null;
  const disposition = own.document.disposition;
  let best = null;
  let bestDistance = Infinity;
  for (const token of canvas.tokens.placeables) {
    if (token === own || !token.actor || token.actor === actor || token.document.hidden) continue;
    if (token.document.disposition !== disposition || token.actor.statuses?.has("dead")) continue;
    if (sightBlocked(own, token)) continue;
    const distance = squaresBetween(own, token);
    if (distance < bestDistance) {
      best = token;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Confusion (Chapter 13): "At the start of a confused creature's turn,
 * there is a 60% chance... that they spend their turn attacking the
 * nearest ally (or themselves if no allies are within line of sight),
 * moving up to that ally if necessary. Otherwise, they may act
 * normally." The roll names that ally; the attack itself is made by
 * hand. Removal is confusionShakenOff below.
 * @param {Actor} actor
 */
export async function checkConfusionStartOfTurn(actor) {
  if (!actor?.statuses?.has("confused")) return;

  const roll = await new Roll("1d100").evaluate();
  const attacksAlly = roll.total <= 60;
  const lines = [`<div class="last-arc-attack">`];
  lines.push(`<strong>${actor.name}</strong> — ${game.i18n.localize("LASTARC.ConditionConfused")}`);
  let outcome = game.i18n.localize("LASTARC.ConfusionActsNormally");
  if (attacksAlly) {
    const ally = confusionTarget(actor);
    outcome = ally
      ? game.i18n.format("LASTARC.ConfusionAttacksNamedAlly", { name: foundry.utils.escapeHTML(ally.name) })
      : game.i18n.localize("LASTARC.ConfusionAttacksSelf");
  }
  lines.push(`<div class="attack-outcome outcome-${attacksAlly ? "miss" : "hit"}">${outcome}</div>`);
  lines.push(`</div>`);
  await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: lines.join("") });
}

/**
 * Confusion (Chapter 13): "If the confused creature is attacked by an
 * ally and the attack roll beats both the creature's Ref and Will
 * Defence, this status effect is removed." An ally is a token with the
 * same disposition. "Beats" uses the same rule as a hit: the total
 * equals or exceeds the Defence.
 * @param {Actor} attacker
 * @param {Actor} targetActor
 * @param {number} total       The attack roll's total.
 * @param {number} refDefence  The Ref Defence the roll was compared with.
 * @returns {Promise<boolean>} whether it was removed
 */
export async function confusionShakenOff(attacker, targetActor, total, refDefence) {
  if (!targetActor?.statuses?.has("confused") || !attacker || attacker === targetActor) return false;
  const a = getActorToken(attacker);
  const t = getActorToken(targetActor);
  if (!a || !t || a.document.disposition !== t.document.disposition) return false;
  const will = Number(targetActor.system?.defences?.will?.total);
  if (!Number.isFinite(total) || !Number.isFinite(refDefence) || !Number.isFinite(will)) return false;
  if (total < refDefence || total < will) return false;
  await targetActor.toggleStatusEffect("confused", { active: false });
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: attacker }),
    content: `<div class="last-arc-attack"><div class="attack-note">${game.i18n.format("LASTARC.ConfusionShakenOff", { name: foundry.utils.escapeHTML(t.name) })}</div></div>`
  });
  return true;
}

/**
 * Paralysis (Chapter 13): "At the start of a paralysed creature's
 * turn, there is a 25% chance of becoming flat-footed and unable to
 * take any actions until the start of their next turn." Unlike
 * Drench/Oil/Sleep, Paralysis itself never ends on its own — only this
 * turn's incapacitation is a coin-flip. The action-block is a
 * reminder (posted in chat) same as Grabbed/Confusion, but the
 * Flat-Footed half of it IS real: it's toggled on for the window and
 * cleared automatically right here at the start of the creature's next
 * turn — tracked via a private flag so this only ever clears a
 * Flat-Footed *this* check applied, never one applied by anything else.
 * @param {Actor} actor
 */
export async function checkParalysisStartOfTurn(actor) {
  if (!actor?.statuses?.has("paralysed")) return;

  if (actor.getFlag(game.system.id, FLAG_PARALYSIS_FLATFOOTED)) {
    await actor.toggleStatusEffect("flatFooted", { active: false });
    await actor.unsetFlag(game.system.id, FLAG_PARALYSIS_FLATFOOTED);
  }

  const roll = await new Roll("1d100").evaluate();
  const incapacitated = roll.total <= 25;
  const lines = [`<div class="last-arc-attack">`];
  lines.push(`<strong>${actor.name}</strong> — ${game.i18n.localize("LASTARC.ConditionParalysis")}`);
  lines.push(`<div class="attack-outcome outcome-${incapacitated ? "miss" : "hit"}">${game.i18n.localize(incapacitated ? "LASTARC.ParalysisIncapacitated" : "LASTARC.ParalysisActsNormally")}</div>`);
  lines.push(`</div>`);
  await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: lines.join("") });

  if (incapacitated) {
    await actor.toggleStatusEffect("flatFooted", { active: true });
    await actor.setFlag(game.system.id, FLAG_PARALYSIS_FLATFOOTED, true);
  }
}

/**
 * Shared 25%-chance-to-end-at-the-end-of-turn roll for Drench, Oil, and
 * Sleep (Chapter 13) — all three use the exact same "25% or less on
 * d%" wording, differing only in which status it checks/removes and
 * the chat flavor.
 * @param {Actor} actor
 * @param {string} statusId
 * @param {string} labelKey  Localization key for the status's own name.
 */
async function checkEndOfTurnRemoval(actor, statusId, labelKey) {
  if (!actor?.statuses?.has(statusId)) return;

  const roll = await new Roll("1d100").evaluate();
  const removed = roll.total <= 25;
  const lines = [`<div class="last-arc-attack">`];
  lines.push(`<strong>${actor.name}</strong> — ${game.i18n.localize(labelKey)}`);
  lines.push(`<div class="attack-outcome outcome-${removed ? "hit" : "miss"}">${game.i18n.localize(removed ? "LASTARC.StatusFadedRoll" : "LASTARC.StatusPersistsRoll")}</div>`);
  lines.push(`</div>`);
  await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: lines.join("") });

  if (removed) await actor.toggleStatusEffect(statusId, { active: false });
}

/** Drench (Chapter 13): 25% chance to end at the end of each turn. */
export async function checkDrenchEndOfTurn(actor) {
  return checkEndOfTurnRemoval(actor, "drenched", "LASTARC.ConditionDrenched");
}

/** Oil (Chapter 13): 25% chance to end at the end of each turn. */
export async function checkOilEndOfTurn(actor) {
  return checkEndOfTurnRemoval(actor, "oiled", "LASTARC.ConditionOiled");
}

/** Sleep (Chapter 13): 25% chance to end at the end of each turn. */
export async function checkSleepEndOfTurn(actor) {
  return checkEndOfTurnRemoval(actor, "asleep", "LASTARC.ConditionAsleep");
}

/**
 * Curse: Doom (Chapter 13): "A target that becomes doomed dies in
 * 1d4+1 turns." The countdown is rolled once, the first time this
 * check finds the status active with no countdown flag yet set, then
 * ticked down by 1 every start of this actor's own turn thereafter.
 * At 0, the actor is dealt lethal damage (HP to 0, ignoring Damage
 * Reduction — this is a death effect, not a physical hit) and the
 * curse removes itself.
 * @param {Actor} actor
 */
export async function checkDoomCountdown(actor) {
  if (!actor?.statuses?.has("cursedDoom")) return;

  let remaining = actor.getFlag(game.system.id, FLAG_DOOM_TURNS);
  if (remaining === undefined || remaining === null) {
    const setupRoll = await new Roll("1d4 + 1").evaluate();
    remaining = setupRoll.total;
    await setupRoll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor }),
      flavor: `<div class="last-arc-attack"><strong>${actor.name}</strong> — ${game.i18n.localize("LASTARC.ConditionCurseDoom")}`
        + `<div class="attack-note">${game.i18n.format("LASTARC.DoomCountdownSet", { turns: remaining })}</div></div>`
    });
  }

  remaining -= 1;

  if (remaining <= 0) {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="last-arc-attack">${game.i18n.format("LASTARC.DoomClaims", { name: actor.name })}</div>`
    });
    const hpValue = actor.system.resources.hp.value ?? 0;
    if (hpValue > 0) await actor.applyDamage(hpValue, { ignoreDR: true });
    await actor.toggleStatusEffect("cursedDoom", { active: false });
    await actor.unsetFlag(game.system.id, FLAG_DOOM_TURNS);
    return;
  }

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><div class="attack-note">${game.i18n.format("LASTARC.DoomCountdownTick", { name: actor.name, turns: remaining })}</div></div>`
  });
  await actor.setFlag(game.system.id, FLAG_DOOM_TURNS, remaining);
}

/**
 * Fast Healing (Chapter 16 Additional Trait): "At the start of the
 * creature's turn, they heal an amount of HP equal to 1/10 their
 * maximum HP. This is unaffected by items or effects that affect max
 * HP." Rounds down to match this system's other HP-fraction math (Zombify's
 * half-max cap, say), with a minimum of 1 so a creature with the trait
 * always heals something. A no-op if the trait isn't on, or the
 * creature is already at full HP.
 * @param {Actor} actor
 */
export async function checkFastHealingStartOfTurn(actor) {
  // Undying Revenant (Vampyrism) gives fast healing, lost until the end of
  // the vampyre's next turn after holy or fire damage beat its Break
  // Threshold: that skips the next start-of-turn heal.
  const revenant = hasItemNamed(actor, "talent", "Undying Revenant");
  if (!revenant && !hasAdditionalTrait(actor, "fastHealing")) return;
  if (revenant && actor.getFlag(game.system.id, "revenantSuppressed")) {
    await actor.unsetFlag(game.system.id, "revenantSuppressed");
    if (!hasAdditionalTrait(actor, "fastHealing")) {
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><div class="attack-note">${
        game.i18n.format("LASTARC.AfflictionRevenantSuppressed", { name: actor.name })}</div></div>` });
      return;
    }
  }

  const hp = actor.system.resources.hp;
  if (hp.value >= hp.max) return;

  const healed = Math.max(1, Math.floor(hp.max / 10));
  await actor.applyHealing(healed);

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><div class="attack-note">${game.i18n.format("LASTARC.FastHealingTick", { name: actor.name, healed })}</div></div>`
  });
}
