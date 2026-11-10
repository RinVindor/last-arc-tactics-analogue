/**
 * Who an area hits (Chapter 8/9): talents that change a spell's or a
 * performance's area once it's on the canvas, and Chain Lightning's jumps.
 *
 *  - Pianissimo (Minstrel): "Whenever you use a Perform Instrument check,
 *    you may choose to exclude any number of targets in range."
 *  - Spellshape (Elementalist): "As a minor action, you may exclude a
 *    number of targets, equal to your Mnd modifier, from the next red
 *    magick spell you cast within the same turn." Asked when the spell's
 *    area is placed, and the minor action is spent then.
 *  - Fortissimo (Minstrel): "When making a Perform Instrument check, you
 *    may choose a single target up to 12 squares away, rather than the
 *    normal area." Offered instead of placing the area.
 *  - Monologue (Mediator): "When you make a Perform Oratory check, you
 *    may choose to affect creatures in a 6 square cone, rather than the
 *    normal range."
 *
 * A creature left out gets a hole cut in the area Region over its
 * squares, so the area itself shows who it skips; the area's targets
 * update to match (helpers/area-template.mjs). Players can't edit a
 * Region, so the hole is cut through the GM when need be.
 *
 * "All enemies within 6 squares" / "All allies within 6 squares" (Black
 * Hole, Inferno, Healing Wind...): once the area is placed, every
 * creature on the wrong side gets a hole the same way, with no prompt.
 * Sides come from helpers/sides.mjs (Neutral is nobody's ally or enemy,
 * Secret uses its hidden side, a charmed creature its charmer's). The
 * caster counts as their own ally.
 *
 * Chain Lightning: "whenever the check beats a target's Ref Defence,
 * this spell randomly targets the closest creature within 2 squares of
 * the spell's last target" (up to the tier's limit). It never targets
 * the caster, the same creature twice, or a creature immune to electric
 * damage, and prefers drenched creatures and ones weak to electric.
 */

import { hasFeature } from "./gear-rules.mjs";
import { runAsGM } from "./summoning.mjs";
import { squaresBetween } from "./threat.mjs";
import { damageAffinityFor } from "./status-immunity.mjs";
import { getActorToken } from "./threat.mjs";
import { sideOf, areAllies, areEnemies, SIDE } from "./sides.mjs";

const SYS = () => game.system.id;
const i18n = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const escape = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/* -------------------------------------------- */
/*  Before placing: Fortissimo, Monologue        */
/* -------------------------------------------- */

async function confirm(title, text) {
  try {
    return await foundry.applications.api.DialogV2.confirm({ window: { title }, content: `<p>${escape(text)}</p>` });
  } catch (err) {
    return false;
  }
}

/**
 * Before an area is placed for this item: Fortissimo's single target, or
 * Monologue's 6-square cone.
 * @returns {Promise<{skip: boolean, area: {shape: string, size: number}|null}>}
 *   skip: don't place an area at all; area: use this area instead.
 */
export async function areaChoiceBeforePlacing(item) {
  const actor = item.actor;
  if (!actor || item.type !== "performance") return { skip: false, area: null };
  const method = item.system.method;
  if (method === "instrument" && hasFeature(actor, "Fortissimo")
      && await confirm("Fortissimo", i18n("LASTARC.AreaFortissimoPrompt", { name: item.name }))) {
    ui.notifications?.info(i18n("LASTARC.AreaFortissimoTarget"));
    return { skip: true, area: null };
  }
  if (method === "oratory" && hasFeature(actor, "Monologue")
      && await confirm("Monologue", i18n("LASTARC.AreaMonologuePrompt", { name: item.name }))) {
    return { skip: false, area: { shape: "cone", size: 6 } };
  }
  return { skip: false, area: null };
}

/* -------------------------------------------- */
/*  After placing: leave creatures out           */
/* -------------------------------------------- */

