import { LAST_ARC } from "./helpers/config.mjs";

import LastArcCharacterData from "./data/actor-character.mjs";
import LastArcWeaponData from "./data/item-weapon.mjs";
import LastArcArmorData from "./data/item-armor.mjs";
import LastArcGearData from "./data/item-gear.mjs";
import LastArcSpellData from "./data/item-spell.mjs";
import LastArcTechnickData from "./data/item-technick.mjs";
import LastArcActionData from "./data/item-action.mjs";

import LastArcActor from "./documents/actor.mjs";
import LastArcItem from "./documents/item.mjs";

import LastArcCharacterSheet from "./sheets/actor-sheet.mjs";
import LastArcItemSheet from "./sheets/item-sheet.mjs";

Hooks.once("init", () => {
  console.log("Last Arc: Tactics Analogue | Initializing system");

  game.lastArc = { config: LAST_ARC };
  CONFIG.LASTARC = LAST_ARC;

  // ----- Document classes -----
  CONFIG.Actor.documentClass = LastArcActor;
  CONFIG.Item.documentClass = LastArcItem;

  // ----- Data models -----
  CONFIG.Actor.dataModels.character = LastArcCharacterData;
  CONFIG.Item.dataModels.weapon = LastArcWeaponData;
  CONFIG.Item.dataModels.armor = LastArcArmorData;
  CONFIG.Item.dataModels.gear = LastArcGearData;
  CONFIG.Item.dataModels.spell = LastArcSpellData;
  CONFIG.Item.dataModels.technick = LastArcTechnickData;
  CONFIG.Item.dataModels.action = LastArcActionData;

  // ----- Sheets -----
  const DocumentSheetConfig = foundry.applications.apps.DocumentSheetConfig;

  DocumentSheetConfig.unregisterSheet(foundry.documents.Actor, "core", foundry.appv1.sheets.ActorSheet);
  DocumentSheetConfig.registerSheet(foundry.documents.Actor, game.system.id, LastArcCharacterSheet, {
    types: ["character"],
    makeDefault: true,
    label: "LASTARC.CharacterSheet"
  });

  DocumentSheetConfig.unregisterSheet(foundry.documents.Item, "core", foundry.appv1.sheets.ItemSheet);
  DocumentSheetConfig.registerSheet(foundry.documents.Item, game.system.id, LastArcItemSheet, {
    types: ["weapon", "armor", "gear", "spell", "technick", "action"],
    makeDefault: true,
    label: "LASTARC.ItemSheet"
  });

  // ----- Handlebars helpers -----
  Handlebars.registerHelper("eq", (a, b) => a === b);
  Handlebars.registerHelper("signed", value => {
    const num = Number(value) || 0;
    return num >= 0 ? `+${num}` : `${num}`;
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
  console.debug("Last Arc | updateCombat fired. changed:", changed,
    "| isGM:", game.user.isGM,
    "| combat.combatant:", combat.combatant?.name,
    "| combat.combatant.actor:", combat.combatant?.actor?.name,
    "| combat.combatant.actor.type:", combat.combatant?.actor?.type);

  if (!("turn" in changed) && !("round" in changed)) {
    console.debug("Last Arc | updateCombat: no turn/round in changed, skipping.");
    return;
  }
  if (!game.user.isGM) {
    console.debug("Last Arc | updateCombat: not GM, skipping.");
    return;
  }

  const actor = combat.combatant?.actor;
  if (!actor || actor.type !== "character") {
    console.debug("Last Arc | updateCombat: no valid character actor, skipping.");
    return;
  }

  console.debug("Last Arc | updateCombat: resetting actions for", actor.name);
  await actor.resetActions();
  console.debug("Last Arc | updateCombat: reset complete. actionEconomy now:", actor.system.actionEconomy);
});
