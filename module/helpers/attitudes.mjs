/**
 * Attitudes (Chapter 5, Persuasion and Deception, p.70-72).
 *
 * "The target's current attitude towards you affects this check:
 * Hostile -10, Unfriendly -5, Indifferent -0, Friendly +2, Trusted +5."
 * Change Attitude (an all-out action) beats the target's Will Defence to
 * move it one step in your favour, plus one more per 5 points, -5 if the
 * target can't understand your speech, once per creature per encounter.
 *
 * Each character keeps its own list of the NPCs and beasts it has met,
 * on the character itself:
 *   flags[sys].attitudes  [{ key, ref, name, img, step, note, dead, visibility, changedIn }]
 *     key         which creature (see attitudeKeyOf)
 *     ref         the uuid it was last seen as, to open its sheet
 *     step        index into ATTITUDES (0 Hostile ... 4 Trusted)
 *     visibility  "show" | "hide" (anything else counts as hide)
 *     changedIn   the combat id of the last Change Attitude, for once per encounter
 *   flags[sys].attitudesVisible  "show" | "hide" (anything else counts as hide)
 * The world setting (ATTITUDES_MODE_SETTING) decides first: "hide" (the
 * default) hides every Attitudes tab from players, "show" shows every
 * tab and every entry, and "sheet" leaves it to each sheet: a player
 * sees the tab when the character is set to Show, and on it only the
 * entries set to Show. Both start hidden.
 *
 * The key is what lets a creature pick its attitudes back up:
 *  - A linked NPC or beast (a named NPC in the sidebar) carries its own
 *    permanent key in flags[sys].attitudeKey, given when it's created.
 *    An actor imported from a compendium takes the compendium entry's
 *    uuid as its key, so deleting it and importing it again finds the
 *    same entries. The key is saved on the actor, so it also travels
 *    with an actor exported to a compendium and back.
 *  - A generic (unlinked) token has no identity beyond itself: its key
 *    is "token:<token uuid>". Its entries go when the token or its scene
 *    is deleted. "Keep as named NPC" (Token HUD, GM only) makes it a real
 *    actor with its own key and moves every character's entries over.
 *
 * Dead creatures stay on the list, marked dead, until the GM clears them.
 * Everything here is hidden from players unless the GM shows it.
 */

import { hasFeature } from "./gear-rules.mjs";
import { hasAdditionalTrait } from "./additional-traits.mjs";
import { getStarSign } from "./zodiac.mjs";
import { optionalRuleEnabled } from "./optional-rules.mjs";
import { temperamentAttitudeStep } from "./temperament-defaults.mjs";

const SYS = () => game.system.id;
const i18n = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));

export const ATTITUDES_FLAG = "attitudes";
export const ATTITUDES_VISIBLE_FLAG = "attitudesVisible";
export const ATTITUDE_KEY_FLAG = "attitudeKey";
export const ATTITUDES_MODE_SETTING = "attitudesVisibility";

/** The attitude steps, worst first, with their Persuasion and Deception modifiers. */
export const ATTITUDES = [
  { key: "hostile", mod: -10 },
  { key: "unfriendly", mod: -5 },
  { key: "indifferent", mod: 0 },
  { key: "friendly", mod: 2 },
  { key: "trusted", mod: 5 }
];
export const INDIFFERENT = 2;
const TOKEN_PREFIX = "token:";

/** Creature types that can have an attitude toward a character. */
const ATTITUDE_TYPES = new Set(["npc", "beast"]);

export function attitudeLabel(step) {
  const a = ATTITUDES[clampStep(step)];
  return i18n(`LASTARC.PetAttitude.${a.key}`);
}

export function attitudeMod(step) {
  return ATTITUDES[clampStep(step)].mod;
}

function clampStep(step) {
  const n = Math.round(Number(step));
  return Number.isFinite(n) ? Math.max(0, Math.min(ATTITUDES.length - 1, n)) : INDIFFERENT;
}

/** Attitude steps a Change Attitude check moves: one for beating Will (meeting it counts), one more per 5 points over. */
export function attitudeSteps(total, will, { childOfNature = false, masterNegotiator = false } = {}) {
  if (!(total >= will)) return 0;
  // Master Negotiator: "you increase it two steps, rather than one".
  return (masterNegotiator ? 2 : 1) + Math.floor((total - will) / 5) + (childOfNature ? 1 : 0);
}

