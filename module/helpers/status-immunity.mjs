import { isIncorporeal } from "./additional-traits.mjs";
import { getCreatureCategoryBenefits } from "./creature-category.mjs";
import { hasItemNamed } from "./item-keys.mjs";
import { sacrosanctityBlocks } from "./advanced-talents.mjs";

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

  // Sacrosanctity (Bishop): what Cleanse removed stays off until the caster's next turn.
  if (sacrosanctityBlocks(actor, statusId)) return true;

  // Blood Rite (Warlock): immune to status effects until the start of
  // the warlock's next turn (helpers/combat-talents.mjs). Falling
  // unconscious and dying come from HP, not effects.
  if (!["dead", "unconscious"].includes(statusId)
    && actor.effects?.some(e => !e.disabled && e.getFlag?.(game.system.id, "talentState")?.key === "bloodRite")) return true;

  // "disease" (the recurring-effect kind) and "diseased" (the Chapter
  // 13 status) represent the same affliction from this system's
  // perspective — a single checkbox covers both.
  if (statusId === "disease" && actor.system.statusImmunities?.diseased) return true;

  if (isIncorporeal(actor) && ["oiled", "drenched", "grabbed"].includes(statusId)) {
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

/**
 * The damage affinity that applies to one hit (Chapter 10, p.169):
 * "normal" | "resistant" | "weak" | "immune", from the actor's
 * system.damageAffinities. Curse: Agony (p.246): "loses all damage-based
 * immunities and resistances and is weak to all forms of damage", so an
 * agonised creature is weak to every hit, typed or not.
 * @param {Actor} actor
 * @param {string|null} damageType  A LAST_ARC.damageTypes key, or null.
 * @returns {string}
 */
export function damageAffinityFor(actor, damageType) {
  if (!actor) return "normal";
  if (actor.statuses?.has("cursedAgony")) return "weak";
  const affinity = damageType ? (actor.system?.damageAffinities?.[damageType] ?? "normal") : "normal";
  // Deathless Countenance (Lichdom): "resistance to all physical damage",
  // with no benefit while incorporeal (helpers/affliction-talents.mjs).
  if (affinity === "normal" && ["slashing", "piercing", "bludgeoning"].includes(damageType)
    && !isIncorporeal(actor) && hasItemNamed(actor, "talent", "Deathless Countenance")) return "resistant";
  return affinity;
}

/**
 * Whether a hit's secondary effects (statuses and riders) are kept off
 * this creature because of its damage type (p.169): immunity means "no
 * damage or effects", and a resistant creature is "unaffected by the
 * secondary effects of any damage they are resistant to".
 * @param {Actor} actor
 * @param {string|null} damageType
 * @returns {"immune"|"resistant"|null}
 */
export function secondaryEffectsBlockedBy(actor, damageType) {
  if (!damageType) return null;
  const affinity = damageAffinityFor(actor, damageType);
  return (affinity === "immune" || affinity === "resistant") ? affinity : null;
}

// Effect-type immunities the book names in prose (Aeons p.218, liches
// p.250, bestiary "Immunity" lines): fear, mind, death and stun effects.
// They have no status of their own, so they're read off the actor's
// free-text "other immunities" (system.statusImmunitiesOther), which the
// statblock importer and Aeon summons fill in.
const EFFECT_IMMUNITY_WORDS = {
  fear: /\bfear\b/i,
  mind: /\bmind\b/i,
  death: /\bdeath\b/i,
  stun: /\bstun/i
};

/**
 * Whether this creature is immune to a kind of effect.
 * @param {Actor} actor
 * @param {"fear"|"mind"|"death"|"stun"} kind
 * @returns {boolean}
 */
export function isImmuneToEffect(actor, kind) {
  if (!actor) return false;
  const pattern = EFFECT_IMMUNITY_WORDS[kind];
  if (!pattern) return false;
  // Charm (p.143): "Charmed creatures are immune to mind effects."
  if (kind === "mind" && actor.statuses?.has("charmed")) return true;
  // Berserkergang: "While in a berserk rage, the berserker is immune to fear and mind effects."
  if ((kind === "mind" || kind === "fear") && actor.effects?.some(e => !e.disabled && e.getFlag?.(game.system.id, "talentState")?.berserk)) return true;
  return pattern.test(String(actor.system?.statusImmunitiesOther ?? ""));
}
