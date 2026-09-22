/**
 * Currency definitions (Chapter 10-adjacent, GM-configurable) — the list
 * of denominations available on every character sheet's Currency row and
 * (once configured) whatever a module like Item Piles reads gold from.
 * The list itself lives in a world setting ("currencies"), registered in
 * last-arc-tactics-analogue.mjs; this file just holds the shared shape,
 * presets, and small helpers so both the settings app
 * (apps/currency-settings.mjs) and the character sheet agree on them
 * without importing each other.
 */

export const CURRENCY_SETTING_KEY = "currencies";
export const COIN_BULK_COUNT_KEY = "coinBulkCount";
export const COIN_BULK_AMOUNT_KEY = "coinBulkAmount";

// Currency amounts are now location-scoped (Personal, Off Person's
// general bucket, and each of its own sub-dividers can each hold their
// own separate stash — see actor-character.mjs's system.currency and
// LastArcCharacterSheet#_prepareContext), stored as
// system.currency.<locationId>.<currencyId>. "personal" is used rather
// than item.system.dividerId's own "" for Personal, since "" can't
// appear as a dot-path segment in a form field name/update key
// (system.currency..gp isn't a valid path). Off Person's general bucket
// and each sub-divider reuse the exact same ids item filing already
// uses (OFF_PERSON_DIVIDER_ID from documents/item.mjs, and a divider's
// own id) — no "" problem there since neither is ever the empty string.
export const CURRENCY_PERSONAL_KEY = "personal";

/** Default world setting on a fresh install: a single "gp", matching the
 *  only denomination the rulebook itself actually names. */
export const CURRENCY_PRESET_SINGLE = [
  { id: "gp", label: "Gold", abbr: "gp" }
];

/** The standard d20 four-tier coinage, offered as a one-click preset
 *  rather than the default, since the rulebook doesn't call for it. */
export const CURRENCY_PRESET_STANDARD = [
  { id: "pp", label: "Platinum", abbr: "pp" },
  { id: "gp", label: "Gold", abbr: "gp" },
  { id: "sp", label: "Silver", abbr: "sp" },
  { id: "cp", label: "Copper", abbr: "cp" }
];

/**
 * Turn a currency's label into a stable, unique storage id (the key an
 * amount is actually stored under, at system.currency.<id>) — lowercase,
 * alphanumeric only, deduplicated against whatever ids are already in
 * use. Only used when a currency doesn't already have one (a brand new
 * row the GM just added); an existing currency's id is never changed by
 * renaming its label, so amounts already stored on actors don't get
 * orphaned by a routine rename.
 * @param {string} label
 * @param {string[]} existingIds
 * @returns {string}
 */
export function slugifyCurrencyId(label, existingIds = []) {
  const base = (label ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 12) || "currency";
  let id = base;
  let n = 2;
  while (existingIds.includes(id)) {
    id = `${base}${n++}`;
  }
  return id;
}

/**
 * Read the current world setting, falling back to the single-gp preset
 * if it's ever missing, empty, or malformed (e.g. read before the
 * setting is registered) rather than leaving the Currency row blank.
 * @returns {{id: string, label: string, abbr: string}[]}
 */
export function getCurrencyDefinitions() {
  let defs;
  try {
    defs = game.settings.get(game.system.id, CURRENCY_SETTING_KEY);
  } catch (err) {
    defs = null;
  }
  if (!Array.isArray(defs) || !defs.length) return foundry.utils.deepClone(CURRENCY_PRESET_SINGLE);
  return defs;
}

/**
 * Read the "Coin Bulk" world settings — how many coins (summed across
 * every denomination, all counted equally regardless of type, same as
 * the usual d20 "N coins per pound" convention) count as how much Bulk.
 * Falls back to the settings' own defaults (10 coins per 0 Bulk — coins
 * weigh nothing until a GM opts in) if read before they're registered,
 * or if either is set to something unusable (0 or negative coinsPerBulk
 * would divide by zero).
 * @returns {{coinsPerBulk: number, bulkPerCoins: number}}
 */
export function getCoinBulkRate() {
  let coinsPerBulk, bulkPerCoins;
  try {
    coinsPerBulk = Number(game.settings.get(game.system.id, COIN_BULK_COUNT_KEY));
    bulkPerCoins = Number(game.settings.get(game.system.id, COIN_BULK_AMOUNT_KEY));
  } catch (err) {
    coinsPerBulk = NaN;
    bulkPerCoins = NaN;
  }
  if (!Number.isFinite(coinsPerBulk) || coinsPerBulk <= 0) coinsPerBulk = 10;
  if (!Number.isFinite(bulkPerCoins) || bulkPerCoins < 0) bulkPerCoins = 0;
  return { coinsPerBulk, bulkPerCoins };
}
