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

/**
 * The UUIDs an occupant list could hold for this actor. Occupants are
 * dropped from the sidebar, so the list holds world actor UUIDs. An
 * unlinked token's actor (most NPCs and beasts) is a separate synthetic
 * actor with its own UUID, so it also matches on its base actor's.
 */
function occupantKeys(actor) {
  const keys = [actor.uuid];
  const token = actor.isToken ? actor.token : null;
  if (token && !token.actorLink) {
    const base = token.baseActor ?? (token.actorId ? game.actors?.get(token.actorId) : null);
    if (base?.uuid) keys.push(base.uuid);
  }
  return keys;
}

/** Every vehicle in the world listing this actor as an occupant. */
export function vehiclesCarrying(actor) {
  if (!actor?.uuid || typeof game === "undefined" || !game.actors) return [];
  const keys = occupantKeys(actor);
  return game.actors.filter(a => a.type === "vehicle"
    && (a.system.occupants ?? []).some(uuid => keys.includes(uuid)));
}

/** Unlinked tokens of a world actor, across every scene (their synthetic actors). */
function unlinkedTokenActors(actor) {
  if (actor.isToken || !game.scenes) return [];
  const actors = [];
  for (const scene of game.scenes) {
    for (const token of scene.tokens) {
      if (!token.actorLink && token.actorId === actor.id && token.actor) actors.push(token.actor);
    }
  }
  return actors;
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
    for (const a of [actor, ...unlinkedTokenActors(actor)]) {
      a.prepareData();
      a.render?.(false);
      for (const token of a.getActiveTokens?.() ?? []) token.renderFlags?.set({ refreshBars: true });
    }
  }
}
