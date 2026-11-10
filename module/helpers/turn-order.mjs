/**
 * The start of combat and the order of turns (Chapter 10, p.166-167).
 *
 * Round-1 flat-footed: a creature "attacked before taking any actions in
 * the first turn of combat" is flat-footed. When a combat starts, every
 * combatant that isn't flat-footed already gets the Flat-Footed status,
 * and loses it when its first turn starts.
 *
 * Surprise attack: the GM marks the unaware creatures with the Surprised
 * status before starting the combat. A surprised creature "whose
 * initiative allows them to act before all of their attackers may take
 * only a single primary, secondary, or minor action on their turn and
 * [is] flat-footed until the beginning of their next turn. Otherwise,
 * surprised characters may take no actions on their turn and are
 * flat-footed until they act." Either way it stays flat-footed until its
 * second turn starts, when Surprised comes off. Perception against the
 * attackers' Stealth is the GM's call (untick Flat-Footed by hand).
 *
 * Hold Turn: "At the start of your turn, you may opt to allow the next
 * character or creature in the initiative order to take their turn
 * first. This causes the order in which everyone takes all future turns
 * to change. You may delay your turn indefinitely." The GM's combat
 * tracker menu has Hold Turn (on the current combatant) and Act Now (on
 * anyone, to step in before the current combatant). Both move the
 * combatant's initiative, so the new order lasts. A turn that already
 * started this round doesn't run its start-of-turn effects again
 * (isRepeatTurnStart).
 */

import { neverFlatFootedBeforeActing } from "./class-features.mjs";
import { SURPRISE_TURN_FLAG } from "./action-limits.mjs";
import { areEnemies } from "./sides.mjs";
import { surpriseAwareness, AWARE_FLAG } from "./stealth.mjs";

const SYSTEM_ID = "last-arc-tactics-analogue";
/** On an actor: {combatId, untilRound} for the Flat-Footed this module added. */
export const ROUND_ONE_FLAG = "roundOneFlatFooted";
/** On an actor: {combatId, allowed: "single"|"none"} for a surprised creature. */
export const SURPRISE_FLAG = "surprise";

const i18n = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

function combatActors(combat) {
  const seen = new Set();
  const out = [];
  for (const c of combat.turns ?? combat.combatants) {
    const actor = c.actor;
    if (!actor || seen.has(actor) || !["character", "npc", "beast"].includes(actor.type)) continue;
    seen.add(actor);
    out.push({ combatant: c, actor });
  }
  return out;
}

/** Whether two combatants are on opposing sides (helpers/sides.mjs). */
function opposed(a, b) {
  return !!a.token && !!b.token && areEnemies(a.token, b.token);
}

/**
 * combatStart: round-1 flat-footed for everyone, and the surprise round.
 * Active GM only.
 */
export async function startCombatAwareness(combat) {
  const entries = combatActors(combat);
  const turns = combat.turns ?? [];
  // The first combatant's turn starts at once (combatStart fires just
  // before the round-1 update), so it is set up here, not by
  // startOfTurnAwareness.
  const firstId = turns[0]?.id;
  // Determining Awareness: surprised defenders roll Perception against
  // the attackers that sneaked (helpers/stealth.mjs).
  const awareness = await surpriseAwareness(combat);
  for (const { combatant, actor } of entries) {
    const surprised = !!actor.statuses?.has("surprised");
    const first = combatant.id === firstId;
    if (surprised) {
      // Attackers: creatures on another side that aren't surprised.
      const attackerIdx = turns
        .map((c, i) => ({ c, i }))
        .filter(({ c }) => c.actor && !c.actor.statuses?.has("surprised") && opposed(c, combatant))
        .map(({ i }) => i);
      const myIdx = turns.findIndex(c => c.id === combatant.id);
      const allowed = (attackerIdx.length && myIdx < Math.min(...attackerIdx)) ? "single" : "none";
      await actor.setFlag(SYSTEM_ID, SURPRISE_FLAG, { combatId: combat.id, allowed });
      if (first) await surpriseTurn(actor, allowed, `${combat.id}.1.0`);
      const aware = awareness.get(combatant.id);
      if (aware?.awareOf.length) await actor.setFlag(SYSTEM_ID, AWARE_FLAG, { combatId: combat.id, of: aware.awareOf });
      // Beat every attacker's Stealth and acts before them all: not flat-footed.
      if (aware?.aware) continue;
    }
    if (first && !surprised) continue;
    // Alertness (Shikari): "never considered flat-footed before acting in combat, including surprise attacks".
    if (neverFlatFootedBeforeActing(actor)) continue;
    if (!actor.statuses?.has("flatFooted")) {
      await actor.toggleStatusEffect("flatFooted", { active: true });
      await actor.setFlag(SYSTEM_ID, ROUND_ONE_FLAG, { combatId: combat.id, untilRound: surprised ? 2 : 1 });
    }
  }
  const surprisedNames = entries.filter(e => e.actor.statuses?.has("surprised")).map(e => e.actor.name);
  if (surprisedNames.length) {
    await ChatMessage.create({
      content: `<div class="last-arc-attack"><strong>${i18n("LASTARC.SurpriseRoundTitle")}</strong><div class="attack-note">${
        i18n("LASTARC.SurpriseRoundNote", { names: surprisedNames.join(", ") })}</div></div>`
    });
  }
}

