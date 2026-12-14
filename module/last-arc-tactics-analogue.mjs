import { LAST_ARC } from "./helpers/config.mjs";

import LastArcCharacterData from "./data/actor-character.mjs";
import LastArcNpcData from "./data/actor-npc.mjs";
import LastArcBeastData from "./data/actor-beast.mjs";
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
import LastArcLastResortData from "./data/item-last-resort.mjs";
import LastArcStarSignData from "./data/item-star-sign.mjs";
import LastArcAfflictionData from "./data/item-affliction.mjs";
import LastArcSizeData from "./data/item-size.mjs";
import LastArcEthosData from "./data/item-ethos.mjs";
import LastArcTraitData from "./data/item-trait.mjs";
import LastArcNaturalAttackData from "./data/item-natural-attack.mjs";
import LastArcNaturalArmorData from "./data/item-natural-armor.mjs";
import LastArcTemperamentData from "./data/item-temperament.mjs";
import LastArcAdditionalTraitData from "./data/item-additional-trait.mjs";
import LastArcCreatureCategoryData from "./data/item-creature-category.mjs";
import LastArcVehicleData from "./data/actor-vehicle.mjs";
import LastArcArtilleryData from "./data/item-artillery.mjs";
import LastArcTokenDocument from "./documents/token.mjs";
import LastArcCombat from "./documents/combat.mjs";
import { addHeroPointButtons } from "./helpers/hero-points.mjs";
import { countKnockoutTurn, rollWakeCheck } from "./helpers/unconscious.mjs";
import { awardCombatXp, awardXpDialog, xpForLevel } from "./helpers/advancement.mjs";
import { registerItemKeySettings, migrateItemKeys, slugKey } from "./helpers/item-keys.mjs";
import { startCombatAwareness, startOfTurnAwareness, endCombatAwareness, isRepeatTurnStart, holdTurn, actNow, combatantContextOptions } from "./helpers/turn-order.mjs";
import { registerDetectionModes } from "./helpers/detection-modes.mjs";

import LastArcActor, { ACTOR_GM_OPS } from "./documents/actor.mjs";
import LastArcItem from "./documents/item.mjs";

import LastArcCharacterSheet from "./sheets/actor-sheet.mjs";
import LastArcNpcSheet from "./sheets/npc-sheet.mjs";
import LastArcBeastSheet from "./sheets/beast-sheet.mjs";
import LastArcVehicleSheet from "./sheets/vehicle-sheet.mjs";
import LastArcItemSheet from "./sheets/item-sheet.mjs";
import LastArcActiveEffect from "./documents/active-effect.mjs";

import LastArcCurrencySettings from "./apps/currency-settings.mjs";
import { registerRollOptionsSetting } from "./apps/roll-options-dialog.mjs";
import { registerOptionalRuleSettings, optionalRuleEnabled } from "./helpers/optional-rules.mjs";
import { registerSpellAnimationSetting } from "./helpers/spell-animations.mjs";
import { calibrateToPrinted } from "./helpers/calibrate.mjs";
import { createStatBlockActors, postStatBlockReport } from "./helpers/statblocks.mjs";
import { CURRENCY_SETTING_KEY, CURRENCY_PRESET_SINGLE, COIN_BULK_COUNT_KEY, COIN_BULK_AMOUNT_KEY } from "./helpers/currencies.mjs";
import { SHEET_THEME_SETTING_KEY, SHEET_THEMES, refreshSheetThemeForOpenSheets } from "./helpers/sheet-theme.mjs";
import { getActiveRecurringEffects } from "./helpers/recurring-effects.mjs";
import { startOfTurnGear } from "./helpers/gear-rules.mjs";
import { startOfTurnCurses, endOfTurnCurses } from "./helpers/cursed-gear.mjs";
import { expireCasterTimedStatuses } from "./helpers/spell-conditions.mjs";
import { tickCasterSpellEffects, endEncounterSpellEffects, expireTimedSpellEffects } from "./helpers/spell-effects.mjs";
import { startOfTurnActionLimits } from "./helpers/action-limits.mjs";
import { toughnessPreUpdate, toughnessOffer, elvenHeritagePrompt, startOfTurnLostActions, endPinsBy } from "./helpers/minor-rules.mjs";
import { triggerRecurringEffect } from "./dice.mjs";
import { registerItemPilesIntegration } from "./helpers/item-piles-integration.mjs";
import { registerLethalBlowHooks } from "./helpers/injuries.mjs";
import {
  checkConfusionStartOfTurn,
  checkParalysisStartOfTurn,
  checkDoomCountdown,
  checkDrenchEndOfTurn,
  checkOilEndOfTurn,
  checkSleepEndOfTurn,
  checkFastHealingStartOfTurn
} from "./helpers/status-checks.mjs";
import { expireTalentTempHp, resetTalentUses, tickTalentStates, endTalentStates } from "./helpers/talents.mjs";
import { summoningApi, registerSummoningSocket, tickSummonDuration, checkSummonDestroyed, syncSharedPool, getSummoningContext, startOfSummonerTurn, endEncounterMinions, registerGMOps, endOfSummonerTurn } from "./helpers/summoning.mjs";
import { TALENT_GM_OPS, tickSourceMarks, triggerTalentDots, endEncounterMarks, updateTerrorise } from "./helpers/talent-marks.mjs";
import { PET_GM_OPS, PET_FLAG, PET_OF_FLAG, syncPetLevel, dragonheart, wardscale, registerFamiliarHooks } from "./helpers/pets.mjs";
import { RIDING_GM_OPS, registerRidingHooks } from "./helpers/riding.mjs";
import { AREA_GM_OPS } from "./helpers/area-options.mjs";
import { startOfTurnFeints } from "./helpers/skill-actions.mjs";
import { registerPickpocketSettings, registerPickpocketHooks, PICKPOCKET_GM_OPS } from "./helpers/pickpocket.mjs";
import { registerLightSettings, registerLightHooks } from "./helpers/light.mjs";
import { registerStealthHooks, HIDING_STATUS } from "./helpers/stealth.mjs";
import { registerGuardHooks, expireNextTurnPools, endEncounterPools } from "./helpers/guard-talents.mjs";
import { registerAdvancedTalentHooks, endSacrosanctity, endOfTurnIronside } from "./helpers/advanced-talents.mjs";
import { endOfTurnTalentStates } from "./helpers/talents.mjs";
import { berserkEndOfTurn, expireMarkOfDeath, endEncounterClassFeatures } from "./helpers/class-feature-actions.mjs";
import { startOfTurnAssist, endEncounterAssist } from "./helpers/combat-assist.mjs";
import { expirePrayer, divineIntervention } from "./helpers/perform-talents.mjs";
import { shapeshiftApi, tickBeastShape, checkBeastShapeDown, getShapeContext, shapeOwner } from "./helpers/shapeshift.mjs";
import LastArcSummonMenu from "./apps/summon-menu.mjs";
import LastArcShapeMenu from "./apps/shape-menu.mjs";
import { registerFightDefensivelyHooks } from "./helpers/fight-defensively.mjs";
import { registerCounterattackSetting, registerCounterattackHooks } from "./helpers/counterattacks.mjs";
import { registerMovementHooks } from "./helpers/movement.mjs";
import { registerMovementRuleHooks } from "./helpers/movement-rules.mjs";
import { registerForcedMovementHooks, FORCED_MOVEMENT_GM_OPS } from "./helpers/forced-movement.mjs";
import { registerMovementTalentHooks } from "./helpers/movement-talents.mjs";
import { registerBowTalentHooks } from "./helpers/bow-talents.mjs";
import { registerTerrainHooks } from "./helpers/terrain.mjs";
import { registerClimbingHooks } from "./helpers/climbing.mjs";
import { registerBreathHooks, startOfTurnBreath } from "./helpers/breath.mjs";
import { registerSwimmingHooks } from "./helpers/swimming.mjs";
import { registerBalancingHooks } from "./helpers/balancing.mjs";
import { registerHazardZoneHooks, endOfTurnHazards, startOfTurnHazards } from "./helpers/hazard-zones.mjs";
import { registerSpellZoneHooks, tickSpellZones, endEncounterSpellZones } from "./helpers/spell-zones.mjs";
import { registerFallingObjectHooks } from "./helpers/falling-objects.mjs";
import { registerTrapActivationHooks } from "./helpers/trap-activation.mjs";
import { registerGrabHooks } from "./helpers/grab.mjs";
import { registerJoiningCombatHooks, skipNewcomerTurn } from "./helpers/joining-combat.mjs";
import { registerPetrifyHooks, checkPetrifyDeaths } from "./helpers/petrify.mjs";
import { startOfTurnNaval } from "./helpers/naval.mjs";
import { refreshOccupants } from "./helpers/vehicle-occupants.mjs";
import { clearBloodRiteSteps } from "./helpers/combat-talents.mjs";
import { registerAttitudeSettings, registerAttitudeHooks } from "./helpers/attitudes.mjs";
import { registerSideHooks } from "./helpers/sides.mjs";
import { registerTemperamentHooks } from "./helpers/temperament-defaults.mjs";

