import { buildDetectionModeEntries, syncDetectionModes } from "../helpers/detection-modes.mjs";
import { applyTokenSensesAndLight, senseDetectionEntries } from "../helpers/light.mjs";

/**
 * Extends the base TokenDocument only to keep a token's own
 * `detectionModes` in sync with whatever Chapter 16 detection-
 * based Additional Traits (Blindsense/Lifesense/Scent/Tremorsense —
 * see helpers/detection-modes.mjs) its actor currently carries.
 *
 * This is derived data, exactly like any other Document#prepareDerivedData
 * override in this system (LastArcActor's own attribute/Defence/HP
 * math, say) — recomputed fresh every time the token's data prepares,
 * never written back to the database. Any detection mode a GM added by
 * hand in Token Config survives untouched (this only ever strips out
 * entries carrying one of this system's own reserved ids before
 * re-adding the current set, so a manually-configured "feelTremor" or
 * "seeInvisibility" entry, say, is never touched).
 */
export default class LastArcTokenDocument extends TokenDocument {

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();
    if (!this.actor) return;

    try {
      // Derived on every prepare, never saved. Dark Vision also widens
      // Foundry's basicSight ("Darkvision") detection to the whole scene.
      syncDetectionModes(this, [...buildDetectionModeEntries(this.actor), ...senseDetectionEntries(this)]);
    } catch (err) {
      // Never let a detection-mode sync failure break token/scene
      // rendering entirely — worst case, this token just falls back to
      // whatever detection modes were already configured on it.
      console.warn("Last Arc | Failed to sync Chapter 16 detection modes for token", this.name, err);
    }

    // Dark Vision / Low-light Vision and a lit torch or lantern
    // (helpers/light.mjs), derived the same way.
    try {
      applyTokenSensesAndLight(this);
    } catch (err) {
      console.warn("Last Arc | Failed to apply senses and carried light for token", this.name, err);
    }
  }
}
