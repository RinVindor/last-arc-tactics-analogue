/**
 * Crafting and repairing items with Alchemy or Smithing (Chapter 5,
 * p.63 and p.74), from the item's own crafting recipe (its skill, DC
 * and up to 3 materials, set on the item sheet).
 *
 * Craft Item: "Crafting an item requires components worth half its
 * market cost in gold, in addition to any resource items listed by the
 * item's crafting DC... Should you fail to meet the crafting DC, all
 * components are lost and the item is not crafted. If you fail to meet
 * the crafting DC by 10 or more, the alchemical components explode,
 * dealing 3d6 unaspected damage to the crafter and all adjacent squares."
 *
 * Repair Item: "an Alchemy [Smithing] check against the item's initial
 * DC, applying its condition penalties to the check. Upon success, the
 * item moves to the top of the Break Gauge. However, should you fail,
 * the item is moved -1 step on the Break Gauge, as well as an additional
 * step for every 5 points by which your check failed."
 *
 * Time: "8 days, -1 day for every 5 points by which you beat the crafting
 * DC (minimum 1). However, repairing an item or crafting consumables,
 * ammunition, or resource items takes 1d8 hours, -1 hour for every 5
 * points by which you beat the DC." Taking 10 doubles it.
 *
 * The crafter is the character that owns the item, or else the user's
 * selected token or assigned character, so a recipe can be crafted
 * straight from a compendium entry. Gold comes out of the crafter's
 * "gp" currency when the world has one; otherwise the card asks the GM
 * to take it off by hand.
 */

import { untrainedRefusal, askTakeOption } from "./skill-rules.mjs";
import { slugKey, itemKey } from "./item-keys.mjs";
import { LAST_ARC } from "./config.mjs";
import { rollD20Contested } from "../dice.mjs";

const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/** Consumables, ammunition and resource items take hours, not days. */
const QUICK_GEAR = new Set(["potion", "poison", "scroll", "score"]);

/** Whether the item is a consumable, ammunition or resource item. */
export function isQuickCraft(item) {
  if (["ammunition", "material"].includes(item?.type)) return true;
  return item?.type === "gear" && QUICK_GEAR.has(item.system?.category);
}

/** The character doing the work: the item's owner, else the user's selected token or character. */
export function crafterFor(item) {
  const owner = item?.actor;
  if (owner?.type === "character" && owner.isOwner) return owner;
  return canvas?.tokens?.controlled?.find(t => t.actor?.isOwner)?.actor ?? game.user.character ?? null;
}

/** The recipe's materials, as [{name, quantity}]. */
export function recipeMaterials(item) {
  const c = item?.system?.crafting ?? {};
  return [c.material1, c.material2, c.material3].filter(m => m?.name?.trim()).map(m => ({ name: m.name.trim(), quantity: Number(m.quantity) || 1 }));
}

/** The crafter's stacks of a material, matched by name or rules key. */
function stacksOf(actor, name) {
  const key = slugKey(name);
  return actor.items.filter(i => (itemKey(i) === key || slugKey(i.name) === key) && Number.isFinite(i.system?.quantity));
}

/** The materials the crafter is short of: [{name, need, have}]. */
export function missingMaterials(actor, materials) {
  return materials.map(m => ({ name: m.name, need: m.quantity, have: stacksOf(actor, m.name).reduce((a, i) => a + i.system.quantity, 0) }))
    .filter(m => m.have < m.need);
}

/** Use up the recipe's materials from the crafter's stacks. */
async function consumeMaterials(actor, materials) {
  for (const m of materials) {
    let left = m.quantity;
    for (const stack of stacksOf(actor, m.name)) {
      if (left <= 0) break;
      const take = Math.min(left, stack.system.quantity);
      left -= take;
      if (stack.system.quantity - take <= 0) await stack.delete();
      else await stack.update({ "system.quantity": stack.system.quantity - take });
    }
  }
}

/** The crafter's gold, or null when the world has no "gp" currency. */
function goldOf(actor) {
  const gp = actor.system?.currency?.personal?.gp;
  return Number.isFinite(gp) ? gp : null;
}

/** Roll (or take) the check. @returns {Promise<{roll: Roll, total: number}>} */
async function craftRoll(actor, skill, take, penalty) {
  const total = (actor.system.skills?.[skill]?.total ?? 0) + penalty;
  const roll = take
    ? await new Roll(`${take} + @total`, { total }).evaluate()
    : await rollD20Contested("1d20 + @total", { total }, actor);
  return roll;
}

/** How long it took. */
async function timeTaken(quick, margin, take) {
  const off = Math.max(0, Math.floor(margin / 5));
  let amount;
  let unit;
  if (quick) {
    const d8 = await new Roll("1d8").evaluate();
    amount = Math.max(1, d8.total - off);
    unit = "Hours";
  } else {
    amount = Math.max(1, 8 - off);
    unit = "Days";
  }
  if (take) amount *= 2;
  return i18n(`LASTARC.Craft${unit}`, { n: amount });
}

/** Refusal shared by Craft and Repair, or null. */
function refusal(actor, item) {
  const c = item.system?.crafting ?? {};
  if (!c.skill || !Number.isFinite(c.dc)) return i18n("LASTARC.CraftNoRecipe", { item: item.name });
  if (!actor) return i18n("LASTARC.CraftNoCrafter");
  return untrainedRefusal(actor, c.skill, !!actor.system?.skills?.[c.skill]?.trained);
}

