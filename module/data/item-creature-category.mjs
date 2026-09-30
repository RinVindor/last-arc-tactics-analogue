import { LAST_ARC } from "../helpers/config.mjs";

const { HTMLField, StringField, SchemaField, NumberField } = foundry.data.fields;

/**
 * A "creatureCategory" item represents which of Chapter 16's ten
 * Bestiary groupings (Beasts, Beastkin, Celestials, Constructs, Dragons,
 * Elementals, Fae, Giants, Infernals, Undead) a Beast belongs to. A
 * singleton slot, like Race/Size/Ethos/Temperament/Natural Armour (see
 * LastArcCharacterSheet#dropSingletonItem) — dropping one replaces
 * whichever category item was already on the actor. Its chip is shown
 * in the Beast sheet's header, next to Size/HP/MP, and its `category`
 * value feeds helpers/creature-category.mjs's isLivingCreature() for
 * the Lifesense Additional Trait's "Living creatures only" filter, and
 * getCreatureCategoryBenefits() for whichever of Chapter 16's per-
 * category mechanical rules apply (LAST_ARC.creatureCategoryBenefits).
 *
 * attributePointAllocations only matters for a category with
 * attributePointsAmount > 0 (Dragon, currently) — it's this system's
 * only "spend earned points" input anywhere (there's no other attribute-
 * point-buy mechanic to reuse), so the GM types how many of the
 * category's earned points (LastArcActor#_prepareCharacterData works
 * out how many are available, from the actor's level) went to each
 * attribute directly on this item; each value then feeds that
 * attribute's total/mod exactly like a racial adjustment. Left at 0 and
 * hidden on the item sheet for every other category.
 */
export default class LastArcCreatureCategoryData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),
      category: new StringField({ required: true, initial: "beast", choices: Object.keys(LAST_ARC.creatureCategories) }),
      attributePointAllocations: new SchemaField(
        Object.fromEntries(Object.keys(LAST_ARC.attributes).map(key => [
          key, new NumberField({ required: true, integer: true, initial: 0, min: 0 })
        ]))
      )
    };
  }
}
