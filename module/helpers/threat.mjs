/**
 * Threatened-area detection on the canvas. Page numbers are from the
 * Rules Cyclopedia: "Spells in Melee" p.140, "Performing in Melee"
 * p.156, "Threatened Area" p.162, "Reach" and "Shooting or Throwing into
 * Melee" p.171, and the Disruptive / Combat Casting / Precise Shot
 * technicks in Chapter 6 (p.79-81).
 *
 * The book's rules this reads from the scene:
 *  - A creature wielding a melee weapon threatens every square within
 *    its reach (1 square normally; more for reach weapons and larger
 *    creatures).
 *  - Casting or performing defensively takes a penalty per creature
 *    threatening you. The Disruptive technick belongs to the THREATENING
 *    creature and raises the penalty it imposes.
 *  - Shooting at a target adjacent to one of your allies is "shooting
 *    into melee".
 *
 * Everything here is a best guess from token positions and dispositions,
 * so the roll options dialog always shows the result as an editable
 * default rather than a hard rule.
 */

import { defensivePenaltyRelief } from "./class-features.mjs";
import { LAST_ARC } from "./config.mjs";
import { performDefensiveOverride } from "./gear-rules.mjs";
import { noCastDefensivelyPenalty } from "./talents.mjs";
import { hasItemNamed } from "./item-keys.mjs";
import { encircleFlanker } from "./combat-talents.mjs";
import { cannotBeFlanked } from "./minor-rules.mjs";

const { FRIENDLY, HOSTILE } = CONST.TOKEN_DISPOSITIONS;

/**
 * The token on the current scene that represents an actor: a controlled
 * one first (the one the player is most likely acting with), then any
 * active token. Same lookup order playItemAnimation uses.
 * @param {Actor} actor
 * @returns {Token|null}
 */
export function getActorToken(actor) {
  if (!actor || !canvas?.ready) return null;
  return canvas.tokens?.controlled?.find(t => t.actor?.id === actor.id)
    ?? actor.getActiveTokens(true, false)?.[0]
    ?? null;
}

/**
 * Two tokens are enemies when one is Friendly and the other Hostile.
 * Neutral and Secret tokens never count, so bystanders and hidden GM
 * tokens don't change anyone's roll.
 */
function areEnemies(a, b) {
  const da = a.document.disposition;
  const db = b.document.disposition;
  return (da === FRIENDLY && db === HOSTILE) || (da === HOSTILE && db === FRIENDLY);
}

function areAllies(a, b) {
  const da = a.document.disposition;
  return (da === FRIENDLY || da === HOSTILE) && da === b.document.disposition;
}

/** A creature at 0 HP, Broken on the Break Gauge, or marked dead threatens nothing. */
function isActive(token) {
  const actor = token.actor;
  if (!actor) return false;
  if (actor.statuses?.has("dead") || actor.statuses?.has("unconscious")) return false;
  const hp = actor.system?.resources?.hp;
  if (hp && typeof hp.value === "number" && hp.max > 0 && hp.value <= 0) return false;
  if ((actor.system?.breakGauge?.value ?? 0) >= 5) return false;
  return true;
}

const hasTechnick = (actor, name) => hasItemNamed(actor, "technick", name);

/** Reads "reach 2" (the book's wording on reach weapons) from a weapon's properties or description. */
export function weaponReach(weapon) {
  const text = `${weapon.system.properties ?? ""} ${weapon.system.description ?? ""}`;
  const match = text.match(/reach\s*(\d+)/i);
  return match ? Number(match[1]) : 1;
}

/**
 * How far a token threatens, in squares, or 0 if it threatens nothing.
 * A creature needs an equipped melee weapon (characters/NPCs), a natural
 * attack (beasts), or Brawler I ("you can now make unarmed
 * counterattacks"). Reach is the longest of its melee weapons' reach and
 * its own footprint, since the book's larger creatures have reach equal
 * to their space (a 2x2 creature has reach 2).
 * @param {Token} token
 * @returns {number}
 */
