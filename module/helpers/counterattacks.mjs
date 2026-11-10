/**
 * Counterattacks (Chapter 10, "Reactions"): "Once per turn, while
 * wielding a melee weapon, make a single melee attack against an enemy
 * that moves out of a square you threaten. Several actions (casting a
 * spell, drinking a potion, standing from prone, etc.) can provoke this.
 * Forced movement never provokes a counterattack unless stated
 * otherwise."
 *
 * What this module automates:
 *  - The reaction itself: a weapon, natural attack or Shield Bash rolled
 *    as a counterattack counts against a per-turn allowance (1, plus the
 *    Agi modifier with Rapid Counter), and is refused while flat-footed
 *    unless the creature has Rapid Counter. "Once per turn" is read
 *    literally: the allowance refreshes every time the Combat Tracker
 *    moves to a new turn, whoever's turn it is.
 *  - Provocation: when a token moves out of a square an enemy threatens,
 *    casts or performs without doing so defensively, uses an action that
 *    provokes (Grab, Stand Up, Use Item from Inventory...), fails a
 *    Disarm, or charges into a Boar Spear's reach, a chat card lists
 *    every enemy that may counterattack, with a button for each one's
 *    owner that targets the provoker and rolls the counterattack.
 *  - Shift and Disengage: using either action lets that many squares of
 *    movement (1, or half land speed) pass without a prompt.
 *
 * Forced movement can't be told apart from a normal move, so movement
 * only prompts while it's the moving creature's own turn in the Combat
 * Tracker (pushes and pulls usually happen on someone else's turn). The
 * card is only an offer, so a GM can ignore it, and the world setting
 * "Counterattack Prompts" turns the cards off entirely.
 */

import { getActorToken, findThreateningTokens } from "./threat.mjs";
import { squaresMoved } from "./fight-defensively.mjs";
import { hasFeature, itemRules, featureRank } from "./gear-rules.mjs";
import { hasAdditionalTrait } from "./additional-traits.mjs";
import { rollWeaponAttack, rollNaturalAttack, rollShieldBash } from "../dice.mjs";
import { counterspellOffer } from "./spell-talents.mjs";
import { afterRiposte } from "./guard-talents.mjs";
import { isFlatFooted } from "./encumbrance.mjs";
import { hasCover } from "./cover-range.mjs";
import { itemKey, slugKey } from "./item-keys.mjs";

const SYSTEM_ID = "last-arc-tactics-analogue";
export const COUNTERATTACK_PROMPTS_SETTING = "counterattackPrompts";
const USED_FLAG = "counterattacksUsed";
const PROVOKING_FLAG = "provokingAction";
const NON_PROVOKING_FLAG = "nonProvokingSquares";
const CARD_FLAG = "counterattackPrompt";

const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));

