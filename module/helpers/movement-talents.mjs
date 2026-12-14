/**
 * Talents, technicks and skill actions that move a creature, built on the
 * movement budget (helpers/movement.mjs) and paths (helpers/movement-paths.mjs):
 *
 *  - Waltz (Bard): "As a minor action, during the same turn you make a
 *    Perform Dance check, you may move up to half your speed."
 *  - Blitz (Champion): "Once per encounter, as a free action, you may
 *    move up to your speed."
 *  - Rolling Flurry: "When you make a Perform Dance check; until the
 *    start of your next turn, your combos allow you to move up to 2
 *    squares before making the additional attack. This does not provoke."
 *  - Volte: "Whenever you successfully parry a melee attack, you may
 *    immediately move up to 2 squares" (a note on the parry).
 *  - No Escape: "Once per turn, as a reaction, you may move up to your
 *    speed towards a creature that moved out of one of your threatened
 *    squares, ending in an adjacent square if possible."
 *  - Beat Rush: "move up to your speed towards the opponent, making a
 *    counterattack against them at the end of your movement" (the
 *    counterattack was already offered by helpers/guard-talents.mjs).
 *  - Accomplice, Conspirator, Fallback: a reaction disengage. Accomplice
 *    "may not be used during your turn"; Accomplice and Fallback are once
 *    per turn.
 *  - Fleche: "deal half damage with a successful attack roll to move your
 *    target into your square and vice versa, provided they are no more
 *    than 1 size category larger than you... Neither you nor the target
 *    provoke counterattacks while moving this way."
 *  - Acrobatic Strike (technick): "+2 bonus to any melee attacks made
 *    against a target that you successfully juked past in the current turn."
 *  - Strafe: "As a minor action, you may treat each diagonal movement as
 *    1 square (instead of 2) until the start of your next turn. You may
 *    not use this talent when wearing heavy armour."
 *  - Strafing Fire: "When a ranged attack you made with a bow or crossbow
 *    misses, you may immediately move up to your speed and make a free
 *    ranged attack against a different target. You may do this a number
 *    of times per encounter equal to your Agi modifier."
 *  - Pinning Shot: with a bow or crossbow, a hit on a single target may
 *    deal no damage and instead leave it flat-footed at speed 0 until it
 *    spends a primary action. Not with areas, against hover, or against a
 *    target 2+ sizes larger.
 *  - Sneaking while moving (Stealth, p.74): "Moving more than half your
 *    base speed in a single turn imposes a -5 penalty to your Stealth
 *    check. Moving more than your base speed imposes a -10 penalty."
 *    Swift Stealth and Dark Stalker take away the -5; both together take
 *    away the -10 too ("may now sprint while sneaking").
 *  - Increase Speed (Ride, trained only, p.73): once per turn, a minor
 *    action and a DC 20 Ride check (no Take 10): +2 to the mount's speed
 *    until the start of your next turn, +2 more per 5 over the DC. A
 *    failure moves the mount -1 step on the Break Gauge; failing by 10 or
 *    more throws the rider off, prone, with falling damage.
 */

import {
  movementTurnKey, isOwnTurn, referenceSpeed, grantMovement, startMovementMode, gridUnit, movementChat,
  registerMovementCostModifier, registerActionSpentHandler
} from "./movement.mjs";
import { movementPositions, ghostAt, tokensAt, canEndIn } from "./movement-paths.mjs";
import { withCollaborator } from "./combined-hits.mjs";
import { jukedPastThisTurn } from "./movement-rules.mjs";
import { placeToken, wallBetween, centreOf, insideScene, fallButton, nearestFreeSquare } from "./forced-movement.mjs";
import { findThreateningTokens, getActorToken } from "./threat.mjs";
import { hasTalent, talentUsesSpent, spendTalentUse, isBowOrCrossbow } from "./talents.mjs";
import { hasFeature, hasRaceTrait } from "./gear-rules.mjs";
import { sizeIndex, ridingMount, rideTokens } from "./riding.mjs";
import { hasAdditionalTrait } from "./additional-traits.mjs";
import { onTarget } from "./talent-marks.mjs";
import { fleeSquares } from "./class-features.mjs";
import { offerRepellingShot } from "./bow-talents.mjs";
import { runAsGM } from "./summoning.mjs";
import { LAST_ARC } from "./config.mjs";

