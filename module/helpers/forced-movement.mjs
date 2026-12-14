/**
 * Forced movement: pushes, pulls, landing and teleporting a creature
 * that isn't moving itself. "Forced movement never provokes
 * counterattacks, unless otherwise stated" (p.162), and it never costs
 * the creature any of its own movement (helpers/movement.mjs skips any
 * move made with the lastArcForced option).
 *
 * Rules used:
 *  - A push goes "directly away" from its source, square by square, in
 *    the nearest of the 8 grid directions. A pull comes straight toward
 *    it. A wall, the edge of the scene or a creature in the way stops it
 *    there, with no extra damage: the book has none for a collision
 *    (user ruling, 2026-11-10).
 *  - Falling Damage (Chapter 15): "make an attack roll (d20+20) against
 *    its Fort Defence. If the attack hits, the creature takes 1d6
 *    unaspected damage for every 2 squares fallen (to a maximum of 20d6).
 *    Otherwise, the creature instead takes only half damage. A creature
 *    that takes damage from falling always lands prone." The scene
 *    doesn't know how high the ground is, so a push card carries a
 *    "Fall" button the GM uses when the push sends a creature off a
 *    height.
 *  - Aqua Blast, Tidal Wave, Torrent: beating Ref and Fort moves the
 *    target "2 squares directly away from you, as well as an additional
 *    2 squares for every 5 points by which your check beat their Fort
 *    Defence (maximum 6 squares)". Overflow (Initiate): "every 2 points,
 *    rather than 5" for green magick.
 *  - Gravity: "If the target is actively flying, they must immediately
 *    land in the nearest available square(s). This movement does not
 *    provoke counterattacks."
 *  - Whirlwind: "The target falls prone when this effect ends."
 *  - Entangle: a secondary action Unarmed check (grapple modifiers)
 *    against the caster's Spellcraft total ends it; failing deals 2d6
 *    piercing. Tanglevine makes that a primary action. Taken with the
 *    Break Free action.
 *  - Teleport: the reached tier sets the largest size and the distance;
 *    the caster clicks the destination square.
 *  - Bull Rush (technick): "You may push a target, no more than 1 size
 *    category larger than you, back 1 square after a successful attack
 *    made with a charge" (a Push button on the attack's Bull Rush card).
 *
 * Moving a token the user doesn't own goes through the GM relay.
 */

import { runAsGM } from "./summoning.mjs";
import { getActorToken } from "./threat.mjs";
import { tokensAt, canEndIn } from "./movement-paths.mjs";
import { sizeIndex } from "./riding.mjs";
import { hasFeature } from "./gear-rules.mjs";
import { hyperJumpFallReduction } from "./talent-marks.mjs";
import { LAST_ARC } from "./config.mjs";
import { isNamed } from "./item-keys.mjs";

const SYS = "last-arc-tactics-analogue";
const FALL_BUTTON = "data-last-arc-fall";
const TELEPORT_FLAG = "teleportOffer";
const i18n = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const escape = (s) => (foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s ?? "")) : String(s ?? ""));
const gridSize = () => canvas?.grid?.size || 100;

/* -------------------------------------------- */
/*  Moving the token                             */
/* -------------------------------------------- */

/**
 * Put a token somewhere as forced movement (no budget, no
 * counterattacks), through the GM when this user can't move it.
 * @param {TokenDocument} tokenDoc
 * @param {{x?: number, y?: number, elevation?: number}} update
 * @param {Actor} requester  An actor the user owns (for the GM relay's permission check).
 */
export async function placeToken(tokenDoc, update, requester) {
  if (!tokenDoc) return false;
  if (tokenDoc.isOwner) {
    await tokenDoc.update(update, { lastArcForced: true });
    return true;
  }
  const result = await runAsGM("forceMoveToken", { summonerUuid: requester?.uuid, tokenUuid: tokenDoc.uuid, update });
  return !!result;
}

