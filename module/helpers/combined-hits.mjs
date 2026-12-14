/**
 * Combined hits (Chapter 12): damage from more than one attack treated
 * as a single attack for overcoming DR and the Break Threshold.
 *
 *  - Blade Flurry (Blade Dancer): during a turn you made a Perform Dance
 *    check, your combos with the same weapon against the same target
 *    count as one attack. Read here as every hit with that weapon on that
 *    target during your turn (the first attack and its combos).
 *  - Collaborator (Purloiner): instead of disengaging with Accomplice,
 *    make one melee attack with the Light weapon skill; its damage and
 *    the ally's hit count as one attack.
 *
 * How: every recorded hit leaves `lastHit` on the target (dice/core.mjs
 * recordIncomingDamage). When the next hit combines with it, the earlier
 * hit's HP, temporary HP and threshold step are given back and both
 * amounts land as one, through the target's DR and Break Threshold.
 */

import { hasTalent } from "./talents.mjs";
import { currentTurnKey } from "./counterattacks.mjs";
import { checkActionLimit } from "./action-limits.mjs";
import { effectiveGrip } from "./weapon-size.mjs";
import { onTarget } from "./talent-marks.mjs";

const SYS = () => game.system.id;
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const LAST_HIT = "lastHit";
const COLLABORATOR_FLAG = "collaboratorAttack";
const DANCED_FLAG = "dancedTurn";

/** What a recorded hit leaves on its target (dice/core.mjs). */
export function lastHitRecord(incoming, result, raw) {
  return {
    attackerUuid: incoming.attackerUuid, weaponUuid: incoming.weaponUuid ?? null, turnKey: incoming.turnKey ?? null,
    raw: raw ?? result.rawAmount ?? 0,
    hp: result.hpBefore - result.hpAfter,
    temp: (result.tempBefore ?? 0) - (result.tempAfter ?? 0),
    step: result.gaugeShifted ? 1 : 0
  };
}

/**
 * The earlier hit this weapon hit combines with, or null.
 * @returns {{raw: number, hp: number, temp: number, step: number, source: string}|null}
 */
export function combinedHitFor(actor, weapon, targetActor) {
  const key = currentTurnKey();
  const last = targetActor?.getFlag?.(SYS(), LAST_HIT);
  if (!key || !last || last.turnKey !== key || weapon?.system?.ranged) return null;
  if ((targetActor.system.resources?.hp?.value ?? 0) <= 0) return null;
  // Blade Flurry: your own earlier hit with this weapon, on a turn you danced.
  if (last.attackerUuid === actor.uuid && last.weaponUuid === weapon.uuid && hasTalent(actor, "Blade Flurry")
      && actor.getFlag(SYS(), DANCED_FLAG) === key && ownTurn(actor)) {
    return { ...last, source: "Blade Flurry" };
  }
  // Collaborator: the ally's hit you joined in on.
  const collab = actor.getFlag(SYS(), COLLABORATOR_FLAG);
  if (collab && collab.turnKey === key && collab.targetUuid === targetActor.uuid && last.attackerUuid !== actor.uuid) {
    return { ...last, source: "Collaborator" };
  }
  return null;
}

/** Give back the earlier hit, so both land together (dice/damage.mjs). */
export async function refundCombinedHit(actor, targetActor, hit) {
  const hp = targetActor.system.resources.hp;
  await onTarget(actor, targetActor, { actorUpdate: {
    "system.resources.hp.value": Math.min(hp.max, hp.value + (hit.hp ?? 0)),
    "system.resources.hp.temp": (hp.temp ?? 0) + (hit.temp ?? 0),
    "system.breakGauge.value": Math.max(0, (targetActor.system.breakGauge?.value ?? 0) - (hit.step ?? 0)),
    [`flags.${SYS()}.lastDamage.reduced`]: true
  } });
  return i18n("LASTARC.CombinedHit", { source: hit.source, name: escape(targetActor.name), raw: hit.raw });
}

function ownTurn(actor) {
  const c = game.combat?.combatant;
  return !!c && (c.actor === actor || c.actor?.id === actor?.id);
}

/** An equipped weapon used with the Light weapon skill. */
function lightWeapon(actor) {
  return actor.items.find(i => i.type === "weapon" && i.system.equipped && !i.system.ranged && effectiveGrip(i, actor).skill === "lightWeapon") ?? null;
}

/**
 * Accomplice with Collaborator: ask whether to attack instead of
 * disengaging. Wraps Accomplice's own Use (helpers/movement-talents.mjs).
 */
export function withCollaborator(disengage) {
  return async (item) => {
    const actor = item.actor;
    if (!hasTalent(actor, "Collaborator")) return disengage(item);
    const weapon = lightWeapon(actor);
    const target = Array.from(game.user.targets)[0] ?? null;
    let choice = "disengage";
    if (weapon) {
      choice = await foundry.applications.api.DialogV2.wait({
        window: { title: "Accomplice" },
        content: `<p>${escape(i18n("LASTARC.TalentCollaboratorPrompt", { weapon: weapon.name }))}</p>`,
        buttons: [
          { action: "attack", label: i18n("LASTARC.TalentCollaboratorAttack"), default: true },
          { action: "disengage", label: i18n("LASTARC.TalentCollaboratorDisengage") }
        ],
        rejectClose: false
      }).catch(() => null);
    }
    if (!choice) return null;
    if (choice === "disengage") return disengage(item);
    return collaboratorAttack(actor, item, weapon, target);
  };
}

async function collaboratorAttack(actor, item, weapon, target) {
  if (!target?.actor) { ui.notifications?.warn(i18n("LASTARC.TalentNeedsTarget", { talent: "Collaborator" })); return null; }
  if (ownTurn(actor)) { ui.notifications?.warn(i18n("LASTARC.TalentNotOnOwnTurn", { talent: item.name, name: actor.name })); return null; }
  const key = currentTurnKey();
  if (key && actor.getFlag(SYS(), "accompliceTurn") === key) {
    ui.notifications?.warn(i18n("LASTARC.TalentOncePerTurn", { talent: item.name, name: actor.name }));
    return null;
  }
  if (!checkActionLimit(actor, "reaction")) return null;
  if (game.combat?.started && !(await actor.spendAction("reaction"))) return null;
  if (key) await actor.setFlag(SYS(), "accompliceTurn", key);
  await actor.setFlag(SYS(), COLLABORATOR_FLAG, { turnKey: key, targetUuid: target.actor.uuid });
  let roll = null;
  try {
    roll = await weapon.rollAttack();
  } finally {
    await actor.unsetFlag(SYS(), COLLABORATOR_FLAG);
  }
  // Conspirator: a hit lets you disengage as a reaction (its own Use button).
  if (roll?.lastArcHit && hasTalent(actor, "Conspirator")) {
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="last-arc-attack"><strong>Conspirator</strong><div class="attack-note">${
      i18n("LASTARC.TalentConspiratorAfterCollaborator", { name: escape(actor.name) })}</div></div>` });
  }
  return roll;
}
