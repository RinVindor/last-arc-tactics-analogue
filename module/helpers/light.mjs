/**
 * Light and the senses that see in the dark (Chapter 13, Visibility,
 * p.246; Chapter 2, Special Senses, p.17).
 *
 *  - Light sources: "Think of visibility as reach, though it is not what
 *    you can hit, but what you can clearly see." Candle 1 square for 4
 *    hours, torch 4 squares for 2 hours, lamp or lantern 6 squares for 12
 *    hours. A Gear item is a light source when its Light radius is set
 *    (the three book sources fill theirs in by name). Lit, it lights its
 *    bearer's token: bright out to its visibility, dim for the same
 *    distance again beyond that, then dark. Burn time counts down on
 *    world time (a world setting can turn that off); when it runs out
 *    the light goes out and one is used up.
 *  - Dark Vision: "ignoring concealment and total concealment granted by
 *    the absence of light" — the token gets Foundry's dark vision mode,
 *    seeing in darkness across the scene.
 *  - Low-light Vision: "ignoring concealment (not total concealment)
 *    granted by poor lighting" — the token gets light amplification, so
 *    dim light looks bright to it.
 * Senses come from a Sense trait chip, the race's Special Senses, the
 * Vampyrism affliction ("Vampyres gain dark vision") or equipped Silver
 * Spectacles ("You gain Dark Vision").
 *
 * Light level and concealment (Concealment, p.169: "low lighting";
 * Total Concealment: "the target being in total darkness"): an attack on
 * a target standing in dim light is made at -2 (concealment), in
 * darkness at -5 (total concealment), unless the attacker's senses see
 * through it. The level of a square comes from the scene and its lights:
 * bright where global illumination applies or inside a light's bright
 * radius, dim inside a dim radius, otherwise by the scene's darkness
 * (under 0.25 bright, under 0.5 dim, else dark). A GM can fix a scene
 * to always bright, dim or dark in its config. Area attacks ignore it.
 *  - Illuminate (white magick): "all creatures that remain within 4
 *    squares of you lose concealment due to lighting conditions, while
 *    creatures with total concealment instead only gain concealment",
 *    4 to 12 squares by tier, for the encounter. The caster's token also
 *    gets a dim light of that radius.
 *  - Vampyrism: "While in direct sunlight, they cannot regain HP or MP by
 *    any means." A scene checkbox marks it as in direct sunlight.
 *
 * The token's vision and light are derived each time it prepares
 * (documents/token.mjs), like the Chapter 16 detection modes: nothing is
 * written to the token, and a vision mode or light the GM sets by hand
 * in Token Config wins.
 */

import { isNamed, slugKey } from "./item-keys.mjs";

const SYS = () => game.system.id;
const i18n = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));

export const LIGHT_BURN_SETTING = "lightBurnTime";
/** Scene flags: "auto" | "bright" | "dim" | "dark", and direct sunlight. */
export const SCENE_LIGHT_FLAG = "lightRule";
export const SCENE_SUNLIGHT_FLAG = "sunlight";
/** On a spell effect's flag: Illuminate's radius in squares. */
export const ILLUMINATE_KEY = "illuminate";
/** Illuminate's radius by tier threshold (DC 15 to 35). */
const ILLUMINATE_RADIUS = { 15: 4, 20: 6, 25: 8, 30: 10, 35: 12 };
const HOUR = 3600;

/** The book's light sources (p.246), by item key: radius in squares, hours of burn time. */
const BOOK_LIGHTS = {
  candle: { radius: 1, hours: 4 },
  torch: { radius: 4, hours: 2 },
  lamp: { radius: 6, hours: 12 },
  lantern: { radius: 6, hours: 12 },
  "lamp-lantern": { radius: 6, hours: 12 }
};

