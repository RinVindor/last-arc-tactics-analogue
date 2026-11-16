/**
 * Last Arc: Tactics Analogue — Bestiary Item Library
 * ---------------------------------------------------
 * Creates a full set of world-level items covering every catalog-style
 * entry Chapter 16 (Bestiary) added as its own droppable Item type:
 *
 *  - Temperament (5): Aggressive, Territorial, Defensive, Timid, Helpful
 *  - Creature Category (10): Beasts, Beastkin, Celestials, Constructs,
 *    Dragons, Elementals, Fae, Giants, Infernals, Undead
 *  - Additional Trait (8): Blindsense, Fast Healing, Hover, Incorporeal,
 *    Lifesense, Scent, Tremorsense, Truespeech
 *  - Sense (2): Dark Vision, Low-light Vision (Sense traits, the same
 *    chips the bestiary statblocks carry: dropped on a sheet, they give
 *    the token darkvision or light amplification)
 *  - Natural Attack (5): Bite, Claw, Gore, Slam, Sting (the book's own
 *    named attack types — "None" is skipped, it's just the schema's
 *    unset default and not a real draggable attack)
 *  - Natural Armour (1): a single generic starter template (DR 5, the
 *    level-4 tier default) — the book has no fixed catalog of named
 *    Natural Armour entries the way it does for the others, so this is
 *    just a ready-to-duplicate-and-edit starting point rather than a
 *    real "catalog."
 *
 * None of these need any per-creature configuration to be draggable and
 * useful immediately (Bite/Claw/etc. default to Str-based damage and a
 * count of 1; Blindsense/Lifesense default to a very large detection
 * range, Scent/Tremorsense to their book-printed 30/60 ft) — duplicate
 * and tweak per-beast as needed (e.g. change a Natural Attack's Damage
 * Attribute for a Special Attack, or a Natural Armour copy's DR).
 *
 * Filed into a nested "Bestiary" folder structure in the Items sidebar
 * (Bestiary > Temperaments / Creature Categories / Additional Traits /
 * Natural Attacks / Natural Armour), matching this system's other
 * catalog macros (create-starter-actions.js, create-technicks.js, etc).
 *
 * Safe to re-run: every item is matched by (type, name) first and
 * reused rather than duplicated, and folders are reused if they already
 * exist.
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it. It creates world Items, filed into the
 *     nested Bestiary folder in the Items sidebar, and reports how many
 *     were created/skipped in a chat message and the console (F12).
 *  4. Drag any of them onto a Beast sheet (the Temperament/Creature
 *     Category/Natural Armour slots and header chips take one drop
 *     each — singleton types — while Additional Trait and Natural
 *     Attack accept any number at once).
 */

const ICON_DIR = "systems/last-arc-tactics-analogue/assets/icons";
const iconSlug = name => name.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const TEMPERAMENTS = [
  {
    key: "aggressive",
    name: "Aggressive",
    description: "Predatory creatures that attack on sight, taking whatever actions necessary to approach and harm characters. Will pursue fleeing creatures and aim to kill."
  },
  {
    key: "territorial",
    name: "Territorial",
    description: "While not so aggressive to attack on sight, they do engage creatures that tread too far into their turf and will attack those who get within twice the creature's base movement speed. Will pursue fleeing enemies to a degree but won't overextend themselves."
  },
  {
    key: "defensive",
    name: "Defensive",
    description: "While not outwardly aggressive, these creatures will hold their ground, be it attempts to deter enemies with warnings or simply waiting for an opportunity to strike. Will attack creatures that move within their base movement speed but will not pursue fleeing creatures."
  },
  {
    key: "timid",
    name: "Timid",
    description: "These creatures are not at all hostile, only fighting whenever it is absolutely necessary. Will typically flee when creatures move within their base movement speed but will fight if cornered or attempting to save one of their own. Will not pursue fleeing creatures."
  },
  {
    key: "helpful",
    name: "Helpful",
    fallback: "aggressive",
    description: "These creatures will not attack on sight, aiming to aid creatures they see, if able. This aid only extends to creatures that are not of an opposing ethos. Otherwise, they default to the second listed (fallback) temperament — set below."
  }
];