/** Who may leave creatures out of this item's area, and how many: {talent, max, minor} or null. */
function leaveOutRule(item) {
  const actor = item.actor;
  if (!actor) return null;
  if (item.type === "performance" && item.system.method === "instrument" && hasFeature(actor, "Pianissimo")) {
    return { talent: "Pianissimo", max: Infinity, minor: false };
  }
  if (item.type === "spell" && item.system.school === "red" && hasFeature(actor, "Spellshape")) {
    const max = Math.max(0, Number(actor.system.attributes?.mnd?.mod) || 0);
    return max > 0 ? { talent: "Spellshape", max, minor: true } : null;
  }
  return null;
}

/** Pick the tokens to leave out (up to `max`). */
async function pickLeftOut(rule, tokens) {
  const limit = Number.isFinite(rule.max) ? i18n("LASTARC.AreaLeaveOutLimit", { max: rule.max }) : "";
  const rows = tokens.map(t => `<label style="display:block"><input type="checkbox" name="leave" value="${t.id}"> ${escape(t.name)}</label>`).join("");
  try {
    return await foundry.applications.api.DialogV2.prompt({
      window: { title: rule.talent },
      content: `<p>${escape(i18n("LASTARC.AreaLeaveOutPrompt"))} ${escape(limit)}</p>${rows}`,
      ok: { callback: (event, button) => [...button.form.querySelectorAll("input[name=leave]:checked")].map(i => i.value) }
    });
  } catch (err) {
    return [];
  }
}

/** A hole over each token's squares. */
function holesFor(tokens) {
  const grid = canvas.scene.grid.size || 100;
  return tokens.map(t => ({
    type: "rectangle", x: t.document.x, y: t.document.y,
    width: (t.document.width ?? 1) * grid, height: (t.document.height ?? 1) * grid,
    rotation: 0, hole: true
  }));
}

/** GM side: add hole shapes to an area Region. */
export const AREA_GM_OPS = {
  async cutAreaHoles({ regionUuid, holes }) {
    const region = await fromUuid(regionUuid);
    if (!region?.getFlag(SYS(), "areaTemplate") || !Array.isArray(holes)) return false;
    await region.update({ shapes: [...region.shapes.map(s => s.toObject()), ...holes.map(h => ({ ...h, hole: true }))] });
    return true;
  }
};

/** Cut holes over these tokens in an area Region (through the GM if need be). */
async function cutHoles(item, region, tokens) {
  const holes = holesFor(tokens);
  if (region.canUserModify(game.user, "update")) await AREA_GM_OPS.cutAreaHoles({ regionUuid: region.uuid, holes });
  else await runAsGM("cutAreaHoles", { summonerUuid: item.actor.uuid, regionUuid: region.uuid, holes });
}

/** "enemies" or "allies" for an area that only hits one side, else null. */
export function sideFilterOf(item) {
  const target = String(item?.system?.target ?? "");
  if (/\ball enemies\b/i.test(target)) return "enemies";
  if (/\ball allies\b/i.test(target)) return "allies";
  return null;
}

/**
 * After an "all enemies" / "all allies" area is placed: cut holes over
 * every creature on the wrong side. Returns the tokens still targeted.
 * @param {Item} item
 * @param {RegionDocument} region
 * @param {Token[]} targeted
 * @returns {Promise<Token[]>}
 */
export async function sideFilterStep(item, region, targeted) {
  const filter = sideFilterOf(item);
  if (!filter || !targeted.length || !item.actor) return targeted;
  const caster = getActorToken(item.actor) ?? item.actor.prototypeToken;
  // A Neutral caster has no allies or enemies: leave the area as placed.
  if (sideOf(caster) === SIDE.NONE) {
    ui.notifications?.warn(i18n("LASTARC.AreaSideNoSide", { name: item.actor.name }));
    return targeted;
  }
  const keep = (t) => filter === "enemies"
    ? areEnemies(caster, t)
    : (t.actor === item.actor || areAllies(caster, t));
  const left = targeted.filter(t => !keep(t));
  if (!left.length) return targeted;
  await cutHoles(item, region, left);
  const kept = targeted.filter(t => keep(t));
  canvas.tokens.setTargets(kept.map(t => t.id));
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: item.actor }),
    content: `<div class="last-arc-attack"><strong>${escape(item.name)}</strong><div class="attack-note">${
      i18n(filter === "enemies" ? "LASTARC.AreaEnemiesOnly" : "LASTARC.AreaAlliesOnly",
        { item: escape(item.name), names: left.map(t => escape(t.name)).join(", ") })}</div></div>`
  });
  return kept;
}

