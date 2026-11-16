/**
 * Aeons (Rules Cyclopedia, Chapter 13, p.217-235) — the numbers each of
 * the 8 summonable Aeons needs to be built as a live "beast" Actor at a
 * given Summoner class level. This is DATA ONLY (stat rows, spell/
 * technick names by level, affinities, ultimate parameters); no rules
 * prose is reproduced here beyond short labels. The summon workflow
 * that consumes it lives in helpers/summoning.mjs.
 *
 * Stat rows are indexed by Summoner CLASS level (1-10), exactly as the
 * book's per-Aeon tables are, in this column order:
 *   [hp, mp, attack, damageBonus, ref, refFlatFooted, fort, will, dr,
 *    perception, spellcraft, unarmed]
 * The summon workflow calibrates the generated Actor's misc fields so
 * every derived total on its sheet lands on these printed numbers (see
 * calibrateAeonActor in summoning.mjs), rather than trusting a formula
 * replica to reproduce them.
 *
 * Shared Aeon rules (p.218): MP cost to summon = 5 x Summoner class
 * level; immune to confusion, curses, death effects, disease, fear,
 * mind effects, paralysis, poison, silence, sleep, stuns, and toad;
 * the ultimate unsummons the Aeon after use; one summoned at a time.
 */

export const AEON_STAT_COLUMNS = ["hp", "mp", "attack", "damageBonus", "ref", "refFlatFooted", "fort", "will", "dr", "perception", "spellcraft", "unarmed"];

// The book's Aeon-wide immunity list, mapped onto this system's
// LAST_ARC.statusImmunityIds. Death effects/fear/mind effects/stuns have
// no status id of their own in this system yet, so they're carried as
// "other immunities" text instead (statusImmunitiesOther).
export const AEON_STATUS_IMMUNITIES = [
  "confused", "cursedAgony", "cursedExhaustion", "cursedMisfortune", "cursedWithering",
  "cursedDim", "cursedDoom", "diseased", "paralysed", "poison", "silenced", "asleep", "toad"
];
export const AEON_OTHER_IMMUNITIES = "Death effects, fear effects, mind effects, stuns";

// Size items used when the world has no "size" Item of that key yet
// (macros/create-size-items.js normally provides them) — the same
// numbers that macro writes, limited to the three sizes Aeons use.
export const AEON_FALLBACK_SIZES = {
  medium: { name: "Medium", grappleModifier: 0, breakThresholdBonus: 0, str: 0, agi: 0, vit: 0, reflex: 0, stealth: 0 },
  large: { name: "Large", grappleModifier: 5, breakThresholdBonus: 5, str: 8, agi: -2, vit: 8, reflex: -1, stealth: -5 },
  huge: { name: "Huge", grappleModifier: 10, breakThresholdBonus: 10, str: 16, agi: -4, vit: 16, reflex: -2, stealth: -10 }
};

// Spell names an Aeon entry uses that differ from the spell catalog's
// own item name (macros/create-magic-macro.js).
export const AEON_SPELL_ALIASES = {
  Levitate: "Levitation"
};

// Ultimate damage dice by Summoner class level (every damaging ultimate
// uses the same 6d6 / 8d6 at 6th / 10d6 at 10th progression, + class level).
export function ultimateDiceForLevel(classLevel) {
  if (classLevel >= 10) return 10;
  if (classLevel >= 6) return 8;
  return 6;
}

// Astral Conduit (Summoner, p.210): one extra summon per day at 2nd
// level, +1 more at every even level after (5 at 10th).
export function astralConduitUses(classLevel) {
  return Math.max(0, Math.floor(classLevel / 2));
}

// Duration (Summon Aeon, p.210): 5 + the summoner's Mnd modifier turns.
export function aeonDurationTurns(summoner) {
  return Math.max(1, 5 + (summoner?.system?.attributes?.mnd?.mod ?? 0));
}

export function aeonMpCost(classLevel) {
  return 5 * classLevel;
}

/**
 * Companions and Summons table (Chapter 16, p.277): the highest creature
 * level a character of a given level may summon/keep as a companion.
 * Used by Summon Elemental (non-Aeon elementals).
 */
