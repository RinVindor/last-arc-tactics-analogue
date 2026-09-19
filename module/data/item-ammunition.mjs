import LastArcEquipmentBaseData from "./item-equipment-base.mjs";
import { LAST_ARC } from "../helpers/config.mjs";

const { NumberField, StringField } = foundry.data.fields;

export default class LastArcAmmunitionData extends LastArcEquipmentBaseData {

  static defineSchema() {
    const schema = super.defineSchema();

    schema.category = new StringField({
      required: true,
      initial: "arrow",
      choices: ["arrow", "bolt", "bullet", "shot", "other"]
    });

    // Optional flat damage bonus, and/or an override damage type, applied
    // by this ammunition when fired (e.g. a fire-tipped arrow).
    schema.damageBonus = new NumberField({ required: true, integer: true, initial: 0 });
    schema.damageType = new StringField({
      required: false,
      initial: "",
      blank: true,
      choices: ["", ...Object.keys(LAST_ARC.damageTypes)]
    });

    return schema;
  }
}
