/**
 * Helping, hindering and finishing (Chapter 10, p.159-163):
 *
 *  - Aiding an Attack Roll: on a success, the aider's allies get +2 on
 *    their next attack against that target until the start of the
 *    aider's next turn (the first ally to attack uses it up).
 *  - Suppressing an Enemy's Attack: on a success, the target takes -2 on
 *    its next attack.
 *  - Aiding a Spellcraft Check: on a success, the targeted ally (within 6
 *    squares) gets +2 on their next Spellcraft check to cast a spell,
 *    until the start of the aider's next turn.
 *  - Aid Another (skill or attribute check): roll the same check against
 *    the ally's DC -10; on a success the ally's next check of that kind
 *    gets +2 (offered, pre-ticked, in the check's situational box).
 *  - Helpless: unconscious creatures, and any creature with the GM's
 *    Helpless status, are attacked at +5 (instead of prone's +5 / -5)
 *    and treat their Agi as -5 (LastArcActor's Ref Defence).
 *  - Coup de Grace: an all-out action that kills an adjacent helpless
 *    creature outright, regardless of hero points.
 *  - Aim: two consecutive minor actions (may be on separate turns) at a
 *    target; the next ranged attack against it is made aiming (ignores
 *    cover; Deadly Aim, Focused Shot and aiming gear apply). Any other
 *    action in between, reactions included, disrupts it.
 *  - High ground: +2 to ranged attacks against a target 2 or more squares
 *    below the attacker (token elevation).
 *  - Disarm: on a success the target's weapon falls in its square
 *    (unequipped), or, disarming with an unarmed attack, the disarmer
 *    takes it.
 *  - Sprint: an all-out action. 4x speed in a straight line, flat-footed
 *    until the start of your next turn. Free for as many turns per
 *    encounter as your Vit modifier; after that a Vit check, DC 10 +1
 *    for each such check, or a persistent step down the Break Gauge for
 *    the rest of the encounter.
 */

import { LAST_ARC } from "./config.mjs";
import { hasFeature } from "./gear-rules.mjs";
import { isNamed } from "./item-keys.mjs";
import { getActorToken, squaresBetween } from "./threat.mjs";
import { getCreatureCategoryItem } from "./creature-category.mjs";
import { talentUsesSpent, spendTalentUse } from "./talents.mjs";

const SYS = () => game.system.id;
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/** The actors with a token on the scene, each once. */
function sceneActors() {
  const seen = new Set();
  const out = [];
  for (const t of canvas?.tokens?.placeables ?? []) {
    if (!t.actor || seen.has(t.actor.uuid)) continue;
    seen.add(t.actor.uuid);
    out.push(t.actor);
  }
  return out;
}

const dispositionOf = (actor) => getActorToken(actor)?.document?.disposition ?? null;

