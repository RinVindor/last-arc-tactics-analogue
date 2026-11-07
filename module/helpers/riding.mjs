/**
 * Riding a mount: your pet (Tame: "You may use the tamed beast as a
 * mount, assuming it is at least one size category larger than you and
 * has a comfortable place to sit") or any creature you control, such as
 * a purchased mount (p.138).
 *
 * The link is kept on both actors, with the two tokens:
 *   rider flags[sys].riding    {rider, mount}   token UUIDs
 *   mount flags[sys].riddenBy  {rider, mount}
 * and the rider's own "mounted" toggle (Mounted Archery's ranged
 * penalty, mounted charges, Unseat) goes on and off with it.
 *
 * Mounting (Ride, p.73): "Mounting or dismounting is a secondary action
 * which provokes a counterattack." Fast Mount or Dismount does it as a
 * minor action with a DC 20 Ride check (it still provokes; a failed
 * check spends the action and nothing happens). Outside combat it is
 * free. The mount must be adjacent, standing, and at least one size
 * category larger than the rider. Dismounting puts the rider in a
 * square next to the mount, picked on the canvas.
 *
 * While riding:
 *  - "you share the same space as your mount": the rider's token sits on
 *    the mount's top-left square. Moving either token moves the other
 *    (GM side), so the move is checked for counterattacks once, for the
 *    rider.
 *  - "If you are mounted... use the base speed of the mount": the
 *    rider's speeds become the mount's.
 *  - "Mounts share both initiative and action economy with the rider":
 *    an action the mount spends comes out of the rider's economy, and
 *    the mount's own turn in the combat tracker is skipped.
 *  - The ranged penalty is -10 rather than -5 while the mount is
 *    actively flying (a fly speed and its token above the ground).
 *  - Reach Weapons & Mounts (p.170): melee attacks from a mount against a
 *    target 2 or more sizes smaller than the mount take -5, -5 more per
 *    further size; the same for attacking a mounted opponent whose mount
 *    is 2 or more sizes larger than you. One step less per square of
 *    reach beyond 1, and one more with a fly speed (yours, or your
 *    mount's if you're mounted). See mountedSizePenalty.
 *
 * Falling off (Soft Fall, p.73): when the mount is knocked prone, drops
 * to 0 HP, or reaches the bottom of the Break Gauge, the rider falls and
 * becomes prone, and makes a DC 15 Ride check to take the fall as 2
 * squares fewer (fall damage stays by hand). A rider knocked prone falls
 * off the same way; one knocked out just drops. Unseat, or turning the
 * "mounted" toggle off by hand, ends the link too.
 *
 * Mounted Combat (technick, p.81): "Once per turn, as a reaction, you may
 * attempt a Ride check to avoid a successful attack roll against your
 * mount." A hit on the mount posts a card with a button for the rider.
 * Wyrmtamer lets you do it for your pet dragon within 4 squares and line
 * of sight, and Steady Wing within 6; with Steady Wing, negating an
 * attack on your pet dragon gives the use back. The technick's own Use
 * button does the same for the last attack on your mount (or pet dragon).
 */

import { LAST_ARC } from "./config.mjs";
import { hasTalent } from "./talents.mjs";
import { hasFeature } from "./gear-rules.mjs";
import { getActorToken, squaresBetween, weaponReach } from "./threat.mjs";
import { checkActionLimit } from "./action-limits.mjs";
import { runAsGM } from "./summoning.mjs";
import { promptForActor, currentTurnKey } from "./counterattacks.mjs";
import { pickPlacement } from "./placement.mjs";
import { onTarget } from "./talent-marks.mjs";
import { rollD20Contested, postD20Roll } from "../dice.mjs";

const SYS = () => game.system.id;
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));
export const RIDING_FLAG = "riding";
export const RIDDEN_FLAG = "riddenBy";
const MOUNTED_COMBAT_CARD_FLAG = "mountedCombatPrompt";
const MOUNTED_COMBAT_TURN_FLAG = "mountedCombatTurn";
const FAST_DC = 20;
const SOFT_FALL_DC = 15;

/* -------------------------------------------- */
/*  Queries                                      */
/* -------------------------------------------- */