export function registerLightSettings() {
  game.settings.register(SYS(), LIGHT_BURN_SETTING, {
    name: "LASTARC.LightBurnSettingName",
    hint: "LASTARC.LightBurnSettingHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
}

function burnTimeOn() {
  try { return game.settings.get(SYS(), LIGHT_BURN_SETTING) !== false; } catch (err) { return true; }
}

/* -------------------------------------------- */
/*  Light items                                  */
/* -------------------------------------------- */

/**
 * A Gear item's light: {radius, hours} (radius in squares), or null if it
 * isn't a light source. Its own fields win; the book's three sources fill
 * in by name when those are 0.
 */
export function lightOf(item) {
  if (item?.type !== "gear") return null;
  const own = item.system.light ?? {};
  const book = BOOK_LIGHTS[slugKey(item.name)] ?? null;
  const radius = Number(own.radius) || book?.radius || 0;
  if (!(radius > 0)) return null;
  return { radius, hours: Number(own.hours) || book?.hours || 0 };
}

/** Lit light items the actor carries (with at least one left). */
export function litLights(actor) {
  return (actor?.items ?? []).filter(i => lightOf(i) && i.system.light?.lit && Number(i.system.quantity) > 0);
}

/** The brightest light the actor carries, lit: {radius} in squares, or null. */
export function carriedLight(actor) {
  const radii = litLights(actor).map(i => lightOf(i).radius);
  return radii.length ? { radius: Math.max(...radii) } : null;
}

/**
 * Light or put out a light item. Lighting a fresh one starts its burn
 * time; one that burned out can't be lit again.
 * @returns {Promise<boolean>}
 */
export async function toggleLight(item) {
  const light = lightOf(item);
  if (!light) return false;
  const lit = !!item.system.light?.lit;
  if (!lit && !(Number(item.system.quantity) > 0)) {
    ui.notifications?.warn(i18n("LASTARC.LightBurntOut", { item: item.name }));
    return false;
  }
  const update = { "system.light.lit": !lit };
  if (!lit && light.hours && !(Number(item.system.light?.burnLeft) > 0)) update["system.light.burnLeft"] = light.hours * HOUR;
  await item.update(update);
  const actor = item.actor;
  if (actor) {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="last-arc-attack"><strong>${escape(item.name)}</strong><div class="attack-note">${
        i18n(lit ? "LASTARC.LightPutOut" : "LASTARC.LightLit", { name: escape(actor.name), item: escape(item.name), radius: light.radius })}</div></div>`
    });
  }
  return true;
}

/**
 * World time passes: lit lights burn down. One that runs out goes out and
 * one of the stack is used up (the next one starts fresh when lit).
 * Run by the active GM only.
 */
export async function burnLights(actors, delta) {
  if (!burnTimeOn() || !(delta > 0)) return;
  for (const actor of new Set(actors.filter(Boolean))) {
    for (const item of litLights(actor)) {
      const light = lightOf(item);
      if (!light.hours) continue;
      const left = (Number(item.system.light?.burnLeft) || light.hours * HOUR) - delta;
      if (left > 0) { await item.update({ "system.light.burnLeft": left }); continue; }
      await item.update({ "system.light.lit": false, "system.light.burnLeft": 0, "system.quantity": Math.max(0, (Number(item.system.quantity) || 1) - 1) });
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="last-arc-attack"><strong>${escape(item.name)}</strong><div class="attack-note">${
          i18n("LASTARC.LightBurnsOut", { name: escape(actor.name), item: escape(item.name) })}</div></div>`
      });
    }
  }
}

/* -------------------------------------------- */
/*  Senses                                       */
/* -------------------------------------------- */

const DARK_VISION = /Dark Vision|Darkvision/i;
const LOW_LIGHT = /Low-light Vision|Low Light Vision/i;

/** Whether the creature has a sense trait by name (Dark Vision, Keen Scent...). */
export function hasSenseTrait(actor, name) {
  return (actor?.items ?? []).some(i => i.type === "trait" && i.system.category === "sense" && isNamed(i, name));
}

function raceSenses(actor) {
  const race = actor?.items?.find(i => i.type === "race");
  const m = String(race?.system?.description ?? "").match(/Special Senses:?\s*(?:<\/strong>)?\s*([^<.]*)/i);
  return m?.[1] ?? "";
}

/** Whether the creature has Dark Vision (trait, race, Vampyrism, Silver Spectacles). */
export function hasDarkVision(actor) {
  if (!actor) return false;
  if (hasSenseTrait(actor, "Dark Vision") || DARK_VISION.test(raceSenses(actor))) return true;
  if (actor.items.some(i => i.type === "affliction" && isNamed(i, "Vampyrism"))) return true;
  return actor.items.some(i => i.type === "accessory" && i.system.equipped && (isNamed(i, "Silver Spectacles") || isNamed(i, "Silver Specs")));
}

/** Whether the creature has Low-light Vision (trait or race). */
export function hasLowLightVision(actor) {
  if (!actor) return false;
  return hasSenseTrait(actor, "Low-light Vision") || LOW_LIGHT.test(raceSenses(actor));
}

/* -------------------------------------------- */
/*  The token                                    */
/* -------------------------------------------- */

const FLAME = { type: "torch", speed: 2, intensity: 2 };

