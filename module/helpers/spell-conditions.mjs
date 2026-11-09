/**
 * Spell conditions (Chapter 8 spell entries, Chapter 13 Status Effects):
 * the statuses a spell puts on, or takes off, each target it affects.
 *
 * Read from the reached tier's own text at cast time, the same way
 * rollSpellCast already reads "moved +N steps on the Break Gauge", so
 * every spell already in a world or compendium works without a rebuild.
 * The phrasings the book uses:
 *
 *  - "The target becomes silenced." / "gains the toad status." / "is put
 *    to sleep." — applied to every target the spell hit.
 *  - "Should your check beat both the target's Ref and Fort Defence, the
 *    target becomes paralysed." — applied only where the one Spellcraft
 *    roll also meets each named Defence. A single named Defence ("beat
 *    the target's Will Defence") works the same way.
 *  - "If you beat the target's Fort Defence by 5 or more, they are also
 *    knocked prone." — the roll must meet that Defence + 5.
 *  - "...until the start of your next turn." / "...for 3 turns." —
 *    removed again when the caster's next (or third) turn starts
 *    (expireCasterTimedStatuses).
 *  - "The target is cleared of poison, blind, and silence." — removes
 *    those statuses ("poison" being the recurring poison effects and
 *    "curses" every Curse status).
 *  - A spell's Special "Casting this spell on a slowed creature instead
 *    removes the slow status" — removes it from a target that has it,
 *    and nothing else is applied to that target.
 *
 *  - Phase's Special "casting this spell on an incorporeal creature
 *    instead causes the target to lose the incorporeal trait" — an
 *    incorporeal target becomes corporeal for the same duration instead.
 *
 * Sentences starting "Otherwise" (the half-damage branch) and "when this
 * effect ends" never apply anything. A charmed target is immune to a
 * spell whose Special says "This is a mind effect", and a summoned one to
 * a spell that "does not affect summoned creatures".
 */

import { SKIP_TURN_FLAG } from "./action-limits.mjs";
import { isImmuneToEffect, isImmuneToStatus, secondaryEffectsBlockedBy } from "./status-immunity.mjs";
import { getActiveRecurringEffects, RECURRING_FLAG } from "./recurring-effects.mjs";
import { isIncorporeal } from "./additional-traits.mjs";
import { lostActionFor, loseActionNextTurn } from "./minor-rules.mjs";
import { LAST_ARC } from "./config.mjs";

/**
 * Flag on the target for timed statuses:
 * { [statusId]: { caster: casterActorUuid, turns: caster turn starts left } }.
 * A bare uuid string (older casts) counts as one turn.
 */
export const TIMED_STATUS_FLAG = "spellTimedStatuses";

// Book wording → CONFIG.statusEffects id. Order matters only for
// readability; each pattern is matched independently.
const STATUS_WORDS = [
  [/silenc/i, "silenced"],
  [/blind/i, "blinded"],
  [/petrif/i, "petrified"],
  [/zombif/i, "zombified"],
  [/disease/i, "diseased"],
  [/paraly[sz]/i, "paralysed"],
  [/\bslow/i, "slowed"],
  [/confus/i, "confused"],
  [/\btoad/i, "toad"],
  [/\b(?:a)?sleep/i, "asleep"],
  [/drench/i, "drenched"],
  [/\boil(?:ed)?\b/i, "oiled"],
  [/flat-footed/i, "flatFooted"],
  [/\bcharm/i, "charmed"],
  [/encumber/i, "encumbered"],
  [/\bincorporeal/i, "incorporeal"],
  [/\bprone\b/i, "prone"]
];

const CURSE_IDS = [
  "cursedAgony", "cursedExhaustion", "cursedMisfortune", "cursedWithering",
  "cursedDim", "cursedDoom", "cursedLycanthropy", "cursedVampyrism"
];

const DEFENCE_WORDS = { ref: "reflex", reflex: "reflex", fort: "fortitude", fortitude: "fortitude", will: "will" };

// The verb that introduces a condition: everything after it is checked
// for status words, so "beat ... the target becomes paralysed" never
// reads the gating clause itself as a status.
const APPLY_VERB = /\b(?:becomes?|gains? the|(?:is|are) put to|(?:is|are) (?:also )?knocked|knocked|(?:is|are) treated as)\b/i;

/** Every status word in a piece of text, as status ids (deduplicated). */
export function statusWordsIn(text) {
  return statusesIn(text);
}