Hooks.once("init", async () => {
  console.log("Last Arc: Tactics Analogue | Initializing system");

  // ----- Region template mode (v14.370+) -----
  // Last Arc is a square-grid tactics game: make every Measured Template
  // Mode shape (circle/cone/line) snap to whole grid spaces. Guarded so
  // older v14 builds without templateModeConfig just skip it.
  if (CONFIG.Region?.templateModeConfig) CONFIG.Region.templateModeConfig.gridBased = true;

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

  // ----- Sheet Theme (cosmetic only) -----
  // Lets each player pick which color theme their own sheets render in —
  // the current scheme ("default") or a classic SNES-era Final Fantasy
  // navy-and-gold menu look ("ffBlue"). Deliberately scope:"client" (not
  // "world"): this only swaps --la-* custom property values (see
  // helpers/sheet-theme.mjs and the .last-arc.theme-ffblue block in
  // last-arc.css) and changes nothing about anyone else's game, so it's a
  // personal display preference each player sets for themselves, the same
  // way Foundry's own "Interface > Color Scheme" setting works — not a
  // GM-configured table-wide rule like Currencies/Coin Bulk above.
  game.settings.register(game.system.id, SHEET_THEME_SETTING_KEY, {
    name: "LASTARC.SettingSheetThemeName",
    hint: "LASTARC.SettingSheetThemeHint",
    scope: "client",
    config: true,
    type: String,
    choices: SHEET_THEMES,
    default: "default",
    onChange: refreshSheetThemeForOpenSheets
  });

  // ----- Roll Options dialog (situational modifier, cast/perform
  // defensively, shooting into melee) — a per-player preference, since
  // some players would rather always shift-click past it.
  registerRollOptionsSetting();
  registerCounterattackSetting();
  // Stable item keys (helpers/item-keys.mjs): the one-time migration flag.
  registerItemKeySettings();

  // ----- Optional Rules (Chapter 17) -----
  // Aetheryte Shards, Last Resorts and the Zodiac System, each a world
  // setting that's off until a GM turns it on.
  registerOptionalRuleSettings();

  // ----- Default spell animations (JB2A via Sequencer) -----
  // A world setting, on by default, so every spell with a blank
  // Animation path still plays its built-in default.
  registerSpellAnimationSetting();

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
    lastArcTraitsPanel: "systems/last-arc-tactics-analogue/templates/partials/traits-panel.hbs",
    lastArcPoisonActions: "systems/last-arc-tactics-analogue/templates/partials/item-poison-actions.hbs",
    lastArcSummoningPanel: "systems/last-arc-tactics-analogue/templates/partials/summoning-panel.hbs",
    lastArcShapePanel: "systems/last-arc-tactics-analogue/templates/partials/shape-panel.hbs"
  });

  game.lastArc = {
    config: LAST_ARC, summoning: summoningApi, shapeshift: shapeshiftApi,
    openSummonMenu: (actor) => LastArcSummonMenu.open(actor),
    openShapeMenu: (actor) => LastArcShapeMenu.open(actor),
    optionalRuleEnabled, calibrateToPrinted, createStatBlockActors, postStatBlockReport,
    rollWakeCheck, holdTurn, actNow,
    awardXp: awardXpDialog, xpForLevel, slugKey
  };
  CONFIG.LASTARC = LAST_ARC;

  // ----- Document classes -----
  CONFIG.Actor.documentClass = LastArcActor;
  CONFIG.Item.documentClass = LastArcItem;
  CONFIG.Token.documentClass = LastArcTokenDocument;
  // Lowest initiative acts first (documents/combat.mjs).
  CONFIG.Combat.documentClass = LastArcCombat;
  CONFIG.ActiveEffect.documentClass = LastArcActiveEffect;

  // Chapter 16 detection-based Additional Traits (Blindsense/Lifesense/
  // Scent/Tremorsense) — see helpers/detection-modes.mjs and
  // documents/token.mjs.
  registerDetectionModes();

  // ----- Data models -----
  CONFIG.Actor.dataModels.character = LastArcCharacterData;
  CONFIG.Actor.dataModels.npc = LastArcNpcData;
  CONFIG.Actor.dataModels.beast = LastArcBeastData;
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
  CONFIG.Item.dataModels.naturalAttack = LastArcNaturalAttackData;
  CONFIG.Item.dataModels.naturalArmor = LastArcNaturalArmorData;
  CONFIG.Item.dataModels.temperament = LastArcTemperamentData;
  CONFIG.Item.dataModels.additionalTrait = LastArcAdditionalTraitData;
  CONFIG.Item.dataModels.creatureCategory = LastArcCreatureCategoryData;
  CONFIG.Actor.dataModels.vehicle = LastArcVehicleData;
  CONFIG.Item.dataModels.artillery = LastArcArtilleryData;
  // Chapter 17 optional rules — see helpers/optional-rules.mjs.
  CONFIG.Item.dataModels.lastResort = LastArcLastResortData;
  CONFIG.Item.dataModels.starSign = LastArcStarSignData;
  // Chapter 15 afflictions (Lichdom, Lycanthropy, Vampyrism).
  CONFIG.Item.dataModels.affliction = LastArcAfflictionData;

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
  DocumentSheetConfig.registerSheet(foundry.documents.Actor, game.system.id, LastArcBeastSheet, {
    types: ["beast"],
    makeDefault: true,
    label: "LASTARC.BeastSheet"
  });
  DocumentSheetConfig.registerSheet(foundry.documents.Actor, game.system.id, LastArcVehicleSheet, {
    types: ["vehicle"],
    makeDefault: true,
    label: "LASTARC.VehicleSheet"
  });

  DocumentSheetConfig.unregisterSheet(foundry.documents.Item, "core", foundry.appv1.sheets.ItemSheet);
  DocumentSheetConfig.registerSheet(foundry.documents.Item, game.system.id, LastArcItemSheet, {
    types: ["weapon", "armor", "gear", "spell", "performance", "technick", "action", "material", "instrument", "accessory", "prosthetic", "ammunition", "bag", "race", "class", "advancedClass", "classFeature", "talent", "size", "ethos", "trait", "naturalAttack", "naturalArmor", "temperament", "additionalTrait", "creatureCategory", "artillery", "lastResort", "starSign", "affliction"],
    makeDefault: true,
    label: "LASTARC.ItemSheet"
  });

  // ----- Handlebars helpers -----
  Handlebars.registerHelper("eq", (a, b) => a === b);
  Handlebars.registerHelper("gt", (a, b) => Number(a) > Number(b));
  Handlebars.registerHelper("lt", (a, b) => Number(a) < Number(b));
  // A weapon/armour Break Gauge step -> its penalty (helpers/config.mjs).
  Handlebars.registerHelper("gearGaugePenalty", (step) => (LAST_ARC.breakGauge[Number(step)] ?? LAST_ARC.breakGauge[0]).penalty);
  Handlebars.registerHelper("or", (...args) => {
    const values = args.slice(0, -1); // drop Handlebars' trailing options object
    return values.some(v => !!v);
  });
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

  // Grabbed: speed 0 (all movement types — a grabbed creature can't fly,
  // swim, climb, or burrow its way free any more than it can walk); -2 to
  // attacks except Unarmed/Light Weapon (Chapter 10). Also covers
  // Grappled — the book gives Grappled no baseline penalty beyond also
  // being Grabbed (it's really just a prerequisite flag other technicks
  // check for), so rather than track it as a separate status, the
  // Grapple action simply re-applies/confirms Grabbed.
  // "Can't fight, cast, or perform defensively": the roll options dialog
  // won't cast or perform defensively, and helpers/action-limits.mjs
  // refuses the Fight Defensively action.
  registerStatusEffect({
    id: "grabbed",
    name: "LASTARC.ConditionGrabbed",
    img: "icons/svg/net.svg",
    changes: [
      { key: "system.speed.land", mode: OVERRIDE, value: "0" },
      { key: "system.speed.burrow", mode: OVERRIDE, value: "0" },
      { key: "system.speed.climb", mode: OVERRIDE, value: "0" },
      { key: "system.speed.fly", mode: OVERRIDE, value: "0" },
      { key: "system.speed.swim", mode: OVERRIDE, value: "0" },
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

  // ----- Status Effects (Chapter 13) -----
  // Flat-Footed itself isn't one of Chapter 13's 13 named statuses, but
  // it's the shared primitive 3 of them (Paralysis, Petrify, Sleep) key
  // off — "prevents [a creature] from gaining their Agi Bonus (but not
  // penalty) to their Ref Defence" plus "may not use reactions". The
  // Agi-bonus suppression is conditional math (cap a bonus at 0 without
  // touching a penalty), which an ActiveEffect `changes` entry can't
  // express, so it's handled directly in actor.mjs's Reflex Defence
  // calc (checking actor.statuses for "flatFooted"/"petrified"/"asleep"
  // there) — same pattern as Prone's incoming-attack modifier above.
  // The reaction restriction is enforced by helpers/action-limits.mjs.
  registerStatusEffect({
    id: "flatFooted",
    name: "LASTARC.ConditionFlatFooted",
    img: "icons/svg/daze.svg"
  });

  // Blind: "All targets have total concealment from the blinded
  // creature." Real automation now: dice.mjs's resolveAttackRoll checks
  // the attacker's own "blinded" status and applies Chapter 12's -5
  // total-concealment attack-roll penalty against every target
  // automatically, regardless of the target's own concealment status.
  // The non-numeric parts of total concealment ("can't make
  // counterattacks", "can't target unless...") stay manual reminders,
  // same as Grabbed's unenforced action restriction.
  registerStatusEffect({
    id: "blinded",
    name: "LASTARC.ConditionBlinded",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/blind.png"
  });

  // Concealment / Total Concealment (Chapter 12): "-2 penalty to your
  // attack roll" / "-5 penalty to attack rolls and skill checks that
  // target a creature with total concealment... Multiple sources of
  // concealment do not stack." Applied to a would-be target by a GM (or
  // an aura/terrain effect), and read automatically off the *target* by
  // dice.mjs's resolveAttackRoll — no changes needed here since the
  // penalty applies to the attacker's roll, not the concealed creature's
  // own data. The non-numeric total-concealment rules ("can't be
  // targeted unless...", "no counterattacks") stay manual reminders.
  // Cover / Improved Cover (Chapter 10, p.168-169), set by hand on the
  // creature behind it: +5/+10 Ref Defence against attacks and spells
  // (helpers/cover-range.mjs), no counterattacks against it, and with
  // improved cover no damage from an area effect that misses and +5 to
  // Stealth.
  registerStatusEffect({
    id: "cover",
    name: "LASTARC.ConditionCover",
    img: "icons/svg/shield.svg"
  });
  registerStatusEffect({
    id: "improvedCover",
    name: "LASTARC.ConditionImprovedCover",
    img: "icons/svg/castle.svg",
    changes: [{ key: "system.skills.stealth.misc", mode: ADD, value: "5" }]
  });

  // Helpless (Chapter 10, p.163): set by the GM on a creature that's
  // "thoroughly restrained" or otherwise at someone's mercy (unconscious
  // creatures count anyway): attacked at +5, Agi -5 for Ref, and open to
  // a Coup de Grace (helpers/combat-assist.mjs).
  registerStatusEffect({
    id: "helpless",
    name: "LASTARC.ConditionHelpless",
    img: "icons/svg/net.svg"
  });

  // Surprised (Chapter 10, p.167): set by the GM on the unaware side
  // before starting the combat (helpers/turn-order.mjs); it comes off at
  // the creature's second turn.
  registerStatusEffect({
    id: "surprised",
    name: "LASTARC.ConditionSurprised",
    img: "icons/svg/hazard.svg"
  });

  registerStatusEffect({
    id: "concealed",
    name: "LASTARC.ConditionConcealed",
    img: "icons/svg/degen.svg"
  });

  registerStatusEffect({
    id: "totalConcealment",
    name: "LASTARC.ConditionTotalConcealment",
    img: "icons/svg/invisible.svg"
  });

  // Hidden (Chapter 5, Stealth): shown while a sneaking creature is
  // hidden from anyone. Its map of who can't see it is in
  // helpers/stealth.mjs; removing this status by hand clears it.
  registerStatusEffect({
    id: HIDING_STATUS,
    name: "LASTARC.ConditionHidden",
    img: "icons/svg/mystery-man.svg"
  });

  // Confusion: 60% chance each turn to attack the nearest ally instead
  // of acting normally. The roll names the nearest ally in sight (see
  // helpers/status-checks.mjs's checkConfusionStartOfTurn); the attack
  // itself is made by hand. An ally's attack roll that beats both its
  // Ref and Will Defence removes it (confusionShakenOff, dice/core.mjs).
  registerStatusEffect({
    id: "confused",
    name: "LASTARC.ConditionConfused",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/confusion.png"
  });

  // ----- Curse (Chapter 13) — 8 named variants, each its own status so
  // several can affect the same creature at once (the book: "multiple
  // poisons and curses may affect a creature, but multiple sources of
  // the same poison or curse do not stack" — a distinct status id per
  // curse name gets that for free, same as Foundry's own toggle being
  // idempotent per id). -----

  // Curse: Agony — loses all damage-based immunities/resistances, weak
  // to all damage: LastArcActor#applyDamage treats every hit on an
  // agonised creature as "weak" (helpers/status-immunity.mjs's
  // damageAffinityFor), so its resistances and immunities stop working.
  registerStatusEffect({
    id: "cursedAgony",
    name: "LASTARC.ConditionCurseAgony",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/curse.png"
  });

  // Curse: Exhaustion — -10 to all Defences.
  registerStatusEffect({
    id: "cursedExhaustion",
    name: "LASTARC.ConditionCurseExhaustion",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/curse.png",
    changes: Object.keys(LAST_ARC.defences).map(key => (
      { key: `system.defences.${key}.misc`, mode: ADD, value: "-10" }
    ))
  });

  // Curse: Misfortune — reroll all attack rolls and skill checks,
  // keeping the lower result, and can't reroll d20s. Automated in
  // dice.mjs: attack rolls, skill checks, spellcraft and performance
  // rolls go through rollD20Contested (keep lower of two); gear
  // rerolls (natural-1 rerolls, Focused Shot, shield block rerolls) are
  // skipped; the chat Reroll button is withheld (renderChatMessageHTML
  // below); and spending a Hero Point warns that it can't reroll.
  registerStatusEffect({
    id: "cursedMisfortune",
    name: "LASTARC.ConditionCurseMisfortune",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/curse.png"
  });

  // Curse: Withering — max HP capped at 1/2 max, not affected by
  // disease. Capping a *derived* max (rather than adding a flat
  // modifier) isn't expressible as an ActiveEffect change, so this is
  // handled directly in actor.mjs's HP calc (checking actor.statuses
  // for "cursedWithering" there).
  registerStatusEffect({
    id: "cursedWithering",
    name: "LASTARC.ConditionCurseWithering",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/curse.png"
  });

  // Curse: Dim — max MP capped at 1/2 max. Same reasoning as Withering
  // above — handled in actor.mjs's MP calc.
  registerStatusEffect({
    id: "cursedDim",
    name: "LASTARC.ConditionCurseDim",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/curse.png"
  });

  // Curse: Doom — dies in 1d4+1 turns (a death effect). The countdown
  // is rolled and ticked down automatically each of the doomed
  // creature's own turns — see helpers/status-checks.mjs's
  // checkDoomCountdown.
  registerStatusEffect({
    id: "cursedDoom",
    name: "LASTARC.ConditionCurseDoom",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/curse.png"
  });

  // Curse: Lycanthropy / Vampyrism — the contracted-but-not-yet-turned
  // stage (Chapter 15, Accursed Bite / Create Spawn): if not removed
  // before the next full moon (lycanthropy) or within three days
  // (vampyrism), the GM replaces it with the Affliction item, which
  // carries the real mechanics (data/item-affliction.mjs). Liches and
  // the afflicted are immune to both (LAST_ARC.statusImmunityIds).
  registerStatusEffect({
    id: "cursedLycanthropy",
    name: "LASTARC.ConditionCurseLycanthropy",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/curse.png"
  });
  registerStatusEffect({
    id: "cursedVampyrism",
    name: "LASTARC.ConditionCurseVampyrism",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/curse.png"
  });

  // Disease: "always treats its current HP as its max HP and cannot
  // take recovery actions." The HP-freeze is automated as a block on
  // any healing gain (see LastArcActor#applyHealing and
  // #restAndRecover) rather than an ActiveEffect change, since it's a
  // behavior (ignore all healing), not a flat modifier. "Cannot take
  // recovery actions" is enforced in LastArcActor#takeRecoveryStep.
  registerStatusEffect({
    id: "diseased",
    name: "LASTARC.ConditionDiseased",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/disease.png"
  });

  // Drench: cold/electric (this system's "ice"/"lightning" damage
  // types) deals +2 dice to a drenched creature — see dice.mjs's
  // rollWeaponDamage. 25% chance to end at the end of each of the
  // drenched creature's turns — see helpers/status-checks.mjs's
  // checkDrenchEndOfTurn.
  registerStatusEffect({
    id: "drenched",
    name: "LASTARC.ConditionDrenched",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/drench.png"
  });

  // Oil: fire damage deals +2 dice to an oiled creature — see
  // dice.mjs's rollWeaponDamage. 25% chance to end at the end of each
  // of the oiled creature's turns — see checkOilEndOfTurn.
  registerStatusEffect({
    id: "oiled",
    name: "LASTARC.ConditionOiled",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/oil.png"
  });

  // Paralysis: 25% chance each turn to become flat-footed and unable
  // to act until the next turn — see checkParalysisStartOfTurn. Never
  // ends on its own (removed only via Medicine, items, or magick, same
  // as poison/persistent conditions generally).
  registerStatusEffect({
    id: "paralysed",
    name: "LASTARC.ConditionParalysis",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/paralysis.png"
  });

  // Petrify: flat-footed, no actions, not helpless; a creature petrified
  // for a full hour dies. The flat-footed half is automated the same
  // way as the Flat-Footed status itself (actor.mjs's Reflex Defence
  // calc checks for "petrified" directly). The action-block is enforced by
  // helpers/action-limits.mjs; the 1-hour death timer (world time) and
  // "can't be moved" are in helpers/petrify.mjs.
  registerStatusEffect({
    id: "petrified",
    name: "LASTARC.ConditionPetrified",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/petrification.png"
  });

  // Silence: can't use skills requiring vocalization. Automated for the
  // clearly-named ones this system already rolls as their own action —
  // Spellcraft (casting) and bardic Perform — by refusing the roll with
  // a warning (see dice.mjs's rollSpellCast/rollPerformanceUse). The
  // book's own "etc." (Persuasion and similar) isn't auto-blocked since
  // this system doesn't distinguish vocal from non-vocal skill checks
  // in its generic rollSkill — a GM reminder for those.
  registerStatusEffect({
    id: "silenced",
    name: "LASTARC.ConditionSilenced",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/silence.png"
  });

  // Sleep: flat-footed, no actions, not helpless; any damage wakes the
  // sleeper unless it's from a poison/effect applied beforehand. The
  // flat-footed half is automated the same way as Petrify above. Waking
  // on damage is automated in actor.mjs's applyDamage (skipped for
  // poison/recurring-effect damage via its own wakesSleeper:false —
  // see dice.mjs's rollPoisonEffect). 25% chance to end at the end of
  // each turn — see checkSleepEndOfTurn. The action-block is enforced by
  // helpers/action-limits.mjs, same as Petrify/Paralysis.
  registerStatusEffect({
    id: "asleep",
    name: "LASTARC.ConditionAsleep",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/sleep.png"
  });

  // Slow: movement halved (minimum 1 square) — conditional math with a
  // floor, not expressible as an ActiveEffect change, so it's handled
  // directly in actor.mjs's speed calc. -10 to Acrobatics/Athletics IS
  // a flat modifier, so that part is real changes below.
  registerStatusEffect({
    id: "slowed",
    name: "LASTARC.ConditionSlowed",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/slow.png",
    changes: [
      { key: "system.skills.acrobatics.misc", mode: ADD, value: "-10" },
      { key: "system.skills.athletics.misc", mode: ADD, value: "-10" }
    ]
  });

  // Toad: -10 to all Defences, attack rolls (Weapon Skills), skill
  // checks, and damage rolls (weapon damage only — see
  // damageBonusMisc's own comment in actor-character.mjs); treated as
  // tiny; no benefit from equipment; can't use class features, talents,
  // spells, technicks, or other abilities. The numeric -10s are real
  // changes below; being treated as tiny and losing all equipment/
  // ability benefits would mean suppressing every equipped item's
  // bonuses and disabling every owned ability while this is active — a
  // much larger change than this system's item/ability architecture
  // supports today, so that part is a GM reminder.
  registerStatusEffect({
    id: "toad",
    name: "LASTARC.ConditionToad",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/toad.png",
    changes: [
      ...Object.keys(LAST_ARC.defences).map(key => (
        { key: `system.defences.${key}.misc`, mode: ADD, value: "-10" }
      )),
      ...Object.keys(LAST_ARC.weaponSkills).map(key => (
        { key: `system.weaponSkills.${key}.misc`, mode: ADD, value: "-10" }
      )),
      ...Object.keys(LAST_ARC.skills).map(key => (
        { key: `system.skills.${key}.misc`, mode: ADD, value: "-10" }
      )),
      { key: "system.damageBonusMisc", mode: ADD, value: "-10" }
    ]
  });

  // Zombify: healing instead deals an equal amount of unaspected
  // damage; no healing from rest. Automated in LastArcActor#applyHealing
  // (redirects into applyDamage) and #restAndRecover (skips HP recovery
  // for any persistent condition, zombify included).
  registerStatusEffect({
    id: "zombified",
    name: "LASTARC.ConditionZombified",
    img: "systems/last-arc-tactics-analogue/assets/icons/statuses/zombify.png"
  });

  // Charm (Chapter 8, the Charm spell): treats the caster's allies as
  // its allies and their enemies as its enemies. Who it fights for is
  // the GM's to run; immunity to mind effects is automated in
  // helpers/spell-conditions.mjs, and it ends on damage or on moving
  // down the Break Gauge (LastArcActor#applyDamage / #_preUpdate).
  registerStatusEffect({
    id: "charmed",
    name: "LASTARC.ConditionCharmed",
    img: "icons/svg/angel.svg"
  });

  // Encumbered (Chapter 10, applied by the Gravity spell): the same
  // condition heavy armour and overloaded Bulk give (helpers/encumbrance.mjs):
  // 3/4 speed and no flying. It never overencumbers on its own.
  registerStatusEffect({
    id: "encumbered",
    name: "LASTARC.ConditionEncumbered",
    img: "icons/svg/downgrade.svg"
  });

  // Incorporeal (the Phase spell): the creature counts as having the
  // Incorporeal Additional Trait — half physical damage, immune to oil,
  // drench and grabbed, Agi for unarmed attacks — through
  // helpers/additional-traits.mjs's isIncorporeal. Corporeal is Phase
  // cast on a creature that already has the trait: it loses it for the
  // spell's duration.
  registerStatusEffect({
    id: "incorporeal",
    name: "LASTARC.ConditionIncorporeal",
    img: "icons/svg/aura.svg"
  });
  registerStatusEffect({
    id: "corporeal",
    name: "LASTARC.ConditionCorporeal",
    img: "icons/svg/cancel.svg"
  });

  console.log("Last Arc: Tactics Analogue | Ready");
});

// Summoning's GM relay (helpers/summoning.mjs): a player's summon asks
// the active GM's client to create the summoned Actor and its Token(s),
// which players normally can't do themselves.
Hooks.once("ready", () => registerSummoningSocket());
// Talent marks and damage over time on creatures the user doesn't own
// go through the same GM relay (helpers/talent-marks.mjs).
Hooks.once("init", () => registerGMOps({ ...TALENT_GM_OPS, ...PET_GM_OPS, ...RIDING_GM_OPS, ...ACTOR_GM_OPS, ...AREA_GM_OPS, ...FORCED_MOVEMENT_GM_OPS, ...PICKPOCKET_GM_OPS }));
// Riding a pet or mount (helpers/riding.mjs), and Familiar's shared buffs (helpers/pets.mjs).
registerRidingHooks();
registerFamiliarHooks();
// Attitudes tab, Keep as named NPC, and attitude cleanup (helpers/attitudes.mjs).
Hooks.once("init", () => registerAttitudeSettings());
Hooks.once("init", () => registerPickpocketSettings());
registerPickpocketHooks();
Hooks.once("init", () => registerLightSettings());
registerLightHooks();
registerStealthHooks();
registerAttitudeHooks();
// Sides: the Secret side picker and the charmed border (helpers/sides.mjs).
registerSideHooks();
// NPC disposition and starting attitude from temperament (helpers/temperament-defaults.mjs).
registerTemperamentHooks();
// "Block for" buttons on Shield Ally cards (helpers/guard-talents.mjs).
Hooks.once("init", () => registerGuardHooks());
registerAdvancedTalentHooks();
// Divine Intervention: an ally under a Bishop's oratory drops to 0 HP (helpers/perform-talents.mjs).
Hooks.on("updateActor", (actor, changed) => {
  if (foundry.utils.hasProperty(changed, "system.resources.hp.value")) divineIntervention(actor, changed);
});

/**
 * Pets (helpers/pets.mjs): the pet rises with its owner's level (GM
 * side), Dragonheart catches a pet dragon at 0 HP (GM side), and
 * Wardscale offers to undo a pet dragon's step down the Break Gauge.
 */
Hooks.on("updateItem", (item, changed) => {
  if (!game.user.isActiveGM || !["class", "advancedClass"].includes(item.type)) return;
  if (!foundry.utils.hasProperty(changed, "system.level")) return;
  const owner = item.parent;
  if (owner?.documentName === "Actor" && owner.getFlag(game.system.id, PET_FLAG)) syncPetLevel(owner);
});
Hooks.on("preUpdateActor", (actor, changed, options) => {
  if (actor.getFlag(game.system.id, PET_OF_FLAG) && foundry.utils.hasProperty(changed, "system.breakGauge.value")) {
    options.lastArcGaugeBefore = actor.system.breakGauge?.value ?? 0;
  }
});
Hooks.on("updateActor", (actor, changed, options) => {
  if (!actor.getFlag(game.system.id, PET_OF_FLAG)) return;
  if (game.user.isActiveGM && foundry.utils.hasProperty(changed, "system.resources.hp.value")) dragonheart(actor);
  if (options.lastArcGaugeBefore !== undefined) wardscale(actor, options.lastArcGaugeBefore);
});

// Class items dragged from the system's Classes compendium reference
// their Class Features there (build-compendiums.js rewrites the links),
// and fromUuidSync only returns a compendium document once its pack is
// loaded. Load it once, then re-prepare whatever carries a class.
let classPackLoad = null;
const isClassItem = i => i.type === "class" || i.type === "advancedClass";
function usesClassPack(item) {
  if (!isClassItem(item)) return false;
  const uuids = item.system?.featureUuids ?? [];
  // No links at all: LastArcItem falls back to the features named for
  // the class, which may only exist in the compendium.
  if (!uuids.length) return !game.items.some(i => i.type === "classFeature" && i.name.startsWith(`${item.name}: `));
  return uuids.some(u => u.startsWith(`Compendium.${game.system.id}.classes.`));
}
function loadClassFeaturePack() {
  const pack = game.packs.get(`${game.system.id}.classes`);
  if (!pack) return Promise.resolve();
  classPackLoad ??= pack.getDocuments().then(() => {
    for (const item of game.items.filter(isClassItem)) item.reset();
    for (const actor of game.actors.filter(a => a.items.some(isClassItem))) {
      actor.reset();
      if (actor.sheet?.rendered) actor.sheet.render();
    }
  });
  return classPackLoad;
}
// Give every existing world item its stable key, once (helpers/item-keys.mjs).
Hooks.once("ready", () => migrateItemKeys());

Hooks.once("ready", () => {
  if (game.items.some(usesClassPack) || game.actors.some(a => a.items.some(usesClassPack))) loadClassFeaturePack();
});
Hooks.on("createItem", (item, options, userId) => {
  if (usesClassPack(item)) loadClassFeaturePack();
  // Elven Heritage (Half-Elf): pick the Defence that gets +2.
  elvenHeritagePrompt(item, userId);
});

// Toughness (Barbarian): once per encounter, refuse a step down the Break Gauge.
Hooks.on("preUpdateActor", (actor, changed, options) => toughnessPreUpdate(actor, changed, options));
Hooks.on("updateActor", (actor, changed, options) => { toughnessOffer(actor, options); });

// Item Piles (https://github.com/fantasycalendar/FoundryVTT-ItemPiles) —
// see helpers/item-piles-integration.mjs for the full config; this only
// registers a listener for a hook Item Piles fires itself once IT is
// ready, so it's a no-op with the module not installed/active.
registerItemPilesIntegration();

// Movement (helpers/movement.mjs): each turn's speed budget, movement
// types and the token ruler, on Foundry's own token movement.
registerMovementHooks();
// Occupied squares, Charge/Sprint/Disengage paths and Juke (helpers/movement-rules.mjs).
registerMovementRuleHooks();
// Pushes, pulls, falls, Gravity's landing, Teleport, Entangle's break free (helpers/forced-movement.mjs).
registerForcedMovementHooks();
// Movement talents (Waltz, Blitz, Strafe, No Escape, Fleche, Pinning Shot...) and Increase Speed (helpers/movement-talents.mjs).
registerMovementTalentHooks();
registerBowTalentHooks();
// Rough terrain: big creatures, terrain sources, Light-footed and Surefooted (helpers/terrain.mjs).
registerTerrainHooks();
// Climbable Surface regions: Athletics climb DCs, the Climbing status, falls (helpers/climbing.mjs).
registerClimbingHooks();
// Hold Breath and the Underwater status (helpers/breath.mjs).
registerBreathHooks();
// Water regions: swim checks, sinking (helpers/swimming.mjs).
registerSwimmingHooks();
// Narrow Surface regions: balance checks, half speed, falls (helpers/balancing.mjs).
registerBalancingHooks();
// Hazard regions: fire, smoke, storms, extreme heat and cold (helpers/hazard-zones.mjs).
registerHazardZoneHooks();
// Overgrowth's briar and the Damaging Zone behaviour (helpers/spell-zones.mjs);
// pinned under a falling object (helpers/falling-objects.mjs).
registerSpellZoneHooks();
registerFallingObjectHooks();

// Fight Defensively: movement past a shift (1 square) ends it.
registerFightDefensivelyHooks();

// Counterattacks: offer one when a token leaves a threatened square or
// takes a provoking action (helpers/counterattacks.mjs).
registerCounterattackHooks();
// Activate Trap prompts when an enemy moves into or out of a trapped square.
registerTrapActivationHooks();
// Grabs stack per grabber; grab cards offer the target Break Free.
registerGrabHooks();
// A combatant added mid-fight acts last that round (Joining Combat, p.167).
registerJoiningCombatHooks();
registerPetrifyHooks();

/**
 * Start of a combatant's turn (Chapter 10 and everything that ticks "at
 * the start of your turn"): one routine, run by the active GM, in a fixed
 * order, so each step sees the one before it finished. A step that
 * throws is logged and the rest still run.
 *
 *  1. Actions reset (Combat Tracker integration, Chapter 10), then
 *     start-of-turn gear (Pridwen, Bone Shield), after the reset since a
 *     cursed turn loss spends the actions it just restored.
 *  2. Round-1 flat-footed and the surprise round (helpers/turn-order.mjs),
 *     and the knocked-out Vit check every 10 turns (helpers/unconscious.mjs).
 *  3. Recurring effects: poisons, diseases, spell damage over time
 *     (helpers/recurring-effects.mjs).
 *  4. Summons: an Aeon's duration (5 + Mnd turns), Focus/Blood Frenzy,
 *     Blood Pact, Beast Shape's duration (helpers/summoning.mjs). A
 *     character in Beast Shape takes their turn as the form, so their own
 *     summon still counts down.
 *  5. Status and talent upkeep (Chapter 13, helpers/status-checks.mjs and
 *     the talent helpers): "until the start of your next turn" effects
 *     end, talent states and marks count down, Fear's lost turn takes
 *     hold, then Confusion, Paralysis, Doom and Fast Healing.
 *
 * The sheet's Reset Actions button still works without a GM client.
 */
async function startOfTurn(combat, actor) {
  const step = async (label, fn) => {
    try { await fn(); } catch (err) { console.error(`Last Arc | start of turn (${label}) failed for ${actor.name}`, err); }
  };
  await step("actions", async () => {
    await actor.resetActions();
    await startOfTurnGear(actor);
  });
  // Cursed gear that strikes at the start of the turn (helpers/cursed-gear.mjs).
  await step("curses", () => startOfTurnCurses(actor));
  await step("awareness", async () => {
    await startOfTurnAwareness(combat, actor);
    await countKnockoutTurn(actor);
    // Aid runs out, Sprint's flat-footed ends (helpers/combat-assist.mjs).
    await startOfTurnAssist(actor);
  });
  await step("recurring", async () => {
    for (const effect of getActiveRecurringEffects(actor)) await triggerRecurringEffect(effect);
  });
  await step("summons", async () => {
    const owner = await shapeOwner(actor);
    await tickSummonDuration(owner);
    await startOfSummonerTurn(owner);
    await tickBeastShape(actor);
  });
  await step("statuses", async () => {
    await expireCasterTimedStatuses(combat, actor);
    // Spell buffs and debuffs "until the start of your next turn" / "for N turns".
    await tickCasterSpellEffects(combat, actor, "start");
    // Talent temporary HP "until the start of your next turn" (Seraph's Pact).
    await expireTalentTempHp(actor);
    await tickTalentStates(actor);
    // Fascinate and the like count down; Lacerate / Pestilence damage lands.
    await tickSourceMarks(actor);
    await triggerTalentDots(actor);
    await expirePrayer(actor);
    await startOfTurnActionLimits(actor);
    // Cold spells / Numbing Cold / a pin: actions lost this turn; this creature's own pins end.
    await startOfTurnLostActions(actor);
    await endPinsBy(actor);
    // Ruse ends; this creature's feints count down (helpers/skill-actions.mjs).
    await startOfTurnFeints(actor);
    await checkConfusionStartOfTurn(actor);
    await checkParalysisStartOfTurn(actor);
    await checkDoomCountdown(actor);
    await checkFastHealingStartOfTurn(actor);
  });
  // Holding breath: count the turn, the Vit check, drowning (helpers/breath.mjs).
  await step("breath", async () => startOfTurnBreath(actor));
  // A storm's "cannot move until the start of their next turn" ends (helpers/hazard-zones.mjs).
  await step("hazards", async () => startOfTurnHazards(actor));
  // This caster's Overgrowth counts down (helpers/spell-zones.mjs).
  await step("spell zones", async () => tickSpellZones(actor));
  // Sacrosanctity's immunities from this caster end (helpers/advanced-talents.mjs).
  await step("advanced talents", async () => endSacrosanctity(actor));
}

Hooks.on("updateCombat", async (combat, changed) => {
  if (!("turn" in changed) && !("round" in changed)) return;
  if (!game.user.isActiveGM) return;
  // A newcomer's first turn is next round, on its initiative (helpers/joining-combat.mjs).
  if (await skipNewcomerTurn(combat)) return;
  // A held turn that already started this round doesn't start again (helpers/turn-order.mjs).
  if (isRepeatTurnStart(combat)) return;
  const actor = combat.combatant?.actor;
  // An Attack Run's -2 Ref ends at the start of the pilot's (or vessel's) next turn.
  if (actor) await startOfTurnNaval(actor);
  if (!actor || !["character", "npc", "beast"].includes(actor.type)) return;
  await startOfTurn(combat, actor);
});

/**
 * Summoned creatures are destroyed (and unsummoned) at 0 HP or the
 * bottom of the Break Gauge (Summon Elemental, p.43).
 */
Hooks.on("updateActor", (actor, changed) => {
  if (!game.user.isActiveGM) return;
  const touched = foundry.utils.hasProperty(changed, "system.resources.hp.value")
    || foundry.utils.hasProperty(changed, "system.breakGauge.value");
  if (!touched) return;
  if (actor.getFlag(game.system.id, "summoned")) checkSummonDestroyed(actor);
  // Knocked out or killed in Beast Shape: revert at once.
  if (actor.getFlag(game.system.id, "shapeOf")) checkBeastShapeDown(actor);
});

/**
 * The same for an unlinked summoned token (Call of the Wild's beasts),
 * whose HP lives on the token's own actor data.
 */
Hooks.on("updateToken", (tokenDoc, changed) => {
  if (!game.user.isActiveGM || tokenDoc.actorLink || !changed.delta) return;
  const actor = tokenDoc.actor;
  if (!actor?.getFlag(game.system.id, "summoned")) return;
  // Mirror a shared HP/MP pool first, so a 0-HP dismissal sees both tokens.
  syncSharedPool(tokenDoc, changed).then(() => checkSummonDestroyed(actor));
});

/** A form going unconscious or dead by status, not HP. */
Hooks.on("createActiveEffect", (effect) => {
  if (!game.user.isActiveGM) return;
  const actor = effect.parent;
  if (actor?.documentName === "Actor" && actor.getFlag(game.system.id, "shapeOf")
      && (effect.statuses?.has("unconscious") || effect.statuses?.has("dead"))) checkBeastShapeDown(actor);
});

/**
 * Token HUD: Summon and Beast Shape buttons for characters who can
 * summon or shapeshift (and for a character's current form), opening
 * the same menus as the sheet.
 */
Hooks.on("renderTokenHUD", async (hud, html) => {
  const root = html instanceof HTMLElement ? html : html?.[0];
  const actor = hud.object?.actor;
  if (!root || !actor?.isOwner) return;
  const column = root.querySelector(".col.left") ?? root.querySelector(".col.right");
  if (!column) return;
  const character = await shapeOwner(actor);
  const addButton = (icon, title, onClick) => {
    const button = document.createElement("button");
    button.type = "button";
    button.classList.add("control-icon", "last-arc-hud-button");
    button.dataset.tooltip = title;
    button.innerHTML = `<i class="fa-solid ${icon}"></i>`;
    button.addEventListener("click", (event) => { event.preventDefault(); onClick(); });
    column.append(button);
  };
  if (character && getSummoningContext(character)) addButton("fa-hat-wizard", game.i18n.localize("LASTARC.SummonMenuTitle"), () => LastArcSummonMenu.open(character));
  if (character && getShapeContext(character)) addButton("fa-paw", game.i18n.localize("LASTARC.BeastShape"), () => LastArcShapeMenu.open(character));
});

// Captured by the preUpdateCombat hook just below, immediately before
// each turn/round advance, so the updateCombat hook after it (end-of-
// turn Status Effect checks) knows which combatant's turn just ended —
// Foundry's updateCombat only exposes the combatant whose turn is now
// starting, not the one that just finished. Module-scoped rather than a
// flag/setting since it only needs to survive from one hook to the very
// next (both fire synchronously, back to back, for the same update).
let lastTurnActor = null;

Hooks.on("preUpdateCombat", (combat, changed, options) => {
  if (!("turn" in changed) && !("round" in changed)) return;
  // Hold Turn / Act Now move the turn without ending anyone's turn.
  lastTurnActor = options?.lastArcHold ? null : (combat.combatant?.actor ?? null);
});

/**
 * End-of-turn Status Effect checks (Chapter 13): Drench, Oil, and Sleep
 * all roll their 25%-chance-to-end at the end of the afflicted
 * combatant's own turn (not the start of their next one) — using the
 * combatant captured by preUpdateCombat, above, right before this same
 * turn/round advance. See helpers/status-checks.mjs.
 */
Hooks.on("updateCombat", async (combat, changed) => {
  if (!("turn" in changed) && !("round" in changed)) return;
  if (!game.user.isActiveGM) return;

  const actor = lastTurnActor;
  lastTurnActor = null;
  if (!actor || (!["character", "npc", "beast"].includes(actor.type))) return;

  // Spell debuffs "until the end of your next turn" (Luminescence, Black Hole).
  await tickCasterSpellEffects(combat, actor, "end");
  // Power Attack's +1 die lasts until the end of your turn.
  if (actor.getFlag(game.system.id, "powerAttack")) await actor.unsetFlag(game.system.id, "powerAttack");
  // Eternal Servitude: this summoner's fallen undead rise (helpers/summoning.mjs).
  await endOfSummonerTurn(actor);
  // Self-Sacrifice's temporary MP and Spelleater's temporary HP (helpers/guard-talents.mjs).
  await expireNextTurnPools(actor);
  // Berserkergang's reroll and Mark of Death's time limit (helpers/class-feature-actions.mjs).
  await berserkEndOfTurn(actor);
  await expireMarkOfDeath(actor);
  // Gandring's hunger (helpers/cursed-gear.mjs).
  await endOfTurnCurses(actor);
  await checkDrenchEndOfTurn(actor);
  await checkOilEndOfTurn(actor);
  await checkSleepEndOfTurn(actor);
  // Fire, smoke and storms attack a creature that ends its turn in them (helpers/hazard-zones.mjs).
  try { await endOfTurnHazards(combat, actor); } catch (err) { console.error(`Last Arc | hazards failed for ${actor.name}`, err); }
  // Battle Trance's extended strike spell and Effusion; what Ironside held lands.
  try {
    await endOfTurnTalentStates(actor);
    await endOfTurnIronside(actor);
  } catch (err) { console.error(`Last Arc | advanced talents failed for ${actor.name}`, err); }
});

/**
 * Second Wind's once-per-encounter cap (Chapter 10, p.165 — only ever
 * relevant once a character has more than one daily use via the Extra
 * Second Wind technick) resets whenever a new encounter begins, the
 * same way the action economy resets each turn above.
 */
Hooks.on("combatStart", async (combat) => {
  if (!game.user.isActiveGM) return;

  const actors = combat.combatants
    .map(c => c.actor)
    .filter(actor => (actor?.type === "character" || actor?.type === "npc") && actor.system.secondWind?.usedThisEncounter > 0);

  for (const actor of actors) {
    await actor.update({ "system.secondWind.usedThisEncounter": 0 });
  }
  // Once-per-encounter talents (Spell Mastery's Focused Spell).
  for (const actor of new Set(combat.combatants.map(c => c.actor).filter(Boolean))) {
    await resetTalentUses(actor, "encounter");
  }
  // Terrorise: enemies already within 4 squares are tested now.
  await updateTerrorise();
  // Round-1 flat-footed and the surprise round (helpers/turn-order.mjs).
  await startCombatAwareness(combat);
});

// Hold Turn and Act Now in the GM's combat tracker menu. Both hook names
// are listened to, for the AppV2 tracker and the older one.
Hooks.on("getCombatantContextOptions", (app, options) => combatantContextOptions(options));
Hooks.on("getCombatTrackerEntryContext", (html, options) => combatantContextOptions(options));

/**
 * Terrorise (Fell Knight): moving tokens test enemies coming within 4
 * squares for the first time, and switch Terrorise's -2 on or off with
 * the distance (helpers/talent-marks.mjs). GM side.
 */
Hooks.on("updateToken", (tokenDoc, changed) => {
  if (!("x" in changed) && !("y" in changed)) return;
  if (!game.user.isActiveGM || !game.combat?.started) return;
  // After the move's animation has updated the token's position.
  setTimeout(() => updateTerrorise(), 50);
});

/**
 * Persistent Break Gauge steps from cursed gear (Bloodstring Lyre) last
 * for the encounter: cleared when the combat ends.
 */
/**
 * World time: out-of-combat performances (Jack Tar Chantey...) last 1
 * hour, and a creature petrified for 1 hour dies (helpers/petrify.mjs).
 */
Hooks.on("updateWorldTime", async (worldTime) => {
  if (!game.user.isActiveGM) return;
  const actors = [...(game.actors?.contents ?? []), ...(canvas?.tokens?.placeables?.map(t => t.actor) ?? [])];
  await expireTimedSpellEffects(actors, worldTime);
  await checkPetrifyDeaths(actors, worldTime);
});

Hooks.on("deleteCombat", async (combat) => {
  if (!game.user.isActiveGM) return;
  // Spell zones (Overgrowth) end with the encounter (helpers/spell-zones.mjs).
  if (combat.started) await endEncounterSpellZones();
  // Round-1 flat-footed and surprise that never got to come off.
  await endCombatAwareness(combat);
  // Offer the XP for the defeated enemies (helpers/advancement.mjs). Not awaited: it waits on the GM.
  if (combat.started) awardCombatXp(combat);
  // Soul Hunter's ghosts last for the encounter.
  for (const actor of new Set(combat.combatants.map(c => c.actor).filter(Boolean))) {
    await endEncounterMinions(await shapeOwner(actor));
  }
  // Spell buffs and debuffs last for the encounter at most.
  await endEncounterSpellEffects([...combat.combatants.map(c => c.actor), ...(canvas?.tokens?.placeables?.map(t => t.actor) ?? [])]);
  // Talent marks (Provoke, Terrorise, Expose, Condemn...) last for the encounter.
  await endEncounterMarks([...new Set(canvas?.tokens?.placeables?.map(t => t.actor).filter(Boolean) ?? []), ...combat.combatants.map(c => c.actor).filter(Boolean)]);
  for (const actor of combat.combatants.map(c => c.actor)) {
    if (actor?.getFlag(game.system.id, "gearPersistentSteps")) await actor.unsetFlag(game.system.id, "gearPersistentSteps");
    // Blood Rite's steps were part of those (helpers/combat-talents.mjs).
    if (actor) await clearBloodRiteSteps(actor);
    if (actor) await resetTalentUses(actor, "encounter");
    if (actor) await endTalentStates(actor);
    // Magnum Opus's temporary hero points and Self-Sacrifice's temporary MP.
    if (actor) await endEncounterPools(actor);
    // Hunter's Mark, Mark of Death, Poor Equipment, Equivalent Exchange's temporary HP.
    if (actor) await endEncounterClassFeatures(actor);
    // Aid, Suppress and Sprint's check count (helpers/combat-assist.mjs).
    if (actor) await endEncounterAssist(actor);
    // Ironside: anything still held lands now.
    if (actor) await endOfTurnIronside(actor, { force: true });
  }
  await endSacrosanctity(null, { all: true });
});

/**
 * Generic manual "Reroll" chat button (Chapter 5's "Rerolling Skills"
 * framework, generalized): "A number of racial traits, talents, and
 * class features allow a character to reroll skill checks, either
 * keeping the second result or keeping the higher result." Rather than
 * hardcode every one of the dozens of individually-named sources (Hero
 * Points p.171 — "reroll a d20" — the Torban of Truth's "reroll natural
 * 1's on Perform Instrument checks", and so on), every attack roll/
 * skill check dice.mjs posts via postD20Roll carries a `rerollable` flag
 * (the roll's own already-resolved formula — see Roll#formula — needs no
 * separate data object to redo it); this hook reads that flag and offers
 * a reroll that keeps the new result (Hero Points, "keeping the second
 * result") and one that keeps the higher. One reroll per
 * roll (Chapter 5: "they may use each reroll, but one at a time"),
 * enforced by a `rerollUsed` flag set on click, which also makes the
 * button disappear on the next re-render. Omitted entirely for an actor
 * currently cursed with Misfortune ("the cursed creature cannot reroll
 * d20 results" — Chapter 13).
 */
registerLethalBlowHooks();

Hooks.on("renderChatMessageHTML", (message, html) => {
  const rerollable = message.getFlag(game.system.id, "rerollable");
  if (!rerollable || message.getFlag(game.system.id, "rerollUsed")) return;

  const actor = rerollable.actorUuid ? fromUuidSync(rerollable.actorUuid) : null;
  if (actor?.statuses?.has("cursedMisfortune")) return;

  // Two buttons: a plain reroll keeps the new result, even if worse (Hero
  // Points, and every "keeping the second result" trait); the other keeps
  // the higher (the "keeping the higher result" sources). Either one uses
  // up this card's reroll.
  const buttons = [];
  const makeButton = (labelKey, keepHigher) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "last-arc-reroll-button";
    button.textContent = game.i18n.localize(labelKey);
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      for (const b of buttons) b.disabled = true;
      button.textContent = game.i18n.localize("LASTARC.RerollUsed");

      await message.setFlag(game.system.id, "rerollUsed", true);

      const originalTotal = message.rolls?.[0]?.total ?? null;
      const reroll = await new Roll(rerollable.formula).evaluate();
      const kept = (keepHigher && originalTotal !== null && originalTotal >= reroll.total) ? originalTotal : reroll.total;

      await reroll.toMessage({
        speaker: message.speaker,
        flavor: `<div class="last-arc-attack"><strong>${game.i18n.localize("LASTARC.RerollResult")}</strong>`
          + `<div class="attack-note">${game.i18n.format("LASTARC.RerollComparison", {
            original: originalTotal ?? "?",
            reroll: reroll.total,
            kept
          })}</div></div>`
      });
    });
    buttons.push(button);
  };
  makeButton("LASTARC.RerollButton", false);
  makeButton("LASTARC.RerollKeepHigherButton", true);

  const content = html.querySelector?.(".message-content") ?? html;
  for (const button of buttons) content?.appendChild?.(button);
});

