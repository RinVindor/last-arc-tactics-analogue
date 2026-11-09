/**
 * Last Arc: Tactics Analogue — Race Item Library (Rules Cyclopedia, Chapter 2)
 * -------------------------------------------------
 * Creates a world-level "race" item for each of the Rules Cyclopedia's
 * 15 playable races (Chapter 2, p.16-33) — the droppable singleton
 * already read by LastArcActor#_prepareCharacterData (see
 * data/item-race.mjs). Seeded from LAST_ARC.races in helpers/config.mjs,
 * so the adjustments and caps here are the same numbers the config holds.
 *
 * What's automated vs. described:
 *  - Attribute adjustments and caps: written onto the item's own fields.
 *    Humans and Half-Elves get freeAdjustment 2; pick the attribute on
 *    the item once it's on the sheet.
 *  - Flat Defence bonuses (Hardy, Great Fortitude, Iron Will, Lightning
 *    Reflexes, Thick Hide) and the Small Size +1 Reflex / +5 Stealth:
 *    transferred Active Effects on the item, so they follow it onto the
 *    actor and leave with it.
 *  - Everything else (speed, senses, languages, rerolls, Fae Luck,
 *    Ethercaste, etc.) is in the description. Base speed isn't set by an
 *    effect because Land speed is the player-edited base on the sheet
 *    header — set it from the description when you drop the race.
 *  - Half-Elf's Elven Heritage (+2 to one Defence of your choice) isn't
 *    pre-set; the sheet asks which Defence when the race is added.
 *
 * Safe to re-run: every item is matched by name first and reused rather
 * than duplicated, and the folder is reused if it already exists.
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it. It creates 15 world Items, filed into
 *     the Races folder in the Items sidebar, and reports how many were
 *     created/skipped in a chat message and the console (F12).
 *  4. Drag one onto a Character or NPC sheet's Race slot (Main > Core tab).
 */

