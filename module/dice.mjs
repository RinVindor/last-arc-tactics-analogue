/**
 * Dice and roll code, split by topic into module/dice/. This file
 * re-exports everything so existing imports from "./dice.mjs" keep
 * working.
 */

export {
  playItemAnimation, hasMisfortune, rollD20Contested, postD20Roll, rollLastArcCheck, coverNoteHtml, incomingAttackData, recordIncomingDamage, undoIncomingDamage
} from "./dice/core.mjs";
export { rollExplodingDamage, rollWeaponDamage } from "./dice/damage.mjs";
export { rollNaturalAttack, rollArtilleryAttack, rollWeaponAttack } from "./dice/attacks.mjs";
export { rollParry, onSuccessfulDefence, rollShieldBash, blockRefusedReason, rollBlock } from "./dice/defence.mjs";
export { rollPoisonEffect, applyPoisonToTarget, rollAppliedPoisonAttack, triggerRecurringEffect, tryRemoveRecurringEffect } from "./dice/poison.mjs";
export { higherLevelSpellBonus, spellDefenceOf, rollSpellCast } from "./dice/spells.mjs";
export { rollPerformanceUse, rollTechnickUse } from "./dice/abilities.mjs";
export { useCombatAction } from "./dice/actions.mjs";
