/**
 * High Arcana a character has learned (Chapter 8, p.155; Chapter 12).
 *
 * The Archmage, Bishop, Druid, Necromancer, Summoner and Warlock tables
 * read "High Arcana" at levels 6 to 10: "learn one High Arcana of their
 * choice". A character can use only the ones they've learned, one per
 * "High Arcana" row unlocked on their advanced class(es). The picks are
 * kept on the character (flag `highArcanaLearned`) and changed with the
 * High Arcana button on the Classes tab.
 *
 * NPCs and beasts aren't limited: their stat blocks list the High Arcana
 * they use, and the spell's own "available" toggles on the item sheet
 * already say which ones fit the spell.
 */

import { LAST_ARC } from "./config.mjs";
import { featureRank } from "./gear-rules.mjs";

const SYS = () => game.system.id;
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
export const LEARNED_FLAG = "highArcanaLearned";

/** Whether this actor's High Arcana are limited to what it learned. */
function limited(actor) {
  return actor?.type === "character";
}

/** How many High Arcana the character may know: one per unlocked "High Arcana" row. */
export function highArcanaSlots(actor) {
  return featureRank(actor, "High Arcana");
}

/** The High Arcana keys the actor can use. */
export function learnedHighArcana(actor) {
  const all = Object.keys(LAST_ARC.highArcana);
  if (!limited(actor)) return all;
  const picked = actor.getFlag(SYS(), LEARNED_FLAG) ?? [];
  return picked.filter(k => all.includes(k)).slice(0, highArcanaSlots(actor));
}

/** Whether the actor can apply this High Arcana. */
export function canUseHighArcana(actor, key) {
  return learnedHighArcana(actor).includes(key);
}

/**
 * Pick which High Arcana the character knows (up to its slots).
 * @returns {Promise<string[]|null>} the chosen keys, or null when cancelled
 */
export async function pickHighArcana(actor) {
  const slots = highArcanaSlots(actor);
  if (slots <= 0) {
    ui.notifications?.warn(i18n("LASTARC.HighArcanaNoSlots", { name: actor.name }));
    return null;
  }
  const current = learnedHighArcana(actor);
  const boxes = Object.entries(LAST_ARC.highArcana).map(([key, h]) =>
    `<label style="display:block"><input type="checkbox" name="ha" value="${key}" ${current.includes(key) ? "checked" : ""}> ${i18n(h.label)}</label>`).join("");
  let keys;
  try {
    keys = await foundry.applications.api.DialogV2.prompt({
      window: { title: i18n("LASTARC.HighArcanaPickTitle") },
      content: `<p>${i18n("LASTARC.HighArcanaPick", { slots })}</p>${boxes}`,
      ok: { callback: (event, button) => Array.from(button.form.querySelectorAll('input[name="ha"]:checked')).map(i => i.value) }
    });
  } catch (err) {
    return null;
  }
  if (!Array.isArray(keys)) return null;
  if (keys.length > slots) {
    ui.notifications?.warn(i18n("LASTARC.HighArcanaTooMany", { slots }));
    return null;
  }
  return keys;
}

/** Save the picks, and switch off any spell toggle for a High Arcana no longer known. */
export async function setLearnedHighArcana(actor, keys) {
  await actor.setFlag(SYS(), LEARNED_FLAG, keys);
  const updates = [];
  for (const spell of actor.items.filter(i => i.type === "spell")) {
    const active = Object.entries(spell.system.highArcanaActive ?? {}).filter(([k, on]) => on && !keys.includes(k));
    if (active.length) updates.push({ _id: spell.id, ...Object.fromEntries(active.map(([k]) => [`system.highArcanaActive.${k}`, false])) });
  }
  if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
}
