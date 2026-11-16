/**
 * Hazard zones (Natural Hazards, Chapter 14, p.244-245): a "Hazard"
 * Region behaviour the GM draws over fire, smoke, a storm, or an area of
 * extreme heat or cold.
 *
 * Rules used:
 *  - Fire: "Each turn a creature spends within fire, the flames make an
 *    attack roll (1d20+5) against the creature's Fort Defence. If
 *    successful, the creature takes 2d6 fire damage that ignores
 *    non-magickal DR. Otherwise, the creature takes only half damage. The
 *    fire's attack bonus increases by +5 for each consecutive turn a
 *    creature remains within it." Spell DR (Protect, Shell, Ward,
 *    Barrier) is the magickal DR that still counts.
 *  - Smoke: the same attack, "2d6 unaspected damage and moves -1 step on
 *    the Break Gauge. Otherwise, the creature takes only half damage and
 *    does not move down the Break Gauge... Any creature that holds its
 *    breath is not affected by smoke, though you cannot start holding
 *    your breath while already within smoke. Creatures gain concealment
 *    while within smoke."
 *  - Storms: "Creatures and vessels within a storm treat each square as
 *    rough terrain. Each turn... the storm [makes] an attack roll against
 *    each target's Fort Defence. If successful, the target takes damage
 *    as determined by the severity of the storm. Otherwise, they take
 *    half damage. Should the attack roll beat a target's Fort Defence by
 *    5 or more, the target cannot move until the start of their next
 *    turn." Light +10 (no damage), moderate +15 (5d6), severe +20 (10d6),
 *    intense +25 (15d6), catastrophic +30 (20d6), slashing unless the GM
 *    picks another type, and Drench for a rainstorm.
 *  - Extreme Heat / Extreme Cold: "Each hour a creature spends in
 *    extreme heat, they suffer an attack roll (1d20+5) against their Fort
 *    Defence. If successful, the creature takes 2d6 fire [cold] damage
 *    and moves -1 persistent step on the Break Gauge. This attack roll
 *    increases by +5 for each consecutive hour... These condition
 *    penalties persists until you have spent at least 1 hour in normal
 *    conditions." Driven by world time.
 *  - Endure Extreme Environment (Survival, p.77): "Once per day, you may
 *    attempt a DC 20 Survival check to ignore the effects of extreme cold
 *    or extreme heat for the next 24 hours. Requires a Survival kit." A
 *    button on the heat and cold cards.
 *
 * Rulings (defaults offered to the user 2026-11-10):
 *  - Fire, smoke and storms attack at the end of each of the creature's
 *    turns in combat if any square it occupies is inside. Passing
 *    through without stopping is safe. A turn that ends outside resets
 *    the +5 per turn.
 *  - Heat and cold only count tokens on the active scene.
 *  - A single square of fire is put out (all-out action) by the GM
 *    shrinking or deleting the region.
 */

import { registerMovementCheck, movingActor } from "./movement.mjs";
import { footprintCentres, registerTerrainSource } from "./movement-paths.mjs";
import { rollExplodingDamage } from "../dice.mjs";
import { isHoldingBreath, registerBreathRefusal } from "./breath.mjs";
import { LAST_ARC } from "./config.mjs";

const SYS = "last-arc-tactics-analogue";
export const HAZARD_BEHAVIOR = "hazardZone";
const STREAK_FLAG = "hazardStreak";
const STORM_HELD_FLAG = "stormHeld";
const CLIMATE_FLAG = "climate";
const CLIMATE_EFFECT_FLAG = "climateSteps";
const SMOKE_EFFECT_FLAG = "smokeConcealment";
const ENDURE_FLAG = "endureEnvironment";
const ENDURE_BUTTON = "data-last-arc-endure";
const HOUR = 3600;
const DAY = 86400;
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));

/** The hazards, as the book gives them. */
export const HAZARDS = {
  fire: { label: "LASTARC.HazardFire", bonus: 5, damage: "2d6", type: "fire", perTurn: true },
  smoke: { label: "LASTARC.HazardSmoke", bonus: 5, damage: "2d6", type: "unaspected", perTurn: true },
  storm: { label: "LASTARC.HazardStorm", perTurn: true },
  // No half damage on a miss for heat and cold.
  heat: { label: "LASTARC.HazardHeat", bonus: 5, damage: "2d6", type: "fire", hourly: true, noHalf: true },
  cold: { label: "LASTARC.HazardCold", bonus: 5, damage: "2d6", type: "ice", hourly: true, noHalf: true }
};

