/**
 * Shared roll helpers: d20 checks and their chat cards, the attack roll
 * against a defence, extra targets, incoming-attack data for blocks and
 * parries, damage records (and undo), item animations, and turn-long
 * Ref Defence effects.
 */

import { sacredShieldBonus, huntersMarkBonus } from "../helpers/class-features.mjs";
import { lastHitRecord } from "../helpers/combined-hits.mjs";
import { assistModifiers, isHelpless, highGroundBonus } from "../helpers/combat-assist.mjs";
import { getActorToken } from "../helpers/threat.mjs";
import { hasAdditionalTrait } from "../helpers/additional-traits.mjs";
import { zodiacRollMode, singleTarget } from "../helpers/zodiac.mjs";
import { markFightDefensivelyBenefit } from "../helpers/fight-defensively.mjs";
import { guardianForceBonus } from "../helpers/summoning.mjs";
import { resolveItemAnimation } from "../helpers/spell-animations.mjs";
import { aeonDefenceBonus } from "../helpers/aeons.mjs";
import { coverBonus } from "../helpers/cover-range.mjs";
import { provokePenalty, onAttackHit } from "../helpers/talent-marks.mjs";
import { confusionShakenOff } from "../helpers/status-checks.mjs";
import { guardianBeast } from "../helpers/pets.mjs";
import { offerMountedCombat } from "../helpers/riding.mjs";
import { afterIncomingAttack, afterMeleeDamage } from "../helpers/guard-talents.mjs";
import { feintDefenceShift, afterAttackFeint } from "../helpers/skill-actions.mjs";
import { lightConcealment } from "../helpers/light.mjs";
import { hiddenAttackShift } from "../helpers/stealth.mjs";

/**
 * Play a JB2A (Jules & Ben's Animated Assets) animation for an item that
 * has one configured (system.animation.path — see shared-fields.mjs's
 * animationSchema), via the Sequencer module's API. Entirely optional
 * and best-effort: this system has no hard dependency on either module,
 * so a blank path, an inactive/missing Sequencer, no controlled token
 * for the caster, or Sequencer itself throwing all just skip quietly
 * (a console warning only, never a blocking error or chat message) —
 * called right alongside (not gating) each item's own attack roll, from
 * rollWeaponAttack/rollSpellCast/rollTechnickUse/rollArtilleryAttack.
 *
 * @param {Item} item                 The Weapon/Spell/Technick/Artillery being used.
 * @param {Token|TokenDocument|null} [target]  The user's current target, if any — from the same `target`/`resolvedTarget` each caller already resolved via game.user.targets, so this never re-queries it independently.
 * @returns {Promise<void>}
 */
export async function playItemAnimation(item, target = null) {
  if (!game.modules.get("sequencer")?.active || typeof Sequence === "undefined") return;

  // The item's own path, or (spells) a built-in default — see
  // helpers/spell-animations.mjs.
  const anim = resolveItemAnimation(item);
  if (!anim) return;
  const path = anim.file;

  const actor = item.actor;
  const casterToken = canvas.tokens?.controlled?.find(t => t.actor?.id === actor?.id)
    ?? actor?.getActiveTokens(true, false)?.[0]
    ?? null;
  if (!casterToken) return;

  if (Sequencer.Database?.entryExists && !Sequencer.Database.entryExists(path)) {
    console.warn(`Last Arc | JB2A animation path not found in Sequencer's database: "${path}" (set on ${item.name}) — is the matching JB2A pack installed and active?`);
    return;
  }

  try {
    const sequence = new Sequence();
    const effect = sequence.effect().file(path);
    if (anim.size) effect.size(anim.size, { gridUnits: true });
    else effect.scale(anim.scale || 1);

    if (anim.type === "ranged" && target) {
      effect.atLocation(casterToken).stretchTo(target);
      // A second file on landing (e.g. Fireball's explosion), started a
      // beat before the projectile finishes so the two overlap.
      if (anim.impact && (!Sequencer.Database?.entryExists || Sequencer.Database.entryExists(anim.impact))) {
        effect.waitUntilFinished(-400);
        sequence.effect().file(anim.impact).atLocation(target);
      }
    } else if (anim.type === "melee") {
      effect.atLocation(casterToken);
      if (target) effect.rotateTowards(target);
    } else if (anim.type === "target") {
      effect.atLocation(target ?? casterToken);
    } else {
      effect.atLocation(casterToken);
    }

    await sequence.play();
  } catch (err) {
    console.warn(`Last Arc | Sequencer failed to play animation "${path}" for ${item.name}:`, err);
  }
}

