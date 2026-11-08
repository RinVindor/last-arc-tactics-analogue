/**
 * Talent automation, batch 3b: spell actions.
 *
 * Use buttons on the Classes tab:
 *  - Abyssal Drain I/II (Fell Knight): a primary action and 1/4 of your
 *    max MP; Spellcraft against the Fort of a creature within 6 squares
 *    (12 with II). A success deals 4d6 (8d6) dark damage and heals you as
 *    much; a failure deals half. Dark Harvest: once per encounter, up to
 *    3 targets, healing half the total.
 *  - Mana Tap (Warlock): once per encounter, a primary action; Spellcraft
 *    against Will within 12 squares; it loses 4d6 MP (exploding) and you
 *    gain what it lost.
 *  - Execration (Warlock): once per day, an all-out action; Spellcraft
 *    against Will within 6 squares (+5 to a higher-level target's
 *    Defence, +2 with Goety) puts the curse you pick on it. A natural 1
 *    curses you instead, with a curse the GM picks.
 *  - Mana Wall (Archmage): a reaction; halves the damage you just took,
 *    losing as much MP. At 0 MP afterwards, a persistent step down the
 *    Break Gauge for the encounter.
 *  - Spelleater (Warlock): once per turn, a reaction to a spell aimed at
 *    you; opposed Spellcraft. Winning negates it (its damage and the
 *    statuses it put on you) and gives temporary HP equal to its MP cost
 *    until the end of your next turn; losing moves you a step down the
 *    Break Gauge.
 *  - Dual Cast I/II (Archmage): once per encounter, an all-out action
 *    casting two primary-action spells, each at -5 (-2 with II).
 *  - Swift Spell (Archmage): once per day, a primary-action spell cast as
 *    a minor action.
 * Counterspell (Archmage) is offered on counterattack cards: once per
 * day, a primary-action spell at a provoking enemy within 12 squares, for
 * no action. Line of sight is left to the table.
 */

import { LAST_ARC } from "./config.mjs";
import { hasTalent, talentUsesSpent, spendTalentUse } from "./talents.mjs";
import { getActorToken, squaresBetween } from "./threat.mjs";
import { onTarget, chat, spendAction } from "./talent-marks.mjs";
import { recentDamage, reduceDamage, grantUntilEndOfNextTurn } from "./guard-talents.mjs";
import { rollD20Contested, postD20Roll, rollSpellCast, undoIncomingDamage } from "../dice.mjs";
import { isFlatFooted } from "./encumbrance.mjs";

const SYS = () => game.system.id;
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const CURSES = ["cursedAgony", "cursedExhaustion", "cursedMisfortune", "cursedWithering", "cursedDim"];

/* -------------------------------------------- */
/*  Shared                                       */
/* -------------------------------------------- */

function noUsesLeft(actor, talent, key, per, max = 1) {
  if (talentUsesSpent(actor, key, per) < max) return false;
  ui.notifications?.warn(i18n("LASTARC.TalentNoUsesLeft", { talent, name: actor.name }));
  return true;
}

/** Spellcraft needs a voice: refused while silenced. */
function silenced(actor) {
  if (!actor.statuses?.has("silenced")) return false;
  ui.notifications?.warn(i18n("LASTARC.SilencedCannotCast", { name: actor.name }));
  return true;
}

/** The user's targets, each within `range` squares, or a warning. */
function targetsInRange(actor, talent, range, max = 1) {
  const targets = Array.from(game.user.targets).filter(t => t.actor && t.actor !== actor);
  if (!targets.length) { ui.notifications?.warn(i18n("LASTARC.TalentNeedsTarget", { talent })); return null; }
  if (targets.length > max) { ui.notifications?.warn(i18n("LASTARC.TalentTooManyTargets", { talent, max })); return null; }
  const own = getActorToken(actor);
  const far = targets.find(t => own && squaresBetween(own, t) > range);
  if (far) { ui.notifications?.warn(i18n("LASTARC.TalentOutOfRange", { talent, name: far.name, range })); return null; }
  return targets;
}