export const COMPANION_LEVEL_BY_CHARACTER_LEVEL = [
  null, 2, 3, 3, 4, 5, 6, 6, 7, 8, 9, 9, 10, 11, 12, 12, 13, 14, 15, 15, 16
];
export function maxCompanionLevel(characterLevel) {
  const lvl = Math.max(1, Math.min(20, characterLevel || 1));
  return COMPANION_LEVEL_BY_CHARACTER_LEVEL[lvl];
}

/**
 * The 8 Aeons. Field notes:
 *  - affinity: the Aeon's elemental affinity (a LAST_ARC.damageTypes key)
 *    — also what the Summoner's Lathi changes its damage type to.
 *  - damageAffinities: per-damage-type overrides for the Aeon's actor.
 *  - spellDieUpgrade: {school, damageType} — that school's spells dealing
 *    that damage type roll d8s instead of d6s when this Aeon casts them.
 *  - extraStatusImmunities: on top of AEON_STATUS_IMMUNITIES.
 *  - attack: the Aeon's natural attack. `count` > 1 means that many
 *    separate attacks (the book's "(x2)"), not one combined damage roll.
 *  - spells/technicks: { level: [names] } — gained at that Summoner
 *    class level and kept from then on. Technicks with a "(...)" suffix
 *    are matched to the catalog's base item (e.g. "Skill Focus") and
 *    renamed on the Aeon so the sheet shows which skill/weapon it's for.
 *  - ultimate: { name, defence, damageType | statuses, origin }. Every
 *    ultimate targets all enemies within 6 squares.
 *  - abilities: short reference labels for Aeon-specific traits that
 *    stay table-adjudicated (posted on the Aeon's sheet as action items).
 */