/**
 * Roll a d20-based formula once, or — if the rolling actor is cursed with
 * Misfortune (Chapter 13, Curse: Misfortune: "A target cursed with
 * misfortune must reroll all attack rolls and skill checks, keeping the
 * lower result. Additionally, the cursed creature cannot reroll d20
 * results.") — twice, automatically keeping whichever total is lower.
 * `actor` is optional and ignored (rolls once) when the caller's roll
 * type is outside Misfortune's "attack rolls and skill checks" scope
 * (see rollLastArcCheck's misfortuneApplies flag, and resolveAttackRoll,
 * which always applies it since every one of its callers is an attack).
 * @param {string} formula
 * @param {object} [data]
 * @param {Actor|null} [actor]
 * @param {object} [options]
 * @param {boolean} [options.zodiac]  Apply the Zodiac System's roll-twice rule
 *   against the user's single target (helpers/zodiac.mjs) — set by the
 *   attack, spell and performance rolls.
 * @returns {Promise<Roll>} The kept roll (whichever of the one or two
 *   evaluated rolls applies).
 */
/** Whether this actor is cursed with Misfortune ("cannot reroll d20 results"). */
export function hasMisfortune(actor) {
  return !!actor?.statuses?.has("cursedMisfortune");
}

export async function rollD20Contested(formula, data = {}, actor = null, { zodiac = false } = {}) {
  const first = await new Roll(formula, data).evaluate();
  const misfortune = hasMisfortune(actor);
  const zodiacMode = zodiac ? (zodiacRollMode(actor, singleTarget())?.mode ?? null) : null;
  if (!misfortune && !zodiacMode) return first;

  const second = await new Roll(formula, data).evaluate();
  // Misfortune's "cannot reroll d20 results" outranks a Zodiac keep-higher.
  if (!misfortune && zodiacMode === "higher") return second.total >= first.total ? second : first;
  return second.total <= first.total ? second : first;
}

/**
 * Post an already-evaluated d20-based Roll to chat, attaching a
 * `rerollable` flag (the roll's own already-resolved `formula` string —
 * see Roll#formula, no separate data object needed to redo it) so the
 * generic manual "Reroll" chat-card button (the renderChatMessageHTML
 * hook in last-arc-tactics-analogue.mjs) can offer a keep-the-higher-
 * result reroll. This is the single generic stand-in for the book's
 * whole "Rerolling Skills" framework (Chapter 5) plus every specific
 * named source of a manual reroll (Hero Points, the Torban of Truth,
 * dozens of racial traits/talents/cursed items) — rather than hardcoding
 * each one, the button just lets the player decide to use whichever
 * ability applies, in the moment, the same way the book itself does.
 * The hook itself refuses to offer the button to an actor currently
 * cursed with Misfortune ("cannot reroll d20 results").
 * @param {Roll} roll
 * @param {object} [options]
 * @param {Actor} [options.actor]
 * @param {string} [options.flavor]
 * @returns {Promise<ChatMessage>}
 */
export async function postD20Roll(roll, { actor, flavor = "" } = {}) {
  return roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor,
    flags: {
      [game.system.id]: {
        rerollable: { formula: roll.formula, actorUuid: actor?.uuid ?? null }
      }
    }
  });
}

/**
 * Roll the Last Arc: Tactics Analogue core mechanic: 1d20 + modifiers,
 * compared against a GM-set target number.
 *
 * @param {object} options
 * @param {Actor} options.actor        The rolling actor (for chat speaker).
 * @param {string[]} options.parts     Additional formula parts, e.g. ["@mod"].
 * @param {object} options.data        Roll data referenced by `parts`.
 * @param {string} options.flavor      Chat flavour text.
 * @param {boolean} [options.misfortuneApplies]  Whether Curse: Misfortune's
 *   automatic reroll-keep-lower should apply to this specific check (true
 *   only for real named Skill checks — see rollSkill; left false for
 *   attribute/weapon-skill/defence checks, which the book doesn't call
 *   out as "attack rolls and skill checks").
 * @returns {Promise<Roll>}
 */
export async function rollLastArcCheck({ actor, parts = [], data = {}, flavor = "", misfortuneApplies = false } = {}) {
  const formula = ["1d20", ...parts].join(" + ");
  const roll = await rollD20Contested(formula, data, misfortuneApplies ? actor : null);
  await postD20Roll(roll, { actor, flavor });
  return roll;
}