// Hero Point buttons (reroll, +1d6) on every d20 card — helpers/hero-points.mjs.
Hooks.on("renderChatMessageHTML", (message, html) => addHeroPointButtons(message, html));

/**
 * Damage Affinities (Chapter 11) auto-sync from dropped trait chips:
 * the Main > Core traits panel's Immunity/Resistance/Weakness rows (see
 * traits-panel.hbs) are plain descriptive "trait" Items with no
 * mechanics of their own — but if one happens to be named after a real
 * damage type (by key or localized label, case-insensitive — "Fire",
 * "ice", "Slashing"...), it's clearly meant to drive the actual Damage
 * Affinities dropdowns on the Effects tab (see actor-sheet.mjs's
 * context.damageAffinities and LastArcActor#applyDamage's damageType
 * option), not just sit there as a label. A chip that doesn't name a
 * damage type (e.g. "Fear effects", or a Chapter 15 status-immunity like
 * "Poison"/"Petrify") is left alone, same as always.
 *
 * Only ever *sets* an affinity, never silently overwrites one the GM/
 * player has since changed to something else by hand — deleting or
 * renaming away from a match only reverts the dropdown back to
 * "normal" if it's still exactly the value that chip set in the first
 * place (see the deleteItem hook below).
 */
function matchDamageTypeKey(name) {
  if (!name) return null;
  const normalized = name.trim().toLowerCase();
  for (const [key, labelKey] of Object.entries(LAST_ARC.damageTypes)) {
    if (key.toLowerCase() === normalized) return key;
    if (game.i18n.localize(labelKey).toLowerCase() === normalized) return key;
  }
  return null;
}