export const AEONS = {
  sirius: {
    name: "Sirius",
    title: "The Raging Flame",
    idol: "Idol of Flames",
    availability: "uncommon",
    page: 220,
    affinity: "fire",
    size: "large",
    reach: 2,
    speed: { land: 8, fly: 0, swim: 0 },
    hover: true,
    damageAffinities: { fire: "immune", ice: "weak" },
    spellDieUpgrade: { school: "red", damageType: "fire" },
    extraStatusImmunities: [],
    attack: { name: "Strike", attackType: "slam", dice: "2d12", damageType: "bludgeoning", count: 1 },
    spells: { 1: ["Ember", "Scorching Strike"], 2: ["Flamethrower"], 4: ["Fireball"], 6: ["Firestorm"], 8: ["Inferno"] },
    technicks: {
      1: ["Arcane Study", "Weapon Proficiency (bludgeons)", "Skill Focus (1-handed)", "Skill Focus (spellcraft)"],
      3: ["Defence Up"], 5: ["HP Up"], 7: ["MP Up"], 9: ["Threshold Up"]
    },
    ultimate: { name: "Pyroclasm", defence: "reflex", damageType: "fire" },
    abilities: [
      { name: "Immolator", summary: "Immune to fire, weak to cold; red magick fire spells roll d8s instead of d6s (applied automatically)." }
    ],
    stats: [
      [105, 63, 22, 12, 23, 16, 27, 23, 5, 14, 19, 12],
      [120, 72, 23, 13, 24, 17, 28, 24, 10, 15, 20, 13],
      [135, 81, 23, 13, 26, 19, 30, 26, 10, 15, 20, 13],
      [150, 90, 24, 14, 27, 20, 31, 27, 10, 16, 21, 14],
      [181, 99, 24, 14, 28, 21, 32, 28, 10, 16, 21, 14],
      [197, 108, 25, 15, 29, 22, 33, 29, 15, 17, 22, 15],
      [213, 135, 25, 15, 30, 23, 34, 30, 15, 17, 22, 15],
      [229, 145, 26, 16, 31, 24, 35, 31, 15, 18, 23, 16],
      [245, 155, 26, 16, 32, 25, 36, 32, 15, 18, 23, 16],
      [261, 165, 27, 17, 33, 26, 37, 33, 15, 19, 24, 17]
    ]
  },

  altair: {
    name: "Altair",
    title: "The Wreckager",
    idol: "Idol of Storms",
    availability: "uncommon",
    page: 222,
    affinity: "lightning",
    size: "large",
    reach: 2,
    speed: { land: 4, fly: 12, swim: 12 },
    hover: true,
    damageAffinities: { lightning: "immune" },
    spellDieUpgrade: { school: "red", damageType: "lightning" },
    extraStatusImmunities: [],
    attack: { name: "Bite", attackType: "bite", dice: "1d8", damageType: "piercing", count: 1 },
    spells: { 1: ["Shock", "Galvanic Strike"], 2: ["Chain Lightning"], 4: ["Lightning Bolt"], 6: ["Thunderstorm"], 8: ["Ark Blast"] },
    technicks: {
      1: ["Arcane Study", "Agile Manoeuvres", "Skill Focus (unarmed)", "Skill Focus (spellcraft)"],
      3: ["Defence Up"], 5: ["HP Up"], 7: ["MP Up"], 9: ["Weapon Finesse"]
    },
    ultimate: { name: "Maelstrom", defence: "reflex", damageType: "lightning" },
    abilities: [
      { name: "Discharge", summary: "Immune to electric; red magick electric spells roll d8s instead of d6s (applied automatically)." },
      { name: "Pharyngeal Jaw", summary: "Bite combos on a natural 17-20, and each exploding bite die adds 2 dice instead of 1 (adjudicate at the table)." }
    ],
    stats: [
      [98, 63, 22, 10, 25, 16, 26, 23, 5, 14, 19, 22],
      [112, 72, 23, 11, 26, 17, 27, 24, 10, 15, 20, 23],
      [126, 81, 23, 11, 28, 19, 29, 26, 10, 15, 20, 23],
      [140, 90, 24, 12, 29, 20, 30, 27, 10, 16, 21, 24],
      [170, 99, 24, 12, 30, 21, 31, 28, 10, 16, 21, 24],
      [185, 108, 25, 13, 31, 22, 32, 29, 15, 17, 22, 25],
      [200, 135, 25, 13, 32, 23, 33, 30, 15, 17, 22, 25],
      [215, 145, 26, 14, 33, 24, 34, 31, 15, 18, 23, 26],
      [230, 155, 26, 16, 34, 25, 35, 32, 15, 18, 23, 26],
      [245, 165, 27, 17, 35, 26, 36, 33, 15, 19, 24, 27]
    ]
  },

  arcturus: {
    name: "Arcturus",
    title: "The Dread",
    idol: "Idol of Frost",
    availability: "uncommon",
    page: 224,
    affinity: "ice",
    size: "large",
    reach: 3,
    speed: { land: 10, fly: 0, swim: 0 },
    hover: true,
    damageAffinities: { ice: "immune", fire: "weak" },
    spellDieUpgrade: { school: "red", damageType: "ice" },
    extraStatusImmunities: [],
    attack: { name: "Strike", attackType: "gore", dice: "2d10", damageType: "piercing", count: 1 },
    spells: { 1: ["Icicle", "Gelid Strike"], 2: ["Frost Wave"], 4: ["Ice Blast"], 6: ["Blizzard"], 8: ["Whiteout"] },
    technicks: {
      1: ["Arcane Study", "Weapon Proficiency (polearms)", "Skill Focus (2-handed)", "Skill Focus (spellcraft)"],
      3: ["Defence Up"], 5: ["HP Up"], 7: ["MP Up"], 9: ["Threshold Up"]
    },
    ultimate: { name: "Avalanche", defence: "reflex", damageType: "ice" },
    abilities: [
      { name: "Hoarfrost", summary: "Immune to cold, weak to fire; red magick cold spells roll d8s instead of d6s (applied automatically)." }
    ],
    stats: [
      [91, 63, 21, 14, 25, 16, 25, 23, 5, 14, 19, 11],
      [104, 72, 22, 15, 26, 17, 26, 24, 10, 15, 20, 12],
      [117, 81, 22, 15, 28, 19, 28, 26, 10, 15, 20, 12],
      [130, 90, 23, 16, 29, 20, 29, 27, 10, 16, 21, 13],
      [159, 99, 23, 16, 30, 21, 30, 28, 10, 16, 21, 13],
      [173, 108, 24, 17, 31, 22, 31, 29, 15, 17, 22, 14],
      [187, 135, 24, 17, 32, 23, 32, 30, 15, 17, 22, 14],
      [201, 145, 25, 18, 33, 24, 33, 31, 15, 18, 23, 15],
      [215, 155, 25, 18, 34, 25, 34, 32, 15, 18, 23, 15],
      [229, 165, 26, 19, 35, 26, 35, 33, 15, 19, 24, 16]
    ]
  },

  pleiades: {
    name: "Pleiades",
    title: "The Fae Sisters",
    idol: "Idol of Trees",
    availability: "rare",
    page: 226,
    affinity: "piercing",
    size: "medium",
    reach: 1,
    speed: { land: 6, fly: 0, swim: 0 },
    hover: true,
    // Multi-Summon: the Maiden and the Pythoness are two unlinked tokens
    // of one Actor, each carrying its own weakness in its token delta.
    // Their HP and MP are mirrored between the two (syncSharedPool), so
    // they behave as a single shared pool.
    multiSummon: [
      { name: "Maiden", damageAffinities: { dark: "weak" } },
      { name: "Pythoness", damageAffinities: { fire: "weak" } }
    ],
    damageAffinities: { light: "resistant" },
    spellDieUpgrade: { school: "green", damageType: "piercing" },
    extraStatusImmunities: [],
    attack: { name: "Sting", attackType: "sting", dice: "1d4", damageType: "piercing", count: 1 },
    // "(Maiden)"/"(Pythoness)" are display suffixes only — the spell is
    // matched by its base name.
    spells: {
      1: ["Cure (Maiden)", "Cleanse (Maiden)", "Entangle (Pythoness)"],
      2: ["Revive (Maiden)"],
      4: ["Regen (Maiden)", "Overgrowth (Pythoness)"],
      6: ["Mend (Maiden)"],
      8: ["Curatio (Maiden)", "Succession (Pythoness)"]
    },
    technicks: {
      1: ["Arcane Study", "Agile Manoeuvres", "Skill Focus (unarmed)", "Skill Focus (spellcraft)"],
      3: ["Defence Up"], 5: ["HP Up"], 7: ["MP Up"], 9: ["Weapon Finesse"]
    },
    ultimate: { name: "Genesis", defence: "reflex", damageType: "piercing", origin: "Pythoness" },
    abilities: [
      { name: "Duality", summary: "Resistant to holy (applied automatically). The Maiden is weak to dark and the Pythoness weak to fire (each applied automatically to its own token). Green magick piercing spells roll d8s instead of d6s (applied automatically)." },
      { name: "Swarm Attack", summary: "The sting targets every enemy in a 4-square cone; a target occupying more than one square in the area takes +1 die of damage. Area effect." },
      { name: "Multi-Summon", summary: "Summons the Maiden and the Pythoness as two tokens sharing one HP/MP pool. Commanding Pleiades gives both sisters a full turn." }
    ],
    stats: [
      [77, 91, 19, 8, 23, 17, 23, 27, 5, 18, 23, 19],
      [88, 104, 20, 9, 24, 18, 24, 28, 10, 19, 24, 20],
      [99, 117, 20, 9, 26, 20, 26, 30, 10, 19, 24, 20],
      [110, 130, 21, 10, 27, 21, 27, 31, 10, 20, 25, 21],
      [137, 143, 21, 10, 28, 22, 28, 32, 10, 20, 25, 21],
      [149, 156, 22, 11, 29, 23, 29, 33, 15, 21, 26, 22],
      [161, 187, 22, 11, 30, 24, 30, 34, 15, 21, 26, 22],
      [173, 201, 23, 12, 31, 25, 31, 35, 15, 22, 27, 23],
      [185, 215, 23, 13, 32, 26, 32, 36, 15, 22, 27, 23],
      [197, 229, 24, 14, 33, 27, 33, 37, 15, 23, 28, 24]
    ]
  },

  alioth: {
    name: "Alioth",
    title: "The Guiding Wind",
    idol: "Idol of Winds",
    availability: "rare",
    page: 228,
    affinity: "slashing",
    size: "large",
    reach: 2,
    speed: { land: 6, fly: 10, swim: 0 },
    hover: true,
    damageAffinities: { lightning: "resistant", ice: "weak" },
    spellDieUpgrade: { school: "green", damageType: "slashing" },
    extraStatusImmunities: [],
    attack: { name: "Claw", attackType: "claw", dice: "1d6", damageType: "slashing", count: 2 },
    spells: { 1: ["Wind Slash", "Ward"], 2: ["Tempest"], 4: ["Healing Wind", "Whirlwind"], 6: ["Barrier"], 8: ["Windburst"] },
    technicks: {
      1: ["Arcane Study", "Agile Manoeuvres", "Skill Focus (unarmed)", "Skill Focus (spellcraft)"],
      3: ["Precise Shot"], 5: ["Weapon Finesse"], 7: ["Defence Up"], 9: ["HP Up"]
    },
    ultimate: { name: "Cyclone", defence: "reflex", damageType: "slashing" },
    abilities: [
      { name: "Windstorm", summary: "Resistant to electric, weak to cold; green magick slashing spells roll d8s instead of d6s (applied automatically)." },
      { name: "Razor Gale", summary: "As a primary action, one claw attack made as if with a thrown weapon, with +1 die of damage (adjudicate range at the table)." }
    ],
    stats: [
      [91, 70, 25, 10, 28, 16, 25, 24, 5, 15, 20, 25],
      [104, 80, 26, 11, 29, 17, 26, 25, 10, 16, 21, 26],
      [117, 90, 26, 11, 30, 18, 27, 26, 10, 16, 21, 26],
      [130, 100, 27, 12, 31, 19, 28, 27, 10, 17, 22, 27],
      [143, 110, 27, 17, 32, 20, 29, 28, 10, 17, 22, 27],
      [156, 120, 28, 18, 33, 21, 30, 29, 15, 18, 23, 28],
      [169, 130, 28, 18, 35, 23, 32, 31, 15, 18, 23, 28],
      [182, 140, 29, 19, 36, 24, 33, 32, 15, 19, 24, 29],
      [215, 150, 29, 19, 37, 25, 34, 33, 15, 19, 24, 29],
      [229, 160, 30, 20, 38, 26, 35, 34, 15, 20, 25, 30]
    ]
  },

  rasalas: {
    name: "Rasalas",
    title: "Wanderer of the Sands",
    idol: "Idol of Stones",
    // Earth Shield.
    defenceBonuses: [{ value: 5, defences: ["reflex"], vs: ["ranged", "spell"] }],
    availability: "rare",
    page: 230,
    affinity: "bludgeoning",
    size: "large",
    reach: 2,
    speed: { land: 8, fly: 8, swim: 0 },
    hover: true,
    damageAffinities: { lightning: "immune" },
    spellDieUpgrade: { school: "green", damageType: "bludgeoning" },
    extraStatusImmunities: [],
    attack: { name: "Strike", attackType: "slam", dice: "2d10", damageType: "bludgeoning", count: 1 },
    spells: { 1: ["Boulder", "Protect"], 2: ["Shockwave"], 4: ["Faith", "Quake"], 6: ["Shell"], 8: ["Cataclysm"] },
    technicks: {
      1: ["Arcane Study", "Weapon Proficiency (bludgeons)", "Skill Focus (1-handed)", "Skill Focus (spellcraft)"],
      3: ["Defence Up"], 5: ["HP Up"], 7: ["MP Up"], 9: ["Threshold Up"]
    },
    ultimate: { name: "Landslide", defence: "reflex", damageType: "bludgeoning" },
    abilities: [
      { name: "Earthen", summary: "Immune to electric; green magick blunt spells roll d8s instead of d6s (applied automatically)." },
      { name: "Earth Shield", summary: "+5 Ref Defence against ranged attacks and spells (applied automatically)." }
    ],
    stats: [
      [84, 91, 23, 13, 24, 16, 24, 27, 5, 18, 23, 23],
      [96, 104, 24, 14, 25, 17, 25, 28, 10, 19, 24, 24],
      [108, 117, 24, 14, 27, 19, 27, 30, 10, 19, 24, 24],
      [120, 130, 25, 15, 28, 20, 28, 31, 10, 20, 25, 25],
      [148, 143, 25, 15, 29, 21, 29, 32, 10, 20, 25, 25],
      [161, 156, 26, 16, 30, 22, 30, 33, 15, 21, 26, 26],
      [174, 187, 26, 16, 31, 23, 31, 34, 15, 21, 26, 26],
      [187, 201, 27, 17, 32, 24, 32, 35, 15, 22, 27, 27],
      [200, 215, 27, 17, 33, 25, 33, 36, 15, 22, 27, 27],
      [213, 229, 28, 18, 34, 26, 34, 37, 15, 23, 28, 28]
    ]
  },

  betelgeuse: {
    name: "Betelgeuse",
    title: "The Great Pox",
    idol: "Idol of Plagues",
    availability: "exotic",
    page: 232,
    affinity: "dark",
    size: "large",
    reach: 2,
    speed: { land: 6, fly: 0, swim: 0 },
    hover: false,
    damageAffinities: { dark: "resistant", light: "weak" },
    spellDieUpgrade: null,
    extraStatusImmunities: ["blinded", "slowed", "zombified"],
    attack: { name: "Strike", attackType: "slam", dice: "1d6", damageType: "bludgeoning", count: 2 },
    spells: { 1: ["Torpor", "Infest"], 2: ["Mire"], 4: ["Sap"], 6: ["Corrode"], 8: ["Expiry"] },
    technicks: {
      1: ["Arcane Study", "Pin", "Skill Focus (unarmed)", "Skill Focus (spellcraft)"],
      3: ["Defence Up"], 5: ["HP Up"], 7: ["MP Up"], 9: ["Threshold Up"]
    },
    // Cesspool deals no damage — it inflicts conditions on every enemy
    // whose Fort Defence the attack beats. Thresholds are Summoner class
    // levels. "Poisoned (death fog)" is applied as the Death Fog poison's
    // recurring effect when that gear item exists in the world.
    ultimate: {
      name: "Cesspool",
      defence: "fortitude",
      damageType: null,
      statuses: { 1: ["slowed", "diseased", "blinded"], 6: ["silenced"], 10: ["paralysed"] },
      poison: "Death Fog"
    },
    abilities: [
      { name: "Corpulent", summary: "Immune to blind, slow, and zombify; resistant to dark, weak to holy (applied automatically)." },
      { name: "Gnawxious Bite", summary: "When using Pin, a free bite (1d8 piercing instead of 1d6 blunt) with a chance to poison with deadly nightshade: 50%, 75% at 2nd, automatic at 6th." }
    ],
    stats: [
      [133, 63, 20, 10, 18, 16, 31, 23, 5, 14, 19, 20],
      [152, 72, 21, 11, 19, 17, 32, 24, 10, 15, 20, 21],
      [171, 81, 21, 11, 21, 19, 34, 26, 10, 15, 20, 21],
      [190, 90, 22, 12, 22, 20, 35, 27, 10, 16, 21, 22],
      [225, 99, 22, 12, 23, 21, 36, 28, 10, 16, 21, 22],
      [245, 108, 23, 13, 24, 22, 37, 29, 15, 17, 22, 23],
      [265, 135, 23, 13, 25, 23, 38, 30, 15, 17, 22, 23],
      [285, 145, 24, 14, 26, 24, 39, 31, 15, 18, 23, 24],
      [305, 155, 24, 14, 27, 25, 40, 32, 15, 18, 23, 24],
      [325, 165, 25, 15, 28, 26, 41, 33, 15, 19, 24, 25]
    ]
  },

  fomalhaut: {
    name: "Fomalhaut",
    title: "The Wyrmking",
    idol: "Idol of Dragons",
    // Arcane Supremacy (defences and halved area damage) and Dragonphase.
    defenceBonuses: [{ value: 5, defences: ["reflex", "fortitude", "will"], vs: ["spell"] }],
    halveAreaDamage: true,
    dragonphase: true,
    availability: "exotic",
    page: 234,
    affinity: "light",
    size: "huge",
    reach: 3,
    speed: { land: 6, fly: 12, swim: 0 },
    hover: false,
    damageAffinities: {},
    spellDieUpgrade: null,
    extraStatusImmunities: ["slowed"],
    attack: { name: "Claw", attackType: "claw", dice: "1d8", damageType: "slashing", count: 2 },
    spells: {
      1: ["Fireball", "Lightning Bolt", "Ice Blast"],
      2: ["Dispel", "Gravity"],
      4: ["Firestorm", "Thunderstorm", "Blizzard"],
      6: ["Banish", "Levitate"],
      8: ["Inferno", "Ark Blast", "Whiteout"]
    },
    technicks: {
      1: ["Arcane Study", "Combat Casting", "Skill Focus (unarmed)", "Skill Focus (spellcraft)"],
      3: ["Defence Up"], 5: ["HP Up"], 7: ["MP Up"], 9: ["Threshold Up"]
    },
    ultimate: { name: "Dragonstorm", defence: "reflex", damageType: "unaspected" },
    abilities: [
      { name: "Arcane Supremacy", summary: "+5 to all defences against spells; area effects deal half damage, or none if they fail to beat the defence (applied automatically to spells)." },
      { name: "Dragonphase", summary: "After casting a fire, ice, lightning, earth or wind spell, resistant to that element until casting another spell. Immune to slow. (Both applied automatically.)" }
    ],
    stats: [
      [112, 98, 29, 19, 22, 15, 28, 28, 5, 19, 24, 29],
      [128, 112, 30, 20, 23, 16, 29, 29, 10, 20, 25, 30],
      [144, 126, 30, 20, 25, 18, 31, 31, 10, 20, 25, 30],
      [160, 140, 31, 21, 26, 19, 32, 32, 10, 21, 26, 31],
      [192, 154, 31, 21, 27, 20, 33, 33, 10, 21, 26, 31],
      [209, 168, 32, 22, 28, 21, 34, 34, 15, 22, 27, 32],
      [226, 200, 32, 22, 29, 22, 35, 35, 15, 22, 27, 32],
      [243, 215, 33, 23, 30, 23, 36, 36, 15, 23, 28, 33],
      [260, 230, 33, 23, 31, 24, 37, 37, 15, 23, 28, 33],
      [277, 245, 34, 24, 32, 25, 38, 38, 15, 24, 29, 34]
    ]
  }
};

