import LastArcItemBaseData from "./item-base.mjs";

const { NumberField, StringField, BooleanField } = foundry.data.fields;

export default class LastArcTechnickData extends LastArcItemBaseData {

  static defineSchema() {
    const schema = super.defineSchema();
    schema.prerequisite = new StringField({ required: false, initial: "" });
    schema.manaCost = new NumberField({ required: true, integer: true, initial: 0, min: 0 });
    // "passive" isn't a real action-economy category (see
    // LastArcActor#spendAction) — it just means Use posts the
    // reminder/description card without spending or checking any
    // action slot at all, for the many technicks (Chapter 6) that are
    // always-on bonuses rather than something actively triggered.
    schema.actionType = new StringField({
      required: true,
      initial: "passive",
      choices: ["primary", "secondary", "minor", "allOut", "reaction", "passive"]
    });
    // "This technick may be taken more than once" (Chapter 6) — e.g.
    // Extra Second Wind, Skill Focus, Weapon Proficiency. Informational
    // only (shown as a small badge); this system doesn't stop a second
    // copy of a non-repeatable technick from being added by hand.
    schema.repeatable = new BooleanField({ required: true, initial: false });
    return schema;
  }
}
