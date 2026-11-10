/**
 * Hiding and noticing (Chapter 5, Stealth p.74 and Perception p.69).
 *
 * Sneak: "To sneak past creatures, your Stealth check must beat their
 * Passive Perception. If the creatures in question are actively
 * searching for you, your Stealth check instead sets the DC for their
 * Perception checks made to notice you. You must have cover or
 * concealment to begin sneaking." The Sneak action rolls Stealth once
 * (with the movement penalties, helpers/movement-talents.mjs) and
 * compares it with every creature on the scene that isn't an ally.
 *
 * The result is a per-observer hidden map on the sneaking actor:
 *   flags[sys].hiding = {stealth, from: [observer token ids], missed: [...],
 *                        scene, camouflage}
 * A token is not drawn for a vision source whose token id is in `from`
 * (the basicSight and lightPerception detection modes are wrapped), so
 * players only see a hidden creature once one of their tokens has
 * noticed it. Scenes without token vision show everything as usual.
 * The "Hidden" status shows while the map has anyone in it; removing the
 * status by hand clears the map, adding it by hand hides the creature
 * from every non-ally at 10 + its Stealth.
 *
 * Notice Targets: "Detecting a target that enters your line of sight is
 * a reaction. Actively trying to find and reveal hidden enemies is a
 * primary action." and "As a minor action, you may attempt to see or
 * hear something that you failed ... to notice previously."
 *  - Passive: when a token move gives an observer line of sight to a
 *    creature hidden from it, the GM's client rolls the observer's
 *    Perception blind against the stored Stealth. The reaction isn't
 *    spent automatically.
 *  - Search: the Search action (primary, or minor to retry ones missed).
 *  - "+5 DC for every 10 squares", "-5 if the target has concealment or
 *    cover, -10 if total": concealment from statuses and light
 *    (helpers/light.mjs); cover isn't tracked, so the GM card says so.
 *  - Keen Scent ignores cover and concealment within 10 squares.
 *  - Wide Scan (Ranger): reroll Perception, keeping the second.
 *
 * Talents: Improved Stealth (reroll sneak checks, keep the second;
 * Sneaky: the higher), Camouflage (concealment even without cover,
 * total concealment with it; no cover needed to begin sneaking).
 */

import { hasTalent, talentUsesSpent, spendTalentUse, keepsAgiWhenFlatFooted } from "./talents.mjs";
import { hasRaceTrait } from "./hero-points.mjs";
import { getActorToken, squaresBetween } from "./threat.mjs";
import { areAllies, areEnemies } from "./sides.mjs";
import { passivePerceptionOf } from "./traps.mjs";
import { lightLevelAt, lightConcealment, hasSenseTrait } from "./light.mjs";
import { rollD20Contested, postD20Roll } from "../dice/core.mjs";
import { LAST_ARC } from "./config.mjs";

const SYS = () => game.system.id;
const i18n = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/** On a sneaking actor: {stealth, from: [token ids], missed: [token ids], scene, camouflage}. */
export const HIDING_FLAG = "hiding";
export const HIDING_STATUS = "hiding";

/* -------------------------------------------- */
/*  Small helpers                                */
/* -------------------------------------------- */

const gmIds = () => game.users.filter(u => u.isGM).map(u => u.id);
const isActiveGM = () => !!game.users.activeGM?.isSelf;

function ownerIds(actor) {
  return game.users.filter(u => !u.isGM && actor?.testUserPermission?.(u, "OWNER")).map(u => u.id);
}

function card(title, lines) {
  return `<div class="last-arc-attack"><strong>${escape(title)}</strong>${lines.filter(Boolean).map(l => `<div class="attack-note">${l}</div>`).join("")}</div>`;
}

async function whisper(actor, title, lines, { owners = false } = {}) {
  const whisperTo = [...new Set([...gmIds(), ...(owners ? ownerIds(actor) : [])])];
  return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), whisper: whisperTo, content: card(title, lines) });
}

async function chat(actor, title, lines) {
  return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: card(title, lines) });
}

async function confirm(title, text) {
  try {
    return await foundry.applications.api.DialogV2.confirm({ window: { title }, content: `<p>${escape(text)}</p>` });
  } catch (err) {
    return false;
  }
}

async function choose(title, text, options) {
  const html = options.map(o => `<option value="${o.value}">${escape(o.label)}</option>`).join("");
  try {
    return await foundry.applications.api.DialogV2.prompt({
      window: { title },
      content: `<p>${escape(text)}</p><select name="pick">${html}</select>`,
      ok: { callback: (event, button) => button.form.elements.pick.value }
    });
  } catch (err) {
    return null;
  }
}

async function spend(actor, category, name) {
  if (await actor.spendAction(category)) return true;
  ui.notifications?.warn(i18n("LASTARC.NoActionAvailable", { name, category: i18n(LAST_ARC.actionCategories[category] ?? category) }));
  return false;
}

/** The d20 face of a check, or null for Take 10/20. */
function d20Of(roll) {
  const die = roll?.dice?.find(d => d.faces === 20);
  return die ? Number(die.total) : null;
}

/** Reroll a d20 check with the same modifier and post it. */
async function rerollCheck(actor, roll, flavor) {
  const face = d20Of(roll);
  if (face === null) return null;
  const total = Number(roll.total) - face;
  const second = await rollD20Contested("1d20 + @total", { total }, actor, { zodiac: true });
  await postD20Roll(second, { actor, flavor });
  return second;
}

