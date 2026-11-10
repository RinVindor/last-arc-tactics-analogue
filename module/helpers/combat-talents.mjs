/**
 * Talents round 4 (Chapter 11/12 talents the code didn't apply yet).
 *
 *  - Hyphema / Atrophy, Aphonia / Delirium (Assassin): when Backstab
 *    triggers and the attack beats the target's Ref and Fort, the
 *    assassin may blind (or paralyse) / silence (or confuse) it.
 *  - Death Knell (Assassin): once per turn, dropping a target to 0 HP or
 *    the bottom of the Break Gauge on your own turn gives an extra
 *    primary action, lost at the end of the turn.
 *  - Triumph of Death (Necromancer): you or your undead kill a creature
 *    you Condemned, and you regain your use of Death March.
 *  - Dark Renewal (Occultist): once per encounter, a black magick spell
 *    that moves a target down the Break Gauge may move you up as many
 *    steps; it also lifts Blood Rite's persistent steps.
 *  - Blood Rite (Warlock): a secondary action, -1 persistent step on the
 *    Break Gauge to remove every status and be immune to statuses until
 *    the start of your next turn.
 *  - Adrenaline Rush (Gladiator): once per encounter, the Break Gauge
 *    penalty is a bonus until the start of your next turn.
 *  - Blood Magick (Warlock): reroll a black magick Spellcraft check
 *    (keeping the second), then lose 2d6 HP.
 *  - Beatdown (Gladiator): a charge that hits may knock the target prone
 *    if it's no more than 1 size larger.
 *  - Encircle (Shikari): with a bow or crossbow within point-blank range,
 *    you flank as if you were adjacent to the target.
 *  - Jack of All Trades: once per day, make a check that needs training.
 *  - Legerdemain, Honeyed Words, Lay on Hands: a check made with another
 *    skill, when that one is higher.
 *  - Razor Dance (Blade Dancer): a wielded melee weapon's attack bonus on
 *    Perform Dance; its damage bonus on Savage Scherzo and Scamp's Nocturne.
 *  - Polka (Dancer): the dance result in place of Ref until the next turn.
 *  - Nature's Wrath (Druid): in Beast Shape, -5 Will for rerolls of missed
 *    attacks until the next turn.
 *  - Elusive Jump (Dragoon): a DC 15 Athletics check to move half speed
 *    without provoking.
 *  - Enspell (Battlemage): the three Strike spells as a minor action.
 *
 * Sniper's Eye, Master Negotiator, Sanctuary and Unstoppable are small
 * changes where their rule lives (combat-assist, pets, spell-effects and
 * the actor document).
 */

import { hasTalent, setTalentState, talentState, talentUsesSpent, spendTalentUse, isBowOrCrossbow } from "./talents.mjs";
import { applyTimedStatus, statusLabel } from "./spell-conditions.mjs";
import { RANGE_BANDS, weaponRangeRow, rangeSquares } from "./cover-range.mjs";
import { sizeIndex } from "./riding.mjs";
import { grantMovement } from "./movement.mjs";

const SYS = () => game.system.id;
const i18n = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/** Turn key of the running combat ("combat.round.turn"), or null. */
function turnKey() {
  const combat = game.combat;
  return combat?.started ? `${combat.id}.${combat.round}.${combat.turn}` : null;
}

/** Whether it's this actor's turn in the running combat. */
function isOwnTurn(actor) {
  const current = game.combat?.started ? game.combat.combatant?.actor : null;
  return !!current && (current === actor || current.uuid === actor?.uuid);
}

async function chat(actor, title, notes) {
  if (!notes.length) return null;
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${escape(title)}</strong>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
  });
}

async function confirm(title, label) {
  try {
    return await foundry.applications.api.DialogV2.confirm({ window: { title }, content: `<p>${escape(label)}</p>` });
  } catch (err) {
    return false;
  }
}

/* -------------------------------------------- */
/*  Hyphema, Atrophy, Aphonia, Delirium          */
/* -------------------------------------------- */

