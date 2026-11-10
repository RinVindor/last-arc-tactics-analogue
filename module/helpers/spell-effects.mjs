/**
 * Spell buffs and debuffs (Chapter 8): the bonuses, penalties, speed
 * changes and DR a spell's tier gives, as timed Active Effects on each
 * target. helpers/spell-conditions.mjs does the statuses; this file does
 * the numbers.
 *
 * Read from the reached tier's text at cast time, like the statuses, so
 * every spell in a world or compendium works without a rebuild. The
 * phrasings the book uses:
 *
 *  - "Target's speed is increased by 2 squares" / "movement speed is
 *    reduced by 2 squares" / "movement is reduced to 0".
 *  - "gains a +2 bonus to Acrobatics and Athletics checks".
 *  - "a -2 penalty to all skill checks and attack rolls".
 *  - "a +1 bonus to both their Fort and Will Defence" / "a -1 penalty to
 *    all defences".
 *  - "a -10 penalty to their Break Threshold".
 *  - "gains DR 2 against physical (elemental) damage... may stack with
 *    existing DR but not with itself", and the Special "Does not stack
 *    with the Shell spell" / "Physical damage reduces this effect's DR by
 *    5 if the damage exceeds your DR".
 *  - "a fly speed equal to 3/4 their base speed".
 *
 * Durations: "for the duration of the encounter" (ends with the combat),
 * "until the start of your next turn", "until the end of your next turn"
 * and "for N turns" (the caster's turns). A gate like "should your check
 * beat both a target's Ref and Fort Defence" is checked against the same
 * Spellcraft total. A sentence starting "Otherwise" applies to the
 * creatures an area spell missed ("only suffer a -5 penalty to their
 * Break Threshold").
 *
 * Also here: Sap's "moves -1 step on the Break Gauge, as well as an
 * additional step for every 10 points your check beat their Fort
 * Defence", and Maim's "the condition becomes persistent".
 */

import { LAST_ARC } from "./config.mjs";
import { PHYSICAL_TYPES, hasFeature } from "./gear-rules.mjs";
import { spellEffectMovementFlags } from "./forced-movement.mjs";

const FLAG = "spellEffect";
const ADD = 2;
const UPGRADE = 4;
const OVERRIDE = 5;
const SPEEDS = ["land", "burrow", "climb", "fly", "swim"];
const DEFENCE_WORDS = { ref: "reflex", reflex: "reflex", fort: "fortitude", fortitude: "fortitude", will: "will" };
const i18n = (key, data) => data ? game.i18n.format(key, data) : game.i18n.localize(key);

/** "–2" (en dash) or "-2" or "+2" → number. */
const num = (s) => Number(String(s).replace(/[–—−]/g, "-"));

function defencesIn(text) {
  return [...String(text).matchAll(/\b(Ref(?:lex)?|Fort(?:itude)?|Will)\b/gi)]
    .map(m => DEFENCE_WORDS[m[1].toLowerCase()])
    .filter((d, i, all) => d && all.indexOf(d) === i);
}

/** The duration a sentence names, or null. */
function durationIn(sentence) {
  if (/for the duration of the encounter/i.test(sentence)) return { until: "encounter", turns: 0 };
  if (/until the start of your next turn/i.test(sentence)) return { until: "start", turns: 1 };
  // Cast on your turn, so the end of this turn is the first one counted.
  if (/until the end of your next turn/i.test(sentence)) return { until: "end", turns: 2 };
  const n = sentence.match(/for (\d+) turns?/i);
  if (n) return { until: "start", turns: Number(n[1]) };
  return null;
}

