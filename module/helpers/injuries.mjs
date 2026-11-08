/**
 * Death, the Hero Point save, and the Injury & Dismemberment chart
 * (Chapter 10, p.164 and p.170).
 *
 * The book: "a single instance of damage that beats your Break
 * Threshold, while you are at or reduced to 0 HP, kills your character
 * unless you can spend a Hero Point to save them." Spending one means
 * the character "instead fall[s] unconscious" and rolls a d% on the
 * Injury & Dismemberment chart: "rolling the % shown, or less, will
 * impose the listed effect."
 *
 * Flow:
 *  1. LastArcActor#applyDamage detects the lethal blow (its existing
 *     `lethalRisk` flag) and calls promptLethalBlow(), which posts a
 *     chat card and marks the actor with a pending-death flag pointing
 *     at that card.
 *  2. The card shows "Spend Hero Point" (only while the actor has one
 *     left today) and "Accept Death" buttons to whoever owns the actor
 *     (or the GM). Clicking one clears the pending flag first, so a
 *     second click — on this client or any other — does nothing.
 *  3. Spending a Hero Point: HP 0, bottom of the Break Gauge,
 *     Unconscious + Prone, then the d% roll. The most severe chart row
 *     whose % is at or above the roll becomes an ActiveEffect on the actor
 *     (flagged `injury: <key>`), so it shows up on the Effects tab and
 *     "intensive care" is simply deleting that effect.
 *  4. Accepting death applies the core Defeated status and marks the
 *     combatant defeated. Nothing is ever killed without a click.
 *
 * Mechanical effects of the injuries are read back each data prep via
 * getInjurySummary() (see LastArcActor#_prepareCharacterData).
 */

import { severedArmOverride } from "./gear-rules.mjs";
import { LAST_ARC } from "./config.mjs";

export const INJURY_FLAG = "injury";
export const LETHAL_PENDING_FLAG = "lethalBlowPending";
const LETHAL_CARD_FLAG = "lethalBlow";

/**
 * Does CONFIG.statusEffects know this id? (Array in v13, object in v14.)
 * @param {string} id
 */
function statusExists(id) {
  const effects = CONFIG.statusEffects;
  if (Array.isArray(effects)) return effects.some(e => e.id === id);
  return !!effects?.[id];
}

/**
 * Tally the injury effects on an actor into the numbers the data prep
 * needs. Disabled effects are ignored, so a GM can toggle one off
 * temporarily (e.g. a prosthetic that negates it) without deleting it.
 * @param {Actor} actor
 * @returns {{injury:number, severedLeg:number, severedArm:number, persistentSteps:number, checkPenalty:Record<string, number>}}
 */
export function getInjurySummary(actor) {
  const summary = { injury: 0, severedLeg: 0, severedArm: 0, persistentSteps: 0, checkPenalty: {} };
  for (const effect of actor.effects ?? []) {
    if (effect.disabled) continue;
    const key = effect.flags?.[game.system.id]?.[INJURY_FLAG];
    const def = LAST_ARC.injuryTable.find(row => row.key === key);
    if (!def) continue;
    summary[key] += 1;
    summary.persistentSteps += def.persistentSteps ?? 0;
    // A prosthetic hook (Chapter 7) softens a severed arm's penalties.
    const armOverride = key === "severedArm" ? severedArmOverride(actor) : null;
    for (const [attr, value] of Object.entries(def.checkPenalty ?? {})) {
      const applied = armOverride !== null ? Math.max(value, armOverride) : value;
      summary.checkPenalty[attr] = (summary.checkPenalty[attr] ?? 0) + applied;
    }
  }
  return summary;
}

/**
 * Whether this actor can spend a Hero Point right now.
 * @param {Actor} actor
 */
function canSpendHeroPoint(actor) {
  return (actor.system.heroPoints?.remaining ?? 0) > 0;
}

/**
 * Post the "would die" chat card for an actor that just took a lethal
 * blow. Skipped if the actor is already marked defeated.
 * @param {Actor} actor
 */
export async function promptLethalBlow(actor) {
  if (!["character", "npc", "beast"].includes(actor.type)) return null;
  const defeatedId = CONFIG.specialStatusEffects?.DEFEATED ?? "dead";
  if (actor.statuses?.has(defeatedId)) return null;

  const hasHeroPoint = canSpendHeroPoint(actor);
  const body = hasHeroPoint
    ? game.i18n.format("LASTARC.LethalBlowPrompt", { name: actor.name, remaining: actor.system.heroPoints.remaining })
    : game.i18n.format("LASTARC.LethalBlowNoHeroPoint", { name: actor.name });

  const message = await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack last-arc-lethal-blow"><strong>${game.i18n.localize("LASTARC.LethalBlowTitle")}</strong>`
      + `<div class="attack-note">${body}</div></div>`,
    flags: { [game.system.id]: { [LETHAL_CARD_FLAG]: { actorUuid: actor.uuid } } }
  });

  await actor.setFlag(game.system.id, LETHAL_PENDING_FLAG, message.id);
  return message;
}

