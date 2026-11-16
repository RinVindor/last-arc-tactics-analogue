/**
 * Pinned under a falling object (Falling Debris, Chapter 14, p.244).
 *
 * "If an object beats a creature's Ref Defence and is two or more size
 * categories larger than the creature, they are knocked prone and cannot
 * move until they or another creature succeed on a Str check to lift
 * it. The required Str DC to lift a fallen object is listed alongside
 * its size": Medium 5, Large 10, Huge 15, Gargantuan 20, Colossal 25.
 *
 * The Falling Object hazards (macros/create-traps-hazards.js) carry their
 * size in the name, "Falling Object (Huge)". On a hit against a creature
 * two sizes smaller, the creature is knocked prone and gets a "Pinned
 * under..." effect (speed 0) with a Lift button on the card. Whoever
 * clicks it rolls Str with their selected token (or the pinned creature).
 */

import { LAST_ARC } from "./config.mjs";
import { sizeIndex } from "./riding.mjs";

const SYS = "last-arc-tactics-analogue";
const PINNED_FLAG = "fallenObject";
const LIFT_BUTTON = "data-last-arc-lift";
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));

/** Str DC to lift a fallen object, by size. */
export const LIFT_DC = { medium: 5, large: 10, huge: 15, gargantuan: 20, colossal: 25 };

/** The size key in a falling object's name ("Falling Object (Huge)"), or null. */
export function fallingObjectSize(item) {
  const name = String(item?.name ?? "");
  if (!/falling object|falling debris/i.test(name)) return null;
  const keys = Object.keys(LAST_ARC.sizes);
  return keys.find(k => new RegExp(`\\b${k}\\b`, "i").test(name)) ?? null;
}

/** The pinned creature's effect, or null. */
export function fallenObjectEffect(actor) {
  return actor?.effects?.find(e => e.getFlag?.(SYS, PINNED_FLAG)) ?? null;
}

/**
 * After a falling object hits: pin a creature two or more sizes smaller.
 * @returns {Promise<string[]>} notes for the card (HTML)
 */
export async function pinUnderObject(item, actor) {
  const size = fallingObjectSize(item);
  if (!size || !actor) return [];
  const keys = Object.keys(LAST_ARC.sizes);
  if (keys.indexOf(size) < sizeIndex(actor) + 2) return [];
  const dc = LIFT_DC[size] ?? 0;
  if (!actor.isOwner) return [i18n("LASTARC.SpellConditionNoPermission", { name: escape(actor.name) })];
  if (!actor.statuses?.has("prone")) await actor.toggleStatusEffect("prone", { active: true });
  const OVERRIDE = CONST.ACTIVE_EFFECT_MODES?.OVERRIDE ?? 5;
  const old = fallenObjectEffect(actor);
  if (old) await old.delete();
  await actor.createEmbeddedDocuments("ActiveEffect", [{
    name: i18n("LASTARC.PinnedUnderObject", { object: item.name }),
    img: "icons/svg/falling.svg",
    changes: ["land", "burrow", "climb", "fly", "swim"].map(k => ({ key: `system.speed.${k}`, mode: OVERRIDE, value: "0" })),
    flags: { [SYS]: { [PINNED_FLAG]: { dc, object: item.name } } }
  }]);
  return [
    i18n("LASTARC.PinnedUnderObjectNote", { name: escape(actor.name), dc }),
    `<button type="button" class="last-arc-reroll-button" ${LIFT_BUTTON}="${actor.uuid}">${i18n("LASTARC.LiftButton", { dc })}</button>`
  ];
}

/** Lift the object: a Str check by the clicking user's selected creature (or the pinned one). */
async function liftFromCard(pinned) {
  const effect = fallenObjectEffect(pinned);
  if (!effect) {
    ui.notifications?.info(i18n("LASTARC.LiftNotPinned", { name: pinned.name }));
    return;
  }
  const lifter = canvas?.tokens?.controlled?.find(t => t.actor?.isOwner && t.actor !== pinned)?.actor ?? (pinned.isOwner ? pinned : null);
  if (!lifter) {
    ui.notifications?.warn(i18n("LASTARC.LiftNoLifter"));
    return;
  }
  const { dc } = effect.getFlag(SYS, PINNED_FLAG);
  const roll = await lifter.rollAttribute("str");
  const total = roll?.total;
  if (!Number.isFinite(total)) return;
  const ok = total >= dc;
  // Through the GM when the lifter doesn't own the pinned creature.
  if (ok) await pinned.applyDispel({ effectIds: [effect.id], statuses: [] });
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: lifter }),
    content: `<div class="last-arc-attack"><div class="attack-note">${i18n(ok ? "LASTARC.LiftSuccess" : "LASTARC.LiftFail", {
      name: escape(lifter.name), pinned: escape(pinned.name), total, dc })}</div></div>`
  });
}

export function registerFallingObjectHooks() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    for (const button of html.querySelectorAll?.(`[${LIFT_BUTTON}]`) ?? []) {
      const pinned = fromUuidSync(button.getAttribute(LIFT_BUTTON));
      if (!pinned) { button.remove(); continue; }
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        if (button.disabled) return;
        button.disabled = true;
        await liftFromCard(pinned);
        button.disabled = false;
      });
    }
  });
}
