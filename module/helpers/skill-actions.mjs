/**
 * Skill actions (Chapter 5) that were only reference cards before:
 *
 *  - Feint (Deception): "As a primary action, make a Deception check
 *    against a target within your reach. If the target's opposed
 *    Perception check fails to beat your Deception check, the target is
 *    treated as flat-footed against the next attack you make against them
 *    before the end of your next turn. You suffer a -5 penalty against
 *    non-humanoid targets." Avoid Feint (Perception) is the target's
 *    opposed roll, made for it.
 *    - Battuta (Sabreur): with a sword or knife on the 1-handed or Light
 *      skill, feint with two minor actions instead of a primary action.
 *    - Ruse (Purloiner): once per encounter after a successful feint,
 *      +5 Ref against that target and it deals half damage to you, until
 *      the start of your next turn or until you roll against it.
 *    - Trompement (Sabreur): once per encounter after a successful
 *      feint, counterattack the same target (offered at once).
 *  - Kip Up (Acrobatics, trained): stand up as a minor action with a
 *    DC 15 check.
 *  - Escape Bonds (Acrobatics): a net (DC 15, all-out action), rope or
 *    chain (DC 20, 1 minute) or manacles (DC 25, 1 minute). Trained: +10
 *    DC for a primary action (net) or 5 turns (the rest).
 *  - First Aid (Medicine, medical kit): all-out action, DC 15 (25 as a
 *    primary action, +5 on yourself). Heals 2x your level, +2 per 5 over
 *    the DC (max +10), and ends wound conditions (Injuries). A failure
 *    deals damage equal to the patient's Break Threshold; at 0 HP they
 *    die. Once per day per patient.
 *    - Lay on Hands (Cleric): Spellcraft in place of Medicine, no kit.
 *    - Divine Caress (Cleric): reroll the Spellcraft check made to lay on
 *      hands, keeping the second; a failure deals no damage.
 *    - Devotion (Cleric): Lay on Hands may give first aid one more time
 *      per day to each patient.
 *  - Intensive Care (Medicine): 8 hours, DC 20 (+5 per extra patient),
 *    removes persistent conditions; once per 24 hours; not on yourself.
 *  - Treat Status (Medicine, medical kit): 8 hours, DC 20 (+5 per extra
 *    patient), clears every status that isn't a curse.
 *  - Increase Speed (Ride, trained): helpers/movement-talents.mjs.
 *  - Pickpocket (Stealth): helpers/pickpocket.mjs.
 * Treat Poison already has its own button on each poison effect.
 */

import { hasTalent, talentUsesSpent, spendTalentUse } from "./talents.mjs";
import { hasFeature } from "./gear-rules.mjs";
import { hasItemNamed } from "./item-keys.mjs";
import { getActorToken, squaresBetween, threatReach } from "./threat.mjs";
import { skillSwap } from "./combat-talents.mjs";
import { killOutright } from "./combat-assist.mjs";
import { INJURY_FLAG } from "./injuries.mjs";
import { clearPersistentKnockout } from "./unconscious.mjs";
import { talentCounterattack } from "./counterattacks.mjs";
import { rollD20Contested, postD20Roll } from "../dice/core.mjs";
import { LAST_ARC } from "./config.mjs";
import { increaseSpeed } from "./movement-talents.mjs";
import { pickpocket } from "./pickpocket.mjs";
import { sneak, search, createDiversion } from "./stealth.mjs";

const SYS = () => game.system.id;
const i18n = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/** On a feinted creature: [{by: feinter uuid, starts: feinter turn starts since}]. */
export const FEINT_FLAG = "feintedBy";
/** On a feinter using Ruse: {target: uuid}. */
export const RUSE_FLAG = "ruse";
/** On a patient: [{time: worldTime, by: healer uuid}] first aid received. */
const FIRST_AID_FLAG = "firstAidLog";
/** On a patient: the worldTime intensive care last ended. */
const INTENSIVE_FLAG = "intensiveCareAt";
const DAY = 86400;