/**
 * Shared attack-roll resolution: 1d20 + skillTotal + modifier, compared
 * against either a fixed target number, the targeted token's real Ref
 * Defence (plus an optional bonus), or left unresolved if nothing is
 * targeted. Does NOT post to chat — callers build their own flavor text
 * around the result so weapon attacks and action-item checks can each
 * have their own messaging.
 *
 * If there's a target, this also remembers the roll as that target's
 * "most recent incoming attack" (an actor flag), so they can react with
 * a Block action afterward — see the "block" rollType in rollActionCheck.
 *
 * @param {object} options
 * @param {Actor|null} [options.actor]     The rolling actor — used only to check for
 *   Curse: Misfortune (every attack roll is in-scope for its automatic
 *   reroll-keep-lower; see rollD20Contested).
 * @param {number} [options.skillTotal]    The rolling skill's total modifier.
 * @param {number} [options.modifier]      An extra flat modifier on the roll itself (e.g. Grab's -5).
 * @param {number|null} [options.fixedDefence]  Overrides the target's real Ref Defence entirely.
 * @param {number} [options.defenceBonus]  Added to the target's real Ref Defence (ignored if fixedDefence is set).
 * @param {string} [options.attackerName]  Name to remember alongside the target's incoming-attack flag.
 * @param {boolean} [options.isRanged]     Whether this is a ranged attack — affects the Prone bonus/penalty below.
 * @returns {Promise<{roll: Roll, natural: number|null, outcome: string, targetDefence: number|null, target: Token|null}>}
 */
