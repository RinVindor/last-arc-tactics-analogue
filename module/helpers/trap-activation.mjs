/**
 * Activate Trap (Chapter 10, "Reactions"): "If an enemy moves into or
 * out of a square containing a trap you can activate, you may trigger it
 * in place of a counterattack."
 *
 * Where a trap is: on the square(s) of the token that holds it. A trap
 * is a Gear item (category "trap") on an actor, as
 * macros/create-traps-hazards.js already suggests (a GM-owned NPC works
 * well as a trap holder), so placing that actor's token, which can be
 * hidden, marks the trapped squares. Whoever owns the holder can
 * activate its traps, and the activation is the holder's counterattack
 * for the turn (helpers/counterattacks.mjs).
 *
 * Who counts as an enemy: a Friendly holder's traps are for Hostile
 * creatures and a Hostile holder's are for Friendly ones. A Neutral or
 * Secret holder (the usual hidden trap) treats every other creature as
 * fair game.
 *
 * What triggers it: the same voluntary moves that can provoke a
 * counterattack, on the moving creature's own turn, comparing the square
 * it started in with the one it ended in (not every square along the
 * path). The chat card offers each of the holder's traps; its button
 * targets the mover and opens the trap's usual Trigger dialog.
 */

import { canCounterattack, spendCounterattack, currentTurnKey, COUNTERATTACK_PROMPTS_SETTING } from "./counterattacks.mjs";
import { sideOf, areEnemies, SIDE } from "./sides.mjs";

const SYSTEM_ID = "last-arc-tactics-analogue";
const CARD_FLAG = "trapActivationPrompt";

const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));

/** An actor's activatable traps (hazards aren't "a trap you can activate"). */
export function trapsOf(actor) {
  return actor?.items?.filter(i => i.type === "gear" && i.system.category === "trap") ?? [];
}

/** The grid squares a token occupies, as [col, row] keys. */
function squaresOf({ x, y, width, height }) {
  const size = canvas.grid.size;
  const col = Math.round(x / size);
  const row = Math.round(y / size);
  const keys = new Set();
  for (let c = 0; c < Math.max(1, Math.round(width)); c++) {
    for (let r = 0; r < Math.max(1, Math.round(height)); r++) keys.add(`${col + c},${row + r}`);
  }
  return keys;
}

const overlaps = (a, b) => [...a].some(k => b.has(k));

/** Whether the holder's traps are meant for this creature. */
function isTrapEnemy(holderDoc, moverDoc) {
  if (holderDoc.id === moverDoc.id || holderDoc.actor === moverDoc.actor) return false;
  // A trap set by someone on no side (Neutral) catches anyone.
  if (sideOf(holderDoc) === SIDE.NONE) return true;
  return areEnemies(holderDoc, moverDoc);
}

function promptsEnabled() {
  try { return !!game.settings.get(SYSTEM_ID, COUNTERATTACK_PROMPTS_SETTING); } catch (err) { return true; }
}

/**
 * Trap holders on the scene whose squares the mover entered or left.
 * @param {TokenDocument} moverDoc
 * @param {{x, y, width, height}} from  Where the move started.
 * @returns {Array<{holder: TokenDocument, entered: boolean}>}
 */
export function trapsCrossed(moverDoc, from) {
  const before = squaresOf(from);
  const after = squaresOf(moverDoc);
  const crossed = [];
  for (const holder of canvas.scene?.tokens ?? []) {
    if (!holder.actor || !trapsOf(holder.actor).length || !isTrapEnemy(holder, moverDoc)) continue;
    const trapped = squaresOf(holder);
    const wasIn = overlaps(before, trapped);
    const isIn = overlaps(after, trapped);
    if (wasIn !== isIn) crossed.push({ holder, entered: isIn });
  }
  return crossed;
}

/**
 * Post the chat card offering each holder's traps against the mover.
 * Only holders that still have a counterattack this turn are offered.
 */
async function promptTrapActivation(moverDoc, crossed) {
  const offers = crossed.filter(c => canCounterattack(c.holder.actor));
  if (!offers.length) return null;
  const lines = offers.map(c => `<div class="attack-note">${i18n(c.entered ? "LASTARC.TrapActivationEntered" : "LASTARC.TrapActivationLeft", {
    name: escape(moverDoc.name), holder: escape(c.holder.name), traps: trapsOf(c.holder.actor).map(t => escape(t.name)).join(", ")
  })}</div>`);
  return ChatMessage.create({
    speaker: { alias: i18n("LASTARC.TrapActivationTitle") },
    // Hidden traps stay hidden: the card goes to the GM and the holders' owners.
    whisper: game.users.filter(u => u.isGM || offers.some(c => c.holder.actor?.testUserPermission(u, "OWNER"))).map(u => u.id),
    content: `<div class="last-arc-attack"><strong>${i18n("LASTARC.TrapActivationTitle")}</strong>${lines.join("")}</div>`,
    flags: { [SYSTEM_ID]: { [CARD_FLAG]: {
      key: currentTurnKey(),
      moverUuid: moverDoc.uuid,
      holderUuids: offers.map(c => c.holder.uuid)
    } } }
  });
}

