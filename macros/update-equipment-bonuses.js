/**
 * Last Arc: Tactics Analogue — Update Equipment Bonuses
 * -------------------------------------------------
 * For worlds that ran create-equipment.js before weapons and shields had
 * their own bonus fields. Brings existing equipment in line with the
 * current macro, without deleting anything:
 *  - every weapon gets its Atk Bonus from the Chapter 7 tables
 *    (system.attackBonus, added to attack rolls);
 *  - every shield gets its block bonus (system.blockBonus, added to
 *    Block rolls);
 *  - the ten items with a flat, always-on bonus get it as an Active
 *    Effect that applies while the item is equipped: Aerialist Belt,
 *    Battle Harness, Blessed Ankh, Pugilist Gloves, Scholar's Specs,
 *    Seven-League Boots, Talisman of Wisdom, Black Garb, Mage's Habit
 *    and Metal Jerkin.
 *
 * Covers world Items and the same items carried by actors, matched by
 * name and type. Safe to re-run: values are set, not added, and an
 * effect already on an item isn't added twice.
 *
 * NPC Codex and Bestiary v.04 actors were calibrated against their gear
 * when they were built, so delete and re-run those two macros instead of
 * updating them in place (this macro skips actors in those folders).
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it.
 */

const ATTACK_BONUS = {"Stone Hatchet":0,"Handaxe":0,"Battleaxe":0,"Broadaxe":0,"Francisca":1,"Orcish Tabar":1,"Earth Chopper":1,"Greataxe":2,"Bandit's Bhuj":2,"Epsilon":2,"Headsman's Axe":3,"Ogre Killer":3,"Dwarven Warpick":3,"Crystal Parashu":3,"Acha de Armas":4,"Berserker's Labrys":4,"Golden Axe":5,"Ragnarok":5,"Goblin Club":0,"Bronze Mace":0,"Iron Hammer":0,"Sledgehammer":0,"Flanged Mace":1,"Warhammer":1,"Oaken Club":1,"Great Hammer":2,"Spiked Flail":2,"Coldsteel Cudgel":2,"Doom Flail":3,"Ore Hammer":3,"Gigas Mallet":3,"Bone Club":3,"Bec de Corbin":4,"Calamity Greatmaul":4,"Mjolnir":5,"Sharur":5,"Bronze Knife":0,"Dagger":0,"Field Khukuri":0,"Poisoner's Stiletto":1,"Mythril Dagger":1,"Thieves' Jambiya":1,"Imp Knife":2,"Main-Gauche":2,"Assassin's Kard":2,"Sacrificial Dagger":3,"Sword Breaker":3,"Misericorde":3,"Necromancer's Athame":4,"Orichalcum Dirk":4,"Gandring":5,"Carnwenhan":5,"Garden Fork":0,"Javelin":0,"Spear":0,"Boar Spear":1,"Knight's Lance":1,"Brandestoc":1,"Trident":2,"Flame Partisan":2,"Storm Spear":3,"Ice Lance":3,"Mythril Glaive":3,"Beastmaster's Ankus":4,"Daemon Spear":4,"Halberd":4,"Gae Bolg":5,"Ascalon":5,"Longinus":5,"Gungnir":5,"Copper Sword":0,"Steel Broadsword":0,"Longsword":0,"Rapier":0,"Claymore":0,"Gladius":1,"Falchion":1,"Mythril Blade":1,"Blood Sword":1,"Zweihander":1,"Coral Sword":2,"Flametongue":2,"Ice Brand":2,"Phantom Edge":2,"Estoc":3,"Dancing Sabre":3,"Flamberge":3,"Fencing Sabre":3,"Psycho Edge":3,"Double-Edge":3,"Hell Sabre":4,"Dragon Slayer":4,"Daemonsbane":4,"Ancient Sword":4,"Runeblade":4,"Durandal":5,"Tyrfing":5,"Caliburn":5,"Goblin Bow":0,"Short Bow":0,"Longbow":0,"Great Bow":0,"Scout's Bow":1,"Aevis Striker":1,"Orcish Warbow":2,"Recurve Bow":2,"Traitorous Bow":3,"Siege Bow":3,"Elven Bow":4,"Composite Bow":4,"Pinaka":5,"Gandiva":5,"Failnaught":5,"Slingbow":0,"Hand Crossbow":0,"Crossbow":0,"Wallarmbrust":0,"Bolt-Thrower":1,"Hunting Crossbow":1,"Dwarven Crossbow":2,"Arbalest":2,"Twin-Shot":3,"Cranequin":3,"Comitatus":3,"Gastraphetes":4,"Wyrm Sniper":4,"Appleshot":5,"Sarnga":5,"Wizard's Wand":0,"Faerie Wand":0,"Gaia Wand":0,"Fire Wand":0,"Nimbus Wand":1,"Ice Wand":1,"Terra Rod":1,"Pyrosceptre":1,"Thunder Rod":2,"Glacial Rod":2,"Bone Wand":2,"Holy Wand":2,"Sage's Staff":2,"Stardust Wand":2,"Inferno Staff":2,"Storm Staff":3,"Aurora Staff":3,"Prism Rod":3,"Heretic's Rod":3,"Empyrean Sceptre":3,"Rune Sceptre":4,"Daemon Staff":4,"Bishop's Crosier":4,"Summoner's Lathi":4,"Staff of the Magi":4,"Thyrsus":5,"Was-sceptre":5,"Nehushtan":5};
const BLOCK_BONUS = {"Bronze Pelta":0,"Targe":0,"Heater Shield":0,"Orcish Madu":1,"Aspis":1,"Spiked Pavis":1,"Duelling Buckler":2,"Ecranche":2,"War-Door":2,"Bone Shield":2,"Ice Shield":3,"Storm Shield":3,"Flame Shield":3,"Mirror Shield":4,"Ogre Shield":4,"Daemon Shield":4,"Svalinn":5,"Pridwen":5};
const EFFECTS = {"Aerialist Belt":[{"name":"Aerialist Belt","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.skills.acrobatics.misc","mode":2,"value":"2"}]}],"Battle Harness":[{"name":"Battle Harness","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.breakThreshold.misc","mode":2,"value":"2"}]}],"Blessed Ankh":[{"name":"Blessed Ankh","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.resources.hp.miscMax","mode":2,"value":"10"}]}],"Pugilist Gloves":[{"name":"Pugilist Gloves","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.weaponSkills.unarmed.misc","mode":2,"value":"2"}]}],"Scholar’s Specs":[{"name":"Scholar’s Specs","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.skills.lore.misc","mode":2,"value":"2"}]}],"Seven-League Boots":[{"name":"Seven-League Boots","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.speed.land","mode":2,"value":"2"}]}],"Talisman of Wisdom":[{"name":"Talisman of Wisdom","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.resources.mp.miscMax","mode":2,"value":"15"}]}],"Black Garb":[{"name":"Black Garb","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.skills.stealth.misc","mode":2,"value":"2"}]}],"Mage’s Habit":[{"name":"Mage’s Habit","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.defences.reflex.misc","mode":2,"value":"1"},{"key":"system.defences.fortitude.misc","mode":2,"value":"1"},{"key":"system.defences.will.misc","mode":2,"value":"1"}]}],"Metal Jerkin":[{"name":"Metal Jerkin","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.breakThreshold.misc","mode":2,"value":"2"}]}]};

