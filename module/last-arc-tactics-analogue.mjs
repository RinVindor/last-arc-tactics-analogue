import { LAST_ARC } from "./helpers/config.mjs";

import LastArcCharacterData from "./data/actor-character.mjs";
import LastArcNpcData from "./data/actor-npc.mjs";
import LastArcWeaponData from "./data/item-weapon.mjs";
import LastArcArmorData from "./data/item-armor.mjs";
import LastArcGearData from "./data/item-gear.mjs";
import LastArcSpellData from "./data/item-spell.mjs";
import LastArcPerformanceData from "./data/item-performance.mjs";
import LastArcTechnickData from "./data/item-technick.mjs";
import LastArcActionData from "./data/item-action.mjs";
import LastArcMaterialData from "./data/item-material.mjs";
import LastArcInstrumentData from "./data/item-instrument.mjs";
import LastArcAccessoryData from "./data/item-accessory.mjs";
import LastArcProstheticData from "./data/item-prosthetic.mjs";
import LastArcAmmunitionData from "./data/item-ammunition.mjs";
import LastArcBagData from "./data/item-bag.mjs";
import LastArcRaceData from "./data/item-race.mjs";
import LastArcClassData from "./data/item-class.mjs";
import LastArcClassFeatureData from "./data/item-class-feature.mjs";
import LastArcTalentData from "./data/item-talent.mjs";
import LastArcSizeData from "./data/item-size.mjs";
import LastArcEthosData from "./data/item-ethos.mjs";
import LastArcTraitData from "./data/item-trait.mjs";

import LastArcActor from "./documents/actor.mjs";
import LastArcItem from "./documents/item.mjs";

import LastArcCharacterSheet from "./sheets/actor-sheet.mjs";
import LastArcNpcSheet from "./sheets/npc-sheet.mjs";
import LastArcItemSheet from "./sheets/item-sheet.mjs";

import LastArcCurrencySettings from "./apps/currency-settings.mjs";
import { CURRENCY_SETTING_KEY, CURRENCY_PRESET_SINGLE, COIN_BULK_COUNT_KEY, COIN_BULK_AMOUNT_KEY } from "./helpers/currencies.mjs";

