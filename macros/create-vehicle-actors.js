/**
 * Last Arc: Tactics Analogue — Create Vehicle Actors
 * ----------------------------------------------------
 * Creates the 6 example vessels from Chapter 11 (Airships) as
 * "vehicle"-type Actors — Dreadnought, Air Skiff, Battaloon, Gyrocopter,
 * Sky Barge, Sky Galleon — filed into a "Vehicles" folder in the Actors
 * sidebar. Every stat is entered directly from the book's printed
 * statblock (vehicles have no attribute/level-derived formula — see
 * module/data/actor-vehicle.mjs).
 *
 * Run macros/create-artillery-items.js FIRST — this macro matches Gun
 * Deck/Forward Gun armaments by name against that catalog (Bombard,
 * Carronade, Culverin, Gatling Gun, Swivel Gun), duplicating and
 * customizing each with this vessel's own facing/gun-deck/count. Any
 * armament not found in the catalog is skipped and reported, never
 * invented — the same policy create-bestiary-actors.js uses for
 * equipment/technicks.
 *
 * Safe to re-run: matched by Actor name and skipped if already present.
 *
 * HOW TO USE
 *  1. Run "Create Artillery Item Library" first.
 *  2. In Foundry, open the Macros directory (bottom of the sidebar).
 *  3. Create a new Macro, type "Script", and paste this entire file in.
 *  4. Click the macro to run it.
 */