function chat(actor, title, notes) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>${escape(title)}</strong>${notes.filter(Boolean).map(n => `<div class="attack-note">${n}</div>`).join("")}</div>`
  });
}

/* -------------------------------------------- */
/*  Helpless                                     */
/* -------------------------------------------- */

/**
 * Helpless (p.163): "creatures physically incapable of reacting to
 * danger or otherwise at your mercy... thoroughly restrained or falls
 * unconscious". Sleep in combat isn't helpless; anything else is the
 * GM's Helpless status.
 */
export function isHelpless(actor) {
  return !!actor?.statuses && (actor.statuses.has("unconscious") || actor.statuses.has("helpless"));
}

/* -------------------------------------------- */
/*  After an Aid or Suppress action              */
/* -------------------------------------------- */

/**
 * A successful Aiding an Attack Roll, Suppressing an Enemy's Attack or
 * Aiding a Spellcraft Check: remember what it gives.
 * @returns {Promise<string|null>} a chat note
 */
export async function afterAssistAction(action, actor, result) {
  if (!["hit", "critical"].includes(result?.outcome)) return null;
  const target = result.target ?? Array.from(game.user.targets)[0] ?? null;
  if (isNamed(action, "Aiding an Attack Roll")) {
    if (!target?.actor) return null;
    await actor.setFlag(SYS(), "aidAttack", { target: target.actor.uuid, name: target.name });
    return i18n("LASTARC.AidAttackSet", { name: escape(actor.name), target: escape(target.name) });
  }
  if (isNamed(action, "Suppressing an Enemy's Attack")) {
    if (!target?.actor) return null;
    await target.actor.setFlag(SYS(), "suppressed", { by: actor.name });
    return i18n("LASTARC.SuppressSet", { target: escape(target.name) });
  }
  if (isNamed(action, "Aiding a Spellcraft Check")) {
    const own = getActorToken(actor);
    if (!target?.actor || target.actor === actor) return i18n("LASTARC.AidSpellNoAlly");
    if (own && squaresBetween(own, target) > 6) return i18n("LASTARC.AidSpellTooFar", { name: escape(target.name) });
    await actor.setFlag(SYS(), "aidSpell", { ally: target.actor.uuid, name: target.name });
    return i18n("LASTARC.AidSpellSet", { name: escape(actor.name), ally: escape(target.name) });
  }
  return null;
}

/**
 * An attack roll is about to be made: Aiding an Attack Roll's +2 from an
 * ally of the attacker against this target, and Suppress's -2 on the
 * attacker. Both are used up.
 * @param {Actor} attacker
 * @param {Actor|null} targetActor
 * @param {object} options
 * @param {boolean} options.aidable  Whether the roll is an attack on the target's own Ref (not a fixed number).
 * @returns {Promise<{value: number, notes: string[]}>}
 */
export async function assistModifiers(attacker, targetActor, { aidable = true } = {}) {
  const notes = [];
  let value = 0;
  if (!attacker) return { value, notes };
  const suppressed = attacker.getFlag(SYS(), "suppressed");
  if (suppressed) {
    value -= 2;
    notes.push(i18n("LASTARC.SuppressApplied", { by: escape(suppressed.by ?? "?") }));
    await attacker.unsetFlag(SYS(), "suppressed");
  }
  if (aidable && targetActor) {
    const side = dispositionOf(attacker);
    const aider = sceneActors().find(a => a !== attacker && a.getFlag(SYS(), "aidAttack")?.target === targetActor.uuid
      && side !== null && dispositionOf(a) === side);
    if (aider) {
      value += 2;
      notes.push(i18n("LASTARC.AidAttackApplied", { name: escape(aider.name) }));
      await aider.unsetFlag(SYS(), "aidAttack");
    }
  }
  return { value, notes };
}

/** A spell is about to be cast: Aiding a Spellcraft Check's +2, used up. */
export async function aidSpellBonus(caster) {
  const aider = sceneActors().find(a => a !== caster && a.getFlag(SYS(), "aidSpell")?.ally === caster?.uuid);
  if (!aider) return { value: 0, note: null };
  await aider.unsetFlag(SYS(), "aidSpell");
  return { value: 2, note: i18n("LASTARC.AidSpellApplied", { name: escape(aider.name) }) };
}

/** Start of the aider's turn: their aid runs out. */
export async function startOfTurnAssist(actor) {
  for (const key of ["aidAttack", "aidSpell"]) {
    if (actor?.getFlag(SYS(), key)) await actor.unsetFlag(SYS(), key);
  }
  // Sprint's flat-footed lasts until the start of your next turn.
  if (actor?.getFlag(SYS(), "sprintFlatFooted")) {
    await actor.unsetFlag(SYS(), "sprintFlatFooted");
    if (actor.statuses?.has("flatFooted")) await actor.toggleStatusEffect("flatFooted", { active: false });
  }
}

/** The combat ended: aid, suppression and sprint counts go. */
export async function endEncounterAssist(actor) {
  if (!actor) return;
  for (const key of ["aidAttack", "aidSpell", "suppressed", "sprintChecks", AIM_FLAG]) {
    if (actor.getFlag(SYS(), key) !== undefined) await actor.unsetFlag(SYS(), key);
  }
  await startOfTurnAssist(actor);
}

/* -------------------------------------------- */
/*  Aid Another (skill or attribute check)       */
/* -------------------------------------------- */

/** The +2 from Aid Another, as a pre-ticked situational choice for a check of `key`. */
export function aidCheckRules(actor, key) {
  const aid = actor?.getFlag(SYS(), "aidedCheck");
  if (!aid || (aid.key && aid.key !== key)) return [];
  return [{ source: "Aid Another", value: 2, label: i18n("LASTARC.AidCheckLabel", { name: aid.by ?? "?" }), checked: true, aid: true }];
}

/** Aid Another's +2 was taken: it's used up. */
export async function useAidCheck(actor, picked) {
  if (picked?.some(r => r.aid)) await actor.unsetFlag(SYS(), "aidedCheck");
}

/**
 * Aid Another: the aider picks the check and the ally's DC, then rolls
 * that check against the DC -10. Spends nothing itself: the action's
 * category was spent by useCombatAction.
 */
export async function aidAnotherCheck(actor) {
  const ally = Array.from(game.user.targets).find(t => t.actor && t.actor !== actor) ?? null;
  if (!ally) {
    ui.notifications?.warn(i18n("LASTARC.AidCheckNoAlly"));
    return null;
  }
  const skillOptions = Object.entries(LAST_ARC.skills).map(([k, s]) => `<option value="skill:${k}">${escape(i18n(s.label))}</option>`).join("");
  const attrOptions = Object.entries(LAST_ARC.attributes).map(([k, label]) => `<option value="attr:${k}">${escape(i18n(label))}</option>`).join("");
  let choice;
  try {
    choice = await foundry.applications.api.DialogV2.prompt({
      window: { title: "Aid Another" },
      content: `<p>${i18n("LASTARC.AidCheckPrompt", { ally: escape(ally.name) })}</p>
        <div class="form-group"><label>${i18n("LASTARC.AidCheckWhich")}</label><select name="check"><optgroup label="${escape(i18n("LASTARC.Skills"))}">${skillOptions}</optgroup><optgroup label="${escape(i18n("LASTARC.Attributes"))}">${attrOptions}</optgroup></select></div>
        <div class="form-group"><label>${i18n("LASTARC.AidCheckDc")}</label><input type="number" name="dc" value="15" step="1"></div>`,
      ok: { callback: (event, button) => ({ check: button.form.elements.check.value, dc: parseInt(button.form.elements.dc.value, 10) || 0 }) }
    });
  } catch (err) {
    return null;
  }
  if (!choice) return null;
  const [kind, key] = choice.check.split(":");
  const sys = actor.system;
  let total;
  let label;
  if (kind === "skill") {
    total = sys.skills?.[key]?.total ?? 0;
    label = i18n(LAST_ARC.skills[key]?.label ?? key);
  } else {
    const attr = sys.attributes?.[key];
    total = (attr?.mod ?? 0) + (attr?.misc ?? 0) + (sys.breakGauge?.penalty ?? 0) + (sys.injuries?.checkPenalty?.[key] ?? 0);
    label = i18n(LAST_ARC.attributes[key] ?? key);
  }
  const dc = choice.dc - 10;
  const roll = await new Roll("1d20 + @total", { total }).evaluate();
  const success = roll.total >= dc;
  if (success) await ally.actor.setFlag(SYS(), "aidedCheck", { by: actor.name, key });
  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `<div class="last-arc-attack"><strong>Aid Another</strong> — ${escape(label)}<div class="attack-target">${i18n("LASTARC.CheckVsDC", { dc })}</div>`
      + `<div class="attack-outcome outcome-${success ? "hit" : "miss"}">${i18n(success ? "LASTARC.AidCheckSuccess" : "LASTARC.AidCheckFail", { ally: escape(ally.name), check: escape(label) })}</div></div>`
  });
  return roll;
}

/* -------------------------------------------- */
/*  Coup de Grace                                */
/* -------------------------------------------- */

/** Why the actor can't Coup de Grace the target, or null. */
export function coupDeGraceRefusedReason(actor, token) {
  const target = token?.actor;
  if (!target || target === actor) return i18n("LASTARC.CoupNoTarget");
  if (target.type === "vehicle" || getCreatureCategoryItem(target)?.system?.category === "construct") return i18n("LASTARC.CoupNotConstruct", { name: target.name });
  if (!isHelpless(target)) return i18n("LASTARC.CoupNotHelpless", { name: target.name });
  const own = getActorToken(actor);
  if (own && squaresBetween(own, token) > 1) return i18n("LASTARC.CoupNotAdjacent", { name: target.name });
  // "A melee or ranged weapon, a natural attack, or an unarmed attack if you have the Brawler technick."
  const armed = actor.items.some(i => (i.type === "weapon" && i.system.equipped) || i.type === "naturalAttack");
  if (!armed && !hasFeature(actor, "Brawler I") && !hasFeature(actor, "Brawler")) return i18n("LASTARC.CoupNoWeapon", { name: actor.name });
  return null;
}

/** Coup de Grace, after the all-out action is spent: the target dies outright. */
export async function coupDeGrace(actor, token) {
  const target = token.actor;
  await target.applyCoupDeGrace();
  return chat(actor, "Coup de Grace", [i18n("LASTARC.CoupDone", { name: escape(actor.name), target: escape(token.name) })]);
}

/** On the target's owner (LastArcActor#applyCoupDeGrace): 0 HP, dead, and defeated in the tracker. */
export async function killOutright(actor) {
  const defeatedId = CONFIG.specialStatusEffects?.DEFEATED ?? "dead";
  await actor.update({ "system.resources.hp.value": 0, "system.resources.hp.temp": 0, [`flags.${SYS()}.absoluteDeath`]: true });
  if (!actor.statuses?.has(defeatedId)) await actor.toggleStatusEffect(defeatedId, { active: true, overlay: true });
  const combatant = game.combat?.getCombatantByActor?.(actor.id);
  if (combatant && !combatant.defeated && game.user.isGM) await combatant.update({ defeated: true });
  return true;
}

/* -------------------------------------------- */
/*  Aim and high ground                          */
/* -------------------------------------------- */

const AIM_FLAG = "aim";

/** The Aim action, after its minor action is spent: the first or second step at the target. */
export async function aim(actor) {
  const token = Array.from(game.user.targets).find(t => t.actor && t.actor !== actor) ?? null;
  if (!token) {
    ui.notifications?.warn(i18n("LASTARC.AimNoTarget"));
    return null;
  }
  const old = actor.getFlag(SYS(), AIM_FLAG);
  // Sniper's Eye (Assassin): "aim as a single minor action, rather than two".
  const sniper = hasFeature(actor, "Sniper's Eye");
  const steps = sniper ? 2 : (old?.target === token.actor.uuid ? Math.min(2, (Number(old.steps) || 0) + 1) : 1);
  await actor.setFlag(SYS(), AIM_FLAG, { target: token.actor.uuid, name: token.name, steps });
  return chat(actor, "Aim", [i18n(steps >= 2 ? "LASTARC.AimReady" : "LASTARC.AimStarted", { name: escape(actor.name), target: escape(token.name) })]);
}

/** Whether the actor has finished aiming at this target. */
export function aimReadyAgainst(actor, targetActor) {
  const aimFlag = actor?.getFlag?.(SYS(), AIM_FLAG);
  return !!aimFlag && !!targetActor && aimFlag.target === targetActor.uuid && aimFlag.steps >= 2;
}

/** Any other action disrupts aiming (LastArcActor#spendAction). */
export async function disruptAim(actor) {
  if (actor?.getFlag?.(SYS(), AIM_FLAG)) await actor.unsetFlag(SYS(), AIM_FLAG);
}

/**
 * High Ground (p.163): "Whenever a creature is 2 or more squares above a
 * target, they gain a +2 bonus to ranged attack rolls made against the
 * target." From token elevation, in the scene's grid units.
 */
export function highGroundBonus(attackerToken, targetToken) {
  if (!attackerToken?.document || !targetToken?.document) return 0;
  const unit = Number(canvas?.scene?.grid?.distance) || 5;
  const above = ((Number(attackerToken.document.elevation) || 0) - (Number(targetToken.document.elevation) || 0)) / unit;
  return above >= 2 ? 2 : 0;
}

/* -------------------------------------------- */
/*  Sprint                                       */
/* -------------------------------------------- */

/**
 * Sprint, after the all-out action is spent: flat-footed until the start
 * of the next turn, and past the free turns a Vit check.
 */
export async function sprint(actor) {
  const flag = SYS();
  const notes = [];
  const speed = Number(actor.system.speed?.land) || 0;
  notes.push(i18n("LASTARC.SprintMove", { name: escape(actor.name), squares: speed * 4 }));
  const free = Math.max(0, actor.system.attributes?.vit?.mod ?? 0);
  const used = talentUsesSpent(actor, "sprint", "encounter");
  await spendTalentUse(actor, "sprint", "encounter");
  if (used < free) {
    notes.push(i18n("LASTARC.SprintFree", { used: used + 1, free }));
  } else {
    // "A DC 10 Vit check, with the DC increasing by 1 each time you make this check."
    const checks = Number(actor.getFlag(flag, "sprintChecks")) || 0;
    const dc = 10 + checks;
    await actor.setFlag(flag, "sprintChecks", checks + 1);
    const vit = actor.system.attributes?.vit;
    const mod = (vit?.mod ?? 0) + (vit?.misc ?? 0) + (actor.system.breakGauge?.penalty ?? 0) + (actor.system.injuries?.checkPenalty?.vit ?? 0);
    const roll = await new Roll("1d20 + @mod", { mod }).evaluate();
    const ok = roll.total >= dc;
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `<div class="last-arc-attack"><strong>Sprint</strong> — ${i18n("LASTARC.CheckVsDC", { dc })}</div>` });
    if (ok) notes.push(i18n("LASTARC.SprintCheckPass", { dc }));
    else {
      // "-1 persistent step down the Break Gauge [that] can only be removed after the encounter."
      await actor.setFlag(flag, "gearPersistentSteps", (actor.getFlag(flag, "gearPersistentSteps") ?? 0) + 1);
      await actor.update({ "system.breakGauge.value": Math.min(5, (actor.system.breakGauge?.value ?? 0) + 1) });
      notes.push(i18n("LASTARC.SprintCheckFail", { name: escape(actor.name), dc }));
    }
  }
  if (!actor.statuses?.has("flatFooted")) {
    await actor.toggleStatusEffect("flatFooted", { active: true });
    await actor.setFlag(flag, "sprintFlatFooted", true);
  }
  notes.push(i18n("LASTARC.SprintFlatFooted"));
  return chat(actor, "Sprint", notes);
}

/* -------------------------------------------- */
/*  Disarm                                       */
/* -------------------------------------------- */

/** The target's held weapons (not natural attacks). */
function heldWeapons(actor) {
  return actor?.items?.filter(i => i.type === "weapon" && i.system?.equipped) ?? [];
}

/** Pick one of the target's held weapons (asked only when there are several). */
async function pickTargetWeapon(target) {
  const weapons = heldWeapons(target);
  if (weapons.length <= 1) return weapons[0] ?? null;
  try {
    const id = await foundry.applications.api.DialogV2.prompt({
      window: { title: i18n("LASTARC.DisarmPickTitle") },
      content: `<p>${i18n("LASTARC.DisarmPick", { name: escape(target.name) })}</p><select name="item">${weapons.map(w => `<option value="${w.id}">${escape(w.name)}</option>`).join("")}</select>`,
      ok: { callback: (event, button) => button.form.elements.item.value }
    });
    return target.items.get(id) ?? null;
  } catch (err) {
    return null;
  }
}

/**
 * A successful Disarm (p.159): "If you disarm a target with an unarmed
 * attack, you may take their weapon. Otherwise, it falls to the ground in
 * their square."
 * @returns {Promise<string|null>} a chat note
 */
export async function disarmOutcome(actor, targetToken, { unarmed = false } = {}) {
  const target = targetToken?.actor;
  if (!target) return null;
  const weapon = await pickTargetWeapon(target);
  if (!weapon) return i18n("LASTARC.DisarmNothing", { name: escape(targetToken.name) });
  let take = false;
  if (unarmed) {
    try {
      take = await foundry.applications.api.DialogV2.confirm({
        window: { title: i18n("LASTARC.DisarmPickTitle") },
        content: `<p>${i18n("LASTARC.DisarmTakePrompt", { item: escape(weapon.name), name: escape(targetToken.name) })}</p>`
      });
    } catch (err) {
      take = false;
    }
  }
  const res = await target.applyDisarm(weapon.id, { take });
  if (!res) return null;
  if (take && res.data) {
    const data = foundry.utils.deepClone(res.data);
    delete data._id;
    foundry.utils.setProperty(data, "system.equipped", false);
    await actor.createEmbeddedDocuments("Item", [data]);
    return i18n("LASTARC.DisarmTaken", { name: escape(actor.name), item: escape(res.name), target: escape(targetToken.name) });
  }
  return i18n("LASTARC.DisarmDropped", { item: escape(res.name), target: escape(targetToken.name) });
}

/** On the target's owner (LastArcActor#applyDisarm): drop (unequip) or give up the weapon. */
export async function loseWeapon(actor, itemId, { take = false } = {}) {
  const item = actor.items.get(itemId);
  if (!item) return null;
  const data = take ? item.toObject() : null;
  if (take) await item.delete();
  else await item.update({ "system.equipped": false });
  return { name: item.name, data };
}