const CURSE_STATUS = /^cursed/;

function targetToken() {
  return Array.from(game.user.targets).find(t => t.actor) ?? null;
}

async function confirm(title, text) {
  try {
    return await foundry.applications.api.DialogV2.confirm({ window: { title }, content: `<p>${escape(text)}</p>` });
  } catch (err) {
    return false;
  }
}

async function choose(title, text, options) {
  const html = options.map(o => `<option value="${o.value}">${escape(o.label)}</option>`).join("");
  try {
    return await foundry.applications.api.DialogV2.prompt({
      window: { title },
      content: `<p>${escape(text)}</p><select name="pick">${html}</select>`,
      ok: { callback: (event, button) => button.form.elements.pick.value }
    });
  } catch (err) {
    return null;
  }
}

function skillTotal(actor, key) {
  return Number(actor.system.skills?.[key]?.total) || 0;
}

/** Roll d20 + total and post it. */
async function rollCheck(actor, total, flavor) {
  const roll = await rollD20Contested("1d20 + @total", { total }, actor, { zodiac: true });
  await postD20Roll(roll, { actor, flavor });
  return roll;
}

function card(title, lines) {
  return `<div class="last-arc-attack"><strong>${escape(title)}</strong>${lines.filter(Boolean).map(l => `<div class="attack-note">${l}</div>`).join("")}</div>`;
}

async function chat(actor, title, lines) {
  return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: card(title, lines) });
}

async function spend(actor, category, name) {
  if (await actor.spendAction(category)) return true;
  ui.notifications?.warn(i18n("LASTARC.NoActionAvailable", { name, category: i18n(LAST_ARC.actionCategories[category] ?? category) }));
  return false;
}

/* -------------------------------------------- */
/*  Feint                                        */
/* -------------------------------------------- */

/** A sword or knife on the 1-handed or Light skill, in hand. */
function wieldsSwordOrKnife(actor) {
  return actor.items.some(i => i.type === "weapon" && i.system.equipped
    && ["swords", "knives"].includes(i.system.category) && ["oneHanded", "lightWeapon"].includes(i.system.skill));
}

const isHumanoid = (actor) => ["character", "npc"].includes(actor?.type);

/** The Feint action, start to finish (spends its own actions). */
export async function feint(actor, name = "Feint") {
  const token = targetToken();
  if (!token || token.actor === actor) { ui.notifications?.warn(i18n("LASTARC.SkillActNeedTarget", { action: name })); return false; }
  const own = getActorToken(actor);
  if (own && squaresBetween(own, token) > Math.max(1, threatReach(own))) {
    ui.notifications?.warn(i18n("LASTARC.SkillActOutOfReach", { name: token.name }));
    return false;
  }
  const battuta = hasFeature(actor, "Battuta") && wieldsSwordOrKnife(actor);
  if (battuta) {
    // Two minor actions: the second is paid from the secondary (or primary) slot.
    if (!(await spend(actor, "minor", name)) || !(await spend(actor, "minor", name))) return false;
  } else if (!(await spend(actor, "primary", name))) return false;

  const target = token.actor;
  const penalty = isHumanoid(target) ? 0 : -5;
  const deception = await rollD20Contested("1d20 + @total + @penalty", { total: skillTotal(actor, "deception"), penalty }, actor, { zodiac: true });
  const perception = await new Roll("1d20 + @total", { total: skillTotal(target, "perception") }).evaluate();
  const success = perception.total < deception.total;
  const lines = [
    i18n("LASTARC.FeintVs", { name: escape(token.name), perception: perception.total }),
    battuta ? i18n("LASTARC.FeintBattuta") : null,
    penalty ? i18n("LASTARC.FeintNonHumanoid") : null,
    `<span class="attack-outcome outcome-${success ? "hit" : "miss"}">${i18n(success ? "LASTARC.FeintSuccess" : "LASTARC.FeintFailed", { name: escape(token.name) })}</span>`
  ];
  await postD20Roll(deception, { actor, flavor: card(name, lines) });
  if (!success) return true;

  const list = (target.getFlag(SYS(), FEINT_FLAG) ?? []).filter(f => f.by !== actor.uuid);
  await target.setFlag(SYS(), FEINT_FLAG, [...list, { by: actor.uuid, starts: 0 }]);

  // Ruse: +5 Ref against the target, and it deals half damage to you.
  if (hasTalent(actor, "Ruse") && talentUsesSpent(actor, "ruse", "encounter") < 1
      && await confirm("Ruse", i18n("LASTARC.FeintRusePrompt", { name: token.name }))) {
    await spendTalentUse(actor, "ruse", "encounter");
    await actor.setFlag(SYS(), RUSE_FLAG, { target: target.uuid });
    await chat(actor, "Ruse", [i18n("LASTARC.FeintRuse", { name: escape(actor.name), target: escape(token.name) })]);
  }
  // Trompement: counterattack the same target.
  if (hasTalent(actor, "Trompement") && talentUsesSpent(actor, "trompement", "encounter") < 1
      && await confirm("Trompement", i18n("LASTARC.TrompementConfirm", { name: token.name }))) {
    await talentCounterattack(actor, token, { talent: "Trompement", sourceKind: "swordKnife", talentUse: { key: "trompement", per: "encounter", talent: "Trompement" } });
  }
  return true;
}

