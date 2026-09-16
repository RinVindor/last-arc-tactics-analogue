import { LAST_ARC } from "../helpers/config.mjs";

const { SchemaField, NumberField, StringField, HTMLField, BooleanField } = foundry.data.fields;

/**
 * DataModel for the "character" Actor type.
 * Holds only source data; all math (modifiers, Defences, HP/MP max,
 * skill totals, Break Gauge penalties) is computed in
 * LastArcActor#prepareDerivedData.
 */
export default class LastArcCharacterData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    const schema = {};

    // ----- Attributes -----
    schema.attributes = new SchemaField(
      Object.keys(LAST_ARC.attributes).reduce((obj, key) => {
        obj[key] = new SchemaField({
          value: new NumberField({ required: true, integer: true, initial: 10, min: 1 })
        });
        return obj;
      }, {})
    );

    // ----- Details -----
    schema.details = new SchemaField({
      race: new StringField({ required: true, initial: "" }),
      class: new StringField({ required: true, initial: "warrior", choices: Object.keys(LAST_ARC.classes) }),
      size: new StringField({ required: true, initial: "medium", choices: Object.keys(LAST_ARC.sizes) }),
      level: new NumberField({ required: true, integer: true, initial: 1, min: 1, max: 20 }),
      xp: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      biography: new HTMLField({ required: false, initial: "" })
    });

    // ----- Resources (Hit Points / Mana Points) -----
    schema.resources = new SchemaField({
      hp: new SchemaField({
        value: new NumberField({ required: true, integer: true, initial: 10 }),
        temp: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
        miscMax: new NumberField({ required: true, integer: true, initial: 0 })
      }),
      mp: new SchemaField({
        value: new NumberField({ required: true, integer: true, initial: 0 }),
        miscMax: new NumberField({ required: true, integer: true, initial: 0 })
      })
    });

    // ----- Defences (misc modifiers only; base math is derived) -----
    schema.defences = new SchemaField(
      Object.keys(LAST_ARC.defences).reduce((obj, key) => {
        obj[key] = new SchemaField({
          misc: new NumberField({ required: true, integer: true, initial: 0 })
        });
        return obj;
      }, {})
    );

    // ----- Skills -----
    schema.skills = new SchemaField(
      Object.keys(LAST_ARC.skills).reduce((obj, key) => {
        obj[key] = new SchemaField({
          trained: new BooleanField({ required: true, initial: false }),
          misc: new NumberField({ required: true, integer: true, initial: 0 })
        });
        return obj;
      }, {})
    );

    // ----- Weapon Skills (Chapter 5) — a distinct category from Skills
    // above. "proficient" defaults true; being non-proficient with a
    // weapon skill applies a flat penalty rather than skills' Trained
    // bonus (see module/helpers/config.mjs). -----
    schema.weaponSkills = new SchemaField(
      Object.keys(LAST_ARC.weaponSkills).reduce((obj, key) => {
        obj[key] = new SchemaField({
          proficient: new BooleanField({ required: true, initial: true }),
          misc: new NumberField({ required: true, integer: true, initial: 0 })
        });
        return obj;
      }, {})
    );

    // ----- Combat -----
    schema.speed = new NumberField({ required: true, integer: true, initial: 6, min: 0 });
    schema.initiative = new SchemaField({
      misc: new NumberField({ required: true, integer: true, initial: 0 })
    });
    schema.damageBonusMisc = new NumberField({ required: true, integer: true, initial: 0 });

    // Break Gauge: current position on the 6-step track.
    // 0 = Normal ... 5 = Broken/Unconscious (Chapter 10).
    schema.breakGauge = new SchemaField({
      value: new NumberField({ required: true, integer: true, initial: 0, min: 0, max: 5 })
    });

    // Break Threshold = Fortitude Defence + Technicks + misc (Chapter 10).
    schema.breakThreshold = new SchemaField({
      misc: new NumberField({ required: true, integer: true, initial: 0 })
    });

    // Damage Reduction: summed from equipped armour, plus a misc modifier.
    schema.damageReduction = new SchemaField({
      misc: new NumberField({ required: true, integer: true, initial: 0, min: 0 })
    });

    // Action Economy (Chapter 10): which of this turn's Primary/Secondary/
    // Minor slots have been spent. Downgrade rules (Primary can cover a
    // Secondary or Minor; Secondary can cover a Minor) are applied in
    // LastArcActor#spendAction rather than stored here — this just tracks
    // the three underlying slots. Reset manually at the start of a turn
    // via the Actions tab's Reset button.
    schema.actionEconomy = new SchemaField({
      primaryUsed: new BooleanField({ required: true, initial: false }),
      secondaryUsed: new BooleanField({ required: true, initial: false }),
      minorUsed: new BooleanField({ required: true, initial: false })
    });

    return schema;
  }
}
