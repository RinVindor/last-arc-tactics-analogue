/**
 * Dispelling (Chapter 8): the 17 spells whose Special says "May be
 * dispelled" (Haste, Protect, Shell, Charm, Gravity, Phase...), and the
 * Dispel spell that ends them: "Any and all effects currently affecting
 * the target, that may be dispelled, immediately end. When cast on an
 * ally, their Will Defence is treated as 5 lower."
 *
 * What a dispellable spell leaves behind is marked when it lands:
 *  - its buffs and debuffs (helpers/spell-effects.mjs) carry
 *    `dispellable: true` on their spellEffect flag;
 *  - the statuses it put on (helpers/spell-conditions.mjs) are listed in
 *    the target's DISPELLABLE_FLAG, with the spell and caster.
 * Effects a spell has that the system doesn't apply (Invisibility's
 * concealment, Regen's later healing, Tempest's zone) have nothing to end.
 *
 * Talents:
 *  - Asylum (Bishop): "Enemies take -5 on checks to dispel your white
 *    magick." Checked per effect: the Dispel total must beat Will by 5 more.
 *  - Spell Steal (Spellbreaker): "When you cast Dispel ..., you may
 *    transfer the removed effects to a second creature within 6 squares
 *    and line of sight (must also beat its Will Defence if unwilling)."
 *    An ally is treated as willing.
 */

import { hasTalent } from "./talents.mjs";
import { isNamed } from "./item-keys.mjs";
import { sameSide, enemies, distance } from "./talent-marks.mjs";
import { TIMED_STATUS_FLAG, statusLabel } from "./spell-conditions.mjs";

const SYS = () => game.system.id;
const i18n = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/** On a target: {[statusId]: {spell, school, caster}} for statuses a dispellable spell put on. */
export const DISPELLABLE_FLAG = "dispellableStatuses";
const EFFECT_FLAG = "spellEffect";

/** Whether this spell's effects may be dispelled. */
export function isDispellable(spell) {
  return /\b(?:may|can) be dispelled\b/i.test(spell?.system?.special ?? "");
}

/**
 * Whether the Dispel target counts as the caster's ally (its Will is 5
 * lower). The one place this is decided, so a shared side check can
 * replace it.
 */
export function dispelTargetIsAlly(caster, target) {
  return caster === target || sameSide(caster, target);
}

/** Dispel cast on an ally: their Will Defence is treated as 5 lower. */
export function dispelDefenceShift(caster, target, spell, defence) {
  if (defence !== "will" || !isNamed(spell, "Dispel")) return null;
  return dispelTargetIsAlly(caster, target) ? { value: -5, source: game.i18n.localize("LASTARC.DispelAllyWill") } : null;
}

/** After a dispellable spell lands: remember the statuses it newly put on each target. */
export async function markDispellableStatuses(caster, spell, applied) {
  if (!isDispellable(spell)) return;
  for (const [targetActor, statuses] of applied ?? []) {
    if (!statuses?.length) continue;
    const entry = { spell: spell.name, school: spell.system?.school ?? null, caster: caster.uuid };
    const current = targetActor.getFlag(SYS(), DISPELLABLE_FLAG) ?? {};
    await targetActor.setFlag(SYS(), DISPELLABLE_FLAG, { ...current, ...Object.fromEntries(statuses.map(s => [s, entry])) });
  }
}

/** Every dispellable effect on this actor right now. */
export function dispellableOn(actor) {
  const list = [];
  for (const effect of actor?.effects ?? []) {
    const data = effect.getFlag(SYS(), EFFECT_FLAG);
    if (data?.dispellable) list.push({ kind: "effect", id: effect.id, name: effect.name, spell: data.spell, school: data.school, caster: data.caster });
  }
  for (const [status, data] of Object.entries(actor?.getFlag(SYS(), DISPELLABLE_FLAG) ?? {})) {
    if (actor.statuses?.has(status)) list.push({ kind: "status", status, name: statusLabel(status), spell: data.spell, school: data.school, caster: data.caster });
  }
  return list;
}

/** Asylum: an enemy's check to dispel this effect's white magick takes -5. */
function asylumApplies(item, dispeller) {
  if (item.school !== "white" || !item.caster) return false;
  const source = fromUuidSync(item.caster);
  return !!source && hasTalent(source, "Asylum") && enemies(source, dispeller);
}

/**
 * On the target's owner (LastArcActor#applyDispel): end these effects
 * and statuses, and their timers and marks.
 * @param {Actor} actor
 * @param {{effectIds: string[], statuses: string[]}} data
 */
export async function removeDispelled(actor, { effectIds = [], statuses = [] } = {}) {
  const ids = effectIds.filter(id => actor.effects.has(id));
  if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
  for (const status of statuses) {
    if (actor.statuses?.has(status)) await actor.toggleStatusEffect(status, { active: false });
  }
  if (statuses.length) {
    const marks = { ...(actor.getFlag(SYS(), DISPELLABLE_FLAG) ?? {}) };
    const timed = { ...(actor.getFlag(SYS(), TIMED_STATUS_FLAG) ?? {}) };
    for (const status of statuses) { delete marks[status]; delete timed[status]; }
    await actor.unsetFlag(SYS(), DISPELLABLE_FLAG);
    if (Object.keys(marks).length) await actor.setFlag(SYS(), DISPELLABLE_FLAG, marks);
    await actor.unsetFlag(SYS(), TIMED_STATUS_FLAG);
    if (Object.keys(timed).length) await actor.setFlag(SYS(), TIMED_STATUS_FLAG, timed);
  }
  return true;
}

