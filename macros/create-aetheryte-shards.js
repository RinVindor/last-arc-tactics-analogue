/**
 * Last Arc: Tactics Analogue — Aetheryte Shards (Rules Cyclopedia, Chapter 17)
 * -------------------------------------------------
 * Creates the 15 Aetheryte Shards from the Optional Rules chapter
 * (p.362-363) as world Gear items (category "aetheryteShard") in an
 * "Aetheryte Shards" folder: Stellar, Solar and Lunar, each in five
 * tiers (Viridescent, Azureous, Purpurean, Ocherous, Damask).
 *
 * Turn on "Optional Rule: Aetheryte Shards" in System Settings, then use
 * the Infuse button on a shard's inventory row: it rolls Alchemy against
 * the shard's DC and, on a success, raises the chosen item's infusion
 * (see module/helpers/aetheryte.mjs). The shard is used up either way.
 *
 * "Aetheryte Shards cannot be purchased and can only be either found
 * naturally or crafted through Alchemy" — the Cost column is kept as the
 * item's price for loot value. The book gives no Availability or Bulk
 * for shards, so those are left at their defaults.
 *
 * Safe to re-run: items are matched by name and skipped if present.
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it.
 */

const TIERS = [
  { tier: 1, name: "Viridescent", cost: 1000, dc: 20, dust: 2 },
  { tier: 2, name: "Azureous", cost: 2000, dc: 25, dust: 4 },
  { tier: 3, name: "Purpurean", cost: 3000, dc: 30, dust: 6 },
  { tier: 4, name: "Ocherous", cost: 4000, dc: 35, dust: 8 },
  { tier: 5, name: "Damask", cost: 5000, dc: 40, dust: 10 }
];

// Lunar Shard tier -> armour DR range it applies to (p.362).
const LUNAR_BRACKETS = { 1: "2 or less", 2: "3, 4, or 5", 3: "6, 7, or 8", 4: "9, 10, or 11", 5: "12, 13, or 14" };

const KINDS = {
  stellar: {
    label: "Stellar",
    img: "icons/commodities/gems/gem-faceted-diamond-blue.webp",
    dust: "Stardust",
    page: 363,
    effect: (t) => t === 1
      ? "Grants an item a +1 bonus on the skill check or attack roll it's used for (a weapon's attack roll, an instrument's Perform check, and so on). Doesn't stack with an existing +1 bonus."
      : `Raises an item's +${t - 1} skill/attack bonus to +${t}.`
  },
  solar: {
    label: "Solar",
    img: "icons/commodities/gems/gem-faceted-diamond-pink-gold.webp",
    dust: "Stardust",
    page: 363,
    effect: (t) => t === 1
      ? "Grants a weapon a +1 bonus to damage and removes any -1 damage penalty it has. Doesn't stack with an existing +1 bonus."
      : `Raises a weapon's +${t - 1} damage bonus to +${t}.`
  },
  lunar: {
    label: "Lunar",
    img: "icons/commodities/gems/gem-faceted-diamond-silver-.webp",
    dust: "Moondust",
    page: 362,
    effect: (t) => `Increases the DR of armour with a DR of ${LUNAR_BRACKETS[t]} by +2. No armour may exceed its category's maximum DR (Light 12, Heavy 15, Mystic 10).`
  }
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

  const folder = await getOrCreateFolder("Aetheryte Shards");
  const toCreate = [];
  const skipped = [];

  for (const [kind, k] of Object.entries(KINDS)) {
    for (const t of TIERS) {
      const name = `${t.name} ${k.label} Shard`;
      if (game.items.find(i => i.name === name && i.type === "gear")) {
        skipped.push(name);
        continue;
      }
      toCreate.push({
        name,
        type: "gear",
        img: k.img,
        folder: folder.id,
        system: {
          category: "aetheryteShard",
          price: t.cost,
          description: `<p><strong>Infusion DC ${t.dc} (Alchemy).</strong> ${k.effect(t.tier)}</p>`
            + `<p>On a failed infusion the shard is lost and the item is unchanged. Shards can't be bought; they're found or crafted.</p>`
            + `<p><em>Rules Cyclopedia, Aetheryte Shards (p.${k.page}).</em></p>`,
          shard: { kind, tier: t.tier, infusionDC: t.dc },
          crafting: {
            skill: "alchemy",
            dc: t.dc,
            material1: { name: k.dust, quantity: t.dust },
            material2: { name: "", quantity: 1 },
            material3: { name: "", quantity: 1 }
          }
        }
      });
    }
  }

  const created = toCreate.length ? await Item.createDocuments(toCreate) : [];

  const message = `<div class="last-arc-attack"><strong>Create Aetheryte Shards</strong>`
    + `<div class="attack-note">Created ${created.length} shard${created.length === 1 ? "" : "s"}${skipped.length ? `, skipped ${skipped.length} already present` : ""}.</div>`
    + `<div class="attack-note">Filed into the Aetheryte Shards folder. Turn on "Optional Rule: Aetheryte Shards" in System Settings to use the Infuse button.</div></div>`;
  ui.notifications.info(`Last Arc: created ${created.length} Aetheryte Shard item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });
  console.log("Last Arc | Create Aetheryte Shards:", { created: created.map(i => i.name), skipped });
})();