export function registerAttitudeSettings() {
  game.settings.register(SYS(), ATTITUDES_MODE_SETTING, {
    name: "LASTARC.AttitudesSettingName",
    hint: "LASTARC.AttitudesSettingHint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      hide: "LASTARC.AttitudesModeHide",
      show: "LASTARC.AttitudesModeShow",
      sheet: "LASTARC.AttitudesModeSheet"
    },
    default: "hide",
    onChange: () => {
      for (const app of foundry.applications.instances?.values?.() ?? []) {
        if (app.document?.type === "character" && app.rendered) app.render();
      }
    }
  });
}

/** The world setting: "hide" (default), "show", or "sheet" (each sheet decides). */
export function attitudesMode() {
  try { return game.settings.get(SYS(), ATTITUDES_MODE_SETTING) ?? "hide"; } catch (err) { return "hide"; }
}

/* -------------------------------------------- */
/*  Keys                                         */
/* -------------------------------------------- */

/** Whether this actor is one a character can have an attitude entry for. */
export function canHaveAttitude(actor) {
  return !!actor && ATTITUDE_TYPES.has(actor.type);
}

/**
 * The attitude key of a creature, from its token or its actor.
 * @param {TokenDocument|Token|Actor} subject
 * @returns {string|null}
 */
export function attitudeKeyOf(subject) {
  const doc = subject?.document ?? subject;
  if (!doc) return null;
  let tokenDoc = doc.documentName === "Token" ? doc : null;
  let actor = tokenDoc ? tokenDoc.actor : doc;
  if (!tokenDoc && actor?.isToken) tokenDoc = actor.token;
  if (!canHaveAttitude(actor)) return null;
  // A generic token: itself, unless it was kept (the token then links to a real actor).
  if (tokenDoc && !tokenDoc.actorLink) return tokenDoc.getFlag(SYS(), ATTITUDE_KEY_FLAG) ?? `${TOKEN_PREFIX}${tokenDoc.uuid}`;
  if (tokenDoc) actor = game.actors?.get(tokenDoc.actorId) ?? actor;
  return actor.getFlag(SYS(), ATTITUDE_KEY_FLAG) ?? actor._stats?.compendiumSource ?? actor.uuid;
}

/** The creature an entry is about, if it's still in the world. */
export function resolveEntry(entry) {
  if (!entry) return null;
  let doc = null;
  try { doc = entry.ref ? fromUuidSync(entry.ref) : null; } catch (err) { doc = null; }
  if (doc?.documentName === "Token") return doc.actor ?? null;
  if (doc?.documentName === "Actor" && attitudeKeyOf(doc) === entry.key) return doc;
  if (entry.key?.startsWith(TOKEN_PREFIX)) return null;
  return game.actors?.find(a => canHaveAttitude(a) && attitudeKeyOf(a) === entry.key) ?? null;
}

/**
 * preCreateActor: a new NPC or beast in the world gets its permanent key.
 * Imported from a compendium, that's the compendium entry's uuid.
 */
export function assignAttitudeKey(actor, data) {
  if (!canHaveAttitude(actor) || actor.pack) return;
  if (foundry.utils.getProperty(data, `flags.${SYS()}.${ATTITUDE_KEY_FLAG}`)) return;
  const key = actor._stats?.compendiumSource ?? data?._stats?.compendiumSource ?? foundry.utils.randomID();
  actor.updateSource({ [`flags.${SYS()}.${ATTITUDE_KEY_FLAG}`]: key });
}

/** ready: world NPCs and beasts made before this existed get their key too. */
async function migrateAttitudeKeys() {
  const updates = game.actors
    .filter(a => canHaveAttitude(a) && !a.getFlag(SYS(), ATTITUDE_KEY_FLAG))
    .map(a => ({ _id: a.id, [`flags.${SYS()}.${ATTITUDE_KEY_FLAG}`]: a._stats?.compendiumSource ?? foundry.utils.randomID() }));
  if (updates.length) await Actor.updateDocuments(updates);
}

/* -------------------------------------------- */
/*  Entries                                      */
/* -------------------------------------------- */

export function getEntries(character) {
  const list = character?.getFlag(SYS(), ATTITUDES_FLAG);
  return Array.isArray(list) ? list : [];
}

async function setEntries(character, entries) {
  await character.setFlag(SYS(), ATTITUDES_FLAG, entries);
}

export function findEntry(character, key) {
  return key ? getEntries(character).find(e => e.key === key) ?? null : null;
}

