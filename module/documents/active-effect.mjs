/**
 * Active Effects for Last Arc: Tactics Analogue.
 *
 * An effect on a piece of gear that can be equipped (weapon, armour,
 * accessory, instrument, prosthetic) only applies while that gear is
 * equipped: a Blessed Ankh in a bag doesn't raise max HP. Effects on
 * every other item type (race, affliction, class feature...) are
 * unaffected.
 */
export default class LastArcActiveEffect extends ActiveEffect {

  /** @override */
  get isSuppressed() {
    if (super.isSuppressed) return true;
    const item = this.parent;
    if (item instanceof Item && item.system && "equipped" in item.system) return !item.system.equipped;
    return false;
  }
}