const SENSES = [
  {
    name: "Dark Vision",
    description: "Ignoring concealment and total concealment granted by the absence of light."
  },
  {
    name: "Low-light Vision",
    description: "Ignoring concealment (not total concealment) granted by poor lighting."
  }
];

const CREATURE_CATEGORIES = [
  { key: "beast", name: "Beast" },
  { key: "beastkin", name: "Beastkin" },
  { key: "celestial", name: "Celestial" },
  { key: "construct", name: "Construct" },
  { key: "dragon", name: "Dragon" },
  { key: "elemental", name: "Elemental" },
  { key: "fae", name: "Fae" },
  { key: "giant", name: "Giant" },
  { key: "infernal", name: "Infernal" },
  { key: "undead", name: "Undead" }
];

const ADDITIONAL_TRAITS = [
  {
    key: "blindsense",
    name: "Blindsense",
    range: 999,
    description: "Creatures without total cover are automatically detected. Additionally, the creature suffers no penalties to attack rolls or skill checks against targets with total concealment."
  },
  {
    key: "lifesense",
    name: "Lifesense",
    range: 999,
    description: "Living creatures without total cover are automatically detected. Additionally, the creature suffers no penalties to attack rolls or skill checks against living targets with total concealment."
  },
  {
    key: "scent",
    name: "Scent",
    range: 30,
    description: "Creatures within 6 squares are automatically detected, but their exact location is not revealed. Additionally, reduces penalties to attack rolls and skill checks against such creatures with total concealment to -2."
  },
  {
    key: "tremorsense",
    name: "Tremorsense",
    range: 60,
    description: "Creatures without hover, within 12 squares, are automatically detected. Additionally, reduces penalties to attack rolls and skill checks against such creatures with total concealment to -2."
  },
  {
    key: "incorporeal",
    name: "Incorporeal",
    range: 0,
    description: "The creature takes 1/2 damage from physical damage, is immune to oil and drench, and cannot be grabbed. Additionally, the creature may use their Agi in place of Str to calculate unarmed attack and damage rolls, if higher."
  },
  {
    key: "fastHealing",
    name: "Fast Healing",
    range: 0,
    description: "At the start of the creature's turn, they heal an amount of HP equal to 1/10 their maximum HP."
  },
  {
    key: "hover",
    name: "Hover",
    range: 0,
    description: "Creature is immune to effects that rely on the creature to be on the ground, and cannot be detected by Tremorsense. Reference only — this system has no ground-effect automation."
  },
  {
    key: "truespeech",
    name: "Truespeech",
    range: 0,
    description: "Understands and speaks all languages. Reference only — this system has no language automation."
  }
];

