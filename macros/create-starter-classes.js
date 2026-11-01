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
 * None of the six come with their real Chapter 3 level-by-level
 * features (Talents, Bonus Technicks, etc.) built in yet — those aren't
 * simple flat bonuses, so they aren't seeded here. Create each one as
 * its own "Class Feature" Item (Items sidebar > Create Item > type
 * "Class Feature") and drag it onto the matching Class item's General
 * tab to reference it; a feature with numeric bonuses set (HP/MP/
 * Defence/Trained Skills) is then applied automatically once a
 * character's level in that class reaches it.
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

  const message = `<div class="last-arc-attack"><strong>Create Starter Classes</strong>`
    + `<div class="attack-note">Created ${created.length} class${created.length === 1 ? "" : "es"}${skipped.length ? `, skipped ${skipped.length} already present` : ""}.</div>`
    + `<div class="attack-note">Filed into the Classes folder in the Items sidebar — drag any onto a character or NPC sheet to add that class.</div></div>`;

  ui.notifications.info(`Last Arc: created ${created.length} starter Class item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Create Starter Classes:", { created: created.map(i => i.name), skipped });
})();
