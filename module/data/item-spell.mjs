import LastArcItemBaseData from "./item-base.mjs";

const { SchemaField, NumberField, StringField } = foundry.data.fields;

export default class LastArcSpellData extends LastArcItemBaseData {

  static defineSchema() {
    const schema = super.defineSchema();

    schema.school = new StringField({
      required: true,
      initial: "black",
      choices: ["black", "blue", "green", "red", "white", "highArcana"]
    });
    schema.manaCost = new NumberField({ required: true, integer: true, initial: 1, min: 0 });
    schema.damage = new SchemaField({
      formula: new StringField({ required: false, initial: "" }),
      type: new StringField({ required: false, initial: "" })
    });
    schema.range = new StringField({ required: false, initial: "" });
    schema.target = new StringField({ required: false, initial: "" });

    return schema;
  }
}
