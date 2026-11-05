/**
 * Vehicle occupants (Chapter 10, p.166): "vehicles apply their Break
 * Gauge penalties to their occupants."
 *
 * A vehicle keeps an explicit list of occupant actor UUIDs
 * (system.occupants, see data/actor-vehicle.mjs), filled by dragging
 * actors onto the vehicle sheet. An occupant's Break Gauge penalty is
 * then the WORSE of its own and the worst vehicle it's aboard — not the
 * sum (LastArcActor#_prepareCharacterData). The penalty flows everywhere
 * an actor's own Break Gauge penalty already applies: Defences, attack
 * rolls, skill and weapon-skill checks, and attribute checks.
 */

import { LAST_ARC } from "./config.mjs";

/** Penalty for a vehicle's current Break Gauge step (0 when undamaged). */
export function vehicleGaugePenalty(vehicle) {
  return (LAST_ARC.breakGauge[vehicle?.system?.breakGauge?.value] ?? LAST_ARC.breakGauge[0]).penalty;
}

/** Every vehicle in the world listing this actor as an occupant. */
export function vehiclesCarrying(actor) {
  if (!actor?.uuid || typeof game === "undefined" || !game.actors) return [];
  return game.actors.filter(a => a.type === "vehicle" && (a.system.occupants ?? []).includes(actor.uuid));
}

/**
 * The worst penalty among the vehicles carrying this actor, and which
 * vehicle it comes from.
 * @returns {{penalty: number, vehicle: Actor|null}}
 */
export function occupantVehiclePenalty(actor) {
  let worst = { penalty: 0, vehicle: null };
  for (const vehicle of vehiclesCarrying(actor)) {
    const penalty = vehicleGaugePenalty(vehicle);
    if (penalty < worst.penalty) worst = { penalty, vehicle };
  }
  return worst;
}

/** Re-prepare and re-render each occupant after a vehicle's gauge or roster changes. */
export async function refreshOccupants(uuids) {
  for (const uuid of new Set(uuids ?? [])) {
    const actor = await fromUuid(uuid).catch(() => null);
    if (!actor) continue;
    actor.prepareData();
    actor.render?.(false);
    for (const token of actor.getActiveTokens?.() ?? []) token.renderFlags?.set({ refreshBars: true });
  }
}
