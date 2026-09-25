import { LAST_ARC } from "../helpers/config.mjs";

const { HTMLField, StringField, NumberField } = foundry.data.fields;

/**
 * An "additionalTrait" item covers one of Chapter 16's universal
 * Additional Traits (Blindsense/Fast Healing/Hover/Incorporeal/
 * Lifesense/Scent/Tremorsense/Truespeech) — dropped onto a Beast actor
 * same as a "trait" item (Sense/Immunity/etc. — see item-trait.mjs),
 * any number at once, NOT a singleton.
 *
 * `range` (feet) only matters for the four detection-based traits
 * (Blindsense/Lifesense/Scent/Tremorsense) — see helpers/detection-
 * modes.mjs, which reads it to size the matching Foundry Canvas
 * detection mode pushed onto this actor's token(s). The book gives
 * Scent 6 squares (30 ft) and Tremorsense 12 squares (60 ft); Blindsense
 * and Lifesense have no printed range at all ("without total cover are
 * automatically detected" — effectively unlimited within line of
 * sight/total cover), so those default very large rather than actually
 * infinite (Foundry detection modes need a finite radius) — shrink it
 * per-creature if that's ever too generous at the table. Ignored
 * entirely for the other four traits (Fast Healing/Hover/Incorporeal/
 * Truespeech), which have no distance component.
 */
export default class LastArcAdditionalTraitData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),
      key: new StringField({ required: true, initial: "blindsense", choices: Object.keys(LAST_ARC.additionalTraits) }),
      range: new NumberField({ required: true, integer: true, initial: 30, min: 0 })
    };
  }
}
