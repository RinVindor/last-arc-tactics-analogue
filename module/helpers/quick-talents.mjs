/**
 * Small pieces from the untracked-mechanics list:
 *
 *  - Corrode / Mend: spells that target an item. "Should your check beat
 *    the item's break DC, it moves -1 step on the Break Gauge, as well as
 *    an additional step for every 5 points by which your check beat the
 *    DC. This only affects common items (uncommon, rare... at higher
 *    tiers) and may not move the item to the bottom of the Break Gauge."
 *    / "The target item moves +N steps on the Break Gauge ... cannot be
 *    used on items that have been destroyed." The item is picked from the
 *    targeted creature's gear (an attended item), or the caster's own.
 *  - Mana Blade (Spellblade): "Cast red magick through a proficient melee
 *    weapon, adding its attack bonus to the check. Spend two minor actions
 *    to add the weapon's damage dice to such a spell that targets another
 *    creature this turn."
 *  - Ferocious Guardian (Conjurer): "When you occupy an enemy's threatened
 *    area, your elemental may reroll damage dice on attack rolls made
 *    against that enemy, keeping the higher result."
 */

import { hasTalent } from "./talents.mjs";
import { LAST_ARC } from "./config.mjs";
import { getActorToken, findThreateningTokens } from "./threat.mjs";

const SYS = () => game.system.id;
const i18n = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/* -------------------------------------------- */
/*  Corrode / Mend                               */
/* -------------------------------------------- */

const AVAILABILITY_ORDER = Object.keys(LAST_ARC.availability);

/** What an item spell's reached tier does: {kind: "corrode"|"mend", steps?, maxAvailability?}, or null. */
export function itemSpellRule(tier) {
  const label = tier?.label ?? "";
  if (/beat the item's break DC/i.test(label)) {
    const avail = label.match(/items of (\w+) availability or lower/i)?.[1]?.toLowerCase()
      ?? (/only affects common items/i.test(label) ? "common" : null);
    return { kind: "corrode", maxAvailability: avail };
  }
  const mend = label.match(/target item moves \+(\d+) steps? on the Break Gauge/i);
  if (mend) return { kind: "mend", steps: Number(mend[1]) };
  return null;
}

/** Items with a Break Gauge on this actor. */
function gaugedItems(actor) {
  return actor?.items?.filter(i => i.system?.breakGauge && typeof i.system.breakGauge.value === "number") ?? [];
}

/**
 * On the item owner's side (LastArcActor#applyItemGauge): set one item's
 * Break Gauge value.
 */
export async function setItemGauge(actor, itemId, value) {
  const item = actor.items.get(itemId);
  if (!item) return false;
  await item.update({ "system.breakGauge.value": Math.max(0, Math.min(5, value)) });
  return true;
}

/**
 * After Corrode or Mend is cast: pick the item and move its gauge.
 * @returns {Promise<string[]>} chat notes
 */
export async function castOnItem(caster, spell, tier, castTotal) {
  const rule = itemSpellRule(tier);
  if (!rule) return [];
  const token = Array.from(game.user.targets).find(t => t.actor) ?? getActorToken(caster);
  const owner = token?.actor ?? caster;
  let items = gaugedItems(owner);
  if (rule.kind === "mend") items = items.filter(i => i.system.breakGauge.value < 5);
  if (!items.length) return [i18n("LASTARC.ItemSpellNoItems", { name: escape(owner.name) })];
  const options = items.map(i => `<option value="${i.id}">${escape(i.name)} (${i.system.breakGauge.value}/5)</option>`).join("");
  let itemId = null;
  try {
    itemId = await foundry.applications.api.DialogV2.prompt({
      window: { title: spell.name },
      content: `<p>${escape(i18n("LASTARC.ItemSpellPick", { name: owner.name }))}</p><select name="item">${options}</select>`,
      ok: { callback: (event, button) => button.form.elements.item.value }
    });
  } catch (err) {
    return [];
  }
  const item = owner.items.get(itemId);
  if (!item) return [];
  const before = item.system.breakGauge.value;
  let after = before;
  if (rule.kind === "mend") {
    after = Math.max(0, before - rule.steps);
  } else {
    const dc = Number(item.system.breakDC) || 0;
    if (castTotal < dc) return [i18n("LASTARC.ItemSpellResisted", { item: escape(item.name), dc })];
    const avail = item.system.availability ?? "common";
    if (rule.maxAvailability && AVAILABILITY_ORDER.indexOf(avail) > AVAILABILITY_ORDER.indexOf(rule.maxAvailability)) {
      return [i18n("LASTARC.ItemSpellTooRare", { item: escape(item.name) })];
    }
    const steps = 1 + Math.floor((castTotal - dc) / 5);
    // "May not move the item to the bottom of the Break Gauge."
    after = Math.max(before, Math.min(4, before + steps));
  }
  if (after === before) return [i18n("LASTARC.ItemSpellNoChange", { item: escape(item.name) })];
  await owner.applyItemGauge(item.id, after);
  return [i18n("LASTARC.ItemSpellMoved", { item: escape(item.name), before, after })];
}