export const FORCED_MOVEMENT_GM_OPS = {
  async forceMoveToken({ tokenUuid, update }) {
    const tokenDoc = await fromUuid(tokenUuid);
    if (!tokenDoc || tokenDoc.documentName !== "Token") return false;
    const clean = {};
    for (const key of ["x", "y", "elevation"]) if (Number.isFinite(update?.[key])) clean[key] = update[key];
    if (!Object.keys(clean).length) return false;
    await tokenDoc.update(clean, { lastArcForced: true });
    return true;
  }
};

/** Whether moving a token's centre from a to b crosses a wall that blocks movement. */
export function wallBetween(a, b) {
  const backend = CONFIG.Canvas?.polygonBackends?.move;
  if (!backend?.testCollision) return false;
  try {
    return !!backend.testCollision(a, b, { type: "move", mode: "any" });
  } catch (err) {
    return false;
  }
}

export function centreOf(position) {
  const size = gridSize();
  return { x: position.x + (position.width ?? 1) * size / 2, y: position.y + (position.height ?? 1) * size / 2 };
}

export function insideScene(position) {
  const rect = canvas?.dimensions?.sceneRect;
  if (!rect) return true;
  const size = gridSize();
  return position.x >= rect.x && position.y >= rect.y
    && position.x + (position.width ?? 1) * size <= rect.x + rect.width
    && position.y + (position.height ?? 1) * size <= rect.y + rect.height;
}

/** The nearest of the 8 grid directions from one point toward another. */
export function gridDirection(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (!dx && !dy) return null;
  const angle = Math.atan2(dy, dx);
  const octant = Math.round(angle / (Math.PI / 4));
  return { dx: Math.round(Math.cos(octant * Math.PI / 4)), dy: Math.round(Math.sin(octant * Math.PI / 4)) };
}

/**
 * Where a token ends up moved `squares` squares in a direction, stopping
 * before a wall, the scene edge or a creature.
 * @returns {{position: {x, y}, moved: number, blockedBy: string|null}}
 */
export function forcedDestination(tokenDoc, direction, squares) {
  const size = gridSize();
  let current = { x: tokenDoc.x, y: tokenDoc.y, width: tokenDoc.width, height: tokenDoc.height };
  let moved = 0;
  let blockedBy = null;
  for (let step = 1; step <= squares; step++) {
    const next = { ...current, x: current.x + direction.dx * size, y: current.y + direction.dy * size };
    if (!insideScene(next)) { blockedBy = i18n("LASTARC.PushBlockedEdge"); break; }
    if (wallBetween(centreOf(current), centreOf(next))) { blockedBy = i18n("LASTARC.PushBlockedWall"); break; }
    const creature = tokensAt(tokenDoc, next).find(t => !canEndIn(t));
    if (creature) { blockedBy = creature.name; break; }
    current = next;
    moved = step;
  }
  return { position: { x: current.x, y: current.y }, moved, blockedBy };
}

/**
 * Push a token away from a source (or pull it toward it).
 * @param {TokenDocument} tokenDoc
 * @param {{x, y}} sourcePoint  The source's centre.
 * @param {number} squares
 * @param {object} [options]
 * @param {boolean} [options.pull]
 * @param {Actor} [options.requester]
 * @returns {Promise<string>} a chat note (with a Fall button)
 */
export async function pushToken(tokenDoc, sourcePoint, squares, { pull = false, requester = null } = {}) {
  const name = escape(tokenDoc.name);
  const target = centreOf(tokenDoc);
  const direction = pull ? gridDirection(target, sourcePoint) : gridDirection(sourcePoint, target);
  if (!direction || !(squares > 0)) return i18n("LASTARC.PushNoDirection", { name });
  const { position, moved, blockedBy } = forcedDestination(tokenDoc, direction, squares);
  if (moved > 0) await placeToken(tokenDoc, position, requester);
  const key = pull ? "LASTARC.PullDone" : "LASTARC.PushDone";
  let note = i18n(key, { name, squares: moved });
  if (blockedBy && moved < squares) note += ` ${i18n("LASTARC.PushStopped", { by: escape(blockedBy), wanted: squares })}`;
  return note + fallButton(tokenDoc);
}

