import {
  rollWeaponAttack,
  rollWeaponDamage,
  rollSpellCast,
  rollTechnickUse,
  useCombatAction
} from "../dice.mjs";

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

  /**
   * Use this combat action: spends the appropriate slot from the
   * actor's turn (Primary/Secondary/Minor/All-Out, with downgrade
   * rules — see LastArcActor#spendAction), or, for a Reaction, spends
   * nothing. Posts a reference card to chat either way; warns instead
   * if no matching action was available this turn.
   */
  async useAction() {
    if (this.type !== "action") return;
    if (!this.actor) return;
    return useCombatAction(this);
  }
}
