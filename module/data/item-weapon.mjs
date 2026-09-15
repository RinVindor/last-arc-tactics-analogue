import LastArcItemBaseData from "./item-base.mjs";
import { LAST_ARC } from "../helpers/config.mjs";

const { SchemaField, NumberField, StringField, BooleanField } = foundry.data.fields;

export default class LastArcWeaponData extends LastArcItemBaseData {

  static defineSchema() {
    const schema = super.defineSchema();

    schema.category = new StringField({ required: true, initial: "swords" });
    schema.skill = new StringField({ required: true, initial: "athletics" });
    schema.attackAttribute = new StringField({ required: true, initial: "str", choices: Object.keys(LAST_ARC.attributes) });

    // Melee weapons add the attack attribute's modifier to damage (doubled
    // if two-handed); ranged weapons do not (Chapter 10: Combat Statistics).
    schema.ranged = new BooleanField({ required: true, initial: false });
    schema.handedness = new StringField({
      required: true,
      initial: "one",
      choices: ["one", "two", "light"]
    });

    schema.damage = new SchemaField({
      formula: new StringField({ required: true, initial: "1d8" }),
      type: new StringField({ required: true, initial: "slashing", choices: Object.keys(LAST_ARC.damageTypes) })
    });

    schema.range = new SchemaField({
      value: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      units: new StringField({ required: false, initial: "ft" })
    });

    schema.properties = new StringField({ required: false, initial: "" });
    schema.equipped = new BooleanField({ required: true, initial: false });

    return schema;
  }
}
