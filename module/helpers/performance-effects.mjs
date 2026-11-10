/**
 * Performance buffs and debuffs (Chapter 9) as timed Active Effects,
 * built on helpers/spell-effects.mjs.
 *
 * "Some performances are enhancing effects that target allies, while
 * others are enfeebling effects that target enemies. No effect stacks
 * with itself. If a creature affected by an ally's performance becomes
 * affected by another ally's performance, they are no longer affected by
 * the previous performance. This is also the case for enemy
 * performances, though you may be affected by both an enemy and an
 * allied performance." (p.156) So each creature holds at most one allied
 * and one enemy performance effect, whoever performed them.
 *
 * Allies: a performance that targets "Allies" affects every token on the
 * scene friendly to the performer (the performer included), and the
 * performer can untick any of them first.
 *
 * Higher tiers read "As DC 15, but the bonus is +2": the lowest tier's
 * sentence with the new number put in.
 *
 * Extra phrasings on top of the spell ones:
 *  - "a +1 bonus to all weapon skills" / "to all Spellcraft checks" /
 *    "to all skill checks, excluding Weapon skills, Alchemy, Smithing,
 *    and Spellcraft checks".
 *  - "a +1 bonus to their Ref Defence against spells" (only against spells).
 *  - "Allies deal +1d4 damage on all successful melee (ranged) attacks".
 *  - "allies may choose to use your Perform check in place of their Will
 *    (Fort) Defence".
 */

import { LAST_ARC } from "./config.mjs";
import { parseSpellEffects } from "./spell-effects.mjs";
import { isImmuneToEffect } from "./status-immunity.mjs";
import { alliesOf } from "./sides.mjs";
import { getActorToken } from "./threat.mjs";

const FLAG = "spellEffect";
const ADD = 2;
const i18n = (key, data) => data ? game.i18n.format(key, data) : game.i18n.localize(key);
const signed = (v) => (Number(v) >= 0 ? `+${v}` : `${v}`);

/** Whether a performance targets allies (the enhancing ones). */
export function targetsAllies(performance) {
  return !performance.system.opposesWill && /\ballies\b/i.test(performance.system.target ?? "");
}

/** The reached tier's full sentence: "As DC 15, but the bonus is +2" filled in from the lowest tier. */
export function performanceTierText(tiers, reachedTier) {
  const label = reachedTier?.label ?? "";
  const as = label.match(/^\s*As DC (\d+), but the bonus(?: damage)? is ([+-]?\d+(?:d\d+)?)/i);
  if (!as) return label;
  const base = tiers.find(t => Number(t.threshold) === Number(as[1]))
    ?? [...tiers].sort((a, b) => (a.threshold ?? 0) - (b.threshold ?? 0))[0];
  if (!base?.label) return label;
  const value = as[2].startsWith("+") || as[2].startsWith("-") ? as[2] : `+${as[2]}`;
  return base.label.replace(/[-+–]\d+(?:d\d+)?/, value);
}

/** The performance-only modifiers in one piece of text. */
function performanceMods(text, rollTotal) {
  const s = String(text).replace(/[–—−]/g, "-");
  const mods = [];
  let m;
  if ((m = s.match(/([+-]\d+) bonus to all weapon skills/i))) mods.push({ kind: "weaponSkills", value: Number(m[1]) });
  if ((m = s.match(/([+-]\d+) bonus to all skill checks, excluding ([^.]+)/i))) {
    const excluded = Object.keys(LAST_ARC.skills).filter(k => new RegExp(`\\b${k}\\b`, "i").test(m[2]));
    mods.push({ kind: "skillsExcept", value: Number(m[1]), skills: Object.keys(LAST_ARC.skills).filter(k => !excluded.includes(k)) });
  }
  if ((m = s.match(/([+-]\d+) bonus to all ([A-Z][a-z]+) checks/))) {
    const key = Object.keys(LAST_ARC.skills).find(k => k === m[2].toLowerCase());
    if (key) mods.push({ kind: "skills", value: Number(m[1]), skills: [key] });
  }
  if ((m = s.match(/([+-]\d+) (?:bonus|penalty) to all attack rolls and skill checks/i))) mods.push({ kind: "allChecks", value: Number(m[1]) });
  if ((m = s.match(/([+-]\d+) bonus to their Ref Defence against spells/i))) mods.push({ kind: "refVsSpells", value: Number(m[1]) });
  if ((m = s.match(/deal \+(\d*d\d+) damage on all successful (melee|ranged) attacks/i))) mods.push({ kind: "damageDice", dice: m[1], attack: m[2].toLowerCase() });
  if ((m = s.match(/use your Perform check in place of their (Will|Fort)/i))) mods.push({ kind: "defenceFloor", defence: m[1].toLowerCase() === "will" ? "will" : "fortitude", value: rollTotal });
  return mods;
}

