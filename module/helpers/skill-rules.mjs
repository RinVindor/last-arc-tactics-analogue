/**
 * Skill check rules from Chapter 5 (p.58-60) that the plain d20 roll
 * didn't cover:
 *
 *  - Trained only (the skill table, p.60). Alchemy, Disable, Medicine
 *    and Smithing can't be used untrained at all. Perform and
 *    Spellcraft "may use untrained if it is a class skill": Perform for
 *    a Bard, Spellcraft for an Initiate or Mage. Lore "may use some
 *    features without training": an untrained Lore check can only
 *    answer a DC of 10 or less, which the chat card notes. Only player
 *    characters are held to this. The GM decides for NPCs and beasts.
 *  - Taking 10 or 20 (p.59): "as if rolling the number naturally on the
 *    d20... Players may never Take 10 (or 20) when in an active combat
 *    situation." Each skill's "Additional" line (p.60-77) says which it
 *    allows. Out of combat, a skill that allows one asks Roll / Take 10
 *    / Take 20 first, unless the roll options dialog is turned off.
 */

import { classLevelOf } from "./gear-rules.mjs";
import { LAST_ARC } from "./config.mjs";
import { ROLL_OPTIONS_SETTING_KEY } from "../apps/roll-options-dialog.mjs";

const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

/** Skills that can't be used at all untrained. */
export const TRAINED_ONLY = new Set(["alchemy", "disable", "medicine", "smithing"]);

/** Skills usable untrained only as a class skill of one of these base classes. */
export const UNTRAINED_AS_CLASS_SKILL = {
  perform: ["Bard"],
  spellcraft: ["Initiate", "Mage"]
};

/** What each skill lets you take (p.60-77). Not listed: neither. */
export const TAKE_OPTIONS = {
  alchemy: [10],
  athletics: [10, 20],
  deception: [10],
  disable: [10],
  medicine: [10],
  perception: [10, 20],
  perform: [10],
  persuasion: [10],
  pilot: [10],
  ride: [10],
  smithing: [10],
  stealth: [10],
  survival: [10, 20]
};

/** The conditions the book puts on a skill's Take 10 or 20, shown on the choice. */
const TAKE_NOTES = {
  alchemy: "LASTARC.TakeNoteDoubleTime",
  athletics: "LASTARC.TakeNoteAthletics",
  deception: "LASTARC.TakeNoteDeception",
  perception: "LASTARC.TakeNotePerception",
  smithing: "LASTARC.TakeNoteDoubleTime",
  survival: "LASTARC.TakeNoteSurvival"
};

const TAKE_FILTERS = [];

/**
 * Narrow what a check may take for one roll: fn(actor, skill, options)
 * returning a smaller list, or undefined to leave it (swimming,
 * helpers/swimming.mjs).
 */
export function registerTakeFilter(fn) {
  if (typeof fn === "function" && !TAKE_FILTERS.includes(fn)) TAKE_FILTERS.push(fn);
  return fn;
}

/** What this check may take (Take 10 / 20), after the filters. */
export function takeOptionsFor(actor, skill) {
  let options = TAKE_OPTIONS[skill] ?? [];
  for (const fn of TAKE_FILTERS) {
    const narrowed = fn(actor, skill, options);
    if (Array.isArray(narrowed)) options = narrowed;
  }
  return options;
}

/** Whether the actor is in a started combat. */
export function inActiveCombat(actor) {
  return (game.combats?.contents ?? []).some(c => c.started && c.combatants.some(cb => cb.actor === actor || (actor?.id && cb.actorId === actor.id)));
}

/**
 * Why this character can't make the check untrained, or null if it can.
 * @param {Actor} actor
 * @param {string} skill     A LAST_ARC.skills key.
 * @param {boolean} trained
 * @returns {string|null}
 */
export function untrainedRefusal(actor, skill, trained) {
  if (trained || actor?.type !== "character") return null;
  const name = actor.name;
  const label = i18n(LAST_ARC.skills[skill]?.label ?? skill);
  if (TRAINED_ONLY.has(skill)) return i18n("LASTARC.SkillTrainedOnly", { name, skill: label });
  const classes = UNTRAINED_AS_CLASS_SKILL[skill];
  if (classes && !classes.some(c => classLevelOf(actor, c) > 0)) {
    return i18n("LASTARC.SkillTrainedOnlyClass", { name, skill: label, classes: classes.join(", ") });
  }
  return null;
}

/** A note for an untrained check with limits of its own (Lore), or "". */
export function untrainedNote(actor, skill, trained) {
  if (trained || skill !== "lore") return "";
  return i18n("LASTARC.SkillLoreUntrained");
}

/**
 * Out of combat, offer Take 10 or 20 where the skill allows it.
 * @returns {Promise<number|null>} 0 to roll, 10 or 20 to take it, null if cancelled
 */
export async function askTakeOption(actor, skill, label) {
  const options = takeOptionsFor(actor, skill);
  if (!options?.length || inActiveCombat(actor)) return 0;
  if (!game.settings.get(game.system.id, ROLL_OPTIONS_SETTING_KEY)) return 0;
  const note = TAKE_NOTES[skill] ? `<p>${i18n(TAKE_NOTES[skill])}</p>` : "";
  try {
    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: label },
      content: `<p>${i18n("LASTARC.TakePrompt")}</p>${note}`,
      buttons: [
        { action: "roll", label: i18n("LASTARC.RollOptionsRoll"), default: true, callback: () => 0 },
        ...options.map(n => ({ action: `take${n}`, label: i18n("LASTARC.TakeN", { n }), callback: () => n }))
      ],
      rejectClose: false
    });
    return (result === undefined || result === null) ? null : result;
  } catch (err) {
    return null;
  }
}

/**
 * Take 10 or 20: the number stands in for the d20.
 * @returns {Promise<Roll>}
 */
export async function takeCheck({ actor, take, total, flavor }) {
  const roll = await new Roll(`${take} + @total`, { total }).evaluate();
  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `${flavor} — ${i18n("LASTARC.TakeN", { n: take })}`
  });
  return roll;
}
