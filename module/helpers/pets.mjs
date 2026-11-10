/**
 * Pets (the Ranger's Tame talent and the talents built on it).
 *
 * Tame: "You may use Persuasion checks to improve the attitude of beasts
 * with an Int score of 2 or less... Should you succeed in making a beast
 * friendly, it becomes your pet and will obey your commands... your pet
 * may use your Will Defence in place of its own, if higher. Your pet
 * progresses in level with you as per the companion chart... You may
 * only have 1 pet at any given time."
 *
 * A pet is a world Beast actor linked to its owner both ways:
 *   owner flags[sys].pet    {actorId, name}
 *   pet   flags[sys].petOf  ownerUuid
 * Taming an unlinked token makes a world actor of it (in a "Pets"
 * folder, owned like the owner) and links the token to it, so the pet
 * keeps its HP and gear from scene to scene.
 *
 * Taming is Change Attitude (p.71) on a beast: an all-out action, once
 * per encounter per creature, Persuasion (plus the beast's attitude
 * modifier, which the player picks, and gear like the Beastmaster's
 * Ankus) against its Will. Each step up the attitude ladder comes from
 * beating Will and every 5 points more, plus one with Child of Nature;
 * reaching friendly tames it. Only one pet, and no pet while a summon
 * is out (p.277).
 *
 * Levels: whenever the owner's level changes (and when tamed), the pet's
 * class item rises to the companion level for the owner (p.278), and its
 * HP, Defences and skills follow from that. It never goes down.
 * Will: LastArcActor#_prepareCharacterData uses the owner's Will Defence
 * when it is higher.
 *
 * Commanding: a companion otherwise takes a single primary action
 * (p.277); Command gives it its full turn for a primary action, the same
 * as a summon. Dragon Surge does it for a minor action once per
 * encounter, for a pet dragon the owner isn't riding.
 *
 * Talents: Wyrmtamer (dragons can be tamed whatever their Int), Guardian
 * Beast (an enemy within the pet's reach attacking the owner provokes a
 * counterattack from it, once per turn), Dragonheart (once per day the
 * pet dragon heals instead of dropping at 0 HP) and Wardscale (once per
 * encounter it may ignore a step down the Break Gauge).
 *
 * Riding the pet ("You may use the tamed beast as a mount"), and the
 * Mounted Combat technick with Wyrmtamer and Steady Wing, are in
 * helpers/riding.mjs; the Tame menu has a Mount / Dismount button.
 *
 * Familiar: "Any numerical buffs, bonuses, or penalties granted to you
 * by performances, spells, etc. are automatically shared with your pet.
 * Likewise, any such effects provided to your pet are automatically
 * shared with you. Should both you and your pet be affected by an area
 * effect, it does not stack. Status effects are not shared." GM side,
 * an Active Effect on the owner or the pet is copied to the other one
 * (named "... (Familiar)", flags[sys].familiarCopy {sourceUuid, key})
 * and follows the original: changed with it, and gone with it. Shared
 * are effects with a number in their changes that come from outside the
 * creature: talent marks (Fascinate, Terrorise...) and effects made by
 * hand or by modules. Not shared: statuses, the creature's own gear and
 * talent states (Rage...), and the system's turn effects (charging,
 * fighting defensively). An effect the other one already has (the same
 * name and origin, or the same talent mark from the same source) isn't
 * copied again, and a copy gives way when the same effect then lands
 * on that creature itself. Temporary HP (Prayer...) isn't an effect and
 * stays by hand.
 */

import { LAST_ARC } from "./config.mjs";
import { hasTalent, talentUsesSpent, spendTalentUse } from "./talents.mjs";
import { getActorToken } from "./threat.mjs";
import { getCreatureCategoryItem } from "./creature-category.mjs";
import { maxCompanionLevel } from "./aeons.mjs";
import { runAsGM } from "./summoning.mjs";
import { promptForActor, currentTurnKey } from "./counterattacks.mjs";
import { rollD20Contested, postD20Roll } from "../dice.mjs";
import { situationalSkillRules, hasFeature } from "./gear-rules.mjs";
import { ridingMount, toggleRide, RIDING_FLAG } from "./riding.mjs";
import { ATTITUDES, attitudeSteps, findEntry, attitudeKeyOf, ensureEntry, updateEntry } from "./attitudes.mjs";