/** Storm severities. */
export const STORM_SEVERITIES = {
  light: { label: "LASTARC.StormLight", bonus: 10, damage: "" },
  moderate: { label: "LASTARC.StormModerate", bonus: 15, damage: "5d6" },
  severe: { label: "LASTARC.StormSevere", bonus: 20, damage: "10d6" },
  intense: { label: "LASTARC.StormIntense", bonus: 25, damage: "15d6" },
  catastrophic: { label: "LASTARC.StormCatastrophic", bonus: 30, damage: "20d6" }
};

/** A behaviour's attack: {kind, bonus, damage, type, drench, half}. */
export function hazardAttack(system) {
  const kind = system?.hazard ?? "fire";
  if (kind === "storm") {
    const severity = STORM_SEVERITIES[system.severity] ?? STORM_SEVERITIES.moderate;
    return { kind, bonus: severity.bonus, damage: severity.damage, type: system.damageType || "slashing", drench: !!system.drench, half: true };
  }
  const h = HAZARDS[kind] ?? HAZARDS.fire;
  return { kind, bonus: h.bonus, damage: h.damage, type: h.type, drench: false, half: !h.noHalf };
}

/* -------------------------------------------- */
/*  The Region behaviour                         */
/* -------------------------------------------- */

function behaviorClass() {
  const Base = foundry.data?.regionBehaviors?.RegionBehaviorType;
  if (!Base) return null;
  const { StringField, BooleanField } = foundry.data.fields;
  const REGION_EVENTS = CONST.REGION_EVENTS ?? {};
  const ENTER = REGION_EVENTS.TOKEN_ENTER ?? "tokenEnter";
  const EXIT = REGION_EVENTS.TOKEN_EXIT ?? "tokenExit";
  return class HazardZoneBehavior extends Base {
    static LOCALIZATION_PREFIXES = ["LASTARC.HazardZoneBehavior"];

    static defineSchema() {
      return {
        hazard: new StringField({
          required: true, blank: false, initial: "fire",
          choices: () => Object.fromEntries(Object.entries(HAZARDS).map(([k, h]) => [k, i18n(h.label)]))
        }),
        severity: new StringField({
          required: true, blank: false, initial: "moderate",
          choices: () => Object.fromEntries(Object.entries(STORM_SEVERITIES).map(([k, s]) => [k, i18n("LASTARC.StormSeverityChoice", { label: i18n(s.label), bonus: s.bonus, damage: s.damage || "-" })]))
        }),
        damageType: new StringField({
          required: true, blank: false, initial: "slashing",
          choices: () => Object.fromEntries(Object.entries(LAST_ARC.damageTypes).map(([k, label]) => [k, i18n(label)]))
        }),
        drench: new BooleanField({ initial: false })
      };
    }

    static events = {
      [ENTER]: onTokenEnter,
      [EXIT]: onTokenExit
    };
  };
}

/* -------------------------------------------- */
/*  Finding hazards                              */
/* -------------------------------------------- */

/** Active hazard behaviours on a scene, with their regions. */
export function hazardBehaviors(scene = canvas?.scene) {
  const found = [];
  for (const region of scene?.regions ?? []) {
    for (const behavior of region.behaviors ?? []) {
      if (behavior.type === HAZARD_BEHAVIOR && !behavior.disabled) found.push({ region, behavior });
    }
  }
  return found;
}

function inside(region, point) {
  try { return region.testPoint({ x: point.x, y: point.y, elevation: point.elevation ?? 0 }); } catch (err) { return false; }
}

