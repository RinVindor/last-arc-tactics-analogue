// Core game constants for Last Arc: Tactics Analogue
// Drawn from the Rules Cyclopedia (Demo v.02): Chapters 1 (Attributes),
// 3 (Base Classes), and 5 (Skills).

export const LAST_ARC = {};

/* -------------------------------------------- */
/*  Attributes                                   */
/* -------------------------------------------- */

LAST_ARC.attributes = {
  str: "LASTARC.AttributeStr",
  agi: "LASTARC.AttributeAgi",
  vit: "LASTARC.AttributeVit",
  int: "LASTARC.AttributeInt",
  mnd: "LASTARC.AttributeMnd",
  chr: "LASTARC.AttributeChr"
};

LAST_ARC.attributeAbbreviations = {
  str: "LASTARC.AttributeStrAbbr",
  agi: "LASTARC.AttributeAgiAbbr",
  vit: "LASTARC.AttributeVitAbbr",
  int: "LASTARC.AttributeIntAbbr",
  mnd: "LASTARC.AttributeMndAbbr",
  chr: "LASTARC.AttributeChrAbbr"
};

/* -------------------------------------------- */
/*  Defences                                     */
/* -------------------------------------------- */

// Each Defence is: 10 + character level + governing attribute modifier
// + class bonus + misc modifiers.
LAST_ARC.defences = {
  reflex: { label: "LASTARC.DefenceReflex", attribute: "agi" },
  fortitude: { label: "LASTARC.DefenceFortitude", attribute: "vit" },
  will: { label: "LASTARC.DefenceWill", attribute: "mnd" }
};

/* -------------------------------------------- */
/*  Skills                                       */
/* -------------------------------------------- */

// Skill -> governing attribute, per Chapter 5.
LAST_ARC.skills = {
  acrobatics: { label: "LASTARC.SkillAcrobatics", attribute: "agi" },
  alchemy: { label: "LASTARC.SkillAlchemy", attribute: "int" },
  athletics: { label: "LASTARC.SkillAthletics", attribute: "str" },
  deception: { label: "LASTARC.SkillDeception", attribute: "chr" },
  disable: { label: "LASTARC.SkillDisable", attribute: "agi" },
  lore: { label: "LASTARC.SkillLore", attribute: "int" },
  medicine: { label: "LASTARC.SkillMedicine", attribute: "mnd" },
  perception: { label: "LASTARC.SkillPerception", attribute: "mnd" },
  perform: { label: "LASTARC.SkillPerform", attribute: "chr" },
  persuasion: { label: "LASTARC.SkillPersuasion", attribute: "chr" },
  pilot: { label: "LASTARC.SkillPilot", attribute: "agi" },
  ride: { label: "LASTARC.SkillRide", attribute: "agi" },
  smithing: { label: "LASTARC.SkillSmithing", attribute: "int" },
  spellcraft: { label: "LASTARC.SkillSpellcraft", attribute: "mnd" },
  stealth: { label: "LASTARC.SkillStealth", attribute: "agi" },
  survival: { label: "LASTARC.SkillSurvival", attribute: "mnd" }
};

// Trained skills grant a flat +5 bonus to skill checks (Chapter 3).
LAST_ARC.trainedSkillBonus = 5;

/* -------------------------------------------- */
/*  Weapon Skills (Chapter 5)                    */
/* -------------------------------------------- */

// Weapon Skills are a distinct category from the skills above: they
// resolve weapon attack rolls (not general skill checks), are determined
// by weapon size/type rather than being individually trained, and follow
// different special rules than other skills:
//  - You cannot Take 10 or Take 20 with a weapon skill.
//  - A natural 1 always fails, regardless of bonuses/penalties.
//  - A natural 20 always succeeds; melee attacks also combo (a free
//    additional attack) and ranged attacks deal a critical hit.
//  - Attacking with a weapon you aren't proficient with costs a flat -5
//    penalty (rather than skills' +5 bonus for being Trained).
LAST_ARC.weaponSkills = {
  oneHanded: { label: "LASTARC.WeaponSkillOneHanded", attribute: "str" },
  twoHanded: { label: "LASTARC.WeaponSkillTwoHanded", attribute: "str" },
  lightWeapon: { label: "LASTARC.WeaponSkillLightWeapon", attribute: "agi" },
  ranged: { label: "LASTARC.WeaponSkillRanged", attribute: "agi" },
  unarmed: { label: "LASTARC.WeaponSkillUnarmed", attribute: "str" }
};

