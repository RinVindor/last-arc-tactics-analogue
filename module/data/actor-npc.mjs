import LastArcCharacterData from "./actor-character.mjs";

const { SchemaField, NumberField, StringField } = foundry.data.fields;

/**
 * DataModel for the "npc" Actor type — the GM-facing statblock format
 * from Chapter 15 ("Allies and Adversaries")/the NPC Codex (p.198),
 * built on top of the "character" data model rather than beside it.
 *
 * The book's own NPC Statblock example lays out Attributes, Defences,
 * HP/MP, Skills, Talents, Technicks, and equipped items in exactly the
 * same terms Chapter 1/3/5/10 already define for player characters — an
 * NPC is simply a character built the same way and then presented
 * compactly. Rather than re-deriving that whole engine a second time
 * (attribute modifiers, Defence math, HP/MP-by-class-die, Break Gauge,
 * Break Threshold, skills, weapon skills, action economy, Second Wind),
 * this data model — and LastArcActor#_prepareCharacterData in
 * documents/actor.mjs, which now runs for both types — simply reuses
 * all of it as-is, including Race/Class/Advanced Class/Size/Ethos and
 * Language/Sense/Immunity/Resistance/Weakness now being dropped-on Items
 * shared with the Character sheet (see item-race.mjs, item-class.mjs,
 * item-size.mjs, item-ethos.mjs, item-trait.mjs, and
 * actor-character.mjs's own schema.details, which now carries `ethos`
 * alongside `race`/`class`/`size` for exactly that reason — an NPC no
 * longer needs its own copy of any of those).
 *
 * Loot/Steal tables were dropped from here too: they duplicated what the
 * inherited Inventory tab already does (drop equipment onto an NPC, mark
 * it Equipped or not) with no extra mechanical benefit of its own.
 *
 * Everything actually new here is what a PC sheet has no reason to
 * track: Challenge Rating and the XP awarded for defeating this NPC,
 * npc.classLevels (purely flavour text for a multiclass mix a single
 * Class + Advanced Class item pair can't fully spell out, e.g. the
 * book's own "Nonheroic 2 / Initiate 4" — never feeds into any
 * calculation), and passive Perception, called out on its own line in
 * the book's statblock format.
 */
export default class LastArcNpcData extends LastArcCharacterData {

  /**
   * One-time compatibility move for NPCs saved before Ethos became a
   * shared Character-schema field (schema.details.ethos) instead of an
   * NPC-only one (schema.npc.ethos): carries that value across so it
   * isn't silently lost. The old Languages/Senses/Immunities/
   * Resistances/Weaknesses free-text fields and the Loot/Steal tables
   * have no such migration — turning comma-separated text into discrete
   * Items isn't something a data migration can safely guess at, so any
   * NPC using those pre-Items needs them re-entered as dropped Items by
   * hand (or via the "create the standard traits" macro).
   * @override
   */
  static migrateData(source) {
    if (source.npc?.ethos && !source.details?.ethos) {
      source.details ??= {};
      source.details.ethos = source.npc.ethos;
    }
    // NPCs and beasts made by the statblock macros before the Steal
    // field existed kept their Steal line only in the biography.
    if (source.npc && !source.npc.steal && typeof source.details?.biography === "string") {
      const m = source.details.biography.match(/<strong>Steal:<\/strong>\s*([^<]*)/);
      if (m) source.npc.steal = m[1].replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").trim();
    }
    return super.migrateData(source);
  }

  static defineSchema() {
    const schema = super.defineSchema();

    schema.npc = new SchemaField({
      cr: new StringField({ required: true, initial: "1" }),
      xpReward: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      classLevels: new StringField({ required: true, initial: "" }),
      passivePerception: new NumberField({ required: true, integer: true, initial: 10 }),
      // The book's Steal line, as printed ("Moondust (5%), Antidote
      // (20%)"): what a pickpocket rolls d% against (helpers/pickpocket.mjs).
      steal: new StringField({ required: true, initial: "" })
    });

    return schema;
  }
}
