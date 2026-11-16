/**
 * Hold Breath (Chapter 14, Natural Hazards, p.245), and the Underwater
 * status that forces it (Athletics: Swimming, p.64).
 *
 * Rules used:
 *  - "Any creature can hold its breath for a number of turns equal to its
 *    Vit score. Each turn thereafter, the creature must make a DC 10 Vit
 *    check to continue holding its breath. The DC increases by +2 for
 *    each additional turn."
 *  - "If the creature fails this check, it must immediately breathe or
 *    move -1 persistent step on the Break Gauge. This condition persists
 *    until the creature can breathe again." The steps are kept on the
 *    Holding Breath effect, so they lift when it ends.
 *  - "If a creature is moved to the bottom of the Break Gauge, it falls
 *    unconscious. If it cannot breathe by the start of its next turn, it
 *    dies. Not even a hero point may prevent death in this scenario."
 *  - Amphibious (Gawro): "hold their breath for a number of turns equal
 *    to 25x their Vit score."
 *  - Swimming: "Should you fail by 5 or more, you sink underwater and
 *    must hold your breath until you're able to reach the surface"
 *    (helpers/swimming.mjs puts on the Underwater status).
 *
 * Rulings (defaults offered to the user 2026-11-10):
 *  - Turns are counted at the start of each of the creature's own turns
 *    in a running combat. Outside combat the GM keeps track.
 *  - A creature that can breathe chooses on a failed check: breathe (the
 *    effect ends) or take the persistent step. An Underwater creature
 *    can't breathe, so it takes the step.
 *  - A creature knocked out at the bottom of the gauge breathes at once
 *    unless it's Underwater. An Underwater one dies at the start of its
 *    next turn if it is still Underwater.
 *
 * Other systems can refuse to start holding breath with
 * registerBreathRefusal (smoke: "you cannot start holding your breath
 * while already within smoke", helpers/hazard-zones.mjs).
 */

import { hasRaceTrait } from "./gear-rules.mjs";
import { killOutright } from "./combat-assist.mjs";

const SYS = "last-arc-tactics-analogue";
export const HOLDING_BREATH_STATUS = "holdingBreath";
export const UNDERWATER_STATUS = "underwater";
const BREATH_FLAG = "breath";
const CHECK_BUTTON = "data-last-arc-breath-check";
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));

/* -------------------------------------------- */
/*  Statuses                                     */
/* -------------------------------------------- */

function registerStatus(config) {
  if (Array.isArray(CONFIG.statusEffects)) {
    const index = CONFIG.statusEffects.findIndex(e => e.id === config.id);
    if (index >= 0) CONFIG.statusEffects[index] = { ...CONFIG.statusEffects[index], ...config };
    else CONFIG.statusEffects.push(config);
  } else {
    CONFIG.statusEffects[config.id] = { ...(CONFIG.statusEffects[config.id] ?? {}), ...config };
  }
}

/** Register Holding Breath and Underwater (called at init). */
export function registerBreathStatuses() {
  registerStatus({ id: HOLDING_BREATH_STATUS, name: "LASTARC.ConditionHoldingBreath", img: "icons/svg/silenced.svg" });
  registerStatus({ id: UNDERWATER_STATUS, name: "LASTARC.ConditionUnderwater", img: "icons/svg/waterfall.svg" });
}

/* -------------------------------------------- */
/*  Reading the state                            */
/* -------------------------------------------- */

/** Turns the creature can hold its breath before checks start: Vit score, or 25x with Amphibious. */
export function breathLimit(actor) {
  const vit = Number(actor?.system?.attributes?.vit?.value) || 10;
  return hasRaceTrait(actor, "Amphibious") ? vit * 25 : vit;
}

/** The creature's Holding Breath effect, or null. */
export function breathEffect(actor) {
  return actor?.effects?.find(e => e.statuses?.has(HOLDING_BREATH_STATUS)) ?? null;
}

/** Whether the creature is holding its breath. */
export function isHoldingBreath(actor) {
  return !!actor?.statuses?.has(HOLDING_BREATH_STATUS);
}

/** Whether the creature can't breathe where it is (Underwater). */
export function cannotBreathe(actor) {
  return !!actor?.statuses?.has(UNDERWATER_STATUS);
}

/** The breath state kept on the effect: {turns, steps, bottomed}. */
function breathState(effect) {
  return { turns: 0, steps: 0, bottomed: false, ...(effect?.getFlag?.(SYS, BREATH_FLAG) ?? {}) };
}

/** Persistent Break Gauge steps from holding breath, for LastArcActor's injury tally. */
export function breathPersistentSteps(actor) {
  const effect = breathEffect(actor);
  return effect && !effect.disabled ? (Number(breathState(effect).steps) || 0) : 0;
}

/** The Vit check DC on this turn of holding breath, or null while it's still free. */
export function breathCheckDC(actor, turns) {
  const over = turns - breathLimit(actor);
  return over > 0 ? 10 + 2 * (over - 1) : null;
}