/**
 * The attitude a creature starts with toward a character it hasn't met:
 * its temperament's (temperament-defaults.mjs), else Hostile for a
 * Hostile token, else the Zodiac's (Chapter 17: compatible Friendly,
 * incompatible Unfriendly), else Indifferent. The GM changes it on the
 * tab from there.
 */
export function defaultStep(character, tokenDoc, actor) {
  const fromTemperament = temperamentAttitudeStep(character, actor);
  if (fromTemperament !== null) return fromTemperament;
  if (tokenDoc?.disposition === CONST.TOKEN_DISPOSITIONS.HOSTILE) return 0;
  if (optionalRuleEnabled("zodiac")) {
    const mine = getStarSign(character);
    const theirs = getStarSign(actor);
    if (mine && theirs) {
      const name = mine.name.trim().toLowerCase();
      const list = (text) => String(text ?? "").split(",").map(s => s.trim().toLowerCase());
      if (list(theirs.system.compatible).includes(name)) return 3;
      if (list(theirs.system.incompatible).includes(name)) return 1;
    }
  }
  return INDIFFERENT;
}

/**
 * The character's entry for a token, made if it doesn't exist yet.
 * @returns {Promise<object|null>}
 */
export async function ensureEntry(character, token) {
  const tokenDoc = token?.document ?? token;
  const actor = tokenDoc?.actor;
  const key = attitudeKeyOf(tokenDoc);
  if (!character || !key) return null;
  const existing = findEntry(character, key);
  if (existing) return existing;
  const entry = {
    key,
    ref: tokenDoc.actorLink ? (game.actors.get(tokenDoc.actorId)?.uuid ?? actor.uuid) : tokenDoc.uuid,
    name: tokenDoc.name || actor.name,
    img: tokenDoc.texture?.src || actor.img,
    step: defaultStep(character, tokenDoc, actor),
    note: "",
    dead: !!actor.statuses?.has("dead"),
    visibility: "hide",
    changedIn: null
  };
  await setEntries(character, [...getEntries(character), entry]);
  return entry;
}

/** Change one entry's fields. */
export async function updateEntry(character, key, changes) {
  const entries = getEntries(character).map(e => (e.key === key ? { ...e, ...changes } : e));
  await setEntries(character, entries);
}

export async function removeEntry(character, key) {
  await setEntries(character, getEntries(character).filter(e => e.key !== key));
}

/** Every character whose list has an entry for one of these keys. */
function charactersWith(keys) {
  const set = new Set(keys);
  return game.actors.filter(a => a.type === "character" && getEntries(a).some(e => set.has(e.key)));
}

/* -------------------------------------------- */
/*  Visibility                                   */
/* -------------------------------------------- */

/** Whether the player can see the character's Attitudes tab (hidden unless set to Show). */
function characterShows(character) {
  const mode = attitudesMode();
  if (mode !== "sheet") return mode === "show";
  return character?.getFlag(SYS(), ATTITUDES_VISIBLE_FLAG) === "show";
}

/** Whether a player may see this entry: the tab is shown and the entry is set to Show. */
export function entryVisible(character, entry) {
  const mode = attitudesMode();
  if (mode !== "sheet") return mode === "show";
  return characterShows(character) && entry?.visibility === "show";
}

/** Whether this user may see the Attitudes tab at all. */
export function canSeeAttitudes(character, user = game.user) {
  return user.isGM || characterShows(character);
}

/* -------------------------------------------- */
/*  Sheet                                        */
/* -------------------------------------------- */

/** The Attitudes tab's context. */
export function attitudeTabContext(character) {
  const isGM = game.user.isGM;
  const mode = attitudesMode();
  const own = character.getFlag(SYS(), ATTITUDES_VISIBLE_FLAG) === "show" ? "show" : "hide";
  const steps = ATTITUDES.map((a, i) => ({ value: i, label: `${attitudeLabel(i)} (${a.mod >= 0 ? "+" : ""}${a.mod})` }));
  const entries = getEntries(character)
    .filter(e => isGM || entryVisible(character, e))
    .map(e => {
      const creature = resolveEntry(e);
      const dead = !!e.dead || !!creature?.statuses?.has("dead");
      return {
        key: e.key,
        name: creature?.isToken ? (creature.token?.name ?? e.name) : (e.name || creature?.name || "?"),
        img: e.img || creature?.img || "icons/svg/mystery-man.svg",
        step: clampStep(e.step),
        label: attitudeLabel(e.step),
        mod: attitudeMod(e.step),
        note: e.note ?? "",
        dead,
        missing: !creature,
        generic: e.key?.startsWith(TOKEN_PREFIX),
        visibility: e.visibility === "show" ? "show" : "hide",
        shown: entryVisible(character, e),
        canOpen: isGM && !!creature
      };
    })
    .sort((a, b) => (a.dead - b.dead) || a.name.localeCompare(b.name));
  return {
    isGM,
    entries,
    steps,
    visibility: own,
    perSheet: mode === "sheet",
    modeNote: mode === "sheet" ? "" : i18n(mode === "show" ? "LASTARC.AttitudesModeNoteShow" : "LASTARC.AttitudesModeNoteHide"),
    hasDead: entries.some(e => e.dead),
    visibilityOptions: [
      { value: "hide", label: i18n("LASTARC.AttitudesVisibilityHide") },
      { value: "show", label: i18n("LASTARC.AttitudesVisibilityShow") }
    ]
  };
}

