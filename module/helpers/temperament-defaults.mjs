/**
 * Temperament defaults (Chapter 16, Temperament): what an NPC or beast
 * starts as, from its temperament item.
 *
 *  - Token disposition (its side). Aggressive, Territorial and Defensive
 *    creatures fight, so they're Hostile. Timid ones are "not at all
 *    hostile" and Helpful ones "will not attack on sight", so they're
 *    Neutral (nobody's ally or enemy, see sides.mjs). Helpful isn't
 *    Friendly: that would make it fight on the party's side.
 *  - Starting attitude toward a character it meets (attitudes.mjs):
 *    Aggressive Hostile, Territorial and Defensive Unfriendly, Timid
 *    Indifferent, Helpful Friendly. A Helpful/x creature uses its second
 *    temperament against a character of an opposing ethos, read here as
 *    Good against Evil.
 *
 * The book calls temperament "a generalization... not meant to be a hard
 * line", so these are only starting points. The GM can turn the
 * disposition part off in the system settings, and a Friendly or Secret
 * token is never changed (the GM or a pet/summon chose that).
 */

const SYS = () => game.system.id;
const SETTING = "temperamentDisposition";
const TYPES = new Set(["npc", "beast"]);

/** Temperament to attitude step (0 Hostile ... 4 Trusted). */
export const TEMPERAMENT_ATTITUDE = { aggressive: 0, territorial: 1, defensive: 1, timid: 2, helpful: 3 };

/** Temperament to token disposition. */
export function temperamentDisposition(temperament) {
  const D = CONST.TOKEN_DISPOSITIONS;
  if (["aggressive", "territorial", "defensive"].includes(temperament)) return D.HOSTILE;
  if (["timid", "helpful"].includes(temperament)) return D.NEUTRAL;
  return null;
}

/** The actor's temperament item's fields, or null. */
export function temperamentOf(actor) {
  const item = actor?.items?.find?.(i => i.type === "temperament");
  if (!item) return null;
  return { temperament: item.system?.temperament ?? null, fallback: item.system?.fallback ?? null };
}

/** "good", "evil" or null, from an ethos name such as "Pure Good". */
function goodOrEvil(actor) {
  const ethos = String(actor?.system?.details?.ethos ?? "").toLowerCase();
  if (/\bgood\b/.test(ethos)) return "good";
  if (/\bevil\b/.test(ethos)) return "evil";
  return null;
}

/** Whether two creatures have opposing ethos (Good against Evil). */
export function opposingEthos(a, b) {
  const x = goodOrEvil(a);
  const y = goodOrEvil(b);
  return !!x && !!y && x !== y;
}

/**
 * The attitude a creature starts with toward a character, from its
 * temperament, or null if it has none.
 */
export function temperamentAttitudeStep(character, actor) {
  const t = temperamentOf(actor);
  if (!t?.temperament) return null;
  let key = t.temperament;
  if (key === "helpful" && t.fallback && opposingEthos(character, actor)) key = t.fallback;
  return TEMPERAMENT_ATTITUDE[key] ?? null;
}

export function registerTemperamentSettings() {
  game.settings.register(SYS(), SETTING, {
    name: "LASTARC.TemperamentDispositionSetting",
    hint: "LASTARC.TemperamentDispositionHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
}

function enabled() {
  try { return game.settings.get(SYS(), SETTING) !== false; } catch (err) { return true; }
}

/** The disposition to give, or null to leave it (Friendly and Secret stay). */
function wantedDisposition(actor, current) {
  if (!enabled() || !TYPES.has(actor?.type)) return null;
  const D = CONST.TOKEN_DISPOSITIONS;
  if (current === D.FRIENDLY || current === D.SECRET) return null;
  const want = temperamentDisposition(temperamentOf(actor)?.temperament);
  return want === null || want === current ? null : want;
}

/** preCreateActor: an NPC or beast made or imported with a temperament. */
function onPreCreateActor(actor) {
  if (actor.pack) return;
  const want = wantedDisposition(actor, actor.prototypeToken?.disposition);
  if (want !== null) actor.updateSource({ "prototypeToken.disposition": want });
}

/**
 * A temperament item added or changed: the prototype token follows (or,
 * on a generic token's own actor, that token). Tokens already on a map
 * keep what they have.
 */
async function onTemperamentItem(item, userId) {
  if (item.type !== "temperament" || userId !== game.user.id) return;
  const actor = item.actor;
  if (!actor?.isOwner) return;
  if (actor.isToken) {
    const tokenDoc = actor.token;
    const want = wantedDisposition(actor, tokenDoc?.disposition);
    if (tokenDoc && want !== null) await tokenDoc.update({ disposition: want });
    return;
  }
  const want = wantedDisposition(actor, actor.prototypeToken?.disposition);
  if (want !== null) await actor.update({ "prototypeToken.disposition": want });
}

export function registerTemperamentHooks() {
  Hooks.once("init", () => registerTemperamentSettings());
  Hooks.on("preCreateActor", (actor) => onPreCreateActor(actor));
  Hooks.on("createItem", (item, options, userId) => onTemperamentItem(item, userId));
  Hooks.on("updateItem", (item, changed, options, userId) => {
    if (foundry.utils.hasProperty(changed, "system.temperament")) onTemperamentItem(item, userId);
  });
}
