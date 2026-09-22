import LastArcCharacterData from "./actor-character.mjs";

const { SchemaField, NumberField, StringField, ArrayField } = foundry.data.fields;

/**
 * DataModel for the "npc" Actor type — the GM-facing statblock format
 * from Chapter 15 ("Allies and Adversaries")/the NPC Codex (p.198),
 * built on top of the "character" data model rather than beside it.
 *
 * The book's own NPC Statblock example lays out Attributes, Defences,
 * HP/MP, Skills, Talents, Technicks, and equipped/loot/steal items in
 * exactly the same terms Chapter 1/3/5/10 already define for player
 * characters — an NPC is simply a character built the same way and then
 * presented compactly. Rather than re-deriving that whole engine a
 * second time (attribute modifiers, Defence math, HP/MP-by-class-die,
 * Break Gauge, Break Threshold, skills, weapon skills, action economy,
 * Second Wind), this data model — and LastArcActor#_prepareCharacterData
 * in documents/actor.mjs, which now runs for both types — simply reuses
 * all of it as-is. A GM still picks a class + level (or leans on the
 * misc/miscMax override fields already on every one of those, exactly
 * as a player would to hand-tune a number) to land on a printed
 * statblock's numbers; npc.classLevels below is purely the flavour text
 * for anything fancier (e.g. the book's own "Nonheroic 2/ Initiate 4")
 * that a single class+level dropdown can't express, and never feeds
 * into any calculation.
 *
 * Everything actually new here is what a PC sheet has no reason to
 * track: Challenge Rating and the XP awarded for defeating this NPC,
 * ethos/languages/senses (including passive Perception, called out on
 * its own line in the book's format), immunities/resistances/weaknesses
 * (free text — the space of possible entries spans every damage type
 * *and* every status effect in the book, so a fixed checkbox grid would
 * either be huge or incomplete; typing "Cold, Poison, Sleep" is how the
 * book itself presents them too), and the Loot/Steal tables (Chapter 15's
 * %-chance reward lists, distinct from the Equipped items already
 * covered by the inherited Inventory tab).
 */
export default class LastArcNpcData extends LastArcCharacterData {

  static defineSchema() {
    const schema = super.defineSchema();

    schema.npc = new SchemaField({
      ethos: new StringField({ required: true, initial: "" }),
      cr: new StringField({ required: true, initial: "1" }),
      xpReward: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      classLevels: new StringField({ required: true, initial: "" }),
      languages: new StringField({ required: true, initial: "" }),
      senses: new StringField({ required: true, initial: "" }),
      passivePerception: new NumberField({ required: true, integer: true, initial: 10 }),
      immunities: new StringField({ required: true, initial: "" }),
      resistances: new StringField({ required: true, initial: "" }),
      weaknesses: new StringField({ required: true, initial: "" })
    });

    // Post-defeat reward tables (Chapter 15's NPC Statblock format):
    // each entry is a free-text description ("Wooden Breastplate", "500gp")
    // paired with a % chance, exactly as printed in the book
    // ("Wooden Breastplate (5%), Panacea (20%)...").
    const rewardEntry = () => new SchemaField({
      label: new StringField({ required: true, initial: "" }),
      chance: new NumberField({ required: true, integer: true, initial: 100, min: 0, max: 100 })
    });
    schema.loot = new ArrayField(rewardEntry(), { initial: [] });
    schema.steal = new ArrayField(rewardEntry(), { initial: [] });

    return schema;
  }
}