// The flat penalty for attacking with a weapon skill you aren't
// proficient with (Chapter 5).
LAST_ARC.nonProficientWeaponPenalty = -5;

/* -------------------------------------------- */
/*  Weapon Categories (Chapter 7: Equipage)      */
/* -------------------------------------------- */

// A weapon's own "form and function" grouping (item-weapon.mjs's
// `category` field) — a finer-grained, separate layer from the broad
// Weapon Skills above. "A swordsman may use any sword as effectively as
// the next" (Chapter 7) implies the reverse too: a character untrained
// in a given weapon CATEGORY (regardless of their broad Weapon Skill)
// suffers the same flat -5 (LAST_ARC.nonProficientWeaponPenalty),
// removed by taking the matching "Weapon Proficiency (<category>)"
// technick — see LastArcActor#_prepareCharacterData's
// weaponCategoryProficiencies handling.
LAST_ARC.weaponCategories = {
  axes: "LASTARC.WeaponCategoryAxes",
  bludgeons: "LASTARC.WeaponCategoryBludgeons",
  bows: "LASTARC.WeaponCategoryBows",
  crossbows: "LASTARC.WeaponCategoryCrossbows",
  knives: "LASTARC.WeaponCategoryKnives",
  polearms: "LASTARC.WeaponCategoryPolearms",
  staves: "LASTARC.WeaponCategoryStaves",
  swords: "LASTARC.WeaponCategorySwords"
};

/* -------------------------------------------- */
/*  Armour Check Penalty (Chapter 5/7)           */
/* -------------------------------------------- */

// The flat penalty applied to certain skill/Weapon Skill checks while
// wearing an armour category (item-armor.mjs's `category`) the wearer
// isn't proficient with — Chapter 7's "LIGHT ARMOUR (-5)" / "HEAVY
// ARMOUR (-10)" / "MYSTIC ARMOUR (-2)" table headers. Removed by the
// matching "Armour Proficiency (<category>)" technick. Shields have
// their own, separate, ungated Shield Proficiency technick (Tier 3 —
// not automated) so "shield" isn't included here.
LAST_ARC.armorCheckPenalty = {
  light: -5,
  heavy: -10,
  mystic: -2
};

// Chapter 5's skill table "Use Armour Check Penalty?" column — every
// Weapon Skill, plus this subset of the general Skills list.
LAST_ARC.armorCheckPenaltySkills = ["acrobatics", "athletics", "pilot", "ride", "stealth", "survival"];

/* -------------------------------------------- */
/*  Break Gauge (Chapter 10: Combat)             */
/* -------------------------------------------- */

// A character's position on the Break Gauge track. Position 0 is Normal
// (no penalty); position 5 is the bottom of the track (Unconscious,
// disabled, or broken). The penalty applies to all Defences, attack
// rolls, skill checks, and attribute checks.
LAST_ARC.breakGauge = [
  { label: "LASTARC.BreakGaugeStep0", penalty: 0 },
  { label: "LASTARC.BreakGaugeStep1", penalty: -1 },
  { label: "LASTARC.BreakGaugeStep2", penalty: -2 },
  { label: "LASTARC.BreakGaugeStep3", penalty: -5 },
  { label: "LASTARC.BreakGaugeStep4", penalty: -10 },
  { label: "LASTARC.BreakGaugeStep5", penalty: -10, broken: true }
];

/* -------------------------------------------- */
/*  Base Classes                                 */
/* -------------------------------------------- */