Hooks.once("init", async () => {
  console.log("Last Arc: Tactics Analogue | Initializing system");

  // ----- Currencies (GM-configurable) -----
  // The list of denominations shown on every character sheet's Currency
  // row and available to point an external module like Item Piles at —
  // see module/apps/currency-settings.mjs and module/helpers/currencies.mjs.
  // Defaults to a single "gp", matching the only denomination the
  // rulebook itself names; the settings menu below offers the standard
  // pp/gp/sp/cp preset or a fully custom list as one-click alternatives.
  game.settings.register(game.system.id, CURRENCY_SETTING_KEY, {
    name: "LASTARC.SettingCurrenciesName",
    hint: "LASTARC.SettingCurrenciesHint",
    scope: "world",
    config: false,
    type: Array,
    default: CURRENCY_PRESET_SINGLE
  });

  game.settings.registerMenu(game.system.id, "currenciesMenu", {
    name: "LASTARC.SettingCurrenciesMenuName",
    label: "LASTARC.SettingCurrenciesMenuLabel",
    hint: "LASTARC.SettingCurrenciesMenuHint",
    icon: "fa-solid fa-coins",
    type: LastArcCurrencySettings,
    restricted: true
  });

  // ----- Coin Bulk (Chapter 10) -----
  // How many coins (summed across every denomination, weighed equally)
  // count as how much Bulk — e.g. "10 coins = 0.1 Bulk", but a GM can set
  // 10-for-1, 100-for-1, or anything else they want. Defaults to 0 Bulk
  // (coins weigh nothing) until a GM opts in. Simple enough to be plain
  // config:true settings (shown directly in Foundry's own System
  // Settings list) rather than needing a custom app. Read by
  // LastArcActor#_prepareCharacterData via
  // helpers/currencies.mjs#getCoinBulkRate.
  //
  // Bulk is DERIVED data (system.bulkCarried, computed in
  // prepareDerivedData), not something a character sheet recomputes on
  // its own — so changing either setting here doesn't retroactively
  // touch it until something re-triggers that actor's own data
  // preparation. onChange (fired for every connected client whenever
  // this world setting changes, GM or not) does that explicitly: re-
  // prepare every character actor's data, then re-render whichever
  // character sheets happen to be open, so Bulk updates immediately
  // rather than only on that actor's next unrelated edit.
  const refreshBulkForCoinSettings = () => {
    for (const actor of game.actors) {
      if (actor.type === "character" || actor.type === "npc") actor.prepareData();
    }
    for (const app of foundry.applications.api.ApplicationV2.instances?.() ?? []) {
      if (app?.document?.type === "character" || app?.document?.type === "npc") app.render();
    }
  };

  game.settings.register(game.system.id, COIN_BULK_COUNT_KEY, {
    name: "LASTARC.SettingCoinBulkCountName",
    hint: "LASTARC.SettingCoinBulkCountHint",
    scope: "world",
    config: true,
    type: Number,
    default: 10,
    range: { min: 1, max: 1000, step: 1 },
    onChange: refreshBulkForCoinSettings
  });

  game.settings.register(game.system.id, COIN_BULK_AMOUNT_KEY, {
    name: "LASTARC.SettingCoinBulkAmountName",
    hint: "LASTARC.SettingCoinBulkAmountHint",
    scope: "world",
    config: true,
    type: Number,
    default: 0,
    range: { min: 0, max: 10, step: 0.01 },
    onChange: refreshBulkForCoinSettings
  });

  // ----- Handlebars partials -----
  // The "which Bag is this in?" dropdown is identical across every
  // physical item section on the character sheet (Weapons, Armour,
  // Gear, Instruments, Accessories, Prosthetics, Ammunition, Resources)
  // — registered once here and included with {{> lastArcContainerSelect}}
  // rather than duplicated eight times in the template.
  await foundry.applications.handlebars.loadTemplates({
    lastArcContainerSelect: "systems/last-arc-tactics-analogue/templates/partials/item-container-select.hbs",
    lastArcBagRow: "systems/last-arc-tactics-analogue/templates/partials/item-bag-row.hbs",
    lastArcCurrencyRow: "systems/last-arc-tactics-analogue/templates/partials/currency-row.hbs",
    lastArcTraitsPanel: "systems/last-arc-tactics-analogue/templates/partials/traits-panel.hbs"
  });

  game.lastArc = { config: LAST_ARC };
  CONFIG.LASTARC = LAST_ARC;

  // ----- Document classes -----
  CONFIG.Actor.documentClass = LastArcActor;
  CONFIG.Item.documentClass = LastArcItem;

  // ----- Data models -----
  CONFIG.Actor.dataModels.character = LastArcCharacterData;
  CONFIG.Actor.dataModels.npc = LastArcNpcData;
  CONFIG.Item.dataModels.weapon = LastArcWeaponData;
  CONFIG.Item.dataModels.armor = LastArcArmorData;
  CONFIG.Item.dataModels.gear = LastArcGearData;
  CONFIG.Item.dataModels.spell = LastArcSpellData;
  CONFIG.Item.dataModels.performance = LastArcPerformanceData;
  CONFIG.Item.dataModels.technick = LastArcTechnickData;
  CONFIG.Item.dataModels.action = LastArcActionData;
  CONFIG.Item.dataModels.material = LastArcMaterialData;
  CONFIG.Item.dataModels.instrument = LastArcInstrumentData;
  CONFIG.Item.dataModels.accessory = LastArcAccessoryData;
  CONFIG.Item.dataModels.prosthetic = LastArcProstheticData;
  CONFIG.Item.dataModels.ammunition = LastArcAmmunitionData;
  CONFIG.Item.dataModels.bag = LastArcBagData;
  CONFIG.Item.dataModels.race = LastArcRaceData;
  // "class" and "advancedClass" share one data model — see item-class.mjs.
  CONFIG.Item.dataModels.class = LastArcClassData;
  CONFIG.Item.dataModels.advancedClass = LastArcClassData;
  CONFIG.Item.dataModels.classFeature = LastArcClassFeatureData;
  CONFIG.Item.dataModels.talent = LastArcTalentData;
  CONFIG.Item.dataModels.size = LastArcSizeData;
  CONFIG.Item.dataModels.ethos = LastArcEthosData;
  CONFIG.Item.dataModels.trait = LastArcTraitData;

  // ----- Sheets -----
  const DocumentSheetConfig = foundry.applications.apps.DocumentSheetConfig;

  DocumentSheetConfig.unregisterSheet(foundry.documents.Actor, "core", foundry.appv1.sheets.ActorSheet);
  DocumentSheetConfig.registerSheet(foundry.documents.Actor, game.system.id, LastArcCharacterSheet, {
    types: ["character"],
    makeDefault: true,
    label: "LASTARC.CharacterSheet"
  });
  DocumentSheetConfig.registerSheet(foundry.documents.Actor, game.system.id, LastArcNpcSheet, {
    types: ["npc"],
    makeDefault: true,
    label: "LASTARC.NpcSheet"
  });

  DocumentSheetConfig.unregisterSheet(foundry.documents.Item, "core", foundry.appv1.sheets.ItemSheet);
  DocumentSheetConfig.registerSheet(foundry.documents.Item, game.system.id, LastArcItemSheet, {
    types: ["weapon", "armor", "gear", "spell", "performance", "technick", "action", "material", "instrument", "accessory", "prosthetic", "ammunition", "bag", "race", "class", "advancedClass", "classFeature", "talent", "size", "ethos", "trait"],
    makeDefault: true,
    label: "LASTARC.ItemSheet"
  });

  // ----- Handlebars helpers -----
  Handlebars.registerHelper("eq", (a, b) => a === b);
  Handlebars.registerHelper("gt", (a, b) => Number(a) > Number(b));
  Handlebars.registerHelper("or", (a, b) => !!(a || b));
  Handlebars.registerHelper("signed", value => {
    const num = Number(value) || 0;
    return num >= 0 ? `+${num}` : `${num}`;
  });
  // The displayed MP cost next to a spell's Cast button, doubled if any
  // High Arcana is currently toggled active for that spell (Chapter 8).
  Handlebars.registerHelper("spellCost", (manaCost, highArcanaActive) => {
    const active = highArcanaActive && Object.values(highArcanaActive).some(v => v);
    return active ? (Number(manaCost) || 0) * 2 : (Number(manaCost) || 0);
  });

  // ----- Combat Tracker initiative formula -----
  // Each class has its own initiative die (Chapter 3: d4/d6/d8/d10/d12),
  // stored at system.initiative.die, plus a flat misc modifier at
  // system.initiative.misc. Actor#getRollData() exposes system fields
  // without the "system." prefix, so "@initiative.die" resolves to e.g.
  // the string "d6" — which Foundry's dice parser accepts as shorthand
  // for "1d6" — and the whole formula becomes e.g. "d6 + 0".
  // Without this, the Combat Tracker's own Roll Initiative button falls
  // back to core's default formula ("@attributes.init.mod"), which this
  // system's actors don't have, throwing an "Unresolved StringTerm" error.
  CONFIG.Combat.initiative = {
    formula: "@initiative.die + @initiative.misc",
    decimals: 0
  };

  // ----- Status conditions: Grabbed, Grappled, Prone (Chapter 10) -----
  // CONFIG.statusEffects is an array in Foundry v13 but an object keyed
  // by id in v14 — this helper handles either shape so the same code
  // works across the range this system claims compatibility with.
  // Numeric penalties (speed=0, attack roll modifiers) are expressed as
  // ordinary Active Effect changes here, which Foundry applies to source
  // data automatically before derived data is computed — no extra code
  // needed in the Actor document for those. The one exception is Prone's
  // effect on *incoming* attacks (melee +5 to hit, ranged -5 to hit),
  // which depends on the *attacker's* weapon type, not the prone actor's
  // own data — that's handled directly in dice.mjs's resolveAttackRoll.
  const ADD = CONST.ACTIVE_EFFECT_CHANGE_TYPES.ADD;
  const OVERRIDE = CONST.ACTIVE_EFFECT_CHANGE_TYPES.OVERRIDE;

  function registerStatusEffect(config) {
    if (Array.isArray(CONFIG.statusEffects)) {
      const idx = CONFIG.statusEffects.findIndex(e => e.id === config.id);
      if (idx >= 0) CONFIG.statusEffects[idx] = { ...CONFIG.statusEffects[idx], ...config };
      else CONFIG.statusEffects.push(config);
    } else {
      CONFIG.statusEffects[config.id] = { ...(CONFIG.statusEffects[config.id] ?? {}), ...config };
    }
  }

  // Grabbed: speed 0; -2 to attacks except Unarmed/Light Weapon (Chapter 10).
  // Also covers Grappled — the book gives Grappled no baseline penalty
  // beyond also being Grabbed (it's really just a prerequisite flag other
  // technicks check for), so rather than track it as a separate status,
  // the Grapple action simply re-applies/confirms Grabbed.
  // Note: "can't fight, cast, or perform defensively" while grabbed isn't
  // enforced automatically — there's no action-blocking hook in this
  // system yet, so that part is a manual table reminder for now.
  registerStatusEffect({
    id: "grabbed",
    name: "LASTARC.ConditionGrabbed",
    img: "icons/svg/net.svg",
    changes: [
      { key: "system.speed", mode: OVERRIDE, value: "0" },
      { key: "system.weaponSkills.oneHanded.misc", mode: ADD, value: "-2" },
      { key: "system.weaponSkills.twoHanded.misc", mode: ADD, value: "-2" },
      { key: "system.weaponSkills.ranged.misc", mode: ADD, value: "-2" }
    ]
  });

  // Prone: -5 to the prone character's own melee attacks (Chapter 10).
  // Updates Foundry's built-in "prone" status if one exists, rather than
  // creating a duplicate.
  registerStatusEffect({
    id: "prone",
    name: "LASTARC.ConditionProne",
    img: "icons/svg/falling.svg",
    changes: [
      { key: "system.weaponSkills.oneHanded.misc", mode: ADD, value: "-5" },
      { key: "system.weaponSkills.twoHanded.misc", mode: ADD, value: "-5" },
      { key: "system.weaponSkills.lightWeapon.misc", mode: ADD, value: "-5" },
      { key: "system.weaponSkills.unarmed.misc", mode: ADD, value: "-5" }
    ]
  });

  console.log("Last Arc: Tactics Analogue | Ready");
});

