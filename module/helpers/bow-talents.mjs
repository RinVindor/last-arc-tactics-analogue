/**
 * Shikari bow talents (Chapter 12, Marksman and Skirmisher trees).
 *
 *  - Sharpshot: once per encounter, a single bow or crossbow attack as a
 *    minor action (an option in the attack dialog; spends the minor action).
 *  - Apex Arrow: once per encounter, a single bow or crossbow attack
 *    against a target within point-blank range and every creature
 *    between you and it. Ignores DR. (An option in the attack dialog.)
 *  - Crossfire: once per turn, a missed bow or crossbow attack may be
 *    rerolled against a new target standing directly between you and
 *    the first. Not with area attacks. (Asked right after the miss.)
 *  - Repelling Shot: once per encounter, after Fallback's disengage, a
 *    bow or crossbow attack against the opponent (a button on a card).
 *  - Deflecting Shot: once per turn, as a reaction, oppose a successful
 *    ranged attack against you or an ally within point-blank range with
 *    a bow or crossbow attack roll; beating it negates the attack. Not
 *    against area attacks. (The talent's Use button.)
 *
 * Line of sight is left to the table: a scene's walls aren't checked.
 */

import { hasTalent, talentUsesSpent, spendTalentUse, isBowOrCrossbow } from "./talents.mjs";
import { getActorToken } from "./threat.mjs";
import { rangePenalty } from "./cover-range.mjs";
import { currentTurnKey } from "./counterattacks.mjs";
import { checkActionLimit } from "./action-limits.mjs";
import { effectiveGrip } from "./weapon-size.mjs";
import { itemRules } from "./gear-rules.mjs";
import { sameSide } from "./talent-marks.mjs";

const SYS = () => game.system.id;
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const REPELLING_FLAG = "repellingShotOffer";

/* -------------------------------------------- */
/*  Shared                                       */
/* -------------------------------------------- */

/** The bow or crossbow the actor has equipped, if any. */
export function equippedBow(actor) {
  return actor?.items?.find(i => i.type === "weapon" && i.system.equipped && isBowOrCrossbow(i)) ?? null;
}

function usedThisTurn(actor, key) {
  const k = currentTurnKey();
  return !!k && actor.getFlag(SYS(), "talentTurnUses")?.[key] === k;
}

async function markTurnUse(actor, key) {
  const k = currentTurnKey();
  if (k) await actor.setFlag(SYS(), "talentTurnUses", { ...(actor.getFlag(SYS(), "talentTurnUses") ?? {}), [key]: k });
}

function encounterUseLeft(actor, key) {
  return talentUsesSpent(actor, key, "encounter") < 1;
}

/** Whether `targetToken` is within the weapon's point-blank range of `fromToken`. */
export function withinPointBlank(actor, weapon, fromToken, targetToken) {
  const range = rangePenalty(actor, weapon, fromToken, targetToken);
  return !!range && !range.beyond && range.band === "pointBlank";
}

/**
 * Tokens of creatures standing directly between two tokens: the line from
 * centre to centre passes through their square (a little inside its edge,
 * so a line that only grazes a corner doesn't count). Nearest first.
 */
export function tokensBetween(fromToken, toToken) {
  if (!fromToken || !toToken || !canvas?.ready) return [];
  const size = canvas.grid?.size || 100;
  const centre = (t) => {
    const d = t.document ?? t;
    return { x: d.x + (d.width ?? 1) * size / 2, y: d.y + (d.height ?? 1) * size / 2 };
  };
  const a = centre(fromToken), b = centre(toToken);
  const inset = size * 0.1;
  const hits = [];
  for (const t of canvas.tokens.placeables) {
    if (t === fromToken || t === toToken || !t.actor || t.document.hidden) continue;
    if (t.document.id === fromToken.document?.id || t.document.id === toToken.document?.id) continue;
    const d = t.document;
    const rect = { left: d.x + inset, top: d.y + inset, right: d.x + d.width * size - inset, bottom: d.y + d.height * size - inset };
    const enter = segmentEntersRect(a, b, rect);
    if (enter !== null) hits.push({ token: t, at: enter });
  }
  return hits.sort((x, y) => x.at - y.at).map(h => h.token);
}

