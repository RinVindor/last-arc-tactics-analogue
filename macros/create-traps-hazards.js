/**
 * Last Arc: Tactics Analogue — Traps and Hazards (Rules Cyclopedia, Chapter 14)
 * -------------------------------------------------
 * Creates the 15 example traps (p.242-243) and the natural hazards
 * (p.244-245) as Gear items, category "trap" or "hazard", in a "Traps
 * and Hazards" folder with "Traps" and "Hazards" subfolders.
 *
 * Put one on any actor (a GM-owned NPC works well as a trap holder),
 * target the tokens it affects, and use the Trigger button on its
 * inventory row (see module/helpers/traps.mjs). Place the holder's token
 * (hidden, if you like) on the trapped square: in combat, an enemy moving
 * into or out of it offers the holder's owner an Activate Trap button
 * (module/helpers/trap-activation.mjs). The attack is rolled
 * against each target's Defence; damage is rolled once and applied in
 * full on a hit, or half on a miss where the book says so. Secondary
 * effects (Break Gauge steps, pins, statuses) are listed on the chat card
 * for the GM to apply.
 *
 * The Trigger dialog takes an attack bonus and lets you change the
 * damage formula:
 *  - Heat, cold, fire and smoke gain +5 for each consecutive hour or turn.
 *  - An undetected trap's target is flat-footed against it.
 *  - Falling Damage is 1d6 per 2 squares fallen (max 20d6); set the
 *    formula in the dialog.
 *  - A trap enlarged by one or more size steps (1/4/9/16/25 squares) is
 *    +2 CR per step; its numbers don't change.
 *
 * Damage types use this system's names: cold is Ice. Fire "ignores
 * non-magickal DR" — the item ignores all DR, so add back any magickal DR
 * by hand.
 *
 * Safe to re-run: items are matched by name and skipped if present.
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it.
 */