function isDown(actor) {
  if (!actor) return true;
  if (actor.statuses?.has("dead") || actor.statuses?.has("unconscious")) return true;
  const hp = actor.system?.resources?.hp;
  return !!hp && typeof hp.value === "number" && hp.max > 0 && hp.value <= 0;
}

/** A token document's centre, from its stored position (not the animation). */
function docCenter(doc) {
  if (typeof doc.getCenterPoint === "function") {
    try { return doc.getCenterPoint(); } catch (err) { /* fall through */ }
  }
  const size = Number(doc.parent?.grid?.size) || canvas.grid?.size || 100;
  return { x: doc.x + ((doc.width ?? 1) * size) / 2, y: doc.y + ((doc.height ?? 1) * size) / 2, elevation: doc.elevation ?? 0 };
}

/** Wall-based line of sight between two token documents. */
export function lineOfSight(a, b) {
  const backend = CONFIG.Canvas?.polygonBackends?.sight;
  if (!backend || !a || !b) return true;
  try {
    return !backend.testCollision(docCenter(a), docCenter(b), { type: "sight", mode: "any" });
  } catch (err) {
    return true;
  }
}

const wrapDoc = (doc) => ({ document: doc, actor: doc.actor, name: doc.name });

/** Keen Scent: a sense trait, a racial trait, or a feature. */
export function hasKeenScent(actor) {
  return hasSenseTrait(actor, "Keen Scent") || hasRaceTrait(actor, "Keen Scent");
}

/* -------------------------------------------- */
/*  The hidden map                               */
/* -------------------------------------------- */

/** The actor's hiding data, or null when it isn't hidden from anyone. */
export function hidingOf(actor) {
  const data = actor?.getFlag?.(SYS(), HIDING_FLAG);
  return data && Array.isArray(data.from) && data.from.length ? data : null;
}

/**
 * Whether a creature is hidden from an observer token.
 * @param {Actor} actor           The (possibly) hidden creature.
 * @param {Token|TokenDocument} observer
 */
export function isHiddenFrom(actor, observer) {
  const id = observer?.document?.id ?? observer?.id;
  return !!id && !!hidingOf(actor)?.from.includes(id);
}

/** Stop hiding altogether: the map, the Hidden status and Camouflage's concealment. */
export async function clearHiding(actor) {
  const data = actor?.getFlag?.(SYS(), HIDING_FLAG);
  if (!data) {
    if (actor?.statuses?.has(HIDING_STATUS)) await actor.toggleStatusEffect(HIDING_STATUS, { active: false });
    return;
  }
  await actor.unsetFlag(SYS(), HIDING_FLAG);
  if (data.camouflage && actor.statuses?.has(data.camouflage)) await actor.toggleStatusEffect(data.camouflage, { active: false });
  if (actor.statuses?.has(HIDING_STATUS)) await actor.toggleStatusEffect(HIDING_STATUS, { active: false });
}

/**
 * Reveal a hidden creature to some observers (token ids), or to all.
 * @param {Actor} actor
 * @param {string[]|"all"} observers
 * @returns {Promise<boolean>} whether anything changed
 */
export async function revealTo(actor, observers = "all") {
  const data = hidingOf(actor);
  if (!data) return false;
  if (observers === "all") { await clearHiding(actor); return true; }
  const from = data.from.filter(id => !observers.includes(id));
  if (from.length === data.from.length) return false;
  if (!from.length) { await clearHiding(actor); return true; }
  await actor.setFlag(SYS(), HIDING_FLAG, { ...data, from, missed: (data.missed ?? []).filter(id => from.includes(id)) });
  return true;
}

/** Record that an observer failed to notice the creature (for the minor-action retry). */
async function markMissed(actor, observerId) {
  const data = hidingOf(actor);
  if (!data || (data.missed ?? []).includes(observerId)) return;
  await actor.setFlag(SYS(), HIDING_FLAG, { ...data, missed: [...(data.missed ?? []), observerId] });
}

/** Set the map and the Hidden status. An empty map clears it instead. */
async function setHiding(actor, data) {
  if (!data.from.length) { await clearHiding(actor); return; }
  await actor.setFlag(SYS(), HIDING_FLAG, data);
  if (!actor.statuses?.has(HIDING_STATUS)) await actor.toggleStatusEffect(HIDING_STATUS, { active: true });
  seedLineOfSight(actor);
}

/** The tokens on the creature's scene that it would be hiding from (not allies, not down). */
function observersOf(token) {
  if (!token || canvas.scene?.id !== token.document.parent?.id) return [];
  return (canvas.tokens?.placeables ?? []).filter(t => t !== token && t.actor && !isDown(t.actor) && !areAllies(token, t));
}

/** "+5 DC for every 10 squares between you and the target." */
function distanceDC(a, b) {
  return 5 * Math.floor(squaresBetween(a, b) / 10);
}

/**
 * The Perception penalty for noticing a hidden token: -5 for concealment,
 * -10 for total (statuses, or light the observer can't see through).
 * Keen Scent ignores it within 10 squares.
 */
