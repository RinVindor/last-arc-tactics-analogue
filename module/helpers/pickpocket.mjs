/**
 * Pickpocket (Chapter 5, Stealth, p.75): "As a primary action, you may
 * attempt to lift a small, hand-sized object from a target within your
 * reach. Make a Stealth check against the target's Passive Perception
 * +5. If you fail by 4 or less, you are unable to take the item, but the
 * target remains unaware of your attempt. If you fail by 5 or more, you
 * are unable to take the item and the target is alerted to the
 * attempted theft. If successful, roll a d% to determine the item gained
 * from the target's steal list. Each time you attempt to steal from the
 * same target, within a 24 hour period, the DC increases by +5."
 *
 * What can be taken is a world setting:
 *  - "steal" (default, the book): the creature's Steal list, kept as the
 *    book prints it ("Moondust (5%), Antidote (20%)") in
 *    system.npc.steal on NPCs and beasts. The d% gives the first entry
 *    whose percentage is at or above the roll; over the highest, nothing.
 *  - "gear": anything physical the creature carries on its person that
 *    makes sense to lift, picked at random: weapons, armour, shields,
 *    accessories, gear, materials, ammunition, instruments and its coin
 *    purse. Never natural attacks or natural armour (their own item
 *    types), prosthetics, bags, worn body armour, a weapon it wields in
 *    two hands, or anything stored off its person.
 * "Summoned creatures have neither loot nor steal percentages."
 *
 * Talents and gear:
 *  - Swindle (Charlatan): Deception in place of Stealth; the target's
 *    attitude counts and Outwit treats it a step better
 *    (helpers/attitudes.mjs). "The target will soon realize what has
 *    transpired."
 *  - Grand Scheme (Purloiner): once per day, Swindle every target within
 *    4 squares (and line of sight).
 *  - Larceny (Purloiner): a successful Swindle also takes the target's
 *    beneficial dispellable effects for the rest of their duration.
 *  - Cutpurse (Thief): reroll the Stealth check, keeping the second
 *    (Sneaky: the higher).
 *  - Rob Blind (Purloiner): each attempt raises the DC by 2, not 5.
 *  - Treasure Hunter (Purloiner): +half the Purloiner level (max +5) to
 *    every steal percentage.
 *  - Thieves' Jambiya: against a target it damaged this turn, reroll the
 *    d%, keeping the second.
 *  - Stab and Grab (Thief): its free pickpocket is a button on the
 *    attack's chat card.
 */

import { hasTalent, talentUsesSpent, spendTalentUse } from "./talents.mjs";
import { hasFeature, classLevelOf, askSituationalBonus } from "./gear-rules.mjs";
import { hasRaceTrait } from "./hero-points.mjs";
import { isNamed } from "./item-keys.mjs";
import { getActorToken, squaresBetween, threatReach } from "./threat.mjs";
import { effectiveHandedness } from "./weapon-size.mjs";
import { passivePerceptionOf } from "./traps.mjs";
import { attitudeCheckOptions, applyAttitudeModifier } from "./attitudes.mjs";
import { transferDispellable } from "./dispel.mjs";
import { actorsOpposed } from "./sides.mjs";
import { runAsGM } from "./summoning.mjs";
import { getCurrencyDefinitions, CURRENCY_PERSONAL_KEY } from "./currencies.mjs";
import { rollD20Contested, postD20Roll } from "../dice/core.mjs";
import { LAST_ARC } from "./config.mjs";

const SYS = () => game.system.id;
const i18n = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));

export const PICKPOCKET_SETTING = "pickpocketSource";
/** On a target: [{by: thief uuid, time: worldTime}] pickpocket attempts. */
export const PICKPOCKET_LOG_FLAG = "pickpocketLog";
/** On a chat message: {thiefUuid, tokenUuid} for a free pickpocket button. */
export const PICKPOCKET_OFFER_FLAG = "pickpocketOffer";
const DAY = 86400;

