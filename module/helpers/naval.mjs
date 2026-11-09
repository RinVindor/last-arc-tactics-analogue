/**
 * Naval combat manoeuvres (Chapter 11, p.173-175) for "vehicle" actors:
 *
 *  - Attacking Single Targets: "-5 penalty [against a target 2 or more
 *    size categories smaller], as well as an additional -5 for each
 *    additional size category smaller." The artillery dialog now fills
 *    in the size difference from the target.
 *  - Attack Run (forward guns): "+2 bonus, but the airship's Ref Defence
 *    suffers a -2 penalty until the start of the pilot's next turn."
 *  - Ram: "an all-out action... a melee attack with your airship,
 *    resolving the attack with a Pilot check at a -10 penalty. If your
 *    attack is successful, both airships deal blunt damage to the other
 *    according to the ship's size... (if targeting a creature, no damage
 *    is taken). If an airship is destroyed, the airship's occupants take
 *    an equal amount of damage. Otherwise, occupants take half damage.
 *    Creatures add their airship's DR to their own."
 *  - Boarding Action: "a Pilot check with a -5 penalty against the Ref
 *    Defence of an adjacent airship... If your check beats the target's
 *    Ref Defence, the speed of both airships is reduced to 0 and the
 *    fighting spaces of both airships are joined together. Alternatively,
 *    you may break away from an airship as a secondary action using the
 *    same rules."
 *
 * Pilot checks: "the vessel's size modifier is applied to... all Pilot
 * checks made by the vessel's pilot." The pilot is the user's selected
 * token when it's aboard; otherwise the crew quality's skill modifier
 * stands in (Crew Quality, p.174). The vessel's Break Gauge penalty
 * applies too.
 */

import { LAST_ARC } from "./config.mjs";
import { vehicleGaugePenalty, vehiclesCarrying } from "./vehicle-occupants.mjs";
import { rollD20Contested } from "../dice.mjs";

const SYS = () => game.system.id;
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const ATTACK_RUN_FLAG = "attackRun";
const BOARDED_FLAG = "boardedWith";

/** A creature or vessel's size as an index (fine 0 ... colossal 8). */
function sizeIdx(actor) {
  const keys = Object.keys(LAST_ARC.sizes);
  const i = keys.indexOf(actor?.system?.details?.size);
  return i >= 0 ? i : keys.indexOf("medium");
}

/** How many size categories smaller the target is than the vessel. */
export function sizeStepsSmaller(vehicle, targetActor) {
  if (!targetActor) return 0;
  return Math.max(0, sizeIdx(vehicle) - sizeIdx(targetActor));
}

/** A vessel's Ref Defence: flat-footed without a pilot at the helm, -2 after an Attack Run. */
export function vehicleRef(vehicle) {
  const d = vehicle?.system?.defences;
  if (!d) return null;
  const base = d.pilotAtHelm ? d.reflex.total : d.reflexFlatFooted;
  return base - (vehicle.getFlag?.(SYS(), ATTACK_RUN_FLAG) ? 2 : 0);
}

/** The Ref Defence a ram or boarding check is made against. */
function refOf(actor) {
  return actor?.type === "vehicle" ? vehicleRef(actor) : (actor?.system?.defences?.reflex?.total ?? null);
}

/** The pilot: the user's selected token, when it's aboard this vessel. */
export function pilotFor(vehicle) {
  return canvas?.tokens?.controlled?.map(t => t.actor).find(a => a && vehiclesCarrying(a).includes(vehicle)) ?? null;
}

/** The pilot's Pilot check bonus, with the vessel's size modifier and Break Gauge penalty. */
export function pilotBonus(vehicle) {
  const pilot = pilotFor(vehicle);
  const skill = pilot
    ? (pilot.system?.skills?.pilot?.total ?? 0)
    : (LAST_ARC.crewQuality[vehicle.system.details.crewQuality] ?? LAST_ARC.crewQuality.standard).skill;
  const size = LAST_ARC.vesselSizes[vehicle.system.details.size]?.refDefenceModifier ?? 0;
  return { total: skill + size + vehicleGaugePenalty(vehicle), pilot, size };
}

/** Attack Run: -2 Ref until the start of the pilot's next turn. */
export async function startAttackRun(vehicle) {
  await vehicle.setFlag(SYS(), ATTACK_RUN_FLAG, true);
}

/** The first targeted token other than the vessel itself. */
function targetToken(vehicle) {
  return Array.from(game.user.targets).find(t => t.actor && t.actor !== vehicle) ?? null;
}

/** Roll a Pilot check for the vessel at a penalty. */
async function pilotCheck(vehicle, penalty) {
  const bonus = pilotBonus(vehicle);
  const roll = await rollD20Contested("1d20 + @bonus + @penalty", { bonus: bonus.total, penalty }, bonus.pilot);
  return { roll, bonus };
}

/** Apply ram damage to a creature aboard a vessel: half (or all, if the vessel was destroyed), plus the vessel's DR. */
async function hurtOccupants(vehicle, amount, destroyed) {
  const notes = [];
  const dr = vehicle.system.damageReduction?.total ?? 0;
  const each = destroyed ? amount : Math.floor(amount / 2);
  for (const uuid of vehicle.system.occupants ?? []) {
    const actor = await fromUuid(uuid).catch(() => null);
    if (!actor || !each) continue;
    const result = await actor.applyDamage(each, { damageType: "bludgeoning", drIgnore: -dr });
    notes.push(i18n("LASTARC.NavalOccupantDamage", { name: escape(actor.name), dealt: result?.damageDealt ?? each }));
  }
  return notes;
}