/** The hazards over any square a token covers: [{kind, attack, region, behavior}]. */
export function hazardsOnToken(tokenDoc) {
  if (!tokenDoc) return [];
  const centres = footprintCentres({ x: tokenDoc.x, y: tokenDoc.y, width: tokenDoc.width, height: tokenDoc.height, elevation: tokenDoc.elevation ?? 0 });
  const found = [];
  for (const { region, behavior } of hazardBehaviors(tokenDoc.parent)) {
    if (centres.some(c => inside(region, c))) found.push({ kind: behavior.system.hazard, attack: hazardAttack(behavior.system), region, behavior });
  }
  return found;
}

/** The worst of each kind (highest bonus). */
function worstByKind(list) {
  const out = {};
  for (const h of list) if (!out[h.kind] || h.attack.bonus > out[h.kind].attack.bonus) out[h.kind] = h;
  return out;
}

/** Storms make every square rough terrain. */
function stormTerrain(point) {
  for (const { region, behavior } of hazardBehaviors()) {
    if (behavior.system.hazard === "storm" && inside(region, point)) return 2;
  }
  return undefined;
}

/** Whether a token is in smoke. */
export function inSmoke(tokenDoc) {
  return hazardsOnToken(tokenDoc).some(h => h.kind === "smoke");
}

/* -------------------------------------------- */
/*  Rolling a hazard's attack                    */
/* -------------------------------------------- */

/**
 * One hazard attack against one creature: d20 + bonus vs Fort, full
 * damage on a hit, half on a miss (none for heat and cold).
 * @returns {Promise<{hit: boolean, margin: number, notes: string[], rolls: Roll[]}>}
 */
async function hazardStrike(actor, attack, bonus, label) {
  const fort = Number(actor.system?.defences?.fortitude?.total) || 0;
  const roll = await new Roll("1d20 + @bonus", { bonus }).evaluate();
  const hit = roll.total >= fort;
  const notes = [i18n("LASTARC.HazardAttackLine", { hazard: label, total: roll.total, bonus, fort, result: i18n(hit ? "LASTARC.FallHit" : "LASTARC.FallMiss") })];
  const rolls = [roll];
  if (attack.damage) {
    const { roll: damageRoll, total } = await rollExplodingDamage(attack.damage, {}, { flavor: label });
    rolls.push(damageRoll);
    const amount = hit ? total : (attack.half ? Math.floor(total / 2) : 0);
    if (amount > 0) {
      // Fire ignores non-magickal DR: everything but spell DR.
      const drIgnore = attack.kind === "fire" ? Math.max(0, Number(actor.system?.damageReduction?.total) || 0) : 0;
      const result = await actor.applyDamage(amount, { damageType: attack.type, drIgnore, area: true });
      notes.push(i18n("LASTARC.HazardDamage", { name: escape(actor.name), rolled: total, dealt: result?.damageDealt ?? amount, type: i18n(LAST_ARC.damageTypes[attack.type] ?? attack.type) }));
    }
  }
  return { hit, margin: roll.total - fort, notes, rolls };
}

function hazardChat(actor, title, notes, rolls = [], extra = "") {
  return ChatMessage.create({
    speaker: { alias: title },
    rolls,
    content: `<div class="last-arc-attack"><strong>${escape(title)}</strong>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}${extra}</div>`
  });
}

/* -------------------------------------------- */
/*  Fire, smoke and storms: each turn            */
/* -------------------------------------------- */

/** The token a combatant's actor has in this combat. */
function combatToken(combat, actor) {
  const combatant = combat?.combatants?.find(c => c.actor === actor || (c.actorId === actor?.id && !actor?.isToken));
  return combatant?.token ?? actor?.getActiveTokens?.(true, true)?.[0] ?? null;
}

