/**
 * Talent automation, batch 3a: talents that leave something on another
 * creature, plus the talents that hang off Channel, Leaping Lance and
 * Stab and Grab, and healing others.
 *
 * Marks on a target (a "talent mark" ActiveEffect on the marked
 * creature, naming the creature whose talent put it there):
 *  - Addle (Archmage): a spell that fails to beat a target's Defence
 *    leaves it 5 lower against your next spell at it.
 *  - Fascinate (Enchanter): blue magick that misses Will by 5 or less
 *    gives -2 to attacks and checks until the start of your next turn.
 *  - Provoke / Vendetta (Gladiator): Persuasion against the Will of
 *    every enemy within 4 squares; provoked enemies take -5 (Vendetta:
 *    -2 on a failure) to attacks against your allies. A provoked enemy
 *    that hits you is no longer provoked.
 *  - Terrorise (Fell Knight): the first time each enemy comes within 4
 *    squares in combat, Spellcraft against its Will; on a success it
 *    takes -2 to Defences, attacks and checks while within 4 squares.
 *  - Expose / Shear (Spellbreaker): weapon check, then Disable against
 *    Fort; physical (Expose) or elemental (Shear) damage then ignores 5
 *    DR on the target for the encounter, stacking.
 *  - Condemn / Massacre (Necromancer): your undead may reroll attacks
 *    against the Condemned target (keeping the second), and with
 *    Massacre each exploding die adds 2 dice against it.
 *
 * Damage over time (a "talent DoT" ActiveEffect, triggered at the start
 * of its carrier's turn):
 *  - Lacerate (Cutthroat): a Backstab that beats Ref and Fort deals 1/2
 *    the damage again at the start of the target's next turn, and 1/4 at
 *    the start of the turn after.
 *  - Pestilence / Outbreak (Necromancer): black magick that inflicts a
 *    status on a living creature deals 1d6 per status still on it at the
 *    start of each of its turns. Outbreak also hits the caster's enemies
 *    within 2 squares, spreading Pestilence to living ones with a status.
 *
 * Also here: Searing Flame (fire spell gauge steps become an Injury),
 * Channel with Manafont and Divine Preservation, Leaping Lance with
 * Dragon Piercer I/II and Dragon Breaker, Stab and Grab with Mug I/II,
 * Lancet and Clemency. Eternal Servitude lives in helpers/summoning.mjs,
 * beside the rule it changes.
 *
 * Writes to a creature the user doesn't own go through the GM relay in
 * helpers/summoning.mjs (TALENT_GM_OPS, registered from the system entry).
 */

import { LAST_ARC } from "./config.mjs";
import { hasTalent, talentUsesSpent, spendTalentUse, isDeniedAgi } from "./talents.mjs";
import { classLevelOf, hasFeature, featureRank, PHYSICAL_TYPES, ELEMENTAL_TYPES } from "./gear-rules.mjs";
import { getActorToken, squaresBetween, weaponReach } from "./threat.mjs";
import { getCreatureCategoryItem, isLivingCreature } from "./creature-category.mjs";
import { INJURY_FLAG } from "./injuries.mjs";
import { isImmuneToStatus } from "./status-immunity.mjs";
import { runAsGM } from "./summoning.mjs";
import { rollD20Contested, postD20Roll } from "../dice.mjs";
import { itemsNamed } from "./item-keys.mjs";
import { effectiveGrip } from "./weapon-size.mjs";
import { areAllies, areEnemies } from "./sides.mjs";

const SYS = () => game.system.id;
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

/** Flag on a mark ActiveEffect: {key, sourceUuid, sourceName, turns, stacks, ...data}. */
export const MARK_FLAG = "talentMark";
/** Flag on a damage-over-time ActiveEffect (Lacerate, Pestilence). */
export const DOT_FLAG = "talentDot";

const MARK_IMG = {
  addle: "icons/svg/daze.svg",
  fascinate: "icons/svg/daze.svg",
  provoke: "icons/svg/target.svg",
  terrorise: "icons/svg/terror.svg",
  expose: "icons/svg/downgrade.svg",
  shear: "icons/svg/downgrade.svg",
  condemn: "icons/svg/skull.svg"
};

/* -------------------------------------------- */
/*  Writing to another creature                  */
/* -------------------------------------------- */

/** GM-side operation for the relay: effect and actor changes on one target. */
export const TALENT_GM_OPS = {
  async talentEffects({ targetUuid, create = [], update = [], remove = [], actorUpdate = null }) {
    const target = await fromUuid(targetUuid);
    if (!target) return null;
    const ids = remove.filter(id => target.effects.has(id));
    if (ids.length) await target.deleteEmbeddedDocuments("ActiveEffect", ids);
    if (update.length) await target.updateEmbeddedDocuments("ActiveEffect", update);
    if (create.length) await target.createEmbeddedDocuments("ActiveEffect", create);
    if (actorUpdate) await target.update(actorUpdate);
    return true;
  }
};

/** Change effects (and the actor) on `target`, directly or through the GM. */
export async function onTarget(source, target, ops) {
  if (!target) return null;
  if (target.isOwner) return TALENT_GM_OPS.talentEffects({ targetUuid: target.uuid, ...ops });
  return runAsGM("talentEffects", { summonerUuid: source.uuid, targetUuid: target.uuid, ...ops });
}

