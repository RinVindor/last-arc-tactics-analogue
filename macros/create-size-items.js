/**
 * Last Arc: Tactics Analogue — Size Item Library
 * -------------------------------------------------
 * Creates a world-level "size" item for each of Chapter 10's nine
 * creature sizes (Fine through Colossal) — the same droppable singleton
 * type already used in the Race/Size/Ethos trait slot on Character, NPC,
 * and Beast sheets alike (see data/item-size.mjs).
 *
 * Every size-based penalty/bonus the book prints is written directly
 * onto each item's own fields (not just described in text):
 *  - Grapple check modifier and Break Threshold bonus (Chapter 10,
 *    applies to every actor type).
 *  - Str/Agi/Vit attribute adjustments, Reflex Defence modifier, and
 *    Stealth modifier (Chapter 16 — LastArcActor only ever APPLIES
 *    these on a "beast" actor, but they live on this shared item type
 *    the same way Race's own attribute adjustments do).
 *  - Bulk multiplier (reference only — this system's Bulk math has no
 *    per-size scaling hook yet, so it's informational, same as the
 *    book prints it).
 * Dropping one onto a sheet is all that's needed — LastArcActor#
 * _prepareCharacterData reads every field straight off the embedded
 * item, nothing else to configure.
 *
 * Filed into a flat "Sizes" folder in the Items sidebar (Size isn't
 * Bestiary-specific — it's used by Character and NPC sheets too — so
 * unlike the Chapter 16 catalog in create-bestiary-items.js this one
 * isn't nested under Bestiary).
 *
 * Safe to re-run: every item is matched by name first and reused rather
 * than duplicated, and the folder is reused if it already exists.
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it. It creates 9 world Items, filed into
 *     the Sizes folder in the Items sidebar, and reports how many were
 *     created/skipped in a chat message and the console (F12).
 *  4. Drag one onto any Character/NPC/Beast sheet's Size slot (Main >
 *     Core tab) to set that creature's size.
 */

// Chapter 10 (universal) + Chapter 16 (Beast-only in practice, but
// carried on every Size item regardless — see item-size.mjs's own doc
// comment for why). These numbers are the book's own tables, written
// straight into each created item's fields below.
const ICON_DIR = "systems/last-arc-tactics-analogue/assets/icons";
const iconSlug = name => name.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const SIZES = [
  { key: "fine", name: "Fine", grappleModifier: -20, breakThresholdBonus: 0, str: -8, agi: 8, vit: 0, reflex: 10, stealth: 20, bulkMultiplier: 0.01 },
  { key: "diminutive", name: "Diminutive", grappleModifier: -15, breakThresholdBonus: 0, str: -6, agi: 6, vit: 0, reflex: 5, stealth: 15, bulkMultiplier: 0.25 },
  { key: "tiny", name: "Tiny", grappleModifier: -10, breakThresholdBonus: 0, str: -4, agi: 4, vit: 0, reflex: 2, stealth: 10, bulkMultiplier: 0.5 },
  { key: "small", name: "Small", grappleModifier: -5, breakThresholdBonus: 0, str: -2, agi: 2, vit: 0, reflex: 1, stealth: 5, bulkMultiplier: 0.75 },
  { key: "medium", name: "Medium", grappleModifier: 0, breakThresholdBonus: 0, str: 0, agi: 0, vit: 0, reflex: 0, stealth: 0, bulkMultiplier: 1 },
  { key: "large", name: "Large", grappleModifier: 5, breakThresholdBonus: 5, str: 8, agi: -2, vit: 8, reflex: -1, stealth: -5, bulkMultiplier: 2 },
  { key: "huge", name: "Huge", grappleModifier: 10, breakThresholdBonus: 10, str: 16, agi: -4, vit: 16, reflex: -2, stealth: -10, bulkMultiplier: 5 },
  { key: "gargantuan", name: "Gargantuan", grappleModifier: 15, breakThresholdBonus: 20, str: 24, agi: -4, vit: 24, reflex: -5, stealth: -15, bulkMultiplier: 10 },
  { key: "colossal", name: "Colossal", grappleModifier: 20, breakThresholdBonus: 50, str: 32, agi: -4, vit: 32, reflex: -10, stealth: -20, bulkMultiplier: 20 }
];

function signed(n) {
  return n >= 0 ? `+${n}` : `${n}`;
}

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  // ----- Folder: file every size under "Sizes" -----
  async function getOrCreateFolder(name, parentId = null) {
    let folder = game.folders.find(f => f.type === "Item" && f.name === name && (f.folder?.id ?? null) === parentId);
    if (folder) return folder;
    return Folder.create({ name, type: "Item", folder: parentId, sorting: "a" });
  }

  const sizesFolder = await getOrCreateFolder("Sizes");

  const existingNames = new Set(game.items.filter(i => i.type === "size").map(i => i.name));
  const toCreate = [];
  const skipped = [];

  for (const s of SIZES) {
    if (existingNames.has(s.name)) {
      skipped.push(s.name);
      continue;
    }
    const descriptionLines = [
      `Grapple check modifier: ${signed(s.grappleModifier)}. Break Threshold bonus: ${signed(s.breakThresholdBonus)}.`,
      `Beast-only (Chapter 16): Str ${signed(s.str)}, Agi ${signed(s.agi)}, Vit ${signed(s.vit)}, Ref Defence ${signed(s.reflex)}, Stealth ${signed(s.stealth)}. Bulk multiplier x${s.bulkMultiplier} (reference only).`
    ];
    toCreate.push({
      name: s.name,
      type: "size",
      img: `${ICON_DIR}/size/${iconSlug(s.name)}.svg`,
      folder: sizesFolder.id,
      system: {
        description: `<p>${descriptionLines.join(" ")}</p>`,
        sizeKey: s.key,
        grappleModifier: s.grappleModifier,
        breakThresholdBonus: s.breakThresholdBonus,
        attributeAdjustments: { str: s.str, agi: s.agi, vit: s.vit, int: 0, mnd: 0, chr: 0 },
        reflexDefenceModifier: s.reflex,
        stealthModifier: s.stealth,
        bulkMultiplier: s.bulkMultiplier
      }
    });
  }

  let created = [];
  if (toCreate.length) {
    created = await Item.createDocuments(toCreate);
  }

  const message = `<div class="last-arc-attack"><strong>Create Size Item Library</strong>`
    + `<div class="attack-note">Created ${created.length} size${created.length === 1 ? "" : "s"}${skipped.length ? `, skipped ${skipped.length} already present` : ""}.</div>`
    + `<div class="attack-note">Filed into the Sizes folder in the Items sidebar — drag one onto a Character/NPC/Beast sheet's Size slot (Main &gt; Core tab).</div></div>`;

  ui.notifications.info(`Last Arc: created ${created.length} Size item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Create Size Item Library:", { created: created.map(i => i.name), skipped });
})();
