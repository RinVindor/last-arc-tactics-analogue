/**
 * Last Arc: Tactics Analogue — Last Resorts and Relics (Rules Cyclopedia, Chapter 17)
 * -------------------------------------------------
 * Creates the 52 Last Resorts from the Optional Rules chapter (p.364-372)
 * as world "lastResort" items, plus the 52 Relics that teach them as Gear
 * items (category "relic"), in a "Last Resorts" folder with "Abilities"
 * and "Relics" subfolders.
 *
 * Turn on "Optional Rule: Last Resorts" in System Settings, give a
 * character of 5th level or higher a relic, and use the Study button on
 * its inventory row (see module/helpers/last-resorts.mjs). That copies
 * the matching Last Resort from this folder onto the character and uses
 * up the relic. The Use button on the Technicks tab then checks the
 * once-per-day and 1/4 HP limits, spends the action, and rolls damage
 * for the character's level. Status effects, movement, healing and
 * other effects are in each description and applied by hand.
 *
 * Damage types use this system's names: blunt is Bludgeoning, cold is
 * Ice, electric is Lightning, holy is Light.
 *
 * The Lichdom, Vampyrism and Lycanthropy relics (Obsidian Skull, Tainted
 * Grail, Moonstone Effigy) belong to the afflictions; their special
 * rules are in the relic descriptions.
 *
 * Safe to re-run: items are matched by name and type and skipped if present.
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it.
 */

