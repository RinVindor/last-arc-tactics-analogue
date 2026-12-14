/**
 * Advanced class features that work on their own, without a button
 * (Chapter 12):
 *
 *  - Regain on damage: Warmage (Battlemage, physical damage → MP), Soul
 *    Eater (Warlock, magickal damage → HP), Life Cycle (Druid, physical
 *    damage → HP), Arcane Acumen (Archmage, elemental damage → MP): "half
 *    their class level" once per attack, however many creatures it hits.
 *    Martyr (Bishop): MP equal to half the class level whenever an enemy
 *    deals damage to them.
 *  - Divine Benison (Bishop) / Dark Pact (Warlock): Mnd in place of Agi
 *    for Ref Defence, if higher.
 *  - Sacred Shield (Paladin): allies adjacent to the paladin get half the
 *    paladin's class level to Ref Defence.
 *  - Avenger (Paladin): melee attacks +1 die for each unconscious ally or
 *    ally killed this encounter (max +5), summons not counted.
 *  - Blindside (Assassin): a flanked target is treated as flat-footed.
 *  - Cloak and Dagger (Assassin): a Backstab that beat Ref by 10 (5 at
 *    rank 2, 2 at rank 3) treats the target as weak to the damage.
 *  - Wroth (Berserker): while raging, ignore 10 (15) DR instead of Rage's 5.
 *  - Alertness (Shikari): never flat-footed before acting.
 *  - En Garde (Sabreur): roll the initiative die twice, keep the better.
 *  - Arcane Armour (Battlemage, in proficient armour), War Dance (Blade
 *    Dancer, Perform Dance) and Virtuoso (Troubadour, a single -5 for
 *    Perform Instrument): the defensive casting / performing penalty.
 *    Surecast (Archmage) casts defensively as an all-out action with no
 *    penalty: the spell roll offers it (dice/spells.mjs).
 *  - Hunter's Mark (Shikari), Mark of Death (Assassin) and Poor Equipment
 *    (Gladiator) are set by their Use buttons (helpers/class-feature-
 *    actions.mjs); the bonuses they give are read here.
 */

import { classLevelOf, featureRank, hasFeature, PHYSICAL_TYPES } from "./gear-rules.mjs";
import { itemKey, slugKey } from "./item-keys.mjs";
import { getActorToken, squaresBetween } from "./threat.mjs";
import { isRaging, setTalentState } from "./talents.mjs";
import { areAllies, areEnemies } from "./sides.mjs";

const half = (actor, cls) => Math.floor(classLevelOf(actor, cls) / 2);
const has = (actor, name) => featureRank(actor, name) > 0 || hasFeature(actor, name);

/** Whether the actor has a class feature, ranked ("Panache 2/encounter") or not. */
export function hasClassFeature(actor, name) {
  return has(actor, name) || featureRanks(actor, name) > 0;
}

/**
 * Unlocked ranks of a class feature, for names that carry more than a
 * number: "Hunter's Mark +3", "Panache 2/encounter", "Cop Out 2". Like
 * gear-rules.mjs#featureRank, a loose feature item counts as its
 * printed rank.
 */
export function featureRanks(actor, name) {
  const pattern = new RegExp(`^${slugKey(name)}(?:-(\\d+)(?:-[a-z0-9-]+)?)?$`);
  let rank = 0;
  let looseCount = 0;
  let looseMax = 0;
  for (const i of actor?.items ?? []) {
    if (["class", "advancedClass"].includes(i.type)) {
      rank += (i.system.features ?? []).filter(f => f && pattern.test(itemKey(f)) && (f.system?.level ?? 1) <= (i.system.level ?? 1)).length;
    } else if (["classFeature", "talent"].includes(i.type)) {
      const m = itemKey(i).match(pattern);
      if (!m) continue;
      looseCount++;
      looseMax = Math.max(looseMax, Number(m[1] ?? 1));
    }
  }
  return rank + Math.max(looseCount, looseMax);
}

/** The actor's token on the scene, or null. */
function tokenOf(actor) {
  return getActorToken(actor) ?? null;
}