/** The modifiers one sentence gives. */
function modsIn(sentence) {
  const mods = [];
  const s = sentence.replace(/[–—−]/g, "-");
  let m;
  if ((m = s.match(/speed is increased by (\d+) squares?/i))) mods.push({ kind: "speed", value: Number(m[1]) });
  if ((m = s.match(/speed is reduced by (\d+) squares?/i))) mods.push({ kind: "speed", value: -Number(m[1]) });
  if (/\b(?:movement|speed)\b(?: speed)?(?: is| are)? reduced to 0/i.test(s)) mods.push({ kind: "speedZero" });
  if ((m = s.match(/([+-]\d+) (?:bonus|penalty) to all skill checks and attack rolls/i))) mods.push({ kind: "allChecks", value: num(m[1]) });
  else if ((m = s.match(/([+-]\d+) (?:bonus|penalty) to ((?:[A-Z][a-z]+(?:,? (?:and )?)?)+) checks/))) {
    const skills = Object.keys(LAST_ARC.skills).filter(k => new RegExp(`\\b${k}\\b`, "i").test(m[2]));
    if (skills.length) mods.push({ kind: "skills", value: num(m[1]), skills });
  }
  if ((m = s.match(/([+-]\d+) (?:bonus|penalty) to all defences/i))) mods.push({ kind: "defences", value: num(m[1]), defences: ["reflex", "fortitude", "will"] });
  else if ((m = s.match(/([+-]\d+) (?:bonus|penalty) to (?:both )?their ([^.]*?) Defence/i))) {
    const defences = defencesIn(m[2]);
    if (defences.length) mods.push({ kind: "defences", value: num(m[1]), defences });
  }
  if ((m = s.match(/([+-]\d+) penalty to their Break Threshold/i))) mods.push({ kind: "breakThreshold", value: num(m[1]) });
  if ((m = s.match(/\bDR (\d+) against (physical|elemental) damage/i))) mods.push({ kind: "dr", value: Number(m[1]), category: m[2].toLowerCase() });
  if (/fly speed equal to 3\/4 their base speed/i.test(s)) mods.push({ kind: "fly" });
  return mods;
}

/**
 * Read a tier label (and the spell's Special) into effect rules.
 * @returns {{hit: object[], miss: object[], sap: object|null, maim: boolean, drShrinks: boolean, stacksWith: string|null}}
 *   hit/miss: [{ mods, gates: string[], until, turns }]
 */
