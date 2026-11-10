/**
 * Experience and levelling up (Chapter 3, p.35-55; Chapter 14, p.241).
 *
 * XP to reach a character level: 1,000 at 2nd, 3,000 at 3rd, 6,000 at
 * 4th... 190,000 at 20th, so level n needs 500 x n x (n - 1).
 *
 * Level Up (the sheet's button, once the XP is there): pick which class
 * to advance. The class item's level goes up by 1, and HP, MP, defences,
 * skills and class features follow from it as they already do. The chat
 * card lists what the player picks by hand at that level: a talent at an
 * odd class level, a class bonus technick at an even one, a bonus
 * technick at an odd character level, and two attribute increases at
 * 4th, 8th, 12th, 16th and 20th. A new class (multiclassing) is added by
 * dropping its Class item on the sheet.
 *
 * Award XP (the GM, when a combat ends): "200 multiplied by the total CR
 * of the creatures or traps", divided among the party. The dialog adds
 * up the defeated enemies' XP (an NPC's XP Reward, or 200 x CR) and
 * splits it between the player characters in the fight.
 */

export const MAX_LEVEL = 20;

import { sideOf, SIDE } from "./sides.mjs";

const i18n = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const escape = (s) => foundry.utils.escapeHTML?.(String(s ?? "")) ?? String(s ?? "");

/** Total XP needed to reach a character level. */
export function xpForLevel(level) {
  const n = Math.max(1, Math.min(MAX_LEVEL, Number(level) || 1));
  return 500 * n * (n - 1);
}

/** The character's XP progress: {level, xp, next (null at 20th), ready}. */
export function xpProgress(actor) {
  const level = actor?.system?.details?.level ?? 1;
  const xp = actor?.system?.details?.xp ?? 0;
  const next = level >= MAX_LEVEL ? null : xpForLevel(level + 1);
  return { level, xp, next, ready: next !== null && xp >= next };
}

/** What a new class level and character level bring, as lines for the chat card. */
export function levelUpGains(characterLevel, classLevel) {
  const gains = [i18n("LASTARC.LevelUpGainHpMp"), i18n("LASTARC.LevelUpGainDefences")];
  if (characterLevel % 2 === 0) gains.push(i18n("LASTARC.LevelUpGainSkills"));
  if (classLevel % 2 === 1) gains.push(i18n("LASTARC.LevelUpGainTalent"));
  else gains.push(i18n("LASTARC.LevelUpGainClassTechnick"));
  if (characterLevel % 2 === 1) gains.push(i18n("LASTARC.LevelUpGainBonusTechnick"));
  if (characterLevel % 4 === 0) gains.push(i18n("LASTARC.LevelUpGainAttributes"));
  return gains;
}

