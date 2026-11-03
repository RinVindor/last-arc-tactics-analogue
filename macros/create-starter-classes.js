/**
 * Last Arc: Tactics Analogue — Starter Classes
 * -----------------------------------------------
 * Creates the six Chapter 3 base classes (Bard, Initiate, Mage, Ranger,
 * Rogue, Warrior) as world-level "Class" Items, ready to drag onto a
 * character or NPC's Classes sub-tab (Main tab > Classes).
 *
 * Each one is created at Level 1 — open the dropped copy's own sheet
 * afterward (or edit the Level field right on the Classes tab) to raise
 * it, and drag a second (or third...) class on top for multiclassing;
 * unlike Race/Size/Ethos, Class items don't replace each other.
 *
 * Chapter 12's Advanced Classes come from their own macros:
 * create-advanced-classes.js (17 classes) and create-summoner.js
 * (Summoner).
 *
 * Also creates the Nonheroic class (Chapter 15, p.249) for NPCs, with
 * its one feature: a Starting Technicks choice.
 *
 * The six classes' level-by-level features (Talents, Bonus Technicks,
 * Starting Technicks) come from create-class-features.js. Whichever of
 * the two macros runs second links them onto the class items.
 *
 * Safe to re-run: every class is matched by name first and reused rather
 * than duplicated, and the folder is reused if it already exists.
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it. It creates 6 world Items, filed into a
 *     "Classes" folder in the Items sidebar, and reports how many were
 *     created/skipped in a chat message and the console (F12).
 *  4. Drag any of them onto a character or NPC sheet to add that class.
 */

// Numbers per Rules Cyclopedia v.04, Chapter 3 (p.34-54). classSkills
// and startingGold are reference text in the description — the class
// item has no fields for them.
const ICON_DIR = "systems/last-arc-tactics-analogue/assets/icons";
const iconSlug = name => name.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const CLASSES = [
  {
    name: "Bard",
    page: 36,
    hitDie: { start: 24, perLevel: 5 },
    manaDie: { start: 6, perLevel: 2 },
    initiativeDie: "d6",
    defenceBonus: { reflex: 2, fortitude: 0, will: 1 },
    trainedSkills: 6,
    startingGold: 750,
    classSkills: "1-Handed, 2-Handed, Acrobatics, Alchemy, Athletics, Deception, Light Weapon, Lore (taken individually), Perception, Perform (taken individually), Persuasion, Pilot, Ranged, Ride, Smithing, Stealth, Survival, Unarmed"
  },
  {
    name: "Initiate",
    page: 39,
    hitDie: { start: 18, perLevel: 4 },
    manaDie: { start: 12, perLevel: 3 },
    initiativeDie: "d12",
    defenceBonus: { reflex: 0, fortitude: 1, will: 2 },
    trainedSkills: 4,
    startingGold: 500,
    classSkills: "1-Handed, 2-Handed, Alchemy, Athletics, Deception, Light Weapon, Lore (taken individually), Medicine, Perception, Persuasion, Ranged, Ride, Smithing, Spellcraft, Survival, Unarmed"
  },
  {
    name: "Mage",
    page: 42,
    hitDie: { start: 18, perLevel: 4 },
    manaDie: { start: 12, perLevel: 3 },
    initiativeDie: "d12",
    defenceBonus: { reflex: 1, fortitude: 0, will: 2 },
    trainedSkills: 4,
    startingGold: 500,
    classSkills: "1-Handed, 2-Handed, Alchemy, Light Weapon, Lore (taken individually), Perception, Persuasion, Ranged, Ride, Smithing, Spellcraft, Unarmed"
  },
  {
    name: "Ranger",
    page: 45,
    hitDie: { start: 30, perLevel: 6 },
    manaDie: { start: 6, perLevel: 2 },
    initiativeDie: "d8",
    defenceBonus: { reflex: 1, fortitude: 2, will: 0 },
    trainedSkills: 6,
    startingGold: 750,
    classSkills: "1-Handed, 2-Handed, Acrobatics, Alchemy, Athletics, Disable, Light Weapon, Lore (taken individually), Medicine, Perception, Persuasion, Pilot, Ranged, Ride, Smithing, Stealth, Survival, Unarmed"
  },
  {
    name: "Rogue",
    page: 48,
    hitDie: { start: 24, perLevel: 5 },
    manaDie: { start: 6, perLevel: 2 },
    initiativeDie: "d4",
    defenceBonus: { reflex: 2, fortitude: 1, will: 0 },
    trainedSkills: 8,
    startingGold: 750,
    classSkills: "1-Handed, 2-Handed, Acrobatics, Alchemy, Athletics, Deception, Disable, Light Weapon, Lore (taken individually), Perception, Persuasion, Pilot, Ranged, Ride, Smithing, Stealth, Unarmed"
  },
  {
    name: "Warrior",
    page: 51,
    hitDie: { start: 30, perLevel: 6 },
    manaDie: { start: 6, perLevel: 2 },
    initiativeDie: "d10",
    defenceBonus: { reflex: 0, fortitude: 2, will: 1 },
    trainedSkills: 6,
    startingGold: 1000,
    classSkills: "1-Handed, 2-Handed, Acrobatics, Alchemy, Athletics, Light Weapon, Lore (taken individually), Perception, Persuasion, Pilot, Ranged, Ride, Smithing, Survival, Unarmed"
  }
];

