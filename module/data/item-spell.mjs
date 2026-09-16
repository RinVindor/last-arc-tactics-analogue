import LastArcItemBaseData from "./item-base.mjs";
import { LAST_ARC } from "../helpers/config.mjs";

const { SchemaField, NumberField, StringField, BooleanField } = foundry.data.fields;

/**
 * A single effect tier within a spell's Spellcraft check (Chapter 8).
 * Many spells are a flat "beat the target's Defence, or nothing
 * happens" — those just need tier1 filled in with threshold left blank
 * (meaning "any success"). Spells with graduated effects (e.g. "DC 20:
 * full effect; otherwise: half effect") use threshold to require the
 * check's raw total to reach that number before this tier applies.
 * Evaluated tier1 -> tier2 -> tier3, from the highest threshold down;
 * the first tier whose threshold is met (or left blank) is used.
 */
function tierSchema() {
  return new SchemaField({
    threshold: new NumberField({ required: false, integer: true, nullable: true, initial: null }),
    label: new StringField({ required: false, initial: "" }),
    damageFormula: new StringField({ required: false, initial: "" })
  });
}

export default class LastArcSpellData extends LastArcItemBaseData {

  static defineSchema() {
    const schema = super.defineSchema();

    schema.school = new StringField({
      required: true,
      initial: "black",
      choices: ["black", "blue", "green", "red", "white"]
    });

    // High Arcana (Chapter 8) isn't its own school — it's an upgraded
    // casting of a spell from one of the 5 schools above, at double MP
    // cost. Represent it as a flag on the spell entry rather than a
    // separate roll-time choice, since this system doesn't have a
    // roll-time options dialog; duplicate the item if a character wants
    // both versions available.
    schema.highArcana = new BooleanField({ required: true, initial: false });

    schema.manaCost = new NumberField({ required: true, integer: true, initial: 1, min: 0 });

    // Which action-economy slot casting this spell spends (Chapter 10
    // integration) — matches the spell's own "Time:" entry in the book
    // (e.g. "Time: Primary Action").
    schema.castingTime = new StringField({
      required: true,
      initial: "primary",
      choices: Object.keys(LAST_ARC.actionCategories)
    });

    schema.range = new StringField({ required: false, initial: "" });
    schema.target = new StringField({ required: false, initial: "" });

    // Which Defence (if any) the Spellcraft check must beat for the
    // spell to take effect at all. "none" means the spell doesn't
    // oppose a Defence (buffs, heals, and other unopposed effects).
    schema.defenceType = new StringField({
      required: true,
      initial: "none",
      choices: ["none", "fortitude", "reflex", "will"]
    });

    // Up to 3 graduated effect tiers (see tierSchema above). Simple
    // single-effect spells just need tier1's label (and damageFormula,
    // if any) filled in.
    schema.tier1 = tierSchema();
    schema.tier2 = tierSchema();
    schema.tier3 = tierSchema();

    // Kept as a simple fallback: if no tier has a label set, casting
    // just rolls this flat formula on a successful check (the original,
    // simpler behaviour), rather than requiring tiers to be filled in
    // for every spell.
    schema.damage = new SchemaField({
      formula: new StringField({ required: false, initial: "" }),
      type: new StringField({ required: false, initial: "" })
    });

    return schema;
  }
}