function concealmentPenalty(observerActor, observerToken, hiddenToken) {
  if (hasKeenScent(observerActor) && squaresBetween(observerToken, hiddenToken) <= 10) return 0;
  const statuses = hiddenToken.actor?.statuses ?? new Set();
  let penalty = statuses.has("totalConcealment") ? -10 : statuses.has("concealed") ? -5 : 0;
  if (hiddenToken.center) {
    const light = lightConcealment(observerActor, hiddenToken).penalty;
    if (light <= -5) penalty = Math.min(penalty, -10);
    else if (light < 0) penalty = Math.min(penalty, -5);
  }
  return penalty;
}

/* -------------------------------------------- */
/*  Sneak                                        */
/* -------------------------------------------- */

/** While set, the next roll message from this actor goes to the GM only. */
let gmOnlyActorId = null;

/** Run a roll with a sneaking NPC's messages kept to the GM. */
async function gmOnlyFor(actor, fn) {
  if (!actor.hasPlayerOwner) gmOnlyActorId = actor.id;
  try {
    return await fn();
  } finally {
    gmOnlyActorId = null;
  }
}

/** Cover or concealment the system can see: a concealment status, or dim light or darkness. */
function visiblyCovered(actor, own) {
  return actor.statuses?.has("concealed") || actor.statuses?.has("totalConcealment") || lightLevelAt(own.center) !== "bright";
}

/**
 * Roll Stealth (rollSkill: movement, Snipe, Take 10, situational) and
 * offer Improved Stealth's reroll on a sneak.
 * @returns {Promise<number|null>} the total
 */
async function rollStealth(actor, name, { improved = true } = {}) {
  const roll = await gmOnlyFor(actor, () => actor.rollSkill("stealth"));
  if (!roll) return null;
  let total = Number(roll.total) || 0;
  // Improved Stealth: reroll, keeping the second (Sneaky: the higher).
  if (improved && hasTalent(actor, "Improved Stealth") && d20Of(roll) !== null
    && await confirm(name, i18n("LASTARC.StealthImprovedAsk", { total }))) {
    const second = await gmOnlyFor(actor, () => rerollCheck(actor, roll, i18n("LASTARC.StealthImprovedFlavor")));
    if (second) total = hasRaceTrait(actor, "Sneaky") ? Math.max(total, second.total) : second.total;
  }
  return total;
}

/**
 * Compare a Stealth total with candidates' Passive Perception and set
 * the hidden map: hidden from each one beaten, plus `keep` (ids it stays
 * hidden from regardless). Camouflage's concealment comes with it.
 */
async function hideFrom(actor, own, total, candidates, { covered = true, keep = [], vanish = false, title } = {}) {
  const from = [...keep];
  const lines = [];
  for (const t of candidates) {
    const dc = passivePerceptionOf(t.actor) + distanceDC(own, t);
    const beaten = total > dc;
    if (beaten && !from.includes(t.document.id)) from.push(t.document.id);
    lines.push(`${escape(t.name)}: ${i18n("LASTARC.StealthVsPassive", { dc })} ${beaten ? i18n("LASTARC.StealthUnseen") : i18n("LASTARC.StealthSeen")}`);
  }

  // Camouflage: concealment, or total concealment with cover or concealment.
  const old = actor.getFlag(SYS(), HIDING_FLAG);
  let camoStatus = null;
  if (hasTalent(actor, "Camouflage") && from.length) {
    camoStatus = covered ? "totalConcealment" : "concealed";
    if (actor.statuses?.has(camoStatus)) camoStatus = null;
    else await actor.toggleStatusEffect(camoStatus, { active: true });
    if (camoStatus) lines.push(i18n("LASTARC.StealthCamouflage", { status: i18n(camoStatus === "totalConcealment" ? "LASTARC.ConditionTotalConcealment" : "LASTARC.ConditionConcealed") }));
  }

  await setHiding(actor, {
    stealth: total, from, missed: [], scene: own.document.parent?.id ?? null,
    camouflage: camoStatus ?? old?.camouflage ?? null, vanish: vanish || !!old?.vanish
  });

  const heading = title ?? i18n("LASTARC.StealthSneakTitle", { name: actor.name, total });
  await whisper(actor, heading, [
    from.length ? i18n("LASTARC.StealthHiddenFrom", { count: from.length }) : i18n("LASTARC.StealthNoneFooled"),
    ...lines
  ]);
  if (actor.hasPlayerOwner) await whisper(actor, heading, [i18n("LASTARC.StealthSneakPlayer")], { owners: true });
  return from;
}

/** The Sneak action: roll Stealth once and hide from everyone it beats. No action of its own. */
export async function sneak(actor, name = "Sneak", { diverted = false } = {}) {
  const own = getActorToken(actor);
  if (!own) { ui.notifications?.warn(i18n("LASTARC.StealthNeedToken", { name: actor.name })); return false; }
  const camouflage = hasTalent(actor, "Camouflage");

  // "You must have cover or concealment to begin sneaking." Camouflage
  // works without; Create Diversion still needs it.
  let covered = visiblyCovered(actor, own);
  if (!covered) {
    covered = await confirm(name, i18n(camouflage ? "LASTARC.StealthCamouflageCoverAsk" : "LASTARC.StealthNeedCover"));
    if (!covered && !camouflage) return false;
  }

  const total = await rollStealth(actor, name);
  if (total === null) return false;
  await hideFrom(actor, own, total, observersOf(own), { covered });
  if (!diverted) await whisper(actor, name, [i18n("LASTARC.StealthAwareNote")]);
  return true;
}

