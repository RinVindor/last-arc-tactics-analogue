/**
 * Aetheryte Shards (Chapter 17, p.362-363) — an optional rule (see
 * helpers/optional-rules.mjs). Three kinds of shard, each in five tiers
 * (Viridescent, Azureous, Purpurean, Ocherous, Damask):
 *
 *  - Stellar: the item's skill check/attack roll bonus, +1 to +5 —
 *    automated for weapons (attack roll) and instruments (Perform).
 *  - Solar: a weapon's damage bonus, +1 to +5. The first one also
 *    removes any existing -1 damage penalty.
 *  - Lunar: +2 DR to armour whose current DR sits in the shard's
 *    bracket, never past the category maximum (Light 12, Heavy 15,
 *    Mystic 10).
 *
 * "This does not stack with existing +1 bonuses" — so a Stellar/Solar
 * infusion sets the item's bonus to the higher of the infusion and its
 * own bonus (a socketed Material's, or an instrument's Perform Bonus),
 * and each tier after the first needs the bonus to be exactly one below
 * it ("Increases the +1 ... bonus on an item to a +2").
 *
 * Infusing is an Alchemy check against the shard's DC; the shard is used
 * up whether it succeeds or not.
 */

import { optionalRuleEnabled } from "./optional-rules.mjs";
import { rollLastArcCheck } from "../dice.mjs";

export const LUNAR_DR_CAPS = { light: 12, heavy: 15, mystic: 10 };

// Lunar Shard tier -> the armour DR range it can be infused into.
const LUNAR_BRACKETS = { 1: [0, 2], 2: [3, 5], 3: [6, 8], 4: [9, 11], 5: [12, 14] };

const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));

/**
 * Fold an item's shard infusions into its derived bonuses. Called from
 * LastArcItem#prepareDerivedData after the Material bonuses are set, for
 * weapons, armour and instruments. With the optional rule off the
 * derived totals just equal the item's own bonuses.
 * @param {Item} item
 */
export function applyInfusionBonuses(item) {
  const system = item.system;
  const infusion = optionalRuleEnabled("aetheryteShards") ? (system.infusion ?? {}) : {};
  const stellar = infusion.stellar ?? 0;
  const solar = infusion.solar ?? 0;
  const lunar = infusion.lunar ?? 0;

  if (item.type === "weapon") {
    // The weapon's own Atk Bonus is the "existing bonus" a Stellar shard
    // doesn't stack with; a socketed Material's bonus adds on top.
    const own = system.attackBonus ?? 0;
    const dmg = system.materialDamageBonus ?? 0;
    system.totalAtkBonus = (stellar > 0 ? Math.max(own, stellar) : own) + (system.materialAtkBonus ?? 0);
    system.totalDamageBonus = solar > 0 ? Math.max(dmg, solar) : dmg;
  }

  if (item.type === "instrument") {
    const perform = system.performBonus ?? 0;
    system.totalPerformBonus = stellar > 0 ? Math.max(perform, stellar) : perform;
  }

  if (item.type === "armor") {
    const cap = LUNAR_DR_CAPS[system.category];
    const baseDR = (system.damageReduction ?? 0) + (system.materialDrBonus ?? 0);
    system.shardDrBonus = (lunar > 0 && cap !== undefined)
      ? Math.max(0, Math.min(2 * lunar, cap - baseDR))
      : 0;
  }
}

/** The bonus a Stellar/Solar shard of the next tier would raise, or the armour's DR for Lunar. */
function currentValue(kind, target) {
  const s = target.system;
  if (kind === "stellar") return target.type === "weapon" ? (s.totalAtkBonus ?? 0) : (s.totalPerformBonus ?? 0);
  if (kind === "solar") return s.totalDamageBonus ?? 0;
  return (s.damageReduction ?? 0) + (s.materialDrBonus ?? 0) + (s.shardDrBonus ?? 0);
}

/**
 * Why `shard` can't be infused into `target`, or null if it can.
 * @returns {string|null}
 */