/**
 * The printed stat row for an Aeon at a Summoner class level (clamped
 * to 1-10), as a named object.
 * @param {string} aeonKey
 * @param {number} classLevel
 * @returns {object|null}
 */
export function getAeonStats(aeonKey, classLevel) {
  const aeon = AEONS[aeonKey];
  if (!aeon) return null;
  const lvl = Math.max(1, Math.min(10, classLevel || 1));
  const row = aeon.stats[lvl - 1];
  return Object.fromEntries(AEON_STAT_COLUMNS.map((col, i) => [col, row[i]]));
}

/**
 * Everything gained up to (and including) a class level, from one of
 * the `{ level: [names] }` maps above.
 */
export function collectByLevel(map, classLevel) {
  return Object.entries(map ?? {})
    .filter(([lvl]) => Number(lvl) <= classLevel)
    .flatMap(([, names]) => names);
}

/** The Aeon definition behind a summoned Aeon actor (or one from the Aeon library), or null. */
export function aeonOf(actor) {
  const key = actor?.getFlag?.(game.system.id, "summoned")?.aeonKey ?? actor?.getFlag?.(game.system.id, "aeon")?.aeonKey;
  return key ? AEONS[key] ?? null : null;
}

/**
 * An Aeon's own Defence bonus against an incoming attack (Earth Shield,
 * Arcane Supremacy): `ranged` for a ranged weapon attack, `spell` for a spell.
 */
export function aeonDefenceBonus(actor, { defence, ranged = false, spell = false }) {
  const aeon = aeonOf(actor);
  if (!aeon?.defenceBonuses) return { value: 0, sources: [] };
  let value = 0;
  for (const b of aeon.defenceBonuses) {
    if (!b.defences.includes(defence)) continue;
    if ((ranged && b.vs.includes("ranged")) || (spell && b.vs.includes("spell"))) value += b.value;
  }
  return { value, sources: value ? [aeon.name] : [] };
}

/** Damage types that trigger Dragonphase. */
export const DRAGONPHASE_TYPES = ["fire", "ice", "lightning", "earth", "wind"];

/** The Aeon key an idol unlocks, from its item name or flag. */
export function aeonKeyForIdol(item) {
  const flagged = item?.getFlag?.(game.system.id, "aeon");
  if (flagged && AEONS[flagged]) return flagged;
  const name = item?.name;
  return Object.entries(AEONS).find(([, a]) => a.idol === name)?.[0] ?? null;
}