const TRAIT_CATEGORY_AFFINITY = {
  immunity: "immune",
  resistance: "resistant",
  weakness: "weak"
};

async function syncDamageAffinityFromTrait(item) {
  if (item.type !== "trait") return;
  const affinity = TRAIT_CATEGORY_AFFINITY[item.system.category];
  if (!affinity) return;

  const actor = item.actor;
  if (!actor || (!["character", "npc", "beast"].includes(actor.type)) || !actor.isOwner) return;

  const damageKey = matchDamageTypeKey(item.name);
  if (!damageKey) return;

  if (actor.system.damageAffinities?.[damageKey] !== affinity) {
    await actor.update({ [`system.damageAffinities.${damageKey}`]: affinity });
  }
}

Hooks.on("createItem", (item) => { syncDamageAffinityFromTrait(item); });
Hooks.on("updateItem", (item) => { syncDamageAffinityFromTrait(item); });

Hooks.on("deleteItem", async (item) => {
  if (item.type !== "trait") return;
  const affinity = TRAIT_CATEGORY_AFFINITY[item.system.category];
  if (!affinity) return;

  const actor = item.actor;
  if (!actor || (!["character", "npc", "beast"].includes(actor.type)) || !actor.isOwner) return;

  const damageKey = matchDamageTypeKey(item.name);
  if (!damageKey) return;

  // Only clear a dropdown this exact chip set — never clobber a value
  // some other source (another chip, a manual edit) has since taken
  // over.
  if (actor.system.damageAffinities?.[damageKey] === affinity) {
    await actor.update({ [`system.damageAffinities.${damageKey}`]: "normal" });
  }
});

