/**
 * Last Arc: Tactics Analogue — Create Performances (Chapter 9)
 *
 * Creates all 15 named bardic performances from the rulebook as World
 * Items, filed into a "Performances" folder in the Items sidebar, ready
 * to drag onto any Bard's Performances tab. Safe to re-run — it skips
 * any performance that already exists (matched by name) instead of
 * creating a duplicate, and reuses the folder if it already exists
 * instead of making a new one.
 *
 * HOW TO USE:
 *   1. Open the Macros directory in Foundry, click "Create Macro".
 *   2. Name it whatever you like (e.g. "Create Performances"), set
 *      Macro Type to "Script".
 *   3. Paste this entire file into the command box and save.
 *   4. Click the macro. It will report how many were created/skipped
 *      in a chat message and in the console (F12).
 *
 * Every performance defaults to Perform Method: Instrument and Action:
 * Primary — edit either on the item's own sheet afterward if a
 * particular performance should default to Dance or Oratory instead.
 * The book doesn't give performances a Range/Target line the way spells
 * get one, so Target is filled with a short plain-language description
 * and Range is left blank. None of the 15 are explicitly marked as an
 * area effect in the book, so every one's Area Template starts at
 * "None" — set a shape/size by hand on any you'd like a template for.
 */

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  const ICON = "icons/svg/sound.svg";

  // Build a tier object list into the schema's tier1..tier6 shape.
  function tiers(list) {
    const out = {};
    list.forEach((t, i) => {
      out[`tier${i + 1}`] = {
        threshold: t.threshold ?? null,
        label: t.label ?? "",
        damageFormula: t.damageFormula ?? ""
      };
    });
    return out;
  }

  const PERFORMANCES = [
    {
      name: "Arrow Aubade",
      description: "Focus the aim of your ranger companions with this remarkable number.",
      opposesWill: false,
      target: "Allies",
      tierList: [
        { threshold: 20, label: "Allies deal +1d4 damage on all successful ranged attacks until the start of your next turn." },
        { threshold: 25, label: "As DC 20, but the bonus damage is +1d6." },
        { threshold: 30, label: "As DC 20, but the bonus damage is +1d8." },
        { threshold: 35, label: "As DC 20, but the bonus damage is +1d10." },
        { threshold: 40, label: "As DC 20, but the bonus damage is +1d12." }
      ]
    },
    {
      name: "Beau Capriccio",
      description: "An elegant tune that grants your allies a stronger sense of self.",
      opposesWill: false,
      target: "Allies",
      tierList: [
        { threshold: null, label: "Until the start of your next turn, allies may choose to use your Perform check in place of their Will Defence." }
      ]
    },
    {
      name: "Champion's Virelai",
      description: "A battle song that inspires your allies to fight with great bravery.",
      opposesWill: false,
      target: "Allies",
      tierList: [
        { threshold: 15, label: "Allies gain a +1 bonus to all weapon skills until the start of your next turn." },
        { threshold: 20, label: "As DC 15, but the bonus is +2." },
        { threshold: 25, label: "As DC 15, but the bonus is +3." },
        { threshold: 30, label: "As DC 15, but the bonus is +4." },
        { threshold: 35, label: "As DC 15, but the bonus is +5." }
      ]
    },
    {
      name: "Chanter's Etude",
      description: "A song that protects your allies from harmful magicks.",
      opposesWill: false,
      target: "Allies",
      tierList: [
        { threshold: 15, label: "Allies gain a +1 bonus to their Ref Defence against spells until the start of your next turn." },
        { threshold: 20, label: "As DC 15, but the bonus is +2." },
        { threshold: 25, label: "As DC 15, but the bonus is +3." },
        { threshold: 30, label: "As DC 15, but the bonus is +4." },
        { threshold: 35, label: "As DC 15, but the bonus is +5." }
      ]
    },
    {
      name: "Corrival's Requiem",
      description: "Fill your enemies' hearts with dread and despair with this sinister tune.",
      opposesWill: true,
      target: "An enemy",
      special: "This is a fear effect.",
      tierList: [
        { threshold: null, label: "The target suffers a -2 penalty to all defences until the start of your next turn." }
      ]
    },
    {
      name: "Jack Tar Chantey",
      description: "A lively song that inspires your allies to complete the tasks at hand.",
      opposesWill: false,
      target: "Allies",
      tierList: [
        { threshold: 15, label: "Allies gain a +1 bonus to all skill checks, excluding Weapon skills, Alchemy, Smithing, and Spellcraft checks." },
        { threshold: 20, label: "As DC 15, but the bonus is +2." },
        { threshold: 25, label: "As DC 15, but the bonus is +3." },
        { threshold: 30, label: "As DC 15, but the bonus is +4." },
        { threshold: 35, label: "As DC 15, but the bonus is +5." }
      ]
    },
    {
      name: "Knave's Madrigal",
      description: "A ridiculous and obnoxious tune that many find mentally taxing.",
      opposesWill: true,
      target: "An enemy",
      special: "This is a mind effect.",
      tierList: [
        { threshold: null, label: "The target suffers a -5 penalty to their Will Defence until the start of your next turn." }
      ]
    },
    {
      name: "Knight's Paeon",
      description: "A strong verse that emboldens your allies to hold the line.",
      opposesWill: false,
      target: "Allies",
      tierList: [
        { threshold: 15, label: "Allies gain a +1 bonus to their Ref Defence against all attacks until the start of your next turn." },
        { threshold: 20, label: "As DC 15, but the bonus is +2." },
        { threshold: 25, label: "As DC 15, but the bonus is +3." },
        { threshold: 30, label: "As DC 15, but the bonus is +4." },
        { threshold: 35, label: "As DC 15, but the bonus is +5." }
      ]
    },
    {
      name: "Mage's Ballad",
      description: "A magickal melody that empowers spellcasters.",
      opposesWill: false,
      target: "Allies",
      tierList: [
        { threshold: 15, label: "Allies gain a +1 bonus to all Spellcraft checks made until the start of your next turn." },
        { threshold: 20, label: "As DC 15, but the bonus is +2." },
        { threshold: 25, label: "As DC 15, but the bonus is +3." },
        { threshold: 30, label: "As DC 15, but the bonus is +4." },
        { threshold: 35, label: "As DC 15, but the bonus is +5." }
      ]
    },
    {
      name: "Mourning Elegy",
      description: "A bleak and depressing verse that saps even the most stalwart of their strength to persist.",
      opposesWill: true,
      target: "An enemy",
      special: "This is a mind effect.",
      tierList: [
        { threshold: null, label: "The target suffers a -5 penalty to their Fort Defence until the start of your next turn." }
      ]
    },
    {
      name: "Savage Scherzo",
      description: "A blustering tune, able to cut as deep as any blade.",
      opposesWill: true,
      target: "An enemy",
      resource: "hp",
      damageType: "unaspected",
      special: "This is a mind effect. Targets affected by this performance become immune to it until the start of your next turn. This performance does not end other performances affecting the creature.",
      tierList: [
        { threshold: 20, label: "The target takes 1d4 unaspected damage.", damageFormula: "1d4" },
        { threshold: 25, label: "As DC 20, except they take 1d6 unaspected damage.", damageFormula: "1d6" },
        { threshold: 30, label: "As DC 20, except they take 1d8 unaspected damage.", damageFormula: "1d8" },
        { threshold: 35, label: "As DC 20, except they take 1d10 unaspected damage.", damageFormula: "1d10" },
        { threshold: 40, label: "As DC 20, except they take 1d12 unaspected damage.", damageFormula: "1d12" }
      ]
    },
    {
      name: "Scamp's Nocturne",
      description: "A dark song that sows distress in the minds of those who wield magick.",
      opposesWill: true,
      target: "An enemy",
      resource: "mp",
      special: "This is a mind effect. This die may explode. Targets affected by this performance become immune to it until the start of your next turn. This performance does not end other performances affecting the creature.",
      tierList: [
        { threshold: 20, label: "The target loses 1d4 MP.", damageFormula: "1d4" },
        { threshold: 25, label: "As DC 20, except the target loses 1d6 MP.", damageFormula: "1d6" },
        { threshold: 30, label: "As DC 20, except the target loses 1d8 MP.", damageFormula: "1d8" },
        { threshold: 35, label: "As DC 20, except the target loses 1d10 MP.", damageFormula: "1d10" },
        { threshold: 40, label: "As DC 20, except the target loses 1d12 MP.", damageFormula: "1d12" }
      ]
    },
    {
      name: "Vagrant's Threnody",
      description: "A disheartening verse that weakens the enemy's resolve.",
      opposesWill: true,
      target: "An enemy",
      special: "This is a mind effect.",
      tierList: [
        { threshold: null, label: "The target suffers a -2 penalty to all attack rolls and skill checks until the start of your next turn." }
      ]
    },
    {
      name: "Valor Minne",
      description: "This warring song ensures your allies' weapons strike true.",
      opposesWill: false,
      target: "Allies",
      tierList: [
        { threshold: 20, label: "Allies deal +1d4 damage on all successful melee attacks until the start of your next turn." },
        { threshold: 25, label: "As DC 20, but the bonus damage is +1d6." },
        { threshold: 30, label: "As DC 20, but the bonus damage is +1d8." },
        { threshold: 35, label: "As DC 20, but the bonus damage is +1d10." },
        { threshold: 40, label: "As DC 20, but the bonus damage is +1d12." }
      ]
    },
    {
      name: "Vigil's Overture",
      description: "A song that fortifies your ally's constitution, keeping them in the fight.",
      opposesWill: false,
      target: "Allies",
      tierList: [
        { threshold: null, label: "Until the start of your next turn, allies may choose to use your Perform check in place of their Fort defence." }
      ]
    }
  ];

  // ----- Folder: file every performance under "Performances" -----
  async function getOrCreateFolder(name, parentId = null) {
    let folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }

  const performancesFolder = await getOrCreateFolder("Performances");

  const existingNames = new Set(game.items.filter(i => i.type === "performance").map(i => i.name));
  const toCreate = [];
  const skipped = [];

  for (const p of PERFORMANCES) {
    if (existingNames.has(p.name)) {
      skipped.push(p.name);
      continue;
    }
    toCreate.push({
      name: p.name,
      type: "performance",
      img: ICON,
      folder: performancesFolder.id,
      system: {
        description: `<p>${p.description}</p>`,
        method: "instrument",
        performTime: "primary",
        opposesWill: p.opposesWill,
        range: "",
        target: p.target,
        // None of the 15 named performances are explicitly marked as an
        // area effect in the book, so this is left at "none" for all of
        // them — set a shape/size by hand on any you'd like a template
        // for (e.g. a homebrew reading of Luminescence-style spells).
        area: { shape: "none", size: 0 },
        special: p.special ?? "",
        damage: {
          formula: "",
          type: p.damageType ?? "",
          resource: p.resource ?? "hp"
        },
        ...tiers(p.tierList)
      }
    });
  }

  let created = [];
  if (toCreate.length) {
    created = await Item.createDocuments(toCreate);
  }

  const message = `<div class="last-arc-attack"><strong>Create Performances</strong>`
    + `<div class="attack-note">Created ${created.length} performance${created.length === 1 ? "" : "s"}${skipped.length ? `, skipped ${skipped.length} already present (${skipped.join(", ")})` : ""}.</div>`
    + `<div class="attack-note">Filed into the Performances folder in the Items sidebar — drag each onto a Bard's Performances tab.</div></div>`;

  ui.notifications.info(`Last Arc: created ${created.length} performance item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Create Performances:", { created: created.map(i => i.name), skipped });
})();