// [Last Resort, talent tree, relic, relic cost, availability, relic description,
//  action, damage base, at 10th, at 15th, damage type, dice per explosion, effect]
const LAST_RESORTS = [
  // ----- Bard -----
  ["Great Revelation", "Academic", "Academic's Memoire", 2000, "exotic",
    "The chronicle of a great academic, holding a latent ability for studious bards.",
    "allOut", "", "", "", "", 1,
    "Choose one enemy within 12 squares and line of sight. It takes a -10 penalty to all defences, skills, and damage rolls until the end of your next turn."],
  ["Forbidden Dance", "Dancer", "Dancer's Memoire", 2000, "exotic",
    "The chronicle of a great dancer, holding a latent ability for lustrous bards.",
    "allOut", "", "", "", "", 1,
    "Roll 3d6 and apply the matching status effects to all enemies within 6 squares and line of sight: 1 Blind, 2 Confusion, 3 Paralysis, 4 Silence, 5 Slow, 6 Sleep. At 10th level, roll 4d6 and apply all effects rolled; at 15th, roll 5d6."],
  ["Armistice", "Mediator", "Mediator's Memoire", 2000, "exotic",
    "The chronicle of a great mediator, holding a latent ability for tactful bards.",
    "allOut", "", "", "", "", 1,
    "Choose one enemy within 6 squares and line of sight; it leaves the encounter. Doesn't affect summons or legendary creatures. Mind effect."],
  ["Last Lullaby", "Minstrel", "Minstrel's Memoire", 2000, "exotic",
    "The chronicle of a great minstrel, holding a latent ability for mellifluous bards.",
    "allOut", "", "", "", "", 1,
    "Put all enemies within 6 squares to sleep. Each affected creature moves -1 step on the Break Gauge each turn it fails to wake up; one that would reach the bottom of the gauge is petrified instead."],

  // ----- Initiate -----
  ["Catastrophe", "Animist", "Animism Writ", 2000, "exotic",
    "Sylvan scripture for aspiring animists, holding a latent ability for natural initiates.",
    "allOut", "4d6", "6d6", "8d6", "bludgeoning", 1,
    "Deal blunt damage to all enemies within 6 squares; they become drenched and oiled."],
  ["Heaven's Light", "Cleric", "Clerical Writ", 2000, "exotic",
    "Holy scripture for aspiring clerics, holding a latent ability for benevolent initiates.",
    "allOut", "", "", "", "", 1,
    "You and all allies within 12 squares and line of sight heal HP equal to half your maximum HP."],
  ["Phenomena", "Devotee", "Devout Writ", 2000, "exotic",
    "Ancient scripture for aspiring devotees, holding a latent ability for fervent initiates.",
    "allOut", "", "", "", "", 1,
    "Choose two allies within 12 squares and line of sight. They may immediately use a last resort regardless of their current HP, but can take no actions on their following turn."],
  ["Dark Cloud", "Occultist", "Occult Writ", 2000, "exotic",
    "Dark scripture for aspiring occultists, holding a latent ability for malevolent initiates.",
    "allOut", "4d6", "6d6", "8d6", "dark", 1,
    "Deal dark damage to all enemies within 6 squares; they become blind."],

  // ----- Mage -----
  ["Overtrance", "Arcanist", "Arcanist's Enchiridion", 2000, "exotic",
    "A text on magick theory by an esteemed arcanist, holding a latent ability for versatile mages.",
    "allOut", "", "", "", "", 1,
    "You and each ally within 12 squares and line of sight regain MP equal to half your maximum MP."],
  ["Primordial Wrath", "Conjurer", "Conjurer's Enchiridion", 2000, "exotic",
    "A text on magick theory by an esteemed conjurer, holding a latent ability for ardent mages.",
    "allOut", "", "", "", "", 1,
    "Your summoned elemental gains +5 to all defences and skill checks, deals +2 damage dice with all its attacks and abilities, and may use all its actions each turn. Lasts 5 turns or until the summon is destroyed."],
  ["Aether Blast", "Elementalist", "Elementalist's Enchiridion", 2000, "exotic",
    "A text on magick theory by an esteemed elementalist, holding a latent ability for dedicated mages.",
    "allOut", "6d6", "8d6", "10d6", "", 1,
    "Deal damage to one enemy within 12 squares and line of sight. Choose cold, electric, or fire damage."],
  ["Mind Wrack", "Illusionist", "Illusionist's Enchiridion", 2000, "exotic",
    "A text on magick theory by an esteemed illusionist, holding a latent ability for crafty mages.",
    "allOut", "", "", "", "", 1,
    "Choose one creature within 12 squares and line of sight. Its MP drops to 0."],

  // ----- Ranger -----
  ["Overdraw", "Archer", "Archer's Report", 2000, "exotic",
    "A seasoned archer's collected notes, holding a latent ability for precise rangers.",
    "allOut", "4d6", "6d6", "8d6", "piercing", 1,
    "Target one enemy within your weapon's point-blank range. It and every enemy directly between you take piercing damage and are pushed 2 squares directly away from you. With no enemies in between, deal +2 damage dice."],
  ["Triangulate", "Hunter", "Hunter's Report", 2000, "exotic",
    "A seasoned hunter's collected notes, holding a latent ability for sharp-eyed rangers.",
    "allOut", "", "", "", "", 1,
    "Until the end of your next turn, you and all allies within 12 squares may reroll attack rolls and skill checks against enemies, keeping the higher result."],
  ["Smoke Screen", "Scout", "Scout's Report", 2000, "exotic",
    "A seasoned scout's collected notes, holding a latent ability for covert rangers.",
    "allOut", "", "", "", "", 1,
    "You and all allies within 12 squares gain total concealment from all enemies until the end of your next turn. It ends for an ally who targets an enemy with an attack, ability, spell, or similar."],
  ["Spirit Bond", "Tamer", "Tamer's Report", 2000, "exotic",
    "A seasoned tamer's collected notes, holding a latent ability for attentive rangers.",
    "allOut", "", "", "", "", 1,
    "Summon an incorporeal version of your most recent pet for the rest of the encounter, with all the traits, skills, and abilities it had in life. Can't be used while you have a companion."],

  // ----- Rogue -----
  ["Gasconade", "Charlatan", "Charlatan's Memorandum", 2000, "exotic",
    "A step-by-step plan scrawled by an infamous charlatan, holding a latent ability for conniving rogues.",
    "allOut", "", "", "", "", 1,
    "You and each ally within 12 squares and line of sight gain 50 temporary HP and 25 temporary MP until the end of your next turn (75 HP and 50 MP at 10th level; 100 HP and 75 MP at 15th)."],
  ["Bloodbath", "Cutthroat", "Cutthroat's Memorandum", 2000, "exotic",
    "A step-by-step plan scrawled by an infamous cutthroat, holding a latent ability for deadly rogues.",
    "allOut", "4d6", "6d6", "8d6", "slashing", 1,
    "Deal slashing damage to all enemies within 6 squares. At the start of each target's turn, it takes unaspected damage equal to half the damage dealt."],
  ["Great Escape", "Footpad", "Footpad's Memorandum", 2000, "exotic",
    "A step-by-step plan scrawled by an infamous footpad, holding a latent ability for elusive rogues.",
    "allOut", "", "", "", "", 1,
    "Push all enemies within 6 squares 2 spaces directly away from you and knock them prone (a stun). Then move up to 12 squares without provoking reactionary attacks."],
  ["Vandal Heart", "Saboteur", "Saboteur's Memorandum", 2000, "exotic",
    "A step-by-step plan scrawled by an infamous saboteur, holding a latent ability for destructive rogues.",
    "allOut", "", "", "", "", 1,
    "Reduce the DR of all enemies within 6 squares to 0 until the end of the encounter."],
  ["Cold Steal", "Thief", "Thief's Memorandum", 2000, "exotic",
    "A step-by-step plan scrawled by an infamous thief, holding a latent ability for covetous rogues.",
    "allOut", "6d6", "8d6", "10d6", "ice", 1,
    "Move up to one enemy within 12 squares and line of sight. It takes cold damage, and you roll 1d100 on its steal chart and gain the item rolled."],

  // ----- Warrior -----
  ["Riot Blade", "Barbarian", "Barbaric Treatise", 2000, "exotic",
    "A combat manual by a master barbarian, holding a latent ability for furious warriors.",
    "allOut", "4d6", "6d6", "8d6", "slashing", 1,
    "Deal slashing damage to all enemies in a 6-square cone; they become confused."],
  ["Ultimate Guard", "Defender", "Defensive Treatise", 2000, "exotic",
    "A combat manual by a master defender, holding a latent ability for protective warriors.",
    "allOut", "", "", "", "", 1,
    "Until the start of your next turn, gain 5 DR (stacking with existing DR) and +10 to skill checks to block with a shield. 10 DR at 10th level; 15 DR at 15th."],
  ["Foebreaker", "Fighter", "Fighting Treatise", 2000, "exotic",
    "A combat manual by a master fighter, holding a latent ability for offensive warriors.",
    "allOut", "4d6", "6d6", "8d6", "bludgeoning", 1,
    "Move up to 6 squares without provoking counterattacks. Then all enemies within your reach take blunt damage and are slowed. With only one target in reach, deal +2 damage dice."],
  ["Shatterpoint", "Uhlan", "Uhlan's Treatise", 2000, "exotic",
    "A combat manual by a master uhlan, holding a latent ability for mounted warriors.",
    "allOut", "4d6", "6d6", "8d6", "unaspected", 1,
    "Move up to 12 squares in a straight line without provoking counterattacks, ignoring rough terrain and passing through enemy squares. Enemies you pass through take unaspected damage and are knocked prone."],

  // ----- Advanced Classes -----
  ["Meteor Rain", "Thaumaturge", "Arcane Astrolabe", 5000, "epic",
    "A strange, esoteric device long sought by the archmages of the tower. A skilled thaumaturge may tap its secret power.",
    "allOut", "8d6", "", "10d6", "fire", 1,
    "All enemies within 6 squares and line of sight take fire damage and are encumbered until the start of your next turn."],
  ["No Mercy", "Blackguard", "Death Note", 5000, "epic",
    "A cursed list whose letters keep changing to name those fated to die by its holder's hand. A skilled blackguard may tap its secret power.",
    "allOut", "8d6", "", "10d6", "piercing", 1,
    "Deal piercing damage to all enemies within 6 squares and move them -1 step on the Break Gauge, plus one more step for every 5 points the damage beat the target's Threshold."],
  ["Killshot", "Sniper", "Black Dossier", 5000, "epic",
    "A dark writ whose pages reveal the secrets of any target an assassin must fell. A skilled sniper may tap its secret power.",
    "allOut", "8d6", "", "10d6", "dark", 1,
    "Choose one enemy within your weapon's point-blank range; it dies (a death effect). A target immune to death effects instead takes the dark damage rolled here, ignoring DR."],
  ["Blade Beam", "Spellblade", "Ancient Runestone", 5000, "epic",
    "A slab etched with runes holding a technique long thought lost. A skilled spellblade may tap its secret power.",
    "allOut", "8d6", "", "10d6", "unaspected", 1,
    "Deal unaspected damage to all enemies in a 6-square cone."],
  ["Evanescence", "Spellbreaker", "Voidstone Orb", 5000, "epic",
    "A stone of myth that seems to absorb all magick near it. A skilled spellbreaker may tap its secret power.",
    "allOut", "", "", "", "", 1,
    "Within 6 squares and line of sight, dispel all beneficial effects on enemies and all negative effects on allies. Summoned enemies in that area are destroyed."],
  ["Ruination", "Viking", "Seed of Rage", 5000, "epic",
    "A small red crystal pulsing with hatred that drives onlookers into a terrible rage. A skilled viking may tap its secret power.",
    "allOut", "8d6", "", "10d6", "bludgeoning", 2,
    "Deal blunt damage to all enemies within 6 squares and knock them prone. Each exploding die adds 2 damage dice instead of 1."],
  ["Heaven's Gate", "Priest", "Apocrypha", 5000, "epic",
    "Said to be the lost chapters of the holy book; the bishops of the Hieratium Order still debate their authenticity. A skilled priest may tap its secret power.",
    "allOut", "", "", "", "", 1,
    "You and all allies within 6 squares are cleansed of all status effects, move +3 steps on the Break Gauge, and heal HP equal to 1/4 of their maximum HP."],
  ["Last Dance", "Dervish", "Antique Music Box", 5000, "epic",
    "The final dirge of a forgotten kingdom; hearing it is to feel the pain of its loss. A skilled dervish may tap its secret power.",
    "allOut", "8d6", "", "10d6", "slashing", 1,
    "Deal slashing damage to all enemies within 6 squares. Targets immune to slashing are treated as resistant, resistant targets take normal damage, and all others are treated as weak to it."],
  ["Dragonlord", "Dragoneer", "Petrified Dragon Egg", 5000, "epic",
    "An ancient, petrified dragon egg that still gives off intense power. A skilled dragoneer may tap its secret power.",
    "allOut", "", "", "", "", 1,
    "Your dragon companion gains +5 to all defences and skill checks, deals +2 damage dice with all its attacks and abilities, and may use all its actions each turn. Lasts 5 turns or until the companion is knocked unconscious."],
  ["Meteor Dive", "Lancer", "Starsteel Fragment", 5000, "epic",
    "Said to be a scale from the Wyrmking's own body, granting might to the dragoon who bears it. A skilled lancer may tap its secret power.",
    "allOut", "8d6", "", "10d6", "fire", 2,
    "Deal fire damage to one target within 12 squares and line of sight and knock it prone. Each exploding die adds 2 damage dice instead of 1. Targets immune to fire are treated as resistant; resistant targets take normal damage."],
  ["Wildheart", "Shapeshifter", "Ancient Faestone", 5000, "epic",
    "A mystical stone that fuels a druid's bestial form with the power of the wilds. A skilled shapeshifter may tap its secret power.",
    "minor", "", "", "", "", 1,
    "While in beast form, gain an extra +5 to all defences, attacks, and skills and deal +2 damage dice with all attacks and abilities. You may stay in beast form until the end of the encounter; reverting to your base form ends this."],
  ["Wild Hunt", "Beastcaller", "Seeing Stone", 5000, "epic",
    "A faestone whose hole is said to show a glimpse of the faerie realm. A skilled beastcaller may harness its hidden power.",
    "allOut", "", "", "", "", 1,
    "Summon 3 beasts of a single type in unoccupied space within 4 squares and line of sight, at no MP cost. Each may be no higher level than an appropriate companion for your level (p.278), gains the incorporeal trait, and takes a full turn of actions each turn. They're unsummoned at the end of your next turn. At 15th level, summon 5."],
  ["Calamity Blast", "Reaver", "Cursed Soulstone", 5000, "epic",
    "A stone once used to test the souls of the faithful, since corrupted by the archfiends. A skilled reaver may tap its secret power.",
    "allOut", "8d6", "", "10d6", "dark", 2,
    "Deal dark damage to all enemies in a 6-square cone. Each exploding die adds 2 damage dice instead of 1."],
  ["Glory Hound", "Champion", "Glorious Medal", 5000, "epic",
    "An ancient medallion awarded only to the Colosseum's most illustrious gladiators. A skilled champion may tap its secret power.",
    "allOut", "8d6", "", "10d6", "slashing", 1,
    "Pull all enemies within 6 squares 4 squares toward you. Those that end within your reach take the slashing damage; the rest take half. All are encumbered until the start of your next turn."],
  ["Soul Rend", "Necromant", "Black Planchette", 5000, "epic",
    "A vile artifact that tears the souls of the dead from their rest. A skilled necromant may tap its secret power.",
    "allOut", "8d6", "", "10d6", "unaspected", 1,
    "Deal unaspected damage to one living creature within 12 squares and line of sight and move it -1 step on the Break Gauge (-2 at 15th level). If this kills it, summon a wraith in its square at no MP cost, even if you already have a summoned undead (a reaper at 15th level); it stays until the encounter ends."],
  ["Last Bastion", "Templar", "Cleansed Soulstone", 5000, "epic",
    "Once used to cast souls into Gehena, now cleansed by the goddess to guide them to salvation. A skilled templar may tap its secret power.",
    "allOut", "", "", "", "", 1,
    "For 3 turns, gain resistance to all physical and elemental damage, and all allies who stay within 6 squares of you are immune to all damage and negative effects. Ends if you die or fall unconscious."],
  ["Night Raid", "Brigand", "Black Bag", 5000, "epic",
    "Said to have belonged to the king of thieves, and often mistaken for other bags of the same colour. A skilled brigand may tap its secret power.",
    "allOut", "8d6", "", "10d6", "dark", 1,
    "Move up to 12 squares without provoking counterattacks, ignoring rough terrain and passing through enemy squares. Enemies you pass through take dark damage and are put to sleep."],
  ["Livewire", "Trickster", "Bottled Lightning", 5000, "epic",
    "A renowned inventor's curiosity, long dismissed as a parlour trick. A skilled trickster may tap its secret power.",
    "allOut", "8d6", "", "10d6", "lightning", 1,
    "Deal electric damage to all enemies within 6 squares; they become confused."],
  ["Greased Lightning", "Fencer", "Quicksilver Trinket", 5000, "epic",
    "A glamorous artifact fit for a resplendent duelist, its true nature an enigma. A skilled fencer may tap its secret power.",
    "allOut", "8d6", "", "10d6", "lightning", 1,
    "Move up to 12 squares without provoking counterattacks, ignoring rough terrain and passing through enemy squares. Enemies you pass through take electric damage and are paralysed."],
  ["Arrowstorm", "Marksman", "Obsidian Arrowhead", 5000, "epic",
    "An ancient artifact used by hunters of old to fell mighty beasts. A skilled marksman may tap its secret power.",
    "allOut", "8d6", "", "10d6", "piercing", 1,
    "Target one enemy within your weapon's point-blank range. It and all enemies within 6 squares of it take piercing damage and are blinded."],
  ["Wildfire", "Skirmisher", "Antique Emberbox", 5000, "epic",
    "Once used by huntsmen and rangers to carry fire on long journeys. A skilled skirmisher may tap its secret power.",
    "allOut", "8d6", "", "10d6", "fire", 1,
    "Move up to 12 squares without provoking counterattacks. At any point during the move, deal fire damage to all enemies within 6 squares. They take half that damage again at the start of their next turn, ignoring DR."],
  ["Aeon Flux", "Evoker", "Prism Stone", 5000, "epic",
    "Among the oldest and largest zodiac stones, holding the combined power of all the primals. A skilled evoker may tap its secret power.",
    "allOut", "", "", "", "", 1,
    "Summon an Aeon at no MP cost, even if you've already summoned it today, replacing any active summon. It immediately uses its ultimate attack, isn't unsummoned, and takes no other action that turn."],
  ["Eternal Sonata", "Balladeer", "Missing Music", 5000, "epic",
    "A long-lost, timeless ode that drives those who hear it to heroic feats. A skilled balladeer may tap its secret power.",
    "allOut", "", "", "", "", 1,
    "You and all allies within 12 squares gain a temporary hero point, lost if unused by the end of your next turn."],
  ["Profane Sabbath", "Diabolist", "Corrupted Testament", 5000, "epic",
    "A holy tome of exorcism, slowly corrupted until the man who used it fell to darkness. A skilled diabolist may tap its secret power.",
    "allOut", "8d6", "", "10d6", "dark", 1,
    "Deal dark damage to all enemies within 6 squares and line of sight and curse them with doom."],

  // ----- Afflictions -----
  ["Black Mass", "Lichdom", "Obsidian Skull", 5000, "epic",
    "An obsidian skull set with jewels that whispers promises of forbidden power. Only a lich may tap its power. Special: while you carry it, you gain +5 to Spellcraft checks to become a lich.",
    "allOut", "4d6", "6d6", "8d6", "unaspected", 1,
    "Deal unaspected damage to all enemies within 6 squares; they become zombified. While under the Vengeful Spirit manifestation, you may use this as a primary action, but can take no other actions that turn."],
  ["Blood Reign", "Vampyrism", "Tainted Grail", 5000, "epic",
    "A jewelled goblet always brimming with blood. Only a vampyre may tap its power. Special: a non-vampyre who tries to learn its last resort is cursed with Vampyrism instead.",
    "allOut", "", "", "", "", 1,
    "All living creatures within 6 squares and line of sight move -1 step on the Break Gauge, and you heal 10 HP for each one moved down (-2 steps and 15 HP at 10th level; -3 steps and 20 HP at 15th). You're cleared of all status effects and persistent conditions and move to the top of the Break Gauge. With three Vampyric gifts, you also ignore direct daylight until the end of the encounter."],
  ["Howling Moon", "Lycanthropy", "Moonstone Effigy", 5000, "epic",
    "A small moonstone carving of babes nursing from a dire wolf, glowing under the moon. Only a werewolf may tap its power. Special: a non-werewolf who tries to learn its last resort is cursed with Lycanthropy instead.",
    "allOut", "", "", "", "", 1,
    "Transform into a werewolf. All enemies within 6 squares become flat-footed until the start of your next turn and lose their primary action on their next turn (also their secondary at 10th level; all actions at 15th). Fear effect. If you're already transformed, you also gain +5 to all defences, attack rolls, and skill checks, and your natural attacks deal +2 dice of damage until the end of the encounter."]
];