// Starting/level HP & MP formulas, initiative die, and Defence bonuses
// granted at 1st level, per Chapter 3.
LAST_ARC.classes = {
  bard: {
    label: "LASTARC.ClassBard",
    hitDie: { start: 24, perLevel: 5 },
    manaDie: { start: 6, perLevel: 2 },
    initiativeDie: "d6",
    defenceBonus: { reflex: 2, fortitude: 0, will: 1 },
    trainedSkills: 6
  },
  initiate: {
    label: "LASTARC.ClassInitiate",
    hitDie: { start: 18, perLevel: 4 },
    manaDie: { start: 12, perLevel: 3 },
    initiativeDie: "d12",
    defenceBonus: { reflex: 0, fortitude: 1, will: 2 },
    trainedSkills: 4
  },
  mage: {
    label: "LASTARC.ClassMage",
    hitDie: { start: 18, perLevel: 4 },
    manaDie: { start: 12, perLevel: 3 },
    initiativeDie: "d12",
    defenceBonus: { reflex: 1, fortitude: 0, will: 2 },
    trainedSkills: 4
  },
  ranger: {
    label: "LASTARC.ClassRanger",
    hitDie: { start: 30, perLevel: 6 },
    manaDie: { start: 6, perLevel: 2 },
    initiativeDie: "d8",
    defenceBonus: { reflex: 1, fortitude: 2, will: 0 },
    trainedSkills: 6
  },
  rogue: {
    label: "LASTARC.ClassRogue",
    hitDie: { start: 24, perLevel: 5 },
    manaDie: { start: 6, perLevel: 2 },
    initiativeDie: "d4",
    defenceBonus: { reflex: 2, fortitude: 1, will: 0 },
    trainedSkills: 8
  },
  warrior: {
    label: "LASTARC.ClassWarrior",
    hitDie: { start: 30, perLevel: 6 },
    manaDie: { start: 6, perLevel: 2 },
    initiativeDie: "d10",
    defenceBonus: { reflex: 0, fortitude: 2, will: 1 },
    trainedSkills: 6
  }
};

/* -------------------------------------------- */
/*  Races                                        */
/* -------------------------------------------- */

// Attribute adjustments and hard caps per Chapter 2. Adjustments are
// applied to base attribute scores; caps limit the final score.
LAST_ARC.races = {
  human: {
    label: "LASTARC.RaceHuman",
    adjustments: {}, // +2 to any one attribute (player choice)
    freeAdjustment: 2,
    caps: { str: 20, agi: 20, vit: 20, int: 20, mnd: 20, chr: 20 }
  },
  dwarf: {
    label: "LASTARC.RaceDwarf",
    adjustments: { vit: 2, mnd: 2, chr: -2 },
    caps: { str: 20, agi: 20, vit: 22, int: 20, mnd: 22, chr: 18 }
  },
  highlandDwarf: {
    label: "LASTARC.RaceHighlandDwarf",
    adjustments: { chr: 2, vit: 2, int: -2 },
    caps: { str: 20, agi: 20, vit: 22, int: 18, mnd: 20, chr: 22 }
  },
  darkElf: {
    label: "LASTARC.RaceDarkElf",
    adjustments: { agi: 2, chr: 2, vit: -2 },
    caps: { str: 20, agi: 22, vit: 18, int: 20, mnd: 20, chr: 22 }
  },
  highElf: {
    label: "LASTARC.RaceHighElf",
    adjustments: { int: 2, mnd: 2, vit: -2 },
    caps: { str: 20, agi: 20, vit: 18, int: 22, mnd: 22, chr: 20 }
  },
  woodElf: {
    label: "LASTARC.RaceWoodElf",
    adjustments: { agi: 2, mnd: 2, vit: -2 },
    caps: { str: 20, agi: 22, vit: 18, int: 20, mnd: 22, chr: 20 }
  },
  gawro: {
    label: "LASTARC.RaceGawro",
    adjustments: { str: 2, vit: 2, agi: -2 },
    caps: { str: 22, agi: 18, vit: 22, int: 20, mnd: 20, chr: 20 }
  },
  gnome: {
    label: "LASTARC.RaceGnome",
    adjustments: { int: 2, mnd: 2, str: -2 },
    caps: { str: 18, agi: 20, vit: 20, int: 22, mnd: 22, chr: 20 }
  },
  tinkerGnome: {
    label: "LASTARC.RaceTinkerGnome",
    adjustments: { agi: 2, int: 2, vit: -2 },
    caps: { str: 20, agi: 22, vit: 18, int: 22, mnd: 20, chr: 20 }
  },
  goblin: {
    label: "LASTARC.RaceGoblin",
    adjustments: { agi: 2, vit: 2, chr: -2 },
    caps: { str: 20, agi: 22, vit: 22, int: 20, mnd: 20, chr: 18 }
  },
  grassrunner: {
    label: "LASTARC.RaceGrassrunner",
    adjustments: { agi: 2, mnd: 2, vit: -2 },
    caps: { str: 20, agi: 22, vit: 18, int: 20, mnd: 22, chr: 20 }
  },
  halfling: {
    label: "LASTARC.RaceHalfling",
    adjustments: { agi: 2, chr: 2, str: -2 },
    caps: { str: 18, agi: 22, vit: 20, int: 20, mnd: 20, chr: 22 }
  },
  halfElf: {
    label: "LASTARC.RaceHalfElf",
    adjustments: {}, // +2 to any one attribute (player choice)
    freeAdjustment: 2,
    caps: { str: 20, agi: 20, vit: 20, int: 20, mnd: 20, chr: 20 }
  },
  nasha: {
    label: "LASTARC.RaceNasha",
    adjustments: { agi: 2, mnd: 2, int: -2 },
    caps: { str: 20, agi: 22, vit: 20, int: 18, mnd: 22, chr: 20 }
  },
  orc: {
    label: "LASTARC.RaceOrc",
    adjustments: { str: 2, vit: 2, int: -2 },
    caps: { str: 22, agi: 20, vit: 22, int: 18, mnd: 20, chr: 20 }
  }
};

