/**
 * Regaining consciousness (Chapter 10, p.164): "After 10 turns of combat
 * or one minute's time in game, make a DC 10 Vit Check (d20 + Vit
 * Modifier) to attempt to regain consciousness. Upon success, you move +1
 * step on the Break Gauge and heal an amount of HP equal to your
 * character level... though you begin prone. Upon failing the Vit check,
 * your condition becomes persistent, making you unable to recover HP
 * naturally and unable to take recovery actions. This persists until you
 * receive healing from an outside source. Should you fail the Vit check
 * by 5 or more, or roll a natural 1, you immediately die. Otherwise, roll
 * an additional Vit check every 10 turns to see if you succumb to your
 * wounds and die."
 *
 * In combat, the active GM counts the knocked-out creature's own turns
 * (the updateCombat hook in the main file) and rolls every 10th. Outside
 * combat, `game.lastArc.rollWakeCheck(actor)` rolls it by hand.
 *
 * Once the condition is persistent, a later check only decides whether
 * the creature dies; a success keeps it alive but still unconscious,
 * until healing from someone else lifts the persistent condition.
 */

import { acceptDeath } from "./injuries.mjs";

const FLAG = "knockout";
export const WAKE_DC = 10;
export const WAKE_TURNS = 10;

const i18n = (key, data) => data ? game.i18n.format(key, data) : game.i18n.localize(key);

/** Unconscious at 0 HP (not just asleep or knocked out by a spell). */
export function isKnockedOut(actor) {
  const defeatedId = CONFIG.specialStatusEffects?.DEFEATED ?? "dead";
  return !!actor?.statuses?.has("unconscious") && !actor.statuses.has(defeatedId)
    && (actor.system?.resources?.hp?.value ?? 1) <= 0;
}

/** Whether a failed wake check has made the condition persistent. */
export function isPersistentKnockout(actor) {
  return !!actor?.getFlag(game.system.id, FLAG)?.persistent;
}

/** Healing from an outside source lifts the persistent condition. */
export async function clearPersistentKnockout(actor) {
  const state = actor?.getFlag(game.system.id, FLAG);
  if (state?.persistent) await actor.setFlag(game.system.id, FLAG, { ...state, persistent: false });
}

/** A fresh knockout starts counting from 0. */
export async function resetKnockout(actor) {
  if (actor?.getFlag(game.system.id, FLAG)) await actor.unsetFlag(game.system.id, FLAG);
}

/** Count one of the creature's own turns; roll on the 10th. */
export async function countKnockoutTurn(actor) {
  if (!isKnockedOut(actor)) {
    await resetKnockout(actor);
    return;
  }
  const state = actor.getFlag(game.system.id, FLAG) ?? { turns: 0, persistent: false };
  const turns = (state.turns ?? 0) + 1;
  if (turns < WAKE_TURNS) {
    await actor.setFlag(game.system.id, FLAG, { ...state, turns });
    return;
  }
  await actor.setFlag(game.system.id, FLAG, { ...state, turns: 0 });
  await rollWakeCheck(actor);
}

/**
 * Roll the DC 10 Vit check and apply the result.
 * @returns {Promise<"wake"|"hold"|"persistent"|"death"|null>}
 */
export async function rollWakeCheck(actor) {
  if (!isKnockedOut(actor)) return null;
  const state = actor.getFlag(game.system.id, FLAG) ?? { turns: 0, persistent: false };
  const vit = actor.system.attributes?.vit?.mod ?? 0;
  const roll = await new Roll("1d20 + @vit", { vit }).evaluate();
  const natural = roll.dice[0]?.results?.find(r => r.active)?.result ?? roll.dice[0]?.total;
  let outcome;
  if (natural === 1 || roll.total <= WAKE_DC - 5) outcome = "death";
  else if (state.persistent) outcome = "hold";
  else if (roll.total >= WAKE_DC) outcome = "wake";
  else outcome = "persistent";

  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `<div class="last-arc-attack"><strong>${i18n("LASTARC.WakeCheckTitle")}</strong>`
      + `<div class="attack-note">${i18n(`LASTARC.WakeCheck_${outcome}`, { name: actor.name, dc: WAKE_DC, level: actor.system.details?.level ?? 0 })}</div></div>`
  });

  if (outcome === "death") {
    await resetKnockout(actor);
    await acceptDeath(actor);
  } else if (outcome === "wake") {
    const hp = actor.system.resources.hp;
    const level = actor.system.details?.level ?? 1;
    await actor.update({
      "system.resources.hp.value": Math.min(hp.max, (hp.value ?? 0) + Math.max(1, level)),
      "system.breakGauge.value": Math.max(0, (actor.system.breakGauge?.value ?? 0) - 1)
    });
    await actor.toggleStatusEffect("unconscious", { active: false });
    await resetKnockout(actor);
  } else if (outcome === "persistent") {
    await actor.setFlag(game.system.id, FLAG, { ...state, turns: 0, persistent: true });
  }
  return outcome;
}
