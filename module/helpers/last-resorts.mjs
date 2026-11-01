/**
 * Last Resorts (Chapter 17, p.364-372) — an optional rule (see
 * helpers/optional-rules.mjs).
 *
 * Learning: "Once a character reaches 5th level they may learn a last
 * resort... find the appropriate relic that corresponds with a talent
 * tree in which they have at least 1 talent, studying the relic for a
 * number of hours equal to 8 - Int modifier (minimum 1)." A second at
 * 10th level, a third and final at 15th. At the limit, studying a relic
 * may replace one already known. "Once a relic is used to learn a last
 * resort, its power is lost forever" — the relic is used up.
 *
 * Using: "A character may only use a single last resort per day, even if
 * they know multiple last resorts, and only while they are at 1/4 their
 * maximum HP or less." The day's use is an actor flag that a full day's
 * rest clears (LastArcActor#restAndRecover). Phenomena (Devotee) lets an
 * ally use one "regardless of their current HP", so the HP check asks to
 * confirm rather than refusing outright.
 */

import { LAST_ARC } from "./config.mjs";
import { optionalRuleEnabled } from "./optional-rules.mjs";
import { rollExplodingDamage, playItemAnimation } from "../dice.mjs";

export const LAST_RESORT_USED_FLAG = "lastResortUsedToday";

const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));

/** How many Last Resorts a character of this level may know (p.364). */
export function maxLastResorts(level) {
  if (level >= 15) return 3;
  if (level >= 10) return 2;
  if (level >= 5) return 1;
  return 0;
}

/** The damage formula for this Last Resort at the user's level (blank tiers fall back). */
export function lastResortFormula(item, level) {
  const d = item.system.damage ?? {};
  if (level >= 15 && d.level15) return d.level15;
  if (level >= 10 && d.level10) return d.level10;
  return d.base ?? "";
}

async function confirm(title, content) {
  try {
    return await foundry.applications.api.DialogV2.confirm({ window: { title }, content: `<p>${content}</p>` });
  } catch (err) {
    return false;
  }
}

/** Find the Last Resort item a relic teaches: world Items first, then Item compendiums. */
async function findLastResortSource(name) {
  const worldItem = game.items.find(i => i.type === "lastResort" && i.name === name);
  if (worldItem) return worldItem;
  for (const pack of game.packs.filter(p => p.documentName === "Item")) {
    const entry = pack.index.find(e => e.name === name && (!e.type || e.type === "lastResort"));
    if (entry) {
      const doc = await pack.getDocument(entry._id);
      if (doc?.type === "lastResort") return doc;
    }
  }
  return null;
}

/**
 * Study a Relic to learn (or swap in) its Last Resort.
 * @param {Item} relic  A Gear item with category "relic".
 */