function tokenFrom(uuid) {
  if (!uuid) return null;
  try {
    return fromUuidSync(uuid) ?? null;
  } catch (err) {
    return null;
  }
}

/** The creature this actor is riding, or null. */
export function ridingMount(rider) {
  const link = rider?.getFlag?.(SYS(), RIDING_FLAG);
  return tokenFrom(link?.mount)?.actor ?? null;
}

/** The creature riding this actor, or null. */
export function mountRider(mount) {
  const link = mount?.getFlag?.(SYS(), RIDDEN_FLAG);
  return tokenFrom(link?.rider)?.actor ?? null;
}

/** The two token documents of a rider's or mount's link: {rider, mount}, or null. */
export function rideTokens(actor) {
  const link = actor?.getFlag?.(SYS(), RIDING_FLAG) ?? actor?.getFlag?.(SYS(), RIDDEN_FLAG);
  if (!link) return null;
  const rider = tokenFrom(link.rider);
  const mount = tokenFrom(link.mount);
  return rider && mount ? { rider, mount } : null;
}

const SIZE_KEYS = () => Object.keys(LAST_ARC.sizes);

/** A creature's size category as a number (fine 0 ... colossal 8; medium if unknown). */
export function sizeIndex(actor) {
  const keys = SIZE_KEYS();
  const i = keys.indexOf(actor?.system?.details?.size);
  return i >= 0 ? i : keys.indexOf("medium");
}

/** Whether the mount is actively flying: it has a fly speed and its token is off the ground. */
function activelyFlying(mountDoc) {
  return (mountDoc?.actor?.system?.speed?.fly ?? 0) > 0 && (mountDoc?.elevation ?? 0) > 0;
}

function isDown(actor) {
  if (!actor) return false;
  if (actor.statuses?.has("dead") || actor.statuses?.has("unconscious")) return true;
  const hp = actor.system?.resources?.hp;
  if (hp && typeof hp.value === "number" && hp.max > 0 && hp.value <= 0) return true;
  return (actor.system?.breakGauge?.value ?? 0) >= 5;
}

/** Whether the actor is taking part in the running combat. */
function inCombat(actor) {
  return !!game.combat?.started && game.combat.combatants.some(c => c.actor === actor || c.actor?.id === actor.id);
}

/**
 * Reach Weapons & Mounts (p.170): the melee attack penalty for a size
 * gap between a mount and the creature on the other end of the attack.
 * @returns {{penalty: number, steps: number}}
 */
export function mountedSizePenalty(attacker, target, weapon) {
  if (!attacker || !target) return { penalty: 0, steps: 0 };
  const myMount = ridingMount(attacker);
  const theirMount = ridingMount(target);
  let steps = 0;
  // From your mount, at a target 2 or more sizes smaller than it.
  if (myMount) steps = Math.max(steps, sizeIndex(myMount) - sizeIndex(target) - 1);
  // At a mounted opponent whose mount is 2 or more sizes larger than you (or your mount).
  if (theirMount) steps = Math.max(steps, sizeIndex(theirMount) - sizeIndex(myMount ?? attacker) - 1);
  if (steps <= 0) return { penalty: 0, steps: 0 };
  const reach = weapon ? weaponReach(weapon) : 1;
  const fly = ((myMount ?? attacker).system?.speed?.fly ?? 0) > 0;
  steps = Math.max(0, steps - Math.max(0, reach - 1) - (fly ? 1 : 0));
  return { penalty: -5 * steps, steps };
}

/** Why the rider can't mount this token now, or null. */
function cannotMountReason(rider, riderToken, mountToken) {
  const mount = mountToken?.actor;
  if (!riderToken) return i18n("LASTARC.RideNoToken", { name: rider.name });
  if (!mount || mount === rider || mount.type === "vehicle") return i18n("LASTARC.RideNeedsMount");
  if (ridingMount(rider)) return i18n("LASTARC.RideAlreadyRiding", { name: rider.name });
  if (mountRider(mount)) return i18n("LASTARC.RideAlreadyRidden", { name: mountToken.name });
  if (ridingMount(mount)) return i18n("LASTARC.RideMountRiding", { name: mountToken.name });
  if (sizeIndex(mount) < sizeIndex(rider) + 1) return i18n("LASTARC.RideTooSmall", { name: mountToken.name, rider: rider.name });
  if (riderToken.document.parent?.id !== mountToken.document.parent?.id || squaresBetween(riderToken, mountToken) > 1) {
    return i18n("LASTARC.RideNotAdjacent", { name: mountToken.name });
  }
  if (isDown(mount) || ["prone", "asleep", "petrified", "paralysed"].some(s => mount.statuses?.has(s))) {
    return i18n("LASTARC.RideMountCantCarry", { name: mountToken.name });
  }
  if (rider.statuses?.has("prone")) return i18n("LASTARC.RideRiderProne", { name: rider.name });
  return null;
}

