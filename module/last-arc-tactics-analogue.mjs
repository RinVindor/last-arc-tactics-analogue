import { LAST_ARC } from "./helpers/config.mjs";

import LastArcCharacterData from "./data/actor-character.mjs";
import LastArcWeaponData from "./data/item-weapon.mjs";
import LastArcArmorData from "./data/item-armor.mjs";
import LastArcGearData from "./data/item-gear.mjs";
import LastArcSpellData from "./data/item-spell.mjs";
import LastArcTechnickData from "./data/item-technick.mjs";
import LastArcActionData from "./data/item-action.mjs";
import LastArcMaterialData from "./data/item-material.mjs";
import LastArcInstrumentData from "./data/item-instrument.mjs";
import LastArcAccessoryData from "./data/item-accessory.mjs";
import LastArcProstheticData from "./data/item-prosthetic.mjs";
import LastArcAmmunitionData from "./data/item-ammunition.mjs";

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
  CONFIG.Item.dataModels.material = LastArcMaterialData;
  CONFIG.Item.dataModels.instrument = LastArcInstrumentData;
  CONFIG.Item.dataModels.accessory = LastArcAccessoryData;
  CONFIG.Item.dataModels.prosthetic = LastArcProstheticData;
  CONFIG.Item.dataModels.ammunition = LastArcAmmunitionData;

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
    types: ["weapon", "armor", "gear", "spell", "technick", "action", "material", "instrument", "accessory", "prosthetic", "ammunition"],
    makeDefault: true,
    label: "LASTARC.ItemSheet"
  });

  // ----- Handlebars helpers -----
  Handlebars.registerHelper("eq", (a, b) => a === b);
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
  const ADD = CONST.ACTIVE_EFFECT_MODES.ADD;
  const OVERRIDE = CONST.ACTIVE_EFFECT_MODES.OVERRIDE;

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
  if (!actor || actor.type !== "character") return;

  await actor.resetActions();
});
