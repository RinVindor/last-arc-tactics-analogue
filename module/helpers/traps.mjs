/**
 * Traps and Hazards (Chapter 14, p.242-245).
 *
 * "Should a character step into a trapped square... the trap will make an
 * attack roll against the appropriate defence. If successful, the target
 * suffers the trap's full effect. Otherwise, the target suffers a lesser
 * effect, or in some cases, no effect at all." Hazards (extreme heat,
 * fire, smoke, storms, falling) use the same shape: an attack against a
 * Defence, full damage on a hit and usually half on a miss.
 *
 * Trigger rolls the attack separately against every targeted token and
 * rolls damage once (traps and hazards are area effects), applying full
 * or half to each. The dialog takes a bonus to the attack (hazards gain
 * +5 for each consecutive turn or hour; an undetected trap's target is
 * flat-footed) and lets the damage formula be changed (falling damage is
 * 1d6 per 2 squares fallen).
 *
 * Also automated (Chapter 14, p.242, and Disable, p.67):
 *  - "If a character fails to detect a trap, the character is treated as
 *    flat-footed against the trap's attack." A target whose Passive
 *    Perception is under the trap's Detect DC loses its positive Agi on
 *    Ref against it.
 *  - Secondary effects on a hit: Break Gauge steps (persistent ones too)
 *    and the statuses the text names. Conditional effects ("On a hit
 *    against a creature two or more sizes smaller", "If the attack beats
 *    Fort by 5") and pins stay on the card for the GM.
 *  - Disable/Reset Trap: a Disable check against the trap's DC. Meeting
 *    it disarms the trap (or resets a disarmed one). Failing a disarm by
 *    5 or more springs it on the disarmer, and failing a reset by 5 or
 *    more breaks it for good. "Failing the check by 4 or less causes the
 *    character to believe they were successful": the real result is
 *    whispered to the GM, and the table only sees what the character
 *    believes.
 */

import { LAST_ARC } from "./config.mjs";
import { rollExplodingDamage, rollD20Contested } from "../dice.mjs";
import { untrainedRefusal } from "./skill-rules.mjs";
import { applyTimedStatus, statusWordsIn } from "./spell-conditions.mjs";
import { addPersistentSpellSteps } from "./spell-effects.mjs";
import { getActorToken } from "./threat.mjs";
import { pinUnderObject } from "./falling-objects.mjs";

const SYS = () => game.system.id;
/** On the trap's holder: { [trap item id]: "disarmed" | "broken" }. */
const STATE_FLAG = "trapStates";

/** A trap's state: "disarmed", "broken", or null when armed. */
export function trapState(item) {
  return item?.actor?.getFlag?.(SYS(), STATE_FLAG)?.[item.id] ?? null;
}

/** Set a trap's state on its holder (through the GM for a player). */
async function setTrapState(item, state) {
  const holder = item.actor;
  if (!holder) return;
  const all = { ...(holder.getFlag(SYS(), STATE_FLAG) ?? {}) };
  if (state) all[item.id] = state;
  else delete all[item.id];
  await holder.setFlag(SYS(), STATE_FLAG, all);
}

/** Passive Perception: an NPC's or beast's printed value, otherwise 10 + Perception. */
export function passivePerceptionOf(actor) {
  if (["npc", "beast"].includes(actor?.type)) return Number(actor.system?.npc?.passivePerception ?? 10);
  return 10 + (Number(actor?.system?.skills?.perception?.total) || 0);
}

/**
 * The Defence the trap's attack is compared with. A target that didn't
 * spot the trap is flat-footed: its positive Agi doesn't count to Ref.
 * @returns {{value: number|null, unseen: boolean}}
 */
export function trapDefence(actor, defenceKey, detectDC) {
  const def = actor?.system?.defences?.[defenceKey];
  const value = def?.total ?? null;
  const unseen = Number.isFinite(detectDC) && passivePerceptionOf(actor) < detectDC;
  if (value === null || !unseen || defenceKey !== "reflex") return { value, unseen };
  return { value: value - Math.max(0, Number(def.attrMod) || 0), unseen };
}

/**
 * Read a trap's secondary effect text.
 * @returns {{steps: number, persistent: boolean, statuses: string[]}|null} null when it's left to the GM
 */
export function trapSecondaryEffects(text) {
  const t = String(text ?? "").trim();
  if (!t || /^(on a hit against|if the attack)/i.test(t)) return null;
  const step = t.match(/moves? -(\d+) (persistent )?steps? (?:down |on )?the Break Gauge/i);
  // "nothing on miss" and the like aren't statuses; "pinned" has no status of its own.
  const statuses = statusWordsIn(t.replace(/\([^)]*\)/g, "")).filter(s => s !== "flatFooted");
  if (!step && !statuses.length) return null;
  return { steps: step ? Number(step[1]) : 0, persistent: !!step?.[2], statuses };
}

