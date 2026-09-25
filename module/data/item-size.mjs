import { LAST_ARC } from "../helpers/config.mjs";

const { HTMLField, StringField, NumberField, SchemaField } = foundry.data.fields;

/**
 * A "size" item represents one of Chapter 10's nine creature sizes
 * (Fine through Colossal). Drag one onto a character, NPC, or Beast to
 * set it — a singleton slot, like Race/Ethos (see LastArcCharacterSheet#
 * _onDropItem). `sizeKey` still names which of the nine sizes this is
 * (read directly by dice.mjs's Natural Attack damage-by-size lookup, and
 * for display), but every actual bonus/penalty a size carries — the
 * Chapter 10 opposed-grapple modifier and Break Threshold bonus
 * (universal, every actor type), plus the Chapter 16 Beast-only
 * attribute/Reflex Defence/Stealth adjustments — now lives directly on
 * THIS item as its own editable fields, the same way Race carries its
 * own attribute adjustments/caps rather than a fixed dropdown.
 *
 * Following that same migration, config.mjs's LAST_ARC.grappleSizeModifier/
 * breakThresholdSizeBonus/beastSizeModifiers tables are no longer read at
 * runtime anywhere; they now exist purely as seed data for the "create
 * the standard sizes" macro (macros/create-size-items.js), same as
 * LAST_ARC.races already was for the Race item. Dropping this item onto
 * an actor writes `sizeKey` into system.details.size (still used by a
 * couple of size-KEYED, not size-adjustment, lookups — Natural Attack's
 * damage-by-size table, and Item#'s own objectSizes reference table),
 * while LastArcActor#_prepareCharacterData reads every adjustment field
 * below directly off this embedded item.
 *
 * `bulkMultiplier` is reference only — this system's Bulk math has no
 * per-size scaling hook yet, same as it always was as a config table.
 */
export default class LastArcSizeData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    const attributeKeys = Object.keys(LAST_ARC.attributes);

    return {
      description: new HTMLField({ required: false, initial: "" }),
      sizeKey: new StringField({ required: true, initial: "medium", choices: Object.keys(LAST_ARC.sizes) }),

      // Chapter 10, universal — every actor type applies these.
      grappleModifier: new NumberField({ required: true, integer: true, initial: 0 }),
      breakThresholdBonus: new NumberField({ required: true, integer: true, initial: 0 }),

      // Chapter 16 ("A beast's size affects its Str, Vit, and Agi
      // scores... All beasts apply a size modifier to their Ref Defence
      // and Stealth checks") — LastArcActor only ever applies these
      // three fields when this.type === "beast", same as the old
      // beastSizeModifiers table was gated. Left on this shared item
      // type (rather than a Beast-only one) so a single dropped Size
      // item works the same way Race/Ethos already do across all three
      // sheets — they simply have no effect when the item sits on a
      // Character or NPC.
      attributeAdjustments: new SchemaField(
        attributeKeys.reduce((obj, key) => {
          obj[key] = new NumberField({ required: true, integer: true, initial: 0 });
          return obj;
        }, {})
      ),
      reflexDefenceModifier: new NumberField({ required: true, integer: true, initial: 0 }),
      stealthModifier: new NumberField({ required: true, integer: true, initial: 0 }),
      bulkMultiplier: new NumberField({ required: true, initial: 1, min: 0 })
    };
  }
}
