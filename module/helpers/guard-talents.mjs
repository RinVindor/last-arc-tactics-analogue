/**
 * Talent automation, batch 3b: counterattacks that talents grant, and
 * blocking for others.
 *
 * Talent counterattacks post the usual counterattack card (helpers/
 * counterattacks.mjs), offered only to the creature whose talent it is,
 * and count against its counterattacks for the turn like any other:
 *  - Riposte (Sabreur): after a successful Parry of a melee attack, with
 *    a sword or knife on the 1-handed or Light skill. Reprise: a Riposte
 *    that hits gives back a use of Trompement (Parry has no limit here).
 *  - Inquartata (Sabreur): after avoiding an attack with the Dodge
 *    technick (now rolled: Acrobatics against the attack, once per turn,
 *    in light or no armour), treating the attacker as flat-footed.
 *  - Opportunist (Sabreur): an enemy you threaten attacks someone else.
 *  - Trompement (Sabreur): a Use button, once per encounter, after a
 *    successful feint.
 *  - Strikeback (Gladiator): after blocking a melee attack.
 *  - Beat Rush (Gladiator): once per turn, after blocking a ranged
 *    attack; the move toward the attacker is made by hand first.
 *  - Counterstrike (Warrior): once per encounter, when a melee attack
 *    damages you, with a weapon you have Weapon Specialization in.
 *
 * Blocking for others (the "Block for" buttons spend no action: Block is
 * a reaction, with its cumulative penalty):
 *  - Shield Ally (Warrior): once per turn, pick an adjacent creature; you
 *    may block for it until the start of your next turn. A failed block
 *    makes you the target: its damage moves to you. You can't block for
 *    it against an attack that also targets you. Intercession: a failed
 *    block gives you resistance to physical and elemental damage.
 *    Self-Sacrifice: each attempt gives MP equal to half your Paladin
 *    level, any above your maximum as temporary MP until the end of your
 *    next turn.
 *  - Deflect (Warrior): once per turn, block an area effect for the
 *    creatures you target (the 4-square cone is picked by hand).
 *  - Negate Spell (Battlemage): a failed block against a spell (yours,
 *    or for a creature you block for) halves its damage, as Evasive.
 *  - Palisade (Paladin): once per turn, for 1/4 of your max MP, allies
 *    within 6 squares resist the physical and elemental damage they took
 *    this turn (their last hit is recalculated). Bulwark: spend a hero
 *    point instead for immunity. Rampart: the statuses that spell put on
 *    them come off.
 *
 * Damage is applied the moment an attack hits, so these work after the
 * fact: they give back what the hit took, from the incoming-attack
 * record (dice.mjs) or the last-damage record (LastArcActor#applyDamage).
 */

import { dodgeRollNote } from "./technicks.mjs";
import { hasTalent, talentUsesSpent, inLightOrNoArmour } from "./talents.mjs";
import { classLevelOf, PHYSICAL_TYPES, ELEMENTAL_TYPES } from "./gear-rules.mjs";
import { getActorToken, squaresBetween } from "./threat.mjs";
import { promptCounterattacks, promptForActor, currentTurnKey, talentCounterattack } from "./counterattacks.mjs";
import { checkActionLimit } from "./action-limits.mjs";
import { onTarget, placeMark, marksOn, clearMarks, actorsInPlay, sameSide, distance, chat, confirmPrompt, MARK_FLAG } from "./talent-marks.mjs";
import { rollBlock, blockRefusedReason, onSuccessfulDefence, rollD20Contested, postD20Roll } from "../dice.mjs";
import { grantTempHp, expireTempHp } from "./temp-hp.mjs";
import { offerPanache } from "./class-feature-actions.mjs";
import { volteAfterParry, beatRushApproach } from "./movement-talents.mjs";

const SYS = () => game.system.id;
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const GUARD_CARD_FLAG = "shieldAllyPrompt";

/* -------------------------------------------- */
/*  Changing damage already taken                */
/* -------------------------------------------- */

/** The actor's last damage record, if it's from this turn and not changed yet. */
export function recentDamage(actor) {
  const rec = actor?.getFlag(SYS(), "lastDamage");
  if (!rec || rec.reduced || !(rec.dealt > 0)) return null;
  if (game.combat?.started && rec.turnKey !== currentTurnKey()) return null;
  return rec;
}

