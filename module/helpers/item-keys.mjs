/**
 * Stable item keys. The rules code looks talents, technicks, class
 * features, classes and actions up by their book name ("Rapid Counter",
 * "Weapon Proficiency (bows)"). Matching on the item's name meant that
 * renaming an item, a translation, a typo fix in a supplement or a curly
 * apostrophe broke its automation.
 *
 * Every item now carries a key in `flags.last-arc-tactics-analogue.key`,
 * set from its name when it's created (or by the one-time world
 * migration) and kept when the item is renamed. Lookups compare keys:
 * the name the code asks for is turned into a key the same way. An item
 * with no key yet (an unmigrated compendium entry) falls back to a key
 * made from its current name, so nothing breaks before migration.
 *
 * The key is shown on the item sheet (GM only) so a renamed or homebrew
 * item can be pointed at a rule by typing the book name's key there.
 */

const SYS = "last-arc-tactics-analogue";
export const KEY_FLAG = "key";
const MIGRATION_SETTING = "itemKeysMigrated";

/** "Weapon Proficiency (Bows)" → "weapon-proficiency-bows"; "Hero’s Grit" → "heros-grit". */
export function slugKey(name) {
  return String(name ?? "")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’‘'`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * An item's key (an Item, or plain item data such as a class's feature entries).
 * Class features in the Classes compendium are named after their class
 * ("Dragoon: Leaping Lance", "Sabreur: Swordplay 1"), while the rules
 * code asks for the book name ("Leaping Lance"), so a class feature's
 * key leaves the "Class: " part off. A key the GM typed in by hand (one
 * that isn't just the full name's) is kept as it is.
 */
export function itemKey(item) {
  const flagged = item?.flags?.[SYS]?.[KEY_FLAG];
  const name = String(item?.name ?? "");
  const colon = item?.type === "classFeature" ? name.indexOf(": ") : -1;
  const bare = colon > 0 ? name.slice(colon + 2) : null;
  if (flagged && !(bare && flagged === slugKey(name))) return flagged;
  return slugKey(bare ?? name);
}

/** Whether an item is the one the book calls `name`. */
export function isNamed(item, name) {
  return !!item && itemKey(item) === slugKey(name);
}

/** The actor's items of these types that are the one called `name`. */
export function itemsNamed(actor, types, name) {
  const key = slugKey(name);
  const list = Array.isArray(types) ? types : [types];
  return actor?.items?.filter(i => list.includes(i.type) && itemKey(i) === key) ?? [];
}

/** Whether the actor has an item of these types called `name`. */
export function hasItemNamed(actor, types, name) {
  const key = slugKey(name);
  const list = Array.isArray(types) ? types : [types];
  return !!actor?.items?.some(i => list.includes(i.type) && itemKey(i) === key);
}

/** Item#_preCreate: give a new item its key, unless it brought one. */
export function assignKeyOnCreate(item) {
  if (item.flags?.[SYS]?.[KEY_FLAG]) return;
  const key = itemKey({ type: item.type, name: item.name });
  if (key) item.updateSource({ [`flags.${SYS}.${KEY_FLAG}`]: key });
}

export function registerItemKeySettings() {
  game.settings.register(SYS, MIGRATION_SETTING, { scope: "world", config: false, type: Number, default: 0 });
}

/**
 * One-time world migration (active GM): give every world item and every
 * item on a world actor a key from its current name. Unlinked token
 * actors and compendiums use the name fallback until their items are
 * imported or re-created.
 */
export async function migrateItemKeys() {
  if (!game.user.isActiveGM) return;
  if ((game.settings.get(SYS, MIGRATION_SETTING) ?? 0) >= 1) return;
  const missing = (i) => !i.flags?.[SYS]?.[KEY_FLAG] && slugKey(i.name);
  const worldUpdates = game.items.filter(missing).map(i => ({ _id: i.id, [`flags.${SYS}.${KEY_FLAG}`]: slugKey(i.name) }));
  if (worldUpdates.length) await Item.updateDocuments(worldUpdates);
  for (const actor of game.actors) {
    const updates = actor.items.filter(missing).map(i => ({ _id: i.id, [`flags.${SYS}.${KEY_FLAG}`]: slugKey(i.name) }));
    if (updates.length) await actor.updateEmbeddedDocuments("Item", updates, { render: false });
  }
  await game.settings.set(SYS, MIGRATION_SETTING, 1);
  console.log(`Last Arc | item keys set on ${worldUpdates.length} world items and every actor's items`);
}