/** Liang-Barsky clip: where (0..1) the segment a-b first enters the rectangle, or null. */
function segmentEntersRect(a, b, r) {
  const dx = b.x - a.x, dy = b.y - a.y;
  let t0 = 0, t1 = 1;
  const edges = [[-dx, a.x - r.left], [dx, r.right - a.x], [-dy, a.y - r.top], [dy, r.bottom - a.y]];
  for (const [p, q] of edges) {
    if (p === 0) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return null; if (t > t0) t0 = t; }
    else { if (t < t0) return null; if (t < t1) t1 = t; }
  }
  return t0 <= t1 ? t0 : null;
}

/* -------------------------------------------- */
/*  Attack options: Sharpshot and Apex Arrow     */
/* -------------------------------------------- */

/** Extra checkboxes for the attack dialog (dice/attacks.mjs). */
export function bowTalentOptions(actor, weapon) {
  if (!isBowOrCrossbow(weapon)) return [];
  const options = [];
  if (hasTalent(actor, "Sharpshot") && encounterUseLeft(actor, "sharpshot")) {
    options.push({ key: "sharpshot", label: i18n("LASTARC.AtkOptSharpshot") });
  }
  if (hasTalent(actor, "Apex Arrow") && encounterUseLeft(actor, "apexArrow")) {
    options.push({ key: "apexArrow", label: i18n("LASTARC.AtkOptApexArrow") });
  }
  return options;
}

/**
 * Check and pay for the chosen bow talent options before the attack rolls.
 * @returns {Promise<{sharpshot: boolean, apexArrow: boolean, extraTargets: Token[], notes: string[]}|null>}
 *   null when the attack should stop.
 */
export async function prepareBowTalents(actor, weapon, opt, { firstTarget, conflicts = false } = {}) {
  const sharpshot = !!opt.sharpshot && isBowOrCrossbow(weapon) && hasTalent(actor, "Sharpshot");
  const apexArrow = !!opt.apexArrow && isBowOrCrossbow(weapon) && hasTalent(actor, "Apex Arrow");
  const out = { sharpshot, apexArrow, extraTargets: [], notes: [] };
  if (!sharpshot && !apexArrow) return out;
  if ((sharpshot && apexArrow) || (apexArrow && conflicts)) {
    ui.notifications?.warn(i18n("LASTARC.AtkOptionsConflict"));
    return null;
  }
  if (apexArrow) {
    const me = getActorToken(actor);
    if (!firstTarget || !me || !withinPointBlank(actor, weapon, me, firstTarget)) {
      ui.notifications?.warn(i18n("LASTARC.TalentApexArrowRange", { name: actor.name }));
      return null;
    }
    out.extraTargets = tokensBetween(me, firstTarget);
    await spendTalentUse(actor, "apexArrow", "encounter");
    out.notes.push(i18n("LASTARC.AtkNoteApexArrow", { count: out.extraTargets.length }));
  }
  if (sharpshot) {
    if (game.combat?.started && !(await actor.spendAction("minor"))) {
      ui.notifications?.warn(i18n("LASTARC.TalentSharpshotNoMinor", { name: actor.name }));
      return null;
    }
    await spendTalentUse(actor, "sharpshot", "encounter");
    out.notes.push(i18n("LASTARC.AtkNoteSharpshot"));
  }
  return out;
}

/* -------------------------------------------- */
/*  Crossfire                                    */
/* -------------------------------------------- */

/**
 * After a missed single-target bow or crossbow attack: offer a reroll
 * against a creature directly between the attacker and the first target.
 * @returns {Promise<Token|null>} The new target, once the use is spent.
 */