function statusesIn(text) {
  const ids = [];
  for (const [re, id] of STATUS_WORDS) if (re.test(text) && !ids.includes(id)) ids.push(id);
  return ids;
}

/**
 * How many of the caster's turn starts this status lasts: 1 for "until
 * the start of your next turn", N for "for N turns", 0 for no duration.
 * The duration belongs to the status only when nothing else is
 * introduced between the status word and it ("becomes drenched and
 * suffers a -2 penalty ... until the start of your next turn" times the
 * penalty, not the drench).
 */
function timedTurns(sentence, status) {
  const duration = sentence.match(/until the start of your next turn|for (\d+) turns?/i);
  if (!duration) return 0;
  const re = STATUS_WORDS.find(([, id]) => id === status)?.[0];
  const at = re ? sentence.search(re) : -1;
  if (at < 0 || at > duration.index) return 0;
  if (/\b(?:suffers?|takes?|gains?|loses?)\b/i.test(sentence.slice(at, duration.index))) return 0;
  return duration[1] ? Number(duration[1]) : 1;
}

/** "Ref and Fort Defence" → ["reflex", "fortitude"]. */
function defencesIn(text) {
  return [...text.matchAll(/\b(Ref(?:lex)?|Fort(?:itude)?|Will)\b/gi)]
    .map(m => DEFENCE_WORDS[m[1].toLowerCase()])
    .filter((d, i, all) => d && all.indexOf(d) === i);
}

/**
 * Read a tier label (and the spell's Special) into condition rules.
 * @param {string} label    The reached tier's text.
 * @param {string} special  The spell's Special text.
 * @returns {{apply: object[], cleanse: string[], removeInstead: string|null, loseIncorporeal: boolean, mindEffect: boolean, notSummoned: boolean, skipTurn: object[]|null}}
 *   apply: [{ status, gates: [{defence, margin}], turns: number, push: boolean }]
 */
export function parseSpellConditions(label = "", special = "") {
  const apply = [];
  const cleanse = [];
  let lastGates = [];
  let skipTurn = null;
  let loseAction = null;

  for (const sentence of String(label).split(/(?<=\.)\s+/)) {
    if (/^\s*otherwise\b/i.test(sentence) || /when this effect ends/i.test(sentence)) continue;

    const cleared = sentence.match(/cleared of (.+?)\.?$/i);
    if (cleared) {
      const list = cleared[1];
      if (/poison/i.test(list)) cleanse.push("poison");
      if (/curse/i.test(list)) cleanse.push(...CURSE_IDS);
      cleanse.push(...statusesIn(list));
      continue;
    }

    // "Should your check beat both a target's Ref and Fort Defence, the
    // target loses their minor action on their next turn" (the cold
    // spells) — spent for them when that turn starts (helpers/minor-rules.mjs).
    const lose = sentence.match(/loses? (?:their|its) (minor|secondary|primary) action on (?:their|its) next turn/i);
    if (lose) {
      const loseGate = sentence.match(/beat (?:both )?([^,]*?Defence[^,]*?)(?: by (\d+) or more)?(?:,|$)/i);
      const margin = loseGate?.[2] ? Number(loseGate[2]) : 0;
      loseAction = { category: lose[1].toLowerCase(), gates: loseGate ? defencesIn(loseGate[1]).map(defence => ({ defence, margin })) : [] };
      continue;
    }

    const verb = sentence.match(APPLY_VERB);
    if (!verb) continue;
    const statuses = statusesIn(sentence.slice(verb.index));
    if (!statuses.length) continue;

    // The gating clause: "beat (both) the target's X (and Y) Defence
    // (by N or more)" — every named Defence must be met (+ N).
    const gate = sentence.match(/beat (?:both )?([^,]*?Defence[^,]*?)(?: by (\d+) or more)?(?:,|$)/i);
    const margin = gate?.[2] ? Number(gate[2]) : 0;
    let gates = gate ? defencesIn(gate[1]).map(defence => ({ defence, margin })) : [];
    // "they are ALSO knocked prone": on top of the sentence before's gate.
    if (/\balso\b/i.test(sentence) && lastGates.length) {
      gates = [...lastGates.filter(g => !gates.some(n => n.defence === g.defence)), ...gates];
    }
    if (gates.length) lastGates = gates;

    // Fear: "the target can take no actions on its next turn" — enforced
    // by helpers/action-limits.mjs once that turn starts.
    if (/can take no actions on its next turn/i.test(sentence)) skipTurn = gates;

    const push = /moved \d+ squares? directly away/i.test(sentence);
    for (const status of statuses) apply.push({ status, gates, turns: timedTurns(sentence, status), push });
  }

  const instead = String(special).match(/on (?:a |an )?(?:(\w+) creature|creature affected by (\w+)) instead removes/i);
  const removeInstead = instead ? (statusesIn(instead[1] ?? instead[2])[0] ?? null) : null;

  const loseIncorporeal = /on an incorporeal creature instead causes the target to lose the incorporeal/i.test(special);
  const mindEffect = /this is a mind effect/i.test(special);
  // "This is a fear effect" (Fear), "This is a death effect" (Sap), "The
  // secondary effect of this spell is a stun" / "This is a stun" (Quake,
  // Whirlwind): kept off creatures immune to that kind of effect.
  // The tier text can say it too (Sap: "This is a death effect").
  const both = `${label} ${special}`;
  const effectKinds = [
    (mindEffect || /this is a mind effect/i.test(label)) ? "mind" : null,
    /this is a fear effect/i.test(both) ? "fear" : null,
    /this is a death effect/i.test(both) ? "death" : null,
    /is a stun\b/i.test(both) ? "stun" : null
  ].filter(Boolean);
  const notSummoned = /does not affect summoned creatures/i.test(special);

  return { apply, cleanse: [...new Set(cleanse)], removeInstead, loseIncorporeal, mindEffect, effectKinds, notSummoned, skipTurn, loseAction };
}

