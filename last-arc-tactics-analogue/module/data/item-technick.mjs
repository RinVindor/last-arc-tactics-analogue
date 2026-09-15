import LastArcItemBaseData from "./item-base.mjs";

const { NumberField, StringField } = foundry.data.fields;

export default class LastArcTechnickData extends LastArcItemBaseData {

  static defineSchema() {
    const schema = super.defineSchema();
    schema.prerequisite = new StringField({ required: false, initial: "" });
    schema.manaCost = new NumberField({ required: true, integer: true, initial: 0, min: 0 });
    schema.actionType = new StringField({
      required: true,
      initial: "primary",
      choices: ["primary", "secondary", "reaction", "passive"]
    });
    return schema;
  }
}
