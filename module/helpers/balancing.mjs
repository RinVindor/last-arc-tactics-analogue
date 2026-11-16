/**
 * Narrow surfaces (Acrobatics: Balance, Chapter 5, p.60): a "Narrow
 * Surface" Region behaviour the GM draws over a ledge, log bridge,
 * railing or tightrope.
 *
 * Rules used:
 *  - "You may make a Acrobatics check, to move at 1/2 speed along a
 *    narrow surface such as a ledge a tightrope. The DC of the
 *    Acrobatics check varies based on the width of the surface. If the
 *    surface is slippery or unstable, increase the DC by 5." DCs: 10 log
 *    bridge or fallen pillar, 15 railing (deckside or staircase), 20
 *    tightrope.
 *  - "A failed check means you will fall prone unless you are able to
 *    make a DC 15 Acrobatics check to catch the ledge or rope."
 *  - "You are considered flat-footed while balancing." The Balancing
 *    status (helpers/encumbrance.mjs#isFlatFooted).
 *  - "If you take damage while balancing, you must immediately make
 *    another Acrobatics check against the same DC, to keep from falling"
 *    (LastArcActor#applyDamage posts the card).
 *  - Cat Burglar (Thief): "You may move at normal speed when making...
 *    Acrobatics checks made to move on narrow ledges. You are no longer
 *    considered flat-footed while performing these actions."
 *
 * Rulings (defaults offered to the user 2026-11-10):
 *  - One check per turn, when the creature first steps onto the surface
 *    that turn; a success covers the rest of the turn for surfaces of
 *    that DC or lower. Outside combat, one check per move.
 *  - The move pauses where the token steps on until the check is rolled.
 *    A failure stops it there.
 *  - The behaviour's "Drop" is how far a creature falls off it. 0 means
 *    it just falls prone.
 *  - Flying, burrowing and teleporting along a surface isn't balancing.
 */

import { pauseMoveFor, registerMovementCostModifier, movementTurnKey } from "./movement.mjs";
import { rollFall } from "./forced-movement.mjs";
import { getActorToken } from "./threat.mjs";
import { isCatBurglar } from "./climbing.mjs";

const SYS = "last-arc-tactics-analogue";
export const NARROW_BEHAVIOR = "narrowSurface";
export const BALANCING_STATUS = "balancing";
const BALANCE_EFFECT_FLAG = "balancing";
const SUCCESS_FLAG = "balanceSuccess";
const FAILED_FLAG = "balanceFailedTurn";
const RECHECK_BUTTON = "data-last-arc-balance-recheck";
const CATCH_DC = 15;
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));

/** The book's narrow surfaces. */
export const NARROW_SURFACES = {
  log: { dc: 10, label: "LASTARC.NarrowLog" },
  railing: { dc: 15, label: "LASTARC.NarrowRailing" },
  tightrope: { dc: 20, label: "LASTARC.NarrowTightrope" }
};

const NOT_BALANCING = new Set(["fly", "burrow", "blink", "displace"]);

/** The DC for a behaviour's settings. */
export function balanceDC(system) {
  if (!system) return null;
  let dc = system.surface === "custom" ? (Number(system.customDC) || 0) : (NARROW_SURFACES[system.surface]?.dc ?? 10);
  if (system.slippery) dc += 5;
  return dc;
}

/* -------------------------------------------- */
/*  The Region behaviour                         */
/* -------------------------------------------- */

function behaviorClass() {
  const Base = foundry.data?.regionBehaviors?.RegionBehaviorType;
  if (!Base) return null;
  const { StringField, NumberField, BooleanField } = foundry.data.fields;
  const REGION_EVENTS = CONST.REGION_EVENTS ?? {};
  const MOVE_IN = REGION_EVENTS.TOKEN_MOVE_IN ?? "tokenMoveIn";
  const MOVE_WITHIN = REGION_EVENTS.TOKEN_MOVE_WITHIN ?? "tokenMoveWithin";
  const EXIT = REGION_EVENTS.TOKEN_EXIT ?? "tokenExit";
  return class NarrowSurfaceBehavior extends Base {
    static LOCALIZATION_PREFIXES = ["LASTARC.NarrowSurfaceBehavior"];

    static defineSchema() {
      return {
        surface: new StringField({
          required: true, blank: false, initial: "log",
          choices: () => ({
            ...Object.fromEntries(Object.entries(NARROW_SURFACES).map(([k, s]) => [k, i18n("LASTARC.NarrowChoice", { dc: s.dc, label: i18n(s.label) })])),
            custom: i18n("LASTARC.NarrowCustom")
          })
        }),
        customDC: new NumberField({ required: true, integer: true, initial: 10 }),
        slippery: new BooleanField({ initial: false }),
        drop: new NumberField({ required: true, integer: true, min: 0, initial: 0 })
      };
    }

    get dc() {
      return balanceDC(this);
    }

    static events = {
      [MOVE_IN]: onTokenMove,
      [MOVE_WITHIN]: onTokenMove,
      [EXIT]: onTokenExit
    };
  };
}

