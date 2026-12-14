/**
 * Gear rules: the conditional bonuses printed on equipment (Chapter 7)
 * that an Active Effect can't express, such as "+2 Spellcraft to cast
 * white magick", "+5 DR while at or below 1/4 HP", "critical range
 * 19-20 with ranged weapons" or "targets take -2 to block this weapon".
 *
 * Each equipment item carries a list of rules in system.gearRules, each
 * an object with a `kind` and its own parameters (see KINDS below). The
 * roll code asks this module for the rules that apply at that moment:
 * worn rules come from the actor's equipped gear, and weapon/ammunition
 * rules only from the weapon or ammunition being used.
 *
 * Effects that depend on a judgment call the system can't make (an
 * outdoor scene, a feint, gathering materials, a target being a beast)
 * are "situational" rules: the roll asks the player whether they apply.
 */

import { cursebearerNegates } from "./cursed-gear.mjs";
import { grantTempHp } from "./temp-hp.mjs";
import { hasItemNamed, isNamed, itemKey, slugKey } from "./item-keys.mjs";

export const ELEMENTAL_TYPES = ["fire", "ice", "lightning", "earth", "wind"];
export const PHYSICAL_TYPES = ["slashing", "piercing", "bludgeoning"];

/**
 * Rule kinds and their parameters, for reference and the item sheet.
 *  critRange         {attack: "melee"|"ranged"|"any", value}       critical/combo range widens by value
 *  spellcraftSchool  {school, value}                               Spellcraft to cast spells of that school
 *  spellMpCost       {value}                                        MP cost of spells reduced (min 0)
 *  spellDamage       {school, damageType?, dice?, perDie?, situational?} extra damage on that school's spells
 *  spellTargetDefence {school, defence, value}                     the caster's targets' Defence vs that school
 *  defenceVsSpell    {defences: [..], value, school?, requiresMp?} the wearer's Defences against spells
 *  defenceVsPoison   {value}                                        the wearer's Fort against poison attacks
 *  damageDiceAtHp    {damageClass: "physical"|"elemental", hp: "max"|"quarter", dice}
 *  drAtHp            {hp: "quarter", value}                         the wearer's DR at that HP
 *  drVsRanged        {value}                                        the wearer's DR against ranged weapon damage
 *  weaponDamageDice  {value}                                        this weapon's damage dice (cursed: -2)
 *  beatRefFortDice   {dice}                                         this weapon's damage when the attack beats Ref and Fort
 *  breakOnNatural1   {}                                             this weapon/shield moves -1 step on its Break Gauge on a natural 1
 *  blockPenalty      {value}                                        targets' Block rolls against this weapon
 *  poisonAttack      {value}                                        poisons delivered by this weapon/ammo
 *  performDefensive  {value}                                        Perform (Instrument) defensive penalty becomes value
 *  severedArm        {value}                                        a severed arm's penalty becomes value
 *  skillField        {skill, field, value}                          a Lore/Perform field's total
 *  situationalSkill  {skill, value, label}                          offered on that skill's roll
 *
 * Rules tied to an action (the attack's Roll Options, Block, Parry,
 * Shield Bash, performances):
 *  critRange (ammo)  {attack, value, ammo}                          only when firing ammunition whose name starts with `ammo`
 *  stackingCrit      {value}                                        hits on one target widen this weapon's crit range against it (Appleshot)
 *  rerollNatural1    {}                                             this weapon's attacks / this shield's blocks reroll natural 1s
 *  mountedRangedStep {value}                                        this weapon's mounted ranged penalty is `value` steps better
 *  fightDefensively  {value}                                        the wearer's fighting-defensively attack penalty becomes value
 *  reachAdjacentStep {value}                                        this reach weapon's penalty against adjacent targets is `value` steps better
 *  chargeDice        {value, mounted?}                              extra damage dice when charging (mounted only if set)
 *  chargeDieSize     {faces, mounted?}                              damage dice become d`faces` when charging
 *  breakPerExplosion {when: "charge"|"cleave"}                      each exploding die moves the target -1 Break Gauge step
 *  altDamageType     {damageType}                                   damage counts as that type against targets immune, resistant or weak to it
 *  noChargeBlockPenalty {}                                         the wearer's Blocks build no penalty during a mounted charge
 *  defenceVsUnseat   {value}                                        the wearer's Fort against Unseat
 *  unseatAnyAttack   {}                                             Unseat applies to this weapon's attacks, not just counterattacks
 *  counterBreakThreshold {value}                                   this weapon's counterattacks treat the target's Break Threshold as `value` higher (Estoc: -10)
 *  counterExplodeDice {value}                                       each exploding die on this weapon's counterattacks adds `value` dice (Fencing Sabre: 2)
 *  chargeCounter     {}                                             the wielder may counterattack a creature that charges into its reach (Boar Spear)
 *  volleyStep        {value}                                        this weapon's Volley penalty is `value` steps better
 *  volleyArea        {width, height}                                this weapon's Volley may target a width x height area instead of 2x2 (Comitatus)
 *  ammoSaver         {rapidShotMp, volleyMp}                        spend MP to fire Rapid Shot / Volley with 1 ammunition
 *  parryBonus        {value}                                        this weapon's parry rolls
 *  parryBreak        {margin}                                       a parry with this weapon that beats a weapon attack by margin breaks it a step
 *  shieldBashDice    {value}                                        this shield's Shield Bash damage dice
 *  shieldBashType    {damageType}                                   this shield's Shield Bash damage type
 *  noShieldBashMounted {}                                          this shield can't Shield Bash while mounted
 *  damageDiceTaken   {value}                                        the wearer takes this many extra dice from every damage roll
 *  explosionDiceTaken {damageClass, value}                          each exploding die against the wearer adds `value` dice (normally +1)
 *  performHeal       {value}                                        HP healed per creature a performance affects
 *  persistentBreakOnNatural1 {method}                               a natural 1 on that Perform method's check: a persistent Break Gauge step
 *  performSilenced   {method}                                       that Perform method can be used while silenced
 *  blockReroll       {when, damageTypes?, keep}                     reroll a failed Block: when "fightingDefensively", "oncePerEncounter"
 *                                                                   or "damageType" (the attack's type is in damageTypes); keep "second" or "higher"
 *  blockBreakChance  {chance}                                       a successful Block has chance% to move the attacker -1 Break Gauge step
 *  blockNoPenaltyOnNatural {min}                                    a Block on a natural `min`+ adds no cumulative penalty
 *  cursedTurnLoss    {chance}                                       chance% at the start of each turn to be flat-footed and lose the turn
 *  startTempHp       {value}                                        temporary HP at the start of each turn, until the next
 *  spellEvasion      {chance}                                       chance% to be unaffected by a spell (stacks)
 *  slayer            {category?, fly?}                              targets of that creature category (or with a fly speed) are weak to this weapon
 *  weakWhenAiming    {}                                             an aimed target is weak to this weapon (Sarnga)
 *  twinShot          {}                                             roll twice: either hit hits, both hit +1 die; uses 2 ammunition
 *  stealthSnipe      {value}                                        the Stealth penalty to stay hidden after a ranged attack (Snipe) becomes value
 *  spellBreakRecovery {school, value}                               a spell of that school moving its target up the Break Gauge moves it `value` more
 *  blockReflect      {fraction}                                     a successful Block against a melee attack deals that fraction of its damage back, unaspected
 *  altDamageType also takes {status}: the type also applies against a target with that status (drenched, oiled).
 */
