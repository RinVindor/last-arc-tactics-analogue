/**
 * Hero Points as a free action (Chapter 10, p.171): "Once per turn, even
 * if it is not your turn, you may spend a hero point to either reroll
 * your d20 result, add 1d6 to your d20 result, add 1d6 to one of your
 * defences until the start of your next turn, or prevent your death due
 * to damage... Bonus dice added by hero points may explode."
 *
 * Every d20 card (dice.mjs#postD20Roll) gets two Hero Point buttons for
 * the roll's owner: reroll (keeping the new result) and +1d6. The sheet's
 * Hero Point button offers the +1d6 to a defence. The once-per-turn
 * limit is tracked by LastArcActor#spendHeroPoint({freeAction: true}),
 * only while a combat is running. Curse: Misfortune blocks the reroll
 * but not the d6. Fae Luck (Grassrunners, Halflings) rerolls 1s on
 * the d6.
 */

import { hasFeature } from "./gear-rules.mjs";

const i18n = (key, data) => data ? game.i18n.format(key, data) : game.i18n.localize(key);

/** Whether the actor has a racial trait, written in its Race's description. */
export function hasRaceTrait(actor, name) {
  if (hasFeature(actor, name)) return true;
  return !!actor?.items?.some(i => i.type === "race" && (i.system.description ?? "").includes(name));
}

/** The Hero Point d6 for this actor: explodes; Fae Luck (Grassrunners, Halflings) rerolls 1s. */
export function heroDieFormula(actor) {
  return hasRaceTrait(actor, "Fae Luck") ? "1d6rr1x" : "1d6x";
}

function canUseHeroPoints(actor) {
  return !!actor?.isOwner && actor.system?.heroPoints && (actor.system.heroPoints.remaining ?? 0) > 0;
}

/**
 * Add the Hero Point buttons to a d20 card.
 * @param {ChatMessage} message
 * @param {HTMLElement} html
 */
export function addHeroPointButtons(message, html) {
  const rerollable = message.getFlag(game.system.id, "rerollable");
  if (!rerollable?.actorUuid || message.getFlag(game.system.id, "heroPointUsed")) return;
  const actor = fromUuidSync(rerollable.actorUuid);
  if (!canUseHeroPoints(actor)) return;

  const buttons = [];
  const make = (label, handler) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "last-arc-reroll-button last-arc-hero-button";
    button.textContent = label;
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      for (const b of buttons) b.disabled = true;
      const done = await handler();
      if (!done) for (const b of buttons) b.disabled = false;
    });
    buttons.push(button);
  };

  const originalTotal = message.rolls?.[0]?.total ?? null;
  // Curse: Misfortune — "cannot reroll d20 results".
  if (!actor.statuses?.has("cursedMisfortune")) {
    make(i18n("LASTARC.HeroRerollButton"), async () => {
      if (!(await actor.spendHeroPoint({ freeAction: true }))) return false;
      await message.setFlag(game.system.id, "heroPointUsed", true);
      await message.setFlag(game.system.id, "rerollUsed", true);
      const reroll = await new Roll(rerollable.formula).evaluate();
      await reroll.toMessage({
        speaker: message.speaker,
        flavor: `<div class="last-arc-attack"><strong>${i18n("LASTARC.HeroRerollTitle")}</strong>`
          + `<div class="attack-note">${i18n("LASTARC.RerollComparison", { original: originalTotal ?? "?", reroll: reroll.total, kept: reroll.total })}</div></div>`
      });
      return true;
    });
  }
  make(i18n("LASTARC.HeroAddDieButton"), async () => {
    if (!(await actor.spendHeroPoint({ freeAction: true }))) return false;
    await message.setFlag(game.system.id, "heroPointUsed", true);
    const die = await new Roll(heroDieFormula(actor)).evaluate();
    const total = (originalTotal ?? 0) + die.total;
    await die.toMessage({
      speaker: message.speaker,
      flavor: `<div class="last-arc-attack"><strong>${i18n("LASTARC.HeroAddDieTitle")}</strong>`
        + `<div class="attack-note">${i18n("LASTARC.HeroAddDieResult", { original: originalTotal ?? "?", die: die.total, total })}</div></div>`
    });
    return true;
  });

  const content = html.querySelector?.(".message-content") ?? html;
  for (const button of buttons) content?.appendChild?.(button);
}

/**
 * The sheet's Hero Point button: +1d6 to a defence until the start of
 * the actor's next turn, or spend it for something else (prevent death
 * and the roll-card uses have their own buttons).
 */
export async function heroPointDialog(actor) {
  if (!canUseHeroPoints(actor)) {
    ui.notifications?.warn(i18n("LASTARC.HeroPointsNoneLeft", { name: actor?.name ?? "" }));
    return null;
  }
  let choice;
  try {
    choice = await foundry.applications.api.DialogV2.wait({
      window: { title: i18n("LASTARC.HeroPoints") },
      content: `<p>${i18n("LASTARC.HeroPointDialog")}</p>`,
      rejectClose: false,
      buttons: [
        { action: "reflex", label: i18n("LASTARC.HeroDefenceReflex"), default: true },
        { action: "fortitude", label: i18n("LASTARC.HeroDefenceFortitude") },
        { action: "will", label: i18n("LASTARC.HeroDefenceWill") },
        { action: "spend", label: i18n("LASTARC.HeroPointJustSpend") }
      ]
    });
  } catch (err) { return null; }
  if (!choice) return null;
  if (choice === "spend") return actor.spendHeroPoint({ freeAction: true });
  return heroDefence(actor, choice);
}

/** +1d6 (exploding) to one defence until the start of the actor's next turn. */
export async function heroDefence(actor, defence) {
  if (!(await actor.spendHeroPoint({ freeAction: true }))) return null;
  const die = await new Roll(heroDieFormula(actor)).evaluate();
  const label = i18n(`LASTARC.HeroDefence${defence.charAt(0).toUpperCase()}${defence.slice(1)}`);
  const flag = game.system.id;
  const existing = actor.effects.filter(e => e.getFlag(flag, "turnEffect") === `heroDefence.${defence}`).map(e => e.id);
  if (existing.length) await actor.deleteEmbeddedDocuments("ActiveEffect", existing);
  await actor.createEmbeddedDocuments("ActiveEffect", [{
    name: i18n("LASTARC.HeroDefenceEffect", { defence: label, bonus: die.total }),
    img: "icons/svg/upgrade.svg",
    changes: [{ key: `system.defences.${defence}.misc`, mode: 2, value: String(die.total) }],
    flags: { [flag]: { turnEffect: `heroDefence.${defence}` } }
  }]);
  await die.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `<div class="last-arc-attack"><strong>${i18n("LASTARC.HeroPoints")}</strong>`
      + `<div class="attack-note">${i18n("LASTARC.HeroDefenceApplied", { name: actor.name, defence: label, bonus: die.total })}</div></div>`
  });
  return die.total;
}