/* -------------------------------------------- */
/*  Falling                                      */
/* -------------------------------------------- */

/** A small "Fall" button for the GM, wired up by the chat hook below. */
export function fallButton(tokenDoc) {
  return ` <button type="button" class="last-arc-reroll-button last-arc-fall-button" ${FALL_BUTTON}="${tokenDoc.uuid}">${i18n("LASTARC.FallButton")}</button>`;
}

/**
 * Falling Damage: d20+20 against Fort; 1d6 per 2 squares fallen (max
 * 20d6), half on a miss; lands prone if it took damage.
 */
export async function rollFall(actor, squares) {
  if (!actor || !(squares > 0)) return null;
  // Hyper Jump 2 (Dragoon): counts as having fallen 2 squares less.
  const reduction = Math.min(squares, hyperJumpFallReduction(actor));
  const dice = Math.min(20, Math.floor((squares - reduction) / 2));
  const fort = Number(actor.system?.defences?.fortitude?.total) || 0;
  const attack = await new Roll("1d20 + 20").evaluate();
  const hit = attack.total >= fort;
  let damage = 0;
  let damageRoll = null;
  if (dice > 0) {
    damageRoll = await new Roll(`${dice}d6`).evaluate();
    damage = hit ? damageRoll.total : Math.floor(damageRoll.total / 2);
  }
  const lines = [
    ...(reduction > 0 ? [i18n("LASTARC.FallHyperJump", { squares: reduction })] : []),
    i18n("LASTARC.FallAttack", { total: attack.total, fort, result: i18n(hit ? "LASTARC.FallHit" : "LASTARC.FallMiss") }),
    dice > 0 ? i18n("LASTARC.FallDamage", { dice, rolled: damageRoll.total, damage }) : i18n("LASTARC.FallTooShort")
  ];
  if (damage > 0) {
    const result = await actor.applyDamage(damage, { damageType: null });
    if (result) lines.push(i18n("LASTARC.FallHp", { name: escape(actor.name), dealt: result.damageDealt ?? damage }));
    if (!actor.statuses?.has("prone")) await actor.toggleStatusEffect("prone", { active: true });
    lines.push(i18n("LASTARC.FallProne", { name: escape(actor.name) }));
  }
  const rolls = [attack, damageRoll].filter(Boolean);
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    rolls,
    content: `<div class="last-arc-attack"><strong>${i18n("LASTARC.FallTitle", { name: escape(actor.name), squares })}</strong>${
      lines.map(l => `<div class="attack-note">${l}</div>`).join("")}</div>`
  });
}

async function askFall(tokenDoc) {
  let squares = null;
  try {
    squares = await foundry.applications.api.DialogV2.prompt({
      window: { title: i18n("LASTARC.FallButton") },
      content: `<p>${i18n("LASTARC.FallAsk", { name: escape(tokenDoc.name) })}</p><input type="number" name="squares" min="1" step="1" value="2" autofocus>`,
      ok: { callback: (event, button) => Number(button.form.elements.squares.value) }
    });
  } catch (err) {
    return null;
  }
  if (!(squares > 0)) return null;
  return rollFall(tokenDoc.actor, squares);
}

/* -------------------------------------------- */
/*  Landing                                      */
/* -------------------------------------------- */