/** The statuses a Backstab that beat Ref and Fort may inflict, with the talent that gives each. */
export function backstabStatusOptions(actor) {
  const options = [];
  if (hasTalent(actor, "Hyphema")) {
    options.push({ status: "blinded", talent: "Hyphema" });
    if (hasTalent(actor, "Atrophy")) options.push({ status: "paralysed", talent: "Atrophy" });
  }
  if (hasTalent(actor, "Aphonia")) {
    options.push({ status: "silenced", talent: "Aphonia" });
    if (hasTalent(actor, "Delirium")) options.push({ status: "confused", talent: "Delirium" });
  }
  return options;
}

/**
 * After a Backstab that beat the target's Ref and Fort: offer one of the
 * statuses (Hyphema and Aphonia can't both be used, so it's one pick).
 * The status lasts until the end of the assassin's next turn.
 * @returns {Promise<string|null>} a chat note
 */
export async function offerBackstabStatus(actor, targetActor) {
  const options = backstabStatusOptions(actor);
  if (!options.length || !targetActor) return null;
  let picked;
  try {
    picked = await foundry.applications.api.DialogV2.prompt({
      window: { title: options.map(o => o.talent).filter((t, i, a) => a.indexOf(t) === i).join(" / ") },
      content: `<p>${escape(i18n("LASTARC.TalentBackstabStatusPrompt", { name: targetActor.name }))}</p><select name="status">
        <option value="">${escape(i18n("LASTARC.TalentBackstabStatusNone"))}</option>
        ${options.map(o => `<option value="${o.status}">${escape(statusLabel(o.status))} (${escape(o.talent)})</option>`).join("")}</select>`,
      ok: { label: game.i18n.localize("LASTARC.Use"), callback: (evt, button) => button.form.elements.status.value }
    });
  } catch (err) {
    return null;
  }
  const option = options.find(o => o.status === picked);
  if (!option) return null;
  return `${escape(option.talent)}: ${await applyTimedStatus(targetActor, option.status, actor, 1)}`;
}

/* -------------------------------------------- */
/*  Death Knell, Triumph of Death                */
/* -------------------------------------------- */

const DEATH_KNELL_FLAG = "deathKnellTurn";
export const EXTRA_PRIMARY_FLAG = "extraPrimary";

/** Death Knell: the extra primary action, once per turn, on the assassin's own turn. */
export async function deathKnell(attacker) {
  if (!hasTalent(attacker, "Death Knell") || !isOwnTurn(attacker)) return null;
  const key = turnKey();
  if (!key || attacker.getFlag(SYS(), DEATH_KNELL_FLAG) === key) return null;
  await attacker.setFlag(SYS(), DEATH_KNELL_FLAG, key);
  if (attacker.system.actionEconomy?.primaryUsed) await attacker.update({ "system.actionEconomy.primaryUsed": false });
  else await attacker.setFlag(SYS(), EXTRA_PRIMARY_FLAG, key);
  return i18n("LASTARC.TalentDeathKnell", { name: attacker.name });
}

/** Whether an unspent Death Knell action is waiting this turn (LastArcActor#spendAction). */
export function hasExtraPrimary(actor) {
  const key = turnKey();
  return !!key && actor?.getFlag?.(SYS(), EXTRA_PRIMARY_FLAG) === key;
}

/**
 * Triumph of Death: the necromancer whose Condemned target this was, if
 * the attacker is that necromancer or one of their undead.
 */
async function triumphOfDeath(attacker, target) {
  const { marksOn, isUndeadSummon } = await import("./talent-marks.mjs");
  let necromancer = null;
  if (hasTalent(attacker, "Triumph of Death") && marksOn(target, "condemn", attacker.uuid).length) necromancer = attacker;
  else if (isUndeadSummon(attacker)) {
    const summonerUuid = attacker.getFlag(SYS(), "summoned")?.summonerUuid;
    const summoner = summonerUuid ? fromUuidSync(summonerUuid) : null;
    if (summoner && hasTalent(summoner, "Triumph of Death") && marksOn(target, "condemn", summoner.uuid).length) necromancer = summoner;
  }
  if (!necromancer) return null;
  const used = necromancer.getFlag(SYS(), "summonDaily")?.encounter?.deathMarch;
  if (!used) return i18n("LASTARC.TalentTriumphOfDeathUnused", { name: necromancer.name });
  // Flags merge on update, so the use is cleared by setting it to null.
  if (necromancer.isOwner) await necromancer.update({ [`flags.${SYS()}.summonDaily.encounter.deathMarch`]: null });
  else return i18n("LASTARC.TalentTriumphOfDeathManual", { name: necromancer.name });
  return i18n("LASTARC.TalentTriumphOfDeath", { name: necromancer.name });
}