export async function chat(actor, title, notes) {
  if (!notes.length) return null;
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack">${title ? `<strong>${title}</strong>` : ""}${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
  });
}

export async function confirmPrompt(title, label) {
  try {
    return await foundry.applications.api.DialogV2.confirm({ window: { title }, content: `<p>${foundry.utils.escapeHTML(label)}</p>` });
  } catch (err) {
    return false;
  }
}

/** Every actor with a token on the current scene, plus every combatant. */
export function actorsInPlay() {
  const set = new Set();
  for (const t of canvas?.tokens?.placeables ?? []) if (t.actor) set.add(t.actor);
  for (const c of game.combat?.combatants ?? []) if (c.actor) set.add(c.actor);
  return [...set];
}

export function sameSide(a, b) {
  const ta = getActorToken(a), tb = getActorToken(b);
  return !!ta && !!tb && areAllies(ta, tb);
}

export function enemies(a, b) {
  const ta = getActorToken(a), tb = getActorToken(b);
  return !!ta && !!tb && areEnemies(ta, tb);
}

/** Squares between two actors' tokens, or Infinity without a scene. */
export function distance(a, b) {
  const ta = getActorToken(a), tb = getActorToken(b);
  if (!ta || !tb || ta.document.parent?.id !== tb.document.parent?.id) return Infinity;
  return squaresBetween(ta, tb);
}

/** -N to every skill and weapon skill (attacks and checks), and optionally every Defence. */
function checkPenaltyChanges(value, { defences = false } = {}) {
  const add = (key) => ({ key, mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: String(value) });
  const changes = [
    ...Object.keys(LAST_ARC.skills).map(k => add(`system.skills.${k}.misc`)),
    ...Object.keys(LAST_ARC.weaponSkills).map(k => add(`system.weaponSkills.${k}.misc`))
  ];
  if (defences) changes.push(...["reflex", "fortitude", "will"].map(k => add(`system.defences.${k}.misc`)));
  return changes;
}

/* -------------------------------------------- */
/*  Marks                                        */
/* -------------------------------------------- */

/** The mark effects of `key` on an actor, optionally only one source's. */
export function marksOn(actor, key, sourceUuid = null) {
  return actor?.effects?.filter(e => {
    const m = e.getFlag?.(SYS(), MARK_FLAG);
    return m && m.key === key && (!sourceUuid || m.sourceUuid === sourceUuid);
  }) ?? [];
}

const markData = (effect) => effect.getFlag(SYS(), MARK_FLAG);

/**
 * Put a mark on `target` from `source`. `turns` counts down at the start
 * of the SOURCE's turns (1 = until the start of its next turn); null
 * lasts the encounter. `stack` adds to an existing mark from the same
 * source instead of replacing it.
 */
export async function placeMark(source, target, key, { name, turns = null, changes = [], data = {}, stack = false, disabled = false } = {}) {
  const existing = marksOn(target, key, source.uuid);
  const ops = { create: [], update: [], remove: [] };
  if (stack && existing.length) {
    const stacks = (Number(markData(existing[0]).stacks) || 1) + 1;
    ops.update.push({ _id: existing[0].id, name: `${name} x${stacks}`, [`flags.${SYS()}.${MARK_FLAG}.stacks`]: stacks });
  } else {
    ops.remove.push(...existing.map(e => e.id));
    ops.create.push({
      name, img: MARK_IMG[key] ?? "icons/svg/aura.svg", changes, disabled,
      flags: { [SYS()]: { [MARK_FLAG]: { ...data, key, sourceUuid: source.uuid, sourceName: source.name, turns, stacks: 1 } } }
    });
  }
  return onTarget(source, target, ops);
}

/** Remove `source`'s marks of `key` from `target` (every source's, without one). */
export async function clearMarks(source, target, key, sourceUuid = source?.uuid) {
  const ids = marksOn(target, key, sourceUuid).map(e => e.id);
  if (!ids.length) return null;
  return onTarget(source, target, { remove: ids });
}

/** Start of `source`'s turn: count down the timed marks it put on others. */
export async function tickSourceMarks(source) {
  if (!source) return;
  for (const actor of actorsInPlay()) {
    const ops = { update: [], remove: [] };
    for (const effect of actor.effects ?? []) {
      const m = effect.getFlag?.(SYS(), MARK_FLAG);
      if (!m || m.sourceUuid !== source.uuid || m.turns === null || m.turns === undefined) continue;
      const turns = (Number(m.turns) || 1) - 1;
      if (turns > 0) ops.update.push({ _id: effect.id, [`flags.${SYS()}.${MARK_FLAG}.turns`]: turns });
      else ops.remove.push(effect.id);
    }
    if (ops.update.length || ops.remove.length) await TALENT_GM_OPS.talentEffects({ targetUuid: actor.uuid, ...ops });
  }
}

/** The combat ended: every mark ends with it (GM side). */
export async function endEncounterMarks(actors) {
  for (const actor of actors) {
    const ids = actor?.effects?.filter(e => e.getFlag?.(SYS(), MARK_FLAG)).map(e => e.id) ?? [];
    if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
    if (actor?.getFlag(SYS(), "terroriseTested")) await actor.unsetFlag(SYS(), "terroriseTested");
  }
}

