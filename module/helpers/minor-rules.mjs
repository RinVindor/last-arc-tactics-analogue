/**
 * Small rules that needed nothing new tracked, only wiring up:
 *
 *  - Toughness (Barbarian): "Once per encounter, when you would be moved
 *    down the Break Gauge, you may choose not to move down the Break
 *    Gauge." Offered to the owner whenever the gauge worsens in combat.
 *    The drop to the bottom that comes with 0 HP isn't offered: that's
 *    being knocked out, not a step.
 *  - Feedback (Spellbreaker): "MP a target loses to Mana Burn is gained
 *    by you as temporary MP until the encounter ends."
 *  - Anticipation II (Footpad): "While you retain your Agi to your Ref
 *    Defence, you cannot be flanked."
 *  - Retractable Claws (Nasha): unarmed attacks deal 1d6 slashing.
 *  - Ham-Fisted (Orc): Str in place of Chr on Persuasion checks to
 *    intimidate, offered as an option on the roll. The attitude half
 *    (2 steps more hostile) waits for attitudes to be tracked.
 *  - Elven Heritage (Half-Elf): +2 to one Defence, picked when the race
 *    is added to a sheet.
 *  - Rejuvenation (Vampyrism): double HP from resting, not stacking with
 *    Regeneration.
 *  - Drain Blood (Vampyrism): an all-out action against a helpless (or
 *    pinned) living creature in an adjacent square.
 *  - Pin and Crush (technicks): a successful Grapple pins the target, and
 *    Crush deals unarmed, claw or slam damage on the pin.
 *  - Quick Draw (technick): draw or sheathe as a minor action, draw a
 *    hidden weapon as a secondary action.
 *  - "Loses their minor action on their next turn" (the cold spells) and
 *    Numbing Cold (Elementalist), which makes it the secondary action.
 *  - "Targets that occupy more than one square within the area of effect
 *    take +1 die of damage" (8 area spells).
 */

import { hasTalent, talentUsesSpent, spendTalentUse, isDeniedAgi } from "./talents.mjs";
import { hasFeature } from "./gear-rules.mjs";
import { hasRaceTrait } from "./hero-points.mjs";
import { hasItemNamed, isNamed } from "./item-keys.mjs";
import { isHelpless, killOutright } from "./combat-assist.mjs";
import { getActorToken, squaresBetween } from "./threat.mjs";
import { isLivingTarget } from "./affliction-talents.mjs";
import { applyTimedStatus } from "./spell-conditions.mjs";
import { LAST_ARC } from "./config.mjs";

const SYS = () => game.system.id;
const i18n = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/** Actions a creature loses on its next turn: an array of action categories. */
export const LOSE_ACTION_FLAG = "loseActionsNextTurn";
/** On a pinned creature: {by: pinner actor uuid}. */
export const PINNED_FLAG = "pinnedBy";
/** Persistent Break Gauge steps from Drain Blood, cleared by 8 hours of rest. */
export const DRAIN_BLOOD_FLAG = "drainBloodSteps";

async function chat(actor, title, notes) {
  if (!notes.length) return null;
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack">${title ? `<strong>${escape(title)}</strong>` : ""}${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
  });
}

/** The user who should answer a prompt for this actor: an active player owner, else the GM. */
function askerFor(actor) {
  return game.users.find(u => u.active && !u.isGM && actor.testUserPermission(u, "OWNER")) ?? game.users.activeGM;
}

async function confirm(title, text) {
  try {
    return await foundry.applications.api.DialogV2.confirm({ window: { title }, content: `<p>${escape(text)}</p>` });
  } catch (err) {
    return false;
  }
}

/* -------------------------------------------- */
/*  Toughness                                    */
/* -------------------------------------------- */

/** preUpdateActor: remember the gauge before a step down, for Toughness. */
export function toughnessPreUpdate(actor, changed, options) {
  if (!foundry.utils.hasProperty(changed, "system.breakGauge.value")) return;
  if (!hasTalent(actor, "Toughness") || !game.combat?.started) return;
  options.lastArcToughnessBefore = actor.system.breakGauge?.value ?? 0;
  // Knocked to 0 HP in the same update: that's the drop to the bottom, not a step.
  const hp = foundry.utils.getProperty(changed, "system.resources.hp.value");
  if (hp !== undefined && hp <= 0) options.lastArcToughnessDowned = true;
}

