import { LAST_ARC } from "../helpers/config.mjs";
import { animationSchema } from "./shared-fields.mjs";

const { HTMLField, StringField, NumberField, BooleanField } = foundry.data.fields;

/**
 * A "naturalAttack" item represents one of a Beast's Chapter 16 natural
 * weapons (bite/claw/gore/slam/sting/a custom named one) — dropped onto
 * a Beast actor same as a Weapon item, any number at once (a beast with
 * both a Bite and two Claws carries three of these). Rolled the same
 * way a weapon is (Item#rollAttack — see item.mjs/dice.mjs's
 * rollNaturalAttack), reusing resolveAttackRoll/rollExplodingDamage/
 * applyDamage exactly like a weapon attack, but with damage dice looked
 * up by type+size (LAST_ARC.naturalAttackDamage) instead of a fixed
 * weapon formula.
 *
 * Also covers Chapter 16's "Special Attacks" (breath weapons and other
 * supernatural abilities that "apply the beast's Vit, Mnd, or Chr
 * modifier to unarmed attack rolls, rather than Str or Agi") — rather
 * than a second, separate item type, a Special Attack is just a Natural
 * Attack whose damageAttribute is set to vit/mnd/chr instead of the
 * default str/agi, with `isSpecialAttack` flipped on purely so the
 * sheet can label/group it distinctly. Mechanically the two are the
 * exact same roll pipeline.
 */
export default class LastArcNaturalAttackData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),
      attackType: new StringField({ required: true, initial: "bite", choices: Object.keys(LAST_ARC.naturalAttackTypes) }),
      damageAttribute: new StringField({ required: true, initial: "str", choices: ["str", "agi", "vit", "mnd", "chr"] }),
      isSpecialAttack: new BooleanField({ required: true, initial: false }),
      count: new NumberField({ required: true, integer: true, initial: 1, min: 1 }),
      misc: new NumberField({ required: true, integer: true, initial: 0 }),

      // Optional overrides for a creature whose statblock prints its own
      // attack numbers rather than following the by-size table — e.g. the
      // Aeons (Chapter 13), whose "Attack +22, 2d12+12 (B)" don't come
      // from Unarmed + a Slam's size die. attackMisc is added to the
      // Unarmed skill on the attack roll; damageFormula (when set)
      // replaces the size-table die; damageType (when set) replaces the
      // attack type's default damage type. All default to "no change".
      attackMisc: new NumberField({ required: true, integer: true, initial: 0 }),
      damageFormula: new StringField({ required: true, blank: true, initial: "" }),
      damageType: new StringField({ required: true, blank: true, initial: "", choices: ["", ...Object.keys(LAST_ARC.damageTypes)] }),

      // JB2A animation (see shared-fields.mjs) — plays automatically
      // when this attack resolves (dice.mjs#rollNaturalAttack).
      animation: animationSchema()
    };
  }
}