/* -------------------------------------------- */
/*  Snipe                                        */
/* -------------------------------------------- */

/** On a chat card: {actorUuid, ids} for the Snipe button. */
export const SNIPE_OFFER_FLAG = "snipeOffer";

/**
 * Snipe (p.75): "If you make a ranged attack, while undetected, you may
 * make a Stealth check in order to remain hidden, provided you have
 * concealment or cover. You suffer a -10 penalty to your Stealth check
 * and must attempt this check immediately after the attack." The -10
 * is pre-ticked by rollSkill; the check is against the creatures the
 * attack revealed you to.
 */
export async function snipe(actor, ids) {
  const own = getActorToken(actor);
  if (!own) return false;
  if (!actor.getFlag(SYS(), "rangedAttackThisTurn")) { ui.notifications?.warn(i18n("LASTARC.StealthSnipeTooLate")); return false; }
  if (!visiblyCovered(actor, own) && !(await confirm(i18n("LASTARC.Snipe"), i18n("LASTARC.StealthSnipeCover")))) return false;
  const total = await rollStealth(actor, i18n("LASTARC.Snipe"), { improved: false });
  if (total === null) return false;
  const candidates = ids.map(id => canvas.tokens?.get(id)).filter(t => t?.actor);
  await hideFrom(actor, own, total, candidates, {
    keep: hidingOf(actor)?.from ?? [],
    title: i18n("LASTARC.StealthSnipeTitle", { name: actor.name, total })
  });
  return true;
}

/* -------------------------------------------- */
/*  Vanish                                       */
/* -------------------------------------------- */

/**
 * Vanish (Assassin): "Once per encounter, you may make a Stealth check
 * against the Passive Perception of all creatures within line of
 * sight. If you beat a target's Passive Perception, you gain total
 * concealment against the target until the end of the encounter.
 * Actions other than moving, sneaking, interacting with unattended
 * objects (subject to GM discretion), or your Mark of Death ability
 * immediately end this effect." Kept on the hidden map (hidden is total
 * concealment), marked as Vanish so the encounter's end clears it. No
 * cover needed, and no action of its own.
 */
export async function useVanish(item) {
  const actor = item?.actor;
  if (!actor) return null;
  if (!game.combat?.started) { ui.notifications?.warn(i18n("LASTARC.StealthVanishNoCombat")); return null; }
  if (talentUsesSpent(actor, "Vanish", "encounter") >= 1) {
    ui.notifications?.warn(i18n("LASTARC.TalentNoUsesLeft", { talent: item.name, name: actor.name }));
    return null;
  }
  const own = getActorToken(actor);
  if (!own) { ui.notifications?.warn(i18n("LASTARC.StealthNeedToken", { name: actor.name })); return null; }
  const total = await rollStealth(actor, item.name, { improved: false });
  if (total === null) return null;
  await spendTalentUse(actor, "Vanish", "encounter");
  const inSight = observersOf(own).filter(t => lineOfSight(own.document, t.document));
  const keep = (hidingOf(actor)?.from ?? []).filter(id => !inSight.some(t => t.document.id === id));
  await hideFrom(actor, own, total, inSight, { keep, vanish: true, title: i18n("LASTARC.StealthVanishTitle", { name: actor.name, total }) });
  return true;
}

/** Talents with their own Use flow (talents.mjs#useTalent). */
export const STEALTH_TALENT_USES = {
  "Vanish": useVanish
};

/* -------------------------------------------- */
/*  Create Diversion                             */
/* -------------------------------------------- */

/**
 * Create Diversion (Deception, p.53): "Make a Deception check against a
 * target's Will Defence. If successful, you create a momentary
 * diversion, allowing you to attempt a Stealth check even if the target
 * is aware of you ... as part of your secondary action. You must still
 * be able to hide as normal ... You may use this skill against multiple
 * targets that are in view of you, though your check must beat all of
 * their defences in order to successfully hide." A secondary action;
 * on success it goes straight on to Sneak.
 */
export async function createDiversion(actor, name = "Create Diversion") {
  const own = getActorToken(actor);
  if (!own) { ui.notifications?.warn(i18n("LASTARC.StealthNeedToken", { name: actor.name })); return false; }
  if (!(await spend(actor, "secondary", name))) return false;
  const roll = await actor.rollSkill("deception");
  if (!roll) return false;
  const total = Number(roll.total) || 0;
  const watching = observersOf(own).filter(t => lineOfSight(own.document, t.document));
  const failed = watching.filter(t => total < (Number(t.actor.system?.defences?.will?.total) || 0));
  await whisper(actor, i18n("LASTARC.StealthDiversionTitle", { name: actor.name, total }), [
    ...watching.map(t => `${escape(t.name)}: ${i18n("LASTARC.StealthDiversionVsWill", { will: Number(t.actor.system?.defences?.will?.total) || 0 })} `
      + (failed.includes(t) ? i18n("LASTARC.StealthDiversionNotFooled") : i18n("LASTARC.StealthDiversionFooled")))
  ]);
  if (failed.length) {
    await chat(actor, name, [i18n("LASTARC.StealthDiversionFailed", { name: escape(actor.name) })]);
    return true;
  }
  await chat(actor, name, [i18n("LASTARC.StealthDiversionWorked", { name: escape(actor.name) })]);
  await sneak(actor, name, { diverted: true });
  return true;
}