/** Start of a combatant's turn: lift round-1 flat-footed, run the surprise round. */
export async function startOfTurnAwareness(combat, actor) {
  const flat = actor.getFlag(SYSTEM_ID, ROUND_ONE_FLAG);
  if (flat && (flat.combatId !== combat.id || combat.round >= flat.untilRound)) {
    if (actor.statuses?.has("flatFooted")) await actor.toggleStatusEffect("flatFooted", { active: false });
    await actor.unsetFlag(SYSTEM_ID, ROUND_ONE_FLAG);
    if (actor.getFlag(SYSTEM_ID, AWARE_FLAG)) await actor.unsetFlag(SYSTEM_ID, AWARE_FLAG);
  }
  const surprise = actor.getFlag(SYSTEM_ID, SURPRISE_FLAG);
  if (!surprise) return;
  if (surprise.combatId !== combat.id || combat.round >= 2) {
    await actor.unsetFlag(SYSTEM_ID, SURPRISE_FLAG);
    if (actor.getFlag(SYSTEM_ID, SURPRISE_TURN_FLAG)) await actor.unsetFlag(SYSTEM_ID, SURPRISE_TURN_FLAG);
    if (actor.statuses?.has("surprised")) await actor.toggleStatusEffect("surprised", { active: false });
    return;
  }
  // The first turn of the combat was set up by startCombatAwareness.
  if (combat.round === 1 && combat.turn === 0) return;
  await surpriseTurn(actor, surprise.allowed, `${combat.id}.${combat.round}.${combat.turn}`);
}

