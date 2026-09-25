import LastArcNpcData from "./actor-npc.mjs";

const { SchemaField, NumberField, BooleanField } = foundry.data.fields;

/**
 * DataModel for the "beast" Actor type — Chapter 16's Bestiary
 * statblock format, built on top of "npc" (which is itself built on
 * "character" — see actor-npc.mjs) the same way NPC reuses the whole
 * Character engine rather than re-deriving it. A Bestiary entry is a
 * GM statblock exactly like an NPC one (Attributes, Defences, HP/MP,
 * Skills, CR/XP, Passive Perception...), plus everything Chapter 16
 * adds on top.
 *
 * Temperament, Creature Category, Additional Traits, Natural Attacks
 * (which also covers Special Attacks), and Natural Armour are now all
 * their own droppable Item types (item-temperament.mjs, item-creature-
 * category.mjs, item-additional-trait.mjs, item-natural-attack.mjs,
 * item-natural-armor.mjs — see those files and LastArcActor#
 * _prepareCharacterData/dice.mjs for how each is read), same as Race/
 * Size/Ethos/Trait already are — this data model only keeps the handful
 * of things that are genuinely simple per-instance numbers/toggles
 * rather than droppable content of their own: Space/Reach and Swarm/
 * Pack/Horde. Loot/Steal are not modeled here at all — the existing
 * Inventory tab (items with quantity/price) already covers both
 * loot and stealable-item bookkeeping, so the book's percentage-roll
 * loot/steal tables were dropped as a duplicate mechanic.
 */
export default class LastArcBeastData extends LastArcNpcData {

  static defineSchema() {
    const schema = super.defineSchema();

    schema.beast = new SchemaField({
      // Space/Reach (Chapter 16): shown on the Offence line of every
      // statblock; reference only (this system has no grid/template
      // engine tracking actual token footprint or melee reach).
      space: new NumberField({ required: true, integer: true, initial: 1, min: 1 }),
      reach: new NumberField({ required: true, integer: true, initial: 1, min: 1 }),

      // Swarms, Packs, and Hordes (Chapter 16): "make the following
      // adjustments: ...CR +2, size +1 category (not stats or reach),
      // double HP, melee hits all squares in reach, ranged becomes an
      // area attack, skill checks +5... You may double these
      // adjustments to create a horde." A swarm and a pack use the
      // exact same adjustments (the book gives them no separate
      // numbers), so this is one toggle rather than two, plus a second
      // "Horde" toggle that doubles the adjustments again — see
      // LastArcActor#_prepareCharacterData's swarmTier for the parts
      // this system can actually automate (HP multiplier, flat Skill
      // bonus, +dice damage taken from area attacks) versus the
      // battlefield-scale ones left as GM reminders (CR, footprint,
      // melee/ranged targeting).
      swarmOrPack: new BooleanField({ required: true, initial: false }),
      horde: new BooleanField({ required: true, initial: false })
    });

    return schema;
  }
}
