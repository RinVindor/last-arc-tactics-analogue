/**
 * Cursed items (Chapter 7) and the Fell Knight's Cursebearer (Chapter 12).
 *
 * The curses that work on their own:
 *  - Start of turn (in combat): Berserker's Labrys (20%: confused, or a
 *    berserk rage with Berserkergang; ignores immunity), Zombie Mail and
 *    Skull Ring (20% each, added together: zombified; ignores immunity),
 *    Daemon Mail (1d6 unaspected damage). The Bone Shield's lost turn is
 *    in helpers/gear-rules.mjs (cursedTurnLoss).
 *  - The attack roll: Calamity Greatmaul (a natural 15 or less misses),
 *    Blood Sword (a natural 1: a persistent Break Gauge step for the
 *    encounter), Doom Flail (a miss must be rerolled against an ally in
 *    reach, or yourself) and Traitorous Bow (a miss: 20% to reroll it
 *    against the nearest ally in range). The rerolls are left to the
 *    player, who picks the new target; the card says so.
 *  - Damage dealt: Daemon Spear (1d6 unaspected back), Double-Edge (a
 *    quarter of the damage dealt back, unaspected), Gandring (no damage
 *    by the end of a turn you attacked with it: 2d4+5 unaspected),
 *    Tyrfing (killing a creature gives a hero point, then 1d6: on a 6
 *    the ethos shifts toward corrupt evil, which the GM applies), Daemon
 *    Staff (dark damage with it, or a black magick spell while it's
 *    equipped, rerolls 1s until 2+; 1 unaspected damage per reroll).
 *  - Bloodstring Lyre's natural-1 step is in helpers/gear-rules.mjs.
 *
 * Always-on curses (Bone Club and Sacrificial Dagger's -2 dice, Daemon
 * Shield's +1 die taken) aren't "triggered", so Cursebearer doesn't
 * touch them.
 *
 * Cursebearer: "once per encounter; when a cursed item's cursed effect is
 * triggered, the fell knight may choose to negate the effect", one more
 * use at every even level. Each trigger above asks first, on the client
 * resolving it (the GM's at the start of a turn).
 */

import { featureRanks, hasClassFeature } from "./class-features.mjs";
import { talentUsesSpent, spendTalentUse } from "./talents.mjs";
import { itemKey } from "./item-keys.mjs";

const SYS = () => game.system.id;
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/** Cursed items by key, with what sets them off. */
export const CURSED_ITEMS = {
  "berserkers-labrys": "startConfusion",
  "zombie-mail": "startZombify",
  "skull-ring": "startZombify",
  "daemon-mail": "startDamage",
  "calamity-greatmaul": "autoMiss",
  "blood-sword": "natural1Break",
  "doom-flail": "missReroll",
  "traitorous-bow": "missRerollChance",
  "daemon-spear": "damageBack",
  "double-edge": "damageQuarter",
  "gandring": "noDamageTurn",
  "tyrfing": "killHeroPoint",
  "daemon-staff": "rerollOnes"
};

/** The actor's equipped items whose curse is `kind`. */
export function cursedGear(actor, kind) {
  return actor?.items?.filter(i => i.system?.equipped && CURSED_ITEMS[itemKey(i)] === kind) ?? [];
}

/** Whether this item carries the curse `kind`. */
export function hasCurse(item, kind) {
  return !!item && CURSED_ITEMS[itemKey(item)] === kind;
}