/**
 * After an area is placed: Pianissimo / Spellshape may leave creatures
 * out. Returns the tokens still targeted.
 * @param {Item} item
 * @param {RegionDocument} region
 * @param {Token[]} targeted
 * @returns {Promise<Token[]>}
 */
export async function leaveOutStep(item, region, targeted) {
  const rule = leaveOutRule(item);
  if (!rule || !targeted.length) return targeted;
  let ids = await pickLeftOut(rule, targeted);
  if (!ids?.length) return targeted;
  if (ids.length > rule.max) {
    ui.notifications?.warn(i18n("LASTARC.AreaLeaveOutTooMany", { talent: rule.talent, max: rule.max }));
    ids = ids.slice(0, rule.max);
  }
  // Spellshape is a minor action.
  if (rule.minor && !(await item.actor.spendAction("minor"))) {
    ui.notifications?.warn(i18n("LASTARC.AreaLeaveOutNoMinor", { talent: rule.talent }));
    return targeted;
  }
  const left = targeted.filter(t => ids.includes(t.id));
  await cutHoles(item, region, left);
  const kept = targeted.filter(t => !ids.includes(t.id));
  canvas.tokens.setTargets(kept.map(t => t.id));
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: item.actor }),
    content: `<div class="last-arc-attack"><strong>${escape(rule.talent)}</strong><div class="attack-note">${
      i18n("LASTARC.AreaLeftOut", { item: escape(item.name), names: left.map(t => escape(t.name)).join(", ") })}</div></div>`
  });
  return kept;
}

/* -------------------------------------------- */
/*  Chain Lightning                              */
/* -------------------------------------------- */

/** The highest tier a total reaches, from system.tier1..6. */
function reachedTierOf(spell, total) {
  const tiers = [1, 2, 3, 4, 5, 6].map(n => spell.system[`tier${n}`]).filter(t => t?.label);
  let best = null;
  for (const t of tiers) if (t.threshold === null || t.threshold === undefined || total >= t.threshold) best = t;
  return best;
}

/**
 * Chain Lightning's jumps: the tokens the spell goes on to, after the
 * first target, while each one's Ref is beaten.
 * @param {Actor} caster
 * @param {Item} spell
 * @param {Token} first          The chosen target.
 * @param {number} castTotal
 * @param {(actor: Actor) => number|null} defenceOf  The Defence the spell checks.
 * @returns {Token[]}
 */
export function chainTargets(caster, spell, first, castTotal, defenceOf) {
  const tier = reachedTierOf(spell, castTotal);
  const jump = tier?.label?.match(/randomly targets the closest creature within (\d+) squares? of the spell's last target/i);
  if (!jump || !first?.actor || !canvas?.ready) return [];
  const reach = Number(jump[1]);
  const limit = Number(tier.label.match(/(?:no more than|up to) (\d+) creatures/i)?.[1] ?? 3);
  const type = spell.system.damage?.type || null;
  const chain = [first];
  let last = first;
  while (chain.length < limit) {
    const lastDefence = defenceOf(last.actor);
    if (lastDefence === null || castTotal < lastDefence) break;
    const pool = canvas.tokens.placeables.filter(t => t.actor && !t.document.hidden && !chain.includes(t)
      && t.actor !== caster && damageAffinityFor(t.actor, type) !== "immune"
      && squaresBetween(last, t) <= reach);
    if (!pool.length) break;
    // Drenched or weak to electric first, "even if another creature is closer".
    const favoured = pool.filter(t => t.actor.statuses?.has("drenched") || damageAffinityFor(t.actor, type) === "weak");
    const candidates = favoured.length ? favoured : pool;
    const nearest = Math.min(...candidates.map(t => squaresBetween(last, t)));
    const closest = candidates.filter(t => squaresBetween(last, t) === nearest);
    const next = closest[Math.floor(Math.random() * closest.length)];
    chain.push(next);
    last = next;
  }
  return chain.slice(1);
}