/* -------------------------------------------- */
/*  Advancement                                   */
/* -------------------------------------------- */

// Levels at which a character gains +1 to two different attributes.
LAST_ARC.attributeIncreaseLevels = [4, 8, 12, 16, 20];

// XP required to reach each character level (index 0 = level 1).
LAST_ARC.xpByLevel = [
  0, 1000, 3000, 6000, 10000, 15000, 21000, 28000, 36000, 45000,
  55000, 66000, 78000, 91000, 105000, 120000, 136000, 153000, 171000, 190000
];

/* -------------------------------------------- */
/*  Damage types                                 */
/* -------------------------------------------- */

LAST_ARC.damageTypes = {
  slashing: "LASTARC.DamageSlashing",
  piercing: "LASTARC.DamagePiercing",
  bludgeoning: "LASTARC.DamageBludgeoning",
  fire: "LASTARC.DamageFire",
  ice: "LASTARC.DamageIce",
  lightning: "LASTARC.DamageLightning",
  earth: "LASTARC.DamageEarth",
  wind: "LASTARC.DamageWind",
  light: "LASTARC.DamageLight",
  dark: "LASTARC.DamageDark",
  // Several bardic performances (Chapter 9) deal plain "unaspected"
  // damage — no elemental type to resist or be immune to.
  unaspected: "LASTARC.DamageUnaspected"
};

/* -------------------------------------------- */
/*  Equipment Availability (Chapter 7)           */
/* -------------------------------------------- */

// How abundant a piece of equipment is in shops — a d% roll against the
// listed chance whenever a character shops for it (Common is always
// in stock). Also gates what a new character can access at creation:
// everyone starts limited to Common; a GM should allow level 4+ access
// to Uncommon, level 8+ to Rare, level 12+ to Exotic, and may grant
// limited Epic access depending on the campaign. Epic/Legendary/Mythic
// items are never found in shops at all — only crafted or earned
// through play.
LAST_ARC.availability = {
  common: "LASTARC.AvailabilityCommon",
  uncommon: "LASTARC.AvailabilityUncommon",
  rare: "LASTARC.AvailabilityRare",
  exotic: "LASTARC.AvailabilityExotic",
  epic: "LASTARC.AvailabilityEpic",
  legendary: "LASTARC.AvailabilityLegendary",
  mythic: "LASTARC.AvailabilityMythic"
};

/* -------------------------------------------- */
/*  Action Economy (Chapter 10: Combat)          */
/* -------------------------------------------- */

// Each turn, a character has one Primary, one Secondary, and one Minor
// action. A Primary can be downgraded to serve as a Secondary or Minor;
// a Secondary can be downgraded to serve as a Minor (but not upgraded).
// An All-Out action consumes all three at once. Reactions (Block,
// Counterattack, Activate Trap) don't consume the normal economy at all
// — they trigger off other creatures' actions.
LAST_ARC.actionCategories = {
  primary: "LASTARC.ActionPrimary",
  secondary: "LASTARC.ActionSecondary",
  minor: "LASTARC.ActionMinor",
  allOut: "LASTARC.ActionAllOut",
  reaction: "LASTARC.ActionReaction"
};