export async function resolveAttackRoll({ actor = null, skillTotal = 0, modifier = 0, fixedDefence = null, defenceBonus = 0, attackerName = "", isRanged = false, critThreshold = 20, blockPenalty = 0, rerollOnes = false, weaponUuid = null, damageType = null, targetToken = null, isArea = false, ignoreConcealment = false, noTarget = false, aiming = false } = {}) {
  // A Block or Parry rolls against a fixed number: it has no target, so it
  // mustn't overwrite whatever creature happens to be targeted.
  const target = noTarget ? null : (targetToken ?? Array.from(game.user.targets)[0]);
  const targetActor = target?.actor;

  // Concealment (Chapter 12): "-2 penalty to your attack roll" for
  // concealment, "-5 penalty" for total concealment — and "multiple
  // sources of concealment do not stack," so only the stronger of the
  // two ever applies. Blind (Chapter 13): "All targets have total
  // concealment from the blinded creature" — the attacker's own
  // blindness always wins out over whatever the target's real
  // concealment status is.
  let concealmentPenalty = 0;
  if (actor?.statuses?.has("blinded") || targetActor?.statuses?.has("totalConcealment")) {
    concealmentPenalty = -5;
  } else if (targetActor?.statuses?.has("concealed")) {
    concealmentPenalty = -2;
  }
  // Lighting (helpers/light.mjs): a target in dim light or darkness has
  // concealment or total concealment from an attacker whose senses don't
  // see through it. The stronger source counts; they don't stack.
  const lightNotes = [];
  if (target && !isArea && (fixedDefence === null || fixedDefence === undefined)) {
    const lit = lightConcealment(actor, target);
    if (lit.penalty < concealmentPenalty) concealmentPenalty = lit.penalty;
    if (lit.note) lightNotes.push(lit.note);
  }
  // Hiding (helpers/stealth.mjs): a target hidden from the attacker has
  // total concealment; an attacker hidden from its target makes it
  // flat-footed against this attack.
  const unseen = (target && !noTarget) ? hiddenAttackShift(actor, target) : { defence: 0, concealment: 0, notes: [] };
  if (!isArea && unseen.concealment < concealmentPenalty) concealmentPenalty = unseen.concealment;
  lightNotes.push(...unseen.notes);

  // Additional Traits (Chapter 16): Blindsense ("suffers no penalties to
  // attack rolls or skill checks against targets with total
  // concealment") wipes out the -5 penalty entirely, whatever its
  // source (the attacker's own Blind, or the target's real total-
  // concealment status). Lifesense is the same trait restricted to
  // living targets by the book's text — this system has no creature-
  // type field to check that distinction against, so it's treated the
  // same as Blindsense here and left to the GM to disregard against an
  // undead/construct/elemental target if that matters at the table.
  // Scent and Tremorsense instead just cap the penalty at -2 ("reduces
  // the penalties from Concealment and Total Concealment to -2").
  if (hasAdditionalTrait(actor, "blindsense") || hasAdditionalTrait(actor, "lifesense")) {
    concealmentPenalty = 0;
  } else if (hasAdditionalTrait(actor, "scent") || hasAdditionalTrait(actor, "tremorsense")) {
    concealmentPenalty = Math.max(concealmentPenalty, -2);
  }
  // Expert Shot (Hunter): "Your ranged attacks now ignore concealment,
  // except for total concealment."
  if (ignoreConcealment && concealmentPenalty === -2) concealmentPenalty = 0;
  // "Area effects ignore concealment" (p.169).
  if (isArea) concealmentPenalty = 0;

  // Provoke / Vendetta: a provoked attacker takes -5 (-2) against the provoker's allies.
  const provoked = provokePenalty(actor, targetActor);
  modifier += provoked.value;
  // Hunter's Mark (Shikari): the bonus against the marked creature, both ways.
  const fixed = fixedDefence !== null && fixedDefence !== undefined;
  const huntersMark = {
    attack: fixed ? 0 : huntersMarkBonus(actor, targetActor),
    defence: fixed ? 0 : huntersMarkBonus(targetActor, actor)
  };
  modifier += huntersMark.attack;
  // Aiding an Attack Roll (+2 from an ally's aid against this target) and
  // Suppressing an Enemy's Attack (-2 on the suppressed attacker's next attack).
  const assist = noTarget ? { value: 0, notes: [] } : await assistModifiers(actor, targetActor, { aidable: !fixed });
  modifier += assist.value;
  // High ground (p.163): +2 to ranged attacks from 2 or more squares above the target.
  const highGround = isRanged && !fixed && target ? highGroundBonus(getActorToken(actor), target) : 0;
  modifier += highGround;
  if (highGround) assist.notes.push(game.i18n.format("LASTARC.AtkNoteHighGround", { bonus: highGround }));

  let roll = await rollD20Contested("1d20 + @total + @modifier", { total: skillTotal, modifier: modifier + concealmentPenalty }, actor, { zodiac: true });
  // Gear that rerolls natural 1s "until a natural 2 or higher is
  // achieved" (Failnaught, Ogre Shield) — not while cursed with
  // Misfortune, which forbids rerolling d20s.
  let rerolledOnes = 0;
  if (rerollOnes && !hasMisfortune(actor)) {
    while (roll.dice[0]?.total === 1 && rerolledOnes < 20) {
      roll = await rollD20Contested("1d20 + @total + @modifier", { total: skillTotal, modifier: modifier + concealmentPenalty }, actor, { zodiac: true });
      rerolledOnes++;
    }
  }
  const natural = roll.dice[0]?.total ?? null;

  const realDefence = targetActor?.system?.defences?.reflex?.total ?? null;

  // Prone Targets (Chapter 10): melee attacks against a prone target get
  // +5 (easier to hit — lower effective Defence); ranged attacks suffer
  // -5 (harder to hit). Only applies when comparing against the target's
  // real Defence, not a fixed target number (e.g. Suppress, Block).
  let proneAdjustment = 0;
  if (targetActor?.statuses?.has("prone")) proneAdjustment = isRanged ? 5 : -5;
  // Helpless (p.163): "+5 bonus (this does not stack with prone)".
  const helpless = !fixed && isHelpless(targetActor);
  if (helpless) proneAdjustment = -5;

  // Guardian Force (Conjurer): +2 Ref near the target's own elemental.
  // Earth Shield (Rasalas): +5 Ref against ranged attacks.
  const aeonBonus = aeonDefenceBonus(targetActor, { defence: "reflex", ranged: isRanged }).value;
  // Cover (p.168-169): +5 Ref, +10 behind improved cover; aiming ignores it.
  const cover = fixed ? { value: 0, status: null } : coverBonus(targetActor, { aiming });
  // Sacred Shield (Paladin): +half class level Ref next to an allied paladin.
  const sacredShield = fixed ? 0 : sacredShieldBonus(targetActor).value;
  // Feint: flat-footed against the feinter's next attack; Ruse: +5 Ref
  // against the creature it was used on (helpers/skill-actions.mjs).
  const feintShift = fixed ? { value: 0, notes: [] } : feintDefenceShift(actor, targetActor);
  const targetDefence = fixed
    ? fixedDefence
    : (realDefence !== null ? realDefence + defenceBonus + proneAdjustment + guardianForceBonus(targetActor) + aeonBonus + cover.value + sacredShield + huntersMark.defence + feintShift.value + unseen.defence : null);

  let outcome = "unknown";
  // Gear can widen the critical/combo range (e.g. 19-20) — see
  // helpers/gear-rules.mjs#critThreshold.
  if (natural !== null && natural >= critThreshold) outcome = "critical";
  else if (natural === 1) outcome = "fumble";
  else if (targetDefence !== null) outcome = roll.total >= targetDefence ? "hit" : "miss";

  if (targetActor) {
    await targetActor.setFlag(game.system.id, "incomingAttack", incomingAttackData(roll.total, { actor, attackerName, blockPenalty, weaponUuid, isRanged, damageType, isArea }));
    await markFightDefensivelyBenefit(targetActor);
    if (fixedDefence === null && ["hit", "critical"].includes(outcome)) await onAttackHit(actor, targetActor);
    // Confusion: an ally's roll beating both Ref and Will snaps it out of it.
    if (fixedDefence === null && targetDefence !== null) await confusionShakenOff(actor, targetActor, roll.total, targetDefence);
    // Guardian Beast: attacking the owner from within the pet's reach provokes it.
    if (fixedDefence === null) await guardianBeast(actor, targetActor);
    // Mounted Combat: the rider (or a Wyrmtamer's owner) may avoid a hit on the mount (helpers/riding.mjs).
    if (fixedDefence === null) await offerMountedCombat(actor, targetActor, outcome);
    // Opportunist and Shield Ally (helpers/guard-talents.mjs).
    if (fixedDefence === null) await afterIncomingAttack(actor, targetActor, outcome, { isArea });
    // The feint is used up; rolling against the Ruse target ends Ruse.
    if (fixedDefence === null) await afterAttackFeint(actor, targetActor);
  }

  return { roll, natural, outcome, targetDefence, target, concealmentPenalty, rerolledOnes, provoked, cover, huntersMark, assistNotes: [...assist.notes, ...feintShift.notes, ...lightNotes], helpless };
}

