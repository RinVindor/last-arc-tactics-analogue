/**
 * Cover (Chapter 10, p.168-169) and range increments (Chapter 7, p.103).
 *
 * Cover is a status on the creature behind it, set by hand (Token HUD):
 *  - Cover: +5 Ref Defence against attacks and spells that target Ref.
 *  - Improved Cover: +10 instead, no damage from an area effect that
 *    misses, and +5 to Stealth.
 * Multiple sources of cover don't stack, so the better one counts. Aiming
 * ignores cover. A creature with cover can't be counterattacked (the
 * counterattack prompt leaves it out). Total cover (can't be targeted at
 * all) is the GM's call and isn't a status.
 *
 * Range: a ranged weapon has no penalty within point-blank range, then -2
 * (short), -5 (mid) and -10 (long) by the weapon's size; thrown weapons
 * use their own row. Distance counts every other diagonal as 2 squares
 * ("each diagonal square is instead treated as 1.5 squares, rounding
 * down", p.171). Farshot moves each penalty a step toward 0.
 */

import { hasFeature, stepPenalty } from "./gear-rules.mjs";
import { evasiveApplies } from "./talents.mjs";

export const COVER_BONUS = { cover: 5, improvedCover: 10 };

/**
 * The cover bonus to a creature's Ref Defence, or 0.
 * @param {Actor|null} targetActor
 * @param {object} [options]
 * @param {boolean} [options.aiming]  The attacker aimed (ignores cover).
 * @returns {{value: number, status: string|null}}
 */
export function coverBonus(targetActor, { aiming = false } = {}) {
  if (!targetActor?.statuses || aiming) return { value: 0, status: null };
  if (targetActor.statuses.has("improvedCover")) return { value: COVER_BONUS.improvedCover, status: "improvedCover" };
  if (targetActor.statuses.has("cover")) return { value: COVER_BONUS.cover, status: "cover" };
  return { value: 0, status: null };
}

/** Whether a creature has any cover (it can't be counterattacked). */
export function hasCover(actor) {
  return !!(actor?.statuses?.has("cover") || actor?.statuses?.has("improvedCover"));
}

/**
 * An area effect that missed this creature deals it nothing: improved
 * cover (p.169), or the Evasive talent ("no damage should it fail to beat
 * your defence").
 */
export function areaMissNoDamage(actor) {
  if (!actor) return false;
  return !!actor.statuses?.has("improvedCover") || evasiveApplies(actor);
}

/* -------------------------------------------- */
/*  Range                                        */
/* -------------------------------------------- */

// Upper edge (in squares) of point-blank, short, mid and long range.
export const RANGE_BANDS = {
  thrown: [6, 8, 10, 12],
  small: [10, 20, 30, 40],
  medium: [20, 40, 60, 80],
  large: [30, 60, 120, 240]
};
const BAND_PENALTIES = [0, -2, -5, -10];
const BAND_KEYS = ["pointBlank", "short", "mid", "long"];

/** Which Weapon Ranges row a ranged weapon uses. */
export function weaponRangeRow(weapon) {
  const sys = weapon?.system ?? {};
  if (!sys.ranged) return null;
  if (!["bows", "crossbows", "staves"].includes(sys.category)) return "thrown";
  const size = sys.size ?? "medium";
  if (["fine", "diminutive", "tiny", "small"].includes(size)) return "small";
  if (size === "medium") return "medium";
  return "large";
}

/**
 * Squares from one token's footprint to another's, for ranges: every
 * other diagonal square counts as 2.
 */
export function rangeSquares(a, b) {
  const size = canvas?.grid?.size || 100;
  const box = (t) => {
    const d = t.document ?? t;
    const x = d.x / size, y = d.y / size;
    return { left: x, top: y, right: x + (d.width ?? 1), bottom: y + (d.height ?? 1) };
  };
  const A = box(a), B = box(b);
  const steps = (lo1, hi1, lo2, hi2) => {
    if (lo2 >= hi1) return Math.round((lo2 - hi1) * 100) / 100 + 1;
    if (lo1 >= hi2) return Math.round((lo1 - hi2) * 100) / 100 + 1;
    return 0;
  };
  const dx = steps(A.left, A.right, B.left, B.right);
  const dy = steps(A.top, A.bottom, B.top, B.bottom);
  return Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2);
}

/**
 * The range penalty for a ranged weapon attack from one token at another.
 * @returns {{penalty: number, band: string, distance: number, beyond: boolean, farshot: boolean}|null}
 *   null when it doesn't apply (not ranged, or no tokens to measure).
 */
export function rangePenalty(actor, weapon, attackerToken, targetToken) {
  const row = weaponRangeRow(weapon);
  if (!row || !attackerToken || !targetToken) return null;
  const distance = rangeSquares(attackerToken, targetToken);
  const bands = RANGE_BANDS[row];
  let index = bands.findIndex(edge => distance <= edge);
  const beyond = index < 0;
  if (beyond) index = bands.length - 1;
  let penalty = BAND_PENALTIES[index];
  const farshot = penalty < 0 && hasFeature(actor, "Farshot");
  if (farshot) penalty = stepPenalty(penalty, 1);
  return { penalty, band: BAND_KEYS[index], distance, beyond, farshot, row };
}
