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
 *  - 96 items get their conditional bonuses as gear rules
 *    (system.gearRules — see module/helpers/gear-rules.mjs): the
 *    flat-condition ones (critical range, spell bonuses, DR at low HP)
 *    and the ones tied to an action (charging, Cleave, Volley, Rapid
 *    Shot, Parry, Shield Bash, Block, performances), plus the damage
 *    type "treated as holy against targets immune, resistant, or weak
 *    to holy"; the Magister's Houppelande and Radiant Raiment get their
 *    resistances;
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
const EFFECTS = {"Aerialist Belt":[{"name":"Aerialist Belt","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.skills.acrobatics.misc","mode":2,"value":"2"}]}],"Battle Harness":[{"name":"Battle Harness","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.breakThreshold.misc","mode":2,"value":"2"}]}],"Blessed Ankh":[{"name":"Blessed Ankh","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.resources.hp.miscMax","mode":2,"value":"10"}]}],"Pugilist Gloves":[{"name":"Pugilist Gloves","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.weaponSkills.unarmed.misc","mode":2,"value":"2"}]}],"Scholar’s Specs":[{"name":"Scholar’s Specs","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.skills.lore.misc","mode":2,"value":"2"}]}],"Seven-League Boots":[{"name":"Seven-League Boots","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.speed.land","mode":2,"value":"2"}]}],"Talisman of Wisdom":[{"name":"Talisman of Wisdom","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.resources.mp.miscMax","mode":2,"value":"15"}]}],"Black Garb":[{"name":"Black Garb","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.skills.stealth.misc","mode":2,"value":"2"}]}],"Mage’s Habit":[{"name":"Mage’s Habit","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.defences.reflex.misc","mode":2,"value":"1"},{"key":"system.defences.fortitude.misc","mode":2,"value":"1"},{"key":"system.defences.will.misc","mode":2,"value":"1"}]}],"Metal Jerkin":[{"name":"Metal Jerkin","img":"icons/svg/upgrade.svg","transfer":true,"changes":[{"key":"system.breakThreshold.misc","mode":2,"value":"2"}]}],"Magister's Houppelande":[{"name":"Magister's Houppelande Resistance","img":"icons/svg/aura.svg","transfer":true,"changes":[{"key":"system.damageAffinities.fire","mode":5,"value":"resistant"},{"key":"system.damageAffinities.ice","mode":5,"value":"resistant"},{"key":"system.damageAffinities.lightning","mode":5,"value":"resistant"},{"key":"system.damageAffinities.earth","mode":5,"value":"resistant"},{"key":"system.damageAffinities.wind","mode":5,"value":"resistant"}]}],"Radiant Raiment":[{"name":"Radiant Raiment Resistance","img":"icons/svg/aura.svg","transfer":true,"changes":[{"key":"system.damageAffinities.dark","mode":5,"value":"resistant"}]}]};
const GEAR_RULES = {"Duelling Glove":[{"kind":"critRange","attack":"melee","value":1}],"Hunter's Cowl":[{"kind":"critRange","attack":"ranged","value":1}],"Magick Ring":[{"kind":"damageDiceAtHp","damageClass":"elemental","hp":"quarter","dice":1}],"Power Bangle":[{"kind":"damageDiceAtHp","damageClass":"physical","hp":"max","dice":1}],"Power Stone":[{"kind":"damageDiceAtHp","damageClass":"elemental","hp":"max","dice":1}],"Sage's Ring":[{"kind":"spellMpCost","value":5}],"Steel Bracers":[{"kind":"damageDiceAtHp","damageClass":"physical","hp":"quarter","dice":1}],"Steel Gorget":[{"kind":"drAtHp","hp":"quarter","value":5}],"Assassin Arrows (10)":[{"kind":"critRange","attack":"any","value":1}],"Bronze Pelta":[{"kind":"breakOnNatural1"}],"Cleric's Chimere":[{"kind":"spellcraftSchool","school":"white","value":2}],"Druid's Fleece":[{"kind":"spellcraftSchool","school":"green","value":2}],"Enchanter's Djellaba":[{"kind":"spellcraftSchool","school":"blue","value":2}],"Magus Robes":[{"kind":"spellcraftSchool","school":"red","value":2}],"Sorcerer's Kaftan":[{"kind":"spellcraftSchool","school":"black","value":2}],"Dancer's Mail":[{"kind":"skillField","skill":"perform","field":"dance","value":2}],"Dark Dalmatica":[{"kind":"defenceVsSpell","defences":["will"],"school":"white","value":5}],"Glimmering Robes":[{"kind":"defenceVsSpell","defences":["reflex","fortitude","will"],"value":5}],"Iron Cuirass":[{"kind":"drVsRanged","value":2}],"Magick Armour":[{"kind":"defenceVsSpell","defences":["reflex","fortitude","will"],"value":5,"requiresMp":true}],"Magister's Houppelande":[{"kind":"defenceVsSpell","defences":["fortitude","will"],"value":5}],"Radiant Raiment":[{"kind":"defenceVsSpell","defences":["fortitude"],"school":"black","value":5}],"Wooden Breastplate":[{"kind":"defenceVsPoison","value":5}],"Meister's Rebec":[{"kind":"performDefensive","value":-2}],"Hand, Hook":[{"kind":"severedArm","value":-2}],"Aurora Staff":[{"kind":"spellDamage","school":"red","damageType":"ice","perDie":1}],"Inferno Staff":[{"kind":"spellDamage","school":"red","damageType":"fire","perDie":1}],"Storm Staff":[{"kind":"spellDamage","school":"red","damageType":"lightning","perDie":1}],"Sage's Staff":[{"kind":"spellDamage","school":"green","damageType":"physical","perDie":1}],"Bishop's Crosier":[{"kind":"spellDamage","school":"white","damageType":"light","perDie":1}],"Bone Wand":[{"kind":"spellDamage","school":"black","damageType":"dark","dice":1}],"Fire Wand":[{"kind":"spellDamage","school":"red","damageType":"fire","dice":1}],"Gaia Wand":[{"kind":"spellDamage","school":"green","damageType":"physical","dice":1}],"Holy Wand":[{"kind":"spellDamage","school":"white","damageType":"light","dice":1}],"Ice Wand":[{"kind":"spellDamage","school":"red","damageType":"ice","dice":1}],"Nimbus Wand":[{"kind":"spellDamage","school":"red","damageType":"lightning","dice":1}],"Thyrsus":[{"kind":"spellDamage","school":"green","dice":2,"situational":true,"label":"Casting outdoors? (+2 dice of damage)"}],"Nehushtan":[{"kind":"spellTargetDefence","school":"white","defence":"will","value":-2},{"kind":"altDamageType","damageType":"light"}],"Was-sceptre":[{"kind":"spellTargetDefence","school":"black","defence":"fortitude","value":-2},{"kind":"altDamageType","damageType":"dark"}],"Beastmaster's Ankus":[{"kind":"situationalSkill","skill":"persuasion","value":2,"label":"against a beast"}],"Rapier":[{"kind":"situationalSkill","skill":"deception","value":2,"label":"to feint"}],"Field Khukuri":[{"kind":"situationalSkill","skill":"survival","value":2,"label":"gathering materials with a survival kit"}],"Bone Club":[{"kind":"weaponDamageDice","value":-2}],"Sacrificial Dagger":[{"kind":"weaponDamageDice","value":-2}],"Golden Axe":[{"kind":"beatRefFortDice","dice":2},{"kind":"altDamageType","damageType":"light"}],"Flanged Mace":[{"kind":"blockPenalty","value":-2}],"Francisca":[{"kind":"blockPenalty","value":-2}],"Gigas Mallet":[{"kind":"blockPenalty","value":-2}],"Siege Bow":[{"kind":"blockPenalty","value":-2}],"Poisoner's Stiletto":[{"kind":"poisonAttack","value":2}],"Bronze Knife":[{"kind":"breakOnNatural1"}],"Copper Sword":[{"kind":"breakOnNatural1"}],"Garden Fork":[{"kind":"breakOnNatural1"}],"Goblin Bow":[{"kind":"breakOnNatural1"}],"Goblin Club":[{"kind":"breakOnNatural1"}],"Slingbow":[{"kind":"breakOnNatural1"}],"Stone Hatchet":[{"kind":"breakOnNatural1"}],"Ragnarok":[{"kind":"breakPerExplosion","when":"cleave"},{"kind":"altDamageType","damageType":"dark"}],"Coldsteel Cudgel":[{"kind":"altDamageType","damageType":"ice"}],"Ore Hammer":[{"kind":"altDamageType","damageType":"fire"}],"Mjolnir":[{"kind":"altDamageType","damageType":"lightning"}],"Sharur":[{"kind":"altDamageType","damageType":"light"}],"Main-Gauche":[{"kind":"parryBonus","value":2}],"Sword Breaker":[{"kind":"parryBreak","margin":5}],"Carnwenhan":[{"kind":"altDamageType","damageType":"light"}],"Knight's Lance":[{"kind":"chargeDieSize","faces":10,"mounted":true}],"Brandestoc":[{"kind":"reachAdjacentStep","value":1}],"Flame Partisan":[{"kind":"altDamageType","damageType":"fire"}],"Storm Spear":[{"kind":"altDamageType","damageType":"lightning"}],"Ice Lance":[{"kind":"altDamageType","damageType":"ice"}],"Halberd":[{"kind":"unseatAnyAttack"}],"Ascalon":[{"kind":"chargeDice","value":2,"mounted":true}],"Longinus":[{"kind":"breakPerExplosion","when":"charge"},{"kind":"altDamageType","damageType":"light"}],"Gungnir":[{"kind":"altDamageType","damageType":"dark"}],"Coral Sword":[{"kind":"altDamageType","damageType":"lightning"}],"Flametongue":[{"kind":"altDamageType","damageType":"fire"}],"Ice Brand":[{"kind":"altDamageType","damageType":"ice"}],"Tyrfing":[{"kind":"altDamageType","damageType":"dark"}],"Caliburn":[{"kind":"altDamageType","damageType":"light"}],"Recurve Bow":[{"kind":"mountedRangedStep","value":1}],"Pinaka":[{"kind":"ammoSaver","rapidShotMp":2,"volleyMp":12}],"Failnaught":[{"kind":"critRange","attack":"ranged","value":1,"ammo":"Light Arrows"},{"kind":"rerollNatural1"}],"Dwarven Crossbow":[{"kind":"volleyStep","value":1}],"Appleshot":[{"kind":"stackingCrit","value":1}],"Orcish Madu":[{"kind":"shieldBashDice","value":1},{"kind":"shieldBashType","damageType":"piercing"}],"Spiked Pavis":[{"kind":"shieldBashDice","value":1},{"kind":"shieldBashType","damageType":"piercing"}],"Ecranche":[{"kind":"noChargeBlockPenalty"},{"kind":"defenceVsUnseat","value":5},{"kind":"noShieldBashMounted"}],"War-Door":[{"kind":"fightDefensively","value":-2}],"Ice Shield":[{"kind":"altDamageType","damageType":"ice"}],"Storm Shield":[{"kind":"altDamageType","damageType":"lightning"}],"Flame Shield":[{"kind":"altDamageType","damageType":"fire"}],"Ogre Shield":[{"kind":"shieldBashDice","value":1},{"kind":"rerollNatural1"}],"Daemon Shield":[{"kind":"damageDiceTaken","value":1},{"kind":"altDamageType","damageType":"dark"}],"Pridwen":[{"kind":"altDamageType","damageType":"light"}],"Shielded Armour":[{"kind":"explosionDiceTaken","damageClass":"physical","value":-1}],"Bloodstring Lyre":[{"kind":"performHeal","method":"instrument","value":1},{"kind":"persistentBreakOnNatural1","method":"instrument"},{"kind":"performSilenced","method":"instrument"}]};

