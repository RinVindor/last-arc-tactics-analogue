import { LAST_ARC } from "../helpers/config.mjs";

const { HTMLField, StringField } = foundry.data.fields;

/**
 * A "size" item represents one of Chapter 10's nine creature sizes
 * (Fine through Colossal). Drag one onto a character or NPC to set it —
 * a singleton slot, like Race/Class/Ethos (see LastArcCharacterSheet#
 * _onDropItem). The actual size-based numbers (Break Threshold bonus,
 * grapple modifier, equipment sizing) still live in config.mjs's fixed
 * LAST_ARC tables, keyed by `sizeKey` here — those are universal game
 * constants a creature's size can't sensibly override per-instance,
 * unlike a Class's hit die or a Race's attribute adjustments. Dropping
 * this item just writes `sizeKey` into system.details.size, which
 * LastArcActor#_prepareCharacterData and dice.mjs's grapple check both
 * already read directly.
 */
export default class LastArcSizeData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),
      sizeKey: new StringField({ required: true, initial: "medium", choices: Object.keys(LAST_ARC.sizes) })
    };
  }
}