/* -------------------------------------------- */
/*  GM side                                      */
/* -------------------------------------------- */

async function endLink(rider, riderDoc, mountDoc, { x = null, y = null } = {}) {
  rider ??= riderDoc?.actor ?? null;
  const mount = mountDoc?.actor ?? ridingMount(rider);
  if (mount?.getFlag(SYS(), RIDDEN_FLAG)) await mount.unsetFlag(SYS(), RIDDEN_FLAG);
  if (rider) {
    const update = { [`flags.${SYS()}.-=${RIDING_FLAG}`]: null };
    if (rider.system?.mounted !== undefined) Object.assign(update, { "system.mounted": false, "system.mountFlying": false });
    await rider.update(update);
  }
  if (riderDoc && x !== null && y !== null) await riderDoc.update({ x, y, elevation: 0 }, { lastArcRideFollow: true, lastArcForced: true });
}

/** GM operations for the relay in helpers/summoning.mjs (registered from the system entry). */
export const RIDING_GM_OPS = {
  /** Put the rider on the mount. */
  async rideStart({ riderTokenUuid, mountTokenUuid }) {
    const riderDoc = await fromUuid(riderTokenUuid);
    const mountDoc = await fromUuid(mountTokenUuid);
    const rider = riderDoc?.actor;
    const mount = mountDoc?.actor;
    if (!rider || !mount) return null;
    const link = { rider: riderDoc.uuid, mount: mountDoc.uuid };
    await mount.setFlag(SYS(), RIDDEN_FLAG, link);
    const update = { [`flags.${SYS()}.${RIDING_FLAG}`]: link };
    if (rider.system?.mounted !== undefined) Object.assign(update, { "system.mounted": true, "system.mountFlying": activelyFlying(mountDoc) });
    await rider.update(update);
    await riderDoc.update({ x: mountDoc.x, y: mountDoc.y, elevation: mountDoc.elevation ?? 0, sort: (mountDoc.sort ?? 0) + 1 }, { lastArcRideFollow: true, lastArcForced: true });
    return true;
  },

  /** Take the rider off the mount, optionally moving its token to (x, y). */
  async rideEnd({ summonerUuid, riderTokenUuid = null, mountTokenUuid = null, x = null, y = null }) {
    const riderDoc = riderTokenUuid ? await fromUuid(riderTokenUuid) : null;
    const mountDoc = mountTokenUuid ? await fromUuid(mountTokenUuid) : null;
    const rider = riderDoc?.actor ?? await fromUuid(summonerUuid);
    await endLink(rider, riderDoc, mountDoc, { x, y });
    return true;
  }
};

/**
 * GM side: the rider comes off, by falling. Prone unless already down,
 * and a DC 15 Ride check (Soft Fall) when the rider is still conscious.
 */
async function fallOff(riderDoc, mountDoc, reason) {
  const rider = riderDoc?.actor;
  if (!rider) return;
  await endLink(rider, riderDoc, mountDoc);
  const notes = [reason];
  const conscious = !isDown(rider);
  if (conscious) {
    if (!rider.statuses?.has("prone")) await rider.toggleStatusEffect("prone", { active: true });
    const roll = await rollD20Contested("1d20 + @total", { total: rider.system.skills?.ride?.total ?? 0 }, rider);
    const ok = roll.total >= SOFT_FALL_DC;
    await postD20Roll(roll, { actor: rider, flavor: `<div class="last-arc-attack"><strong>${i18n("LASTARC.RideSoftFall")}</strong> — ${
      game.i18n.localize(LAST_ARC.skills.ride?.label ?? "Ride")} (DC ${SOFT_FALL_DC})${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}<div class="attack-outcome outcome-${ok ? "hit" : "miss"}">${
      i18n(ok ? "LASTARC.RideSoftFallSuccess" : "LASTARC.RideSoftFallFail", { name: rider.name })}</div></div>` });
    return;
  }
  await chat(rider, i18n("LASTARC.RideTitle"), notes);
}

