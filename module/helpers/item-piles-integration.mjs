import { PHYSICAL_TYPES } from "../documents/item.mjs";
import { getCurrencyDefinitions, CURRENCY_PERSONAL_KEY } from "./currencies.mjs";

/**
 * Built-in configuration for the Item Piles module (https://github.com/
 * fantasycalendar/FoundryVTT-ItemPiles) — "not supported" (its own
 * dialog's wording) means it has no bundled config for this system and
 * would otherwise fall back to guessing generic property names, which
 * this system's own paths (system.quantity/system.price, and a
 * location-scoped currency object rather than a flat one) don't match.
 * This registers our own configuration through Item Piles' own
 * `addSystemIntegration` API instead, so piles/loot/merchants work
 * correctly out of the box — no manual settings needed, and nothing
 * happens at all if Item Piles isn't installed (this whole file's only
 * effect is a Hooks.once listener on an event that module fires itself;
 * see registerItemPilesIntegration below).
 *
 * Every item type's tradeable/carryable shape already lives on
 * LastArcItemBaseData (module/data/item-base.mjs) — quantity, bulk, and
 * price — but that base class is inherited by every Item type,
 * including conceptual ones with no physical existence (a Race, a
 * Technick, a Spell). PHYSICAL_TYPES (documents/item.mjs — the same
 * list the character sheet's own Bulk/carrying math and Bag contents
 * use) is exactly the subset that should actually be draggable into/
 * out of a pile, so everything else is excluded via ITEM_FILTERS below
 * rather than trying to invent a second, Item-Piles-specific type list.
 */
// Every Item type this system registers (system.json's documentTypes.
// Item) — kept as a literal list, same as system.json itself, rather
// than read from the manifest at runtime. The excluded set below is
// this minus PHYSICAL_TYPES, computed rather than duplicated by hand so
// it can't silently drift if PHYSICAL_TYPES itself ever changes.
const ALL_ITEM_TYPES = [
  "weapon", "armor", "gear", "spell", "performance", "technick", "action",
  "material", "instrument", "accessory", "prosthetic", "ammunition", "bag",
  "race", "class", "advancedClass", "classFeature", "talent", "size",
  "ethos", "trait", "naturalAttack", "naturalArmor", "temperament",
  "additionalTrait", "creatureCategory", "artillery"
];
const NON_PHYSICAL_ITEM_TYPES = ALL_ITEM_TYPES.filter(type => !PHYSICAL_TYPES.includes(type));

/**
 * Bump this whenever the config object below changes — Item Piles only
 * re-applies a system integration once a world's stored copy is older
 * than this VERSION (see addSystemIntegration's own doc comment), so a
 * GM who's since hand-edited their world's Item Piles settings (e.g.
 * deleted a currency, changed the item filters) doesn't have their
 * changes silently clobbered on every reload — only a real update to
 * this file's config takes effect, and only as an upgrade.
 */
const INTEGRATION_VERSION = "1.0.1";

function buildCurrencies() {
  const defs = getCurrencyDefinitions();
  return defs.map((def, index) => ({
    type: "attribute",
    primary: index === 0,
    // Item Piles' runtime validation requires this even though it's
    // absent from addSystemIntegration's own published parameter table
    // (confirmed against a live 3.3.4 install, which rejected the
    // config outright without it) — the currency's own configured
    // label (e.g. "Gold"), same text the character sheet's own
    // Currency row already shows next to this denomination.
    name: def.label,
    // No per-denomination art of our own; Item Piles just needs
    // something to show next to the amount, and this is a real path
    // bundled with Foundry core, not this system's own assets.
    img: "icons/svg/coins.svg",
    abbreviation: `{#}${def.abbr}`,
    data: { path: `system.currency.${CURRENCY_PERSONAL_KEY}.${def.id}` },
    // The book only ever names a single "gold pieces" denomination —
    // it defines no real exchange rate between the optional pp/sp/cp
    // tiers a GM can add (helpers/currencies.mjs's CURRENCY_PRESET_
    // STANDARD), so every denomination is left worth 1 rather than
    // inventing a 1/10/100 split the rulebook never states. A GM who
    // wants real conversion rates between their own denominations can
    // still set that directly in Item Piles' own Currencies settings
    // afterward — addSystemIntegration only overwrites this on a
    // version bump (see INTEGRATION_VERSION above), never on every load.
    exchangeRate: 1
  }));
}

function buildConfig() {
  return {
    VERSION: INTEGRATION_VERSION,

    // "Default Item Pile" (and any other pile Item Piles auto-creates)
    // is built as this actor type — npc is this system's own generic,
    // no-player-attached actor type (same choice most other systems'
    // own Item Piles integrations make for their equivalent type), and
    // needs no further setup since every field on it already defaults
    // sanely with zero items embedded.
    ACTOR_CLASS_TYPE: "npc",

    ITEM_PRICE_ATTRIBUTE: "system.price",
    ITEM_QUANTITY_ATTRIBUTE: "system.quantity",

    ITEM_FILTERS: [
      { path: "type", filters: NON_PHYSICAL_ITEM_TYPES.join(",") }
    ],

    // Same-name, same-type items combine into one stack — this system
    // has no per-item enchantment/charge state that would need to keep
    // two identically-named items apart, so name+type alone is enough
    // (matches this system's own Bestiary/Vehicle macros' own "match by
    // name" convention elsewhere).
    ITEM_SIMILARITIES: ["name", "type"],

    // A Bag carries its own contents by containerId reference to
    // sibling Items on the SAME actor (see item-bag.mjs) — merging two
    // Bag stacks together would silently orphan whichever one's
    // contents didn't win, so Bags are always kept as distinct items,
    // never combined into a stacked count.
    UNSTACKABLE_ITEM_TYPES: ["bag"],

    CURRENCIES: buildCurrencies()
  };
}

/**
 * Registers this system's Item Piles configuration. Entirely inert if
 * Item Piles isn't installed: this only listens for a hook that module
 * fires itself once IT initializes, so an uninstalled/inactive Item
 * Piles simply never calls this back — nothing here runs early, polls
 * for the module, or touches `game.itempiles` before it exists.
 */
export function registerItemPilesIntegration() {
  Hooks.once("item-piles-ready", () => {
    game.itempiles.API.addSystemIntegration(buildConfig());
  });
}
