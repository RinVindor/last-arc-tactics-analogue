/**
 * Chapter 16 Additional Traits are now "additionalTrait" Items (see
 * data/item-additional-trait.mjs) dropped onto a Beast actor, rather
 * than an embedded checkbox grid — this one shared lookup is what every
 * call site (actor.mjs, dice.mjs, status-checks.mjs) uses instead of
 * reading a schema field directly, so there's exactly one place that
 * knows how to check "does this actor have trait X" regardless of how
 * many additionalTrait items it happens to carry.
 */

import { isNamed } from "./item-keys.mjs";

/**
 * @param {Actor|null} actor
 * @param {string} key  One of LAST_ARC.additionalTraits' keys (blindsense/fastHealing/hover/incorporeal/lifesense/scent/tremorsense/truespeech).
 * @returns {Item|null}  The first matching additionalTrait item, or null.
 */
export function getAdditionalTraitItem(actor, key) {
  if (!actor) return null;
  return actor.items?.find(i => i.type === "additionalTrait" && i.system.key === key) ?? senseFromGear(actor, key);
}

// Accessories that grant a sense: "You gain Lifesense." (Dark Lenses),
// "You gain Blindsense." (Lens of Truth). Silver Spectacles' Dark Vision
// isn't a tracked sense yet.
const GEAR_SENSES = { lifesense: "Dark Lenses", blindsense: "Lens of Truth" };

/** An equipped accessory that grants this sense, or null. Its range is the trait's default. */
function senseFromGear(actor, key) {
  const name = GEAR_SENSES[key];
  if (!name) return null;
  return actor.items?.find(i => i.type === "accessory" && i.system.equipped && isNamed(i, name)) ?? null;
}

/**
 * @param {Actor|null} actor
 * @param {string} key
 * @returns {boolean}
 */
export function hasAdditionalTrait(actor, key) {
  return !!getAdditionalTraitItem(actor, key);
}

/**
 * Incorporeal right now: the Additional Trait (unless Phase has made the
 * creature corporeal for a while), or the "incorporeal" status Phase
 * grants anyone else.
 * @param {Actor|null} actor
 * @returns {boolean}
 */
export function isIncorporeal(actor) {
  if (!actor) return false;
  if (actor.statuses?.has("incorporeal")) return true;
  return hasAdditionalTrait(actor, "incorporeal") && !actor.statuses?.has("corporeal");
}