/* -------------------------------------------- */
/*  Regain on damage                            */
/* -------------------------------------------- */

const REGAIN = [
  { feature: "Warmage", cls: "Battlemage", resource: "mp", applies: ({ physical }) => physical },
  { feature: "Life Cycle", cls: "Druid", resource: "hp", applies: ({ physical }) => physical },
  { feature: "Soul Eater", cls: "Warlock", resource: "hp", applies: ({ spell }) => spell },
  { feature: "Arcane Acumen", cls: "Archmage", resource: "mp", applies: ({ elemental }) => elemental }
];

// The attacks that already paid out, so one attack on several creatures pays once.
const paid = new WeakMap();

/**
 * After a hit deals damage: the attacker's regain features, the
 * target's Martyr, and what happens when the hit drops the target
 * (Apex Predator, Berserkergang, Oblivion).
 * @param {Actor} attacker
 * @param {Actor} target
 * @param {object} result       LastArcActor#applyDamage's result.
 * @param {object} options
 * @param {string|null} options.damageType
 * @param {boolean} [options.spell]  Magickal damage (a spell).
 * @param {object} [options.key]     The damage roll, so one attack pays once.
 * @returns {Promise<string[]>} chat notes
 */
export async function afterDamageDealt(attacker, target, result, { damageType = null, spell = false, key = null } = {}) {
  const notes = [];
  if (!attacker || !target || !(result?.damageDealt > 0) || result.immune || attacker === target) return notes;
  const physical = PHYSICAL_TYPES.includes(damageType);
  const elemental = !!damageType && !physical && damageType !== "unaspected";
  const done = key ? (paid.get(key) ?? new Set()) : new Set();
  for (const rule of REGAIN) {
    if (done.has(rule.feature) || !has(attacker, rule.feature) || !rule.applies({ physical, elemental, spell })) continue;
    const amount = half(attacker, rule.cls);
    if (amount <= 0) continue;
    done.add(rule.feature);
    if (rule.resource === "mp") await attacker.applyMpRecovery(amount);
    else await attacker.applyHealing(amount);
    notes.push(game.i18n.format(rule.resource === "mp" ? "LASTARC.FeatureRegainMp" : "LASTARC.FeatureRegainHp", { feature: rule.feature, name: attacker.name, amount }));
  }
  if (key) paid.set(key, done);
  // Without both tokens on the scene, any attacker counts as an enemy.
  const mine = tokenOf(target);
  const theirs = tokenOf(attacker);
  const byEnemy = !mine || !theirs || areEnemies(mine, theirs);
  // Martyr: "whenever an enemy deals damage to them".
  if (has(target, "Martyr")) {
    const amount = half(target, "Bishop");
    if (amount > 0 && byEnemy) {
      await target.applyMpRecovery(amount);
      notes.push(game.i18n.format("LASTARC.FeatureRegainMp", { feature: "Martyr", name: target.name, amount }));
    }
  }
  // Dropped to 0 HP or the bottom of the Break Gauge: Apex Predator,
  // Berserkergang and Oblivion (helpers/class-feature-actions.mjs).
  const downed = result.hpBefore > 0 && result.hpAfter <= 0;
  const bottom = downed || (!!result.gaugeShifted && (target.system?.breakGauge?.value ?? 0) >= 5);
  if (bottom || result.beatsThreshold) {
    const actions = await import("./class-feature-actions.mjs");
    if (bottom) notes.push(...await actions.apexPredator(target));
    // Berserkergang: "reduces a creature to 0 HP, the bottom of the Break
    // Gauge, or suffers damage that would beat their Break Threshold".
    if (bottom && hasClassFeature(attacker, "Berserkergang")) {
      const note = await attacker.applyBerserkergang();
      if (typeof note === "string") notes.push(note);
    }
    if (result.beatsThreshold && hasClassFeature(target, "Berserkergang")) {
      const note = await target.applyBerserkergang();
      if (typeof note === "string") notes.push(note);
    }
    // Oblivion: "When an enemy deals damage to the Fell Knight that reduces them to 0 HP or the bottom of the Break Gauge".
    if (bottom && byEnemy && hasClassFeature(target, "Oblivion")) await actions.oblivion(target, result.damageDealt);
    // Death Knell and Triumph of Death (helpers/combat-talents.mjs).
    if (bottom) {
      const { afterTargetDowned } = await import("./combat-talents.mjs");
      notes.push(...await afterTargetDowned(attacker, target));
    }
  }
  return notes;
}

