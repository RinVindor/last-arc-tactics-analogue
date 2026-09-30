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

/**
 * The mechanical benefits for a given category KEY (see
 * LAST_ARC.creatureCategoryBenefits in config.mjs), merged onto the
 * Beast baseline (LAST_ARC.beastCreatureCategoryBenefitDefaults) so
 * every field is always present — a category with no entry there (or no
 * key at all) gets the pure Beast baseline, i.e. "progresses as a
 * beast" with none of that category's own deltas. A Creature Category
 * item only ever conceptually attaches to a Beast (see
 * data/item-creature-category.mjs), so this is always the right base
 * regardless of whether the caller happens to have an actor in hand —
 * used directly by the Creature Category item sheet (which only knows
 * its own `category` field, not necessarily an owning actor yet);
 * getCreatureCategoryBenefits below is the actor-facing equivalent
 * everything else should use, since it additionally guards against a
 * non-Beast actor.
 * @param {string|null|undefined} categoryKey
 * @returns {object}
 */
export function getCategoryBenefitsForKey(categoryKey) {
  const override = categoryKey ? LAST_ARC.creatureCategoryBenefits[categoryKey] : null;
  return { ...LAST_ARC.beastCreatureCategoryBenefitDefaults, ...(override ?? {}) };
}

/**
 * This actor's Creature Category's mechanical benefits — see
 * getCategoryBenefitsForKey above. The shared lookup every mechanical
 * hook reads from (attribute points, HP/MP formulas, Initiative, Hero
 * Points, class-skill restriction, proficiency, destroyed-no-corpse,
 * cannot-be-prone), always fully populated with defaults so no call site
 * needs its own null-check. Only a Beast-type actor ever gets the real
 * Chapter 16 baseline/category overrides — every other actor type gets
 * the pure neutral LAST_ARC.creatureCategoryBenefitDefaults (no effect
 * on anything) regardless of whether a stray Creature Category item
 * happens to be embedded on it.
 * @param {Actor} actor
 * @returns {object}
 */
export function getCreatureCategoryBenefits(actor) {
  if (actor?.type !== "beast") return { ...LAST_ARC.creatureCategoryBenefitDefaults };
  const item = getCreatureCategoryItem(actor);
  return getCategoryBenefitsForKey(item?.system.category);
}

/**
 * Resolves a set of category benefits' classSkills/classSkillsAdd
 * (Chapter 16's "class skills" restriction — see LAST_ARC.
 * creatureCategoryBenefits' doc comment in config.mjs) into the actual
 * Skill/Weapon Skill keys this actor's Trained/Proficient checkbox is
 * mechanically effective for.
 * @param {object} benefits  A getCreatureCategoryBenefits/
 *   getCategoryBenefitsForKey result.
 * @returns {{skills: Set<string>|null, weaponSkills: Set<string>|null}}
 *   null for either list means unrestricted — every key counts as a
 *   class skill (a non-Beast actor, or "classSkills: 'all'").
 */
export function resolveClassSkills(benefits) {
  if (!benefits.classSkills || benefits.classSkills === "all") {
    return { skills: null, weaponSkills: null };
  }
  const base = benefits.classSkills === "nonheroic" ? LAST_ARC.nonheroicClassSkills : LAST_ARC.beastClassSkills;
  return {
    skills: new Set([...base.skills, ...(benefits.classSkillsAdd ?? [])]),
    weaponSkills: new Set(base.weaponSkills)
  };
}
