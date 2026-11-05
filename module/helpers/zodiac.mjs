/**
 * Zodiac System (Chapter 17, p.373-375) — an optional rule (see
 * helpers/optional-rules.mjs). Each humanoid may have one Star Sign item
 * (item-star-sign.mjs).
 *
 * Skills: "+2 bonus to the sign's associated skills" — added in
 * LastArcActor#_prepareCharacterData via starSignSkillBonus below.
 *
 * Signs in Combat: targeting a single ally with a compatible sign "with
 * a spell, ability, or other skill check" rolls twice keeping the
 * higher; an incompatible ally, keeping the lower. Against enemies it's
 * the reverse — a compatible enemy keeps the lower, an incompatible one
 * the higher. zodiacRollMode works out which applies for the user's one
 * targeted token; rollD20Contested (dice.mjs) rolls the second d20, and
 * the Roll Options dialog notes it on the chat card. Ally vs enemy is
 * read from token disposition (same disposition = ally).
 *
 * Attitude toward NPCs is left to the GM.
 */

import { optionalRuleEnabled } from "./optional-rules.mjs";

/** The twelve signs of the 1d12 chart (Ophiuchus picks from these). */
export const ZODIAC_SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio",
  "Sagittarius", "Capricorn", "Aquarius", "Pisces"];

/**
 * Ophiuchus (chart number 0): "any 3 skills (not weapon skills,
 * Spellcraft, or Perform)", compatible with any two signs, incompatible
 * with any three. Weapon skills are a separate list, so they never show.
 */
export const OPHIUCHUS = {
  skillCount: 3,
  excludedSkills: ["spellcraft", "perform"],
  compatibleCount: 2,
  incompatibleCount: 3
};

/** Whether a Star Sign item is Ophiuchus (the pick-your-own sign). */
export function isOphiuchus(item) {
  return item?.type === "starSign" &&
    (item.system?.chartNumber === 0 || item.name?.trim().toLowerCase() === "ophiuchus");
}

/** The actor's Star Sign item, or null. */
export function getStarSign(actor) {
  return actor?.items?.find(i => i.type === "starSign") ?? null;
}

/** Skill keys this actor's sign grants +2 to (empty with the rule off). */
export function starSignSkillBonus(actor) {
  if (!optionalRuleEnabled("zodiac")) return {};
  const sign = getStarSign(actor);
  if (!sign) return {};
  return Object.fromEntries(
    Object.entries(sign.system.skills ?? {}).filter(([, on]) => on).map(([key]) => [key, 2])
  );
}

const signList = (text) => String(text ?? "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);

/**
 * How a roll by `actor` against `targetToken` is affected by the Zodiac.
 * @param {Actor} actor
 * @param {Token|null} targetToken
 * @returns {null|{mode: "higher"|"lower", relation: "compatible"|"incompatible", ally: boolean, sign: string}}
 */
export function zodiacRollMode(actor, targetToken) {
  if (!optionalRuleEnabled("zodiac") || !actor || !targetToken?.actor) return null;
  if (targetToken.actor === actor) return null;
  const mine = getStarSign(actor);
  const theirs = getStarSign(targetToken.actor);
  if (!mine || !theirs) return null;

  const theirName = theirs.name.trim().toLowerCase();
  let relation = null;
  if (signList(mine.system.compatible).includes(theirName)) relation = "compatible";
  else if (signList(mine.system.incompatible).includes(theirName)) relation = "incompatible";
  if (!relation) return null;

  const myToken = actor.getActiveTokens?.(true, true)?.[0] ?? null;
  const myDisposition = myToken?.disposition ?? actor.prototypeToken?.disposition;
  const ally = myDisposition !== undefined && targetToken.document?.disposition === myDisposition;

  const keepHigher = ally ? relation === "compatible" : relation === "incompatible";
  return { mode: keepHigher ? "higher" : "lower", relation, ally, sign: theirs.name };
}

/** The user's single targeted token, or null when there are none or several. */
export function singleTarget() {
  const targets = Array.from(game.user?.targets ?? []);
  return targets.length === 1 ? targets[0] : null;
}