/* -------------------------------------------- */
/*  Mount and dismount                           */
/* -------------------------------------------- */

async function chat(actor, title, notes) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack">${title ? `<strong>${title}</strong>` : ""}${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
  });
}

/** In combat: the normal way (a secondary action) or Fast Mount/Dismount (a minor action and DC 20 Ride). */
async function chooseMode(rider, dismount) {
  if (!inCombat(rider)) return "normal";
  try {
    return await foundry.applications.api.DialogV2.wait({
      window: { title: i18n(dismount ? "LASTARC.RideDismount" : "LASTARC.RideMount") },
      content: `<p>${i18n(dismount ? "LASTARC.RideDismountHint" : "LASTARC.RideMountHint")}</p>`,
      rejectClose: false,
      buttons: [
        { action: "normal", label: i18n(dismount ? "LASTARC.RideDismountNormal" : "LASTARC.RideMountNormal"), default: true },
        { action: "fast", label: i18n(dismount ? "LASTARC.RideDismountFast" : "LASTARC.RideMountFast") }
      ]
    });
  } catch (err) {
    return null;
  }
}

/** Spend the action, roll the fast check, and post the provoking card. @returns {Promise<boolean>} */
async function payForRide(rider, mode, dismount, mountName) {
  if (!inCombat(rider)) return true;
  const category = mode === "fast" ? "minor" : "secondary";
  const label = i18n(dismount ? "LASTARC.RideDismount" : "LASTARC.RideMount");
  if (!(await rider.spendAction(category))) {
    ui.notifications?.warn(i18n("LASTARC.NoActionAvailable", { name: label, category: game.i18n.localize(LAST_ARC.actionCategories[category]) }));
    return false;
  }
  if (mode === "fast") {
    const roll = await rollD20Contested("1d20 + @total", { total: rider.system.skills?.ride?.total ?? 0 }, rider, { zodiac: true });
    const ok = roll.total >= FAST_DC;
    await postD20Roll(roll, { actor: rider, flavor: `<div class="last-arc-attack"><strong>${i18n(dismount ? "LASTARC.RideDismountFast" : "LASTARC.RideMountFast")}</strong> — ${
      game.i18n.localize(LAST_ARC.skills.ride?.label ?? "Ride")} (DC ${FAST_DC})<div class="attack-target">${escape(mountName)}</div><div class="attack-outcome outcome-${ok ? "hit" : "miss"}">${
      i18n(ok ? "LASTARC.RideFastSuccess" : "LASTARC.RideFastFail", { name: rider.name })}</div></div>` });
    if (!ok) return false;
  }
  await promptForActor(rider, i18n(dismount ? "LASTARC.CounterattackReasonDismount" : "LASTARC.CounterattackReasonMount", { name: rider.name, mount: mountName }));
  return true;
}

/** The token to mount: the user's target if it's yours to ride, else your pet. */
async function mountCandidate(rider) {
  const target = Array.from(game.user.targets)[0] ?? null;
  if (target?.actor && target.actor !== rider) return target;
  const { getPet } = await import("./pets.mjs");
  const pet = getPet(rider);
  return pet ? getActorToken(pet) : null;
}

/** Whether this rider may ride that creature: their pet, or one the user controls. */
async function mayRide(rider, mount) {
  const { getPet } = await import("./pets.mjs");
  if (getPet(rider) === mount) return hasTalent(rider, "Tame");
  return mount.isOwner;
}