const SYS = "last-arc-tactics-analogue";
const NON_PROVOKING_FLAG = "nonProvokingSquares";
const DANCED_FLAG = "dancedTurn";
const STRAFE_FLAG = "strafing";
const APPROACH_FLAG = "approachOffer";
const STRAFING_FIRE_FLAG = "strafingFireOffer";
const PINNING_FLAG = "pinningShotOffer";
const PINNED_FLAG = "pinnedBy";
const FLECHE_FLAG = "flecheOffer";
const INCREASE_SPEED_FLAG = "increaseSpeed";
const EPSILON = 1e-6;

const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));
const gridSize = () => canvas?.grid?.size || 100;

/* -------------------------------------------- */
/*  Shared helpers                               */
/* -------------------------------------------- */

/** Whether it's this actor's own turn in a running combat. */
function ownTurn(actor) {
  const token = getActorToken(actor);
  return !!token && isOwnTurn(token.document, actor);
}

async function addNonProvoking(actor, squares) {
  if (!actor?.isOwner || !(squares > 0)) return;
  await actor.setFlag(SYS, NON_PROVOKING_FLAG, (actor.getFlag(SYS, NON_PROVOKING_FLAG) ?? 0) + squares);
}

async function spendOrWarn(actor, category, name) {
  if (await actor.spendAction(category)) return true;
  ui.notifications?.warn(i18n("LASTARC.NoActionAvailable", { name, category: i18n(LAST_ARC.actionCategories[category] ?? category) }));
  return false;
}

/** Once per turn: false (after a warning) if it's already been used this turn. */
function freeThisTurn(actor, flag, name) {
  const key = movementTurnKey();
  if (!key || actor.getFlag(SYS, flag) !== key) return true;
  ui.notifications?.warn(i18n("LASTARC.TalentOncePerTurn", { talent: name, name: actor.name }));
  return false;
}

/** Mark a once-per-turn use as used this turn. */
async function markTurn(actor, flag) {
  const key = movementTurnKey();
  if (key) await actor.setFlag(SYS, flag, key);
}

function heavyArmour(actor) {
  return !!actor?.items?.some(i => i.type === "armor" && i.system.equipped && i.system.category === "heavy");
}

/** Add a button to a chat card for whoever may press it. */
function addButton(html, label, onClick) {
  const content = html.querySelector?.(".message-content") ?? html;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "last-arc-reroll-button";
  button.textContent = label;
  button.addEventListener("click", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    await onClick();
  });
  content?.appendChild?.(button);
}

/** Mark a card's offer done and add a note to it. */
async function closeCard(message, flag, note) {
  await message.update({
    [`flags.${SYS}.${flag}.done`]: true,
    content: note ? message.content.replace(/<\/div>\s*$/, `<div class="attack-note">${note}</div></div>`) : message.content
  });
}

/* -------------------------------------------- */
/*  Moving toward a creature                     */
/* -------------------------------------------- */

/** Squares between two top-left positions, measured by the grid. */
function measureSquares(a, b) {
  if (canvas?.grid?.measurePath && !canvas.grid.isGridless) {
    return (canvas.grid.measurePath([centreOf(a), centreOf(b)]).distance ?? 0) / gridUnit();
  }
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) / gridSize();
}

function overlapsDoc(position, doc) {
  const size = gridSize();
  return position.x < doc.x + doc.width * size && doc.x < position.x + (position.width ?? 1) * size
    && position.y < doc.y + doc.height * size && doc.y < position.y + (position.height ?? 1) * size;
}

function freeFor(moverDoc, position, ignore = []) {
  if (!insideScene(position)) return false;
  return !tokensAt(moverDoc, position, { ignore }).some(t => !canEndIn(t));
}

/**
 * Where a creature moving up to `squares` toward another ends up: the
 * nearest free square next to it within reach, or as far along the
 * straight path toward it as it can get.
 * @returns {{position: {x, y}, adjacent: boolean, squares: number}|null}  null when it can't get any closer
 */