const VESSELS = [
  {
    name: "Dreadnought",
    cr: "20",
    size: "colossal",
    crewQuality: "master",
    gunnerLevel: 20,
    defences: { reflex: 14, reflexFlatFooted: 12, fortitude: 50 },
    hp: 1250,
    dr: 30,
    breakThreshold: 250,
    speed: { standard: 0, naval: 4, movementType: "fly", hover: true },
    space: "3x3 squares (naval scale)",
    cargo: 1800,
    crewRequired: 200,
    passengers: 600,
    carriedCraft: "20 Gyrocopters",
    armaments: [
      { name: "Swivel Gun", facing: "port", gunDeck: 1, count: 10 },
      { name: "Swivel Gun", facing: "starboard", gunDeck: 1, count: 10 },
      { name: "Bombard", facing: "port", gunDeck: 2, count: 2 },
      { name: "Bombard", facing: "starboard", gunDeck: 2, count: 2 },
      { name: "Carronade", facing: "port", gunDeck: 3, count: 8 },
      { name: "Carronade", facing: "starboard", gunDeck: 3, count: 8 }
    ]
  },
  {
    name: "Air Skiff",
    cr: "6",
    size: "huge",
    crewQuality: "standard",
    gunnerLevel: 6,
    defences: { reflex: 15, reflexFlatFooted: 12, fortitude: 20 },
    hp: 80,
    dr: 15,
    breakThreshold: 75,
    speed: { standard: 16, naval: 6, movementType: "fly", hover: true },
    space: "3x3 squares; 1 square (naval scale)",
    cargo: 6,
    crewRequired: 1,
    passengers: 0,
    carriedCraft: "",
    armaments: [
      { name: "Swivel Gun", facing: "forward", gunDeck: 1, count: 1 }
    ]
  },
  {
    name: "Battaloon",
    cr: "16",
    size: "gargantuan",
    crewQuality: "skilled",
    gunnerLevel: 16,
    defences: { reflex: 16, reflexFlatFooted: 12, fortitude: 40 },
    hp: 1200,
    dr: 25,
    breakThreshold: 140,
    speed: { standard: 0, naval: 4, movementType: "fly", hover: true },
    space: "2x2 squares (naval scale)",
    cargo: 300,
    crewRequired: 50,
    passengers: 150,
    carriedCraft: "",
    armaments: [
      { name: "Carronade", facing: "port", gunDeck: 1, count: 6 },
      { name: "Carronade", facing: "starboard", gunDeck: 1, count: 6 }
    ]
  },
  {
    name: "Gyrocopter",
    cr: "8",
    size: "huge",
    crewQuality: "standard",
    gunnerLevel: 8,
    defences: { reflex: 18, reflexFlatFooted: 12, fortitude: 25 },
    hp: 120,
    dr: 15,
    breakThreshold: 45,
    speed: { standard: 16, naval: 6, movementType: "fly", hover: true },
    space: "3x3 squares; 1 square (naval scale)",
    cargo: 11,
    crewRequired: 1,
    passengers: 0,
    carriedCraft: "",
    armaments: [
      { name: "Gatling Gun", facing: "forward", gunDeck: 1, count: 1 }
    ]
  },
  {
    name: "Sky Barge",
    cr: "6",
    size: "colossal",
    crewQuality: "untrained",
    gunnerLevel: 0,
    defences: { reflex: 14, reflexFlatFooted: 12, fortitude: 25 },
    hp: 300,
    dr: 25,
    breakThreshold: 75,
    speed: { standard: 0, naval: 4, movementType: "fly", hover: true },
    space: "2x2 squares (naval scale)",
    cargo: 120,
    crewRequired: 20,
    passengers: 180,
    carriedCraft: "",
    armaments: []
  },
  {
    name: "Sky Galleon",
    cr: "10",
    size: "gargantuan",
    crewQuality: "standard",
    gunnerLevel: 10,
    defences: { reflex: 12, reflexFlatFooted: 12, fortitude: 25 },
    hp: 180,
    dr: 20,
    breakThreshold: 75,
    speed: { standard: 0, naval: 6, movementType: "fly", hover: true },
    space: "1 square (naval scale)",
    cargo: 120,
    crewRequired: 2,
    passengers: 6,
    carriedCraft: "1 Air Skiff",
    armaments: [
      { name: "Culverin", facing: "port", gunDeck: 1, count: 3 },
      { name: "Culverin", facing: "starboard", gunDeck: 1, count: 3 }
    ]
  }
];

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  async function getOrCreateFolder(name, type, parentId = null) {
    let folder = game.folders.find(f => f.type === type && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type, folder: parentId, sorting: "a" });
  }
  const vehiclesFolder = await getOrCreateFolder("Vehicles", "Actor");

  // ----- Artillery catalog index (case-insensitive name match, first match wins) -----
  const artilleryIdx = new Map();
  for (const i of game.items.filter(i => i.type === "artillery")) {
    const key = i.name.trim().toLowerCase();
    if (!artilleryIdx.has(key)) artilleryIdx.set(key, i);
  }

  function cleanItemData(doc, overrides = {}) {
    return {
      name: overrides.name ?? doc.name,
      type: doc.type,
      img: doc.img,
      system: foundry.utils.mergeObject(foundry.utils.deepClone(doc.system), overrides.system ?? {}, { inplace: false })
    };
  }

  const existingActorNames = new Set(game.actors.map(a => a.name));

  const report = {
    created: [],
    skippedExisting: [],
    notFoundArtillery: {}
  };

  const toCreate = [];

  for (const v of VESSELS) {
    if (existingActorNames.has(v.name)) { report.skippedExisting.push(v.name); continue; }

    const items = [];

    for (const arm of v.armaments) {
      const key = arm.name.trim().toLowerCase();
      const catalogItem = artilleryIdx.get(key);
      if (!catalogItem) {
        (report.notFoundArtillery[v.name] ??= []).push(arm.name);
        continue;
      }
      items.push(cleanItemData(catalogItem, {
        system: {
          facing: arm.facing,
          gunDeck: arm.gunDeck,
          count: arm.count
        }
      }));
    }

    toCreate.push({
      name: v.name,
      type: "vehicle",
      folder: vehiclesFolder.id,
      items,
      system: {
        details: {
          cr: v.cr,
          size: v.size,
          crewQuality: v.crewQuality,
          gunnerLevel: v.gunnerLevel,
          biography: ""
        },
        defences: {
          reflex: { total: v.defences.reflex },
          reflexFlatFooted: v.defences.reflexFlatFooted,
          fortitude: { total: v.defences.fortitude },
          pilotAtHelm: true
        },
        resources: {
          hp: { value: v.hp, max: v.hp }
        },
        damageReduction: { total: v.dr },
        breakThreshold: { total: v.breakThreshold },
        breakGauge: { value: 0 },
        speed: {
          standard: v.speed.standard,
          naval: v.speed.naval,
          movementType: v.speed.movementType,
          hover: v.speed.hover
        },
        cargo: v.cargo,
        crewRequired: v.crewRequired,
        passengers: v.passengers,
        carriedCraft: v.carriedCraft,
        space: v.space
      }
    });
  }

  let created = [];
  if (toCreate.length) created = await Actor.createDocuments(toCreate);
  report.created = created.map(a => a.name);

  const notFoundLines = Object.entries(report.notFoundArtillery)
    .map(([name, arms]) => `<li><strong>${name}</strong>: ${arms.join(", ")}</li>`)
    .join("");

  const message = `<div class="last-arc-attack"><strong>Create Vehicle Actors</strong>`
    + `<div class="attack-note">Created ${created.length} vessel${created.length === 1 ? "" : "s"}${report.skippedExisting.length ? `, skipped ${report.skippedExisting.length} already present (${report.skippedExisting.join(", ")})` : ""}.</div>`
    + (notFoundLines ? `<div class="attack-note">Missing artillery catalog items (run Create Artillery Item Library first):<ul>${notFoundLines}</ul></div>` : "")
    + `<div class="attack-note">Filed into Vehicles in the Actors sidebar.</div></div>`;

  ui.notifications.info(`Last Arc: created ${created.length} vessel(s)${report.skippedExisting.length ? `, skipped ${report.skippedExisting.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Create Vehicle Actors:", report);
})();
