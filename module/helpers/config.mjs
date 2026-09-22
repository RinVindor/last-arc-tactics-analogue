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
    trainedSkills: 6,
    favoured: ["chr", "int"]
  },
  initiate: {
    label: "LASTARC.ClassInitiate",
    hitDie: { start: 18, perLevel: 4 },
    manaDie: { start: 12, perLevel: 3 },
    initiativeDie: "d12",
    defenceBonus: { reflex: 0, fortitude: 1, will: 2 },
    trainedSkills: 4,
    favoured: ["mnd", "int"]
  },
  mage: {
    label: "LASTARC.ClassMage",
    hitDie: { start: 18, perLevel: 4 },
    manaDie: { start: 12, perLevel: 3 },
    initiativeDie: "d12",
    defenceBonus: { reflex: 1, fortitude: 0, will: 2 },
    trainedSkills: 4,
    favoured: ["mnd", "int"]
  },
  ranger: {
    label: "LASTARC.ClassRanger",
    hitDie: { start: 30, perLevel: 6 },
    manaDie: { start: 6, perLevel: 2 },
    initiativeDie: "d8",
    defenceBonus: { reflex: 1, fortitude: 2, will: 0 },
    trainedSkills: 6,
    favoured: ["agi", "str"]
  },
  rogue: {
    label: "LASTARC.ClassRogue",
    hitDie: { start: 24, perLevel: 5 },
    manaDie: { start: 6, perLevel: 2 },
    initiativeDie: "d4",
    defenceBonus: { reflex: 2, fortitude: 1, will: 0 },
    trainedSkills: 8,
    favoured: ["agi", "chr"]
  },
  warrior: {
    label: "LASTARC.ClassWarrior",
    hitDie: { start: 30, perLevel: 6 },
    manaDie: { start: 6, perLevel: 2 },
    initiativeDie: "d10",
    defenceBonus: { reflex: 0, fortitude: 2, will: 1 },
    trainedSkills: 6,
    favoured: ["str", "vit"]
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