/* -------------------------------------------- */
/*  Starting and stopping                        */
/* -------------------------------------------- */

const REFUSALS = [];

/** Add a reason a creature can't start holding its breath: fn(actor) returning a string or nothing. */
export function registerBreathRefusal(fn) {
  if (typeof fn === "function" && !REFUSALS.includes(fn)) REFUSALS.push(fn);
  return fn;
}

function refusal(actor) {
  for (const fn of REFUSALS) {
    try {
      const reason = fn(actor);
      if (reason) return reason;
    } catch (err) {
      console.error("Last Arc | breath refusal failed", err);
    }
  }
  return null;
}

/**
 * Start holding breath (or keep holding it). Forced starts (sinking)
 * skip the refusals.
 * @returns {Promise<boolean>}
 */
export async function startHoldingBreath(actor, { forced = false } = {}) {
  if (!actor) return false;
  if (isHoldingBreath(actor)) return true;
  if (!forced) {
    const reason = refusal(actor);
    if (reason) {
      ui.notifications?.warn(reason);
      return false;
    }
  }
  if (!actor.isOwner) {
    await actor.setFlag(SYS, "breathRequest", Date.now());
    return true;
  }
  const effect = await ActiveEffect.implementation.fromStatusEffect(HOLDING_BREATH_STATUS);
  const data = effect.toObject();
  foundry.utils.setProperty(data, `flags.${SYS}.${BREATH_FLAG}`, { turns: 0, steps: 0, bottomed: false });
  await actor.createEmbeddedDocuments("ActiveEffect", [data], { lastArcBreath: true });
  return true;
}

/** Stop holding breath: the creature breathes, and the persistent steps lift. */
export async function stopHoldingBreath(actor) {
  const effect = breathEffect(actor);
  if (!effect || !actor.isOwner) return false;
  await effect.delete();
  return true;
}

/** Put a creature underwater: it can't breathe and starts holding its breath. */
export async function sinkUnderwater(actor) {
  if (!actor?.isOwner) return;
  if (!actor.statuses?.has(UNDERWATER_STATUS)) await actor.toggleStatusEffect(UNDERWATER_STATUS, { active: true });
  await startHoldingBreath(actor, { forced: true });
}

/** Bring a creature to the surface: it can breathe again. */
export async function surface(actor) {
  if (!actor?.isOwner) return;
  if (actor.statuses?.has(UNDERWATER_STATUS)) await actor.toggleStatusEffect(UNDERWATER_STATUS, { active: false });
  await stopHoldingBreath(actor);
}

/* -------------------------------------------- */
/*  Each turn                                    */
/* -------------------------------------------- */

