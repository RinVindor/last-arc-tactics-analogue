const { SchemaField, NumberField, StringField, HTMLField } = foundry.data.fields;

/**
 * Fields shared by every Item sub-type (equipment, techniques, spells).
 */
export default class LastArcItemBaseData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),
      quantity: new NumberField({ required: true, integer: true, initial: 1, min: 0 }),
      weight: new NumberField({ required: true, initial: 0, min: 0 }),
      price: new StringField({ required: false, initial: "" })
    };
  }
}
