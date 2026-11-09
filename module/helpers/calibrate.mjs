/**
 * Calibrate an actor to a printed stat block (NPC Codex, Bestiary).
 *
 * Every number on a sheet is derived live from attributes, level, class,
 * race, equipped gear and technicks, so a stat block can't just be
 * written in. Instead, a content macro creates the actor with all its
 * items, then calls this with the book's printed numbers. It reads the
 * actor's derived totals and puts the difference into each matching
 * misc field, so the sheet lands on the printed number while every
 * live bonus (a Break Gauge penalty, a status, an item swap) still
 * applies on top.
 *
 * Runs after creation rather than precomputing deltas offline, so it
 * stays correct when the derivation formulas change.
 *
 * Exposed as game.lastArc.calibrateToPrinted(actor, printed).
 */

import { LAST_ARC } from "./config.mjs";
import { effectiveHandedness } from "./weapon-size.mjs";

/**
 * @param {Actor} actor
 * @param {object} printed
 * @param {number} [printed.hp]
 * @param {number} [printed.mp]
 * @param {{reflex?: number, fortitude?: number, will?: number}} [printed.defences]
 * @param {number} [printed.threshold]
 * @param {number} [printed.dr]
 * @param {Object<string, number>} [printed.skills]        Skill key -> printed total.
 * @param {Object<string, number>} [printed.weaponSkills]  Weapon Skill key -> printed total.
 * @param {number[]} [printed.skillFields]  Printed totals for system.skillFields, by index.
 * @param {{weapon: string, flat: number}} [printed.damage] A printed melee attack's flat damage bonus, read against that weapon.
 * @returns {Promise<{changes: object, notes: string[]}>}
 */
export async function calibrateToPrinted(actor, printed = {}) {
  const sys = actor.system;
  const update = {};
  const notes = [];
  const delta = (want, have) => (typeof want === "number" && typeof have === "number") ? want - have : 0;

  if (typeof printed.hp === "number") {
    update["system.resources.hp.miscMax"] = (sys.resources.hp.miscMax ?? 0) + delta(printed.hp, sys.resources.hp.max);
    update["system.resources.hp.value"] = printed.hp;
  }
  if (typeof printed.mp === "number") {
    update["system.resources.mp.miscMax"] = (sys.resources.mp.miscMax ?? 0) + delta(printed.mp, sys.resources.mp.max);
    update["system.resources.mp.value"] = printed.mp;
  }

  // Break Threshold is built on Fortitude, so its expected total after
  // calibration moves with Fortitude's own correction.
  let fortitudeShift = 0;
  for (const key of Object.keys(LAST_ARC.defences)) {
    const want = printed.defences?.[key];
    if (typeof want !== "number") continue;
    const d = delta(want, sys.defences[key].total);
    if (key === "fortitude") fortitudeShift = d;
    update[`system.defences.${key}.misc`] = (sys.defences[key].misc ?? 0) + d;
  }
  if (typeof printed.threshold === "number") {
    const expected = (sys.breakThreshold.total ?? 0) + fortitudeShift;
    update["system.breakThreshold.misc"] = (sys.breakThreshold.misc ?? 0) + delta(printed.threshold, expected);
  }

  if (typeof printed.dr === "number") {
    const misc = (sys.damageReduction.misc ?? 0) + delta(printed.dr, sys.damageReduction.total);
    // DR misc can't go negative; a printed DR below what the gear gives is left for the GM.
    if (misc < 0) notes.push(`DR: printed ${printed.dr}, gear gives ${sys.damageReduction.total}; left as is.`);
    update["system.damageReduction.misc"] = Math.max(0, misc);
  }

  for (const [key, want] of Object.entries(printed.skills ?? {})) {
    if (!sys.skills[key]) continue;
    update[`system.skills.${key}.misc`] = (sys.skills[key].misc ?? 0) + delta(want, sys.skills[key].total);
  }
  // Lore fields / Perform categories, by their index in system.skillFields.
  if (Array.isArray(printed.skillFields) && printed.skillFields.length) {
    const fields = foundry.utils.deepClone(actor.system.toObject().skillFields ?? []);
    printed.skillFields.forEach((want, i) => {
      const have = sys.skillFieldTotals?.[i]?.total;
      if (fields[i] && typeof want === "number" && typeof have === "number") fields[i].misc = (fields[i].misc ?? 0) + (want - have);
    });
    update["system.skillFields"] = fields;
  }

  for (const [key, want] of Object.entries(printed.weaponSkills ?? {})) {
    if (!sys.weaponSkills[key]) continue;
    update[`system.weaponSkills.${key}.misc`] = (sys.weaponSkills[key].misc ?? 0) + delta(want, sys.weaponSkills[key].total);
  }

  // Flat damage: a melee weapon adds the actor's damage bonus, its own
  // bonus, and the attack attribute's modifier (doubled two-handed) —
  // see dice.mjs#rollWeaponDamage.
  if (printed.damage?.weapon && typeof printed.damage.flat === "number") {
    // Names compare with curly apostrophes made straight ("Knight’s Lance").
    const key = (s) => String(s).replace(/[‘’]/g, "'").trim().toLowerCase();
    const weapon = actor.items.find(i => i.type === "weapon" && key(i.name) === key(printed.damage.weapon));
    if (weapon) {
      const w = weapon.system;
      let attrMod = w.ranged ? 0 : (sys.attributes[w.attackAttribute]?.mod ?? 0);
      if (!w.ranged && effectiveHandedness(weapon, actor) === "two") attrMod *= 2;
      const flat = (sys.damageBonus ?? 0) + (w.totalDamageBonus ?? w.materialDamageBonus ?? 0) + attrMod;
      update["system.damageBonusMisc"] = (sys.damageBonusMisc ?? 0) + delta(printed.damage.flat, flat);
    } else {
      notes.push(`Damage: weapon "${printed.damage.weapon}" not on the actor; damage bonus not calibrated.`);
    }
  }

  if (Object.keys(update).length) await actor.update(update);
  return { changes: update, notes };
}
