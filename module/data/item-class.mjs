import { LAST_ARC } from "../helpers/config.mjs";

const { HTMLField, StringField, NumberField, SchemaField, ArrayField } = foundry.data.fields;

/**
 * Shared data model for both the "class" and "advancedClass" Item types
 * — Chapter 3's six base classes and Chapter 12's Advanced Classes are
 * the same shape (a hit die, a mana die, an initiative die, Defence
 * bonuses at 1st level), so one model backs both
 * (`CONFIG.Item.dataModels.class`/`.advancedClass` in
 * last-arc-tactics-analogue.mjs both point here).
 *
 * Drag a Class item onto a character or NPC to add it to that actor's
 * Classes tab — replacing the old fixed dropdown driven by
 * LAST_ARC.classes (that table is now only seed data for a "create the
 * standard classes" macro, same as races). Multiclassing is expected
 * (Chapter 10's Hero Points rule already reads "any character with 1+
 * levels in either a base class or advanced class"), so unlike Race/
 * Size/Ethos, "class" and "advancedClass" are NOT singleton item types —
 * a character can carry any number of each, one entry per class taken,
 * each leveled independently via its own `level` field below (see the
 * Classes tab in actor-sheet.mjs/character-sheet.hbs/npc-sheet.hbs).
 * LastArcActor#_prepareCharacterData sums every class-type item's own
 * `level` into the character's total level, and sums each item's own
 * hitDie/manaDie/defenceBonus contribution (scaled by that item's own
 * level) into HP/MP/Defences — same idea as a standard d20 multiclass
 * table, just without a shared class-level cross-reference chart, since
 * Chapter 12's own Advanced Class tables aren't in this system's source
 * material yet. initiativeDie is read from whichever class-type item
 * currently has the highest level (ties keep whichever was found first).
 *
 * The item's own sheet (item-sheet.mjs/item-sheet.hbs) splits this data
 * across two tabs: General (description + a Features drop zone — drag
 * on any "classFeature" Item to reference it, D&D5e-style, e.g. a
 * "3rd Level: Extra Attack" feature) and Numbers (level/hitDie/manaDie/
 * initiativeDie/defenceBonus/trainedSkills — everything
 * LastArcActor#_prepareCharacterData actually reads). featureUuids
 * stores live UUID references to "classFeature" Items — resolved fresh
 * each derived-data pass into `system.features` (see item.mjs), same
 * technique as the Material socket. Once this class item's own `level`
 * reaches a referenced feature's own `level`, LastArcActor sums that
 * feature's bonus fields (hpBonus/mpBonus/defenceBonus/
 * trainedSkillsBonus) into the character's totals automatically; a
 * feature that only grants a choice (a Talent pick, say) just leaves
 * those at 0 and uses its own description as a reminder, same as
 * before.
 */
export default class LastArcClassData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),

      level: new NumberField({ required: true, integer: true, initial: 1, min: 1 }),

      hitDie: new SchemaField({
        start: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
        perLevel: new NumberField({ required: true, integer: true, initial: 0, min: 0 })
      }),
      manaDie: new SchemaField({
        start: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
        perLevel: new NumberField({ required: true, integer: true, initial: 0, min: 0 })
      }),
      initiativeDie: new StringField({ required: true, initial: "d8" }),

      defenceBonus: new SchemaField(
        Object.keys(LAST_ARC.defences).reduce((obj, key) => {
          obj[key] = new NumberField({ required: true, integer: true, initial: 0 });
          return obj;
        }, {})
      ),

      // Reference-only, matching how this already worked on the old
      // LAST_ARC.classes table (never enforced in code — the number of
      // Trained skills a player picks is applied by hand, same as before).
      trainedSkills: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),

      // Live UUID references to "classFeature" Items dropped onto this
      // class's General tab — see the header comment above and
      // LastArcItem#addFeature/#removeFeature.
      featureUuids: new ArrayField(new StringField(), { initial: [] })
    };
  }
}