export function registerCounterattackSetting() {
  game.settings.register(SYSTEM_ID, COUNTERATTACK_PROMPTS_SETTING, {
    name: "LASTARC.SettingCounterattackPromptsName",
    hint: "LASTARC.SettingCounterattackPromptsHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
}

function promptsEnabled() {
  try {
    return !!game.settings.get(SYSTEM_ID, COUNTERATTACK_PROMPTS_SETTING);
  } catch (err) {
    return true;
  }
}

/** Identifies the current Combat Tracker turn, or null outside a running combat. */
export function currentTurnKey() {
  const combat = game.combat;
  if (!combat?.started) return null;
  return `${combat.id}.${combat.round}.${combat.turn}`;
}

/** Counterattacks allowed each turn: 1, plus the Agi modifier with Rapid Counter. */
export function counterattackLimit(actor) {
  if (!hasFeature(actor, "Rapid Counter")) return 1;
  return 1 + Math.max(0, actor.system.attributes?.agi?.mod ?? 0);
}

/** Counterattacks this actor has already made this turn. */
export function counterattacksUsed(actor) {
  const used = actor?.getFlag(SYSTEM_ID, USED_FLAG);
  const key = currentTurnKey();
  return (key && used?.key === key) ? (used.count ?? 0) : 0;
}

export function counterattacksRemaining(actor) {
  return Math.max(0, counterattackLimit(actor) - counterattacksUsed(actor));
}


/**
 * Whether the actor can counterattack right now: not flat-footed (Rapid
 * Counter: "you may make counterattacks while flat-footed") and with a
 * counterattack left this turn. Outside a running combat there's no turn
 * to count against, so only the flat-footed check applies.
 * @param {Actor} actor
 * @param {object} [options]
 * @param {boolean} [options.warn]  Show a notification saying why not.
 */
export function canCounterattack(actor, { warn = false } = {}) {
  if (!actor) return false;
  let reason = null;
  if (isFlatFooted(actor) && !hasFeature(actor, "Rapid Counter")) reason = "LASTARC.CounterattackFlatFooted";
  else if (currentTurnKey() && counterattacksRemaining(actor) <= 0) reason = "LASTARC.CounterattackNoneLeft";
  if (reason && warn) ui.notifications?.warn(i18n(reason, { name: actor.name, limit: counterattackLimit(actor) }));
  return !reason;
}

/** Count one counterattack against this turn's allowance. */
export async function spendCounterattack(actor) {
  const key = currentTurnKey();
  if (!key || !actor?.isOwner) return;
  await actor.setFlag(SYSTEM_ID, USED_FLAG, { key, count: counterattacksUsed(actor) + 1 });
}

/** Chat-card note for a counterattack: how many of this turn's the actor has used. */
export function counterattackNote(actor) {
  if (!currentTurnKey()) return i18n("LASTARC.AtkNoteCounterattack");
  return i18n("LASTARC.AtkNoteCounterattackCount", { used: counterattacksUsed(actor), limit: counterattackLimit(actor) });
}

/**
 * Notes and numbers a counterattack picks up from its target:
 * Tactical Withdrawal ("+5 bonus to your Ref Defence against
 * counterattacks"), Chameleon Step (a Stealth check in place of Ref,
 * left to the table), and whether the target is in the middle of a
 * spell or performance a hard enough hit will stop.
 * @param {Actor|null} targetActor
 * @returns {{defenceBonus: number, notes: string[]}}
 */
export function counterattackTargetRules(targetActor) {
  const notes = [];
  let defenceBonus = 0;
  if (!targetActor) return { defenceBonus, notes };
  if (hasFeature(targetActor, "Tactical Withdrawal")) {
    defenceBonus += 5;
    notes.push(i18n("LASTARC.AtkNoteTacticalWithdrawal", { name: targetActor.name }));
  }
  if (hasFeature(targetActor, "Chameleon Step")) notes.push(i18n("LASTARC.AtkNoteChameleonStep", { name: targetActor.name }));
  return { defenceBonus, notes };
}

/**
 * Remember that this actor is casting or performing without doing so
 * defensively, so a counterattack against them this turn can say the
 * spell or performance fails when its damage beats the Break Threshold.
 */
export async function markProvokingAction(actor, name) {
  const key = currentTurnKey();
  if (!key || !actor?.isOwner) return;
  await actor.setFlag(SYSTEM_ID, PROVOKING_FLAG, { key, name });
}

/** The spell or performance this actor is in the middle of (this turn), if any. */
export function provokingAction(actor) {
  const flag = actor?.getFlag(SYSTEM_ID, PROVOKING_FLAG);
  return (flag && flag.key === currentTurnKey()) ? flag.name : null;
}

/** Damage-card note when a counterattack's damage disrupts the target's spell or performance. */
export function disruptionNote(targetActor, result) {
  const name = provokingAction(targetActor);
  if (!name || !result?.beatsThreshold) return null;
  return i18n("LASTARC.CounterattackDisrupts", { name: targetActor.name, action: name });
}

/**
 * Counterattack-only weapon rules: Estoc ("Counterattacks treat the
 * target's Break Threshold as 10 lower"), Fencing Sabre ("When making
 * counterattacks, each explosive damage die generates 2 additional dice,
 * rather than 1") and Swordplay ("With a sword or knife on the 1-handed
 * or Light skill, your counterattacks ignore 5/10/15 DR"). The weapon
 * rules come from system.gearRules, or from the printed description
 * text so weapons already in a world work without a compendium rebuild.
 * @param {Item} weapon
 * @returns {{thresholdShift: number, explodeExtraDice: number|null, drIgnore: number, sources: string[]}}
 */
export function counterattackDamageRules(weapon) {
  const text = String(weapon?.system?.description ?? "");
  const sources = [];
  let thresholdShift = 0;
  let explodeExtraDice = null;

  const threshold = itemRules(weapon, "counterBreakThreshold")[0]
    ?? (/counterattacks treat the target.s break threshold as (\d+) lower/i.test(text)
      ? { value: -Number(text.match(/break threshold as (\d+) lower/i)[1]), source: weapon.name } : null);
  if (threshold) { thresholdShift = Number(threshold.value) || 0; sources.push(threshold.source); }

  const explode = itemRules(weapon, "counterExplodeDice")[0]
    ?? (/counterattacks, each explosive damage die generates (\d+) additional dice/i.test(text)
      ? { value: Number(text.match(/generates (\d+) additional dice/i)[1]), source: weapon.name } : null);
  if (explode) { explodeExtraDice = Number(explode.value) || 1; sources.push(explode.source); }

  let drIgnore = 0;
  const actor = weapon?.actor;
  if (actor && ["swords", "knives"].includes(weapon.system.category) && ["oneHanded", "lightWeapon"].includes(weapon.system.skill)) {
    const rank = Math.min(3, featureRank(actor, "Swordplay"));
    if (rank > 0) { drIgnore = rank * 5; sources.push(`Swordplay ${rank}`); }
  }
  return { thresholdShift, explodeExtraDice, drIgnore, sources };
}

/** Boar Spear: "You may make a counterattack against a creature that charges into your threatened area." */
function counterattacksCharges(actor) {
  return actor.items.some(i => i.type === "weapon" && i.system.equipped && !i.system.ranged
    && (itemRules(i, "chargeCounter").length
      || /counterattack against a creature that charges into your threatened area/i.test(String(i.system.description ?? ""))));
}

/**
 * Whether a threatening creature can take a counterattack against the
 * provoker: it can counterattack at all (above), it can see the provoker
 * (no counterattacks against total concealment, and a blinded creature
 * has total concealment against everything unless it has Blindsense or
 * Lifesense).
 */
function eligibleThreatener(threatActor, provokerActor) {
  if (!canCounterattack(threatActor)) return false;
  const senses = hasAdditionalTrait(threatActor, "blindsense") || hasAdditionalTrait(threatActor, "lifesense");
  if (!senses && (threatActor.statuses?.has("blinded") || provokerActor?.statuses?.has("totalConcealment"))) return false;
  return true;
}

/**
 * Post a chat card offering a counterattack to every eligible enemy
 * threatening the provoker.
 * @param {Token|TokenDocument|null} token  The provoking creature's token.
 * @param {object} options
 * @param {string} options.reason            Already-localized reason line.
 * @param {Array<{token: Token}>} [options.threats]  Threats to offer to (default: every creature threatening the token now).
 * @param {(actor: Actor) => boolean} [options.filter]  An extra condition on the threatening creature.
 */
export async function promptCounterattacks(token, { reason, threats = null, filter = null, talent = null, sourceKind = null, flatFooted = false, talentUse = null, note = null, counterspell = true, counterspellOnly = false } = {}) {
  const tokenObj = token?.object ?? token;
  if (!tokenObj?.document || !promptsEnabled() || !currentTurnKey()) return null;
  const provokerActor = tokenObj.actor;
  if (provokerActor?.type === "vehicle") return null;
  // "A creature with cover cannot be counterattacked" (p.168).
  const list = (counterspellOnly || hasCover(provokerActor)) ? [] : (threats ?? findThreateningTokens(tokenObj))
    .filter(t => t.token?.actor && eligibleThreatener(t.token.actor, provokerActor) && (!filter || filter(t.token.actor)));
  // Counterspell (Archmage): anyone within 12 squares may cast at a
  // provoker instead (helpers/spell-talents.mjs).
  const casters = (counterspell && !talent) ? counterspellOffer(tokenObj) : [];
  if (!list.length && !casters.length) return null;

  const names = list.map(t => escape(t.token.name)).join(", ");
  const content = `<div class="last-arc-attack"><strong>${i18n(talent ? "LASTARC.CounterattackTalentTitle" : "LASTARC.CounterattackPromptTitle", { talent: escape(talent ?? "") })}</strong>`
    + `<div class="attack-note">${reason}</div>`
    + (note ? `<div class="attack-note">${note}</div>` : "")
    + (list.length ? `<div class="attack-note">${i18n("LASTARC.CounterattackPromptWho", { names })}</div>` : "")
    + (casters.length ? `<div class="attack-note">${i18n("LASTARC.CounterspellWho", { names: casters.map(t => escape(t.name)).join(", ") })}</div>` : "")
    + `</div>`;
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ token: tokenObj.document }),
    content,
    flags: { [SYSTEM_ID]: { [CARD_FLAG]: {
      key: currentTurnKey(),
      provokerUuid: tokenObj.document.uuid,
      threatenerUuids: list.map(t => t.token.document.uuid),
      counterspellerUuids: casters.map(t => t.document.uuid),
      talent, sourceKind, flatFooted, talentUse
    } } }
  });
}

