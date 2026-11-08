/**
 * Turn order (Chapter 10, p.166-167): "the character or creature with
 * the lowest initiative goes first, followed by the second lowest...
 * If two characters or creatures have the same initiative result, the
 * one with the higher Agi score will act first. If there is still a
 * tie, flip a coin." Foundry's own order is highest first, so the sort
 * is flipped here. Combatants with no initiative yet go last; a tie that
 * survives the Agi check falls back to name, then id, so every client
 * shows the same order (the coin flip is left to the GM, who can drag
 * the tracker).
 */
export default class LastArcCombat extends Combat {

  /** @override */
  _sortCombatants(a, b) {
    const ia = Number.isFinite(a.initiative) ? a.initiative : Infinity;
    const ib = Number.isFinite(b.initiative) ? b.initiative : Infinity;
    if (ia !== ib) return ia - ib;
    const agi = (c) => Number(c.actor?.system?.attributes?.agi?.value) || 0;
    return (agi(b) - agi(a))
      || (a.name ?? "").localeCompare(b.name ?? "")
      || a.id.localeCompare(b.id);
  }

  /** The same order, for Foundry versions that call the sort statically. */
  static _sortCombatants(a, b) {
    return LastArcCombat.prototype._sortCombatants(a, b);
  }
}