/* -------------------------------------------- */
/*  Finding surfaces                             */
/* -------------------------------------------- */

/** The hardest narrow surface at a point: {dc, drop, region, behavior}, or null. */
export function narrowSurfaceAt(point, elevation = 0, scene = canvas?.scene) {
  let best = null;
  for (const region of scene?.regions ?? []) {
    for (const behavior of region.behaviors ?? []) {
      if (behavior.type !== NARROW_BEHAVIOR || behavior.disabled) continue;
      let inside = false;
      try { inside = region.testPoint({ x: point.x, y: point.y, elevation }); } catch (err) { inside = false; }
      if (!inside) continue;
      const dc = balanceDC(behavior.system);
      if (!best || dc > best.dc) best = { dc, drop: Number(behavior.system.drop) || 0, region, behavior };
    }
  }
  return best;
}

function centreOf(offset) {
  if (canvas?.grid?.getCenterPoint) return canvas.grid.getCenterPoint(offset);
  const size = canvas?.grid?.size || 100;
  return { x: ((offset?.j ?? 0) + 0.5) * size, y: ((offset?.i ?? 0) + 0.5) * size };
}

function tokenCentre(tokenDoc) {
  const size = canvas?.grid?.size || 100;
  return { x: tokenDoc.x + (tokenDoc.width * size) / 2, y: tokenDoc.y + (tokenDoc.height * size) / 2 };
}

/** Half speed on a narrow surface: each step costs double, except for a Cat Burglar. */
function balanceCost(tokenDoc, action, from, to, cost, { actor }) {
  if (!to || NOT_BALANCING.has(action) || isCatBurglar(actor)) return undefined;
  if (!narrowSurfaceAt(centreOf(to), tokenDoc?.elevation ?? 0)) return undefined;
  return cost * 2;
}

/* -------------------------------------------- */
/*  The Balancing status                         */
/* -------------------------------------------- */

export function registerBalancingStatus() {
  const config = { id: BALANCING_STATUS, name: "LASTARC.ConditionBalancing", img: "icons/svg/wingfoot.svg" };
  if (Array.isArray(CONFIG.statusEffects)) {
    const index = CONFIG.statusEffects.findIndex(e => e.id === config.id);
    if (index >= 0) CONFIG.statusEffects[index] = { ...CONFIG.statusEffects[index], ...config };
    else CONFIG.statusEffects.push(config);
  } else {
    CONFIG.statusEffects[config.id] = { ...(CONFIG.statusEffects[config.id] ?? {}), ...config };
  }
}

/** The surface a balancing creature is on: {dc, drop}, kept on its Balancing effect. */
export function balancingSurface(actor) {
  for (const effect of actor?.effects ?? []) {
    const data = effect.getFlag?.(SYS, BALANCE_EFFECT_FLAG);
    if (data && effect.statuses?.has(BALANCING_STATUS)) return data;
  }
  return null;
}

async function startBalancing(actor, surface) {
  if (!actor?.isOwner) return;
  const data = { dc: surface.dc, drop: surface.drop ?? 0 };
  let effect = actor.effects.find(e => e.statuses?.has(BALANCING_STATUS));
  if (!effect) {
    await actor.toggleStatusEffect(BALANCING_STATUS, { active: true });
    effect = actor.effects.find(e => e.statuses?.has(BALANCING_STATUS));
  }
  await effect?.setFlag(SYS, BALANCE_EFFECT_FLAG, data);
}

async function stopBalancing(actor) {
  if (!actor?.isOwner || !actor.statuses?.has(BALANCING_STATUS)) return;
  await actor.toggleStatusEffect(BALANCING_STATUS, { active: false });
}

