import { LAST_ARC } from "../helpers/config.mjs";
import { animationSchema } from "./shared-fields.mjs";

const { HTMLField, StringField, BooleanField, NumberField } = foundry.data.fields;

/**
 * An "action" item represents one of the actions available in combat
 * (Chapter 10) — Attack with a Weapon, Charge, Disarm, Second Wind,
 * Block, Counterattack, etc. Rather than hard-coding every example from
 * the book into the sheet, actions are Items: drag one onto a character
 * to give them access to it, and its category determines which part of
 * the turn's action economy (Primary/Secondary/Minor/All-Out) it spends
 * when used, or whether it's a Reaction that doesn't touch the economy.
 *
 * Most actions with a clean, formulaic roll behind them can set
 * `rollType` to have Use also make the roll automatically, in addition
 * to spending the action slot:
 *  - "attack": vs the target's real Ref Defence (+ a bonus), or a fixed
 *    target number (Disarm, Grab, Suppressing an Enemy's Attack, Aiding
 *    an Attack Roll).
 *  - "skillCheck": vs a fixed DC (Aiding a Spellcraft Check).
 *  - "attributeCheck": vs a fixed DC (e.g. a Str check to Break an
 *    Object — the DC varies per object, so it's edited per use).
 *  - "opposedGrapple": both the actor and their target roll Unarmed +
 *    size modifier, and the higher total wins (Grapple).
 *  - "block": rolled against whatever attack roll most recently
 *    targeted this actor (tracked automatically whenever an "attack"
 *    roll — weapon or action — resolves against them), with the book's
 *    cumulative -5-per-block-this-turn penalty applied automatically.
 * Actions that don't fit any of these (Counterattack, Activate Trap —
 * opposed checks that depend on a *different* creature's action, not a
 * single roll) should leave rollType "none" and rely on the description
 * as a reference card.
 */
export default class LastArcActionData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      category: new StringField({
        required: true,
        initial: "primary",
        choices: Object.keys(LAST_ARC.actionCategories)
      }),
      provokesCounterattack: new BooleanField({ required: true, initial: false }),
      description: new HTMLField({ required: false, initial: "" }),

      // ----- Optional roll automation -----
      rollType: new StringField({
        required: true,
        initial: "none",
        choices: ["none", "attack", "skillCheck", "attributeCheck", "opposedGrapple", "block"]
      }),
      // A Weapon Skill key ("attack"/"block"), a Skill key ("skillCheck"),
      // or an Attribute key ("attributeCheck"). Unused otherwise.
      checkKey: new StringField({ required: false, initial: "" }),
      // Flat modifier applied to the actor's own roll (e.g. Grab's -5).
      checkModifier: new NumberField({ required: true, integer: true, initial: 0 }),
      // If set, overrides the target's real Ref Defence (attack) or acts
      // as a flat DC (skillCheck/attributeCheck) — e.g. Suppress = 10,
      // Aid Attack = 15, Aid Spellcraft DC = 20. Leave blank to use the
      // target's real Ref Defence instead (only meaningful for "attack").
      targetNumber: new NumberField({ required: false, integer: true, nullable: true, initial: null }),
      // Added to the target's real Ref Defence rather than overriding it
      // (e.g. Disarm's +10, or +15 vs a two-handed weapon). Ignored if
      // targetNumber is set. Only meaningful for rollType "attack".
      targetNumberBonus: new NumberField({ required: true, integer: true, initial: 0 }),

      // If set, applies this status condition (Chapter 10) to the target
      // on a successful use (a "hit" or "critical" outcome) — e.g. both
      // Grab and Grapple apply "grabbed" (the book gives Grappled no
      // baseline penalty beyond also being Grabbed, so it's tracked as
      // the same status rather than a separate one).
      appliesStatus: new StringField({
        required: true,
        initial: "none",
        choices: ["none", "grabbed", "prone"]
      }),

      // JB2A animation (see shared-fields.mjs) — plays automatically
      // whenever this action is Used (dice.mjs#useCombatAction), for
      // any category (Primary/Secondary/Minor/All-Out/Reaction) and
      // whether or not it has a rollType configured.
      animation: animationSchema()
    };
  }
}