/**
 * Wire the tab's GM controls. They're plain inputs without names, so the
 * sheet's own form submission never sees them.
 * @param {ActorSheet} sheet
 * @param {HTMLElement} root
 */
export function activateAttitudeTab(sheet, root) {
  const character = sheet.actor;
  const panel = root.querySelector(".attitudes-panel");
  if (!panel || !game.user.isGM) return;
  // Keep these changes away from the sheet's own submit-on-change.
  panel.addEventListener("change", (event) => event.stopPropagation());
  panel.querySelector("[data-attitude-visibility]")?.addEventListener("change", async (event) => {
    await character.setFlag(SYS(), ATTITUDES_VISIBLE_FLAG, event.currentTarget.value);
  });
  for (const row of panel.querySelectorAll("[data-attitude-key]")) {
    const key = row.dataset.attitudeKey;
    row.querySelector("[data-field='step']")?.addEventListener("change", async (event) => {
      const step = clampStep(event.currentTarget.value);
      await updateEntry(character, key, { step });
      await offerDisposition(character, key, step);
    });
    row.querySelector("[data-field='visibility']")?.addEventListener("change", (event) => updateEntry(character, key, { visibility: event.currentTarget.value }));
    row.querySelector("[data-field='note']")?.addEventListener("change", (event) => updateEntry(character, key, { note: event.currentTarget.value }));
    row.querySelector("[data-field='dead']")?.addEventListener("change", (event) => updateEntry(character, key, { dead: event.currentTarget.checked }));
    row.querySelector("[data-action-attitude='open']")?.addEventListener("click", (event) => {
      event.preventDefault();
      resolveEntry(findEntry(character, key))?.sheet?.render(true);
    });
    row.querySelector("[data-action-attitude='delete']")?.addEventListener("click", async (event) => {
      event.preventDefault();
      await removeEntry(character, key);
    });
  }
  panel.querySelector("[data-action-attitude='add']")?.addEventListener("click", async (event) => {
    event.preventDefault();
    const tokens = [...game.user.targets].filter(t => canHaveAttitude(t.actor));
    if (!tokens.length) { ui.notifications?.warn(i18n("LASTARC.AttitudesAddNone")); return; }
    for (const t of tokens) await ensureEntry(character, t);
  });
  panel.querySelector("[data-action-attitude='clearDead']")?.addEventListener("click", async (event) => {
    event.preventDefault();
    const keep = getEntries(character).filter(e => !(e.dead || resolveEntry(e)?.statuses?.has("dead")));
    await setEntries(character, keep);
  });
}

/**
 * When the GM moves an attitude into Hostile, or into Friendly or
 * Trusted, offer to set that creature's tokens on this scene to match.
 * Only an offer: a friendly shopkeeper doesn't join the party's flanks.
 */
async function offerDisposition(character, key, step) {
  if (!game.user.isGM || !canvas?.ready) return;
  const D = CONST.TOKEN_DISPOSITIONS;
  const want = step === 0 ? D.HOSTILE : (step >= 3 ? D.FRIENDLY : null);
  if (want === null) return;
  const tokens = canvas.tokens.placeables.filter(t => attitudeKeyOf(t.document) === key && t.document.disposition !== want);
  if (!tokens.length) return;
  const disposition = i18n(want === D.HOSTILE ? "LASTARC.AttitudesDispositionHostile" : "LASTARC.AttitudesDispositionFriendly");
  let ok = false;
  try {
    ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: i18n("LASTARC.AttitudesDispositionTitle") },
      content: `<p>${i18n("LASTARC.AttitudesDispositionPrompt", { name: escape(tokens[0].name), attitude: escape(attitudeLabel(step)), disposition: escape(disposition) })}</p>`
    });
  } catch (err) { ok = false; }
  if (!ok) return;
  await canvas.scene.updateEmbeddedDocuments("Token", tokens.map(t => ({ _id: t.id, disposition: want })));
}