/**
 * Token size auto-sync from Creature Size (Chapter 10).
 * ---------------------------------------------------------------------
 * Sizing a token by hand every time a Size item is dropped/changed/
 * removed is exactly the kind of busywork the bestiary/vehicle macros
 * already exist to avoid, so this mirrors that automation for the sheet
 * itself: whenever a Character/NPC/Beast's singleton "size" Item is
 * created, changed to a different sizeKey, or removed, and whenever a
 * Vehicle's own system.details.size field changes, its token's grid
 * footprint (LAST_ARC.sizeTokenScale) is applied automatically.
 *
 * Two things are updated, both best-effort (a permission error on
 * either is swallowed rather than surfaced — the actor-level change
 * itself, the part every owner can always do, has already gone through
 * by the time either is attempted):
 *  - The actor's prototype token (system.details.size/sizeKey lives on
 *    the actor the owning player controls, so this part works for a
 *    player resizing their own character, not just the GM).
 *  - Any already-placed, actor-linked tokens for it, across every scene
 *    (not just the currently-viewed one) — gated to the GM, since
 *    resizing another scene's placed Token documents needs permissions
 *    an ordinary player normally doesn't hold, and failing silently for
 *    them would just be confusing. A player's own linked token on the
 *    CURRENTLY VIEWED scene still resizes immediately even so, because
 *    Foundry re-renders a linked, canvas-rendered token directly from
 *    its prototype the moment the actor updates.
 */
