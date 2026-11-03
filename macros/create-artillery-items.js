/**
 * Last Arc: Tactics Analogue — Create Artillery Item Library
 * -------------------------------------------------------------
 * Creates the 5 named Chapter 11 (Airships) artillery pieces —
 * Bombard, Carronade, Culverin, Gatling Gun, Swivel Gun — as world
 * "artillery" Items, filed into an "Artillery" folder in the Items
 * sidebar. Each is a ready-to-duplicate template with its book-printed
 * damage formula/type/capacity and any special trait already set
 * (Swivel Gun's reduced size penalty, Gatling Gun's higher capacity and
 * piercing damage, Bombard's area attack) — drag any number of copies
 * onto a "vehicle" actor and adjust Facing/Gun Deck/Count per ship, the
 * same "catalog, then customize per instance" pattern
 * create-bestiary-items.js already uses for Natural Attacks.
 *
 * Run this BEFORE create-vehicle-actors.js, which matches artillery by
 * name against this catalog when building the book's 6 example vessels.
 *
 * Safe to re-run: matched by (type, name) and reused rather than
 * duplicated.
 *
 * HOW TO USE
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it.
 */

const ICON_DIR = "systems/last-arc-tactics-analogue/assets/icons";
const iconSlug = name => name.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const ARTILLERY = [
  {
    name: "Bombard",
    artilleryType: "bombard",
    damage: "9d10",
    damageType: "bludgeoning",
    capacity: 1,
    isAreaAttack: true,
    reducedSizePenalty: false,
    description: "<p>Targets all creatures in a 2x2 square in standard scale — this is an area attack. Creatures that occupy more than a single square take +1 die of damage (not automated; apply by hand).</p>"
  },
  {
    name: "Carronade",
    artilleryType: "carronade",
    damage: "6d10",
    damageType: "bludgeoning",
    capacity: 1,
    isAreaAttack: false,
    reducedSizePenalty: false,
    description: ""
  },
  {
    name: "Culverin",
    artilleryType: "culverin",
    damage: "5d10",
    damageType: "bludgeoning",
    capacity: 1,
    isAreaAttack: false,
    reducedSizePenalty: false,
    description: ""
  },
  {
    name: "Gatling Gun",
    artilleryType: "gatlingGun",
    damage: "4d10",
    damageType: "piercing",
    capacity: 10,
    isAreaAttack: false,
    reducedSizePenalty: false,
    description: "<p>May target all creatures in its path during an Attack Run (not automated — a GM/table reminder, same as this system's other un-automatable special actions).</p>"
  },
  {
    name: "Swivel Gun",
    artilleryType: "swivelGun",
    damage: "3d12",
    damageType: "bludgeoning",
    capacity: 1,
    isAreaAttack: false,
    reducedSizePenalty: true,
    description: "<p>Treats cumulative size penalties as -2 per step rather than -5 (already reflected in this item's Reduced Size Penalty flag).</p>"
  }
];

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

  const artilleryFolder = await getOrCreateFolder("Artillery");

  const existingArtillery = new Set(game.items.filter(i => i.type === "artillery").map(i => i.name));

  const toCreate = [];
  const skipped = [];

  for (const a of ARTILLERY) {
    if (existingArtillery.has(a.name)) { skipped.push(a.name); continue; }
    toCreate.push({
      name: a.name,
      type: "artillery",
      img: `${ICON_DIR}/artillery/${iconSlug(a.name)}.svg`,
      folder: artilleryFolder.id,
      system: {
        description: a.description,
        artilleryType: a.artilleryType,
        facing: "forward",
        gunDeck: 1,
        count: 1,
        damage: a.damage,
        damageType: a.damageType,
        capacity: a.capacity,
        isAreaAttack: a.isAreaAttack,
        reducedSizePenalty: a.reducedSizePenalty,
        attackMisc: 0,
        damageMisc: 0
      }
    });
  }

  let created = [];
  if (toCreate.length) created = await Item.createDocuments(toCreate);

  const message = `<div class="last-arc-attack"><strong>Create Artillery Item Library</strong>`
    + `<div class="attack-note">Created ${created.length} item${created.length === 1 ? "" : "s"}${skipped.length ? `, skipped ${skipped.length} already present` : ""}.</div>`
    + `<div class="attack-note">Filed into Artillery in the Items sidebar — drag any onto a Vehicle sheet's Artillery list to use it.</div></div>`;

  ui.notifications.info(`Last Arc: created ${created.length} Artillery item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Create Artillery Item Library:", { created: created.map(i => i.name), skipped });
})();
