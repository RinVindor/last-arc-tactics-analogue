import { animationSchema } from "./shared-fields.mjs";

const { HTMLField, NumberField } = foundry.data.fields;

/**
 * A "naturalArmor" item is a manual override for Chapter 16's Natural
 * Armour DR-by-level table ("Beasts gain DR 5 at 4th level... 10 at
 * 8th... 15 at 12th"). A singleton slot, like Race/Size/Ethos (see
 * LastArcCharacterSheet#dropSingletonItem) — dropping one lets a GM
 * give a specific Beast a hide tougher (or weaker) than the standard
 * progression without hand-editing config.mjs. When absent,
 * LastArcActor#_prepareCharacterData falls back to the level table (see
 * LAST_ARC.beastNaturalArmorByLevel) exactly as before. Either way it
 * still follows the book's "does not stack with DR granted by armour"
 * rule — the higher of the two applies, never both summed.
 */
export default class LastArcNaturalArmorData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),
      dr: new NumberField({ required: true, integer: true, initial: 5, min: 0 }),

      // JB2A animation (see shared-fields.mjs) — Natural Armour has no
      // roll or Use of its own to fire this from automatically (it's a
      // passive DR override, read directly off the embedded item — see
      // this file's own header comment), so this is Play-tested from
      // the item sheet only, e.g. for a GM who wants a hand-triggered
      // "scales harden" cue via a macro/other module rather than an
      // automatic one.
      animation: animationSchema()
    };
  }
}