export async function crossfireTarget(actor, weapon, { outcome, target, areaAttack = false }) {
  if (["hit", "critical"].includes(outcome) || areaAttack || !target || !isBowOrCrossbow(weapon)) return null;
  if (!hasTalent(actor, "Crossfire") || usedThisTurn(actor, "crossfire")) return null;
  const me = getActorToken(actor);
  const between = tokensBetween(me, target);
  if (!between.length) return null;
  const choices = between.map((t, i) => `<option value="${i}">${escape(t.name)}</option>`).join("");
  let picked = null;
  try {
    picked = await foundry.applications.api.DialogV2.prompt({
      window: { title: "Crossfire" },
      content: `<p>${escape(i18n("LASTARC.TalentCrossfirePrompt", { name: target.name }))}</p><select name="crossfire">${choices}</select>`,
      ok: { label: i18n("LASTARC.TalentCrossfireButton"), callback: (event, button) => button.form.elements.crossfire.value },
      rejectClose: false
    });
  } catch (err) {
    picked = null;
  }
  if (picked === null || picked === undefined) return null;
  const token = between[Number(picked)] ?? null;
  if (!token) return null;
  await markTurnUse(actor, "crossfire");
  return token;
}

/* -------------------------------------------- */
/*  Repelling Shot                               */
/* -------------------------------------------- */

/**
 * Fallback just disengaged: post a Repelling Shot card when it can be
 * used (helpers/movement-talents.mjs).
 * @param {Actor} actor
 * @param {Actor|null} opponent  Whoever damaged them, if known.
 */
