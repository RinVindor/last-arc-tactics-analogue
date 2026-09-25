import { LAST_ARC } from "../helpers/config.mjs";

const { HTMLField, StringField, NumberField, SchemaField } = foundry.data.fields;

/**
 * A "race" item represents one of Chapter 2's playable races (or a GM's
 * own homebrew one for an NPC) — attribute adjustments and hard caps,
 * carried on the item itself rather than looked up from a fixed
 * dropdown. Drag one onto a character or NPC sheet to apply it (see
 * LastArcCharacterSheet#_onDropItem — a Race item is a singleton: the
 * drop replaces whichever Race item was there before, it never stacks).
 *
 * LastArcActor#_prepareCharacterData reads the single embedded "race"
 * item (if any) each time it recalculates attribute modifiers: each
 * attribute's `.value` field stays the player-entered BASE score, and
 * this item's `adjustments` (plus `freeAdjustment`, added to whichever
 * attribute `freeAdjustmentAttribute` names, for races like Human/
 * Half-Elf that grant "+2 to any one attribute" rather than a fixed
 * set) are added on top to produce `.total`, clamped to `caps` when a
 * cap is set. Every modifier used elsewhere (Defences, skills, HP/MP,
 * Bulk capacity) is computed from that adjusted `.total`, not the raw
 * base `.value` — see that method for the exact order of operations.
 *
 * config.mjs's own LAST_ARC.races table (Chapter 2's 15 races) is no
 * longer read at runtime anywhere; it now exists purely as seed data for
 * a "create the standard races" macro, the same way LAST_ARC still holds
 * seed tables for Technicks/Actions. A cap left at its default (null)
 * means "no cap" — most races only cap the handful of attributes their
 * own adjustments touch, per the book's own tables.
 */
export default class LastArcRaceData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    const attributeKeys = Object.keys(LAST_ARC.attributes);

    return {
      description: new HTMLField({ required: false, initial: "" }),

      adjustments: new SchemaField(
        attributeKeys.reduce((obj, key) => {
          obj[key] = new NumberField({ required: true, integer: true, initial: 0 });
          return obj;
        }, {})
      ),

      // A race like Human or Half-Elf grants "+2 to any one attribute,
      // player's choice" rather than a fixed set of adjustments —
      // freeAdjustmentAttribute names which attribute that choice landed
      // on for THIS character (blank = not applicable/not yet chosen),
      // and freeAdjustment is how much (per the book, always 2, but left
      // editable rather than hard-coded).
      freeAdjustment: new NumberField({ required: true, integer: true, initial: 0 }),
      freeAdjustmentAttribute: new StringField({ required: false, blank: true, initial: "", choices: ["", ...attributeKeys] }),

      // Hard caps on the FINAL (base + racial) score, per Chapter 2's
      // race tables. Left at null (the default) for any attribute this
      // race doesn't cap at all.
      caps: new SchemaField(
        attributeKeys.reduce((obj, key) => {
          obj[key] = new NumberField({ required: false, integer: true, nullable: true, initial: null });
          return obj;
        }, {})
      )
    };
  }
}