/** A surprised creature's round-1 turn: one action, or none. */
async function surpriseTurn(actor, allowed, key) {
  await actor.setFlag(SYSTEM_ID, SURPRISE_TURN_FLAG, { key, allowed });
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${actor.name}</strong><div class="attack-note">${
      i18n(allowed === "none" ? "LASTARC.SurprisedNoActions" : "LASTARC.SurprisedSingleAction", { name: actor.name })}</div></div>`
  });
}

/** The combat ended: take off what this module added. */
export async function endCombatAwareness(combat) {
  for (const { actor } of combatActors(combat)) {
    const flat = actor.getFlag(SYSTEM_ID, ROUND_ONE_FLAG);
    if (flat?.combatId === combat.id) {
      if (actor.statuses?.has("flatFooted")) await actor.toggleStatusEffect("flatFooted", { active: false });
      await actor.unsetFlag(SYSTEM_ID, ROUND_ONE_FLAG);
    }
    if (actor.getFlag(SYSTEM_ID, AWARE_FLAG)) await actor.unsetFlag(SYSTEM_ID, AWARE_FLAG);
    if (actor.getFlag(SYSTEM_ID, SURPRISE_FLAG)?.combatId === combat.id) {
      await actor.unsetFlag(SYSTEM_ID, SURPRISE_FLAG);
      if (actor.getFlag(SYSTEM_ID, SURPRISE_TURN_FLAG)) await actor.unsetFlag(SYSTEM_ID, SURPRISE_TURN_FLAG);
      if (actor.statuses?.has("surprised")) await actor.toggleStatusEffect("surprised", { active: false });
    }
  }
}

/* -------------------------------------------- */
/*  Hold Turn                                    */
/* -------------------------------------------- */

// combatId.round.combatantId -> the turn index where that turn started.
const turnStarts = new Map();

/**
 * Whether the combatant whose turn it is already started a turn this
 * round at another place in the order (it held, or someone stepped in
 * before it), so its start-of-turn effects shouldn't run again. Every
 * turn-start hook calls this before its first await; the first call of a
 * turn records it.
 */
export function isRepeatTurnStart(combat) {
  const combatant = combat?.combatant;
  if (!combatant) return false;
  const key = `${combat.id}.${combat.round}.${combatant.id}`;
  if (!turnStarts.has(key)) {
    turnStarts.set(key, combat.turn);
    return false;
  }
  return turnStarts.get(key) !== combat.turn;
}

/** An initiative value between two combatants (lowest acts first). */
function between(lo, hi) {
  if (!Number.isFinite(lo) && !Number.isFinite(hi)) return 0;
  if (!Number.isFinite(lo)) return hi - 1;
  if (!Number.isFinite(hi)) return lo + 1;
  return hi > lo ? (lo + hi) / 2 : lo;
}

/** Fire the turn-start hooks for the combatant now at the current turn. */
function announceTurn(combat) {
  Hooks.callAll("updateCombat", combat, { turn: combat.turn }, { lastArcHold: true }, game.user.id);
}

/**
 * Hold Turn: the current combatant lets the next one go first, and keeps
 * its place right after it from now on.
 */
export async function holdTurn(combat = game.combat) {
  if (!game.user.isGM || !combat?.started) return null;
  const turns = combat.turns;
  const i = combat.turn;
  const holder = turns[i];
  const next = turns[i + 1];
  if (!holder || !next) {
    ui.notifications?.warn(i18n("LASTARC.HoldTurnLast"));
    return null;
  }
  const after = turns[i + 2];
  const initiative = between(next.initiative, after?.initiative ?? Infinity);
  // A tie with the next combatant would fall back to Agi; nudge past it.
  const value = initiative === next.initiative ? next.initiative + 0.01 : initiative;
  await holder.update({ initiative: value });
  // The turn index stays put, so the next combatant is now current.
  const idx = combat.turns.findIndex(c => c.id === next.id);
  if (idx !== combat.turn) await combat.update({ turn: idx }, { lastArcHold: true });
  else announceTurn(combat);
  await ChatMessage.create({
    content: `<div class="last-arc-attack"><div class="attack-note">${i18n("LASTARC.HoldTurnNote", { name: holder.name, next: next.name })}</div></div>`
  });
  return value;
}

/**
 * Act Now: a combatant that has been holding steps in before the current
 * combatant, whose turn resumes afterwards.
 */
export async function actNow(combat, combatantId) {
  combat ??= game.combat;
  if (!game.user.isGM || !combat?.started) return null;
  const turns = combat.turns;
  const i = combat.turn;
  const current = turns[i];
  const actor = combat.combatants.get(combatantId);
  if (!current || !actor || actor.id === current.id) return null;
  const before = turns[i - 1];
  let value = between(before?.initiative ?? -Infinity, current.initiative);
  if (value === (before?.initiative ?? null) || value >= current.initiative) value = current.initiative - 0.01;
  await actor.update({ initiative: value });
  const idx = combat.turns.findIndex(c => c.id === actor.id);
  // The interrupted combatant's turn hasn't ended (lastArcHold skips the
  // end-of-turn checks); the stepping-in combatant's own start-of-turn
  // already ran when it first held.
  if (idx !== combat.turn) await combat.update({ turn: idx }, { lastArcHold: true });
  await ChatMessage.create({
    content: `<div class="last-arc-attack"><div class="attack-note">${i18n("LASTARC.ActNowNote", { name: actor.name, current: current.name })}</div></div>`
  });
  return value;
}

/** Combat tracker menu entries (GM). */
export function combatantContextOptions(options) {
  const idOf = (li) => {
    const el = li?.[0] ?? li;
    return el?.dataset?.combatantId ?? li?.data?.("combatant-id") ?? null;
  };
  options.push({
    name: "LASTARC.HoldTurn",
    label: "LASTARC.HoldTurn",
    icon: '<i class="fa-solid fa-hourglass-half"></i>',
    condition: (li) => game.user.isGM && !!game.combat?.started && game.combat.combatant?.id === idOf(li),
    callback: () => holdTurn(game.combat)
  });
  options.push({
    name: "LASTARC.ActNow",
    label: "LASTARC.ActNow",
    icon: '<i class="fa-solid fa-forward"></i>',
    condition: (li) => game.user.isGM && !!game.combat?.started && !!idOf(li) && game.combat.combatant?.id !== idOf(li),
    callback: (li) => actNow(game.combat, idOf(li))
  });
}
