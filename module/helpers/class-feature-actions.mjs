/**
 * Advanced class features that are used, rather than always on (Chapter
 * 12). The Classes tab lists the ones the actor has, with a Use button
 * and the uses left this encounter:
 *
 *  - Hunter's Mark (Shikari): once per encounter, a primary action. The
 *    targeted creature is marked: half the Shikari's level to attack
 *    rolls and skill checks against it, and to Ref Defence against its
 *    attacks, until the encounter ends. Apex Predator: the mark's target
 *    dropping to 0 HP or the bottom of the Break Gauge gives the use back.
 *  - Faith's Armour (Paladin): once per encounter, a reaction. Half the
 *    class level to every Defence until the start of the paladin's turn.
 *  - Equivalent Exchange (Battlemage): once per encounter, a minor action.
 *    Swaps current HP and MP; what goes over the maximum is temporary HP /
 *    MP until the encounter ends.
 *  - Unholy Sacrifice (Fell Knight): a minor action. Spend HP equal to
 *    half the class level for that much Ref Defence until the start of
 *    the fell knight's turn.
 *  - Mark of Death (Assassin): once per encounter, a primary action. The
 *    next Backstab on the target before the end of the assassin's next
 *    turn moves it a further step down the Break Gauge for every 10 (5)
 *    points the damage beat its Break Threshold (dice/damage.mjs).
 *  - Poor Equipment (Gladiator): a minor action. Ignore one (two, three)
 *    equipped items' Break Gauge penalty until the encounter ends.
 *  - Cop Out (Gladiator): once per encounter, after a hit against Ref.
 *    Halve (negate) the damage just taken; the armour moves -1 step.
 *  - Cursebearer (Fell Knight): once (up to five times) per encounter,
 *    negate a cursed item's effect. The automated curses ask by
 *    themselves (helpers/cursed-gear.mjs); this button is for a curse
 *    applied by hand.
 *  - Panache (Sabreur): offered after a failed block, dodge or parry that
 *    the Sabreur's Chr modifier would turn into a success.
 *
 * Triggered by damage (afterDamageDealt in helpers/class-features.mjs
 * calls these):
 *  - Berserkergang (Berserker): a 25% (50%, 75% with Wroth) chance of a
 *    berserk rage when the berserker drops a creature to 0 HP or the
 *    bottom of the Break Gauge, or takes damage that beats their Break
 *    Threshold. Rerolled at the end of each later turn; it ends when the
 *    roll fails. Rage turns don't run down meanwhile, and the berserker
 *    is immune to fear and mind effects (helpers/status-immunity.mjs).
 *  - Oblivion (Fell Knight): an enemy's damage that drops the fell
 *    knight to 0 HP or the bottom of the Break Gauge sets off a
 *    Spellcraft check against the Fort of every enemy within 6 squares:
 *    dark damage of twice the damage taken, half on a miss.
 */

import { LAST_ARC } from "./config.mjs";
import { classLevelOf } from "./gear-rules.mjs";
import { featureRanks, hasClassFeature } from "./class-features.mjs";
import { getActorToken, squaresBetween } from "./threat.mjs";
import { checkActionLimit } from "./action-limits.mjs";
import {
  hasTalent, talentUsesSpent, spendTalentUse, refundTalentUse,
  setTalentState, talentState, talentStateData, isRaging
} from "./talents.mjs";
import { recentDamage, reduceDamage } from "./guard-talents.mjs";
import { isImmuneToEffect } from "./status-immunity.mjs";
import { rollD20Contested, postD20Roll } from "../dice/core.mjs";
import { areEnemies } from "./sides.mjs";
import { lineOfSight } from "./stealth.mjs";
import { passivePerceptionOf } from "./traps.mjs";
import { pickHighArcana, setLearnedHighArcana, highArcanaSlots } from "./high-arcana.mjs";

const SYS = () => game.system.id;
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const half = (actor, cls) => Math.floor(classLevelOf(actor, cls) / 2);

/** Whether it's this actor's own turn in the Combat Tracker. */
function ownTurn(actor) {
  const c = game.combat?.combatant;
  return !!c && (c.actor === actor || c.actor?.id === actor.id);
}