/**
 * Prompt for an actor's provoking action (Grab, Stand Up, casting...),
 * using the actor's token on the canvas.
 */
export function promptForActor(actor, reason, options = {}) {
  const token = getActorToken(actor);
  return token ? promptCounterattacks(token, { reason, ...options }) : null;
}

/** Charging into a Boar Spear's reach provokes from its wielder. */
export function promptForCharge(actor) {
  return promptForActor(actor, i18n("LASTARC.CounterattackReasonCharge", { name: actor.name }), { filter: counterattacksCharges });
}

/**
 * Shift (1 square) and Disengage (half your speed) move without
 * provoking; this many squares of movement this turn won't prompt.
 */
export async function grantNonProvokingMovement(actor, actionName) {
  let squares = 0;
  if (actionName === "Shift") squares = 1;
  else if (actionName === "Disengage") squares = Math.floor((actor.system.speed?.land ?? 0) / 2);
  if (squares > 0) await actor.setFlag(SYSTEM_ID, NON_PROVOKING_FLAG, (actor.getFlag(SYSTEM_ID, NON_PROVOKING_FLAG) ?? 0) + squares);
}

/**
 * Weapons a talent's counterattack must use: "swordKnife" (a sword or
 * knife on the 1-handed or Light skill: Riposte, Inquartata, Opportunist,
 * Trompement) or "specialized" (a weapon group you have Weapon
 * Specialization in: Counterstrike).
 */