function tokenScaleForSize(sizeKey) {
  return LAST_ARC.sizeTokenScale[sizeKey] ?? LAST_ARC.sizeTokenScale.medium;
}

const SIZED_ACTOR_TYPES = ["character", "npc", "beast", "vehicle"];

/** The size key an actor should currently be: a vehicle's own field, otherwise its Size item (Medium if none). */
function sizeKeyFor(actor) {
  if (!actor) return "medium";
  if (actor.type === "vehicle") return actor.system?.details?.size || "medium";
  return actor.items.find(i => i.type === "size")?.system.sizeKey || "medium";
}

/**
 * Resize every placed token of a base actor on every scene (GM only).
 * Linked tokens take the base actor's size; unlinked tokens take their
 * own synthetic actor's size, so a token whose delta swapped its Size
 * item (e.g. one Large wolf among Medium ones) keeps its own footprint.
 * @returns {Promise<number>}  How many tokens were resized.
 */
async function resizePlacedTokens(actor) {
  if (!game.user.isGM) return 0;
  let count = 0;
  for (const scene of game.scenes) {
    const updates = [];
    for (const t of scene.tokens) {
      if (t.actorId !== actor.id) continue;
      const { width, height } = tokenScaleForSize(t.actorLink ? sizeKeyFor(actor) : sizeKeyFor(t.actor ?? actor));
      if (t.width !== width || t.height !== height) updates.push({ _id: t.id, width, height });
    }
    if (!updates.length) continue;
    try {
      await scene.updateEmbeddedDocuments("Token", updates);
      count += updates.length;
    } catch (err) {
      console.warn(`Last Arc | Could not resize placed token(s) on scene "${scene.name}":`, err);
    }
  }
  return count;
}