/**
 * Recalculate the actor's last hit as if it had dealt less, and give back
 * the difference (HP, temporary HP, and the Break Gauge step if the
 * smaller hit wouldn't have beaten the Threshold).
 *  mode "resist":  resistance (half, before DR)   Palisade, Intercession
 *  mode "evasive": half, before DR                Negate Spell
 *  mode "immune":  nothing                        Bulwark
 *  mode "dealt":   `dealt` is the new damage      Mana Wall
 * @returns {Promise<{refunded: number, step: boolean}|null>}
 */
export async function reduceDamage(source, actor, mode, { dealt = null, record = null } = {}) {
  const rec = record ?? recentDamage(actor);
  if (!rec) return null;
  let newDealt;
  let thresholdDamage;
  if (mode === "immune") { newDealt = 0; thresholdDamage = 0; }
  else if (mode === "dealt") { newDealt = Math.max(0, Math.min(rec.dealt, dealt ?? rec.dealt)); thresholdDamage = newDealt; }
  else {
    const adjusted = Math.round(rec.adjusted * 0.5);
    // A hit that still deals damage deals at least 1 (Chapter 10).
    newDealt = adjusted > 0 ? Math.max(1, adjusted - (rec.dr ?? 0)) : 0;
    thresholdDamage = rec.thresholdBeforeDR ? adjusted : newDealt;
  }
  const newTemp = Math.min(rec.tempBefore ?? rec.tempLost ?? 0, newDealt);
  const newHp = Math.min(rec.hpBefore ?? Infinity, newDealt - newTemp);
  const refundHp = Math.max(0, (rec.hpLost ?? 0) - newHp);
  const refundTemp = Math.max(0, (rec.tempLost ?? 0) - newTemp);
  const step = !!rec.stepped && !(thresholdDamage > 0 && thresholdDamage >= rec.threshold);
  const hp = actor.system.resources.hp;
  const actorUpdate = {
    "system.resources.hp.value": Math.min(hp.max, hp.value + refundHp),
    "system.resources.hp.temp": (hp.temp ?? 0) + refundTemp,
    [`flags.${SYS()}.lastDamage.reduced`]: true
  };
  if (step) actorUpdate["system.breakGauge.value"] = Math.max(0, (actor.system.breakGauge?.value ?? 0) - 1);
  // Keep the incoming-attack record in step, so a later Block undoes only what's left.
  const incoming = actor.getFlag(SYS(), "incomingAttack");
  if (incoming?.damage && !incoming.damage.undone) {
    actorUpdate[`flags.${SYS()}.incomingAttack.damage`] = {
      ...incoming.damage,
      hp: Math.max(0, (incoming.damage.hp ?? 0) - refundHp),
      temp: Math.max(0, (incoming.damage.temp ?? 0) - refundTemp),
      steps: Math.max(0, (incoming.damage.steps ?? 0) - (step ? 1 : 0))
    };
  }
  await onTarget(source, actor, { actorUpdate });
  return { refunded: refundHp + refundTemp, step };
}

/** Undo all of an incoming attack's damage on someone else (a block made for them). */
export async function undoFor(source, actor, incoming) {
  const d = incoming?.damage;
  if (!d || d.undone) return null;
  const hp = actor.system.resources.hp;
  await onTarget(source, actor, { actorUpdate: {
    "system.resources.hp.value": Math.min(hp.max, hp.value + (d.hp ?? 0)),
    "system.resources.hp.temp": (hp.temp ?? 0) + (d.temp ?? 0),
    "system.breakGauge.value": Math.max(0, (actor.system.breakGauge?.value ?? 0) - (d.steps ?? 0)),
    [`flags.${SYS()}.incomingAttack.damage`]: { ...d, undone: true, hp: 0, temp: 0, steps: 0 },
    [`flags.${SYS()}.lastDamage.reduced`]: true
  } });
  return d.dealt ?? 0;
}

const isPhysOrElemental = (type) => PHYSICAL_TYPES.includes(type) || ELEMENTAL_TYPES.includes(type);

/* -------------------------------------------- */
/*  Temporary pools until the end of next turn   */
/* -------------------------------------------- */