/** Apply a trap's secondary effects to a creature it hit. @returns {Promise<string[]>} notes */
async function applyTrapSecondary(item, actor, effects) {
  if (!effects) return [];
  if (!actor.isOwner) return [game.i18n.format("LASTARC.SpellConditionNoPermission", { name: actor.name })];
  const notes = [];
  if (effects.steps) {
    const before = actor.system.breakGauge.value;
    await actor.shiftBreakGauge(effects.steps);
    const moved = actor.system.breakGauge.value - before;
    notes.push(game.i18n.format("LASTARC.SpellBreakSteps", { name: actor.name, steps: moved || effects.steps }));
    if (effects.persistent && moved > 0) {
      const note = await addPersistentSpellSteps(actor, item, moved);
      if (note) notes.push(note);
    }
  }
  for (const status of effects.statuses) notes.push(await applyTimedStatus(actor, status, null, 0));
  return notes;
}

const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));
const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);

/**
 * Trigger a trap or hazard against the user's targeted tokens.
 * @param {Item} item  A Gear item with category "trap" or "hazard".
 * @returns {Promise<boolean>} Whether it was triggered (false if cancelled).
 */
export async function triggerTrap(item, { targets = null } = {}) {
  const trap = item.system.trap ?? {};
  const state = trapState(item);
  if (state) {
    ui.notifications?.warn(game.i18n.format(state === "broken" ? "LASTARC.TrapIsBroken" : "LASTARC.TrapIsDisarmed", { name: item.name }));
    return false;
  }
  targets ??= Array.from(game.user.targets);
  if (!targets.length) {
    ui.notifications?.warn(game.i18n.localize("LASTARC.TrapNoTargets"));
    return false;
  }

  let choice;
  try {
    choice = await foundry.applications.api.DialogV2.prompt({
      window: { title: game.i18n.format("LASTARC.TrapTriggerTitle", { name: item.name }) },
      content: `<p>${game.i18n.format("LASTARC.TrapTriggerPrompt", { count: targets.length })}</p>
        ${trap.autoHit ? "" : `<div class="form-group"><label>${game.i18n.localize("LASTARC.TrapAttackModifier")}</label>
          <input type="number" name="modifier" value="0" step="1"></div>`}
        <div class="form-group"><label>${game.i18n.localize("LASTARC.TrapDamageFormula")}</label>
          <input type="text" name="formula" value="${escape(trap.damageFormula)}"></div>`,
      ok: {
        label: game.i18n.localize("LASTARC.TrapTrigger"),
        callback: (evt, button) => ({
          modifier: Number(button.form.elements.modifier?.value) || 0,
          formula: String(button.form.elements.formula?.value ?? "").trim()
        })
      }
    });
  } catch (err) {
    return false;
  }
  if (!choice) return false;

  const speaker = item.actor ? ChatMessage.getSpeaker({ actor: item.actor }) : { alias: item.name };
  const typeKey = trap.damageType || null;
  const typeLabel = typeKey && LAST_ARC.damageTypes[typeKey] ? game.i18n.localize(LAST_ARC.damageTypes[typeKey]) : "";

  // One damage roll for the whole area.
  let damageTotal = 0;
  if (choice.formula) {
    const { roll, total } = await rollExplodingDamage(choice.formula, {}, {
      explodeExtraDice: trap.explodeExtraDice ?? 1,
      flavor: `${item.name} — ${game.i18n.localize("LASTARC.ExplodingDice")}`
    });
    damageTotal = total;
    await roll.toMessage({
      speaker,
      flavor: game.i18n.format("LASTARC.TrapDamageFlavor", { name: item.name, type: typeLabel, total }).replace(/\s+/g, " ")
    });
  }

  const defenceLabel = game.i18n.localize(LAST_ARC.defences[trap.defence]?.label ?? trap.defence);
  const secondary = trapSecondaryEffects(trap.onHit);
  const lines = [`<div class="last-arc-attack"><strong>${escape(item.name)}</strong>`];
  if (!trap.autoHit) {
    lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.TrapAttackLine", {
      bonus: signed((trap.attackBonus ?? 0) + choice.modifier), defence: defenceLabel
    })}</div>`);
  }

  for (const token of targets) {
    const actor = token.actor;
    if (!actor) continue;

    let hit = true;
    let attackText = game.i18n.localize("LASTARC.TrapAutoHit");
    let unseen = false;
    if (!trap.autoHit) {
      const roll = await new Roll("1d20 + @bonus", { bonus: (trap.attackBonus ?? 0) + choice.modifier }).evaluate();
      // An undetected trap's target is flat-footed against it (p.242).
      const defence = trapDefence(actor, trap.defence, item.system.category === "hazard" ? null : trap.detectDC);
      unseen = defence.unseen && item.system.category === "trap";
      hit = defence.value === null ? true : roll.total >= defence.value;
      attackText = game.i18n.format(hit ? "LASTARC.TrapHit" : "LASTARC.TrapMiss", { total: roll.total, defence: defence.value ?? "?" });
    }

    const amount = hit ? damageTotal : (trap.halfOnMiss ? Math.floor(damageTotal / 2) : 0);
    let damageText = "";
    if (amount > 0) {
      const result = await actor.applyDamage(amount, { damageType: typeKey, ignoreDR: !!trap.ignoreDR });
      damageText = game.i18n.format("LASTARC.DamageApplied", {
        name: actor.name, dealt: result.damageDealt, dr: result.damageReduction,
        hpAfter: result.hpAfter, hpMax: actor.system.resources.hp.max
      });
      if (result.gaugeShifted) damageText += ` ${game.i18n.format("LASTARC.BreakThresholdBeaten", { name: actor.name })}`;
    }

    lines.push(`<div class="attack-outcome ${hit ? "outcome-hit" : "outcome-miss"}"><strong>${escape(token.name)}</strong>: ${attackText}</div>`);
    if (unseen) lines.push(`<div class="attack-note">${game.i18n.format("LASTARC.TrapUnseen", { name: escape(token.name) })}</div>`);
    if (damageText) lines.push(`<div class="attack-note">${damageText}</div>`);
    // Secondary effects land on a hit (traps say "nothing on miss").
    if (hit) for (const note of await applyTrapSecondary(item, actor, secondary)) lines.push(`<div class="attack-note">${escape(note)}</div>`);
    // A falling object two or more sizes larger pins its target (helpers/falling-objects.mjs).
    if (hit) for (const note of await pinUnderObject(item, actor)) lines.push(`<div class="attack-note">${note}</div>`);
  }

  // The full text, for anything the GM applies by hand (pins, cages, conditions).
  if (trap.onHit) lines.push(`<div class="attack-note">${escape(trap.onHit)}</div>`);
  lines.push(`</div>`);
  await ChatMessage.create({ speaker, content: lines.join("") });
  return true;
}

/**
 * Disable (or reset) a trap the actor's token stands at: the "Disable a
 * Trap" action, after its all-out action is spent.
 * @param {Actor} actor       The disabler.
 * @param {Item} item         The trap.
 * @returns {Promise<boolean>}
 */
export async function disableTrap(actor, item) {
  const dc = Number(item.system.trap?.detectDC);
  const resetting = trapState(item) === "disarmed";
  const roll = await rollD20Contested("1d20 + @total", { total: actor.system.skills?.disable?.total ?? 0 }, actor);
  const margin = roll.total - dc;
  const success = margin >= 0;
  const key = resetting
    ? (success ? "LASTARC.TrapResetSuccess" : margin <= -5 ? "LASTARC.TrapResetBroke" : "LASTARC.TrapResetBelieved")
    : (success ? "LASTARC.TrapDisarmSuccess" : margin <= -5 ? "LASTARC.TrapDisarmSprung" : "LASTARC.TrapDisarmBelieved");
  const names = { name: escape(actor.name), trap: escape(item.name), dc, total: roll.total };
  // The real result, for the GM only.
  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `<div class="last-arc-attack"><strong>${escape(item.name)}</strong> — Disable (DC ${dc})<div class="attack-outcome outcome-${success ? "hit" : "miss"}">${game.i18n.format(key, names)}</div></div>`
  }, { rollMode: CONST.DICE_ROLL_MODES?.BLIND ?? "blindroll" });
  // What the character believes, for everyone.
  const sprung = !resetting && margin <= -5;
  const broke = resetting && margin <= -5;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><div class="attack-note">${game.i18n.format(
      sprung ? "LASTARC.TrapDisarmSprungPublic" : broke ? "LASTARC.TrapResetBrokePublic" : resetting ? "LASTARC.TrapResetPublic" : "LASTARC.TrapDisarmPublic", names)}</div></div>`
  });
  if (success) await setTrapState(item, resetting ? null : "disarmed");
  else if (broke) await setTrapState(item, "broken");
  else if (sprung) {
    const token = getActorToken(actor);
    if (token) await triggerTrap(item, { targets: [token] });
  }
  return true;
}