/**
 * Derived vision and light for a token (from LastArcTokenDocument#
 * prepareDerivedData). Never persisted. Only touches a token whose own
 * vision mode is still Basic, and whose own light is off.
 * @param {TokenDocument} tokenDoc
 */
export function applyTokenSensesAndLight(tokenDoc) {
  const actor = tokenDoc.actor;
  if (!actor || actor.type === "vehicle") return;
  const distance = Number(tokenDoc.parent?.grid?.distance) || 1;
  const source = tokenDoc._source ?? {};

  const sight = tokenDoc.sight;
  if (sight && (source.sight?.visionMode ?? "basic") === "basic") {
    if (hasDarkVision(actor)) {
      setVisionMode(sight, "darkvision");
      // "Can see even in pitch darkness": no printed range, so the whole scene.
      sight.range = Math.max(Number(sight.range) || 0, darkVisionRange(tokenDoc));
    } else if (hasLowLightVision(actor)) {
      setVisionMode(sight, "lightAmplification");
    }
  }

  const light = tokenDoc.light;
  const ownLight = (Number(source.light?.bright) || 0) > 0 || (Number(source.light?.dim) || 0) > 0;
  const derived = derivedLight(actor);
  if (light && !ownLight && derived.dim > 0) {
    light.bright = derived.bright * distance;
    light.dim = derived.dim * distance;
    if (derived.flame) {
      try { light.animation = { ...(light.animation ?? {}), ...FLAME }; } catch (err) { /* animation is cosmetic */ }
    }
  }
}

/** Dark Vision's range in scene units: the whole scene ("can see even in pitch darkness"). */
function darkVisionRange(tokenDoc) {
  const distance = Number(tokenDoc.parent?.grid?.distance) || 1;
  const across = Math.max(Number(tokenDoc.parent?.width) || 0, Number(tokenDoc.parent?.height) || 0);
  const size = Number(tokenDoc.parent?.grid?.size) || 100;
  return Math.ceil(across / size) * distance || 1000 * distance;
}

/**
 * Switch a token's derived sight to a vision mode, with that mode's own
 * defaults (darkvision's greyscale, light amplification's tint), the
 * same values Token Config would fill in when the mode is picked there.
 */
function setVisionMode(sight, mode) {
  sight.visionMode = mode;
  const defaults = CONFIG.Canvas?.visionModes?.[mode]?.vision?.defaults ?? {};
  for (const [key, value] of Object.entries(defaults)) {
    if (key in sight && value !== undefined) sight[key] = value;
  }
}

/**
 * Detection modes the creature's senses add to its token (merged by
 * LastArcTokenDocument#prepareDerivedData). In Foundry v13+ seeing in the
 * dark is the basicSight ("Darkvision") detection mode, not the vision
 * mode, so Dark Vision turns it on across the whole scene.
 * @param {TokenDocument} tokenDoc
 * @returns {Array<{id: string, enabled: boolean, range: number, merge: boolean}>}
 */
export function senseDetectionEntries(tokenDoc) {
  const actor = tokenDoc?.actor;
  if (!actor || actor.type === "vehicle" || !hasDarkVision(actor)) return [];
  return [{ id: "basicSight", enabled: true, range: darkVisionRange(tokenDoc), merge: true }];
}

/**
 * The light the actor's token gives off, in squares: a carried flame is
 * bright to its visibility and dim to twice that; Illuminate is dim to its radius.
 */
function derivedLight(actor) {
  const carried = carriedLight(actor)?.radius ?? 0;
  const illuminate = illuminateRadius(actor);
  return { bright: carried, dim: Math.max(carried * 2, illuminate), flame: carried > 0 };
}

/* -------------------------------------------- */
/*  Illuminate                                   */
/* -------------------------------------------- */

/** The radius of the actor's own Illuminate, in squares (0 if none). */
export function illuminateRadius(actor) {
  const radii = (actor?.effects ?? []).map(e => Number(e.getFlag(SYS(), "spellEffect")?.[ILLUMINATE_KEY]) || 0);
  return radii.length ? Math.max(0, ...radii) : 0;
}

/**
 * Cast Illuminate: an encounter-long, dispellable effect on the caster
 * carrying its radius (ended early by deleting it, a minor action).
 * @returns {Promise<string|null>} a chat note
 */
export async function castIlluminate(caster, spell, tier) {
  const radius = ILLUMINATE_RADIUS[Number(tier?.threshold)] ?? 4;
  await caster.applySpellEffect({
    name: `${spell.name} (${radius})`,
    img: spell.img,
    changes: [],
    flag: {
      group: "illuminate", spell: spell.name, school: spell.system?.school ?? null, caster: caster.uuid,
      until: "encounter", turns: 0, dispellable: true, [ILLUMINATE_KEY]: radius
    }
  });
  return i18n("LASTARC.IlluminateCast", { name: escape(caster.name), radius });
}