/* -------------------------------------------- */
/*  Attacks, spells and actions                  */
/* -------------------------------------------- */

/** Actions that don't end Invisibility or Vanish: moving, sneaking, interacting. */
const QUIET_ACTIONS = ["Move", "Shift", "Crawl", "Sprint", "Disengage", "Increase Speed", "Sneak", "Interacting with an Item",
  "Retrieve a Stored Item", "Fall Prone", "Standing Up"];

/** The Invisibility spell's effects on an actor. */
function invisibilityEffects(actor) {
  return (actor?.effects ?? []).filter(e => e.getFlag(SYS(), "spellEffect")?.group === INVISIBILITY_GROUP);
}

/** End Invisibility, with a note. */
async function endInvisibility(actor) {
  const ids = invisibilityEffects(actor).map(e => e.id);
  if (!ids.length) return null;
  await actor.applyDispel({ effectIds: ids });
  return i18n("LASTARC.StealthInvisibilityEnds", { name: escape(actor.name) });
}

/**
 * After an action from the action list: anything but moving, sneaking
 * or interacting ends Invisibility and Vanish (Mark of Death doesn't end
 * Vanish).
 */
export async function stealthAfterAction(actor, actionName) {
  if (!actor || QUIET_ACTIONS.some(n => String(actionName ?? "").toLowerCase() === n.toLowerCase())) return;
  const notes = [];
  const invisible = await endInvisibility(actor);
  if (invisible) notes.push(invisible);
  if (hidingOf(actor)?.vanish && String(actionName).toLowerCase() !== "mark of death") {
    await clearHiding(actor);
    notes.push(i18n("LASTARC.StealthVanishEnds", { name: escape(actor.name) }));
  }
  if (notes.length) await chat(actor, actionName, notes);
}

/**
 * "Making attacks, casting spells, etc. immediately reveals your
 * location to anyone within line of sight." Also ends Invisibility and
 * Vanish. After a ranged attack, a Snipe button offers to stay hidden
 * from the ones it revealed you to.
 */
export async function revealOnAttack(actor, { ranged = false, spell = false } = {}) {
  if (!actor) return;
  const notes = [];
  const invisible = await endInvisibility(actor);
  if (invisible) notes.push(invisible);
  const data = hidingOf(actor);
  const own = getActorToken(actor);
  let revealed = [];
  if (data && own) {
    if (data.vanish) {
      revealed = [...data.from];
      await clearHiding(actor);
      notes.push(i18n("LASTARC.StealthVanishEnds", { name: escape(actor.name) }));
    } else {
      const scene = own.document.parent;
      revealed = data.from.filter(id => { const d = scene.tokens.get(id); return d && lineOfSight(own.document, d); });
      if (revealed.length) {
        await revealTo(actor, revealed);
        notes.push(i18n("LASTARC.StealthRevealed", { name: escape(actor.name), count: revealed.length }));
      }
    }
  }
  if (!notes.length) return;
  const content = card(actor.name, notes);
  const offer = ranged && !spell && revealed.length && !data?.vanish;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    whisper: [...new Set([...gmIds(), ...ownerIds(actor)])],
    content,
    flags: offer ? { [SYS()]: { [SNIPE_OFFER_FLAG]: { actorUuid: actor.uuid, ids: revealed } } } : {}
  });
}

/**
 * Before an attack roll: the attacker hidden from its target makes the
 * target flat-footed against it ("cannot detect the attacker", p.167);
 * a target hidden from the attacker has total concealment (-5), and
 * can't normally be targeted at all.
 * @returns {{defence: number, concealment: number, notes: string[], unseen: boolean}}
 */
export function hiddenAttackShift(attacker, targetToken) {
  const out = { defence: 0, concealment: 0, notes: [], unseen: false };
  const target = targetToken?.actor;
  if (!attacker || !target) return out;
  const own = getActorToken(attacker);
  if (own && isHiddenFrom(attacker, targetToken)) {
    out.unseen = true;
    const agi = keepsAgiWhenFlatFooted(target) ? 0 : Math.max(0, Number(target.system.defences?.reflex?.attrMod) || 0);
    out.defence -= agi;
    out.notes.push(i18n("LASTARC.StealthUnseenAttacker", { name: escape(target.name), value: agi }));
  }
  // Determining Awareness: a surprised defender that noticed this attacker isn't flat-footed against it.
  const aware = awareOfAttacker(target, attacker);
  if (aware) {
    out.defence += aware;
    out.notes.push(i18n("LASTARC.StealthAwareOf", { name: escape(target.name), value: aware }));
  }
  if (own && isHiddenFrom(target, own)) {
    out.concealment = -5;
    out.notes.push(i18n("LASTARC.StealthHiddenTarget", { name: escape(target.name) }));
  }
  return out;
}

/** Whether the attacker is hidden from this target (Backstab, Ambuscade, Deadly Range). */
export function attackerUnseenBy(attacker, targetToken) {
  return !!targetToken?.actor && isHiddenFrom(attacker, targetToken);
}