export async function studyRelic(relic) {
  const actor = relic.actor;
  if (!actor) return;
  if (!optionalRuleEnabled("lastResorts")) {
    ui.notifications?.warn(game.i18n.localize("LASTARC.OptionalRuleOff"));
    return;
  }

  const name = relic.system.relic?.lastResort;
  const tree = relic.system.relic?.talentTree ?? "";
  if (!name) {
    ui.notifications?.warn(game.i18n.format("LASTARC.RelicNotConfigured", { name: relic.name }));
    return;
  }

  const level = actor.system.details?.level ?? 1;
  const max = maxLastResorts(level);
  if (max === 0) {
    ui.notifications?.warn(game.i18n.localize("LASTARC.LastResortTooLow"));
    return;
  }

  const known = actor.items.filter(i => i.type === "lastResort");
  if (known.some(i => i.name === name)) {
    ui.notifications?.warn(game.i18n.format("LASTARC.LastResortAlreadyKnown", { name }));
    return;
  }

  // "a talent tree in which they have at least 1 talent". Advanced Class
  // talents are filed as "<Class> - <Tree>" (create-advanced-classes.js),
  // so the tree name may also be the part after the dash.
  if (tree) {
    const wanted = tree.trim().toLowerCase();
    const hasTalent = actor.items.some(i => {
      if (i.type !== "talent") return false;
      const own = (i.system.talentTree ?? "").trim().toLowerCase();
      return own === wanted || own.endsWith(` - ${wanted}`);
    });
    if (!hasTalent) {
      const ok = await confirm(relic.name, game.i18n.format("LASTARC.RelicNoTalentConfirm", { tree: escape(tree) }));
      if (!ok) return;
    }
  }

  let replace = null;
  if (known.length >= max) {
    const options = known.map(i => `<option value="${i.id}">${escape(i.name)}</option>`).join("");
    try {
      const id = await foundry.applications.api.DialogV2.prompt({
        window: { title: relic.name },
        content: `<p>${game.i18n.format("LASTARC.LastResortReplacePrompt", { max, name: escape(name) })}</p>
          <select name="replace">${options}</select>`,
        ok: {
          label: game.i18n.localize("LASTARC.LastResortReplace"),
          callback: (evt, button) => button.form.elements.replace.value
        }
      });
      replace = actor.items.get(id) ?? null;
    } catch (err) {
      return;
    }
    if (!replace) return;
  }

  const source = await findLastResortSource(name);
  if (!source) {
    ui.notifications?.warn(game.i18n.format("LASTARC.LastResortNotFound", { name }));
    return;
  }

  const data = source.toObject();
  delete data._id;
  await actor.createEmbeddedDocuments("Item", [data]);
  if (replace) await replace.delete();

  const remaining = (relic.system.quantity ?? 1) - 1;
  if (remaining > 0) await relic.update({ "system.quantity": remaining });
  else await relic.delete();

  const hours = Math.max(1, 8 - (actor.system.attributes?.int?.mod ?? 0));
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${escape(relic.name)}</strong>`
      + `<div class="attack-note">${game.i18n.format("LASTARC.RelicStudied", { actor: escape(actor.name), name: escape(name), hours })}</div>`
      + (replace ? `<div class="attack-note">${game.i18n.format("LASTARC.LastResortReplaced", { name: escape(replace.name) })}</div>` : "")
      + `</div>`
  });
}

/**
 * Use a Last Resort: once per day, only at 1/4 max HP or less, spending
 * its action, then posting its description and rolling its damage (if
 * it has any) for the user's level.
 * @param {Item} item  A "lastResort" item on an actor.
 */
export async function useLastResort(item) {
  const actor = item.actor;
  if (!actor) return false;
  if (!optionalRuleEnabled("lastResorts")) {
    ui.notifications?.warn(game.i18n.localize("LASTARC.OptionalRuleOff"));
    return false;
  }

  if (actor.getFlag(game.system.id, LAST_RESORT_USED_FLAG)) {
    ui.notifications?.warn(game.i18n.localize("LASTARC.LastResortUsedToday"));
    return false;
  }

  const hp = actor.system.resources?.hp ?? { value: 0, max: 0 };
  if (hp.value > Math.floor(hp.max / 4)) {
    const ok = await confirm(item.name, game.i18n.format("LASTARC.LastResortHpConfirm", {
      value: hp.value, threshold: Math.floor(hp.max / 4)
    }));
    if (!ok) return false;
  }

  const actionType = item.system.actionType;
  if (actionType !== "passive" && actionType !== "reaction") {
    const spent = await actor.spendAction(actionType);
    if (!spent) {
      ui.notifications?.warn(game.i18n.format("LASTARC.NoActionAvailable", {
        name: item.name,
        category: game.i18n.localize(LAST_ARC.actionCategories[actionType] ?? actionType)
      }));
      return false;
    }
  }

  await actor.setFlag(game.system.id, LAST_RESORT_USED_FLAG, true);

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${escape(item.name)}</strong> — ${
      game.i18n.localize("LASTARC.LastResortActivated")
    }${item.system.description ? `<div class="attack-note">${item.system.description}</div>` : ""}</div>`
  });

  const level = actor.system.details?.level ?? 1;
  const formula = lastResortFormula(item, level);
  if (formula) {
    const typeKey = item.system.damage?.type;
    const typeLabel = typeKey && LAST_ARC.damageTypes?.[typeKey] ? game.i18n.localize(LAST_ARC.damageTypes[typeKey]) : (typeKey ?? "");
    const flavor = game.i18n.format("LASTARC.LastResortDamage", { name: item.name, type: typeLabel }).replace(/\s+/g, " ");
    const { roll, total } = await rollExplodingDamage(formula, {}, {
      explodeExtraDice: item.system.damage?.explodeExtraDice ?? 1,
      actor,
      flavor
    });
    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor }),
      flavor: total !== roll.total ? `${flavor} (${game.i18n.format("LASTARC.LastResortTotalWithExplosions", { total })})` : flavor
    });
  }

  await playItemAnimation(item, Array.from(game.user.targets)[0] ?? null);
  return true;
}