export function approachDestination(moverDoc, targetDoc, squares) {
  const size = gridSize();
  const mw = moverDoc.width ?? 1, mh = moverDoc.height ?? 1;
  const tw = targetDoc.width ?? 1, th = targetDoc.height ?? 1;
  const from = { x: moverDoc.x, y: moverDoc.y, width: mw, height: mh };
  const ignore = [targetDoc.id];
  // Already next to it.
  const gapX = Math.max(targetDoc.x - (from.x + mw * size), from.x - (targetDoc.x + tw * size), 0);
  const gapY = Math.max(targetDoc.y - (from.y + mh * size), from.y - (targetDoc.y + th * size), 0);
  if (gapX < 1 && gapY < 1) return null;

  let best = null;
  for (let gx = -mw; gx <= tw; gx++) {
    for (let gy = -mh; gy <= th; gy++) {
      if (gx > -mw && gx < tw && gy > -mh && gy < th) continue;
      const p = { x: targetDoc.x + gx * size, y: targetDoc.y + gy * size, width: mw, height: mh };
      const cost = measureSquares(from, p);
      if (cost > squares + EPSILON || (best && cost >= best.squares)) continue;
      if (!freeFor(moverDoc, p, ignore) || wallBetween(centreOf(from), centreOf(p))) continue;
      best = { position: { x: p.x, y: p.y }, adjacent: true, squares: cost };
    }
  }
  if (best) return best;

  // Out of reach: go as far as possible straight toward it.
  const grid = canvas?.grid;
  if (!grid?.getDirectPath || !grid.getOffset || !grid.getTopLeftPoint) return null;
  const offsets = grid.getDirectPath([grid.getOffset(centreOf(from)), grid.getOffset(centreOf(targetDoc))]);
  let last = null;
  for (const offset of offsets.slice(1)) {
    const point = grid.getTopLeftPoint(offset);
    const p = { x: point.x, y: point.y, width: mw, height: mh };
    if (overlapsDoc(p, targetDoc)) break;
    const cost = measureSquares(from, p);
    if (cost > squares + EPSILON || wallBetween(centreOf(from), centreOf(p))) break;
    if (freeFor(moverDoc, p, ignore)) last = { position: { x: p.x, y: p.y }, adjacent: false, squares: cost };
  }
  return last;
}

/** Move a creature's token toward another (a reaction move: no budget, no counterattacks). */
async function approach(moverDoc, targetDoc, squares, requester) {
  const dest = approachDestination(moverDoc, targetDoc, squares);
  if (!dest) return i18n("LASTARC.ApproachAlready", { name: escape(moverDoc.name), target: escape(targetDoc.name) });
  if (moverDoc.isOwner) await moverDoc.update(dest.position, { lastArcFreeMove: true });
  else await placeToken(moverDoc, dest.position, requester);
  return i18n(dest.adjacent ? "LASTARC.ApproachDone" : "LASTARC.ApproachPartway", {
    name: escape(moverDoc.name), target: escape(targetDoc.name), squares: Math.round(dest.squares * 10) / 10
  });
}

/**
 * Offer a "close in" move toward a creature on a chat card.
 * @param {Actor} actor  The one moving.
 * @param {Actor|Token|TokenDocument} target
 * @param {object} options  talent, squares, reaction (spend a reaction), perTurn (once-per-turn flag), note
 */