/* -------------------------------------------- */
/*  Checks                                       */
/* -------------------------------------------- */

async function acrobaticsAgainst(actor, dc) {
  const roll = await actor.rollSkill("acrobatics");
  const total = roll?.total;
  if (!Number.isFinite(total)) return null;
  return { total, ok: total >= dc };
}

function balanceChat(actor, title, notes) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${escape(title)}</strong>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
  });
}

/**
 * Falling off: the DC 15 Acrobatics check to catch the ledge or rope,
 * then prone, and the drop below when the surface has one.
 * @returns {Promise<string[]>} chat notes
 */
async function fallFrom(actor, tokenDoc, surface) {
  const notes = [i18n("LASTARC.BalanceCatchAsk", { name: escape(actor.name), dc: CATCH_DC })];
  const caught = await acrobaticsAgainst(actor, CATCH_DC);
  if (caught?.ok) {
    notes.push(i18n("LASTARC.BalanceCaught", { name: escape(actor.name), total: caught.total }));
    return notes;
  }
  if (caught) notes.push(i18n("LASTARC.BalanceNotCaught", { name: escape(actor.name), total: caught.total }));
  await stopBalancing(actor);
  const drop = Number(surface.drop) || 0;
  if (drop > 0) {
    await rollFall(actor, drop);
    notes.push(i18n("LASTARC.BalanceFell", { name: escape(actor.name), squares: drop }));
  }
  if (!actor.statuses?.has("prone")) await actor.toggleStatusEffect("prone", { active: true });
  notes.push(i18n("LASTARC.BalanceProne", { name: escape(actor.name) }));
  return notes;
}

/* -------------------------------------------- */
/*  Moving onto a surface                        */
/* -------------------------------------------- */

const checkedMoves = new Set();

function skippedMove(movement, operation) {
  if (["config", "paste", "undo"].includes(movement?.method)) return true;
  return !!(operation?.lastArcForced || operation?.lastArcRideFollow);
}

/** Region event: a token moved onto, or along, a narrow surface. */
async function onTokenMove(event) {
  if (!event.user?.isSelf) return;
  const tokenDoc = event.data?.token;
  const movement = event.data?.movement;
  const actor = tokenDoc?.actor;
  if (!tokenDoc || !actor?.isOwner) return;
  if (skippedMove(movement, event.data?.operation)) return;
  const pending = movement?.pending?.waypoints ?? [];
  const action = pending[0]?.action ?? tokenDoc.movementAction;
  if (NOT_BALANCING.has(action) || CONFIG.Token?.movement?.actions?.[action]?.teleport) return;

  const moveId = movement?.id;
  if (moveId) {
    if (checkedMoves.has(moveId)) return;
    checkedMoves.add(moveId);
    if (checkedMoves.size > 200) checkedMoves.delete(checkedMoves.values().next().value);
  }

  // The hardest surface on what's left of the path.
  let surface = { dc: balanceDC(this), drop: Number(this.drop) || 0 };
  const size = canvas?.grid?.size || 100;
  for (const w of pending) {
    const point = { x: w.x + ((w.width ?? tokenDoc.width) * size) / 2, y: w.y + ((w.height ?? tokenDoc.height) * size) / 2 };
    const found = narrowSurfaceAt(point, w.elevation ?? tokenDoc.elevation ?? 0);
    if (found && found.dc > surface.dc) surface = found;
  }

  const key = movementTurnKey();
  const success = actor.getFlag(SYS, SUCCESS_FLAG);
  if (key && success?.turn === key && success.dc >= surface.dc) {
    await startBalancing(actor, surface);
    return;
  }

  await pauseMoveFor(tokenDoc, async () => {
    if (key && actor.getFlag(SYS, FAILED_FLAG) === key) {
      ui.notifications?.warn(i18n("LASTARC.BalanceRetryNextTurn", { name: actor.name }));
      return false;
    }
    const result = await acrobaticsAgainst(actor, surface.dc);
    if (!result) return false;
    const title = i18n("LASTARC.BalanceTitle", { name: actor.name, dc: surface.dc });
    if (result.ok) {
      await startBalancing(actor, surface);
      if (key) await actor.setFlag(SYS, SUCCESS_FLAG, { turn: key, dc: surface.dc });
      await balanceChat(actor, title, [i18n(isCatBurglar(actor) ? "LASTARC.BalanceSuccessCatBurglar" : "LASTARC.BalanceSuccess", { name: escape(actor.name), total: result.total })]);
      return true;
    }
    if (key) await actor.setFlag(SYS, FAILED_FLAG, key);
    const notes = [i18n("LASTARC.BalanceFail", { name: escape(actor.name), total: result.total })];
    notes.push(...await fallFrom(actor, tokenDoc, surface));
    await balanceChat(actor, title, notes);
    return false;
  });
}

