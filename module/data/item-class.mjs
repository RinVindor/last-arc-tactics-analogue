import { LAST_ARC } from "../helpers/config.mjs";

const { HTMLField, StringField, NumberField, SchemaField, ArrayField, BooleanField } = foundry.data.fields;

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
 * `level` into the character's total level and follows the Rules
 * Cyclopedia's multiclassing rules (Levelling Up, p.54): only the
 * starting class (the first base Class added) grants its hitDie/manaDie
 * `start`, every other class grants `perLevel` (minimum 1) for each of
 * its levels; each Defence uses the highest defenceBonus of any one
 * class rather than a sum; and initiativeDie is the highest of the base
 * classes' dice (Advanced Classes have none).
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
 *
 * `requirements` (Chapter 12's own entry-prerequisite text, e.g. "To
 * qualify to become an alchemist, a character must fulfil the
 * following criteria...") is meaningful only for "advancedClass" items
 * — left at its defaults on a base "class" item, which has no entry
 * requirement of its own. Level/Trained Skills/Technicks are the parts
 * of that checklist a computer can actually verify, so those get real
 * fields and an automated met/unmet check (see LastArcItem#
 * prepareDerivedData's system.eligibility, computed only once this
 * item is embedded on an actor). Talents and Special are the parts
 * that don't reduce to a simple count — "any one talent from the
 * Animist tree and any one from the Elementalist tree", "must have
 * obtained a Loupon" — so those stay freeform reference text the
 * player/GM check by hand, same restraint already applied to Talent
 * prerequisites and Technicks generally. Nothing here ever blocks
 * dropping the item onto a character; it's read-only guidance.
 */
export default class LastArcClassData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: new HTMLField({ required: false, initial: "" }),

      level: new NumberField({ required: true, integer: true, initial: 1, min: 1 }),

      // Nonheroic (Chapter 15, p.249): these levels don't add to Defences,
      // and a character with only nonheroic levels gets no hero points
      // (see LastArcActor#_prepareCharacterData).
      nonheroic: new BooleanField({ required: true, initial: false }),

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
      featureUuids: new ArrayField(new StringField(), { initial: [] }),

      // Entry requirements (Chapter 12) — see the header comment above
      // for why Level/Trained Skills/Technicks are automated and
      // Talents/Special stay reference text. trainedSkills and
      // technicks are each a comma-separated list rather than an
      // ArrayField: it keeps the sheet to one plain text input apiece
      // (same spirit as Talent's own free-text talentTree field)
      // instead of needing its own add/remove row UI, and this
      // content is normally written once by whoever builds the class
      // item, not picked at the table. trainedSkills entries must
      // match a LAST_ARC.skills key (e.g. "persuasion", "lore") to be
      // checked automatically; technicks entries are matched by exact
      // Technick item name, same as the rest of this system's
      // exact-name-match automation (see actor.mjs's hasTechnick).
      requirements: new SchemaField({
        minLevel: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
        trainedSkills: new StringField({ required: false, initial: "" }),
        // A handful of Advanced Classes phrase their Skills requirement
        // as a Weapon Skill instead (e.g. "Trained Skills: Unarmed",
        // "Trained Skills: Light Weapons") — Chapter 5/6 tracks those
        // as a separate "proficient" boolean on weaponSkills, not
        // "trained" on skills, so they get their own comma-separated
        // list of LAST_ARC.weaponSkills keys here rather than being
        // forced into trainedSkills above.
        weaponSkillsProficient: new StringField({ required: false, initial: "" }),
        technicks: new StringField({ required: false, initial: "" }),
        talentsText: new StringField({ required: false, initial: "" }),
        special: new StringField({ required: false, initial: "" })
      })
    };
  }
}
