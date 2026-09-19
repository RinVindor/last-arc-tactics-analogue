import LastArcEquipmentBaseData from "./item-equipment-base.mjs";

const { StringField, BooleanField } = foundry.data.fields;

export default class LastArcProstheticData extends LastArcEquipmentBaseData {

  static defineSchema() {
    const schema = super.defineSchema();

    schema.limbType = new StringField({
      required: true,
      initial: "arm",
      choices: ["arm", "hand", "leg", "foot", "other"]
    });

    schema.equipped = new BooleanField({ required: true, initial: false });

    return schema;
  }
}
