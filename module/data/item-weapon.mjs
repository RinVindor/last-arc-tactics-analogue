import LastArcEquipmentBaseData from "./item-equipment-base.mjs";
import { LAST_ARC } from "../helpers/config.mjs";

const { SchemaField, NumberField, StringField, BooleanField } = foundry.data.fields;

export default class LastArcWeaponData extends LastArcEquipmentBaseData {

  static defineSchema() {
    const schema = super.defineSchema();

    schema.category = new StringField({ required: true, initial: "swords" });
    // Which of the 5 Weapon Skills (Chapter 5) resolves this weapon's
    // attack rolls — not one of the general Skills list. No `choices`
    // restriction here so existing items with an old value don't fail
    // validation on load; the dropdown only offers valid weapon skills.
    schema.skill = new StringField({ required: true, initial: "oneHanded" });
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
