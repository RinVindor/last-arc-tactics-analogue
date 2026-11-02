/**
 * Last Arc: Tactics Analogue — Class Features & Talents, all 6 base classes (Ch. 3)
 * -----------------------------------------------------------------------
 * Populates every base class's real level-by-level table (Bard, Initiate,
 * Mage, Ranger, Rogue, Warrior — p.37-54) as actual Items, filed into
 * per-class folders, rather than leaving it as free-text notes:
 *
 *  - ~100 "Talent" Items, one per named talent across every class's own
 *    Talent Trees, each carrying its real rules text, Talent Tree name,
 *    Prerequisites, and Source Class. Picked by the player and dragged
 *    directly onto their OWN character sheet (Main > Classes > Talents)
 *    as a record of what they took — talents are too varied in effect
 *    to auto-apply, same reasoning as this system's Technicks.
 *
 *  - One "Starting Technicks" Class Feature per class (Level 1) — a
 *    fixed, no-choice grant, so it's the automated part of this table:
 *    it references (by name, looked up in the Technicks folder — see
 *    below) each class's own printed Starting Technicks list as Grants.
 *    Once dropped onto that class's world Class item and unlocked, its
 *    Grant button imports all of them onto an actor in one click.
 *
 *  - 10 "Talent (Level N)" (odd levels 1-19) and 10 "Bonus Technick
 *    (Level N)" (even levels 2-20) Class Features per class — one per
 *    row of that class's own table. Each is a CHOICE (a whole Talent
 *    Tree, or the class's own Bonus Technick list), so nothing is
 *    auto-granted; the description names what to pick from (the Bonus
 *    Technick ones list the book's own per-class list by name) and
 *    reminds you to drag the pick onto your sheet once chosen.
 *
 * REQUIRES create-technicks.js to have been run first — every technick
 * referenced below (both the base 67 and the 8 new per-group Weapon
 * Proficiency ones) is looked up by name, not created here. Anything
 * not found is skipped with a console warning rather than silently
 * creating a wrong/duplicate copy.
 *
 * Finally, for each class whose world Class item already exists
 * (created by create-starter-classes.js — Bard/Initiate/Mage/Ranger/
 * Rogue/Warrior), this macro references that class's 21 new Class
 * Features onto it automatically — nothing left to drag by hand. Run
 * in the other order, create-starter-classes.js links them instead.
 * Re-running it also links any class item that's missing its features
 * and gives each "Talent (Level N)" feature its talent pick.
 *
 * Safe to re-run: every Item is matched by name+type first and reused
 * rather than duplicated, and a Class item's featureUuids only gets a
 * uuid appended if it isn't already there.
 *
 * HOW TO USE: same as the other macros in this folder — Foundry >
 * Macros > Create Macro > Script > paste this whole file > click it.
 * Takes a little while with ~230 items to check/create — that's normal.
 */

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  const ICON_TALENT = "icons/svg/upgrade.svg";
  const ICON_FEATURE = "icons/svg/book.svg";

  async function getOrCreateFolder(name, parentId = null) {
    let folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }

  const talentsRootFolder = await getOrCreateFolder("Talents");
  const featuresRootFolder = await getOrCreateFolder("Class Features");

  async function findOrCreate(type, name, data, img, folderId) {
    const existing = game.items.find(i => i.type === type && i.name === name);
    if (existing) return existing;
    return Item.create({ name, type, img, folder: folderId, system: data });
  }

  // ----- Per-class data, transcribed from the book (Chapter 3, p.37-54) -----
  const CLASSES = [
    {
      name: "Bard",
      startingTechnicks: ["Armour Proficiency (light)", "Bardic Study", "Weapon Proficiency (bows)", "Weapon Proficiency (knives)", "Weapon Proficiency (swords)"],
      bonusTechnickList: "Bardic Study, Dodge, Improved Initiative, Linguist, Precise Shot, Quick Reload, Rapid Counter, Rapid Shot, Skill Focus, Skill Training, Tactical Guard, Tactical Withdrawal, Triple Crit, Weapon Finesse, Weapon Proficiency (axes), Weapon Proficiency (bludgeons), Weapon Proficiency (crossbows), Weapon Proficiency (polearms)",
      talents: [
        ["Educated", "Academic", "Int 13", "Bards have learned a great deal about the world from legends, tales, and songs handed down from generations past. You may make any Lore check untrained. Additionally, you gain a +5 bonus to all untrained Lore skills, or a +2 if trained but not focused."],
        ["Jack of All Trades", "Academic", "Educated, Int 13", "You are often capable of many great talents. Once per day, you may make any skill check untrained (you may only use spellcraft to identify magick)."],
        ["Lore Master", "Academic", "Educated, Int 15", "You may reroll any Lore checks, keeping the second result, even if worse. Characters with the Ageless Mind racial trait may instead keep the higher result."],
        ["Appeal", "Mediator", "Skilled Negotiator", "You present a diplomatic argument in your defence. Once per encounter, as a reaction to a melee or ranged attack, you may make a Persuasion check in place of your Ref Defence."],
        ["Master Negotiator", "Mediator", "Skilled Negotiator", "When you successfully improve a creature's attitude toward you with a Persuasion check, you increase it two steps, rather than one."],
        ["Monologue", "Mediator", "Bardic Study", "You project your powerful voice in a fervent speech. When you make a Perform Oratory check, you may choose to affect creatures in a 6 square cone, rather than the normal range."],
        ["Skilled Negotiator", "Mediator", "", "You may reroll Persuasion checks, keeping the second result, even if worse. Characters with the Socialite racial trait may instead keep the higher result."],
        ["Polka", "Dancer", "Bardic Study", "This erratic and unpredictable dance makes you much harder to hit. As a minor action, you may use the result of your dance performance, made in the same turn, in place of your Ref Defence until the start of your next turn."],
        ["Presto", "Dancer", "Bardic Study", "You perform with spectacular flair. Once per encounter, you may reroll a Perform Dance check, keeping the second result, even if worse."],
        ["Samba", "Dancer", "Bardic Study", "This exotic dance is both graceful and beautiful, but deceptively deadly. As a minor action, during the same turn you make a Perform Dance check, you may gain a bonus to all melee damage rolls equal to your Chr modifier until the start of your next turn."],
        ["Waltz", "Dancer", "Bardic Study", "You glide gracefully through the chaotic battle with your elegant dance. As a minor action, during the same turn you make a Perform Dance check, you may move up to half your speed."],
        ["Fortissimo", "Minstrel", "Bardic Study, Pianissimo, Tenuto", "You strike a loud and powerful chord, taking your performance the distance. When making a Perform Instrument check, you may choose a single target up to 12 squares away, rather than the normal area."],
        ["Marcato", "Minstrel", "Bardic Study", "You play a more intense variation of the song. Once per encounter, you may reroll a Perform Instrument check, keeping the second result, even if worse."],
        ["Medley", "Minstrel", "Bardic Study", "You combine multiple performances into a single, epic piece. As an all-out action, you may perform up to 3 bardic performances with a single Perform Instrument check, stacking the benefits. Using 2 performances imposes a -5 penalty to the check, while using 3 imposes a -10."],
        ["Pianissimo", "Minstrel", "Bardic Study, Tenuto", "You play a softer, sombre melody. Whenever you use a Perform Instrument check, you may choose to exclude any number of targets in range."],
        ["Tenuto", "Minstrel", "Bardic Study", "You hold a note for maximum dramatic effect. As a minor action, you may extend the duration of your next bardic performance, made with a Perform Instrument check, by 1 turn. The performance must be made within the same turn as Tenuto."]
      ]
    },
    {
      name: "Initiate",
      startingTechnicks: ["Arcane Study", "Armour Proficiency (mystic)", "Shield Proficiency", "Weapon Proficiency (knives)", "Weapon Proficiency (staves)"],
      bonusTechnickList: "Arcane Study, Armour Proficiency (light), Armour Proficiency (heavy), Channel, Combat Casting, Improved Initiative, Improved Shield Bash, Linguist, MP Up, Precise Shot, Shield Bash, Skill Focus, Skill Training, Weapon Proficiency (axes), Weapon Proficiency (bludgeons), Weapon Proficiency (crossbows), Weapon Proficiency (polearms), Weapon Proficiency (swords)",
      talents: [
        ["Beast Shape", "Animist", "Trained in Spellcraft", "As a primary action, you can make a Spellcraft check against the Will Defence of a small or medium beast within 6 squares and line of sight. If successful, you may take the form of the beast from then on, using the creature's stats in place of your own for a number of turns equal to 5 + your Vit modifier. While in beast shape, you combine your HP and MP with that of the beast's. Additionally, while in beast shape, you gain a +1 bonus to all defences, skills, attacks, and damage rolls for every level you are higher than the beast, and treat your level as the beast's level for the sake of determining DR. Transforming is a primary action that costs an amount of MP equal to twice the beast's level. Whenever you revert back to your base form, you lose an amount of HP and MP equal to the amount gained when taking the form. You may revert to your base form as a primary action. Should this reduce you to 0 HP, you do not die, but fall unconscious. If you are killed or knocked unconscious while in beast shape, you immediately revert to your base form. While in beast shape, you may only use the beast's own skills, technicks, etc. You may learn a number of beast forms equal to 1 + Int modifier. Should you attempt to learn more, you must replace an existing form. Higher-level targets gain a +5 to their Will Defence against this talent."],
        ["Galeforce", "Animist", "", "The spirits of the wind overwhelm and suppress your foes. Whenever you beat both a target's Ref and Fort Defence with a green magick spell that deals slashing damage, the target is treated as encumbered until the start of your next turn."],
        ["Geoburst", "Animist", "", "You coat your enemies in slick oil, pulled from deep within the earth. Whenever you beat both a target's Ref and Fort Defence with a green magick spell that deals blunt damage, you apply the oil status to the target."],
        ["Overflow", "Animist", "", "The spirits of the water drive your foes back with increased fervour. When casting a green magick spell that forces a target to move, the target moves an additional 2 squares for every 2 points, rather than 5, you beat their Fort Defence."],
        ["Summon Wild", "Animist", "Trained in Spellcraft", "You call upon the forces of nature to aid you. As an all-out action, you may summon a beast of your choice in an unoccupied area within 4 squares and line of sight. This uses an amount of MP equal to twice the creature's level. The chosen beast's level may not exceed that of an appropriate companion for your level (see page 278). You may not use this ability again until your current beast is destroyed or unsummoned. Unsummoning a beast is a minor action. Creatures summoned with this talent are destroyed when they are reduced to 0 HP or the bottom of the Break Gauge, leaving no corpse behind. Summoned creatures have neither loot nor steal percentages. You may not summon while silenced."],
        ["Tanglevine", "Animist", "", "The spirits of the forest refuse to release your foes. Whenever you cast a green magick spell that reduces a creature's movement to 0, the action required to break free is increased to a primary action. This is only true if the spell allows the target to attempt to break free."],
        ["Divine Caress", "Cleric", "Lay on Hands, Trained in Spellcraft", "You better aid those in your care. You may reroll Spellcraft checks made to lay on hands, keeping the second result, even if worse. Should you fail the check, the target sustains no damage, even if failure would call for it."],
        ["Healer's Blessing I", "Cleric", "", "Your restorative magicks are empowered by your strong sense of faith. Whenever you cast a white magick spell that heals a creature, it heals the target +1 HP per character level you possess."],
        ["Healer's Blessing II", "Cleric", "Healer's Blessing I", "Your tremendous faith brings even greater healing to those in need. Healers Blessing now heals the target +2 HP per character level, rather than +1."],
        ["Lay on Hands", "Cleric", "Trained in Spellcraft", "You channel the healing power of the divine, rendering basic medicine unnecessary. You may use your Spellcraft check in place of a Medicine check. Additionally, you may do so without a medical kit. Lastly, you are treated as trained in Medicine for the sake of prerequisites."],
        ["Divine Favour", "Devotee", "Trial of Faith", "Your deity rewards your fervent devotion. Whenever you roll a natural 20 on a Spellcraft check made to attack a creature with staves, or when casting a spell, you immediately gain an amount of MP equal to your character level."],
        ["Divine Preservation", "Devotee", "Channel", "You restore yourself using divine energy. Whenever you use the Channel technick, you move +1 step on the Break Gauge for every 10 MP you gain."],
        ["Trial of Faith", "Devotee", "", "Through tribulations, you prove ever devoted to your deity and receive their bounty. Whenever you roll a natural 1 on a Spellcraft check made to attack a creature with staves, or when casting a spell, you immediately gain an amount of MP equal to your character level."],
        ["Dark Renewal", "Occultist", "Enfeeble", "Your dark power siphons the life force from its victims. Once per encounter, when you move a target one or more steps down the Break Gauge with a black magick spell, you may choose to move that many steps up the Break Gauge."],
        ["Enfeeble", "Occultist", "", "The effects of your dark magick are sickening and terrible. If a black magick spell you cast would cause the target to move a step down the Break Gauge, move them an additional step down the track."],
        ["Goety", "Occultist", "", "You draw upon the power of dark spirits, increasing the potency of your magick. Higher-level targets only receive a +2 to their Fort Defence, rather than a +5, against black magick spells you cast."],
        ["Summon Darkness", "Occultist", "Trained in Spellcraft", "Your master grants you command over their lesser minions. As an all-out action, you may summon an undead or infernal creature in an unoccupied area within 4 squares and line of sight. This uses an amount of MP equal to twice the creature's level. The chosen creature's level may not exceed that of an appropriate companion for your level (see page 278). You may not use this ability again until your current summon is destroyed or unsummoned. Unsummoning a creature is a minor action. Non-evil creatures that use this talent reduce the maximum level of creature they may summon by 2. Creatures summoned with this talent are destroyed when they are reduced to 0 HP or the bottom of the Break Gauge, leaving no corpse behind. Summoned creatures have neither loot nor steal percentages. You may not summon while silenced."]
      ]
    },
    {
      name: "Mage",
      startingTechnicks: ["Arcane Study", "Armour Proficiency (mystic)", "Weapon Proficiency (knives)", "Weapon Proficiency (staves)", "Weapon Proficiency (swords)"],
      bonusTechnickList: "Arcane Study, Armour Proficiency (light), Channel, Combat Casting, Farshot, Improved Initiative, Linguist, MP Up, Rapid Shot, Skill Focus, Skill Training, Tactical Guard, Triple Crit, Weapon Proficiency (axes), Weapon Proficiency (bludgeons), Weapon Proficiency (crossbows)",
      talents: [
        ["Focused Spell", "Arcanist", "", "You can concentrate a great deal of power into a single spell. Once per day, when casting a spell, you may add +5 to your Spellcraft check. You may elect to do this after your initial skill check."],
        ["Manafont", "Arcanist", "Channel", "You draw additional power from the realm of the primals. Whenever you use the Channel technick, you regain an additional amount of MP equal to 5 + 1/2 your character level."],
        ["Penetrating Spell", "Arcanist", "Focused Spell", "Your spells have a more debilitating impact. When damaging a target with a spell, you treat their Break Threshold as 5 lower."],
        ["Swift Spell", "Arcanist", "", "Once per day, you may cast a spell that normally requires a primary action as a minor action."],
        ["Numbing Cold", "Elementalist", "", "Your ice magick causes the target's muscles to numb. Whenever you beat both a target's Ref and Fort Defence with a red magick spell that deals cold damage, the target loses their secondary action, instead of their minor action."],
        ["Searing Flame", "Elementalist", "", "Your fire magick leaves your targets in scorched misery. Anytime you would move your target down the Break Gauge with a red magick spell that deals fire damage, it is treated as an Injury that must be removed with a Medicine check."],
        ["Spellshape", "Elementalist", "", "You avoid hitting your allies with larger, more destructive, spells. As a minor action, you may exclude a number of targets, equal to your Mnd modifier, from the next red magick spell you cast within the same turn."],
        ["Thunderclap", "Elementalist", "", "The impact of your lightning magick stuns the target. Whenever you beat both a target's Ref and Fort Defence with a red magick spell that deals electric damage, the target becomes flat-footed until the start of your next turn. This is a stun."],
        ["Astral Flow", "Conjurer", "Summon Elemental, Trained in Spellcraft", "You have developed a stronger connection with the Aeons and their servants. Once per day, you may use the Summon Elemental talent without spending MP."],
        ["Ferocious Guardian", "Conjurer", "Guardian Force, Summon Elemental, Trained in Spellcraft", "Your elemental guardian becomes extremely aggressive when you're threatened. When you occupy an enemy's threatened area, your elemental may reroll damage dice on attack rolls made against that enemy, keeping the higher result."],
        ["Guardian Force", "Conjurer", "Summon Elemental, Trained in Spellcraft", "Your summoned elemental acts as a guardian, protecting you from harm. While you are within 4 squares of your summoned elemental, you gain a +2 bonus to your Ref Defence."],
        ["Summon Elemental", "Conjurer", "Trained in Spellcraft", "You draw upon the power of the Aeons to manifest an elemental. As an all-out action, you may summon an elemental of your choice in an unoccupied area within 4 squares and line of sight. This uses an amount of MP equal to twice the creature's level. The chosen elemental's level may not exceed that of an appropriate companion for your level (see page 218). You may not use this ability again until your current elemental is destroyed or unsummoned. Unsummoning an elemental is a minor action. Creatures summoned with this talent are destroyed when they are reduced to 0 HP or the bottom of the Break Gauge, leaving no corpse behind. Summoned creatures have neither loot nor steal percentages. You may not summon while silenced."],
        ["Fascinate", "Illusionist", "Overawe", "Opponents find it hard to focus, even when ignoring your spell's effects. Whenever you fail to beat a target's Will Defence by 5 or less with a blue magick spell, the target suffers a -2 penalty to all attack rolls and skill checks until the start of your next turn."],
        ["Legerdemain", "Illusionist", "Trained in Spellcraft", "You use your mastery of magick to execute deception and trickery. You may use your Spellcraft skill in place of Deception. Additionally, you're treated as trained in Deception for the sake of prerequisites."],
        ["Mind Shield", "Illusionist", "Trained in Spellcraft", "Your mastery of blue magick spells allows you to better resist their effects. As a reaction, when targeted by a mind effect, you may make a Spellcraft check in place of your Will Defence. You then suffer a -5 penalty to all Spellcraft checks until the end of your next turn."],
        ["Overawe", "Illusionist", "", "Your mental powers are hard to resist, even for those of greater power. Higher-level targets only receive a +2 to their Will Defence, rather than a +5, against blue magick spells you cast."]
      ]
    },
    {
      name: "Ranger",
      startingTechnicks: ["Armour Proficiency (light)", "Precise Shot", "Weapon Proficiency (axes)", "Weapon Proficiency (bows)", "Weapon Proficiency (crossbows)", "Weapon Proficiency (knives)", "Weapon Proficiency (swords)"],
      bonusTechnickList: "Deadly Aim, Disruptive, Dodge, Dual Wield I, Dual Wield II, Dual Wield III, Farshot, Focused Shot, Improved Initiative, Mounted Archery, Mounted Combat, Quick Draw, Quick Reload, Rapid Shot, Running Attack, Skill Focus, Skill Training, Tactical Withdrawal, Triple Crit, Weapon Finesse, Weapon Proficiency (bludgeons), Weapon Proficiency (polearms)",
      talents: [
        ["Dead Shot", "Archer", "", "You pinpoint the weakest areas on your target. When attacking with a bow or crossbow, you may add your Agi modifier (minimum +1) to damage. This does not stack with your Str modifier when using bows, using whichever is higher."],
        ["Pinning Shot", "Archer", "", "While using a bow or crossbow; when you make a successful ranged attack against a single target, you may choose to deal no damage, instead causing the target to become flat-footed and reducing their speed to 0. The target must spend a primary action to end this effect. This talent cannot be used with area effects, against creatures with hover, or against creatures that are two or more size categories larger than your weapon."],
        ["Safe Shot", "Archer", "Dodge", "You leave little room for retaliation when shooting in close proximity to enemies. You no longer provoke counterattacks when making ranged attacks with bows and crossbows while within threatened areas."],
        ["Volley I", "Archer", "", "You release a small torrent of arrows upon an area. As an all-out action, you may use a bow or crossbow to target a 2x2 square area, taking a -5 to your ranged attack roll. This attack uses 5 arrows or bolts."],
        ["Volley II", "Archer", "Volley I", "Your aim is nigh unaffected by the many arrows you loose. You now only suffer a -2 penalty toward your ranged attack roll when using the Volley talent."],
        ["Guardian Beast", "Tamer", "Tame", "Once per turn, when you're attacked by an enemy that is within your pet's reach, they provoke a counterattack from your pet."],
        ["Familiar", "Tamer", "Tame", "Any numerical buffs, bonuses, or penalties granted to you by performances, spells, etc. are automatically shared with your pet. Likewise, any such effects provided to your pet are automatically shared with you. Should both you and your pet be affected by an area effect, it does not stack. Status effects are not shared with this ability."],
        ["Tame", "Tamer", "", "You may use Persuasion checks to improve the attitude of beasts with an Int score of 2 or less and suffer no penalty even if a beast does not understand your speech. Should you succeed in making a beast friendly, it becomes your pet and will obey your commands. You may use the tamed beast as a mount, assuming it is at least one size category larger than you and has a comfortable place to sit. Additionally, your pet may use your Will Defence in place of its own, if higher. Your pet progresses in level with you as per the companion chart (see page 278). Characters with the Child of Nature racial trait improve a tamed beast's attitude by an additional step. You may only have 1 pet at any given time, and never more pets than your Chr modifier (minimum 1)."],
        ["Expert Shot", "Hunter", "Wide Scan", "Your shots always find their mark. Your ranged attacks now ignore concealment, except for total concealment."],
        ["Forester", "Hunter", "", "You may reroll Survival checks, keeping the second result, even if worse. Characters with the Survivalist racial trait may instead keep the higher result."],
        ["Quarry", "Hunter", "Forester", "You move swiftly—tracking your prey. You suffer no penalty to Survival checks made to track while moving at your normal speed."],
        ["Wide Scan", "Hunter", "", "You have a keen sense of awareness. You may reroll Perception checks, keeping the second result, even if worse."],
        ["Camouflage", "Scout", "", "You are skilled at blending into the environment. When you make a Stealth check, you gain concealment, even if there is no cover. If there is cover or concealment, you instead gain total concealment."],
        ["Chameleon Step", "Scout", "Camouflage", "You slip by the enemy, denying them a chance to strike. Whenever you would provoke a counterattack, you may, as a reaction, make a Stealth check in place of your Ref Defence."],
        ["Decoy Shot", "Scout", "", "You create a distraction using your ranged weapon. As a primary action, you may make a ranged attack against the Passive Perception of all targets within a 3x3 square area. If successful, you or an ally gain concealment from the target(s) until the start of your next turn. This consumes 1 ammunition or thrown weapon."],
        ["Strafe", "Scout", "", "As a minor action, you may treat each diagonal movement as 1 square (instead of 2) until the start of your next turn. You may not use this talent when wearing heavy armour."],
        ["Surefooted", "Scout", "", "You may move through rough terrain at normal speed (though you still cannot sprint). Characters with the Light-footed racial trait may now charge and sprint through rough terrain."]
      ]
    },
    {
      name: "Rogue",
      startingTechnicks: ["Armour Proficiency (light)", "Weapon Finesse", "Weapon Proficiency (bludgeons)", "Weapon Proficiency (crossbows)", "Weapon Proficiency (knives)", "Weapon Proficiency (swords)"],
      bonusTechnickList: "Acrobatic Strike, Agile Manoeuvres, Rapid Counter, Disruptive, Dodge, Dodge Roll, Dual Wield I, Dual Wield II, Dual Wield III, Improved Initiative, Lunge, Quick Draw, Rapid Strike, Running Attack, Skill Focus, Skill Training, Tactical Guard, Tactical Withdrawal, Trip, Triple Crit, Weapon Proficiency (axes), Weapon Proficiency (bows)",
      talents: [
        ["Convincing Liar", "Charlatan", "", "You find it easy to weave intricate stories and deceptions. You may reroll Deception checks made to deceive others, keeping the second result, even if worse. Characters with the Deceitful racial trait may instead keep the higher result."],
        ["Honeyed Words", "Charlatan", "", "You aren't lying, just making the truth seem sweeter. You may use Deception in place of Persuasion when trying to negotiate or improve relations with others."],
        ["Swindle", "Charlatan", "Convincing Liar, Honeyed Words", "You use lies and deceit to con someone out of their belongings. You may use a Deception check in place of a Stealth check to pick pockets. This does not necessarily represent you physically picking their pockets, but rather convincing them to give you the item. However, the target will soon realise what has transpired."],
        ["Anticipation I", "Footpad", "Dodge", "You see danger before it strikes. You retain your Agi to your Ref Defence even when you are caught flat-footed. If you cannot take any actions or your speed is reduced to 0, this talent has no effect."],
        ["Anticipation II", "Footpad", "Anticipation I, Dodge", "You easily react to opponents on either side of you. While you retain your Agi to your Ref Defence, you cannot be flanked."],
        ["Evasive", "Footpad", "Dodge", "While wearing light or no armour, you only take half damage from area effects that beat your Ref Defence, or no damage should it fail to beat your defence. You gain no benefit from this talent when you are flat-footed, or otherwise denied your Agi to your Reflex Defence."],
        ["Improved Stealth", "Footpad", "", "You may reroll any Stealth checks made to sneak, keeping the second result, even if worse. Characters with the Sneaky racial trait may instead keep the higher result."],
        ["Swift Stealth", "Footpad", "Improved Stealth", "You are adept at sneaking on the move. You suffer no penalty to sneaking while moving at normal speed. Characters with the Dark Stalker racial trait may now sprint while sneaking."],
        ["Backstab", "Cutthroat", "", "You bury your blade in the back of an unsuspecting victim. When using your Light weapon skill against a single target that is flanked, flat-footed, or otherwise denied their Agi to Ref Defence, each explosive damage die generates 2 additional dice, rather than 1."],
        ["Debilitating Injury", "Cutthroat", "Backstab", "When you trigger your Backstab talent, if the target would move 1 or more steps down the Break Gauge, they move down an additional step."],
        ["Lacerate", "Cutthroat", "Backstab", "When you trigger your Backstab talent; if you beat both a target's Ref and Fort Defence, they take 1/2 the damage dealt at the start of their next turn and 1/4 the damage dealt at the start of their following turn. This additional damage is unaspected."],
        ["Expose", "Saboteur", "Sabotage, Trained in Disable", "As a primary action, you may make a melee weapon skill check against a creature within your reach. If successful, you may then attempt a Disable check against the target's Fort Defence (applying the weapon's attack bonus). Should this check succeed, physical damage dealt to the target now ignores 5 points of DR for the duration of the encounter. This effect stacks with itself, though effects that grant DR are unaffected by this talent. This talent may not be used again on your next turn."],
        ["Sabotage", "Saboteur", "Trained in Disable", "Your skill is such that you needn't rely on tools to impair a device's functionality. You may reroll Disable checks, keeping the second result, even if worse. Additionally, you may make Disable checks without the necessary tools, albeit at a -5 penalty."],
        ["Shear", "Saboteur", "Expose, Sabotage, Trained in Disable", "As a primary action, you may make a melee weapon skill check against a creature within your reach. If successful, you may then attempt a Disable check against the target's Fort Defence (applying the weapon's attack bonus). Should this check succeed, elemental damage dealt to the target now ignores 5 points of DR for the duration of the encounter. This effect stacks with itself, though effects that grant DR are unaffected by this talent. This talent may not be used again on your next turn."],
        ["Cat Burglar", "Thief", "", "You are very good at getting where you aren't supposed to be. You may move at normal speed when making Athletics checks to climb or Acrobatics checks to move on narrow ledges. You are no longer considered flat-footed while performing these actions."],
        ["Cutpurse", "Thief", "", "You're able to steal with relative ease. You may reroll Stealth checks made to pickpocket or sleight of hand, keeping the second result, even if worse. Characters with the Sneaky racial trait may instead keep the higher result."],
        ["Stab and Grab", "Thief", "Cutpurse", "As a primary action, you may make a melee attack using the Light Weapon skill. If successful, you may make a free Stealth check to pickpocket the target (provided you have a free hand to do so). You may only use this ability against targets you are flanking, that are flat-footed, or otherwise denied their Agi to Ref Defence."]
      ]
    },
    {
      name: "Warrior",
      startingTechnicks: ["Armour Proficiency (light)", "Armour Proficiency (heavy)", "Shield Proficiency", "Weapon Proficiency (axes)", "Weapon Proficiency (bludgeons)", "Weapon Proficiency (knives)", "Weapon Proficiency (polearms)", "Weapon Proficiency (swords)"],
      bonusTechnickList: "Brawler I, Brawler II, Brawler III, Bull Rush, Cleave, Crush, Disruptive, Dual Wield I, Dual Wield II, Dual Wield III, HP Up, Improved Charge, Improved Disarm, Improved Initiative, Improved Shield Bash, Lunge, Mighty Strikes, Mounted Combat, Pin, Pole Fighter, Power Attack, Powerful Charge, Quick Draw, Rapid Counter, Rapid Strike, Running Attack, Shake it Off, Shield Bash, Skill Focus, Skill Training, Tactical Guard, Tactical Withdrawal, Threshold Up, Throw, Trample, Trip, Unseat, Whirlwind Attack",
      talents: [
        ["Brutal Assault", "Barbarian", "Rage", "While raging, whenever you miss with a melee attack or it is otherwise negated, you still deal damage equal to your Str modifier, or x2 your Str modifier if the attack was made with a 2-handed weapon."],
        ["Grit", "Barbarian", "Toughness, Vit 13", "Once per day, when you catch a second wind, you may choose to heal twice the amount of HP. This talent may be taken multiple times, granting you an additional use per day."],
        ["Heavy Handed", "Barbarian", "Rage", "While raging, apply x2 Str modifier to the damage with 1-handed weapons, as if they were 2-handed weapons."],
        ["Rage", "Barbarian", "", "Once per encounter, as a minor action, you may cause your melee attacks to ignore 5 points of DR for a number of turns equal to 5+Vit modifier. While raging, you may only use Str-based skill checks. When the rage ends, you move -1 persistent step on the Break Gauge for the duration of the encounter."],
        ["Toughness", "Barbarian", "Vit 13", "Once per encounter, when you would be moved down the Break Gauge, you may choose not to move down the Break Gauge."],
        ["Deflect", "Defender", "Shield Ally", "You may use your shield to guard others from large or area effects. Once per turn, as a reaction, you may use your shield to block an area effect for all creatures within a 4 square cone facing directly away from the source of the area effect (center of the radius, origin of the cone, etc.). You must occupy the first square of the cone. Cumulative block penalties apply."],
        ["Indomitable", "Defender", "", "You refuse to succumb to your injuries, fighting on, when others would fall. Once per day, as a minor action, you may move +4 steps on the Break Gauge. This talent may be taken more than once, granting you an additional use per day."],
        ["Provoke", "Defender", "", "You taunt your enemies, drawing their focus. Once per turn, as a minor action, you may make a Persuasion check against the Will Defence of all enemies within 4 squares and line of sight. If successful, enemies suffer a -5 penalty to attack rolls and skill checks made against any of your allies (unless you are also targeted). This effect lasts until you either use a disengage action, seek cover from the targets, or are successfully hit by the target (though successful hits do not end the effect for other affected targets). You cannot gain the benefit of the provoke talent while you have other creatures provoked. You may not use this ability again on your next turn."],
        ["Shield Ally", "Defender", "", "Once per turn, as a reaction, you may select a single adjacent creature. You may use your shield to block for the selected creature until the start of your next turn. Failed block attempts cause you to become the new target and the opposing check is treated as if it had beat your Ref Defence. You cannot use this talent if you are also targeted with the same attack, spell, etc. Consecutive block penalties apply."],
        ["Shield Expert", "Defender", "", "You expertly anticipate incoming attacks. You reduce the penalty for consecutive blocks made with a shield to -2."],
        ["Advanced Armour Training", "Fighter", "Armour Training", "When wearing light or heavy armour, you gain an additional +1 to your Ref Defence and an additional +2 DR. If you are not proficient in the armour you are wearing, this talent has no effect."],
        ["Armour Training", "Fighter", "", "You treat the max Agi bonus of light armour as 1 higher. Additionally, you are no longer encumbered by heavy armour. Characters with the Slow and Steady racial trait instead treat the max Agi bonus of both light and heavy armour as 1 higher. If you are not proficient in the armour you are wearing, this talent has no effect."],
        ["Counterstrike", "Fighter", "Weapon Specialization", "You never bleed alone, meeting violence with violence. Once per encounter, when you are damaged by a melee attack, you may immediately make a counterattack against the opponent, with a weapon in which you have specialization, if able."],
        ["Weapon Specialization", "Fighter", "", "Select a single weapon group in which you are proficient. Once per encounter, you may reroll an attack made with a weapon of this type, keeping the second result, even if worse. This talent may be taken more than once, each time applying to a different weapon group."],
        ["Expert Rider", "Uhlan", "", "You are an extremely gifted equestrian and may reroll Ride checks, keeping the second result, even if worse. Characters with the Outrider racial trait may instead keep the higher result."],
        ["Mighty Charge", "Uhlan", "Mounted Charge", "The impact of your charge can be felt through even the thickest of armour. If damage from your mounted charge would move a creature down the Break Gauge, before DR is applied, the creature still moves down the Break Gauge."],
        ["Mounted Charge", "Uhlan", "", "When charging while mounted, your melee attack deals +1 die of damage."]
      ]
    }
  ];

  const TALENT_LEVELS = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
  const BONUS_TECHNICK_LEVELS = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20];

  const technickByName = name => game.items.find(i => i.type === "technick" && i.name === name);

  let talentsCreated = 0, talentsSkipped = 0;
  let featuresCreated = 0;
  let classesReferenced = 0, referencesAdded = 0;
  const missingTechnicks = new Set();

  for (const cls of CLASSES) {
    const classFolder = await getOrCreateFolder(cls.name, talentsRootFolder.id);
    const classFeatureFolder = await getOrCreateFolder(cls.name, featuresRootFolder.id);

    // ----- Talents -----
    for (const [name, talentTree, prerequisites, description] of cls.talents) {
      const existing = game.items.find(i => i.type === "talent" && i.name === name);
      if (existing) {
        talentsSkipped++;
        continue;
      }
      await Item.create({
        name, type: "talent", img: ICON_TALENT, folder: classFolder.id,
        system: { description: `<p>${description}</p>`, prerequisites, talentTree, sourceClass: cls.name }
      });
      talentsCreated++;
    }

    // ----- Starting Technicks Class Feature (Level 1, automated Grants) -----
    const grantUuids = [];
    for (const technickName of cls.startingTechnicks) {
      const found = technickByName(technickName);
      if (found) {
        grantUuids.push(found.uuid);
      } else {
        missingTechnicks.add(technickName);
      }
    }
    const startingFeature = await findOrCreate("classFeature", `${cls.name}: Starting Technicks`, {
      description: `<p>${cls.name}s begin play with the following technicks (Chapter 3): ${cls.startingTechnicks.join(", ")}.</p><p>Use the Grant button on this feature (once it's referenced on your ${cls.name} Class item and unlocked) to add ${grantUuids.length ? "them" : "any found"} to your inventory in one click.</p>`,
      level: 1,
      grantItemUuids: grantUuids
    }, ICON_FEATURE, classFeatureFolder.id);

    const featureUuids = [startingFeature.uuid];

    // ----- Talent (Level N) Class Features -----
    for (const level of TALENT_LEVELS) {
      const feature = await findOrCreate("classFeature", `${cls.name}: Talent (Level ${level})`, {
        description: `<p>Choose one talent from any ${cls.name} Talent Tree you meet the prerequisites for. No talent may be taken more than once unless it says otherwise.</p><p>Drag your chosen Talent item onto your character sheet (Main &gt; Classes &gt; Talents) once you've picked it.</p>`,
        level,
        talentPicksBonus: 1
      }, ICON_FEATURE, classFeatureFolder.id);
      // Earlier runs made these without the pick, so the sheet's Talents
      // counter never grew with base-class levels.
      if ((feature.system.talentPicksBonus ?? 0) !== 1) await feature.update({ "system.talentPicksBonus": 1 });
      featureUuids.push(feature.uuid);
    }

    // ----- Bonus Technick (Level N) Class Features -----
    for (const level of BONUS_TECHNICK_LEVELS) {
      const feature = await findOrCreate("classFeature", `${cls.name}: Bonus Technick (Level ${level})`, {
        description: `<p>Choose one bonus technick you meet the prerequisites for from: ${cls.bonusTechnickList}.</p><p>Drag your chosen Technick item onto your character sheet once you've picked it.</p>`,
        level
      }, ICON_FEATURE, classFeatureFolder.id);
      featureUuids.push(feature.uuid);
    }

    featuresCreated += featureUuids.length;

    // ----- Reference all of this class's Features onto its world Class item -----
    const classItem = game.items.find(i => i.type === "class" && i.name === cls.name);
    if (classItem) {
      classesReferenced++;
      const current = Array.isArray(classItem.system.featureUuids) ? [...classItem.system.featureUuids] : [];
      let added = 0;
      for (const uuid of featureUuids) {
        if (!current.includes(uuid)) {
          current.push(uuid);
          added++;
        }
      }
      if (added) await classItem.update({ "system.featureUuids": current });
      referencesAdded += added;
    }
  }

  if (missingTechnicks.size) {
    console.warn("Last Arc | Create Class Features: these Starting Technicks weren't found (run create-technicks.js first):", Array.from(missingTechnicks));
  }

  const message = `<div class="last-arc-attack"><strong>Create Class Features</strong>`
    + `<div class="attack-note">Talents: created ${talentsCreated}, skipped ${talentsSkipped} already present.</div>`
    + `<div class="attack-note">Class Features created/verified: ${featuresCreated} (Starting Technicks + 10 Talent + 10 Bonus Technick, per class).</div>`
    + `<div class="attack-note">${classesReferenced} world Class item(s) found and updated with ${referencesAdded} new feature reference(s).</div>`
    + (missingTechnicks.size ? `<div class="attack-note">Missing technicks (run create-technicks.js first): ${Array.from(missingTechnicks).join(", ")}</div>` : "")
    + `</div>`;

  ui.notifications.info(`Last Arc: ${talentsCreated} new talents, ${classesReferenced} class(es) updated.` + (missingTechnicks.size ? ` ${missingTechnicks.size} technick(s) missing — see chat/console.` : ""));
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Create Class Features:", { talentsCreated, talentsSkipped, featuresCreated, classesReferenced, referencesAdded, missingTechnicks: Array.from(missingTechnicks) });
})();
