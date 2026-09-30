import { LAST_ARC } from "../helpers/config.mjs";

const { HTMLField, NumberField, SchemaField, StringField, ArrayField } = foundry.data.fields;

/**
 * Data model for the "classFeature" Item type — a single level-gated
 * grant belonging to a Class or Advanced Class item (Chapter 3/12),
 * the same role D&D5e's "feature" item plays for its classes.
 *
 * A Class Feature is created on its own (Items sidebar, or a
 * compendium) and then dragged onto a Class/Advanced Class item's own
 * sheet — its General tab's Features drop zone — to reference it (see
 * LastArcItem#addFeature/#removeFeature in documents/item.mjs, and
 * item-sheet.mjs's #onDropFeature). This replaces the old free-text
 * levelFeatures list: a real Item can be reused across multiple
 * classes/characters, edited once, and (for the fields below) actually
 * automated rather than just recorded as a reminder.
 *
 * A Class/Advanced Class item resolves every Class Feature it
 * references fresh on each derived-data pass into a live array
 * (system.features — see LastArcItem#prepareDerivedData), the same
 * "always current, not copied" technique used for the Material socket:
 * edit a Class Feature once, and every Class item referencing it (and
 * every character carrying one of those Class items) sees the change
 * immediately.
 *
 * `level` is the CLASS's own level (not character level) a character
 * needs in the class this feature is attached to before it's granted.
 * LastArcActor#_prepareCharacterData only folds a feature's bonus
 * fields into HP/MP/Defences once its owning Class item's own `level`
 * has reached this value.
 *
 * The bonus fields are optional, additive automation for a feature
 * that grants a flat numeric benefit (e.g. a Warrior's 1st-level
 * Defence Bonuses). Most of the book's actual per-class tables grant a
 * CHOICE instead (a Talent pick from a Talent Tree, a Bonus Technick
 * pick with prerequisites) that can't be auto-applied this way — for
 * those, leave the bonus fields at 0 and use `description` to record
 * what the player/GM need to apply by hand, same spirit as the old
 * levelFeatures list this replaces.
 *
 * `grantItemUuids` is for the rarer case of a FIXED, no-choice grant of
 * one or more other Items (e.g. a Warrior's 1st-level "Starting
 * Technicks" — a specific list of Technicks, not a pick) — referenced
 * the same way as Class Features themselves (drag onto this item's own
 * Grants zone), resolved live into `system.grantItems` (see item.mjs).
 * Nothing is imported automatically just because the level is reached:
 * the owning Class item's own Grant button (LastArcItem#grantFeatureItems)
 * is an explicit, one-time, player-triggered action, deliberately not
 * wired into derived data — repeatedly importing copies of the same
 * Technicks every time Foundry recalculates derived data would be far
 * too easy to get wrong (duplicate items, fights with a player who
 * customized or removed one on purpose).
 */
export default class LastArcClassFeatureData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),

      level: new NumberField({ required: true, integer: true, initial: 1, min: 1 }),

      hpBonus: new NumberField({ required: true, integer: true, initial: 0 }),
      mpBonus: new NumberField({ required: true, integer: true, initial: 0 }),
      trainedSkillsBonus: new NumberField({ required: true, integer: true, initial: 0 }),
      // How many Talent Tree picks this feature grants once unlocked
      // (e.g. a class's "Talent (Level N)" row) — folded into
      // system.talentPicksAvailable on the actor (see actor.mjs), and
      // compared there against how many Talent items are actually
      // embedded to produce a picked/available counter, same idea as
      // Second Wind's uses-remaining display. The CHOICE of which
      // talent to pick is still made by hand (drag the chosen Talent
      // item onto the character) — only the count is automated.
      talentPicksBonus: new NumberField({ required: true, integer: true, initial: 0 }),

      defenceBonus: new SchemaField(
        Object.keys(LAST_ARC.defences).reduce((obj, key) => {
          obj[key] = new NumberField({ required: true, integer: true, initial: 0 });
          return obj;
        }, {})
      ),

      // Live UUID references to other Items this feature grants outright
      // (no choice involved) once unlocked — see the header comment.
      grantItemUuids: new ArrayField(new StringField(), { initial: [] })
    };
  }
}
