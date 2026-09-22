const { HTMLField, StringField } = foundry.data.fields;

/**
 * Data model for the "talent" Item type — a single named talent from
 * one of a class's Talent Trees (Chapter 3/12), e.g. Warrior's "Rage"
 * or "Shield Ally". Unlike Class Feature (which is referenced from a
 * Class item and can automate a fixed numeric grant), a Talent is
 * dropped directly onto a CHARACTER — same drop target as a Technick —
 * as a record of which one the player actually picked at a given
 * Talent-granting level (see item-class-feature.mjs's own "Talent
 * (Level N)" features, and the Talents list on the Classes sub-tab).
 *
 * Not a singleton: a character can carry any number of Talents, one per
 * pick, same as Technicks. Its mechanical effect isn't automated —
 * talents cover too wide a range of bespoke rules text for that (the
 * same restraint this system already applies to Technicks) — so
 * `description` is the source of truth a player/GM applies by hand;
 * `prerequisites` and `talentTree` are plain reference text, matching
 * how the book itself prints them under each talent.
 */
export default class LastArcTalentData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),

      // Free text, e.g. "Rage" or "Toughness, Vit 13" — matches how the
      // book prints a talent's Prerequisites line. Not validated/
      // enforced; a reminder of what to check before picking this one.
      prerequisites: new StringField({ required: false, initial: "" }),

      // Which Talent Tree this belongs to (e.g. "Barbarian", "Defender")
      // — the book groups every class's talents into several named
      // trees a player picks freely from at each Talent-granting level.
      talentTree: new StringField({ required: false, initial: "" }),

      // Which class this talent belongs to (e.g. "Warrior") — reference
      // only, so a Talent picked from any source still reads clearly on
      // a multiclassed character's sheet.
      sourceClass: new StringField({ required: false, initial: "" })
    };
  }
}
