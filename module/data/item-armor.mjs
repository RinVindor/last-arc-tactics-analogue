import LastArcEquipmentBaseData from "./item-equipment-base.mjs";

const { SchemaField, NumberField, StringField, BooleanField } = foundry.data.fields;

export default class LastArcArmorData extends LastArcEquipmentBaseData {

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

    // Max Agility Bonus (Chapter 10): a hard cap on how much of the
    // wearer's Agi modifier applies to their Ref Defence while wearing
    // this armour. Leave blank for no cap (most light/mystic armour).
    schema.maxAgiBonus = new NumberField({ required: false, integer: true, nullable: true, initial: null });

    schema.equipped = new BooleanField({ required: true, initial: false });

    return schema;
  }
}
