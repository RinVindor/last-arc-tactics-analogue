/**
 * Temporary HP (Chapter 10, p.164): "Temporary HP does not stack but
 * uses the highest value." Every grant that lasts for a while (Seraph's
 * Pact, Spelleater, Prayer, gear) goes through here: a grant only raises
 * the pool when it is higher than what's there, and remembers how much it
 * added under a flag, so that when it runs out only that much comes off
 * again (anything already spent stays spent).
 */

const SYS = () => game.system.id;

/**
 * The update that grants temporary HP, or null when the actor already has
 * as much or more. For callers that send the update another way (a GM
 * relay such as talent-marks.mjs#onTarget).
 * @param {Actor} actor
 * @param {number} amount
 * @param {string|null} [flagKey]  Where to remember the grant, to expire it later.
 * @param {object} [extra]         More data stored with the grant.
 * @returns {{update: object, before: number, amount: number}|null}
 */
export function tempHpUpdate(actor, amount, flagKey = null, extra = {}) {
  amount = Math.max(0, Math.floor(Number(amount) || 0));
  const before = actor?.system?.resources?.hp?.temp ?? 0;
  if (!amount || amount <= before) return null;
  const update = { "system.resources.hp.temp": amount };
  if (flagKey) update[`flags.${SYS()}.${flagKey}`] = { ...extra, amount: amount - before };
  return { update, before, amount };
}

/**
 * Grant temporary HP to an actor this client can update.
 * @returns {Promise<{granted: boolean, before: number, amount: number}>}
 */
export async function grantTempHp(actor, amount, flagKey = null, extra = {}) {
  const grant = tempHpUpdate(actor, amount, flagKey, extra);
  const before = actor?.system?.resources?.hp?.temp ?? 0;
  if (!grant) return { granted: false, before, amount: Math.max(0, Math.floor(Number(amount) || 0)) };
  await actor.update(grant.update);
  return { granted: true, before, amount: grant.amount };
}

/** A grant runs out: take off what it added (never below 0) and forget it. */
export async function expireTempHp(actor, flagKey) {
  const grant = actor?.getFlag(SYS(), flagKey);
  if (!grant) return false;
  const temp = actor.system.resources?.hp?.temp ?? 0;
  await actor.update({ "system.resources.hp.temp": Math.max(0, temp - (Number(grant.amount) || 0)) });
  await actor.unsetFlag(SYS(), flagKey);
  return true;
}