/** Add (or refresh) a timed entry on the target's flag. */
async function setTimed(actor, status, caster, turns) {
  await actor.setFlag(game.system.id, TIMED_STATUS_FLAG, {
    ...(actor.getFlag(game.system.id, TIMED_STATUS_FLAG) ?? {}),
    [status]: { caster: caster.uuid, turns }
  });
}

/** The chat note for a status that just went on. */
function appliedNote(name, status, turns, caster) {
  const data = { name, status, caster: caster.name, turns };
  if (turns > 1) return game.i18n.format("LASTARC.SpellConditionTurns", data);
  if (turns === 1) return game.i18n.format("LASTARC.SpellConditionTimed", data);
  return game.i18n.format("LASTARC.SpellConditionApplied", data);
}

/**
 * Put a status on a target "until the start of the caster's next turn"
 * (or for N of the caster's turns), the same way a spell's own tier
 * does: immunity is checked, and the caster's turn start takes it off
 * (expireCasterTimedStatuses). Used by talents that add a status to a
 * spell (Thunderclap, Galeforce, Geoburst). `turns` 0 = no timer.
 * @returns {Promise<string>} The chat note.
 */
export async function applyTimedStatus(targetActor, status, caster, turns = 1) {
  const name = targetActor.name;
  const label = statusLabel(status);
  if (isImmuneToStatus(targetActor, status)) return game.i18n.format("LASTARC.SpellConditionImmune", { name, status: label });
  const had = targetActor.statuses?.has(status);
  if (!had) await targetActor.toggleStatusEffect(status, { active: true });
  if (turns && !had) {
    await setTimed(targetActor, status, caster, turns);
    return appliedNote(name, label, turns, caster);
  }
  return game.i18n.format(had ? "LASTARC.SpellConditionAlready" : "LASTARC.SpellConditionApplied", { name, status: label });
}

/** Localized name of a status id (CONFIG.statusEffects is an array in v13, an object in v14). */
export function statusLabel(id) {
  const effects = CONFIG.statusEffects;
  const cfg = Array.isArray(effects) ? effects.find(e => e.id === id) : effects?.[id];
  return cfg?.name ? game.i18n.localize(cfg.name) : id;
}

/**
 * Apply one spell's conditions to every target it hit.
 * @param {object} args
 * @param {Actor} args.caster
 * @param {Item} args.spell
 * @param {object|null} args.tier       The reached tier.
 * @param {number} args.rollTotal       The Spellcraft total.
 * @param {Array<{token: Token, targetActor: Actor}>} args.hits
 * @param {(targetActor: Actor, defence: string) => number|null} args.defenceOf
 *   The target's Defence against this spell (with gear), or null if unknown.
 * @returns {Promise<string[]>} Chat notes, one per change.
 */