/**
 * Combat Tracker integration (Chapter 10): automatically reset the
 * active combatant's action economy (Primary/Secondary/Minor) whenever
 * the turn or round advances — covering turn-to-turn advances, round
 * rollovers, combat starting, and the GM manually clicking a different
 * combatant in the tracker. Only the GM's client performs the write, to
 * avoid every connected client racing to update the same actor.
 *
 * The manual Reset Actions button on the sheet's Actions tab still works
 * independently of this — it's kept as a fallback for tables without an
 * active GM client, or for resetting mid-turn if something comes up.
 */
Hooks.on("updateCombat", async (combat, changed) => {
  if (!("turn" in changed) && !("round" in changed)) return;
  if (!game.user.isGM) return;

  const actor = combat.combatant?.actor;
  if (!actor || (actor.type !== "character" && actor.type !== "npc")) return;

  await actor.resetActions();
});

/**
 * Second Wind's once-per-encounter cap (Chapter 10, p.165 — only ever
 * relevant once a character has more than one daily use via the Extra
 * Second Wind technick) resets whenever a new encounter begins, the
 * same way the action economy resets each turn above.
 */
Hooks.on("combatStart", async (combat) => {
  if (!game.user.isGM) return;

  const actors = combat.combatants
    .map(c => c.actor)
    .filter(actor => (actor?.type === "character" || actor?.type === "npc") && actor.system.secondWind?.usedThisEncounter > 0);

  for (const actor of actors) {
    await actor.update({ "system.secondWind.usedThisEncounter": 0 });
  }
});
