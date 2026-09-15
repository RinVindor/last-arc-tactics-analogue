import { rollWeaponAttack, rollWeaponDamage } from "../dice.mjs";

export default class LastArcItem extends Item {

  /**
   * Resolve an attack with this weapon: roll 1d20 + weapon skill against
   * the targeted token's Reflex Defence, then automatically roll damage
   * on a hit (see module/dice.mjs for the full resolution logic).
   */
  async rollAttack() {
    if (this.type !== "weapon") return;
    if (!this.actor) return;
    return rollWeaponAttack(this);
  }

  /**
   * Roll this weapon's damage directly, without an attack roll.
   */
  async rollDamage() {
    if (this.type !== "weapon") return;
    return rollWeaponDamage(this);
  }
}