/* -------------------------------------------- */
/*  Creature Size (Chapter 10)                   */
/* -------------------------------------------- */

LAST_ARC.sizes = {
  fine: "LASTARC.SizeFine",
  diminutive: "LASTARC.SizeDiminutive",
  tiny: "LASTARC.SizeTiny",
  small: "LASTARC.SizeSmall",
  medium: "LASTARC.SizeMedium",
  large: "LASTARC.SizeLarge",
  huge: "LASTARC.SizeHuge",
  gargantuan: "LASTARC.SizeGargantuan",
  colossal: "LASTARC.SizeColossal"
};

// Opposed grapple check bonus/penalty by size (Chapter 10). Smaller
// creatures are penalised; larger creatures get a bonus — the opposite
// sign convention from an object's size-based Reflex modifier below,
// since being big helps you grapple but makes you easier to hit.
//
// No longer read at runtime anywhere — like LAST_ARC.races before it,
// this now exists purely as reference/seed data for macros/create-
// size-items.js. The actual grappleModifier a size applies lives on
// each dropped "size" Item itself (see data/item-size.mjs), the same
// way a Race item carries its own attribute adjustments rather than a
// fixed dropdown.
LAST_ARC.grappleSizeModifier = {
  fine: -20,
  diminutive: -15,
  tiny: -10,
  small: -5,
  medium: 0,
  large: 5,
  huge: 10,
  gargantuan: 15,
  colossal: 20
};

// Break Threshold bonus by size (Chapter 10) — larger creatures can
// take more damage before their fighting ability is reduced. Sizes
// smaller than Medium gain no bonus (i.e. 0, same as Medium).
//
// No longer read at runtime anywhere — seed data for macros/create-
// size-items.js only; see the grappleSizeModifier comment above (the
// live value is data/item-size.mjs's breakThresholdBonus field).
LAST_ARC.breakThresholdSizeBonus = {
  fine: 0,
  diminutive: 0,
  tiny: 0,
  small: 0,
  medium: 0,
  large: 5,
  huge: 10,
  gargantuan: 20,
  colossal: 50
};

/* -------------------------------------------- */
/*  Object Statistics (Chapter 10)               */
/* -------------------------------------------- */

// Reference stats by size for unattended objects: a flat Reflex Defence
// modifier (added to a base, which varies by whether the object is
// stationary/moving/held — see Attack an Object's description), a
// Durability score, and a Break DC for a Str check to break it. There's
// no in-system "object" entity to look these up automatically against,
// so this table exists as reference data (surfaced in the starter
// actions' descriptions) rather than being wired into a roll directly.
LAST_ARC.objectSizes = {
  fine: { reflexModifier: 20, durability: 5, breakDC: 5 },
  diminutive: { reflexModifier: 15, durability: 10, breakDC: 10 },
  tiny: { reflexModifier: 10, durability: 15, breakDC: 10 },
  small: { reflexModifier: 5, durability: 20, breakDC: 15 },
  medium: { reflexModifier: 0, durability: 30, breakDC: 15 },
  large: { reflexModifier: -5, durability: 40, breakDC: 25 },
  huge: { reflexModifier: -10, durability: 50, breakDC: 30 },
  gargantuan: { reflexModifier: -15, durability: 70, breakDC: 40 },
  colossal: { reflexModifier: -20, durability: 100, breakDC: 80 }
};

/* -------------------------------------------- */
/*  High Arcana (Chapter 8)                      */
/* -------------------------------------------- */

// The 6 High Arcana options a spellcaster can apply when casting any
// spell (at most one at a time — "cannot be stacked"), each doubling
// the spell's Mana Cost. `abbr` is the single-letter label shown next
// to each toggle on the character sheet's spell row.
LAST_ARC.highArcana = {
  adamant: { label: "LASTARC.HighArcanaAdamant", abbr: "A" },
  distant: { label: "LASTARC.HighArcanaDistant", abbr: "D" },
  enlarged: { label: "LASTARC.HighArcanaEnlarged", abbr: "E" },
  intensified: { label: "LASTARC.HighArcanaIntensified", abbr: "I" },
  lingering: { label: "LASTARC.HighArcanaLingering", abbr: "L" },
  multi: { label: "LASTARC.HighArcanaMulti", abbr: "M" }
};