/* -------------------------------------------- */
/*  Mana Blade                                   */
/* -------------------------------------------- */

/** Mana Blade's weapon for this spell: an equipped melee weapon, for red magick. */
export function manaBladeWeapon(actor, spell) {
  if (spell?.system?.school !== "red" || !hasTalent(actor, "Mana Blade")) return null;
  return actor.items.find(i => i.type === "weapon" && i.system.equipped && !i.system.ranged) ?? null;
}

/** Cast options for Mana Blade. */
export function manaBladeOptions(actor, spell) {
  const weapon = manaBladeWeapon(actor, spell);
  if (!weapon) return [];
  return [
    { key: "manaBlade", label: i18n("LASTARC.ManaBladeOption", { weapon: weapon.name, bonus: manaBladeAttack(weapon) }), checked: true },
    { key: "manaBladeDice", label: i18n("LASTARC.ManaBladeDiceOption", { weapon: weapon.name }), checked: false }
  ];
}

function manaBladeAttack(weapon) {
  return Number(weapon.system.totalAtkBonus ?? weapon.system.attackBonus) || 0;
}

/** The weapon's damage dice terms ("1d8", "2d6 + 1d4"...). */
function weaponDice(weapon) {
  return (String(weapon.system.damage?.formula ?? "").match(/\d+\s*d\s*\d+/gi) ?? []).join(" + ");
}

/**
 * After the cast options: what Mana Blade adds. The two minor actions for
 * the damage dice are spent here.
 * @returns {Promise<{check: number, dice: string, notes: string[]}>}
 */
export async function useManaBlade(actor, spell, extra) {
  const out = { check: 0, dice: "", notes: [] };
  const weapon = manaBladeWeapon(actor, spell);
  if (!weapon || !extra?.manaBlade) return out;
  out.check = manaBladeAttack(weapon);
  out.notes.push(i18n("LASTARC.ManaBladeNote", { weapon: escape(weapon.name), bonus: out.check }));
  if (extra.manaBladeDice) {
    const others = Array.from(game.user.targets).some(t => t.actor && t.actor !== actor);
    const dice = weaponDice(weapon);
    if (!others || !dice) {
      out.notes.push(i18n("LASTARC.ManaBladeNoDice"));
    } else if (await actor.spendAction("minor") && await actor.spendAction("minor")) {
      out.dice = dice;
      out.notes.push(i18n("LASTARC.ManaBladeDice", { dice }));
    } else {
      out.notes.push(i18n("LASTARC.ManaBladeNoMinor"));
    }
  }
  return out;
}

/* -------------------------------------------- */
/*  Ferocious Guardian                           */
/* -------------------------------------------- */

/**
 * Whether this summoned elemental may reroll its damage dice against
 * this target: its summoner has Ferocious Guardian and stands in the
 * target's threatened area.
 */
export function ferociousGuardian(actor, targetActor) {
  const info = actor?.getFlag?.(SYS(), "summoned");
  if (!info?.summonerUuid || info.kind !== "elemental" || !targetActor) return false;
  const summoner = fromUuidSync(info.summonerUuid);
  if (!summoner || !hasTalent(summoner, "Ferocious Guardian")) return false;
  const own = getActorToken(summoner);
  return !!own && findThreateningTokens(own).some(t => t.token.actor === targetActor);
}
