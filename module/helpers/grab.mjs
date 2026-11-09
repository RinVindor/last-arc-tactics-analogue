/**
 * Grab (Chapter 10, p.161-162): "Multiple characters can grab a single
 * target... These penalties stack for each creature grabbing the target.
 * As a primary action, a creature can break free from a number of grabs
 * equal to their Str modifier (minimum 1), or Agi (with the Agile
 * Manoeuvres technick)."
 *
 * Each successful Grab records its grabber on the target (flag
 * `grabbedBy`). The Grabbed status gives the first grabber's penalties;
 * LastArcActor's derived data adds -2 to the same weapon skills for every
 * other grabber. The grab card gets a Break Free button for the grabbed
 * creature's owner, and a "Break Free" action item does the same.
 */

import { LAST_ARC } from "./config.mjs";
import { hasFeature } from "./gear-rules.mjs";
import { wielderSize } from "./weapon-size.mjs";

const FLAG = "grabbedBy";
const CARD_FLAG = "grabCard";
const SIZES = Object.keys(LAST_ARC.sizes);
const i18n = (key, data) => data ? game.i18n.format(key, data) : game.i18n.localize(key);

/** The weapon skills the Grabbed status penalises (unarmed and light weapons are exempt). */
export const GRAB_STACK_SKILLS = ["oneHanded", "twoHanded", "ranged"];

/** Who is grabbing this actor, while it is Grabbed. */
export function grabbers(actor) {
  if (!actor?.statuses?.has("grabbed")) return [];
  const list = actor.getFlag?.(game.system.id, FLAG);
  return Array.isArray(list) ? list : [];
}

/** How many creatures are grabbing this actor (at least 1 while Grabbed). */
export function grabberCount(actor) {
  if (!actor?.statuses?.has("grabbed")) return 0;
  return Math.max(1, grabbers(actor).length);
}

/**
 * "You may only attempt to grab a single creature up to one size
 * category larger than you." Returns a refusal reason, or null.
 */
export function grabRefusedReason(grabber, target) {
  if (!grabber || !target) return null;
  const diff = SIZES.indexOf(wielderSize(target)) - SIZES.indexOf(wielderSize(grabber));
  return diff > 1 ? i18n("LASTARC.GrabTooLarge", { name: grabber.name, target: target.name }) : null;
}

/** A successful Grab: add the grabber to the target's list and post the Break Free card. */
export async function recordGrab(target, grabber) {
  const already = target.statuses?.has("grabbed");
  const list = already ? grabbers(target).filter(g => g.uuid !== grabber.uuid) : [];
  list.push({ uuid: grabber.uuid, name: grabber.name });
  if (!already) {
    const applied = await target.toggleStatusEffect("grabbed", { active: true });
    // Immune (incorporeal), or no GM to relay through: nothing to record.
    if (!applied && !target.statuses?.has("grabbed")) return;
  }
  await target.setFlag(game.system.id, FLAG, list);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: grabber }),
    content: `<div class="last-arc-attack"><div class="attack-note">${
      i18n(list.length > 1 ? "LASTARC.GrabStacked" : "LASTARC.GrabRecorded", { name: grabber.name, target: target.name, count: list.length, penalty: -2 * list.length })
    }</div></div>`,
    flags: { [game.system.id]: { [CARD_FLAG]: { targetUuid: target.uuid } } }
  });
}

/** How many grabs this actor can break with one action. */
export function breakFreeCount(actor) {
  const str = actor.system.attributes?.str?.mod ?? 0;
  const agi = hasFeature(actor, "Agile Manoeuvres") ? (actor.system.attributes?.agi?.mod ?? 0) : -Infinity;
  return Math.max(1, str, agi);
}

/** Ask which grabs to break when the actor can't break them all. */
async function pickGrabs(list, count) {
  const rows = list.map((g, i) => `<label style="display:block"><input type="checkbox" name="g${i}" ${i < count ? "checked" : ""}> ${foundry.utils.escapeHTML(g.name ?? "?")}</label>`).join("");
  try {
    const picked = await foundry.applications.api.DialogV2.prompt({
      window: { title: i18n("LASTARC.BreakFree") },
      content: `<p>${i18n("LASTARC.BreakFreePick", { count })}</p>${rows}`,
      ok: { label: i18n("LASTARC.BreakFree"), callback: (evt, button) => list.filter((g, i) => button.form.elements[`g${i}`]?.checked) }
    });
    if (!picked) return null;
    if (picked.length > count) {
      ui.notifications?.warn(i18n("LASTARC.BreakFreeTooMany", { count }));
      return null;
    }
    return picked;
  } catch (err) {
    return null;
  }
}

/**
 * Break Free: a primary action that ends up to breakFreeCount grabs.
 * @param {Actor} actor  The grabbed creature.
 * @param {object} [options]
 * @param {boolean} [options.actionSpent]  The action was already spent (the Break Free action item).
 */