const SYS = () => game.system.id;
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const PETS_FOLDER_NAME = "Pets";
export const PET_FLAG = "pet";
export const PET_OF_FLAG = "petOf";

/* -------------------------------------------- */
/*  Queries                                      */
/* -------------------------------------------- */

/** The owner's pet actor, or null. */
export function getPet(owner) {
  const info = owner?.getFlag?.(SYS(), PET_FLAG);
  return info?.actorId ? (game.actors.get(info.actorId) ?? null) : null;
}

/** The pet's owner, or null. */
export function petOwner(pet) {
  const uuid = pet?.getFlag?.(SYS(), PET_OF_FLAG);
  return uuid ? (fromUuidSync(uuid) ?? null) : null;
}

/** Whether a creature is a dragon (Creature Category). */
export function isDragon(actor) {
  return getCreatureCategoryItem(actor)?.system?.category === "dragon";
}

/** Whether the owner can tame this creature at all; a reason string if not. */
function cannotTameReason(owner, beast) {
  if (!beast || beast.type !== "beast") return i18n("LASTARC.PetNotBeast");
  if (beast === owner) return i18n("LASTARC.PetNotBeast");
  if (beast.getFlag(SYS(), "summoned")) return i18n("LASTARC.PetSummoned", { name: beast.name });
  if (beast.getFlag(SYS(), PET_OF_FLAG)) return i18n("LASTARC.PetAlreadyPet", { name: beast.name });
  if (getPet(owner)) return i18n("LASTARC.PetOnlyOne", { name: owner.name, pet: getPet(owner).name });
  // "A character may not have more than a single pet, summon, mount, etc. under their control at a time" (p.277).
  const summon = owner.getFlag(SYS(), "summon");
  if (summon) return i18n("LASTARC.PetHasSummon", { name: owner.name, summon: summon.name ?? "" });
  const int = beast.system.attributes?.int?.value ?? 0;
  const dragonOk = isDragon(beast) && hasTalent(owner, "Wyrmtamer");
  if (int > 2 && !dragonOk) return i18n(isDragon(beast) ? "LASTARC.PetDragonNeedsWyrmtamer" : "LASTARC.PetIntTooHigh", { name: beast.name, int });
  return null;
}

/* -------------------------------------------- */
/*  GM side                                      */
/* -------------------------------------------- */

async function petsFolder() {
  let folder = game.folders.find(f => f.type === "Actor" && f.name === PETS_FOLDER_NAME && !f.folder);
  if (!folder) folder = await Folder.create({ name: PETS_FOLDER_NAME, type: "Actor", sorting: "a" });
  return folder;
}

/** The class item a beast's level comes from (the highest one). */
function levelItem(actor) {
  return actor.items.filter(i => i.type === "class" || i.type === "advancedClass")
    .sort((a, b) => (b.system.level ?? 0) - (a.system.level ?? 0))[0] ?? null;
}

/** Raise the pet's level to the companion level for its owner. @returns {number} levels gained */
async function raisePetLevel(owner, pet) {
  const cap = maxCompanionLevel(owner.system.details?.level ?? 1);
  const have = pet.system.details?.level ?? 1;
  const item = levelItem(pet);
  if (!item || cap <= have) return 0;
  await item.update({ "system.level": (item.system.level ?? 1) + (cap - have) });
  return cap - have;
}