/* -------------------------------------------- */
/*  Setting                                      */
/* -------------------------------------------- */

export function registerPickpocketSettings() {
  game.settings.register(SYS(), PICKPOCKET_SETTING, {
    name: "LASTARC.PickpocketSettingName",
    hint: "LASTARC.PickpocketSettingHint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      steal: "LASTARC.PickpocketSettingSteal",
      gear: "LASTARC.PickpocketSettingGear"
    },
    default: "steal"
  });
}

/** "steal" (the book's Steal list) or "gear" (anything sensible it carries). */
export function pickpocketSource() {
  try { return game.settings.get(SYS(), PICKPOCKET_SETTING) ?? "steal"; } catch (err) { return "steal"; }
}

/* -------------------------------------------- */
/*  What can be taken                            */
/* -------------------------------------------- */

/**
 * The book's Steal line as entries, lowest percentage first.
 * "Alchemy Kit, (20%), Medical Kit (50%), 300gp (95%)" gives
 * [{name: "Alchemy Kit", chance: 20}, ..., {name: "300gp", chance: 95, coin: 300}].
 * @param {string} text
 * @returns {{name: string, chance: number, coin: number|null}[]}
 */
export function parseStealList(text) {
  const out = [];
  const re = /([^,()]+?)\s*,?\s*\((\d+)\s*%\)/g;
  let m;
  while ((m = re.exec(String(text ?? "")))) {
    const name = m[1].replace(/^\s*(and\s+)?/i, "").trim();
    if (!name) continue;
    const coinMatch = name.match(/^([\d,]+)\s*gp$/i);
    out.push({ name, chance: Number(m[2]), coin: coinMatch ? Number(coinMatch[1].replace(/,/g, "")) : null });
  }
  return out.sort((a, b) => a.chance - b.chance);
}

/** The Steal list text on an NPC or beast ("" for anything else). */
export function stealListOf(actor) {
  return String(actor?.system?.npc?.steal ?? "");
}

const LIFTABLE_TYPES = ["weapon", "armor", "gear", "material", "instrument", "accessory", "ammunition"];

/** Whether an item is stored on its carrier's person (not off person, directly or in a bag). */
function onPerson(item) {
  const actor = item.actor;
  const bag = item.system.containerId ? actor?.items.get(item.system.containerId) : null;
  return !(bag ?? item).system.dividerId;
}

/** "All gear": the items on the creature's person a pickpocket could lift. */
export function liftableItems(actor) {
  return (actor?.items ?? []).filter(i => {
    if (!LIFTABLE_TYPES.includes(i.type) || !(Number(i.system.quantity) > 0) || !onPerson(i)) return false;
    // Worn body armour isn't a hand-sized object.
    if (i.type === "armor" && i.system.category !== "shield" && i.system.equipped) return false;
    // Nor is a weapon it's holding in two hands.
    if (i.type === "weapon" && i.system.equipped && effectiveHandedness(i, actor) === "two") return false;
    return true;
  });
}

/** The coin on the creature's person: {id, amount} of the first currency it has, or null. */
function personalPurse(actor) {
  const purse = actor?.system?.currency?.[CURRENCY_PERSONAL_KEY] ?? {};
  const ids = Object.entries(purse).filter(([, v]) => Number(v) > 0);
  return ids.length ? Object.fromEntries(ids.map(([k, v]) => [k, Number(v)])) : null;
}

const isSummoned = (actor) => !!actor?.getFlag?.(SYS(), "summoned");

/* -------------------------------------------- */
/*  Helpers                                      */
/* -------------------------------------------- */

async function confirm(title, text) {
  try {
    return await foundry.applications.api.DialogV2.confirm({ window: { title }, content: `<p>${escape(text)}</p>` });
  } catch (err) {
    return false;
  }
}

function card(title, lines) {
  return `<div class="last-arc-attack"><strong>${escape(title)}</strong>${lines.filter(Boolean).map(l => `<div class="attack-note">${l}</div>`).join("")}</div>`;
}