/**
 * Claim a pending lethal blow for resolution. Returns false (and does
 * nothing) if this card has already been resolved.
 * @param {Actor} actor
 * @param {string} messageId
 */
async function claimLethalBlow(actor, messageId) {
  if (actor.getFlag(game.system.id, LETHAL_PENDING_FLAG) !== messageId) {
    ui.notifications?.info(game.i18n.format("LASTARC.LethalBlowAlreadyResolved", { name: actor.name }));
    return false;
  }
  await actor.unsetFlag(game.system.id, LETHAL_PENDING_FLAG);
  return true;
}

/**
 * Spend a Hero Point to avoid death: fall unconscious (and prone) at the
 * bottom of the Break Gauge, then roll on the Injury & Dismemberment chart.
 * @param {Actor} actor
 */
export async function preventDeathWithHeroPoint(actor) {
  const spent = await actor.spendHeroPoint({ freeAction: true });
  if (!spent) return null;

  await actor.update({
    "system.resources.hp.value": 0,
    "system.breakGauge.value": LAST_ARC.breakGauge.length - 1
  });
  for (const statusId of ["unconscious", "prone"]) {
    if (statusExists(statusId) && !actor.statuses?.has(statusId)) {
      await actor.toggleStatusEffect(statusId, { active: true });
    }
  }

  return rollInjuryAndDismemberment(actor);
}

/**
 * Roll a d% on the Injury & Dismemberment chart and apply the most
 * severe row whose % is at or above the result as an ActiveEffect.
 * @param {Actor} actor
 * @returns {Promise<{roll: Roll, results: object[]}>}
 */
export async function rollInjuryAndDismemberment(actor) {
  const roll = await new Roll("1d100").evaluate();
  // Only the most severe matching row applies (the one with the
  // smallest chance the roll still meets).
  const worst = LAST_ARC.injuryTable
    .filter(row => roll.total <= row.chance)
    .sort((a, b) => a.chance - b.chance)[0];
  const results = worst ? [worst] : [];

  if (results.length) {
    await actor.createEmbeddedDocuments("ActiveEffect", results.map(row => ({
      name: game.i18n.localize(row.label),
      img: row.img,
      description: game.i18n.localize(row.hint),
      flags: { [game.system.id]: { [INJURY_FLAG]: row.key } }
    })));
  }

  const lines = results.length
    ? results.map(row => `<li><strong>${game.i18n.localize(row.label)}</strong>: ${game.i18n.localize(row.hint)}</li>`).join("")
    : `<li>${game.i18n.localize("LASTARC.InjuryNone")}</li>`;

  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `<div class="last-arc-attack"><strong>${game.i18n.localize("LASTARC.InjuryTableTitle")}</strong>`
      + `<div class="attack-note">${game.i18n.format("LASTARC.InjuryFellUnconscious", { name: actor.name })}</div>`
      + `<ul class="attack-note">${lines}</ul></div>`
  });

  return { roll, results };
}

/**
 * Accept death: apply the core Defeated status and mark any combatant
 * for this actor as defeated.
 * @param {Actor} actor
 */
export async function acceptDeath(actor) {
  const defeatedId = CONFIG.specialStatusEffects?.DEFEATED ?? "dead";
  if (!actor.statuses?.has(defeatedId)) {
    await actor.toggleStatusEffect(defeatedId, { active: true, overlay: true });
  }
  const combatant = game.combat?.getCombatantByActor?.(actor.id);
  if (combatant && !combatant.defeated) await combatant.update({ defeated: true });

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><div class="attack-note">${game.i18n.format("LASTARC.LethalBlowDied", { name: actor.name })}</div></div>`
  });
}

/**
 * Chat-card buttons for the lethal blow prompt. Only shown to the actor's
 * owners (and the GM), and only while that card is still the pending one.
 */
export function registerLethalBlowHooks() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const data = message.getFlag(game.system.id, LETHAL_CARD_FLAG);
    if (!data) return;
    const actor = fromUuidSync(data.actorUuid);
    if (!actor?.isOwner) return;
    if (actor.getFlag(game.system.id, LETHAL_PENDING_FLAG) !== message.id) return;

    const content = html.querySelector?.(".message-content") ?? html;
    const buttons = [];

    const makeButton = (label, handler) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "last-arc-reroll-button last-arc-lethal-button";
      button.textContent = game.i18n.localize(label);
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        if (button.disabled) return;
        for (const b of buttons) b.disabled = true;
        if (!(await claimLethalBlow(actor, message.id))) return;
        await handler();
      });
      buttons.push(button);
      content?.appendChild?.(button);
    };

    if (canSpendHeroPoint(actor)) {
      makeButton("LASTARC.LethalBlowSpendHeroPoint", () => preventDeathWithHeroPoint(actor));
    }
    makeButton("LASTARC.LethalBlowAcceptDeath", () => acceptDeath(actor));
  });
}
