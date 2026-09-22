import LastArcEquipmentBaseData from "./item-equipment-base.mjs";

const { BooleanField, NumberField } = foundry.data.fields;

/**
 * A Bag — a container Item (backpack, magic pouch, etc.) that other
 * physical items can be stored inside of, up to its own Bulk capacity
 * (Chapter 10). The book's own magic bags/pouches (Magick Bag, Magick
 * Pouch) are written as a flat +10/+5 bonus to the wearer's max carried
 * Bulk; this build reinterprets that as "a real container whose
 * contents don't weigh you down at all while stored" — simpler to
 * reason about at the table and what actually enables "pull an item out
 * of your bag" play. See LastArcItem#prepareDerivedData for how a bag's
 * `contents`/`usedCapacity` are computed from sibling items on the same
 * actor whose `system.containerId` points at this bag, and
 * LastArcItem#setContainer for the capacity check itself.
 *
 * Extends the shared equipment base so a bag still has Object
 * Statistics (Chapter 10 — it can be Broken/Attacked as an object like
 * any other piece of gear) and can have a Material socketed into it.
 *
 * `ignoresContentsBulk` is a per-bag GM toggle: on (the default, matching
 * how this build's container system originally worked) its contents
 * don't count toward the carrier's own Bulk total at all — the "magic
 * bag/pouch" behaviour. Off, this is just an ordinary sack: it still has
 * its own Bulk capacity for what physically fits inside, but whatever's
 * stored keeps counting against the carrier's total normally. See
 * LastArcActor#_prepareCharacterData for where this flag is read.
 */
export default class LastArcBagData extends LastArcEquipmentBaseData {

  static defineSchema() {
    const schema = super.defineSchema();

    // This bag's own Bulk capacity — how much total Bulk (summed across
    // its contents' own Bulk × quantity) it can hold before it's full.
    schema.capacity = new NumberField({ required: true, initial: 5, min: 0 });

    schema.equipped = new BooleanField({ required: true, initial: false });

    schema.ignoresContentsBulk = new BooleanField({ required: true, initial: true });

    return schema;
  }
}