/** Chat note for a target's cover, or "". */
export function coverNoteHtml(cover, name) {
  if (!cover?.value) return "";
  return `<div class="attack-note">${game.i18n.format(cover.status === "improvedCover" ? "LASTARC.CoverImprovedApplied" : "LASTARC.CoverApplied", { name, bonus: cover.value })}</div>`;
}

/**
 * The incoming-attack record a Block or Parry reacts to: the attack's
 * total, who made it and with what, and (once damage is rolled) the
 * damage it dealt, so a successful Block or Parry can undo it. `damage`
 * is reset to null explicitly because setFlag merges into the old record.
 */
export function incomingAttackData(total, { actor = null, attackerName = "", blockPenalty = 0, weaponUuid = null, isRanged = false, damageType = null, isArea = false, spell = null } = {}) {
  const combat = game.combat;
  return {
    total, attackerName, attackerUuid: actor?.uuid ?? null, blockPenalty, weaponUuid, ranged: isRanged, damageType, area: isArea, damage: null,
    // A spell aimed at this creature (a Ref spell can be blocked; Spelleater negates any): {name, defence, mpCost}.
    spell, statuses: null, turnKey: combat?.started ? `${combat.id}.${combat.round}.${combat.turn}` : null
  };
}

/**
 * Note the damage an attack just dealt on the target's incoming-attack
 * record, if that record is this attacker's (see incomingAttackData).
 */
export async function recordIncomingDamage(attacker, targetActor, result, extraSteps = 0) {
  const incoming = targetActor?.getFlag(game.system.id, "incomingAttack");
  if (!incoming || incoming.damage || !attacker || incoming.attackerUuid !== attacker.uuid || result.immune) return;
  await targetActor.setFlag(game.system.id, "incomingAttack", {
    damage: {
      dealt: result.damageDealt,
      hp: result.hpBefore - result.hpAfter,
      temp: (result.tempBefore ?? 0) - (result.tempAfter ?? 0),
      steps: (result.gaugeShifted ? 1 : 0) + extraSteps,
      // The damage before the target's own resistances and DR, so Shield
      // Ally can hand the hit to the guard instead.
      raw: result.rawAmount ?? 0
    }
  });
  // Blade Flurry and Collaborator combine a later hit with this one (helpers/combined-hits.mjs).
  await targetActor.setFlag(game.system.id, "lastHit", lastHitRecord(incoming, result));
  // Counterstrike: damaged by a melee attack (helpers/guard-talents.mjs).
  if (result.damageDealt > 0 && !incoming.ranged && !incoming.spell) await afterMeleeDamage(attacker, targetActor);
}

