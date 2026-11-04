/**
 * Last Arc: Tactics Analogue — Zodiac Star Signs (Rules Cyclopedia, Chapter 17)
 * -------------------------------------------------
 * Creates the 13 Star Signs from the Zodiac System optional rule
 * (p.373-375) as world "starSign" items in a "Zodiac" folder: the twelve
 * signs of the 1d12 chart plus Ophiuchus.
 *
 * Turn on "Optional Rule: Zodiac System" in System Settings and drop a
 * sign onto a character or NPC sheet's Star Sign slot (Main > Core tab).
 * While the rule is on:
 *  - The sign's three associated skills get +2 (this system has one Lore
 *    skill, so "Lore (social)" ticks Lore and records "social" as the
 *    sign's Lore field).
 *  - Attacks, spells and performances against a single targeted token
 *    whose actor has a compatible or incompatible sign roll twice:
 *    compatible ally or incompatible enemy keeps the higher result;
 *    incompatible ally or compatible enemy keeps the lower. Ally vs enemy
 *    is read from token disposition (see module/helpers/zodiac.mjs).
 * NPC attitudes (friendly toward compatible, unfriendly toward
 * incompatible) are left to the GM.
 *
 * Ophiuchus's "any 3 skills" and "Any Two"/"Any Three" signs are left
 * blank: tick its skills and type its signs on the item once it's on the
 * sheet.
 *
 * Safe to re-run: items are matched by name and skipped if present.
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it.
 */

// [name, chart #, month, epithet, patron, skills, lore field, compatible, incompatible, description]
const SIGNS = [
  ["Aries", 1, "Mesa", "The Artisan", "Sirius, primal of flame",
    ["disable", "lore", "smithing"], "terrestrial", "Leo, Sagittarius", "Cancer, Capricorn, Libra",
    "Depicted as a forgemaster with hammer and anvil. Many of the world's greatest craftsmen and engineers are born under this sign, best seen just before summer when its stars burn brightest."],
  ["Taurus", 2, "Vrsabha", "The Trickster", "Arcturus, primal of ice",
    ["disable", "lore", "stealth"], "arcane", "Capricorn, Virgo", "Aquarius, Leo, Scorpio",
    "Depicted as a mischievous horned scamp. Many born under it drift toward mischief and the wrong side of the law. A dim constellation, hard to spot even on clear nights."],
  ["Gemini", 3, "Mithuna", "The Cornucopia", "Pleiades, primal of nature",
    ["lore", "medicine", "survival"], "mystic", "Aquarius, Libra", "Pisces, Sagittarius, Virgo",
    "Depicted as a horn of plenty. Those born under it tend to be generous and charitable, and many become herbalists, healers, farmers, or druids."],
  ["Cancer", 4, "Karkata", "The Crone", "Betelgeuse, primal of poison",
    ["alchemy", "lore", "medicine"], "occult", "Pisces, Scorpio", "Aries, Capricorn, Libra",
    "Depicted as an old woman over a cauldron. Those born under it are drawn to herbalism and alchemy, brewing both cures and poisons. The goblin hives' most venerated brood mothers are born under this sign."],
  ["Leo", 5, "Simha", "The Envoy", "Rasalas, primal of earth",
    ["deception", "lore", "persuasion"], "social", "Aries, Sagittarius", "Aquarius, Scorpio, Taurus",
    "Depicted as a seated diplomat with quill and parchment. Those born under it are gifted in diplomacy and trade, and find it easy to convince or deceive."],
  ["Virgo", 6, "Kanya", "The Herald", "Ras Algethi, champion of light",
    ["lore", "persuasion", "ride"], "mystic", "Capricorn, Taurus", "Gemini, Pisces, Sagittarius",
    "Depicted as a young man on a steed, blowing a horn. An auspicious sign; many of the world's greatest leaders were born under it."],
  ["Libra", 7, "Tula", "The Winged Serpent", "Fomalhaut, ancient king of dragons",
    ["alchemy", "lore", "ride"], "arcane", "Aquarius, Gemini", "Aries, Cancer, Capricorn",
    "Depicted as a winged serpent breathing fire. Those born under it are more in tune with the arcane, and dragon riders often take their maiden flight while it dominates the sky."],
  ["Scorpio", 8, "Vrscika", "The Phantasm", "Algol, primal of darkness",
    ["deception", "lore", "stealth"], "occult", "Cancer, Pisces", "Aquarius, Leo, Taurus",
    "Depicted as a spectre with a skull. Those born under it were once thought cursed, a superstition today, though many find their lives marked by death and loss."],
  ["Sagittarius", 9, "Dhanusha", "The Shield Bearer", "Rigel, ancient guardian of Val'Daera",
    ["athletics", "lore", "smithing"], "social", "Aries, Leo", "Gemini, Pisces, Virgo",
    "Depicted as a young boy holding a shield. Many born under it feel a strong duty to their community and join the town guard or local militias."],
  ["Capricorn", 10, "Makara", "The Beacon", "Achernar, primal of the sea",
    ["lore", "perception", "pilot"], "terrestrial", "Taurus, Virgo", "Aries, Cancer, Libra",
    "Depicted as a great lighthouse. Those born under it seek grand voyages by sea or sky. Its brightest star marks true north, and sailors and travellers use it to find their way safely."],
  ["Aquarius", 11, "Kumbha", "The Venator", "Alioth, primal of wind",
    ["acrobatics", "perception", "survival"], "", "Gemini, Libra", "Leo, Scorpio, Taurus",
    "Depicted as an archer. Many born under it are perceptive and nimble, with keen senses and quick reflexes, and the bow, a symbol of authority and justice, gives them a strong sense of pride and honour."],
  ["Pisces", 12, "Mina", "The Explorer", "Altair, primal of storms",
    ["acrobatics", "athletics", "pilot"], "", "Cancer, Scorpio", "Gemini, Sagittarius, Virgo",
    "Depicted as a ship sailing through a storm. Trailblazers and pioneers are often born under it. Its brightest star is the southern counterpart to Aquarius's north star and can be seen even on the stormiest nights."],
  ["Ophiuchus", 0, "Adhik Mass", "The Watcher", "Polaris, primal of time and space",
    [], "", "", "",
    "Depicted as a disembodied face with hollow eyes. Very few are born under it, as Val'Daera only moves into its view once every 3 years. <strong>Associated Skills:</strong> any 3 skills (not weapon skills, Spellcraft, or Perform). <strong>Compatible:</strong> any two signs. <strong>Incompatible:</strong> any three signs. Tick the skills and type the signs on this item."]
];

