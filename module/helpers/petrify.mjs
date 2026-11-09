/**
 * Petrify (Chapter 13, p.247): "A petrified creature is flat-footed and
 * may take no actions; but is not helpless. A creature that is petrified
 * for 1 hour immediately dies (regardless of hero points). Additionally,
 * petrified characters cannot be moved by any means of forced movement,
 * including teleportation."
 *
 * Flat-footed and no actions live in actor.mjs and action-limits.mjs.
 * This file adds the rest:
 *  - The world time the creature was petrified is stamped on it. When
 *    world time reaches 1 hour after that, the GM's client kills it
 *    outright, Hero Points or not. Removing the status clears the stamp.
 *  - A petrified creature's token can't be moved. Every move or teleport
 *    is refused until the status is removed.
 */

import { killOutright } from "./combat-assist.mjs";

const SINCE_FLAG = "petrifiedSince";
const HOUR = 3600;
const SYS = () => game.system.id;

/** Whether the actor is petrified. */
export function isPetrified(actor) {
  return !!actor?.statuses?.has("petrified");
}

/** Whether a newly made or removed effect carries the petrified status. */
function isPetrifyEffect(effect) {
  return effect?.parent?.documentName === "Actor" && !!effect.statuses?.has("petrified");
}

/**
 * World time moved on (GM side): kill every creature petrified for an hour.
 * @param {Actor[]} actors
 * @param {number} worldTime
 */
export async function checkPetrifyDeaths(actors, worldTime) {
  for (const actor of new Set(actors.filter(Boolean))) {
    if (!isPetrified(actor)) continue;
    const since = actor.getFlag(SYS(), SINCE_FLAG);
    // Petrified before this was tracked: the hour starts now.
    if (!Number.isFinite(since)) {
      await actor.setFlag(SYS(), SINCE_FLAG, worldTime);
      continue;
    }
    if (worldTime - since < HOUR) continue;
    if (actor.getFlag(SYS(), "absoluteDeath")) continue;
    await killOutright(actor);
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="last-arc-attack"><div class="attack-note">${game.i18n.format("LASTARC.PetrifyDeath", { name: foundry.utils.escapeHTML(actor.name) })}</div></div>`
    });
  }
}

export function registerPetrifyHooks() {
  Hooks.on("createActiveEffect", async (effect) => {
    if (!game.user.isActiveGM || !isPetrifyEffect(effect)) return;
    const actor = effect.parent;
    if (!Number.isFinite(actor.getFlag(SYS(), SINCE_FLAG))) await actor.setFlag(SYS(), SINCE_FLAG, game.time?.worldTime ?? 0);
  });

  Hooks.on("deleteActiveEffect", async (effect) => {
    if (!game.user.isActiveGM || !isPetrifyEffect(effect)) return;
    const actor = effect.parent;
    if (!isPetrified(actor) && actor.getFlag(SYS(), SINCE_FLAG) !== undefined) await actor.unsetFlag(SYS(), SINCE_FLAG);
  });

  // No forced movement or teleport, and it can't move itself either.
  Hooks.on("preUpdateToken", (tokenDoc, changes) => {
    if (!("x" in changes) && !("y" in changes)) return;
    if ((changes.x ?? tokenDoc.x) === tokenDoc.x && (changes.y ?? tokenDoc.y) === tokenDoc.y) return;
    if (!isPetrified(tokenDoc.actor)) return;
    ui.notifications?.warn(game.i18n.format("LASTARC.PetrifyNoMove", { name: tokenDoc.name }));
    return false;
  });
}