async function chat(actor, title, lines, { gmOnly = false } = {}) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: card(title, lines),
    whisper: gmOnly ? ChatMessage.getWhisperRecipients("GM").map(u => u.id) : undefined
  });
}

const skillTotal = (actor, key) => Number(actor.system.skills?.[key]?.total) || 0;

/** Attempts by this thief on this target within the last 24 hours of world time. */
function recentAttempts(target, thief) {
  const now = Number(game.time?.worldTime) || 0;
  return (target.getFlag(SYS(), PICKPOCKET_LOG_FLAG) ?? []).filter(e => now - (Number(e.time) || 0) < DAY && e.by === thief.uuid);
}

async function logAttempt(target, thief) {
  const now = Number(game.time?.worldTime) || 0;
  const kept = (target.getFlag(SYS(), PICKPOCKET_LOG_FLAG) ?? []).filter(e => now - (Number(e.time) || 0) < DAY);
  await target.setFlag(SYS(), PICKPOCKET_LOG_FLAG, [...kept, { by: thief.uuid, time: now }]);
}

/** Treasure Hunter: half the Purloiner level, at most +5. */
function treasureHunterBonus(actor) {
  if (!hasFeature(actor, "Treasure Hunter")) return 0;
  return Math.min(5, Math.floor(classLevelOf(actor, "Purloiner") / 2));
}

const hasJambiya = (actor) => actor.items.some(i => i.type === "weapon" && i.system.equipped && isNamed(i, "Thieves' Jambiya"));

/** The d% roll on a Steal list: the entry won, or null. */
async function rollStealList(thief, target, entries) {
  const bonus = treasureHunterBonus(thief);
  const pick = (total) => entries.find(e => total <= Math.min(100, e.chance + bonus)) ?? null;
  let roll = await new Roll("1d100").evaluate();
  const notes = [i18n("LASTARC.PickpocketD100", { total: roll.total })];
  if (bonus) notes.push(i18n("LASTARC.PickpocketTreasureHunter", { bonus }));
  if (!pick(roll.total) && hasJambiya(thief)
      && await confirm("Thieves' Jambiya", i18n("LASTARC.PickpocketJambiyaPrompt", { name: target.name, total: roll.total }))) {
    roll = await new Roll("1d100").evaluate();
    notes.push(i18n("LASTARC.PickpocketJambiya", { total: roll.total }));
  }
  return { entry: pick(roll.total), notes };
}

/* -------------------------------------------- */
/*  The action                                   */
/* -------------------------------------------- */

/**
 * The Pickpocket action (spends its own primary action unless free).
 * @param {Actor} actor
 * @param {string} [name]
 * @param {object} [options]
 * @param {boolean} [options.free]        Stab and Grab's free check: no action spent.
 * @param {Token} [options.token]         The target; defaults to the user's target(s).
 * @returns {Promise<boolean>} whether it was used
 */
