/**
 * Last Arc: Tactics Analogue — Advanced Classes (Rules Cyclopedia, Chapter 12)
 * ---------------------------------------------------------------------------
 * Creates the Rules Cyclopedia's Advanced Classes (Chapter 12, p.179-216)
 * as real "advancedClass" world Items, each with:
 *  - its Requirements (Level / Trained Skills / Technicks are checked
 *    automatically on the character; Talents and the class's special
 *    story requirement stay reference text, see item-class.mjs),
 *  - HP/MP per level and Defence Bonuses,
 *  - one "Class Feature" Item per entry on its level table (referenced
 *    onto the class automatically; "Talent" rows add a Talent pick), and
 *  - its own Talent Tree(s) as "Talent" Items.
 *
 * The Cyclopedia lists 18 Advanced Classes. 17 are built here. The 18th,
 * Summoner, has its own macro (create-summoner.js) because it also needs
 * the Aeon Idols and the Summoning panel, so it isn't duplicated here.
 *
 * Talent trees from the base classes (Arcanist, Fighter, Devotee, ...)
 * that an Advanced Class may also pick from are created by
 * create-class-features.js, not here.
 *
 * Feature and talent text is a short summary for play at the table, not
 * the rulebook's wording. The page number is on every class; check the
 * book for the full text.
 *
 * Earlier versions of this macro built 24 classes from two fan-made
 * "Future Content Master File" supplements (Alchemist, Armiger, ...).
 * None of those are in the Cyclopedia. If any are found in this world,
 * the macro offers to delete them (with their Class Features and
 * Talents) before building the Cyclopedia classes.
 *
 * Technicks are matched by exact item name. "Skill Focus (perform
 * instrument)" is checked as "Skill Focus", since create-technicks.js
 * makes Skill Focus a single repeatable technick.
 *
 * Safe to re-run: every Item is matched by name+type first and reused
 * rather than duplicated.
 *
 * HOW TO USE: Foundry > Macros > Create Macro > Script > paste this
 * whole file > click it. Creates roughly 400 items, so it takes a little
 * while; that's normal.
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
    const folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }

  // ----- Optional cleanup of the old fan-supplement classes -----
  const SUPPLEMENT_CLASSES = [
    "Alchemist", "Armiger", "Artificer", "Corsair", "Fusilier", "Geomancer", "Gourmet", "Jester",
    "Justicar", "Kabukimono", "Luchador", "Monk", "Onmyoji", "Samurai", "Shinobi", "Slayer",
    "Wuxia", "Xianxia", "Aeronaut", "Astrologian", "Chevalier", "Magnate", "Mstovari", "Scholar"
  ];
  const oldClasses = game.items.filter(i => i.type === "advancedClass" && SUPPLEMENT_CLASSES.includes(i.name));
  const oldFeatures = game.items.filter(i => i.type === "classFeature" && SUPPLEMENT_CLASSES.some(c => i.name.startsWith(`${c}: `)));
  const oldTalents = game.items.filter(i => i.type === "talent" && SUPPLEMENT_CLASSES.includes(i.system?.sourceClass));
  let removed = 0;
  if (oldClasses.length || oldFeatures.length || oldTalents.length) {
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Remove non-Cyclopedia Advanced Classes?" },
      content: `<p>This world has items from the old fan-made supplement classes, which aren't in the Rules Cyclopedia:</p>`
        + `<ul><li>${oldClasses.length} Advanced Class(es)</li><li>${oldFeatures.length} Class Feature(s)</li><li>${oldTalents.length} Talent(s)</li></ul>`
        + `<p>Delete them from the Items sidebar? Copies already on characters are not touched.</p>`,
      rejectClose: false
    });
    if (confirmed) {
      const ids = [...oldClasses, ...oldFeatures, ...oldTalents].map(i => i.id);
      await Item.deleteDocuments(ids);
      removed = ids.length;
      // Remove the per-class folders the old macro made, if now empty.
      for (const rootName of ["Class Features", "Talents"]) {
        const root = game.folders.find(f => f.type === "Item" && f.name === rootName && !f.folder);
        if (!root) continue;
        const empty = game.folders.filter(f => f.type === "Item" && f.folder?.id === root.id
          && SUPPLEMENT_CLASSES.includes(f.name) && !f.contents.length && !f.children.length);
        if (empty.length) await Folder.deleteDocuments(empty.map(f => f.id));
      }
    }
  }

  const advClassFolder = await getOrCreateFolder("Advanced Classes");
  const talentsRootFolder = await getOrCreateFolder("Talents");
  const featuresRootFolder = await getOrCreateFolder("Class Features");

  // ----- Helpers for building level tables -----
  // A "Talent" row on a class table: one talent pick from the listed trees.
  const talentRows = (levels, trees) => levels.map(level => ({
    level, name: "Talent", talentPicksBonus: 1,
    description: `Choose one talent from the ${trees} talent trees.`
  }));
  // A feature that appears on the table at several levels with a rank
  // ("Arcane Acumen 1" ... "Arcane Acumen 5"). text(rank, level) gives
  // the summary for that row.
  const ranked = (name, levels, text, suffix = (r) => ` ${r}`) => levels.map((level, i) => ({
    level, name: `${name}${suffix(i + 1, level)}`, talentPicksBonus: 0, description: text(i + 1, level)
  }));
  const highArcana = (cls) => [6, 7, 8, 9, 10].map(level => ({
    level, name: "High Arcana", talentPicksBonus: 0,
    description: `${cls} learn one High Arcana of their choice (Rules Cyclopedia p.155). Pick them with the High Arcana button on the Classes tab; only learned ones show on your spells.`
  }));
  const ODD = [1, 3, 5, 7, 9];
  const EVEN = [2, 4, 6, 8, 10];

  // ----- The 17 Cyclopedia Advanced Classes (Summoner: see create-summoner.js) -----
  // hp/mp: the flat "X + Vit/Mnd modifier at each level". LastArcActor's
  // formula is start + mod + (perLevel + mod) * (level - 1), which is
  // exactly that when start === perLevel.
  const ADVANCED_CLASSES = [
    {
      name: "Archmage", page: 180, hp: 5, mp: 4,
      defenceBonus: { fortitude: 0, reflex: 2, will: 4 },
      summary: "Preeminent expert in all schools of arcane magick.",
      requirements: { trainedSkills: "lore, spellcraft", technicks: "Arcane Study, Combat Casting",
        talentsText: "Any two talents from the Arcanist, Elementalist, or Illusionist talent trees. Trained Skills: Lore must be Lore (arcane).", special: "" },
      trees: "Arcanist, Elementalist, Illusionist, or Thaumaturge",
      features: [
        { level: 1, name: "Surecast", talentPicksBonus: 0, description: "When casting a spell with a cast time of a primary action or less, you may cast it defensively as an all-out action with no penalty." },
        ...ranked("Arcane Acumen", EVEN, (r) => `Whenever you deal elemental damage to one or more creatures, gain MP equal to half your class level. (Rank ${r} on the class table.)`),
        ...highArcana("Archmages")
      ],
      talentTrees: [{
        name: "Thaumaturge",
        talents: [
          ["Addle", "", "When a spell fails to beat a target's defence, that target's defences are 5 lower against your next spell."],
          ["Amplification", "Penetrating Spell", "When casting, take up to -1 Spellcraft per 5 MP spent (max -5) to gain double that as a bonus to the damage roll."],
          ["Counterspell", "Swift Spell", "Once per day, as a reaction, when an enemy within 12 squares and line of sight would provoke a counterattack, cast a primary-action spell at it. Works against targets casting/performing defensively, juking, etc."],
          ["Dual Cast I", "", "Once per encounter, as an all-out action, cast two primary-action spells. Both Spellcraft checks take -5."],
          ["Dual Cast II", "Dual Cast I", "Dual Cast's Spellcraft penalty is reduced to -2."],
          ["Mana Shield", "", "When casting, take up to -1 Spellcraft per 5 MP spent (max -5) to gain an equal bonus to Ref Defence until the start of your next turn."],
          ["Mana Wall", "Mana Shield", "As a reaction, halve damage you would take and lose MP equal to the damage negated. At 0 MP afterwards, move -1 persistent step on the Break Gauge for the encounter."],
          ["Spell Mastery", "Focused Spell", "You may use the Focused Spell talent once per encounter."]
        ]
      }]
    },
    {
      name: "Assassin", page: 182, hp: 6, mp: 2,
      defenceBonus: { fortitude: 2, reflex: 4, will: 0 },
      summary: "Lethal killer, specializing in stealth actions and status effects.",
      requirements: { trainedSkills: "deception, stealth", technicks: "",
        talentsText: "Backstab, Debilitating Injury", special: "Brother in Darkness: must have taken an innocent life in cold blood." },
      trees: "Cutthroat, Footpad, Saboteur, Archer, Blackguard, or Sniper",
      features: [
        { level: 1, name: "Blindside", talentPicksBonus: 0, description: "While flanking a target, treat it as flat-footed." },
        ...ranked("Cloak and Dagger", [2, 6, 10], (r) => `When your Backstab triggers, the target is weak to the damage if your attack beat its Ref Defence by ${[10, 5, 2][r - 1]} or more.`),
        ...ranked("Mark of Death", [4, 8], (r) => `Once per encounter, as a primary action, mark a target in line of sight. Your next Backstab on it before the end of your next turn moves it one extra Break Gauge step for every ${[10, 5][r - 1]} points the damage beat its Break Threshold. Death effect.`)
      ],
      talentTrees: [
        {
          name: "Blackguard",
          talents: [
            ["Aphonia", "", "When Backstab triggers and the attack beats the target's Ref and Fort Defence, you may silence it. Not with Hyphema."],
            ["Atrophy", "Hyphema", "Hyphema may blind or paralyse the target."],
            ["Death Knell", "", "Once per turn, when you reduce a target to 0 HP or the bottom of the Break Gauge, gain an extra primary action this turn."],
            ["Delirium", "Aphonia", "Aphonia may silence or confuse the target."],
            ["Hyphema", "", "When Backstab triggers and the attack beats the target's Ref and Fort Defence, you may blind it. Not with Aphonia."],
            ["Vanish", "", "Once per encounter, make a Stealth check against the Passive Perception of every creature in line of sight; gain total concealment against each one you beat until the encounter ends. Most actions other than moving, sneaking, or Mark of Death end it."]
          ]
        },
        {
          name: "Sniper",
          talents: [
            ["Ambuscade", "", "Your ranged attacks get Backstab's benefit while you are undetected or have high ground on the target."],
            ["Deadly Range", "Ambuscade", "Your ranged attacks crit on a natural 19-20 while you are undetected or have high ground on the target."],
            ["Opening Shot", "Ambuscade", "Ranged attacks against a creature that hasn't acted yet in combat ignore its DR."],
            ["Sniper's Eye", "Ambuscade", "Aim with one minor action instead of two."]
          ]
        }
      ]
    },
    {
      name: "Battlemage", page: 184, hp: 6, mp: 3,
      defenceBonus: { fortitude: 3, reflex: 0, will: 3 },
      summary: "Skilled warrior that combines martial prowess with arcane power.",
      requirements: { trainedSkills: "spellcraft", technicks: "Arcane Study, Combat Casting",
        talentsText: "Any one talent from the Defender or Fighter talent tree, and any one from the Arcanist or Elementalist talent tree.", special: "" },
      trees: "Defender, Fighter, Arcanist, Elementalist, Spellblade, or Spellbreaker",
      features: [
        { level: 1, name: "Arcane Armour", talentPicksBonus: 0, description: "No penalty for casting defensively while wearing armour you are proficient with." },
        ...ranked("Warmage", EVEN, (r) => `Whenever you deal physical damage to one or more creatures, recover MP equal to half your class level. (Rank ${r} on the class table.)`),
        { level: 6, name: "Equivalent Exchange", talentPicksBonus: 0, description: "Once per encounter, as a minor action, swap your current HP and MP (temporary values become regular). Any excess over your max becomes temporary HP/MP until the encounter ends." }
      ],
      talentTrees: [
        {
          name: "Spellblade",
          talents: [
            ["Battle Trance", "Effusion I", "When you combo under Galvanic, Gelid, or Scorching Strike, that spell lasts to the end of your next turn, and Effusion lasts as long as the spell."],
            ["Effusion I", "", "After casting a red magick spell, your melee attacks combo on a natural 19-20 until the start of your next turn."],
            ["Effusion II", "Effusion I", "Effusion's combo range becomes 18-20."],
            ["Enspell", "", "Cast Galvanic Strike, Gelid Strike, or Scorching Strike as a minor action."],
            ["Mana Blade", "", "Cast red magick through a proficient melee weapon, adding its attack bonus to the check. Spend two minor actions to add the weapon's damage dice to such a spell that targets another creature this turn."]
          ]
        },
        {
          name: "Spellbreaker",
          talents: [
            ["Control Summon", "Spell Steal", "Once per encounter, your Banish may take control of a summon instead (dismissing your own). Its summoner can't summon again while you control it."],
            ["Feedback", "Mana Burn", "MP a target loses to Mana Burn is gained by you as temporary MP until the encounter ends."],
            ["Mana Burn", "", "Take -5 on a melee or thrown attack; on a hit the target also loses MP equal to half the damage dealt."],
            ["Negate Spell", "Deflect, Shield Ally, Shield Proficiency", "Successful shield blocks against spells take no damage; failed ones resolve as if you had Evasive. Also applies to creatures you block for with Shield Ally or Deflect."],
            ["Spell Steal", "", "When you cast Dispel or Cleanse, you may transfer the removed effects to a second creature within 6 squares and line of sight (must also beat its Will Defence if unwilling)."]
          ]
        }
      ]
    },
    {
      name: "Berserker", page: 186, hp: 7, mp: 2,
      defenceBonus: { fortitude: 4, reflex: 0, will: 2 },
      summary: "Highly aggressive and unpredictable warrior.",
      requirements: { trainedSkills: "", technicks: "Cleave, Mighty Strikes",
        talentsText: "Rage, and at least one other talent from the Barbarian talent tree.", special: "" },
      trees: "Barbarian, Fighter, or Viking",
      features: [
        { level: 1, name: "Berserkergang", talentPicksBonus: 0, description: "When you drop a creature to 0 HP or the bottom of the Break Gauge, or take damage that beats your Break Threshold, roll d%: 25 or less and you enter a berserk rage (immune to fear and mind effects; turns don't count against your Rage limit). Reroll at the end of each of your turns. While berserk you must attack the nearest creature in line of sight, picking a new one when it falls, until the roll fails or nothing is within 4 squares." },
        { level: 1, name: "Furore", talentPicksBonus: 0, description: "While raging, use the Cleave technick as a primary action." },
        ...ranked("Warpath", [2, 6, 10], (r) => `While raging, move through enemies ${["1 size smaller than you", "your size or smaller", "up to 1 size larger than you"][r - 1]}.`),
        ...ranked("Wroth", [4, 8], (r) => `While raging, ignore up to ${[10, 15][r - 1]} DR, but Berserkergang's chance rises to ${[50, 75][r - 1]}%.`)
      ],
      talentTrees: [{
        name: "Viking",
        talents: [
          ["Frenzy I", "", "While raging, you combo on a natural 19-20."],
          ["Frenzy II", "Frenzy I", "While raging, you combo on a natural 18-20."],
          ["Gorefeast", "", "While raging, hits grant temporary HP equal to the target's level (with Cleave: half the combined levels of everything hit), lasting to the start of your next turn."],
          ["Ironside", "Toughness", "Once per encounter, as a reaction, ignore all instances of damage and any negative effects, resolving them at the end of your next turn."],
          ["No Escape", "", "Once per turn, as a reaction, move up to your speed toward a creature that left your threatened squares. While berserk, only toward your random target, and you must."],
          ["Roused Anger", "", "While raging, ignore Break Gauge penalties, though you still fall unconscious 5 steps down the Break Gauge."],
          ["Tireless", "Roused Anger", "You no longer move down the Break Gauge when your rage ends."],
          ["Unstoppable", "Roused Anger", "While raging, you don't fall unconscious from 0 HP or the Break Gauge, but at 0 HP or the bottom of the Gauge you only get a primary action each turn."]
        ]
      }]
    },
    {
      name: "Bishop", page: 188, hp: 5, mp: 3,
      defenceBonus: { fortitude: 2, reflex: 0, will: 4 },
      summary: "Master of white magick and ultimate healer.",
      requirements: { trainedSkills: "lore, spellcraft", technicks: "Arcane Study",
        talentsText: "Any two talents from the Cleric or Devotee talent trees. Trained Skills: Lore must be Lore (mystic).", special: "Holy Covenant: must have sworn a holy vow to serve the Hieratium Order." },
      trees: "Cleric, Devotee, Mediator, or Priest",
      features: [
        { level: 1, name: "Divine Benison", talentPicksBonus: 0, description: "Use your Mnd modifier instead of Agi for Ref Defence, if higher." },
        ...ranked("Martyr", EVEN, (r) => `Recover MP equal to half your class level whenever an enemy damages you. (Rank ${r} on the class table.)`),
        ...highArcana("Bishops")
      ],
      talentTrees: [{
        name: "Priest",
        talents: [
          ["Asylum", "Sanctuary", "Enemies take -5 on checks to dispel your white magick."],
          ["Benediction", "Healer's Blessing I", "White magick that heals a creature also moves it +1 step on the Break Gauge."],
          ["Devotion", "Lay on Hands", "Lay on Hands can administer first aid one additional time per day per creature."],
          ["Divine Intervention", "Bardic Study, Prayer, Trained in Perform Oratory", "Allies under your oratory performance may, as a reaction, take a free second wind when dropped to 0 HP (once per ally per day). They can still fall unconscious from the Break Gauge."],
          ["Prayer", "Bardic Study, Trained in Perform Oratory", "Allies you affect with an oratory performance gain temporary HP equal to your class level until the start of your next turn."],
          ["Sacrosanctity", "Asylum, Sanctuary", "Status effects you remove with Cleanse can't affect that target again until the start of your next turn."],
          ["Sanctuary", "", "DR you grant with white magick only drops by 3 when exceeded by damage, not 5."],
          ["Seraph's Pact", "", "Casting white magick on an ally gives you temporary HP equal to your class level until the start of your next turn."]
        ]
      }]
    },
    {
      name: "Blade Dancer", page: 190, hp: 6, mp: 2,
      defenceBonus: { fortitude: 2, reflex: 4, will: 0 },
      summary: "Mobile and deadly performer that excels with debuffs.",
      requirements: { trainedSkills: "perform", technicks: "Bardic Study",
        talentsText: "Any two talents from the Dancer talent tree. Trained Skills: Perform must be Perform (dance).", special: "Also needs either the Dual Wield I or the Pole Fighter technick (check by hand)." },
      trees: "Dancer, Fighter, or Dervish",
      features: [
        { level: 1, name: "War Dance", talentPicksBonus: 0, description: "No penalty to Perform Dance checks for performing defensively." },
        ...ranked("Dosado", EVEN, (r) => `When your dance performance affects one or more enemies, gain +${r} (half your class level) to Fort and Will Defence until the start of your next turn.`, (r) => ` +${r}`)
      ],
      talentTrees: [{
        name: "Dervish",
        talents: [
          ["Blade Flurry", "", "On a turn you make a Perform Dance check, treat damage from all combos with the same weapon as a single attack for overcoming DR, threshold, etc."],
          ["Dual Weapon Flourish I", "Dual Wield I", "While dual wielding, a Perform Dance check makes your attacks combo on a natural 19-20 until the start of your next turn."],
          ["Dual Weapon Flourish II", "Dual Wield I, Dual Wield II, Dual Weapon Flourish I", "As Dual Weapon Flourish I, but 18-20."],
          ["Grand Pas", "Presto", "When you use Presto, keep the higher of the two results."],
          ["Polearm Flourish I", "Pole Fighter, Weapon Proficiency (polearms)", "While wielding a polearm, a Perform Dance check makes your attacks combo on a natural 19-20 until the start of your next turn."],
          ["Polearm Flourish II", "Polearm Flourish I, Pole Fighter, Weapon Proficiency (polearms)", "As Polearm Flourish I, but 18-20."],
          ["Razor Dance", "", "Add one wielded melee weapon's attack bonus to Perform Dance checks. Savage Szcherzo damage and Scamp's Nocturn MP loss increase by the weapon's damage bonus."],
          ["Rolling Flurry", "Blade Flurry", "After a Perform Dance check, until the start of your next turn your combos let you move up to 2 squares before the extra attack, without provoking."]
        ]
      }]
    },
    {
      name: "Dragoon", page: 192, hp: 6, mp: 2,
      defenceBonus: { fortitude: 4, reflex: 2, will: 0 },
      summary: "Mighty dragon knight and master of the lance.",
      requirements: { trainedSkills: "athletics, ride", technicks: "Lunge, Weapon Proficiency (polearms)",
        talentsText: "Mounted Charge, and at least one other talent from the Fighter or Uhlan talent tree.", special: "Dragon Slayer: must have personally slain a dragon of equal or greater level." },
      trees: "Fighter, Uhlan, Tamer, Dragoneer, or Lancer",
      features: [
        { level: 1, name: "Leaping Lance", talentPicksBonus: 0, description: "With a polearm, a Lunge counts as a mounted charge for bonuses, penalties, talents, etc. Lunge and charge penalties stack." },
        ...ranked("Dragon Dive", [2, 6, 10], (r) => `Leaping Lance extends your reach by up to ${r + 1} squares instead of 1.`),
        ...ranked("Hyper Jump", [4, 8], (r) => r === 1
          ? "With a polearm, no Ref Defence penalty from Lunge, and you always count as having a running start for Athletics jumps."
          : "No charge penalty to Ref Defence while using Leaping Lance, and you count as having fallen 2 squares less for fall damage.")
      ],
      talentTrees: [
        {
          name: "Dragoneer",
          talents: [
            ["Dragon Surge", "Tame, Wyrmtamer", "Once per encounter, as a minor action, give your pet dragon its full turn of actions. No effect while mounted on it."],
            ["Dragonheart", "Tame, Wardscale, Wyrmtamer", "Once per day, when your pet dragon drops to 0 HP, it heals the higher of its Vit score or 1/4 its max HP instead of falling unconscious (it can still fall from the Break Gauge)."],
            ["Steady Wing", "Mounted Combat, Tame, Wyrmtamer", "Use Mounted Combat for your pet dragon within 6 squares and line of sight; negating an attack this way refunds the use."],
            ["Wardscale", "Tame, Wyrmtamer", "Once per encounter, your pet dragon may ignore being moved down the Break Gauge."],
            ["Wyrmtamer", "Tame", "Tame can tame dragons and bait affects them. While your pet dragon is within 4 squares and line of sight, Mounted Combat can negate attacks against it."]
          ]
        },
        {
          name: "Lancer",
          talents: [
            ["Dragon Breaker", "Mighty Charge", "With Leaping Lance, each exploding damage die adds 2 dice instead of 1."],
            ["Dragon Piercer I", "", "With Leaping Lance, ignore 5 DR for every 10 points your attack beat the target's Ref Defence."],
            ["Dragon Piercer II", "Dragon Piercer I", "With Leaping Lance, ignore 5 DR for every 5 points your attack beat the target's Ref Defence."],
            ["Elusive Jump", "", "Once per turn, as a minor action, a DC 15 Athletics check lets you move up to half your speed without provoking."],
            ["Lancet", "", "Once per encounter, with a polearm, when you damage a creature you may heal HP equal to its Vit score."]
          ]
        }
      ]
    },
    {
      name: "Druid", page: 194, hp: 5, mp: 3,
      defenceBonus: { fortitude: 2, reflex: 0, will: 4 },
      summary: "Master of green magick and shapeshifting.",
      requirements: { trainedSkills: "lore, spellcraft", technicks: "Arcane Study",
        talentsText: "Beast Shape, and at least one other talent from the Animist talent tree. Trained Skills: Lore must be Lore (terrestrial).", special: "" },
      trees: "Animist, Devotee, Beastcaller, or Shapeshifter",
      features: [
        ...ranked("Advolution", [1, 6], (r) => `Beast Shape can learn ${["tiny and large", "diminutive and huge"][r - 1]} beast forms.`),
        { level: 1, name: "Wild Magick", talentPicksBonus: 0, description: "While in Beast Shape you can cast green magick (using the higher Spellcraft modifier if the form is trained) and use your class features and talents. You can't change into another form while transformed." },
        ...ranked("Life Cycle", EVEN, (r) => `Whenever you deal physical damage to one or more creatures, heal HP equal to half your class level. (Rank ${r} on the class table.)`),
        ...highArcana("Druids")
      ],
      talentTrees: [
        {
          name: "Beastcaller",
          talents: [
            ["Call of the Wild", "Summon Wild", "Once per encounter, Summon Wild calls 3 beasts of one type at no extra MP, each at least 5 levels below an appropriate companion for your level (p.278). They gain your class level to attacks, checks, damage, and defences, and DR equal to half your class level."],
            ["Force of Nature", "Call of the Wild, Summon Wild", "Call of the Wild beasts may be only 3 levels below your normal limit, but get no bonus DR."],
            ["Run Wild", "Summon Wild", "Once per encounter, as a minor action, move all your summoned beasts up to their speed."],
            ["Stampede", "Call of the Wild, Force of Nature, Summon Wild", "Once per encounter, as an all-out action, all your summoned beasts charge with Trample, counting as mount and rider. You also benefit while in Beast Shape."]
          ]
        },
        {
          name: "Shapeshifter",
          talents: [
            ["Fae Touched", "", "Summon Wild and Beast Shape can include fae, and you can cast white magick while in Beast Shape."],
            ["Nature's Blessing", "", "When you transform with Beast Shape, remove all status effects except curses and move +3 steps on the Break Gauge."],
            ["Nature's Wrath", "", "In Beast Shape, at the start of your turn you may take -5 Will Defence to reroll your attack rolls (keep the second) until your next turn."],
            ["Savage Bite", "Nature's Wrath", "In Beast Shape, natural attacks deal +1 die of damage."],
            ["Verdant Force I", "Combat Casting", "No penalty for casting defensively while in Beast Shape."],
            ["Verdant Force II", "Combat Casting, Verdant Force I", "In Beast Shape, add half your class level to your own Spellcraft modifier for green magick."]
          ]
        }
      ]
    },
    {
      name: "Fell Knight", page: 196, hp: 6, mp: 3,
      defenceBonus: { fortitude: 3, reflex: 0, will: 3 },
      summary: "Cursed champion of darkness that sacrifices vitality for sheer might.",
      requirements: { trainedSkills: "spellcraft", technicks: "Armour Proficiency (light), Armour Proficiency (heavy), Combat Casting",
        talentsText: "Any one talent from the Devotee or Occultist talent tree.", special: "Sword of Doom: obtain a cursed weapon and feed it the blood of non-evil creatures whose levels total 100." },
      trees: "Devotee, Fighter, Occultist, or Reaver",
      extraNote: "A Road to Redemption (p.197): a fell knight who completes a righteous quest without using their class features or talents may retrain occultist talents to cleric or devotee and convert their fell knight levels to paladin.",
      features: [
        { level: 1, name: "Oblivion", talentPicksBonus: 0, description: "When an enemy drops you to 0 HP or the bottom of the Break Gauge, make a Spellcraft check against the Fort Defence of every enemy within 6 squares: dark damage equal to 2x the damage you took on a success, half that on a failure. Ignores your penalties and statuses. Area effect." },
        ...ranked("Cursebearer", EVEN, (r) => `When a cursed item's curse triggers, you may negate it, ${r}/encounter.`, (r) => ` ${r}/encounter`),
        { level: 2, name: "Unholy Sacrifice", talentPicksBonus: 0, description: "As a minor action, spend HP equal to half your class level to add that much to your Ref Defence until the start of your next turn." }
      ],
      talentTrees: [{
        name: "Reaver",
        talents: [
          ["Abyssal Drain I", "", "As a primary action, spend 1/4 your max MP: Spellcraft vs. the Fort Defence of a creature within 6 squares and line of sight. Success deals 4d6 dark damage and heals you that much; failure deals half."],
          ["Abyssal Drain II", "Abyssal Drain I", "Abyssal Drain's range becomes 12 squares and its damage 8d6."],
          ["Dark Fervour", "Infernal Strike I", "Whenever you spend HP on a fell knight feature or talent, recover MP equal to half your class level."],
          ["Dark Harvest", "Abyssal Drain I, Abyssal Drain II", "Once per encounter, Abyssal Drain targets up to 3 creatures, healing you for half the total damage."],
          ["Hellblade", "Infernal Strike I", "With Infernal Strike active, a melee hit that moves the target down the Break Gauge moves it one more step."],
          ["Infernal Strike I", "", "As a free action, spend 2 HP for +1d4 damage on melee hits until the start of your next turn. Spend 2 more HP per step to raise the die (max +1d12)."],
          ["Infernal Strike II", "Infernal Strike I", "Infernal Strike costs 1 HP, and 1 HP per die step."],
          ["Terrorise", "", "The first time each enemy comes within 4 squares in combat, Spellcraft vs. its Will Defence: on a success it takes -2 to defences, attacks, and checks while within 4 squares of you for the encounter. Fear effect."]
        ]
      }]
    },
    {
      name: "Gladiator", page: 198, hp: 6, mp: 2,
      defenceBonus: { fortitude: 4, reflex: 0, will: 2 },
      summary: "Visceral melee fighter that can turn penalties into bonuses.",
      requirements: { trainedSkills: "", technicks: "Shake it Off",
        talentsText: "Any two talents from the Defender or Fighter talent trees.", special: "Blood Sport: win 8 undisputed victories in an arena or organized fighting ring." },
      trees: "Defender, Fighter, or Champion",
      features: [
        { level: 1, name: "Break Blade", talentPicksBonus: 0, description: "On a hit with a melee or thrown weapon, you may move the weapon -1 step on its Break Gauge for +1 die of damage." },
        ...ranked("Poor Equipment", [2, 6, 10], (r) => `As a minor action, ignore the Break Gauge penalty of ${["one piece", "two pieces", "three pieces"][r - 1]} of equipment until the encounter ends (a minor action switches the choice).`),
        ...ranked("Cop Out", [4, 8], (r) => `Once per encounter, when an attack or spell against your Ref Defence would damage you, ${r === 1 ? "take half damage" : "negate the damage"} and no secondary effects; your armour moves -1 step on its Break Gauge.`)
      ],
      talentTrees: [{
        name: "Champion",
        talents: [
          ["Adrenaline Rush", "", "Once per encounter, treat your Break Gauge penalty as a bonus until the start of your next turn."],
          ["Beat Rush", "Counterstrike, Shield Proficiency, Strikeback, Weapon Specialization", "Once per turn, after blocking a ranged attack with your shield, move up to your speed toward the attacker and counterattack if able."],
          ["Beatdown", "", "A successful charge attack can knock the target prone (no more than 1 size larger than you)."],
          ["Blitz", "", "Once per encounter, as a free action, move up to your speed."],
          ["Double Hand", "", "Use 1-handed and light weapons with the 2-handed skill for x2 Str to damage."],
          ["Low Blow", "", "A natural 1 on a melee attack moves the target -1 step on the Break Gauge."],
          ["Strikeback", "Counterstrike, Shield Proficiency, Weapon Specialization", "After blocking a melee attack with your shield, counterattack immediately."],
          ["Vendetta", "Provoke", "Failing to beat a target's Will Defence with Provoke still gives it -2."]
        ]
      }]
    },
    {
      name: "Necromancer", page: 200, hp: 5, mp: 3,
      defenceBonus: { fortitude: 2, reflex: 0, will: 4 },
      summary: "Supreme master of undeath that commands numerous minions.",
      requirements: { trainedSkills: "lore, spellcraft", technicks: "Arcane Study",
        talentsText: "Summon Darkness, and at least one other talent from the Devotee or Occultist talent tree. Trained Skills: Lore must be Lore (occult).", special: "" },
      trees: "Devotee, Occultist, or Necromant",
      features: [
        { level: 1, name: "Living Dead", talentPicksBonus: 0, description: "Summon Darkness may instead reanimate a dead creature within 4 squares and line of sight (MP = 2x its level, level up to an appropriate companion for yours, p.278). It returns at full HP/MP, top of the Break Gauge, under your control: undead, immune to dark, weak to holy, keeps its abilities and gear but has no will, loot, steal, or corpse." },
        ...ranked("Army of Darkness", EVEN, (r) => {
          const hosts = ["3 zombies", "3 zombies and 2 skeletons", "3 ghouls and 2 skeletons", "3 ghouls and 2 draugr", "3 ghasts and 2 draugr"];
          return `Once per encounter, when you summon or reanimate with Summon Darkness, spend MP equal to your class level to also summon ${hosts[r - 1]} within 4 squares. They gain your class level to attacks, checks, damage, and defences, and DR equal to half your class level. A primary action commands all your undead; a minor action unsummons any.`;
        }),
        ...ranked("Soul Hunter", [4, 8], (r) => `When you or your undead kill a living creature, as a reaction summon a ${r === 1 ? "ghost" : "banshee (or ghost)"} in its square for the encounter, with your class level to attacks, checks, damage, and defences and half your class level as DR. Max half your class level at once.`)
        , ...highArcana("Necromancers")
      ],
      talentTrees: [{
        name: "Necromant",
        talents: [
          ["Condemn", "Death March", "As a primary action, designate a target within 12 squares and line of sight; your undead may reroll attacks against it (keep the second) for the encounter. A primary action switches the target."],
          ["Death March", "", "Once per encounter, as a minor action, move all your undead up to their speed."],
          ["Eternal Servitude", "Necrotic Healing", "When one of your undead drops to 0 HP or the bottom of the Break Gauge, 50% chance it falls unconscious instead; at the end of your next turn it heals 1/4 max HP and moves +3 Break Gauge steps."],
          ["Massacre", "Condemn, Death March", "When your undead damage a Condemned target, each exploding damage die adds 2 dice instead of 1."],
          ["Necrotic Healing", "", "Your healing white magick can target undead, and ignores zombify."],
          ["Outbreak", "Pestilence", "Pestilence also damages enemies within 2 squares of the target; living ones with a status effect become afflicted with Pestilence too."],
          ["Pestilence", "", "When your black magick inflicts a status on a living creature, it takes 1d6 unaspected damage per status effect at the start of each of its turns until all are removed."],
          ["Triumph of Death", "Condemn, Death March", "When you or your undead kill a Condemned creature, regain a use of Death March."]
        ]
      }]
    },
    {
      name: "Paladin", page: 202, hp: 6, mp: 3,
      defenceBonus: { fortitude: 3, reflex: 0, will: 3 },
      summary: "Champion of light that protects others from harm.",
      requirements: { trainedSkills: "spellcraft", technicks: "Armour Proficiency (light), Armour Proficiency (heavy), Combat Casting",
        talentsText: "Any one talent from the Cleric or Devotee talent tree.",
        special: "The Squire's Test (a paladin sponsors you), The Knight's Quest (a noble quest set by the sponsor), and The Pentecostal Oath (swear the sacred oath of the order)." },
      trees: "Defender, Cleric, Devotee, or Templar",
      extraNote: "A Fall from Grace (p.203): a paladin who turns from the Goddess can take no more paladin levels. Completing a malevolent quest lets them retrain cleric talents to occultist or devotee and convert paladin levels to fell knight.",
      features: [
        { level: 1, name: "Avenger", talentPicksBonus: 0, description: "Melee attacks deal +1 die of damage per unconscious ally or ally killed this encounter (max +5 dice). Summons don't count." },
        ...ranked("Faith's Armour", EVEN, (r) => `Once per encounter, as a reaction, gain +${r} (half your class level) to all defences until the start of your next turn.`, (r) => ` +${r}`),
        { level: 2, name: "Sacred Shield", talentPicksBonus: 0, description: "Allies adjacent to you gain half your class level to Ref Defence." }
      ],
      talentTrees: [{
        name: "Templar",
        talents: [
          ["Bulwark", "Palisade, Rampart", "When you use Palisade you may spend a hero point instead of MP to grant immunity to physical and elemental damage until it resolves."],
          ["Chivalry", "", "As a free action, spend 2 MP for +1d4 damage on melee hits until the start of your next turn. Spend 2 more MP per step to raise the die (max +1d12)."],
          ["Clemency", "", "Allies within 4 squares who take a second wind heal extra HP equal to your class level and may do so above half their max HP."],
          ["Fealty", "Chivalry", "Chivalry costs 1 MP, and 1 MP per die step."],
          ["Intercession", "Shield Ally, Shield Proficiency", "Failed Shield Ally blocks give you resistance to physical and elemental damage until it resolves."],
          ["Palisade", "", "Once per turn, as a reaction, spend 1/4 your max MP to give allies within 6 squares and line of sight resistance to physical and elemental damage until it resolves."],
          ["Rampart", "Palisade", "Allies covered by Palisade are also immune to non-damaging effects until the triggering action resolves."],
          ["Self-Sacrifice", "Intercession, Shield Ally, Shield Proficiency", "Each Shield Ally block attempt grants MP equal to half your class level (excess is temporary MP until the end of your next turn)."]
        ]
      }]
    },
    {
      name: "Purloiner", page: 204, hp: 5, mp: 2,
      defenceBonus: { fortitude: 2, reflex: 4, will: 0 },
      summary: "Master thief, spectacular at quick getaways.",
      requirements: { trainedSkills: "deception, stealth", technicks: "",
        talentsText: "Cutpurse, and at least one other talent from the Charlatan, Footpad, or Thief talent tree.", special: "" },
      trees: "Charlatan, Footpad, Thief, Brigand, or Trickster",
      features: [
        { level: 1, name: "Score", talentPicksBonus: 0, description: "You know the Passive Perception of every creature within 12 squares and line of sight." },
        ...ranked("Flee", EVEN, (r) => `When you disengage, move extra squares equal to half your class level. (Rank ${r} on the class table.)`),
        { level: 2, name: "Treasure Hunter", talentPicksBonus: 0, description: "Raise enemies' steal and loot percentages by half your class level (max +5%)." }
      ],
      talentTrees: [
        {
          name: "Brigand",
          talents: [
            ["Accomplice", "", "Once per turn, outside your turn, when an ally hits a creature threatening you, disengage as a reaction; that creature threatens no squares during it."],
            ["Collaborator", "Accomplice", "Instead of Accomplice's disengage, make one Light weapon melee attack; both attacks count as one for DR, threshold, etc."],
            ["Conspirator", "Accomplice, Collaborator", "After a successful Collaborator attack, disengage as a reaction; the target threatens no squares during it."],
            ["Mug I", "Stab & Grab", "Stab & Grab attacks combo on a natural 19-20."],
            ["Mug II", "Mug I, Stab & Grab", "Stab & Grab attacks combo on a natural 18-20."],
            ["Rob Blind", "", "Each pickpocket attempt raises the DC of later attempts on the same target by 2 instead of 5."]
          ]
        },
        {
          name: "Trickster",
          talents: [
            ["Grand Scheme", "Convincing Liar, Honeyed Words, Outwit, Swindle", "Once per day, Swindle any number of targets within 4 squares and line of sight."],
            ["Larceny", "Convincing Liar, Honeyed Words, Outwit, Swindle", "A successful Swindle pickpocket also dispels the target's dispellable beneficial effects onto you for their remaining duration."],
            ["Outwit", "Convincing Liar, Honeyed Words, Swindle", "When Swindling, treat the target's attitude as one step more favourable."],
            ["Ruse", "Convincing Liar, Honeyed Words, Outwit, Swindle", "Once per encounter, after a successful feint, gain +5 Ref Defence against that target and it deals half damage to you, until the start of your next turn or until you roll against it."]
          ]
        }
      ]
    },
    {
      name: "Sabreur", page: 206, hp: 6, mp: 2,
      defenceBonus: { fortitude: 0, reflex: 4, will: 2 },
      summary: "Elegant duelist that exploits any opening in melee combat.",
      requirements: { trainedSkills: "", technicks: "Dodge, Rapid Counter, Weapon Proficiency (swords)",
        talentsText: "Evasive", special: "" },
      trees: "Fighter, Footpad, or Fencer",
      features: [
        { level: 1, name: "En Garde", talentPicksBonus: 0, description: "Reroll your initiative die and keep the better result." },
        { level: 1, name: "Parry", talentPicksBonus: 0, description: "Once per turn, as a reaction, with a sword or knife on the 1-handed or Light skill, oppose a successful melee or ranged attack against you with an attack roll; if yours is higher, negate its damage and effects. Not against area effects." },
        ...ranked("Panache", EVEN, (r) => `Add your Chr modifier to one block, dodge, or parry attempt, ${r}/encounter.`, (r) => ` ${r}/encounter`),
        ...ranked("Swordplay", [2, 6, 10], (r) => `With a sword or knife on the 1-handed or Light skill, your counterattacks ignore ${r * 5} DR.`)
      ],
      talentTrees: [{
        name: "Fencer",
        talents: [
          ["Battuta", "Trained in Deception, Trompement", "With a sword or knife (1-handed or Light), feint with two consecutive minor actions instead of a primary action."],
          ["Fleche", "", "With a sword or knife (1-handed or Light), deal half damage on a hit to swap squares with a target no more than 1 size larger. Neither of you provokes."],
          ["Inquartata", "", "After avoiding an attack with the Dodge technick, counterattack with a sword or knife (1-handed or Light), treating the attacker as flat-footed."],
          ["Opportunist", "Trained in Deception, Trompement", "Counterattack an enemy that attacks someone other than you, with a sword or knife (1-handed or Light)."],
          ["Reprise", "Riposte", "A successful Riposte attack regains a use of Parry, and of Trompement if you have it."],
          ["Riposte", "", "After a successful parry against a melee attack, counterattack with a sword or knife (1-handed or Light)."],
          ["Trompement", "Trained in Deception", "Once per encounter, after a successful feint, counterattack the same target with a sword or knife (1-handed or Light)."],
          ["Volte", "Riposte", "After a successful parry against a melee attack, move up to 2 squares; you can still Riposte."]
        ]
      }]
    },
    {
      name: "Shikari", page: 208, hp: 6, mp: 2,
      defenceBonus: { fortitude: 4, reflex: 2, will: 0 },
      summary: "Expert scout and skirmisher that generates free movement and attacks.",
      requirements: { trainedSkills: "perception, survival", technicks: "Precise Shot",
        talentsText: "Any two talents from the Archer, Hunter, or Scout talent trees.", special: "" },
      trees: "Archer, Hunter, Scout, Marksman, or Skirmisher",
      features: [
        { level: 1, name: "Alertness", talentPicksBonus: 0, description: "Never flat-footed before acting in combat, including surprise attacks." },
        ...ranked("Hunter's Mark", EVEN, (r) => `Once per encounter, as a primary action, gain +${r} (half your class level) to Ref Defence, attacks, and checks against one target in line of sight for the encounter.`, (r) => ` +${r}`),
        { level: 6, name: "Apex Predator", talentPicksBonus: 0, description: "When your Hunter's Mark target drops to 0 HP or the bottom of the Break Gauge, regain a use of Hunter's Mark." }
      ],
      talentTrees: [
        {
          name: "Marksman",
          talents: [
            ["Apex Arrow", "Deadly Aim, Eagle Eye Shot, Focused Shot", "Once per encounter, as a primary action, with a bow or crossbow, attack a target in point-blank range and every creature between you. Ignores DR."],
            ["Barrage", "Volley I", "Volley may target a single square for +2 dice of damage; this area attack can crit."],
            ["Deflecting Shot", "", "Once per turn, as a reaction, with a bow or crossbow, oppose a successful ranged attack against you or an ally in point-blank range and line of sight; if yours is higher, negate it. Not against area effects."],
            ["Eagle Eye Shot", "Deadly Aim, Focused Shot", "After you aim at a target, your next ranged attack against it crits on a natural 19-20."],
            ["Sharpshot", "", "Once per encounter, with a bow or crossbow, make one ranged attack as a minor action."]
          ]
        },
        {
          name: "Skirmisher",
          talents: [
            ["Crossfire", "Encircle", "Once per turn, with a bow or crossbow, reroll a missed ranged attack against a new target directly between you and the first. Not with area effects."],
            ["Encircle", "", "With a bow or crossbow, within point-blank range of a target you count as occupying the nearest adjacent space for flanking."],
            ["Fallback", "", "Once per turn, as a reaction when you take damage, disengage; the attacker threatens no squares during it."],
            ["Repelling Shot", "Fallback", "Once per encounter, with a bow or crossbow, make a ranged attack against the opponent after Fallback."],
            ["Strafing Fire", "Fallback, Repelling Shot", "When a bow or crossbow attack misses, move up to your speed and make a free ranged attack against a different target. Uses per encounter = Agi modifier. Not with area attacks."]
          ]
        }
      ]
    },
    {
      name: "Troubadour", page: 212, hp: 5, mp: 2,
      defenceBonus: { fortitude: 0, reflex: 4, will: 2 },
      summary: "Extraordinary minstrels that are unrivaled in support.",
      requirements: { trainedSkills: "perform", technicks: "Bardic Study, Skill Focus",
        talentsText: "Any one talent from the Minstrel talent tree, and at least one other from the Academic or Minstrel talent tree. Trained Skills: Perform must be Perform (instrument); Skill Focus must be for Perform (instrument).", special: "" },
      trees: "Academic, Minstrel, or Balladeer",
      features: [
        { level: 1, name: "Virtuoso", talentPicksBonus: 0, description: "Performing defensively, take only a single -5 to Perform Instrument checks no matter how many enemies threaten you." }
      ],
      // Troubadours gain a Talent at every level (p.212).
      talentLevels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      talentTrees: [{
        name: "Balladeer",
        talents: [
          ["Battle Voice", "", "Once per encounter, ignore all penalties on a Perform Instrument check. Can be taken more than once for more uses."],
          ["Con Anima", "Battle Voice", "Each Perform Instrument check gives you resistance to physical damage until the start of your next turn."],
          ["Con Brio", "Battle Voice, Con Anima", "Con Anima may give resistance to magickal damage instead."],
          ["Crescendo", "Marcato", "When you use Marcato, keep the highest result."],
          ["Finale", "Crescendo, Marcato", "Once per encounter, double the effect of your bardic performance(s) on a Perform Instrument check, but you can't use the same performance(s) again this encounter. No effect on performances that replace a defence with your check. Can be taken more than once."],
          ["Maestro", "Medley", "Medley's penalties for multiple performances are reduced to -2 and -5."],
          ["Magnum Opus", "", "A natural 19-20 on a Perform Instrument check grants a temporary hero point (used first, lasts the encounter)."],
          ["Nightingale", "Tenuto", "Once per encounter, use Tenuto as a free action. Can be taken more than once for more uses."]
        ]
      }]
    },
    {
      name: "Warlock", page: 214, hp: 5, mp: 3,
      defenceBonus: { fortitude: 2, reflex: 0, will: 4 },
      summary: "Dark master of blood magick and demonology.",
      requirements: { trainedSkills: "lore, spellcraft", technicks: "Arcane Study",
        talentsText: "Any two talents from the Devotee or Occultist talent trees. Trained Skills: Lore must be Lore (occult).", special: "The Faustian Bargain: must strike a pact with an archfiend (terms at the GM's discretion)." },
      trees: "Devotee, Occultist, or Diabolist",
      features: [
        { level: 1, name: "Dark Pact", talentPicksBonus: 0, description: "Use your Mnd modifier instead of Agi for Ref Defence, if higher." },
        ...ranked("Soul Eater", EVEN, (r) => `Whenever you deal magickal damage to one or more creatures, heal HP equal to half your class level. (Rank ${r} on the class table.)`),
        ...highArcana("Warlocks")
      ],
      talentTrees: [{
        name: "Diabolist",
        talents: [
          ["Blood Frenzy", "Blood Magick, Blood Pact, Summon Darkness", "When you lose HP to Blood Pact, your summoned infernal gains that much to attacks and checks until the start of your next turn."],
          ["Blood Magick", "", "When casting black magick, you may reroll the Spellcraft check (keep the second), then lose 2d6 HP."],
          ["Blood Pact", "Blood Magick, Summon Darkness", "Summon Darkness can call an infernal 2 levels above your limit, but you lose 1d6 HP at the start of each turn; if that drops you to 0 HP the infernal is unsummoned."],
          ["Blood Rite", "", "As a secondary action, move -1 persistent step on the Break Gauge to remove all your status effects and become immune to them until the start of your next turn. The step lasts until the encounter ends or you use Dark Renewal."],
          ["Doomfire", "Searing Flame", "Red magick fire spells may become black magick dealing dark damage. Searing Flame still applies."],
          ["Execration", "Blood Magick, Blood Rite", "Once per day, as an all-out action, Spellcraft vs. the Will Defence of a target within 6 squares and line of sight to give it a curse of your choice (not doom, lycanthropy, or vampyrism). A natural 1, which can't be rerolled, curses you instead. Higher-level targets get +5 (or +2 if you have Goety)."],
          ["Mana Tap", "Blood Magick", "Once per encounter, as a primary action, Spellcraft vs. the Will Defence of a target within 12 squares and line of sight: it loses 4d6 MP (dice can explode) and you gain that much."],
          ["Spelleater", "Blood Magick, Mana Tap", "Once per turn, as a reaction when targeted by a spell, make an opposed Spellcraft check. Win: negate the spell and gain temporary HP equal to its MP cost until the end of your next turn. Lose: move -1 step on the Break Gauge."]
        ]
      }]
    }
  ];

  // ----- Build everything -----
  let classesCreated = 0, classesSkipped = 0;
  let featuresCreated = 0, featuresReused = 0, talentsCreated = 0, talentsSkipped = 0;
  let referencesAdded = 0;

  for (const cls of ADVANCED_CLASSES) {
    const classFeatureFolder = await getOrCreateFolder(cls.name, featuresRootFolder.id);
    const classTalentFolder = await getOrCreateFolder(cls.name, talentsRootFolder.id);

    // ----- Talents (this class's own Talent Tree(s)) -----
    for (const tree of cls.talentTrees) {
      for (const [name, prerequisites, description] of tree.talents) {
        const existing = game.items.find(i => i.type === "talent" && i.name === name);
        if (existing) { talentsSkipped++; continue; }
        await Item.create({
          name, type: "talent", img: ICON_TALENT, folder: classTalentFolder.id,
          system: {
            description: `<p>${description}</p><p><em>Rules Cyclopedia, ${cls.name} (p.${cls.page}-${cls.page + 1}).</em></p>`,
            prerequisites,
            talentTree: `${cls.name} - ${tree.name}`,
            sourceClass: cls.name
          }
        });
        talentsCreated++;
      }
    }

    // ----- Class Features (one per entry on the level table) -----
    const rows = [...cls.features, ...talentRows(cls.talentLevels ?? ODD, cls.trees)]
      .sort((a, b) => a.level - b.level);
    const featureUuids = [];
    for (const f of rows) {
      // Repeated names ("Talent", "High Arcana") get their level appended
      // so each row is its own item (same as create-summoner.js).
      const name = ["Talent", "High Arcana"].includes(f.name) ? `${cls.name}: ${f.name} (${f.level})` : `${cls.name}: ${f.name}`;
      let feature = game.items.find(i => i.type === "classFeature" && i.name === name);
      if (feature) featuresReused++;
      else {
        feature = await Item.create({
          name, type: "classFeature", img: ICON_FEATURE, folder: classFeatureFolder.id,
          system: { description: `<p>${f.description}</p>`, level: f.level, talentPicksBonus: f.talentPicksBonus ?? 0 }
        });
        featuresCreated++;
      }
      featureUuids.push(feature.uuid);
    }

    // ----- The Advanced Class item itself -----
    const existingClass = game.items.find(i => i.type === "advancedClass" && i.name === cls.name);
    if (existingClass) {
      classesSkipped++;
      // Make sure its features are referenced, in case this is a re-run.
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

    const description = `<p>${cls.summary} (Rules Cyclopedia p.${cls.page}.)</p>`
      + `<p>${cls.name}s may select talents from the ${cls.trees.replace(/, or /, ", and ")} talent trees.</p>`
      + (cls.extraNote ? `<p>${cls.extraNote}</p>` : "");
    await Item.create({
      name: cls.name, type: "advancedClass", img: ICON_CLASS, folder: advClassFolder.id,
      system: {
        description,
        level: 1,
        hitDie: { start: cls.hp, perLevel: cls.hp },
        manaDie: { start: cls.mp, perLevel: cls.mp },
        initiativeDie: "d8",
        defenceBonus: cls.defenceBonus,
        trainedSkills: 0,
        featureUuids,
        requirements: {
          minLevel: 7,
          trainedSkills: cls.requirements.trainedSkills,
          weaponSkillsProficient: "",
          technicks: cls.requirements.technicks,
          talentsText: cls.requirements.talentsText,
          special: cls.requirements.special
        }
      }
    });
    classesCreated++;
    referencesAdded += featureUuids.length;
  }

  const summonerNote = game.items.some(i => i.type === "advancedClass" && i.name === "Summoner")
    ? "" : `<div class="attack-note">The Cyclopedia's 18th Advanced Class, Summoner, comes from the Create Summoner macro (create-summoner.js).</div>`;
  const message = `<div class="last-arc-attack"><strong>Create Advanced Classes (Rules Cyclopedia)</strong>`
    + (removed ? `<div class="attack-note">Removed ${removed} old fan-supplement item(s).</div>` : "")
    + `<div class="attack-note">Advanced Classes: created ${classesCreated}, skipped ${classesSkipped} already present.</div>`
    + `<div class="attack-note">Class Features: created ${featuresCreated}, reused ${featuresReused}.</div>`
    + `<div class="attack-note">Talents: created ${talentsCreated}, skipped ${talentsSkipped} already present.</div>`
    + summonerNote
    + `<div class="attack-note">Filed into the Advanced Classes / Class Features / Talents folders. Drag an Advanced Class onto a character to see its Requirements met/unmet.</div></div>`;

  ui.notifications.info(`Last Arc: created ${classesCreated} Advanced Class(es), ${talentsCreated} talent(s), ${featuresCreated} feature(s).`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Create Advanced Classes:", { removed, classesCreated, classesSkipped, featuresCreated, featuresReused, talentsCreated, talentsSkipped, referencesAdded });
})();