/** The sheet's Level Up button. */
export async function levelUp(actor) {
  if (!actor?.isOwner || actor.type !== "character") return null;
  const progress = xpProgress(actor);
  if (!progress.ready) {
    ui.notifications?.warn(i18n("LASTARC.LevelUpNotYet", { name: actor.name, next: progress.next ?? "-" }));
    return null;
  }
  const classes = actor.items.filter(i => ["class", "advancedClass"].includes(i.type));
  if (!classes.length) {
    ui.notifications?.warn(i18n("LASTARC.LevelUpNoClass", { name: actor.name }));
    return null;
  }
  let chosen = classes[0];
  if (classes.length > 1) {
    let choice;
    try {
      choice = await foundry.applications.api.DialogV2.wait({
        window: { title: i18n("LASTARC.LevelUp") },
        content: `<p>${i18n("LASTARC.LevelUpChoose")}</p>`,
        rejectClose: false,
        buttons: classes.map((c, idx) => ({ action: c.id, label: `${c.name} ${c.system.level ?? 1} → ${(c.system.level ?? 1) + 1}`, default: idx === 0 }))
      });
    } catch (err) { return null; }
    if (!choice) return null;
    chosen = classes.find(c => c.id === choice) ?? chosen;
  } else {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: i18n("LASTARC.LevelUp") },
      content: `<p>${i18n("LASTARC.LevelUpConfirm", { name: escape(actor.name), cls: escape(chosen.name), level: (chosen.system.level ?? 1) + 1 })}</p>`
    }).catch(() => false);
    if (!ok) return null;
  }
  const classLevel = (chosen.system.level ?? 1) + 1;
  await chosen.update({ "system.level": classLevel });
  const characterLevel = actor.system.details.level;
  const gains = levelUpGains(characterLevel, classLevel);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${i18n("LASTARC.LevelUpTitle", { name: escape(actor.name), level: characterLevel })}</strong>`
      + `<div class="attack-note">${i18n("LASTARC.LevelUpClass", { cls: escape(chosen.name), level: classLevel })}</div>`
      + `<ul>${gains.map(g => `<li>${g}</li>`).join("")}</ul></div>`
  });
  return { item: chosen, classLevel, characterLevel };
}

/** XP a defeated creature is worth: its XP Reward, or 200 x its CR. */
export function creatureXp(actor) {
  const reward = Number(actor?.system?.npc?.xpReward) || 0;
  if (reward > 0) return reward;
  const cr = String(actor?.system?.npc?.cr ?? "").trim();
  if (!cr) return 0;
  const frac = cr.match(/^(\d+)\s*\/\s*(\d+)$/);
  const value = frac ? Number(frac[1]) / Number(frac[2]) : Number(cr);
  return Number.isFinite(value) ? Math.round(200 * value) : 0;
}

function isDefeated(combatant) {
  const defeatedId = CONFIG.specialStatusEffects?.DEFEATED ?? "dead";
  const actor = combatant.actor;
  return !!combatant.defeated || !!actor?.statuses?.has(defeatedId)
    || !!actor?.statuses?.has("unconscious") || (actor?.system?.resources?.hp?.value ?? 1) <= 0;
}

/**
 * The GM's Award XP dialog for a finished combat: the defeated hostile
 * creatures' XP, split between the player characters who took part.
 */
export async function awardCombatXp(combat) {
  if (!game.user.isGM || !combat) return null;
  // Foes: the Hostile side, Secret tokens on it included (helpers/sides.mjs).
  const foes = combat.combatants.filter(c => c.actor && c.actor.type !== "character" && c.token && sideOf(c.token) === SIDE.HOSTILE && isDefeated(c));
  const party = [...new Set(combat.combatants.map(c => c.actor)
    .filter(a => a?.type === "character" && a.hasPlayerOwner))];
  const total = foes.reduce((sum, c) => sum + creatureXp(c.actor), 0);
  if (!party.length || !total) return null;
  return awardXpDialog(party, total, foes.map(c => c.name));
}

/** Ask the GM to confirm an XP award, then share it out. */
export async function awardXpDialog(actors, total, sources = []) {
  const content = `<p>${i18n("LASTARC.AwardXpPrompt", { names: escape(actors.map(a => a.name).join(", ")) })}</p>`
    + (sources.length ? `<p class="hint">${escape(sources.join(", "))}</p>` : "")
    + `<div class="form-group"><label>${i18n("LASTARC.AwardXpTotal")}</label><input type="number" name="total" value="${total}" min="0"></div>`;
  let result;
  try {
    result = await foundry.applications.api.DialogV2.prompt({
      window: { title: i18n("LASTARC.AwardXp") },
      content,
      rejectClose: false,
      ok: { label: i18n("LASTARC.AwardXp"), callback: (event, button) => Number(button.form.elements.total.value) || 0 }
    });
  } catch (err) { return null; }
  if (!result) return null;
  return awardXp(actors, result);
}

/** Share XP equally (rounded down) and post who can level up. */
export async function awardXp(actors, total) {
  const share = Math.floor(total / Math.max(1, actors.length));
  if (share <= 0) return null;
  const lines = [];
  for (const actor of actors) {
    await actor.update({ "system.details.xp": (actor.system.details.xp ?? 0) + share });
    const ready = xpProgress(actor).ready;
    lines.push(`<li>${i18n(ready ? "LASTARC.AwardXpLineReady" : "LASTARC.AwardXpLine", { name: escape(actor.name), xp: share })}</li>`);
  }
  await ChatMessage.create({
    content: `<div class="last-arc-attack"><strong>${i18n("LASTARC.AwardXpTitle", { total })}</strong><ul>${lines.join("")}</ul></div>`
  });
  return share;
}