export async function applySpellConditions({ caster, spell, tier, rollTotal, hits, defenceOf }) {
  const { apply, cleanse, removeInstead, loseIncorporeal, effectKinds, notSummoned, skipTurn, loseAction } =
    parseSpellConditions(tier?.label ?? "", spell.system.special ?? "");
  const damageType = spell.system.damage?.type || null;
  if (!apply.length && !cleanse.length && !removeInstead && !loseAction) return [];

  const i18n = (key, data) => game.i18n.format(key, data);
  const notes = [];
  // The statuses each target newly took from this spell (Pestilence reads them).
  notes.applied = new Map();
  // Targets the spell does nothing else to (immune, summoned, "instead
  // removes"): helpers/spell-effects.mjs skips them too.
  notes.skipped = new Set();

  for (const { token, targetActor } of hits) {
    const name = token?.name ?? targetActor.name;
    if (!targetActor.isOwner) {
      const pending = [...apply.map(a => a.status), ...cleanse, removeInstead].filter(Boolean);
      if (pending.length) notes.push(i18n("LASTARC.SpellConditionNoPermission", { name }));
      continue;
    }

    // Charm: "Charmed creatures are immune to mind effects." Aeons,
    // liches and bestiary entries can be immune to fear, mind, death or
    // stun effects (helpers/status-immunity.mjs). / "This spell does not
    // affect summoned creatures."
    const immuneKind = effectKinds.find(kind => isImmuneToEffect(targetActor, kind));
    if (immuneKind) {
      notes.push(i18n("LASTARC.SpellConditionEffectImmune", { name, kind: game.i18n.localize(`LASTARC.EffectKind_${immuneKind}`) }));
      notes.skipped.add(targetActor);
      continue;
    }
    if (notSummoned && targetActor.getFlag(game.system.id, "summoned")) {
      notes.push(i18n("LASTARC.SpellConditionSummonedImmune", { name, spell: spell.name }));
      notes.skipped.add(targetActor);
      continue;
    }

    // Damage Modifiers (p.169): immunity to the spell's damage type means
    // no effects; resistance means none of its secondary effects. Removing
    // statuses (Cleanse and the like) still happens.
    const blockedBy = (apply.length || skipTurn || loseAction) ? secondaryEffectsBlockedBy(targetActor, damageType) : null;
    if (blockedBy) notes.push(i18n(blockedBy === "immune" ? "LASTARC.SpellConditionDamageImmune" : "LASTARC.SpellConditionDamageResistant", { name }));

    // "Instead removes the slow status": nothing else lands on this target.
    if (removeInstead && targetActor.statuses?.has(removeInstead)) {
      await targetActor.toggleStatusEffect(removeInstead, { active: false });
      notes.push(i18n("LASTARC.SpellConditionRemoved", { name, status: statusLabel(removeInstead) }));
      notes.skipped.add(targetActor);
      continue;
    }

    for (const id of cleanse) {
      if (id === "poison") {
        const poisons = getActiveRecurringEffects(targetActor)
          .filter(e => (e.flags?.[game.system.id]?.[RECURRING_FLAG]?.kind ?? "poison") === "poison")
          .map(e => e.id);
        if (poisons.length) {
          await targetActor.deleteEmbeddedDocuments("ActiveEffect", poisons);
          notes.push(i18n("LASTARC.SpellConditionPoisonCleared", { name }));
        }
      } else if (targetActor.statuses?.has(id)) {
        await targetActor.toggleStatusEffect(id, { active: false });
        notes.push(i18n("LASTARC.SpellConditionRemoved", { name, status: statusLabel(id) }));
      }
    }

    // Fear: no actions on the target's next turn (same gate as its sentence).
    if (skipTurn && !blockedBy && skipTurn.every(({ defence, margin }) => {
      const value = defenceOf(targetActor, defence);
      return value !== null && rollTotal >= value + margin;
    })) {
      await targetActor.setFlag(game.system.id, SKIP_TURN_FLAG, true);
      notes.push(i18n("LASTARC.SpellConditionSkipTurn", { name }));
    }

    // The cold spells: an action lost on the target's next turn (Numbing
    // Cold: the secondary action instead of the minor one).
    if (loseAction && !blockedBy && loseAction.gates.every(({ defence, margin }) => {
      const value = defenceOf(targetActor, defence);
      return value !== null && rollTotal >= value + margin;
    })) {
      const category = lostActionFor(caster, spell, loseAction.category);
      await loseActionNextTurn(targetActor, category);
      notes.push(i18n("LASTARC.SpellConditionLoseAction", { name, action: game.i18n.localize(LAST_ARC.actionCategories?.[category] ?? category) }));
    }

    for (const original of (blockedBy ? [] : apply)) {
      let rule = original;
      // Phase on an incorporeal creature: it loses incorporeality for the
      // spell's duration instead. Phased incorporeality simply ends;
      // the trait is suppressed by the corporeal status.
      if (loseIncorporeal && rule.status === "incorporeal") {
        if (targetActor.statuses?.has("incorporeal")) {
          await targetActor.toggleStatusEffect("incorporeal", { active: false });
          notes.push(i18n("LASTARC.SpellConditionRemoved", { name, status: statusLabel("incorporeal") }));
          continue;
        }
        if (isIncorporeal(targetActor)) rule = { ...rule, status: "corporeal" };
      }

      // Every Defence the sentence names must be met (+ margin).
      let gated = true;
      for (const { defence, margin } of rule.gates) {
        const value = defenceOf(targetActor, defence);
        if (value === null || rollTotal < value + margin) { gated = false; break; }
      }
      if (!gated) continue;

      const status = statusLabel(rule.status);
      if (isImmuneToStatus(targetActor, rule.status)) {
        notes.push(i18n("LASTARC.SpellConditionImmune", { name, status }));
        continue;
      }
      const had = targetActor.statuses?.has(rule.status);
      if (!had) {
        await targetActor.toggleStatusEffect(rule.status, { active: true });
        notes.applied.set(targetActor, [...(notes.applied.get(targetActor) ?? []), rule.status]);
      }
      if (rule.turns && !had) {
        await setTimed(targetActor, rule.status, caster, rule.turns);
        notes.push(appliedNote(name, status, rule.turns, caster));
      } else {
        notes.push(i18n(had ? "LASTARC.SpellConditionAlready" : "LASTARC.SpellConditionApplied", { name, status }));
      }
      // Gravity: "If the target is actively flying, they must
      // immediately land in the nearest available square(s)."
      if (rule.status === "encumbered" && /actively flying, they must immediately land/i.test(spell.system.special ?? "")
        && (targetActor.system?.speed?.fly ?? 0) > 0) {
        notes.push(i18n("LASTARC.SpellConditionLand", { name }));
      }
      // Aqua Blast / Tidal Wave / Torrent: "moved 2 squares directly away
      // from you, as well as an additional 2 squares for every 5 points by
      // which your check beat their Fort Defence (maximum 6 squares)".
      if (rule.push) {
        const fort = defenceOf(targetActor, "fortitude");
        const squares = Math.min(6, 2 + 2 * Math.floor(Math.max(0, rollTotal - (fort ?? rollTotal)) / 5));
        notes.push(i18n("LASTARC.SpellConditionPush", { name, squares }));
      }
    }
  }
  return notes;
}

