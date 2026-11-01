import { LAST_ARC } from "../helpers/config.mjs";

const { HTMLField, NumberField, BooleanField, SchemaField } = foundry.data.fields;

/**
 * Affliction (Chapter 15, p.249-255) — Lichdom, Lycanthropy or
 * Vampyrism, dropped onto a character or NPC sheet's Affliction slot.
 * A singleton ("Once afflicted, a character cannot gain other
 * afflictions" — see LastArcCharacterSheet.SINGLETON_TYPES).
 *
 * LastArcActor#_prepareCharacterData reads it for two things:
 *  - `adjustments`: added to each attribute alongside the race's, and
 *    ("These adjustments increase the normal racial attribute caps")
 *    added to the race's cap for that attribute too.
 *  - `naturalDR`: "gain natural DR, treating their character level as
 *    their beast level" — the Beast natural armour table by character
 *    level, taking the higher of that and worn armour, same as a Beast.
 *
 * Immunities and weaknesses ride on transferred Active Effects on the
 * item (system.damageAffinities / system.statusImmunities), so they
 * leave with it. Everything else — Transpiritation, Call of the Moon,
 * Drain Blood and so on — is in the description, and the affliction's
 * manifestations/aspects/gifts are Talent items in its own tree.
 */
export default class LastArcAfflictionData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    const attributeKeys = Object.keys(LAST_ARC.attributes);
    return {
      description: new HTMLField({ required: false, initial: "" }),
      adjustments: new SchemaField(
        attributeKeys.reduce((obj, key) => {
          obj[key] = new NumberField({ required: true, integer: true, initial: 0 });
          return obj;
        }, {})
      ),
      naturalDR: new BooleanField({ required: true, initial: false })
    };
  }
}
