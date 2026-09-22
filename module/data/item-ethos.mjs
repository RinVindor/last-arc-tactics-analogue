const { HTMLField } = foundry.data.fields;

/**
 * An "ethos" item represents a character's or NPC's ethos (Chapter 14
 * notes "ethos affects certain mechanical aspects of the game" but the
 * demo rulebook this system is built from doesn't spell out a universal
 * table for that — unlike Race/Class/Size, there's nothing concrete to
 * model here yet, so this is intentionally just a name + description,
 * e.g. "Pure Neutral" as seen on the book's own NPC statblock example).
 * A singleton slot, like Race/Class/Size — dropping one replaces
 * whichever Ethos item was there before (see LastArcCharacterSheet#
 * _onDropItem) and writes its name into system.details.ethos.
 */
export default class LastArcEthosData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" })
    };
  }
}