/* -------------------------------------------- */
/*  Attacks: Provoke, Condemn, Massacre          */
/* -------------------------------------------- */

/**
 * Provoke's -5 (Vendetta's -2) on an attack by a provoked creature
 * against one of the provoker's allies — not against the provoker.
 * @returns {{value: number, sources: string[]}}
 */
export function provokePenalty(attacker, targetActor) {
  const out = { value: 0, sources: [] };
  if (!attacker || !targetActor) return out;
  for (const effect of marksOn(attacker, "provoke")) {
    const m = markData(effect);
    if (m.sourceUuid === targetActor.uuid) continue;
    const provoker = fromUuidSync(m.sourceUuid);
    if (!provoker || !sameSide(provoker, targetActor)) continue;
    const value = Number(m.penalty) || -5;
    if (value < out.value) out.value = value;
    out.sources.push(m.sourceName);
  }
  return out;
}

/** A hit landed: a provoked attacker that hits its provoker is no longer provoked by it. */
export async function onAttackHit(attacker, targetActor) {
  if (!attacker || !targetActor || !marksOn(attacker, "provoke", targetActor.uuid).length) return;
  await clearMarks(targetActor, attacker, "provoke", targetActor.uuid);
  await chat(attacker, "Provoke", [i18n("LASTARC.TalentProvokeEnds", { name: attacker.name, provoker: targetActor.name })]);
}

/** Whether a summoned creature is undead (Summon Darkness undead, Living Dead, Army of Darkness, Soul Hunter). */
export function isUndeadSummon(actor) {
  const info = actor?.getFlag?.(SYS(), "summoned");
  if (!info) return false;
  return !!(info.reanimated || info.minion || getCreatureCategoryItem(actor)?.system?.category === "undead");
}

/**
 * Condemn: the summoner whose Condemned target this undead attacker is
 * attacking, or null.
 * @returns {{summoner: Actor, massacre: boolean}|null}
 */
export function condemnedFor(attacker, targetActor) {
  if (!targetActor || !isUndeadSummon(attacker)) return null;
  const info = attacker.getFlag(SYS(), "summoned");
  const mark = marksOn(targetActor, "condemn", info.summonerUuid)[0];
  if (!mark) return null;
  const summoner = fromUuidSync(info.summonerUuid);
  if (!summoner) return null;
  return { summoner, massacre: hasTalent(summoner, "Massacre") };
}

/** Offer Condemn's reroll ("keep the second") on a missed undead attack. */
export async function condemnReroll(attacker, targetActor, outcome) {
  if (["hit", "critical"].includes(outcome)) return false;
  if (!condemnedFor(attacker, targetActor)) return false;
  return confirmPrompt("Condemn", i18n("LASTARC.TalentCondemnReroll", { name: targetActor.name }));
}

/* -------------------------------------------- */
/*  Spells: Addle, Fascinate                     */
/* -------------------------------------------- */

/** Addle: -5 to a target's Defences against this caster's spell. */
export function addleAdjustment(caster, targetActor) {
  return (hasTalent(caster, "Addle") && marksOn(targetActor, "addle", caster.uuid).length) ? -5 : 0;
}

/**
 * After a spell resolves against its targets: Addle's mark is used up
 * (and a new one goes on each target the spell missed), and Fascinate
 * puts its -2 on blue magick that missed Will by 5 or less.
 * @param {Actor} caster
 * @param {Item} spell
 * @param {number} castTotal
 * @param {Array<{targetActor: Actor, targetDefence: number|null, outcome: string}>} entries
 * @returns {Promise<string[]>} Chat notes.
 */
export async function afterSpellResolved(caster, spell, castTotal, entries) {
  const notes = [];
  const system = spell.system;
  for (const { targetActor, targetDefence, outcome } of entries) {
    if (!targetActor || targetActor === caster) continue;
    const addled = marksOn(targetActor, "addle", caster.uuid).length > 0;
    if (addled) await clearMarks(caster, targetActor, "addle");
    if (outcome !== "miss" || targetDefence === null) continue;
    if (hasTalent(caster, "Addle")) {
      await placeMark(caster, targetActor, "addle", { name: `Addle (${caster.name})` });
      notes.push(i18n("LASTARC.TalentAddle", { name: targetActor.name, caster: caster.name }));
    }
    if (system.school === "blue" && system.defenceType === "will" && targetDefence - castTotal <= 5 && hasTalent(caster, "Fascinate")) {
      await placeMark(caster, targetActor, "fascinate", { name: `Fascinate (${caster.name})`, turns: 1, changes: checkPenaltyChanges(-2) });
      notes.push(i18n("LASTARC.TalentFascinate", { name: targetActor.name }));
    }
  }
  return notes;
}

/* -------------------------------------------- */
/*  Pestilence, Outbreak, Lacerate               */
/* -------------------------------------------- */

/** Damage-over-time effects on an actor. */
export function dotsOn(actor, kind = null) {
  return actor?.effects?.filter(e => {
    const d = e.getFlag?.(SYS(), DOT_FLAG);
    return d && (!kind || d.kind === kind);
  }) ?? [];
}