/** updateActor: offer Toughness once per encounter to undo the step. */
export async function toughnessOffer(actor, options) {
  const before = options.lastArcToughnessBefore;
  if (before === undefined || options.lastArcToughnessDowned) return;
  const after = actor.system.breakGauge?.value ?? 0;
  if (!(after > before)) return;
  if ((actor.system.resources?.hp?.value ?? 1) <= 0) return;
  if (askerFor(actor)?.id !== game.user.id) return;
  if (talentUsesSpent(actor, "toughness", "encounter") >= 1) return;
  if (!(await confirm("Toughness", i18n("LASTARC.MinorToughnessPrompt", { name: actor.name })))) return;
  await spendTalentUse(actor, "toughness", "encounter");
  await actor.update({ "system.breakGauge.value": before });
  await chat(actor, "Toughness", [i18n("LASTARC.MinorToughness", { name: escape(actor.name) })]);
}

/* -------------------------------------------- */
/*  Feedback                                     */
/* -------------------------------------------- */

/**
 * Feedback: the MP Mana Burn drained becomes the attacker's temporary MP
 * until the encounter ends. Temporary MP is one pool; a pool already
 * there now lasts until the encounter ends too.
 * @returns {Promise<string|null>} chat note
 */
export async function feedbackTempMp(actor, lost) {
  lost = Math.max(0, Math.floor(Number(lost) || 0));
  if (!lost || !hasTalent(actor, "Feedback") || !game.combat?.started) return null;
  const have = Number(actor.getFlag(SYS(), "tempMp")?.amount) || 0;
  // The flag first, so the new value isn't clamped back to the maximum.
  await actor.setFlag(SYS(), "tempMp", { amount: have + lost, encounter: true, source: "Feedback" });
  await actor.update({ "system.resources.mp.value": actor.system.resources.mp.value + lost });
  return i18n("LASTARC.MinorFeedback", { name: escape(actor.name), mp: lost });
}

/* -------------------------------------------- */
/*  Anticipation II                              */
/* -------------------------------------------- */

/** Anticipation II: can't be flanked while keeping Agi to Ref. */
export function cannotBeFlanked(actor) {
  return !!actor && hasTalent(actor, "Anticipation II") && !isDeniedAgi(actor);
}

/* -------------------------------------------- */
/*  Retractable Claws                            */
/* -------------------------------------------- */

/**
 * Retractable Claws: an unarmed weapon's damage becomes 1d6 slashing.
 * @returns {{formula: string, type: string}|null}
 */
export function retractableClaws(actor, weapon, formula) {
  if (weapon?.type !== "weapon" || weapon.system?.skill !== "unarmed" || !hasRaceTrait(actor, "Retractable Claws")) return null;
  const replaced = /\d*\s*d\s*\d+/i.test(formula) ? formula.replace(/\d*\s*d\s*\d+/i, "1d6") : `1d6 + ${formula}`;
  return { formula: replaced, type: "slashing" };
}

/* -------------------------------------------- */
/*  Ham-Fisted                                   */
/* -------------------------------------------- */

/** Ham-Fisted: a Persuasion option to intimidate with Str in place of Chr, when Str is higher. */
export function hamFistedOption(actor, skillKey) {
  if (skillKey !== "persuasion" || !hasRaceTrait(actor, "Ham-Fisted")) return [];
  const attr = LAST_ARC.skills?.persuasion?.attribute ?? "chr";
  const diff = (actor.system.attributes?.str?.mod ?? 0) - (actor.system.attributes?.[attr]?.mod ?? 0);
  if (diff <= 0) return [];
  return [{ source: "Ham-Fisted", value: diff, label: i18n("LASTARC.MinorHamFistedLabel"), checked: false }];
}

/* -------------------------------------------- */
/*  Elven Heritage                               */
/* -------------------------------------------- */

const HERITAGE_FLAG = "elvenHeritage";

/** createItem: a Half-Elf race on a sheet asks which Defence gets +2. */
export async function elvenHeritagePrompt(item, userId) {
  if (userId !== game.user.id || item.type !== "race") return;
  const actor = item.parent;
  if (actor?.documentName !== "Actor" || !["character", "npc"].includes(actor.type)) return;
  if (!(item.system.description ?? "").includes("Elven Heritage")) return;
  if (item.effects.some(e => e.getFlag(SYS(), HERITAGE_FLAG))) return;
  const options = ["fortitude", "reflex", "will"].map(d =>
    `<option value="${d}">${escape(i18n(`LASTARC.MinorHeritage_${d}`))}</option>`).join("");
  let defence = null;
  try {
    defence = await foundry.applications.api.DialogV2.prompt({
      window: { title: "Elven Heritage" },
      content: `<p>${escape(i18n("LASTARC.MinorHeritagePrompt", { name: actor.name }))}</p><select name="defence">${options}</select>`,
      ok: { callback: (event, button) => button.form.elements.defence.value }
    });
  } catch (err) {
    return;
  }
  if (!defence) return;
  await item.createEmbeddedDocuments("ActiveEffect", [{
    name: `Elven Heritage (+2 ${i18n(`LASTARC.MinorHeritage_${defence}`)})`,
    img: item.img,
    transfer: true,
    changes: [{ key: `system.defences.${defence}.misc`, mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "2" }],
    flags: { [SYS()]: { [HERITAGE_FLAG]: defence } }
  }]);
}