/**
 * The Dispel spell hit: end every dispellable effect the total beats.
 * @param {object} args
 * @param {Actor} args.caster
 * @param {Token} args.token        The target's token.
 * @param {number} args.castTotal   The Spellcraft total.
 * @param {(actor: Actor, defence: string) => number|null} args.defenceOf
 * @returns {Promise<string[]>} chat notes
 */
export async function dispelTarget({ caster, token, castTotal, defenceOf }) {
  const target = token.actor;
  const name = token.name ?? target.name;
  const will = defenceOf(target, "will");
  const found = dispellableOn(target);
  if (!found.length) return [i18n("LASTARC.DispelNothing", { name: escape(name) })];
  const removed = [];
  const notes = [];
  for (const item of found) {
    const asylum = asylumApplies(item, caster);
    if (asylum && will !== null && castTotal - 5 < will) {
      notes.push(i18n("LASTARC.DispelAsylumKept", { name: escape(name), effect: escape(item.name) }));
      continue;
    }
    removed.push(item);
  }
  if (!removed.length) return notes;
  // Read what Spell Steal would copy before it's gone.
  const copies = removed.map(item => ({
    ...item,
    data: item.kind === "effect" ? target.effects.get(item.id)?.toObject() : null,
    timed: item.kind === "status" ? target.getFlag(SYS(), TIMED_STATUS_FLAG)?.[item.status] ?? null : null
  }));
  await target.applyDispel({
    effectIds: removed.filter(i => i.kind === "effect").map(i => i.id),
    statuses: removed.filter(i => i.kind === "status").map(i => i.status)
  });
  notes.push(i18n("LASTARC.DispelEnded", { name: escape(name), effects: removed.map(i => escape(i.name)).join(", ") }));
  if (hasTalent(caster, "Spell Steal")) notes.push(...await spellSteal({ caster, from: token, copies, castTotal, defenceOf }));
  return notes;
}

/** Spell Steal: pick a second creature within 6 squares and move the removed effects onto it. */
async function spellSteal({ caster, from, copies, castTotal, defenceOf }) {
  const choices = (canvas?.tokens?.placeables ?? []).filter(t => t.actor && t !== from && !t.document.hidden
    && distance(caster, t.actor) <= 6);
  if (!choices.length) return [];
  const options = choices.map(t => `<option value="${t.id}">${escape(t.name)}</option>`).join("");
  let picked = null;
  try {
    picked = await foundry.applications.api.DialogV2.prompt({
      window: { title: "Spell Steal" },
      content: `<p>${escape(i18n("LASTARC.DispelStealPrompt"))}</p><select name="token"><option value="">${escape(i18n("LASTARC.DispelStealNone"))}</option>${options}</select>`,
      ok: { callback: (event, button) => button.form.elements.token.value }
    });
  } catch (err) {
    return [];
  }
  const token = choices.find(t => t.id === picked);
  if (!token) return [];
  const target = token.actor;
  // "Must also beat its Will Defence if unwilling": an ally is willing.
  if (!dispelTargetIsAlly(caster, target)) {
    const will = defenceOf(target, "will");
    if (will === null || castTotal < will) return [i18n("LASTARC.DispelStealResisted", { name: escape(token.name) })];
  }
  await applyCopies(target, copies);
  return [i18n("LASTARC.DispelStolen", { name: escape(token.name), effects: copies.map(c => escape(c.name)).join(", ") })];
}

/** Put copies of removed dispellable effects (see dispelTarget) onto another creature. */
async function applyCopies(target, copies) {
  const statuses = [];
  for (const copy of copies) {
    if (copy.kind === "effect" && copy.data) {
      const flag = copy.data.flags?.[SYS()]?.[EFFECT_FLAG];
      await target.applySpellEffect({ name: copy.data.name, img: copy.data.img, changes: copy.data.changes, flag });
    } else if (copy.kind === "status") {
      if (!target.statuses?.has(copy.status)) await target.toggleStatusEffect(copy.status, { active: true });
      statuses.push(copy.status);
      if (copy.timed) await target.setFlag(SYS(), TIMED_STATUS_FLAG, { ...(target.getFlag(SYS(), TIMED_STATUS_FLAG) ?? {}), [copy.status]: copy.timed });
    }
  }
  if (statuses.length) {
    const marks = target.getFlag(SYS(), DISPELLABLE_FLAG) ?? {};
    const byStatus = Object.fromEntries(copies.filter(c => c.kind === "status").map(c => [c.status, { spell: c.spell, school: c.school, caster: c.caster }]));
    await target.setFlag(SYS(), DISPELLABLE_FLAG, { ...marks, ...byStatus });
  }
}

/**
 * Larceny: end the dispellable effects on `from` that pass `filter` and
 * move them onto `to` for the rest of their duration.
 * @returns {Promise<object[]>} the effects moved
 */
export async function transferDispellable(from, to, filter = () => true) {
  const found = dispellableOn(from).filter(filter);
  if (!found.length) return [];
  const copies = found.map(item => ({
    ...item,
    data: item.kind === "effect" ? from.effects.get(item.id)?.toObject() : null,
    timed: item.kind === "status" ? from.getFlag(SYS(), TIMED_STATUS_FLAG)?.[item.status] ?? null : null
  }));
  await from.applyDispel({
    effectIds: found.filter(i => i.kind === "effect").map(i => i.id),
    statuses: found.filter(i => i.kind === "status").map(i => i.status)
  });
  await applyCopies(to, copies);
  return found;
}
