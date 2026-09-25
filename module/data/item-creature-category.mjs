import { LAST_ARC } from "../helpers/config.mjs";

const { HTMLField, StringField } = foundry.data.fields;

/**
 * A "creatureCategory" item represents which of Chapter 16's ten
 * Bestiary groupings (Beasts, Beastkin, Celestials, Constructs, Dragons,
 * Elementals, Fae, Giants, Infernals, Undead) a Beast belongs to. A
 * singleton slot, like Race/Size/Ethos/Temperament/Natural Armour (see
 * LastArcCharacterSheet#dropSingletonItem) — dropping one replaces
 * whichever category item was already on the actor. Its chip is shown
 * in the Beast sheet's header, next to Size/HP/MP, and its `category`
 * value feeds helpers/creature-category.mjs's isLivingCreature() for
 * the Lifesense Additional Trait's "Living creatures only" filter.
 */
export default class LastArcCreatureCategoryData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),
      category: new StringField({ required: true, initial: "beast", choices: Object.keys(LAST_ARC.creatureCategories) })
    };
  }
}