/** A Spellcraft check (1d20 + Spellcraft) against each target's Defence. */
async function spellcraftVs(actor, targets, defence, { title, bonusFor = () => 0 } = {}) {
  const roll = await rollD20Contested("1d20 + @total", { total: actor.system.skills?.spellcraft?.total ?? 0 }, actor, { zodiac: true });
  const results = targets.map(t => {
    const bonus = bonusFor(t.actor);
    const value = (t.actor.system.defences?.[defence]?.total ?? null);
    const def = value === null ? null : value + bonus;
    return { token: t, actor: t.actor, defence: def, bonus, success: def !== null && roll.total >= def };
  });
  const label = game.i18n.localize(LAST_ARC.defences[defence]?.label ?? defence);
  const lines = results.map(r => `<div class="attack-target">${i18n("LASTARC.SpellVsDefence", { target: escape(r.token.name), defenceType: label, defence: r.defence ?? "?" })}</div>`
    + `<div class="attack-outcome outcome-${r.success ? "hit" : "miss"}">${i18n(r.success ? "LASTARC.OutcomeHit" : "LASTARC.OutcomeMiss")}</div>`);
  await postD20Roll(roll, { actor, flavor: `<div class="last-arc-attack"><strong>${escape(title)}</strong> — Spellcraft${lines.join("")}</div>` });
  return { roll, results };
}

/** Pick spells from the actor's own, with a primary-action casting time. */
async function pickSpells(actor, title, count = 1) {
  const spells = actor.items.filter(i => i.type === "spell" && i.system.castingTime === "primary");
  if (!spells.length) { ui.notifications?.warn(i18n("LASTARC.TalentNoPrimarySpell", { name: actor.name })); return null; }
  const options = spells.map(sp => `<option value="${sp.id}">${escape(sp.name)} (${sp.system.manaCost ?? 0} MP)</option>`).join("");
  const selects = Array.from({ length: count }, (_, i) => `<div class="form-group"><label>${i18n("LASTARC.TalentSpellN", { n: i + 1 })}</label><select name="spell${i}">${options}</select></div>`).join("");
  try {
    const ids = await foundry.applications.api.DialogV2.prompt({
      window: { title }, content: selects,
      ok: { label: i18n("LASTARC.TalentCast"), callback: (evt, button) => Array.from({ length: count }, (_, i) => button.form.elements[`spell${i}`].value) }
    });
    return ids ? ids.map(id => actor.items.get(id)).filter(Boolean) : null;
  } catch (err) {
    return null;
  }
}

/* -------------------------------------------- */
/*  Abyssal Drain, Mana Tap, Execration          */
/* -------------------------------------------- */

async function useAbyssalDrain(item) {
  const actor = item.actor;
  if (silenced(actor)) return null;
  const two = hasTalent(actor, "Abyssal Drain II");
  const harvest = hasTalent(actor, "Dark Harvest") && talentUsesSpent(actor, "darkHarvest", "encounter") < 1;
  const targets = targetsInRange(actor, "Abyssal Drain", two ? 12 : 6, harvest ? 3 : 1);
  if (!targets) return null;
  const cost = Math.floor((actor.system.resources.mp.max ?? 0) / 4);
  if (actor.system.resources.mp.value < cost) { ui.notifications?.warn(i18n("LASTARC.NotEnoughMana", { name: "Abyssal Drain", cost, current: actor.system.resources.mp.value })); return null; }
  if (!(await spendAction(actor, "Abyssal Drain", "primary"))) return null;
  await actor.update({ "system.resources.mp.value": actor.system.resources.mp.value - cost });
  const usingHarvest = targets.length > 1;
  if (usingHarvest) await spendTalentUse(actor, "darkHarvest", "encounter");

  const { results } = await spellcraftVs(actor, targets, "fortitude", { title: usingHarvest ? "Abyssal Drain (Dark Harvest)" : "Abyssal Drain" });
  const damage = await new Roll(two ? "8d6x" : "4d6x").evaluate();
  const notes = [i18n("LASTARC.TalentMpSpent", { mp: cost })];
  let dealtTotal = 0;
  for (const r of results) {
    const amount = r.success ? damage.total : Math.floor(damage.total / 2);
    const res = await r.actor.applyDamage(amount, { damageType: "dark" });
    dealtTotal += res.damageDealt;
    notes.push(i18n(r.success ? "LASTARC.TalentDrainHit" : "LASTARC.TalentDrainHalf", { name: r.actor.name, dealt: res.damageDealt }));
  }
  const heal = usingHarvest ? Math.floor(dealtTotal / 2) : (results[0]?.success ? dealtTotal : 0);
  if (heal > 0) {
    const healed = await actor.applyHealing(heal);
    notes.push(i18n("LASTARC.TalentDrainHeal", { name: actor.name, hp: healed?.hpHealed ?? heal }));
  }
  await damage.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `<strong>Abyssal Drain</strong> — ${notes.join(" — ")}` });
  return damage;
}