/**
 * An attack by `attacker` on `target`: the feint's flat-footed Ref (the
 * target loses its positive Agi to Ref), and Ruse's +5 Ref when the Ruse
 * target attacks the feinter. Read only; see afterAttackFeint.
 * @returns {{value: number, notes: string[]}}
 */
export function feintDefenceShift(attacker, target) {
  const out = { value: 0, notes: [] };
  if (!attacker || !target) return out;
  if ((target.getFlag(SYS(), FEINT_FLAG) ?? []).some(f => f.by === attacker.uuid)) {
    const agi = Math.max(0, Number(target.system.defences?.reflex?.attrMod) || 0);
    if (agi) { out.value -= agi; out.notes.push(i18n("LASTARC.FeintFlatFooted", { name: escape(target.name), value: agi })); }
  }
  if (target.getFlag(SYS(), RUSE_FLAG)?.target === attacker.uuid) {
    out.value += 5;
    out.notes.push(i18n("LASTARC.FeintRuseDefence", { name: escape(target.name) }));
  }
  return out;
}

/** After the attack: the feint is used up, and attacking the Ruse target ends Ruse. */
export async function afterAttackFeint(attacker, target) {
  if (!attacker || !target) return;
  const list = target.getFlag(SYS(), FEINT_FLAG) ?? [];
  if (list.some(f => f.by === attacker.uuid)) {
    const rest = list.filter(f => f.by !== attacker.uuid);
    if (rest.length) await target.setFlag(SYS(), FEINT_FLAG, rest);
    else await target.unsetFlag(SYS(), FEINT_FLAG);
  }
  if (attacker.getFlag(SYS(), RUSE_FLAG)?.target === target.uuid) await attacker.unsetFlag(SYS(), RUSE_FLAG);
}

/** Ruse: the target deals half damage to the feinter. */
export function ruseHalvesDamage(attacker, target) {
  return !!attacker && target?.getFlag?.(SYS(), RUSE_FLAG)?.target === attacker.uuid;
}

/**
 * Start of a creature's turn: its Ruse ends, and its feints count down
 * (one lasts "before the end of your next turn").
 */