export async function offerRepellingShot(actor, opponent = null) {
  if (!hasTalent(actor, "Repelling Shot") || !encounterUseLeft(actor, "repellingShot")) return null;
  const bow = equippedBow(actor);
  if (!bow) return null;
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><strong>Repelling Shot</strong><div class="attack-note">${
      i18n("LASTARC.TalentRepellingShotOffer", { name: escape(actor.name), opponent: escape(opponent?.name ?? i18n("LASTARC.TalentRepellingShotOpponent")) })}</div></div>`,
    flags: { [SYS()]: { [REPELLING_FLAG]: { actorUuid: actor.uuid, opponentUuid: opponent?.uuid ?? null, done: false } } }
  });
}

async function repellingShotFromCard(message, button) {
  const data = message.getFlag(SYS(), REPELLING_FLAG);
  const actor = data ? fromUuidSync(data.actorUuid) : null;
  if (!actor?.isOwner || data.done) return;
  if (!encounterUseLeft(actor, "repellingShot")) {
    ui.notifications?.warn(i18n("LASTARC.TalentNoUsesLeft", { talent: "Repelling Shot", name: actor.name }));
    return;
  }
  const bow = equippedBow(actor);
  if (!bow) { ui.notifications?.warn(i18n("LASTARC.TalentNeedsBow", { talent: "Repelling Shot", name: actor.name })); return; }
  // Aim at the opponent when it's on the scene; otherwise the user's own target.
  const opponent = data.opponentUuid ? fromUuidSync(data.opponentUuid) : null;
  const token = opponent ? getActorToken(opponent) : null;
  if (token) token.setTarget(true, { releaseOthers: true });
  if (!game.user.targets.size) { ui.notifications?.warn(i18n("LASTARC.TalentNeedsTarget", { talent: "Repelling Shot" })); return; }
  button.disabled = true;
  const roll = await bow.rollAttack();
  if (!roll) { button.disabled = false; return; }
  await spendTalentUse(actor, "repellingShot", "encounter");
  const flags = { [`flags.${SYS()}.${REPELLING_FLAG}.done`]: true };
  if (message.isOwner) await message.update(flags);
}

/* -------------------------------------------- */
/*  Deflecting Shot                              */
/* -------------------------------------------- */

/**
 * Deflecting Shot's Use button: protect the targeted ally (within
 * point-blank range) or, with no ally targeted, yourself.
 */
async function useDeflectingShot(item) {
  const actor = item.actor;
  if (!checkActionLimit(actor, "reaction")) return null;
  const bow = equippedBow(actor);
  if (!bow) { ui.notifications?.warn(i18n("LASTARC.TalentNeedsBow", { talent: item.name, name: actor.name })); return null; }
  if (usedThisTurn(actor, "deflectingShot")) {
    ui.notifications?.warn(i18n("LASTARC.TalentOncePerTurn", { talent: item.name, name: actor.name }));
    return null;
  }
  const targeted = Array.from(game.user.targets).find(t => t.actor && t.actor !== actor) ?? null;
  const protecting = targeted?.actor ?? actor;
  if (protecting !== actor) {
    const me = getActorToken(actor);
    if (!sameSide(actor, protecting)) { ui.notifications?.warn(i18n("LASTARC.TalentDeflectingShotAlly", { name: protecting.name })); return null; }
    if (!me || !withinPointBlank(actor, bow, me, targeted)) {
      ui.notifications?.warn(i18n("LASTARC.TalentDeflectingShotRange", { name: protecting.name }));
      return null;
    }
  }
  const incoming = protecting.getFlag(SYS(), "incomingAttack");
  if (!incoming || incoming.spell) { ui.notifications?.warn(i18n("LASTARC.OutcomeNoIncomingAttack")); return null; }
  if (!incoming.ranged || incoming.area) {
    ui.notifications?.warn(i18n("LASTARC.TalentDeflectingShotRanged", { name: incoming.attackerName ?? "?" }));
    return null;
  }
  if (incoming.attackerUuid === actor.uuid) { ui.notifications?.warn(i18n("LASTARC.OutcomeNoIncomingAttack")); return null; }
  if (game.combat?.started && !(await actor.spendAction("reaction"))) return null;
  await markTurnUse(actor, "deflectingShot");

  const { resolveAttackRoll, postD20Roll, onSuccessfulDefence } = await import("../dice.mjs");
  const { undoFor } = await import("./guard-talents.mjs");
  const skill = actor.system.weaponSkills?.[effectiveGrip(bow, actor).skill];
  const result = await resolveAttackRoll({
    actor,
    skillTotal: skill?.total ?? 0,
    modifier: bow.system.totalAtkBonus ?? bow.system.materialAtkBonus ?? 0,
    fixedDefence: incoming.total,
    noTarget: true,
    rerollOnes: itemRules(bow, "rerollNatural1").length > 0
  });
  const success = ["hit", "critical"].includes(result.outcome);
  const notes = [];
  if (success) {
    if (protecting === actor) notes.push(...await onSuccessfulDefence(actor, incoming));
    else {
      const dealt = await undoFor(actor, protecting, incoming);
      notes.push(dealt !== null ? i18n("LASTARC.DefenceUndoneDamage", { name: protecting.name, dealt }) : i18n("LASTARC.TalentDeflectingShotNegated", { name: protecting.name }));
    }
  }
  const lines = [`<div class="last-arc-attack"><strong>${escape(bow.name)}</strong> — Deflecting Shot`,
    `<div class="attack-target">${i18n("LASTARC.TalentDeflectingShotVs", { name: escape(protecting.name), attacker: escape(incoming.attackerName ?? "?"), total: incoming.total })}</div>`,
    `<div class="attack-outcome outcome-${success ? "hit" : "miss"}">${i18n(success ? "LASTARC.TalentDeflectingShotSuccess" : "LASTARC.TalentDeflectingShotFail")}</div>`,
    ...notes.map(n => `<div class="attack-note">${n}</div>`), `</div>`];
  await postD20Roll(result.roll, { actor, flavor: lines.join("") });
  return result.roll;
}

export const BOW_TALENT_USES = {
  "Deflecting Shot": useDeflectingShot
};

/** Repelling Shot buttons on their cards. */
export function registerBowTalentHooks() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const data = message.getFlag(SYS(), REPELLING_FLAG);
    if (!data || data.done) return;
    const actor = fromUuidSync(data.actorUuid);
    if (!actor?.isOwner) return;
    const content = html.querySelector?.(".message-content") ?? html;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "last-arc-reroll-button";
    button.textContent = i18n("LASTARC.TalentRepellingShotButton");
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      await repellingShotFromCard(message, button);
    });
    content?.appendChild?.(button);
  });
}