async function useManaTap(item) {
  const actor = item.actor;
  if (silenced(actor) || noUsesLeft(actor, item.name, "manaTap", "encounter")) return null;
  const targets = targetsInRange(actor, item.name, 12);
  if (!targets) return null;
  if (!(await spendAction(actor, item.name, "primary"))) return null;
  await spendTalentUse(actor, "manaTap", "encounter");
  const { results } = await spellcraftVs(actor, targets, "will", { title: item.name });
  const r = results[0];
  if (!r.success) return null;
  const drain = await new Roll("4d6x").evaluate();
  const lost = (await r.actor.applyMpLoss(drain.total)).mpLost;
  const mp = actor.system.resources.mp;
  const gained = Math.max(0, Math.min(lost, mp.max - mp.value));
  if (gained) await actor.update({ "system.resources.mp.value": mp.value + gained });
  await drain.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `<strong>Mana Tap</strong> — ${i18n("LASTARC.TalentManaTap", { name: r.actor.name, lost, owner: actor.name, gained })}` });
  return drain;
}

/** A status effect as ActiveEffect data, for creating through the GM relay. */
function statusEffectData(id) {
  const effects = CONFIG.statusEffects;
  const cfg = (Array.isArray(effects) ? effects.find(e => e.id === id) : effects?.[id]) ?? {};
  return { name: game.i18n.localize(cfg.name ?? id), img: cfg.img ?? cfg.icon ?? "icons/svg/aura.svg", statuses: [id] };
}

async function useExecration(item) {
  const actor = item.actor;
  if (silenced(actor) || noUsesLeft(actor, item.name, "execration", "day")) return null;
  const targets = targetsInRange(actor, item.name, 6);
  if (!targets) return null;
  const options = CURSES.map(id => `<option value="${id}">${escape(statusEffectData(id).name)}</option>`).join("");
  let curse;
  try {
    curse = await foundry.applications.api.DialogV2.prompt({
      window: { title: item.name },
      content: `<div class="form-group"><label>${i18n("LASTARC.TalentExecrationPick", { name: escape(targets[0].name) })}</label><select name="curse">${options}</select></div>`,
      ok: { label: i18n("LASTARC.TalentCast"), callback: (evt, button) => button.form.elements.curse.value }
    });
  } catch (err) { return null; }
  if (!curse) return null;
  if (!(await spendAction(actor, item.name, "allOut"))) return null;
  await spendTalentUse(actor, "execration", "day");
  // "Higher-level targets gain a +5 bonus to their defence (or +2 if you have the Goety talent)."
  const myLevel = actor.system.details?.level ?? 1;
  const bonusFor = (t) => ((t.system.details?.level ?? 0) > myLevel ? (hasTalent(actor, "Goety") ? 2 : 5) : 0);
  const { roll, results } = await spellcraftVs(actor, targets, "will", { title: item.name, bonusFor });
  const r = results[0];
  const notes = [];
  if (r.bonus) notes.push(i18n("LASTARC.TalentExecrationHigher", { name: r.actor.name, bonus: r.bonus }));
  if (roll.dice[0]?.total === 1) notes.push(i18n("LASTARC.TalentExecrationBackfire", { name: actor.name }));
  else if (r.success) {
    await onTarget(actor, r.actor, { create: [statusEffectData(curse)] });
    notes.push(i18n("LASTARC.TalentExecrationCursed", { name: r.actor.name, curse: statusEffectData(curse).name }));
  }
  return chat(actor, item.name, notes);
}