export async function pickpocket(actor, name = "Pickpocket", { free = false, token = null } = {}) {
  let tokens = token ? [token] : Array.from(game.user.targets).filter(t => t.actor && t.actor !== actor);
  if (!tokens.length) { ui.notifications?.warn(i18n("LASTARC.SkillActNeedTarget", { action: name })); return false; }

  // Swindle: Deception in place of Stealth (Stab and Grab's free check is a Stealth check).
  const swindle = !free && hasTalent(actor, "Swindle")
    && await confirm("Swindle", i18n("LASTARC.PickpocketSwindlePrompt"));
  // Grand Scheme: once per day, Swindle every target within 4 squares.
  const scheme = swindle && tokens.length > 1 && hasTalent(actor, "Grand Scheme")
    && talentUsesSpent(actor, "grandScheme", "day") < 1
    && await confirm("Grand Scheme", i18n("LASTARC.PickpocketGrandSchemePrompt", { count: tokens.length }));
  if (!scheme) tokens = tokens.slice(0, 1);

  const own = getActorToken(actor);
  const range = scheme ? 4 : Math.max(1, own ? threatReach(own) : 1);
  const far = own ? tokens.filter(t => squaresBetween(own, t) > range) : [];
  if (far.length) { ui.notifications?.warn(i18n("LASTARC.SkillActOutOfReach", { name: far.map(t => t.name).join(", ") })); return false; }

  // Situational modifiers: the book's +/-2 circumstances, and the
  // target's attitude for a Deception (Swindle) check.
  const skillKey = swindle ? "deception" : "stealth";
  const label = swindle ? "Swindle" : name;
  const attitude = swindle && !scheme ? await attitudeCheckOptions(actor, "deception") : { rules: [], context: null };
  const situational = await askSituationalBonus(actor, skillKey, label, [
    { source: i18n("LASTARC.PickpocketCircumstance"), value: 2, label: i18n("LASTARC.PickpocketFavourable"), checked: false },
    { source: i18n("LASTARC.PickpocketCircumstance"), value: -2, label: i18n("LASTARC.PickpocketUnfavourable"), checked: false },
    ...attitude.rules
  ]);
  if (situational === null) return false;
  applyAttitudeModifier(attitude.context, situational);

  if (!free && !(await actor.spendAction("primary"))) {
    ui.notifications?.warn(i18n("LASTARC.NoActionAvailable", { name, category: i18n(LAST_ARC.actionCategories.primary) }));
    return false;
  }
  if (scheme) await spendTalentUse(actor, "grandScheme", "day");

  const step = hasFeature(actor, "Rob Blind") ? 2 : 5;
  const dcOf = (t) => passivePerceptionOf(t.actor) + 5 + step * recentAttempts(t.actor, actor).length;
  const dcs = new Map(tokens.map(t => [t, dcOf(t)]));
  const total = skillTotal(actor, skillKey) + situational.value;
  let roll = await rollD20Contested("1d20 + @total", { total }, actor, { zodiac: true });
  const header = [
    scheme ? i18n("LASTARC.PickpocketGrandScheme") : null,
    swindle ? i18n("LASTARC.PickpocketSwindleNote") : null,
    situational.note ? escape(situational.note.trim()) : null
  ];
  // The DC stays with the GM: Passive Perception isn't the players' to see.
  await postD20Roll(roll, { actor, flavor: card(label, header) });
  await chat(actor, label, tokens.map(t => i18n("LASTARC.PickpocketDcGm", { name: escape(t.name), dc: dcs.get(t) })), { gmOnly: true });

  // Cutpurse: reroll a failed Stealth check, keeping the second (Sneaky: the higher).
  const failedAny = () => tokens.some(t => roll.total < dcs.get(t));
  if (!swindle && hasTalent(actor, "Cutpurse") && failedAny()
      && await confirm("Cutpurse", i18n("LASTARC.PickpocketCutpursePrompt", { total: roll.total }))) {
    const first = roll.total;
    const again = await rollD20Contested("1d20 + @total", { total }, actor, { zodiac: true });
    const sneaky = hasRaceTrait(actor, "Sneaky");
    roll = (sneaky && first > again.total) ? roll : again;
    await postD20Roll(again, { actor, flavor: card("Cutpurse", [i18n(sneaky ? "LASTARC.PickpocketCutpurseHigher" : "LASTARC.PickpocketCutpurseSecond", { kept: roll.total })]) });
  }

  for (const t of tokens) await resolveTarget(actor, t, { total: roll.total, dc: dcs.get(t), swindle });
  return true;
}