// Per-race extras on top of LAST_ARC.races: page, size, base speed,
// senses, languages, flat bonuses (become Active Effects), and the
// remaining racial traits, paraphrased.
const RACES = [
  {
    key: "human", name: "Human", page: 18, size: "Medium", speed: 6, senses: "None", languages: "Common",
    traits: [
      ["Skilled", "One additional trained skill at 1st level, chosen from your class skills."],
      ["Versatile", "One bonus technick at 1st level."]
    ]
  },
  {
    key: "dwarf", name: "Dwarf", page: 19, size: "Medium", speed: 4, senses: "Dark Vision", languages: "Dwarven and Common",
    defences: { reflex: 1, fortitude: 1, will: 1 },
    traits: [
      ["Craftsman", "Reroll Smithing checks, keeping the second result even if worse."],
      ["Hardy", "+1 to all Defences."],
      ["Slow and Steady", "Never encumbered by wearing heavy armour."]
    ]
  },
  {
    key: "highlandDwarf", name: "Highland Dwarf", page: 20, size: "Medium", speed: 4, senses: "None", languages: "Dwarven and Common",
    defences: { reflex: 1, fortitude: 1, will: 1 },
    traits: [
      ["Child of Nature", "Use Persuasion to improve the attitude of beasts with Int 2 or less, with no penalty if they can't understand you."],
      ["Hardy", "+1 to all Defences."],
      ["Outrider", "Reroll Ride checks, keeping the second result even if worse."]
    ]
  },
  {
    key: "darkElf", name: "Dark Elf", page: 21, size: "Medium", speed: 6, senses: "Dark Vision", languages: "Common and Elven",
    defences: { fortitude: 2 },
    traits: [
      ["Dark Stalker", "Move at full speed while sneaking with Stealth, but can't sprint while doing so."],
      ["Deceitful", "Reroll Deception checks, keeping the second result even if worse. Deception is always a class skill."],
      ["Great Fortitude", "+2 Fortitude Defence."]
    ]
  },
  {
    key: "highElf", name: "High Elf", page: 22, size: "Medium", speed: 6, senses: "Low-light Vision", languages: "Common and Elven",
    defences: { will: 2 },
    traits: [
      ["Ageless Mind", "Reroll Lore checks, keeping the second result even if worse."],
      ["Iron Will", "+2 Will Defence."],
      ["Manaflow", "Recover 1.5x the normal MP from resting."]
    ]
  },
  {
    key: "woodElf", name: "Wood Elf", page: 23, size: "Medium", speed: 6, senses: "Low-light Vision", languages: "Common and Elven",
    defences: { reflex: 2 },
    traits: [
      ["Child of Nature", "Use Persuasion to improve the attitude of beasts with Int 2 or less, with no penalty if they can't understand you."],
      ["Lightning Reflexes", "+2 Reflex Defence."],
      ["Survivalist", "Reroll Survival checks, keeping the second result even if worse. Survival is always a class skill."]
    ]
  },
  {
    key: "gawro", name: "Gawro", page: 24, size: "Medium", speed: 6, senses: "None", languages: "Beastongue and Common",
    defences: { reflex: 1, fortitude: 1 },
    traits: [
      ["Amphibious", "Hold breath for 25x Vit turns. Swim speed equal to base speed (set Swim to 6 in the Movement panel)."],
      ["Regeneration", "Regain 1.5x the normal HP from resting. Lost limbs regrow in 1d10+1 days, removing their penalties."],
      ["Thick Hide", "+1 Fortitude and Reflex Defence."]
    ]
  },
  {
    key: "gnome", name: "Gnome", page: 25, size: "Small", speed: 4, senses: "Low-light Vision", languages: "Common and Gnomish",
    defences: { reflex: 1 }, stealth: 5,
    traits: [
      ["Ethercaste", "May take a second wind while unconscious, on a turn you'd normally have. Doing so also moves you +3 steps on the Break Gauge."],
      ["Meticulous", "Reroll Alchemy checks, keeping the second result even if worse."],
      ["Strength of Spirit", "Use Will Defence in place of Fortitude Defence against spells and abilities, if higher."]
    ]
  },
  {
    key: "tinkerGnome", name: "Tinker Gnome", page: 26, size: "Small", speed: 4, senses: "Dark Vision", languages: "Gnomish and Common",
    defences: { reflex: 1 }, stealth: 5,
    traits: [
      ["Craftsman", "Reroll Smithing checks, keeping the second result even if worse."],
      ["Ethercaste", "May take a second wind while unconscious, on a turn you'd normally have. Doing so also moves you +3 steps on the Break Gauge."],
      ["Wright", "Reroll Pilot checks, keeping the second result even if worse. Pilot is always a class skill."]
    ]
  },
  {
    key: "goblin", name: "Goblin", page: 27, size: "Small", speed: 6, senses: "Dark Vision", languages: "Goblin and Common",
    defences: { reflex: 1 }, stealth: 5,
    traits: [
      ["Fast Movement", "+2 squares of movement (already included in the base speed of 6)."],
      ["Inspired Loyalty", "Once per encounter, as a reaction, add one ally's Str modifier (within 6 squares and line of sight) to your Will Defence until the action resolves."],
      ["Sneaky", "Reroll Stealth checks, keeping the second result even if worse. Stealth is always a class skill."]
    ]
  },
  {
    key: "grassrunner", name: "Grassrunner", page: 28, size: "Small", speed: 4, senses: "Low-light Vision", languages: "Sylvan and Common",
    defences: { reflex: 1 }, stealth: 5,
    traits: [
      ["Fae Luck", "When you spend a hero point to add a d6, reroll 1s until the die shows 2 or higher."],
      ["Light-footed", "No penalty for moving through rough terrain, though you still can't sprint across it."],
      ["Sneaky", "Reroll Stealth checks, keeping the second result even if worse. Stealth is always a class skill."]
    ]
  },
  {
    key: "halfling", name: "Halfling", page: 29, size: "Small", speed: 4, senses: "None", languages: "Common and Sylvan",
    defences: { reflex: 1 }, stealth: 5,
    traits: [
      ["Fae Luck", "When you spend a hero point to add a d6, reroll 1s until the die shows 2 or higher."],
      ["Light-footed", "No penalty for moving through rough terrain, though you still can't sprint across it."],
      ["Socialite", "Reroll Persuasion checks, keeping the second result even if worse."]
    ]
  },
  {
    key: "halfElf", name: "Half-Elf", page: 30, size: "Medium", speed: 6, senses: "Low-light Vision", languages: "Common and Elven",
    traits: [
      ["Elven Heritage", "+2 to one Defence of your choice: Fortitude (Dark Elf parent), Reflex (Wood Elf), or Will (High Elf). The sheet asks which when the race is added."],
      ["Skilled", "One additional trained skill at 1st level, chosen from your class skills."]
    ]
  },
  {
    key: "nasha", name: "Nasha", page: 31, size: "Medium", speed: 6, senses: "Dark Vision", languages: "Beastongue and Common",
    traits: [
      ["Graceful", "Reroll Acrobatics checks, keeping the second result even if worse. Acrobatics is always a class skill."],
      ["Retractable Claws", "Unarmed attacks deal 1d6 slashing instead of normal unarmed damage."],
      ["Keen Scent", "Ignore cover and concealment within 10 squares for Perception checks, and no poor-visibility penalty when tracking."]
    ]
  },
  {
    key: "orc", name: "Orc", page: 32, size: "Medium", speed: 6, senses: "Low-light Vision", languages: "Orcish and Common",
    traits: [
      ["Ham-Fisted", "Use Str in place of Chr on Persuasion checks to intimidate. The target becomes 2 steps more hostile afterwards instead of 1."],
      ["Heavyset", "Treated as Large for size-specific limitations, and uses Large size modifiers on unarmed grapple checks. Doesn't apply in another form."],
      ["Resilient", "A second wind restores an extra 5 + half your level HP."]
    ]
  }
];

