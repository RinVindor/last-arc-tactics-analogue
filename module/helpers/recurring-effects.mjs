/**
 * Generic "Recurring Effect" engine (Chapter 7's poison rule: "attacks
 * the infected target's Fort Defence at the start of each of the
 * target's turns until removed") — built generic on purpose. Poison is
 * the first consumer, but Diseases and duration-based spell effects
 * (planned) are meant to reuse the exact same flag payload and trigger
 * machinery rather than each inventing their own.
 *
 * The payload lives entirely in a flag on a real, core Foundry
 * ActiveEffect — not a bespoke document type — so a recurring effect
 * shows up on the actor's own Active Effects tab (see actor-sheet.mjs)
 * alongside hand-authored effects, and can be inspected/disabled/
 * deleted the exact same way as any other.
 *
 * This module is pure document CRUD (Actor/ActiveEffect operations
 * only) — no dice rolling lives here, so dice.mjs can import FROM this
 * file (triggerRecurringEffect/tryRemoveRecurringEffect) without a
 * circular import back the other way.
 */

import { LAST_ARC } from "./config.mjs";
import { isImmuneToStatus } from "./status-immunity.mjs";

export const RECURRING_FLAG = "recurringEffect";

/**
 * Build the flag payload for a new recurring effect from a poison-like
 * data source (a poison Item's own system.poison, or a weapon's
 * appliedPoison snapshot — see dice.mjs's applyPoisonToTarget and
 * rollAppliedPoisonAttack). Kept as one small, generic shape so a
 * future Disease item or spell-DoT can build the exact same object.
 *
 * @param {object} data
 * @param {string} [data.kind]           Cosmetic label ("poison"/"disease"/"spell") — chat flavour/tab badge/icon only.
 * @param {string} [data.sourceName]     Name shown in chat and on the Effects tab ("Basilisk Venom").
 * @param {string} [data.attackFormula]  Formula rolled each trigger against defenceKey (e.g. "1d20+5").
 * @param {string} [data.defenceKey]     Which Defence to attack — "fortitude" (default), "reflex", or "will".
 * @param {string} [data.effectFormula]  Damage/MP-loss dice rolled automatically on a hit, if any.
 * @param {string} [data.effectResource] "hp" (default) or "mp" — which resource effectFormula reduces.
 * @param {string} [data.effectText]     Reminder text posted every trigger (and shown on the tab).
 * @param {string} [data.missEffect]     "none" (default) or "half" — what a missed trigger still does (half effect dice + half Break Gauge steps).
 * @param {number} [data.breakGaugeSteps] Break Gauge steps toward Broken applied on a hit (0 = none).
 * @param {boolean} [data.breakGaugePersistent] Steps this effect moves are persistent while it lasts (tallied into injuries.persistentSteps).
 * @param {string} [data.gaugeStatus]    Status id applied once the carrier's gauge reaches gaugeStatusAt (blank = none).
 * @param {number} [data.gaugeStatusAt]  Gauge value (1-5) that triggers gaugeStatus.
 * @param {string} [data.removalSkill]   Skill key checked to remove this ("medicine" for poison).
 * @param {number|null} [data.removalDC] DC for that removal check.
 * @param {number|null} [data.fadeAfterConsecutiveMisses]  If set, the effect deletes itself once its attackFormula has failed to beat defenceKey this many trigger checks in a row (Chapter 7: poison "fades" after 2 consecutive misses). null/omitted (the default) means it never fades on its own — only explicit removal (or a future Disease/spell's own end condition) clears it.
 * @returns {object}
 */
export function buildRecurringEffectData({
  kind = "poison",
  sourceName = "",
  attackFormula = "",
  defenceKey = "fortitude",
  effectFormula = "",
  effectResource = "hp",
  effectText = "",
  missEffect = "none",
  breakGaugeSteps = 0,
  breakGaugePersistent = true,
  gaugeStatus = "",
  gaugeStatusAt = 4,
  removalSkill = "medicine",
  removalDC = null,
  fadeAfterConsecutiveMisses = null
} = {}) {
  // consecutiveMisses is internal tracking state, not caller-supplied —
  // triggerRecurringEffect (dice.mjs) increments/resets it on every
  // trigger and checks it against fadeAfterConsecutiveMisses.
  return {
    kind, sourceName, attackFormula, defenceKey, effectFormula, effectResource, effectText,
    missEffect, breakGaugeSteps, breakGaugePersistent, gaugeStatus, gaugeStatusAt,
    removalSkill, removalDC, fadeAfterConsecutiveMisses, consecutiveMisses: 0,
    // Persistent Break Gauge steps this effect has actually moved so far
    // (internal, like consecutiveMisses) — summed into the carrier's
    // injuries.persistentSteps, so they lift when the effect ends.
    persistentSteps: 0
  };
}

// Icon shown for a recurring effect's own ActiveEffect, by kind — a
// small visual cue on the Effects tab distinguishing e.g. a poison from
// a disease at a glance, without needing a dedicated column.
const RECURRING_EFFECT_ICONS = {
  poison: "icons/svg/poison.svg",
  disease: "icons/svg/biohazard.svg",
  spell: "icons/svg/aura.svg"
};

/**
 * Apply a recurring effect to an actor as a real, core ActiveEffect. No
 * core `duration` is set — it persists "until removed" (Chapter 7's own
 * wording), not for a fixed number of rounds — so it shows up on the
 * Active Effects tab with an open-ended duration label, and it's picked
 * up automatically each of the actor's own combat turns (see
 * last-arc-tactics-analogue.mjs's updateCombat hook, and dice.mjs's
 * triggerRecurringEffect).
 * @param {Actor} actor
 * @param {object} data  From buildRecurringEffectData.
 * @returns {Promise<ActiveEffect|null>}
 */
export async function applyRecurringEffect(actor, data) {
  if (!actor) return null;

  // Status Immunities (Chapter 16, e.g. "Immunity Poison"): refuses
  // rather than silently no-opping, so a GM/player isn't left wondering
  // why nothing happened. `data.kind` ("poison"/"disease"/"spell") is
  // exactly the pseudo-id isImmuneToStatus expects for a recurring
  // effect (as opposed to a toggled CONFIG.statusEffects id).
  if (isImmuneToStatus(actor, data.kind)) {
    ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="last-arc-attack"><div class="attack-note">${game.i18n.format("LASTARC.StatusImmuneNote", {
        name: actor.name,
        status: game.i18n.localize(LAST_ARC.recurringEffectKinds[data.kind] ?? data.kind)
      })}</div></div>`
    });
    return null;
  }

  const [effect] = await actor.createEmbeddedDocuments("ActiveEffect", [{
    name: data.sourceName || game.i18n.localize("LASTARC.NewEffectName"),
    img: RECURRING_EFFECT_ICONS[data.kind] ?? "icons/svg/aura.svg",
    disabled: false,
    flags: { [game.system.id]: { [RECURRING_FLAG]: data } }
  }]);
  return effect ?? null;
}

/**
 * Every enabled, non-suppressed recurring effect currently on an actor
 * (i.e. carrying the RECURRING_FLAG payload) — read by the combat-turn
 * hook to know what to trigger, and by the sheet to know which effects
 * get the "Trigger Now"/"Try to Remove" buttons on the Effects tab.
 * @param {Actor} actor
 * @returns {ActiveEffect[]}
 */
export function getActiveRecurringEffects(actor) {
  if (!actor) return [];
  return actor.effects.filter(effect =>
    !effect.disabled && !effect.isSuppressed && effect.flags?.[game.system.id]?.[RECURRING_FLAG]
  );
}