(async () => {
  if (!game.user.isGM) {
    ui.notifications.warn("Only a GM can run this macro.");
    return;
  }

  async function getOrCreateFolder(name, parentId = null) {
    let folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }

  const root = await getOrCreateFolder("Last Resorts");
  const abilitiesFolder = await getOrCreateFolder("Abilities", root.id);
  const relicsFolder = await getOrCreateFolder("Relics", root.id);

  const scaling = (base, l10, l15) => {
    if (!base) return "";
    const tiers = [`${base}`];
    if (l10) tiers.push(`${l10} at 10th level`);
    if (l15) tiers.push(`${l15} at 15th level`);
    return tiers.join(", ");
  };

  const toCreate = [];
  const skipped = [];

  for (const [name, tree, relic, cost, availability, relicText, action, base, l10, l15, type, explode, effect] of LAST_RESORTS) {
    const actionLabel = action === "minor" ? "Minor action" : "All-out action";
    const damageText = base ? ` <strong>Damage:</strong> ${scaling(base, l10, l15)}${type === "" ? "" : ` ${type === "bludgeoning" ? "blunt" : type === "ice" ? "cold" : type === "lightning" ? "electric" : type}`}.` : "";

    if (game.items.find(i => i.type === "lastResort" && i.name === name)) {
      skipped.push(name);
    } else {
      toCreate.push({
        name,
        type: "lastResort",
        img: "icons/svg/explosion.svg",
        folder: abilitiesFolder.id,
        system: {
          description: `<p><strong>${actionLabel}.</strong> ${effect}${damageText}</p>`
            + `<p>Once per day, only at 1/4 maximum HP or less. Learned from the ${relic} (${tree}).</p>`
            + `<p><em>Rules Cyclopedia, Last Resorts (p.367-372).</em></p>`,
          talentTree: tree,
          relic,
          actionType: action,
          damage: { base, level10: l10, level15: l15, type, explodeExtraDice: explode }
        }
      });
    }

    if (game.items.find(i => i.type === "gear" && i.name === relic)) {
      skipped.push(relic);
    } else {
      toCreate.push({
        name: relic,
        type: "gear",
        img: availability === "epic" ? "icons/sundries/books/book-backed-silver-gold.webp" : "icons/sundries/books/book-backed-blue-gold.webp",
        folder: relicsFolder.id,
        system: {
          category: "relic",
          price: cost,
          bulk: 0.1,
          availability,
          description: `<p>${relicText}</p>`
            + `<p><strong>Last Resort:</strong> ${name} (${tree} talent tree). Study it for 8 - Int modifier hours (minimum 1) to learn it; the relic's power is then lost.</p>`
            + `<p><em>Rules Cyclopedia, Relics (p.364-367).</em></p>`,
          relic: { lastResort: name, talentTree: tree }
        }
      });
    }
  }

  const created = toCreate.length ? await Item.createDocuments(toCreate) : [];
  const abilities = created.filter(i => i.type === "lastResort").length;
  const relics = created.filter(i => i.type === "gear").length;

  const message = `<div class="last-arc-attack"><strong>Create Last Resorts</strong>`
    + `<div class="attack-note">Created ${abilities} last resort(s) and ${relics} relic(s)${skipped.length ? `, skipped ${skipped.length} already present` : ""}.</div>`
    + `<div class="attack-note">Filed into the Last Resorts folder. Turn on "Optional Rule: Last Resorts" in System Settings, then use the Study button on a relic in a character's inventory.</div></div>`;
  ui.notifications.info(`Last Arc: created ${abilities} Last Resort(s) and ${relics} Relic(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });
  console.log("Last Arc | Create Last Resorts:", { created: created.map(i => i.name), skipped });
})();