export function infusionBlocker(shard, target) {
  const { kind, tier } = shard.system.shard ?? {};
  const value = currentValue(kind, target);

  if (kind === "stellar" && !["weapon", "instrument"].includes(target.type)) {
    return game.i18n.localize("LASTARC.ShardWrongItemStellar");
  }
  if (kind === "solar" && target.type !== "weapon") {
    return game.i18n.localize("LASTARC.ShardWrongItemSolar");
  }
  if (kind === "lunar") {
    const cap = LUNAR_DR_CAPS[target.system.category];
    if (target.type !== "armor" || cap === undefined) return game.i18n.localize("LASTARC.ShardWrongItemLunar");
    const [lo, hi] = LUNAR_BRACKETS[tier] ?? [0, -1];
    if (value < lo || value > hi) return game.i18n.format("LASTARC.ShardWrongBracket", { dr: value, lo, hi });
    if (value >= cap) return game.i18n.format("LASTARC.ShardAtCap", { cap });
    return null;
  }

  if (tier === 1 && value >= 1) return game.i18n.format("LASTARC.ShardNoStack", { value });
  if (tier > 1 && value !== tier - 1) return game.i18n.format("LASTARC.ShardWrongTier", { needed: tier - 1, value });
  return null;
}

/**
 * Infuse a shard the actor carries into one of their items: pick the
 * item, roll Alchemy against the shard's DC, apply the infusion on a
 * success, and use the shard up either way.
 * @param {Item} shard  A Gear item with category "aetheryteShard".
 */
export async function infuseShard(shard) {
  const actor = shard.actor;
  if (!actor) return;
  if (!optionalRuleEnabled("aetheryteShards")) {
    ui.notifications?.warn(game.i18n.localize("LASTARC.OptionalRuleOff"));
    return;
  }
  const { kind, tier, infusionDC } = shard.system.shard ?? {};
  if (!kind || !tier) {
    ui.notifications?.warn(game.i18n.format("LASTARC.ShardNotConfigured", { name: shard.name }));
    return;
  }

  const candidates = actor.items.filter(i => ["weapon", "armor", "instrument"].includes(i.type));
  const options = candidates.map(i => {
    const blocker = infusionBlocker(shard, i);
    return `<option value="${i.id}" ${blocker ? "disabled" : ""}>${escape(i.name)}${blocker ? ` — ${escape(blocker)}` : ""}</option>`;
  });
  if (!candidates.some(i => !infusionBlocker(shard, i))) {
    ui.notifications?.warn(game.i18n.format("LASTARC.ShardNoTargets", { name: shard.name }));
    return;
  }

  let targetId;
  try {
    targetId = await foundry.applications.api.DialogV2.prompt({
      window: { title: game.i18n.format("LASTARC.ShardInfuseTitle", { name: shard.name }) },
      content: `<p>${game.i18n.format("LASTARC.ShardInfusePrompt", { dc: infusionDC })}</p>
        <select name="target">${options.join("")}</select>`,
      ok: {
        label: game.i18n.localize("LASTARC.ShardInfuse"),
        callback: (evt, button) => button.form.elements.target.value
      }
    });
  } catch (err) {
    return;
  }
  const target = actor.items.get(targetId);
  if (!target || infusionBlocker(shard, target)) return;

  const roll = await rollLastArcCheck({
    actor,
    parts: ["@total"],
    data: { total: actor.system.skills.alchemy?.total ?? 0 },
    flavor: game.i18n.format("LASTARC.ShardInfuseFlavor", { shard: shard.name, item: target.name, dc: infusionDC }),
    misfortuneApplies: true
  });
  const success = roll.total >= infusionDC;

  if (success) {
    const current = target.system.infusion?.[kind] ?? 0;
    const next = kind === "lunar" ? current + 1 : tier;
    await target.update({ [`system.infusion.${kind}`]: Math.min(5, next) });
  }

  const remaining = (shard.system.quantity ?? 1) - 1;
  if (remaining > 0) await shard.update({ "system.quantity": remaining });
  else await shard.delete();

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${escape(shard.name)}</strong>`
      + `<div class="attack-outcome ${success ? "outcome-hit" : "outcome-miss"}">${
        game.i18n.format(success ? "LASTARC.ShardInfuseSuccess" : "LASTARC.ShardInfuseFailure", { item: escape(target.name) })
      }</div></div>`
  });
}

export const SHARD_KINDS = {
  stellar: "LASTARC.ShardStellar",
  solar: "LASTARC.ShardSolar",
  lunar: "LASTARC.ShardLunar"
};