const SKILL_LABELS = {
  acrobatics: "Acrobatics", alchemy: "Alchemy", athletics: "Athletics", deception: "Deception",
  disable: "Disable", lore: "Lore", medicine: "Medicine", perception: "Perception", persuasion: "Persuasion",
  pilot: "Pilot", ride: "Ride", smithing: "Smithing", stealth: "Stealth", survival: "Survival"
};

(async () => {
  if (!game.user.isGM) {
    ui.notifications.warn("Only a GM can run this macro.");
    return;
  }

  async function getOrCreateFolder(name, parentId = null) {
    let folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }

  const folder = await getOrCreateFolder("Zodiac");
  const toCreate = [];
  const skipped = [];

  for (const [name, chartNumber, month, epithet, patron, skills, loreFocus, compatible, incompatible, text] of SIGNS) {
    if (game.items.find(i => i.type === "starSign" && i.name === name)) {
      skipped.push(name);
      continue;
    }
    const skillText = skills.map(s => (s === "lore" && loreFocus) ? `Lore (${loreFocus})` : SKILL_LABELS[s]).join(", ");
    toCreate.push({
      name,
      type: "starSign",
      img: `systems/last-arc-tactics-analogue/assets/icons/zodiac/${name.toLowerCase()}.png`,
      folder: folder.id,
      system: {
        chartNumber, month, epithet, patron, loreFocus, compatible, incompatible,
        skills: Object.fromEntries(skills.map(s => [s, true])),
        description: `<p><strong>${epithet}</strong>, under ${patron}. ${text}</p>`
          + (skills.length ? `<p><strong>Associated Skills (+2, always class skills):</strong> ${skillText}. `
            + `<strong>Compatible:</strong> ${compatible}. <strong>Incompatible:</strong> ${incompatible}.</p>` : "")
          + `<p><em>Rules Cyclopedia, Zodiac System (p.373-375).</em></p>`
      }
    });
  }

  const created = toCreate.length ? await Item.createDocuments(toCreate) : [];

  const message = `<div class="last-arc-attack"><strong>Create Zodiac Star Signs</strong>`
    + `<div class="attack-note">Created ${created.length} star sign${created.length === 1 ? "" : "s"}${skipped.length ? `, skipped ${skipped.length} already present` : ""}.</div>`
    + `<div class="attack-note">Filed into the Zodiac folder. Turn on "Optional Rule: Zodiac System" in System Settings, then drop a sign onto a character's Star Sign slot (Main &gt; Core tab).</div></div>`;
  ui.notifications.info(`Last Arc: created ${created.length} Star Sign item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });
  console.log("Last Arc | Create Zodiac Star Signs:", { created: created.map(i => i.name), skipped });
})();
