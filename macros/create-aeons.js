/**
 * Last Arc: Tactics Analogue — Aeon Library (Rules Cyclopedia, Chapter 13)
 * -------------------------------------------------
 * Creates a ready-made beast Actor for each of the 8 Aeons at every
 * Summoner class level (1-10): 80 Actors, filed under Aeons > <Aeon
 * name> and named like "Sirius (Summoner Level 3)". Each one is built
 * exactly as Summon Aeon builds it at that level (helpers/summoning.mjs):
 * the printed HP, MP, Defences, DR, Perception, Spellcraft, Unarmed and
 * attack numbers from that Aeon's table, the spells and technicks it has
 * by then, its Ultimate (which works from the sheet, without
 * unsummoning anything) and its affinities and immunities.
 *
 * Use them when the party meets an Aeon instead of summoning one, such
 * as the Aeon guarding its primal temple. Summoners don't need these:
 * Summon Aeon still builds its own Aeon. These Actors are left out of
 * the Summon Elemental lists.
 *
 * Portraits come from the matching Idol item in your world (Equipment >
 * Aeon Idols) when it has art set; otherwise a placeholder icon.
 *
 * Run the size, bestiary item, technick and spell macros first, so the
 * Aeons get their creature category, size, technicks and spells.
 *
 * Safe to re-run: an Actor whose name already exists is skipped.
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it. It takes a little while (80 Actors).
 */

(async () => {
  if (!game.user.isGM) {
    ui.notifications.warn("Only a GM can run this macro.");
    return;
  }
  const create = game.lastArc?.summoning?.createAeonLibrary;
  if (!create) {
    ui.notifications.error("This macro needs the Last Arc: Tactics Analogue system, version with the Aeon library.");
    return;
  }
  ui.notifications.info("Last Arc: building the Aeon library (80 Actors)...");
  const report = await create();
  const lines = [
    `Created ${report.created.length} Aeon Actor${report.created.length === 1 ? "" : "s"}${report.skipped.length ? `, skipped ${report.skipped.length} already present` : ""}.`,
    "Filed under Aeons in the Actors sidebar, one folder per Aeon."
  ];
  if (report.missing.length) lines.push(`Not found in your world Items (run the content macros first): ${report.missing.join(", ")}.`);
  ChatMessage.create({
    content: `<div class="last-arc-attack"><strong>Create Aeon Library</strong>${lines.map(l => `<div class="attack-note">${l}</div>`).join("")}</div>`,
    whisper: ChatMessage.getWhisperRecipients("GM")
  });
  console.log("Last Arc | Create Aeon Library:", report);
})();