/** Region event: stepping off ends Balancing, unless the token is still on another surface. */
async function onTokenExit(event) {
  if (!event.user?.isSelf) return;
  const tokenDoc = event.data?.token;
  const actor = tokenDoc?.actor;
  if (!actor?.isOwner || !actor.statuses?.has(BALANCING_STATUS)) return;
  if (narrowSurfaceAt(tokenCentre(tokenDoc), tokenDoc.elevation ?? 0, tokenDoc.parent)) return;
  await stopBalancing(actor);
}

/* -------------------------------------------- */
/*  Taking damage while balancing                */
/* -------------------------------------------- */

/** "If you take damage while balancing...": a card with the check's button (LastArcActor#applyDamage). */
export async function balanceDamageCard(actor) {
  const surface = balancingSurface(actor);
  if (!surface) return null;
  const tokenDoc = getActorToken(actor)?.document ?? null;
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${escape(i18n("LASTARC.BalanceHitTitle", { name: actor.name }))}</strong>`
      + `<div class="attack-note">${i18n("LASTARC.BalanceHitNote", { name: escape(actor.name), dc: surface.dc })}</div>`
      + `<button type="button" class="last-arc-reroll-button" ${RECHECK_BUTTON}="${actor.uuid}" data-token="${tokenDoc?.uuid ?? ""}">${i18n("LASTARC.BalanceHitButton", { dc: surface.dc })}</button></div>`
  });
}

async function recheckFromCard(actor, tokenDoc) {
  const surface = balancingSurface(actor);
  if (!surface) {
    ui.notifications?.info(i18n("LASTARC.BalanceNotBalancing", { name: actor.name }));
    return;
  }
  const result = await acrobaticsAgainst(actor, surface.dc);
  if (!result) return;
  const title = i18n("LASTARC.BalanceTitle", { name: actor.name, dc: surface.dc });
  if (result.ok) {
    await balanceChat(actor, title, [i18n("LASTARC.BalanceHeld", { name: escape(actor.name), total: result.total })]);
    return;
  }
  const notes = [i18n("LASTARC.BalanceLost", { name: escape(actor.name), total: result.total })];
  notes.push(...await fallFrom(actor, tokenDoc, surface));
  await balanceChat(actor, title, notes);
}

/* -------------------------------------------- */
/*  Hooks                                        */
/* -------------------------------------------- */

export function registerBalancingHooks() {
  Hooks.once("init", () => {
    const Behavior = behaviorClass();
    if (Behavior && CONFIG.RegionBehavior) {
      CONFIG.RegionBehavior.dataModels[NARROW_BEHAVIOR] = Behavior;
      CONFIG.RegionBehavior.typeLabels ??= {};
      CONFIG.RegionBehavior.typeLabels[NARROW_BEHAVIOR] = "LASTARC.NarrowSurfaceType";
      CONFIG.RegionBehavior.typeIcons ??= {};
      CONFIG.RegionBehavior.typeIcons[NARROW_BEHAVIOR] = "fa-solid fa-person-falling";
    }
    registerBalancingStatus();
  });
  registerMovementCostModifier(balanceCost);

  Hooks.on("renderChatMessageHTML", (message, html) => {
    for (const button of html.querySelectorAll?.(`[${RECHECK_BUTTON}]`) ?? []) {
      const actor = fromUuidSync(button.getAttribute(RECHECK_BUTTON));
      if (!actor?.isOwner) { button.remove(); continue; }
      const tokenUuid = button.dataset.token;
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        if (button.disabled) return;
        button.disabled = true;
        const tokenDoc = tokenUuid ? fromUuidSync(tokenUuid) : getActorToken(actor)?.document ?? null;
        await recheckFromCard(actor, tokenDoc);
        button.disabled = false;
      });
    }
  });
}
