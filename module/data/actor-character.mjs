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

    // One-time compatibility conversion: weaponCategoryProficiencies/
    // armorProficiencies used to be a plain boolean per category — a
    // schema/logic mismatch (LastArcActor#_prepareCharacterData and the
    // sheet's own checkbox always expected {proficient: bool}, causing
    // "Cannot create property 'effectiveProficient' on boolean" on every
    // actor's data prep) — now each category is its own {proficient}
    // object to match. Wraps any surviving raw boolean rather than
    // silently losing whatever was manually checked before.
    for (const field of ["weaponCategoryProficiencies", "armorProficiencies"]) {
      const group = source[field];
      if (!group || typeof group !== "object") continue;
      for (const key of Object.keys(group)) {
        if (typeof group[key] === "boolean") group[key] = { proficient: group[key] };
      }
    }

    return super.migrateData(source);
  }

  static defineSchema() {
    const schema = {};

    // ----- Attributes -----
    // misc: a flat bonus/penalty on top of the ability modifier for raw
    // attribute checks (rollAttribute in actor.mjs) — the same "misc"
    // convention Defences/Skills/Weapon Skills already use, shown as its
    // own column next to the ability bonus (see actor-sheet.mjs's
    // checkTotal = mod + misc).
    schema.attributes = new SchemaField(
      Object.keys(LAST_ARC.attributes).reduce((obj, key) => {
        obj[key] = new SchemaField({
          value: new NumberField({ required: true, integer: true, initial: 10, min: 1 }),
          misc: new NumberField({ required: true, integer: true, initial: 0 })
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
      // temp (Temporary Hit Points, 5E-style): a separate buffer on top of
      // hp.value/hp.max — absorbed first by LastArcActor#applyDamage
      // before real HP is touched, never itself raised by healing, and
      // not counted toward hp.max (see the "cursedWithering" comment in
      // LastArcActor#_prepareCharacterData, which already anticipated
      // this: "not affected by temporary HP"). Shown as its own overlay
      // segment on the header's HP bar — see hp.tempPct below and
      // .resource-bar-hp::after in last-arc.css.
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

    // ----- Skill fields (Chapter 5) — Lore and Perform are "a number of
    // separate skills": each field of study (Arcane, Mystic, Occult,
    // Social, Terrestrial) or performance category (Dance, Instrument,
    // Oratory) is trained on its own. The base Lore/Perform row stays as
    // the untrained check; each field added here gets its own Trained
    // box, misc and total (LastArcActor#_prepareCharacterData). `field`
    // is a LAST_ARC.skillFields key or any custom name. -----
    schema.skillFields = new ArrayField(new SchemaField({
      skill: new StringField({ required: true, initial: "lore", choices: Object.keys(LAST_ARC.skillFields) }),
      field: new StringField({ required: true, initial: "" }),
      trained: new BooleanField({ required: true, initial: false }),
      misc: new NumberField({ required: true, integer: true, initial: 0 })
    }), { required: true, initial: [] });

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

    // ----- Weapon Category proficiencies (Chapter 7) — a separate,
    // finer-grained layer from the broad Weapon Skills above. Manual
    // per-category override (initial false, since these are normally
    // earned one at a time); owning the matching "Weapon Proficiency
    // (<category>)" technick (or a copy of the generic, repeatable
    // "Weapon Proficiency" technick with that category picked — see
    // item-technick.mjs's weaponCategory field) grants it automatically
    // — LastArcActor#_prepareCharacterData ORs the two into a derived
    // `effectiveProficient`, same pattern as secondWind above. Leave
    // these manual fields off unless some other, non-Technick source
    // grants the category (a racial trait, a homebrew feat, etc).
    schema.weaponCategoryProficiencies = new SchemaField(
      Object.keys(LAST_ARC.weaponCategories).reduce((obj, key) => {
        // An object, not a plain boolean, even though `proficient` is its
        // only real (schema-backed) field: LastArcActor#_prepareCharacterData
        // adds a derived `effectiveProficient` onto this same object at
        // prepare-data time (folding in the matching "Weapon Proficiency
        // (<category>)" technick), and the character/NPC sheet's own
        // checkbox (name="system.weaponCategoryProficiencies.<key>.proficient")
        // already expects this shape — a plain BooleanField here can't
        // hold either the technick-derived flag or the sheet's own field
        // path.
        obj[key] = new SchemaField({
          proficient: new BooleanField({ required: true, initial: false })
        });
        return obj;
      }, {})
    );

    // ----- Armour Category proficiencies (Chapter 7) — light/heavy/
    // mystic only; shields use their own separate, un-automated Shield
    // Proficiency technick. Same manual-plus-automatic-technick pattern
    // as weaponCategoryProficiencies above ("Armour Proficiency
    // (<category>)"), folded by LastArcActor#_prepareCharacterData into
    // the armour check penalty applied to weaponSkills/skills totals
    // while wearing an unproficient category (see
    // LAST_ARC.armorCheckPenalty).
    schema.armorProficiencies = new SchemaField({
      light: new SchemaField({ proficient: new BooleanField({ required: true, initial: false }) }),
      heavy: new SchemaField({ proficient: new BooleanField({ required: true, initial: false }) }),
      mystic: new SchemaField({ proficient: new BooleanField({ required: true, initial: false }) })
    });

    // ----- Combat -----
    // Speed is per movement type rather than a single number: Land is the
    // default every actor has and is edited from the sheet header (it's
    // the one consulted every turn); Burrow/Climb/Fly/Swim are situational
    // modes most actors never use, shown together in a Movement panel on
    // the Main tab instead (see LAST_ARC.movementTypes). All five share
    // the same shape so Slowed/Grabbed (see actor.mjs and
    // last-arc-tactics-analogue.mjs's registerStatusEffect) can apply
    // uniformly across whichever ones are actually in use.
    schema.speed = new SchemaField({
      land: new NumberField({ required: true, integer: true, initial: 6, min: 0 }),
      burrow: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      climb: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      fly: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      swim: new NumberField({ required: true, integer: true, initial: 0, min: 0 })
    });
    schema.initiative = new SchemaField({
      misc: new NumberField({ required: true, integer: true, initial: 0 })
    });
    schema.damageBonusMisc = new NumberField({ required: true, integer: true, initial: 0 });

    // Two-Weapon Fighting (Chapter 6): a per-turn manual toggle — this
    // system has no coded action-sequence engine to detect "this attack
    // is your second weapon this turn" on its own, same reasoning as a
    // weapon's own explodeExtraDiceActive toggle (item-weapon.mjs).
    // Flip on for the turn(s) you're actually attacking with a weapon in
    // each hand; the PENALTY value itself (-10 base, reduced by Dual
    // Wield I/II/III — see LastArcActor#_prepareCharacterData's
    // dualWieldPenalty) is automatic and applied by
    // LastArcActor#rollWeaponAttack while this is on.
    schema.dualWielding = new BooleanField({ required: true, initial: false });

    // Casting/Performing in a threatened area (Chapter 8, p.140): the
    // Roll Options dialog (apps/roll-options-dialog.mjs) counts
    // threatening tokens on the canvas and asks whether to act
    // defensively. These two fields are its fallback defaults: the count
    // is used when the actor has no token on the scene, and
    // actingDefensively pre-checks the defensive option every time.
    schema.threateningEnemies = new NumberField({ required: true, integer: true, initial: 0, min: 0 });
    schema.actingDefensively = new BooleanField({ required: true, initial: false });

    // Shooting into melee (Chapter 10): pre-checks the option in the Roll
    // Options dialog, which also pre-checks it on its own when an ally
    // stands next to the target. Precise Shot makes the penalty 0.
    schema.rangedIntoMelee = new BooleanField({ required: true, initial: false });

    // Mounted state (Chapter 6's Mounted Archery): manual, since this
    // system tracks no separate mount actor/vehicle link. mountFlying is
    // only consulted while mounted is also on. Ranged attacks made
    // while mounted take -5 (or -10 if the mount is flying), reduced to
    // -2 (or -5 flying) by Mounted Archery — see
    // LastArcActor#_prepareCharacterData's mountedRangedPenalty.
    schema.mounted = new BooleanField({ required: true, initial: false });
    schema.mountFlying = new BooleanField({ required: true, initial: false });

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

    // Damage Modifiers (Chapter 11): per-damage-type Immunity/Resistance/
    // Weakness, one StringField choice per LAST_ARC.damageTypes key.
    // Read directly off system data (no derived math needed) by
    // LastArcActor#applyDamage's damageType option. "normal" (no
    // modifier) is the default for every type.
    schema.damageAffinities = new SchemaField(
      Object.keys(LAST_ARC.damageTypes).reduce((obj, key) => {
        obj[key] = new StringField({
          required: true,
          initial: "normal",
          choices: ["normal", "resistant", "weak", "immune"]
        });
        return obj;
      }, {})
    );

    // Status Immunities (Chapter 16, e.g. "Immunity Paralysis, Poison"):
    // one BooleanField per LAST_ARC.statusImmunityIds entry, checked by
    // helpers/status-immunity.mjs's isImmuneToStatus — the single gate
    // every status-application call site (toggleStatusEffect override,
    // poison application) checks before actually applying a status.
    // Not Beast-only: any actor (a lich NPC, say) can be flagged immune
    // to a condition this way. `statusImmunitiesOther` is a free-text
    // reminder for the book's broader, unmodeled narrative categories
    // ("Fear Effects", "Death Effects", "Stuns").
    schema.statusImmunities = new SchemaField(
      LAST_ARC.statusImmunityIds.reduce((obj, key) => {
        obj[key] = new BooleanField({ required: true, initial: false });
        return obj;
      }, {})
    );
    schema.statusImmunitiesOther = new StringField({ required: true, initial: "" });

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
    // LastArcActor#takeSecondWind. As of the Technicks Tier 1
    // automation pass, owning "Extra Second Wind" and "Hale and Hearty"
    // technicks is detected automatically (LastArcActor#
    // _prepareCharacterData folds them into the derived-only
    // maxPerDayTotal/effectiveUnlimitedPerEncounter properties below —
    // never written back onto these schema fields, so re-saving the
    // sheet can't bake the bonus in permanently). These two fields stay
    // around purely as a manual top-up for anything this system has no
    // coded engine to detect on its own:
    //  - maxPerDay: manual/misc base (initial 1 = the always-available
    //    first use); Technicks' own bonus is added on top, in
    //    system.secondWind.maxPerDayTotal, at derived-data time.
    //  - unlimitedPerEncounter: manual override; ORed with automatic
    //    Hale and Hearty detection into
    //    system.secondWind.effectiveUnlimitedPerEncounter. Leave this
    //    off unless some other, non-Technick source grants it.
    //  - bonusHp: a flat amount added to every Second Wind's healing —
    //    e.g. an Orc's Resilient racial trait (5 + 1/2 level) or a
    //    Barbarian's Grit talent (double the healing — set this to the
    //    same amount Second Wind would otherwise heal, on the turns
    //    Grit is used, then back to 0). Grit is Talents Tier 2 (see the
    //    automation feasibility doc) — not automated by this pass.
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
      bonusHp: new NumberField({ required: true, integer: true, initial: 0 }),
      // Grit (Barbarian talent, "may be taken multiple times, granting
      // an additional use per day"): counts today's double-heal uses
      // against system.gritMaxPerDay (derived from owned copies of the
      // talent — see LastArcActor#_prepareCharacterData). Automatically
      // consumed by LastArcActor#takeSecondWind whenever a use remains;
      // resets to 0 on an 8+ hour Rest & Recovery, same as usedToday.
      gritUsedToday: new NumberField({ required: true, integer: true, initial: 0, min: 0 })
    });

    // ----- Hero Points (Chapter 10, p.171) -----
    // "Heroic characters... gain a hero point each day. At 6th level,
    // and every 5 levels thereafter, you gain an additional hero point
    // per day (max 4 per day at 16th level)." The level-based base and
    // the "Heroic" technick's +1/day are both computed automatically in
    // LastArcActor#_prepareCharacterData (system.heroPoints.maxPerDay);
    // `misc` is a manual top-up for anything else (a racial trait, a
    // homebrew feat). Spend/track with LastArcActor#spendHeroPoint;
    // usedToday resets to 0 on an 8+ hour Rest & Recovery, same as
    // Second Wind.
    schema.heroPoints = new SchemaField({
      usedToday: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      misc: new NumberField({ required: true, integer: true, initial: 0 })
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
