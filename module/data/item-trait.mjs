const { HTMLField, StringField } = foundry.data.fields;

/**
 * A "trait" item covers the five things that used to be single
 * comma-separated free-text fields on the NPC sheet only (Languages,
 * Senses, Immunities, Resistances, Weaknesses) — now individually
 * droppable Items, usable on BOTH character and NPC sheets (a PC's race
 * can grant Dark Vision, a curse can grant an immunity, etc., not just
 * an NPC's statblock). `category` is what sorts a dropped trait into the
 * right bucket on the sheet's Main tab; unlike Race/Class/Size/Ethos,
 * traits are NOT a singleton — any number of Sense/Immunity/Resistance/
 * Weakness/Language items can be embedded at once, each just its own
 * named chip (e.g. "Low-light Vision", "Poison", "Common").
 */
export default class LastArcTraitData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),
      category: new StringField({
        required: true,
        initial: "sense",
        choices: ["language", "sense", "immunity", "resistance", "weakness"]
      })
    };
  }
}