function changesFor(mods) {
  const changes = [];
  for (const mod of mods) {
    if (mod.kind === "weaponSkills") for (const k of Object.keys(LAST_ARC.weaponSkills)) changes.push({ key: `system.weaponSkills.${k}.misc`, mode: ADD, value: String(mod.value) });
    if (mod.kind === "skillsExcept" || mod.kind === "skills") for (const k of mod.skills) changes.push({ key: `system.skills.${k}.misc`, mode: ADD, value: String(mod.value) });
    if (mod.kind === "allChecks") {
      for (const k of Object.keys(LAST_ARC.skills)) changes.push({ key: `system.skills.${k}.misc`, mode: ADD, value: String(mod.value) });
      for (const k of Object.keys(LAST_ARC.weaponSkills)) changes.push({ key: `system.weaponSkills.${k}.misc`, mode: ADD, value: String(mod.value) });
    }
    if (mod.kind === "defences") for (const d of mod.defences) changes.push({ key: `system.defences.${d}.misc`, mode: ADD, value: String(mod.value) });
  }
  return changes;
}

function summary(mods) {
  return mods.map(mod => {
    switch (mod.kind) {
      case "weaponSkills": return i18n("LASTARC.PerfEffectWeaponSkills", { value: signed(mod.value) });
      case "skills": return `${signed(mod.value)} ${mod.skills.map(k => i18n(LAST_ARC.skills[k]?.label ?? k)).join(", ")}`;
      case "skillsExcept": return i18n("LASTARC.PerfEffectSkills", { value: signed(mod.value) });
      case "allChecks": return i18n("LASTARC.SpellEffectAllChecks", { value: signed(mod.value) });
      case "defences": return `${signed(mod.value)} ${mod.defences.map(d => i18n(LAST_ARC.defences[d]?.label ?? d)).join(", ")}`;
      case "refVsSpells": return i18n("LASTARC.PerfEffectRefVsSpells", { value: signed(mod.value) });
      case "damageDice": return i18n(mod.attack === "melee" ? "LASTARC.PerfEffectMeleeDice" : "LASTARC.PerfEffectRangedDice", { dice: mod.dice });
      case "defenceFloor": return i18n("LASTARC.PerfEffectDefenceFloor", { defence: i18n(LAST_ARC.defences[mod.defence]?.label ?? mod.defence), value: mod.value });
      default: return "";
    }
  }).filter(Boolean).join("; ");
}

/** Seconds in an hour: how long an encounter-long performance lasts out of combat. */
const HOUR = 3600;

/** Whether the performer is in a started combat. */
function inCombat(actor) {
  return (game.combats?.contents ?? []).some(c => c.started && c.combatants.some(cb => cb.actor === actor || cb.actorId === actor?.id));
}

/**
 * The performer and its allies on the scene, for an ally performance
 * (helpers/sides.mjs). A performer with no token falls back to the
 * Friendly tokens.
 */
export function friendlyTokens(actor = null) {
  const own = actor ? getActorToken(actor) : null;
  if (!own) {
    const disposition = CONST.TOKEN_DISPOSITIONS?.FRIENDLY ?? 1;
    return (canvas?.tokens?.placeables ?? []).filter(t => t.actor && t.document?.disposition === disposition && !t.document.hidden);
  }
  return alliesOf(own, { includeSelf: true }).filter(t => !t.document.hidden);
}

/**
 * Let the performer untick allies before an ally performance lands.
 * @returns {Promise<Token[]|null>} the chosen tokens, or null if cancelled
 */
export async function pickAllyTokens(actor, performance) {
  const tokens = friendlyTokens(actor);
  if (!tokens.length) return [];
  const rows = tokens.map((t, i) => `<label style="display:block"><input type="checkbox" name="t${i}" checked> ${foundry.utils.escapeHTML(t.name)}</label>`).join("");
  try {
    return await foundry.applications.api.DialogV2.prompt({
      window: { title: performance.name },
      content: `<p>${i18n("LASTARC.PerfPickAllies")}</p>${rows}`,
      ok: { label: i18n("LASTARC.Use"), callback: (evt, button) => tokens.filter((t, i) => button.form.elements[`t${i}`]?.checked) }
    });
  } catch (err) {
    return null;
  }
}