/** A chat card from the actor. */
function chat(actor, title, notes) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${escape(title)}</strong>${notes.filter(Boolean).map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
  });
}

/** The one targeted token that isn't the actor's own, or null (with a warning). */
function singleTarget(actor, feature) {
  const targets = Array.from(game.user.targets).filter(t => t.actor && t.actor !== actor);
  if (targets.length !== 1) {
    ui.notifications?.warn(i18n("LASTARC.FeatureNeedsOneTarget", { feature }));
    return null;
  }
  return targets[0];
}

/** A timed bonus to Defences on the actor, ending at the start of its next turn. */
async function defenceBonusUntilNextTurn(actor, feature, value, defences) {
  await actor.applySpellEffect({
    name: feature,
    img: "icons/svg/shield.svg",
    changes: defences.map(d => ({ key: `system.defences.${d}.misc`, mode: 2, value: String(value) })),
    flag: { group: `feature|${feature.toLowerCase()}`, spell: feature, caster: actor.uuid, until: "start", turns: 1 }
  });
}

/* -------------------------------------------- */
/*  The Use buttons                              */
/* -------------------------------------------- */

/**
 * Every class feature with a Use button. `max` is the uses per encounter
 * (null: no limit), `action` the action it takes, `prepare` asks for what
 * it needs before anything is spent (null cancels), `run` does it and
 * returns the chat notes.
 */