/** GM operations for the relay in helpers/summoning.mjs (registered from the system entry). */
export const PET_GM_OPS = {
  /** Make the token's creature `summonerUuid`'s pet. */
  async makePet({ summonerUuid, tokenUuid }) {
    const owner = await fromUuid(summonerUuid);
    const tokenDoc = await fromUuid(tokenUuid);
    if (!owner || !tokenDoc?.actor) return null;
    let pet = tokenDoc.actorLink ? tokenDoc.actor : null;
    if (!pet) {
      const data = tokenDoc.actor.toObject();
      delete data._id;
      data.folder = (await petsFolder()).id;
      data.ownership = foundry.utils.deepClone(owner.ownership ?? {});
      data.prototypeToken = { ...(data.prototypeToken ?? {}), actorLink: true, disposition: getActorToken(owner)?.document?.disposition ?? CONST.TOKEN_DISPOSITIONS.FRIENDLY };
      pet = await Actor.create(data);
      await tokenDoc.update({ actorId: pet.id, actorLink: true });
    } else {
      const ownership = foundry.utils.mergeObject(foundry.utils.deepClone(pet.ownership ?? {}), owner.ownership ?? {}, { inplace: false });
      await pet.update({ ownership });
    }
    const disposition = getActorToken(owner)?.document?.disposition ?? CONST.TOKEN_DISPOSITIONS.FRIENDLY;
    await tokenDoc.update({ disposition });
    await pet.update({ "prototypeToken.disposition": disposition, "prototypeToken.actorLink": true });
    await pet.setFlag(SYS(), PET_OF_FLAG, owner.uuid);
    await owner.setFlag(SYS(), PET_FLAG, { actorId: pet.id, name: pet.name });
    const gained = await raisePetLevel(owner, pet);
    await syncFamiliar(owner);
    return { actorId: pet.id, gained };
  },

  /** Release the owner's pet: the links go, the actor stays. */
  async releasePet({ summonerUuid }) {
    const owner = await fromUuid(summonerUuid);
    const pet = getPet(owner);
    if (owner && pet) await removeFamiliarCopies(owner, pet);
    if (pet) await pet.unsetFlag(SYS(), PET_OF_FLAG);
    if (owner) await owner.unsetFlag(SYS(), PET_FLAG);
    return true;
  }
};

/** GM side: the owner's level changed, so the pet may rise with it. */
export async function syncPetLevel(owner) {
  const pet = getPet(owner);
  if (!pet || !hasTalent(owner, "Tame")) return;
  const gained = await raisePetLevel(owner, pet);
  if (gained) await chat(owner, "Tame", [i18n("LASTARC.PetLevelUp", { name: pet.name, level: pet.system.details.level })]);
}

/* -------------------------------------------- */
/*  The Tame button                              */
/* -------------------------------------------- */

async function chat(actor, title, notes) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack">${title ? `<strong>${title}</strong>` : ""}${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
  });
}

async function confirmPrompt(title, label) {
  try {
    return await foundry.applications.api.DialogV2.confirm({ window: { title }, content: `<p>${foundry.utils.escapeHTML(label)}</p>` });
  } catch (err) {
    return false;
  }
}

/**
 * The Tame talent's Use button: tame the targeted beast when there's no
 * pet yet, otherwise command, Dragon Surge, or release the pet.
 */
export async function useTame(item) {
  const owner = item.actor;
  const pet = getPet(owner);
  if (!pet) return tameTarget(owner);
  const buttons = [{ action: "command", label: i18n("LASTARC.PetCommand"), default: true }];
  if (isDragon(pet) && hasTalent(owner, "Dragon Surge")) buttons.push({ action: "surge", label: "Dragon Surge" });
  // Tame: "You may use the tamed beast as a mount" (helpers/riding.mjs).
  const riding = !!owner.getFlag(SYS(), RIDING_FLAG);
  buttons.push({ action: "ride", label: i18n(riding ? "LASTARC.RideDismount" : "LASTARC.RideMount") });
  buttons.push({ action: "release", label: i18n("LASTARC.PetRelease") });
  let choice;
  try {
    choice = await foundry.applications.api.DialogV2.wait({
      window: { title: i18n("LASTARC.PetMenuTitle", { name: pet.name }) },
      content: `<p>${i18n("LASTARC.PetMenuText", { name: pet.name, level: pet.system.details?.level ?? 1 })}</p>`,
      buttons, rejectClose: false
    });
  } catch (err) {
    return null;
  }
  if (choice === "command") return commandPet(owner, pet, { surge: false });
  if (choice === "surge") return commandPet(owner, pet, { surge: true });
  if (choice === "ride") return toggleRide(owner, { mountToken: getActorToken(pet) });
  if (choice === "release") {
    if (!(await confirmPrompt(i18n("LASTARC.PetRelease"), i18n("LASTARC.PetReleaseConfirm", { name: pet.name })))) return null;
    await runAsGM("releasePet", { summonerUuid: owner.uuid });
    return chat(owner, "Tame", [i18n("LASTARC.PetReleased", { owner: owner.name, name: pet.name })]);
  }
  return null;
}

