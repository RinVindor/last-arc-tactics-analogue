/**
 * Last Arc: Tactics Analogue — Delete All World Items
 * -----------------------------------------------------------------------
 * Deletes EVERY Item in the world's root Items directory (the Items
 * sidebar) — every type, in every folder — along with every Item folder
 * itself, so the sidebar comes back completely empty. Meant as a clean
 * slate before re-running the create-*.js macros (technicks, class
 * features/talents, starter classes, starter actions, spell compendium),
 * rather than deleting each item or folder by hand.
 *
 * This does NOT touch anything embedded on an Actor (a character's own
 * inventory, technicks, talents, etc.) — only standalone World Items
 * sitting in the Items sidebar itself. It also does not touch Compendium
 * packs.
 *
 * Irreversible. Shows a confirmation dialog naming exactly how many
 * items and folders will be deleted before doing anything; cancelling
 * (or closing the dialog) deletes nothing.
 *
 * HOW TO USE:
 *   1. Open the Macros directory in Foundry, click "Create Macro".
 *   2. Name it whatever you like (e.g. "Delete All Items"), set
 *      Macro Type to "Script".
 *   3. Paste this entire file into the command box and save.
 *   4. Click the macro, review the confirmation dialog, confirm.
 *      It reports how many items/folders were deleted in a chat
 *      message and the console (F12).
 */

(async () => {
  const SYSTEM_ID = "last-arc-tactics-analogue";
  if (game.system.id !== SYSTEM_ID) {
    ui.notifications.error("This macro is for the Last Arc: Tactics Analogue system.");
    return;
  }

  if (!game.user.isGM) {
    ui.notifications.error("Only a GM can delete world items.");
    return;
  }

  const itemIds = game.items.map(i => i.id);
  const folderIds = game.folders.filter(f => f.type === "Item").map(f => f.id);

  if (!itemIds.length && !folderIds.length) {
    ui.notifications.info("Last Arc: the Items sidebar is already empty — nothing to delete.");
    return;
  }

  const confirmed = await Dialog.confirm({
    title: "Delete All World Items",
    content: `<p>This will permanently delete <strong>${itemIds.length}</strong> item${itemIds.length === 1 ? "" : "s"} `
      + `and <strong>${folderIds.length}</strong> folder${folderIds.length === 1 ? "" : "s"} from the Items sidebar.</p>`
      + `<p>Actor-owned items (character inventories, technicks, talents, etc.) and compendium packs are <strong>not</strong> affected.</p>`
      + `<p>This cannot be undone. Continue?</p>`,
    yes: () => true,
    no: () => false,
    defaultYes: false
  });
  if (!confirmed) {
    ui.notifications.info("Last Arc: delete cancelled — nothing was removed.");
    return;
  }

  let itemsDeleted = 0;
  let foldersDeleted = 0;

  if (itemIds.length) {
    const deleted = await Item.deleteDocuments(itemIds);
    itemsDeleted = deleted.length;
  }
  if (folderIds.length) {
    const deleted = await Folder.deleteDocuments(folderIds);
    foldersDeleted = deleted.length;
  }

  const message = `<div class="last-arc-attack"><strong>Delete All Items</strong>`
    + `<div class="attack-note">Deleted ${itemsDeleted} item${itemsDeleted === 1 ? "" : "s"} and ${foldersDeleted} folder${foldersDeleted === 1 ? "" : "s"} from the Items sidebar.</div></div>`;

  ui.notifications.info(`Last Arc: deleted ${itemsDeleted} item(s) and ${foldersDeleted} folder(s).`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });

  console.log("Last Arc | Delete All Items:", { itemsDeleted, foldersDeleted });
})();