/* -------------------------------------------- */
/*  Performances (Chapter 9)                     */
/* -------------------------------------------- */

// The 3 ways a bardic performance can be made, all resolved with the
// same Perform skill — Chapter 9 just calls each out by name. Only
// Instrument checks benefit from an equipped Instrument's Performance
// Bonus; "Performing in Melee" penalises the three differently, given
// here as `meleePenalty` for the chat-card reminder (not enforced —
// this system doesn't track threatened areas/melee proximity).
LAST_ARC.performMethods = {
  instrument: { label: "LASTARC.PerformMethodInstrument", meleePenalty: -5 },
  dance: { label: "LASTARC.PerformMethodDance", meleePenalty: -2 },
  oratory: { label: "LASTARC.PerformMethodOratory", meleePenalty: -2 }
};

/* -------------------------------------------- */
/*  Recurring Effects (Chapter 7 and beyond)     */
/* -------------------------------------------- */

// Cosmetic "kind" label shown as a badge on the Active Effects tab for
// a recurring effect (see helpers/recurring-effects.mjs) — poison today,
// with Diseases and duration-based spell effects meant to reuse the
// same engine planned for later.
LAST_ARC.recurringEffectKinds = {
  poison: "LASTARC.RecurringKindPoison",
  disease: "LASTARC.RecurringKindDisease",
  spell: "LASTARC.RecurringKindSpell"
};

/* -------------------------------------------- */
/*  Bestiary (Chapter 16)                        */
/* -------------------------------------------- */

// "A creature's temperament determines its general behaviour before,
// during, and after combat." Purely a GM-facing behaviour guide (the
// book itself calls it "a generalization... not meant to be a hard
// line") — reference only, same as this system's other unenforceable
// table reminders (Grabbed's action restriction, etc). "Helpful/x"
// creatures default to a second, fallback temperament when the target
// is of an opposing ethos — see LastArcBeastData.beast.temperamentFallback.
LAST_ARC.temperaments = {
  aggressive: "LASTARC.TemperamentAggressive",
  territorial: "LASTARC.TemperamentTerritorial",
  defensive: "LASTARC.TemperamentDefensive",
  timid: "LASTARC.TemperamentTimid",
  helpful: "LASTARC.TemperamentHelpful"
};

// The ten Bestiary creature categories (Chapter 16's chapter-opening
// list of statblock groupings). Modeled as a droppable, singleton
// "creatureCategory" Item type (see data/item-creature-category.mjs) —
// one dropped onto a Beast picks which of these ten it belongs to.
LAST_ARC.creatureCategories = {
  beast: "LASTARC.CreatureCategoryBeast",
  beastkin: "LASTARC.CreatureCategoryBeastkin",
  celestial: "LASTARC.CreatureCategoryCelestial",
  construct: "LASTARC.CreatureCategoryConstruct",
  dragon: "LASTARC.CreatureCategoryDragon",
  elemental: "LASTARC.CreatureCategoryElemental",
  fae: "LASTARC.CreatureCategoryFae",
  giant: "LASTARC.CreatureCategoryGiant",
  infernal: "LASTARC.CreatureCategoryInfernal",
  undead: "LASTARC.CreatureCategoryUndead"
};

// Not printed anywhere in the book as a single rule — this system's own
// judgment call for Lifesense's "Living creatures... are automatically
// detected" filter (Chapter 16 Additional Traits). Undead are
// explicitly not alive, and Constructs are built rather than born, so
// both are treated as non-living; every other Bestiary category
// (including Elementals, who at least breathe/act as living beings in
// this book's fiction) is treated as living for this purpose.
LAST_ARC.nonLivingCreatureCategories = ["undead", "construct"];

