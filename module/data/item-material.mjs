import LastArcItemBaseData from "./item-base.mjs";
import { craftingSchema } from "./shared-fields.mjs";

const { NumberField, StringField } = foundry.data.fields;

/**
 * A Material — dragged onto the item sheet of a weapon, armour/shield,
 * instrument, accessory, prosthetic, or piece of ammunition to modify
 * its stats (e.g. Mythril making a sword lighter and sharper). Every
 * bonus field defaults to 0/blank; a GM fills in only what's relevant
 * to a given material, leaving the rest at their no-op defaults.
 *
 * The book doesn't define universal material bonuses (Mythril, Fae
 * Wood, etc. there are crafting-recipe ingredients consumed to produce
 * a separately, fully-statted named item, like "Mythril Dagger" — not
 * a modifier you socket into any base item). This is an original,
 * from-scratch system for this Foundry build.
 */
export default class LastArcMaterialData extends LastArcItemBaseData {

  static defineSchema() {
    const schema = super.defineSchema();

    // The DC to find/harvest this Resource Item out in the world
    // (Chapter 7's Resources table "Gather" column) — null/blank for a
    // material that's never gathered this way (only ever bought,
    // looted, or itself crafted from other materials via `crafting`
    // below).
    schema.gatherDC = new NumberField({ required: false, integer: true, nullable: true, initial: null, min: 0 });

    // Some higher-tier Resources are themselves synthesized from other
    // Resources (Chapter 7's Resources table "Craft" column, e.g.
    // Adamantite from Mythril + Orichalcum) — same recipe shape as
    // item-equipment-base.mjs's own `crafting` (shared-fields.mjs).
    // Blank/no skill set for a material with no such recipe.
    schema.crafting = craftingSchema();

    // ----- General object properties (Chapter 10 Object Statistics) -----
    schema.durabilityBonus = new NumberField({ required: true, integer: true, initial: 0 });
    schema.breakDCBonus = new NumberField({ required: true, integer: true, initial: 0 });
    schema.objectRefDefenceBonus = new NumberField({ required: true, integer: true, initial: 0 });
    schema.bulkChange = new NumberField({ required: true, initial: 0 });
    schema.costBonus = new NumberField({ required: true, integer: true, initial: 0 });

    // ----- Weapon-specific -----
    schema.atkBonus = new NumberField({ required: true, integer: true, initial: 0 });
    schema.damageBonus = new NumberField({ required: true, integer: true, initial: 0 });
    // Extra dice appended to the weapon's damage formula, e.g. "+1d6".
    schema.damageDiceBonus = new StringField({ required: false, initial: "" });
    schema.capacityBonus = new NumberField({ required: true, integer: true, initial: 0 });

    // ----- Armour / Shield-specific -----
    schema.armorRefBonus = new NumberField({ required: true, integer: true, initial: 0 });
    schema.drBonus = new NumberField({ required: true, integer: true, initial: 0 });
    schema.maxAgiBonusChange = new NumberField({ required: true, integer: true, initial: 0 });

    // Free-form rules text for anything that doesn't fit a numeric field
    // above (e.g. "this weapon's damage becomes holy instead of slashing").
    schema.special = new StringField({ required: false, initial: "" });

    return schema;
  }
}