/* -------------------------------------------- */
/*  Persuasion and Deception                     */
/* -------------------------------------------- */

/** The single targeted token that can have an attitude, or null. */
function attitudeTarget() {
  const targets = [...(game.user?.targets ?? [])];
  if (targets.length !== 1) return null;
  return canHaveAttitude(targets[0].actor) ? targets[0] : null;
}

/** Language trait names an actor knows. */
function languages(actor) {
  return new Set((actor?.items ?? [])
    .filter(i => i.type === "trait" && i.system?.category === "language")
    .map(i => i.name.trim().toLowerCase()));
}

/**
 * "If the target creature cannot understand your speech, apply a -5
 * penalty": true only when both sides have languages listed and share
 * none, and neither has Truespeech.
 */
function noSharedLanguage(character, target) {
  if (hasAdditionalTrait(character, "truespeech") || hasAdditionalTrait(target, "truespeech")) return false;
  const mine = languages(character);
  const theirs = languages(target);
  if (!mine.size || !theirs.size) return false;
  return ![...mine].some(l => theirs.has(l));
}

/** Barter DCs by attitude (p.71); null = no haggling (Hostile). "Helpful" in the book is Trusted. */
const BARTER_DC = [null, 30, 25, 20, 15];

/** An option on the roll dialog that's a choice, not a modifier. */
function choice(source, label, kind) {
  return { source, value: 0, label, checked: false, noValue: true, attitudeKind: kind };
}

/**
 * The options a character gets on Persuasion or Deception against the
 * one targeted NPC or beast (Chapter 5, p.70-72):
 *  - Deception: the attitude modifier ("the target's current attitude
 *    towards you affects this check"), pre-ticked; with Outwit, a
 *    Swindle box treats the attitude as 1 step better.
 *  - Persuasion: Change Attitude (all-out, vs Will, the attitude
 *    modifier and -5 without a shared language), Barter (DC by
 *    attitude, none with Hostile), and Intimidate (vs Will; afterwards
 *    the attitude drops a step, two with Ham-Fisted). Only Change
 *    Attitude uses the modifier; it's added when that box is ticked.
 * An attitude the player can't see is still used, but not shown.
 * @returns {Promise<{rules: object[], context: object|null}>}
 */
export async function attitudeCheckOptions(character, skillKey) {
  const none = { rules: [], context: null };
  if (character?.type !== "character" || !["persuasion", "deception"].includes(skillKey)) return none;
  const token = attitudeTarget();
  if (!token) return none;
  const entry = await ensureEntry(character, token);
  if (!entry) return none;
  // Shown only when the player may see this attitude: the roll's chat
  // card is public, so a GM rolling for the character keeps it hidden too.
  const visible = entryVisible(character, entry);
  const step = clampStep(entry.step);
  const mod = attitudeMod(step);
  const int = token.actor.system?.attributes?.int?.total ?? 10;
  const context = { skillKey, tokenUuid: token.document.uuid, key: entry.key, name: token.name, visible, step, mod, int };
  const rules = [];
  const name = token.name;
  if (skillKey === "deception") {
    if (visible) rules.push({ source: i18n("LASTARC.AttitudesRuleSource", { name }), value: mod, label: attitudeLabel(step), checked: true, attitudeKind: "modifier" });
    // Outwit: "While using the Swindle talent, you may treat the target's attitude toward you as 1 step more favourable."
    if (hasFeature(character, "Outwit") && step < ATTITUDES.length - 1) {
      const better = attitudeMod(step + 1) - mod;
      rules.push(visible
        ? { source: i18n("LASTARC.AttitudesOutwit"), value: better, label: i18n("LASTARC.AttitudesOutwitLabel"), checked: false, attitudeKind: "outwit" }
        : choice(i18n("LASTARC.AttitudesOutwit"), i18n("LASTARC.AttitudesOutwitLabel"), "outwit"));
      context.outwit = better;
    }
    return { rules, context };
  }
  // Persuasion.
  const combatId = game.combat?.started ? game.combat.id : null;
  if (int >= 3 && !(combatId && entry.changedIn === combatId)) {
    rules.push(choice(i18n("LASTARC.AttitudesChange"), visible
      ? i18n("LASTARC.AttitudesChangeLabelShown", { attitude: attitudeLabel(step), mod: `${mod >= 0 ? "+" : ""}${mod}` })
      : i18n("LASTARC.AttitudesChangeLabel"), "change"));
    if (noSharedLanguage(character, token.actor)) {
      rules.push({ source: i18n("LASTARC.AttitudesNoLanguage"), value: -5, label: i18n("LASTARC.AttitudesNoLanguageLabel"), checked: true, attitudeKind: "language" });
    }
  }
  if (int >= 3 && BARTER_DC[step] !== null) {
    rules.push(choice(i18n("LASTARC.AttitudesBarter"), visible
      ? i18n("LASTARC.AttitudesBarterLabelShown", { dc: BARTER_DC[step] })
      : i18n("LASTARC.AttitudesBarterLabel"), "barter"));
  }
  rules.push(choice(i18n("LASTARC.AttitudesIntimidate"), i18n("LASTARC.AttitudesIntimidateLabel"), "intimidate"));
  return { rules, context };
}