/* -------------------------------------------- */
/*  Rejuvenation                                 */
/* -------------------------------------------- */

/** Resting HP rate: Rejuvenation (Vampyrism) x2, Regeneration x1.5; they don't stack. */
export function restHpRate(actor) {
  if (hasItemNamed(actor, "affliction", "Vampyrism")) return 2;
  return hasRaceTrait(actor, "Regeneration") ? 1.5 : 1;
}

/* -------------------------------------------- */
/*  Pin and Crush                                */
/* -------------------------------------------- */

/** Whether `pinner` is pinning `target` right now. */
export function isPinnedBy(target, pinner) {
  return !!target && !!pinner && target.getFlag(SYS(), PINNED_FLAG)?.by === pinner.uuid && target.statuses?.has("prone");
}

/**
 * Pin (technick), after a successful Grapple: the target is prone and
 * flat-footed until the start of the pinner's next turn, and may only take
 * a single minor action on its next turn. The pinner is treated as prone
 * and flat-footed too. Crush adds unarmed, claw or slam damage.
 * @returns {Promise<void>}
 */
export async function pinTarget(actor, token) {
  const target = token?.actor;
  if (!target || !hasFeature(actor, "Pin")) return;
  const notes = [];
  for (const status of ["prone", "flatFooted"]) notes.push(await applyTimedStatus(target, status, actor, 1));
  await target.setFlag(SYS(), PINNED_FLAG, { by: actor.uuid });
  const lost = target.getFlag(SYS(), LOSE_ACTION_FLAG) ?? [];
  await target.setFlag(SYS(), LOSE_ACTION_FLAG, [...new Set([...lost, "primary", "secondary"])]);
  notes.push(i18n("LASTARC.MinorPinned", { name: escape(token.name) }));
  for (const status of ["prone", "flatFooted"]) notes.push(await applyTimedStatus(actor, status, actor, 1));
  await chat(actor, "Pin", notes);
  if (hasFeature(actor, "Crush")) await crush(actor, token);
}

/** Crush: an unarmed weapon's damage, else a claw or slam natural attack's. */
async function crush(actor, token) {
  const weapon = actor.items.find(i => i.type === "weapon" && i.system.skill === "unarmed" && i.system.equipped)
    ?? actor.items.find(i => i.type === "weapon" && i.system.skill === "unarmed");
  if (weapon) {
    const { rollWeaponDamage } = await import("../dice/damage.mjs");
    await rollWeaponDamage(weapon, { target: token });
    return;
  }
  const natural = actor.items.find(i => i.type === "naturalAttack" && ["claw", "slam"].includes(i.system.attackType));
  if (!natural) {
    await chat(actor, "Crush", [i18n("LASTARC.MinorCrushManual", { name: escape(actor.name) })]);
    return;
  }
  const table = LAST_ARC.naturalAttackDamage[natural.system.attackType];
  const die = natural.system.damageFormula || table?.bySize?.[actor.system.details?.size] || "1";
  const attr = natural.system.damageAttribute || "str";
  const roll = await new Roll(`${die} + @attrMod + @misc`, { attrMod: actor.system.attributes?.[attr]?.mod ?? 0, misc: natural.system.misc ?? 0 }).evaluate();
  const type = natural.system.damageType || table?.type || "bludgeoning";
  const result = await token.actor.applyDamage(Math.max(0, roll.total), { damageType: type });
  const dealt = result?.immune ? 0 : (result?.damageDealt ?? 0);
  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `<div class="last-arc-attack"><strong>Crush</strong> (${escape(natural.name)})<div class="attack-note">${
      i18n("LASTARC.MinorCrushDealt", { name: escape(token.name), dealt })}</div></div>`
  });
}

/** The pinner's next turn: the pin ends (its timed statuses expire on their own). */
export async function endPinsBy(actor) {
  for (const token of canvas?.tokens?.placeables ?? []) {
    const target = token.actor;
    if (target && target.getFlag(SYS(), PINNED_FLAG)?.by === actor.uuid) await target.unsetFlag(SYS(), PINNED_FLAG);
  }
}

/* -------------------------------------------- */
/*  Drain Blood                                  */
/* -------------------------------------------- */