/** Whether a point is inside any creature's Illuminate on the viewed scene. */
function insideIlluminate(point) {
  for (const token of canvas?.tokens?.placeables ?? []) {
    const radius = illuminateRadius(token.actor);
    if (!radius) continue;
    const size = canvas.grid.size;
    if (Math.hypot(point.x - token.center.x, point.y - token.center.y) <= (radius + 0.5) * size) return true;
  }
  return false;
}

/* -------------------------------------------- */
/*  Light level and concealment                  */
/* -------------------------------------------- */

const LEVELS = ["dark", "dim", "bright"];

/** The scene's darkness at a point (0 to 1), counting darkness regions where Foundry reports them. */
function darknessAt(point) {
  const scene = canvas?.scene;
  try {
    const fn = canvas.environment?.getDarknessLevel ?? canvas.effects?.getDarknessLevel;
    if (typeof fn === "function") {
      const v = fn.call(canvas.environment?.getDarknessLevel ? canvas.environment : canvas.effects, point);
      if (Number.isFinite(v)) return v;
    }
  } catch (err) { /* fall back to the scene */ }
  return Number(scene?.environment?.darknessLevel ?? scene?.darkness ?? 0) || 0;
}

/** Whether Foundry's global illumination lights the scene at this darkness. */
function globallyLit(darkness) {
  const global = canvas?.scene?.environment?.globalLight;
  if (!global?.enabled) return false;
  const max = Number(global.darkness?.max ?? 1);
  const min = Number(global.darkness?.min ?? 0);
  return darkness >= min && darkness <= max;
}

/** The brightest light any light source casts on a point: "bright", "dim" or null. */
function sourceLightAt(point) {
  let best = null;
  const sources = canvas?.effects?.lightSources ?? [];
  for (const source of (sources.values?.() ?? sources)) {
    if (!source?.active || source.constructor?.name?.includes("Global")) continue;
    const data = source.data ?? {};
    const dim = Number(data.dim) || 0;
    const bright = Number(data.bright) || 0;
    if (!(dim > 0 || bright > 0)) continue;
    const d = Math.hypot(point.x - data.x, point.y - data.y);
    if (d > Math.max(dim, bright)) continue;
    if (source.shape?.contains && !source.shape.contains(point.x, point.y)) continue;
    if (d <= bright) return "bright";
    best = "dim";
  }
  return best;
}

/** Whether a darkness source (v12+ darkness lights) covers the point. */
function inMagicalDarkness(point) {
  const sources = canvas?.effects?.darknessSources ?? [];
  for (const source of (sources.values?.() ?? sources)) {
    if (source?.active && source.shape?.contains?.(point.x, point.y)) return true;
  }
  return false;
}

/**
 * How lit a point on the viewed scene is.
 * @param {{x: number, y: number}} point
 * @returns {"bright"|"dim"|"dark"}
 */
export function lightLevelAt(point) {
  if (!canvas?.ready || !point) return "bright";
  const rule = canvas.scene?.getFlag(SYS(), SCENE_LIGHT_FLAG) ?? "auto";
  if (LEVELS.includes(rule)) return rule;
  if (inMagicalDarkness(point)) return "dark";
  const darkness = darknessAt(point);
  const ambient = globallyLit(darkness) || darkness < 0.25 ? "bright" : darkness < 0.5 ? "dim" : "dark";
  if (ambient === "bright") return "bright";
  const lit = sourceLightAt(point);
  const rank = (l) => LEVELS.indexOf(l);
  return [ambient, lit].filter(Boolean).reduce((a, b) => (rank(b) > rank(a) ? b : a), ambient);
}

/**
 * Concealment from lighting for one attacker against one target token.
 * Dim: concealment (-2) unless Low-light or Dark Vision. Dark: total
 * concealment (-5) unless Dark Vision (Low-light still sees dim's worth).
 * Illuminate steps it down one.
 * @param {Actor|null} attacker
 * @param {Token} targetToken
 * @returns {{penalty: number, level: string, note: string|null}}
 */