export function parseSpellEffects(label = "", special = "") {
  const hit = [];
  const miss = [];
  let lastDuration = null;
  for (const sentence of String(label).split(/(?<=\.)\s+/)) {
    if (/when this effect ends/i.test(sentence) || /\bnext\b[^.]*\bcheck\b/i.test(sentence)) continue;
    const mods = modsIn(sentence);
    const duration = durationIn(sentence);
    if (duration) lastDuration = duration;
    if (!mods.length) continue;
    const otherwise = /^\s*otherwise\b/i.test(sentence);
    // "Otherwise, targets ... only suffer a -5 penalty": the same duration as the sentence before.
    const timing = duration ?? (otherwise ? lastDuration : null) ?? { until: "encounter", turns: 0 };
    const gate = otherwise ? null : sentence.match(/beat (?:both )?(?:the |a )?(?:target's )?([^,]*?Defence[^,]*?)(?:,|$)/i);
    const rule = { mods, gates: gate ? defencesIn(gate[1].split(/ Defence/i)[0] + " Defence") : [], ...timing };
    (otherwise ? miss : hit).push(rule);
  }
  const sapMatch = String(label).match(/(?<!item )moves? -(\d+) steps? on the Break Gauge, as well as an additional step for every (\d+) points your check beat their (\w+) Defence/i);
  const sap = (sapMatch && !/target item|the item/i.test(label))
    ? { steps: Number(sapMatch[1]), per: Number(sapMatch[2]), defence: defencesIn(sapMatch[3])[0] ?? null } : null;
  const maim = /moved one or more steps down the Break Gauge by this spell, the condition becomes persistent/i.test(special);
  const drShrinks = /damage reduces this effect's DR by (\d+) if the damage exceeds your DR/i.test(special);
  const stacksWith = String(special).match(/does not stack with the ([\w' ]+?) spell/i)?.[1] ?? null;
  return { hit, miss, sap, maim, drShrinks, stacksWith };
}

/** The Active Effect changes for one rule, worked out for this target. */
function changesFor(mods, targetActor) {
  const changes = [];
  const speed = targetActor.system?.speed ?? {};
  for (const mod of mods) {
    switch (mod.kind) {
      case "speed": {
        // Not below 0.
        const value = mod.value < 0 ? -Math.min(-mod.value, Number(speed.land) || 0) : mod.value;
        if (value) changes.push({ key: "system.speed.land", mode: ADD, value: String(value) });
        break;
      }
      case "speedZero":
        for (const k of SPEEDS) changes.push({ key: `system.speed.${k}`, mode: OVERRIDE, value: "0" });
        break;
      case "skills":
        for (const k of mod.skills) changes.push({ key: `system.skills.${k}.misc`, mode: ADD, value: String(mod.value) });
        break;
      case "allChecks":
        for (const k of Object.keys(LAST_ARC.skills)) changes.push({ key: `system.skills.${k}.misc`, mode: ADD, value: String(mod.value) });
        for (const k of Object.keys(LAST_ARC.weaponSkills)) changes.push({ key: `system.weaponSkills.${k}.misc`, mode: ADD, value: String(mod.value) });
        break;
      case "defences":
        for (const d of mod.defences) changes.push({ key: `system.defences.${d}.misc`, mode: ADD, value: String(mod.value) });
        break;
      case "breakThreshold":
        changes.push({ key: "system.breakThreshold.misc", mode: ADD, value: String(mod.value) });
        break;
      case "fly":
        changes.push({ key: "system.speed.fly", mode: UPGRADE, value: String(Math.floor((Number(speed.land) || 0) * 3 / 4)) });
        break;
    }
  }
  return changes;
}

/** A short "+2 Acrobatics, Athletics; speed +2" summary for the chat note. */
function summary(mods) {
  const signed = (v) => (v >= 0 ? `+${v}` : `${v}`);
  return mods.map(mod => {
    switch (mod.kind) {
      case "speed": return i18n("LASTARC.SpellEffectSpeed", { value: signed(mod.value) });
      case "speedZero": return i18n("LASTARC.SpellEffectSpeedZero");
      case "skills": return `${signed(mod.value)} ${mod.skills.map(k => i18n(LAST_ARC.skills[k]?.label ?? k)).join(", ")}`;
      case "allChecks": return i18n("LASTARC.SpellEffectAllChecks", { value: signed(mod.value) });
      case "defences": return `${signed(mod.value)} ${mod.defences.map(d => i18n(LAST_ARC.defences[d]?.label ?? d)).join(", ")}`;
      case "breakThreshold": return i18n("LASTARC.SpellEffectBreakThreshold", { value: signed(mod.value) });
      case "dr": return i18n(mod.category === "physical" ? "LASTARC.SpellEffectDrPhysical" : "LASTARC.SpellEffectDrElemental", { value: mod.value });
      case "fly": return i18n("LASTARC.SpellEffectFly");
      default: return "";
    }
  }).filter(Boolean).join("; ");
}

/** The stable stacking group for a spell's effect: itself, or itself and the spell it doesn't stack with. */
function groupFor(spell, stacksWith) {
  const key = (s) => String(s).trim().toLowerCase();
  return stacksWith ? [key(spell.name), key(stacksWith)].sort().join("|") : key(spell.name);
}

/**
 * Put (or refresh) one spell effect on a target. Runs on the target's
 * owner: LastArcActor#applySpellEffect relays it through the GM.
 * @param {Actor} actor
 * @param {object} data  { name, img, changes, flag, statuses? }
 */
export async function createSpellEffect(actor, data) {
  const flag = game.system.id;
  // "May stack with existing DR but not with itself" / "Does not stack with the Shell spell".
  const old = actor.effects.filter(e => e.getFlag(flag, FLAG)?.group === data.flag.group).map(e => e.id);
  if (old.length) await actor.deleteEmbeddedDocuments("ActiveEffect", old);
  return actor.createEmbeddedDocuments("ActiveEffect", [{
    name: data.name,
    img: data.img || "icons/svg/aura.svg",
    changes: data.changes,
    // Invisibility's Concealed (helpers/stealth.mjs): ends with the effect.
    statuses: data.statuses ?? [],
    flags: { [flag]: { [FLAG]: data.flag } }
  }]);
}

/**
 * Apply the reached tier's buffs and debuffs to the targets.
 * @returns {Promise<string[]>} chat notes
 */
export async function applySpellEffects({ caster, spell, tier, rollTotal, hits, misses = [], defenceOf, skip = new Set(), blockedBy = () => null }) {
  const { hit, miss, stacksWith, drShrinks } = parseSpellEffects(tier?.label ?? "", spell.system.special ?? "");
  if (!hit.length && !miss.length) return [];
  const notes = [];
  const group = groupFor(spell, stacksWith);
  const apply = async (targetActor, rules) => {
    for (const rule of rules) {
      const gated = rule.gates.every(defence => {
        const value = defenceOf(targetActor, defence);
        return value !== null && rollTotal >= value;
      });
      if (!gated) continue;
      const dr = rule.mods.find(m => m.kind === "dr");
      const changes = changesFor(rule.mods, targetActor);
      if (!changes.length && !dr) continue;
      const flag = {
        group, spell: spell.name, school: spell.system?.school ?? null, caster: caster.uuid, until: rule.until, turns: rule.turns,
        // "May be dispelled" (helpers/dispel.mjs).
        dispellable: /\b(?:may|can) be dispelled\b/i.test(spell.system?.special ?? ""),
        // Whirlwind's prone when it ends; Entangle's break-free check
        // (helpers/forced-movement.mjs).
        ...spellEffectMovementFlags(tier?.label ?? "", caster, spell, rollTotal),
        dr: dr ? { value: dr.value, category: dr.category, shrinks: drShrinks } : null
      };
      const name = `${spell.name} (${summary(rule.mods)})`;
      await targetActor.applySpellEffect({ name, img: spell.img, changes, flag });
      notes.push(i18n("LASTARC.SpellEffectApplied", { name: targetActor.name, spell: spell.name, effect: summary(rule.mods) }));
    }
  };
  for (const { targetActor } of hits) {
    if (!targetActor || skip.has(targetActor)) continue;
    // Damage Modifiers (p.169): no secondary effects on a creature immune or resistant to the damage type.
    if (blockedBy(targetActor)) continue;
    await apply(targetActor, hit);
  }
  for (const { targetActor } of misses) {
    if (!targetActor || skip.has(targetActor) || blockedBy(targetActor)) continue;
    await apply(targetActor, miss);
  }
  return notes;
}

/**
 * Sap: "moves -1 step on the Break Gauge, as well as an additional step
 * for every 10 points your check beat their Fort Defence."
 * @returns {Promise<string[]>}
 */
export async function applySpellBreakSteps({ spell, tier, rollTotal, hits, defenceOf, skip = new Set() }) {
  const { sap } = parseSpellEffects(tier?.label ?? "", spell.system.special ?? "");
  if (!sap) return [];
  const notes = [];
  for (const { targetActor } of hits) {
    if (!targetActor || skip.has(targetActor)) continue;
    if (!targetActor.isOwner) { notes.push(i18n("LASTARC.SpellConditionNoPermission", { name: targetActor.name })); continue; }
    const defence = sap.defence ? defenceOf(targetActor, sap.defence) : null;
    const extra = (defence !== null && sap.per > 0) ? Math.max(0, Math.floor((rollTotal - defence) / sap.per)) : 0;
    const steps = sap.steps + extra;
    const before = targetActor.system.breakGauge.value;
    await targetActor.shiftBreakGauge(steps);
    const moved = targetActor.system.breakGauge.value - before;
    notes.push(i18n("LASTARC.SpellBreakSteps", { name: targetActor.name, steps: moved || steps }));
  }
  return notes;
}

/** Whether the spell's Special makes the steps it moves its target down the gauge persistent (Maim). */
export function spellMakesStepsPersistent(spell) {
  return parseSpellEffects("", spell?.system?.special ?? "").maim;
}

/**
 * Maim: the steps this spell moved the target down the Break Gauge are
 * persistent, until intensive care (delete the effect) or magickal
 * healing that moves the target up the gauge.
 */
export async function addPersistentSpellSteps(actor, spell, steps) {
  if (!(steps > 0)) return null;
  await actor.applySpellEffect({
    name: i18n("LASTARC.SpellPersistentEffect", { spell: spell.name, steps }),
    img: spell.img,
    changes: [],
    flag: { group: `persistent|${spell.name.toLowerCase()}|${foundry.utils.randomID()}`, spell: spell.name, until: "persistent", persistentSteps: steps }
  });
  return i18n("LASTARC.SpellPersistentNote", { name: actor.name, spell: spell.name, steps });
}

/** Persistent Break Gauge steps from spells (Maim), for LastArcActor's injury tally. */
export function persistentSpellSteps(actor) {
  let steps = 0;
  for (const e of actor?.effects ?? []) steps += Number(e.getFlag?.(game.system.id, FLAG)?.persistentSteps) || 0;
  return steps;
}

/** Magickal healing that moves the target up the gauge ends Maim's persistence. */
export async function clearPersistentSpellSteps(actor) {
  const ids = actor.effects.filter(e => Number(e.getFlag(game.system.id, FLAG)?.persistentSteps) > 0).map(e => e.id);
  if (ids.length && actor.isOwner) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
  return ids.length > 0;
}

/**
 * Extra DR from spell effects against this damage type (Protect, Shell,
 * Ward, Barrier). Elemental is every typed damage that isn't physical or
 * unaspected (p.85).
 * @returns {{value: number, effects: ActiveEffect[]}}
 */
export function spellDR(actor, damageType) {
  if (!damageType || damageType === "unaspected") return { value: 0, effects: [] };
  const category = PHYSICAL_TYPES.includes(damageType) ? "physical" : "elemental";
  const effects = (actor?.effects ?? []).filter(e => !e.disabled && e.getFlag?.(game.system.id, FLAG)?.dr?.category === category);
  return { value: effects.reduce((sum, e) => sum + (Number(e.getFlag(game.system.id, FLAG).dr.value) || 0), 0), effects };
}

/**
 * "Physical damage reduces this effect's DR by 5 if the damage exceeds
 * your DR": after a hit whose damage (before DR) beat the total DR.
 */
export async function erodeSpellDR(actor, effects, amount, totalDR) {
  if (!(amount > totalDR)) return [];
  const notes = [];
  for (const effect of effects) {
    const data = effect.getFlag(game.system.id, FLAG);
    if (!data?.dr?.shrinks) continue;
    // Sanctuary (Bishop): DR from the bishop's white magick only drops by 3.
    const caster = data.school === "white" && data.caster ? fromUuidSync(data.caster) : null;
    const left = (Number(data.dr.value) || 0) - (caster && hasFeature(caster, "Sanctuary") ? 3 : 5);
    if (left <= 0) {
      await effect.delete();
      notes.push(i18n("LASTARC.SpellDrEnded", { name: actor.name, spell: data.spell }));
    } else {
      await effect.update({ [`flags.${game.system.id}.${FLAG}.dr.value`]: left, name: `${data.spell} (${i18n(data.dr.category === "physical" ? "LASTARC.SpellEffectDrPhysical" : "LASTARC.SpellEffectDrElemental", { value: left })})` });
      notes.push(i18n("LASTARC.SpellDrReduced", { name: actor.name, spell: data.spell, value: left }));
    }
  }
  return notes;
}

/**
 * Count down the spell effects this caster put on anyone: "start" at the
 * start of the caster's turn, "end" at the end of it.
 */
export async function tickCasterSpellEffects(combat, caster, phase) {
  if (!caster) return;
  const flag = game.system.id;
  const seen = new Set();
  const actors = [...combat.combatants.map(c => c.actor), ...(canvas?.tokens?.placeables?.map(t => t.actor) ?? [])];
  for (const actor of actors) {
    if (!actor || seen.has(actor.uuid)) continue;
    seen.add(actor.uuid);
    for (const effect of actor.effects.filter(e => e.getFlag(flag, FLAG)?.caster === caster.uuid && e.getFlag(flag, FLAG)?.until === phase)) {
      const turns = (Number(effect.getFlag(flag, FLAG).turns) || 1) - 1;
      if (turns <= 0) await effect.delete();
      else await effect.update({ [`flags.${flag}.${FLAG}.turns`]: turns });
    }
  }
}

/** The encounter is over: every spell effect from it ends (not Maim's persistence). */
export async function endEncounterSpellEffects(actors) {
  const flag = game.system.id;
  for (const actor of new Set(actors.filter(Boolean))) {
    const ids = actor.effects.filter(e => {
      const data = e.getFlag(flag, FLAG);
      return data && data.until !== "persistent" && data.until !== "hour";
    }).map(e => e.id);
    if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
  }
}

/** World time moved on: end timed effects (out-of-combat performances) whose time is up. */
export async function expireTimedSpellEffects(actors, worldTime) {
  const flag = game.system.id;
  for (const actor of new Set(actors.filter(Boolean))) {
    const ids = actor.effects.filter(e => {
      const data = e.getFlag(flag, FLAG);
      return data?.until === "hour" && Number.isFinite(data.expiresAt) && data.expiresAt <= worldTime;
    }).map(e => e.id);
    if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
  }
}