(async () => {
  if (!game.user.isGM) {
    ui.notifications.warn("Only a GM can run this macro.");
    return;
  }
  const key = (s) => String(s ?? "").replace(/[\u2018\u2019]/g, "'").trim().toLowerCase();
  const byKey = (table) => Object.fromEntries(Object.entries(table).map(([k, v]) => [key(k), v]));
  const atk = byKey(ATTACK_BONUS), block = byKey(BLOCK_BONUS), fx = byKey(EFFECTS), rules = byKey(GEAR_RULES);

  // Actors built by createStatBlockActors are recalibrated by re-running their macros.
  const calibratedFolders = new Set(game.folders.filter(f => f.type === "Actor" && f.name === "NPC Codex").flatMap(f => [f, ...f.getSubfolders(true)]).map(f => f.id));
  const isCalibrated = (actor) => calibratedFolders.has(actor.folder?.id)
    || actor.items.some(i => i.type === "class" && /calibration sets the printed totals/.test(i.system.description ?? ""));

  const counts = { weapons: 0, shields: 0, effects: 0, rules: 0, skippedActors: 0 };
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
      if (k in rules && JSON.stringify(item.system.gearRules ?? []) !== JSON.stringify(rules[k])) {
        updates.push({ _id: item.id, "system.gearRules": rules[k] }); counts.rules++;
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

  const msg = `Set ${counts.weapons} weapon attack bonus(es) and ${counts.shields} shield block bonus(es), set gear rules on ${counts.rules} item(s), and added ${counts.effects} equipment effect(s).`
    + (counts.skippedActors ? ` Skipped ${counts.skippedActors} calibrated NPC/creature actor(s): delete and re-run the NPC Codex and Bestiary v.04 macros for those.` : "");
  ChatMessage.create({ content: `<div class="last-arc-attack"><strong>Update Equipment Bonuses</strong><div class="attack-note">${msg}</div></div>`, whisper: ChatMessage.getWhisperRecipients("GM") });
  ui.notifications.info(`Last Arc: ${msg}`);
})();
