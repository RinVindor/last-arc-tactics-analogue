import LastArcEquipmentBaseData from "./item-equipment-base.mjs";

const { NumberField, StringField, BooleanField } = foundry.data.fields;

export default class LastArcInstrumentData extends LastArcEquipmentBaseData {

  static defineSchema() {
    const schema = super.defineSchema();

    schema.category = new StringField({
      required: true,
      initial: "string",
      choices: ["string", "wind", "percussion", "voice", "other"]
    });

    // Flat bonus to Perform checks made while using this instrument.
    schema.performBonus = new NumberField({ required: true, integer: true, initial: 0 });

    schema.equipped = new BooleanField({ required: true, initial: false });

    return schema;
  }
}