/**
 * Pestilence: black magick that inflicted statuses on living creatures.
 * Each target's new statuses join any Pestilence from this caster.
 * @param {Actor} caster
 * @param {Map<Actor, string[]>} applied  Statuses each target newly took.
 * @returns {Promise<string[]>}
 */
export async function applyPestilence(caster, applied) {
  const notes = [];
  if (!hasTalent(caster, "Pestilence") || !applied?.size) return notes;
  for (const [target, statuses] of applied) {
    if (!statuses.length || !isLivingCreature(target)) continue;
    await addPestilence(caster, target, statuses);
    notes.push(i18n("LASTARC.TalentPestilence", { name: target.name, count: statuses.length }));
  }
  return notes;
}

async function addPestilence(caster, target, statuses) {
  const existing = dotsOn(target, "pestilence").find(e => e.getFlag(SYS(), DOT_FLAG).sourceUuid === caster.uuid);
  if (existing) {
    const merged = [...new Set([...(existing.getFlag(SYS(), DOT_FLAG).statuses ?? []), ...statuses])];
    return onTarget(caster, target, { update: [{ _id: existing.id, [`flags.${SYS()}.${DOT_FLAG}.statuses`]: merged }] });
  }
  return onTarget(caster, target, {
    create: [{
      name: `Pestilence (${caster.name})`, img: "icons/svg/biohazard.svg",
      flags: { [SYS()]: { [DOT_FLAG]: { kind: "pestilence", sourceUuid: caster.uuid, sourceName: caster.name, statuses } } }
    }]
  });
}

/**
 * Lacerate: a Backstab that beat Ref and Fort deals 1/2 the damage dealt
 * at the start of the target's next turn and 1/4 at the one after.
 */
export async function applyLacerate(attacker, target, dealt) {
  const schedule = [Math.floor(dealt / 2), Math.floor(dealt / 4)].filter(n => n > 0);
  if (!schedule.length) return null;
  await onTarget(attacker, target, {
    create: [{
      name: `Lacerate (${attacker.name})`, img: "icons/svg/blood.svg",
      flags: { [SYS()]: { [DOT_FLAG]: { kind: "lacerate", sourceUuid: attacker.uuid, sourceName: attacker.name, schedule } } }
    }]
  });
  return i18n("LASTARC.TalentLacerate", { name: target.name, first: schedule[0], second: schedule[1] ?? 0 });
}

/** Start of a creature's turn: its Lacerate and Pestilence damage (GM side). */
export async function triggerTalentDots(actor) {
  for (const effect of dotsOn(actor)) {
    const data = effect.getFlag(SYS(), DOT_FLAG);
    if (data.kind === "lacerate") {
      const [amount, ...rest] = data.schedule ?? [];
      if (amount > 0) {
        const res = await actor.applyDamage(amount, { damageType: "unaspected", ignoreDR: true, wakesSleeper: false });
        await chat(actor, "Lacerate", [i18n("LASTARC.TalentDotDamage", { name: actor.name, dealt: res.damageDealt, hp: res.hpAfter })]);
      }
      if (rest.length) await effect.setFlag(SYS(), DOT_FLAG, { ...data, schedule: rest });
      else await effect.delete();
    } else if (data.kind === "pestilence") {
      await triggerPestilence(actor, effect, data);
    }
  }
}