/* -------------------------------------------- */
/*  Defences                                    */
/* -------------------------------------------- */

/** Divine Benison / Dark Pact: Mnd for Ref, if higher. */
export function refUsesMind(actor) {
  return has(actor, "Divine Benison") || has(actor, "Dark Pact");
}

/** Sacred Shield: the best bonus from an adjacent allied paladin (not the paladin itself). */
export function sacredShieldBonus(targetActor) {
  const token = getActorToken(targetActor);
  if (!token || !canvas?.tokens?.placeables) return { value: 0, source: null };
  let best = { value: 0, source: null };
  for (const other of canvas.tokens.placeables) {
    const paladin = other.actor;
    if (!paladin || paladin === targetActor || !has(paladin, "Sacred Shield")) continue;
    if (!areAllies(other, token)) continue;
    if (paladin.statuses?.has("unconscious") || paladin.statuses?.has("dead")) continue;
    if (squaresBetween(other, token) > 1) continue;
    const value = half(paladin, "Paladin");
    if (value > best.value) best = { value, source: paladin.name };
  }
  return best;
}

/** Blindside: the Ref Defence a flanked target loses as if flat-footed (its positive Agi). */
export function blindsideAdjustment(attacker, targetActor, flanked) {
  if (!flanked || !targetActor || !has(attacker, "Blindside")) return 0;
  if (targetActor.statuses?.has("flatFooted")) return 0;
  const agi = targetActor.system?.defences?.reflex?.attrMod ?? 0;
  return agi > 0 ? -agi : 0;
}

/* -------------------------------------------- */
/*  Damage                                      */
/* -------------------------------------------- */

/** Avenger: +1 die per unconscious or fallen ally this encounter (max 5). */
export function avengerDice(actor) {
  if (!has(actor, "Avenger")) return 0;
  const token = getActorToken(actor);
  if (!token) return 0;
  const seen = new Set();
  let count = 0;
  for (const t of canvas?.tokens?.placeables ?? []) {
    const ally = t.actor;
    if (!ally || ally === actor || seen.has(ally.uuid) || !areAllies(token, t)) continue;
    seen.add(ally.uuid);
    if (ally.getFlag(game.system.id, "summoned")) continue;
    if (ally.statuses?.has("unconscious") || ally.statuses?.has("dead")) count++;
  }
  return Math.min(5, count);
}

/** Cloak and Dagger: the Ref margin a Backstab needs to treat the target as weak, or null. */
export function cloakAndDaggerMargin(actor) {
  const rank = featureRank(actor, "Cloak and Dagger");
  if (rank <= 0) return null;
  return rank >= 3 ? 2 : rank === 2 ? 5 : 10;
}

/** Wroth: extra DR ignored while raging, on top of Rage's 5. */
export function wrothDrIgnore(actor) {
  if (!isRaging(actor)) return 0;
  const rank = featureRank(actor, "Wroth");
  return rank >= 2 ? 10 : rank === 1 ? 5 : 0;
}

/* -------------------------------------------- */
/*  Initiative, flat-footed, defensive penalty  */
/* -------------------------------------------- */

/** Alertness: never flat-footed before acting, surprise included. */
export function neverFlatFootedBeforeActing(actor) {
  return has(actor, "Alertness");
}

/** En Garde: the initiative die rolled twice, keeping the better. */
export function initiativeDieFormula(actor, die) {
  if (!die || !has(actor, "En Garde")) return die;
  const d = String(die).startsWith("d") ? `1${die}` : String(die);
  return `{${d}, ${d}}kh`;
}

/**
 * The defensive casting or performing penalty after class features, or
 * the unchanged penalty.
 * @param {Actor} actor
 * @param {"spell"|"perform"} kind
 * @param {object} options
 * @param {string} [options.method]       The performance method.
 * @param {number} options.penalty        The penalty (negative).
 * @param {number} options.threats        Threatening creatures.
 * @returns {{penalty: number, source: string|null}}
 */