// Additional Traits (Chapter 16): universal traits a Bestiary creature
// may have. Blindsense/Lifesense/Scent/Tremorsense are wired into
// dice.mjs's resolveAttackRoll (they blunt or ignore the Concealment
// penalty against a detected target); Fast Healing is wired into the
// same start-of-turn updateCombat hook as Confusion/Paralysis/Doom (see
// helpers/status-checks.mjs's checkFastHealingStartOfTurn); Incorporeal
// is wired into LastArcActor#applyDamage (half physical damage) and the
// status-immunity gate (auto-immune to Oil/Drench/Grabbed — see
// helpers/status-immunity.mjs). Hover and Truespeech have no matching
// mechanic anywhere in this system yet (no ground-effect or language
// automation exists at all), so they stay reference-only checkboxes.
LAST_ARC.additionalTraits = {
  blindsense: "LASTARC.TraitBlindsense",
  fastHealing: "LASTARC.TraitFastHealing",
  hover: "LASTARC.TraitHover",
  incorporeal: "LASTARC.TraitIncorporeal",
  lifesense: "LASTARC.TraitLifesense",
  scent: "LASTARC.TraitScent",
  tremorsense: "LASTARC.TraitTremorsense",
  truespeech: "LASTARC.TraitTruespeech"
};

// Natural Attacks (Chapter 16): a beast's chosen natural weapon, rolled
// via dice.mjs's rollNaturalAttack — d20 + the Unarmed weapon skill
// (same as any other unarmed strike), damage dice looked up by attack
// type + size below, NOTE 7 exploding dice applied same as any other
// damage roll.
LAST_ARC.naturalAttackTypes = {
  none: "LASTARC.NaturalAttackNone",
  bite: "LASTARC.NaturalAttackBite",
  claw: "LASTARC.NaturalAttackClaw",
  gore: "LASTARC.NaturalAttackGore",
  slam: "LASTARC.NaturalAttackSlam",
  sting: "LASTARC.NaturalAttackSting"
};

// Damage dice by natural attack type + size (Chapter 16's own table), and
// the damage type each one deals. A flat "1" entry (Fine/Diminutive Bite,
// say) means no die at all — just the attribute/misc modifier, same as
// any other 0-dice formula this system already accepts.
LAST_ARC.naturalAttackDamage = {
  bite: { type: "piercing", bySize: { fine: "1", diminutive: "1d2", tiny: "1d3", small: "1d4", medium: "1d6", large: "1d8", huge: "2d6", gargantuan: "3d6", colossal: "4d6" } },
  claw: { type: "slashing", bySize: { fine: "1", diminutive: "1", tiny: "1d2", small: "1d3", medium: "1d4", large: "1d6", huge: "1d8", gargantuan: "2d6", colossal: "3d6" } },
  gore: { type: "piercing", bySize: { fine: "1", diminutive: "1d2", tiny: "1d3", small: "1d4", medium: "1d6", large: "1d8", huge: "2d6", gargantuan: "3d6", colossal: "4d6" } },
  slam: { type: "bludgeoning", bySize: { fine: "1", diminutive: "1", tiny: "1d2", small: "1d3", medium: "1d4", large: "1d6", huge: "1d8", gargantuan: "2d6", colossal: "3d6" } },
  sting: { type: "piercing", bySize: { fine: "1", diminutive: "1", tiny: "1d2", small: "1d3", medium: "1d4", large: "1d6", huge: "1d8", gargantuan: "2d6", colossal: "3d6" } }
};

// Beast Size Modifiers (Chapter 16): "A beast's size affects its Str,
// Vit, and Agi scores. All beasts apply a size modifier to their Ref
// Defence and Stealth checks..." — Beast-only (not a general Chapter 10
// rule). `bulkMultiplier` is reference only — this system's Bulk math
// has no per-size scaling hook yet.
//
// No longer read at runtime anywhere — seed data for macros/create-
// size-items.js only; the live values are data/item-size.mjs's own
// attributeAdjustments/reflexDefenceModifier/stealthModifier/
// bulkMultiplier fields, read directly off each dropped "size" Item by
// LastArcActor#_prepareCharacterData.
LAST_ARC.beastSizeModifiers = {
  fine: { str: -8, agi: 8, vit: 0, ref: 10, stealth: 20, bulkMultiplier: 0.01 },
  diminutive: { str: -6, agi: 6, vit: 0, ref: 5, stealth: 15, bulkMultiplier: 0.25 },
  tiny: { str: -4, agi: 4, vit: 0, ref: 2, stealth: 10, bulkMultiplier: 0.5 },
  small: { str: -2, agi: 2, vit: 0, ref: 1, stealth: 5, bulkMultiplier: 0.75 },
  medium: { str: 0, agi: 0, vit: 0, ref: 0, stealth: 0, bulkMultiplier: 1 },
  large: { str: 8, agi: -2, vit: 8, ref: -1, stealth: -5, bulkMultiplier: 2 },
  huge: { str: 16, agi: -4, vit: 16, ref: -2, stealth: -10, bulkMultiplier: 5 },
  gargantuan: { str: 24, agi: -4, vit: 24, ref: -5, stealth: -15, bulkMultiplier: 10 },
  colossal: { str: 32, agi: -4, vit: 32, ref: -10, stealth: -20, bulkMultiplier: 20 }
};