/** End of a creature's turn (GM side): every per-turn hazard it is in attacks it. */
export async function endOfTurnHazards(combat, actor) {
  const tokenDoc = combatToken(combat, actor);
  if (!tokenDoc) return;
  const here = worstByKind(hazardsOnToken(tokenDoc).filter(h => HAZARDS[h.kind]?.perTurn));
  const old = actor.getFlag(SYS, STREAK_FLAG) ?? {};
  const streak = {};
  for (const [kind, hazard] of Object.entries(here)) {
    const count = (Number(old[kind]) || 0) + 1;
    streak[kind] = count;
    const label = i18n(HAZARDS[kind].label);
    const title = i18n("LASTARC.HazardTitle", { hazard: label, name: actor.name });
    // Holding breath keeps smoke out.
    if (kind === "smoke" && isHoldingBreath(actor)) {
      await hazardChat(actor, title, [i18n("LASTARC.HazardSmokeHeldBreath", { name: escape(actor.name) })]);
      continue;
    }
    // Fire and smoke grow +5 a turn; storms keep their severity's bonus.
    const bonus = hazard.attack.bonus + (kind === "storm" ? 0 : 5 * (count - 1));
    const result = await hazardStrike(actor, hazard.attack, bonus, label);
    if (count > 1 && kind !== "storm") result.notes.push(i18n("LASTARC.HazardStreak", { count }));
    if (kind === "smoke" && result.hit) {
      await actor.shiftBreakGauge(1);
      result.notes.push(i18n("LASTARC.SpellBreakSteps", { name: escape(actor.name), steps: 1 }));
    }
    if (kind === "storm") {
      if (result.margin >= 5) {
        await actor.setFlag(SYS, STORM_HELD_FLAG, true);
        result.notes.push(i18n("LASTARC.HazardStormHeld", { name: escape(actor.name) }));
      }
      if (result.hit && hazard.attack.drench && !actor.statuses?.has("drenched")) {
        await actor.toggleStatusEffect("drenched", { active: true });
        result.notes.push(i18n("LASTARC.HazardDrenched", { name: escape(actor.name) }));
      }
    }
    await hazardChat(actor, title, result.notes, result.rolls);
  }
  if (!foundry.utils.objectsEqual(old, streak)) {
    if (Object.keys(streak).length) await actor.setFlag(SYS, STREAK_FLAG, streak);
    else await actor.unsetFlag(SYS, STREAK_FLAG);
  }
}

/** Start of a creature's turn: a storm's hold ends. */
export async function startOfTurnHazards(actor) {
  if (actor?.getFlag(SYS, STORM_HELD_FLAG)) await actor.unsetFlag(SYS, STORM_HELD_FLAG);
}

/** A creature a storm beat by 5 can't move until its next turn. */
function stormHeldCheck(tokenDoc, movement, { actor }) {
  const who = actor ?? movingActor(tokenDoc);
  if (who?.getFlag(SYS, STORM_HELD_FLAG)) return i18n("LASTARC.HazardStormHeldRefusal", { name: who.name });
  return null;
}

/* -------------------------------------------- */
/*  Smoke: concealment and breath                */
/* -------------------------------------------- */

async function setSmokeConcealment(actor, on) {
  if (!actor?.isOwner) return;
  const mine = actor.effects.filter(e => e.getFlag(SYS, SMOKE_EFFECT_FLAG));
  if (!on) {
    if (mine.length) await actor.deleteEmbeddedDocuments("ActiveEffect", mine.map(e => e.id));
    return;
  }
  if (mine.length) return;
  const effect = await ActiveEffect.implementation.fromStatusEffect("concealed");
  const data = effect.toObject();
  data.name = i18n("LASTARC.HazardSmokeConcealment");
  foundry.utils.setProperty(data, `flags.${SYS}.${SMOKE_EFFECT_FLAG}`, true);
  await actor.createEmbeddedDocuments("ActiveEffect", [data]);
}

async function onTokenEnter(event) {
  if (!event.user?.isSelf || this.hazard !== "smoke") return;
  await setSmokeConcealment(event.data?.token?.actor, true);
}

async function onTokenExit(event) {
  if (!event.user?.isSelf || this.hazard !== "smoke") return;
  const tokenDoc = event.data?.token;
  if (!tokenDoc || inSmoke(tokenDoc)) return;
  await setSmokeConcealment(tokenDoc.actor, false);
}

/** "You cannot start holding your breath while already within smoke." */
function smokeBreathRefusal(actor) {
  const tokens = actor?.getActiveTokens?.(true, true) ?? [];
  if (tokens.some(t => inSmoke(t))) return i18n("LASTARC.HazardSmokeNoBreath", { name: actor.name });
  return null;
}

/* -------------------------------------------- */
/*  Extreme heat and cold: each hour             */
/* -------------------------------------------- */

