/**
 * Last Arc: Tactics Analogue — Warrior Class Features & Talents (Ch. 3, p.51-54)
 * -------------------------------------------------------------------------
 * Populates the Warrior's real level-by-level table as actual Items,
 * rather than leaving it as free-text notes:
 *
 *  - 17 "Talent" Items (the new type added alongside Class Feature) —
 *    one per named talent across the Barbarian/Defender/Fighter/Uhlan
 *    Talent Trees, each carrying its real rules text, Talent Tree name,
 *    and Prerequisites. These are picked by the player and dragged
 *    directly onto their OWN character sheet (Main > Classes > Talents)
 *    as a record of what they took — talents are too varied in effect
 *    to auto-apply, same reasoning as this system's existing Technicks.
 *
 *  - A "Starting Technicks" Class Feature (Level 1) with 8 specific
 *    Technicks referenced as its Grants — a fixed, no-choice grant, so
 *    it's the one part of this table that IS automated: once dropped
 *    onto a Warrior Class item and unlocked, its "Grant" button imports
 *    all 8 onto the actor in one click (skipping any by-name duplicate
 *    already present). Creates 5 new "Weapon Proficiency (<group>)"
 *    Technicks for this (this system's existing Technick list only has
 *    one generic repeatable "Weapon Proficiency", which has no way to
 *    record which of the Warrior's 5 specific starting groups was
 *    granted) alongside the 3 it expects to already exist (Armour
 *    Proficiency light/heavy, Shield Proficiency) — creating any of the
 *    3 fresh too if they're missing, so this macro works standalone.
 *
 *  - 10 "Talent (Level N)" Class Features (odd levels 1-19) and 10
 *    "Bonus Technick (Level N)" Class Features (even levels 2-20) — one
 *    per row of the book's own table. These aren't a fixed grant (each
 *    is a CHOICE among a whole Talent Tree or the Bonus Technick list),
 *    so their own bonus fields are left at 0; their description names
 *    what to pick from and reminds you to drag the pick onto your sheet
 *    once chosen — same spirit as this system's existing "record what
 *    should happen, apply it by hand" approach for anything choice-driven.
 *
 * Finally, if a world "Warrior" Class item already exists (created by
 * create-starter-classes.js), this macro references all 21 new Class
 * Features onto it automatically — nothing left to drag by hand.
 *
 * Safe to re-run: every Item is matched by name+type first and reused
 * rather than duplicated, and the Warrior class item's featureUuids
 * only gets a uuid appended if it isn't already there.
 *
 * HOW TO USE: same as the other macros in this folder — Foundry >
 * Macros > Create Macro > Script > paste this whole file > click it.
 */

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  const ICON_TALENT = "icons/svg/upgrade.svg";
  const ICON_FEATURE = "icons/svg/book.svg";
  const ICON_TECHNICK = "icons/svg/upgrade.svg";

  async function findOrCreate(type, name, data, img) {
    const existing = game.items.find(i => i.type === type && i.name === name);
    if (existing) return existing;
    return Item.create({ name, type, img, system: data });
  }

  // ----- Technicks needed for "Starting Technicks" (p.53) -----
  // 3 expected to already exist from create-technicks-macro.js (created
  // here too, matching that macro's own data, if missing); 5 new
  // per-group Weapon Proficiency Technicks this system doesn't have yet.
  const TECHNICKS = [
    ["Armour Proficiency (light)", "You suffer no armour check penalty while wearing light armour.", "", false],
    ["Armour Proficiency (heavy)", "You suffer no armour check penalty while wearing heavy armour.", "Armour Proficiency (light)", false],
    ["Shield Proficiency", "You now ignore the -5 penalty when using shields. Additionally, reduce the cumulative block penalties to -5.", "", false],
    ["Weapon Proficiency (axes)", "You ignore the -5 penalty on skill checks made with axe-group weapons.", "", false],
    ["Weapon Proficiency (bludgeons)", "You ignore the -5 penalty on skill checks made with bludgeon-group weapons.", "", false],
    ["Weapon Proficiency (knives)", "You ignore the -5 penalty on skill checks made with knife-group weapons.", "", false],
    ["Weapon Proficiency (polearms)", "You ignore the -5 penalty on skill checks made with polearm-group weapons.", "", false],
    ["Weapon Proficiency (swords)", "You ignore the -5 penalty on skill checks made with sword-group weapons.", "", false]
  ];

  const technickItems = [];
  for (const [name, description, prerequisite, repeatable] of TECHNICKS) {
    const item = await findOrCreate("technick", name, {
      description, prerequisite, manaCost: 0, actionType: "passive", repeatable
    }, ICON_TECHNICK);
    technickItems.push(item);
  }

  // ----- Talents (p.52-54) -----
  const TALENTS = [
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
  ];

  let talentsCreated = 0;
  for (const [name, talentTree, prerequisites, description] of TALENTS) {
    const existing = game.items.find(i => i.type === "talent" && i.name === name);
    if (existing) continue;
    await Item.create({
      name, type: "talent", img: ICON_TALENT,
      system: { description, prerequisites, talentTree, sourceClass: "Warrior" }
    });
    talentsCreated++;
  }

  // ----- Class Features (p.52-54) -----
  const featureUuids = [];

  const startingTechnicks = await findOrCreate("classFeature", "Starting Technicks", {
    description: "<p>Warriors begin play with the following technicks (Chapter 3, p.53): Armour Proficiency (light), Armour Proficiency (heavy), Shield Proficiency, and Weapon Proficiency in axes, bludgeons, knives, polearms, and swords.</p><p>Use the Grant button on this feature (once it's referenced on your Warrior Class item and unlocked) to add all 8 to your inventory in one click.</p>",
    level: 1,
    grantItemUuids: technickItems.filter(Boolean).map(t => t.uuid)
  }, ICON_FEATURE);
  featureUuids.push(startingTechnicks.uuid);

  const TALENT_LEVELS = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
  for (const level of TALENT_LEVELS) {
    const feature = await findOrCreate("classFeature", `Talent (Level ${level})`, {
      description: "<p>Choose one talent from any Warrior Talent Tree (Barbarian, Defender, Fighter, or Uhlan) you meet the prerequisites for. No talent may be taken more than once unless it says otherwise.</p><p>Drag your chosen Talent item onto your character sheet (Main &gt; Classes &gt; Talents) once you've picked it.</p>",
      level
    }, ICON_FEATURE);
    featureUuids.push(feature.uuid);
  }

  const BONUS_TECHNICK_LEVELS = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20];
  const bonusTechnickList = "Brawler I, Brawler II, Brawler III, Bull Rush, Cleave, Crush, Disruptive, Dual Wield I, Dual Wield II, Dual Wield III, HP Up, Improved Charge, Improved Disarm, Improved Initiative, Improved Shield Bash, Lunge, Mighty Strikes, Mounted Combat, Pin, Pole Fighter, Power Attack, Powerful Charge, Quick Draw, Rapid Counter, Rapid Strike, Running Attack, Shake it Off, Shield Bash, Skill Focus, Skill Training, Tactical Guard, Tactical Withdrawal, Threshold Up, Throw, Trample, Trip, Unseat, Whirlwind Attack";
  for (const level of BONUS_TECHNICK_LEVELS) {
    const feature = await findOrCreate("classFeature", `Bonus Technick (Level ${level})`, {
      description: `<p>Choose one bonus technick you meet the prerequisites for from: ${bonusTechnickList}.</p><p>Drag your chosen Technick item onto your character sheet once you've picked it.</p>`,
      level
    }, ICON_FEATURE);
    featureUuids.push(feature.uuid);
  }

  // ----- Reference all of the above onto the world "Warrior" Class item,
  // if it exists (created by create-starter-classes.js) -----
  const warriorClass = game.items.find(i => i.type === "class" && i.name === "Warrior");
  let referenced = 0;
  if (warriorClass) {
    const current = Array.isArray(warriorClass.system.featureUuids) ? [...warriorClass.system.featureUuids] : [];
    for (const uuid of featureUuids) {
      if (!current.includes(uuid)) {
        current.push(uuid);
        referenced++;
      }
    }
    await warriorClass.update({ "system.featureUuids": current });
  }

  ui.notifications.info(
    `Last Arc: created/verified ${TECHNICKS.length} technicks, ${talentsCreated} new talents, and ${featureUuids.length} Class Features.`
    + (warriorClass
      ? ` Referenced ${referenced} new one(s) onto the world "Warrior" Class item.`
      : ` No world "Warrior" Class item found — run create-starter-classes.js first, or drag these Class Features onto one by hand.`)
  );
})();