export async function offerApproach(actor, target, { talent, squares, reaction = false, perTurn = null, note = "" } = {}) {
  const mover = getActorToken(actor);
  // A Token, a TokenDocument (its Token on the canvas) or an Actor (its token).
  const targetToken = target?.documentName === "Token" ? target.object
    : (target?.document?.documentName === "Token" ? target : getActorToken(target?.actor ?? target));
  if (!mover || !targetToken || !(squares > 0)) return null;
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${escape(talent)}</strong><div class="attack-note">${note || i18n("LASTARC.ApproachOffer", {
      name: escape(actor.name), target: escape(targetToken.name), squares })}</div></div>`,
    flags: { [SYS]: { [APPROACH_FLAG]: {
      moverUuid: mover.document.uuid, targetUuid: targetToken.document.uuid, squares, talent, reaction, perTurn, done: false
    } } }
  });
}

async function approachFromCard(message) {
  const data = message.getFlag(SYS, APPROACH_FLAG);
  const moverDoc = data ? fromUuidSync(data.moverUuid) : null;
  const targetDoc = data ? fromUuidSync(data.targetUuid) : null;
  const actor = moverDoc?.actor;
  if (!actor?.isOwner || !targetDoc || data.done) return;
  if (data.perTurn && !freeThisTurn(actor, data.perTurn, data.talent)) return;
  if (data.reaction && !(await actor.spendAction("reaction"))) return;
  if (data.perTurn) await markTurn(actor, data.perTurn);
  const note = await approach(moverDoc, targetDoc, data.squares, actor);
  await closeCard(message, APPROACH_FLAG, note);
}

/**
 * No Escape: when a creature moves out of the squares threatened by a
 * creature with the talent (and doesn't end the move still threatened by
 * it), that creature is offered the chase.
 */
async function offerNoEscape(tokenDoc, movement) {
  const positions = movementPositions(tokenDoc, movement);
  if (positions.length < 2) return;
  const stillThreatening = new Set(findThreateningTokens(ghostAt(tokenDoc, positions[positions.length - 1])).map(t => t.token.id));
  const left = new Map();
  for (let i = 0; i < positions.length - 1; i++) {
    if (positions[i + 1].teleport) continue;
    for (const t of findThreateningTokens(ghostAt(tokenDoc, positions[i]))) {
      if (stillThreatening.has(t.token.id) || left.has(t.token.id)) continue;
      left.set(t.token.id, t.token);
    }
  }
  for (const token of left.values()) {
    const actor = token.actor;
    if (!actor || !hasTalent(actor, "No Escape") || actor.statuses?.has("dead")) continue;
    const key = movementTurnKey();
    if (key && actor.getFlag(SYS, "noEscapeTurn") === key) continue;
    await offerApproach(actor, tokenDoc, { talent: "No Escape", squares: referenceSpeed(actor), reaction: true, perTurn: "noEscapeTurn" });
  }
}

/* -------------------------------------------- */
/*  Use buttons                                  */
/* -------------------------------------------- */

/** Called after a Perform check with the Dance method (dice/abilities.mjs). */
export async function markDanced(actor) {
  if (!actor?.isOwner) return;
  await actor.setFlag(SYS, DANCED_FLAG, movementTurnKey() ?? "free");
}

async function useWaltz(item) {
  const actor = item.actor;
  const key = movementTurnKey();
  if (key && actor.getFlag(SYS, DANCED_FLAG) !== key) {
    ui.notifications?.warn(i18n("LASTARC.TalentWaltzNoDance", { name: actor.name }));
    return null;
  }
  if (key && !(await spendOrWarn(actor, "minor", item.name))) return null;
  const squares = Math.floor(referenceSpeed(actor) / 2);
  if (ownTurn(actor)) await grantMovement(actor, squares, { source: item.name });
  return movementChat(actor, item.name, [i18n("LASTARC.TalentWaltz", { name: escape(actor.name), squares })]);
}

async function useBlitz(item) {
  const actor = item.actor;
  if (game.combat?.started && talentUsesSpent(actor, "blitz", "encounter") >= 1) {
    ui.notifications?.warn(i18n("LASTARC.TalentNoUsesLeft", { talent: item.name, name: actor.name }));
    return null;
  }
  if (game.combat?.started) await spendTalentUse(actor, "blitz", "encounter");
  const squares = referenceSpeed(actor);
  if (ownTurn(actor)) await grantMovement(actor, squares, { source: item.name });
  return movementChat(actor, item.name, [i18n("LASTARC.TalentBlitz", { name: escape(actor.name), squares })]);
}

async function useStrafe(item) {
  const actor = item.actor;
  if (heavyArmour(actor)) {
    ui.notifications?.warn(i18n("LASTARC.TalentStrafeHeavy", { name: actor.name }));
    return null;
  }
  const key = movementTurnKey();
  if (key && !(await spendOrWarn(actor, "minor", item.name))) return null;
  await actor.setFlag(SYS, STRAFE_FLAG, key ?? "free");
  return movementChat(actor, item.name, [i18n("LASTARC.TalentStrafe", { name: escape(actor.name) })]);
}

/** Strafe: diagonal steps cost 1 square while it lasts. */
function strafeCost(tokenDoc, action, from, to, cost, { actor, distance }) {
  if (!actor?.getFlag(SYS, STRAFE_FLAG) || heavyArmour(actor)) return undefined;
  if (from?.i === to?.i || from?.j === to?.j) return undefined;
  const unit = gridUnit();
  if (!(distance > unit + EPSILON)) return undefined;
  return cost * unit / distance;
}

/** Accomplice, Conspirator, Fallback: disengage as a reaction. */
function disengageReaction({ oncePerTurnFlag = null, notOnOwnTurn = false } = {}) {
  return async (item) => {
    const actor = item.actor;
    const mine = ownTurn(actor);
    if (notOnOwnTurn && mine) {
      ui.notifications?.warn(i18n("LASTARC.TalentNotOnOwnTurn", { talent: item.name, name: actor.name }));
      return null;
    }
    if (oncePerTurnFlag && !freeThisTurn(actor, oncePerTurnFlag, item.name)) return null;
    if (game.combat?.started && !(await actor.spendAction("reaction"))) return null;
    if (oncePerTurnFlag) await markTurn(actor, oncePerTurnFlag);
    const land = Number(actor.system.speed?.land) || referenceSpeed(actor);
    // Flee (Purloiner): extra squares whenever they disengage.
    const squares = Math.floor(land / 2) + fleeSquares(actor);
    // On your own turn the disengage is paid for like the action
    // (Fallback, when a counterattack hurts you mid-move).
    if (mine) {
      await startMovementMode(actor, "disengage", squares, { noProvoke: true, noThreatenedEntry: true });
      await addNonProvoking(actor, squares);
    }
    const card = await movementChat(actor, item.name, [i18n("LASTARC.TalentDisengageReaction", { name: escape(actor.name), squares })]);
    // Repelling Shot (Shikari): a bow or crossbow shot at the opponent after Fallback.
    if (item.name === "Fallback") {
      const incoming = actor.getFlag(SYS, "incomingAttack");
      const opponent = incoming?.attackerUuid ? fromUuidSync(incoming.attackerUuid) : null;
      await offerRepellingShot(actor, opponent);
    }
    return card;
  };
}

/** Talents with their own Use flow (talents.mjs#useTalent). */
export const MOVEMENT_TALENT_USES = {
  "Waltz": useWaltz,
  "Blitz": useBlitz,
  "Strafe": useStrafe,
  // Collaborator: attack instead of disengaging (helpers/combined-hits.mjs).
  "Accomplice": withCollaborator(disengageReaction({ oncePerTurnFlag: "accompliceTurn", notOnOwnTurn: true })),
  "Conspirator": disengageReaction(),
  "Fallback": disengageReaction({ oncePerTurnFlag: "fallbackTurn" })
};

/* -------------------------------------------- */
/*  Attacks                                      */
/* -------------------------------------------- */

/** Acrobatic Strike: +2 on a melee attack against a creature juked past this turn. */
export function acrobaticStrikeBonus(actor, targetToken) {
  if (!targetToken || !hasFeature(actor, "Acrobatic Strike")) return 0;
  const id = targetToken.document?.id ?? targetToken.id;
  return jukedPastThisTurn(actor).includes(id) ? 2 : 0;
}

/** Volte: a successful parry of a melee attack lets you move 2 squares. */
export async function volteAfterParry(actor, incoming) {
  if (incoming?.ranged || !hasTalent(actor, "Volte")) return null;
  return movementChat(actor, "Volte", [i18n("LASTARC.TalentVolte", { name: escape(actor.name) })]);
}

/** Beat Rush: close in on the attacker after blocking its ranged attack. */
export async function beatRushApproach(actor, attacker) {
  return offerApproach(actor, attacker, { talent: "Beat Rush", squares: referenceSpeed(actor) });
}

function swordOrKnife(weapon) {
  return ["swords", "knives"].includes(weapon?.system?.category) && ["oneHanded", "lightWeapon"].includes(weapon?.system?.skill);
}

/**
 * After a weapon attack: Rolling Flurry, Strafing Fire, Pinning Shot and
 * Fleche (dice/attacks.mjs).
 */
export async function movementTalentsAfterAttack(actor, { weapon, ranged, outcome, results = [], areaAttack = false, charging = false, cleaving = false }) {
  const hit = ["hit", "critical"].includes(outcome);
  const single = results.length === 1 && !areaAttack;
  const target = results[0]?.target ?? null;

  // Rolling Flurry: a combo after a Perform Dance check moves 2 squares first.
  if (outcome === "critical" && !ranged && !charging && !cleaving && actor.getFlag(SYS, DANCED_FLAG) && hasTalent(actor, "Rolling Flurry")) {
    if (ownTurn(actor)) {
      await grantMovement(actor, 2, { source: "Rolling Flurry" });
      await addNonProvoking(actor, 2);
    }
    await movementChat(actor, "Rolling Flurry", [i18n("LASTARC.TalentRollingFlurry", { name: escape(actor.name) })]);
  }

  // Strafing Fire: a missed bow or crossbow shot.
  if (ranged && !hit && !areaAttack && isBowOrCrossbow(weapon) && hasTalent(actor, "Strafing Fire")) {
    const max = Number(actor.system.attributes?.agi?.mod) || 0;
    const left = max - talentUsesSpent(actor, "strafingFire", "encounter");
    if (left > 0) {
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="last-arc-attack"><strong>Strafing Fire</strong><div class="attack-note">${i18n("LASTARC.TalentStrafingFireOffer", { name: escape(actor.name), left })}</div></div>`,
        flags: { [SYS]: { [STRAFING_FIRE_FLAG]: { actorUuid: actor.uuid, done: false } } }
      });
    }
  }

  // Pinning Shot: a bow or crossbow hit on one target.
  const targetActor = target?.actor ?? null;
  if (ranged && hit && single && targetActor && isBowOrCrossbow(weapon) && hasTalent(actor, "Pinning Shot")
    && !hasAdditionalTrait(targetActor, "hover") && sizeIndex(targetActor) < sizeIndex(actor) + 2) {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="last-arc-attack"><strong>Pinning Shot</strong><div class="attack-note">${i18n("LASTARC.TalentPinningShotOffer", { name: escape(targetActor.name) })}</div></div>`,
      flags: { [SYS]: { [PINNING_FLAG]: { actorUuid: actor.uuid, targetUuid: targetActor.uuid, done: false } } }
    });
  }

  // Fleche: a sword or knife hit swaps places with the target.
  const targetDoc = target?.document ?? null;
  const ownToken = getActorToken(actor);
  if (!ranged && hit && single && targetDoc && ownToken && swordOrKnife(weapon) && hasTalent(actor, "Fleche")
    && targetActor && sizeIndex(targetActor) <= sizeIndex(actor) + 1) {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="last-arc-attack"><strong>Fleche</strong><div class="attack-note">${i18n("LASTARC.TalentFlecheOffer", { name: escape(targetDoc.name) })}</div></div>`,
      flags: { [SYS]: { [FLECHE_FLAG]: { actorUuid: actor.uuid, moverUuid: ownToken.document.uuid, targetUuid: targetDoc.uuid, done: false } } }
    });
  }
}

