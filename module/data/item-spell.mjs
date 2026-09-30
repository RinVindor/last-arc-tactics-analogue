import LastArcItemBaseData from "./item-base.mjs";
import { LAST_ARC } from "../helpers/config.mjs";
import { animationSchema } from "./shared-fields.mjs";

const { SchemaField, NumberField, StringField, BooleanField } = foundry.data.fields;

/**
 * A single effect tier within a spell's Spellcraft check (Chapter 8).
 * Many spells are a flat "beat the target's Defence, or nothing
 * happens" — those just need tier1 filled in with threshold left blank
 * (meaning "any success"). Spells with graduated effects (e.g. "DC 20:
 * full effect; otherwise: half effect") use threshold to require the
 * check's raw total to reach that number before this tier applies.
 * Evaluated tier1 -> tier6, from the highest threshold down; the first
 * tier whose threshold is met (or left blank) is used. 6 slots covers
 * every DC ladder found in the book (Cleanse's is the longest, at 6).
 */
function tierSchema() {
  return new SchemaField({
    threshold: new NumberField({ required: false, integer: true, nullable: true, initial: null }),
    label: new StringField({ required: false, initial: "" }),
    damageFormula: new StringField({ required: false, initial: "" })
  });
}

/**
 * One boolean per High Arcana option (Chapter 8), used for both the
 * "available on this spell" schema (item sheet) and the "active for
 * the next cast" schema (character sheet row toggle) below.
 */
function highArcanaSchema(initial) {
  return new SchemaField({
    adamant: new BooleanField({ required: true, initial }),
    distant: new BooleanField({ required: true, initial }),
    enlarged: new BooleanField({ required: true, initial }),
    intensified: new BooleanField({ required: true, initial }),
    lingering: new BooleanField({ required: true, initial }),
    multi: new BooleanField({ required: true, initial })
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

    // High Arcana (Chapter 8): special abilities a caster applies when
    // casting ANY spell — not spell-specific templates — but not every
    // option makes sense for every spell (Multi-Spell only works on
    // single-target spells; Lingering Spell only on ones with a scaling
    // duration; etc.), so each spell tracks two separate 6-flag sets:
    //  - highArcanaAvailable: which of the 6 are offered at all for
    //    this spell (edited on the item's own sheet).
    //  - highArcanaActive: which one is toggled on for the next/current
    //    casting (edited directly from the spell's row on the character
    //    sheet). The book says High Arcana "cannot be stacked" — the
    //    sheet enforces at most one active at a time.
    // Using any High Arcana doubles the spell's Mana Cost. Two of the
    // six have an automatable mechanical effect (Adamant ignores the
    // Break Gauge penalty on the Spellcraft check; Intensified doubles
    // damage dice); the other four (Distant/Enlarged/Lingering/Multi)
    // affect range, area, duration, or extra targets — none of which
    // this system tracks as real numbers yet, so those are flagged in
    // the cast's chat card as a manual reminder rather than enforced.
    schema.highArcanaAvailable = highArcanaSchema(true);
    schema.highArcanaActive = highArcanaSchema(false);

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

    // Area of Effect template (Chapter 8's area-effect spells, e.g.
    // Luminescence/Healing Wind's "within 6 squares" burst or the
    // Monologue talent's "6 square cone"): "none" for a single-target
    // spell with nothing to place; otherwise a shape to draw on the
    // canvas via this item's "Place Template" button. `size` is in
    // squares, matching how every distance in the book is written —
    // converted to the scene's actual distance units at placement time.
    // Enlarged Spell (High Arcana) doubles this automatically when active.
    schema.area = new SchemaField({
      shape: new StringField({ required: true, initial: "none", choices: ["none", "circle", "cone", "ray"] }),
      size: new NumberField({ required: true, integer: true, initial: 0, min: 0 })
    });

    // Which Defence (if any) the Spellcraft check must beat for the
    // spell to take effect at all. "none" means the spell doesn't
    // oppose a Defence (buffs, heals, and other unopposed effects).
    schema.defenceType = new StringField({
      required: true,
      initial: "none",
      choices: ["none", "fortitude", "reflex", "will"]
    });

    // Up to 6 graduated effect tiers (see tierSchema above). Simple
    // single-effect spells just need tier1's label (and damageFormula,
    // if any) filled in.
    schema.tier1 = tierSchema();
    schema.tier2 = tierSchema();
    schema.tier3 = tierSchema();
    schema.tier4 = tierSchema();
    schema.tier5 = tierSchema();
    schema.tier6 = tierSchema();

    // Rules text that doesn't fit the tier model — extra conditions,
    // exceptions, or bonuses (e.g. Black Hole's "targets in more than
    // one square take +1 die of damage"). Purely informational; not
    // evaluated by the casting roll.
    schema.special = new StringField({ required: false, initial: "" });

    // Kept as a simple fallback: if no tier has a label set, casting
    // just rolls this flat formula on a successful check (the original,
    // simpler behaviour), rather than requiring tiers to be filled in
    // for every spell.
    schema.damage = new SchemaField({
      formula: new StringField({ required: false, initial: "" }),
      type: new StringField({ required: false, initial: "" })
    });

    // JB2A animation (see shared-fields.mjs) — plays automatically when
    // this spell is cast (dice.mjs#rollSpellCast).
    schema.animation = animationSchema();

    return schema;
  }
}