/** One target's outcome: alerted, unaware, or robbed. */
async function resolveTarget(thief, token, { total, dc, swindle }) {
  const target = token.actor;
  await logAttempt(target, thief);
  const title = swindle ? "Swindle" : "Pickpocket";
  if (total < dc) {
    const alerted = dc - total >= 5;
    // The players learn only that nothing was taken; the GM learns whether the target noticed.
    await chat(thief, title, [i18n("LASTARC.PickpocketFailed", { name: escape(token.name) })]);
    await chat(thief, title, [i18n(alerted ? "LASTARC.PickpocketAlerted" : "LASTARC.PickpocketUnaware", { name: escape(token.name) })], { gmOnly: true });
    return;
  }
  if (isSummoned(target)) {
    await chat(thief, title, [i18n("LASTARC.PickpocketSummoned", { name: escape(token.name) })]);
    return;
  }
  const lines = [];
  const take = await chooseTake(thief, target, lines);
  if (take) {
    const result = await runAsGM("pickpocketTake", { thiefUuid: thief.uuid, targetUuid: target.uuid, ...take });
    lines.push(result?.label
      ? i18n("LASTARC.PickpocketTook", { name: escape(thief.name), item: escape(result.label), target: escape(token.name) })
      : i18n("LASTARC.PickpocketNotFound", { item: escape(take.name ?? "?"), target: escape(token.name) }));
  }
  if (swindle) lines.push(i18n("LASTARC.PickpocketSwindleRealize", { name: escape(token.name) }));
  // Larceny: a successful Swindle also takes the target's beneficial dispellable effects.
  if (swindle && hasFeature(thief, "Larceny")) {
    const beneficial = (item) => {
      const caster = item.caster ? fromUuidSync(item.caster) : null;
      return !caster || caster === target || !actorsOpposed(caster, target);
    };
    const moved = await transferDispellable(target, thief, beneficial);
    if (moved.length) lines.push(i18n("LASTARC.PickpocketLarceny", { name: escape(thief.name), effects: moved.map(i => escape(i.name)).join(", "), target: escape(token.name) }));
  }
  await chat(thief, title, lines);
}

/** What the thief gets: {itemId} from the target, {name} from the world, {coin}, or {purse}. */
async function chooseTake(thief, target, lines) {
  if (pickpocketSource() === "gear") {
    const items = liftableItems(target);
    const purse = personalPurse(target);
    const pool = [...items.map(i => ({ itemId: i.id, name: i.name })), ...(purse ? [{ purse: true, name: i18n("LASTARC.PickpocketPurse") }] : [])];
    if (!pool.length) { lines.push(i18n("LASTARC.PickpocketNothing", { name: escape(target.name) })); return null; }
    const pick = await new Roll(`1d${pool.length}`).evaluate();
    return pool[pick.total - 1];
  }
  const entries = parseStealList(stealListOf(target));
  if (!entries.length) { lines.push(i18n("LASTARC.PickpocketNoList", { name: escape(target.name) })); return null; }
  const { entry, notes } = await rollStealList(thief, target, entries);
  lines.push(...notes);
  if (!entry) { lines.push(i18n("LASTARC.PickpocketMissedList", { name: escape(target.name) })); return null; }
  if (entry.coin) return { coin: entry.coin, name: entry.name };
  // Carried by the target: take that; otherwise make it from the world's items.
  const carried = target.items.find(i => isNamed(i, entry.name) && Number(i.system.quantity) > 0);
  return carried ? { itemId: carried.id, name: entry.name } : { name: entry.name };
}

/* -------------------------------------------- */
/*  GM side: moving the item                     */
/* -------------------------------------------- */

const nameKey = (s) => String(s ?? "").replace(/[‘’]/g, "'").trim().toLowerCase();
const PHYSICAL = [...LIFTABLE_TYPES, "bag", "prosthetic"];

/** A world (or compendium) item by name, for a Steal list entry the target doesn't carry. */
async function findItemByName(name) {
  const key = nameKey(name);
  const world = game.items.find(i => PHYSICAL.includes(i.type) && nameKey(i.name) === key);
  if (world) return world.toObject();
  for (const pack of game.packs.filter(p => p.documentName === "Item")) {
    const hit = pack.index.find(e => nameKey(e.name) === key);
    if (hit) return (await pack.getDocument(hit._id))?.toObject() ?? null;
  }
  return null;
}

