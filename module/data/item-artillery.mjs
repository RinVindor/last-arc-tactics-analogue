import { LAST_ARC } from "../helpers/config.mjs";
import { animationSchema } from "./shared-fields.mjs";

const { HTMLField, StringField, NumberField, BooleanField } = foundry.data.fields;

/**
 * An "artillery" item represents one of Chapter 11's mounted ship
 * weapons (a Bombard/Carronade/Culverin/Gatling Gun/Swivel Gun, or a
 * homebrew "custom" piece) — dropped onto a "vehicle" actor, any number
 * at once, one per facing/gun-deck combination the book's own printed
 * statblocks use (e.g. Dreadnought's "Gun Deck 1 (port) 10 Swivel
 * Guns*"). Not a physical/tradeable item like Weapon/Armor (it's a
 * permanent ship fixture, not something carried in a Bag or priced —
 * see item-sheet.mjs's CONCEPTUAL_TYPES), and not a singleton — a
 * vehicle normally carries several.
 *
 * `count` is how many identical copies of this piece are mounted at
 * this facing/deck (the printed "10" in "10 Swivel Guns"); rolled via
 * LastArcVehicle#rollArtilleryAttack (dice.mjs), which fires ONE
 * instance of the piece by default, or all `count` of them at once
 * (summing damage) when the roll dialog's Broadside option is checked
 * — see that function's own header comment for how it maps to the
 * book's Attack vs. Broadside actions.
 *
 * `range` is reference only (LAST_ARC.artilleryTypes' own naval-scale
 * range-increment text) — this system has no grid/range engine
 * anywhere else either, so it's shown on the item sheet purely for the
 * GM to eyeball, same as a Weapon's range fields.
 */
export default class LastArcArtilleryData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),

      // Which of the book's 5 named pieces this is, purely to prefill
      // reference range text on the item sheet — "custom" for anything
      // homebrewed and leaves the fields below to be entered by hand.
      artilleryType: new StringField({ required: true, initial: "custom", choices: Object.keys(LAST_ARC.artilleryTypes) }),

      facing: new StringField({ required: true, initial: "forward", choices: Object.keys(LAST_ARC.artilleryFacing) }),
      // Which gun deck this piece is mounted on (Dreadnought has 3) —
      // purely organizational/display; irrelevant (left at 1) for a
      // Forward Guns piece, which has no deck of its own.
      gunDeck: new NumberField({ required: true, integer: true, initial: 1, min: 1 }),
      count: new NumberField({ required: true, integer: true, initial: 1, min: 1 }),

      damage: new StringField({ required: true, initial: "1d6" }),
      damageType: new StringField({ required: true, initial: "bludgeoning", choices: Object.keys(LAST_ARC.damageTypes) }),

      // "All artillery pieces have a capacity of 1... unless otherwise
      // stated" (e.g. the Gatling Gun's 10) — reference only, this
      // system has no ammo-tracking engine for artillery (same as it
      // has none for a Weapon's own ammunition beyond the separate
      // "ammunition" Item type's manual quantity).
      capacity: new NumberField({ required: true, integer: true, initial: 1, min: 0 }),

      // A Bombard's "targets all creatures in a 2x2 square... an area
      // attack" — reference only (this system's area-effect templates
      // are placed manually, same as a Spell's own itemPlaceTemplate).
      isAreaAttack: new BooleanField({ required: true, initial: false }),

      // A Swivel Gun's "treats cumulative size penalties as -2 rather
      // than -5" — read by rollArtilleryAttack's target-size-difference
      // penalty (see LAST_ARC.vesselSizes' own comment).
      reducedSizePenalty: new BooleanField({ required: true, initial: false }),

      attackMisc: new NumberField({ required: true, integer: true, initial: 0 }),
      damageMisc: new NumberField({ required: true, integer: true, initial: 0 }),

      // JB2A animation (see shared-fields.mjs) — plays automatically
      // when this piece fires (dice.mjs#rollArtilleryAttack).
      animation: animationSchema()
    };
  }
}