async function strafingFireFromCard(message) {
  const data = message.getFlag(SYS, STRAFING_FIRE_FLAG);
  const actor = data ? fromUuidSync(data.actorUuid) : null;
  if (!actor?.isOwner || data.done) return;
  const max = Number(actor.system.attributes?.agi?.mod) || 0;
  if (max - talentUsesSpent(actor, "strafingFire", "encounter") <= 0) {
    ui.notifications?.warn(i18n("LASTARC.TalentNoUsesLeft", { talent: "Strafing Fire", name: actor.name }));
    return;
  }
  await spendTalentUse(actor, "strafingFire", "encounter");
  const squares = referenceSpeed(actor);
  if (ownTurn(actor)) await grantMovement(actor, squares, { source: "Strafing Fire" });
  const left = max - talentUsesSpent(actor, "strafingFire", "encounter");
  await closeCard(message, STRAFING_FIRE_FLAG, i18n("LASTARC.TalentStrafingFire", { name: escape(actor.name), squares, left }));
}

async function pinFromCard(message) {
  const data = message.getFlag(SYS, PINNING_FLAG);
  const actor = data ? fromUuidSync(data.actorUuid) : null;
  const target = data ? fromUuidSync(data.targetUuid) : null;
  if (!actor?.isOwner || !target || data.done) return;
  const OVERRIDE = CONST.ACTIVE_EFFECT_MODES?.OVERRIDE ?? 5;
  const speeds = Object.keys(LAST_ARC.movementTypes ?? { land: 1 });
  await onTarget(actor, target, { create: [{
    name: "Pinning Shot",
    img: "icons/svg/net.svg",
    statuses: ["flatFooted"],
    changes: speeds.map(k => ({ key: `system.speed.${k}`, mode: OVERRIDE, value: "0" })),
    flags: { [SYS]: { [PINNED_FLAG]: actor.uuid } }
  }] });
  await closeCard(message, PINNING_FLAG, i18n("LASTARC.TalentPinningShot", { name: escape(target.name), by: escape(actor.name) }));
}