/** Persistent steps from heat or cold, for LastArcActor's injury tally. */
export function climatePersistentSteps(actor) {
  let steps = 0;
  for (const e of actor?.effects ?? []) steps += Number(e.getFlag?.(SYS, CLIMATE_EFFECT_FLAG)) || 0;
  return steps;
}

/** Whether Endure Extreme Environment protects the creature now. */
export function enduresEnvironment(actor, now = game.time.worldTime) {
  const until = Number(actor?.getFlag(SYS, ENDURE_FLAG)?.until);
  return Number.isFinite(until) && now < until;
}

async function addClimateStep(actor, kind) {
  const effect = actor.effects.find(e => e.getFlag(SYS, CLIMATE_EFFECT_FLAG));
  const steps = (Number(effect?.getFlag(SYS, CLIMATE_EFFECT_FLAG)) || 0) + 1;
  const name = i18n("LASTARC.HazardClimateEffect", { hazard: i18n(HAZARDS[kind].label), steps });
  if (effect) await effect.update({ name, [`flags.${SYS}.${CLIMATE_EFFECT_FLAG}`]: steps });
  else await actor.createEmbeddedDocuments("ActiveEffect", [{ name, img: kind === "heat" ? "icons/svg/sun.svg" : "icons/svg/frozen.svg", flags: { [SYS]: { [CLIMATE_EFFECT_FLAG]: steps } } }]);
}

async function clearClimateSteps(actor) {
  const ids = actor.effects.filter(e => e.getFlag(SYS, CLIMATE_EFFECT_FLAG)).map(e => e.id);
  if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
  return ids.length > 0;
}

/** The worst heat or cold zone a token is in, or null. */
function climateOn(tokenDoc) {
  const found = hazardsOnToken(tokenDoc).filter(h => HAZARDS[h.kind]?.hourly);
  return found[0] ?? null;
}

/** Most hours rolled at once, so a long time skip doesn't flood the chat. */
const MAX_HOURS_AT_ONCE = 24;

/**
 * World time moved (GM side): each creature on the active scene in heat
 * or cold takes an attack for each full hour there; a creature out of it
 * for an hour loses the persistent steps.
 */
export async function climateTimePassed(worldTime, delta) {
  const scene = game.scenes?.active;
  if (!scene || !(delta > 0)) return;
  const seen = new Set();
  for (const tokenDoc of scene.tokens) {
    const actor = tokenDoc.actor;
    if (!actor || seen.has(actor) || !["character", "npc", "beast"].includes(actor.type)) continue;
    seen.add(actor);
    try {
      await climateForActor(actor, tokenDoc, worldTime, delta);
    } catch (err) {
      console.error(`Last Arc | extreme heat/cold failed for ${actor.name}`, err);
    }
  }
}