export function threatReach(token) {
  const actor = token.actor;
  if (!actor || actor.type === "vehicle") return 0;

  const meleeWeapons = actor.items.filter(i => i.type === "weapon" && i.system.equipped && !i.system.ranged);
  const naturalAttacks = actor.items.filter(i => i.type === "naturalAttack" && i.system.attackType && i.system.attackType !== "none");
  const brawler = hasTechnick(actor, "Brawler I");
  // Shield Bash: "you may now make counterattacks with your shield".
  const shieldBasher = hasTechnick(actor, "Shield Bash")
    && actor.items.some(i => i.type === "armor" && i.system.category === "shield" && i.system.equipped);
  if (!meleeWeapons.length && !naturalAttacks.length && !brawler && !shieldBasher) return 0;

  const footprint = Math.max(1, Math.round(Math.max(token.document.width ?? 1, token.document.height ?? 1)));
  const fromWeapons = meleeWeapons.reduce((best, w) => Math.max(best, weaponReach(w)), 1);
  return Math.max(footprint, fromWeapons);
}

/**
 * Distance between two tokens' footprints in squares, counting
 * diagonals as 1 (so any of the 8 surrounding squares is distance 1).
 * Works on gridless scenes too, by measuring in grid-size units.
 */
export function squaresBetween(a, b) {
  const size = canvas.grid?.size || 100;
  const box = t => {
    const x = t.document.x / size;
    const y = t.document.y / size;
    return { left: x, top: y, right: x + (t.document.width ?? 1), bottom: y + (t.document.height ?? 1) };
  };
  const A = box(a);
  const B = box(b);
  const gapX = Math.max(0, B.left - A.right, A.left - B.right);
  const gapY = Math.max(0, B.top - A.bottom, A.top - B.bottom);
  // Round away float noise from tokens nudged slightly off-grid.
  return Math.round(Math.max(gapX, gapY) * 100) / 100 + 1;
}

/**
 * Every active enemy token whose threatened area covers this token.
 * The token can also be a stand-in `{document: {id, x, y, width, height,
 * disposition}, actor}` for where a token used to be, which is how a
 * move out of a threatened square is checked (helpers/counterattacks.mjs).
 * @param {Token|object} token
 * @returns {Array<{token: Token, name: string, disruptive: boolean}>}
 */
export function findThreateningTokens(token) {
  if (!token || !canvas?.ready) return [];
  const threats = [];
  for (const other of canvas.tokens.placeables) {
    if (other === token || other.document.id === token.document?.id || !other.actor || other.actor === token.actor) continue;
    if (other.document.hidden) continue;
    if (!areEnemies(token, other) || !isActive(other)) continue;
    const reach = threatReach(other);
    if (reach <= 0) continue;
    if (squaresBetween(token, other) <= reach) {
      threats.push({ token: other, name: other.name, disruptive: hasTechnick(other.actor, "Disruptive") });
    }
  }
  return threats;
}

/**
 * Whether a ranged attack at this target counts as shooting into melee:
 * the target is adjacent to at least one active ally of the attacker.
 * @param {Token} attackerToken
 * @param {Token} targetToken
 * @returns {Token[]}  The allies standing next to the target.
 */
export function alliesAdjacentToTarget(attackerToken, targetToken) {
  if (!attackerToken || !targetToken || !canvas?.ready) return [];
  return canvas.tokens.placeables.filter(other =>
    other !== attackerToken && other !== targetToken && other.actor
    && !other.document.hidden
    && areAllies(attackerToken, other) && isActive(other)
    && squaresBetween(other, targetToken) <= 1);
}

/**
 * Whether the straight line between two points passes through a box
 * (Liang–Barsky clipping). Coordinates are in pixels.
 */