/**
 * A target dropped to 0 HP or the bottom of the Break Gauge
 * (helpers/class-features.mjs#afterDamageDealt).
 * @returns {Promise<string[]>} chat notes
 */
export async function afterTargetDowned(attacker, target) {
  const notes = [];
  const knell = await deathKnell(attacker);
  if (knell) notes.push(knell);
  const triumph = await triumphOfDeath(attacker, target);
  if (triumph) notes.push(triumph);
  return notes;
}

/* -------------------------------------------- */
/*  Blood Rite, Dark Renewal, Blood Magick       */
/* -------------------------------------------- */

const BLOOD_RITE_STEPS_FLAG = "bloodRiteSteps";
/** Statuses Blood Rite doesn't remove or block: they come from HP and death, not effects. */
const BLOOD_RITE_KEEPS = new Set(["dead", "unconscious"]);

/** Whether Blood Rite's immunity is running (helpers/status-immunity.mjs). */
export function bloodRiteImmune(actor, statusId) {
  if (BLOOD_RITE_KEEPS.has(statusId)) return false;
  return !!actor?.effects?.some(e => !e.disabled && e.getFlag?.(SYS(), "talentState")?.key === "bloodRite");
}

async function useBloodRite(item) {
  const actor = item.actor;
  if (!(await actor.spendAction("secondary"))) {
    ui.notifications?.warn(i18n("LASTARC.NoActionAvailable", { name: item.name, category: i18n("LASTARC.ActionSecondary") }));
    return null;
  }
  const flag = SYS();
  await actor.setFlag(flag, "gearPersistentSteps", (actor.getFlag(flag, "gearPersistentSteps") ?? 0) + 1);
  await actor.setFlag(flag, BLOOD_RITE_STEPS_FLAG, (actor.getFlag(flag, BLOOD_RITE_STEPS_FLAG) ?? 0) + 1);
  await actor.update({ "system.breakGauge.value": Math.min(5, (actor.system.breakGauge?.value ?? 0) + 1) });
  const removed = [];
  for (const id of Array.from(actor.statuses ?? [])) {
    if (BLOOD_RITE_KEEPS.has(id)) continue;
    await actor.toggleStatusEffect(id, { active: false });
    removed.push(statusLabel(id));
  }
  await setTalentState(actor, "bloodRite", { name: item.name, turns: 1 });
  return chat(actor, item.name, [
    i18n("LASTARC.TalentBloodRite", { name: escape(actor.name) }),
    removed.length ? i18n("LASTARC.TalentBloodRiteRemoved", { statuses: removed.map(escape).join(", ") }) : ""
  ].filter(Boolean));
}

/** Combat over: Blood Rite's steps went with the encounter's persistent steps. */
export async function clearBloodRiteSteps(actor) {
  if (actor?.getFlag(SYS(), BLOOD_RITE_STEPS_FLAG)) await actor.unsetFlag(SYS(), BLOOD_RITE_STEPS_FLAG);
}

/**
 * Dark Renewal: a black magick spell moved the target `steps` down the
 * Break Gauge. Once per encounter the caster may move up as many steps;
 * Blood Rite's persistent steps end first ("until the encounter ends or
 * you use Dark Renewal").
 * @returns {Promise<string|null>}
 */
export async function offerDarkRenewal(caster, steps) {
  if (!(steps > 0) || !hasTalent(caster, "Dark Renewal")) return null;
  if (talentUsesSpent(caster, "darkRenewal", "encounter") > 0) return null;
  if ((caster.system.breakGauge?.value ?? 0) <= 0 && !caster.getFlag(SYS(), BLOOD_RITE_STEPS_FLAG)) return null;
  if (!(await confirm("Dark Renewal", i18n("LASTARC.TalentDarkRenewalPrompt", { steps })))) return null;
  await spendTalentUse(caster, "darkRenewal", "encounter");
  const flag = SYS();
  const rite = caster.getFlag(flag, BLOOD_RITE_STEPS_FLAG) ?? 0;
  if (rite) {
    const persistent = caster.getFlag(flag, "gearPersistentSteps") ?? 0;
    await caster.setFlag(flag, "gearPersistentSteps", Math.max(0, persistent - rite));
    await caster.unsetFlag(flag, BLOOD_RITE_STEPS_FLAG);
  }
  const before = caster.system.breakGauge?.value ?? 0;
  await caster.shiftBreakGauge(-steps);
  const moved = before - (caster.system.breakGauge?.value ?? 0);
  return i18n("LASTARC.TalentDarkRenewal", { name: escape(caster.name), steps: moved });
}