// [name, category, CR, attack (null = automatic), defence, damage, type, half on miss,
//  dice per explosion, detect/disarm DC, secondary effect, notes]
const ENTRIES = [
  // ----- Example Traps (p.242-243) -----
  ["Arrow Trap", "trap", 3, 10, "reflex", "3d6", "piercing", true, 1, 15,
    "Moves -1 persistent step on the Break Gauge (nothing on miss).", ""],
  ["Blade Trap", "trap", 4, 15, "reflex", "3d8", "slashing", true, 1, 20,
    "Moves -1 persistent step on the Break Gauge (nothing on miss).", ""],
  ["Cage Trap", "trap", 6, 15, "reflex", "", "", false, 1, 25,
    "Trapped in a metal cage (nothing on miss).", "Escape with a DC 20 Disable check to pick the lock, or a DC 25 Str check to pry the door open."],
  ["Crushing Room", "trap", 10, null, "reflex", "10d6", "unaspected", false, 2, 25,
    "Pinned and crushed. Deals its damage each turn the walls are closed; each exploding die adds 2 dice instead of 1.", "The walls take 10 turns to close, stay closed for 5 turns, and take 10 turns to open. Hits automatically while the walls are closed."],
  ["Fladdermine", "trap", 2, 15, "reflex", "5d6", "fire", true, 1, 15,
    "Creatures in adjacent squares take half damage (none on miss). Target them too.", ""],
  ["Fougasse", "trap", 5, 15, "reflex", "10d6", "fire", true, 1, 20,
    "Creatures within 2 squares take full damage (half on miss). Target them too.", ""],
  ["Choking Gas", "trap", 4, 15, "fortitude", "2d8", "unaspected", true, 1, 20,
    "Silenced (nothing on miss). Deals its damage each turn spent in the gas.", ""],
  ["Laughing Gas", "trap", 6, 15, "fortitude", "", "", false, 1, 20,
    "Confused (nothing on miss).", ""],
  ["Poison Gas", "trap", 8, 15, "fortitude", "", "", false, 1, 25,
    "Poisoned by death fog (nothing on miss).", ""],
  ["Stun Gas", "trap", 5, 15, "fortitude", "2d6", "unaspected", true, 1, 15,
    "Paralysed (nothing on miss).", ""],
  ["Pitfall", "trap", 4, null, "reflex", "4d6", "unaspected", false, 1, 20,
    "Falls prone at the bottom of a 20 ft (4-square) pit.", "Hits automatically."],
  ["Spiked Pit", "trap", 8, null, "reflex", "4d6", "unaspected", false, 2, 30,
    "Falls prone and is pinned at the bottom of a 20 ft (4-square) pit, taking 2d6 unaspected damage each turn pinned. Each exploding die adds 2 dice instead of 1.", "Hits automatically. Break free with a DC 25 Athletics check."],
  ["Rockslide", "trap", 8, 20, "reflex", "8d6", "unaspected", true, 2, 30,
    "Falls prone and is pinned under boulders, taking 4d6 unaspected damage each turn pinned. Each exploding die adds 2 dice instead of 1.", "Free yourself with a DC 25 Athletics check or a DC 15 Str check."],
  ["Mantrap", "trap", 3, 10, "reflex", "2d4", "unaspected", true, 1, 15,
    "Moves -1 persistent step on the Break Gauge (nothing on miss), and moves at half speed until that condition is removed.", ""],
  ["Net Trap", "trap", 2, 10, "reflex", "", "", false, 1, 15,
    "Pinned (nothing on miss).", "Free yourself with a DC 25 Athletics check or a DC 10 Str check."],

  // ----- Natural Hazards (p.244-245) -----
  ["Extreme Heat", "hazard", 0, 5, "fortitude", "2d6", "fire", false, 1, null,
    "Moves -1 persistent step on the Break Gauge.", "Attacks once per hour; +5 for each consecutive hour. The penalties last until the creature spends at least 1 hour in normal conditions."],
  ["Extreme Cold", "hazard", 0, 5, "fortitude", "2d6", "ice", false, 1, null,
    "Moves -1 persistent step on the Break Gauge.", "Attacks once per hour; +5 for each consecutive hour. The penalties last until the creature spends at least 1 hour in normal conditions."],
  ["Fire", "hazard", 0, 5, "fortitude", "2d6", "fire", true, 1, null,
    "", "Attacks each turn a creature is in the fire; +5 for each consecutive turn. Ignores non-magickal DR (this item ignores all DR). A square of fire can be put out as an all-out action."],
  ["Smoke", "hazard", 0, 5, "fortitude", "2d6", "unaspected", true, 1, null,
    "Moves -1 step on the Break Gauge (not on a miss).", "Attacks each turn a creature is in the smoke; +5 for each consecutive turn. A creature holding its breath is unaffected, but can't start holding it while already in smoke. Creatures in smoke have concealment."],
  ["Storm (Light)", "hazard", 0, 10, "fortitude", "", "slashing", true, 1, null,
    "If the attack beats Fort Defence by 5 or more, the target can't move until the start of its next turn.", "Every square in the storm is rough terrain. Attacks each turn. The GM may change the damage type (electric for thunderstorms, cold for blizzards) or add a status (drench for rain)."],
  ["Storm (Moderate)", "hazard", 0, 15, "fortitude", "5d6", "slashing", true, 1, null,
    "If the attack beats Fort Defence by 5 or more, the target can't move until the start of its next turn.", "Every square in the storm is rough terrain. Attacks each turn. The GM may change the damage type or add a status."],
  ["Storm (Severe)", "hazard", 0, 20, "fortitude", "10d6", "slashing", true, 1, null,
    "If the attack beats Fort Defence by 5 or more, the target can't move until the start of its next turn.", "Every square in the storm is rough terrain. Attacks each turn. The GM may change the damage type or add a status."],
  ["Storm (Intense)", "hazard", 0, 25, "fortitude", "15d6", "slashing", true, 1, null,
    "If the attack beats Fort Defence by 5 or more, the target can't move until the start of its next turn.", "Every square in the storm is rough terrain. Attacks each turn. The GM may change the damage type or add a status."],
  ["Storm (Catastrophic)", "hazard", 0, 30, "fortitude", "20d6", "slashing", true, 1, null,
    "If the attack beats Fort Defence by 5 or more, the target can't move until the start of its next turn.", "Every square in the storm is rough terrain. Attacks each turn. The GM may change the damage type or add a status."],
  ["Falling Damage", "hazard", 0, 20, "fortitude", "1d6", "unaspected", true, 1, null,
    "Lands prone.", "Deals 1d6 per 2 squares fallen, up to 20d6 at terminal velocity: set the formula in the Trigger dialog."],
  ["Falling Object (Tiny)", "hazard", 0, -5, "reflex", "1d6", "unaspected", true, 1, null,
    "", "e.g. a candlestick. Area effect. Anything smaller than Tiny deals no damage."],
  ["Falling Object (Small)", "hazard", 0, -2, "reflex", "2d6", "unaspected", true, 1, null,
    "", "e.g. a barrel. Area effect."],
  ["Falling Object (Medium)", "hazard", 0, 0, "reflex", "4d6", "unaspected", true, 1, null,
    "On a hit against a creature two or more sizes smaller: knocked prone and can't move until a DC 5 Str check lifts it.", "e.g. a chandelier. Area effect."],
  ["Falling Object (Large)", "hazard", 0, 2, "reflex", "6d6", "unaspected", true, 1, null,
    "On a hit against a creature two or more sizes smaller: knocked prone and can't move until a DC 10 Str check lifts it.", "e.g. a carriage. Area effect."],
  ["Falling Object (Huge)", "hazard", 0, 5, "reflex", "8d6", "unaspected", true, 1, null,
    "On a hit against a creature two or more sizes smaller: knocked prone and can't move until a DC 15 Str check lifts it.", "e.g. a boulder. Area effect."],
  ["Falling Object (Gargantuan)", "hazard", 0, 10, "reflex", "12d6", "unaspected", true, 1, null,
    "On a hit against a creature two or more sizes smaller: knocked prone and can't move until a DC 20 Str check lifts it.", "e.g. a drawbridge. Area effect."],
  ["Falling Object (Colossal)", "hazard", 0, 20, "reflex", "20d6", "unaspected", true, 1, null,
    "On a hit against a creature two or more sizes smaller: knocked prone and can't move until a DC 25 Str check lifts it.", "e.g. a building collapsing. Area effect. The GM may adjust any falling object's numbers; a colossal zeppelin is mostly air."]
];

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

  const root = await getOrCreateFolder("Traps and Hazards");
  const folders = {
    trap: await getOrCreateFolder("Traps", root.id),
    hazard: await getOrCreateFolder("Hazards", root.id)
  };
  const defenceLabel = { reflex: "Reflex", fortitude: "Fortitude", will: "Will" };
  const typeLabel = { ice: "cold", bludgeoning: "blunt", lightning: "electric", light: "holy" };

  const toCreate = [];
  const skipped = [];

  for (const [name, category, cr, attack, defence, damage, type, halfOnMiss, explode, dc, secondary, notes] of ENTRIES) {
    if (game.items.find(i => i.type === "gear" && i.name === name)) { skipped.push(name); continue; }
    const attackText = attack === null ? "Automatic success" : `${attack >= 0 ? "+" : ""}${attack} vs ${defenceLabel[defence]} Defence`;
    const damageText = damage ? `${damage} ${typeLabel[type] ?? type} damage${halfOnMiss ? " (half on miss)" : ""}` : "None";
    const page = category === "trap" ? "Example Traps (p.242-243)" : "Natural Hazards (p.244-245)";
    toCreate.push({
      name,
      type: "gear",
      img: category === "trap" ? "icons/svg/trap.svg" : "icons/svg/hazard.svg",
      folder: folders[category].id,
      system: {
        category,
        description: `<p>${category === "trap" ? `<strong>CR ${cr}.</strong> ` : ""}<strong>Attack:</strong> ${attackText}. <strong>Damage:</strong> ${damageText}.`
          + `${secondary ? ` <strong>Secondary Effect:</strong> ${secondary}` : ""}${dc ? ` <strong>Detect/Disarm:</strong> DC ${dc}.` : ""}</p>`
          + (notes ? `<p>${notes}</p>` : "")
          + `<p><em>Rules Cyclopedia, ${page}.</em></p>`,
        trap: {
          cr,
          attackBonus: attack ?? 0,
          defence,
          autoHit: attack === null,
          damageFormula: damage,
          damageType: type,
          halfOnMiss,
          ignoreDR: name === "Fire",
          explodeExtraDice: explode,
          detectDC: dc,
          onHit: secondary
        }
      }
    });
  }

  const created = toCreate.length ? await Item.createDocuments(toCreate) : [];

  const message = `<div class="last-arc-attack"><strong>Create Traps and Hazards</strong>`
    + `<div class="attack-note">Created ${created.length} item(s)${skipped.length ? `, skipped ${skipped.length} already present` : ""}.</div>`
    + `<div class="attack-note">Filed into the Traps and Hazards folder. Put one on an actor, target the creatures it affects, and use the Trigger button.</div></div>`;
  ui.notifications.info(`Last Arc: created ${created.length} trap/hazard item(s)${skipped.length ? `, skipped ${skipped.length} existing` : ""}.`);
  ChatMessage.create({ content: message, whisper: ChatMessage.getWhisperRecipients("GM") });
  console.log("Last Arc | Create Traps and Hazards:", { created: created.map(i => i.name), skipped });
})();
