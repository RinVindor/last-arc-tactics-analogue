import { LAST_ARC } from "../helpers/config.mjs";

const { SchemaField, NumberField, StringField, HTMLField, BooleanField, ArrayField, ObjectField } = foundry.data.fields;

/**
 * DataModel for the "character" Actor type.
 * Holds only source data; all math (modifiers, Defences, HP/MP max,
 * skill totals, Break Gauge penalties) is computed in
 * LastArcActor#prepareDerivedData.
 */
export default class LastArcCharacterData extends foundry.abstract.TypeDataModel {

  /**
   * One-time compatibility conversion for actors saved before currency
   * became location-scoped: the old shape was a flat id → amount map
   * (e.g. {gp: 50}); the new shape is locationId → id → amount (e.g.
   * {personal: {gp: 50}, "off-person": {...}, "<dividerId>": {...}} —
   * see helpers/currencies.mjs). Detected by checking whether this
   * object's own values are numbers (old shape) or objects (new shape),
   * and if old, wrapped under the "personal" location — everything
   * tracked before this existed was implicitly on the character anyway.
   * @override
   */
  static migrateData(source) {
    if (source.currency && typeof source.currency === "object" && !Array.isArray(source.currency)) {
      const values = Object.values(source.currency);
      const looksFlat = values.length > 0 && values.every(v => typeof v === "number");
      if (looksFlat) source.currency = { personal: { ...source.currency } };
    }
    return super.migrateData(source);
  }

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
    // race/class/size/ethos are no longer dropdowns backed by a fixed
    // LAST_ARC table — they're now set by dropping a "race"/"class"/
    // "size"/"ethos" Item onto the sheet (see item-race.mjs, item-
    // class.mjs, item-size.mjs, item-ethos.mjs, and
    // LastArcCharacterSheet#_onDropItem's singleton-replace handling).
    // These four fields still exist here purely as the plain-text/enum
    // record of whichever item is currently dropped — LastArcActor#
    // _prepareCharacterData overwrites all four from the embedded
    // singleton race/class/size/ethos item every time derived data is
    // prepared, so whatever's stored here between sessions is never
    // authoritative and no template edits them directly any more.
    // race/class/ethos are free text since an Advanced Class or
    // homebrew race/ethos name won't fit a fixed choices list;
    // size stays a real LAST_ARC.sizes key because dice.mjs's grapple
    // check and this actor's own Break Threshold math both still read
    // system.details.size directly, and every value that can ever land
    // there (LastArcSizeData#sizeKey) already comes from that same list.
    schema.details = new SchemaField({
      race: new StringField({ required: true, initial: "" }),
      class: new StringField({ required: true, initial: "" }),
      size: new StringField({ required: true, initial: "medium", choices: Object.keys(LAST_ARC.sizes) }),
      ethos: new StringField({ required: true, initial: "" }),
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

    // ----- Currency -----
    // The rulebook only names gold pieces (gp) outright — see e.g. "A
    // 1st level bard begins play with 750 gold pieces" — but which
    // denominations exist is entirely GM-configurable (see the
    // "Currencies" system setting / settings menu in
    // module/apps/currency-settings.mjs), from a single gp default, to
    // the standard pp/gp/sp/cp preset, to any fully custom set the GM
    // names themselves.
    //
    // Currency is also location-scoped, the same way items are filed
    // under Personal/Off Person/a sub-divider (Chapter 10's Divider
    // system): Personal holds its own stash, Off Person's general bucket
    // holds a separate one, and each of Off Person's own player-created
    // sub-dividers holds its own too. So this is a two-level open-ended
    // map — locationId → currencyId → amount — rather than a flat one:
    // {"personal": {"gp": 50}, "off-person": {"gp": 10}, "<dividerId>":
    // {...}}. See helpers/currencies.mjs's CURRENCY_PERSONAL_KEY for why
    // Personal's key here is the literal string "personal" rather than
    // item.system.dividerId's own "" (an empty path segment doesn't
    // work in a dot-path update key). Because both which currencies
    // exist AND which locations exist (sub-dividers) can change freely
    // without a data-model change, this is an ObjectField rather than a
    // fixed SchemaField — the *currency definitions* (which ids exist,
    // their label/abbreviation) live in the world setting, not here.
    // Deleting a currency from that setting, or deleting a Divider,
    // doesn't erase any amount already stored under its id/location here;
    // it just stops being shown until re-added. Each leaf value here is
    // still just a plain number, which is what a module like Item Piles
    // needs, and what LastArcActor#_prepareCharacterData reads (Personal
    // only, same Off-Person-is-exempt rule as items) to add coins into
    // carried Bulk via the "Coin Bulk" world settings.
    schema.currency = new ObjectField({ required: true, initial: {} });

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

    // ----- Second Wind (Chapter 10, p.164-165) -----
    // "Once per day as a minor action, the character may recover HP
    // equal to 1/4 their max HP or their Vit score, whichever is
    // higher. You cannot take a second wind if you are above 1/2 your
    // maximum HP." The math and the guard rails live in
    // LastArcActor#takeSecondWind; this just tracks the counters and a
    // couple of manual overrides for talents/racial traits this system
    // has no coded race/class engine to detect on its own:
    //  - maxPerDay: raise by 1 per purchase of the Extra Second Wind
    //    technick.
    //  - unlimitedPerEncounter: check once the Hale and Hearty technick
    //    is taken (it removes Extra Second Wind's own once-per-
    //    encounter cap).
    //  - bonusHp: a flat amount added to every Second Wind's healing —
    //    e.g. an Orc's Resilient racial trait (5 + 1/2 level) or a
    //    Barbarian's Grit talent (double the healing — set this to the
    //    same amount Second Wind would otherwise heal, on the turns
    //    Grit is used, then back to 0).
    // usedToday resets to 0 automatically on an 8+ hour Rest & Recovery
    // (LastArcActor#restAndRecover); usedThisEncounter resets to 0
    // automatically whenever a new combat starts (see the combatStart
    // hook in last-arc-tactics-analogue.mjs). Both can also be reset by
    // hand from the sheet for a narratively-handled rest/new encounter.
    schema.secondWind = new SchemaField({
      usedToday: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      maxPerDay: new NumberField({ required: true, integer: true, initial: 1, min: 0 }),
      usedThisEncounter: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      unlimitedPerEncounter: new BooleanField({ required: true, initial: false }),
      bonusHp: new NumberField({ required: true, integer: true, initial: 0 })
    });

    // ----- Inventory Dividers -----
    // The Inventory tab has two fixed top-level locations — "Personal"
    // (dividerId "", on your person, counts toward carried Bulk) and
    // "Off Person" (dividerId LastArcItem.OFF_PERSON_DIVIDER_ID — not on
    // your person, exempt from Bulk, can't be equipped). Neither of those
    // is stored here. This array holds only the player-creatable
    // sub-groupings *within* Off Person (e.g. "Camp", "Party Cart") —
    // each rendered as its own horizontal-rule-separated block on the
    // Off Person tab (see LastArcActor#addDivider/renameDivider/
    // deleteDivider).
    schema.dividers = new ArrayField(
      new SchemaField({
        id: new StringField({ required: true }),
        label: new StringField({ required: true, initial: "Divider" })
      }),
      { initial: [] }
    );

    return schema;
  }
}