/* -------------------------------------------- */
/*  Surprise: Determining Awareness              */
/* -------------------------------------------- */

/** On a surprised defender: {combatId, of: [attacker actor uuids]} it isn't flat-footed against. */
export const AWARE_FLAG = "awareOf";

/** Ref the defender gets back against an attacker it noticed (its Agi lost to Flat-Footed). */
export function awareOfAttacker(defender, attacker) {
  const flag = defender?.getFlag?.(SYS(), AWARE_FLAG);
  if (!flag || !attacker || flag.combatId !== game.combat?.id || !flag.of?.includes(attacker.uuid)) return 0;
  if (!defender.statuses?.has("flatFooted")) return 0;
  return Math.max(0, Number(defender.system.defences?.reflex?.flatFootedLoss) || 0);
}

/**
 * Determining Awareness (p.167): "When initiative is rolled for a
 * surprise attack, the GM may allow the defenders to roll their
 * perception checks. If you beat all of the attackers' stealth checks
 * and act before all attackers, you are not flat-footed during your
 * turn. Any defending party members whose Passive Perception is greater
 * than the Stealth check of any attacking character or creature is not
 * considered flat-footed against that attacker (assuming they act
 * before the attacker)." Avoid Surprise (p.68) is that Perception
 * check, as a reaction.
 *
 * Only attackers that sneaked have a Stealth check (their hidden map);
 * with none, the surprise round stays the GM's call. Each surprised
 * defender rolls Perception once, blind (GM only).
 * @param {Combat} combat
 * @returns {Promise<Map<string, {aware: boolean, awareOf: string[]}>>} by combatant id
 */
export async function surpriseAwareness(combat) {
  const out = new Map();
  const turns = combat.turns ?? [];
  const enemies = (a, b) => !!a.token && !!b.token && areEnemies(a.token, b.token);
  const surprised = turns.filter(c => c.actor?.statuses?.has("surprised"));
  if (!surprised.length) return out;
  for (const d of surprised) {
    const myIdx = turns.indexOf(d);
    const attackers = turns.filter(c => c.actor && !c.actor.statuses?.has("surprised") && enemies(c, d));
    const sneaking = attackers.filter(a => Number.isFinite(hidingOf(a.actor)?.stealth));
    if (!sneaking.length) continue;
    const total = Number(d.actor.system?.skills?.perception?.total) || 0;
    const roll = await new Roll("1d20 + @total", { total }).evaluate();
    const passive = passivePerceptionOf(d.actor);
    const actsFirst = attackers.every(a => turns.indexOf(a) > myIdx);
    const beatsAll = sneaking.every(a => roll.total >= hidingOf(a.actor).stealth);
    const awareOf = sneaking.filter(a => turns.indexOf(a) > myIdx && passive > hidingOf(a.actor).stealth).map(a => a.actor.uuid);
    out.set(d.id, { aware: actsFirst && beatsAll, awareOf });
    const lines = sneaking.map(a => `${escape(a.name)}: ${i18n("LASTARC.StealthAwarenessLine", { stealth: hidingOf(a.actor).stealth })} `
      + (roll.total >= hidingOf(a.actor).stealth ? i18n("LASTARC.StealthNoticed") : i18n("LASTARC.StealthMissed"))
      + (awareOf.includes(a.actor.uuid) ? ` ${i18n("LASTARC.StealthAwarenessPassive", { passive })}` : ""));
    lines.push(i18n(actsFirst && beatsAll ? "LASTARC.StealthAwarenessReady" : "LASTARC.StealthAwarenessNotReady", { name: escape(d.name) }));
    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor: d.actor }),
      flavor: card(i18n("LASTARC.StealthAwarenessTitle", { name: d.name }), lines)
    }, { rollMode: "blindroll" });
  }
  return out;
}

/* -------------------------------------------- */
/*  Invisibility                                 */
/* -------------------------------------------- */

const INVISIBILITY_GROUP = "invisibility";
const INVISIBILITY_STEALTH = { 20: 0, 25: 2, 30: 5, 35: 10 };

/**
 * Invisibility (Blue): "Target gains concealment from all creatures for
 * the duration of the encounter" (+2/+5/+10 to Stealth at the higher
 * tiers). One effect for the encounter that carries the Concealed status
 * and the Stealth bonus, so Dispel and the encounter's end take both.
 * "Actions other than moving, sneaking, or interacting with unattended
 * objects ... immediately end this spell's effects": stealthAfterAction
 * and revealOnAttack.
 * @returns {Promise<string[]>} chat notes
 */
export async function castInvisibility(caster, spell, tier, targets) {
  const bonus = INVISIBILITY_STEALTH[Number(tier?.threshold)] ?? 0;
  const notes = [];
  for (const target of targets) {
    if (!target) continue;
    await target.applySpellEffect({
      name: bonus ? `${spell.name} (+${bonus} Stealth)` : spell.name,
      img: spell.img,
      changes: bonus ? [{ key: "system.skills.stealth.misc", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: String(bonus) }] : [],
      statuses: ["concealed"],
      flag: {
        group: INVISIBILITY_GROUP, spell: spell.name, school: spell.system?.school ?? null, caster: caster.uuid,
        until: "encounter", turns: 0, dispellable: true
      }
    });
    notes.push(i18n("LASTARC.StealthInvisibilityCast", { name: escape(target.name), bonus }));
  }
  return notes;
}