/**
 * Why the actor can't disable a trap held by the targeted token, or null.
 * @returns {{reason: string|null, traps: Item[]}}
 */
export function disableTrapCheck(actor, holderToken) {
  const traps = (holderToken?.actor?.items ?? []).filter(i => i.type === "gear" && i.system.category === "trap");
  if (!traps.length) return { reason: game.i18n.localize("LASTARC.TrapDisableNoTarget"), traps };
  const refused = untrainedRefusal(actor, "disable", !!actor.system.skills?.disable?.trained);
  if (refused) return { reason: refused, traps };
  const usable = traps.filter(t => trapState(t) !== "broken" && Number.isFinite(Number(t.system.trap?.detectDC)) && t.system.trap?.detectDC !== null);
  if (!usable.length) return { reason: game.i18n.localize("LASTARC.TrapDisableNone"), traps: usable };
  return { reason: null, traps: usable };
}

/** Pick one of the holder's traps (or the only one). @returns {Promise<Item|null>} */
export async function pickTrap(traps) {
  if (traps.length <= 1) return traps[0] ?? null;
  try {
    return await foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.localize("LASTARC.TrapDisableTitle") },
      content: `<p>${game.i18n.localize("LASTARC.TrapDisablePick")}</p>`,
      buttons: traps.map((t, i) => ({ action: `t${i}`, label: t.name, default: i === 0, callback: () => t })),
      rejectClose: false
    }) ?? null;
  } catch (err) {
    return null;
  }
}
