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
 * This system doesn't include Chapter 12's Advanced Classes in its
 * source material, so there's no equivalent "starter Advanced Classes"
 * set here — create those by hand (Items sidebar > Create Item > type
 * "Advanced Class") once your table has its own Chapter 12 numbers.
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
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it. It creates 6 world Items; check the
 *     Items sidebar afterward. Running it again will create duplicates,
 *     so delete the old set first if you want to re-run it.
 *  4. Drag any of them onto a character or NPC sheet to add that class.
 */

const CLASSES = [
  {
    name: "Bard",
    hitDie: { start: 24, perLevel: 5 },
    manaDie: { start: 6, perLevel: 2 },
    initiativeDie: "d6",
    defenceBonus: { reflex: 2, fortitude: 0, will: 1 },
    trainedSkills: 6
  },
  {
    name: "Initiate",
    hitDie: { start: 18, perLevel: 4 },
    manaDie: { start: 12, perLevel: 3 },
    initiativeDie: "d12",
    defenceBonus: { reflex: 0, fortitude: 1, will: 2 },
    trainedSkills: 4
  },
  {
    name: "Mage",
    hitDie: { start: 18, perLevel: 4 },
    manaDie: { start: 12, perLevel: 3 },
    initiativeDie: "d12",
    defenceBonus: { reflex: 1, fortitude: 0, will: 2 },
    trainedSkills: 4
  },
  {
    name: "Ranger",
    hitDie: { start: 30, perLevel: 6 },
    manaDie: { start: 6, perLevel: 2 },
    initiativeDie: "d8",
    defenceBonus: { reflex: 1, fortitude: 2, will: 0 },
    trainedSkills: 6
  },
  {
    name: "Rogue",
    hitDie: { start: 24, perLevel: 5 },
    manaDie: { start: 6, perLevel: 2 },
    initiativeDie: "d4",
    defenceBonus: { reflex: 2, fortitude: 1, will: 0 },
    trainedSkills: 8
  },
  {
    name: "Warrior",
    hitDie: { start: 30, perLevel: 6 },
    manaDie: { start: 6, perLevel: 2 },
    initiativeDie: "d10",
    defenceBonus: { reflex: 0, fortitude: 2, will: 1 },
    trainedSkills: 6
  }
];

(async () => {
  const items = CLASSES.map(c => ({
    name: c.name,
    type: "class",
    system: {
      description: "",
      level: 1,
      hitDie: c.hitDie,
      manaDie: c.manaDie,
      initiativeDie: c.initiativeDie,
      defenceBonus: c.defenceBonus,
      trainedSkills: c.trainedSkills
    }
  }));

  const created = await Item.createDocuments(items);
  ui.notifications.info(`Last Arc: created ${created.length} starter Class items in the Items sidebar.`);
})();
