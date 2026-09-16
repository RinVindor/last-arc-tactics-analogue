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

  console.log("Last Arc: Tactics Analogue | Ready");
});