async function applyActorTokenSize(actor, sizeKey) {
  if (!actor || !actor.isOwner) return;
  const { width, height } = tokenScaleForSize(sizeKey);

  // A Size item changed on an unlinked token's own actor: resize just
  // that token, not the base actor's prototype.
  if (actor.isToken) {
    const tokenDoc = actor.token;
    if (tokenDoc && (tokenDoc.width !== width || tokenDoc.height !== height)) {
      try { await tokenDoc.update({ width, height }); }
      catch (err) { console.warn("Last Arc | Could not resize token:", err); }
    }
    return;
  }

  if (actor.prototypeToken.width !== width || actor.prototypeToken.height !== height) {
    try {
      await actor.update({ "prototypeToken.width": width, "prototypeToken.height": height });
    } catch (err) {
      console.warn("Last Arc | Could not resize prototype token:", err);
    }
  }

  await resizePlacedTokens(actor);
}

/**
 * Bring every world actor's prototype token, and every placed token, in
 * line with its current size. Run once automatically per world (see the
 * ready hook below) and available any time as
 * `game.lastArc.syncTokenSizes()` from a macro or the console.
 * @returns {Promise<{actors: number, tokens: number}>}
 */
async function syncAllTokenSizes() {
  if (!game.user.isGM) {
    ui.notifications?.warn(game.i18n.localize("LASTARC.TokenSizeSyncGMOnly"));
    return { actors: 0, tokens: 0 };
  }
  const actorUpdates = [];
  for (const actor of game.actors) {
    if (!SIZED_ACTOR_TYPES.includes(actor.type)) continue;
    const { width, height } = tokenScaleForSize(sizeKeyFor(actor));
    if (actor.prototypeToken.width !== width || actor.prototypeToken.height !== height) {
      actorUpdates.push({ _id: actor.id, "prototypeToken.width": width, "prototypeToken.height": height });
    }
  }
  if (actorUpdates.length) await Actor.updateDocuments(actorUpdates);

  let tokens = 0;
  for (const actor of game.actors) {
    if (SIZED_ACTOR_TYPES.includes(actor.type)) tokens += await resizePlacedTokens(actor);
  }
  ui.notifications?.info(game.i18n.format("LASTARC.TokenSizeSyncDone", { actors: actorUpdates.length, tokens }));
  return { actors: actorUpdates.length, tokens };
}

