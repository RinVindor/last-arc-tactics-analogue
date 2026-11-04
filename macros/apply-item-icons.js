/**
 * Last Arc: Tactics Analogue — Apply Item Icons
 * -------------------------------------------------
 * The create-* macros now set an icon on every item they create, but
 * they skip items that already exist — so a world built before the
 * icons landed keeps the default bag. This macro walks every world
 * Item (and every item embedded on an Actor) and points its image at
 * the matching file in assets/icons/, using the same name → icon rules
 * as the create-* macros.
 *
 * Only items still on a Foundry default image are touched, so any art
 * you picked by hand is left alone. Set OVERWRITE_CUSTOM to true to
 * replace those too.
 *
 * Safe to re-run.
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it. It reports how many items were updated
 *     in a chat message and the console (F12).
 */

const OVERWRITE_CUSTOM = false;

const ICON_DIR = "systems/last-arc-tactics-analogue/assets/icons";
const iconSlug = name => name.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Files that exist per folder, so a name with no icon falls through
// instead of pointing at a missing file.
const ICONS = {
  artillery: ["bombard", "carronade", "culverin", "gatling-gun", "swivel-gun"],
  bestiary: ["aggressive", "beast", "beastkin", "bite", "blindsense", "celestial", "claw", "construct", "defensive",
    "dragon", "elemental", "fae", "fast-healing", "giant", "gore", "helpful", "hover", "incorporeal", "infernal",
    "lifesense", "scent", "slam", "sting", "territorial", "timid", "tremorsense", "truespeech", "undead"],
  class: ["bard", "initiate", "mage", "nonheroic", "ranger", "rogue", "warrior"],
  gear: ["adventurers-pack", "alchemy-kit", "bait", "magick-bag", "magick-pouch", "medical-kit", "smiths-tools",
    "survival-kit", "tent", "thieves-tools"],
  size: ["fine", "diminutive", "tiny", "small", "medium", "large", "huge", "gargantuan", "colossal"],
  zodiac: ["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio", "sagittarius", "capricorn",
    "aquarius", "pisces", "ophiuchus"]
};

const ACTION_ICONS = {
  "Attack with a Weapon": "attack",
  "Cast a Spell": "cast",
  "Charge": "charge",
  "Disarm": "disarm",
  "Fight Defensively": "defensive",
  "Grab": "grab",
  "Grapple": "grapple",
  "Break an Object": "break",
  "Attack an Object": "attack-object",
  "Draw a Hidden Weapon": "hidden-weapon",
  "Use Item from Inventory": "use-item",
  "Perform a Skill Check": "skill-check",
  "Suppressing an Enemy's Attack": "suppress",
  "Aiding an Attack Roll": "aid",
  "Aiding a Spellcraft Check": "aid",
  "Aid Another (Skill/Attribute Check)": "aid",
  "Move": "move",
  "Draw or Sheathe a Weapon": "draw-weapon",
  "Standing Up": "stand",
  "Shift": "shift",
  "Disengage": "disengage",
  "Interacting with an Item": "interact",
  "Retrieve a Stored Item": "retrieve",
  "Crawl": "crawl",
  "Reload": "reload",
  "Activate an Item": "activate",
  "Aim": "aim",
  "Second Wind": "second-wind",
  "Fall Prone": "prone",
  "Coup de Grace": "coup-de-grace",
  "Sprint": "sprint",
  "Block": "block",
  "Counterattack": "counterattack",
  "Activate Trap": "trap"
};

// Resources share icons by the word in their name that says what they are.
const RESOURCE_ICONS = [
  [/bone/i, "bone"], [/crystal|magicite|zodiac stone/i, "crystal"], [/fang/i, "fang"],
  [/feather|plume/i, "feather"], [/heart/i, "heart"], [/horn/i, "horn"], [/scale|chitin/i, "scale"],
  [/herb|bulb/i, "herb"], [/root/i, "root"], [/wood/i, "wood"], [/dust/i, "dust"],
  [/eye/i, "eye"], [/holy water/i, "holy-water"], [/flesh|tail|ectoplasm/i, "flesh"]
];

const DEFAULT_IMAGES = new Set(["icons/svg/item-bag.svg", "icons/svg/mystery-man.svg", ""]);

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  const has = (dir, slug) => ICONS[dir].includes(slug) ? `${ICON_DIR}/${dir}/${slug}.svg` : undefined;

  // Names of every folder the item sits in, innermost first. Embedded
  // items have no folder, so they fall back on name matching alone.
  function folderNames(item) {
    const names = [];
    for (let f = item.folder; f; f = f.folder) names.push(f.name);
    return names;
  }

  function gearIcon(item) {
    const slug = iconSlug(item.name);
    const folders = folderNames(item);
    if (has("gear", slug)) return has("gear", slug);
    if (folders.includes("Orchestral Scores") || /score/i.test(item.name)) return `${ICON_DIR}/gear/score.svg`;
    if (folders.includes("Poisons") || /poison|venom/i.test(item.name)) return `${ICON_DIR}/gear/poison.svg`;
    if (folders.includes("Potions") || /potion|elixir|ether/i.test(item.name)) return `${ICON_DIR}/gear/potion.svg`;
    if (folders.includes("Spell Scrolls") || /scroll/i.test(item.name)) return `${ICON_DIR}/gear/scroll.svg`;
    return undefined;
  }

  function iconFor(item) {
    const slug = iconSlug(item.name);
    switch (item.type) {
      case "action": return ACTION_ICONS[item.name] ? `${ICON_DIR}/action/${ACTION_ICONS[item.name]}.svg` : undefined;
      case "artillery": return has("artillery", slug);
      case "temperament":
      case "creatureCategory":
      case "additionalTrait":
      case "naturalAttack": return has("bestiary", slug);
      case "class": return has("class", slug);
      case "size": return has("size", slug);
      // Zodiac icons are PNGs, unlike the rest of assets/icons.
      case "starSign": return ICONS.zodiac.includes(slug) ? `${ICON_DIR}/zodiac/${slug}.png` : undefined;
      case "gear": return gearIcon(item);
      case "material": {
        const match = RESOURCE_ICONS.find(([re]) => re.test(item.name));
        return `${ICON_DIR}/resource/${match?.[1] ?? "default"}.svg`;
      }
    }
    return undefined;
  }

  const changes = item => {
    // Star signs were created with a sun placeholder, so that counts as a default for them.
    const isDefault = DEFAULT_IMAGES.has(item.img ?? "") || (item.type === "starSign" && item.img === "icons/svg/sun.svg");
    if (!OVERWRITE_CUSTOM && !isDefault) return null;
    const img = iconFor(item);
    return img && img !== item.img ? { _id: item.id, img } : null;
  };

  const worldUpdates = game.items.map(changes).filter(Boolean);
  if (worldUpdates.length) await Item.updateDocuments(worldUpdates);

  let embeddedCount = 0;
  for (const actor of game.actors) {
    const updates = actor.items.map(changes).filter(Boolean);
    if (!updates.length) continue;
    await actor.updateEmbeddedDocuments("Item", updates);
    embeddedCount += updates.length;
  }

  const message = `<div class="last-arc-attack"><strong>Apply Item Icons</strong>`
    + `<div class="attack-note">Updated ${worldUpdates.length} world item${worldUpdates.length === 1 ? "" : "s"} and ${embeddedCount} item${embeddedCount === 1 ? "" : "s"} on actors.</div></div>`;

  ui.notifications.info(`Last Arc: applied icons to ${worldUpdates.length + embeddedCount} item(s).`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Apply Item Icons:", { world: worldUpdates.length, embedded: embeddedCount });
})();