const FRIENDLY = 3;
const TAME_TRIES_FLAG = "tameTries";

/** Whether the actor's race has the Child of Nature trait (Highland Dwarf, Wood Elf). */
export function hasChildOfNature(actor) {
  const race = actor?.items?.find(i => i.type === "race");
  return !!race && /Child of Nature/i.test(race.system?.description ?? "");
}

// The attitude steps and Change Attitude's step count live with the
// Attitudes tab (helpers/attitudes.mjs); re-exported for older imports.
export { attitudeSteps };

/** "Only once per encounter" per creature: the combat and token uuids already tried. */
function triedThisEncounter(owner, tokenUuid) {
  const combatId = game.combat?.started ? game.combat.id : null;
  if (!combatId) return false;
  const tries = owner.getFlag(SYS(), TAME_TRIES_FLAG);
  return tries?.combatId === combatId && (tries.tokens ?? []).includes(tokenUuid);
}

async function markTried(owner, tokenUuid) {
  const combatId = game.combat?.started ? game.combat.id : null;
  if (!combatId) return;
  const tries = owner.getFlag(SYS(), TAME_TRIES_FLAG);
  const tokens = tries?.combatId === combatId ? [...(tries.tokens ?? [])] : [];
  tokens.push(tokenUuid);
  await owner.setFlag(SYS(), TAME_TRIES_FLAG, { combatId, tokens });
}

/** Whether the owner is in the running combat (actions are only spent then). */
function inCombat(owner) {
  return !!game.combat?.started && game.combat.combatants.some(c => c.actor?.id === owner.id || c.actor === owner);
}

/** Ask the beast's current attitude toward the owner. @returns {Promise<number|null>} index into ATTITUDES */
async function askAttitude(beastName, preset = 1) {
  const options = ATTITUDES.slice(0, FRIENDLY).map((a, i) => `<option value="${i}" ${i === preset ? "selected" : ""}>${
    i18n(`LASTARC.PetAttitude.${a.key}`)} (${a.mod >= 0 ? "+" : ""}${a.mod})</option>`).join("");
  try {
    const picked = await foundry.applications.api.DialogV2.prompt({
      window: { title: "Tame" },
      content: `<div class="form-group"><label>${i18n("LASTARC.PetAttitudePrompt", { name: foundry.utils.escapeHTML(beastName) })}</label><select name="attitude">${options}</select></div>
        <p class="hint">${i18n("LASTARC.PetTameHint")}</p>`,
      ok: { label: i18n("LASTARC.RollOptionsRoll"), callback: (evt, button) => Number(button.form.elements.attitude.value) }
    });
    return Number.isInteger(picked) ? picked : null;
  } catch (err) {
    return null;
  }
}

/**
 * Change Attitude on a beast (an all-out action): Persuasion against its
 * Will, plus its attitude's modifier, with no penalty for a beast that
 * doesn't understand you. One step for beating Will and one more per 5
 * points (one more with Child of Nature); reaching friendly tames it.
 */
