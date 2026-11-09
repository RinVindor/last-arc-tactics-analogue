/**
 * Weapon Sizes (Chapter 7, p.85): "The size of a weapon compared to the
 * size of the wielder determines if the weapon is light, one-handed,
 * two-handed, or too large to use."
 *  - one or more sizes smaller: light (1-handed or light weapon skill);
 *    two or more sizes smaller: light weapon skill only.
 *  - the same size: 1-handed.
 *  - one size larger: 2-handed (x2 Str to melee damage).
 *  - two or more sizes larger: too large to use.
 *
 * A weapon's stored handedness and skill are the book's table, written
 * for a medium wielder. When they still match that medium default for
 * the weapon's size, they are worked out again for the actual wielder.
 * When the GM has changed them on the weapon, the stored values win (an
 * override). Ranged weapons keep their stored values.
 */

import { LAST_ARC } from "./config.mjs";
import { hasRaceTrait } from "./hero-points.mjs";

const ORDER = Object.keys(LAST_ARC.sizes);

/** The book's grip for each weapon size, for a medium wielder. */
const MEDIUM_DEFAULT = {
  tiny: { handedness: "light", skill: "lightWeapon" },
  small: { handedness: "light", skill: "oneHanded" },
  medium: { handedness: "one", skill: "oneHanded" },
  large: { handedness: "two", skill: "twoHanded" }
};

/**
 * The wielder's size category for weapon sizes. Uses the actor's size,
 * falling back to its Race's printed size. Orcs (Heavyset) are "treated
 * as large when resolving effects with size-specific limitations".
 */
export function wielderSize(actor) {
  let size = actor?.system?.details?.size || "medium";
  if (size === "medium") {
    const race = actor?.items?.find(i => i.type === "race");
    const printed = /Size:\s*<\/strong>\s*([A-Za-z]+)/i.exec(race?.system?.description ?? "")?.[1]?.toLowerCase();
    if (printed && ORDER.includes(printed)) size = printed;
  }
  if (size === "medium" && hasRaceTrait(actor, "Heavyset")) size = "large";
  return size;
}

/**
 * The weapon's grip for this wielder.
 * @returns {{handedness: string, skill: string, tooLarge: boolean, adjusted: boolean}}
 */
export function effectiveGrip(weapon, actor = weapon?.actor) {
  const system = weapon?.system ?? {};
  const stored = { handedness: system.handedness ?? "one", skill: system.skill ?? "oneHanded", tooLarge: false, adjusted: false };
  if (!actor || system.ranged) return stored;
  const base = MEDIUM_DEFAULT[system.size];
  if (!base || base.handedness !== stored.handedness || base.skill !== stored.skill) return stored;

  const diff = ORDER.indexOf(system.size) - ORDER.indexOf(wielderSize(actor));
  let grip;
  if (diff <= -2) grip = { handedness: "light", skill: "lightWeapon" };
  // "may be used with either the 1-handed or light weapon skill": keep the weapon's own.
  else if (diff === -1) grip = { handedness: "light", skill: stored.skill === "lightWeapon" ? "lightWeapon" : "oneHanded" };
  else if (diff === 0) grip = { handedness: "one", skill: "oneHanded" };
  else if (diff === 1) grip = { handedness: "two", skill: "twoHanded" };
  else return { ...stored, tooLarge: true, adjusted: true };
  return { ...grip, tooLarge: false, adjusted: grip.handedness !== stored.handedness || grip.skill !== stored.skill };
}

/** The weapon's handedness for its wielder ("light", "one" or "two"). */
export function effectiveHandedness(weapon, actor = weapon?.actor) {
  return effectiveGrip(weapon, actor).handedness;
}