/* -------------------------------------------- */
/*  Search                                       */
/* -------------------------------------------- */

/** The Search action: primary, or minor to retry ones missed before. */
export async function search(actor, name = "Search") {
  const own = getActorToken(actor);
  if (!own) { ui.notifications?.warn(i18n("LASTARC.StealthNeedToken", { name: actor.name })); return false; }
  const id = own.document.id;
  const hidden = (canvas.tokens?.placeables ?? []).filter(t => t !== own && t.actor && isHiddenFrom(t.actor, own));
  const missed = hidden.filter(t => (hidingOf(t.actor)?.missed ?? []).includes(id));

  let category = "primary";
  if (missed.length) {
    category = await choose(name, i18n("LASTARC.StealthSearchMode"), [
      { value: "primary", label: i18n("LASTARC.StealthSearchPrimary") },
      { value: "minor", label: i18n("LASTARC.StealthSearchMinor") }
    ]);
    if (!category) return false;
  }
  if (!(await spend(actor, category, name))) return false;

  const roll = await actor.rollSkill("perception");
  if (!roll) return false;
  let total = Number(roll.total) || 0;
  // Wide Scan (Ranger): reroll Perception, keeping the second.
  if (hasTalent(actor, "Wide Scan") && d20Of(roll) !== null && await confirm(name, i18n("LASTARC.StealthWideScanAsk", { total }))) {
    const second = await rerollCheck(actor, roll, i18n("LASTARC.StealthWideScanFlavor"));
    if (second) total = second.total;
  }

  const lines = [];
  const found = [];
  for (const t of (category === "minor" ? missed : hidden)) {
    const data = hidingOf(t.actor);
    if (!lineOfSight(own.document, t.document)) { lines.push(i18n("LASTARC.StealthNoSight", { name: escape(t.name) })); continue; }
    const penalty = concealmentPenalty(actor, own, t) - distanceDC(own, t);
    const result = total + penalty;
    const ok = result >= data.stealth;
    lines.push(i18n("LASTARC.StealthSearchLine", { name: escape(t.name), result, stealth: data.stealth, penalty }) + " "
      + (ok ? i18n("LASTARC.StealthNoticed") : i18n("LASTARC.StealthMissed")));
    if (ok) { found.push(t.name); await revealTo(t.actor, [id]); }
    else await markMissed(t.actor, id);
  }
  lines.push(i18n("LASTARC.StealthCoverNote"));
  await whisper(actor, i18n("LASTARC.StealthSearchTitle", { name: actor.name, total }), lines);
  await chat(actor, name, [found.length
    ? i18n("LASTARC.StealthFound", { names: found.map(escape).join(", ") })
    : i18n("LASTARC.StealthFoundNothing", { name: escape(actor.name) })]);
  return true;
}

/* -------------------------------------------- */
/*  Noticing on the move (GM)                    */
/* -------------------------------------------- */

/** Last known line of sight, `${observerId}|${hiddenId}` -> boolean (GM client only). */
const sight = new Map();

function hiddenDocsOn(scene) {
  return (scene?.tokens?.contents ?? []).filter(d => d.actor && hidingOf(d.actor));
}

/** Record the current line of sight for every observer of a hidden creature. */
function seedLineOfSight(actor) {
  if (!isActiveGM() || !canvas?.ready) return;
  for (const doc of actor.getActiveTokens?.(false, true) ?? []) {
    if (doc.parent?.id !== canvas.scene?.id) continue;
    for (const observerId of hidingOf(actor)?.from ?? []) {
      const observer = doc.parent.tokens.get(observerId);
      if (observer) sight.set(`${observerId}|${doc.id}`, lineOfSight(observer, doc));
    }
  }
}

/** A blind Perception roll for an observer that just gained sight of a hidden creature. */
async function passiveNotice(observerDoc, hiddenDoc) {
  const observer = observerDoc.actor;
  const data = hidingOf(hiddenDoc.actor);
  if (!observer || !data || isDown(observer)) return;
  const total = Number(observer.system?.skills?.perception?.total) || 0;
  const roll = await new Roll("1d20 + @total", { total }).evaluate();
  const penalty = concealmentPenalty(observer, observerDoc.object ?? wrapDoc(observerDoc), hiddenDoc.object ?? wrapDoc(hiddenDoc))
    - distanceDC(wrapDoc(observerDoc), wrapDoc(hiddenDoc));
  const result = roll.total + penalty;
  const ok = result >= data.stealth;
  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor: observer }),
    flavor: card(i18n("LASTARC.StealthPassiveTitle", { name: observerDoc.name, hidden: hiddenDoc.name }), [
      i18n("LASTARC.StealthSearchLine", { name: escape(hiddenDoc.name), result, stealth: data.stealth, penalty }) + " "
        + (ok ? i18n("LASTARC.StealthNoticed") : i18n("LASTARC.StealthMissed")),
      i18n("LASTARC.StealthPassiveReaction")
    ])
  }, { rollMode: "blindroll" });
  if (ok) await revealTo(hiddenDoc.actor, [observerDoc.id]);
  else await markMissed(hiddenDoc.actor, observerDoc.id);
}

