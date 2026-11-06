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
 * 1d6 per 2 squares fallen). Secondary effects — Break Gauge steps,
 * pins, statuses — are listed on the card for the GM to apply.
 */

import { LAST_ARC } from "./config.mjs";
import { rollExplodingDamage } from "../dice.mjs";

const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));
const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);

/**
 * Trigger a trap or hazard against the user's targeted tokens.
 * @param {Item} item  A Gear item with category "trap" or "hazard".
 * @returns {Promise<boolean>} Whether it was triggered (false if cancelled).
 */
export async function triggerTrap(item) {
  const trap = item.system.trap ?? {};
  const targets = Array.from(game.user.targets);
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
    if (!trap.autoHit) {
      const roll = await new Roll("1d20 + @bonus", { bonus: (trap.attackBonus ?? 0) + choice.modifier }).evaluate();
      const defence = actor.system.defences?.[trap.defence]?.total ?? null;
      hit = defence === null ? true : roll.total >= defence;
      attackText = game.i18n.format(hit ? "LASTARC.TrapHit" : "LASTARC.TrapMiss", { total: roll.total, defence: defence ?? "?" });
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
    if (damageText) lines.push(`<div class="attack-note">${damageText}</div>`);
  }

  if (trap.onHit) lines.push(`<div class="attack-note">${escape(trap.onHit)}</div>`);
  lines.push(`</div>`);
  await ChatMessage.create({ speaker, content: lines.join("") });
  return true;
}
