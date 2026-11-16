/**
 * Last Arc: Tactics Analogue — Run All Content Macros
 * -------------------------------------------------
 * Runs every create-* content macro in this folder, one after another,
 * in the order their dependencies need, then (optionally) Build System
 * Compendiums. Each macro waits for the one before it to finish, so
 * items one macro looks up by name are already in the world.
 *
 * The macros are read straight from this system's macros/ folder
 * (systems/<system id>/macros/), so they are always the current
 * versions: you don't paste each one into its own Macro.
 *
 * ORDER (and why):
 *   races, size items, ethos ............. no dependencies
 *   technicks ............................ class features need them
 *   starter actions
 *   starter classes, class features ...... features link to classes
 *   warrior features ..................... needs the Warrior class
 *   advanced classes
 *   magic, performances
 *   equipment, general equipment
 *   artillery items ...................... vehicles need them
 *   bestiary items ....................... creatures, Summoner, Aeons
 *   summoner ............................. needs technicks, spells,
 *                                          bestiary items, sizes
 *   aetheryte shards, last resorts, zodiac, afflictions, traps/hazards
 *   bestiary actors, bestiary v.04 ....... need bestiary items, gear,
 *                                          technicks, spells
 *   aeons ................................ needs the Aeon Idols
 *   NPC codex ............................ needs nearly everything
 *   vehicle actors ....................... needs artillery
 *
 * Every content macro is safe to re-run: items and actors that already
 * exist by name are skipped, so running this on a world that already has
 * some content only adds what's missing. It does NOT update items that
 * already exist; see the upkeep option below.
 *
 * If a macro fails, the error is noted and the rest still run. A chat
 * card at the end lists what ran, what failed and how long it took.
 * Each macro also posts its own report as usual.
 *
 * Create Advanced Classes may stop to ask whether to delete the old
 * fan-supplement classes, but only in a world that still has them.
 *
 * OPTIONS: change the values just below this comment.
 *
 * HOW TO USE:
 *  1. In Foundry, open the Macros directory (bottom of the sidebar).
 *  2. Create a new Macro, type "Script", and paste this entire file in.
 *  3. Click the macro to run it (as the GM). The whole run takes a few
 *     minutes; Create Equipment and the bestiary are the slow ones.
 */

// Also run the upkeep macros for worlds built with older versions of the
// content macros: Apply Item Icons, Update Equipment Bonuses and Update
// Poisons. All three are safe to re-run and do nothing on a fresh world.
const RUN_UPKEEP = false;

// Also make the play-test actors (Test Characters folder).
const RUN_TEST_CHARACTERS = false;

// Rebuild this system's compendium packs from the world afterwards
// (macros/build-compendiums.js). It empties each pack and refills it, so
// only turn this on in a scratch world used to build the packs.
const RUN_BUILD_COMPENDIUMS = false;

const CONTENT_MACROS = [
  "create-races",
  "create-size-items",
  "create-ethos",
  "create-technicks",
  "create-starter-actions",
  "create-starter-classes",
  "create-class-features",
  "create-warrior-features",
  "create-advanced-classes",
  "create-magic-macro",
  "create-performances-macro",
  "create-equipment",
  "create-general-equipment",
  "create-artillery-items",
  "create-bestiary-items",
  "create-summoner",
  "create-aetheryte-shards",
  "create-last-resorts",
  "create-zodiac",
  "create-afflictions",
  "create-traps-hazards",
  "create-bestiary-actors",
  "create-bestiary-v04",
  "create-aeons",
  "create-npc-codex",
  "create-vehicle-actors"
];

const UPKEEP_MACROS = ["apply-item-icons", "update-equipment-bonuses", "update-poisons"];

(async () => {
  if (!game.user.isGM) {
    ui.notifications.warn("Only a GM can run this macro.");
    return;
  }

  const queue = [
    ...CONTENT_MACROS,
    ...(RUN_UPKEEP ? UPKEEP_MACROS : []),
    ...(RUN_TEST_CHARACTERS ? ["create-test-characters"] : []),
    ...(RUN_BUILD_COMPENDIUMS ? ["build-compendiums"] : [])
  ];

  const AsyncFunction = (async () => {}).constructor;
  const base = `systems/${game.system.id}/macros`;
  const results = [];
  const started = Date.now();

  for (const [index, name] of queue.entries()) {
    const step = `${index + 1}/${queue.length}`;
    ui.notifications.info(`Last Arc: running ${name} (${step})…`);
    const t0 = Date.now();
    try {
      const response = await fetch(`${base}/${name}.js`, { cache: "no-store" });
      if (!response.ok) throw new Error(`couldn't load ${base}/${name}.js (HTTP ${response.status})`);
      let source = await response.text();

      // Each macro is one "(async () => { ... })();" block that nothing
      // waits for. Returning its promise lets this macro wait for it to
      // finish, and lets its errors reach the catch below.
      const iife = /^\(async \(\) => \{/m;
      let waited = true;
      if (iife.test(source)) source = source.replace(iife, "return (async () => {");
      else waited = false;

      await new AsyncFunction(source)();
      const seconds = Math.round((Date.now() - t0) / 1000);
      results.push({ name, ok: true, note: waited ? `${seconds}s` : `${seconds}s (started; couldn't wait for it to finish)` });
    } catch (err) {
      console.error(`Last Arc | Run All Content Macros: ${name} failed`, err);
      results.push({ name, ok: false, note: err?.message ?? String(err) });
    }
  }

  const failed = results.filter(r => !r.ok);
  const minutes = ((Date.now() - started) / 60000).toFixed(1);
  const lines = results.map(r => `<div class="attack-note">${r.ok ? "✔" : "✘"} ${r.name}: ${foundry.utils.escapeHTML?.(r.note) ?? r.note}</div>`);
  ChatMessage.create({
    content: `<div class="last-arc-attack"><strong>Run All Content Macros</strong>`
      + `<div class="attack-note">${results.length - failed.length} of ${results.length} ran in ${minutes} min.`
      + (failed.length ? ` ${failed.length} failed; see the console (F12).` : "") + `</div>`
      + lines.join("") + `</div>`,
    whisper: ChatMessage.getWhisperRecipients("GM")
  });
  if (failed.length) ui.notifications.warn(`Last Arc: ${failed.length} macro(s) failed: ${failed.map(r => r.name).join(", ")}.`);
  else ui.notifications.info(`Last Arc: all ${results.length} macros ran.`);
  console.log("Last Arc | Run All Content Macros:", results);
})();
