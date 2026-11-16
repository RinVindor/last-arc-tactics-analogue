/**
 * Encumbrance (Chapter 10, p.168-169).
 *
 * Carrying more Bulk than 5 + Str, or wearing heavy armour, encumbers a
 * creature. Only carrying more than 10 + Str Bulk overencumbers it
 * (heavy armour's own 3 Bulk counts toward that, so heavy armour and a
 * full pack don't add up to overencumbered on their own). The
 * "encumbered" status (Gravity, Galeforce) also only encumbers: Gravity
 * is meant to ground fliers and never mentions overencumbering (user
 * ruling, 2026-11-08).
 *
 *  - Encumbered: speed 3/4 (rounded down), can't fly, loses hover.
 *  - Overencumbered: speed 0 and flat-footed.
 *
 * Heavy armour doesn't encumber a wearer with Armour Training (and
 * proficiency in it), or the Slow and Steady, Second Skin or Armoured
 * Form traits. It only counts for characters: NPC and beast stat
 * blocks already print the lowered speed ("Speed 4 (encumbered)").
 */

import { hasRaceTrait } from "./hero-points.mjs";
import { isNamed } from "./item-keys.mjs";

const HEAVY_ARMOUR_EXEMPT = ["Slow and Steady", "Second Skin", "Armoured Form"];

// A feature, talent or item by that name, or a racial trait in the Race's description.
function hasNamedItem(actor, name) {
  return hasRaceTrait(actor, name) || !!actor?.items?.some(i => isNamed(i, name));
}

/** Whether heavy armour encumbers this creature. */
export function heavyArmourEncumbers(actor, equippedArmor) {
  if (actor?.type !== "character") return false;
  if (!equippedArmor.some(p => p.system.category === "heavy")) return false;
  if (HEAVY_ARMOUR_EXEMPT.some(n => hasNamedItem(actor, n))) return false;
  const proficient = actor.system.armorProficiencies?.heavy?.effectiveProficient;
  if (proficient && hasNamedItem(actor, "Armour Training")) return false;
  return true;
}

/**
 * @returns {{level: number, state: string, sources: string[]}}
 *   level 0 normal, 1 encumbered, 2 overencumbered.
 */
export function encumbranceOf(actor, { bulkState = "normal", equippedArmor = [] } = {}) {
  const sources = [];
  let level = 0;
  if (bulkState === "overencumbered") { level = 2; sources.push("bulk"); }
  else if (bulkState === "encumbered") { level = 1; sources.push("bulk"); }
  if (heavyArmourEncumbers(actor, equippedArmor)) { level = Math.max(level, 1); sources.push("heavyArmour"); }
  if (actor?.statuses?.has("encumbered")) { level = Math.max(level, 1); sources.push("status"); }
  level = Math.min(2, level);
  return { level, state: ["normal", "encumbered", "overencumbered"][level], sources };
}

/**
 * Flat-footed (or asleep/petrified, which always are), or overencumbered.
 * Losing the Agi bonus is still subject to Anticipation I.
 */
export function isFlatFooted(actor) {
  if (["flatFooted", "petrified", "asleep"].some(id => actor?.statuses?.has(id))) return true;
  // Climbing (Athletics, p.63): "considered to be flat-footed", except
  // for a Cat Burglar (helpers/climbing.mjs).
  // Balancing (Acrobatics, p.60) the same way.
  if ((actor?.statuses?.has("climbing") || actor?.statuses?.has("balancing"))
    && !actor.items?.some(i => ["talent", "technick", "classFeature"].includes(i.type) && isNamed(i, "Cat Burglar"))) return true;
  return (actor?.system?.encumbrance?.level ?? 0) >= 2;
}

/**
 * Speeds after encumbrance and Slow. "Multiple sources of movement speed
 * penalties are additive, not multiplicative": encumbered takes 1/4 and
 * Slow 1/2, so both together leave 1/4 (Slow's minimum of 1 square
 * still applies).
 * @param {object} speed  system.speed, changed in place.
 */
export function applySpeedPenalties(speed, keys, { encumbranceLevel = 0, slowed = false } = {}) {
  if (encumbranceLevel >= 2) {
    for (const key of keys) speed[key] = 0;
    return;
  }
  const cut = (encumbranceLevel === 1 ? 0.25 : 0) + (slowed ? 0.5 : 0);
  if (encumbranceLevel === 1) speed.fly = 0;
  if (!cut) return;
  for (const key of keys) {
    if (!(speed[key] > 0)) continue;
    const reduced = Math.floor(speed[key] * (1 - cut));
    speed[key] = slowed ? Math.max(1, reduced) : reduced;
  }
}