/** Post a crafting result card. */
async function card(actor, roll, title, lines, success) {
  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `<div class="last-arc-attack"><strong>${escape(title)}</strong><div class="attack-outcome outcome-${success ? "hit" : "miss"}">${lines[0]}</div>${
      lines.slice(1).map(l => `<div class="attack-note">${l}</div>`).join("")}</div>`
  });
}

/**
 * Craft a new copy of an item from its recipe.
 * @param {Item} item
 * @returns {Promise<boolean>}
 */
export async function craftItem(item) {
  const actor = crafterFor(item);
  const refused = refusal(actor, item);
  if (refused) { ui.notifications?.warn(refused); return false; }
  const { skill, dc } = item.system.crafting;
  const materials = recipeMaterials(item);
  const missing = missingMaterials(actor, materials);
  if (missing.length) {
    ui.notifications?.warn(i18n("LASTARC.CraftMissing", { name: actor.name, list: missing.map(m => `${m.name} ${m.have}/${m.need}`).join(", ") }));
    return false;
  }
  const cost = Math.ceil((Number(item.system.price) || 0) / 2);
  const gold = goldOf(actor);
  if (gold !== null && gold < cost) {
    ui.notifications?.warn(i18n("LASTARC.CraftNoGold", { name: actor.name, cost, gold }));
    return false;
  }
  const skillLabel = i18n(LAST_ARC.skills[skill]?.label ?? skill);
  const take = await askTakeOption(actor, skill, `${i18n("LASTARC.CraftTitle", { item: item.name })} (${skillLabel})`);
  if (take === null) return false;

  // The components are spent whether it works or not.
  await consumeMaterials(actor, materials);
  if (gold !== null && cost) await actor.update({ "system.currency.personal.gp": gold - cost });

  const roll = await craftRoll(actor, skill, take, 0);
  const margin = roll.total - dc;
  const success = margin >= 0;
  const lines = [i18n(success ? "LASTARC.CraftSuccess" : "LASTARC.CraftFail", { name: escape(actor.name), item: escape(item.name), total: roll.total, dc })];
  const spent = [cost ? `${cost} gp` : null, ...materials.map(m => `${m.name} x${m.quantity}`)].filter(Boolean).join(", ");
  if (spent) lines.push(i18n("LASTARC.CraftSpent", { list: escape(spent) }));
  if (gold === null && cost) lines.push(i18n("LASTARC.CraftGoldByHand", { cost }));
  if (success) {
    const data = item.toObject();
    delete data._id;
    if (data.system?.breakGauge) data.system.breakGauge.value = 0;
    if ("equipped" in (data.system ?? {})) data.system.equipped = false;
    await actor.createEmbeddedDocuments("Item", [data]);
    lines.push(i18n("LASTARC.CraftTime", { time: await timeTaken(isQuickCraft(item), margin, take) }));
  } else if (skill === "alchemy" && margin <= -10) {
    // The components explode.
    const blast = await new Roll("3d6").evaluate();
    const result = await actor.applyDamage(blast.total, { damageType: "unaspected" });
    lines.push(i18n("LASTARC.CraftExplode", { name: escape(actor.name), total: blast.total, dealt: result?.damageDealt ?? blast.total }));
  }
  if (take) lines.push(i18n("LASTARC.TakeN", { n: take }));
  await card(actor, roll, i18n("LASTARC.CraftTitle", { item: item.name }), lines, success);
  return success;
}

/**
 * Repair a damaged item against its recipe's DC.
 * @param {Item} item  An owned item with Break Gauge steps.
 * @returns {Promise<boolean>}
 */
export async function repairItem(item) {
  const actor = crafterFor(item);
  const refused = refusal(actor, item);
  if (refused) { ui.notifications?.warn(refused); return false; }
  const steps = item.system?.breakGauge?.value ?? 0;
  if (!item.actor || steps <= 0) { ui.notifications?.warn(i18n("LASTARC.RepairNotDamaged", { item: item.name })); return false; }
  if (!item.isOwner) { ui.notifications?.warn(i18n("LASTARC.RepairNoPermission", { item: item.name })); return false; }
  const { skill, dc } = item.system.crafting;
  const penalty = (LAST_ARC.breakGauge[steps] ?? LAST_ARC.breakGauge[0]).penalty ?? 0;
  const skillLabel = i18n(LAST_ARC.skills[skill]?.label ?? skill);
  const take = await askTakeOption(actor, skill, `${i18n("LASTARC.RepairTitle", { item: item.name })} (${skillLabel})`);
  if (take === null) return false;

  const roll = await craftRoll(actor, skill, take, penalty);
  const margin = roll.total - dc;
  const success = margin >= 0;
  const lines = [];
  if (success) {
    await item.update({ "system.breakGauge.value": 0 });
    lines.push(i18n("LASTARC.RepairSuccess", { name: escape(actor.name), item: escape(item.name), total: roll.total, dc }));
    lines.push(i18n("LASTARC.CraftTime", { time: await timeTaken(true, margin, take) }));
  } else {
    const worse = 1 + Math.floor(-margin / 5);
    const next = Math.min(5, steps + worse);
    await item.update({ "system.breakGauge.value": next });
    lines.push(i18n("LASTARC.RepairFail", { name: escape(actor.name), item: escape(item.name), total: roll.total, dc, steps: next - steps }));
  }
  if (penalty) lines.push(i18n("LASTARC.RepairPenalty", { penalty }));
  if (take) lines.push(i18n("LASTARC.TakeN", { n: take }));
  await card(actor, roll, i18n("LASTARC.RepairTitle", { item: item.name }), lines, success);
  return success;
}