function weaponFitsKind(actor, weapon, kind) {
  if (!kind) return true;
  if (kind === "swordKnife") return ["swords", "knives"].includes(weapon.system.category) && ["oneHanded", "lightWeapon"].includes(weapon.system.skill);
  if (kind === "specialized") {
    // "Weapon Specialization (swords)" names its group; a plain
    // "Weapon Specialization" leaves the choice to the player.
    // Keys: "weapon-specialization", or "weapon-specialization-<weapon>" (helpers/item-keys.mjs).
    const specs = actor.items.filter(i => i.type === "talent" && /^weapon-specialization(?:-|$)/.test(itemKey(i)));
    if (specs.some(i => itemKey(i) === "weapon-specialization")) return true;
    return specs.some(i => itemKey(i) === `weapon-specialization-${slugKey(weapon.system.category)}`);
  }
  return true;
}

/** Every way the actor can make the counterattack: melee weapons, natural attacks, a shield with Shield Bash. */
function counterattackSources(actor, { sourceKind = null, talent = null, flatFooted = false } = {}) {
  const sources = [];
  const opts = { counterattack: true, counterTalent: talent, flatFootedTarget: flatFooted };
  for (const w of actor.items.filter(i => i.type === "weapon" && i.system.equipped && !i.system.ranged)) {
    if (w.system.skill === "unarmed" && !hasFeature(actor, "Brawler I")) continue;
    if (!weaponFitsKind(actor, w, sourceKind)) continue;
    sources.push({ label: w.name, run: () => rollWeaponAttack(w, opts) });
  }
  if (sourceKind) return sources;
  for (const n of actor.items.filter(i => i.type === "naturalAttack" && i.system.attackType && i.system.attackType !== "none")) {
    sources.push({ label: n.name, run: () => rollNaturalAttack(n, { counterattack: true }) });
  }
  if (hasFeature(actor, "Shield Bash")) {
    const shield = actor.items.find(i => i.type === "armor" && i.system.category === "shield" && i.system.equipped);
    if (shield) sources.push({ label: `${shield.name} (${i18n("LASTARC.ShieldBash")})`, run: () => rollShieldBash(shield) });
  }
  return sources;
}

