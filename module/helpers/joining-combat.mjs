/**
 * Joining Combat (Chapter 10, p.167): "When a character or creature
 * enters an ongoing encounter, they will roll their initiative die and
 * act on their initiative result after the combatant with the highest
 * initiative result has ended their turn. Joining combat with a 1/
 * encounter ability active will treat the ability as used for that
 * encounter."
 *
 * Turns go from the lowest initiative to the highest, so the combatant
 * with the highest result ends the round. A combatant added once the
 * combat has started is stamped with the round it joined: LastArcCombat
 * sorts it after everyone else for that round, and when the tracker
 * reaches it the round simply ends, so it first acts next round, on its
 * own initiative result. Any once-per-encounter talent it already has
 * running (Rage) counts as used.
 */

import { USABLE_TALENTS, hasTalent, talentState, talentUsesSpent, spendTalentUse } from "./talents.mjs";

const JOINED_FLAG = "joinedRound";

/**
 * The tracker reached a combatant that joined this round (GM side): it
 * doesn't act yet, so the round ends and the next one starts. Every
 * combatant after it joined this round too, since newcomers sort last.
 * @returns {Promise<boolean>} whether the turn was skipped
 */
export async function skipNewcomerTurn(combat) {
  const current = combat?.combatant;
  const joined = current?.getFlag(game.system.id, JOINED_FLAG);
  if (!Number.isFinite(joined) || joined !== combat.round) return false;
  // lastArcHold: no one's turn ended here, so no end-of-turn checks run.
  await combat.update({ round: combat.round + 1, turn: 0 }, { lastArcHold: true, direction: 1 });
  return true;
}

export function registerJoiningCombatHooks() {
  Hooks.on("preCreateCombatant", (combatant) => {
    const combat = combatant.parent;
    if (!combat?.started) return;
    combatant.updateSource({ [`flags.${game.system.id}.${JOINED_FLAG}`]: combat.round });
  });

  Hooks.on("createCombatant", async (combatant) => {
    if (!game.user.isActiveGM) return;
    const actor = combatant.actor;
    if (!actor || !Number.isFinite(combatant.getFlag(game.system.id, JOINED_FLAG))) return;
    const used = [];
    for (const [name, info] of Object.entries(USABLE_TALENTS)) {
      if (info.per !== "encounter" || !hasTalent(actor, name)) continue;
      if (!talentState(actor, info.key)) continue;
      if (talentUsesSpent(actor, info.key, "encounter") > 0) continue;
      await spendTalentUse(actor, info.key, "encounter");
      used.push(name);
    }
    const notes = [game.i18n.format("LASTARC.JoinCombatNote", { name: combatant.name })];
    if (used.length) notes.push(game.i18n.format("LASTARC.JoinCombatUsed", { name: combatant.name, abilities: used.join(", ") }));
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id),
      content: `<div class="last-arc-attack">${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
    });
  });
}
