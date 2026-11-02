import LastArcItemBaseData from "./item-base.mjs";
import { LAST_ARC } from "../helpers/config.mjs";
import { craftingSchema } from "./shared-fields.mjs";

const { SchemaField, NumberField, StringField } = foundry.data.fields;

/**
 * Fields shared by every piece of PHYSICAL EQUIPMENT — weapons, armour/
 * shields, instruments, accessories, prosthetics, and ammunition — but
 * not spells or technicks, which aren't objects that can be attacked or
 * broken. Chapter 10's Object Statistics (a size-based Reflex Modifier,
 * Durability Score, and Break DC — see LAST_ARC.objectSizes) apply to
 * every piece of equipment here.
 *
 * Also provides the Material socket: a live UUID reference to a
 * "material" Item (drag one onto this item's own sheet to set it). The
 * book doesn't define universal material bonuses of its own — Mythril,
 * etc. are crafting-recipe ingredients that produce separately-statted
 * named items, not a modifier you apply to any base item — so this is
 * an original system for this build, giving GMs a reusable way to
 * represent "what a material does" without hand-authoring a new item
 * for every material+base-item combination. See LastArcItem#prepareDerivedData
 * for how a socketed Material's bonuses get folded into this item's
 * effective stats.
 */
export default class LastArcEquipmentBaseData extends LastArcItemBaseData {

  static defineSchema() {
    const schema = super.defineSchema();

    schema.size = new StringField({
      required: true,
      initial: "medium",
      choices: Object.keys(LAST_ARC.sizes)
    });

    // This item's own position on ITS OWN Break Gauge (separate from any
    // actor's) — 0 = pristine, 5 = disabled/destroyed (Chapter 10).
    schema.breakGauge = new SchemaField({
      value: new NumberField({ required: true, integer: true, initial: 0, min: 0, max: 5 })
    });

    // Misc adjustments layered on top of the size-based baseline (from
    // LAST_ARC.objectSizes), before any socketed Material's bonus.
    schema.durabilityMisc = new NumberField({ required: true, integer: true, initial: 0 });
    schema.breakDCMisc = new NumberField({ required: true, integer: true, initial: 0 });
    schema.objectRefDefenceMisc = new NumberField({ required: true, integer: true, initial: 0 });

    // UUID of a socketed "material" Item, or "" for none. A live
    // reference, not a copy — editing the Material updates every item
    // it's socketed into.
    schema.materialUuid = new StringField({ required: false, initial: "" });

    // How abundant/hard-to-find this item is in shops (Chapter 7's
    // Availability ratings — Common/Uncommon/Rare/Exotic/Epic/
    // Legendary/Mythic), also gating which items a new character can
    // access at creation (see LAST_ARC.availability's own comment).
    schema.availability = new StringField({
      required: true,
      initial: "common",
      choices: Object.keys(LAST_ARC.availability)
    });

    // Crafting recipe (Chapter 7's own "Smithing: DC ##(materials)" /
    // "Alchemy: DC ##(materials)" lines) — see shared-fields.mjs.
    schema.crafting = craftingSchema();

    // Aetheryte Shard infusions (Chapter 17, p.362-363): how many
    // shards of each kind have been infused into this item. Stellar and
    // Solar are the item's skill/attack and damage bonus (+1 to +5; "does
    // not stack with existing +1 bonuses", so the higher of this and a
    // Material's bonus applies). Lunar counts +2 DR steps, capped at the
    // armour category's maximum DR. Applied in LastArcItem#
    // prepareDerivedData only while the optional rule is on.
    // Conditional bonuses printed on the item (Chapter 7) that an Active
    // Effect can't express — see helpers/gear-rules.mjs for the kinds and
    // where each one is applied.
    schema.gearRules = new foundry.data.fields.ArrayField(new foundry.data.fields.ObjectField(), { required: true, initial: [] });

    schema.infusion = new SchemaField({
      stellar: new NumberField({ required: true, integer: true, initial: 0, min: 0, max: 5 }),
      solar: new NumberField({ required: true, integer: true, initial: 0, min: 0, max: 5 }),
      lunar: new NumberField({ required: true, integer: true, initial: 0, min: 0, max: 5 })
    });

    return schema;
  }
}