/** Which purpose was ticked (Change Attitude wins, then Barter, then Intimidate). */
function purposeOf(picked) {
  const kinds = new Set((picked ?? []).map(r => r.attitudeKind));
  return ["change", "barter", "intimidate"].find(k => kinds.has(k)) ?? null;
}

/**
 * Before the roll: add what the dialog couldn't show. Change Attitude
 * adds the attitude modifier; a Deception against an attitude the
 * player can't see adds it (and Outwit's step) without showing it.
 * @param {object|null} context  From attitudeCheckOptions.
 * @param {{value: number, note: string, picked: object[]}} situational
 */
export function applyAttitudeModifier(context, situational) {
  if (!context || !situational) return;
  const hiddenNote = () => { situational.note += ` (${i18n("LASTARC.AttitudesHiddenApplied")})`; };
  if (context.skillKey === "deception") {
    if (context.visible) return;
    situational.value += context.mod + (situational.picked?.some(r => r.attitudeKind === "outwit") ? (context.outwit ?? 0) : 0);
    hiddenNote();
    return;
  }
  const purpose = purposeOf(situational.picked);
  if (purpose === "change") {
    situational.value += context.mod;
    if (context.visible) situational.note += ` (${i18n("LASTARC.AttitudesRuleSource", { name: context.name })} ${context.mod >= 0 ? "+" : ""}${context.mod})`;
    else hiddenNote();
  }
  // -5 for no shared language only counts for Change Attitude.
  if (purpose !== "change" && situational.picked?.some(r => r.attitudeKind === "language")) situational.value += 5;
}

/** Post a result: public, plus the full detail whispered to the GM when the player can't see the attitude. */
async function postResult(character, visible, publicText, detail) {
  const speaker = ChatMessage.getSpeaker({ actor: character });
  const wrap = (t) => `<div class="last-arc-attack"><div class="attack-note">${t}</div></div>`;
  // The result follows the roller's roll mode (public, GM only, blind, self), like the roll itself.
  const data = { speaker, content: wrap(visible && detail ? `${publicText} ${detail}` : publicText) };
  try { ChatMessage.applyRollMode(data, game.settings.get("core", "rollMode")); } catch (err) { /* public */ }
  await ChatMessage.create(data);
  if (!visible && detail) {
    await ChatMessage.create({ speaker, whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id), content: wrap(`${publicText} ${detail}`) });
  }
}

/**
 * After the roll: resolve the ticked purpose.
 *  - Change Attitude: beat Will to move the entry (meeting it counts).
 *  - Barter: meet the DC to move the price 25% (no more than base
 *    price for common and uncommon items when selling to them).
 *  - Intimidate: beat Will; the GM gets a button to drop the attitude
 *    when you're no longer an imminent threat.
 */