const ATTRIBUTE_LABELS = { str: "Str", agi: "Agi", vit: "Vit", int: "Int", mnd: "Mnd", chr: "Chr" };
const DEFENCE_LABELS = { reflex: "Reflex", fortitude: "Fortitude", will: "Will" };

function signed(n) {
  return n >= 0 ? `+${n}` : `${n}`;
}

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  const seed = CONFIG.LASTARC?.races ?? {};
  const ADD = CONST.ACTIVE_EFFECT_MODES.ADD;

  async function getOrCreateFolder(name, parentId = null) {
    let folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }

  const racesFolder = await getOrCreateFolder("Races");

  const existingNames = new Set(game.items.filter(i => i.type === "race").map(i => i.name));
  const toCreate = [];
  const skipped = [];
  const missingSeed = [];

  for (const r of RACES) {
    if (existingNames.has(r.name)) {
      skipped.push(r.name);
      continue;
    }
    const data = seed[r.key];
    if (!data) {
      missingSeed.push(r.name);
      continue;
    }

    const adjustments = { str: 0, agi: 0, vit: 0, int: 0, mnd: 0, chr: 0, ...data.adjustments };
    const caps = { str: null, agi: null, vit: null, int: null, mnd: null, chr: null, ...data.caps };

    const adjustmentText = data.freeAdjustment
      ? `+${data.freeAdjustment} to any one attribute`
      : Object.entries(data.adjustments).map(([k, v]) => `${signed(v)} ${ATTRIBUTE_LABELS[k]}`).join(", ");
    const capText = Object.entries(data.caps).map(([k, v]) => `${ATTRIBUTE_LABELS[k]} ${v}`).join(", ");

    const description = [
      `<p><strong>Attribute Adjustments:</strong> ${adjustmentText}. <strong>Caps:</strong> ${capText}.</p>`,
      `<p><strong>Size:</strong> ${r.size}${r.size === "Small" ? " (+1 Reflex Defence, +5 Stealth)" : ""}. `
        + `<strong>Speed:</strong> ${r.speed} squares. <strong>Special Senses:</strong> ${r.senses}. `
        + `<strong>Known Languages:</strong> ${r.languages}, plus a number of extra spoken languages equal to your Int modifier.</p>`,
      `<ul>${r.traits.map(([name, text]) => `<li><strong>${name}:</strong> ${text}</li>`).join("")}</ul>`,
      `<p><em>Rules Cyclopedia, ${r.name} (p.${r.page}).</em></p>`
    ].join("");

    const changes = [];
    for (const [def, value] of Object.entries(r.defences ?? {})) {
      changes.push({ key: `system.defences.${def}.misc`, mode: ADD, value: String(value) });
    }
    if (r.stealth) changes.push({ key: "system.skills.stealth.misc", mode: ADD, value: String(r.stealth) });

    const effects = changes.length ? [{
      name: `${r.name} Racial Traits`,
      img: "icons/svg/upgrade.svg",
      transfer: true,
      description: Object.entries(r.defences ?? {}).map(([def, v]) => `${signed(v)} ${DEFENCE_LABELS[def]}`)
        .concat(r.stealth ? [`${signed(r.stealth)} Stealth`] : []).join(", "),
      changes
    }] : [];

    toCreate.push({
      name: r.name,
      type: "race",
      folder: racesFolder.id,
      system: {
        description,
        adjustments,
        freeAdjustment: data.freeAdjustment ?? 0,
        caps
      },
      effects
    });
  }

  let created = [];
  if (toCreate.length) {
    created = await Item.createDocuments(toCreate);
  }

  const notes = [];
  if (skipped.length) notes.push(`skipped ${skipped.length} already present`);
  if (missingSeed.length) notes.push(`${missingSeed.length} missing from CONFIG.LASTARC.races (${missingSeed.join(", ")})`);

  const message = `<div class="last-arc-attack"><strong>Create Race Item Library</strong>`
    + `<div class="attack-note">Created ${created.length} race${created.length === 1 ? "" : "s"}${notes.length ? `, ${notes.join("; ")}` : ""}.</div>`
    + `<div class="attack-note">Filed into the Races folder in the Items sidebar — drag one onto a Character/NPC sheet's Race slot (Main &gt; Core tab), then set Land speed to the race's base speed.</div></div>`;

  ui.notifications.info(`Last Arc: created ${created.length} Race item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Create Race Item Library:", { created: created.map(i => i.name), skipped, missingSeed });
})();