async function onTokenMoved(doc, changes) {
  if (!isActiveGM() || !("x" in changes || "y" in changes || "elevation" in changes)) return;
  if (doc.parent?.id !== canvas.scene?.id) return;
  for (const hiddenDoc of hiddenDocsOn(doc.parent)) {
    const from = hidingOf(hiddenDoc.actor).from;
    const observers = hiddenDoc.id === doc.id ? from : (from.includes(doc.id) ? [doc.id] : []);
    for (const observerId of observers) {
      const observerDoc = doc.parent.tokens.get(observerId);
      if (!observerDoc) continue;
      const key = `${observerId}|${hiddenDoc.id}`;
      const now = lineOfSight(observerDoc, hiddenDoc);
      const before = sight.get(key);
      sight.set(key, now);
      if (now && before === false) await passiveNotice(observerDoc, hiddenDoc);
    }
  }
}

/* -------------------------------------------- */
/*  Drawing hidden tokens                        */
/* -------------------------------------------- */

function wrapDetectionModes() {
  for (const id of ["basicSight", "lightPerception"]) {
    const mode = CONFIG.Canvas?.detectionModes?.[id];
    if (!mode || mode._lastArcHiding || typeof mode._canDetect !== "function") continue;
    const original = mode._canDetect;
    mode._canDetect = function (visionSource, target) {
      const observerId = visionSource?.object?.document?.id;
      if (observerId && target?.actor && isHiddenFrom(target.actor, { id: observerId })) return false;
      return original.call(this, visionSource, target);
    };
    mode._lastArcHiding = true;
  }
}

function refreshHiddenTokens() {
  if (!canvas?.ready) return;
  canvas.perception?.update?.({ refreshVision: true });
  for (const t of canvas.tokens?.placeables ?? []) t.renderFlags?.set?.({ refreshVisibility: true });
}

const touchesHiding = (changes) => foundry.utils.hasProperty(changes, `flags.${SYS()}.${HIDING_FLAG}`)
  || foundry.utils.hasProperty(changes, `flags.${SYS()}.-=${HIDING_FLAG}`);

/* -------------------------------------------- */
/*  Hooks                                        */
/* -------------------------------------------- */

export function registerStealthHooks() {
  Hooks.once("setup", wrapDetectionModes);

  // Only the GM's copy of a sneaking NPC's roll.
  Hooks.on("preCreateChatMessage", (message) => {
    if (!gmOnlyActorId || message.speaker?.actor !== gmOnlyActorId || !message.rolls?.length) return;
    message.updateSource({ whisper: gmIds(), blind: false });
  });

  Hooks.on("updateActor", (actor, changes) => {
    if (!touchesHiding(changes)) return;
    refreshHiddenTokens();
    if (hidingOf(actor)) seedLineOfSight(actor);
  });

  Hooks.on("updateToken", (doc, changes) => {
    if (changes.delta && touchesHiding(changes.delta)) refreshHiddenTokens();
    onTokenMoved(doc, changes);
  });

  // Snipe: a button on the reveal card, for the attacker's owners.
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const offer = message.getFlag(SYS(), SNIPE_OFFER_FLAG);
    if (!offer || message.getFlag(SYS(), "snipeUsed")) return;
    const actor = fromUuidSync(offer.actorUuid);
    if (!actor?.isOwner) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "last-arc-reroll-button";
    button.textContent = i18n("LASTARC.StealthSnipeButton");
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      if (await snipe(actor, offer.ids ?? [])) await message.setFlag(SYS(), "snipeUsed", true);
      else button.disabled = false;
    });
    (html.querySelector?.(".message-content") ?? html)?.appendChild?.(button);
  });

  // Vanish lasts "until the end of the encounter".
  Hooks.on("deleteCombat", async (combat) => {
    if (!isActiveGM()) return;
    for (const c of combat.combatants) {
      if (c.actor && hidingOf(c.actor)?.vanish) await clearHiding(c.actor);
    }
  });

  Hooks.on("canvasReady", () => {
    sight.clear();
    for (const doc of hiddenDocsOn(canvas.scene)) seedLineOfSight(doc.actor);
  });

  // The Hidden status by hand: off clears the map; on hides from every non-ally.
  Hooks.on("deleteActiveEffect", (effect, options, userId) => {
    if (userId !== game.user.id || !effect.statuses?.has(HIDING_STATUS)) return;
    const actor = effect.parent;
    if (actor instanceof Actor && actor.getFlag(SYS(), HIDING_FLAG)) clearHiding(actor);
  });
  Hooks.on("createActiveEffect", (effect, options, userId) => {
    if (userId !== game.user.id || !effect.statuses?.has(HIDING_STATUS)) return;
    const actor = effect.parent;
    if (!(actor instanceof Actor) || actor.getFlag(SYS(), HIDING_FLAG)) return;
    const own = getActorToken(actor);
    const from = observersOf(own).map(t => t.document.id);
    if (!from.length) return;
    const stealth = 10 + (Number(actor.system?.skills?.stealth?.total) || 0);
    actor.setFlag(SYS(), HIDING_FLAG, { stealth, from, missed: [], scene: own?.document.parent?.id ?? null, camouflage: null })
      .then(() => seedLineOfSight(actor));
  });
}
