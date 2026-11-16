/**
 * Chapter 16's four detection-based Additional Traits (Blindsense/
 * Lifesense/Scent/Tremorsense) wired into Foundry's own Canvas
 * detection-mode system, rather than just the attack-roll-penalty
 * automation resolveAttackRoll already does (dice.mjs) — so a beast
 * with one of these actually reveals hidden/invisible tokens on the
 * scene, the same way Foundry core's own senses work (this follows the
 * same general pattern other systems use to map a creature's senses
 * onto CONFIG.Canvas.detectionModes + TokenDocument#detectionModes, the
 * same "which built-in Foundry sense does this map to" approach used
 * for things like D&D 5e's Tremorsense).
 *
 * Tremorsense could reuse Foundry's own built-in "feelTremor" mode, but
 * this system registers its own id instead (namespaced lastArc*) so it
 * never collides with, or gets silently overwritten by, another
 * installed system/module's own detection-mode registrations, and so a
 * GM's own manually-added detection modes in Token Config are never
 * confused for ones this system manages.
 *
 * Book text (Chapter 16, "Additional Traits"):
 *  - Blindsense: "Creatures without total cover are automatically
 *    detected." (no printed range)
 *  - Lifesense: same, but "Living creatures" only.
 *  - Scent: "Creatures within 6 squares are automatically detected,
 *    but their exact location is not revealed." (30 ft)
 *  - Tremorsense: "Creatures without hover, within 12 squares, are
 *    automatically detected." (60 ft)
 *
 * "Their exact location is not revealed" (Scent) and total-cover-only
 * blocking (Blindsense/Lifesense/Tremorsense all ignore invisibility
 * but not walls) are approximated as closely as Foundry's detection-
 * mode primitives allow — a real DetectionMode always reveals the
 * exact token position when it detects one, so Scent's "location not
 * revealed" half is left as a GM/table nuance, same as this system's
 * other partial-automation traits.
 */

import { getAdditionalTraitItem } from "./additional-traits.mjs";
import { isLivingCreature } from "./creature-category.mjs";

// Reserved, namespaced ids — never edited by hand in Token Config, only
// ever written here and read back out by LastArcTokenDocument.
export const DETECTION_MODE_IDS = {
  blindsense: "lastArcBlindsense",
  lifesense: "lastArcLifesense",
  scent: "lastArcScent",
  tremorsense: "lastArcTremorsense"
};

export const LAST_ARC_DETECTION_MODE_ID_SET = new Set(Object.values(DETECTION_MODE_IDS));

// Fallback range (feet) when an additionalTrait item's own `range`
// field is left at 0 — Scent/Tremorsense have real book numbers; the
// two "no printed range" traits (Blindsense/Lifesense) default very
// large rather than truly infinite, since a DetectionMode radius has to
// be a finite number.
const DEFAULT_RANGE = { blindsense: 999, lifesense: 999, scent: 30, tremorsense: 60 };

/**
 * Register this system's four custom Canvas detection modes. Called
 * once from the `init` hook. Wrapped defensively — if the running
 * Foundry build's DetectionMode API surface ever shifts, this logs a
 * console warning and the rest of the system keeps working (just
 * without the canvas/vision half of these traits; the attack-roll
 * penalty automation in dice.mjs is unaffected either way).
 */