export async function startOfTurnFeints(actor) {
  if (actor.getFlag(SYS(), RUSE_FLAG)) await actor.unsetFlag(SYS(), RUSE_FLAG);
  for (const token of canvas?.tokens?.placeables ?? []) {
    const target = token.actor;
    const list = target?.getFlag(SYS(), FEINT_FLAG);
    if (!list?.some(f => f.by === actor.uuid)) continue;
    const next = list.map(f => (f.by === actor.uuid ? { ...f, starts: f.starts + 1 } : f)).filter(f => f.starts < 2);
    await target.unsetFlag(SYS(), FEINT_FLAG);
    if (next.length) await target.setFlag(SYS(), FEINT_FLAG, next);
  }
}

/* -------------------------------------------- */
/*  Standing up: Kip Up                          */
/* -------------------------------------------- */

/** Standing Up, or Kip Up when trained in Acrobatics (spends its own action). */
export async function standUp(actor, name = "Standing Up") {
  const kip = !!actor.system.skills?.acrobatics?.trained
    && await confirm("Kip Up", i18n("LASTARC.KipUpPrompt"));
  if (!(await spend(actor, kip ? "minor" : "secondary", name))) return false;
  let stood = true;
  if (kip) {
    const roll = await rollCheck(actor, skillTotal(actor, "acrobatics"), card("Kip Up", [i18n("LASTARC.CheckVsDC", { dc: 15 })]));
    stood = roll.total >= 15;
  }
  if (stood && actor.statuses?.has("prone")) await actor.toggleStatusEffect("prone", { active: false });
  await chat(actor, kip ? "Kip Up" : name, [i18n(stood ? "LASTARC.StandUpDone" : "LASTARC.KipUpFailed", { name: escape(actor.name) })]);
  return true;
}

/* -------------------------------------------- */
/*  Escape Bonds                                 */
/* -------------------------------------------- */

const RESTRAINTS = { net: 15, rope: 20, manacles: 25 };

/** Escape Bonds (spends its own action, for a net). */
export async function escapeBonds(actor, name = "Escape Bonds") {
  const kind = await choose(name, i18n("LASTARC.EscapeBondsPrompt"), Object.keys(RESTRAINTS).map(k => ({ value: k, label: i18n(`LASTARC.EscapeBonds_${k}`) })));
  if (!kind) return false;
  const trained = !!actor.system.skills?.acrobatics?.trained;
  const quick = trained && await confirm(name, i18n(kind === "net" ? "LASTARC.EscapeBondsQuickNet" : "LASTARC.EscapeBondsQuickRope"));
  const dc = RESTRAINTS[kind] + (quick ? 10 : 0);
  if (kind === "net" && !(await spend(actor, quick ? "primary" : "allOut", name))) return false;
  const time = kind === "net" ? null : i18n(quick ? "LASTARC.EscapeBondsFiveTurns" : "LASTARC.EscapeBondsMinute");
  const roll = await rollCheck(actor, skillTotal(actor, "acrobatics"), card(name, [i18n(`LASTARC.EscapeBonds_${kind}`), i18n("LASTARC.CheckVsDC", { dc }), time]));
  const freed = roll.total >= dc;
  if (freed && actor.statuses?.has("helpless")) await actor.toggleStatusEffect("helpless", { active: false });
  await chat(actor, name, [i18n(freed ? "LASTARC.EscapeBondsFree" : "LASTARC.EscapeBondsStuck", { name: escape(actor.name) })]);
  return true;
}

/* -------------------------------------------- */
/*  Medicine: First Aid, Intensive Care, Treat Status */
/* -------------------------------------------- */

/** The healer's Medicine total, or Spellcraft with Lay on Hands (if higher). */
function medicineCheck(actor) {
  const swap = skillSwap(actor, "medicine");
  const layOnHands = !!swap && swap.talent === "Lay on Hands";
  return { total: swap?.total ?? skillTotal(actor, "medicine"), layOnHands };
}

const hasKit = (actor) => hasItemNamed(actor, ["gear", "equipment", "tool", "consumable"], "Medical Kit")
  || actor.items.some(i => /medical kit/i.test(i.name));

