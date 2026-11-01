import LastArcEquipmentBaseData from "./item-equipment-base.mjs";
import { LAST_ARC } from "../helpers/config.mjs";

const { SchemaField, NumberField, StringField, BooleanField } = foundry.data.fields;

export default class LastArcArmorData extends LastArcEquipmentBaseData {

  static defineSchema() {
    const schema = super.defineSchema();

    schema.category = new StringField({
      required: true,
      initial: "light",
      choices: ["light", "heavy", "mystic", "shield"]
    });

    // Only meaningful on a "shield" — which Weapon Skill resolves its
    // Block roll (Chapter 7's Shield Sizes: Light Shield = 1-handed or
    // light skill, Standard = 1-handed, Heavy = 2-handed unless the
    // wielder has 15 Str). Set from the shield's own printed size the
    // same way item-weapon.mjs's own `skill` is; the Str-15 Heavy Shield
    // override is applied dynamically at roll time in actor.mjs instead
    // of baked in here, since it depends on the WEARER, not the item.
    // Left "" (blank) on light/heavy/mystic body armour, which this
    // field doesn't apply to.
    schema.skill = new StringField({ required: false, initial: "", blank: true, choices: ["", ...Object.keys(LAST_ARC.weaponSkills)] });

    // Only meaningful on a "shield": the shield table's own bonus column
    // (Chapter 7), added to Block rolls made with it — see dice.mjs's
    // "block" rollType.
    schema.blockBonus = new NumberField({ required: true, integer: true, initial: 0 });

    // Flat bonus this piece of armour grants to Reflex/Fortitude Defence.
    schema.defenceBonus = new SchemaField({
      reflex: new NumberField({ required: true, integer: true, initial: 0 }),
      fortitude: new NumberField({ required: true, integer: true, initial: 0 })
    });

    // All armour provides Damage Reduction (Chapter 10).
    schema.damageReduction = new NumberField({ required: true, integer: true, initial: 0, min: 0 });

    // Max Agility Bonus (Chapter 10): a hard cap on how much of the
    // wearer's Agi modifier applies to their Ref Defence while wearing
    // this armour. Leave blank for no cap (most light/mystic armour).
    schema.maxAgiBonus = new NumberField({ required: false, integer: true, nullable: true, initial: null });

    schema.equipped = new BooleanField({ required: true, initial: false });

    return schema;
  }
}