/** The nearest square (spiralling out) where a token can stand on the ground. */
export function nearestFreeSquare(tokenDoc, maxRing = 6) {
  const size = gridSize();
  for (let ring = 0; ring <= maxRing; ring++) {
    for (let dx = -ring; dx <= ring; dx++) {
      for (let dy = -ring; dy <= ring; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const p = { x: tokenDoc.x + dx * size, y: tokenDoc.y + dy * size, width: tokenDoc.width, height: tokenDoc.height };
        if (!insideScene(p)) continue;
        if (tokensAt(tokenDoc, p).some(t => !canEndIn(t) && (t.document.elevation ?? 0) <= 0)) continue;
        if (ring > 0 && wallBetween(centreOf(tokenDoc), centreOf(p))) continue;
        return { x: p.x, y: p.y };
      }
    }
  }
  return { x: tokenDoc.x, y: tokenDoc.y };
}

/** Gravity: an actively flying creature lands in the nearest available square. */
export async function landToken(tokenDoc, requester) {
  const square = nearestFreeSquare(tokenDoc);
  const update = { ...square, elevation: 0 };
  await placeToken(tokenDoc, update, requester);
  return i18n("LASTARC.GravityLands", { name: escape(tokenDoc.name) });
}

/** Whether a token is actively flying: off the ground with a fly speed, or set to the fly movement. */
export function activelyFlying(tokenDoc) {
  const fly = Number(tokenDoc?.actor?.system?.speed?.fly) || 0;
  return fly > 0 && ((tokenDoc.elevation ?? 0) > 0 || tokenDoc.movementAction === "fly");
}

/* -------------------------------------------- */
/*  Spells                                       */
/* -------------------------------------------- */

const PUSH_RE = /moved (\d+) squares? directly away from you, as well as an additional (\d+) squares? for every (\d+) points by which your check beat (?:the target's |their )?Fort Defence \(maximum (\d+) squares\)/i;

/** The push a spell tier describes, or null. */
export function parseSpellPush(label = "") {
  const match = String(label).match(PUSH_RE);
  if (!match) return null;
  return { base: Number(match[1]), step: Number(match[2]), per: Number(match[3]), max: Number(match[4]) };
}

/** Squares a spell push moves a target, with Overflow for green magick. */
export function spellPushSquares(push, caster, spell, margin) {
  const per = (spell?.system?.school === "green" && hasFeature(caster, "Overflow")) ? 2 : push.per;
  return Math.min(push.max, push.base + push.step * Math.floor(Math.max(0, margin) / per));
}

/**
 * After a spell resolves: carry out its pushes (Aqua Blast, Tidal Wave,
 * Torrent) and Gravity's landing on every target hit.
 * @returns {Promise<string[]>} chat notes
 */
export async function applySpellMovement({ caster, spell, tier, rollTotal, hits, defenceOf }) {
  const notes = [];
  if (!tier || !hits?.length) return notes;
  const push = parseSpellPush(tier.label ?? "");
  const gravity = /actively flying, they must immediately land/i.test(spell.system?.special ?? "");
  if (!push && !gravity) return notes;
  const casterToken = getActorToken(caster);
  for (const { token, targetActor } of hits) {
    const doc = token?.document ?? token;
    if (!doc?.x && doc?.x !== 0) continue;
    if (push) {
      const ref = defenceOf(targetActor, "reflex");
      const fort = defenceOf(targetActor, "fortitude");
      if (ref === null || fort === null || rollTotal < ref || rollTotal < fort) continue;
      if (!casterToken) { notes.push(i18n("LASTARC.PushNoCaster", { name: escape(doc.name) })); continue; }
      const squares = spellPushSquares(push, caster, spell, rollTotal - fort);
      notes.push(await pushToken(doc, centreOf(casterToken.document), squares, { requester: caster }));
    }
    if (gravity) {
      const fort = defenceOf(targetActor, "fortitude");
      if (fort === null || rollTotal < fort || !activelyFlying(doc)) continue;
      notes.push(await landToken(doc, caster));
    }
  }
  return notes;
}

/* -------------------------------------------- */
/*  Teleport                                     */
/* -------------------------------------------- */

/** "You can move a large or smaller target up to 12 squares." */
export function parseTeleportTier(label = "") {
  const match = String(label).match(/move an? (\w+) or smaller target up to (\d+) squares/i);
  if (!match) return null;
  return { size: match[1].toLowerCase(), squares: Number(match[2]) };
}

/**
 * Teleport: post a card with a button for the caster to click the
 * destination square.
 */
export async function offerTeleport({ caster, spell, tier, hits, selfTarget = false }) {
  const rule = parseTeleportTier(tier?.label ?? "");
  if (!rule) return null;
  let targets = (hits ?? []).map(h => h.token?.document ?? h.token).filter(Boolean);
  if (!targets.length && selfTarget) {
    const own = getActorToken(caster);
    if (own) targets = [own.document];
  }
  if (!targets.length) return null;
  const sizeLimit = Object.keys(LAST_ARC.sizes).indexOf(rule.size);
  const allowed = targets.filter(doc => sizeLimit < 0 || sizeIndex(doc.actor) <= sizeLimit);
  const lines = targets.map(doc => allowed.includes(doc)
    ? i18n("LASTARC.TeleportReady", { name: escape(doc.name), squares: rule.squares })
    : i18n("LASTARC.TeleportTooBig", { name: escape(doc.name), size: rule.size }));
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: caster }),
    content: `<div class="last-arc-attack"><strong>${escape(spell.name)}</strong>${lines.map(l => `<div class="attack-note">${l}</div>`).join("")}</div>`,
    flags: { [SYS]: { [TELEPORT_FLAG]: { casterUuid: caster.uuid, squares: rule.squares, tokenUuids: allowed.map(d => d.uuid), done: [] } } }
  });
}

