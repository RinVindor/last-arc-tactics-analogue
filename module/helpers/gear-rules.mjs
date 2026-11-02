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
 */
export const KINDS = [
  "critRange", "spellcraftSchool", "spellMpCost", "spellDamage", "spellTargetDefence", "defenceVsSpell",
  "defenceVsPoison", "damageDiceAtHp", "drAtHp", "drVsRanged", "weaponDamageDice", "beatRefFortDice",
  "breakOnNatural1", "blockPenalty", "poisonAttack", "performDefensive", "severedArm", "skillField", "situationalSkill"
];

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
  const rules = [...wornRules(actor, "critRange"), ...itemRules(weapon, "critRange"), ...itemRules(ammo, "critRange")]
    .filter(r => !r.attack || r.attack === "any" || r.attack === attack);
  return Math.max(2, 20 - sum(rules));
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
export async function askSituationalBonus(actor, skill, label) {
  const rules = situationalSkillRules(actor, skill);
  if (!rules.length) return { value: 0, note: "" };
  const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));
  const boxes = rules.map((r, i) => `<label class="checkbox"><input type="checkbox" name="r${i}"> ${escape(r.source)}: ${Number(r.value) >= 0 ? "+" : ""}${Number(r.value)} ${escape(r.label)}</label>`).join("<br>");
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
  const note = picked.length ? ` (${picked.map(r => `${r.source} ${Number(r.value) >= 0 ? "+" : ""}${Number(r.value)}`).join(", ")})` : "";
  return { value, note };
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
