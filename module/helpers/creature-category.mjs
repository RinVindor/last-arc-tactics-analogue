import { LAST_ARC } from "./config.mjs";

/**
 * The single dropped "creatureCategory" item on a Beast actor (see
 * data/item-creature-category.mjs), or null if none has been dropped
 * yet. The shared lookup every call site should use instead of reading
 * items directly.
 * @param {Actor} actor
 * @returns {Item|null}
 */
export function getCreatureCategoryItem(actor) {
  if (!actor) return null;
  return actor.items?.find(i => i.type === "creatureCategory") ?? null;
}

/**
 * Whether this actor counts as "living" for Lifesense's "Living
 * creatures... are automatically detected" filter (Chapter 16
 * Additional Traits) — see config.mjs's LAST_ARC.nonLivingCreatureCategories
 * for the judgment call on which categories count as non-living.
 * Defaults to true (living) for anything without a category item at
 * all, so Lifesense still works on a Beast the GM hasn't categorised
 * yet, and for non-Beast actor types.
 * @param {Actor} actor
 * @returns {boolean}
 */
export function isLivingCreature(actor) {
  const item = getCreatureCategoryItem(actor);
  if (!item) return true;
  return !LAST_ARC.nonLivingCreatureCategories.includes(item.system.category);
}