export function registerDetectionModes() {
  try {
    const DetectionMode = foundry.canvas?.perception?.DetectionMode ?? globalThis.DetectionMode;
    if (!DetectionMode) throw new Error("DetectionMode class not found");
    const TYPES = DetectionMode.DETECTION_TYPES;

    class DetectionModeBlindsense extends DetectionMode {
      /** @override */
      _canDetect(visionSource, target) {
        return true;
      }
    }

    class DetectionModeLifesense extends DetectionModeBlindsense {
      /** @override */
      _canDetect(visionSource, target) {
        if (!super._canDetect(visionSource, target)) return false;
        return isLivingCreature(target.actor);
      }
    }

    class DetectionModeScent extends DetectionMode {
      /** @override */
      _canDetect(visionSource, target) {
        return true;
      }
    }

    class DetectionModeTremorsense extends DetectionMode {
      /** @override */
      _canDetect(visionSource, target) {
        // "Creatures without hover" — a hovering (or flying-and-
        // hovering) target isn't touching the ground, so Tremorsense
        // can't feel them.
        return !getAdditionalTraitItem(target.actor, "hover");
      }
    }

    CONFIG.Canvas.detectionModes[DETECTION_MODE_IDS.blindsense] = new DetectionModeBlindsense({
      id: DETECTION_MODE_IDS.blindsense,
      label: "LASTARC.TraitBlindsense",
      type: TYPES.OTHER,
      walls: true,
      angle: false
    });
    CONFIG.Canvas.detectionModes[DETECTION_MODE_IDS.lifesense] = new DetectionModeLifesense({
      id: DETECTION_MODE_IDS.lifesense,
      label: "LASTARC.TraitLifesense",
      type: TYPES.OTHER,
      walls: true,
      angle: false
    });
    CONFIG.Canvas.detectionModes[DETECTION_MODE_IDS.scent] = new DetectionModeScent({
      id: DETECTION_MODE_IDS.scent,
      label: "LASTARC.TraitScent",
      type: TYPES.OTHER,
      walls: true,
      angle: false
    });
    CONFIG.Canvas.detectionModes[DETECTION_MODE_IDS.tremorsense] = new DetectionModeTremorsense({
      id: DETECTION_MODE_IDS.tremorsense,
      label: "LASTARC.TraitTremorsense",
      type: TYPES.MOVE ?? TYPES.OTHER,
      walls: false,
      angle: false
    });
  } catch (err) {
    console.warn("Last Arc | Could not register Chapter 16 detection modes — vision automation for Blindsense/Lifesense/Scent/Tremorsense will be unavailable; the attack-roll penalty automation still works.", err);
  }
}

/**
 * This actor's own Chapter 16 detection-mode entries, read fresh from
 * its additionalTrait items — called from LastArcTokenDocument#
 * prepareDerivedData (documents/token.mjs) every time token data
 * prepares, and never persisted to the token itself.
 * @param {Actor} actor
 * @returns {Array<{id: string, enabled: boolean, range: number}>}
 */
export function buildDetectionModeEntries(actor) {
  const entries = [];
  for (const [key, id] of Object.entries(DETECTION_MODE_IDS)) {
    const item = getAdditionalTraitItem(actor, key);
    if (!item) continue;
    entries.push({ id, enabled: true, range: item.system.range || DEFAULT_RANGE[key] || 30 });
  }
  return entries;
}

/**
 * Replace this system's own detection modes on a token with `entries`,
 * keeping every mode a GM set by hand. Foundry v14 keeps
 * `detectionModes` as an object keyed by mode id ({basicSight: {enabled,
 * range}, ...}); older versions used an array of {id, enabled, range}.
 * Both shapes are handled. Entries with `merge: true` (Dark Vision's
 * basicSight) only widen what the token already has.
 * @param {TokenDocument} tokenDoc
 * @param {Array<{id: string, enabled: boolean, range: number, merge?: boolean}>} entries
 */
export function syncDetectionModes(tokenDoc, entries) {
  const current = tokenDoc.detectionModes;
  if (Array.isArray(current) || current == null) {
    const kept = (Array.isArray(current) ? current : []).filter(m => !LAST_ARC_DETECTION_MODE_ID_SET.has(m.id));
    for (const e of entries) {
      const i = kept.findIndex(m => m.id === e.id);
      const range = i >= 0 && e.merge ? Math.max(Number(kept[i].range) || 0, e.range) : e.range;
      const entry = { id: e.id, enabled: true, range };
      if (i >= 0) kept[i] = entry; else kept.push(entry);
    }
    tokenDoc.detectionModes = kept;
    return;
  }
  if (typeof current !== "object") return;
  const next = {};
  for (const [id, mode] of Object.entries(current)) {
    if (!LAST_ARC_DETECTION_MODE_ID_SET.has(id)) next[id] = { ...mode };
  }
  for (const e of entries) {
    const had = next[e.id];
    const range = had && e.merge && had.enabled !== false ? Math.max(Number(had.range) || 0, e.range) : e.range;
    next[e.id] = { ...(had ?? {}), enabled: true, range };
  }
  tokenDoc.detectionModes = next;
}