/** Why this vampyre can't Drain Blood from this token, or null. */
export function drainBloodRefusedReason(actor, token) {
  const target = token?.actor;
  if (!hasItemNamed(actor, "affliction", "Vampyrism")) return i18n("LASTARC.MinorDrainNotVampyre", { name: actor.name });
  if (!target || target === actor) return i18n("LASTARC.MinorDrainNoTarget");
  if (!isLivingTarget(target)) return i18n("LASTARC.MinorDrainNotLiving", { name: target.name });
  // "Usable at once on a creature you've pinned if you have the Pin technick."
  if (!isHelpless(target) && !isPinnedBy(target, actor)) return i18n("LASTARC.MinorDrainNotHelpless", { name: target.name });
  const own = getActorToken(actor);
  if (own && squaresBetween(own, token) > 1) return i18n("LASTARC.MinorDrainNotAdjacent", { name: target.name });
  return null;
}

/**
 * On the drained creature's owner (LastArcActor#applyDrainBlood): one
 * persistent step down the Break Gauge, or death at the bottom.
 * @returns {Promise<{vit: number, died: boolean}>}
 */
export async function sufferDrainBlood(actor) {
  const vit = Number(actor.system.attributes?.vit?.total ?? actor.system.attributes?.vit?.value) || 0;
  const gauge = actor.system.breakGauge?.value ?? 0;
  if (gauge >= 4) {
    await killOutright(actor);
    return { vit, died: true };
  }
  await actor.setFlag(SYS(), DRAIN_BLOOD_FLAG, (Number(actor.getFlag(SYS(), DRAIN_BLOOD_FLAG)) || 0) + 1);
  await actor.shiftBreakGauge(1);
  return { vit, died: false };
}

/** Drain Blood, after the all-out action is spent. */
export async function drainBlood(actor, token) {
  const result = await token.actor.applyDrainBlood();
  if (!result) return null;
  const notes = [i18n(result.died ? "LASTARC.MinorDrainKilled" : "LASTARC.MinorDrainStep", { name: escape(token.name) })];
  if (result.vit > 0) await actor.applyHealing(result.vit);
  await actor.shiftBreakGauge(-1);
  notes.push(i18n("LASTARC.MinorDrainHealed", { name: escape(actor.name), hp: result.vit }));
  return chat(actor, "Drain Blood", notes);
}

/** 8 hours of rest: Drain Blood's persistent steps clear. */
export async function clearDrainBloodSteps(actor) {
  if (!actor.getFlag(SYS(), DRAIN_BLOOD_FLAG)) return false;
  await actor.unsetFlag(SYS(), DRAIN_BLOOD_FLAG);
  return true;
}

/* -------------------------------------------- */
/*  Quick Draw                                   */
/* -------------------------------------------- */

/** Quick Draw: the action category for drawing a weapon, or null to keep the action's own. */
export function quickDrawCategory(actor, action) {
  if (!hasFeature(actor, "Quick Draw")) return null;
  if (isNamed(action, "Draw or Sheathe a Weapon")) return "minor";
  if (isNamed(action, "Draw a Hidden Weapon")) return "secondary";
  return null;
}

/* -------------------------------------------- */
/*  Losing actions on the next turn              */
/* -------------------------------------------- */

/**
 * "Loses their minor action on their next turn": Numbing Cold makes it the
 * secondary action for the caster's red magick cold spells.
 */
export function lostActionFor(caster, spell, category) {
  if (category === "minor" && spell?.system?.school === "red" && ["ice", "cold"].includes(spell.system.damage?.type)
      && hasTalent(caster, "Numbing Cold")) return "secondary";
  return category;
}

/** Mark the actions a creature loses on its next turn. */
export async function loseActionNextTurn(actor, category) {
  const lost = actor.getFlag(SYS(), LOSE_ACTION_FLAG) ?? [];
  if (!lost.includes(category)) await actor.setFlag(SYS(), LOSE_ACTION_FLAG, [...lost, category]);
}

/**
 * Start of the creature's turn, after its actions reset: the lost
 * actions are spent, with a chat note.
 */
export async function startOfTurnLostActions(actor) {
  const lost = actor.getFlag(SYS(), LOSE_ACTION_FLAG);
  if (!lost) return;
  await actor.unsetFlag(SYS(), LOSE_ACTION_FLAG);
  if (!lost.length) return;
  const update = {};
  for (const category of lost) update[`system.actionEconomy.${category}Used`] = true;
  await actor.update(update);
  const names = lost.map(c => i18n(LAST_ARC.actionCategories?.[c] ?? c)).join(", ");
  await chat(actor, null, [i18n("LASTARC.MinorLostActions", { name: escape(actor.name), actions: names })]);
}

/* -------------------------------------------- */
/*  Large targets in an area                     */
/* -------------------------------------------- */

/** "+1 die of damage" for a target filling more than one square of this area spell. */
export function largeTargetDice(spell, token) {
  if (!/occupy more than one square within the area of effect take \+1 die/i.test(spell?.system?.special ?? "")) return 0;
  const doc = token?.document ?? token;
  return ((doc?.width ?? 1) * (doc?.height ?? 1)) > 1 ? 1 : 0;
}