/** Patients the healer picks: the targets, or the healer alone. */
function patients(actor) {
  const list = Array.from(game.user.targets).filter(t => t.actor);
  if (list.length) return list;
  const own = getActorToken(actor);
  return own ? [own] : [];
}

/** First Aid (spends its own action). */
export async function firstAid(actor, name = "First Aid") {
  const token = targetToken() ?? getActorToken(actor);
  const patient = token?.actor;
  if (!patient) { ui.notifications?.warn(i18n("LASTARC.SkillActNeedTarget", { action: name })); return false; }
  const check = medicineCheck(actor);
  if (!check.layOnHands && !hasKit(actor)) { ui.notifications?.warn(i18n("LASTARC.MedicalKitNeeded", { name: actor.name, action: name })); return false; }
  // Once per day per patient (Devotion: twice from Lay on Hands).
  const now = Number(game.time?.worldTime) || 0;
  const log = (patient.getFlag(SYS(), FIRST_AID_FLAG) ?? []).filter(e => now - (Number(e.time) || 0) < DAY);
  const limit = (check.layOnHands && hasTalent(actor, "Devotion")) ? 2 : 1;
  if (log.length >= limit) { ui.notifications?.warn(i18n("LASTARC.FirstAidToday", { name: patient.name })); return false; }
  const own = getActorToken(actor);
  if (own && token !== own && squaresBetween(own, token) > 1) { ui.notifications?.warn(i18n("LASTARC.SkillActNotAdjacent", { name: token.name })); return false; }

  const fast = !!game.combat?.started && await confirm(name, i18n("LASTARC.FirstAidPrimaryPrompt"));
  if (!(await spend(actor, fast ? "primary" : "allOut", name))) return false;
  const self = patient === actor;
  const dc = (fast ? 25 : 15) + (self ? 5 : 0);
  const label = check.layOnHands ? "Lay on Hands" : name;
  let roll = await rollCheck(actor, check.total, card(label, [i18n("LASTARC.FirstAidOn", { name: escape(token.name) }), i18n("LASTARC.CheckVsDC", { dc })]));
  // Divine Caress: reroll a failed lay on hands, keeping the second.
  const caress = check.layOnHands && hasTalent(actor, "Divine Caress");
  if (caress && roll.total < dc && await confirm("Divine Caress", i18n("LASTARC.DivineCaressPrompt", { total: roll.total, dc }))) {
    roll = await rollCheck(actor, check.total, card("Divine Caress", [i18n("LASTARC.CheckVsDC", { dc })]));
  }
  await patient.setFlag(SYS(), FIRST_AID_FLAG, [...log, { time: now, by: actor.uuid }]);
  const lines = [];
  if (roll.total >= dc) {
    const level = Number(actor.system.details?.level) || 1;
    const extra = Math.min(10, Math.floor((roll.total - dc) / 5) * 2);
    const healed = await patient.applyHealing(level * 2 + extra);
    lines.push(i18n("LASTARC.FirstAidHealed", { name: escape(token.name), hp: healed?.hpHealed ?? level * 2 + extra }));
    const wounds = patient.effects.filter(e => e.getFlag(SYS(), INJURY_FLAG) === "injury").map(e => e.id);
    if (wounds.length && patient.isOwner) {
      await patient.deleteEmbeddedDocuments("ActiveEffect", wounds);
      lines.push(i18n("LASTARC.FirstAidWounds", { name: escape(token.name), count: wounds.length }));
    } else if (wounds.length) {
      lines.push(i18n("LASTARC.FirstAidWoundsManual", { name: escape(token.name) }));
    }
  } else if (caress) {
    lines.push(i18n("LASTARC.FirstAidCaress", { name: escape(token.name) }));
  } else {
    const threshold = Number(patient.system.breakThreshold?.total ?? patient.system.breakThreshold?.value ?? patient.system.breakThreshold) || 0;
    const result = await patient.applyDamage(threshold, { damageType: null });
    lines.push(i18n("LASTARC.FirstAidHurt", { name: escape(token.name), dealt: result?.damageDealt ?? threshold }));
    if ((patient.system.resources?.hp?.value ?? 1) <= 0) {
      await patient.applyCoupDeGrace();
      lines.push(i18n("LASTARC.FirstAidDied", { name: escape(token.name) }));
    }
  }
  await chat(actor, label, lines);
  return true;
}