// Nonheroic characters (Chapter 15, p.249) — kept in step with
// LAST_ARC.nonheroicClass in module/helpers/config.mjs.
const NONHEROIC = {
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

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  // ----- Folder: file every starter class under "Classes" -----
  async function getOrCreateFolder(name, parentId = null) {
    let folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }

  const classesFolder = await getOrCreateFolder("Classes");

  const existingNames = new Set(game.items.filter(i => i.type === "class").map(i => i.name));
  const toCreate = [];
  const skipped = [];

  for (const c of CLASSES) {
    if (existingNames.has(c.name)) {
      skipped.push(c.name);
      continue;
    }
    toCreate.push({
      name: c.name,
      type: "class",
      img: `${ICON_DIR}/class/${iconSlug(c.name)}.svg`,
      folder: classesFolder.id,
      system: {
        description: `<p><strong>Class Skills</strong> (trained in ${c.trainedSkills} + Int modifier): ${c.classSkills}.</p>`
          + `<p><strong>Starting Gold:</strong> ${c.startingGold.toLocaleString("en-US")} gp. A character starting above 1st level adds half their current level's total XP.</p>`
          + `<p><em>Rules Cyclopedia, ${c.name} (p.${c.page}).</em></p>`,
        level: 1,
        hitDie: c.hitDie,
        manaDie: c.manaDie,
        initiativeDie: c.initiativeDie,
        defenceBonus: c.defenceBonus,
        trainedSkills: c.trainedSkills
      }
    });
  }

  let created = [];
  if (toCreate.length) {
    created = await Item.createDocuments(toCreate);
  }

  // ----- Nonheroic (Chapter 15, p.249): townsfolk, guards and other NPCs -----
  let nonheroic = game.items.find(i => i.type === "class" && i.name === NONHEROIC.name);
  if (!nonheroic) {
    nonheroic = await Item.create({
      name: NONHEROIC.name,
      type: "class",
      img: `${ICON_DIR}/class/${iconSlug(NONHEROIC.name)}.svg`,
      folder: classesFolder.id,
      system: {
        description: `<p>Nonheroic characters are the merchants, labourers and everyday citizens of the world. They don't gain talents or hero points, their nonheroic levels don't add to their Defences, and they gain one attribute increase every 4th level instead of two. They gain technicks normally as they level.</p>`
          + `<p><strong>Class Skills</strong> (trained in ${NONHEROIC.trainedSkills} + Int modifier): ${NONHEROIC.classSkills}.</p>`
          + `<p><em>Rules Cyclopedia, Nonheroic Characters (p.${NONHEROIC.page}).</em></p>`,
        level: 1,
        nonheroic: true,
        hitDie: NONHEROIC.hitDie,
        manaDie: NONHEROIC.manaDie,
        initiativeDie: NONHEROIC.initiativeDie,
        defenceBonus: NONHEROIC.defenceBonus,
        trainedSkills: NONHEROIC.trainedSkills
      }
    });
    created.push(nonheroic);
  } else skipped.push(NONHEROIC.name);
  // Its one feature: three starting technicks picked from a list.
  const featuresRoot = await getOrCreateFolder("Class Features");
  const nonheroicFolder = await getOrCreateFolder(NONHEROIC.name, featuresRoot.id);
  const startingName = `${NONHEROIC.name}: Starting Technicks`;
  if (!game.items.some(i => i.type === "classFeature" && i.name === startingName)) {
    await Item.create({
      name: startingName, type: "classFeature", folder: nonheroicFolder.id,
      system: {
        level: 1,
        description: `<p>Choose three starting technicks from: ${NONHEROIC.startingTechnicks.join(", ")}.</p><p>Drag each chosen Technick onto the character sheet.</p>`
      }
    });
  }

  // ----- Link each class's Class Features ("Bard: Talent (Level 1)", ...)
  // when create-class-features.js ran before this macro did. -----
  let linked = 0;
  for (const name of [...CLASSES.map(c => c.name), NONHEROIC.name]) {
    const classItem = game.items.find(i => i.type === "class" && i.name === name);
    if (!classItem) continue;
    const current = Array.isArray(classItem.system.featureUuids) ? [...classItem.system.featureUuids] : [];
    const missing = game.items
      .filter(i => i.type === "classFeature" && i.name.startsWith(`${name}: `) && !current.includes(i.uuid))
      .map(i => i.uuid);
    if (!missing.length) continue;
    await classItem.update({ "system.featureUuids": [...current, ...missing] });
    linked += missing.length;
  }

  const message = `<div class="last-arc-attack"><strong>Create Starter Classes</strong>`
    + `<div class="attack-note">Created ${created.length} class${created.length === 1 ? "" : "es"}${skipped.length ? `, skipped ${skipped.length} already present` : ""}.</div>`
    + (linked ? `<div class="attack-note">Linked ${linked} Class Feature(s) onto their classes.</div>` : "")
    + `<div class="attack-note">Filed into the Classes folder in the Items sidebar — drag any onto a character or NPC sheet to add that class.</div></div>`;

  ui.notifications.info(`Last Arc: created ${created.length} starter Class item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Create Starter Classes:", { created: created.map(i => i.name), skipped });
})();