/** Wait for one left click on the canvas; resolves with the point, or null on right click / Escape. */
function pickCanvasPoint(hint) {
  ui.notifications?.info(hint);
  return new Promise((resolve) => {
    const stage = canvas.stage;
    const finish = (value) => {
      stage.off("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      resolve(value);
    };
    const onDown = (event) => {
      if (event.button === 2) return finish(null);
      if (event.button !== 0) return;
      finish(event.getLocalPosition(canvas.stage));
    };
    const onKey = (event) => { if (event.key === "Escape") finish(null); };
    stage.on("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
  });
}

async function teleportFromCard(message, tokenUuid) {
  const data = message.getFlag(SYS, TELEPORT_FLAG);
  const caster = data ? fromUuidSync(data.casterUuid) : null;
  const tokenDoc = fromUuidSync(tokenUuid);
  if (!caster?.isOwner || !tokenDoc || !canvas?.ready) return;
  const point = await pickCanvasPoint(i18n("LASTARC.TeleportPick", { name: tokenDoc.name, squares: data.squares }));
  if (!point) return;
  const size = gridSize();
  const snapped = canvas.grid.getTopLeftPoint ? canvas.grid.getTopLeftPoint(point) : { x: Math.floor(point.x / size) * size, y: Math.floor(point.y / size) * size };
  const destination = { x: snapped.x, y: snapped.y, width: tokenDoc.width, height: tokenDoc.height };
  // Distance moved, counting diagonals as 1 (range is measured, not walked).
  const squares = Math.max(Math.abs(destination.x - tokenDoc.x), Math.abs(destination.y - tokenDoc.y)) / size;
  if (squares > data.squares) { ui.notifications?.warn(i18n("LASTARC.TeleportTooFar", { name: tokenDoc.name, squares: data.squares })); return; }
  if (!insideScene(destination) || tokensAt(tokenDoc, destination).some(t => !canEndIn(t))) {
    ui.notifications?.warn(i18n("LASTARC.TeleportOccupied")); return;
  }
  await placeToken(tokenDoc, { x: destination.x, y: destination.y }, caster);
  await message.update({ [`flags.${SYS}.${TELEPORT_FLAG}.done`]: [...(data.done ?? []), tokenUuid] });
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: caster }),
    content: `<div class="last-arc-attack"><div class="attack-note">${i18n("LASTARC.TeleportDone", { name: escape(tokenDoc.name), squares })}</div></div>`
  });
}