async function triggerPestilence(actor, effect, data) {
  const present = (data.statuses ?? []).filter(id => actor.statuses?.has(id));
  if (!present.length) {
    await effect.delete();
    await chat(actor, "Pestilence", [i18n("LASTARC.TalentPestilenceEnds", { name: actor.name })]);
    return;
  }
  const roll = await new Roll(`${present.length}d6x`).evaluate();
  const res = await actor.applyDamage(roll.total, { damageType: "unaspected", wakesSleeper: false });
  const notes = [i18n("LASTARC.TalentDotDamage", { name: actor.name, dealt: res.damageDealt, hp: res.hpAfter })];
  if (present.length < data.statuses.length) await effect.setFlag(SYS(), DOT_FLAG, { ...data, statuses: present });

  // Outbreak: the caster's enemies within 2 squares take the same damage;
  // living ones with a status catch Pestilence.
  const caster = data.sourceUuid ? await fromUuid(data.sourceUuid) : null;
  if (caster && hasTalent(caster, "Outbreak")) {
    for (const other of actorsInPlay()) {
      if (other === actor || other === caster || !enemies(caster, other) || distance(actor, other) > 2) continue;
      const hit = await other.applyDamage(roll.total, { damageType: "unaspected", wakesSleeper: false });
      notes.push(i18n("LASTARC.TalentOutbreakDamage", { name: other.name, dealt: hit.damageDealt }));
      const statuses = [...(other.statuses ?? [])].filter(id => !["dead", "unconscious"].includes(id));
      if (statuses.length && isLivingCreature(other) && !dotsOn(other, "pestilence").length) {
        await addPestilence(caster, other, statuses);
        notes.push(i18n("LASTARC.TalentOutbreakSpread", { name: other.name }));
      }
    }
  }
  await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `<div class="last-arc-attack"><strong>Pestilence</strong>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
}

/* -------------------------------------------- */
/*  Searing Flame                                */
/* -------------------------------------------- */

/**
 * Searing Flame (Warlock): a red magick fire spell (or one Doomfire made
 * black) that moves its target down the Break Gauge leaves an Injury
 * instead: the step is persistent until a Medicine check removes it.
 */
export async function searingFlameInjury(caster, target, steps = 1) {
  const label = game.i18n.localize("LASTARC.InjuryInjury");
  const create = Array.from({ length: steps }, () => ({
    name: `${label} (Searing Flame)`, img: "icons/svg/fire.svg",
    description: game.i18n.localize("LASTARC.TalentSearingFlameHint"),
    flags: { [SYS()]: { [INJURY_FLAG]: "injury" } }
  }));
  await onTarget(caster, target, { create });
  return i18n("LASTARC.TalentSearingFlame", { name: target.name });
}

/* -------------------------------------------- */
/*  Use buttons: Provoke, Expose, Shear, Condemn */
/* -------------------------------------------- */

/** "May not be used again on your next turn": the round this was last used, in this combat. */
function onCooldown(actor, key) {
  const used = actor.getFlag(SYS(), "talentCooldown")?.[key];
  const combat = game.combat;
  return !!(used && combat?.started && used.combat === combat.id && combat.round === used.round + 1);
}

async function setCooldown(actor, key) {
  if (!game.combat?.started) return;
  await actor.setFlag(SYS(), "talentCooldown", { ...(actor.getFlag(SYS(), "talentCooldown") ?? {}), [key]: { combat: game.combat.id, round: game.combat.round } });
}

export async function spendAction(actor, name, category) {
  if (await actor.spendAction(category)) return true;
  ui.notifications?.warn(i18n("LASTARC.NoActionAvailable", { name, category: game.i18n.localize(LAST_ARC.actionCategories[category] ?? category) }));
  return false;
}

/** 1d20 + total against a Defence, posted to chat. */
export async function checkVs(actor, total, defence, flavor) {
  const roll = await rollD20Contested("1d20 + @total", { total }, actor, { zodiac: true });
  const success = defence !== null && roll.total >= defence;
  await postD20Roll(roll, { actor, flavor: `${flavor}<div class="attack-outcome outcome-${success ? "hit" : "miss"}">${i18n(success ? "LASTARC.OutcomeHit" : "LASTARC.OutcomeMiss")}</div></div>` });
  return { roll, success };
}

/**
 * Talents with their own Use flow, called from talents.mjs#useTalent.
 * Each one checks everything before spending its action.
 */
export const MARK_TALENT_USES = {
  "Provoke": useProvoke,
  "Expose": (item) => useExpose(item, "expose"),
  "Shear": (item) => useExpose(item, "shear"),
  "Condemn": useCondemn,
  // Imported here, not at the top: helpers/pets.mjs is loaded on demand.
  "Tame": async (item) => (await import("./pets.mjs")).useTame(item)
};

/**
 * Provoke (Gladiator): once per turn, a minor action; Persuasion against
 * the Will of every enemy within 4 squares. Not again on your next turn.
 * Using it again ends the earlier provocation.
 */
async function useProvoke(item) {
  const actor = item.actor;
  if (onCooldown(actor, "provoke")) { ui.notifications?.warn(i18n("LASTARC.TalentCooldown", { talent: item.name })); return null; }
  const foes = actorsInPlay().filter(a => a !== actor && enemies(actor, a) && distance(actor, a) <= 4);
  if (!foes.length) { ui.notifications?.warn(i18n("LASTARC.TalentNoEnemiesNear", { talent: item.name, squares: 4 })); return null; }
  if (!(await spendAction(actor, item.name, "minor"))) return null;
  await setCooldown(actor, "provoke");
  for (const other of actorsInPlay()) if (marksOn(other, "provoke", actor.uuid).length) await clearMarks(actor, other, "provoke");

  const total = actor.system.skills?.persuasion?.total ?? 0;
  const roll = await rollD20Contested("1d20 + @total", { total }, actor, { zodiac: true });
  const notes = [];
  for (const foe of foes) {
    const will = foe.system.defences?.will?.total ?? null;
    if (will !== null && roll.total >= will) {
      await placeMark(actor, foe, "provoke", { name: `Provoked (${actor.name})`, data: { penalty: -5 } });
      notes.push(i18n("LASTARC.TalentProvoked", { name: foe.name, will, penalty: -5 }));
    } else if (hasTalent(actor, "Vendetta")) {
      await placeMark(actor, foe, "provoke", { name: `Provoked (${actor.name}, Vendetta)`, data: { penalty: -2 } });
      notes.push(i18n("LASTARC.TalentVendetta", { name: foe.name, will: will ?? "?" }));
    } else {
      notes.push(i18n("LASTARC.TalentProvokeResisted", { name: foe.name, will: will ?? "?" }));
    }
  }
  await postD20Roll(roll, { actor, flavor: `<div class="last-arc-attack"><strong>Provoke</strong> — ${game.i18n.localize(LAST_ARC.skills.persuasion?.label ?? "Persuasion")}${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}<div class="attack-note">${i18n("LASTARC.TalentProvokeHint")}</div></div>` });
  return roll;
}

/** The equipped melee weapon to use, asking when there's more than one. */
export async function pickMeleeWeapon(actor) {
  const weapons = actor.items.filter(i => i.type === "weapon" && i.system.equipped && !i.system.ranged);
  if (weapons.length <= 1) return weapons[0] ?? null;
  try {
    const id = await foundry.applications.api.DialogV2.prompt({
      window: { title: game.i18n.localize("LASTARC.TalentPickWeapon") },
      content: `<select name="weapon">${weapons.map(w => `<option value="${w.id}">${foundry.utils.escapeHTML(w.name)}</option>`).join("")}</select>`,
      ok: { label: game.i18n.localize("LASTARC.Use"), callback: (evt, button) => button.form.elements.weapon.value }
    });
    return actor.items.get(id) ?? null;
  } catch (err) {
    return null;
  }
}

/**
 * Expose / Shear (Spellbreaker): a primary action. A melee weapon check
 * against a creature in reach (against its Ref), then a Disable check
 * against its Fort with the weapon's attack bonus. On a success,
 * physical (Expose) or elemental (Shear) damage ignores 5 more DR on it
 * for the encounter. Not again on your next turn.
 */
async function useExpose(item, kind) {
  const actor = item.actor;
  const target = Array.from(game.user.targets)[0]?.actor ?? null;
  if (!target || target === actor) { ui.notifications?.warn(i18n("LASTARC.TalentNeedsTarget", { talent: item.name })); return null; }
  if (onCooldown(actor, kind)) { ui.notifications?.warn(i18n("LASTARC.TalentCooldown", { talent: item.name })); return null; }
  const weapon = await pickMeleeWeapon(actor);
  if (!weapon) { ui.notifications?.warn(i18n("LASTARC.TalentNeedsMeleeWeapon", { talent: item.name })); return null; }
  if (distance(actor, target) > Math.max(1, weaponReach(weapon))) { ui.notifications?.warn(i18n("LASTARC.TalentOutOfReach", { name: target.name, weapon: weapon.name })); return null; }
  if (!(await spendAction(actor, item.name, "primary"))) return null;
  await setCooldown(actor, kind);

  const atk = weapon.system.totalAtkBonus ?? weapon.system.materialAtkBonus ?? 0;
  const ref = target.system.defences?.reflex?.total ?? null;
  const first = await checkVs(actor, (actor.system.weaponSkills?.[effectiveGrip(weapon, actor).skill]?.total ?? 0) + atk, ref,
    `<div class="last-arc-attack"><strong>${item.name}</strong> — ${weapon.name}<div class="attack-target">${i18n("LASTARC.AttackVsTarget", { target: target.name, defence: ref ?? "?" })}</div>`);
  if (!first.success) return first.roll;
  const fort = target.system.defences?.fortitude?.total ?? null;
  const second = await checkVs(actor, (actor.system.skills?.disable?.total ?? 0) + atk, fort,
    `<div class="last-arc-attack"><strong>${item.name}</strong> — ${game.i18n.localize(LAST_ARC.skills.disable?.label ?? "Disable")}<div class="attack-target">${i18n("LASTARC.TalentVsFort", { target: target.name, defence: fort ?? "?" })}</div>`);
  if (!second.success) return second.roll;

  await placeMark(actor, target, kind, { name: `${item.name} (${actor.name})`, stack: true });
  const total = 5 * markStacks(target, kind);
  await chat(actor, item.name, [i18n(kind === "expose" ? "LASTARC.TalentExpose" : "LASTARC.TalentShear", { name: target.name, dr: total })]);
  return second.roll;
}

function markStacks(actor, key) {
  return marksOn(actor, key).reduce((n, e) => n + (Number(markData(e).stacks) || 1), 0);
}

/**
 * Expose / Shear's DR ignored by damage of this type against the actor.
 * "Effects that grant DR are unaffected": only the armour part of the
 * DR (everything but the misc/effect value) can be ignored.
 */
export function exposedDrIgnore(actor, damageType) {
  const key = PHYSICAL_TYPES.includes(damageType) ? "expose" : (ELEMENTAL_TYPES.includes(damageType) ? "shear" : null);
  if (!key) return 0;
  const stacks = markStacks(actor, key);
  if (!stacks) return 0;
  const dr = actor.system.damageReduction ?? {};
  const armour = Math.max(0, (dr.total ?? 0) - Math.max(0, dr.misc ?? 0));
  return Math.min(armour, 5 * stacks);
}

/**
 * Condemn (Necromancer): a primary action designating a target within 12
 * squares for the encounter; using it again switches the target.
 */
async function useCondemn(item) {
  const actor = item.actor;
  const target = Array.from(game.user.targets)[0]?.actor ?? null;
  if (!target || target === actor) { ui.notifications?.warn(i18n("LASTARC.TalentNeedsTarget", { talent: item.name })); return null; }
  if (distance(actor, target) > 12 && getActorToken(actor) && getActorToken(target)) { ui.notifications?.warn(i18n("LASTARC.PlaceTooFar", { range: 12 })); return null; }
  if (!(await spendAction(actor, item.name, "primary"))) return null;
  for (const other of actorsInPlay()) if (other !== target && marksOn(other, "condemn", actor.uuid).length) await clearMarks(actor, other, "condemn");
  await placeMark(actor, target, "condemn", { name: `Condemned (${actor.name})` });
  return chat(actor, "Condemn", [i18n("LASTARC.TalentCondemn", { name: target.name }), ...(hasTalent(actor, "Massacre") ? [i18n("LASTARC.TalentMassacreHint")] : [])]);
}

/* -------------------------------------------- */
/*  Terrorise                                    */
/* -------------------------------------------- */

/**
 * Terrorise (Fell Knight), run on the GM's client whenever tokens move
 * or a combat starts: each enemy that is within 4 squares of a Terrorise
 * holder for the first time this combat is tested once (Spellcraft
 * against its Will), and every Terrorise mark switches on or off with
 * the distance to the creature that put it there.
 */
export async function updateTerrorise() {
  if (!game.user.isActiveGM || !game.combat?.started || !canvas?.ready) return;
  const actors = actorsInPlay();
  for (const holder of actors.filter(a => hasTalent(a, "Terrorise"))) {
    const tested = holder.getFlag(SYS(), "terroriseTested");
    const ids = tested?.combat === game.combat.id ? [...(tested.ids ?? [])] : [];
    let changed = false;
    for (const foe of actors) {
      if (foe === holder || !enemies(holder, foe) || ids.includes(foe.uuid) || distance(holder, foe) > 4) continue;
      ids.push(foe.uuid); changed = true;
      await terroriseTest(holder, foe);
    }
    if (changed) await holder.setFlag(SYS(), "terroriseTested", { combat: game.combat.id, ids });
  }
  for (const actor of actors) {
    for (const effect of marksOn(actor, "terrorise")) {
      const source = fromUuidSync(markData(effect).sourceUuid);
      const off = !source || distance(source, actor) > 4;
      if (effect.disabled !== off) await effect.update({ disabled: off });
    }
  }
}

async function terroriseTest(holder, foe) {
  const will = foe.system.defences?.will?.total ?? null;
  const flavor = `<div class="last-arc-attack"><strong>Terrorise</strong> — ${game.i18n.localize(LAST_ARC.skills.spellcraft?.label ?? "Spellcraft")}<div class="attack-target">${i18n("LASTARC.TalentVsWill", { target: foe.name, defence: will ?? "?" })}</div>`;
  if (isImmuneToStatus(foe, "fear")) {
    await chat(holder, "Terrorise", [i18n("LASTARC.TalentTerroriseImmune", { name: foe.name })]);
    return;
  }
  const { success } = await checkVs(holder, holder.system.skills?.spellcraft?.total ?? 0, will, flavor);
  if (!success) return;
  await TALENT_GM_OPS.talentEffects({
    targetUuid: foe.uuid,
    create: [{
      name: `Terrorised (${holder.name})`, img: MARK_IMG.terrorise, changes: checkPenaltyChanges(-2, { defences: true }),
      flags: { [SYS()]: { [MARK_FLAG]: { key: "terrorise", sourceUuid: holder.uuid, sourceName: holder.name, turns: null, stacks: 1 } } }
    }]
  });
  await chat(holder, "Terrorise", [i18n("LASTARC.TalentTerrorised", { name: foe.name })]);
}

/* -------------------------------------------- */
/*  Channel: Manafont, Divine Preservation       */
/* -------------------------------------------- */

/**
 * Channel (technick): once per day per copy and once per encounter, a
 * minor action at or below half MP: regain the higher of your Mnd score
 * or 1/4 your max MP. Manafont (Summoner) adds 5 + half your character
 * level; Divine Preservation (Priest) moves you +1 step on the Break
 * Gauge per 10 MP gained.
 * @param {Item} technick
 * @returns {Promise<boolean>}
 */
export async function useChannel(technick) {
  const actor = technick.actor;
  const mp = actor.system.resources.mp;
  if (mp.value > Math.floor(mp.max / 2)) { ui.notifications?.warn(i18n("LASTARC.ChannelTooFull", { name: actor.name })); return false; }
  const copies = itemsNamed(actor, "technick", "Channel").reduce((n, i) => n + Math.max(1, Number(i.system.quantity) || 1), 0);
  if (talentUsesSpent(actor, "channel", "day") >= copies) { ui.notifications?.warn(i18n("LASTARC.TalentNoUsesLeft", { talent: technick.name, name: actor.name })); return false; }
  if (game.combat?.started && talentUsesSpent(actor, "channel", "encounter") >= 1) { ui.notifications?.warn(i18n("LASTARC.ChannelOncePerEncounter", { name: actor.name })); return false; }
  if (!(await spendAction(actor, technick.name, "minor"))) return false;
  await spendTalentUse(actor, "channel", "day");
  if (game.combat?.started) await spendTalentUse(actor, "channel", "encounter");

  const notes = [];
  let amount = Math.max(actor.system.attributes?.mnd?.value ?? 0, Math.floor(mp.max / 4));
  if (hasTalent(actor, "Manafont")) {
    const extra = 5 + Math.floor((actor.system.details?.level ?? 0) / 2);
    amount += extra;
    notes.push(i18n("LASTARC.TalentManafont", { mp: extra }));
  }
  const res = await actor.applyMpRecovery(amount);
  notes.unshift(i18n("LASTARC.ChannelGain", { name: actor.name, mp: res.mpRecovered, value: res.mpAfter, max: mp.max }));
  if (hasTalent(actor, "Divine Preservation")) {
    const steps = Math.floor(res.mpRecovered / 10);
    const before = actor.system.breakGauge.value;
    for (let i = 0; i < steps; i++) await actor.shiftBreakGauge(-1);
    notes.push(i18n("LASTARC.TalentDivinePreservation", { name: actor.name, steps: before - actor.system.breakGauge.value }));
  }
  notes.push(i18n("LASTARC.TalentUsesLeft", { left: Math.max(0, copies - talentUsesSpent(actor, "channel", "day")), max: copies }));
  await chat(actor, technick.name, notes);
  return true;
}

/* -------------------------------------------- */
/*  Leaping Lance, Stab and Grab                 */
/* -------------------------------------------- */

/** Leaping Lance (Dragoon): a Lunge with a polearm counts as a mounted charge. */
export function leapingLanceApplies(actor, weapon, lunge) {
  return !!lunge && weapon?.system?.category === "polearms" && hasFeature(actor, "Leaping Lance");
}

/** Hyper Jump 2 (Dragoon): no charge penalty to Ref while using Leaping Lance. */
export function hyperJumpNoRefPenalty(actor) {
  return featureRank(actor, "Hyper Jump") >= 2;
}

/** Hyper Jump 1 (Dragoon): "while wielding a polearm", no Ref penalty from the Lunge technick. */
export function hyperJumpNoLungePenalty(actor, weapon) {
  return weapon?.system?.category === "polearms" && featureRank(actor, "Hyper Jump") >= 1;
}

/** Hyper Jump 2 (Dragoon): "treated as having fallen 2 squares less when calculating fall damage". */
export function hyperJumpFallReduction(actor) {
  return featureRank(actor, "Hyper Jump") >= 2 ? 2 : 0;
}

/**
 * Lunge's extra reach: 1 square, or with Leaping Lance and Dragon Dive
 * (Dragoon) 2 squares at 2nd level, up to 3 at 6th and up to 4 at 10th.
 */
export function lungeReach(actor, leapingLance) {
  if (!leapingLance) return 1;
  const rank = Math.min(3, featureRank(actor, "Dragon Dive"));
  return rank > 0 ? rank + 1 : 1;
}

/**
 * Leaping Lance damage talents: Dragon Piercer I/II ignore 5 DR for every
 * 10 (II: 5) points the attack beat the target's Ref; Dragon Breaker
 * makes each exploding die add 2 dice.
 * @returns {{drIgnore: number, explode: number, sources: string[]}}
 */
export function leapingLanceDamage(actor, margin) {
  const out = { drIgnore: 0, explode: 0, sources: [] };
  const per = hasTalent(actor, "Dragon Piercer II") ? 5 : (hasTalent(actor, "Dragon Piercer I") ? 10 : 0);
  if (per && margin >= per) {
    out.drIgnore = 5 * Math.floor(margin / per);
    out.sources.push(`${per === 5 ? "Dragon Piercer II" : "Dragon Piercer I"} (-${out.drIgnore} DR)`);
  }
  if (hasTalent(actor, "Dragon Breaker")) { out.explode = 2; out.sources.push("Dragon Breaker"); }
  return out;
}

/** Stab and Grab (Thief): only against a target that is flanked, flat-footed, or denied its Agi. */
export function stabAndGrabAllowed(targetActor, flanked) {
  return !!targetActor && (flanked || isDeniedAgi(targetActor));
}

/** Mug I/II (Purloiner): Stab and Grab combos on 19-20 / 18-20. */
export function mugThreshold(actor) {
  if (hasTalent(actor, "Mug II")) return { threshold: 18, source: "Mug II" };
  if (hasTalent(actor, "Mug I")) return { threshold: 19, source: "Mug I" };
  return null;
}

/* -------------------------------------------- */
/*  Healing: Lancet, Clemency                    */
/* -------------------------------------------- */

/**
 * Lancet (Dragoon): once per encounter, with a polearm, when you damage a
 * creature you may heal HP equal to its Vit score.
 * @returns {Promise<string|null>}
 */
export async function offerLancet(actor, weapon, targetActor, dealt) {
  if (!dealt || weapon?.system?.category !== "polearms" || !hasTalent(actor, "Lancet")) return null;
  if (talentUsesSpent(actor, "lancet", "encounter") >= 1) return null;
  const vit = targetActor.system.attributes?.vit?.value ?? 0;
  if (vit <= 0 || !(await confirmPrompt("Lancet", i18n("LASTARC.TalentLancetPrompt", { name: targetActor.name, hp: vit })))) return null;
  await spendTalentUse(actor, "lancet", "encounter");
  const res = await actor.applyHealing(vit);
  return i18n("LASTARC.TalentLancet", { name: actor.name, hp: res.hpHealed });
}

/**
 * Clemency (Paladin): allies within 4 squares who take a second wind heal
 * extra HP equal to your class level, and may do so above half max HP.
 * @returns {{bonus: number, source: string}|null}
 */
export function clemencyFor(actor) {
  let best = null;
  for (const other of actorsInPlay()) {
    if (other === actor || !hasTalent(other, "Clemency") || !sameSide(other, actor) || distance(other, actor) > 4) continue;
    const bonus = classLevelOf(other, "Paladin");
    if (!best || bonus > best.bonus) best = { bonus, source: other.name };
  }
  return best;
}