/** Mount the targeted creature (or your pet), or dismount if already riding. */
export async function toggleRide(rider, { mountToken = null } = {}) {
  if (!rider) return null;
  if (rider.getFlag(SYS(), RIDING_FLAG)) return dismount(rider);
  const riderToken = getActorToken(rider);
  mountToken ??= await mountCandidate(rider);
  if (!mountToken) { ui.notifications?.warn(i18n("LASTARC.RideNeedsMount")); return null; }
  const reason = cannotMountReason(rider, riderToken, mountToken)
    ?? (!(await mayRide(rider, mountToken.actor)) ? i18n("LASTARC.RideNotYours", { name: mountToken.name }) : null);
  if (reason) { ui.notifications?.warn(reason); return null; }
  const mode = await chooseMode(rider, false);
  if (!mode) return null;
  if (!(await payForRide(rider, mode, false, mountToken.name))) return null;
  const ok = await runAsGM("rideStart", { summonerUuid: rider.uuid, riderTokenUuid: riderToken.document.uuid, mountTokenUuid: mountToken.document.uuid });
  if (!ok) return null;
  return chat(rider, i18n("LASTARC.RideTitle"), [i18n("LASTARC.RideMounted", { name: rider.name, mount: mountToken.name })]);
}

/** Dismount into a square next to the mount. */
export async function dismount(rider) {
  const tokens = rideTokens(rider);
  if (!tokens) {
    // The other token is gone (or on another scene): just end the link.
    await runAsGM("rideEnd", { summonerUuid: rider.uuid });
    return chat(rider, i18n("LASTARC.RideTitle"), [i18n("LASTARC.RideDismounted", { name: rider.name, mount: "?" })]);
  }
  const mode = await chooseMode(rider, true);
  if (!mode) return null;
  let spot = null;
  if (canvas?.ready && tokens.rider.parent?.id === canvas.scene?.id) {
    spot = await pickPlacement({ originDoc: tokens.mount, range: 1, width: tokens.rider.width, height: tokens.rider.height, label: rider.name });
    if (!spot) return null;
  }
  if (!(await payForRide(rider, mode, true, tokens.mount.name))) return null;
  await runAsGM("rideEnd", { summonerUuid: rider.uuid, riderTokenUuid: tokens.rider.uuid, mountTokenUuid: tokens.mount.uuid, x: spot?.x ?? null, y: spot?.y ?? null });
  return chat(rider, i18n("LASTARC.RideTitle"), [i18n("LASTARC.RideDismounted", { name: rider.name, mount: tokens.mount.name })]);
}

/** Whether the actor could use the Mount/Dismount button: riding, or owning a pet with Tame, or controlling a target. */
export function canOfferRide(actor) {
  if (!actor || actor.type === "vehicle") return false;
  if (actor.getFlag(SYS(), RIDING_FLAG)) return true;
  if (actor.getFlag(SYS(), "pet") && hasTalent(actor, "Tame")) return true;
  const target = Array.from(game.user?.targets ?? [])[0];
  return !!target?.actor && target.actor !== actor && target.actor.isOwner && sizeIndex(target.actor) > sizeIndex(actor);
}

/* -------------------------------------------- */
/*  Mounted Combat                               */
/* -------------------------------------------- */

/** Whether a wall blocks sight between two tokens' centres. */
function sightBlocked(a, b) {
  try {
    const backend = CONFIG.Canvas?.polygonBackends?.sight;
    if (!backend?.testCollision) return false;
    return !!backend.testCollision(a.center, b.center, { type: "sight", mode: "any" });
  } catch (err) {
    return false;
  }
}

/**
 * Who may use Mounted Combat for `mount`: its rider, or (Wyrmtamer) the
 * owner of a pet dragon within 4 squares and line of sight (6 with
 * Steady Wing).
 * @returns {Actor[]}
 */
async function mountedCombatProtectors(mount) {
  const out = [];
  const rider = mountRider(mount);
  if (rider && hasFeature(rider, "Mounted Combat")) out.push(rider);
  const { petOwner, isDragon } = await import("./pets.mjs");
  const owner = petOwner(mount);
  if (owner && owner !== rider && isDragon(mount) && hasFeature(owner, "Mounted Combat") && hasTalent(owner, "Wyrmtamer")) {
    const range = hasTalent(owner, "Steady Wing") ? 6 : 4;
    const a = getActorToken(owner), b = getActorToken(mount);
    if (a && b && a.document.parent?.id === b.document.parent?.id && squaresBetween(a, b) <= range && !sightBlocked(a, b)) out.push(owner);
  }
  return out;
}