/* -------------------------------------------- */
/*  Bull Rush                                    */
/* -------------------------------------------- */

const BULL_RUSH_FLAG = "bullRushOffer";

/**
 * Bull Rush: "You may push a target, no more than 1 size category larger
 * than you, back 1 square after a successful attack made with a charge."
 * Posts the card with a Push button for the attacker's owner.
 */
export async function offerBullRush(attacker, targetToken, note) {
  const doc = targetToken?.document ?? targetToken;
  const tooBig = !doc?.actor || sizeIndex(doc.actor) > sizeIndex(attacker) + 1;
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: attacker }),
    content: `<div class="last-arc-attack"><strong>Bull Rush</strong><div class="attack-note">${escape(note)}</div></div>`,
    flags: tooBig ? {} : { [SYS]: { [BULL_RUSH_FLAG]: { attackerUuid: attacker.uuid, tokenUuid: doc.uuid, done: false } } }
  });
}

async function bullRushFromCard(message) {
  const data = message.getFlag(SYS, BULL_RUSH_FLAG);
  const attacker = data ? fromUuidSync(data.attackerUuid) : null;
  const doc = data ? fromUuidSync(data.tokenUuid) : null;
  if (!attacker?.isOwner || !doc || data.done) return;
  const own = getActorToken(attacker);
  if (!own) return;
  const note = await pushToken(doc, centreOf(own.document), 1, { requester: attacker });
  await message.update({
    [`flags.${SYS}.${BULL_RUSH_FLAG}.done`]: true,
    content: message.content.replace(/<\/div>\s*$/, `<div class="attack-note">${note}</div></div>`)
  });
}

/* -------------------------------------------- */
/*  Spell effects that end in a fall or a check  */
/* -------------------------------------------- */

const EFFECT_FLAG = "spellEffect";
const TIMED_STATUS_FLAG = "spellTimedStatuses";

/**
 * Extra data for a spell effect's flag: Whirlwind's "The target falls
 * prone when this effect ends", and Entangle's "As a secondary action,
 * the target may make an Unarmed check (applying grapple modifiers)
 * against your initial Spellcraft check to end the effect. Should the
 * target attempt to end the effect and fail, they take 2d6 piercing
 * damage." Tanglevine (Initiate): a green magick spell that reduces
 * movement to 0 needs a primary action to break free instead.
 */
export function spellEffectMovementFlags(label, caster, spell, rollTotal) {
  const text = String(label ?? "");
  const out = {};
  if (/falls prone when this effect ends/i.test(text)) out.proneOnEnd = true;
  const check = text.match(/as an? (primary|secondary|minor) action, the target may make an Unarmed check[^.]*against your initial Spellcraft check to end the effect/i);
  if (check) {
    const fail = text.match(/attempt to end the effect and fail, they take (\d+d\d+) (\w+) damage/i);
    let action = check[1].toLowerCase();
    if (spell?.system?.school === "green" && /movement is reduced to 0/i.test(text) && hasFeature(caster, "Tanglevine")) action = "primary";
    out.breakFree = { dc: Number(rollTotal) || 0, action, damage: fail?.[1] ?? null, damageType: fail?.[2]?.toLowerCase() ?? null };
  }
  return out;
}

/** Spell effects on an actor that a check can end (Entangle). */
export function breakableSpellEffects(actor) {
  return actor?.effects?.filter(e => e.getFlag(SYS, EFFECT_FLAG)?.breakFree) ?? [];
}

/**
 * Break free of Entangle (and spells like it): the action, an Unarmed
 * check with the size's grapple modifier against the caster's Spellcraft
 * total; success ends the effect (and the flat-footed it brought),
 * failure deals its damage.
 * @returns {Promise<boolean>} whether an attempt was made
 */
