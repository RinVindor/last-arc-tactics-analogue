import { hasAdditionalTrait } from "./additional-traits.mjs";
import { getCreatureCategoryBenefits } from "./creature-category.mjs";

/**
 * Status Immunities (Chapter 16, e.g. a Bestiary entry's "Immunity
 * Paralysis, Poison" line): the single gate every place in this system
 * that applies a status or a poison/disease recurring effect checks
 * before actually doing so. Backed by actor-character.mjs's
 * schema.statusImmunities (one checkbox per LAST_ARC.statusImmunityIds
 * entry — see config.mjs for the full list and why it's narrower than
 * everything the book's prose calls an "Immunity").
 *
 * Incorporeal (Chapter 16's Additional Traits: "immune to oil and
 * drench, and cannot be grabbed") is folded in here rather than into
 * the checkbox grid — it's an additionalTrait Item (see
 * helpers/additional-traits.mjs), not a per-status checkbox, but it
 * still needs to gate the same three status ids (oiled/drenched/
 * grabbed) at exactly this choke point.
 *
 * @param {Actor} actor
 * @param {string} statusId  A LAST_ARC.statusImmunityIds entry (a real
 *   CONFIG.statusEffects id), or the special pseudo-id "poison"/
 *   "disease" for a recurring-effect kind (see helpers/recurring-
 *   effects.mjs) rather than a toggled status.
 * @returns {boolean}
 */
export function isImmuneToStatus(actor, statusId) {
  if (!actor) return false;

  if (actor.system.statusImmunities?.[statusId]) return true;

  // "disease" (the recurring-effect kind) and "diseased" (the Chapter
  // 13 status) represent the same affliction from this system's
  // perspective — a single checkbox covers both.
  if (statusId === "disease" && actor.system.statusImmunities?.diseased) return true;

  if (hasAdditionalTrait(actor, "incorporeal") && ["oiled", "drenched", "grabbed"].includes(statusId)) {
    return true;
  }

  // Elementals (Chapter 16, p.239) "cannot be knocked prone" — folded in
  // here rather than the checkbox grid, same reasoning as Incorporeal
  // above: it's a Creature Category benefit, not a per-status checkbox,
  // but it still needs to gate at exactly this choke point.
  if (statusId === "prone" && getCreatureCategoryBenefits(actor).cannotBeProne) {
    return true;
  }

  return false;
}