export const KINDS = [
  "critRange", "spellcraftSchool", "spellMpCost", "spellDamage", "spellTargetDefence", "defenceVsSpell",
  "defenceVsPoison", "damageDiceAtHp", "drAtHp", "drVsRanged", "weaponDamageDice", "beatRefFortDice",
  "breakOnNatural1", "blockPenalty", "poisonAttack", "performDefensive", "severedArm", "skillField", "situationalSkill",
  "stackingCrit", "rerollNatural1", "mountedRangedStep", "fightDefensively", "reachAdjacentStep", "chargeDice",
  "chargeDieSize", "breakPerExplosion", "altDamageType", "noChargeBlockPenalty", "defenceVsUnseat", "unseatAnyAttack",
  "counterBreakThreshold", "counterExplodeDice", "chargeCounter",
  "volleyStep", "volleyArea", "ammoSaver", "parryBonus", "parryBreak", "shieldBashDice", "shieldBashType", "noShieldBashMounted",
  "damageDiceTaken", "explosionDiceTaken", "performHeal", "persistentBreakOnNatural1", "performSilenced",
  "blockReroll", "blockBreakChance", "blockNoPenaltyOnNatural", "cursedTurnLoss", "startTempHp", "spellEvasion",
  "slayer", "weakWhenAiming", "twinShot", "stealthSnipe", "spellBreakRecovery", "blockReflect"
];