/**
 * "Until the start of your next turn" / "for N turns": when a caster's
 * turn starts, count down every status they put on anyone with a
 * duration, and take off the ones that run out.
 * @param {Combat} combat
 * @param {Actor} caster  The actor whose turn is starting.
 */
export async function expireCasterTimedStatuses(combat, caster) {
  if (!caster) return;
  const seen = new Set();
  for (const combatant of combat.combatants) {
    const actor = combatant.actor;
    if (!actor || seen.has(actor.uuid)) continue;
    seen.add(actor.uuid);
    const timed = actor.getFlag(game.system.id, TIMED_STATUS_FLAG);
    if (!timed) continue;
    const remaining = {};
    const expiring = [];
    let changed = false;
    for (const [id, entry] of Object.entries(timed)) {
      const source = typeof entry === "string" ? entry : entry?.caster;
      const turns = typeof entry === "string" ? 1 : (Number(entry?.turns) || 1);
      if (source !== caster.uuid) { remaining[id] = entry; continue; }
      changed = true;
      // Ended some other way (a charm broken by damage): just drop it.
      if (!actor.statuses?.has(id)) continue;
      if (turns <= 1) expiring.push(id);
      else remaining[id] = { caster: source, turns: turns - 1 };
    }
    if (!changed) continue;
    for (const id of expiring) await actor.toggleStatusEffect(id, { active: false });
    await actor.unsetFlag(game.system.id, TIMED_STATUS_FLAG);
    if (Object.keys(remaining).length) await actor.setFlag(game.system.id, TIMED_STATUS_FLAG, remaining);
  }
}