/** Pinning Shot ends when the pinned creature spends a primary action. */
async function endPinOnPrimary(actor, category) {
  if (!["primary", "allOut"].includes(category) || !actor?.isOwner) return;
  const ids = actor.effects.filter(e => e.getFlag(SYS, PINNED_FLAG)).map(e => e.id);
  if (!ids.length) return;
  await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
  await movementChat(actor, "Pinning Shot", [i18n("LASTARC.TalentPinningShotEnds", { name: escape(actor.name) })]);
}

async function flecheFromCard(message) {
  const data = message.getFlag(SYS, FLECHE_FLAG);
  const actor = data ? fromUuidSync(data.actorUuid) : null;
  const moverDoc = data ? fromUuidSync(data.moverUuid) : null;
  const targetDoc = data ? fromUuidSync(data.targetUuid) : null;
  if (!actor?.isOwner || !moverDoc || !targetDoc || data.done) return;
  // "This talent cannot cause you or the target to be in a square they couldn't normally occupy."
  const ignore = [moverDoc.id, targetDoc.id];
  const moverTo = { x: targetDoc.x, y: targetDoc.y, width: moverDoc.width, height: moverDoc.height };
  const targetTo = { x: moverDoc.x, y: moverDoc.y, width: targetDoc.width, height: targetDoc.height };
  if (!freeFor(moverDoc, moverTo, ignore) || !freeFor(targetDoc, targetTo, ignore)) {
    ui.notifications?.warn(i18n("LASTARC.TalentFlecheBlocked", { name: moverDoc.name, target: targetDoc.name }));
    return;
  }
  const [mx, my, tx, ty] = [moverDoc.x, moverDoc.y, targetDoc.x, targetDoc.y];
  await placeToken(targetDoc, { x: mx, y: my }, actor);
  await placeToken(moverDoc, { x: tx, y: ty }, actor);
  await closeCard(message, FLECHE_FLAG, i18n("LASTARC.TalentFleche", { name: escape(moverDoc.name), target: escape(targetDoc.name) }));
}