/** The first currency id the world uses (the book's gp when it exists). */
function coinId() {
  const defs = getCurrencyDefinitions() ?? [];
  return defs.find(d => d.id === "gp")?.id ?? defs[0]?.id ?? "gp";
}

async function addCoin(actor, byId) {
  const purse = foundry.utils.deepClone(actor.system.currency?.[CURRENCY_PERSONAL_KEY] ?? {});
  for (const [id, amount] of Object.entries(byId)) purse[id] = (Number(purse[id]) || 0) + amount;
  await actor.update({ [`system.currency.${CURRENCY_PERSONAL_KEY}`]: purse });
}

/** Run on the GM's client: move one unit (or the purse) from target to thief. */
async function gmPickpocketTake({ thiefUuid, targetUuid, itemId = null, name = null, coin = null, purse = false }) {
  const thief = await fromUuid(thiefUuid);
  const target = await fromUuid(targetUuid);
  if (!thief || !target) return null;
  if (coin) {
    await addCoin(thief, { [coinId()]: coin });
    return { label: name };
  }
  if (purse) {
    const coins = personalPurse(target);
    if (!coins) return null;
    await target.update({ [`system.currency.${CURRENCY_PERSONAL_KEY}`]: Object.fromEntries(Object.keys(target.system.currency[CURRENCY_PERSONAL_KEY]).map(k => [k, 0])) });
    await addCoin(thief, coins);
    return { label: Object.entries(coins).map(([k, v]) => `${v}${k}`).join(", ") };
  }
  let data = null;
  const item = itemId ? target.items.get(itemId) : null;
  if (item) {
    data = item.toObject();
    const left = (Number(item.system.quantity) || 1) - 1;
    if (left > 0) await item.update({ "system.quantity": left });
    else await item.delete();
  } else if (name) {
    data = await findItemByName(name);
  }
  if (!data) return null;
  delete data._id;
  delete data.folder; delete data.sort; delete data.ownership;
  const equippable = "equipped" in (data.system ?? {});
  data.system = { ...data.system, quantity: 1, containerId: "", dividerId: "" };
  if (equippable) data.system.equipped = false;
  await thief.createEmbeddedDocuments("Item", [data]);
  return { label: data.name };
}

export const PICKPOCKET_GM_OPS = { pickpocketTake: gmPickpocketTake };

/* -------------------------------------------- */
/*  Stab and Grab: the free pickpocket button    */
/* -------------------------------------------- */

/** The chat card Stab and Grab posts on a hit, with a Pickpocket button. */
export async function offerFreePickpocket(thief, token) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: thief }),
    content: card("Stab and Grab", [i18n("LASTARC.TalentStabAndGrabPickpocket", { name: escape(token.name) })]),
    flags: { [SYS()]: { [PICKPOCKET_OFFER_FLAG]: { thiefUuid: thief.uuid, tokenUuid: token.document?.uuid ?? token.uuid } } }
  });
}

export function registerPickpocketHooks() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const offer = message.getFlag(SYS(), PICKPOCKET_OFFER_FLAG);
    if (!offer || message.getFlag(SYS(), "pickpocketUsed")) return;
    const thief = fromUuidSync(offer.thiefUuid);
    if (!thief?.isOwner) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "last-arc-reroll-button";
    button.textContent = i18n("LASTARC.PickpocketButton");
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      const tokenDoc = fromUuidSync(offer.tokenUuid);
      const token = tokenDoc?.object ?? null;
      if (!token) { ui.notifications?.warn(i18n("LASTARC.PickpocketTargetGone")); return; }
      if (await pickpocket(thief, "Stab and Grab", { free: true, token })) await message.setFlag(SYS(), "pickpocketUsed", true);
      else button.disabled = false;
    });
    (html.querySelector?.(".message-content") ?? html)?.appendChild?.(button);
  });
}
