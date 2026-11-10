import LastArcItemBaseData from "./item-base.mjs";
import { LAST_ARC } from "../helpers/config.mjs";
import { craftingSchema } from "./shared-fields.mjs";

const { SchemaField, NumberField, StringField, BooleanField, ArrayField } = foundry.data.fields;

/**
 * Catch-all for physical items that aren't one of the dedicated
 * equipment types (weapon/armor/instrument/accessory/prosthetic/
 * ammunition/bag) — General Equipment (kits, tools), Potions, Poisons,
 * Spell Scrolls, and Orchestral Scores all live here, distinguished by
 * `category`. Unlike those dedicated types, Gear doesn't track Object
 * Statistics (Chapter 10's size-based Durability/Break DC) or take a
 * socketed Material — most of these aren't meaningfully "attacked as an
 * object" the way a weapon or suit of armour is — but per Chapter 7 it
 * still has an Availability rating and (for anything alchemical) its own
 * Crafting recipe, same shape as item-equipment-base.mjs's.
 */
export default class LastArcGearData extends LastArcItemBaseData {

  static defineSchema() {
    const schema = super.defineSchema();
    schema.category = new StringField({ required: false, initial: "general" });

    schema.availability = new StringField({
      required: true,
      initial: "common",
      choices: Object.keys(LAST_ARC.availability)
    });

    schema.crafting = craftingSchema();

    // Area of Effect template (only meaningful for an Inhaled poison —
    // same shape/units as item-spell.mjs's own `area` field, and reuses
    // its placement code (helpers/area-template.mjs) as-is. "none"/0 on
    // every other Gear item, same as a spell with no AoE.
    schema.area = new SchemaField({
      shape: new StringField({ required: true, initial: "none", choices: ["none", "circle", "cone", "ray"] }),
      size: new NumberField({ required: true, integer: true, initial: 0, min: 0 })
    });

    // ----- Poisons (Chapter 7) -----
    // "A poison may be applied to a single weapon, item, or 10 pieces of
    // ammunition... Poisons are either ingested, inhaled, or contracted
    // via damage or contact and attack the infected target's Fort
    // Defence... until removed." Only meaningful for category "poison",
    // but harmless/blank on every other Gear item (same pattern as
    // `crafting` above). All 4 delivery methods are always present —
    // several book poisons carry more than one (e.g. Hag's Grasp is
    // Ingested/Injury) — so this is a set of independent toggles, not a
    // single choice, and a GM can flip on a method the book didn't print
    // for a homebrew poison.
    schema.poison = new SchemaField({
      types: new SchemaField({
        injury: new BooleanField({ required: true, initial: false }),
        contact: new BooleanField({ required: true, initial: false }),
        ingested: new BooleanField({ required: true, initial: false }),
        inhaled: new BooleanField({ required: true, initial: false })
      }),
      // The poison's own attack roll (Chapter 7's "d20+##" column) — a
      // fixed formula representing the poison's own potency, NOT a
      // character skill check, so it never explodes/crits/fumbles the
      // way a weapon attack does; just rolled and compared to the
      // target's Fortitude Defence.
      attackFormula: new StringField({ required: false, initial: "1d20" }),
      // Optional damage/MP-loss dice from the poison's own effect text
      // (e.g. Black Adder Venom's "2d6", Hag's Grasp's "4d6 MP") — blank
      // for a poison whose effect is Break-Gauge/status only (e.g.
      // Basilisk Venom), which is rolled as a pure attack with no
      // separate effect roll. NOTE 7 (Exploding Dice) applies here too,
      // same as every other damage roll in this system.
      effectFormula: new StringField({ required: false, initial: "", blank: true }),
      effectResource: new StringField({ required: true, initial: "hp", choices: ["hp", "mp"] }),
      // What the poison still does when its per-turn attack MISSES —
      // several book poisons print "otherwise, half damage/effect".
      // "none" (default): nothing on a miss. "half": effect dice and
      // Break Gauge steps are halved (rounded down) on a miss.
      missEffect: new StringField({ required: true, initial: "none", choices: ["none", "half"] }),
      // Break Gauge steps the target is pushed toward Broken on a hit
      // (Chapter 10 track, 0-5) — for Break-Gauge poisons like Basilisk
      // Venom. 0 = none.
      breakGaugeSteps: new NumberField({ required: true, integer: true, initial: 0, min: 0, max: 5 }),
      // Book poisons move "persistent" steps: recovery can't climb back
      // above them while the poison is still in the target's system.
      breakGaugePersistent: new BooleanField({ required: true, initial: true }),
      // Gauge-threshold rider ("If the target is 4 or more steps down the
      // Break Gauge, they become petrified"): a status id applied once the
      // target's gauge reaches gaugeStatusAt. Blank = none.
      gaugeStatus: new StringField({ required: true, initial: "", blank: true }),
      gaugeStatusAt: new NumberField({ required: true, integer: true, initial: 4, min: 1, max: 5 }),
      // Medicine DC to remove the poison once it's taken hold (Chapter
      // 7's own "Requires a DC ## Medicine check to remove" line) — not
      // automated (no Medicine-check button here), just surfaced on the
      // effect chat card as a GM/player reminder.
      removalDC: new NumberField({ required: false, integer: true, nullable: true, initial: null, min: 0 })
    });

    // ----- Aetheryte Shards (Chapter 17, p.362-363) -----
    // Only meaningful for category "aetheryteShard". `kind` picks which
    // of an item's infusion tracks it raises (item-equipment-base.mjs's
    // `infusion`), `tier` 1-5 is Viridescent/Azureous/Purpurean/Ocherous/
    // Damask, and `infusionDC` is the Alchemy DC to infuse it — see
    // helpers/aetheryte.mjs#infuseShard.
    schema.shard = new SchemaField({
      kind: new StringField({ required: true, blank: true, initial: "", choices: ["", "stellar", "solar", "lunar"] }),
      tier: new NumberField({ required: true, integer: true, initial: 0, min: 0, max: 5 }),
      infusionDC: new NumberField({ required: true, integer: true, initial: 0, min: 0 })
    });

    // ----- Relics (Chapter 17, p.364-367) -----
    // Only meaningful for category "relic": the Last Resort this relic
    // teaches and the talent tree it corresponds to — see
    // helpers/last-resorts.mjs#studyRelic.
    schema.relic = new SchemaField({
      lastResort: new StringField({ required: false, initial: "" }),
      talentTree: new StringField({ required: false, initial: "" })
    });

    // ----- Aeon Idols (Chapter 13, p.218) -----
    // Only meaningful for category "idol": the summoned Aeon's portrait
    // (Actor image) and token image. With `multi` on, the Aeon is summoned
    // as every creature in `creatures` (Multi-Summon, like Pleiades'
    // Maiden and Pythoness — or any number for homebrew), each its own
    // token sharing one HP/MP pool — see helpers/summoning.mjs#materializeAeon.
    schema.idol = new SchemaField({
      portrait: new StringField({ required: false, blank: true, initial: "" }),
      token: new StringField({ required: false, blank: true, initial: "" }),
      multi: new BooleanField({ required: true, initial: false }),
      creatures: new ArrayField(new SchemaField({
        name: new StringField({ required: false, blank: true, initial: "" }),
        portrait: new StringField({ required: false, blank: true, initial: "" }),
        token: new StringField({ required: false, blank: true, initial: "" })
      }))
    });

    // ----- Light sources (Chapter 13, Visibility, p.246) -----
    // `radius` is the book's visibility in squares (0 = not a light
    // source; Candle, Torch, Lamp and Lantern fill theirs in by name) and
    // `hours` its burn time. `lit` lights the bearer's token, and
    // `burnLeft` is the world-time seconds left on the one burning — see
    // helpers/light.mjs.
    schema.light = new SchemaField({
      radius: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      hours: new NumberField({ required: true, initial: 0, min: 0 }),
      lit: new BooleanField({ required: true, initial: false }),
      burnLeft: new NumberField({ required: true, initial: 0, min: 0 })
    });

    // ----- Traps and Hazards (Chapter 14, p.242-245) -----
    // Only meaningful for category "trap" or "hazard": the attack the
    // trap/hazard makes against every targeted token and the damage it
    // deals — see helpers/traps.mjs#triggerTrap. `autoHit` covers the
    // "Attack: Automatic Success" traps (pits, crushing room).
    schema.trap = new SchemaField({
      cr: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      attackBonus: new NumberField({ required: true, integer: true, initial: 0 }),
      defence: new StringField({ required: true, initial: "reflex", choices: ["reflex", "fortitude", "will"] }),
      autoHit: new BooleanField({ required: true, initial: false }),
      damageFormula: new StringField({ required: false, initial: "" }),
      damageType: new StringField({ required: false, blank: true, initial: "" }),
      halfOnMiss: new BooleanField({ required: true, initial: true }),
      ignoreDR: new BooleanField({ required: true, initial: false }),
      explodeExtraDice: new NumberField({ required: true, integer: true, initial: 1, min: 1 }),
      detectDC: new NumberField({ required: false, integer: true, nullable: true, initial: null, min: 0 }),
      onHit: new StringField({ required: false, initial: "" })
    });

    return schema;
  }
}
