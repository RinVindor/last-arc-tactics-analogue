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
/** Whether this combatant joined the encounter during the current round. */
function joinedThisRound(combatant) {
  const combat = combatant?.parent ?? combatant?.combat;
  const joined = combatant?.getFlag?.(game.system.id, "joinedRound");
  return Number.isFinite(joined) && joined === combat?.round;
}

export default class LastArcCombat extends Combat {

  /** @override */
  _sortCombatants(a, b) {
    // Joining Combat (p.167): a newcomer acts "on their initiative result
    // after the combatant with the highest initiative result has ended
    // their turn". In the round it joined it sorts after everyone already
    // fighting, and its turn there is skipped (helpers/joining-combat.mjs);
    // from the next round it takes its place by its initiative.
    const ja = joinedThisRound(a);
    const jb = joinedThisRound(b);
    if (ja !== jb) return ja ? 1 : -1;
    const ia = Number.isFinite(a.initiative) ? a.initiative : Infinity;
    const ib = Number.isFinite(b.initiative) ? b.initiative : Infinity;
    if (ia !== ib) return ia - ib;
    const agi = (c) => Number(c.actor?.system?.attributes?.agi?.total ?? c.actor?.system?.attributes?.agi?.value) || 0;
    return (agi(b) - agi(a))
      || (a.name ?? "").localeCompare(b.name ?? "")
      || a.id.localeCompare(b.id);
  }

  /** The same order, for Foundry versions that call the sort statically. */
  static _sortCombatants(a, b) {
    return LastArcCombat.prototype._sortCombatants(a, b);
  }
}
