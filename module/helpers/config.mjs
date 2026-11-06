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
/*  Movement                                     */
/* -------------------------------------------- */

// All five live together in the sheet header's Speed resource slot, each
// its own narrow entry box (see the .movement-resource markup on every
// actor sheet's header-row). Order here also sets display order wherever
// this config is iterated.
LAST_ARC.movementTypes = {
  land: "LASTARC.MovementLand",
  burrow: "LASTARC.MovementBurrow",
  climb: "LASTARC.MovementClimb",
  fly: "LASTARC.MovementFly",
  swim: "LASTARC.MovementSwim"
};

LAST_ARC.movementAbbreviations = {
  land: "LASTARC.MovementLandAbbr",
  burrow: "LASTARC.MovementBurrowAbbr",
  climb: "LASTARC.MovementClimbAbbr",
  fly: "LASTARC.MovementFlyAbbr",
  swim: "LASTARC.MovementSwimAbbr"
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

// Skills that are "a number of separate skills" (Chapter 5, p.67-70):
// each field is trained on its own. Custom fields can be added too.
LAST_ARC.skillFields = {
  lore: { arcane: "Arcane", mystic: "Mystic", occult: "Occult", social: "Social", terrestrial: "Terrestrial" },
  perform: { dance: "Dance", instrument: "Instrument", oratory: "Oratory" }
};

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

// Class-Skill lists (Chapter 16 Beast baseline, p.277; Chapter 15
// Nonheroic Characters, p.249) — used only by
// helpers/creature-category.mjs#resolveClassSkills to restrict which
// Skills/Weapon Skills a Beast-type actor's Trained/Proficient checkbox
// is mechanically effective for (see LAST_ARC.beastCreatureCategoryBenefitDefaults's
// classSkills below). Every Beast "progresses as a beast" and so starts
// from beastClassSkills; Beastkin and Giant instead use the class skills
// "of a nonheroic character" per their own Chapter 16 entries.
LAST_ARC.beastClassSkills = {
  skills: ["acrobatics", "athletics", "deception", "disable", "lore", "perception", "persuasion", "stealth", "survival"],
  weaponSkills: ["ranged", "unarmed"]
};

LAST_ARC.nonheroicClassSkills = {
  // Every skill except Spellcraft (Chapter 15, p.249).
  skills: ["acrobatics", "alchemy", "athletics", "deception", "disable", "lore", "medicine", "perception", "perform", "persuasion", "pilot", "ride", "smithing", "stealth", "survival"],
  weaponSkills: ["oneHanded", "twoHanded", "lightWeapon", "ranged", "unarmed"]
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

// Chapter 5's skill table "Armour Check Penalty?" column (Rules
// Cyclopedia v.04, p.60) — every Weapon Skill, plus this subset of the
// general Skills list.
LAST_ARC.armorCheckPenaltySkills = ["acrobatics", "alchemy", "athletics", "disable", "perform", "pilot", "ride", "smithing", "spellcraft", "stealth"];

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

// Injury & Dismemberment chart (Chapter 10, p.164): "Roll a d%, rolling
// the % shown, or less, will impose the listed effect." Only the most
// severe row the roll qualifies for applies (smallest chance wins). Applied as ActiveEffects by helpers/injuries.mjs; the
// mechanical fields below are read back by getInjurySummary().
//  - persistentSteps: persistent Break Gauge steps (the gauge can't be
//    recovered above this many steps down while the injury remains).
//  - checkPenalty: flat penalty to attribute checks and skill checks
//    tied to that attribute.
//  - halveSpeed / halveMaxBulk (severed leg), noTwoHanded /
//    slowerReload (severed arm) are applied directly where those
//    numbers are computed.
LAST_ARC.injuryTable = [
  { key: "injury", chance: 90, label: "LASTARC.InjuryInjury", hint: "LASTARC.InjuryInjuryHint", img: "icons/svg/blood.svg", persistentSteps: 1 },
  { key: "severedLeg", chance: 10, label: "LASTARC.InjurySeveredLeg", hint: "LASTARC.InjurySeveredLegHint", img: "icons/svg/bones.svg", checkPenalty: { agi: -5 }, halveSpeed: true, halveMaxBulk: true },
  { key: "severedArm", chance: 5, label: "LASTARC.InjurySeveredArm", hint: "LASTARC.InjurySeveredArmHint", img: "icons/svg/bones.svg", checkPenalty: { str: -5, agi: -5 }, noTwoHanded: true, slowerReload: true }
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

// Grid footprint (in grid squares) auto-applied to a token whenever the
// "size" item dropped on its actor is created/changed/removed (see
// applyActorTokenSize in last-arc-tactics-analogue.mjs), and whenever a
// vehicle actor's own system.details.size field changes. This is a
// standard d20-style space table (Fine/Diminutive round down to the
// smallest practical token footprint; Medium and below stay 1x1;
// Large-and-up grow both dimensions together) — the book gives no
// grid-square table of its own, so this is a reasonable default a GM is
// free to retune here if their table wants something different. It only
// sets the token's width/height; it never touches scale/art.
LAST_ARC.sizeTokenScale = {
  fine: { width: 0.25, height: 0.25 },
  diminutive: { width: 0.25, height: 0.25 },
  tiny: { width: 0.5, height: 0.5 },
  small: { width: 1, height: 1 },
  medium: { width: 1, height: 1 },
  large: { width: 2, height: 2 },
  huge: { width: 3, height: 3 },
  gargantuan: { width: 4, height: 4 },
  colossal: { width: 6, height: 6 }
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

// Per-category mechanical benefits (Chapter 16) — see
// helpers/creature-category.mjs's getCreatureCategoryBenefits, the
// shared lookup every call site should use instead of reading this
// object directly. That helper merges LAST_ARC.creatureCategoryBenefits'
// per-category overrides onto ONE of two base sets of defaults:
//  - LAST_ARC.creatureCategoryBenefitDefaults: the pure neutral set
//    (every field off/null) — used for any non-Beast actor, or a Beast
//    with no Creature Category item at all.
//  - LAST_ARC.beastCreatureCategoryBenefitDefaults: the Beast baseline
//    itself (Chapter 16, p.277 — "Beasts" is also one of the ten
//    categories, and every other category's own entry below is written
//    as "progresses as a beast, however...", i.e. as a delta against
//    this same baseline) — used for every Beast-type actor, including
//    one whose category is literally "beast" (which then has no further
//    overrides at all).
//  - attributePointsPerLevels/attributePointsAmount: "gain N attribute
//    points every Xth level" — the GM assigns each earned point to a
//    specific attribute on the Creature Category item itself (see
//    data/item-creature-category.mjs's attributePointAllocations),
//    which then feeds that attribute's total/mod exactly like a racial
//    adjustment (LastArcActor#_prepareCharacterData). 0 means no points
//    of this kind.
//  - hpPerLevel(vitMod)/mpPerLevel(mndMod): when set, these REPLACE the
//    normal per-class hitDie/manaDie formula entirely
//    (LastArcActor#_prepareCharacterData) — HP/MP max becomes
//    hpPerLevel/mpPerLevel(attribute modifier) × character level, same
//    as a Class item's own hitDie.start+perLevel/manaDie.start+perLevel
//    would otherwise sum to. miscMax/technick bonuses still apply on top
//    either way. null means no override; HP/MP work as they do for
//    anyone else (i.e. off the actor's Class items).
//  - initiativeDie: replaces the primary Class item's own initiativeDie
//    (still steppable by Improved Initiative like any other Initiative
//    die). null/undefined means no override.
//  - noHeroPoints: Beasts "do not gain hero points" — suppresses the
//    normal level-based Hero Point formula entirely, leaving only
//    whatever's entered in the manual misc field as a GM override/escape
//    hatch (never hard-zeroed).
//  - classSkills/classSkillsAdd: which Skills/Weapon Skills this
//    actor's Trained/Proficient checkbox is mechanically effective for
//    (Chapter 16's "class skills" restriction) — see
//    helpers/creature-category.mjs#resolveClassSkills. "beast" resolves
//    to LAST_ARC.beastClassSkills (the default for every category that
//    doesn't override it); "nonheroic" resolves to
//    LAST_ARC.nonheroicClassSkills (Beastkin/Giant); "all" lifts the
//    restriction entirely (Celestial). classSkillsAdd unions in extra
//    keys on top of whichever base list applies (e.g. Elemental/Fae/
//    Infernal additionally treating Spellcraft as a class skill).
//  - cannotBeProne: Elementals "cannot be knocked prone" — checked by
//    helpers/status-immunity.mjs's isImmuneToStatus alongside the
//    ordinary per-status immunity checkboxes.
//  - proficientWithEquipped: "proficient with all equipment they
//    equip" — every weapon/armour category this actor has an equipped
//    item in effectively counts as proficient regardless of the manual
//    checkbox (see effectiveProficient in _prepareCharacterData).
//  - destroyedNoCorpse/destroyedTrigger: shows a reminder badge near
//    HP/the Break Gauge once destroyedTrigger's condition is met,
//    quoting the "destroyed, no corpse" rule — purely a GM reminder,
//    same as this system's other death/dying handling (nothing is
//    forced: no auto-defeated state, no deletion). destroyedTrigger is
//    "hpOrGauge" (0 HP OR the bottom of the Break Gauge — the default,
//    and every category's own wording except Construct's) or "hpOnly"
//    (Constructs are "immediately destroyed when reduced to 0 HP",
//    without the Break Gauge alternative the other categories get).
//  - noTalents/noStartingTechnicks: Beasts get neither — kept here only
//    as a documented reminder, since nothing in this system auto-grants
//    either in the first place (both are always a manual GM/player
//    item-drop), so there's nothing to suppress in code.
LAST_ARC.creatureCategoryBenefitDefaults = {
  hpPerLevel: null,
  initiativeDie: null,
  noHeroPoints: false,
  attributePointsPerLevels: 0,
  attributePointsAmount: 0,
  mpPerLevel: null,
  classSkills: null,
  classSkillsAdd: [],
  cannotBeProne: false,
  proficientWithEquipped: false,
  destroyedNoCorpse: false,
  destroyedTrigger: "hpOrGauge",
  noTalents: false,
  noStartingTechnicks: false
};

// The Beast baseline itself (Chapter 16, p.277): "Beasts gain 5+Vit HP
// each level... Beasts do not gain hero points, talents, or starting
// technicks... Beasts gain 1 attribute point every 4th level... Beasts
// use a d8 for initiative... Beasts are trained in the following class
// skills: ...". Every category below is layered on top of this, per the
// book's own "progresses as a beast, however..." phrasing for each.
LAST_ARC.beastCreatureCategoryBenefitDefaults = {
  ...LAST_ARC.creatureCategoryBenefitDefaults,
  hpPerLevel: vitMod => 5 + vitMod,
  initiativeDie: "d8",
  noHeroPoints: true,
  attributePointsPerLevels: 4,
  attributePointsAmount: 1,
  classSkills: "beast",
  noTalents: true,
  noStartingTechnicks: true
};

LAST_ARC.creatureCategoryBenefits = {
  // beast: no entry — the baseline above already has zero deltas of its
  // own, exactly matching "Beasts progress as beasts."
  beastkin: {
    // "Beastkin progress as beasts. However, they have the class skills
    // of a nonheroic character." (p.227)
    classSkills: "nonheroic"
  },
  celestial: {
    // "Celestials progress as beasts. However, they gain an amount of
    // MP equal to 3+ Mnd (minimum 1) at each level and always treat all
    // skills as class skills. Additionally, celestials are always
    // proficient with equipment they have equipped. When reduced to 0
    // HP or moved to the bottom of the Break Gauge, celestials are
    // destroyed, leaving no corpse behind." (p.232)
    mpPerLevel: mndMod => Math.max(1, mndMod + 3),
    classSkills: "all",
    proficientWithEquipped: true,
    destroyedNoCorpse: true
  },
  construct: {
    // "Constructs progress as beasts. However, they are not living
    // creatures and thus do not heal from potions. Additionally,
    // constructs are immediately destroyed when reduced to 0 HP,
    // leaving no corpse behind." (p.233) — the "not living"/no-potion-
    // healing half is handled by helpers/creature-category.mjs's
    // isLivingCreature (LAST_ARC.nonLivingCreatureCategories); this
    // system has no automated potion-drinking flow to gate in the first
    // place (a potion's HP restoration is always a manual GM/player
    // call, same as any other healing entered by hand), so there's
    // nothing further to enforce here beyond the destroyed-badge trigger.
    destroyedNoCorpse: true,
    destroyedTrigger: "hpOnly"
  },
  dragon: {
    // "Dragons progress as beasts, however, they gain 2 attribute
    // increases at every 4th level, as normal, and gain an amount of MP
    // equal to 3+Mnd at each level." (p.237)
    attributePointsPerLevels: 4,
    attributePointsAmount: 2,
    mpPerLevel: mndMod => mndMod + 3
  },
  elemental: {
    // "Elementals progress as beasts. However, they gain an amount of
    // MP equal to 3+ Mnd (minimum 1) at each level and always treat
    // Spellcraft as a class skill. Additionally, elementals cannot be
    // knocked prone. Lastly, when reduced to 0 HP or the bottom of the
    // Break Gauge, elementals are destroyed, leaving no corpse behind."
    // (p.239)
    mpPerLevel: mndMod => Math.max(1, mndMod + 3),
    classSkillsAdd: ["spellcraft"],
    cannotBeProne: true,
    destroyedNoCorpse: true
  },
  fae: {
    // "Fae progress as beasts. However, they gain an amount of MP equal
    // to 3+Mnd at each level and always treat Spellcraft as a class
    // skill." (p.244) — no "(minimum 1)" floor in this category's own
    // wording, unlike Celestial/Elemental/Infernal.
    mpPerLevel: mndMod => mndMod + 3,
    classSkillsAdd: ["spellcraft"]
  },
  giant: {
    // "Giants progress as beasts. However, they have the class skills
    // of a nonheroic character and gain 2 attribute points every 4th
    // level, as normal." (p.248)
    classSkills: "nonheroic",
    attributePointsPerLevels: 4,
    attributePointsAmount: 2
  },
  infernal: {
    // "Infernals progress as beasts. However, they gain an amount of MP
    // equal to 3 + Mnd (minimum 1), at each level and always treat
    // Spellcraft as a class skill. Additionally, when reduced to 0 HP
    // or moved to the bottom of the Break Gauge, infernals are
    // destroyed, leaving no corpse behind." (p.251)
    mpPerLevel: mndMod => Math.max(1, mndMod + 3),
    classSkillsAdd: ["spellcraft"],
    destroyedNoCorpse: true
  },
  undead: {
    // "Undead progress as beasts. However, they are not living
    // creatures and therefore do not heal from potions. Undead are
    // immediately destroyed when reduced to 0 HP or the bottom of the
    // Break Gauge, leaving no corpse behind. Undead are treated as
    // proficient in any gear they equip." (p.254) — see Construct above
    // for why the not-living/no-potion-healing half needs no further
    // code beyond isLivingCreature.
    destroyedNoCorpse: true,
    proficientWithEquipped: true
  }
};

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
  "blinded", "charmed", "confused", "cursedAgony", "cursedExhaustion", "cursedMisfortune",
  "cursedWithering", "cursedDim", "cursedDoom", "diseased", "drenched", "oiled",
  "paralysed", "petrified", "silenced", "asleep", "slowed", "toad", "zombified",
  "poison",
  // Afflictions (Chapter 15): liches, and anyone whose curse has become
  // the full affliction, are immune to both curses.
  "cursedLycanthropy", "cursedVampyrism"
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
  charmed: "LASTARC.ConditionCharmed",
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
  poison: "LASTARC.RecurringKindPoison",
  cursedLycanthropy: "LASTARC.ConditionCurseLycanthropy",
  cursedVampyrism: "LASTARC.ConditionCurseVampyrism"
};

/* -------------------------------------------- */
/* Chapter 11: Airships (naval/vehicle combat)   */
/* -------------------------------------------- */

// Vessel Sizes (Chapter 11, p.173): a vehicle's size sets the modifier
// applied to its own Ref Defence (LastArcVehicleSheet stores the total
// directly rather than deriving it — vehicles have no Attributes to
// derive from — but this table drives both the "Attacking Single
// Targets" size-difference attack penalty in rollArtilleryAttack and
// the Ram/Collision Damage dice below) and to Pilot checks made while
// piloting it (a GM/table reminder — this system's Pilot check roll
// isn't itself automated, same as every other Skill check). Only these
// three sizes have printed vessel stats; a GM homebrewing anything
// smaller/bigger can still pick any of the nine standard sizes.
LAST_ARC.vesselSizes = {
  huge: { label: "LASTARC.SizeHuge", refDefenceModifier: -2, collisionDamage: "10d6", stealthModifier: -10 },
  gargantuan: { label: "LASTARC.SizeGargantuan", refDefenceModifier: -5, collisionDamage: "15d6", stealthModifier: -15 },
  colossal: { label: "LASTARC.SizeColossal", refDefenceModifier: -10, collisionDamage: "20d6", stealthModifier: -20 }
};

// Crew Quality (Chapter 11, p.174): lets a GM run naval battles without
// a full NPC statblock for every gunner — picking a tier applies these
// flat modifiers to the vehicle's own Attack/Damage rolls (see
// dice.mjs's rollArtilleryAttack) and Skill/CR are GM-facing reminders
// (Pilot checks made for the vessel, and the vessel's effective CR
// adjustment) with no further automation hook in this system.
LAST_ARC.crewQuality = {
  untrained: { label: "LASTARC.CrewQualityUntrained", attack: 0, damage: 0, skill: 0, cr: -1 },
  standard: { label: "LASTARC.CrewQualityStandard", attack: 5, damage: 2, skill: 5, cr: 0 },
  skilled: { label: "LASTARC.CrewQualitySkilled", attack: 10, damage: 4, skill: 10, cr: 1 },
  expert: { label: "LASTARC.CrewQualityExpert", attack: 15, damage: 6, skill: 15, cr: 2 },
  master: { label: "LASTARC.CrewQualityMaster", attack: 20, damage: 8, skill: 20, cr: 4 }
};

// Airship Artillery (Chapter 11, p.174-175): the book's five named
// pieces, each with a fixed damage type/capacity/special rule and its
// own naval-scale range increment (reference only — this system has no
// grid/range engine anywhere else either, so ranges are shown on the
// item sheet purely for the GM to eyeball). "custom" lets a GM enter a
// homebrew piece without following any of these presets.
LAST_ARC.artilleryTypes = {
  custom: { label: "LASTARC.ArtilleryCustom", range: null },
  bombard: { label: "LASTARC.ArtilleryBombard", range: "0-1 / 2 / 3-4 / 5-8" },
  carronade: { label: "LASTARC.ArtilleryCarronade", range: "0-2 / 3-4 / 5-10 / 11-20" },
  culverin: { label: "LASTARC.ArtilleryCulverin", range: "0-3 / 4-6 / 7-15 / 16-30" },
  gatlingGun: { label: "LASTARC.ArtilleryGatlingGun", range: "0-2 / 3-4 / 5-10 / 11-20" },
  swivelGun: { label: "LASTARC.ArtillerySwivelGun", range: "0-1 / 2 / 3-5 / 6-10" }
};

LAST_ARC.artilleryFacing = {
  forward: "LASTARC.ArtilleryFacingForward",
  port: "LASTARC.ArtilleryFacingPort",
  starboard: "LASTARC.ArtilleryFacingStarboard"
};

// Movement type shown next to a vehicle's Speed (Chapter 11 statblocks
// print either "Fly N squares (hover)" for airships or a bare "N
// squares" for surface vessels — "sail" covers any non-flying vessel,
// naval or otherwise).
LAST_ARC.vehicleMovementTypes = {
  fly: "LASTARC.VehicleMovementFly",
  sail: "LASTARC.VehicleMovementSail"
};

// Nonheroic characters (Chapter 15, p.249): the townsfolk, guards and
// labourers of the world. 3 + Vit HP a level, no MP, d10 initiative, no
// talents or hero points, and their levels don't add to Defences (see
// LastArcActor#_prepareCharacterData). The sheets' "Add Nonheroic Class"
// button and create-starter-classes.js both build the class from this.
LAST_ARC.nonheroicClass = {
  name: "Nonheroic",
  page: 249,
  hitDie: { start: 3, perLevel: 3 },
  manaDie: { start: 0, perLevel: 0 },
  initiativeDie: "d10",
  defenceBonus: { reflex: 0, fortitude: 0, will: 0 },
  trainedSkills: 4,
  classSkills: "1-Handed, 2-Handed, Acrobatics, Alchemy, Athletics, Deception, Disable, Light Weapon, Lore (taken individually), Medicine, Perception, Perform (taken individually), Persuasion, Pilot, Ranged, Ride, Smithing, Stealth, Survival, Unarmed",
  startingTechnicks: [
    "Armour Proficiency (light)", "Armour Proficiency (heavy)", "Shield Proficiency", "Skill Focus", "Skill Training",
    "Weapon Proficiency (axes)", "Weapon Proficiency (bludgeons)", "Weapon Proficiency (bows)", "Weapon Proficiency (crossbows)",
    "Weapon Proficiency (knives)", "Weapon Proficiency (polearms)", "Weapon Proficiency (swords)"
  ]
};