// Natural Armour (Chapter 16): "Beasts gain DR 5 at 4th level. This DR
// increases to DR 10 at 8th level, and again to DR 15 at 12th level.
// This DR does not stack with DR granted by armour" (i.e. the higher of
// the two applies, not both added together — see LastArcActor#
// _prepareCharacterData's damageReduction calc for a "beast" actor).
LAST_ARC.beastNaturalArmorByLevel = [
  { level: 12, dr: 15 },
  { level: 8, dr: 10 },
  { level: 4, dr: 5 }
];

// Status Immunities (Chapter 16, e.g. "Immunity Paralysis, Poison"):
// the subset of this system's own tracked statuses/recurring-effect
// kinds a Bestiary (or any) actor can be flagged immune to — see
// actor-character.mjs's schema.statusImmunities and helpers/
// status-immunity.mjs's isImmuneToStatus, the single gate every status-
// application call site checks. Deliberately narrower than everything
// the book's prose calls an "Immunity" — broader narrative categories
// the book uses ("Fear Effects", "Death Effects", "Stuns") have no
// matching mechanic anywhere in this system (no Fear/Stun condition
// exists at all), so those stay a free-text reminder field instead
// (system.statusImmunitiesOther) rather than a fake checkbox that does
// nothing.
LAST_ARC.statusImmunityIds = [
  "blinded", "confused", "cursedAgony", "cursedExhaustion", "cursedMisfortune",
  "cursedWithering", "cursedDim", "cursedDoom", "diseased", "drenched", "oiled",
  "paralysed", "petrified", "silenced", "asleep", "slowed", "toad", "zombified",
  "poison"
];

// Localization keys for each of the ids above — deliberately its own
// lookup table rather than a naming-convention guess (e.g. capitalizing
// the id), since the real CONFIG.statusEffects labels registered in
// last-arc-tactics-analogue.mjs don't follow one consistently
// ("paralysed" -> "LASTARC.ConditionParalysis", not "ConditionParalysed";
// "cursedDoom" -> "LASTARC.ConditionCurseDoom", not "ConditionCursedDoom").
// "poison" isn't a real status at all (it's the recurring-effect "kind"
// checked by isImmuneToStatus), so it points at the existing recurring-
// effect-kind label instead of a condition one.
LAST_ARC.statusImmunityLabels = {
  blinded: "LASTARC.ConditionBlinded",
  confused: "LASTARC.ConditionConfused",
  cursedAgony: "LASTARC.ConditionCurseAgony",
  cursedExhaustion: "LASTARC.ConditionCurseExhaustion",
  cursedMisfortune: "LASTARC.ConditionCurseMisfortune",
  cursedWithering: "LASTARC.ConditionCurseWithering",
  cursedDim: "LASTARC.ConditionCurseDim",
  cursedDoom: "LASTARC.ConditionCurseDoom",
  diseased: "LASTARC.ConditionDiseased",
  drenched: "LASTARC.ConditionDrenched",
  oiled: "LASTARC.ConditionOiled",
  paralysed: "LASTARC.ConditionParalysis",
  petrified: "LASTARC.ConditionPetrified",
  silenced: "LASTARC.ConditionSilenced",
  asleep: "LASTARC.ConditionAsleep",
  slowed: "LASTARC.ConditionSlowed",
  toad: "LASTARC.ConditionToad",
  zombified: "LASTARC.ConditionZombified",
  poison: "LASTARC.RecurringKindPoison"
};
