/**
 * Last Arc: Tactics Analogue — Create Summoner & Aeon Idols
 * -----------------------------------------------------------
 * Creates everything a character needs to summon Aeons (Rules
 * Cyclopedia, Chapter 12 Summoner p.210-211 and Chapter 13 Aeons
 * p.217-235):
 *  - The "Summoner" Advanced Class (HP 5+Vit and MP 3+Mnd per level,
 *    +2 Ref / +4 Will, entry requirements), with a Class Feature per
 *    entry on its level table.
 *  - The Evoker Talent Tree (8 talents).
 *  - The 8 Aeon Idols as gear items (1/10 bulk, flagged with the Aeon
 *    they unlock). Idols can't be bought or crafted, so they have no price.
 *
 * The Aeons themselves are NOT created here: each one is built fresh,
 * at the summoner's current class level, the moment it's summoned (see
 * module/helpers/summoning.mjs). For a complete Aeon (spells, technicks,
 * Elemental category), run these first so the summon can copy them from
 * the Items sidebar: create-technicks.js, create-magic-macro.js,
 * create-bestiary-items.js, create-size-items.js. The Conjurer talents
 * (Summon Elemental, Astral Flow, Guardian Force, Ferocious Guardian)
 * come from create-class-features.js.
 *
 * HOW TO USE: Foundry > Macros > Create Macro > Script > paste this
 * whole file > click it. Safe to re-run: items are matched by name+type
 * and reused rather than duplicated.
 */

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  async function getOrCreateFolder(name, parentId = null) {
    let folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }
  async function findOrCreate(type, name, data, img, folderId, flags = {}) {
    const existing = game.items.find(i => i.type === type && i.name === name);
    if (existing) return { item: existing, created: false };
    return { item: await Item.create({ name, type, img, folder: folderId, system: data, flags }), created: true };
  }

  const advClassFolder = await getOrCreateFolder("Advanced Classes");
  const featuresFolder = await getOrCreateFolder("Summoner", (await getOrCreateFolder("Class Features")).id);
  const talentsFolder = await getOrCreateFolder("Summoner", (await getOrCreateFolder("Talents")).id);
  const idolFolder = await getOrCreateFolder("Aeon Idols");

  let created = 0, reused = 0;
  const tally = (r) => { if (r.created) created++; else reused++; return r.item; };

  // ----- Class Features (p.210) -----
  const conduit = (n) => `Summon any Aeon one additional time per day (${n} extra use${n > 1 ? "s" : ""} per day in total). Tracked automatically by the Summoning panel.`;
  const highArcana = "Learn one ability of your choice from the High Arcana list (Rules Cyclopedia p.155). Pick them with the High Arcana button on the Classes tab; only learned ones show on your spells.";
  const talent = "Choose a talent from the Arcanist, Conjurer, or Evoker talent tree.";
  const FEATURES = [
    { level: 1, name: "Summon Aeon", talentPicksBonus: 0, description: "Summon any Aeon whose idol you carry, using Summon Elemental. Each Aeon once per day; it stays for 5 + Mnd modifier turns and costs 5 x Summoner level MP. Its power scales with your Summoner level and it uses your character level for level-based effects. Aeons count as elementals. Use the Summoning panel on the Actions tab." },
    { level: 1, name: "Talent", talentPicksBonus: 1, description: talent },
    { level: 2, name: "Astral Conduit 1", talentPicksBonus: 0, description: conduit(1) },
    { level: 3, name: "Talent", talentPicksBonus: 1, description: talent },
    { level: 4, name: "Astral Conduit 2", talentPicksBonus: 0, description: conduit(2) },
    { level: 5, name: "Talent", talentPicksBonus: 1, description: talent },
    { level: 6, name: "Astral Conduit 3", talentPicksBonus: 0, description: conduit(3) },
    { level: 6, name: "High Arcana", talentPicksBonus: 0, description: highArcana },
    { level: 7, name: "High Arcana", talentPicksBonus: 0, description: highArcana },
    { level: 7, name: "Talent", talentPicksBonus: 1, description: talent },
    { level: 8, name: "Astral Conduit 4", talentPicksBonus: 0, description: conduit(4) },
    { level: 8, name: "High Arcana", talentPicksBonus: 0, description: highArcana },
    { level: 9, name: "High Arcana", talentPicksBonus: 0, description: highArcana },
    { level: 9, name: "Talent", talentPicksBonus: 1, description: talent },
    { level: 10, name: "Astral Conduit 5", talentPicksBonus: 0, description: conduit(5) },
    { level: 10, name: "High Arcana", talentPicksBonus: 0, description: highArcana }
  ];

  const featureUuids = [];
  for (const f of FEATURES) {
    // Repeated names ("Talent", "High Arcana") get their level appended
    // so each row is its own item.
    const name = ["Talent", "High Arcana"].includes(f.name) ? `Summoner: ${f.name} (${f.level})` : `Summoner: ${f.name}`;
    const item = tally(await findOrCreate("classFeature", name, {
      description: `<p>${f.description}</p>`, level: f.level, talentPicksBonus: f.talentPicksBonus
    }, "icons/svg/book.svg", featuresFolder.id));
    featureUuids.push(item.uuid);
  }

  // ----- The Summoner Advanced Class -----
  const existingClass = game.items.find(i => i.type === "advancedClass" && i.name === "Summoner");
  if (existingClass) {
    const current = [...(existingClass.system.featureUuids ?? [])];
    for (const uuid of featureUuids) if (!current.includes(uuid)) current.push(uuid);
    await existingClass.update({ "system.featureUuids": current });
    reused++;
  } else {
    await Item.create({
      name: "Summoner", type: "advancedClass", img: "icons/svg/oak.svg", folder: advClassFolder.id,
      system: {
        description: "<p>Wielders of the old gods' power who call upon the elemental avatars known as Aeons (Rules Cyclopedia p.210).</p><p>Summoners may select talents from the Arcanist, Conjurer, and Evoker talent trees.</p>",
        level: 1,
        hitDie: { start: 5, perLevel: 5 },
        manaDie: { start: 3, perLevel: 3 },
        initiativeDie: "d8",
        defenceBonus: { reflex: 2, fortitude: 0, will: 4 },
        trainedSkills: 0,
        featureUuids,
        requirements: {
          minLevel: 7,
          trainedSkills: "lore, spellcraft",
          weaponSkillsProficient: "",
          technicks: "Arcane Study",
          talentsText: "Summon Elemental and at least one other talent from the Conjurer talent tree.",
          special: "The Old Gods Waken: must have completed a pilgrimage to a primal temple and claimed its idol by defeating its Aeon."
        }
      }
    });
    created++;
  }

  // ----- Evoker Talent Tree (p.210-211) -----
  // Astral Rush I/II are automated (they lower the Command cost on the
  // Summoning panel); the rest are reference text for now.
  const TALENTS = [
    ["Astral Rush I", "", "Use a secondary action, rather than a primary action, to grant your summoned elemental its entire turn of actions. (Automated: lowers the Summoning panel's Command cost.)"],
    ["Astral Rush II", "Astral Rush I", "Use a minor action to grant your summoned elemental its entire turn of actions. (Automated: lowers the Summoning panel's Command cost.)"],
    ["Astral Surge", "", "Once per encounter, as a primary action, move your elemental to the top of the Break Gauge."],
    ["Focus Aggression", "Ferocious Guardian, Focus Mettle, Guardian Force", "Once per turn, as a minor action, make a DC 20 Spellcraft check; on a success your elemental deals +1 die of damage on all successful attacks until the start of your next turn."],
    ["Focus Mettle", "Ferocious Guardian, Guardian Force", "Once per turn, as a minor action, make a DC 20 Spellcraft check; on a success your elemental gains +2 to all attack rolls, skill checks, and defences until the start of your next turn."],
    ["Life Bond", "Life Link", "While your elemental has at least 1 HP, damage that would reduce you to 0 HP reduces your elemental's HP instead (any excess still applies to you). No effect if you and your elemental are damaged by the same source."],
    ["Life Link", "", "While you have at least 1 HP, damage that would reduce your elemental to 0 HP reduces your HP instead. No effect if the damage would exceed your current HP."],
    ["Mana Cede", "", "When your Aeon casts a spell costing more MP than it has, it may also spend your MP. It may also use one of your High Arcana on a spell it casts, raising the MP cost accordingly."]
  ];
  for (const [name, prerequisites, description] of TALENTS) {
    tally(await findOrCreate("talent", name, {
      description: `<p>${description}</p>`, prerequisites, talentTree: "Summoner - Evoker", sourceClass: "Summoner"
    }, "icons/svg/upgrade.svg", talentsFolder.id));
  }

  // ----- Aeon Idols (p.218) -----
  const IDOLS = [
    ["Idol of Flames", "sirius", "Sirius", "uncommon"],
    ["Idol of Storms", "altair", "Altair", "uncommon"],
    ["Idol of Frost", "arcturus", "Arcturus", "uncommon"],
    ["Idol of Trees", "pleiades", "Pleiades", "rare"],
    ["Idol of Winds", "alioth", "Alioth", "rare"],
    ["Idol of Stones", "rasalas", "Rasalas", "rare"],
    ["Idol of Plagues", "betelgeuse", "Betelgeuse", "exotic"],
    ["Idol of Dragons", "fomalhaut", "Fomalhaut", "exotic"]
  ];
  for (const [name, key, aeon, availability] of IDOLS) {
    tally(await findOrCreate("gear", name, {
      description: `<p>An ancient idol of the primal ${aeon}. A summoner carrying it may summon the Aeon ${aeon}. Cannot be bought or crafted.</p>`,
      category: "idol", availability, bulk: 0.1, quantity: 1, price: 0
    }, "icons/svg/statue.svg", idolFolder.id, { [SYSTEM_ID]: { aeon: key } }));
  }

  const message = `<div class="last-arc-attack"><strong>Create Summoner &amp; Aeon Idols</strong>`
    + `<div class="attack-note">Created ${created} item(s); ${reused} already existed and were reused.</div>`
    + `<div class="attack-note">Drop the Summoner class and an idol onto a character, then use the Summoning panel on the Actions tab.</div></div>`;
  ui.notifications.info(`Last Arc: Summoner & idols ready (${created} created, ${reused} reused).`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });
})();