/** Ask which weapon to counterattack with (when there's a choice). */
async function chooseSource(actor, targetName, options = {}) {
  const sources = counterattackSources(actor, options);
  if (!sources.length) {
    ui.notifications?.warn(i18n(options.sourceKind === "swordKnife" ? "LASTARC.CounterattackNeedsSwordKnife"
      : options.sourceKind === "specialized" ? "LASTARC.CounterattackNeedsSpecialized" : "LASTARC.CounterattackNoWeapon", { name: actor.name }));
    return null;
  }
  if (sources.length === 1) return sources[0];
  const index = await foundry.applications.api.DialogV2.wait({
    window: { title: i18n("LASTARC.CounterattackChooseTitle", { name: actor.name }) },
    content: `<p>${i18n("LASTARC.CounterattackChoose", { target: escape(targetName ?? "?") })}</p>`,
    rejectClose: false,
    buttons: sources.map((s, i) => ({ action: `source${i}`, label: s.label, callback: () => i }))
  });
  return typeof index === "number" ? sources[index] : null;
}

/**
 * The Counterattack action card's Use button: counterattack the current
 * target with whichever weapon the actor picks.
 * @returns {Promise<boolean>}  Whether a counterattack was rolled.
 */
export async function counterattackCurrentTarget(actor) {
  if (!canCounterattack(actor, { warn: true })) return false;
  const target = Array.from(game.user.targets)[0] ?? null;
  const chosen = await chooseSource(actor, target?.name);
  if (!chosen) return false;
  await chosen.run();
  return true;
}

/**
 * The chat button: target the provoker, control the counterattacking
 * token, pick what to attack with, and roll it as a counterattack.
 */
async function startCounterattack(threatDoc, provokerDoc, options = {}) {
  const actor = threatDoc.actor;
  if (!actor || !canCounterattack(actor, { warn: true })) return null;
  // A talent's own limit (Counterstrike once per encounter, Beat Rush once per turn).
  const use = options.talentUse;
  if (use && !(await takeTalentUse(actor, use))) return null;
  const chosen = await chooseSource(actor, provokerDoc.name, options);
  if (!chosen) return null;
  threatDoc.object?.control({ releaseOthers: true });
  provokerDoc.object?.setTarget(true, { releaseOthers: true, groupSelection: false });
  const roll = await chosen.run();
  if (roll && options.talent === "Riposte") await afterRiposte(actor, roll);
  return roll;
}

/**
 * A talent's limit on its counterattack: {key, per: "encounter"|"day"|"turn", max}.
 * @returns {Promise<boolean>} whether a use was left (and is now spent)
 */
async function takeTalentUse(actor, { key, per, max = 1, talent = "" }) {
  const { talentUsesSpent, spendTalentUse } = await import("./talents.mjs");
  if (per === "turn") {
    const used = actor.getFlag(SYSTEM_ID, "talentTurnUses")?.[key];
    if (used === currentTurnKey()) { ui.notifications?.warn(i18n("LASTARC.TalentOncePerTurn", { talent, name: actor.name })); return false; }
    await actor.setFlag(SYSTEM_ID, "talentTurnUses", { ...(actor.getFlag(SYSTEM_ID, "talentTurnUses") ?? {}), [key]: currentTurnKey() });
    return true;
  }
  if (talentUsesSpent(actor, key, per) >= max) { ui.notifications?.warn(i18n("LASTARC.TalentNoUsesLeft", { talent, name: actor.name })); return false; }
  await spendTalentUse(actor, key, per);
  return true;
}