/** Collision damage a vessel deals by its size. */
async function collision(vehicle) {
  const formula = LAST_ARC.vesselSizes[vehicle.system.details.size]?.collisionDamage ?? "10d6";
  return new Roll(formula).evaluate();
}

/** Deal ram damage to one side. @returns {Promise<string[]>} notes */
async function ramDamage(from, to, roll) {
  const result = await to.applyDamage(roll.total, { damageType: "bludgeoning" });
  const notes = [i18n("LASTARC.NavalRamDamage", { from: escape(from.name), to: escape(to.name), total: roll.total, dealt: result?.damageDealt ?? roll.total })];
  if (to.type === "vehicle") {
    const destroyed = (to.system.resources?.hp?.value ?? 1) <= 0 || (to.system.breakGauge?.value ?? 0) >= 5;
    notes.push(...await hurtOccupants(to, roll.total, destroyed));
  }
  return notes;
}

/** Post a manoeuvre's card. */
async function post(vehicle, roll, title, outcome, success, notes) {
  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor: vehicle }),
    flavor: `<div class="last-arc-attack"><strong>${escape(title)}</strong><div class="attack-outcome outcome-${success ? "hit" : "miss"}">${outcome}</div>${
      notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
  });
}

/** Ram the targeted vessel or creature. */
export async function ram(vehicle) {
  const token = targetToken(vehicle);
  if (!token) { ui.notifications?.warn(i18n("LASTARC.NavalNoTarget")); return false; }
  const target = token.actor;
  const defence = refOf(target);
  const { roll, bonus } = await pilotCheck(vehicle, -10);
  const success = defence !== null && roll.total >= defence;
  const notes = [i18n("LASTARC.NavalPilotLine", { pilot: escape(bonus.pilot?.name ?? i18n("LASTARC.NavalCrew")), size: bonus.size })];
  if (success) {
    notes.push(...await ramDamage(vehicle, target, await collision(vehicle)));
    // A creature deals no damage back.
    if (target.type === "vehicle") notes.push(...await ramDamage(target, vehicle, await collision(target)));
  }
  const outcome = i18n(success ? "LASTARC.NavalRamHit" : "LASTARC.NavalRamMiss", { target: escape(token.name), total: roll.total, defence: defence ?? "?" });
  await post(vehicle, roll, i18n("LASTARC.NavalRam"), outcome, success, notes);
  return true;
}

/** The vessels this one is joined to. */
export function boardedWith(vehicle) {
  return vehicle?.getFlag?.(SYS(), BOARDED_FLAG) ?? [];
}

async function setBoarded(vehicle, list) {
  if (list.length) await vehicle.setFlag(SYS(), BOARDED_FLAG, list);
  else await vehicle.unsetFlag(SYS(), BOARDED_FLAG);
}

/** Boarding Action, or Break Away (`breakAway`), against the targeted vessel. */
export async function boardingAction(vehicle, { breakAway = false } = {}) {
  const token = targetToken(vehicle);
  const target = token?.actor;
  if (target?.type !== "vehicle") { ui.notifications?.warn(i18n("LASTARC.NavalNoVessel")); return false; }
  if (breakAway && !boardedWith(vehicle).includes(target.uuid)) { ui.notifications?.warn(i18n("LASTARC.NavalNotBoarded", { target: target.name })); return false; }
  const defence = vehicleRef(target);
  const { roll, bonus } = await pilotCheck(vehicle, -5);
  const success = roll.total >= defence;
  const notes = [
    i18n("LASTARC.NavalPilotLine", { pilot: escape(bonus.pilot?.name ?? i18n("LASTARC.NavalCrew")), size: bonus.size }),
    i18n("LASTARC.NavalBoardingDefenceNote", { target: escape(target.name) })
  ];
  if (success) {
    const mine = boardedWith(vehicle).filter(u => u !== target.uuid);
    const theirs = boardedWith(target).filter(u => u !== vehicle.uuid);
    if (!breakAway) { mine.push(target.uuid); theirs.push(vehicle.uuid); }
    await setBoarded(vehicle, mine);
    if (target.isOwner) await setBoarded(target, theirs);
  }
  const key = breakAway ? (success ? "LASTARC.NavalBreakAwayHit" : "LASTARC.NavalBreakAwayMiss") : (success ? "LASTARC.NavalBoardHit" : "LASTARC.NavalBoardMiss");
  const outcome = i18n(key, { name: escape(vehicle.name), target: escape(token.name), total: roll.total, defence });
  await post(vehicle, roll, i18n(breakAway ? "LASTARC.NavalBreakAway" : "LASTARC.NavalBoard"), outcome, success, notes);
  return true;
}

/** Clear an Attack Run's -2 Ref at the start of the vessel's (or an occupant's) turn. */
export async function startOfTurnNaval(actor) {
  const vessels = actor?.type === "vehicle" ? [actor] : vehiclesCarrying(actor);
  for (const v of vessels) if (v.isOwner && v.getFlag(SYS(), ATTACK_RUN_FLAG)) await v.unsetFlag(SYS(), ATTACK_RUN_FLAG);
}