function chat(actor, title, notes, rolls = []) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }), rolls,
    content: `<div class="last-arc-attack"><strong>${escape(title)}</strong>${notes.filter(Boolean).map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
  });
}

/* -------------------------------------------- */
/*  Cursebearer                                  */
/* -------------------------------------------- */

/** Cursebearer uses left this encounter, or 0 without the feature. */
export function cursebearerLeft(actor) {
  if (!hasClassFeature(actor, "Cursebearer")) return 0;
  const max = Math.max(1, featureRanks(actor, "Cursebearer"));
  return Math.max(0, max - talentUsesSpent(actor, "cursebearer", "encounter"));
}

/**
 * A cursed effect is about to happen: a fell knight with Cursebearer uses
 * left may negate it. Spends the use and posts a note when they do.
 * @returns {Promise<boolean>} true when the curse is negated
 */
export async function cursebearerNegates(actor, itemName) {
  const left = cursebearerLeft(actor);
  if (left <= 0) return false;
  const max = Math.max(1, featureRanks(actor, "Cursebearer"));
  let ok = false;
  try {
    ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Cursebearer" },
      content: `<p>${i18n("LASTARC.CursebearerAsk", { name: escape(actor.name), item: escape(itemName), left, max })}</p>`
    });
  } catch (err) {
    ok = false;
  }
  if (!ok) return false;
  await spendTalentUse(actor, "cursebearer", "encounter");
  await chat(actor, "Cursebearer", [
    i18n("LASTARC.CursebearerNegated", { name: escape(actor.name), item: escape(itemName) }),
    i18n("LASTARC.TalentUsesLeftEncounter", { left: left - 1, max })
  ]);
  return true;
}

/* -------------------------------------------- */
/*  Start of turn                                */
/* -------------------------------------------- */

/** d% roll: whether it came in at or under `chance`, with the roll. */
async function percent(chance) {
  const roll = await new Roll("1d100").evaluate();
  return { roll, hit: roll.total <= chance };
}

/** Self-inflicted unaspected damage from a curse, with its chat note. */
async function curseDamage(actor, amount, item, rolls = []) {
  if (!(amount > 0)) return;
  const res = await actor.applyDamage(amount, { damageType: null });
  await chat(actor, item.name, [i18n("LASTARC.CurseDamage", { name: escape(actor.name), item: escape(item.name), hp: res?.damageDealt ?? amount })], rolls);
}

/** Start of the wearer's turn in combat (GM side): Labrys, Zombie Mail / Skull Ring, Daemon Mail. */
export async function startOfTurnCurses(actor) {
  if (!actor || !game.combat?.started) return;

  for (const item of cursedGear(actor, "startConfusion")) {
    const { roll, hit } = await percent(20);
    if (!hit) continue;
    if (await cursebearerNegates(actor, item.name)) continue;
    if (hasClassFeature(actor, "Berserkergang")) {
      const { startBerserkRage } = await import("./class-feature-actions.mjs");
      await startBerserkRage(actor);
      await chat(actor, item.name, [i18n("LASTARC.CurseLabrysBerserk", { name: escape(actor.name), roll: roll.total })], [roll]);
    } else {
      // "This ignores immunity."
      if (!actor.statuses?.has("confused")) await actor.toggleStatusEffect("confused", { active: true });
      await chat(actor, item.name, [i18n("LASTARC.CurseLabrysConfused", { name: escape(actor.name), roll: roll.total })], [roll]);
    }
  }

  // Zombie Mail and Skull Ring: "the percentage stacks".
  const zombify = cursedGear(actor, "startZombify");
  if (zombify.length && !actor.statuses?.has("zombified")) {
    const chance = 20 * zombify.length;
    const { roll, hit } = await percent(chance);
    const names = zombify.map(i => i.name).join(", ");
    if (hit && !(await cursebearerNegates(actor, names))) {
      await actor.toggleStatusEffect("zombified", { active: true });
      await chat(actor, names, [i18n("LASTARC.CurseZombified", { name: escape(actor.name), roll: roll.total, chance })], [roll]);
    }
  }

  for (const item of cursedGear(actor, "startDamage")) {
    if (await cursebearerNegates(actor, item.name)) continue;
    const roll = await new Roll("1d6").evaluate();
    await curseDamage(actor, roll.total, item, [roll]);
  }
}

/* -------------------------------------------- */
/*  Attacks                                      */
/* -------------------------------------------- */

/**
 * Calamity Greatmaul: "automatically misses on the result of a natural
 * 15 or less". Turns every hit into a miss unless Cursebearer negates it.
 * @returns {Promise<boolean>} true when the attack now misses
 */
export async function calamityMisses(actor, weapon, natural) {
  if (!hasCurse(weapon, "autoMiss") || !(natural <= 15)) return false;
  if (await cursebearerNegates(actor, weapon.name)) return false;
  await chat(actor, weapon.name, [i18n("LASTARC.CurseCalamity", { natural })]);
  return true;
}

/**
 * After the attack roll: Blood Sword's natural 1, and Doom Flail /
 * Traitorous Bow when the attack missed.
 */
export async function afterCursedAttack(actor, weapon, { natural = null, missed = false } = {}) {
  if (!actor || !weapon) return;
  if (natural === 1 && hasCurse(weapon, "natural1Break") && !(await cursebearerNegates(actor, weapon.name))) {
    const flag = SYS();
    await actor.setFlag(flag, "gearPersistentSteps", (actor.getFlag(flag, "gearPersistentSteps") ?? 0) + 1);
    await actor.update({ "system.breakGauge.value": Math.min(5, (actor.system.breakGauge?.value ?? 0) + 1) });
    await chat(actor, weapon.name, [i18n("LASTARC.GearPersistentBreak", { item: escape(weapon.name), name: escape(actor.name) })]);
  }
  if (!missed) return;
  if (hasCurse(weapon, "missReroll") && !(await cursebearerNegates(actor, weapon.name))) {
    await chat(actor, weapon.name, [i18n("LASTARC.CurseDoomFlail", { name: escape(actor.name) })]);
  }
  if (hasCurse(weapon, "missRerollChance")) {
    const { roll, hit } = await percent(20);
    if (hit && !(await cursebearerNegates(actor, weapon.name))) {
      await chat(actor, weapon.name, [i18n("LASTARC.CurseTraitorousBow", { name: escape(actor.name), roll: roll.total })], [roll]);
    }
  }
}

/** Gandring: an attack with it this turn (cleared at the end of the turn). */
export async function markCursedAttack(actor, weapon) {
  if (hasCurse(weapon, "noDamageTurn")) await actor.setFlag(SYS(), "gandringTurn", { fed: false });
}

/* -------------------------------------------- */
/*  Damage                                       */
/* -------------------------------------------- */

/**
 * Damage dealt with a cursed weapon: Daemon Spear, Double-Edge, Gandring's
 * hunger fed, Tyrfing's kill. Returns chat notes for the damage card.
 */
export async function afterCursedDamage(actor, weapon, target, result) {
  const notes = [];
  if (!actor || !weapon || !(result?.damageDealt > 0) || result.immune) return notes;
  if (hasCurse(weapon, "noDamageTurn") && actor.getFlag(SYS(), "gandringTurn")) await actor.setFlag(SYS(), "gandringTurn", { fed: true });
  if (hasCurse(weapon, "damageBack") && !(await cursebearerNegates(actor, weapon.name))) {
    const roll = await new Roll("1d6").evaluate();
    await curseDamage(actor, roll.total, weapon, [roll]);
  }
  if (hasCurse(weapon, "damageQuarter") && !(await cursebearerNegates(actor, weapon.name))) {
    await curseDamage(actor, Math.floor(result.damageDealt / 4), weapon);
  }
  // Tyrfing: "when you kill a creature with Tyrfing, you immediately gain a hero point".
  if (hasCurse(weapon, "killHeroPoint") && target && result.hpBefore > 0 && result.hpAfter <= 0) {
    notes.push(await tyrfingHeroPoint(actor, weapon));
  }
  return notes.filter(Boolean);
}

/** Tyrfing's hero point, then its curse roll. */
async function tyrfingHeroPoint(actor, weapon) {
  if (actor.type !== "character") return null;
  // A hero point back: an unspent daily one if any was spent, else one for the encounter.
  const used = Number(actor.system.heroPoints?.usedToday) || 0;
  if (used > 0) await actor.update({ "system.heroPoints.usedToday": used - 1 });
  else await actor.setFlag(SYS(), "tempHeroPoints", (Number(actor.getFlag(SYS(), "tempHeroPoints")) || 0) + 1);
  const notes = [i18n("LASTARC.CurseTyrfingHero", { name: escape(actor.name) })];
  const roll = await new Roll("1d6").evaluate();
  if (roll.total === 6 && !(await cursebearerNegates(actor, weapon.name))) notes.push(i18n("LASTARC.CurseTyrfingEthos", { name: escape(actor.name) }));
  else notes.push(i18n("LASTARC.CurseTyrfingSafe", { roll: roll.total }));
  await chat(actor, weapon.name, notes, [roll]);
  return null;
}

/** End of the wielder's turn (GM side): Gandring went hungry. */
export async function endOfTurnCurses(actor) {
  const state = actor?.getFlag(SYS(), "gandringTurn");
  if (!state) return;
  await actor.unsetFlag(SYS(), "gandringTurn");
  if (state.fed) return;
  const item = cursedGear(actor, "noDamageTurn")[0];
  if (!item || await cursebearerNegates(actor, item.name)) return;
  const roll = await new Roll("2d4 + 5").evaluate();
  await curseDamage(actor, roll.total, item, [roll]);
}

/* -------------------------------------------- */
/*  Daemon Staff                                 */
/* -------------------------------------------- */

/**
 * Daemon Staff: whether its reroll applies to this damage — dark damage
 * dealt with the staff itself, or by a black magick spell while it's
 * equipped. Returns the staff, or null.
 */
export function daemonStaffFor(actor, { weapon = null, spell = null, damageType = null } = {}) {
  if (damageType !== "dark") return null;
  if (weapon) return hasCurse(weapon, "rerollOnes") ? weapon : null;
  if (spell?.system?.school === "black") return cursedGear(actor, "rerollOnes")[0] ?? null;
  return null;
}

/** "Reroll all results of 1, until the result of a 2 or higher": Foundry's rr1 on every die term. */
export function rerollOnesFormula(formula) {
  return formula.replace(/(\d+\s*d\s*\d+)/gi, "$1rr1");
}

/** The staff's curse: 1 unaspected damage per reroll made. */
export async function daemonStaffBacklash(actor, staff, roll) {
  const rerolls = (roll?.dice ?? []).flatMap(d => d.results ?? []).filter(r => r.rerolled).length;
  if (!rerolls || await cursebearerNegates(actor, staff.name)) return;
  await curseDamage(actor, rerolls, staff);
}