/** Whether it's this actor's own turn in the Combat Tracker. */
function ownTurn(actor) {
  const c = game.combat?.combatant;
  return !!c && (c.actor === actor || c.actor?.id === actor.id);
}

/**
 * Temporary MP (Self-Sacrifice) or temporary HP (Spelleater) "until the
 * end of your next turn": `ownTurn` marks a grant made during the
 * actor's own turn, which lasts through one more.
 */
export async function grantUntilEndOfNextTurn(actor, kind, amount, source) {
  amount = Math.max(0, Math.floor(Number(amount) || 0));
  if (!amount) return null;
  if (kind === "mp") {
    const have = Number(actor.getFlag(SYS(), "tempMp")?.amount) || 0;
    const total = have + amount;
    await actor.setFlag(SYS(), "tempMp", { amount: total, ownTurn: ownTurn(actor), source });
    await actor.update({ "system.resources.mp.value": actor.system.resources.mp.value + amount });
    return i18n("LASTARC.GuardTempMp", { name: actor.name, amount, talent: source });
  }
  const result = await grantTempHp(actor, amount, "tempHpNextTurn", { ownTurn: ownTurn(actor), source });
  if (!result.granted) return i18n("LASTARC.TalentTempHpNone", { talent: source, name: actor.name, amount, temp: result.before });
  return i18n("LASTARC.TalentTempHp", { talent: source, name: actor.name, amount });
}

/** End of the actor's turn (GM side): temporary pools granted before this turn run out. */
export async function expireNextTurnPools(actor) {
  for (const key of ["tempMp", "tempHpNextTurn"]) {
    const grant = actor?.getFlag(SYS(), key);
    // Equivalent Exchange's temporary MP lasts until the encounter ends.
    if (!grant || grant.encounter) continue;
    if (grant.ownTurn) { await actor.setFlag(SYS(), key, { ...grant, ownTurn: false }); continue; }
    if (key === "tempMp") {
      await actor.unsetFlag(SYS(), key);
      const mp = actor.system.resources.mp;
      await actor.update({ "system.resources.mp.value": Math.min(mp.value, mp.max) });
    } else {
      await expireTempHp(actor, key);
    }
  }
}

/** The combat ended: temporary MP and hero points go (GM side). */
export async function endEncounterPools(actor) {
  if (!actor) return;
  if (actor.getFlag(SYS(), "tempHeroPoints")) await actor.unsetFlag(SYS(), "tempHeroPoints");
  if (actor.getFlag(SYS(), "tempMp")) {
    await actor.unsetFlag(SYS(), "tempMp");
    const mp = actor.system.resources.mp;
    await actor.update({ "system.resources.mp.value": Math.min(mp.value, mp.max) });
  }
}

/* -------------------------------------------- */
/*  Talent counterattacks                        */
/* -------------------------------------------- */

/** Post a counterattack card for one creature's talent. */
function offerTalentCounter(actor, attacker, talent, options = {}) {
  const token = getActorToken(actor);
  const attackerToken = getActorToken(attacker);
  if (!token || !attackerToken || actor === attacker) return null;
  return promptCounterattacks(attackerToken, {
    reason: i18n(`LASTARC.CounterReason${talent.replace(/\s+/g, "")}`, { name: actor.name, attacker: attacker.name }),
    threats: [{ token }], talent, ...options
  });
}

/** An attack roll was just made against `targetActor`: Opportunist and Shield Ally. */
export async function afterIncomingAttack(attacker, targetActor, outcome, { isArea = false, extraTarget = false } = {}) {
  if (!attacker || !targetActor || attacker === targetActor || !game.combat?.started) return;
  // Opportunist: "a counterattack against an enemy that attacks a target that is not you."
  if (!extraTarget) {
    await promptForActor(attacker, i18n("LASTARC.CounterReasonOpportunist", { attacker: attacker.name, name: targetActor.name }), {
      filter: (a) => hasTalent(a, "Opportunist") && a !== targetActor && a.uuid !== targetActor.uuid,
      talent: "Opportunist", sourceKind: "swordKnife", counterspell: false
    });
  }
  if (!["hit", "critical"].includes(outcome)) return;
  // Shield Ally: whoever is guarding this creature may block for it.
  for (const mark of marksOn(targetActor, "shieldAlly")) {
    const m = mark.getFlag(SYS(), MARK_FLAG);
    const guard = fromUuidSync(m.sourceUuid);
    if (!guard || guard === attacker) continue;
    await postGuardCard(guard, targetActor, attacker);
  }
}

