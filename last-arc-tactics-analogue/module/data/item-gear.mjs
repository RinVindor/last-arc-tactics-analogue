import LastArcItemBaseData from "./item-base.mjs";

const { StringField } = foundry.data.fields;

export default class LastArcGearData extends LastArcItemBaseData {

  static defineSchema() {
    const schema = super.defineSchema();
    schema.category = new StringField({ required: false, initial: "general" });
    return schema;
  }
}