export const CLASS_FEATURE_ACTIONS = {
  "Hunter's Mark": {
    key: "huntersMark", action: "primary", max: () => 1,
    prepare: (actor) => {
      const token = singleTarget(actor, "Hunter's Mark");
      return token ? { token } : null;
    },
    run: async (actor, { token }) => {
      const bonus = half(actor, "Shikari") || featureRanks(actor, "Hunter's Mark");
      await actor.setFlag(SYS(), "huntersMark", { target: token.actor.uuid, name: token.name, bonus });
      return [i18n("LASTARC.FeatureHuntersMark", { name: escape(actor.name), target: escape(token.name), bonus })];
    }
  },
  "Faith's Armour": {
    key: "faithsArmour", action: "reaction", max: () => 1,
    run: async (actor) => {
      const bonus = half(actor, "Paladin") || featureRanks(actor, "Faith's Armour");
      await defenceBonusUntilNextTurn(actor, "Faith's Armour", bonus, Object.keys(LAST_ARC.defences));
      return [i18n("LASTARC.FeatureFaithsArmour", { name: escape(actor.name), bonus })];
    }
  },
  "Equivalent Exchange": {
    key: "equivalentExchange", action: "minor", max: () => 1,
    run: (actor) => equivalentExchange(actor)
  },
  "Unholy Sacrifice": {
    key: "unholySacrifice", action: "minor", max: () => null,
    prepare: (actor) => {
      const cost = half(actor, "Fell Knight");
      if (cost <= 0) return null;
      if ((actor.system.resources?.hp?.value ?? 0) <= cost) {
        ui.notifications?.warn(i18n("LASTARC.FeatureUnholySacrificeCantAfford", { name: actor.name, hp: cost }));
        return null;
      }
      return { cost };
    },
    run: async (actor, { cost }) => {
      const hp = actor.system.resources.hp;
      await actor.update({ "system.resources.hp.value": hp.value - cost });
      await defenceBonusUntilNextTurn(actor, "Unholy Sacrifice", cost, ["reflex"]);
      const notes = [i18n("LASTARC.FeatureUnholySacrifice", { name: escape(actor.name), hp: cost })];
      // Dark Fervour (Reaver): "Whenever you spend HP on a fell knight
      // feature or talent, recover MP equal to half your class level."
      if (hasTalent(actor, "Dark Fervour")) {
        const res = await actor.applyMpRecovery(half(actor, "Fell Knight"));
        notes.push(i18n("LASTARC.TalentMpGain", { talent: "Dark Fervour", name: escape(actor.name), mp: res?.mpRecovered ?? 0 }));
      }
      return notes;
    }
  },
  "Mark of Death": {
    key: "markOfDeath", action: "primary", max: () => 1,
    prepare: (actor) => {
      const token = singleTarget(actor, "Mark of Death");
      return token ? { token } : null;
    },
    run: async (actor, { token }) => {
      const per = featureRanks(actor, "Mark of Death") >= 2 ? 5 : 10;
      await actor.setFlag(SYS(), "markOfDeath", { target: token.actor.uuid, name: token.name, per, ownTurn: ownTurn(actor) });
      return [i18n("LASTARC.FeatureMarkOfDeath", { name: escape(actor.name), target: escape(token.name), per })];
    }
  },
  "Poor Equipment": {
    key: "poorEquipment", action: "minor", max: () => null,
    prepare: async (actor) => {
      const item = await pickEquipment(actor);
      return item ? { item } : null;
    },
    run: async (actor, { item }) => {
      const limit = Math.max(1, featureRanks(actor, "Poor Equipment"));
      const ids = (actor.getFlag(SYS(), "poorEquipment") ?? []).filter(id => id !== item.id && actor.items.get(id));
      ids.push(item.id);
      while (ids.length > limit) ids.shift();
      await actor.setFlag(SYS(), "poorEquipment", ids);
      const names = ids.map(id => escape(actor.items.get(id)?.name ?? "?")).join(", ");
      return [i18n("LASTARC.FeaturePoorEquipment", { name: escape(actor.name), items: names })];
    }
  },
  "Cop Out": {
    key: "copOut", action: null, max: () => 1,
    prepare: (actor) => {
      const rec = recentDamage(actor);
      const incoming = actor.getFlag(SYS(), "incomingAttack");
      // An attack, or a spell aimed at Ref, that dealt the damage just taken.
      const vsRef = incoming && (!incoming.spell || incoming.spell.defence === "reflex");
      if (!rec || !vsRef) {
        ui.notifications?.warn(i18n("LASTARC.FeatureCopOutNothing", { name: actor.name }));
        return null;
      }
      return { rec };
    },
    run: async (actor, { rec }) => {
      const negate = featureRanks(actor, "Cop Out") >= 2;
      const res = await reduceDamage(actor, actor, negate ? "immune" : "evasive", { record: rec });
      const notes = [i18n(negate ? "LASTARC.FeatureCopOutNegate" : "LASTARC.FeatureCopOutHalf", { name: escape(actor.name), hp: res?.refunded ?? 0 })];
      const armour = actor.items.find(i => i.type === "armor" && i.system.equipped && i.system.category !== "shield" && i.system.breakGauge);
      if (armour) {
        await armour.update({ "system.breakGauge.value": Math.min(5, (armour.system.breakGauge.value ?? 0) + 1) });
        notes.push(i18n("LASTARC.FeatureCopOutArmour", { item: escape(armour.name) }));
      }
      notes.push(i18n("LASTARC.FeatureCopOutEffects"));
      return notes;
    }
  },
  "Cursebearer": {
    key: "cursebearer", action: null, max: (actor) => Math.max(1, featureRanks(actor, "Cursebearer")),
    run: async (actor) => [i18n("LASTARC.FeatureCursebearer", { name: escape(actor.name) })]
  },
  // Score (Purloiner): "automatically know the Passive Perception of any
  // creature within 12 squares and line of sight". A free look, whispered.
  "Score": {
    key: "score", action: null, max: () => null,
    prepare: (actor) => {
      const own = getActorToken(actor);
      if (!own) {
        ui.notifications?.warn(i18n("LASTARC.FeatureScoreNoToken", { name: actor.name }));
        return null;
      }
      return { own };
    },
    run: async (actor, { own }) => {
      const seen = (canvas.tokens?.placeables ?? []).filter(t => t !== own && t.actor && t.actor !== actor
        && !t.document.hidden && squaresBetween(own, t) <= 12 && lineOfSight(own.document, t.document));
      const lines = seen.map(t => ({ name: t.name, pp: passivePerceptionOf(t.actor) })).sort((a, b) => a.name.localeCompare(b.name));
      const body = lines.length
        ? lines.map(l => i18n("LASTARC.FeatureScoreLine", { name: escape(l.name), pp: l.pp }))
        : [i18n("LASTARC.FeatureScoreNone")];
      // Whispered to the Purloiner's owners and the GM, not posted for everyone.
      const whisper = game.users.filter(u => u.isGM || actor.testUserPermission(u, "OWNER")).map(u => u.id);
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }), whisper,
        content: `<div class="last-arc-attack"><strong>Score</strong>${body.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
      });
      return null;
    }
  },
  // High Arcana (Archmage, Bishop, Druid, Necromancer, Summoner, Warlock):
  // choose which ones the character has learned, one per unlocked row.
  "High Arcana": {
    key: "highArcana", action: null, max: () => null,
    prepare: async (actor) => {
      const keys = await pickHighArcana(actor);
      return keys ? { keys } : null;
    },
    run: async (actor, { keys }) => {
      await setLearnedHighArcana(actor, keys);
      const names = keys.map(k => i18n(LAST_ARC.highArcana[k].label)).join(", ") || i18n("LASTARC.HighArcanaNone");
      return [i18n("LASTARC.HighArcanaLearned", { name: escape(actor.name), list: names, count: keys.length, slots: highArcanaSlots(actor) })];
    }
  },
  // Panache has no button: it's offered on a failed block, dodge or parry (offerPanache).
  "Panache": {
    key: "panache", action: null, passive: true, max: (actor) => Math.max(1, featureRanks(actor, "Panache"))
  }
};

/** Uses left of a class feature with a Use button, or null if the actor doesn't have it. */
export function classFeatureActionInfo(actor, name) {
  const spec = CLASS_FEATURE_ACTIONS[name];
  if (!spec || !hasClassFeature(actor, name)) return null;
  const max = spec.max(actor);
  if (max === null) return { ...spec, name, max: null, left: null };
  return { ...spec, name, max, left: Math.max(0, max - talentUsesSpent(actor, spec.key, "encounter")) };
}

/** The class features with a Use button the actor has, for the sheet. */
export function classFeatureActions(actor) {
  return Object.keys(CLASS_FEATURE_ACTIONS).map(name => classFeatureActionInfo(actor, name)).filter(Boolean).map(info => ({
    name: info.name,
    passive: !!info.passive,
    max: info.max,
    left: info.left,
    action: info.action ? i18n(LAST_ARC.actionCategories[info.action] ?? info.action) : ""
  }));
}

/** The sheet's Use button. */
export async function useClassFeature(actor, name) {
  const info = classFeatureActionInfo(actor, name);
  if (!info || info.passive) return null;
  if (info.max !== null && info.left <= 0) {
    ui.notifications?.warn(i18n("LASTARC.TalentNoUsesLeft", { talent: name, name: actor.name }));
    return null;
  }
  if (info.action === "reaction" && !checkActionLimit(actor, "reaction")) return null;
  if (info.action && info.action !== "reaction" && !checkActionLimit(actor, info.action)) return null;
  // Ask first, so cancelling spends nothing.
  const prepared = info.prepare ? await info.prepare(actor) : {};
  if (!prepared) return null;
  if (info.action && info.action !== "reaction" && !(await actor.spendAction(info.action))) {
    ui.notifications?.warn(i18n("LASTARC.NoActionAvailable", { name, category: i18n(LAST_ARC.actionCategories[info.action] ?? info.action) }));
    return null;
  }
  if (info.max !== null) await spendTalentUse(actor, info.key, "encounter");
  const notes = await info.run(actor, prepared);
  // A feature that posted its own (whispered) card returns null.
  if (!notes) return null;
  if (info.max !== null) notes.push(i18n("LASTARC.TalentUsesLeftEncounter", { left: info.left - 1, max: info.max }));
  return chat(actor, name, notes);
}

/** Poor Equipment: pick one equipped item that has a Break Gauge. */
async function pickEquipment(actor) {
  const items = actor.items.filter(i => i.system?.equipped && i.system?.breakGauge && ["weapon", "armor", "accessory", "instrument", "prosthetic"].includes(i.type));
  if (!items.length) {
    ui.notifications?.warn(i18n("LASTARC.FeaturePoorEquipmentNone", { name: actor.name }));
    return null;
  }
  const options = items.map(i => {
    const tier = LAST_ARC.breakGauge?.[i.system.breakGauge.value];
    const label = tier?.label ? ` (${i18n(tier.label)})` : "";
    return `<option value="${i.id}">${escape(i.name)}${escape(label)}</option>`;
  }).join("");
  try {
    const id = await foundry.applications.api.DialogV2.prompt({
      window: { title: "Poor Equipment" },
      content: `<p>${i18n("LASTARC.FeaturePoorEquipmentPick")}</p><select name="item">${options}</select>`,
      ok: { callback: (event, button) => button.form.elements.item.value }
    });
    return actor.items.get(id) ?? null;
  } catch (err) {
    return null;
  }
}

/**
 * Equivalent Exchange: "swap their current HP and MP values. Temporary HP
 * and MP become regular HP/MP when swapped. Additionally, any excess HP
 * or MP after swapping becomes temporary HP/MP ... until the end of the
 * encounter."
 */
async function equivalentExchange(actor) {
  const flag = SYS();
  const hp = actor.system.resources.hp;
  const mp = actor.system.resources.mp;
  // Temporary MP is kept as MP above the maximum (Self-Sacrifice), so mp.value already holds it.
  const hpTotal = (hp.value ?? 0) + (hp.temp ?? 0);
  const mpTotal = mp.value ?? 0;
  const newHp = Math.min(hp.max, mpTotal);
  const newTempHp = Math.max(0, mpTotal - hp.max);
  const newMp = hpTotal;
  const newTempMp = Math.max(0, hpTotal - mp.max);
  const update = {
    "system.resources.hp.value": newHp,
    "system.resources.hp.temp": newTempHp,
    [`flags.${flag}.-=talentTempHp`]: null,
    [`flags.${flag}.-=tempHpNextTurn`]: null,
    [`flags.${flag}.-=prayerTempHp`]: null,
    [`flags.${flag}.tempHpEncounter`]: newTempHp ? { amount: newTempHp, source: "Equivalent Exchange" } : null
  };
  // The MP flag first, so the new value isn't clamped back to the maximum.
  if (newTempMp) await actor.setFlag(flag, "tempMp", { amount: newTempMp, encounter: true, source: "Equivalent Exchange" });
  else if (actor.getFlag(flag, "tempMp")) await actor.unsetFlag(flag, "tempMp");
  update["system.resources.mp.value"] = newMp;
  await actor.update(update);
  return [i18n("LASTARC.FeatureEquivalentExchange", { name: escape(actor.name), hp: newHp, tempHp: newTempHp, mp: newMp, tempMp: newTempMp })];
}

/* -------------------------------------------- */
/*  Panache                                      */
/* -------------------------------------------- */

/**
 * Panache (Sabreur): "once per encounter; the Sabreur may gain a bonus to
 * a single block, dodge, or parry attempt equal to their Chr modifier."
 * Offered when the roll failed and the bonus would make it succeed.
 * @param {Actor} actor
 * @param {object} roll
 * @param {number} roll.total     The defence roll's total.
 * @param {number} roll.needed    The attack total it has to reach.
 * @param {number|null} [roll.natural]
 * @returns {Promise<number>} the bonus taken (0 if none)
 */
export async function offerPanache(actor, { total, needed, natural = null }) {
  const info = classFeatureActionInfo(actor, "Panache");
  if (!info || info.left <= 0 || natural === 1 || total >= needed) return 0;
  const chr = actor.system.attributes?.chr?.mod ?? 0;
  if (chr <= 0 || total + chr < needed) return 0;
  let ok = false;
  try {
    ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Panache" },
      content: `<p>${i18n("LASTARC.FeaturePanachePrompt", { name: escape(actor.name), total, chr, needed, left: info.left, max: info.max })}</p>`
    });
  } catch (err) {
    ok = false;
  }
  if (!ok) return 0;
  await spendTalentUse(actor, info.key, "encounter");
  return chr;
}

/* -------------------------------------------- */
/*  Hunter's Mark: Apex Predator                 */
/* -------------------------------------------- */

/** Apex Predator: the marked creature fell, so every Shikari who marked it gets the use back. */
export async function apexPredator(target) {
  const notes = [];
  const seen = new Set();
  const actors = [...(canvas?.tokens?.placeables?.map(t => t.actor) ?? []), ...(game.combat?.combatants?.map(c => c.actor) ?? [])];
  for (const shikari of actors) {
    if (!shikari || seen.has(shikari.uuid)) continue;
    seen.add(shikari.uuid);
    if (shikari.getFlag(SYS(), "huntersMark")?.target !== target.uuid || !hasClassFeature(shikari, "Apex Predator")) continue;
    if (await refundTalentUse(shikari, "huntersMark", "encounter")) notes.push(i18n("LASTARC.FeatureApexPredator", { name: escape(shikari.name) }));
  }
  return notes;
}

/* -------------------------------------------- */
/*  Mark of Death                                */
/* -------------------------------------------- */

/**
 * After a Backstab's damage: the extra Break Gauge steps from Mark of
 * Death, if the target is the marked one. The mark is used up either way.
 * @returns {Promise<{steps: number, note: string|null}>}
 */
export async function markOfDeathSteps(attacker, target, result) {
  const mark = attacker?.getFlag(SYS(), "markOfDeath");
  if (!mark || !target || mark.target !== target.uuid) return { steps: 0, note: null };
  await attacker.unsetFlag(SYS(), "markOfDeath");
  if (result?.immune || !(result?.damageDealt > 0)) return { steps: 0, note: null };
  if (isImmuneToEffect(target, "death")) return { steps: 0, note: i18n("LASTARC.FeatureMarkOfDeathImmune", { name: escape(target.name) }) };
  const threshold = target.system?.breakThreshold?.total ?? Infinity;
  const over = result.damageDealt - threshold;
  const steps = over >= 0 ? Math.floor(over / (Number(mark.per) || 10)) : 0;
  if (steps <= 0) return { steps: 0, note: i18n("LASTARC.FeatureMarkOfDeathShort", { name: escape(target.name) }) };
  const before = target.system.breakGauge?.value ?? 0;
  const after = Math.min(5, before + steps);
  if (after !== before) await target.update({ "system.breakGauge.value": after });
  return { steps: after - before, note: i18n("LASTARC.FeatureMarkOfDeathSteps", { name: escape(target.name), steps: after - before }) };
}

/** End of the assassin's turn: a mark set this turn lasts one more; an older one runs out. */
export async function expireMarkOfDeath(actor) {
  const mark = actor?.getFlag(SYS(), "markOfDeath");
  if (!mark) return;
  if (mark.ownTurn) await actor.setFlag(SYS(), "markOfDeath", { ...mark, ownTurn: false });
  else await actor.unsetFlag(SYS(), "markOfDeath");
}

/* -------------------------------------------- */
/*  Berserkergang                                */
/* -------------------------------------------- */

/** The d% chance of a berserk rage: 25, or 50 / 75 with Wroth. */
export function berserkChance(actor) {
  const wroth = featureRanks(actor, "Wroth");
  return wroth >= 2 ? 75 : wroth === 1 ? 50 : 25;
}

/** Whether the actor is in a berserk rage. */
export function isBerserk(actor) {
  return !!talentStateData(actor, "rage")?.berserk;
}

/**
 * Roll for a berserk rage (on the berserker's owner: LastArcActor#
 * applyBerserkergang relays it). A normal Rage that's running is paused
 * and picks up again when the berserk rage ends.
 * @returns {Promise<string|null>} a chat note, or null when nothing was rolled
 */
export async function tryBerserkergang(actor) {
  if (!actor || !hasClassFeature(actor, "Berserkergang") || isBerserk(actor)) return null;
  if ((actor.system.resources?.hp?.value ?? 0) <= 0) return null;
  const chance = berserkChance(actor);
  const roll = await new Roll("1d100").evaluate();
  if (roll.total > chance) return i18n("LASTARC.FeatureBerserkMiss", { name: escape(actor.name), roll: roll.total, chance });
  await startBerserkRage(actor);
  return i18n("LASTARC.FeatureBerserkStart", { name: escape(actor.name), roll: roll.total, chance });
}

/** Enter a berserk rage (Berserkergang, or a Berserker's Labrys curse); a running Rage is paused. */
export async function startBerserkRage(actor) {
  if (isBerserk(actor)) return;
  const paused = isRaging(actor) ? Number(talentStateData(actor, "rage")?.turns) || 0 : 0;
  await setTalentState(actor, "rage", { name: "Berserk Rage", turns: 999, data: { berserk: true, pausedTurns: paused, ownTurn: ownTurn(actor) } });
}

/**
 * End of the berserker's turn (GM side): "rerolls this chance at the end
 * of their next turn, and each turn thereafter", and the berserk rage
 * ends when that roll fails.
 */
export async function berserkEndOfTurn(actor) {
  const state = talentState(actor, "rage");
  const data = state?.getFlag(SYS(), "talentState");
  if (!data?.berserk) return;
  if (data.ownTurn) {
    await state.setFlag(SYS(), "talentState", { ...data, ownTurn: false });
    return;
  }
  const chance = berserkChance(actor);
  const roll = await new Roll("1d100").evaluate();
  if (roll.total <= chance) {
    await chat(actor, "Berserkergang", [i18n("LASTARC.FeatureBerserkContinue", { name: escape(actor.name), roll: roll.total, chance })]);
    return;
  }
  await state.delete();
  const paused = Number(data.pausedTurns) || 0;
  if (paused > 0) await setTalentState(actor, "rage", { name: "Rage", turns: paused });
  await chat(actor, "Berserkergang", [i18n(paused > 0 ? "LASTARC.FeatureBerserkEndRage" : "LASTARC.FeatureBerserkEnd", { name: escape(actor.name), roll: roll.total, chance })]);
}

/* -------------------------------------------- */
/*  Oblivion                                     */
/* -------------------------------------------- */

/**
 * Oblivion (Fell Knight): a Spellcraft check, ignoring penalties, against
 * the Fort Defence of every enemy within 6 squares; dark damage equal to
 * twice the damage taken, or half that on a miss. An area effect.
 * @returns {Promise<string[]>} chat notes
 */
export async function oblivion(knight, damageTaken) {
  const token = getActorToken(knight);
  if (!token || !(damageTaken > 0)) return [];
  const enemies = (canvas?.tokens?.placeables ?? []).filter(t => t.actor && t !== token && t.actor !== knight
    && areEnemies(token, t) && !t.actor.statuses?.has("dead") && squaresBetween(token, t) <= 6);
  if (!enemies.length) return [i18n("LASTARC.FeatureOblivionNoEnemies", { name: escape(knight.name) })];
  // "Ignores any penalties and status effects while resolving this ability."
  const skill = knight.system.skills?.spellcraft;
  const attr = skill?.attribute ?? "int";
  const total = (skill?.total ?? 0) - (knight.system.breakGauge?.penalty ?? 0) - (knight.system.injuries?.checkPenalty?.[attr] ?? 0);
  const roll = await rollD20Contested("1d20 + @total", { total }, knight, { zodiac: true });
  const full = damageTaken * 2;
  const lines = [];
  for (const t of enemies) {
    const fort = t.actor.system.defences?.fortitude?.total ?? 0;
    const hit = roll.total >= fort;
    const amount = hit ? full : Math.floor(full / 2);
    const res = await t.actor.applyDamage(amount, { damageType: "dark", area: true });
    lines.push(i18n(hit ? "LASTARC.FeatureOblivionHit" : "LASTARC.FeatureOblivionMiss", { name: escape(t.name), fort, dealt: res?.damageDealt ?? 0 }));
  }
  await postD20Roll(roll, { actor: knight, flavor: `<div class="last-arc-attack"><strong>Oblivion</strong> — Spellcraft${lines.map(l => `<div class="attack-note">${l}</div>`).join("")}</div>` });
  return [];
}

/* -------------------------------------------- */
/*  Encounter end                                */
/* -------------------------------------------- */

/** The combat ended (GM side): marks, Poor Equipment choices and encounter-long temporary HP end. */
export async function endEncounterClassFeatures(actor) {
  if (!actor) return;
  const flag = SYS();
  for (const key of ["huntersMark", "markOfDeath", "poorEquipment"]) {
    if (actor.getFlag(flag, key) !== undefined) await actor.unsetFlag(flag, key);
  }
  const grant = actor.getFlag(flag, "tempHpEncounter");
  if (grant) {
    const temp = actor.system.resources?.hp?.temp ?? 0;
    await actor.update({ "system.resources.hp.temp": Math.max(0, temp - (Number(grant.amount) || 0)), [`flags.${flag}.-=tempHpEncounter`]: null });
  }
}
