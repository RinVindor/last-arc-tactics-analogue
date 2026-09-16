import { LAST_ARC } from "../helpers/config.mjs";

const { HTMLField, StringField, BooleanField } = foundry.data.fields;

/**
 * An "action" item represents one of the actions available in combat
 * (Chapter 10) — Attack with a Weapon, Charge, Disarm, Second Wind,
 * Block, Counterattack, etc. Rather than hard-coding every example from
 * the book into the sheet, actions are Items: drag one onto a character
 * to give them access to it, and its category determines which part of
 * the turn's action economy (Primary/Secondary/Minor/All-Out) it spends
 * when used, or whether it's a Reaction that doesn't touch the economy.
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
      description: new HTMLField({ required: false, initial: "" })
    };
  }
}