/**
 * Start-of-turn gear (called after the turn's action reset): Pridwen's
 * temporary HP, and a cursed Bone Shield's 15% chance to leave the
 * wearer flat-footed and unable to act until the start of their next
 * turn (lifted again at that next turn's start).
 */
export async function startOfTurnGear(actor) {
  const flag = game.system.id;
  if (actor.getFlag(flag, "gearTurnLoss")) {
    await actor.toggleStatusEffect("flatFooted", { active: false });
    await actor.unsetFlag(flag, "gearTurnLoss");
  }
  // Gear that gives temporary HP at the start of each turn (no expiry).
  await grantTempHp(actor, sum(wornRules(actor, "startTempHp")));
  for (const rule of wornRules(actor, "cursedTurnLoss")) {
    const roll = await new Roll("1d100").evaluate();
    const lost = roll.total <= (Number(rule.chance) || 0);
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `<div class="last-arc-attack"><div class="attack-note">${
      game.i18n.format(lost ? "LASTARC.GearTurnLost" : "LASTARC.GearTurnKept", { item: rule.source, name: actor.name, chance: rule.chance })}</div></div>` });
    if (!lost) continue;
    // Cursebearer (Fell Knight) may negate it (helpers/cursed-gear.mjs).
    if (await cursebearerNegates(actor, rule.source)) continue;
    await actor.toggleStatusEffect("flatFooted", { active: true });
    await actor.setFlag(flag, "gearTurnLoss", true);
    await actor.update({
      "system.actionEconomy.primaryUsed": true,
      "system.actionEconomy.secondaryUsed": true,
      "system.actionEconomy.minorUsed": true
    });
    break;
  }
}

/** Penalty steps the book uses when an item "reduces the penalty by one step". */
const PENALTY_STEPS = [-10, -5, -2, 0];

/** Move a penalty `steps` places up the -10 / -5 / -2 / 0 ladder. */
export function stepPenalty(penalty, steps = 1) {
  if (!steps || penalty >= 0) return penalty;
  let i = PENALTY_STEPS.findIndex(p => penalty <= p);
  if (i < 0) i = PENALTY_STEPS.length - 1;
  return PENALTY_STEPS[Math.min(PENALTY_STEPS.length - 1, i + steps)];
}

/**
 * Whether the actor has a technick, talent or class feature by this name.
 * Class features usually live on the class itself (system.features, the
 * ones its level has reached), not as items of their own.
 */
export function hasFeature(actor, name) {
  if (!actor?.items) return false;
  if (hasItemNamed(actor, ["technick", "talent", "classFeature"], name)) return true;
  return actor.items.some(i => ["class", "advancedClass"].includes(i.type)
    && (i.system.features ?? []).some(f => isNamed(f, name) && (f.system?.level ?? 1) <= (i.system.level ?? 1)));
}

/**
 * A racial trait (Dark Stalker, Light-footed...): an item of that name,
 * or named in the race's description (as Child of Nature is read).
 */
export function hasRaceTrait(actor, name) {
  if (hasFeature(actor, name) || hasItemNamed(actor, ["trait", "additionalTrait"], name)) return true;
  const race = actor?.items?.find(i => i.type === "race");
  const pattern = new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/-/g, "[-\\s]?"), "i");
  return !!race && pattern.test(race.system?.description ?? "");
}

/**
 * How many unlocked ranks of a ranked class feature ("Advolution 1", "Advolution 2") the actor has.
 * A loose feature item counts as its printed rank, so an NPC Codex actor
 * carrying only "Army of Darkness 5" is rank 5.
 */