/* -------------------------------------------- */
/*  Sneaking while moving                        */
/* -------------------------------------------- */

/**
 * The Stealth penalty for this turn's movement, as a pre-ticked rule for
 * the skill dialog (LastArcActor#rollSkill), or none.
 */
export function sneakMovementRules(actor, skillKey) {
  if (skillKey !== "stealth" || !game.combat?.started) return [];
  const moved = Number(actor?.getFlag(SYS, "squaresMovedThisTurn")) || 0;
  const speed = referenceSpeed(actor);
  if (!(speed > 0) || moved <= Math.floor(speed / 2)) return [];
  const swift = hasTalent(actor, "Swift Stealth");
  const stalker = hasRaceTrait(actor, "Dark Stalker");
  let value = 0;
  if (moved > speed) value = (swift && stalker) ? 0 : -10;
  else value = (swift || stalker) ? 0 : -5;
  if (!value) return [];
  return [{ source: i18n("LASTARC.SneakMoving"), value, label: i18n("LASTARC.SneakMovingLabel", { squares: moved, value }), checked: true }];
}

/* -------------------------------------------- */
/*  Increase Speed (Ride)                        */
/* -------------------------------------------- */

/** Increase Speed: the skill action's whole flow (spends its own minor action). */
export async function increaseSpeed(actor, name = "Increase Speed") {
  const mount = ridingMount(actor);
  if (!mount) {
    ui.notifications?.warn(i18n("LASTARC.IncreaseSpeedNotMounted", { name: actor.name }));
    return false;
  }
  if (!actor.system.skills?.ride?.trained) {
    ui.notifications?.warn(i18n("LASTARC.IncreaseSpeedUntrained", { name: actor.name }));
    return false;
  }
  if (!freeThisTurn(actor, "increaseSpeedTurn", name)) return false;
  if (game.combat?.started && !(await spendOrWarn(actor, "minor", name))) return false;
  await markTurn(actor, "increaseSpeedTurn");
  const roll = await actor.rollSkill("ride");
  const total = roll?.total;
  if (total === undefined || total === null) return false;
  const dc = 20;
  const notes = [];
  if (total >= dc) {
    const bonus = 2 + 2 * Math.floor((total - dc) / 5);
    const ADD = CONST.ACTIVE_EFFECT_MODES?.ADD ?? 2;
    const old = mount.effects.filter(e => e.getFlag(SYS, INCREASE_SPEED_FLAG)).map(e => e.id);
    await onTarget(actor, mount, {
      remove: old,
      create: [{
        name, img: "icons/svg/wingfoot.svg",
        changes: [{ key: "system.speed.land", mode: ADD, value: String(bonus) }],
        flags: { [SYS]: { [INCREASE_SPEED_FLAG]: { riderUuid: actor.uuid } } }
      }]
    });
    notes.push(i18n("LASTARC.IncreaseSpeedDone", { name: escape(actor.name), mount: escape(mount.name), bonus, total, dc }));
  } else {
    const shifted = mount.isOwner && typeof mount.shiftBreakGauge === "function";
    if (shifted) await mount.shiftBreakGauge(1);
    notes.push(i18n(shifted ? "LASTARC.IncreaseSpeedFailed" : "LASTARC.IncreaseSpeedFailedGM", { name: escape(actor.name), mount: escape(mount.name), total, dc }));
    if (dc - total >= 10) notes.push(await throwRider(actor));
  }
  notes.push(i18n("LASTARC.IncreaseSpeedSprintNote"));
  await movementChat(actor, name, notes);
  return true;
}