/** A melee attack damaged `targetActor`: Counterstrike. */
export async function afterMeleeDamage(attacker, targetActor) {
  if (!game.combat?.started || !hasTalent(targetActor, "Counterstrike")) return;
  if (talentUsesSpent(targetActor, "counterstrike", "encounter") >= 1) return;
  await offerTalentCounter(targetActor, attacker, "Counterstrike", {
    sourceKind: "specialized", talentUse: { key: "counterstrike", per: "encounter", talent: "Counterstrike" }
  });
}

/** A successful Parry: Riposte against a melee attack. */
export async function afterParry(actor, incoming) {
  if (!hasTalent(actor, "Riposte") || incoming?.ranged) return;
  const attacker = incoming?.attackerUuid ? await fromUuid(incoming.attackerUuid) : null;
  if (attacker) await offerTalentCounter(actor, attacker, "Riposte", { sourceKind: "swordKnife" });
  // Volte: move up to 2 squares after the parry (helpers/movement-talents.mjs).
  await volteAfterParry(actor, incoming);
}

/** Reprise: a Riposte that hit gives back a use of Parry, and of Trompement. */
export async function afterRiposte(actor, roll) {
  if (!roll?.lastArcHit || !hasTalent(actor, "Reprise")) return;
  const notes = [i18n("LASTARC.TalentReprise", { name: actor.name })];
  const { refundTalentUse } = await import("./talents.mjs");
  // "Regains a use of Parry": this turn's Parry is free again.
  const uses = actor.getFlag(SYS(), "talentTurnUses");
  if (uses?.parry) {
    await actor.setFlag(SYS(), "talentTurnUses", { ...uses, parry: null });
  }
  if (hasTalent(actor, "Trompement") && await refundTalentUse(actor, "trompement", "encounter")) notes.push(i18n("LASTARC.TalentRepriseTrompement", { name: actor.name }));
  await chat(actor, "Reprise", notes);
}

/** The actor's own Block just resolved: Strikeback, Beat Rush, Negate Spell. */
export async function afterOwnBlock(actor, incoming, blocked) {
  const notes = [];
  const attacker = incoming?.attackerUuid ? await fromUuid(incoming.attackerUuid) : null;
  if (blocked && attacker && !incoming.spell) {
    if (!incoming.ranged && hasTalent(actor, "Strikeback")) await offerTalentCounter(actor, attacker, "Strikeback");
    if (incoming.ranged && hasTalent(actor, "Beat Rush")) {
      await offerTalentCounter(actor, attacker, "Beat Rush", {
        note: i18n("LASTARC.CounterNoteBeatRush", { name: actor.name, attacker: attacker.name }),
        talentUse: { key: "beatRush", per: "turn", talent: "Beat Rush" }
      });
      // "Move up to your speed towards the opponent" first (helpers/movement-talents.mjs).
      await beatRushApproach(actor, attacker);
    }
  }
  if (!blocked && incoming?.spell && hasTalent(actor, "Negate Spell")) {
    const res = await reduceDamage(actor, actor, "evasive");
    if (res) notes.push(i18n("LASTARC.TalentNegateSpellFail", { name: actor.name, hp: res.refunded }));
  }
  return notes;
}

/**
 * The Dodge technick: "Once per turn, as a reaction, while wearing light
 * armour or no armour, you may make an Acrobatics check to avoid a
 * successful attack roll made against you. Should your check beat the
 * attack roll, it is treated as if it did not beat your Ref Defence."
 * Inquartata then offers a counterattack.
 */