export async function resolveAttitudeChange(character, context, picked, total) {
  if (!context || context.skillKey !== "persuasion" || !Number.isFinite(total)) return;
  const purpose = purposeOf(picked);
  if (!purpose) return;
  if ((picked ?? []).filter(r => ["change", "barter", "intimidate"].includes(r.attitudeKind)).length > 1) {
    ui.notifications?.info(i18n("LASTARC.AttitudesOnePurpose", { purpose: i18n(`LASTARC.Attitudes${purpose === "change" ? "Change" : purpose === "barter" ? "Barter" : "Intimidate"}`) }));
  }
  const tokenDoc = await fromUuid(context.tokenUuid);
  const target = tokenDoc?.actor;
  const entry = findEntry(character, context.key);
  if (!target || !entry) return;
  const name = escape(context.name);
  const will = target.system?.defences?.will?.total ?? 10;

  if (purpose === "change") {
    const steps = attitudeSteps(total, will, { masterNegotiator: hasFeature(character, "Master Negotiator") });
    const combatId = game.combat?.started ? game.combat.id : null;
    const step = clampStep(entry.step + steps);
    await updateEntry(character, entry.key, { step, changedIn: combatId });
    const outcome = steps ? i18n("LASTARC.AttitudesChangeSuccess", { name }) : i18n("LASTARC.AttitudesChangeFail", { name });
    const detail = steps ? i18n("LASTARC.AttitudesChangeDetail", { steps, attitude: escape(attitudeLabel(step)), will }) : i18n("LASTARC.AttitudesChangeVsWill", { will });
    await postResult(character, entryVisible(character, { ...entry, step }), outcome, detail);
    return;
  }

  if (purpose === "barter") {
    const dc = BARTER_DC[clampStep(entry.step)];
    if (dc === null) return postResult(character, true, i18n("LASTARC.AttitudesBarterHostile", { name }), "");
    const ok = total >= dc;
    await postResult(character, context.visible,
      i18n(ok ? "LASTARC.AttitudesBarterSuccess" : "LASTARC.AttitudesBarterFail", { name }),
      i18n("LASTARC.AttitudesBarterDetail", { dc, attitude: escape(attitudeLabel(entry.step)) }));
    return;
  }

  // Intimidate.
  const ok = total >= will;
  if (!ok) return postResult(character, true, i18n("LASTARC.AttitudesIntimidateFail", { name, will }), "");
  const steps = (picked ?? []).some(r => r.source === "Ham-Fisted") ? 2 : 1;
  const step = clampStep(entry.step - steps);
  await postResult(character, true, i18n("LASTARC.AttitudesIntimidateSuccess", { name, will }), "");
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: character }),
    whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id),
    content: `<div class="last-arc-attack"><div class="attack-note">${i18n("LASTARC.AttitudesIntimidateReminder", { name, steps, attitude: escape(attitudeLabel(step)) })}</div></div>`,
    flags: { [SYS()]: { [INTIMIDATE_CARD_FLAG]: { characterUuid: character.uuid, key: entry.key, steps } } }
  });
}

const INTIMIDATE_CARD_FLAG = "attitudeIntimidate";

/** The GM's "Drop attitude" button on an Intimidate reminder. */
function addIntimidateButton(message, html) {
  const data = message.getFlag?.(SYS(), INTIMIDATE_CARD_FLAG);
  if (!data || !game.user.isGM || data.applied) return;
  const content = html.querySelector?.(".message-content") ?? html;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "last-arc-reroll-button";
  button.textContent = i18n("LASTARC.AttitudesIntimidateApply");
  button.addEventListener("click", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    const character = await fromUuid(data.characterUuid);
    const entry = character ? findEntry(character, data.key) : null;
    if (!entry) return;
    const step = clampStep(entry.step - data.steps);
    await updateEntry(character, entry.key, { step });
    await message.setFlag(SYS(), INTIMIDATE_CARD_FLAG, { ...data, applied: true });
    ui.notifications?.info(i18n("LASTARC.AttitudesIntimidateApplied", { name: entry.name, attitude: attitudeLabel(step) }));
    await offerDisposition(character, entry.key, step);
  });
  content?.appendChild?.(button);
}

/* -------------------------------------------- */
/*  Keep as named NPC                            */
/* -------------------------------------------- */

/**
 * Make a generic token a named NPC: a real actor in the sidebar from the
 * token's current stats, the token linked to it, and every character's
 * entries for the token moved to the new actor. GM only.
 */