/**
 * A successful Block or Parry "is treated as if it did not beat your Ref
 * Defence": give back the HP, temporary HP and Break Gauge steps the
 * blocked attack's damage took (rolled automatically when it hit).
 * @returns {Promise<number|null>} The damage it had dealt, or null if none was recorded.
 */
export async function undoIncomingDamage(actor, incoming) {
  const d = incoming?.damage;
  if (!d) return null;
  const hp = actor.system.resources.hp;
  await actor.update({
    "system.resources.hp.value": Math.min(hp.max, hp.value + (d.hp ?? 0)),
    "system.resources.hp.temp": (hp.temp ?? 0) + (d.temp ?? 0),
    "system.breakGauge.value": Math.max(0, (actor.system.breakGauge.value ?? 0) - (d.steps ?? 0)),
    [`flags.${game.system.id}.lastDamage.reduced`]: true
  });
  await actor.setFlag(game.system.id, "incomingAttack", { damage: { ...d, undone: true, hp: 0, temp: 0, steps: 0 } });
  return d.dealt ?? 0;
}

/**
 * The Ref Defence an attack roll is compared against for one more
 * target of the same roll (Cleave, Volley, a Bombard): its real Ref Defence with
 * the Prone adjustment, the same as resolveAttackRoll's first target.
 * Also records the roll as that target's incoming attack, so it can
 * Block or Parry it.
 */
export async function resolveExtraTarget(target, roll, { actor = null, isRanged = false, critThreshold = 20, attackerName = "", blockPenalty = 0, weaponUuid = null, damageType = null, isArea = false, aiming = false } = {}) {
  const targetActor = target?.actor;
  const realDefence = targetActor?.system?.defences?.reflex?.total ?? null;
  // Helpless (p.163): +5 to hit, not stacking with prone.
  const prone = isHelpless(targetActor) ? -5 : targetActor?.statuses?.has("prone") ? (isRanged ? 5 : -5) : 0;
  const cover = coverBonus(targetActor, { aiming });
  // Hunter's Mark: a marked attacker's roll was already made, so only the target's own mark counts here.
  const targetDefence = realDefence !== null ? realDefence + prone + guardianForceBonus(targetActor) + cover.value + huntersMarkBonus(targetActor, actor) : null;
  const natural = roll.dice[0]?.total ?? null;
  let outcome = "unknown";
  if (natural !== null && natural >= critThreshold) outcome = "critical";
  else if (natural === 1) outcome = "fumble";
  else if (targetDefence !== null) outcome = roll.total >= targetDefence ? "hit" : "miss";
  if (targetActor) {
    await targetActor.setFlag(game.system.id, "incomingAttack", incomingAttackData(roll.total, { actor, attackerName, blockPenalty, weaponUuid, isRanged, damageType, isArea }));
    await markFightDefensivelyBenefit(targetActor);
    if (["hit", "critical"].includes(outcome)) await onAttackHit(actor, targetActor);
    if (targetDefence !== null) await confusionShakenOff(actor, targetActor, roll.total, targetDefence);
    await afterIncomingAttack(actor, targetActor, outcome, { isArea, extraTarget: true });
  }
  return { target, targetDefence, outcome, cover };
}

/**
 * A Ref Defence change that lasts until the start of the actor's next
 * turn (charging's -2, fighting defensively's +2/+5), as an Active
 * Effect that LastArcActor#resetActions removes. Replaces an earlier one
 * of the same kind rather than stacking.
 */
export async function applyTurnEffect(actor, key, name, refValue) {
  const flag = game.system.id;
  const existing = actor.effects.filter(e => e.getFlag(flag, "turnEffect") === key).map(e => e.id);
  if (existing.length) await actor.deleteEmbeddedDocuments("ActiveEffect", existing);
  await actor.createEmbeddedDocuments("ActiveEffect", [{
    name,
    img: key === "charging" ? "icons/svg/wingfoot.svg" : "icons/svg/shield.svg",
    changes: [{ key: "system.defences.reflex.misc", mode: 2, value: String(refValue) }],
    flags: { [flag]: { turnEffect: key } }
  }]);
  if (key === "charging") await actor.setFlag(flag, "charging", true);
}