async function tameTarget(owner) {
  const token = Array.from(game.user.targets)[0] ?? null;
  const beast = token?.actor ?? null;
  const reason = cannotTameReason(owner, beast);
  if (reason) { ui.notifications?.warn(reason); return null; }
  if (triedThisEncounter(owner, token.document.uuid)) { ui.notifications?.warn(i18n("LASTARC.PetTriedThisEncounter", { name: token.name })); return null; }
  // The Attitudes tab's entry for this beast, if the owner has one, sets the starting choice.
  const known = owner.type === "character" ? findEntry(owner, attitudeKeyOf(token.document)) : null;
  const start = await askAttitude(token.name, known && known.step < FRIENDLY ? known.step : 1);
  if (start === null) return null;
  if (inCombat(owner) && !(await owner.spendAction("allOut"))) {
    ui.notifications?.warn(i18n("LASTARC.NoActionAvailable", { name: "Tame", category: game.i18n.localize(LAST_ARC.actionCategories.allOut) }));
    return null;
  }
  await markTried(owner, token.document.uuid);

  // Gear such as the Beastmaster's Ankus: "+2 to Persuasion checks made against beasts".
  const gear = situationalSkillRules(owner, "persuasion").filter(r => /beast/i.test(r.label ?? ""));
  const gearBonus = gear.reduce((a, r) => a + (Number(r.value) || 0), 0);
  const mod = ATTITUDES[start].mod;
  const roll = await rollD20Contested("1d20 + @total + @attitude + @gear",
    { total: owner.system.skills?.persuasion?.total ?? 0, attitude: mod, gear: gearBonus }, owner, { zodiac: true });
  const will = beast.system.defences?.will?.total ?? 0;
  const childOfNature = hasChildOfNature(owner);
  const masterNegotiator = hasFeature(owner, "Master Negotiator");
  const steps = attitudeSteps(roll.total, will, { childOfNature, masterNegotiator });
  const end = Math.min(ATTITUDES.length - 1, start + steps);
  const tamed = end >= FRIENDLY;
  if (owner.type === "character") {
    const entry = await ensureEntry(owner, token);
    if (entry) await updateEntry(owner, entry.key, { step: end, changedIn: game.combat?.started ? game.combat.id : null });
  }

  const notes = [
    i18n("LASTARC.PetTameVsWill", { will, attitude: i18n(`LASTARC.PetAttitude.${ATTITUDES[start].key}`), mod: `${mod >= 0 ? "+" : ""}${mod}` }),
    ...gear.map(r => `${foundry.utils.escapeHTML(r.source ?? "")} +${Number(r.value)}`),
    steps ? i18n("LASTARC.PetTameSteps", { steps, attitude: i18n(`LASTARC.PetAttitude.${ATTITUDES[end].key}`) }) + (childOfNature ? ` ${i18n("LASTARC.PetChildOfNature")}` : "")
      + (masterNegotiator ? ` ${i18n("LASTARC.PetMasterNegotiator")}` : "")
      : i18n("LASTARC.PetTameFailed", { name: token.name })
  ];
  await postD20Roll(roll, { actor: owner, flavor: `<div class="last-arc-attack"><strong>Tame</strong> — ${
    game.i18n.localize(LAST_ARC.skills.persuasion?.label ?? "Persuasion")}<div class="attack-target">${token.name}</div>${
    notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
  if (!tamed) return roll;

  const result = await runAsGM("makePet", { summonerUuid: owner.uuid, tokenUuid: token.document.uuid });
  if (!result) return roll;
  const done = [i18n("LASTARC.PetTamed", { owner: owner.name, name: token.name })];
  if (result.gained) done.push(i18n("LASTARC.PetLevelUp", { name: token.name, level: game.actors.get(result.actorId)?.system.details.level ?? "?" }));
  await chat(owner, "Tame", done);
  return roll;
}

/**
 * Command the pet to take its full turn of actions: a primary action, or
 * Dragon Surge's once-per-encounter minor action (a pet dragon you
 * aren't riding).
 */
async function commandPet(owner, pet, { surge = false } = {}) {
  if (surge) {
    // "No effect while you're mounted on your pet dragon" (the bare toggle counts when no ride is linked).
    const mountedOn = ridingMount(owner);
    if (mountedOn === pet || (!mountedOn && owner.system.mounted)) { ui.notifications?.warn(i18n("LASTARC.PetSurgeMounted")); return null; }
    if (talentUsesSpent(owner, "dragonSurge", "encounter") >= 1) { ui.notifications?.warn(i18n("LASTARC.TalentNoUsesLeft", { talent: "Dragon Surge", name: owner.name })); return null; }
  }
  const category = surge ? "minor" : "primary";
  if (!(await owner.spendAction(category))) {
    ui.notifications?.warn(i18n("LASTARC.NoActionAvailable", { name: surge ? "Dragon Surge" : i18n("LASTARC.PetCommand"), category: game.i18n.localize(LAST_ARC.actionCategories[category]) }));
    return null;
  }
  if (surge) await spendTalentUse(owner, "dragonSurge", "encounter");
  return chat(owner, surge ? "Dragon Surge" : i18n("LASTARC.PetCommand"), [i18n("LASTARC.PetCommandCard", { owner: owner.name, name: pet.name })]);
}

/* -------------------------------------------- */
/*  Pet talents in play                          */
/* -------------------------------------------- */

/**
 * Guardian Beast: "Once per turn, when you're attacked by an enemy that
 * is within your pet's reach, they provoke a counterattack from your pet."
 */
export async function guardianBeast(attacker, targetActor) {
  if (!attacker || !targetActor || !hasTalent(targetActor, "Guardian Beast")) return;
  const pet = getPet(targetActor);
  const key = currentTurnKey();
  if (!pet || !key || pet === attacker || targetActor.getFlag(SYS(), "guardianBeastTurn") === key) return;
  const petToken = getActorToken(pet);
  const attackerToken = getActorToken(attacker);
  if (!petToken || !attackerToken) return;
  const card = await promptForActor(attacker, i18n("LASTARC.PetGuardianBeastReason", { name: attacker.name, owner: targetActor.name, pet: pet.name }), { filter: a => a.id === pet.id });
  if (card) await targetActor.setFlag(SYS(), "guardianBeastTurn", key);
}

/**
 * Dragonheart (GM side, after an HP change): "Once per day, when your pet
 * dragon drops to 0 HP, it heals the higher of its Vit score or 1/4 its
 * max HP instead of falling unconscious."
 */
export async function dragonheart(pet) {
  const owner = petOwner(pet);
  if (!owner || !isDragon(pet) || !hasTalent(owner, "Dragonheart")) return;
  const hp = pet.system.resources.hp;
  if (hp.value > 0 || talentUsesSpent(owner, "dragonheart", "day") >= 1) return;
  await spendTalentUse(owner, "dragonheart", "day");
  const amount = Math.max(pet.system.attributes?.vit?.value ?? 0, Math.floor(hp.max / 4));
  await pet.update({ "system.resources.hp.value": Math.min(hp.max, amount) });
  if (pet.statuses?.has("unconscious")) await pet.toggleStatusEffect("unconscious", { active: false });
  await chat(owner, "Dragonheart", [i18n("LASTARC.PetDragonheart", { name: pet.name, hp: amount })]);
}

/**
 * Wardscale: "Once per encounter, your pet dragon may ignore being moved
 * down the Break Gauge." Asked on the owner's player's client (or the
 * GM's when no player owns the owner) after the gauge has moved.
 */
export async function wardscale(pet, before) {
  const owner = petOwner(pet);
  if (!owner || !isDragon(pet) || !hasTalent(owner, "Wardscale") || !game.combat?.started) return;
  const after = pet.system.breakGauge?.value ?? 0;
  if (!(after > before)) return;
  const asker = game.users.find(u => u.active && !u.isGM && owner.testUserPermission(u, "OWNER")) ?? game.users.activeGM;
  if (asker?.id !== game.user.id) return;
  if (talentUsesSpent(owner, "wardscale", "encounter") >= 1) return;
  if (!(await confirmPrompt("Wardscale", i18n("LASTARC.PetWardscalePrompt", { name: pet.name })))) return;
  await spendTalentUse(owner, "wardscale", "encounter");
  await pet.update({ "system.breakGauge.value": before });
  await chat(owner, "Wardscale", [i18n("LASTARC.PetWardscale", { name: pet.name })]);
}

/* -------------------------------------------- */
/*  Familiar                                     */
/* -------------------------------------------- */

export const FAMILIAR_FLAG = "familiarCopy";
const MARK_FLAG = "talentMark";

/** {owner, pet} for an actor that is either one, or null. */
function petPair(actor) {
  if (!actor) return null;
  const pet = getPet(actor);
  if (pet) return { owner: actor, pet };
  const owner = petOwner(actor);
  if (owner && getPet(owner)?.id === actor.id) return { owner, pet: actor };
  return null;
}

/** The creature Familiar shares this actor's effects with, or null. */
export function familiarPartner(actor) {
  const pair = petPair(actor);
  if (!pair || !hasTalent(pair.owner, "Familiar")) return null;
  return pair.owner.id === actor.id ? pair.pet : pair.owner;
}

const isCopy = (effect) => !!effect.getFlag?.(SYS(), FAMILIAR_FLAG);

function numericChanges(effect) {
  return (effect.changes ?? []).filter(c => String(c.value ?? "").trim() !== "" && Number.isFinite(Number(c.value)) && Number(c.value) !== 0);
}

/**
 * Whether Familiar shares this effect: a number in its changes, no
 * statuses, not from the creature's own items, and either a talent mark
 * or an effect without this system's own bookkeeping flags (turn
 * effects, talent states, recurring poison, injuries...).
 */
export function familiarShares(effect) {
  const actor = effect?.parent;
  if (actor?.documentName !== "Actor" || isCopy(effect)) return false;
  if (effect.statuses?.size) return false;
  const keys = Object.keys(effect.flags?.[SYS()] ?? {});
  if (keys.length && !keys.every(k => k === MARK_FLAG)) return false;
  if (effect.origin && effect.origin.startsWith(`${actor.uuid}.`)) return false;
  return numericChanges(effect).length > 0;
}

/** What makes two effects "the same effect" for stacking: the mark and its source, else name and origin. */
function sameEffectKey(effect) {
  const copy = effect.getFlag?.(SYS(), FAMILIAR_FLAG);
  if (copy) return copy.key;
  const mark = effect.getFlag?.(SYS(), MARK_FLAG);
  if (mark?.key) return `mark|${mark.key}|${mark.sourceUuid ?? ""}`;
  return `effect|${effect.name}|${effect.origin ?? ""}`;
}

function copyData(effect) {
  const src = effect.toObject();
  return {
    name: i18n("LASTARC.FamiliarCopyName", { name: effect.name }),
    img: src.img,
    description: src.description ?? "",
    origin: src.origin ?? null,
    disabled: !!src.disabled,
    duration: src.duration ?? {},
    changes: numericChanges(effect).map(c => ({ key: c.key, mode: c.mode, value: String(c.value), priority: c.priority ?? null })),
    flags: { [SYS()]: { [FAMILIAR_FLAG]: { sourceUuid: effect.uuid, key: sameEffectKey(effect) } } }
  };
}

function copiesOf(actor, sourceUuid) {
  return actor?.effects?.filter(e => e.getFlag(SYS(), FAMILIAR_FLAG)?.sourceUuid === sourceUuid) ?? [];
}

/** GM side: the copies on each of the two that no longer have a live, shared original on the other go. */
export async function removeFamiliarCopies(a, b, { all = true } = {}) {
  for (const [from, to] of [[a, b], [b, a]]) {
    const stale = to.effects.filter(e => {
      const copy = e.getFlag(SYS(), FAMILIAR_FLAG);
      if (!copy) return false;
      if (all) return true;
      const source = from.effects.find(s => s.uuid === copy.sourceUuid);
      return !source || !familiarShares(source);
    }).map(e => e.id);
    if (stale.length) await to.deleteEmbeddedDocuments("ActiveEffect", stale);
  }
}

/** GM side: bring the pet's and owner's shared effects up to date with each other. */
export async function syncFamiliar(actor) {
  const pair = petPair(actor);
  if (!pair) return;
  const { owner, pet } = pair;
  if (!hasTalent(owner, "Familiar")) return removeFamiliarCopies(owner, pet);
  await removeFamiliarCopies(owner, pet, { all: false });
  for (const [from, to] of [[owner, pet], [pet, owner]]) {
    const have = new Set(to.effects.map(sameEffectKey));
    const create = from.effects.filter(e => familiarShares(e) && !have.has(sameEffectKey(e))).map(copyData);
    if (create.length) await to.createEmbeddedDocuments("ActiveEffect", create);
  }
}

/** GM side, an effect was added: share it, or let a copy give way to it. */
async function familiarOnCreate(effect) {
  const actor = effect.parent;
  if (actor?.documentName !== "Actor" || isCopy(effect)) return;
  const partner = familiarPartner(actor);
  if (!partner) return;
  const key = sameEffectKey(effect);
  // "Should both you and your pet be affected by an area effect, it does not stack."
  const doubled = actor.effects.filter(e => e.id !== effect.id && isCopy(e) && sameEffectKey(e) === key).map(e => e.id);
  if (doubled.length) await actor.deleteEmbeddedDocuments("ActiveEffect", doubled);
  if (!familiarShares(effect) || partner.effects.some(e => sameEffectKey(e) === key)) return;
  await partner.createEmbeddedDocuments("ActiveEffect", [copyData(effect)]);
}

/** GM side, an effect changed: its copy changes with it (or goes, if it's no longer shared). */
async function familiarOnUpdate(effect) {
  const actor = effect.parent;
  if (actor?.documentName !== "Actor" || isCopy(effect)) return;
  const partner = familiarPartner(actor);
  if (!partner) return;
  const copies = copiesOf(partner, effect.uuid);
  if (!familiarShares(effect)) {
    if (copies.length) await partner.deleteEmbeddedDocuments("ActiveEffect", copies.map(e => e.id));
    return;
  }
  if (!copies.length) return familiarOnCreate(effect);
  const data = copyData(effect);
  await partner.updateEmbeddedDocuments("ActiveEffect", copies.map(c => ({ _id: c.id, name: data.name, img: data.img, disabled: data.disabled, duration: data.duration, changes: data.changes })));
}

/** GM side, an effect went: so do its copies, and one it had stood in for may come back. */
async function familiarOnDelete(effect) {
  const actor = effect.parent;
  if (actor?.documentName !== "Actor" || isCopy(effect)) return;
  const pair = petPair(actor);
  if (!pair) return;
  const partner = pair.owner.id === actor.id ? pair.pet : pair.owner;
  const copies = copiesOf(partner, effect.uuid);
  if (copies.length) await partner.deleteEmbeddedDocuments("ActiveEffect", copies.map(e => e.id));
  if (hasTalent(pair.owner, "Familiar")) await syncFamiliar(actor);
}

export function registerFamiliarHooks() {
  Hooks.on("createActiveEffect", (effect) => { if (game.user.isActiveGM) familiarOnCreate(effect); });
  Hooks.on("updateActiveEffect", (effect) => { if (game.user.isActiveGM) familiarOnUpdate(effect); });
  Hooks.on("deleteActiveEffect", (effect) => { if (game.user.isActiveGM) familiarOnDelete(effect); });
  // Gaining or losing the talent.
  const onTalent = (item) => {
    if (!game.user.isActiveGM || item.type !== "talent" || item.name !== "Familiar") return;
    const actor = item.parent;
    if (actor?.documentName === "Actor") syncFamiliar(actor);
  };
  Hooks.on("createItem", onTalent);
  Hooks.on("deleteItem", onTalent);
}