/* -------------------------------------------- */
/*  Mana Wall, Spelleater                        */
/* -------------------------------------------- */

async function useManaWall(item) {
  const actor = item.actor;
  const rec = recentDamage(actor);
  if (!rec) { ui.notifications?.warn(i18n("LASTARC.TalentNoRecentDamage", { name: actor.name })); return null; }
  const mp = actor.system.resources.mp;
  const negated = Math.min(Math.floor(rec.dealt / 2), mp.value);
  if (negated <= 0) { ui.notifications?.warn(i18n("LASTARC.NotEnoughMana", { name: item.name, cost: Math.floor(rec.dealt / 2), current: mp.value })); return null; }
  const res = await reduceDamage(actor, actor, "dealt", { dealt: rec.dealt - negated, record: rec });
  await actor.update({ "system.resources.mp.value": mp.value - negated });
  const notes = [i18n("LASTARC.TalentManaWall", { name: actor.name, hp: res?.refunded ?? negated, mp: negated })];
  if (actor.system.resources.mp.value <= 0) {
    await actor.setFlag(SYS(), "gearPersistentSteps", (actor.getFlag(SYS(), "gearPersistentSteps") ?? 0) + 1);
    await actor.update({ "system.breakGauge.value": Math.min(5, (actor.system.breakGauge?.value ?? 0) + 1) });
    notes.push(i18n("LASTARC.TalentManaWallEmpty", { name: actor.name }));
  }
  return chat(actor, item.name, notes);
}

async function useSpelleater(item) {
  const actor = item.actor;
  const incoming = actor.getFlag(SYS(), "incomingAttack");
  const { currentTurnKey } = await import("./counterattacks.mjs");
  if (!incoming?.spell || (game.combat?.started && incoming.turnKey !== currentTurnKey())) { ui.notifications?.warn(i18n("LASTARC.TalentNoIncomingSpell", { name: actor.name })); return null; }
  const key = currentTurnKey();
  if (key && actor.getFlag(SYS(), "spelleaterTurn") === key) { ui.notifications?.warn(i18n("LASTARC.TalentOncePerTurn", { talent: item.name, name: actor.name })); return null; }
  if (silenced(actor)) return null;
  if (key) await actor.setFlag(SYS(), "spelleaterTurn", key);
  const roll = await rollD20Contested("1d20 + @total", { total: actor.system.skills?.spellcraft?.total ?? 0 }, actor, { zodiac: true });
  const won = roll.total > incoming.total;
  const notes = [];
  if (won) {
    const dealt = await undoIncomingDamage(actor, incoming);
    if (dealt) notes.push(i18n("LASTARC.DefenceUndoneDamage", { name: actor.name, dealt }));
    const statuses = (incoming.statuses ?? []).filter(id => actor.statuses?.has(id));
    for (const id of statuses) await actor.toggleStatusEffect(id, { active: false });
    if (statuses.length) notes.push(i18n("LASTARC.TalentSpelleaterStatuses", { name: actor.name, statuses: statuses.join(", ") }));
    const temp = await grantUntilEndOfNextTurn(actor, "hp", incoming.spell.mpCost ?? 0, item.name);
    if (temp) notes.push(temp);
  } else {
    await actor.shiftBreakGauge(1);
    notes.push(i18n("LASTARC.TalentSpelleaterLost", { name: actor.name }));
  }
  await postD20Roll(roll, { actor, flavor: `<div class="last-arc-attack"><strong>${escape(item.name)}</strong> — Spellcraft<div class="attack-target">${
    i18n("LASTARC.TalentSpelleaterVs", { spell: escape(incoming.spell.name), name: escape(incoming.attackerName ?? "?"), total: incoming.total })}</div><div class="attack-outcome outcome-${won ? "hit" : "miss"}">${
    i18n(won ? "LASTARC.TalentSpelleaterWon" : "LASTARC.TalentSpelleaterLostShort")}</div>${notes.map(n => `<div class="attack-note">${n}</div>`).join("")}</div>` });
  return roll;
}