function segmentHitsBox(p, q, box) {
  let t0 = 0, t1 = 1;
  const dx = q.x - p.x, dy = q.y - p.y;
  const edges = [[-dx, p.x - box.left], [dx, box.right - p.x], [-dy, p.y - box.top], [dy, box.bottom - p.y]];
  for (const [pk, qk] of edges) {
    if (pk === 0) { if (qk < 0) return false; continue; }
    const t = qk / pk;
    if (pk < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return t0 <= t1;
}

/**
 * Flanking (Chapter 10): making a melee attack against a target that is
 * directly between you and an ally, while the target is within that
 * ally's threatened area, gives +2 to the melee attack roll. "Directly
 * between" is read as: the line from the attacker's centre to the ally's
 * centre passes through the target's space (shrunk a hair so a line that
 * only grazes a corner doesn't count). The ally doesn't need a weapon
 * equipped — an unarmed ally still threatens adjacent squares (or its
 * reach/footprint if larger). The GM has the final say, so the
 * roll options dialog shows this as an editable default.
 * @param {Token} attackerToken
 * @param {Token} targetToken
 * @returns {Token[]}  Allies the attacker is flanking the target with.
 */
export function findFlankingAllies(attackerToken, targetToken) {
  if (!attackerToken || !targetToken || !canvas?.ready) return [];
  // Anticipation II (Footpad): can't be flanked while keeping Agi to Ref.
  if (cannotBeFlanked(targetToken.actor)) return [];
  const size = canvas.grid?.size || 100;
  const inset = size * 0.05;
  const td = targetToken.document;
  const box = {
    left: td.x + inset,
    top: td.y + inset,
    right: td.x + (td.width ?? 1) * size - inset,
    bottom: td.y + (td.height ?? 1) * size - inset
  };
  return canvas.tokens.placeables.filter(ally => {
    if (ally === attackerToken || ally === targetToken || !ally.actor || ally.document.hidden) return false;
    if (!areAllies(attackerToken, ally) || !areEnemies(ally, targetToken) || !isActive(ally)) return false;
    // Flanking only cares about position, not whether the ally is armed
    // (bare-handed fighters like monks flank too): every ally threatens
    // at least its own reach/footprint, minimum 1 square, for this check.
    const footprint = Math.max(1, Math.round(Math.max(ally.document.width ?? 1, ally.document.height ?? 1)));
    const reach = Math.max(1, footprint, threatReach(ally));
    // Encircle (Shikari): a bow or crossbow within point-blank range counts
    // as standing in the nearest square next to the target.
    if (squaresBetween(ally, targetToken) > reach && !encircleFlanker(ally, targetToken)) return false;
    return segmentHitsBox(attackerToken.center, ally.center, box);
  });
}

/**
 * Total penalty for casting or performing defensively.
 *
 * Each threatening creature imposes the base penalty (Spellcraft -5;
 * Perform Instrument -5, Dance/Oratory -2), or the Disruptive value if
 * that creature has it (-5 becomes -10, -2 becomes -5). The caster's own
 * Combat Casting technick turns the total into a single penalty: the
 * worst one any one threatener imposes.
 *
 * @param {object} options
 * @param {Actor} options.actor              The caster/performer.
 * @param {"spell"|"perform"} options.kind
 * @param {string} [options.method]          Performance method (instrument/dance/oratory).
 * @param {Array<{disruptive: boolean}>} options.threats  One entry per threatening creature.
 * @returns {number}  Zero or negative.
 */
export function defensivePenalty({ actor, kind, method = "instrument", threats = [] }) {
  if (!threats.length) return 0;
  // Verdant Force I (Shapeshifter talent): no penalty for casting
  // defensively while in Beast Shape.
  if (kind === "spell" && noCastDefensivelyPenalty(actor)) return 0;
  let base = kind === "spell" ? -5 : (LAST_ARC.performMethods[method]?.meleePenalty ?? -5);
  // Gear rules: an instrument that softens performing defensively
  // (Meister's Rebec: -2 instead of -5).
  if (kind === "perform" && method === "instrument" && actor) {
    const override = performDefensiveOverride(actor);
    if (override !== null) base = Math.max(base, override);
  }
  const disrupted = base === -2 ? -5 : base * 2;
  const each = threats.map(t => (t.disruptive ? disrupted : base));
  const total = (kind === "spell" && actor && hasTechnick(actor, "Combat Casting"))
    ? Math.min(...each) : each.reduce((sum, p) => sum + p, 0);
  // Arcane Armour, War Dance, Virtuoso (helpers/class-features.mjs).
  return actor ? defensivePenaltyRelief(actor, kind, { method, penalty: total, threats: threats.length }).penalty : total;
}
