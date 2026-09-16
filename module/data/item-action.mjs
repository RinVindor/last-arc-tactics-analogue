import { LAST_ARC } from "../helpers/config.mjs";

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
 * Some actions have a clean, formulaic roll behind them (Disarm, Grab,
 * Suppressing an Enemy's Attack, Aiding an Attack Roll, Aiding a
 * Spellcraft Check) — those can set `rollType` to have Use also make the
 * roll automatically, in addition to spending the action slot. Actions
 * whose resolution is more bespoke (Grapple, Block, opposed checks that
 * depend on another creature's roll, etc.) should leave rollType "none"
 * and rely on the description as a reference card.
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
        choices: ["none", "attack", "skillCheck"]
      }),
      // A Weapon Skill key (if rollType is "attack") or a Skill key (if
      // rollType is "skillCheck"). Unused when rollType is "none".
      checkKey: new StringField({ required: false, initial: "" }),
      // Flat modifier applied to the actor's own roll (e.g. Grab's -5).
      checkModifier: new NumberField({ required: true, integer: true, initial: 0 }),
      // If set, overrides the target's real Ref Defence (attack) or acts
      // as a flat DC (skillCheck) — e.g. Suppress = 10, Aid Attack = 15,
      // Aid Spellcraft DC = 20. Leave blank to use the target's real
      // Ref Defence instead (only meaningful for rollType "attack").
      targetNumber: new NumberField({ required: false, integer: true, nullable: true, initial: null }),
      // Added to the target's real Ref Defence rather than overriding it
      // (e.g. Disarm's +10, or +15 vs a two-handed weapon). Ignored if
      // targetNumber is set.
      targetNumberBonus: new NumberField({ required: true, integer: true, initial: 0 })
    };
  }
}