async function climateForActor(actor, tokenDoc, now, delta) {
  const zone = climateOn(tokenDoc);
  const state = foundry.utils.deepClone(actor.getFlag(SYS, CLIMATE_FLAG) ?? {});
  if (!zone) {
    if (!state.kind && !state.normalSince) return;
    // Out of it: the hour count resets; an hour in normal conditions lifts the steps.
    const normalSince = Number.isFinite(state.normalSince) ? state.normalSince : now - delta;
    if (now - normalSince >= HOUR) {
      const cleared = await clearClimateSteps(actor);
      await actor.unsetFlag(SYS, CLIMATE_FLAG);
      if (cleared) await hazardChat(actor, i18n("LASTARC.HazardClimateTitle", { name: actor.name }), [i18n("LASTARC.HazardClimateRecovered", { name: escape(actor.name) })]);
      return;
    }
    await actor.setFlag(SYS, CLIMATE_FLAG, { normalSince });
    return;
  }
  const kind = zone.kind;
  if (state.kind !== kind) Object.assign(state, { kind, mark: now - delta, hours: 0 });
  delete state.normalSince;
  const full = Math.floor((now - state.mark) / HOUR);
  if (full <= 0) {
    await actor.setFlag(SYS, CLIMATE_FLAG, state);
    return;
  }
  state.mark += full * HOUR;
  const label = i18n(HAZARDS[kind].label);
  const title = i18n("LASTARC.HazardTitle", { hazard: label, name: actor.name });
  if (enduresEnvironment(actor, now)) {
    state.hours = 0;
    await actor.setFlag(SYS, CLIMATE_FLAG, state);
    await hazardChat(actor, title, [i18n("LASTARC.HazardEndured", { name: escape(actor.name) })]);
    return;
  }
  const notes = [];
  const rolls = [];
  const count = Math.min(full, MAX_HOURS_AT_ONCE);
  if (full > count) notes.push(i18n("LASTARC.HazardHoursCapped", { hours: full, count }));
  for (let i = 0; i < count; i++) {
    state.hours = (Number(state.hours) || 0) + 1;
    const bonus = zone.attack.bonus + 5 * (state.hours - 1);
    const result = await hazardStrike(actor, zone.attack, bonus, i18n("LASTARC.HazardHour", { hazard: label, hour: state.hours }));
    rolls.push(...result.rolls);
    notes.push(...result.notes);
    if (result.hit) {
      await actor.shiftBreakGauge(1);
      await addClimateStep(actor, kind);
      notes.push(i18n("LASTARC.HazardClimateStep", { name: escape(actor.name) }));
    }
  }
  await actor.setFlag(SYS, CLIMATE_FLAG, state);
  const button = `<button type="button" class="last-arc-reroll-button" ${ENDURE_BUTTON}="${actor.uuid}">${i18n("LASTARC.HazardEndureButton")}</button>`;
  await hazardChat(actor, title, notes, rolls, button);
}

/** Endure Extreme Environment: once per day, Survival DC 20 with a Survival kit, for 24 hours. */
async function endureFromCard(actor) {
  const now = game.time.worldTime;
  const day = Math.floor(now / DAY);
  const used = actor.getFlag(SYS, ENDURE_FLAG);
  if (used?.day === day) {
    ui.notifications?.warn(i18n("LASTARC.HazardEndureUsed", { name: actor.name }));
    return;
  }
  if (!actor.items?.some(i => /survival kit/i.test(i.name ?? ""))) {
    ui.notifications?.warn(i18n("LASTARC.HazardEndureNoKit", { name: actor.name }));
    return;
  }
  const roll = await actor.rollSkill("survival");
  const total = roll?.total;
  if (!Number.isFinite(total)) return;
  const ok = total >= 20;
  await actor.setFlag(SYS, ENDURE_FLAG, { day, until: ok ? now + DAY : null });
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><div class="attack-note">${i18n(ok ? "LASTARC.HazardEndureSuccess" : "LASTARC.HazardEndureFail", { name: escape(actor.name), total })}</div></div>`
  });
}

/* -------------------------------------------- */
/*  Hooks                                        */
/* -------------------------------------------- */

export function registerHazardZoneHooks() {
  Hooks.once("init", () => {
    const Behavior = behaviorClass();
    if (Behavior && CONFIG.RegionBehavior) {
      CONFIG.RegionBehavior.dataModels[HAZARD_BEHAVIOR] = Behavior;
      CONFIG.RegionBehavior.typeLabels ??= {};
      CONFIG.RegionBehavior.typeLabels[HAZARD_BEHAVIOR] = "LASTARC.HazardZoneType";
      CONFIG.RegionBehavior.typeIcons ??= {};
      CONFIG.RegionBehavior.typeIcons[HAZARD_BEHAVIOR] = "fa-solid fa-fire";
    }
  });
  registerTerrainSource(stormTerrain);
  registerMovementCheck(stormHeldCheck);
  registerBreathRefusal(smokeBreathRefusal);

  Hooks.on("updateWorldTime", async (worldTime, delta) => {
    if (!game.user.isActiveGM) return;
    await climateTimePassed(worldTime, delta);
  });

  Hooks.on("renderChatMessageHTML", (message, html) => {
    for (const button of html.querySelectorAll?.(`[${ENDURE_BUTTON}]`) ?? []) {
      const actor = fromUuidSync(button.getAttribute(ENDURE_BUTTON));
      if (!actor?.isOwner) { button.remove(); continue; }
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        if (button.disabled) return;
        button.disabled = true;
        await endureFromCard(actor);
      });
    }
  });
}