/* -------------------------------------------- */
/*  Dual Cast, Swift Spell, Counterspell         */
/* -------------------------------------------- */

async function useDualCast(item) {
  const actor = item.actor;
  if (noUsesLeft(actor, "Dual Cast", "dualCast", "encounter")) return null;
  const picked = await pickSpells(actor, "Dual Cast", 2);
  if (!picked || picked.length < 2) return null;
  if (!(await spendAction(actor, "Dual Cast", "allOut"))) return null;
  await spendTalentUse(actor, "dualCast", "encounter");
  const penalty = hasTalent(actor, "Dual Cast II") ? -2 : -5;
  const castNote = i18n("LASTARC.TalentDualCastNote", { penalty });
  const first = await rollSpellCast(picked[0], { actionOverride: "none", spellcraftModifier: penalty, castNote });
  // Time to retarget before the second spell.
  try {
    await foundry.applications.api.DialogV2.prompt({ window: { title: "Dual Cast" }, content: `<p>${i18n("LASTARC.TalentDualCastSecond", { spell: escape(picked[1].name) })}</p>`, ok: { label: i18n("LASTARC.TalentCast") } });
  } catch (err) { /* cast it anyway */ }
  const second = await rollSpellCast(picked[1], { actionOverride: "none", spellcraftModifier: penalty, castNote });
  return second ?? first;
}

async function useSwiftSpell(item) {
  const actor = item.actor;
  if (noUsesLeft(actor, item.name, "swiftSpell", "day")) return null;
  const picked = await pickSpells(actor, item.name, 1);
  if (!picked?.length) return null;
  const roll = await rollSpellCast(picked[0], { actionOverride: "minor", castNote: i18n("LASTARC.TalentSwiftSpellNote") });
  if (roll) await spendTalentUse(actor, "swiftSpell", "day");
  return roll;
}

/** Tokens whose Counterspell may answer this provoker. */
export function counterspellOffer(provokerToken) {
  if (!canvas?.ready || !provokerToken?.document) return [];
  const { FRIENDLY, HOSTILE } = CONST.TOKEN_DISPOSITIONS;
  const dp = provokerToken.document.disposition;
  return (canvas.tokens?.placeables ?? []).filter(t => {
    const a = t.actor;
    if (!a || t === provokerToken || a === provokerToken.actor || !hasTalent(a, "Counterspell")) return false;
    const d = t.document.disposition;
    if (!((d === FRIENDLY && dp === HOSTILE) || (d === HOSTILE && dp === FRIENDLY))) return false;
    if (talentUsesSpent(a, "counterspell", "day") >= 1) return false;
    if (isFlatFooted(a) || a.statuses?.has("silenced")) return false;
    return squaresBetween(t, provokerToken) <= 12;
  });
}

/** The Counterspell button: a primary-action spell at the provoker, for no action. */
export async function castCounterspell(casterDoc, provokerDoc) {
  const actor = casterDoc.actor;
  if (!actor || noUsesLeft(actor, "Counterspell", "counterspell", "day")) return null;
  const picked = await pickSpells(actor, "Counterspell", 1);
  if (!picked?.length) return null;
  casterDoc.object?.control({ releaseOthers: true });
  provokerDoc.object?.setTarget(true, { releaseOthers: true, groupSelection: false });
  const roll = await rollSpellCast(picked[0], { actionOverride: "none", castNote: i18n("LASTARC.TalentCounterspellNote", { name: provokerDoc.name }) });
  if (roll) await spendTalentUse(actor, "counterspell", "day");
  return roll;
}

export const SPELL_TALENT_USES = {
  "Abyssal Drain I": useAbyssalDrain,
  "Mana Tap": useManaTap,
  "Execration": useExecration,
  "Mana Wall": useManaWall,
  "Spelleater": useSpelleater,
  "Dual Cast I": useDualCast,
  "Swift Spell": useSwiftSpell
};
