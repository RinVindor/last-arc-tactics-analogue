import { rollWeaponAttack, rollWeaponDamage, rollSpellCast, rollTechnickUse } from "../dice.mjs";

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

  /**
   * Cast this spell: spends its Mana Point cost, rolls a Spellcraft
   * check, and rolls damage if the spell has a damage formula set.
   */
  async rollCast() {
    if (this.type !== "spell") return;
    if (!this.actor) return;
    return rollSpellCast(this);
  }

  /**
   * Use this technick: spends its Mana Point cost (if any) and posts
   * its description to chat. Mechanical resolution is left to the
   * table, since technick effects vary too widely to auto-resolve.
   */
  async rollUse() {
    if (this.type !== "technick") return;
    if (!this.actor) return;
    return rollTechnickUse(this);
  }
}
