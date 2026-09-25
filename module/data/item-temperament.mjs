import { LAST_ARC } from "../helpers/config.mjs";

const { HTMLField, StringField } = foundry.data.fields;

/**
 * A "temperament" item represents Chapter 16's Temperament entry ("a
 * creature's temperament determines its general behaviour before,
 * during, and after combat" — the book itself calls it "a
 * generalization... not meant to be a hard line", so this stays
 * reference-only, same as Grabbed's unenforced action restriction). A
 * singleton slot, like Race/Size/Ethos (see LastArcCharacterSheet#
 * dropSingletonItem) — dropping one replaces whichever Temperament item
 * was already on the actor. `fallback` is only meaningful when
 * `temperament` is "helpful" ("Helpful/x" creatures default to a second
 * temperament against an opposing-ethos target).
 */
export default class LastArcTemperamentData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),
      temperament: new StringField({ required: true, initial: "aggressive", choices: Object.keys(LAST_ARC.temperaments) }),
      fallback: new StringField({ required: true, initial: "aggressive", choices: ["aggressive", "territorial", "defensive", "timid"] })
    };
  }
}