export function defensivePenaltyRelief(actor, kind, { method = null, penalty = 0, threats = 0 } = {}) {
  if (penalty >= 0) return { penalty, source: null };
  if (kind === "spell") {
    if (has(actor, "Arcane Armour") && wearsOnlyProficientArmour(actor)) return { penalty: 0, source: "Arcane Armour" };
  }
  if (kind === "perform") {
    if (method === "dance" && has(actor, "War Dance")) return { penalty: 0, source: "War Dance" };
    if (method === "instrument" && threats > 1 && has(actor, "Virtuoso")) return { penalty: Math.max(penalty, -5), source: "Virtuoso" };
  }
  return { penalty, source: null };
}

/**
 * Arcane Armour: "while wearing armour in which they are proficient".
 * Some body armour must be worn (a shield alone doesn't count), and every
 * piece worn must be one the actor is proficient in.
 */
function wearsOnlyProficientArmour(actor) {
  const worn = actor.items.filter(i => i.type === "armor" && i.system.equipped);
  if (!worn.some(a => a.system.category !== "shield")) return false;
  const proficiencies = actor.system?.armorProficiencies ?? null;
  if (!proficiencies) return true;
  return worn.every(a => proficiencies[a.system.category]?.effectiveProficient ?? true);
}

/* -------------------------------------------- */
/*  Marks and choices set by the Use buttons     */
/* -------------------------------------------- */

/**
 * Hunter's Mark: the bonus `actor` gets against `other` (to attack rolls,
 * and to Ref Defence against `other`'s attacks), or 0.
 */
export function huntersMarkBonus(actor, other) {
  const mark = actor?.getFlag?.(game.system.id, "huntersMark");
  if (!mark || !other || mark.target !== other.uuid) return 0;
  return Number(mark.bonus) || 0;
}

/**
 * Flee (Purloiner): "whenever a purloiner disengages, they may move an
 * additional number of squares equal to half their class level".
 */
export function fleeSquares(actor) {
  return featureRank(actor, "Flee") > 0 ? half(actor, "Purloiner") : 0;
}

/**
 * Dosado (Blade Dancer): when the blade dancer's dance performance
 * affects one or more enemies, half the class level to Fort and Will
 * Defence until the start of their next turn. Returns the chat note.
 */
export async function applyDosado(actor) {
  if (featureRanks(actor, "Dosado") <= 0) return null;
  const bonus = half(actor, "Blade Dancer") || featureRanks(actor, "Dosado");
  if (bonus <= 0) return null;
  await setTalentState(actor, "dosado", {
    name: game.i18n.format("LASTARC.FeatureDosadoState", { bonus }),
    turns: 1,
    changes: ["fortitude", "will"].map(d => ({ key: `system.defences.${d}.misc`, mode: 2, value: String(bonus) }))
  });
  return game.i18n.format("LASTARC.FeatureDosado", { name: foundry.utils.escapeHTML(actor.name), bonus });
}

/**
 * Hunter's Mark on a skill check: "a bonus to ... skill checks equal to
 * half the Shikari's class level against a target". Offered, pre-ticked,
 * when the one targeted token is the marked creature.
 */
export function huntersMarkSkillRules(actor) {
  const targets = Array.from(game.user?.targets ?? []).filter(t => t.actor && t.actor !== actor);
  if (targets.length !== 1) return [];
  const bonus = huntersMarkBonus(actor, targets[0].actor);
  if (!bonus) return [];
  return [{ source: "Hunter's Mark", value: bonus, label: game.i18n.format("LASTARC.FeatureHuntersMarkSkill", { bonus, target: targets[0].name }), checked: true }];
}

/** Poor Equipment: whether the actor ignores this item's Break Gauge penalty. */
export function ignoresItemCondition(actor, item) {
  if (!actor || !item) return false;
  const ids = actor.getFlag?.(game.system.id, "poorEquipment");
  return Array.isArray(ids) && ids.includes(item.id);
}
