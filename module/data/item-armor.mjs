import LastArcItemBaseData from "./item-base.mjs";

const { SchemaField, NumberField, StringField, BooleanField } = foundry.data.fields;

export default class LastArcArmorData extends LastArcItemBaseData {

  static defineSchema() {
    const schema = super.defineSchema();

    schema.category = new StringField({
      required: true,
      initial: "light",
      choices: ["light", "heavy", "mystic", "shield"]
    });

    // Flat bonus this piece of armour grants to Reflex/Fortitude Defence.
    schema.defenceBonus = new SchemaField({
      reflex: new NumberField({ required: true, integer: true, initial: 0 }),
      fortitude: new NumberField({ required: true, integer: true, initial: 0 })
    });

    // All armour provides Damage Reduction (Chapter 10).
    schema.damageReduction = new NumberField({ required: true, integer: true, initial: 0, min: 0 });

    schema.equipped = new BooleanField({ required: true, initial: false });

    return schema;
  }
}