export function featureRank(actor, name) {
  // Compared on keys: "Advolution 2" is "advolution-2" (helpers/item-keys.mjs).
  const pattern = new RegExp(`^${slugKey(name)}(?:-(\\d+))?$`);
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

/**
 * The actor's level in a class by name: a class or advanced-class item of
 * that name, or else the NPC Codex's single stand-in class item, whose name
 * lists every class ("Initiate 9 / Necromancer 10").
 */
export function classLevelOf(actor, name) {
  const items = actor?.items ?? [];
  const cls = items.find(i => ["class", "advancedClass"].includes(i.type) && isNamed(i, name));
  if (cls) return cls.system.level ?? 1;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?:^|/)\\s*${escaped}\\s+(\\d+)\\s*(?:/|$)`);
  for (const i of items) {
    if (i.type !== "class") continue;
    const m = i.name.match(pattern);
    if (m) return Number(m[1]);
  }
  return 0;
}

const WORN_TYPES = ["weapon", "armor", "accessory", "instrument", "prosthetic"];

/** Rules of `kind` on one item. */
export function itemRules(item, kind) {
  return (item?.system?.gearRules ?? []).filter(r => r?.kind === kind).map(r => ({ ...r, source: item.name }));
}

/** Rules of `kind` on every equipped item the actor carries. */
export function wornRules(actor, kind) {
  if (!actor?.items) return [];
  return actor.items
    .filter(i => WORN_TYPES.includes(i.type) && i.system?.equipped)
    .flatMap(i => itemRules(i, kind));
}

const sum = (rules, field = "value") => rules.reduce((a, r) => a + (Number(r[field]) || 0), 0);

/** HP state for the "at maximum HP" and "at or below 1/4 HP" conditions. */
export function hpState(actor) {
  const hp = actor?.system?.resources?.hp;
  if (!hp?.max) return { max: false, quarter: false };
  return { max: hp.value >= hp.max, quarter: hp.value <= Math.floor(hp.max / 4) };
}

/** Critical/combo threshold for an attack: 20 minus every applicable critRange rule. */
export function critThreshold(actor, { ranged = false, weapon = null, ammo = null } = {}) {
  const attack = ranged ? "ranged" : "melee";
  const ammoName = String(ammo?.name ?? "").toLowerCase();
  const rules = [...wornRules(actor, "critRange"), ...itemRules(weapon, "critRange"), ...itemRules(ammo, "critRange")]
    .filter(r => !r.attack || r.attack === "any" || r.attack === attack)
    .filter(r => !r.ammo || ammoName.startsWith(String(r.ammo).toLowerCase()));
  return Math.max(2, 20 - sum(rules));
}

/** Sum of a numeric field over one item's rules of `kind`. */
export function itemRuleSum(item, kind, field = "value") {
  return sum(itemRules(item, kind), field);
}

/** Sum of a numeric field over the actor's equipped gear's rules of `kind`. */
export function wornRuleSum(actor, kind, field = "value") {
  return sum(wornRules(actor, kind), field);
}

/**
 * Count the dice that exploded in a damage roll (NOTE 7) — the "for each
 * explosive die" of Longinus, Ragnarok and Shielded Armour.
 */
export function explodedDiceCount(roll) {
  return (roll?.dice ?? []).reduce((a, d) => a + d.results.filter(r => r.exploded).length, 0);
}

/**
 * Damage a target takes from gear it wears, before the roll: the cursed
 * Daemon Shield's +1 die from every source, and Shielded Armour's
 * "explosive dice generate -1 damage die" against physical damage.
 * explodeShift is added to the dice each explosion generates (normally
 * 1), so Shielded Armour's -1 stops the attacker's dice exploding.
 * @returns {{dice: number, explodeShift: number, sources: string[]}}
 */
export function damageTakenRules(targetActor, damageType) {
  if (!targetActor) return { dice: 0, explodeShift: 0, sources: [] };
  const taken = wornRules(targetActor, "damageDiceTaken");
  const cls = PHYSICAL_TYPES.includes(damageType) ? "physical" : (ELEMENTAL_TYPES.includes(damageType) ? "elemental" : null);
  const explode = wornRules(targetActor, "explosionDiceTaken").filter(r => !r.damageClass || r.damageClass === cls);
  return {
    dice: sum(taken),
    explodeShift: sum(explode),
    sources: [...taken, ...explode].map(r => r.source)
  };
}

/**
 * The damage type to apply: an item that "is treated as holy against
 * targets immune, resistant, or weak to holy damage" switches to that
 * type when the target has any affinity for it.
 */
export function effectiveDamageType(item, damageType, targetActor) {
  if (!targetActor) return damageType;
  for (const r of itemRules(item, "altDamageType")) {
    const affinity = targetActor.system?.damageAffinities?.[r.damageType] ?? "normal";
    if (affinity !== "normal") return r.damageType;
    // "...or targets that are drenched" (cold/electric) / "oiled" (fire).
    if (r.status && targetActor.statuses?.has(r.status)) return r.damageType;
  }
  return damageType;
}

/**
 * Whether a weapon treats this target as weak to its damage: slayer
 * weapons against a creature category ("Dragons are treated as weak
 * against damage from this weapon") or anything with a natural fly
 * speed, and Sarnga against an aimed target.
 * @returns {string|null} The weapon's name if it applies.
 */
export function slayerApplies(item, targetActor, { aiming = false } = {}) {
  if (!item || !targetActor) return null;
  const category = targetActor.items?.find(i => i.type === "creatureCategory")?.system?.category ?? null;
  // "...even if said creature loses their fly speed due to another effect": the base speed.
  const flies = (targetActor._source?.system?.speed?.fly ?? 0) > 0;
  const hit = itemRules(item, "slayer").some(r => (r.category && r.category === category) || (r.fly && flies));
  if (hit || (aiming && itemRules(item, "weakWhenAiming").length)) return item.name;
  return null;
}

/**
 * Change every die in a formula to d`faces` (Knight's Lance: "this
 * weapon's damage dice become d10's").
 */
export function setDieSize(formula, faces) {
  if (!faces) return formula;
  return String(formula).replace(/(\d*)d(\d+)/g, (m, n) => `${n || 1}d${faces}`);
}

/** Extra damage dice from "while at maximum HP" / "at or below 1/4 HP" gear, for a damage type. */
export function hpDamageDice(actor, damageType) {
  const state = hpState(actor);
  const cls = PHYSICAL_TYPES.includes(damageType) ? "physical" : (ELEMENTAL_TYPES.includes(damageType) ? "elemental" : null);
  if (!cls) return { dice: 0, sources: [] };
  const rules = wornRules(actor, "damageDiceAtHp").filter(r => r.damageClass === cls && state[r.hp]);
  return { dice: sum(rules, "dice"), sources: rules.map(r => r.source) };
}

/** Bonus Spellcraft for casting a spell of `school`. */
export function spellcraftBonus(actor, school) {
  const rules = wornRules(actor, "spellcraftSchool").filter(r => r.school === school);
  return { value: sum(rules), sources: rules.map(r => r.source) };
}

/** MP cost reduction for spells. */
export function spellMpReduction(actor) {
  const rules = wornRules(actor, "spellMpCost");
  return { value: sum(rules), sources: rules.map(r => r.source) };
}

/**
 * Damage rules for a spell: equipped gear (wands and staves are equipped
 * weapons) matching its school and damage type.
 * @returns {{dice: number, perDie: number, situational: object[], sources: string[]}}
 */
export function spellDamageRules(actor, school, damageType) {
  // damageType may also be a class: "physical" or "elemental".
  const typeMatches = (t) => !t || t === damageType
    || (t === "physical" && PHYSICAL_TYPES.includes(damageType))
    || (t === "elemental" && ELEMENTAL_TYPES.includes(damageType));
  const rules = wornRules(actor, "spellDamage").filter(r => r.school === school && typeMatches(r.damageType));
  const automatic = rules.filter(r => !r.situational);
  return {
    dice: sum(automatic, "dice"),
    perDie: sum(automatic, "perDie"),
    situational: rules.filter(r => r.situational),
    sources: automatic.map(r => r.source)
  };
}

/**
 * Adjustment to a spell's target Defence: the target's own gear against
 * spells, plus the caster's gear lowering that Defence for its school.
 */
export function spellDefenceAdjustment(caster, targetActor, school, defence) {
  let value = 0; const sources = [];
  for (const r of wornRules(targetActor, "defenceVsSpell")) {
    if (r.school && r.school !== school) continue;
    if (!(r.defences ?? []).includes(defence)) continue;
    if (r.requiresMp && !(targetActor.system.resources?.mp?.value > 0)) continue;
    value += Number(r.value) || 0; sources.push(r.source);
  }
  for (const r of wornRules(caster, "spellTargetDefence")) {
    if (r.school !== school || r.defence !== defence) continue;
    value += Number(r.value) || 0; sources.push(r.source);
  }
  return { value, sources };
}

/** The wearer's extra Fort against poison attacks. */
export function poisonDefenceBonus(actor) {
  const rules = wornRules(actor, "defenceVsPoison");
  return { value: sum(rules), sources: rules.map(r => r.source) };
}

/** Extra DR for the wearer: "at or below 1/4 HP" and against ranged weapon damage. */
export function extraDR(actor, { ranged = false } = {}) {
  const state = hpState(actor);
  const rules = [
    ...wornRules(actor, "drAtHp").filter(r => state[r.hp]),
    ...(ranged ? wornRules(actor, "drVsRanged") : [])
  ];
  return { value: sum(rules), sources: rules.map(r => r.source) };
}

/** Skill field bonus from gear (e.g. +2 Perform (Dance)). */
export function skillFieldBonus(actor, skill, field) {
  const rules = wornRules(actor, "skillField").filter(r => r.skill === skill && r.field === field);
  return sum(rules);
}

/** Situational skill bonuses the player is asked about. */
export function situationalSkillRules(actor, skill) {
  return wornRules(actor, "situationalSkill").filter(r => r.skill === skill);
}

/** The lowest Perform (Instrument) defensive penalty set by equipped gear, if any. */
export function performDefensiveOverride(actor) {
  const rules = wornRules(actor, "performDefensive");
  return rules.length ? Math.max(...rules.map(r => Number(r.value) || 0)) : null;
}

/** The severed-arm penalty set by equipped gear (a hook prosthetic), if any. */
export function severedArmOverride(actor) {
  const rules = wornRules(actor, "severedArm");
  return rules.length ? Math.max(...rules.map(r => Number(r.value) || 0)) : null;
}

/** Add `count` extra dice of the formula's first die size. */
export function addDice(formula, count) {
  if (!count) return formula;
  const m = String(formula).match(/(\d*)d(\d+)/);
  if (!m) return formula;
  const n = Math.max(1, (Number(m[1]) || 1) + count);
  return String(formula).replace(m[0], `${n}d${m[2]}`);
}

/** Number of dice in a formula (for "+1 per damage die"). */
export function diceCount(formula) {
  return [...String(formula).matchAll(/(\d*)d\d+/g)].reduce((a, m) => a + (Number(m[1]) || 1), 0);
}

/** On a natural 1, move an item one step down its own Break Gauge if it has a breakOnNatural1 rule. */
export async function breakOnNatural1(item) {
  if (!itemRules(item, "breakOnNatural1").length) return false;
  const value = Math.min(5, (item.system.breakGauge?.value ?? 0) + 1);
  await item.update({ "system.breakGauge.value": value });
  return true;
}

/**
 * Ask which situational gear bonuses apply to a skill roll (e.g. "+2
 * Persuasion against beasts"). Rolls straight through with no dialog
 * when the actor has none.
 * @returns {Promise<null|{value: number, note: string}>} null if cancelled.
 */
export async function askSituationalBonus(actor, skill, label, extraRules = []) {
  // extraRules: situational modifiers that aren't gear (Snipe's Stealth
  // penalty), shaped like a rule; `checked` pre-ticks the box.
  const rules = [...extraRules, ...situationalSkillRules(actor, skill)];
  if (!rules.length) return { value: 0, note: "", picked: [] };
  const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));
  // A rule with `noValue` is a choice rather than a modifier (Change Attitude).
  const shown = (r) => (r.noValue ? "" : `${Number(r.value) >= 0 ? "+" : ""}${Number(r.value)} `);
  const boxes = rules.map((r, i) => `<label class="checkbox"><input type="checkbox" name="r${i}" ${r.checked ? "checked" : ""}> ${escape(r.source)}: ${shown(r)}${escape(r.label)}</label>`).join("<br>");
  let picked;
  try {
    picked = await foundry.applications.api.DialogV2.prompt({
      window: { title: label },
      content: `<p>${game.i18n.localize("LASTARC.GearSituationalPrompt")}</p>${boxes}`,
      ok: { label: game.i18n.localize("LASTARC.RollOptionsRoll"), callback: (evt, button) => rules.filter((r, i) => button.form.elements[`r${i}`]?.checked) }
    });
  } catch (err) {
    return null;
  }
  if (!picked) return null;
  const value = picked.reduce((a, r) => a + (Number(r.value) || 0), 0);
  const note = picked.length ? ` (${picked.map(r => (r.noValue ? r.source : `${r.source} ${Number(r.value) >= 0 ? "+" : ""}${Number(r.value)}`)).join(", ")})` : "";
  return { value, note, picked };
}

/**
 * A natural 1 on a Perform check with a cursed instrument (Bloodstring
 * Lyre) moves the performer a persistent step down the Break Gauge for
 * the rest of the encounter. The step is kept in a flag that raises the
 * actor's persistent floor (LastArcActor#prepareDerivedData) and is
 * cleared when the encounter ends.
 * @returns {Promise<string|null>} The item's name if it triggered.
 */
export async function persistentBreakOnNatural1(actor, method, natural) {
  if (natural !== 1) return null;
  const rule = wornRules(actor, "persistentBreakOnNatural1").find(r => !r.method || r.method === method);
  if (!rule) return null;
  if (await cursebearerNegates(actor, rule.source)) return null;
  const flag = game.system.id;
  await actor.setFlag(flag, "gearPersistentSteps", (actor.getFlag(flag, "gearPersistentSteps") ?? 0) + 1);
  await actor.update({ "system.breakGauge.value": Math.min(5, (actor.system.breakGauge?.value ?? 0) + 1) });
  return rule.source;
}

/** HP healed per creature a performance affects (Bloodstring Lyre), for an instrument method. */
export function performHealRules(actor, method) {
  const rules = wornRules(actor, "performHeal").filter(r => !r.method || r.method === method);
  return { value: sum(rules), sources: rules.map(r => r.source) };
}

/** Whether equipped gear lets the actor perform this method while silenced (Bloodstring Lyre). */
export function performWhileSilenced(actor, method) {
  return wornRules(actor, "performSilenced").some(r => !r.method || r.method === method);
}

/**
 * Snipe (Chapter 5): staying hidden right after a ranged attack is a
 * Stealth check at -10; a Scout's Bow makes it -5.
 */
export function snipePenalty(actor) {
  const rules = wornRules(actor, "stealthSnipe");
  return rules.length ? Math.max(...rules.map(r => Number(r.value) || 0)) : -10;
}

/**
 * The equipped shield's Block rerolls that apply to this incoming
 * attack: Aspis (fighting defensively), Heater Shield (once per
 * encounter), and the elemental shields against their damage types.
 */
export function blockRerollRules(actor, shield, incoming) {
  const defensive = !!actor.getFlag(game.system.id, "fightingDefensively");
  const combatId = game.combat?.id ?? "none";
  return itemRules(shield, "blockReroll").filter(r => {
    if (r.when === "fightingDefensively") return defensive;
    if (r.when === "oncePerEncounter") return shield.getFlag(game.system.id, "blockRerollUsed") !== combatId;
    if (r.when === "damageType") return !!incoming?.damageType && (r.damageTypes ?? []).includes(incoming.damageType);
    return false;
  });
}

/** Ask whether a situational gear rule applies right now (e.g. "while outdoors"). */
export async function confirmGearRule(rule) {
  try {
    return await foundry.applications.api.DialogV2.confirm({
      window: { title: rule.source },
      content: `<p>${foundry.utils.escapeHTML(rule.label ?? rule.situational ?? "")}</p>`
    });
  } catch (err) {
    return false;
  }
}
