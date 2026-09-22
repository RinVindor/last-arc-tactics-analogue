const { SchemaField, NumberField, StringField, HTMLField } = foundry.data.fields;

/**
 * Fields shared by every Item sub-type (equipment, techniques, spells).
 */
export default class LastArcItemBaseData extends foundry.abstract.TypeDataModel {

  /**
   * One-time compatibility conversion for items created before `price`
   * became a NumberField: pulls the leading number back out of whatever
   * text was typed in there (e.g. "50 gp", "50", "~50gp") and drops
   * anything that isn't a plain price (e.g. "priceless", "", "N/A") to 0
   * rather than throwing, since this runs on every existing item the
   * first time its data is loaded under the new schema.
   * @override
   */
  static migrateData(source) {
    if (typeof source.price === "string") {
      const match = source.price.match(/[\d.]+/);
      source.price = match ? Math.round(Number(match[0])) : 0;
    }
    return super.migrateData(source);
  }

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),
      quantity: new NumberField({ required: true, integer: true, initial: 1, min: 0 }),
      // Bulk (Chapter 10): "an item's overall cumbersome nature, not just
      // simple weight" — per-unit; a stack's total contribution is this
      // times quantity. Feeds LastArcActor's carried-Bulk/Encumbrance
      // total (see LastArcActor#_prepareCharacterData) unless this item
      // is stored inside a Bag (system.containerId set), in which case
      // it doesn't count against its carrier at all — see item-bag.mjs.
      bulk: new NumberField({ required: true, initial: 0, min: 0 }),
      // In gold pieces (gp) — the rulebook's own currency (see e.g. "A
      // 1st level bard begins play with 750 gold pieces."). Was a free
      // text field; converted to a real number both so this system can
      // eventually do its own buy/sell math and so an external module
      // like Item Piles has a plain numeric price to point its
      // ITEM_PRICE_ATTRIBUTE-style config at. See migrateData below for
      // the one-time conversion of anything already typed in as text.
      price: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      // ID of a "bag" Item on the same actor this item is stored inside,
      // or "" if it's carried loose. Only meaningful for physical items
      // (weapons, armour, gear, materials, etc.) — harmless left blank
      // on spells/technicks/actions.
      containerId: new StringField({ required: false, initial: "" }),
      // Which Divider (a named storage location on the actor — see
      // actor-character.mjs's system.dividers) this item is filed under.
      // "" is the fixed, always-present "Personal" divider (on your
      // person — counts toward carried Bulk); anything else is the id of
      // a player-created divider ("Off Person" and beyond — doesn't
      // count toward Bulk). While this item is stored inside a Bag
      // (containerId set), its own dividerId is ignored in favour of
      // that Bag's — see LastArcActor#_prepareCharacterData.
      dividerId: new StringField({ required: false, initial: "" })
    };
  }
}