/**
 * Counterattack the user's current target now, as a talent allows
 * (Trompement's Use button).
 */
export async function talentCounterattack(actor, targetToken, options = {}) {
  const token = getActorToken(actor);
  if (!token || !targetToken) { ui.notifications?.warn(i18n("LASTARC.TalentNeedsTarget", { talent: options.talent ?? "" })); return null; }
  return startCounterattack(token.document, targetToken.document, options);
}

export function registerCounterattackHooks() {
  // Where the token started, measured on the client that moved it.
  Hooks.on("preUpdateToken", (tokenDoc, changes, options) => {
    if (!("x" in changes) && !("y" in changes)) return;
    if (!game.combat?.started) return;
    options.lastArcMovedFrom = { x: tokenDoc.x, y: tokenDoc.y, width: tokenDoc.width, height: tokenDoc.height };
  });

  Hooks.on("updateToken", async (tokenDoc, changes, options, userId) => {
    const from = options.lastArcMovedFrom;
    if (userId !== game.user.id || !from || !canvas?.ready || tokenDoc.parent !== canvas.scene) return;
    if (options.teleport || options.lastArcForced) return;
    const actor = tokenDoc.actor;
    if (!actor || actor.type === "vehicle") return;
    // Voluntary movement happens on your own turn; anything else is
    // taken to be forced movement, which never provokes.
    const combatant = game.combat?.combatant;
    if (!combatant || (combatant.tokenId !== tokenDoc.id && combatant.actor !== actor)) return;

    const squares = squaresMoved({ x: from.x, y: from.y }, { x: tokenDoc.x, y: tokenDoc.y });
    if (squares <= 0) return;
    const free = actor.getFlag(SYSTEM_ID, NON_PROVOKING_FLAG) ?? 0;
    if (free > 0 && actor.isOwner) {
      await actor.setFlag(SYSTEM_ID, NON_PROVOKING_FLAG, Math.max(0, free - squares));
      if (free >= squares) return;
    }

    const ghost = {
      document: { id: tokenDoc.id, x: from.x, y: from.y, width: from.width, height: from.height, disposition: tokenDoc.disposition, flags: tokenDoc.flags },
      actor
    };
    const threats = findThreateningTokens(ghost);
    if (!threats.length) return;
    await promptCounterattacks(tokenDoc, { reason: i18n("LASTARC.CounterattackReasonMove", { name: tokenDoc.name }), threats });
  });

  // Buttons for whichever threatening creatures this user controls.
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const data = message.getFlag(SYSTEM_ID, CARD_FLAG);
    if (!data || data.key !== currentTurnKey()) return;
    const provokerDoc = fromUuidSync(data.provokerUuid);
    if (!provokerDoc) return;
    const content = html.querySelector?.(".message-content") ?? html;
    for (const uuid of data.threatenerUuids ?? []) {
      const threatDoc = fromUuidSync(uuid);
      if (!threatDoc?.actor?.isOwner) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "last-arc-reroll-button last-arc-counterattack-button";
      button.textContent = i18n("LASTARC.CounterattackButton", { name: threatDoc.name });
      if (!canCounterattack(threatDoc.actor)) button.disabled = true;
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        if (button.disabled) return;
        button.disabled = true;
        await startCounterattack(threatDoc, provokerDoc, { talent: data.talent, sourceKind: data.sourceKind, flatFooted: data.flatFooted, talentUse: data.talentUse });
      });
      content?.appendChild?.(button);
    }
    // Counterspell buttons (helpers/spell-talents.mjs).
    for (const uuid of data.counterspellerUuids ?? []) {
      const casterDoc = fromUuidSync(uuid);
      if (!casterDoc?.actor?.isOwner) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "last-arc-reroll-button last-arc-counterattack-button";
      button.textContent = i18n("LASTARC.CounterspellButton", { name: casterDoc.name });
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        if (button.disabled) return;
        button.disabled = true;
        const { castCounterspell } = await import("./spell-talents.mjs");
        await castCounterspell(casterDoc, provokerDoc);
      });
      content?.appendChild?.(button);
    }
  });
}
