const { HTMLField, StringField } = foundry.data.fields;

/**
 * Last Resort (Chapter 17, p.364-372) — a once-per-day ultimate ability
 * learned by studying a Relic (a Gear item with `relic.lastResort` set —
 * see helpers/last-resorts.mjs#studyRelic). Only usable while the "Last
 * Resorts" optional rule is on.
 *
 * "A character may only use a single last resort per day, even if they
 * know multiple last resorts, and only while they are at 1/4 their
 * maximum HP or less." Both limits are checked by
 * helpers/last-resorts.mjs#useLastResort; the per-day use is an actor
 * flag cleared by a full day's rest (LastArcActor#restAndRecover).
 *
 * Most Last Resorts scale at 10th and 15th level ("At 10th level, this
 * damage increases to 6d6"). `damage` holds each tier's dice so Use can
 * roll the one that matches the character's level; a blank tier falls
 * back to the one below it. Effects other than damage (status effects,
 * movement, healing) are left to the description, same as Technicks.
 */
export default class LastArcLastResortData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),
      // The talent tree the Relic corresponds to ("a talent tree in which
      // they have at least 1 talent") — e.g. "Academic", "Lichdom".
      talentTree: new StringField({ required: false, initial: "" }),
      relic: new StringField({ required: false, initial: "" }),
      actionType: new StringField({
        required: true,
        initial: "allOut",
        choices: ["primary", "secondary", "minor", "allOut", "reaction", "passive"]
      }),
      damage: new foundry.data.fields.SchemaField({
        base: new StringField({ required: false, initial: "" }),
        level10: new StringField({ required: false, initial: "" }),
        level15: new StringField({ required: false, initial: "" }),
        type: new StringField({ required: false, initial: "" }),
        // "Each explosive die generates 2 bonus damage dice instead of 1"
        // (Calamity Blast, Meteor Dive, Ruination) — see dice.mjs's
        // rollExplodingDamage.
        explodeExtraDice: new foundry.data.fields.NumberField({ required: true, integer: true, initial: 1, min: 1 })
      })
    };
  }
}