/**
 * Apply a performance's reached tier to the creatures it affected.
 * @param {object} options
 * @param {Actor} options.actor        The performer.
 * @param {Item} options.performance
 * @param {object[]} options.tiers      All the performance's tiers.
 * @param {object} options.reachedTier
 * @param {number} options.rollTotal
 * @param {Actor[]} options.targets     The creatures affected (allies, or enemies whose Will it beat).
 * @param {number} [options.multiplier] Finale doubles the effect.
 * @returns {Promise<string[]>} chat notes
 */
export async function applyPerformanceEffects({ actor, performance, tiers, reachedTier, rollTotal, targets, multiplier = 1 }) {
  const text = performanceTierText(tiers, reachedTier);
  if (!text) return [];
  const parsed = parseSpellEffects(text, "");
  const own = performanceMods(text, rollTotal);
  let timing = parsed.hit[0] ?? (/until the start of your next turn/i.test(text) ? { until: "start", turns: 1 } : { until: "encounter", turns: 0 });
  // Out of combat, an "until the encounter ends" performance lasts 1 hour instead.
  const expiresAt = (timing.until === "encounter" && !inCombat(actor)) ? (game.time?.worldTime ?? 0) + HOUR : null;
  if (expiresAt !== null) timing = { until: "hour", turns: 0 };
  // The spell reader's mods, without the ones the performance reader reads better.
  let mods = [...(parsed.hit[0]?.mods ?? []).filter(m => !(m.kind === "skills" && own.some(o => o.kind === "skills" || o.kind === "skillsExcept"))
    && !(m.kind === "defences" && own.some(o => o.kind === "refVsSpells"))
    && !(m.kind === "allChecks" && own.some(o => o.kind === "allChecks"))), ...own];
  if (!mods.length) return [];
  // Finale: "double the effect of your bardic performance(s)".
  if (multiplier !== 1) mods = mods.map(m => (typeof m.value === "number" && m.kind !== "defenceFloor") ? { ...m, value: m.value * multiplier } : m);

  const allies = targetsAllies(performance);
  const mind = /this is a mind effect/i.test(performance.system.special ?? "");
  const changes = changesFor(mods);
  const effect = summary(mods);
  const extra = {};
  for (const m of mods) {
    if (m.kind === "refVsSpells") extra.refVsSpells = m.value;
    if (m.kind === "damageDice") extra.damageDice = { dice: m.dice, attack: m.attack, multiplier };
    if (m.kind === "defenceFloor") extra.defenceFloor = { defence: m.defence, value: m.value };
  }
  const notes = [];
  for (const target of new Set(targets.filter(Boolean))) {
    if (mind && isImmuneToEffect(target, "mind")) {
      notes.push(i18n("LASTARC.SpellConditionEffectImmune", { name: target.name, kind: i18n("LASTARC.EffectKind_mind") }));
      continue;
    }
    await target.applySpellEffect({
      name: `${performance.name} (${effect})`,
      img: performance.img,
      changes,
      flag: {
        // One allied and one enemy performance at a time, whoever performed it.
        group: allies ? "performance|ally" : "performance|enemy",
        spell: performance.name, caster: actor.uuid, until: timing.until, turns: timing.turns,
        performance: true, ...(expiresAt !== null ? { expiresAt } : {}), ...extra
      }
    });
    notes.push(i18n("LASTARC.SpellEffectApplied", { name: target.name, spell: performance.name, effect }));
  }
  return notes;
}

/** Performance flags on the actor's effects. */
function performanceFlags(actor) {
  return (actor?.effects ?? []).filter(e => !e.disabled).map(e => e.getFlag?.(game.system.id, FLAG)).filter(f => f?.performance);
}

/** Chanter's Etude: extra Ref Defence against spells. */
export function refVsSpellsBonus(actor) {
  return performanceFlags(actor).reduce((sum, f) => sum + (Number(f.refVsSpells) || 0), 0);
}

/** Valor Minne / Arrow Aubade: bonus damage dice on this attack. */
export function performanceDamageDice(actor, ranged) {
  const attack = ranged ? "ranged" : "melee";
  const dice = [];
  for (const f of performanceFlags(actor)) {
    if (f.damageDice?.attack !== attack) continue;
    const times = Math.max(1, Number(f.damageDice.multiplier) || 1);
    for (let i = 0; i < times; i++) dice.push(f.damageDice.dice);
  }
  return dice;
}

/** Beau Capriccio / Vigil's Overture: the performer's check in place of a Defence, when higher. */
export function defenceFloor(actor, defence) {
  return Math.max(-Infinity, ...performanceFlags(actor).filter(f => f.defenceFloor?.defence === defence).map(f => Number(f.defenceFloor.value) || -Infinity));
}