export async function keepAsNamedNpc(tokenDoc) {
  if (!game.user.isGM || !tokenDoc || tokenDoc.actorLink || !canHaveAttitude(tokenDoc.actor)) return null;
  let name;
  try {
    name = await foundry.applications.api.DialogV2.prompt({
      window: { title: i18n("LASTARC.AttitudesKeepTitle") },
      content: `<div class="form-group"><label>${i18n("LASTARC.AttitudesKeepName")}</label><input type="text" name="name" value="${escape(tokenDoc.name)}" autofocus></div><p class="hint">${i18n("LASTARC.AttitudesKeepHint")}</p>`,
      ok: { label: i18n("LASTARC.AttitudesKeep"), callback: (evt, button) => button.form.elements.name.value.trim() }
    });
  } catch (err) { return null; }
  if (!name) return null;
  const oldKey = attitudeKeyOf(tokenDoc);
  const key = foundry.utils.randomID();
  const data = tokenDoc.actor.toObject();
  delete data._id;
  data.name = name;
  data.prototypeToken = { ...(data.prototypeToken ?? {}), name, actorLink: true };
  foundry.utils.setProperty(data, `flags.${SYS()}.${ATTITUDE_KEY_FLAG}`, key);
  const actor = await Actor.create(data);
  if (!actor) return null;
  await tokenDoc.update({ actorId: actor.id, actorLink: true, name });
  for (const character of charactersWith([oldKey])) {
    const entries = getEntries(character).map(e => (e.key === oldKey ? { ...e, key, ref: actor.uuid, name } : e));
    await setEntries(character, entries);
  }
  ui.notifications?.info(i18n("LASTARC.AttitudesKept", { name }));
  return actor;
}

/* -------------------------------------------- */
/*  Hooks                                        */
/* -------------------------------------------- */

/** Mark (or unmark) every character's entries for this creature as dead. */
async function markDead(actor, dead) {
  if (!canHaveAttitude(actor)) return;
  const key = attitudeKeyOf(actor);
  if (!key) return;
  for (const character of charactersWith([key])) {
    const entries = getEntries(character).map(e => (e.key === key ? { ...e, dead } : e));
    await setEntries(character, entries);
  }
}

/** Drop the entries of generic tokens matching a test. */
async function pruneTokenEntries(test) {
  for (const character of game.actors.filter(a => a.type === "character")) {
    const entries = getEntries(character);
    const keep = entries.filter(e => !(e.key?.startsWith(TOKEN_PREFIX) && test(e.key.slice(TOKEN_PREFIX.length))));
    if (keep.length !== entries.length) await setEntries(character, keep);
  }
}

export function registerAttitudeHooks() {
  Hooks.on("preCreateActor", (actor, data) => assignAttitudeKey(actor, data));
  Hooks.once("ready", async () => {
    if (!game.user.isActiveGM) return;
    await migrateAttitudeKeys();
    // Generic tokens deleted while nobody was here (or with their scene).
    await pruneTokenEntries(uuid => {
      try { return !fromUuidSync(uuid); } catch (err) { return true; }
    });
  });
  Hooks.on("deleteToken", (tokenDoc) => {
    if (!game.user.isActiveGM || tokenDoc.actorLink) return;
    const uuid = tokenDoc.uuid;
    pruneTokenEntries(u => u === uuid);
  });
  Hooks.on("deleteScene", (scene) => {
    if (!game.user.isActiveGM) return;
    const prefix = `${scene.uuid}.`;
    pruneTokenEntries(u => u.startsWith(prefix));
  });
  Hooks.on("createActiveEffect", (effect) => {
    if (!game.user.isActiveGM || !effect.statuses?.has("dead")) return;
    if (effect.parent?.documentName === "Actor") markDead(effect.parent, true);
  });
  Hooks.on("deleteActiveEffect", (effect) => {
    if (!game.user.isActiveGM || !effect.statuses?.has("dead")) return;
    if (effect.parent?.documentName === "Actor") markDead(effect.parent, false);
  });
  Hooks.on("renderChatMessageHTML", (message, html) => addIntimidateButton(message, html));
  // Keep as named NPC, on a generic NPC or beast token's HUD.
  Hooks.on("renderTokenHUD", (hud, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    const tokenDoc = hud.object?.document;
    if (!root || !game.user.isGM || !tokenDoc || tokenDoc.actorLink || !canHaveAttitude(tokenDoc.actor)) return;
    const column = root.querySelector(".col.left") ?? root.querySelector(".col.right");
    if (!column) return;
    const button = document.createElement("button");
    button.type = "button";
    button.classList.add("control-icon", "last-arc-hud-button");
    button.dataset.tooltip = i18n("LASTARC.AttitudesKeepTitle");
    button.innerHTML = `<i class="fa-solid fa-id-card"></i>`;
    button.addEventListener("click", (event) => { event.preventDefault(); keepAsNamedNpc(tokenDoc); });
    column.append(button);
  });
}