function breathChat(actor, title, notes, extra = "") {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${escape(title)}</strong>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}${extra}</div>`
  });
}

/**
 * Start of the creature's turn (GM side): count the turn, post the Vit
 * check when it's due, and kill a creature that bottomed out underwater
 * last turn.
 */
export async function startOfTurnBreath(actor) {
  const effect = breathEffect(actor);
  if (!effect || effect.disabled) return;
  const state = breathState(effect);
  const title = i18n("LASTARC.BreathTitle", { name: actor.name });

  if (state.bottomed) {
    if (cannotBreathe(actor)) {
      await killOutright(actor);
      await breathChat(actor, title, [i18n("LASTARC.BreathDrowned", { name: escape(actor.name) })]);
      return;
    }
    await stopHoldingBreath(actor);
    await breathChat(actor, title, [i18n("LASTARC.BreathBreathes", { name: escape(actor.name) })]);
    return;
  }

  const turns = state.turns + 1;
  await effect.setFlag(SYS, BREATH_FLAG, { ...state, turns });
  const limit = breathLimit(actor);
  const dc = breathCheckDC(actor, turns);
  if (dc === null) {
    // Only a warning on the last free turn.
    if (turns === limit) await breathChat(actor, title, [i18n("LASTARC.BreathLastFreeTurn", { name: escape(actor.name), turns, limit })]);
    return;
  }
  const button = `<button type="button" class="last-arc-reroll-button" ${CHECK_BUTTON}="${actor.uuid}" data-dc="${dc}">${i18n("LASTARC.BreathCheckButton", { dc })}</button>`;
  await breathChat(actor, title, [i18n("LASTARC.BreathCheckDue", { name: escape(actor.name), turns, limit, dc })], button);
}

/** Ask a creature that can breathe whether it breathes or takes the step. @returns {Promise<"breathe"|"hold"|null>} */
async function askBreathe(actor) {
  try {
    return await foundry.applications.api.DialogV2.wait({
      window: { title: i18n("LASTARC.BreathTitle", { name: actor.name }) },
      content: `<p>${i18n("LASTARC.BreathChoice", { name: escape(actor.name) })}</p>`,
      buttons: [
        { action: "breathe", label: i18n("LASTARC.BreathChoiceBreathe"), default: true, callback: () => "breathe" },
        { action: "hold", label: i18n("LASTARC.BreathChoiceHold"), callback: () => "hold" }
      ],
      rejectClose: false
    }) ?? null;
  } catch (err) {
    return null;
  }
}

/** Roll the Vit check from the card, and apply a failure. */
async function checkFromCard(actor, dc) {
  const effect = breathEffect(actor);
  if (!effect) {
    ui.notifications?.info(i18n("LASTARC.BreathNotHolding", { name: actor.name }));
    return;
  }
  const roll = await actor.rollAttribute("vit");
  const total = roll?.total;
  if (!Number.isFinite(total)) return;
  const title = i18n("LASTARC.BreathTitle", { name: actor.name });
  if (total >= dc) {
    await breathChat(actor, title, [i18n("LASTARC.BreathHeld", { name: escape(actor.name), total, dc })]);
    return;
  }
  const notes = [i18n("LASTARC.BreathFailed", { name: escape(actor.name), total, dc })];
  if (!cannotBreathe(actor)) {
    const choice = await askBreathe(actor);
    if (choice !== "hold") {
      await stopHoldingBreath(actor);
      notes.push(i18n("LASTARC.BreathBreathes", { name: escape(actor.name) }));
      await breathChat(actor, title, notes);
      return;
    }
  }
  notes.push(...await takeBreathStep(actor));
  await breathChat(actor, title, notes);
}

/** -1 persistent step for a failed check; unconscious at the bottom. @returns {Promise<string[]>} notes */
async function takeBreathStep(actor) {
  const notes = [];
  const before = actor.system.breakGauge?.value ?? 0;
  await actor.shiftBreakGauge(1);
  const after = actor.system.breakGauge?.value ?? before;
  const effect = breathEffect(actor);
  const state = breathState(effect);
  const moved = Math.max(0, after - before);
  state.steps = (Number(state.steps) || 0) + moved;
  notes.push(i18n("LASTARC.BreathStep", { name: escape(actor.name), steps: state.steps }));
  if (after >= 5) {
    if (!actor.statuses?.has("unconscious")) await actor.toggleStatusEffect("unconscious", { active: true });
    if (cannotBreathe(actor)) {
      state.bottomed = true;
      notes.push(i18n("LASTARC.BreathBottomUnderwater", { name: escape(actor.name) }));
    } else {
      await effect?.setFlag(SYS, BREATH_FLAG, state);
      await stopHoldingBreath(actor);
      notes.push(i18n("LASTARC.BreathBottomBreathes", { name: escape(actor.name) }));
      return notes;
    }
  }
  await effect?.setFlag(SYS, BREATH_FLAG, state);
  return notes;
}

/* -------------------------------------------- */
/*  Hooks                                        */
/* -------------------------------------------- */

export function registerBreathHooks() {
  Hooks.once("init", () => registerBreathStatuses());

  // Toggling Holding Breath on by hand goes through the refusals and
  // starts the count at 0.
  Hooks.on("preCreateActiveEffect", (effect, data, options) => {
    if (options?.lastArcBreath) return;
    if (!effect.statuses?.has(HOLDING_BREATH_STATUS)) return;
    const actor = effect.parent;
    if (actor?.documentName !== "Actor") return;
    const reason = refusal(actor);
    if (reason) {
      ui.notifications?.warn(reason);
      return false;
    }
    effect.updateSource({ [`flags.${SYS}.${BREATH_FLAG}`]: { turns: 0, steps: 0, bottomed: false } });
  });

  // An Underwater creature that stops holding its breath by hand gets a reminder.
  Hooks.on("deleteActiveEffect", (effect, options, userId) => {
    if (userId !== game.user.id || !effect.statuses?.has(HOLDING_BREATH_STATUS)) return;
    const actor = effect.parent;
    if (actor?.documentName === "Actor" && cannotBreathe(actor)) {
      ui.notifications?.warn(i18n("LASTARC.BreathUnderwaterWarning", { name: actor.name }));
    }
  });

  // A player asking to start holding breath on an actor they can't change (rare): the GM does it.
  Hooks.on("updateActor", (actor, changed) => {
    if (!game.user.isActiveGM || !foundry.utils.hasProperty(changed, `flags.${SYS}.breathRequest`)) return;
    startHoldingBreath(actor);
  });

  Hooks.on("renderChatMessageHTML", (message, html) => {
    for (const button of html.querySelectorAll?.(`[${CHECK_BUTTON}]`) ?? []) {
      const actor = fromUuidSync(button.getAttribute(CHECK_BUTTON));
      if (!actor?.isOwner) { button.remove(); continue; }
      const dc = Number(button.dataset.dc) || 10;
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        if (button.disabled) return;
        button.disabled = true;
        await checkFromCard(actor, dc);
      });
    }
  });
}