export async function breakFree(actor, { actionSpent = false } = {}) {
  if (!actor?.isOwner) return false;
  if (!actor.statuses?.has("grabbed")) {
    ui.notifications?.warn(i18n("LASTARC.BreakFreeNotGrabbed", { name: actor.name }));
    return false;
  }
  const list = grabbers(actor);
  const count = breakFreeCount(actor);
  let broken = list;
  if (list.length > count) {
    broken = await pickGrabs(list, count);
    if (!broken?.length) return false;
  }
  if (!actionSpent && !(await actor.spendAction("primary"))) {
    ui.notifications?.warn(i18n("LASTARC.NoActionAvailable", { name: i18n("LASTARC.BreakFree"), category: i18n(LAST_ARC.actionCategories.primary) }));
    return false;
  }
  const left = list.filter(g => !broken.includes(g));
  if (left.length) {
    await actor.setFlag(game.system.id, FLAG, left);
  } else {
    await actor.unsetFlag(game.system.id, FLAG);
    await actor.toggleStatusEffect("grabbed", { active: false });
  }
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${i18n("LASTARC.BreakFree")}</strong><div class="attack-note">${
      i18n(left.length ? "LASTARC.BreakFreeSome" : "LASTARC.BreakFreeAll", { name: actor.name, broken: broken.map(g => g.name).join(", ") || "?", left: left.length })
    }</div></div>`
  });
  return true;
}

/** Break Free buttons on grab cards, for the grabbed creature's owner. */
export function registerGrabHooks() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const data = message.getFlag(game.system.id, CARD_FLAG);
    if (!data?.targetUuid) return;
    const target = fromUuidSync(data.targetUuid);
    if (!target?.isOwner || !target.statuses?.has("grabbed")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "last-arc-reroll-button";
    button.textContent = i18n("LASTARC.BreakFreeButton", { name: target.name, count: breakFreeCount(target) });
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      if (!(await breakFree(target))) button.disabled = false;
    });
    const content = html.querySelector?.(".message-content") ?? html;
    content?.appendChild?.(button);
  });
}

/* -------------------------------------------- */
/*  Drag                                         */
/* -------------------------------------------- */

const SIZE_ORDER = () => Object.keys(LAST_ARC.sizes);

/**
 * Drag (p.163): how far the dragger may move with the target, by the
 * target's size against theirs. "1 size larger than you: 1 square, same
 * size: 1/2 your base speed, 1 size smaller than you: 3/4 your base
 * speed, 2 sizes smaller than you or more: your full base speed."
 */
export function dragSquares(dragger, target) {
  const order = SIZE_ORDER();
  const diff = order.indexOf(wielderSize(target)) - order.indexOf(wielderSize(dragger));
  const speed = Number(dragger.system?.speed?.land) || 0;
  if (diff > 1) return 0;
  if (diff === 1) return 1;
  if (diff === 0) return Math.floor(speed / 2);
  if (diff === -1) return Math.floor(speed * 3 / 4);
  return speed;
}

/** Why the actor can't drag the target, or null. */
export function dragRefusedReason(dragger, target) {
  if (!target || target === dragger) return i18n("LASTARC.DragNoTarget");
  if (!grabbers(target).some(g => g.uuid === dragger.uuid)) return i18n("LASTARC.DragNotGrabbed", { name: target.name });
  // Petrify: can't be moved by any forced movement.
  if (target.statuses?.has("petrified")) return i18n("LASTARC.PetrifyNoMove", { name: target.name });
  if (dragSquares(dragger, target) <= 0) return i18n("LASTARC.DragTooLarge", { name: target.name });
  return null;
}

/** A Str check for Drag: modifier, misc, Break Gauge and injury penalties. */
function strCheckBonus(actor) {
  const str = actor.system?.attributes?.str;
  return (str?.mod ?? 0) + (str?.misc ?? 0) + (actor.system?.breakGauge?.penalty ?? 0) + (actor.system?.injuries?.checkPenalty?.str ?? 0);
}

/** Drag, after the secondary action is spent: opposed Str checks. */
export async function drag(dragger, targetToken) {
  const target = targetToken.actor;
  const mine = await new Roll("1d20 + @mod", { mod: strCheckBonus(dragger) }).evaluate();
  const theirs = await new Roll("1d20 + @mod", { mod: strCheckBonus(target) }).evaluate();
  const success = mine.total > theirs.total;
  const squares = dragSquares(dragger, target);
  await mine.toMessage({
    speaker: ChatMessage.getSpeaker({ actor: dragger }),
    flavor: `<div class="last-arc-attack"><strong>${i18n("LASTARC.Drag")}</strong> — Str<div class="attack-target">${i18n("LASTARC.DragVs", { name: targetToken.name, total: theirs.total })}</div>`
      + `<div class="attack-outcome outcome-${success ? "hit" : "miss"}">${i18n(success ? "LASTARC.DragSuccess" : "LASTARC.DragFail", { name: dragger.name, target: targetToken.name, squares })}</div></div>`
  });
  await theirs.toMessage({ speaker: ChatMessage.getSpeaker({ actor: target }), flavor: i18n("LASTARC.OpposedRollFrom", { name: targetToken.name }) });
  return success;
}