function usedThisTurn(actor) {
  const key = currentTurnKey();
  return !!key && actor.getFlag(SYS(), MOUNTED_COMBAT_TURN_FLAG) === key;
}

/** After an attack roll hits a creature: offer Mounted Combat to whoever can protect it. */
export async function offerMountedCombat(attacker, mount, outcome) {
  if (!mount || !["hit", "critical"].includes(outcome)) return;
  const incoming = mount.getFlag(SYS(), "incomingAttack");
  if (!incoming || incoming.spell) return;
  for (const protector of await mountedCombatProtectors(mount)) {
    if (protector === attacker || usedThisTurn(protector)) continue;
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: protector }),
      content: `<div class="last-arc-attack"><strong>Mounted Combat</strong><div class="attack-note">${
        i18n("LASTARC.MountedCombatCard", { name: escape(protector.name), mount: escape(mount.name), attacker: escape(attacker?.name ?? incoming.attackerName ?? "?"), total: incoming.total })}</div></div>`,
      flags: { [SYS()]: { [MOUNTED_COMBAT_CARD_FLAG]: { key: currentTurnKey(), protectorUuid: protector.uuid, mountUuid: mount.uuid } } }
    });
  }
}

/** Give back what the attack on the mount took (as if it had missed). */
async function undoOnMount(protector, mount, incoming) {
  const d = incoming?.damage;
  if (!d || d.undone) return null;
  const hp = mount.system.resources.hp;
  await onTarget(protector, mount, { actorUpdate: {
    "system.resources.hp.value": Math.min(hp.max, hp.value + (d.hp ?? 0)),
    "system.resources.hp.temp": (hp.temp ?? 0) + (d.temp ?? 0),
    "system.breakGauge.value": Math.max(0, (mount.system.breakGauge?.value ?? 0) - (d.steps ?? 0)),
    [`flags.${SYS()}.incomingAttack.damage`]: { ...d, undone: true, hp: 0, temp: 0, steps: 0 },
    [`flags.${SYS()}.lastDamage.reduced`]: true
  } });
  return d.dealt ?? 0;
}

/**
 * Mounted Combat: a Ride check against the attack on the mount. Beating
 * it treats the attack as if it missed, and undoes its damage.
 */
