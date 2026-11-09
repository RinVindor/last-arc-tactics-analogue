/**
 * Technicks (Chapter 6) that weren't automated yet:
 *
 *  - Brawler I/II/III: "While holding no items, your unarmed damage
 *    increases by one die step... and you gain a +1 bonus to your Ref
 *    Defence. You lose this bonus while flat-footed." II and III add a
 *    step each and raise the Ref bonus to +2 and +3.
 *  - Tactical Guard: "Whenever you use a primary action to make a melee
 *    attack, you may choose to take up to a -1 penalty, gaining an equal
 *    bonus toward your Ref Defence... until the start of your next turn,
 *    but do not apply to attack rolls made to block or parry. At 4th
 *    level, and every 4 levels thereafter, the penalty and bonus limit
 *    increase by 1 (maximum -5/+5)."
 *  - Triple Crit: "Deal x3 weapon damage on critical hits made with
 *    ranged attacks."
 *  - Dodge Roll: after a successful Dodge, "you may immediately move
 *    into an adjacent, unoccupied space. This movement does not provoke
 *    counterattacks." Noted on the Dodge card.
 *  - Bull Rush: "You may push a target, no more than 1 size category
 *    larger than you, back 1 square after a successful attack made with
 *    a charge." Noted on the attack card.
 */

import { hasFeature } from "./gear-rules.mjs";
import { sizeIndex } from "./riding.mjs";

const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

/** Die faces in step order (d3 to d4, d4 to d6 ... d10 to d12). */
const DIE_STEPS = [2, 3, 4, 6, 8, 10, 12];

/** 3, 2, 1 or 0: the highest Brawler technick the actor has. */
export function brawlerRank(actor) {
  if (!actor) return 0;
  if (hasFeature(actor, "Brawler III")) return 3;
  if (hasFeature(actor, "Brawler II")) return 2;
  return hasFeature(actor, "Brawler I") ? 1 : 0;
}

/** Whether the actor holds no items: no equipped weapon (other than an unarmed one) and no shield. */
export function holdingNoItems(actor) {
  return !(actor?.items ?? []).some(i => i.system?.equipped && (
    (i.type === "weapon" && i.system.skill !== "unarmed")
    || (i.type === "armor" && i.system.category === "shield")));
}

/** Brawler's Ref Defence bonus, or 0. */
export function brawlerRefBonus(actor, flatFooted) {
  if (flatFooted) return 0;
  const rank = brawlerRank(actor);
  return rank && holdingNoItems(actor) ? rank : 0;
}

/** Step a formula's first die up `steps` times (d4 + 2 steps = d8), capped at d12. */
export function stepDieUp(formula, steps) {
  if (!steps) return formula;
  return formula.replace(/(\d+)\s*d\s*(\d+)/i, (match, num, faces) => {
    const i = DIE_STEPS.indexOf(Number(faces));
    if (i < 0) return match;
    return `${num}d${DIE_STEPS[Math.min(DIE_STEPS.length - 1, i + steps)]}`;
  });
}

/** Brawler's die steps for this weapon's damage: an unarmed weapon, holding nothing else. */
export function brawlerDamageSteps(actor, weapon) {
  if (weapon?.system?.skill !== "unarmed") return 0;
  return holdingNoItems(actor) ? brawlerRank(actor) : 0;
}

/** Triple Crit: the multiplier for a ranged critical hit's damage dice. */
export function rangedCritMultiplier(actor) {
  return hasFeature(actor, "Triple Crit") ? 3 : 2;
}

/** Multiply the dice of a formula's first "NdX" term. */
export function multiplyDiceFormula(formula, times) {
  return formula.replace(/(\d+)\s*d\s*(\d+)/i, (match, num, die) => `${Number(num) * times}d${die}`);
}

/** Tactical Guard's limit for this actor: 1, +1 at 4th level and every 4 levels after, max 5. 0 without it. */
export function tacticalGuardMax(actor) {
  if (!hasFeature(actor, "Tactical Guard")) return 0;
  const level = Number(actor.system?.details?.level) || 1;
  return Math.min(5, 1 + Math.floor(level / 4));
}

/** Dodge Roll's note after a successful Dodge, or null. */
export function dodgeRollNote(actor) {
  return hasFeature(actor, "Dodge Roll") ? i18n("LASTARC.TechDodgeRoll", { name: actor.name }) : null;
}

/** Bull Rush's note after a charge hits, or null. */
export function bullRushNote(actor, targetActor) {
  if (!targetActor || !hasFeature(actor, "Bull Rush")) return null;
  const tooBig = sizeIndex(targetActor) - sizeIndex(actor) > 1;
  return i18n(tooBig ? "LASTARC.TechBullRushTooBig" : "LASTARC.TechBullRush", { name: actor.name, target: targetActor.name });
}