/** Failing Increase Speed by 10 or more: the mount throws its rider off, prone, with falling damage. */
async function throwRider(rider) {
  const tokens = rideTokens(rider);
  if (!tokens) return i18n("LASTARC.IncreaseSpeedThrown", { name: escape(rider.name) });
  const spot = nearestFreeSquare(tokens.rider);
  await runAsGM("rideEnd", { summonerUuid: rider.uuid, riderTokenUuid: tokens.rider.uuid, mountTokenUuid: tokens.mount.uuid, x: spot.x, y: spot.y });
  if (!rider.statuses?.has("prone")) await rider.toggleStatusEffect("prone", { active: true });
  return i18n("LASTARC.IncreaseSpeedThrown", { name: escape(rider.name) }) + fallButton(tokens.rider);
}

/** At the start of the rider's turn, Increase Speed wears off. */
async function endIncreaseSpeed(rider) {
  const mount = ridingMount(rider);
  const candidates = mount ? [mount] : [];
  for (const actor of candidates) {
    const ids = actor.effects.filter(e => e.getFlag(SYS, INCREASE_SPEED_FLAG)?.riderUuid === rider.uuid).map(e => e.id);
    if (ids.length) await onTarget(rider, actor, { remove: ids });
  }
}

/* -------------------------------------------- */
/*  Hooks                                        */
/* -------------------------------------------- */

export function registerMovementTalentHooks() {
  registerMovementCostModifier(strafeCost);
  registerActionSpentHandler(endPinOnPrimary);
  Hooks.on("lastArcActionsReset", (actor) => { if (actor?.isOwner) endIncreaseSpeed(actor); });

  // No Escape: offered on the mover's client, after their own move.
  Hooks.on("moveToken", (tokenDoc, movement, operation, user) => {
    if (user?.id !== game.user.id || !canvas?.ready || tokenDoc.parent !== canvas.scene) return;
    if (operation?.lastArcForced || operation?.lastArcFreeMove || operation?.lastArcRideFollow) return;
    if (["config", "paste", "undo"].includes(movement?.method)) return;
    if (!game.combat?.started || !isOwnTurn(tokenDoc)) return;
    offerNoEscape(tokenDoc, movement);
  });

  Hooks.on("renderChatMessageHTML", (message, html) => {
    const approachData = message.getFlag(SYS, APPROACH_FLAG);
    if (approachData && !approachData.done) {
      const moverDoc = fromUuidSync(approachData.moverUuid);
      const targetDoc = fromUuidSync(approachData.targetUuid);
      if (moverDoc?.actor?.isOwner && targetDoc) {
        addButton(html, i18n("LASTARC.ApproachButton", { name: moverDoc.name, target: targetDoc.name }), () => approachFromCard(message));
      }
    }
    const strafing = message.getFlag(SYS, STRAFING_FIRE_FLAG);
    if (strafing && !strafing.done && fromUuidSync(strafing.actorUuid)?.isOwner) {
      addButton(html, i18n("LASTARC.TalentStrafingFireButton"), () => strafingFireFromCard(message));
    }
    const pin = message.getFlag(SYS, PINNING_FLAG);
    if (pin && !pin.done && fromUuidSync(pin.actorUuid)?.isOwner) {
      addButton(html, i18n("LASTARC.TalentPinningShotButton"), () => pinFromCard(message));
    }
    const fleche = message.getFlag(SYS, FLECHE_FLAG);
    if (fleche && !fleche.done && fromUuidSync(fleche.actorUuid)?.isOwner) {
      addButton(html, i18n("LASTARC.TalentFlecheButton"), () => flecheFromCard(message));
    }
  });
}