/**
 * Blood Magick: offered on a black magick Spellcraft check that misses a
 * target or a tier it could reach. Rerolls (keeping the second), then
 * the caster loses 2d6 HP.
 * @param {Actor} caster
 * @param {object} spell
 * @param {number} total  The check's current total.
 * @param {boolean} worthIt  Whether a higher result would change anything.
 * @param {() => Promise<Roll>} reroll  Rolls the check again.
 * @returns {Promise<{roll: Roll, note: string}|null>}
 */
export async function offerBloodMagick(caster, spell, total, worthIt, reroll) {
  if (spell?.system?.school !== "black" || !worthIt || !hasTalent(caster, "Blood Magick")) return null;
  if (!(await confirm("Blood Magick", i18n("LASTARC.TalentBloodMagickPrompt", { total })))) return null;
  const roll = await reroll();
  const loss = await new Roll("2d6").evaluate();
  const hp = caster.system.resources?.hp;
  if (hp) await caster.update({ "system.resources.hp.value": Math.max(0, (hp.value ?? 0) - loss.total) });
  return { roll, note: i18n("LASTARC.TalentBloodMagick", { name: escape(caster.name), first: total, second: roll.total, hp: loss.total }) };
}

/* -------------------------------------------- */
/*  Adrenaline Rush                              */
/* -------------------------------------------- */

/** Whether Adrenaline Rush is turning the actor's Break Gauge penalty into a bonus. */
export function adrenalineRushActive(actor) {
  return !!actor?.effects?.some(e => !e.disabled && e.getFlag?.(SYS(), "talentState")?.key === "adrenalineRush");
}

async function useAdrenalineRush(item) {
  const actor = item.actor;
  if (talentUsesSpent(actor, "adrenalineRush", "encounter") > 0) {
    ui.notifications?.warn(i18n("LASTARC.TalentNoUsesLeft", { talent: item.name, name: actor.name }));
    return null;
  }
  if (talentState(actor, "adrenalineRush")) return null;
  await spendTalentUse(actor, "adrenalineRush", "encounter");
  await setTalentState(actor, "adrenalineRush", { name: item.name, turns: 1 });
  const penalty = actor.system.breakGauge?.ownPenalty ?? 0;
  return chat(actor, item.name, [i18n("LASTARC.TalentAdrenalineRush", { name: escape(actor.name), bonus: Math.abs(penalty) })]);
}

/* -------------------------------------------- */
/*  Beatdown, Encircle                           */
/* -------------------------------------------- */

/** Beatdown: after a charge hit, offer to knock the target prone. @returns {Promise<string|null>} */
export async function offerBeatdown(actor, targetActor) {
  if (!targetActor || !hasTalent(actor, "Beatdown")) return null;
  if (sizeIndex(targetActor) - sizeIndex(actor) > 1) return i18n("LASTARC.TalentBeatdownTooBig", { name: escape(targetActor.name) });
  if (targetActor.statuses?.has("prone")) return null;
  if (!(await confirm("Beatdown", i18n("LASTARC.TalentBeatdownPrompt", { name: targetActor.name })))) return null;
  return `Beatdown: ${await applyTimedStatus(targetActor, "prone", actor, 0)}`;
}

/** Encircle: a bow or crossbow wielder within point-blank range of the target flanks with it. */
export function encircleApplies(actor, weapon, actorToken, targetToken) {
  if (!actorToken || !targetToken || !hasTalent(actor, "Encircle") || !isBowOrCrossbow(weapon)) return false;
  const row = weaponRangeRow(weapon);
  return !!row && rangeSquares(actorToken, targetToken) <= RANGE_BANDS[row][0];
}