export async function breakFreeFromSpell(actor) {
  const effects = breakableSpellEffects(actor);
  if (!effects.length || !actor.isOwner) return false;
  const effect = effects[0];
  const data = effect.getFlag(SYS, EFFECT_FLAG);
  const rule = data.breakFree;
  if (game.combat?.started && !(await actor.spendAction(rule.action))) {
    ui.notifications?.warn(i18n("LASTARC.NoActionAvailable", { name: data.spell, category: i18n(LAST_ARC.actionCategories?.[rule.action] ?? rule.action) }));
    return false;
  }
  const sizeMod = actor.items.find(i => i.type === "size")?.system?.grappleModifier ?? 0;
  const total = (Number(actor.system.weaponSkills?.unarmed?.total) || 0) + sizeMod;
  const roll = await new Roll("1d20 + @total", { total }).evaluate();
  const passed = roll.total >= rule.dc;
  const lines = [i18n("LASTARC.BreakFreeSpellCheck", { total: roll.total, dc: rule.dc })];
  if (passed) {
    const group = data.group;
    const ids = actor.effects.filter(e => e.getFlag(SYS, EFFECT_FLAG)?.group === group).map(e => e.id);
    await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
    // The flat-footed the same spell put on (Entangle) ends with it.
    const timed = actor.getFlag(SYS, TIMED_STATUS_FLAG) ?? {};
    const entry = timed.flatFooted;
    const source = typeof entry === "string" ? entry : entry?.caster;
    if (source && source === data.caster && actor.statuses?.has("flatFooted")) {
      await actor.toggleStatusEffect("flatFooted", { active: false });
      const rest = { ...timed };
      delete rest.flatFooted;
      await actor.unsetFlag(SYS, TIMED_STATUS_FLAG);
      if (Object.keys(rest).length) await actor.setFlag(SYS, TIMED_STATUS_FLAG, rest);
    }
    lines.push(i18n("LASTARC.BreakFreeSpellPassed", { name: escape(actor.name), spell: escape(data.spell) }));
  } else {
    lines.push(i18n("LASTARC.BreakFreeSpellFailed", { name: escape(actor.name), spell: escape(data.spell) }));
    if (rule.damage) {
      const damageRoll = await new Roll(rule.damage).evaluate();
      const result = await actor.applyDamage(damageRoll.total, { damageType: rule.damageType });
      lines.push(i18n("LASTARC.BreakFreeSpellDamage", { damage: damageRoll.total, type: rule.damageType ?? "", dealt: result?.damageDealt ?? damageRoll.total }));
    }
  }
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    rolls: [roll],
    content: `<div class="last-arc-attack"><strong>${i18n("LASTARC.BreakFreeSpellTitle", { spell: escape(data.spell) })}</strong>${
      lines.map(l => `<div class="attack-note">${l}</div>`).join("")}</div>`
  });
  return true;
}

const BREAK_FREE_FLAG = "spellBreakFreeOffer";

/** After a spell like Entangle lands: a card with a Break Free button for each target's owner. */
export async function offerSpellBreakFree(caster, spell, hits) {
  const targets = (hits ?? []).map(h => h.targetActor).filter(a => breakableSpellEffects(a).some(e => e.getFlag(SYS, EFFECT_FLAG)?.spell === spell.name));
  if (!targets.length) return null;
  const rule = breakableSpellEffects(targets[0])[0]?.getFlag(SYS, EFFECT_FLAG)?.breakFree;
  const action = i18n(LAST_ARC.actionCategories?.[rule?.action] ?? rule?.action ?? "");
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: caster }),
    content: `<div class="last-arc-attack"><strong>${escape(spell.name)}</strong><div class="attack-note">${
      i18n("LASTARC.BreakFreeSpellOffer", { names: targets.map(a => escape(a.name)).join(", "), action, dc: rule?.dc ?? "?" })}</div></div>`,
    flags: { [SYS]: { [BREAK_FREE_FLAG]: { actorUuids: targets.map(a => a.uuid), spell: spell.name } } }
  });
}

