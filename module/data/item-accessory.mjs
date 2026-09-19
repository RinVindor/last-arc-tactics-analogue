import LastArcEquipmentBaseData from "./item-equipment-base.mjs";

const { StringField, BooleanField } = foundry.data.fields;

export default class LastArcAccessoryData extends LastArcEquipmentBaseData {

  static defineSchema() {
    const schema = super.defineSchema();

    schema.category = new StringField({
      required: true,
      initial: "ring",
      choices: ["ring", "amulet", "belt", "cloak", "boots", "gloves", "headwear", "other"]
    });

    schema.equipped = new BooleanField({ required: true, initial: false });

    return schema;
  }
}