/** The bow or crossbow this token's actor has equipped, if Encircle lets it flank the target. */
export function encircleFlanker(token, targetToken) {
  const actor = token?.actor;
  if (!actor || !hasTalent(actor, "Encircle")) return false;
  const bow = actor.items?.find(i => i.type === "weapon" && i.system?.equipped && isBowOrCrossbow(i));
  return !!bow && encircleApplies(actor, bow, token, targetToken);
}

/* -------------------------------------------- */
/*  Jack of All Trades                           */
/* -------------------------------------------- */

/**
 * A check refused for training: once per day, Jack of All Trades makes
 * it anyway. @returns {Promise<boolean>} whether the check may go ahead
 */
export async function useJackOfAllTrades(actor, skillLabel) {
  if (!hasTalent(actor, "Jack of All Trades") || talentUsesSpent(actor, "jackOfAllTrades", "day") > 0) return false;
  if (!(await confirm("Jack of All Trades", i18n("LASTARC.TalentJackOfAllTradesPrompt", { skill: skillLabel })))) return false;
  await spendTalentUse(actor, "jackOfAllTrades", "day");
  return true;
}

/* -------------------------------------------- */
/*  Skill swaps: Legerdemain, Honeyed Words,     */
/*  Lay on Hands                                 */
/* -------------------------------------------- */

/** Talents that let one skill's check be made with another: [skill rolled, skill used, talent]. */
const SKILL_SWAPS = [
  ["deception", "spellcraft", "Legerdemain"],
  ["persuasion", "deception", "Honeyed Words"],
  ["medicine", "spellcraft", "Lay on Hands"]
];

/**
 * The better skill a talent lets this check use instead, or null.
 * "You may use X in place of Y": the higher total is taken.
 * @returns {{skill: string, total: number, talent: string}|null}
 */
export function skillSwap(actor, skillKey) {
  let best = null;
  for (const [rolled, used, talent] of SKILL_SWAPS) {
    if (rolled !== skillKey || !hasTalent(actor, talent)) continue;
    const total = actor.system.skills?.[used]?.total;
    if (typeof total !== "number" || total <= (actor.system.skills?.[skillKey]?.total ?? -Infinity)) continue;
    if (!best || total > best.total) best = { skill: used, total, talent };
  }
  return best;
}

/* -------------------------------------------- */
/*  Razor Dance, Polka                           */
/* -------------------------------------------- */

/** Razor Dance: the wielded melee weapon with the best attack bonus, or null. */
export function razorDanceWeapon(actor) {
  if (!hasTalent(actor, "Razor Dance")) return null;
  const melee = actor.items.filter(i => i.type === "weapon" && i.system?.equipped && !i.system.ranged);
  if (!melee.length) return null;
  const atk = (w) => Number(w.system.totalAtkBonus ?? w.system.attackBonus) || 0;
  return melee.reduce((a, b) => (atk(b) > atk(a) ? b : a));
}

/** Razor Dance: {attack, damage, name} for a Perform Dance check, or null. */
export function razorDanceBonus(actor, method) {
  if (method !== "dance") return null;
  const weapon = razorDanceWeapon(actor);
  if (!weapon) return null;
  return {
    name: weapon.name,
    attack: Number(weapon.system.totalAtkBonus ?? weapon.system.attackBonus) || 0,
    // The weapon's damage bonus: a socketed Material's or a Solar shard's (as helpers/calibrate.mjs reads it).
    damage: (Number(weapon.system.damageBonus) || 0) + (Number(weapon.system.totalDamageBonus ?? weapon.system.materialDamageBonus) || 0)
  };
}

/** Whether a performance is one Razor Dance adds damage (or MP loss) to. */
export function razorDanceAppliesTo(performance) {
  return /savage s[cz]+herzo|scamp.?s noctur/i.test(performance?.name ?? "");
}

/**
 * Polka: after a Perform Dance check, as a minor action, use its result
 * in place of Ref until the start of the dancer's next turn. Offered only
 * when the result beats the current Ref. Applied as the difference, so
 * other Ref changes still stack on top.
 * @returns {Promise<string|null>}
 */