/*
 * Diagonal movement (Chapter 10, p.163): "Moving diagonally costs 2
 * squares of movement, rather than 1" (rough terrain doubles that to 4,
 * p.171). Core's RECTILINEAR rule charges exactly that. The 1.5 rule
 * ("each diagonal square is instead treated as 1.5 squares") is only for
 * measuring range, reach and areas (p.171), which helpers/cover-range.mjs
 * measures on its own. The GM can still pick 1.5 (alternating 1 and 2)
 * or 1 per diagonal; the choice is pushed into core's own Grid Diagonals
 * setting, which drives the ruler and token movement.
 */
const DIAGONAL_SETTING = "diagonalMovement";
const DIAGONAL_RULES = {
  two: () => CONST.GRID_DIAGONALS?.RECTILINEAR,
  onePointFive: () => CONST.GRID_DIAGONALS?.ALTERNATING_1,
  one: () => CONST.GRID_DIAGONALS?.EQUIDISTANT
};

async function applyDiagonalRule() {
  if (!game.user.isGM || game.user !== game.users.activeGM) return;
  const rule = DIAGONAL_RULES[game.settings.get(game.system.id, DIAGONAL_SETTING)]?.();
  if (rule === undefined || game.settings.get("core", "gridDiagonals") === rule) return;
  await game.settings.set("core", "gridDiagonals", rule);
}

Hooks.once("init", () => {
  game.settings.register(game.system.id, DIAGONAL_SETTING, {
    name: "LASTARC.SettingDiagonalName",
    hint: "LASTARC.SettingDiagonalHint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      two: "LASTARC.SettingDiagonalTwo",
      onePointFive: "LASTARC.SettingDiagonalOnePointFive",
      one: "LASTARC.SettingDiagonalOne"
    },
    default: "two",
    requiresReload: false,
    onChange: () => applyDiagonalRule()
  });
});

Hooks.once("ready", () => applyDiagonalRule());

const TOKEN_SIZE_SYNC_SETTING = "tokenSizeSyncVersion";
const TOKEN_SIZE_SYNC_VERSION = 1;

Hooks.once("init", () => {
  game.settings.register(game.system.id, TOKEN_SIZE_SYNC_SETTING, {
    scope: "world", config: false, type: Number, default: 0
  });
});

Hooks.once("ready", async () => {
  game.lastArc.syncTokenSizes = syncAllTokenSizes;
  if (!game.user.isGM || game.user !== game.users.activeGM) return;
  if (game.settings.get(game.system.id, TOKEN_SIZE_SYNC_SETTING) >= TOKEN_SIZE_SYNC_VERSION) return;
  await syncAllTokenSizes();
  await game.settings.set(game.system.id, TOKEN_SIZE_SYNC_SETTING, TOKEN_SIZE_SYNC_VERSION);
});

async function syncTokenSizeFromSizeItem(item) {
  if (item.type !== "size") return;
  const actor = item.actor;
  if (!actor || !["character", "npc", "beast"].includes(actor.type)) return;
  await applyActorTokenSize(actor, item.system.sizeKey);
}

Hooks.on("createItem", (item) => { syncTokenSizeFromSizeItem(item); });
Hooks.on("updateItem", (item) => { syncTokenSizeFromSizeItem(item); });
Hooks.on("deleteItem", async (item) => {
  if (item.type !== "size") return;
  const actor = item.actor;
  if (!actor || !["character", "npc", "beast"].includes(actor.type)) return;
  // No Size item left at all reverts to Medium (this system's default),
  // same as system.details.size itself falls back to when no size item
  // is embedded (see LastArcActor's derived-data pass).
  await applyActorTokenSize(actor, "medium");
});

Hooks.on("updateActor", (actor, changed) => {
  if (actor.type !== "vehicle") return;
  const newSize = foundry.utils.getProperty(changed, "system.details.size");
  if (!newSize) return;
  applyActorTokenSize(actor, newSize);
});

// Covers an actor created already-sized — a Vehicle's system.details.size
// is a plain field set directly in its creation data (no updateActor fires
// for that, only createActor), and a Character/NPC/Beast created with its
// "size" Item already embedded (e.g. the bestiary/vehicle macros' own
// Actor.createDocuments calls, each with items included inline) — so
// this is deliberately redundant with the Item hooks above rather than a
// replacement for them; applyActorTokenSize is a cheap no-op once the
// token already matches.
Hooks.on("createActor", (actor) => {
  if (actor.type === "vehicle") {
    if (actor.system.details.size) applyActorTokenSize(actor, actor.system.details.size);
    return;
  }
  if (["character", "npc", "beast"].includes(actor.type)) {
    const sizeItem = actor.items.find(i => i.type === "size");
    if (sizeItem) applyActorTokenSize(actor, sizeItem.system.sizeKey);
  }
});

/**
 * Vehicle occupants (p.166): an occupant's Break Gauge penalty is
 * derived from the vehicle it's aboard (helpers/vehicle-occupants.mjs),
 * so re-prepare those occupants on every client whenever the vehicle's
 * gauge or occupant list changes — including the ones just removed,
 * whose penalty has to drop back. preUpdateActor records the old list.
 */
Hooks.on("preUpdateActor", (actor, changed, options) => {
  if (actor.type !== "vehicle") return;
  options.lastArcPriorOccupants = [...(actor.system.occupants ?? [])];
});
Hooks.on("updateActor", (actor, changed, options) => {
  if (actor.type !== "vehicle") return;
  const touched = foundry.utils.hasProperty(changed, "system.breakGauge.value")
    || foundry.utils.hasProperty(changed, "system.occupants");
  if (!touched) return;
  refreshOccupants([...(options.lastArcPriorOccupants ?? []), ...(actor.system.occupants ?? [])]);
});
Hooks.on("deleteActor", (actor) => {
  if (actor.type === "vehicle") refreshOccupants(actor.system.occupants ?? []);
});
// Actors are prepared while game.actors is still filling in, so an
// occupant prepared before its vehicle misses the penalty; redo it once.
Hooks.once("ready", () => {
  refreshOccupants(game.actors.filter(a => a.type === "vehicle").flatMap(a => a.system.occupants ?? []));
});