export function lightConcealment(attacker, targetToken) {
  const none = { penalty: 0, level: "bright", note: null };
  if (!targetToken?.center) return none;
  let level = lightLevelAt(targetToken.center);
  if (level === "bright") return none;
  if (insideIlluminate(targetToken.center)) level = level === "dark" ? "dim" : "bright";
  if (level === "bright") return { penalty: 0, level, note: i18n("LASTARC.LightIlluminated", { name: escape(targetToken.name) }) };
  if (hasDarkVision(attacker)) return { penalty: 0, level, note: null };
  if (level === "dim" && hasLowLightVision(attacker)) return { penalty: 0, level, note: null };
  const penalty = level === "dark" ? -5 : -2;
  return { penalty, level, note: i18n(level === "dark" ? "LASTARC.LightDarkNote" : "LASTARC.LightDimNote", { name: escape(targetToken.name), penalty }) };
}

/* -------------------------------------------- */
/*  Sunlight                                     */
/* -------------------------------------------- */

/** Vampyrism: no HP or MP recovery while the creature's scene is in direct sunlight. */
export function sunlightBlocksRecovery(actor) {
  if (!actor?.items?.some(i => i.type === "affliction" && isNamed(i, "Vampyrism"))) return false;
  const token = actor.token ?? actor.getActiveTokens?.(false, true)?.[0] ?? null;
  const scene = token?.parent ?? null;
  return !!scene?.getFlag?.(SYS(), SCENE_SUNLIGHT_FLAG);
}

/* -------------------------------------------- */
/*  Scene config                                 */
/* -------------------------------------------- */

function sceneConfigFields(scene) {
  const rule = scene.getFlag(SYS(), SCENE_LIGHT_FLAG) ?? "auto";
  const options = ["auto", "bright", "dim", "dark"].map(k =>
    `<option value="${k}" ${rule === k ? "selected" : ""}>${escape(i18n(`LASTARC.SceneLight_${k}`))}</option>`).join("");
  const sun = scene.getFlag(SYS(), SCENE_SUNLIGHT_FLAG) ? "checked" : "";
  return `<fieldset class="last-arc-scene-light"><legend>${escape(i18n("LASTARC.SceneLightLegend"))}</legend>
    <div class="form-group"><label>${escape(i18n("LASTARC.SceneLightRule"))}</label>
      <div class="form-fields"><select name="flags.${SYS()}.${SCENE_LIGHT_FLAG}">${options}</select></div>
      <p class="hint">${escape(i18n("LASTARC.SceneLightRuleHint"))}</p></div>
    <div class="form-group"><label>${escape(i18n("LASTARC.SceneSunlight"))}</label>
      <div class="form-fields"><input type="checkbox" name="flags.${SYS()}.${SCENE_SUNLIGHT_FLAG}" ${sun}></div>
      <p class="hint">${escape(i18n("LASTARC.SceneSunlightHint"))}</p></div>
  </fieldset>`;
}

function onRenderSceneConfig(app, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  const scene = app.document ?? app.object;
  if (!root || !scene || root.querySelector(".last-arc-scene-light")) return;
  const tab = root.querySelector('.tab[data-tab="environment"]') ?? root.querySelector('.tab[data-tab="lighting"]')
    ?? root.querySelector('.tab[data-tab="ambience"]') ?? root.querySelector("form") ?? root;
  tab.insertAdjacentHTML("beforeend", sceneConfigFields(scene));
}

/** Re-prepare and re-light the actor's tokens on the viewed scene. */
export function refreshActorTokens(actor) {
  if (!canvas?.ready || !actor) return;
  const tokens = actor.getActiveTokens?.(false, true) ?? [];
  let touched = false;
  for (const doc of tokens) {
    if (doc.parent !== canvas.scene) continue;
    try { doc.reset(); } catch (err) { continue; }
    doc.object?.initializeSources?.();
    touched = true;
  }
  if (touched) canvas.perception?.update({ initializeVision: true, initializeLighting: true, refreshLighting: true, refreshVision: true });
}

const AFFECTS_SENSES = new Set(["gear", "trait", "race", "affliction", "accessory"]);

export function registerLightHooks() {
  Hooks.on("renderSceneConfig", onRenderSceneConfig);
  const onItem = (item) => {
    if (item.parent instanceof Actor && AFFECTS_SENSES.has(item.type)) refreshActorTokens(item.parent);
  };
  Hooks.on("createItem", onItem);
  Hooks.on("updateItem", onItem);
  Hooks.on("deleteItem", onItem);
  Hooks.on("updateWorldTime", async (worldTime, delta) => {
    if (!game.user.isActiveGM) return;
    const actors = [...(game.actors?.contents ?? []), ...(canvas?.tokens?.placeables?.filter(t => !t.document.actorLink).map(t => t.actor) ?? [])];
    await burnLights(actors, Number(delta) || 0);
  });
}
