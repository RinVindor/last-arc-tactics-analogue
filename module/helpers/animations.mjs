/**
 * JB2A animations for summoning and shapeshifting, played through the
 * Sequencer module. Both modules are optional: with either missing (or
 * the files not found) every call here quietly does nothing.
 *
 * Each effect lists candidate files, first match wins: the Patreon pack
 * (jb2a_patreon) when it's installed, then the free pack (JB2A_DnD5e),
 * whose files every entry below is taken from. Paths rather than
 * Sequencer database keys, so a missing pack is detected by checking the
 * file itself.
 */

const FREE = "modules/JB2A_DnD5e/Library";
const PATREON = "modules/jb2a_patreon/Library";
const both = (rel) => [`${PATREON}/${rel}`, `${FREE}/${rel}`];

export const SUMMON_EFFECTS = {
  // Summon Aeon: a conjuration circle.
  aeon: both("Generic/Magic_Signs/ConjurationCircleComplete_02_Dark_Yellow_800x800.webm"),
  // Summon Elemental: the lighter conjuration circle.
  elemental: both("Generic/Magic_Signs/ConjurationCircleComplete_02_Regular_Yellow_800x800.webm"),
  // Summon Wild: a ring of growing plants.
  wild: both("Generic/Nature/PlantGrowthRing03_01_Regular_GreenYellow_500x500.webm"),
  // Summon Darkness: a necromancy circle.
  darkness: both("Generic/Magic_Signs/NecromancyCircleComplete_02_Dark_Green_800x800.webm"),
  // Unsummoning: a puff of smoke.
  unsummon: both("Generic/Smoke/SmokePuff01_01_Regular_Grey_400x400.webm"),
  // Beast Shape: a transmutation circle, then smoke as the form changes.
  transform: both("Generic/Magic_Signs/TransmutationCircleComplete_02_Regular_Yellow_800x800.webm"),
  transformPuff: both("Generic/Smoke/SmokePuff01_02_Regular_Grey_400x400.webm"),
  revert: both("Generic/Smoke/SmokePuff01_01_Regular_Grey_400x400.webm")
};

const existsCache = new Map();

async function fileExists(path) {
  if (existsCache.has(path)) return existsCache.get(path);
  let ok = false;
  try {
    const srcExists = foundry.utils.srcExists ?? globalThis.srcExists;
    ok = srcExists ? await srcExists(path) : false;
  } catch {
    ok = false;
  }
  existsCache.set(path, ok);
  return ok;
}

/** Whether Sequencer is active, so animations can play at all. */
export function animationsAvailable() {
  return !!game.modules.get("sequencer")?.active && typeof Sequence !== "undefined";
}

/** The first installed file for an effect key, or null. */
export async function resolveEffect(key) {
  if (!animationsAvailable()) return null;
  for (const path of SUMMON_EFFECTS[key] ?? []) {
    if (await fileExists(path)) return path;
  }
  return null;
}

/**
 * Play an effect centred on a point of the canvas, sized to cover
 * `squares` grid squares (plus a margin, so a circle frames the token).
 * Sequencer broadcasts it to every connected client.
 * @param {string} key  A SUMMON_EFFECTS key.
 * @param {{x: number, y: number}} center  Canvas pixel coordinates.
 * @param {object} [options]
 * @param {number} [options.squares]  Footprint width in squares.
 * @param {number} [options.wait]     ms to wait after starting it, so what comes next lands mid-effect.
 */
export async function playEffectAt(key, center, { squares = 1, wait = 0 } = {}) {
  const file = await resolveEffect(key);
  if (!file) return false;
  try {
    const seq = new Sequence();
    seq.effect().file(file).atLocation(center).size(Math.max(1, squares) * 1.6, { gridUnits: true }).belowTokens(key !== "unsummon" && key !== "transformPuff" && key !== "revert");
    seq.play();
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    return true;
  } catch (err) {
    console.warn("Last Arc | Summoning animation failed:", err);
    return false;
  }
}

/** Centre of a token footprint whose top-left is (x, y), in pixels. */
export function footprintCenter(x, y, width = 1, height = 1, gridSize = canvas.grid.size) {
  return { x: x + (width * gridSize) / 2, y: y + (height * gridSize) / 2 };
}
