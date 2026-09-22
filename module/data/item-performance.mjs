import LastArcItemBaseData from "./item-base.mjs";
import { LAST_ARC } from "../helpers/config.mjs";

const { SchemaField, NumberField, StringField, BooleanField } = foundry.data.fields;

/**
 * A single effect tier within a performance's Perform check (Chapter 9).
 * Mirrors item-spell.mjs's tierSchema exactly: most performances are a
 * flat "beat the target's Will Defence, or nothing happens" (tier1 with
 * threshold left blank means "any success"); a few (Arrow Aubade,
 * Champion's Virelai, Savage Scherzo, etc.) scale their effect by how
 * high the check's raw total climbs, using threshold to gate each rung.
 * Evaluated tier1 -> tier6, highest threshold first; the first tier
 * whose threshold is met (or left blank) is used.
 */
function tierSchema() {
  return new SchemaField({
    threshold: new NumberField({ required: false, integer: true, nullable: true, initial: null }),
    label: new StringField({ required: false, initial: "" }),
    damageFormula: new StringField({ required: false, initial: "" })
  });
}

export default class LastArcPerformanceData extends LastArcItemBaseData {

  static defineSchema() {
    const schema = super.defineSchema();

    // Which of the 3 Perform sub-checks (Chapter 9) this bardic
    // performance is made with. Only Instrument checks benefit from an
    // equipped Instrument's Performance Bonus; "Performing in Melee"
    // also penalises the three differently (-5 for Instrument, -2 for
    // Dance/Oratory) — both left as chat-card reminders below rather
    // than enforced, since this system doesn't track threatened areas.
    schema.method = new StringField({
      required: true,
      initial: "instrument",
      choices: Object.keys(LAST_ARC.performMethods)
    });

    // Which action-economy slot performing this spends. The book gives
    // performances no "Time:" line of their own (unlike spells) — the
    // general rule (Chapter 10) is that any skill check, performing
    // included, is a Primary Action by default. Left editable for the
    // rare exception (e.g. the Medley talent's All-out Action to stack
    // 3 performances into a single check) rather than hard-coded.
    schema.performTime = new StringField({
      required: true,
      initial: "primary",
      choices: Object.keys(LAST_ARC.actionCategories)
    });

    // Whether this performance opposes a target's Will Defence — true
    // for every enfeebling performance in the book (Corrival's Requiem,
    // Knave's Madrigal, Savage Scherzo, etc.), false for an enhancing
    // performance that just takes effect on allies with no roll to beat
    // (Beau Capriccio, Champion's Virelai, Vigil's Overture, etc.).
    schema.opposesWill = new BooleanField({ required: true, initial: false });

    schema.range = new StringField({ required: false, initial: "" });
    schema.target = new StringField({ required: false, initial: "" });

    // Area of Effect template — same shape/size model as item-spell.mjs's
    // schema.area (see there for the full explanation). "none" for a
    // performance that just affects "allies"/"an enemy" with nothing to
    // draw; a shape otherwise, sized in squares.
    schema.area = new SchemaField({
      shape: new StringField({ required: true, initial: "none", choices: ["none", "circle", "cone", "ray"] }),
      size: new NumberField({ required: true, integer: true, initial: 0, min: 0 })
    });

    // Up to 6 graduated effect tiers (see tierSchema above). A simple
    // single-effect performance just needs tier1's label filled in.
    schema.tier1 = tierSchema();
    schema.tier2 = tierSchema();
    schema.tier3 = tierSchema();
    schema.tier4 = tierSchema();
    schema.tier5 = tierSchema();
    schema.tier6 = tierSchema();

    // Rules text that doesn't fit the tier model (e.g. Savage Scherzo/
    // Scamp's Nocturne's "targets become immune to this performance
    // until the start of your next turn"). Informational only.
    schema.special = new StringField({ required: false, initial: "" });

    // Fallback flat formula (used only if no tier has a label set) and
    // what it rolls against — every performance that deals a numeric
    // effect targets either HP (Savage Scherzo's damage) or MP (Scamp's
    // Nocturne's drain); "resource" picks which one a hit is applied to.
    schema.damage = new SchemaField({
      formula: new StringField({ required: false, initial: "" }),
      type: new StringField({ required: false, initial: "" }),
      resource: new StringField({ required: true, initial: "hp", choices: ["hp", "mp"] })
    });

    return schema;
  }
}