export async function useDodge(technick) {
  const actor = technick.actor;
  if (!checkActionLimit(actor, "reaction")) return false;
  if (!inLightOrNoArmour(actor)) { ui.notifications?.warn(i18n("LASTARC.DodgeArmour", { name: actor.name })); return false; }
  const incoming = actor.getFlag(SYS(), "incomingAttack");
  if (!incoming || incoming.spell) { ui.notifications?.warn(i18n("LASTARC.OutcomeNoIncomingAttack")); return false; }
  const key = currentTurnKey();
  if (key && actor.getFlag(SYS(), "dodgeTurn") === key) { ui.notifications?.warn(i18n("LASTARC.TalentOncePerTurn", { talent: technick.name, name: actor.name })); return false; }
  if (key) await actor.setFlag(SYS(), "dodgeTurn", key);
  const roll = await rollD20Contested("1d20 + @total", { total: actor.system.skills?.acrobatics?.total ?? 0 }, actor, { zodiac: true });
  // Panache (Sabreur): +Chr to turn a failed dodge into a success.
  const natural = roll.dice[0]?.total ?? null;
  const panache = roll.total < incoming.total ? await offerPanache(actor, { total: roll.total, needed: incoming.total, natural }) : 0;
  const success = roll.total + panache >= incoming.total;
  const notes = success ? await onSuccessfulDefence(actor, incoming) : [];
  if (panache) notes.unshift(i18n("LASTARC.FeaturePanacheNote", { bonus: panache }));
  // Dodge Roll: step into an adjacent space without provoking.
  const dodgeRoll = success ? dodgeRollNote(actor) : null;
  if (dodgeRoll) notes.push(escape(dodgeRoll));
  await postD20Roll(roll, { actor, flavor: `<div class="last-arc-attack"><strong>${escape(technick.name)}</strong> — Acrobatics<div class="attack-target">${
    i18n("LASTARC.BlockingAttackFrom", { name: incoming.attackerName ?? "?" })} (${incoming.total})</div><div class="attack-outcome outcome-${success ? "hit" : "miss"}">${
    i18n(success ? "LASTARC.DodgeSuccess" : "LASTARC.DodgeFail")}</div>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
  if (success && hasTalent(actor, "Inquartata")) {
    const attacker = incoming.attackerUuid ? await fromUuid(incoming.attackerUuid) : null;
    if (attacker) await offerTalentCounter(actor, attacker, "Inquartata", { sourceKind: "swordKnife", flatFooted: true });
  }
  return true;
}

/* -------------------------------------------- */
/*  Blocking for others                          */
/* -------------------------------------------- */

function equippedShield(actor) {
  return actor?.items?.find(i => i.type === "armor" && i.system.category === "shield" && i.system.equipped) ?? null;
}

/** Whether `guard` is itself a target of the attack `incoming` describes. */
function alsoTargeted(guard, incoming) {
  const own = guard.getFlag(SYS(), "incomingAttack");
  return !!own && own.attackerUuid === incoming.attackerUuid && own.total === incoming.total && own.turnKey === incoming.turnKey;
}

async function postGuardCard(guard, ally, attacker) {
  const token = getActorToken(guard);
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: guard, token: token?.document }),
    content: `<div class="last-arc-attack"><strong>Shield Ally</strong><div class="attack-note">${
      i18n("LASTARC.ShieldAllyCard", { guard: escape(guard.name), name: escape(ally.name), attacker: escape(attacker.name) })}</div></div>`,
    flags: { [SYS()]: { [GUARD_CARD_FLAG]: { key: currentTurnKey(), guardUuid: guard.uuid, allyUuid: ally.uuid } } }
  });
}

/** Self-Sacrifice: MP equal to half your Paladin level for each Shield Ally block. */
async function selfSacrifice(guard) {
  if (!hasTalent(guard, "Self-Sacrifice")) return null;
  const amount = Math.floor(classLevelOf(guard, "Paladin") / 2);
  if (!amount) return null;
  const mp = guard.system.resources.mp;
  const room = Math.max(0, mp.max - mp.value);
  const plain = Math.min(room, amount);
  if (plain) await guard.update({ "system.resources.mp.value": mp.value + plain });
  const extra = amount - plain;
  const tempNote = extra ? await grantUntilEndOfNextTurn(guard, "mp", extra, "Self-Sacrifice") : null;
  return i18n("LASTARC.TalentSelfSacrifice", { name: guard.name, mp: amount }) + (tempNote ? ` ${tempNote}` : "");
}

/**
 * Block for the creature you're guarding with Shield Ally. Success
 * undoes the hit on it; failure moves the hit to you.
 */
export async function shieldAllyBlock(guard, ally) {
  if (!guard || !ally || !checkActionLimit(guard, "reaction")) return null;
  const shield = equippedShield(guard);
  if (!shield) { ui.notifications?.warn(i18n("LASTARC.GuardNeedsShield", { name: guard.name })); return null; }
  const incoming = ally.getFlag(SYS(), "incomingAttack");
  if (!incoming) { ui.notifications?.warn(i18n("LASTARC.OutcomeNoIncomingAttack")); return null; }
  const refused = blockRefusedReason(guard, incoming);
  if (refused) { ui.notifications?.warn(refused); return null; }
  if (alsoTargeted(guard, incoming)) { ui.notifications?.warn(i18n("LASTARC.ShieldAllyAlsoTargeted", { name: guard.name })); return null; }

  const notes = [];
  const sacrifice = await selfSacrifice(guard);
  if (sacrifice) notes.push(sacrifice);
  const block = await rollBlock(guard, incoming, { protecting: ally });
  notes.push(...block.notes);
  if (block.blocked) {
    const dealt = await undoFor(guard, ally, incoming);
    notes.push(dealt !== null ? i18n("LASTARC.DefenceUndoneDamage", { name: ally.name, dealt }) : i18n("LASTARC.ShieldAllyBlocked", { name: ally.name }));
  } else {
    // "Failed block attempts cause you to become the new target and the
    // opposing check is treated as if it had beat your Ref Defence."
    const d = incoming.damage;
    if (d && !d.undone) {
      await undoFor(guard, ally, incoming);
      let amount = d.raw ?? d.dealt ?? 0;
      const reasons = [];
      if (hasTalent(guard, "Intercession") && isPhysOrElemental(incoming.damageType)) { amount *= 0.5; reasons.push("Intercession"); }
      if (incoming.spell && hasTalent(guard, "Negate Spell")) { amount *= 0.5; reasons.push("Negate Spell"); }
      const res = await guard.applyDamage(Math.round(amount), { damageType: incoming.damageType, ranged: incoming.ranged });
      notes.push(i18n("LASTARC.ShieldAllyTakesHit", { guard: guard.name, name: ally.name, dealt: res.damageDealt }) + (reasons.length ? ` (${reasons.join(", ")})` : ""));
    } else {
      notes.push(i18n("LASTARC.ShieldAllyTakesHitByHand", { guard: guard.name, name: ally.name }));
    }
  }
  await postD20Roll(block.result.roll, { actor: guard, flavor: `<div class="last-arc-attack"><strong>${escape(shield.name)}</strong> — Shield Ally<div class="attack-target">${
    i18n("LASTARC.ShieldAllyBlockingFor", { name: escape(ally.name), attacker: escape(incoming.attackerName ?? "?") })}</div><div class="attack-outcome outcome-${block.blocked ? "hit" : "miss"}">${
    i18n(block.blocked ? "LASTARC.BlockSuccess" : "LASTARC.BlockFail")}</div>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
  return block;
}

/** Parry (Sabreur): "once per turn". Warns and returns true when it's already been used this turn. */
export function parryUsedThisTurn(actor) {
  return refuseTwice(actor, "parry", "Parry");
}

/** Mark this turn's Parry as used. */
export async function markParryUsed(actor) {
  await markTurnUse(actor, "parry");
}

/** Once per turn: a talent's own per-turn use (Shield Ally, Deflect, Palisade, Parry). */
function usedThisTurn(actor, key) {
  const k = currentTurnKey();
  return !!k && actor.getFlag(SYS(), "talentTurnUses")?.[key] === k;
}
async function markTurnUse(actor, key) {
  const k = currentTurnKey();
  if (k) await actor.setFlag(SYS(), "talentTurnUses", { ...(actor.getFlag(SYS(), "talentTurnUses") ?? {}), [key]: k });
}
function refuseTwice(actor, key, talent) {
  if (!usedThisTurn(actor, key)) return false;
  ui.notifications?.warn(i18n("LASTARC.TalentOncePerTurn", { talent, name: actor.name }));
  return true;
}

/** Shield Ally's Use button: guard the targeted adjacent creature until the start of your next turn. */
async function useShieldAlly(item) {
  const actor = item.actor;
  if (!checkActionLimit(actor, "reaction") || refuseTwice(actor, "shieldAlly", item.name)) return null;
  if (!equippedShield(actor)) { ui.notifications?.warn(i18n("LASTARC.GuardNeedsShield", { name: actor.name })); return null; }
  const token = Array.from(game.user.targets)[0] ?? null;
  const ally = token?.actor ?? null;
  const own = getActorToken(actor);
  if (!ally || ally === actor || !own || squaresBetween(own, token) > 1) { ui.notifications?.warn(i18n("LASTARC.ShieldAllyNeedsAdjacent", { name: actor.name })); return null; }
  // One creature at a time: guarding a new one ends the old.
  for (const other of actorsInPlay()) if (other !== ally) await clearMarks(actor, other, "shieldAlly");
  await placeMark(actor, ally, "shieldAlly", { name: `Shield Ally (${actor.name})`, turns: 1 });
  await markTurnUse(actor, "shieldAlly");
  return chat(actor, "Shield Ally", [i18n("LASTARC.ShieldAllyStart", { guard: actor.name, name: ally.name })]);
}

/**
 * Deflect's Use button: block an area effect for the creatures you have
 * targeted (those in the 4-square cone behind you).
 */
async function useDeflect(item) {
  const actor = item.actor;
  if (!checkActionLimit(actor, "reaction") || refuseTwice(actor, "deflect", item.name)) return null;
  const shield = equippedShield(actor);
  if (!shield) { ui.notifications?.warn(i18n("LASTARC.GuardNeedsShield", { name: actor.name })); return null; }
  const targets = Array.from(game.user.targets).map(t => t.actor).filter(Boolean);
  const pool = [actor, ...targets];
  const source = pool.map(a => a.getFlag(SYS(), "incomingAttack")).find(inc => inc?.area && (!game.combat?.started || inc.turnKey === currentTurnKey()));
  if (!source) { ui.notifications?.warn(i18n("LASTARC.DeflectNoArea")); return null; }
  const refused = blockRefusedReason(actor, source);
  if (refused) { ui.notifications?.warn(refused); return null; }
  const covered = [...new Set(pool)].filter(a => {
    const inc = a.getFlag(SYS(), "incomingAttack");
    return inc && inc.attackerUuid === source.attackerUuid && inc.total === source.total && inc.turnKey === source.turnKey;
  });
  await markTurnUse(actor, "deflect");
  const block = await rollBlock(actor, source, { protecting: actor });
  const notes = [...block.notes];
  for (const a of covered) {
    const inc = a.getFlag(SYS(), "incomingAttack");
    if (block.blocked) {
      if (a === actor) { notes.push(...await onSuccessfulDefence(actor, inc, shield)); continue; }
      const dealt = await undoFor(actor, a, inc);
      notes.push(dealt !== null ? i18n("LASTARC.DefenceUndoneDamage", { name: a.name, dealt }) : i18n("LASTARC.DeflectProtected", { name: a.name }));
    } else if (inc.spell && hasTalent(actor, "Negate Spell")) {
      const res = await reduceDamage(actor, a, "evasive");
      if (res) notes.push(i18n("LASTARC.TalentNegateSpellFail", { name: a.name, hp: res.refunded }));
    }
  }
  await postD20Roll(block.result.roll, { actor, flavor: `<div class="last-arc-attack"><strong>${escape(shield.name)}</strong> — Deflect<div class="attack-target">${
    i18n("LASTARC.DeflectCovering", { names: covered.map(a => escape(a.name)).join(", ") || "—" })}</div><div class="attack-outcome outcome-${block.blocked ? "hit" : "miss"}">${
    i18n(block.blocked ? "LASTARC.BlockSuccess" : "LASTARC.BlockFail")}</div>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
  return block;
}

/**
 * Palisade's Use button: allies within 6 squares resist (Bulwark: are
 * immune to) the physical and elemental damage they took this turn.
 * Rampart also takes off the statuses that hit put on them.
 */
async function usePalisade(item) {
  const actor = item.actor;
  if (!checkActionLimit(actor, "reaction") || refuseTwice(actor, "palisade", item.name)) return null;
  const cost = Math.floor((actor.system.resources.mp.max ?? 0) / 4);
  let bulwark = false;
  if (hasTalent(actor, "Bulwark") && (actor.system.heroPoints?.remaining ?? 0) > 0) {
    let choice;
    try {
      choice = await foundry.applications.api.DialogV2.wait({
        window: { title: "Palisade" }, content: `<p>${i18n("LASTARC.PalisadeChoose", { mp: cost })}</p>`, rejectClose: false,
        buttons: [{ action: "mp", label: i18n("LASTARC.PalisadeMp", { mp: cost }), default: true }, { action: "hero", label: i18n("LASTARC.PalisadeBulwark") }]
      });
    } catch (err) { return null; }
    if (!choice) return null;
    bulwark = choice === "hero";
  }
  if (bulwark) {
    if (!(await actor.spendHeroPoint())) return null;
  } else {
    const mp = actor.system.resources.mp;
    if (mp.value < cost) { ui.notifications?.warn(i18n("LASTARC.NotEnoughMana", { name: item.name, cost, current: mp.value })); return null; }
    await actor.update({ "system.resources.mp.value": mp.value - cost });
  }
  await markTurnUse(actor, "palisade");
  const notes = [i18n(bulwark ? "LASTARC.PalisadeBulwarkCard" : "LASTARC.PalisadeCard", { name: actor.name, mp: cost })];
  for (const ally of actorsInPlay()) {
    if (ally === actor || !sameSide(actor, ally) || distance(actor, ally) > 6) continue;
    const rec = recentDamage(ally);
    if (rec && isPhysOrElemental(rec.damageType)) {
      const res = await reduceDamage(actor, ally, bulwark ? "immune" : "resist", { record: rec });
      if (res) notes.push(i18n("LASTARC.PalisadeRefund", { name: ally.name, hp: res.refunded }) + (res.step ? ` ${i18n("LASTARC.PalisadeStepBack", { name: ally.name })}` : ""));
    }
    // Rampart: "immunity to non-damaging effects" from the same action.
    if (hasTalent(actor, "Rampart")) {
      const inc = ally.getFlag(SYS(), "incomingAttack");
      const statuses = (inc?.statuses ?? []).filter(id => ally.statuses?.has(id));
      if (statuses.length && (!game.combat?.started || inc.turnKey === currentTurnKey())) {
        const remove = ally.effects.filter(e => [...(e.statuses ?? [])].some(id => statuses.includes(id))).map(e => e.id);
        await onTarget(actor, ally, { remove });
        notes.push(i18n("LASTARC.RampartRemoved", { name: ally.name, statuses: statuses.join(", ") }));
      }
    }
  }
  return chat(actor, "Palisade", notes);
}

/** Trompement's Use button: once per encounter, after a successful feint, counterattack the target. */
async function useTrompement(item) {
  const actor = item.actor;
  if (talentUsesSpent(actor, "trompement", "encounter") >= 1) { ui.notifications?.warn(i18n("LASTARC.TalentNoUsesLeft", { talent: item.name, name: actor.name })); return null; }
  const target = Array.from(game.user.targets)[0] ?? null;
  if (!target) { ui.notifications?.warn(i18n("LASTARC.TalentNeedsTarget", { talent: item.name })); return null; }
  if (!(await confirmPrompt("Trompement", i18n("LASTARC.TrompementConfirm", { name: target.name })))) return null;
  return talentCounterattack(actor, target, { talent: "Trompement", sourceKind: "swordKnife", talentUse: { key: "trompement", per: "encounter", talent: "Trompement" } });
}

export const GUARD_TALENT_USES = {
  "Shield Ally": useShieldAlly,
  "Deflect": useDeflect,
  "Palisade": usePalisade,
  "Trompement": useTrompement
};

/** "Block for" buttons on Shield Ally cards, for the guard's owner. */
export function registerGuardHooks() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const data = message.getFlag(SYS(), GUARD_CARD_FLAG);
    if (!data || data.key !== currentTurnKey()) return;
    const guard = fromUuidSync(data.guardUuid);
    const ally = fromUuidSync(data.allyUuid);
    if (!guard?.isOwner || !ally) return;
    const content = html.querySelector?.(".message-content") ?? html;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "last-arc-reroll-button last-arc-counterattack-button";
    button.textContent = i18n("LASTARC.ShieldAllyButton", { name: ally.name });
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      await shieldAllyBlock(guard, ally);
    });
    content?.appendChild?.(button);
  });
}