/** Intensive Care or Treat Status: 8 hours, DC 20 +5 per extra patient. */
async function longTreatment(actor, name, { kit, self, apply }) {
  const list = patients(actor).filter(t => self || t.actor !== actor);
  if (!list.length) { ui.notifications?.warn(i18n("LASTARC.SkillActNeedTarget", { action: name })); return false; }
  const check = medicineCheck(actor);
  if (kit && !check.layOnHands && !hasKit(actor)) { ui.notifications?.warn(i18n("LASTARC.MedicalKitNeeded", { name: actor.name, action: name })); return false; }
  const dc = 20 + 5 * (list.length - 1);
  const roll = await rollCheck(actor, check.total, card(name, [i18n("LASTARC.LongTreatmentFor", { names: list.map(t => escape(t.name)).join(", ") }), i18n("LASTARC.CheckVsDC", { dc })]));
  if (roll.total < dc) { await chat(actor, name, [i18n("LASTARC.LongTreatmentFailed")]); return true; }
  const lines = [];
  for (const token of list) lines.push(await apply(token));
  await chat(actor, name, lines);
  return true;
}

/** Intensive Care: persistent conditions end; once per 24 hours; not on yourself. */
export async function intensiveCare(actor, name = "Intensive Care") {
  const now = Number(game.time?.worldTime) || 0;
  return longTreatment(actor, name, {
    kit: false, self: false,
    apply: async (token) => {
      const patient = token.actor;
      const last = Number(patient.getFlag(SYS(), INTENSIVE_FLAG));
      if (Number.isFinite(last) && now - last < DAY) return i18n("LASTARC.IntensiveCareToday", { name: escape(token.name) });
      if (!patient.isOwner) return i18n("LASTARC.SpellConditionNoPermission", { name: escape(token.name) });
      const wounds = patient.effects.filter(e => e.getFlag(SYS(), INJURY_FLAG) === "injury").map(e => e.id);
      if (wounds.length) await patient.deleteEmbeddedDocuments("ActiveEffect", wounds);
      await clearPersistentKnockout(patient);
      await patient.setFlag(SYS(), INTENSIVE_FLAG, now);
      return i18n("LASTARC.IntensiveCareDone", { name: escape(token.name) });
    }
  });
}

/** Treat Status: every status that isn't a curse ends. */
export async function treatStatus(actor, name = "Treat Status") {
  return longTreatment(actor, name, {
    kit: true, self: true,
    apply: async (token) => {
      const patient = token.actor;
      const ids = LAST_ARC.statusImmunityIds.filter(id => !CURSE_STATUS.test(id) && id !== "poison" && patient.statuses?.has(id));
      for (const id of ids) await patient.toggleStatusEffect(id, { active: false });
      return i18n("LASTARC.TreatStatusDone", { name: escape(token.name), count: ids.length });
    }
  });
}

/** Actions with their own flow, by name: each spends its own action. */
export const SKILL_ACTIONS = {
  "Feint": feint,
  "Standing Up": standUp,
  "Escape Bonds": escapeBonds,
  "First Aid": firstAid,
  "Intensive Care": intensiveCare,
  "Treat Status": treatStatus,
  // Ride (helpers/movement-talents.mjs).
  "Increase Speed": increaseSpeed,
  "Pickpocket": pickpocket,
  // Hiding and noticing (helpers/stealth.mjs).
  "Sneak": sneak,
  "Notice Targets": search,
  "Create Diversion": createDiversion
};