const NATURAL_ATTACKS = [
  { key: "bite", name: "Bite" },
  { key: "claw", name: "Claw" },
  { key: "gore", name: "Gore" },
  { key: "slam", name: "Slam" },
  { key: "sting", name: "Sting" }
];

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  // ----- Folders: file everything under a nested "Bestiary" tree -----
  async function getOrCreateFolder(name, parentId = null) {
    let folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }

  const bestiaryFolder = await getOrCreateFolder("Bestiary");
  const temperamentsFolder = await getOrCreateFolder("Temperaments", bestiaryFolder.id);
  const creatureCategoriesFolder = await getOrCreateFolder("Creature Categories", bestiaryFolder.id);
  const additionalTraitsFolder = await getOrCreateFolder("Additional Traits", bestiaryFolder.id);
  const naturalAttacksFolder = await getOrCreateFolder("Natural Attacks", bestiaryFolder.id);
  const naturalArmourFolder = await getOrCreateFolder("Natural Armour", bestiaryFolder.id);
  const sensesFolder = await getOrCreateFolder("Senses", bestiaryFolder.id);

  const existingByType = type => new Set(game.items.filter(i => i.type === type).map(i => i.name));
  const existingTemperament = existingByType("temperament");
  const existingCreatureCategory = existingByType("creatureCategory");
  const existingAdditionalTrait = existingByType("additionalTrait");
  const existingNaturalAttack = existingByType("naturalAttack");
  const existingNaturalArmor = existingByType("naturalArmor");
  const existingTrait = existingByType("trait");

  const toCreate = [];
  const skipped = [];

  for (const t of TEMPERAMENTS) {
    if (existingTemperament.has(t.name)) { skipped.push(t.name); continue; }
    toCreate.push({
      name: t.name,
      type: "temperament",
      img: `${ICON_DIR}/bestiary/${iconSlug(t.name)}.svg`,
      folder: temperamentsFolder.id,
      system: {
        description: `<p>${t.description}</p>`,
        temperament: t.key,
        fallback: t.fallback ?? "aggressive"
      }
    });
  }

  for (const c of CREATURE_CATEGORIES) {
    if (existingCreatureCategory.has(c.name)) { skipped.push(c.name); continue; }
    toCreate.push({
      name: c.name,
      type: "creatureCategory",
      img: `${ICON_DIR}/bestiary/${iconSlug(c.name)}.svg`,
      folder: creatureCategoriesFolder.id,
      system: {
        description: "",
        category: c.key
      }
    });
  }

  for (const a of ADDITIONAL_TRAITS) {
    if (existingAdditionalTrait.has(a.name)) { skipped.push(a.name); continue; }
    toCreate.push({
      name: a.name,
      type: "additionalTrait",
      img: `${ICON_DIR}/bestiary/${iconSlug(a.name)}.svg`,
      folder: additionalTraitsFolder.id,
      system: {
        description: `<p>${a.description}</p>`,
        key: a.key,
        range: a.range
      }
    });
  }

  for (const sense of SENSES) {
    if (existingTrait.has(sense.name)) { skipped.push(sense.name); continue; }
    toCreate.push({
      name: sense.name,
      type: "trait",
      img: "icons/svg/eye.svg",
      folder: sensesFolder.id,
      system: {
        description: `<p>${sense.description}</p>`,
        category: "sense"
      }
    });
  }

  for (const n of NATURAL_ATTACKS) {
    if (existingNaturalAttack.has(n.name)) { skipped.push(n.name); continue; }
    toCreate.push({
      name: n.name,
      type: "naturalAttack",
      img: `${ICON_DIR}/bestiary/${iconSlug(n.name)}.svg`,
      folder: naturalAttacksFolder.id,
      system: {
        description: "",
        attackType: n.key,
        damageAttribute: "str",
        isSpecialAttack: false,
        count: 1,
        misc: 0
      }
    });
  }

  const NATURAL_ARMOR_NAME = "Natural Armour";
  if (existingNaturalArmor.has(NATURAL_ARMOR_NAME)) {
    skipped.push(NATURAL_ARMOR_NAME);
  } else {
    toCreate.push({
      name: NATURAL_ARMOR_NAME,
      type: "naturalArmor",
      folder: naturalArmourFolder.id,
      system: {
        description: "<p>Starter template — duplicate and adjust DR per creature. Never stacks with equipped armour's own DR; the higher of the two always applies.</p>",
        dr: 5
      }
    });
  }

  let created = [];
  if (toCreate.length) {
    created = await Item.createDocuments(toCreate);
  }

  const message = `<div class="last-arc-attack"><strong>Create Bestiary Item Library</strong>`
    + `<div class="attack-note">Created ${created.length} item${created.length === 1 ? "" : "s"}${skipped.length ? `, skipped ${skipped.length} already present` : ""}.</div>`
    + `<div class="attack-note">Filed into Bestiary &gt; Temperaments / Creature Categories / Additional Traits / Senses / Natural Attacks / Natural Armour in the Items sidebar — drag any onto a Beast sheet to use it.</div></div>`;

  ui.notifications.info(`Last Arc: created ${created.length} Bestiary item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Create Bestiary Item Library:", { created: created.map(i => i.name), skipped });
})();