/** Whirlwind: "The target falls prone when this effect ends" (run by the actor's owner, or the GM). */
async function proneWhenEffectEnds(effect) {
  const data = effect.getFlag(SYS, EFFECT_FLAG);
  const actor = effect.parent;
  if (!data?.proneOnEnd || actor?.documentName !== "Actor") return;
  const owner = game.users.activeGM ? game.user.isActiveGM : actor.isOwner;
  if (!owner) return;
  if (!actor.statuses?.has("prone")) await actor.toggleStatusEffect("prone", { active: true });
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="last-arc-attack"><div class="attack-note">${i18n("LASTARC.SpellEndsProne", { name: escape(actor.name), spell: escape(data.spell) })}</div></div>`
  });
}

/* -------------------------------------------- */
/*  Hooks                                        */
/* -------------------------------------------- */

export function registerForcedMovementHooks() {
  Hooks.on("deleteActiveEffect", (effect) => { proneWhenEffectEnds(effect); });
  Hooks.on("renderChatMessageHTML", (message, html) => {
    // Fall buttons: for the GM (or whoever owns the creature).
    for (const button of html.querySelectorAll?.(`[${FALL_BUTTON}]`) ?? []) {
      const tokenDoc = fromUuidSync(button.getAttribute(FALL_BUTTON));
      if (!tokenDoc?.actor || !(game.user.isGM || tokenDoc.actor.isOwner)) { button.remove(); continue; }
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        if (button.disabled) return;
        button.disabled = true;
        await askFall(tokenDoc);
        button.disabled = false;
      });
    }
    // Bull Rush: push the target back 1 square.
    const rush = message.getFlag(SYS, BULL_RUSH_FLAG);
    if (rush && !rush.done && fromUuidSync(rush.attackerUuid)?.isOwner) {
      const content = html.querySelector?.(".message-content") ?? html;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "last-arc-reroll-button";
      button.textContent = i18n("LASTARC.BullRushButton");
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        if (button.disabled) return;
        button.disabled = true;
        await bullRushFromCard(message);
      });
      content?.appendChild?.(button);
    }
    // Break free of Entangle: for each target's owner, while the effect lasts.
    const offer = message.getFlag(SYS, BREAK_FREE_FLAG);
    if (offer) {
      const content = html.querySelector?.(".message-content") ?? html;
      for (const uuid of offer.actorUuids ?? []) {
        const target = fromUuidSync(uuid);
        if (!target?.isOwner || !breakableSpellEffects(target).some(e => e.getFlag(SYS, EFFECT_FLAG)?.spell === offer.spell)) continue;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "last-arc-reroll-button";
        button.textContent = i18n("LASTARC.BreakFreeSpellButton", { name: target.name });
        button.addEventListener("click", async (event) => {
          event.preventDefault();
          if (button.disabled) return;
          button.disabled = true;
          await breakFreeFromSpell(target);
        });
        content?.appendChild?.(button);
      }
    }
    // Teleport destination buttons, for the caster's owner.
    const data = message.getFlag(SYS, TELEPORT_FLAG);
    if (!data) return;
    const caster = fromUuidSync(data.casterUuid);
    if (!caster?.isOwner) return;
    const content = html.querySelector?.(".message-content") ?? html;
    for (const uuid of data.tokenUuids ?? []) {
      if ((data.done ?? []).includes(uuid)) continue;
      const tokenDoc = fromUuidSync(uuid);
      if (!tokenDoc) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "last-arc-reroll-button";
      button.textContent = i18n("LASTARC.TeleportButton", { name: tokenDoc.name });
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        if (button.disabled) return;
        button.disabled = true;
        await teleportFromCard(message, uuid);
        button.disabled = false;
      });
      content?.appendChild?.(button);
    }
  });
}

/** Whether a spell is Teleport (by its stable key). */
export function isTeleportSpell(spell) {
  return isNamed(spell, "Teleport");
}