export async function mountedCombat(protector, mount) {
  if (!protector || !mount || !checkActionLimit(protector, "reaction")) return null;
  if (!(await mountedCombatProtectors(mount)).includes(protector)) {
    ui.notifications?.warn(i18n("LASTARC.MountedCombatOutOfRange", { name: protector.name, mount: mount.name }));
    return null;
  }
  if (usedThisTurn(protector)) { ui.notifications?.warn(i18n("LASTARC.TalentOncePerTurn", { talent: "Mounted Combat", name: protector.name })); return null; }
  const incoming = mount.getFlag(SYS(), "incomingAttack");
  if (!incoming || incoming.spell || (game.combat?.started && incoming.turnKey !== currentTurnKey())) {
    ui.notifications?.warn(i18n("LASTARC.OutcomeNoIncomingAttack"));
    return null;
  }
  const key = currentTurnKey();
  if (key) await protector.setFlag(SYS(), MOUNTED_COMBAT_TURN_FLAG, key);
  const roll = await rollD20Contested("1d20 + @total", { total: protector.system.skills?.ride?.total ?? 0 }, protector, { zodiac: true });
  const success = roll.total >= incoming.total;
  const notes = [];
  if (success) {
    const dealt = await undoOnMount(protector, mount, incoming);
    notes.push(dealt !== null ? i18n("LASTARC.DefenceUndoneDamage", { name: mount.name, dealt }) : i18n("LASTARC.MountedCombatNegated", { mount: mount.name }));
    // Steady Wing: "when you negate an attack against your pet dragon with the Mounted Combat technick, you regain a use of the technick."
    const { petOwner, isDragon } = await import("./pets.mjs");
    if (key && petOwner(mount) === protector && isDragon(mount) && hasTalent(protector, "Steady Wing")) {
      await protector.unsetFlag(SYS(), MOUNTED_COMBAT_TURN_FLAG);
      notes.push(i18n("LASTARC.SteadyWingRegain", { name: protector.name }));
    }
  }
  await postD20Roll(roll, { actor: protector, flavor: `<div class="last-arc-attack"><strong>Mounted Combat</strong> — ${
    game.i18n.localize(LAST_ARC.skills.ride?.label ?? "Ride")}<div class="attack-target">${i18n("LASTARC.MountedCombatFor", { mount: escape(mount.name), attacker: escape(incoming.attackerName ?? "?") })} (${incoming.total})</div><div class="attack-outcome outcome-${success ? "hit" : "miss"}">${
    i18n(success ? "LASTARC.MountedCombatSuccess" : "LASTARC.MountedCombatFail")}</div>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
  return success;
}

/** The Mounted Combat technick's Use button: protect the mount you're riding, else your pet dragon. */
export async function useMountedCombat(technick) {
  const actor = technick.actor;
  const candidates = [ridingMount(actor)];
  const { getPet } = await import("./pets.mjs");
  candidates.push(getPet(actor));
  const mount = candidates.find(m => m && m.getFlag(SYS(), "incomingAttack")) ?? candidates.find(Boolean);
  if (!mount) { ui.notifications?.warn(i18n("LASTARC.MountedCombatNoMount", { name: actor.name })); return false; }
  return !!(await mountedCombat(actor, mount));
}

/* -------------------------------------------- */
/*  Hooks                                        */
/* -------------------------------------------- */

/** Re-prepare the rider so its speeds follow the mount's. */
function refreshRider(mount) {
  const rider = mountRider(mount);
  if (!rider) return;
  rider.reset();
  if (rider.sheet?.rendered) rider.sheet.render();
}

const FALL_STATUSES = ["prone", "unconscious", "dead"];

/** GM side: check whether a change to this actor throws the rider off. */
function checkFall(actor) {
  const tokens = rideTokens(actor);
  if (!tokens) return;
  const { rider: riderDoc, mount: mountDoc } = tokens;
  if (actor.getFlag(SYS(), RIDDEN_FLAG) && actor === mountDoc.actor) {
    if (isDown(actor) || actor.statuses?.has("prone")) {
      return fallOff(riderDoc, mountDoc, i18n("LASTARC.RideMountFalls", { mount: mountDoc.name, name: riderDoc.name }));
    }
  }
  if (actor.getFlag(SYS(), RIDING_FLAG) && actor === riderDoc.actor) {
    if (isDown(actor) || actor.statuses?.has("prone")) {
      return fallOff(riderDoc, mountDoc, i18n("LASTARC.RideRiderFalls", { mount: mountDoc.name, name: riderDoc.name }));
    }
  }
}

/**
 * Checked a moment later, so a heal that catches the creature first
 * (Dragonheart, Divine Intervention) keeps it standing.
 */
function laterCheckFall(actor) {
  setTimeout(() => checkFall(actor), 500);
}

export function registerRidingHooks() {
  // Moving either token moves the other one with it (GM side).
  Hooks.on("updateToken", (tokenDoc, changed, options) => {
    if (!game.user.isActiveGM || options.lastArcRideFollow) return;
    if (!("x" in changed) && !("y" in changed) && !("elevation" in changed)) return;
    const actor = tokenDoc.actor;
    const tokens = rideTokens(actor);
    if (!tokens) return;
    const other = tokens.rider === tokenDoc ? tokens.mount : (tokens.mount === tokenDoc ? tokens.rider : null);
    if (!other || other.parent?.id !== tokenDoc.parent?.id) return;
    const update = {};
    for (const k of ["x", "y", "elevation"]) if ((other[k] ?? 0) !== (tokenDoc[k] ?? 0)) update[k] = tokenDoc[k] ?? 0;
    if (Object.keys(update).length) other.update(update, { lastArcRideFollow: true });
    // "-10 if your mount is actively flying."
    const rider = tokens.rider.actor;
    const flying = activelyFlying(tokens.mount);
    if (rider?.system?.mountFlying !== undefined && rider.system.mountFlying !== flying && "elevation" in changed) rider.update({ "system.mountFlying": flying });
  });

  // A creature that's ridden doesn't take its own turn: it acts on its rider's.
  Hooks.on("updateCombat", (combat, changed) => {
    if (!game.user.isActiveGM || (!("turn" in changed) && !("round" in changed))) return;
    const actor = combat.combatant?.actor;
    const rider = mountRider(actor);
    if (!rider || !combat.combatants.some(c => c.actor === rider || c.actor?.id === rider.id)) return;
    const id = combat.combatant.id;
    setTimeout(() => { if (combat.combatant?.id === id) combat.nextTurn(); }, 250);
  });

  // Falling off, and Unseat (or the toggle) ending the ride.
  Hooks.on("updateActor", (actor, changed) => {
    if (actor.getFlag(SYS(), RIDDEN_FLAG)) refreshRider(actor);
    if (!game.user.isActiveGM) return;
    if (foundry.utils.getProperty(changed, "system.mounted") === false && actor.getFlag(SYS(), RIDING_FLAG)) {
      endLink(actor, null, rideTokens(actor)?.mount ?? null);
      return;
    }
    if (foundry.utils.hasProperty(changed, "system.resources.hp.value") || foundry.utils.hasProperty(changed, "system.breakGauge.value")) laterCheckFall(actor);
  });
  Hooks.on("createActiveEffect", (effect) => {
    const actor = effect.parent;
    if (actor?.documentName !== "Actor") return;
    if (actor.getFlag(SYS(), RIDDEN_FLAG)) refreshRider(actor);
    if (game.user.isActiveGM && FALL_STATUSES.some(s => effect.statuses?.has(s))) laterCheckFall(actor);
  });
  Hooks.on("deleteActiveEffect", (effect) => {
    const actor = effect.parent;
    if (actor?.documentName === "Actor" && actor.getFlag(SYS(), RIDDEN_FLAG)) refreshRider(actor);
  });
  // A token deleted from the scene ends its ride.
  Hooks.on("deleteToken", (tokenDoc) => {
    if (!game.user.isActiveGM) return;
    const actor = tokenDoc.actor;
    const link = actor?.getFlag(SYS(), RIDING_FLAG) ?? actor?.getFlag(SYS(), RIDDEN_FLAG);
    if (!link || (link.rider !== tokenDoc.uuid && link.mount !== tokenDoc.uuid)) return;
    const riderDoc = link.rider === tokenDoc.uuid ? tokenDoc : tokenFrom(link.rider);
    const mountDoc = link.mount === tokenDoc.uuid ? tokenDoc : tokenFrom(link.mount);
    endLink(riderDoc?.actor ?? null, null, mountDoc);
  });
  // Riders prepared before the scenes were ready take their mount's speed now.
  Hooks.once("ready", () => {
    for (const actor of game.actors.filter(a => a.getFlag(SYS(), RIDING_FLAG))) actor.reset();
  });

  // Mount / Dismount on the Token HUD.
  Hooks.on("renderTokenHUD", (hud, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    const actor = hud.object?.actor;
    if (!root || !actor?.isOwner || !canOfferRide(actor)) return;
    const column = root.querySelector(".col.left") ?? root.querySelector(".col.right");
    if (!column) return;
    const riding = !!actor.getFlag(SYS(), RIDING_FLAG);
    const button = document.createElement("button");
    button.type = "button";
    button.classList.add("control-icon", "last-arc-hud-button");
    button.dataset.tooltip = i18n(riding ? "LASTARC.RideDismount" : "LASTARC.RideMount");
    button.innerHTML = `<i class="fa-solid ${riding ? "fa-person-walking-arrow-right" : "fa-horse"}"></i>`;
    button.addEventListener("click", (event) => { event.preventDefault(); toggleRide(actor); });
    column.append(button);
  });

  // "Mounted Combat" buttons for the rider (or the dragon's owner).
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const data = message.getFlag(SYS(), MOUNTED_COMBAT_CARD_FLAG);
    if (!data || data.key !== currentTurnKey()) return;
    const protector = fromUuidSync(data.protectorUuid);
    const mount = fromUuidSync(data.mountUuid);
    if (!protector?.isOwner || !mount) return;
    const content = html.querySelector?.(".message-content") ?? html;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "last-arc-reroll-button last-arc-counterattack-button";
    button.textContent = i18n("LASTARC.MountedCombatButton", { mount: mount.name });
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      await mountedCombat(protector, mount);
    });
    content?.appendChild?.(button);
  });
}