(async () => {
  if (!game.user.isGM) {
    ui.notifications.warn("Only a GM can run this macro.");
    return;
  }
  const key = (s) => String(s ?? "").replace(/[\u2018\u2019]/g, "'").trim().toLowerCase();
  const byKey = (table) => Object.fromEntries(Object.entries(table).map(([k, v]) => [key(k), v]));
  const atk = byKey(ATTACK_BONUS), block = byKey(BLOCK_BONUS), fx = byKey(EFFECTS);

  // Actors built by createStatBlockActors are recalibrated by re-running their macros.
  const calibratedFolders = new Set(game.folders.filter(f => f.type === "Actor" && f.name === "NPC Codex").flatMap(f => [f, ...f.getSubfolders(true)]).map(f => f.id));
  const isCalibrated = (actor) => calibratedFolders.has(actor.folder?.id)
    || actor.items.some(i => i.type === "class" && /calibration sets the printed totals/.test(i.system.description ?? ""));

  const counts = { weapons: 0, shields: 0, effects: 0, skippedActors: 0 };
  async function updateCollection(items, parent) {
    const updates = [];
    const effectCreates = [];
    for (const item of items) {
      const k = key(item.name);
      if (item.type === "weapon" && k in atk && item.system.attackBonus !== atk[k]) {
        updates.push({ _id: item.id, "system.attackBonus": atk[k] }); counts.weapons++;
      }
      if (item.type === "armor" && item.system.category === "shield" && k in block && item.system.blockBonus !== block[k]) {
        updates.push({ _id: item.id, "system.blockBonus": block[k] }); counts.shields++;
      }
      if (k in fx && !item.effects.some(e => key(e.name) === key(fx[k][0].name))) effectCreates.push([item, fx[k]]);
    }
    if (updates.length) {
      if (parent) await parent.updateEmbeddedDocuments("Item", updates);
      else await Item.updateDocuments(updates);
    }
    for (const [item, data] of effectCreates) {
      await item.createEmbeddedDocuments("ActiveEffect", data);
      counts.effects++;
    }
  }

  await updateCollection(game.items.contents, null);
  for (const actor of game.actors) {
    if (isCalibrated(actor)) { counts.skippedActors++; continue; }
    await updateCollection(actor.items.contents, actor);
  }

  const msg = `Set ${counts.weapons} weapon attack bonus(es) and ${counts.shields} shield block bonus(es), and added ${counts.effects} equipment effect(s).`
    + (counts.skippedActors ? ` Skipped ${counts.skippedActors} calibrated NPC/creature actor(s): delete and re-run the NPC Codex and Bestiary v.04 macros for those.` : "");
  ChatMessage.create({ content: `<div class="last-arc-attack"><strong>Update Equipment Bonuses</strong><div class="attack-note">${msg}</div></div>`, whisper: ChatMessage.getWhisperRecipients("GM") });
  ui.notifications.info(`Last Arc: ${msg}`);
})();
