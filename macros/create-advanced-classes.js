/**
 * Last Arc: Tactics Analogue — Advanced Classes (Chapter 12 expansion)
 * -----------------------------------------------------------------------
 * Creates 24 Advanced Classes as real "advancedClass" world Items, each
 * with its Requirements (Level/Trained Skills/Technicks automated —
 * Talents/Special left as reference text, see item-class.mjs), Hit/Mana
 * Die, Defence Bonus, a "Class Feature" Item per named ability on its
 * level table (referenced onto the class automatically), and every one
 * of its own Talent Tree(s) as real "Talent" Items (grouped by Talent
 * Tree — see the Talent Tree pick counter on the character sheet).
 *
 * SOURCES: two fan-made "Future Content Master File" supplements the
 * GM provided (v8.5.4 and v9.1) — NOT part of the official rulebook.
 * 18 classes appear in both; those 18 use v9.1's text (the GM's stated
 * rule: newer file wins on overlap). 6 more classes exist only in
 * v8.5.4's list and were dropped from v9.1's (Aeronaut, Astrologian,
 * Chevalier, Magnate, Mstovari, Scholar) — the GM asked for those
 * included too, since "not carried into the newer file's list" isn't
 * the same as "superseded by a same-named entry in it".
 *
 * NOT included (out of scope for this pass, left for a future macro):
 * Races, Archetypes, Base Class Talent Trees, the Blade Dancer/Dragoon/
 * Sabreur "New Advanced Class Talents" (those 3 are original Chapter 12
 * classes with no HP/MP/Defence/level-table data available anywhere
 * this system has — only new Talent Trees for them existed in the
 * source files), and the entire Equipage/Skills/Technicks/Status
 * Effects/Afflictions/Last Resorts chapters.
 *
 * Two technicks these classes reference by name don't exist anywhere in
 * this system yet (they belong to the same out-of-scope equipment/ofuda
 * content): "Ofuda Proficiency" (Onmyoji, Shinobi) and "Vehicular
 * Combat" (Aeronaut). Their Requirements text still lists them as
 * written, so the automated Technicks check on those two classes will
 * always show them missing until those technicks are created — that's
 * accurate, not a bug, given neither exists yet.
 *
 * "Skill Focus (alchemy)"/"Weapon Proficiency (guns)"-style parenthetical
 * requirements are matched against this system's actual technick items
 * by their BASE name only ("Skill Focus", "Weapon Proficiency") — this
 * system doesn't have separate per-choice technick items for those (see
 * create-technicks.js: Skill Focus and the generic Weapon Proficiency
 * are each a single repeatable technick), so the automated check can
 * confirm the technick was taken at all, not which skill/weapon group
 * was chosen for it — same exact-name-match restraint used everywhere
 * else in this system's automation.
 *
 * Safe to re-run: every Item is matched by name+type first and reused
 * rather than duplicated.
 *
 * HOW TO USE: same as the other macros in this folder — Foundry >
 * Macros > Create Macro > Script > paste this whole file > click it.
 * Creates roughly 450 items, so it takes a little while — that's normal.
 */

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  const ICON_CLASS = "icons/svg/oak.svg";
  const ICON_TALENT = "icons/svg/upgrade.svg";
  const ICON_FEATURE = "icons/svg/book.svg";

  async function getOrCreateFolder(name, parentId = null) {
    let folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }

  const advClassFolder = await getOrCreateFolder("Advanced Classes");
  const talentsRootFolder = await getOrCreateFolder("Talents");
  const featuresRootFolder = await getOrCreateFolder("Class Features");

  async function findOrCreate(type, name, data, img, folderId) {
    const existing = game.items.find(i => i.type === type && i.name === name);
    if (existing) return existing;
    return Item.create({ name, type, img, folder: folderId, system: data });
  }

  // ----- 24 Advanced Classes -----
  // die: {start, perLevel} both set to the book's flat "X" from "gain
  // X+Vit/Mnd at each level" — LastArcActor's own HP/MP formula is
  // start + attrMod + (perLevel + attrMod) * (level - 1), which already
  // reduces to exactly "X+attribute each level" when start === perLevel.
  const ADVANCED_CLASSES = [
    {
      name: "Alchemist",
      description: "Master chemists that utilise a variety of potions, bombs, and guns.",
      hitDie: { start: 5, perLevel: 5 }, manaDie: { start: 2, perLevel: 2 },
      defenceBonus: { fortitude: 4, reflex: 2, will: 0 },
      requirements: { minLevel: 7, trainedSkills: "alchemy", weaponSkillsProficient: "", technicks: "Skill Focus, Weapon Proficiency, Weapon Proficiency", talentsText: "", special: "" },
      features: [
        { level: 1, name: "Dispensary", talentPicksBonus: 1, description: "Alchemists are able to remotely apply curative items to their allies. Alchemists may use potions on allies within 6 squares and with line of sight. Choose one talent from the Gunner Talent Tree or the Chymist Talent Tree." },
        { level: 2, name: "Pharmacology", talentPicksBonus: 0, description: "Alchemists infuse their potions with stronger reagents, increasing their potency. Starting at 2nd level, whenever an alchemist uses a potion to restore a creature's HP or MP, they restore an additional amount equal to their class level. At every even level thereafter, this amount increases." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Choose one talent from the Gunner Talent Tree or the Chymist Talent Tree." },
        { level: 4, name: "Transmute", talentPicksBonus: 0, description: "Alchemists use the alchemical practice of transmutation to alter their reagents. Starting at 4th level, when an alchemist attempts to craft an item with an alchemy check, they may sacrifice a number of items of the same availability to reduce the crafting DC by -2 for each item sacrificed this way. At 8th level the check is reduced by -5 for each item sacrificed." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Choose one talent from the Gunner Talent Tree or the Chymist Talent Tree." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Choose one talent from the Gunner Talent Tree or the Chymist Talent Tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Choose one talent from the Gunner Talent Tree or the Chymist Talent Tree." }
      ],
      talentTrees: [{
        name: "Chymist",
        talents: [
          ["Big Bang", "Cluster Bomb", "The explosive power of your alchemical bombs is now overwhelming. When you make an attack with a bomb, it ignores all cover except total cover."],
          ["Cluster Bomb", "", "You blanket an area with multiple bombs. As an all-out action, you may expend 3 bombs of the same type to make an attack roll against a target within range. Compare the result to the Ref Defence of all creatures within 2 squares of the target, including the target, resolving damage and effects as if affected creatures were hit by one of the bombs. May not be used with bombs larger than tiny."],
          ["Dilute", "", "You use alchemical solvents to dilute a position, stretching its components enough to make two separate doses. As an all-out action, you may attempt to create a duplicate of a potion by making an alchemy check against the potions craft DC. If successful, you create a separate potion of the same type, otherwise, the item is destroyed. You may only do this once per item and may not dilute an item created with this talent."],
          ["Experimental Ordnance", "", "You use alchemical techniques to transform simple potions into weapons of destruction. You may craft bombs and bullets as an all-out action. Additionally, you may use a potion of the same availability of the bombs or bullets in place of any necessary resource items."],
          ["Infused Shot", "Experimental Ordnance", "Through alchemical synthesis, you empower your bullets. As a secondary action, you may sacrifice a potion, gaining an amount of bonus damage, based on the potion's availability; Common +1d6, Uncommon +2d6, Rare +3d6, Epic +4d6, to the next ranged attack you make that turn."],
          ["Rapid Response", "Triage", "You may now use the Triage talent an additional number of times, each turn, equal to your Int modifier. Additionally, you may use the Triage talent while flat-footed."],
          ["Triage", "", "You quickly respond to your allies' needs. Once per turn, when an ally within 6 squares was hit by an attack, spell, or other ability, you may use an item on them as a reaction."]
        ]
      }],
      talentTreeAccessNote: "Alchemists may select talents from the gunner talent tree, and the Chymist talent tree above."
    },
    {
      name: "Armiger",
      description: "Stalwart defenders that use shields to create a wall of protection.",
      hitDie: { start: 7, perLevel: 7 }, manaDie: { start: 2, perLevel: 2 },
      defenceBonus: { fortitude: 4, reflex: 0, will: 2 },
      requirements: { minLevel: 7, trainedSkills: "", weaponSkillsProficient: "", technicks: "Armour Proficiency (light), Armour Proficiency (heavy), Shield Proficiency", talentsText: "At least 2 talents from the defender talent tree.", special: "" },
      features: [
        { level: 1, name: "Juggernaut", talentPicksBonus: 1, description: "While wearing heavy armour, armigers are immune to all means of forced movement, including teleportation. An armiger may elect to be moved when beneficial." },
        { level: 2, name: "Invincible", talentPicksBonus: 0, description: "Starting at 2nd level, once per encounter, when an armiger is hit by an attack, but before damage is resolved, the armiger may increase their DR by 5. This DR stacks with all other forms of DR and lasts until the attack or combo is resolved. At 6th level, this DR increases to 10. At 10th level, this DR increases to 15." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Armigers may select talents from either the defender talent tree, fighter talent tree, or the Vanguard talent tree." },
        { level: 4, name: "Shield Master", talentPicksBonus: 0, description: "Starting at 4th level, once per encounter, an armiger may reroll a block attempt or attack roll with a shield, keeping the second result, even if worse. At 8th level, the armiger may use this ability once per turn." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Armigers may select talents from either the defender talent tree, fighter talent tree, or the Vanguard talent tree." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Armigers may select talents from either the defender talent tree, fighter talent tree, or the Vanguard talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Armigers may select talents from either the defender talent tree, fighter talent tree, or the Vanguard talent tree." }
      ],
      talentTrees: [{
        name: "Vanguard",
        talents: [
          ["Absolute Guard", "", "While wielding a shield, you may spend a minor action to not be treated as flanked until the start of your next turn."],
          ["Challenge", "Provoke", "When you use the provoke talent, you may choose to affect creatures in a 6 square cone, rather than the normal area."],
          ["Paviser", "Shield Ally", "Once per turn, you may designate a single adjacent ally. Until the end of your turn, when you move, this ally may also move. The ally must end their movement adjacent to you, and you may not exceed the designated ally's base speed."],
          ["Phalanx", "Shield Wall", "While fighting defensively with a shield, you may make a counterattack against any enemy that ends its movement adjacent to you."],
          ["Schiltron", "Shield Wall", "While wielding a shield, you may fight defensively as an all-out action. While fighting defensively in this manner, adjacent allies cannot be targeted by enemy attacks, spells, or abilities. This is only true while you remain in a square nearer to the enemy than your ally."],
          ["Shield Assault", "Improved Shield Bash, Shield Bash", "You gain double Str bonus to attack and damage rolls made to shield bash."],
          ["Shield Wall", "", "While fighting defensively with a shield, enemies immediately end their movement if they enter a square that is adjacent to you. This is only true if the enemy creature is no more than 1 size larger than you."],
          ["Unyielding", "Shield Expert", "Failed blocks do not gain cumulative block penalties."]
        ]
      }],
      talentTreeAccessNote: "Armiger may select talents from either the defender talent tree, fighter talent tree, or the Vanguard talent tree above."
    },
    {
      name: "Artificer",
      description: "Highly skilled craftsmen that can build powerful automatons.",
      hitDie: { start: 5, perLevel: 5 }, manaDie: { start: 2, perLevel: 2 },
      defenceBonus: { fortitude: 4, reflex: 2, will: 0 },
      requirements: { minLevel: 7, trainedSkills: "smithing", weaponSkillsProficient: "", technicks: "Skill Focus", talentsText: "", special: "" },
      features: [
        { level: 1, name: "Automaton", talentPicksBonus: 1, description: "Artificers are assisted by automatons, powered by means of clockwork, magitech, or even gyro technology. The automaton's power scales with the artificer's class level — see the Automaton table and Modification Slots/Technicks/Repairing Automatons in this class's own notes." },
        { level: 1, name: "Quick Fix", talentPicksBonus: 0, description: "Repairing equipment and automatons is but a simple task for artificers. Artificers can make Smithing checks to repair items and equipment as a primary action. This may only be done once per item each day." },
        { level: 2, name: "Tinker (tier 2)", talentPicksBonus: 0, description: "Artificers enjoy tinkering with their automatons, seeing new features they may add to further advance their creations. At 2nd level, a master artificer's automaton may equip tier 2 modifications. At 6th level, the automaton may equip tier 3 modifications, and finally at 10th level, the automaton may equip tier 4 modifications." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Artificers may select talents from the Engineer talent tree, or the Tinkerer talent tree." },
        { level: 4, name: "Smelt", talentPicksBonus: 0, description: "Artificers are masters artisans, able to use their smithing techniques to transform components at will. Starting at 4th level, when an artificer attempts to craft an item with a smithing check, they may sacrifice a number of items of the same availability to reduce the crafting DC by -2 for each item sacrificed this way. At 8th level the check is reduced by -5 for each item sacrificed." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Artificers may select talents from the Engineer talent tree, or the Tinkerer talent tree." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Artificers may select talents from the Engineer talent tree, or the Tinkerer talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Artificers may select talents from the Engineer talent tree, or the Tinkerer talent tree." }
      ],
      talentTrees: [
        {
          name: "Engineer",
          talents: [
            ["Dual Hazard", "Heavy Artillery, Turret", "You may now spend an all-out action to deploy 2 turrets, rather than a primary action to deploy 1. If used with heavy artillery, must expend 2 stacks, though the stacks needn't be the same bullet type."],
            ["Heavy Artillery", "Turret", "When you deploy a turret, you may choose to sacrifice a stack (10) of a single bullet type. Doing so will treat all of the turret's attacks as if they were using bullets of that type."],
            ["Turret", "", "You have developed an automated turret to provide support for you and your allies. Once per encounter, as a primary action, you may deploy a turret within 6 squares and line of sight. The turret's stats and Autofire ability are detailed in this talent's own notes on the class item; it gains a bonus, equal to 1/2 your class level, to perception, defences, DR, threshold, and damage rolls (minimum 0, maximum +5). The turret remains in play until the end of the encounter, or until it is destroyed, whichever is first. The turret does not count as a companion."],
            ["Self-Destruct", "Turret", "Your turret now explodes upon reaching 0 HP, dealing its damage to all adjacent creatures. If you are adjacent to the turret at this time, you may stop the explosion as a reaction."]
          ]
        },
        {
          name: "Tinkerer",
          talents: [
            ["Actuation", "", "You spur your automaton into action, having it rush into the fray. Once per turn, you may use a minor action to send a command to your automaton, allowing it to move up to its speed, as a free action."],
            ["Overdrive", "Actuation", "You focus your automaton's energy into offensive actions. Once per turn, you may spend a minor action to grant your automaton a bonus equal to your Int modifier, to all of its attack rolls made until the start of your next turn."],
            ["Deus Ex Automata", "Fabricate, Turbocharge", "Your automaton has a sudden surge of reserve power. Once per day, as a minor action, you may grant your automaton a number of hit points equal to 10x your class level and move it to the top of the Break Gauge."],
            ["Fabricate", "", "You create additional materials and components from nearby debris or resources, repairing more damage in one go. When using the Smithing skill to repair your automaton, it gains +1 hit point for every point your check exceeds the Repair DC."],
            ["Reinforce", "Fabricate", "You have your automaton focus on its defence. Once per turn as a primary action, you may grant your automaton a bonus, equal to your Int modifier, to one of its defences, until the start of your next turn."],
            ["Turbocharge", "Fabricate", "You boost your automaton's power cells, allowing it to recover more quickly. Once per turn as a minor action, you may grant your automaton the ability to take a recovery action as 2 minor actions, instead of 3."]
          ]
        }
      ],
      talentTreeAccessNote: "Artificers may select talents from the Engineer talent tree, or the Tinkerer talent tree above."
    },
    {
      name: "Corsair",
      description: "Gunslinging freebooters that make their own luck.",
      hitDie: { start: 5, perLevel: 5 }, manaDie: { start: 2, perLevel: 2 },
      defenceBonus: { fortitude: 0, reflex: 4, will: 2 },
      requirements: { minLevel: 7, trainedSkills: "", weaponSkillsProficient: "", technicks: "Weapon Proficiency", talentsText: "Deal, and at least one talent from the gunner talent tree.", special: "" },
      features: [
        { level: 1, name: "Card Shark", talentPicksBonus: 1, description: "Corsairs spend a large part of their free time playing deck games and gambling. Corsairs may make a single reroll of any result in a gambling minigame, keeping the preferred result." },
        { level: 2, name: "Lucky Shot", talentPicksBonus: 0, description: "A corsair can try their luck at slots in hopes to boost their gun's effectiveness. Starting at 2nd level, a corsair may expend 1 doubloon, as a secondary action, to attempt to gain a special effect. Roll 3d6 to determine which of several slot-reel effects occur (Black Spot, Even the Odds, Let it Ride, Captain's Curse, Money Shot, or One-Armed Bandit — see this class's own notes)." },
        { level: 2, name: "Sea Legs", talentPicksBonus: 0, description: "Corsairs feel most at home aboard a ship, be it at sea or even in the sky. Starting at 2nd level, while aboard a vessel, corsairs gain a bonus to their skill checks, equal to half their class level." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Corsairs may select talents from either the gambler talent tree, gunner talent tree, or the Pirate talent tree." },
        { level: 4, name: "Wild Reel (d12)", talentPicksBonus: 0, description: "Corsairs may want to up their bet to increase their odds at a favourable result. Starting at 4th level, whenever a corsair uses the Lucky Shot ability, they may expend an additional doubloon to add a bonus d12 to the roll. The result of this die will replace one of the d6's if able to make a combination, prioritising results with higher rewards. Results of 7 or more are not applicable. At 6th level, the corsair may expend 2 additional doubloons to instead add a bonus d10 to the roll. At 8th level, the corsair may expend 3 additional doubloons to instead add a bonus d8 to the roll. At 10th level, the corsair may expend 4 additional doubloons to instead add a bonus d6 to the roll." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Corsairs may select talents from either the gambler talent tree, gunner talent tree, or the Pirate talent tree." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Corsairs may select talents from either the gambler talent tree, gunner talent tree, or the Pirate talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Corsairs may select talents from either the gambler talent tree, gunner talent tree, or the Pirate talent tree." }
      ],
      talentTrees: [{
        name: "Pirate",
        talents: [
          ["Double Deal", "Deal", "You secretly throw an extra card into your hand. Whenever you use the Deal talent, you may choose to roll 3 dice, rather than 2."],
          ["Hand Mucker", "Stacked Deck", "You move cards around, on the sly, to better control the outcome. Once per encounter, you may reallocate two cards to new suits, altering the bonuses provided. This may not be used to move cards to or from a suit that you are not affected by."],
          ["Loaded Dice", "Rollin' Bones", "You weigh your dice to influence the outcome. Once per encounter, when using the roll'n bones talent, you may roll twice and keep the preferred outcome."],
          ["Stacked Deck", "", "You load your deck with a few extra aces, for good measure. Once per encounter, when you use the deal talent, you may roll twice, taking the preferred result."],
          ["Sword and Pistol I", "Dual Wield I", "You are a skilled swashbuckler, utilizing both gun and blade. Whenever you use both a melee weapon and a gun with two weapon fighting, you combo on the roll of a 19 or 20. Additionally, the ranged attack does not provoke a counterattack."],
          ["Sword and Pistol II", "Dual Wield I, Dual Wield II, Sword and Pistol I", "You have mastered the style of gun and blade. Whenever you use both a melee weapon and a gun with two weapon fighting, you now combo on the roll of 18-20."],
          ["Winning Streak", "Rollin' Bones", "Once per encounter, you may choose to have an effect from rollin' bones talent last until the result of the roll is determined but may not use rollin' bones again on your next turn."],
          ["Wild Card", "Deal", "You draw a special card that may be played in any suit. Once per day, as a minor action, you may draw one card (without rolling) and choose which suit the card applies to."]
        ]
      }],
      talentTreeAccessNote: "Corsairs may select talents from either the gambler talent tree, gunner talent tree, or the Pirate talent tree above."
    },
    {
      name: "Fusilier",
      description: "Heavily armoured soldiers that specialise in the use of long guns.",
      hitDie: { start: 6, perLevel: 6 }, manaDie: { start: 2, perLevel: 2 },
      defenceBonus: { fortitude: 4, reflex: 2, will: 0 },
      requirements: { minLevel: 7, trainedSkills: "", weaponSkillsProficient: "", technicks: "Armour Proficiency (light), Armour Proficiency (heavy), Weapon Proficiency", talentsText: "Sturdy Aim, and at least 1 other talent from the Gunner Talent Tree.", special: "" },
      features: [
        { level: 1, name: "Prime", talentPicksBonus: 1, description: "A fusilier's guns are primed and ready to counter the enemy's assault. Fusiliers treat all squares within 4 squares of them as their threatened area and may now make ranged counter attacks using their gun." },
        { level: 2, name: "Military Training", talentPicksBonus: 0, description: "Fusiliers are specially trained for warfare. Experts in ranged combat, they know how to utilize the terrain to their advantage. Starting at 2nd level, fusiliers gain an amount of DR, equal to half their class level, against all damage dealt by ranged attacks, made from targets they have cover from. This works even if the target aims to ignore the Ref bonus granted from cover." },
        { level: 2, name: "Shoulder to Shoulder", talentPicksBonus: 0, description: "Fusiliers fight best in the trenches, alongside their brothers-in-arms. Starting at 2nd level, whenever their turn begins adjacent to an ally, they gain an amount of temporary HP equal to their class level, until the start of their next turn. Damage is subtracted from these hit points first. At 4th level, and every level thereafter, the amount of temporary HP gained is increased." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Fusiliers may select talents from the gunner talent tree, the fighter talent tree, and the Soldier talent tree." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Fusiliers may select talents from the gunner talent tree, the fighter talent tree, and the Soldier talent tree." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Fusiliers may select talents from the gunner talent tree, the fighter talent tree, and the Soldier talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Fusiliers may select talents from the gunner talent tree, the fighter talent tree, and the Soldier talent tree." }
      ],
      talentTrees: [{
        name: "Soldier",
        talents: [
          ["Barricade", "Entrench", "You set up your own source of cover. Once per encounter, as a primary action, you may designate a number of squares equal to half your fusilier level as rough terrain. Each square of barricade must be adjacent to at least 1 other square of barricade. You and your allies gain the benefit of cover while adjacent to these squares."],
          ["Close and Personal", "Pistol Whip", "You apply a generous amount of force when using your gun as a melee weapon. When using the pistol whip talent, increase the damage dice by 1 step."],
          ["Controlled Burst", "Fusillade, Rapid Shot", "You better control your weapon when firing multiple rounds in rapid succession. When using fusillade, you only suffer the standard -2 penalty (or no penalty when using the Trigger Happy technick)."],
          ["Entrench", "", "You create a more defensive position. You may spend a minor action to turn cover into improved cover. Each ally adjacent to the same source of cover gains this benefit as well."],
          ["Fusillade", "Rapid Shot", "You unleash a series of short, controlled bursts. When using the rapid shot technick with 2-handed guns, you may choose to deal +2 damage dice, rather than +1. This consumes twice the bullets and increases the penalty to -5 (or -2 when using the Trigger Happy technick)."],
          ["Slug Shot I", "", "You shatter the opponent's defenses with hot lead. When making ranged attacks with a gun, you ignore 5 DR for every 10 points your attack roll beat the target's Ref Defence."],
          ["Slug Shot II", "Slug Shot I", "The Slug Shot talent now ignores 5 DR for every 5 points your attack roll beat the target's Ref Defence."],
          ["Suppression", "Fusillade, Rapid Shot", "You lay down cover fire, driving your enemies back. When using fusillade, should your attack roll beat the Will Defence of the target, and any other enemies within 4 squares of the target, they must end their next turn behind cover if possible. If they cannot move to cover, they instead fall prone at the end of their turn. Creatures that are higher level than you are not affected by this ability. This is a fear effect."]
        ]
      }],
      talentTreeAccessNote: "Fusiliers may select talents from the gunner talent tree, the fighter talent tree, and the Soldier talent tree above."
    },
    {
      name: "Geomancer",
      description: "Great sages that utilise the very terrain to enhance their magick.",
      hitDie: { start: 5, perLevel: 5 }, manaDie: { start: 3, perLevel: 3 },
      defenceBonus: { fortitude: 2, reflex: 0, will: 4 },
      requirements: { minLevel: 7, trainedSkills: "lore, spellcraft", weaponSkillsProficient: "", technicks: "Arcane Study", talentsText: "Any one talent from the Animist Talent Tree and any one talent from the Elementalist Talent Tree.", special: "Must have obtained a Loupon." },
      features: [
        { level: 1, name: "Feng Shui", talentPicksBonus: 1, description: "Geomancers utilise special, elemental compasses called loupons, to tap into the power of the very terrain around them, enhancing their magicks. The geomancer must be wielding a loupon to use geomancer talents and abilities." },
        { level: 2, name: "Ley Lines", talentPicksBonus: 0, description: "The geomancer's deep knowledge of geography and landmarks allow them to tap into the innate power of nearby ley lines, making it easier to manipulate the latent arcane power in the surrounding region. Whenever a geomancer casts a spell that corresponds with the biome they're currently in, they reduce the MP cost by an amount equal to their class level, though no spell may ever cost less than half its base MP. At every level thereafter, the MP cost reduction increases." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Geomancers may select talents from the Animist talent tree, Elementalist talent tree, as well as the Sage talent tree." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Geomancers may select talents from the Animist talent tree, Elementalist talent tree, as well as the Sage talent tree." },
        { level: 6, name: "High Arcana", talentPicksBonus: 0, description: "Geomancers unearth the long-buried secrets of the arcane. At 6th level and every level thereafter, geomancers learn an ability of their choice from the high arcana list." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Geomancers may select talents from the Animist talent tree, Elementalist talent tree, as well as the Sage talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Geomancers may select talents from the Animist talent tree, Elementalist talent tree, as well as the Sage talent tree." }
      ],
      talentTrees: [{
        name: "Sage",
        talents: [
          ["28 Hums", "", "You may spend 1/4 of your maximum MP to gain resistance to the damage types of the corresponding biome you're currently in for the duration of the encounter. May be dispelled."],
          ["Geocache", "Widen Compass", "Once per day, when using the widen compass ability, you may choose to instead pick any biome, rather than a neighbouring biome."],
          ["Geoglyph", "", "Once per encounter, as an all-out action, you may elevate up to 18 squares worth of terrain within 12 squares and line of sight. You may choose to reduce the number of squares elevated this way to increase the elevation of another square elevated this way by the same amount. Each square of elevated terrain has a durability of 30 that, if overcome by damage, is immediately destroyed. Any squares above a destroyed square are also destroyed. This terrain lasts until the end of the encounter."],
          ["Ley Tunnel", "Wayfinder", "Once per encounter, you may move through enemy occupied squares without provoking counterattacks."],
          ["Topoclasm I", "", "Whenever you cast an area of effect spell that deals damage that corresponds with the biome you're currently in, the affected area is treated as difficult terrain until the beginning of your next turn."],
          ["Topoclasm II", "Topoclasm I", "Any enemy that ends its turn within rough terrain created by your topoclasm ability takes 4d6 damage. The type of damage dealt is the same as the spell that created the rough terrain."],
          ["Wayfinder", "", "You may use Spellcraft in place of Survival for the purposes of basic survival, enduring extreme temperatures, gathering resources, and knowing direction, and no longer need survival kits for such checks. Additionally, you may use Spellcraft in place of Athletics checks to swim and climb, no longer requiring an adventurer's pack to create handholds or footholds."],
          ["Widen Compass", "", "Once per encounter, as a secondary action, you may attempt a DC 30 Lore (terrestrial) check. If successful, select a single neighbouring biome. For the duration of the encounter, treat yourself as if you were in the selected biome, in addition to the biome you are currently in, for the sake of casting spells."]
        ]
      }],
      talentTreeAccessNote: "Geomancers may select talents from the Animist talent tree, Elementalist talent tree, as well as the Sage talent tree above. Their Geomantic Tableau (which biomes correspond to which Green/Red Magick damage types) is on this class item's own notes."
    },
    {
      name: "Gourmet",
      description: "Master chefs that support their allies with the wide variety of unique buffs and abilities they bring to the table.",
      hitDie: { start: 5, perLevel: 5 }, manaDie: { start: 3, perLevel: 3 },
      defenceBonus: { fortitude: 2, reflex: 4, will: 0 },
      requirements: { minLevel: 7, trainedSkills: "survival", weaponSkillsProficient: "", technicks: "", talentsText: "Mis En Place, and at least one other talent from the Culinarian Talent Tree.", special: "" },
      features: [
        { level: 1, name: "Pressure Cooker", talentPicksBonus: 1, description: "Gourmets don't let the heat of the kitchen get to them. Gourmets no longer suffer cumulative penalties for cooking in threatened squares, suffering only a single -5 penalty." },
        { level: 2, name: "Bon Appetit", talentPicksBonus: 0, description: "True culinary masters, gourmets know how to infuse their cooking with the spice of life. Starting at 2nd level and every even level after whenever a gourmet uses one or more dishes on an ally, they gain temporary HP equal to their class level. Damage is subtracted from this HP first. Any remaining at the end of the encounter is lost." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Gourmets may select talents from the culinarian talent tree, and the Master Chef talent tree." },
        { level: 4, name: "Substitution I", talentPicksBonus: 0, description: "As true culinary visionaries, gourmets do not always need to strictly adhere to a recipe. Starting at 4th level, when a gourmet attempts to craft a dish with a survival check, they may increase the DC by +10 to substitute a single ingredient for another of their choice. At 8th level the survival check only increases by +5." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Gourmets may select talents from the culinarian talent tree, and the Master Chef talent tree." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Gourmets may select talents from the culinarian talent tree, and the Master Chef talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Gourmets may select talents from the culinarian talent tree, and the Master Chef talent tree." }
      ],
      talentTrees: [{
        name: "Master Chef",
        talents: [
          ["Appetizer", "", "Whenever you use a dish on an ally, they no longer lose the effect of the previous dish you used on them."],
          ["Banquet", "Two-Top", "Once per encounter, you may affect all allies within 6 squares and line of sight with a single dish."],
          ["Crème de Cure", "Digestion", "Whenever you use one or more dishes on an ally, they move one step up the Break Gauge."],
          ["Digestion", "", "Whenever you use one or more dishes on an ally, they are cleansed of nausea."],
          ["Portioning", "Poach", "Whenever your poach ability activates, you may now roll twice, keeping the better result."],
          ["Taste Test", "", "Whenever you use a dish on an ally, you gain the dish's effect until the end of your next turn."],
          ["Two-Top", "", "You are now able to use a single dish to affect 2 allies within range and line of sight, rather than just 1."],
          ["Three Course Meal", "Appetizer", "Whenever you use a dish on an ally, they no longer lose the effect of the previous 2 dishes you used on them."]
        ]
      }],
      talentTreeAccessNote: "Gourmets may select talents from the culinarian talent tree, and the Master Chef talent tree above."
    },
    {
      name: "Jester",
      description: "Hysterical merrymen that are extremely chaotic and unpredictable.",
      hitDie: { start: 5, perLevel: 5 }, manaDie: { start: 3, perLevel: 3 },
      defenceBonus: { fortitude: 0, reflex: 4, will: 2 },
      requirements: { minLevel: 7, trainedSkills: "perform", weaponSkillsProficient: "", technicks: "Disruptive", talentsText: "Copycat and Mimic.", special: "" },
      features: [
        { level: 1, name: "Clown Around", talentPicksBonus: 0, description: "There isn't always an ability worth mimicking, and in these instances, Jesters fill their time by clowning around. At 1st level, the jester may spend an all-out action to trigger the effect with the corresponding number on the Clown Around list. On any given turn, there is a 25% chance (25 or less on d%) that the Jester clowns around even if the player doesn't want to, forcing the player to spend their turn rolling on the clown around list. At 3rd level, and every odd level thereafter, the die rolled increases 1 step, increasing the range of effects that can trigger. See this class's own notes for the full Clown Around effects list." },
        { level: 2, name: "Juggler", talentPicksBonus: 0, description: "Jesters are gifted jugglers, able to keep multiple items and weapons at the ready. Starting at 2nd level, Jesters may hold an additional weapon or item. This does not grant the jester extra attacks but does allow them to keep a greater variety of choices when attacking with 2 weapons. This also allows them to keep a number of potions in the ready, if needed. At 4th level, and every even level thereafter, the number of items the jester can hold at once increases by 1 (maximum of 5 extra items, or 7 total)." },
        { level: 2, name: "Sticky Fingers I", talentPicksBonus: 0, description: "Jesters can grab projectiles right out of the air with little to no effort. Starting at 2nd level, when the Jester or an adjacent ally are targeted by a ranged attack, the Jester may attempt an opposed perform mimicry check against the ranged attack roll. Should the check meet or exceed the ranged attack roll, the Jester catches the projectile and adds it to their inventory. The Jester may also choose to add the item to their juggle, if able. Jesters may do this multiple times within a turn at a cumulative -5 penalty for each attempt they previously made that turn. At 6th level, the jester reduces cumulative penalties for multiple uses of this ability to -2. At 10th level, the jester no longer suffers penalties for multiple uses of this ability." }
      ],
      talentTrees: [],
      talentTreeAccessNote: "Jesters do not have a talent tree and gain no talents as they level — their whole build is the Clown Around table (this class item's own notes) plus the Juggler/Sticky Fingers class features above."
    },
    {
      name: "Justicar",
      description: "Armour-clad enforcers that serve as judge, jury, and executioner.",
      hitDie: { start: 6, perLevel: 6 }, manaDie: { start: 2, perLevel: 2 },
      defenceBonus: { fortitude: 4, reflex: 2, will: 0 },
      requirements: { minLevel: 7, trainedSkills: "lore, persuasion", weaponSkillsProficient: "", technicks: "Armour Proficiency (light), Armour Proficiency (heavy)", talentsText: "", special: "Must be appointed by a secular authority, whether it be a monarch, noble lord, or other ranking official in the region." },
      features: [
        { level: 1, name: "Authority", talentPicksBonus: 1, description: "Justicars are symbols of absolute authority and may exercise their power however they see fit, fulfilling the role of judge, jury, and executioner, and may determine the punishments for criminals at their own discretion. Unless this otherwise conflicts with the accepted laws within the region (per the GM's discretion) this should bring the justicar little to no resistance from local authorities." },
        { level: 1, name: "Dead or Alive", talentPicksBonus: 0, description: "Justicars, alone, may decide whether to take criminals in, living or dead. Whenever a Justicar reduces a target to 0 hp with an attack that surpasses their threshold, the justicar may choose to have the target roll on the wound and dismemberment chart, rather than have them die instantly." },
        { level: 2, name: "Interdiction 1", talentPicksBonus: 0, description: "Justicars invoke their great authority, forbidding others from taking action. Starting at 2nd level, once per encounter, as an all-out action, a justicar can make a Persuasion check against all humanoid enemies within 12 squares and line of sight. If successful, they can establish a temporary law forbidding all targets, whose defences were overcome, from taking one of the following actions: attacking (using any weapon skills or other skill checks to attack), casting a spell (casting any spell of magickal power), or using items (using any items such as potions, poisons, etc.). This temporary law remains in play for the duration of the encounter. Should a target violate the forbidden action, they suffer a penalty, equal to 1/2 the justicar's class level, to all defences, to the start of their next turn." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Justicars may select talents from the defender talent tree, fighter talent tree, mediator talent tree and the Judicator/Magistrate talent trees." },
        { level: 4, name: "Interdiction 2", talentPicksBonus: 0, description: "Interdiction's effect continues to strengthen with the justicar's growing authority (see this class's own notes for the full level-by-level Interdiction progression)." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Justicars may select talents from the defender talent tree, fighter talent tree, mediator talent tree and the Judicator/Magistrate talent trees." },
        { level: 6, name: "Interdiction 3, Vigilance", talentPicksBonus: 0, description: "Interdiction continues to strengthen (see this class's own notes). Vigilance: Justicars are ever alert, always ready for danger. Starting at 6th level, during a surprise attack, allies within 12 squares, whose Perception check beat an attacker's Stealth check, may immediately move up to their speed without provoking a counterattack." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Justicars may select talents from the defender talent tree, fighter talent tree, mediator talent tree and the Judicator/Magistrate talent trees." },
        { level: 8, name: "Interdiction 4", talentPicksBonus: 0, description: "Interdiction continues to strengthen (see this class's own notes)." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Justicars may select talents from the defender talent tree, fighter talent tree, mediator talent tree and the Judicator/Magistrate talent trees." }
      ],
      talentTrees: [
        {
          name: "Judicator",
          talents: [
            ["Detain", "", "You refuse to let a perpetrator escape from justice. Once per turn, when a creature attempts to move through your threatened area, even by means of disengage or juke, they provoke a counterattack from you. Should you successfully hit them, their movement is immediately stopped, and they may not move until the beginning of their next turn."],
            ["Double Jeopardy", "Sentence", "You have the sole authority to carry out your sentence again. Whenever an enemy violates your interdiction ability, using an action that you forbade, you immediately regain the use of your sentence ability."],
            ["Final Verdict", "Sentence, Double Jeopardy", "Your word is law and your judgment final. Once per day, when you damage a target with the sentence ability, you may choose to ignore the target's DR, resistance, and immunity. Additionally, each explosive die generates 2 additional damage dice, rather than 1."],
            ["Heavy Hand of the Law", "Str 19", "You exercise your judicial might with a mighty weapon. You may treat all weapons as 1 size category smaller."],
            ["Lockdown", "Detain", "You stop criminals dead in their tracks. When you successfully use the detain talent against a target no more than one size category larger than you, the target may take only a single action on their next turn and may not move while you remain adjacent to them."],
            ["Sentence", "", "You announce your verdict and may carry out the sentence. Once per encounter, you may choose to deal +2 die of damage on all attacks made against a target, you know to have broken the law, until the start of your next turn."]
          ]
        },
        {
          name: "Magistrate",
          talents: [
            ["Advance", "", "As a minor action, you may grant an ally within 12 squares and line of sight a free secondary action, which must immediately be used. This ability may be used a number of times per encounter, equal to your Chr modifier, though no creature may be affected by this ability more than once per turn."],
            ["Assail", "Advance", "You may spend 2 consecutive minor actions to grant an ally within 12 squares and line of sight a free primary action, which must immediately be used. This ability may be used a number of times per encounter, equal to your Chr modifier, though no creature may be affected by this ability more than once per turn."],
            ["Refresh", "Regroup", "You reinvigorate your troops, rallying them to battle once more. Once per encounter, as a primary action, you may move all allies within 12 squares and line of sight +1 step up the Break Gauge."],
            ["Regroup", "", "You order your allies to reposition. Once per encounter, you may spend 2 consecutive minor actions to allow all allies within 12 squares and line of sight to immediately move up to half their speed without provoking counterattacks."]
          ]
        }
      ],
      talentTreeAccessNote: "Justicars may select talents from the defender talent tree, fighter talent tree, mediator talent tree and the following trees (Judicator/Magistrate, above)."
    },
    {
      name: "Kabukimono",
      description: "Flamboyant gangsters that rule the streets through fear and violence.",
      hitDie: { start: 6, perLevel: 6 }, manaDie: { start: 2, perLevel: 2 },
      defenceBonus: { fortitude: 2, reflex: 4, will: 0 },
      requirements: { minLevel: 7, trainedSkills: "persuasion", weaponSkillsProficient: "", technicks: "Weapon Proficiency", talentsText: "Coerce, and at least one other talent from either the ronin talent tree or ruffian talent tree.", special: "" },
      features: [
        { level: 1, name: "Daimon", talentPicksBonus: 1, description: "The reputation of kabukimono instills fear into the heart of any who might cross them. Any creature that targets a kabukimono with an attack, spell, or other ability suffers a -2 penalty to their Will Defence against the kabukimono's abilities, until the start of the creature's next turn. This ability only works against targets with an Intelligence score of 5 or higher. This is a fear effect." },
        { level: 2, name: "Kumadori", talentPicksBonus: 0, description: "Kabukimono don an exotic style of face paint that symbolizes their status, striking fear into those beneath them in power and standing. Starting at 2nd level, all enemies of equal or lesser level to the kabukimono, within 6 squares of the kabukimono, suffer a penalty equal to half the kabukimono's class level to any skill checks made against the kabukimono. This ability only works against targets with an Intelligence score of 5 or higher." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Kabukimono may select talents from either the kensei talent tree, the ronin talent tree, the ruffian talent tree, or the Yakuza talent tree." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Kabukimono may select talents from either the kensei talent tree, the ronin talent tree, the ruffian talent tree, or the Yakuza talent tree." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Kabukimono may select talents from either the kensei talent tree, the ronin talent tree, the ruffian talent tree, or the Yakuza talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Kabukimono may select talents from either the kensei talent tree, the ronin talent tree, the ruffian talent tree, or the Yakuza talent tree." }
      ],
      talentTrees: [{
        name: "Yakuza",
        talents: [
          ["Kachihomi I", "", "Once per turn, when you successfully damage a single target with a melee attack, you may make a free intimidate action against the target. If successful, you may determine what the target does with their next secondary action, though the target will itself decide how to best achieve the goal, acting to the best of their abilities. Targets that are higher level than you gain a +5 to their defence against this ability. This ability only works against targets with an Intelligence score of 5 or higher. This is a fear effect."],
          ["Kachihomi II", "Kachihomi I", "Whenever you successfully use the Kachihomi ability, you may now determine what the target does with their primary action, though the target will itself decide how to best achieve the goal, acting to the best of their abilities."],
          ["Tsujigiri", "Executioner", "You may make a coup de grace as a secondary action. Additionally, whenever you successfully coup de grace a creature, you may make a free intimidate action against all enemies within 12 squares and line of sight. If successful, targets move -1 step down the Break Gauge. Targets that are higher level than you gain a +5 to their defence against this ability. This ability only works against targets with an Intelligence score of 5 or higher. This is a fear effect."],
          ["Sakazuki", "Kachihomi I, Kachihomi II", "Whenever damage from your melee attack would reduce a target to 0 HP or the bottom of the Break Gauge, you may choose to instead deal no damage and attempt to intimidate the target. If successful, the target fights on your behalf until the end of the encounter, after which it immediately flees. The target will itself decide how to best fight, acting to the best of their abilities. Targets that are higher level than you gain a +5 to their defence against this ability. This ability only works against targets with an Intelligence score of 5 or higher. This is a fear effect."]
        ]
      }],
      talentTreeAccessNote: "Kabukimono may select talents from either the kensei talent tree, the ronin talent tree, the ruffian talent tree, or the Yakuza talent tree above."
    },
    {
      name: "Luchador",
      description: "Famous wrestlers known for their flamboyant masks and techniques.",
      hitDie: { start: 6, perLevel: 6 }, manaDie: { start: 2, perLevel: 2 },
      defenceBonus: { fortitude: 4, reflex: 0, will: 2 },
      requirements: { minLevel: 7, trainedSkills: "", weaponSkillsProficient: "unarmed", technicks: "Pin, Trip", talentsText: "Any two talents from the wrestler talent tree.", special: "Must have obtained at least 1 luchador mask." },
      features: [
        { level: 1, name: "Tag Team", talentPicksBonus: 1, description: "Teamwork makes the dream work! Whenever an adjacent ally is being grappled by a creature, a luchador can use a primary action to take their place in the grapple." },
        { level: 2, name: "Weight Class", talentPicksBonus: 0, description: "Starting at 2nd level, a luchador can grapple creatures of any larger size category. When grappling creatures of a larger size, the creature's size bonus toward grapple checks is reduced by an amount equal to your class level. At every even level thereafter, the penalty amount increases." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Luchadores may select talents from the wrestler talent tree, as well as the Rudo talent tree or the Tecnico talent tree." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Luchadores may select talents from the wrestler talent tree, as well as the Rudo talent tree or the Tecnico talent tree." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Luchadores may select talents from the wrestler talent tree, as well as the Rudo talent tree or the Tecnico talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Luchadores may select talents from the wrestler talent tree, as well as the Rudo talent tree or the Tecnico talent tree." }
      ],
      talentTrees: [
        {
          name: "Rudo",
          talents: [
            ["Darkness Buster", "Crush, Throw", "You slam your target headfirst into the ground, disabling their vision. Whenever you successfully grapple a target, should your check surpass their Fort Defence, you may immediately choose to blind the target after tripping them. This is a stun. You may not use this talent again on your following turn."],
            ["Dragon Sleeper", "Crush, Muta Lock", "You lock your opponent into a powerful sleeper hold. Once per encounter, when you could activate Muta Lock, instead of silencing them, you may choose to put the target to sleep. This is a stun. You may not use this talent again on your following turn."],
            ["Muta Lock", "Crush", "Your headlock restricts your opponent's ability to speak. Whenever you successfully grapple a target, should your check surpass their Fort Defence, after resolving crush damage, you may choose to immediately silence the target. This is a stun. You may not use this talent again on your following turn. (Prerequisites: Crush)"],
            ["Psycho Driver", "Throw, Vertebreaker", "You bring your opponent through the air, crashing their skull into the ground. Whenever you could activate vertebreaker, you may instead confuse the target, rather than paralysing them. This is a stun. You may not use this talent again on your following turn."],
            ["Vertebreaker", "Throw", "You paralyse your opponent with a spine shattering drop. Whenever you successfully grapple a target, should your check surpass their Fort Defence after throwing them, you may immediately choose to paralyse the target. This is a stun. You may not use this talent again on your following turn."]
          ]
        },
        {
          name: "Tecnico",
          talents: [
            ["Ace Crusher", "Crush, La Magistral", "With this phenomenal ability, you crush your opponent into oblivion! Once per encounter, you may treat your unarmed damage, while crushing a creature, as unaspected. Additionally, should this damage move the creature down the Break Gauge, the condition is persistent, and can only be removed with 8 hours of rest."],
            ["Enzuigiri", "", "Even when being overpowered, you have a few tricks up your sleeve. Once per encounter, whenever you lose an opposed grapple check, you may reroll, keeping the second result."],
            ["Izuna Drop", "Crush, Top Rope", "Also known as the spinning pile driver, this leaping grapple can remove your opponent's aerial advantage. As an all-out action you may make a DC 20 Athletics check to attempt to grapple a flying creature, within 6 squares. If successful, the creature immediately loses hover, and falls to the ground, suffering the appropriate fall damage. You suffer no fall damage. The DC increases by 5, for each additional square beyond 6, to a maximum of DC 40 (10 squares). You may not use this talent again on your following turn."],
            ["La Magistral", "Crush", "With this pin, your victory is all but assured. Additionally, each crushing a target, you deal an extra die of damage. Additionally, each explosive die generates 2 additional dice, rather than 1."],
            ["Shining Wizard", "Enzuigiri", "You take advantage of your opponent's poor footing, kicking them in the face. Whenever you use the trip technick, should your grapple check exceed the target's Fort Defence, the target loses its minor action. Should the check exceed the target's Fort Defence by 2 or more, the target instead loses its secondary action. Should the check exceed the target's Fort Defence by 5 or more, the target instead loses its primary action. Should the check exceed the target's Fort Defence by 10 or more, the target instead loses both its move and primary action. This is a stun. You may not use this talent again on your following turn."]
          ]
        }
      ],
      talentTreeAccessNote: "Luchadores may select talents from the wrestler talent tree, as well as the Rudo talent tree or the Tecnico talent tree above."
    },
    {
      name: "Monk",
      description: "Master martial artists that overwhelm their foes with a flurry of fists.",
      hitDie: { start: 6, perLevel: 6 }, manaDie: { start: 2, perLevel: 2 },
      defenceBonus: { fortitude: 4, reflex: 0, will: 2 },
      requirements: { minLevel: 7, trainedSkills: "", weaponSkillsProficient: "", technicks: "Brawler I, Brawler II, Weapon Proficiency", talentsText: "Any two talents from the Martial Artist Talent Tree.", special: "" },
      features: [
        { level: 1, name: "Iron Palm", talentPicksBonus: 1, description: "A monk's fists are as deadly as any weapon. When wearing light or no armour, monks deal +1 damage die with all unarmed attacks." },
        { level: 2, name: "Chakra +1", talentPicksBonus: 0, description: "Monks have a deep connection to the chi energy in all living things. When wearing light or no armour, if a monk successfully hits one or more living creatures with an unarmed attack, they gain a bonus equal to half their class level, to both their Fort and Will Defence, until the end of their next turn. This does not stack with itself. At every even level thereafter, the Chakra bonus step increases." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Monk may select talents from the fighter talent tree, martial artist talent tree, as well as the Black Belt talent tree or Chi Master talent tree." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Monk may select talents from the fighter talent tree, martial artist talent tree, as well as the Black Belt talent tree or Chi Master talent tree." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Monk may select talents from the fighter talent tree, martial artist talent tree, as well as the Black Belt talent tree or Chi Master talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Monk may select talents from the fighter talent tree, martial artist talent tree, as well as the Black Belt talent tree or Chi Master talent tree." }
      ],
      talentTrees: [
        {
          name: "Black Belt",
          talents: [
            ["Crouching Tiger", "Counterstance", "You assume a defensive stance. Whenever you choose to fight defensively, you may attempt a counterattack, with an unarmed attack, against any creature that makes an attack against you. Should your unarmed attack roll meet or surpass the incoming attack roll, the damage and all additional effects are negated. Blocks suffer a cumulative -2 penalty for each unarmed attack you've made within the same turn."],
            ["Formless Strikes", "Subtle Blow, Pressure Points", "Your fists seemingly bypass all forms of defence. Whenever your unarmed attacks surpass both a target's Ref and Fort Defence, you ignore the target's DR."],
            ["Hidden Dragon", "Counterstance, Crouching Tiger", "Should you successfully block a melee attack, using your crouching tiger ability, you may make an additional free unarmed attack against the target. This attack does not cumulate block penalty."],
            ["Hundred Fists I", "Rapid Strike", "You unleash a relentless flurry of fists. Whenever you use rapid strike with an unarmed attack, you combo on a natural 19-20."],
            ["Hundred Fists II", "Hundred Fists I, Rapid Strike", "Whenever you use rapid strike with an unarmed attack, you combo on a natural 18-20."],
            ["Impetus", "Snap Kick", "Whenever you combo with an unarmed attack, you regain the use of your snap kick ability."],
            ["Snap Kick", "", "You throw a quick and powerful kick. Once per encounter, you may make a single unarmed attack as a minor action. This attack cannot combo."]
          ]
        },
        {
          name: "Chi Master",
          talents: [
            ["Aura Cannon I", "Chi Blast", "You unleash a massive wave of chi energy. As an all-out action, you may make a single unarmed attack, at a -5 penalty, against all creatures within a 12 square line. While this attack may not combo, it deals +1 die of damage for each natural 20 you roll. You may not use this ability again on the following turn. This is an area attack."],
            ["Aura Cannon II", "Aura Cannon I, Chi Blast", "You have better control over your chi energy. You reduce the penalty for using aura cannon to -2, rather than the normal -5."],
            ["Chi Blast", "", "You unleash a powerful blast of chi energy. As an all-out action, you may make unarmed attacks against targets within throwing range. Unlike other ranged attacks, this attack may combo, but does not crit."]
          ]
        }
      ],
      talentTreeAccessNote: "Monk may select talents from the fighter talent tree, martial artist talent tree, as well as the Black Belt talent tree or Chi Master talent tree above."
    },
    {
      name: "Onmyoji",
      description: "Mystical spellcasters that use ofuda and shikigami to guard their allies.",
      hitDie: { start: 5, perLevel: 5 }, manaDie: { start: 3, perLevel: 3 },
      defenceBonus: { fortitude: 2, reflex: 0, will: 4 },
      requirements: { minLevel: 7, trainedSkills: "lore, spellcraft", weaponSkillsProficient: "", technicks: "Arcane Study, Ofuda Proficiency", talentsText: "Sacred Sutra & Talisman Lore.", special: "" },
      features: [
        { level: 1, name: "Nagashizuki, Shikigami", talentPicksBonus: 1, description: "Onmyoji can easily create the kami they need to conjure shikigami. Onmyoji may use the Talisman Lore ability to create kanji in addition to creating talisman cards. Shikigami: Onmyoji are able to conjure strange, mystical spirits known as Shikigami, that take the form of an origami figure in the shape of an animal. As a primary action, an onmyoji may expend a single kami to summon a shikigami within 4 squares and line of sight. See this class's own notes for full Shikigami stats, Harmony, and High Arcana." },
        { level: 2, name: "Harmony", talentPicksBonus: 0, description: "Onmyoji can absorb a portion of the power of any spells or abilities they counter with their talismans, restoring their own mana. Starting at 2nd level, whenever an onmyoji successfully guards 1 or more allies with an ofuda talisman, they immediately gain an amount of MP equal to half their class level." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Onmyoji may select talents from the devotee talent tree, mystic talent tree, and the Shaman talent tree." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Onmyoji may select talents from the devotee talent tree, mystic talent tree, and the Shaman talent tree." },
        { level: 6, name: "High Arcana", talentPicksBonus: 0, description: "Onmyoji master the deep secrets of the arcane. At 6th level and every level thereafter, onmyoji learn an ability of their choice from the high arcana list." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Onmyoji may select talents from the devotee talent tree, mystic talent tree, and the Shaman talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Onmyoji may select talents from the devotee talent tree, mystic talent tree, and the Shaman talent tree." }
      ],
      talentTrees: [{
        name: "Shaman",
        talents: [
          ["Aizomechi", "Yuzen", "This form allows the shikigami to remain in battle for greater duration. Once per day, when summoning a shikigami you may choose to reduce the amount of HP it loses per turn to 1 x class level. This does not stack with other shaman talents."],
          ["Chiyogami", "", "Your shikigami glows with a bright aura of mystical energy. Once per encounter, as a minor action, you may choose to have the next shikigami you summon this turn affect all allies within 6 squares, rather than the normal 3. This does not stack with other shaman talents."],
          ["Kusudama", "Yuzen", "Your shikigami dissolves into a wave of magickal origami petals, that breeze past yourself and your allies. Once per encounter, when unsummoning your shikigami, if it is at 1/2 its maximum HP or less, you may choose to grant yourself and all allies within the shikigami's area of effect, an amount of temporary HP, equal to the HP the shikigami had remaining. Damage is subtracted from this HP first. Any remaining at the start of your next turn is lost. This does not stack with other shaman talents."],
          ["Momigami", "Shinwazome", "A metallic form that radiates elemental energy. Once per encounter, as a minor action, you may choose to grant the next shikigami you summon this turn, the following ability: enemies that begin their turn in the shikigami's area of effect suffer 3d6 damage. This damage corresponds with the shikigami type. This does not stack with other shaman talents."],
          ["Shinwazome", "", "This elegant form grants the shikigami an ethereal body. Once per encounter, as a minor action, you may choose to have the next shikigami you summon this turn be incorporeal."],
          ["Unryu", "", "Once per day, as a minor action, you may choose to have the next shikigami you summon this turn, grant resistance to allies with resistance or no resistance, immunity to allies with resistance or weakness. However, the amount of HP the shikigami loses each turn is increased to 5 x class level. May not stack with other shaman talents."],
          ["Washi", "", "You are able to conjure shikigami from thin air. Once per day, you may summon a shikigami of your choice without expending a kami. This does not stack with other shaman talents."],
          ["Yuzen", "", "A beautiful form that allows the shikigami to spread restorative power to allies. Once per encounter, as a minor action, you may grant the next shikigami you summon this turn, the following ability: allies within 4 squares of the shikigami's area of effect, reduce the number of recovery actions needed to move up the Break Gauge by 1. This does not stack with other shaman talents."]
        ]
      }],
      talentTreeAccessNote: "Onmyoji may select talents from the devotee talent tree, mystic talent tree, and the Shaman talent tree above."
    },
    {
      name: "Samurai",
      description: "Honourable warriors that do not falter in face of great adversity.",
      hitDie: { start: 6, perLevel: 6 }, manaDie: { start: 3, perLevel: 3 },
      defenceBonus: { fortitude: 4, reflex: 2, will: 0 },
      requirements: { minLevel: 7, trainedSkills: "", weaponSkillsProficient: "", technicks: "Weapon Proficiency", talentsText: "At least one talent from the ronin talent tree, and at least one other talent from either the ronin talent tree or fighter talent tree.", special: "" },
      features: [
        { level: 1, name: "Yūki", talentPicksBonus: 0, description: "Samurai hold great contempt for cowards as they swear to never turn their back to an enemy. Samurai gain a +5 bonus to their Will Defence against fear effects." },
        { level: 2, name: "Iaijutsu Strike 1", talentPicksBonus: 0, description: "Starting at 2nd level, once per encounter as an all-out action, the samurai may make 3 melee attacks, with a nihontō weapon, against a single enemy within reach. As long as each additional attack is successful, the attack hits. For each additional success, the attack deals +1 die of damage. Enemies adjacent to the target take half damage. This attack cannot combo, but each natural 20 made with this attack grants an additional attack roll. The samurai may spend a hero point to regain a use of this ability. At 6th level, the samurai makes 4 attacks. At 10th level, the samurai makes 5 attacks." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Samurai may select talents from either the fighter talent tree, the ronin talent tree, or the Bushi/Kensei talent trees." },
        { level: 4, name: "Mushen 1", talentPicksBonus: 0, description: "Samurai seek ultimate mastery of oneself in combat, becoming one with their blade. Starting at 4th level, while using Iaijutsu Strike, samurai gain additional attacks on a natural 19 or 20. At 8th level, this increases to 18-20." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Samurai may select talents from either the fighter talent tree, the ronin talent tree, or the Bushi/Kensei talent trees." },
        { level: 6, name: "Iaijutsu Strike 2", talentPicksBonus: 0, description: "Iaijutsu Strike's number of attacks increases (see the Class Features above for the full progression)." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Samurai may select talents from either the fighter talent tree, the ronin talent tree, or the Bushi/Kensei talent trees." },
        { level: 8, name: "Mushen 2", talentPicksBonus: 0, description: "Mushen's combo range widens further (see the Class Features above for the full progression)." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Samurai may select talents from either the fighter talent tree, the ronin talent tree, or the Bushi/Kensei talent trees." }
      ],
      talentTrees: [
        {
          name: "Bushi",
          talents: [
            ["Buntori", "", "To best an enemy in battle brings great honour to your name. Whenever you reduce an enemy to 0 HP or the bottom of the Break Gauge with a nihontō weapon, you gain a temporary hero point, if this hero point is not used before the end of the encounter, it is lost."],
            ["Honourable Stand", "Determined, Resolve", "Samurai honour requires you to fight to the bitter end. While taking an honourable stand, as a minor action, you may choose to take an honourable stand, ignoring Break Gauge penalties and only taking minimum damage until the end of your next turn."],
            ["Last Stand", "Determined, Honourable Stand, Resolve", "You refuse to go down without a fight. While taking an honourable stand, you cannot not be reduced to lower than 1 HP or be moved to the bottom of the Break Gauge."],
            ["Misogi", "Determined", "You cleanse your mind, body, and spirit of impurities using purifying water. Once per day, as an all-out action, you may cleanse yourself of all status effects, including curses. You then become drenched."]
          ]
        },
        {
          name: "Kensei",
          talents: [
            ["Eishin-ryu", "Quick Draw, Weapon Specialization [nihontō]", "Once per encounter, you may attack with a nihontō weapon as a minor action."],
            ["Itto-ryu", "Weapon Specialization [nihontō]", "You may apply the benefits of the Power Attack technick as a single minor action when making attacks with nihontō weapons."],
            ["Jigen-ryu", "Weapon Specialization [nihontō]", "You may now use Weapon Specialization (nihontō), once per turn, rather than once per encounter."],
            ["Mugai-ryu", "Shirahadori", "You reduce the penalty for consecutive uses of Shirahadori to a -2."],
            ["Niten Ichi-ryu", "Dual Wield I", "While dual wielding nihontō weapons, you treat damage from both weapons (including combos) as a single attack for the sake of overcoming DR, threshold, etc."],
            ["Shinkage-ryu", "Shirahadori", "Once per turn, as a reaction, you may select a single adjacent creature. You may use the Shirahadori talent to block for the selected creature until the start of your next turn. Failed block attempts cause you to become the new target and the opposing check is treated as if it had beat your Ref Defence. You cannot use this talent if you are also targeted with the same attack, spell, etc. Consecutive use penalties apply."],
            ["Shinto-ryu", "", "You may treat all nihontō weapons as light weapons, regardless of size. You may still double Str (or double Agi, with weapon finesse) toward damage when using a 2-handed nihontō weapon."],
            ["Tamiya-ryu", "Cleave", "As a minor action, you may reduce the action needed to cleave with 2-handed nihontō weapons, to a primary action, until the end of your turn."]
          ]
        }
      ],
      talentTreeAccessNote: "Samurai may select talents from either the fighter talent tree, the ronin talent tree, or the Bushi/Kensei talent trees above."
    },
    {
      name: "Shinobi",
      description: "Stealth agents that move about the battlefield as deadly shadows.",
      hitDie: { start: 5, perLevel: 5 }, manaDie: { start: 2, perLevel: 2 },
      defenceBonus: { fortitude: 0, reflex: 4, will: 2 },
      requirements: { minLevel: 7, trainedSkills: "deception, stealth", weaponSkillsProficient: "", technicks: "Ofuda Proficiency", talentsText: "At least two talents from the Ninja Talent Tree.", special: "" },
      features: [
        { level: 1, name: "Shurikenjutsu", talentPicksBonus: 1, description: "Shinobi unleash shadowy duplicates of their shuriken without leaving a trace. When making ranged attacks with tiny nihontō, you may not expend the thrown weapon and may use the Rapid Shot technick without expending an additional thrown weapon." },
        { level: 2, name: "Intonjutsu 1/encounter", talentPicksBonus: 0, description: "Shinobi are masters of shadowstep, able to shadowstep vanishing into thin air, and emerging from the shadow of another. Starting at 2nd level, as a secondary action, a shinobi may move to an unoccupied square within 12 squares and line of sight. This movement does not provoke counterattacks. At 4th level, and every even level thereafter, the shinobi may shadowstep an additional time per encounter." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Shinobi may select talents from the cut-throat talent tree, the footpad talent tree, the ninja talent tree, the poisoner talent tree, or the Shadow talent tree." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Shinobi may select talents from the cut-throat talent tree, the footpad talent tree, the ninja talent tree, the poisoner talent tree, or the Shadow talent tree." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Shinobi may select talents from the cut-throat talent tree, the footpad talent tree, the ninja talent tree, the poisoner talent tree, or the Shadow talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Shinobi may select talents from the cut-throat talent tree, the footpad talent tree, the ninja talent tree, the poisoner talent tree, or the Shadow talent tree." }
      ],
      talentTrees: [{
        name: "Shadow",
        talents: [
          ["Bunshin no Jutsu", "Kawarimi, Metsubushi", "You create a number of shadow clones to act as decoys. You may now use the kawarimi talent an additional number of times per encounter, equal to half your class level. Additionally, should the ability ever fail, it does not expend the use of that ability."],
          ["Death Blossom I", "Shurikenjutsu", "You unleash a torrent of deadly projectiles. As an all-out action, you may target all enemies in a 6 square cone, with a thrown nihontō weapon, at a -5 penalty. Additionally, each explosive damage die generates 2 additional dice, rather than 1. Lastly, it deals +1 die of damage to targets that occupy more than 1 square within this area. This is an area effect."],
          ["Death Blossom II", "Death Blossom I", "Your shadowy shuriken strike true. When you use the Death Blossom talent, reduce the penalty to -2, rather than the normal -5."],
          ["Hidden Path", "", "You walk unhindered, as a shadow, running up even vertical surfaces. As a minor action, you may grant yourself hover and a climb speed, equal to your base speed, until the start of your next turn. Whenever you activate the hidden path talent, you may walk on water as well as vertical surfaces. You may end your turn on such surfaces but must activate the talent at the start of your next turn to avoid falling."],
          ["Kusari Jutsu I", "Dual Wield I", "Whenever you attack with two or more unarmed or light weapons, you combo on a natural 19 or 20."],
          ["Kusari Jutsu II", "Dual Wield I, Dual Wield II, Kusari Jutsu I", "Whenever you attack with two or more unarmed or light weapons, you combo on a natural 18-20."],
          ["Mithridatism", "", "You have honed your body to resist the deadly effects of poison. Whenever a poison beats your Fort Defence, its effect is treated as a failure. Additionally, should its attack fail, you suffer no further ill effect. The poison's effect does not end unless it would naturally fail to beat your Fort Defence twice consecutively, as normal."],
          ["Ninshido", "", "Many shinobi study the techniques of the samurai to better hold their ground in a straight fight, when necessary. Choose a single talent from the kensei talent tree, in which you meet the prerequisites. You gain the benefits of this talent."]
        ]
      }],
      talentTreeAccessNote: "Shinobi may select talents from the cut-throat talent tree, the footpad talent tree, the ninja talent tree, the poisoner talent tree, or the Shadow talent tree above."
    },
    {
      name: "Slayer",
      description: "Hallowed hunters trained to seek and destroy all forms of occult influence.",
      hitDie: { start: 6, perLevel: 6 }, manaDie: { start: 3, perLevel: 3 },
      defenceBonus: { fortitude: 0, reflex: 2, will: 4 },
      requirements: { minLevel: 7, trainedSkills: "spellcraft", weaponSkillsProficient: "", technicks: "Arcane Study", talentsText: "Any one talent from the Archery Talent Tree, Hunter Talent Tree, or Gunner Talent Tree, and any one talent from the Cleric Talent Tree or Devotee Talent Tree.", special: "" },
      features: [
        { level: 1, name: "Omnia Vanitas", talentPicksBonus: 1, description: "As slayers are trained to dispatch evil from the shadows, they can mask their presence from creatures with special means of detection. Evil creatures with special senses (blindsense, lifesense, scent, etc.) gain no benefit from these senses against the slayer and take a -10 penalty to Perception checks to detect the slayer. This does not include evil creatures with low-light vision or darkvision." },
        { level: 2, name: "Auto-da-fé +1", talentPicksBonus: 0, description: "Slayers are dispatched by the church with the sole purpose of destroying the enemies of the light, often putting them in the path of powerful warlocks and necromancers. Once per encounter, as a primary action, a slayer can designate a single evil creature within line of sight, gaining a bonus equal to half their class level to damage rolls made against the target and any summons under the target's control until the end of the encounter. Additionally, the slayer gains a bonus, equal to half their class level, to both their Fort and Will Defence against the target and any summons under the target's direct control." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Slayers may choose talents from the devotee talent tree, archer talent tree, gunner talent tree, marksman talent tree, or the Witch Hunter talent tree." },
        { level: 4, name: "Auto-da-fé +2", talentPicksBonus: 0, description: "Auto-da-fé's bonus continues to strengthen (see the level table on this class's own notes)." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Slayers may choose talents from the devotee talent tree, archer talent tree, gunner talent tree, marksman talent tree, or the Witch Hunter talent tree." },
        { level: 6, name: "Auto-da-fé +3, Anathema", talentPicksBonus: 0, description: "Auto-da-fé's bonus continues to strengthen. Anathema: the slayer's mission does not end with a single kill but continues until every monster and apostate have been purged. At 6th level, whenever the target of the slayer's Auto-da-fé ability is reduced to 0 HP or the bottom of the Break Gauge, the slayer regains the use of the ability." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Slayers may choose talents from the devotee talent tree, archer talent tree, gunner talent tree, marksman talent tree, or the Witch Hunter talent tree." },
        { level: 8, name: "Auto-da-fé +4", talentPicksBonus: 0, description: "Auto-da-fé's bonus continues to strengthen." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Slayers may choose talents from the devotee talent tree, archer talent tree, gunner talent tree, marksman talent tree, or the Witch Hunter talent tree." }
      ],
      talentTrees: [{
        name: "Witch Hunter",
        talents: [
          ["Dual Judgment", "Agi 13, Dual Wield I, Rapid Shot", "Whenever you use both rapid shot and dual wield while attacking with any combination of 2 crossbows or guns, you crit on a natural 19 or 20."],
          ["Excommunicate", "Foil Casting", "Once per day, as an all-out action, you may make a Spellcraft check against the Will Defence of a target within 12 squares and line of sight. If successful, for the duration of the encounter, any time the target casts a spell, they move -1 step down the Break Gauge. Higher-level targets gain a +5 bonus to their defence, against this ability. You may spend a hero point to reuse this ability."],
          ["Foil Casting", "", "As a minor action, you may designate a target within line of sight. While the designated target remains within the point-blank range of your crossbow or gun, they are treated as within your threatened area and subject to a counterattack if they do not cast or perform defensively. You may change the designated target by using this talent again."],
          ["Hallowed Shot", "", "You may cast white magick spells through a crossbow or gun, applying the weapon's attack bonus to the check. Additionally, you may spend two minor actions to add your crossbow or gun's damage dice to any spell cast this turn, with the casting time of a primary action, adding the effect of the weapon's effect to normal, though it does not utilize any ammunition. This may not be cast through staves."],
          ["Incorruptible", "", "You are specially trained in hunting demons, vampires, and witches, and are better at resisting the effects of their spells and supernatural abilities. Whenever a spell, ability, or effect that would impose one or more status effects on you fails, you gain immunity to those status effects for the duration of the encounter."],
          ["Rain of Judgement", "Agi 15, Dual Judgment, Dual Wield I, Rapid Shot, Volley", "You may now use volley talent with two crossbows, each targeting separate areas. These areas cannot overlap, nor hit the same creature."],
          ["Sanctified Shot", "Hallowed Shot", "Once per encounter, when you move a creature one or more steps down the Break Gauge with a ranged attack, made with a crossbow or gun, you may elect to treat it as an injury that may only be removed with a Medicine check. These persistent steps may only be removed with a Medicine check or an 8 hour rest."],
          ["Shadowhunter", "", "Your divine magick allows you to weed out the creatures of the night, no matter where they lurk. You may use a Spellcraft check in place of Survival to track evil creatures. Additionally, while tracking an evil creature, the DC is always treated as 1 step easier. Lastly, any talents or technicks that modify Survival checks may still be used with this Spellcraft check."]
        ]
      }],
      talentTreeAccessNote: "Slayers may choose talents from the devotee talent tree, archer talent tree, gunner talent tree, marksman talent tree, or the Witch Hunter talent tree above."
    },
    {
      name: "Wuxia",
      description: "Extraordinary warriors with mastery of all weapons and forms.",
      hitDie: { start: 6, perLevel: 6 }, manaDie: { start: 2, perLevel: 2 },
      defenceBonus: { fortitude: 4, reflex: 2, will: 0 },
      requirements: { minLevel: 7, trainedSkills: "", weaponSkillsProficient: "", technicks: "Quick Draw", talentsText: "Weapon Specialization in at least 2 different weapon categories.", special: "" },
      features: [
        { level: 1, name: "Binqi", talentPicksBonus: 0, description: "Wuxia rely on many weapons to achieve victory, able to switch between with quick efficiency. Wuxia may sheath and draw a weapon as part of a single minor action." },
        { level: 2, name: "Miji 1", talentPicksBonus: 0, description: "Wuxia are renowned for their mastery of many weapons. At 2nd level, and every even level thereafter, the wuxia chooses a weapon in which they have specialization. At 6th level, the wuxia chooses another weapon in which they gain the benefits of Miji. At 10th level, the wuxia now gains the benefits of Miji with all weapons in which they have specialization — see this class's own notes for the full Miji progression." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Wuxia may select talents from either the fighter talent tree, martial artist talent tree, shaolin talent tree, or the Blademaster talent tree." },
        { level: 4, name: "Yi Ru Fan Zhang 1", talentPicksBonus: 0, description: "Wuxia fight with incredible speed and precision. Starting at 4th level, wuxia combo on the roll of a 19 or 20, when attacking with weapons in which they have specialization. At 8th level, the wuxia now combos on the result of 18-20, when attacking with weapons in which they have specialization." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Wuxia may select talents from either the fighter talent tree, martial artist talent tree, shaolin talent tree, or the Blademaster talent tree." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Wuxia may select talents from either the fighter talent tree, martial artist talent tree, shaolin talent tree, or the Blademaster talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Wuxia may select talents from either the fighter talent tree, martial artist talent tree, shaolin talent tree, or the Blademaster talent tree." }
      ],
      talentTrees: [{
        name: "Blademaster",
        talents: [
          ["Biguan I", "", "You gain a +5 bonus to all untrained weapon skills, or a +2 if trained, but not focused."],
          ["Biguan II", "Biguan I", "Increase the bonus to untrained weapon skills to +10, or a +5 if trained, but not focused."],
          ["Jingmai I", "", "Whenever you combo with a weapon in which you have specialization, you immediately regain the use of Weapon Specialization for that weapon."],
          ["Jingmai II", "Jingmai I", "Whenever you combo with a weapon in which you have specialization, you now immediately regain use of all your Weapon Specialization talents."],
          ["Neigong", "", "Whenever you combo, you gain 10 temporary HP. Damage is subtracted from this HP first and any remaining at the start of your next turn is lost. This temporary HP may stack with itself."],
          ["Qinggong", "Jingmai I", "Whenever you reduce an enemy to 0 HP or the bottom of the Break Gauge with a weapon in which you have specialization, you may move up to half your speed toward another enemy in line of sight. Should the enemy be within your reach at the end of this movement, you may immediately make a free melee attack against it."],
          ["Xuanfeng", "Jingmai I", "Whenever you roll a natural 20 on an attack made with a melee weapon in which you have specialization, the next attack made as part of that combo deals +1 damage die."],
          ["Waigong", "Cleave, Mighty Strikes, Str 13", "Once per turn, when you combo with a weapon in which you have specialization, you may make a free cleave attack after all other melee attacks are resolved."]
        ]
      }],
      talentTreeAccessNote: "Wuxia may select talents from either the fighter talent tree, martial artist talent tree, shaolin talent tree, or the Blademaster talent tree above."
    },
    {
      name: "Xianxia",
      description: "Mystical warrior from the east that fights using ethereal flying swords.",
      hitDie: { start: 6, perLevel: 6 }, manaDie: { start: 2, perLevel: 2 },
      defenceBonus: { fortitude: 4, reflex: 2, will: 0 },
      requirements: { minLevel: 7, trainedSkills: "", weaponSkillsProficient: "lightWeapon", technicks: "Dual Wield I, Rapid Counter", talentsText: "Weapon Specialization (swords) or Weapon Specialization (knives).", special: "" },
      features: [
        { level: 1, name: "Soul Blade", talentPicksBonus: 0, description: "Once per encounter, as an all-out action, a xianxia may summon 3 soul blades within 6 squares and line of sight. Soul blades are incorporeal copies of a light sword or knife the xianxia is currently wielding, with the Shi/Zhao/Gong/Bian/Shen abilities detailed on this class's own notes. A xianxia must have a free hand to summon and control soul blades. Starting at 4th level, the xianxia may summon up to 4 soul blades. Starting at 8th level, the xianxia may summon up to 5 soul blades." },
        { level: 2, name: "Anqi I", talentPicksBonus: 0, description: "Starting at 2nd level, the xianxia can activate the Soul Blade feature as a primary action. Additionally, once per encounter, the xianxia can reummon a single soul blade as a secondary action. Starting at 6th level, the xianxia may activate the Soul Blade feature as a secondary action, and may resummon up to 3 soul blades, though they may not exceed the limit of soul blades they may control. Starting at 10th level, the xianxia may activate the Soul Blade feature as a minor action, and may resummon up to 5 soul blades." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Xianxia may select talents from either the fighter talent tree, footpad talent tree, or the Sword Saint talent tree." },
        { level: 4, name: "Soul Blade 4", talentPicksBonus: 0, description: "Soul Blade's maximum count increases to 4 (see the Class Features above for the full progression)." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Xianxia may select talents from either the fighter talent tree, footpad talent tree, or the Sword Saint talent tree." },
        { level: 6, name: "Anqi 2", talentPicksBonus: 0, description: "Anqi's action cost and resummon count continue to improve (see the Class Features above for the full progression)." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Xianxia may select talents from either the fighter talent tree, footpad talent tree, or the Sword Saint talent tree." },
        { level: 8, name: "Soul Blade 5", talentPicksBonus: 0, description: "Soul Blade's maximum count increases to 5 (see the Class Features above for the full progression)." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Xianxia may select talents from either the fighter talent tree, footpad talent tree, or the Sword Saint talent tree." }
      ],
      talentTrees: [{
        name: "Sword Saint",
        talents: [
          ["Bladestorm", "Steel Fury", "Once per encounter, as an all-out action, you may have any number of soul blades charge a single target within 6 squares and line of sight, and through all creatures between them and the target, each making an attack roll. As long as one attack beats the target's defence, the attack hits. For each consecutive attack that beats the target's defence, the attack deals +1 damage die. Additionally, targets who were moved through and whose Ref Defence was beaten by one or more soul blades take half the damage dealt to the initial target."],
          ["Contrablade", "", "Whenever an enemy attempts to move away from one or more of your soul blades, by any means, you may expend any number of counterattacks to move the same soul blades up to 6 squares. These soul blades must end their movement adjacent to the enemy that triggered this ability."],
          ["Razor Wind", "", "Once per encounter, you may move all of your soul blades as a minor action, or attack with all of your soul blades as a primary action."],
          ["Resonant Blades", "", "You may now use the Weapon Specialization talent with soul blades in which you have specialization, once per soul blade."],
          ["Steel Fury", "", "As an all-out action, you may attack a single creature with any number of soul blades that threaten it. As long as one attack beats the target's defence, the attack hits. For each consecutive hit rolled, the attack deals +1 damage die."],
          ["Thousand Cuts I", "", "Your soul blades now combo on a natural 19-20."],
          ["Thousand Cuts II", "Thousand Cuts I", "Your soul blades now combo on a natural 18-20."],
          ["Transcendent Swords", "", "Whenever 3 or more soul blades hit different targets on your turn, increase the damage dice of all your soul blades by 1 step until the end of your turn."]
        ]
      }],
      talentTreeAccessNote: "Xianxia may select talents from either the fighter talent tree, footpad talent tree, or the Sword Saint talent tree above."
    },

    // ----- The 6 classes unique to v8.5.4 (dropped from v9.1's list) -----
    {
      name: "Aeronaut",
      description: "Daring sky captains and their crews who command airships into the heart of battle.",
      hitDie: { start: 5, perLevel: 5 }, manaDie: { start: 2, perLevel: 2 },
      defenceBonus: { fortitude: 2, reflex: 4, will: 0 },
      requirements: { minLevel: 7, trainedSkills: "pilot", weaponSkillsProficient: "", technicks: "Vehicular Combat", talentsText: "Helmsman.", special: "Must have an airship." },
      features: [
        { level: 1, name: "Sky Captain", talentPicksBonus: 1, description: "Aeronauts gain the service of a loyal crew to help them man their vessel. At 1st level, aeronauts get an untrained crew for their airship. Additionally, when an aeronaut is not aboard their vessel, they may command the airship to execute certain actions to aid them in combat, referencing this class's own Captain's Orders table. The actions available to the aeronaut are based on their class level. Additionally, such actions add the aeronaut's class level toward the roll. At 3rd level, the aeronauts crew increases from untrained to trained. At 5th level, the aeronauts crew increases from trained to skilled. At 7th level, the aeronauts crew increases from skilled to expert. At 9th level, the aeronauts crew increases from expert to master." },
        { level: 2, name: "Fly High +1", talentPicksBonus: 0, description: "Aeronauts know how to manoeuvre their aircraft to best avoid danger. Starting at 2nd level, aviators add half their class level, rounded down, to the Reflex Defence of any airship they are piloting. Anytime you would lose your Agi to your Reflex Defence, the airship does not gain this benefit. This bonus increases at 4th, 6th, 8th, and 10th level (see this class's own notes for the full progression)." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Aeronauts may select talents from the mariner talent tree, as well as the Aviator talent tree." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Aeronauts may select talents from the mariner talent tree, as well as the Aviator talent tree." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Aeronauts may select talents from the mariner talent tree, as well as the Aviator talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Aeronauts may select talents from the mariner talent tree, as well as the Aviator talent tree." }
      ],
      talentTrees: [{
        name: "Aviator",
        talents: [
          ["Derecho Blitz", "Savage Squall", "Your quick reactions give you the initiative in aerial combat. When initiative is rolled while you are piloting an airship, should you act before any enemies, you may immediately make a free attack run, before any other actions are taken."],
          ["Iron Wing", "", "Your ship holds it together, weathering the storm. Once per encounter, when an airship you are piloting takes damage that exceeds its threshold, you may choose to prevent your airship from moving down the condition track."],
          ["Jet Stream", "Windrigger, Prevailing Winds", "You know how to navigate even the harshest of storms. While piloting an airship, you may treat all storms as two size categories smaller for the sake of piloting checks."],
          ["Prevailing Winds", "Windrigger", "You use the winds to your advantage, pushing your airship's speed to its limits. When you use the pilot skill while piloting an airship, you gain an additional square of movement for every 2 points by which you beat the DC, rather than 5."],
          ["Savage Squall", "", "Your attack runs are chaotic and unpredictable. You need not move in a straight line when making an attack run with an airship."],
          ["Sirocco Break", "Iron Wing", "Steering your airship away from the blast, you spare it severe damage. Whenever an airship you are piloting is hit by an area attack, it only suffers half damage. If the area attack missed, the airship takes no damage. You may not use this talent if the airship is disabled or otherwise stationary."],
          ["Winding Gale", "", "Your use of the wind currents allows you to execute superior evasive manoeuvres. Whenever you successfully use vehicular combat to avoid an attack, you immediately regain the use of that ability."],
          ["Zephyr Strike", "Iron Wing", "You mitigate damage to your own ship when ramming enemy vessels. When you use the ram action, your ship is treated as resistant to the damage."]
        ]
      }],
      talentTreeAccessNote: "Aeronauts may select talents from the mariner talent tree, as well as the Aviator talent tree above. Captain's Orders (the crew-command actions this class unlocks at each level) are on this class item's own notes."
    },
    {
      name: "Astrologian",
      description: "Mystical spellcasters that draw power from the alignment of the stars.",
      hitDie: { start: 5, perLevel: 5 }, manaDie: { start: 3, perLevel: 3 },
      defenceBonus: { fortitude: 0, reflex: 2, will: 4 },
      requirements: { minLevel: 7, trainedSkills: "lore, spellcraft", weaponSkillsProficient: "", technicks: "Arcane Study", talentsText: "Synastry, and at least one other talent from the Stargazer Talent Tree.", special: "May only be used in games that utilise the Zodiac System (Chapter 17 Optional Rule)." },
      features: [
        { level: 1, name: "Horo-scope", talentPicksBonus: 1, description: "Astrologians are able to see the astral forces, otherwise invisible to the naked eye. Astrologians always know a creature's star sign." },
        { level: 2, name: "Benefic 1/Malefic 1", talentPicksBonus: 0, description: "Astrologians draw power from the positive alignments of planetary objects. Starting at 2nd level, whenever an astrologian targets an ally with a blue magick spell, the astrologian heals an amount of HP equal to half their class level. At every even level thereafter, this amount increases. Malefic: Astrologians also tap into the power of negatively aligned planetary objects. Starting at 2nd level, whenever an astrologian successfully hits an enemy with a blue magick spell, the astrologian gains an amount of MP, equal to half their class level. At every even level thereafter, this amount increases." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Astrologians may select talents from the arcanist talent tree, stargazer talent tree, and the Astromancer talent tree." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Astrologians may select talents from the arcanist talent tree, stargazer talent tree, and the Astromancer talent tree." },
        { level: 6, name: "High Arcana", talentPicksBonus: 0, description: "Astrologians discover the deep secrets of the arcane. At 6th level and every level thereafter, astrologians learn an ability of their choice from the high arcana list." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Astrologians may select talents from the arcanist talent tree, stargazer talent tree, and the Astromancer talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Astrologians may select talents from the arcanist talent tree, stargazer talent tree, and the Astromancer talent tree." }
      ],
      talentTrees: [{
        name: "Astromancer",
        talents: [
          ["Ad Astra", "Synchronicity", "When using the synchronicity talent, you may now designate a number of targets equal to your Mnd modifier. Targets may be any combination of compatible and incompatible signs."],
          ["Aevum", "", "Though time and space operate differently in the celestial realm, you are able to harness and manipulate the power there as well. You may treat white magick as blue magick for the sake of bonuses and abilities."],
          ["Eclipse", "Ad Astra, Synchronicity", "You move a cosmic object to block out a star, reducing its influence. Once per encounter, as a primary action, you may attempt a DC 20 Spellcraft check. If successful, you remove both the compatibility and incompatibility of a single star sign, for the duration of the encounter."],
          ["Grand Trine", "Trine", "Your powerful bond extends to your other allies as well. Whenever you take damage from the trine talent, you may heal one ally within 6 squares and line of sight, that did not trigger this effect, an amount of HP equal to the damage you suffered. This effect cannot trigger more than once from a single source of damage."],
          ["Prescience", "", "The alignment of the stars gives you insight to the future. When initiative is rolled, roll 1d20. Once per encounter, you may allow yourself or an ally, within 6 squares and line of sight, to use this result in place of a d20 roll at any point during the encounter. Alternatively, you may attempt to force an enemy to use this result, as a reaction, by making a Spellcraft check against their Will Defence."],
          ["Retrograde", "Temporal Shift", "You use your cosmic power to reverse time itself. Once per day, as an all-out action, you may increase the DC needed to activate Temporal Shift, to 35, to instead target all creatures, friend and foe, within 6 squares."],
          ["Temporal Shift", "", "You move a creature back a small distance through time and space, reverting them to a previous state of being. Once per encounter, as an all-out action, you may attempt a DC 25 Spellcraft check. If successful, you may reverse the last thing that happened to a single target within 6 squares and line of sight, removing all status effects imposed since the end of your previous turn. Additionally, return all HP, MP, and the condition track, to the values reflected at the end of your previous turn. Lastly, any per-encounter or per-day abilities used since the end of your previous turn, by the target, are restored. This ignores persistent effects and conditions."],
          ["Trine", "", "You form a universal bond with an ally, sharing their burdens and helping them through. Whenever an ally within 6 squares and line of sight takes damage, you may reduce the amount of damage by half, as a reaction, taking half of the damage dealt, yourself, as unaspected damage."]
        ]
      }],
      talentTreeAccessNote: "Astrologians may select talents from the arcanist talent tree, stargazer talent tree, and the Astromancer talent tree above. Only usable in a game using the Zodiac System optional rule."
    },
    {
      name: "Chevalier",
      description: "Mounted knights bound to the brigades of the Knights of Liure Mond.",
      hitDie: { start: 6, perLevel: 6 }, manaDie: { start: 2, perLevel: 2 },
      defenceBonus: { fortitude: 4, reflex: 0, will: 2 },
      requirements: { minLevel: 7, trainedSkills: "lore, ride", weaponSkillsProficient: "", technicks: "Mounted Combat", talentsText: "Mounted Charge, and at least one other talent from the Uhlan Talent Tree.", special: "Must join one of the brigades of the Knights of Liure Mond. Chevaliers may only belong to a single brigade and may not change brigades without GM permission." },
      features: [
        { level: 1, name: "Relentless Mount", talentPicksBonus: 1, description: "A chevalier's mount has acclimated to wearing its barding and does not allow it to restrict their movement. The chevalier's tamed beast or purchased mount is no longer encumbered by heavy armour." },
        { level: 2, name: "Equestrian, Gallant 1", talentPicksBonus: 0, description: "Equestrian: Chevaliers were made for the saddle, making them extremely capable riders. Starting at 2nd level, chevaliers gain a bonus, equal to half their class level, on all Ride checks. Gallant: Chevaliers belong to one of the esteemed brigades of the Knights of Liure Mond. Each brigade specialises in a different field of combat. At 2nd level, and every even level thereafter, chevaliers gain the Gallant feature that corresponds with the knight brigade to which they belong (see this class's own notes)." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Chevaliers may select talents from the fighter talent tree, uhlan talent tree, as well as the Gendarme talent tree or Hussar talent tree." },
        { level: 4, name: "Gallant 2", talentPicksBonus: 0, description: "The chevalier's chosen brigade feature continues to grow in power (see this class's own notes)." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Chevaliers may select talents from the fighter talent tree, uhlan talent tree, as well as the Gendarme talent tree or Hussar talent tree." },
        { level: 6, name: "Gallant 3", talentPicksBonus: 0, description: "The chevalier's chosen brigade feature continues to grow in power." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Chevaliers may select talents from the fighter talent tree, uhlan talent tree, as well as the Gendarme talent tree or Hussar talent tree." },
        { level: 8, name: "Gallant 4", talentPicksBonus: 0, description: "The chevalier's chosen brigade feature continues to grow in power." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Chevaliers may select talents from the fighter talent tree, uhlan talent tree, as well as the Gendarme talent tree or Hussar talent tree." }
      ],
      talentTrees: [
        {
          name: "Gendarme",
          talents: [
            ["Ferocious Trample I", "Trample", "Your mount's attacks work with great ferocity, toppling even larger foes. When using the bull rush or trample technicks, your mount is treated as one size category larger for the sake of what targets may be trampled or pushed back."],
            ["Ferocious Trample II", "Ferocious Trample I, Trample", "When using trample, your mount's free natural attacks deal +1 die of damage on a successful hit."],
            ["Flank Breaker", "", "You charge the foes surrounding your allies, breaking their formation. While any enemy creatures are within your threatened area, they cannot gain a flanking bonus, nor may they grant one to other creatures."],
            ["Foolhardy Rush", "", "You rush the frontlines in pursuit of battle and glory. At the beginning of battle, as long as your initiative roll is less than half the maximum possible result, you may immediately move up to your (or your mount's) speed."],
            ["Glorious Charge", "Foolhardy Rush", "While performing a charge, both you and your mount gain resistance to all damage from reactionary attacks made against you and your mount, until the end of the turn."],
            ["Liberating Charge", "Flank Breaker", "Whenever you successfully hit a creature that is physically restraining an ally in any way (be it by grab, grapple, pin, crush, devour etc.) at the end of a charge, the creature must reroll its grapple check. Should your attack roll meet or exceed the creature's grapple check, the ally is immediately free."],
            ["Supreme Overrun", "Ferocious Trample I, Ferocious Trample II, Trample", "Your mount breaks the enemy line with its sheer power. When you use the trample technick with your mount, it deals damage equal to its Str modifier even when its free attack rolls miss. The mounts trample is no longer disrupted by a failed attack, but creatures whom it failed to hit are not knocked prone, but still must reposition to the nearest square."]
          ]
        },
        {
          name: "Hussar",
          talents: [
            ["Battle Dive", "Running Attack", "You swoop down on your enemies from above. When mounted upon a creature with a fly speed, you may use the running attack technick as part of a mounted charge. Moving the remaining squares, after the attack is resolved. The remaining movement must still be in a straight line unless you have the improved charge technick."],
            ["Rush Dive", "Battle Dive, Running Attack", "Whenever you successfully hit a target when using the battle dive talent, you may continue your charge, attacking another target on your flight path. You may not exceed your mount's maximum movement speed, nor can you target the same creature more than once in a single charge. However, should any attack miss, the charge immediately ends, halting movement. You may not move again until the end of your turn."],
            ["Windrider", "Battle Dive, Running Attack", "You quickly combat from the thick of the fight, repositioning for another dive. Once per turn, when you or your mount could make a reactionary attack, you may choose to instead move up to your mount's speed."]
          ]
        }
      ],
      talentTreeAccessNote: "Chevaliers may select talents from the fighter talent tree, uhlan talent tree, as well as the Gendarme talent tree or Hussar talent tree above."
    },
    {
      name: "Magnate",
      description: "Business moguls of the world, able to talk people into even the most questionable of deals.",
      hitDie: { start: 5, perLevel: 5 }, manaDie: { start: 2, perLevel: 2 },
      defenceBonus: { fortitude: 0, reflex: 4, will: 2 },
      requirements: { minLevel: 7, trainedSkills: "persuasion", weaponSkillsProficient: "", technicks: "Skill Focus", talentsText: "Skilled Negotiator, and at least one other talent from the Mediator Talent Tree.", special: "" },
      features: [
        { level: 1, name: "Salesman", talentPicksBonus: 1, description: "Magnates are the business moguls of the world, and for good reason, able to talk people into even the most questionable of deals. Whenever a Magnate haggles, they may increase or decrease the price of an item by 50%, rather than the normal 25%." },
        { level: 2, name: "Moneybags", talentPicksBonus: 0, description: "At 2nd level and every level thereafter, magnates receive an amount of gold equal to 1,000 x their class level, upon levelling up." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Magnate may select talents from the mediator talent tree, as well as the Profiteer talent tree." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Magnate may select talents from the mediator talent tree, as well as the Profiteer talent tree." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Magnate may select talents from the mediator talent tree, as well as the Profiteer talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Magnate may select talents from the mediator talent tree, as well as the Profiteer talent tree." }
      ],
      talentTrees: [{
        name: "Profiteer",
        talents: [
          ["Big Pharma", "", "Your business connections allow you to tap into the potion market wherever you are. As a primary action, you may roll within the item's availability range on the potion list. Roll within 6 squares and line of sight. This costs an amount of gold equal to twice the item's listed cost. You only pay out on a success."],
          ["Black Market", "", "Your seedier connections allow you better access to special items. When rolling for availability, you roll twice, keeping the better result. However, if done, the item costs 1.5x the listed price."],
          ["Full Leverage", "Low Leverage", "Once per encounter, when using low leverage, you may choose to forbid targets from using their primary action, instead of their minor action. Should they use their primary action, or an all-out action, despite this, you gain twice the GP."],
          ["Hedge Risk", "", "You move funds around to offset your losses. Whenever you take damage from an enemy, you may spend an amount of gold equal to 10 x the rolled damage, to gain resistance to that damage. This does not work against unaspected damage."],
          ["Low Leverage", "", "You put financial pressure on the enemy, making them hesitate to act. As a primary action, you can make a persuasion check against the Will Defence of all enemies, with at least 5 Int, within a 6-square cone. If successful, targets are forbidden from using their minor action, or from using an all-out action, on their next turn. For each enemy that uses their minor or all-out actions, despite this, you gain an amount of GP equal to 100 x your class level. Creatures that are higher level than you gain a +5 bonus to their defence against this ability. This is a mind effect."],
          ["Payoff", "", "You play on the greed of your enemies, buying them off and changing their allegiance. Once per encounter, as a primary action, you may make a persuasion check against an enemy with at least 5 Int, within 6 squares and line of sight. Should your check succeed, the target will not attack you for the duration of combat. Should your check exceed the target's will defence by 5 or more, the target will not attack you or your allies for the duration of combat. This costs an amount of GP equal to 100 x the target's level. This is a mind effect."],
          ["Pay to Win", "Payoff", "Money is power! As a primary action, you may make a persuasion check against a target within 6 squares and line of sight. If successful, the target takes an amount of unaspected damage equal to 1d6 per 100gp you spend, to a maximum of 10d6 for 1,000gp."],
          ["Takeover", "Full Leverage, Low Leverage", "When using low leverage and full leverage, reduce the bonus creatures gain for being higher level than you, from +5 to +2."]
        ]
      }],
      talentTreeAccessNote: "Magnate may select talents from the mediator talent tree, as well as the Profiteer talent tree above."
    },
    {
      name: "Mstovari",
      description: "Masters of disguise, able to move about enemy forces unhindered.",
      hitDie: { start: 5, perLevel: 5 }, manaDie: { start: 2, perLevel: 2 },
      defenceBonus: { fortitude: 4, reflex: 0, will: 2 },
      requirements: { minLevel: 7, trainedSkills: "deception, stealth", weaponSkillsProficient: "", technicks: "Skill Focus, Skill Focus", talentsText: "Façade, and at least one other talent from the Saboteur Talent Tree or the Spy Talent Tree.", special: "" },
      features: [
        { level: 1, name: "Masquerade", talentPicksBonus: 1, description: "Mstovaris are masters of disguise, able to move about the enemy forces unhindered. When a mstovari rolls initiative at the beginning of an encounter, they may make a free deception check against the Will Defence of all enemies within line of sight. If successful, the enemies do not perceive the mstovari as an enemy and may not target it as such. This effect ends if the mstovari takes any form of direct action against any said enemies (this does not include any of the mstovari talents). This is a mind effect." },
        { level: 2, name: "Charade +1", talentPicksBonus: 0, description: "A mstovari can maintain their guise even under the most intense scrutiny. Starting at 2nd level, whenever a mstovari uses a deceptive appearance, to assume the identity of another character (or stat block), they may use any of the characters trained skills, untrained, without penalty. Additionally, the mstovari gains a bonus to untrained skill checks made this way, equal to half their class level. This bonus increases at every even level thereafter." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Mstovaris may select talents from the charlatan talent tree, spy talent tree, saboteur talent tree, poisoner talent tree, or the Agent talent tree." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Mstovaris may select talents from the charlatan talent tree, spy talent tree, saboteur talent tree, poisoner talent tree, or the Agent talent tree." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Mstovaris may select talents from the charlatan talent tree, spy talent tree, saboteur talent tree, poisoner talent tree, or the Agent talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Mstovaris may select talents from the charlatan talent tree, spy talent tree, saboteur talent tree, poisoner talent tree, or the Agent talent tree." }
      ],
      talentTrees: [
        {
          name: "Agent",
          talents: [
            ["Coup d'etat", "Estrange, Nightcrawler", "You coax an enemy into an act of treachery. As a primary action, you may make a deception check against the Will Defence of a single target within 12 squares and line of sight. If successful, the target makes an immediate attack against another target of your choosing. This may be a melee attack against a target within reach, or a ranged attack against a target within point-blank range. The initial target receives a +5 bonus to their Will Defence if they are higher level than you. This is a mind effect."],
            ["Dual Destruction", "Estrange", "You trick the enemy into attacking its own allies. Once per turn, as a reaction, whenever an enemy misses you or one of your allies (within 12 squares and line of sight) with an attack roll, you may designate another enemy within reach, or within point-blank range of the attacker, if the attacker's attack roll would beat the reflex defence of the designated creature, resolve the attack as normal."],
            ["Estrange", "Nightcrawler", "You cast suspicion on an enemy, alienating them from their allies. As a minor action, you may make a deception check against the will defence of a single enemy within 12 squares and line of sight. This enemy may gain no benefits from its allies' spells, abilities, or aid actions, until the end of your next turn. This is a mind effect."],
            ["Nightcrawler", "", "You compromise the enemy, stealing their tactical advantage. Once per turn, as a reaction, whenever an enemy within 12 squares and line of sight targets one of their allies with a spell or ability, you may make a stealth check against the target's defence. If successful, the intended target does not gain the spell or effects benefit, allowing you to gain it instead. This is a mind effect."],
            ["Interference", "Dual Destruction", "You divert attention away from an ally, buying them the time they need. As a primary action, you may attempt a deception check against the Will Defence of all enemies within 12 squares and line of sight. If successful, you may designate a single ally within range. Enemies may not target the designated ally with attacks, spells, abilities, etc. until the start of your next turn."],
            ["Sapper", "Expose, Sabotage, Trained in Disable", "You compromise your target's defences, all while maintaining the ruse. While masquerade is active, you need not make an attack to use the expose or sabotage talents. However, after using either talent, you must succeed a stealth check, at a -10 penalty, to maintain your masquerade."]
          ]
        },
        {
          name: "Nightblade",
          talents: [
            ["Covert Casting", "Trained in Spellcraft", "You cast spells from the shadows, remaining undetected. After casting a black magick spell from Stealth, you may try to hide once more. You must be at least 2 squares from your target, and you must already have successfully used Stealth to hide from that target. Make a new Stealth check, at a -10 penalty, as a secondary action. If you succeed, you remain undetected, otherwise, your location is revealed. As long as you remain undetected, this does not count as acting against enemies for the sake of the Masquerade ability."],
            ["Enshroud", "Covert Casting, Trained in Spellcraft", "As a primary action, you may spend 1/4 of your maximum MP to hide a number of allies, within line of sight, equal to twice your class level. Make a spellcraft check, comparing the result to the will defence of any creature that comes into line of sight of a creature hidden by enshroud. If successful, the hidden creature or creatures are treated as if they had total concealment from that enemy. This effect has a duration of 10 minutes. Any creature hidden this way that makes an attack immediately loses total concealment. You may use this talent to hide a single vessel or vehicle you are onboard, but only if the vehicle's size penalty does not exceed your character level."],
            ["Mindwipe", "Trained in Spellcraft", "You fade from the minds of others, as if unseen. When interacting with a non-hostile creature, you may make a spellcraft check against the target's will defence, as a minor action. If successful, the creature will remember nothing of the interaction once you leave. Creatures that are higher level than you gain a +5 bonus to their will defence against this ability, or a +2 if you have the overawe talent. This is a mind effect. This cannot affect the same creature more than once within 24 hours."],
            ["Mirage", "Trained in Spellcraft", "As a primary action, you may spend 1/4 your maximum MP to create an illusory image, within 12 squares and line of sight. Make a spellcraft check, comparing the result to the will defence of any creatures that come within line of sight of the designated area. Should your check exceed the defence of a creature, that creature believes the illusion to be real, and suffers a -10 penalty to their perception until they discover otherwise, either by attempting to physically interact with the illusion, passing through it, etc. Illusions are usually medium or smaller, though at a penalty. Size penalties are -1 for large, -2 for huge, -5 for gargantuan, and -10 colossal. The illusion lasts for a number of minutes equal to your class level."]
          ]
        }
      ],
      talentTreeAccessNote: "Mstovaris may select talents from the charlatan talent tree, spy talent tree, saboteur talent tree, poisoner talent tree, or the Agent talent tree above. The Nightblade talent tree above is also open to them through the same Talent picks."
    },
    {
      name: "Scholar",
      description: "Erudite academics who reduce the cost of magick through sheer understanding.",
      hitDie: { start: 5, perLevel: 5 }, manaDie: { start: 3, perLevel: 3 },
      defenceBonus: { fortitude: 2, reflex: 4, will: 0 },
      requirements: { minLevel: 7, trainedSkills: "lore, spellcraft", weaponSkillsProficient: "", technicks: "Arcane Study, Linguist", talentsText: "Educated, Loremaster.", special: "" },
      features: [
        { level: 1, name: "Tabula Rasa", talentPicksBonus: 1, description: "Scholars have passing knowledge of all things arcane and divine, allowing them to recall spells they otherwise cannot cast. Scholars may attempt to cast a spell they do not know, spending the appropriate MP and action needed to cast the chosen spell. The scholar has a 60% chance of success (a 60 or less on a d%), otherwise, they make a spellcraft check as normal. Otherwise, the action and cast, but not the MP, is wasted." },
        { level: 2, name: "Eureka -1", talentPicksBonus: 0, description: "The scholar's deep understanding of magick allows them to better manipulate mana, casting spells at a lesser cost. Starting at 2nd level, scholars reduce the MP cost of spells by an amount equal to half their class level. However, no spell may ever be cast at less than half its base MP cost." },
        { level: 3, name: "Talent", talentPicksBonus: 1, description: "Scholars may select talents from the academic talent tree, arcanist talent tree, and the Erudite talent tree." },
        { level: 5, name: "Talent", talentPicksBonus: 1, description: "Scholars may select talents from the academic talent tree, arcanist talent tree, and the Erudite talent tree." },
        { level: 6, name: "High Arcana", talentPicksBonus: 0, description: "Scholars research the deep secrets of the arcane. At 6th level and every level thereafter, scholars learn an ability of their choice from the high arcana list." },
        { level: 7, name: "Talent", talentPicksBonus: 1, description: "Scholars may select talents from the academic talent tree, arcanist talent tree, and the Erudite talent tree." },
        { level: 9, name: "Talent", talentPicksBonus: 1, description: "Scholars may select talents from the academic talent tree, arcanist talent tree, and the Erudite talent tree." }
      ],
      talentTrees: [{
        name: "Erudite",
        talents: [
          ["Addendum", "", "You make a quick adjustment to the magickal properties of your ally's weapons, allowing them to deal more specialised damage. As a primary action, you may spend 1/4 of your maximum MP to have all allies within 3 squares and line of sight treat their weapon's damage as a single elemental damage type, of your choice, until the start of your next turn."],
          ["Curriculum", "", "You instruct others on how to best complete tasks and achieve results. You may use the appropriate Lore check (GM discretion) in place of another skill when using the aid another action. When doing so, you may aid an ally within 6 squares and line of sight, rather than the normal range."],
          ["Enlightenment", "", "Your academic knowledge knows no limits. Increase the educated talent's bonus to untrained lore skills to +10, or a +5 if trained but not focused."],
          ["Pedagogy", "Curriculum", "Your academic teachings give your allies an even greater edge. Whenever you successfully use a Lore check to aid an ally's skill check, should that ally roll the result of a 2-7 on their check, the result is instead treated as an 8."],
          ["Scrutiny", "Addendum, Sublimation", "You reevaluate existing data, finding the errors in previous records. Once per encounter, as an all-out action, you may make a check on a single target within 12 squares and line of sight, using the appropriate lore skill. If successful, you may designate a single elemental damage type. If the target is immune to the designated damage type, instead treat them as resistant. If the target is resistant to the designated damage type, the target loses its resistance. This effect lasts until the end of the encounter."],
          ["Sublimation", "Addendum", "Your vast knowledge of magick allows you to alter the elemental aspects of the spells you cast. When casting a spell that deals elemental damage, you may double the MP cost to change the elemental damage descriptor on the spell, to that of another elemental damage type. The spell retains all other secondary effects."]
        ]
      }],
      talentTreeAccessNote: "Scholars may select talents from the academic talent tree, arcanist talent tree, and the Erudite talent tree above."
    }
  ];

  // ----- Build everything -----
  let classesCreated = 0, classesSkipped = 0;
  let featuresCreated = 0, talentsCreated = 0, talentsSkipped = 0;
  let referencesAdded = 0;

  for (const cls of ADVANCED_CLASSES) {
    const classFeatureFolder = await getOrCreateFolder(cls.name, featuresRootFolder.id);
    const classTalentFolder = await getOrCreateFolder(cls.name, talentsRootFolder.id);

    // ----- Talents (grouped by this class's own Talent Tree(s)) -----
    for (const tree of cls.talentTrees) {
      for (const [name, prerequisites, description] of tree.talents) {
        const existing = game.items.find(i => i.type === "talent" && i.name === name);
        if (existing) {
          talentsSkipped++;
          continue;
        }
        await Item.create({
          name, type: "talent", img: ICON_TALENT, folder: classTalentFolder.id,
          system: {
            description: `<p>${description}</p>`,
            prerequisites,
            talentTree: `${cls.name} - ${tree.name}`,
            sourceClass: cls.name
          }
        });
        talentsCreated++;
      }
    }

    // ----- Class Features (one per named entry on the level table) -----
    const featureUuids = [];
    for (const f of cls.features) {
      const feature = await findOrCreate("classFeature", `${cls.name}: ${f.name}`, {
        description: `<p>${f.description}</p>`,
        level: f.level,
        talentPicksBonus: f.talentPicksBonus ?? 0
      }, ICON_FEATURE, classFeatureFolder.id);
      featureUuids.push(feature.uuid);
      featuresCreated++;
    }

    // ----- The Advanced Class item itself -----
    const existingClass = game.items.find(i => i.type === "advancedClass" && i.name === cls.name);
    if (existingClass) {
      classesSkipped++;
      // Still make sure its features are referenced, in case this is a
      // re-run after features were added/changed.
      const current = Array.isArray(existingClass.system.featureUuids) ? [...existingClass.system.featureUuids] : [];
      let added = 0;
      for (const uuid of featureUuids) {
        if (!current.includes(uuid)) { current.push(uuid); added++; }
      }
      if (added) {
        await existingClass.update({ "system.featureUuids": current });
        referencesAdded += added;
      }
      continue;
    }

    const fullDescription = `<p>${cls.description}</p><p>${cls.talentTreeAccessNote}</p>`;
    const created = await Item.create({
      name: cls.name, type: "advancedClass", img: ICON_CLASS, folder: advClassFolder.id,
      system: {
        description: fullDescription,
        level: 1,
        hitDie: cls.hitDie,
        manaDie: cls.manaDie,
        initiativeDie: "d8",
        defenceBonus: cls.defenceBonus,
        trainedSkills: 0,
        featureUuids,
        requirements: cls.requirements
      }
    });
    classesCreated++;
    referencesAdded += featureUuids.length;
  }

  const message = `<div class="last-arc-attack"><strong>Create Advanced Classes</strong>`
    + `<div class="attack-note">Advanced Classes: created ${classesCreated}, skipped ${classesSkipped} already present.</div>`
    + `<div class="attack-note">Class Features created/verified: ${featuresCreated}.</div>`
    + `<div class="attack-note">Talents: created ${talentsCreated}, skipped ${talentsSkipped} already present.</div>`
    + `<div class="attack-note">Filed into the Advanced Classes / Class Features / Talents folders in the Items sidebar — drag an Advanced Class onto a character to check its Requirements tab for a live met/unmet readout.</div></div>`;

  ui.notifications.info(`Last Arc: created ${classesCreated} Advanced Class(es), ${talentsCreated} talent(s), ${featuresCreated} feature(s) verified.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Create Advanced Classes:", { classesCreated, classesSkipped, featuresCreated, talentsCreated, talentsSkipped, referencesAdded });
})();