export async function offerPolka(actor, total) {
  if (!hasTalent(actor, "Polka") || typeof total !== "number") return null;
  const ref = actor.system.defences?.reflex?.total ?? 0;
  if (total <= ref || actor.system.actionEconomy?.minorUsed) return null;
  if (!(await confirm("Polka", i18n("LASTARC.TalentPolkaPrompt", { total, ref })))) return null;
  if (!(await actor.spendAction("minor"))) return null;
  await setTalentState(actor, "polka", {
    name: `Polka (Ref ${total})`, turns: 1,
    changes: [{ key: "system.defences.reflex.misc", mode: 2, value: String(total - ref) }],
    data: { ref: total }
  });
  return i18n("LASTARC.TalentPolka", { name: escape(actor.name), total });
}

/* -------------------------------------------- */
/*  Nature's Wrath, Elusive Jump, Enspell        */
/* -------------------------------------------- */

async function useNaturesWrath(item) {
  const actor = item.actor;
  if (!actor.getFlag(SYS(), "shapeOf")) {
    ui.notifications?.warn(i18n("LASTARC.TalentNaturesWrathNoShape", { name: actor.name }));
    return null;
  }
  await setTalentState(actor, "naturesWrath", {
    name: item.name, turns: 1,
    changes: [{ key: "system.defences.will.misc", mode: 2, value: "-5" }]
  });
  return chat(actor, item.name, [i18n("LASTARC.TalentNaturesWrath", { name: escape(actor.name) })]);
}

/** Nature's Wrath: offer to reroll a missed attack (keeping the second). */
export async function naturesWrathReroll(actor, outcome) {
  if (["hit", "critical"].includes(outcome)) return false;
  if (!actor?.effects?.some(e => !e.disabled && e.getFlag?.(SYS(), "talentState")?.key === "naturesWrath")) return false;
  return confirm("Nature's Wrath", i18n("LASTARC.TalentNaturesWrathReroll"));
}

const ELUSIVE_JUMP_FLAG = "elusiveJumpTurn";

/** Elusive Jump: once per turn, a minor action and a DC 15 Athletics check to move half speed without provoking. */
async function useElusiveJump(item) {
  const actor = item.actor;
  const key = turnKey();
  if (key && actor.getFlag(SYS(), ELUSIVE_JUMP_FLAG) === key) {
    ui.notifications?.warn(i18n("LASTARC.TalentOncePerTurn", { talent: item.name, name: actor.name }));
    return null;
  }
  if (key && !(await actor.spendAction("minor"))) {
    ui.notifications?.warn(i18n("LASTARC.NoActionAvailable", { name: item.name, category: i18n("LASTARC.ActionMinor") }));
    return null;
  }
  if (key) await actor.setFlag(SYS(), ELUSIVE_JUMP_FLAG, key);
  const roll = await actor.rollSkill("athletics");
  const total = roll?.total ?? null;
  if (total === null) return null;
  if (total < 15) return chat(actor, item.name, [i18n("LASTARC.TalentElusiveJumpFail", { name: escape(actor.name), total })]);
  const squares = Math.floor((actor.system.speed?.land ?? 0) / 2);
  const flag = "nonProvokingSquares";
  if (squares > 0) await actor.setFlag(SYS(), flag, (actor.getFlag(SYS(), flag) ?? 0) + squares);
  // The leap is its own movement, on top of what the turn has paid for (helpers/movement.mjs).
  if (squares > 0 && key) await grantMovement(actor, squares, { source: item.name });
  return chat(actor, item.name, [i18n("LASTARC.TalentElusiveJump", { name: escape(actor.name), squares })]);
}

const ENSPELL_SPELLS = /^(galvanic|gelid|scorching) strike$/i;

/** Enspell (Battlemage): Galvanic, Gelid or Scorching Strike as a minor action. */
export function enspellCategory(actor, spell, category) {
  if (!["primary", "secondary"].includes(category) || !ENSPELL_SPELLS.test(String(spell?.name ?? "").trim())) return category;
  return hasTalent(actor, "Enspell") ? "minor" : category;
}

/** Talents with their own Use flow (talents.mjs#useTalent). */
export const COMBAT_TALENT_USES = {
  "Blood Rite": useBloodRite,
  "Adrenaline Rush": useAdrenalineRush,
  "Nature's Wrath": useNaturesWrath,
  "Elusive Jump": useElusiveJump
};