/** Pick one of the holder's traps (when it has more than one). */
async function chooseTrap(actor, targetName) {
  const traps = trapsOf(actor);
  if (!traps.length) {
    ui.notifications?.warn(i18n("LASTARC.TrapActivationNoTraps", { name: actor.name }));
    return null;
  }
  if (traps.length === 1) return traps[0];
  const index = await foundry.applications.api.DialogV2.wait({
    window: { title: i18n("LASTARC.TrapActivationChooseTitle", { name: actor.name }) },
    content: `<p>${i18n("LASTARC.TrapActivationChoose", { target: escape(targetName ?? "?") })}</p>`,
    rejectClose: false,
    buttons: traps.map((t, i) => ({ action: `trap${i}`, label: t.name, callback: () => i }))
  });
  return typeof index === "number" ? traps[index] : null;
}

/** Trigger the chosen trap against the current targets, counted as the holder's counterattack. */
async function activate(actor, trap) {
  // Cancelling the Trigger dialog spends nothing.
  if (!(await trap.trigger())) return false;
  await spendCounterattack(actor);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><div class="attack-note">${i18n("LASTARC.TrapActivationUsed", { name: actor.name, trap: escape(trap.name) })}</div></div>`
  });
  return true;
}

/**
 * The Activate Trap action card's Use button: trigger one of the actor's
 * traps against the current target, in place of a counterattack.
 * @returns {Promise<boolean>} Whether a trap was triggered.
 */
export async function activateTrapCurrentTarget(actor) {
  if (!canCounterattack(actor, { warn: true })) return false;
  if (!game.user.targets.size) {
    ui.notifications?.warn(i18n("LASTARC.TrapNoTargets"));
    return false;
  }
  const trap = await chooseTrap(actor, Array.from(game.user.targets)[0]?.name);
  if (!trap) return false;
  return activate(actor, trap);
}

/** The chat button: target the mover, pick a trap and trigger it. */
async function startActivation(holderDoc, moverDoc) {
  const actor = holderDoc.actor;
  if (!actor || !canCounterattack(actor, { warn: true })) return;
  const trap = await chooseTrap(actor, moverDoc.name);
  if (!trap) return;
  moverDoc.object?.setTarget(true, { releaseOthers: true, groupSelection: false });
  await activate(actor, trap);
}

export function registerTrapActivationHooks() {
  Hooks.on("preUpdateToken", (tokenDoc, changes, options) => {
    if (!("x" in changes) && !("y" in changes)) return;
    if (!game.combat?.started) return;
    options.lastArcTrapFrom = { x: tokenDoc.x, y: tokenDoc.y, width: tokenDoc.width, height: tokenDoc.height };
  });

  Hooks.on("updateToken", async (tokenDoc, changes, options, userId) => {
    const from = options.lastArcTrapFrom;
    if (userId !== game.user.id || !from || !canvas?.ready || tokenDoc.parent !== canvas.scene) return;
    if (options.lastArcForced || !promptsEnabled() || !currentTurnKey()) return;
    // Teleporting isn't moving into or out of a square (options.teleport is
    // deprecated in v14, so read the movement action instead).
    const moved = options.movement?.[tokenDoc.id];
    const waypoints = moved?.waypoints ?? moved?.pending?.waypoints ?? [];
    if (waypoints.length && waypoints.every(w => CONFIG.Token?.movement?.actions?.[w.action]?.teleport)) return;
    const actor = tokenDoc.actor;
    if (!actor || actor.type === "vehicle") return;
    // Same rule as counterattacks: only a creature's own move on its own
    // turn counts; anything else is taken to be forced movement.
    const combatant = game.combat?.combatant;
    if (!combatant || (combatant.tokenId !== tokenDoc.id && combatant.actor !== actor)) return;
    const crossed = trapsCrossed(tokenDoc, from);
    if (crossed.length) await promptTrapActivation(tokenDoc, crossed);
  });

  Hooks.on("renderChatMessageHTML", (message, html) => {
    const data = message.getFlag(SYSTEM_ID, CARD_FLAG);
    if (!data || data.key !== currentTurnKey()) return;
    const moverDoc = fromUuidSync(data.moverUuid);
    if (!moverDoc) return;
    const content = html.querySelector?.(".message-content") ?? html;
    for (const uuid of data.holderUuids ?? []) {
      const holderDoc = fromUuidSync(uuid);
      if (!holderDoc?.actor?.isOwner) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "last-arc-reroll-button last-arc-counterattack-button";
      button.textContent = i18n("LASTARC.TrapActivationButton", { name: holderDoc.name });
      if (!canCounterattack(holderDoc.actor)) button.disabled = true;
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        if (button.disabled) return;
        button.disabled = true;
        await startActivation(holderDoc, moverDoc);
      });
      content?.appendChild?.(button);
    }
  });
}
