import { LAST_ARC } from "../helpers/config.mjs";

const { HTMLField, StringField, NumberField, BooleanField, SchemaField } = foundry.data.fields;

/**
 * Star Sign (Chapter 17, Zodiac System, p.373-375) — a birth sign
 * dropped onto a humanoid's sheet, one per actor (see
 * LastArcCharacterSheet.SINGLETON_TYPES). Only applies while the
 * "Zodiac System" optional rule is on (helpers/optional-rules.mjs).
 *
 * "Characters born under a star sign gain a +2 bonus to the sign's
 * associated skills and always treat them as class skills." The +2 is
 * added in LastArcActor#_prepareCharacterData for every skill ticked in
 * `skills` below. This system has a single Lore skill, so a sign's
 * "Lore (social)" just ticks Lore and records the field in `loreFocus`.
 *
 * Compatible/Incompatible signs are stored as comma-separated sign
 * names and read by helpers/zodiac.mjs to roll twice (keep higher or
 * lower) when targeting a single ally or enemy who has a sign of their
 * own. Ophiuchus ("Any Two"/"Any Three") is left blank by the macro for
 * the player to fill in, same as its "any 3 skills".
 */
export default class LastArcStarSignData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),
      // Number on the 1d12 zodiac chart; 0 for Ophiuchus ("?" on the chart).
      chartNumber: new NumberField({ required: true, integer: true, initial: 0, min: 0, max: 12 }),
      month: new StringField({ required: false, initial: "" }),
      epithet: new StringField({ required: false, initial: "" }),
      patron: new StringField({ required: false, initial: "" }),
      skills: new SchemaField(Object.fromEntries(
        Object.keys(LAST_ARC.skills).map(key => [key, new BooleanField({ required: true, initial: false })])
      )),
      loreFocus: new StringField({ required: false, initial: "" }),
      compatible: new StringField({ required: false, initial: "" }),
      incompatible: new StringField({ required: false, initial: "" })
    };
  }
}
