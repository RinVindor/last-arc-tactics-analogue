import { LAST_ARC } from "../helpers/config.mjs";

const { SchemaField, NumberField, StringField, HTMLField, BooleanField, ArrayField } = foundry.data.fields;

/**
 * DataModel for the "vehicle" Actor type — Chapter 11's Airships
 * (naval/vehicle combat applies identically to a sea ship as an
 * airship; the book only ever calls this "naval combat", never
 * "vehicle combat" specifically, so this type covers either).
 *
 * Deliberately NOT built on LastArcCharacterData the way NPC/Beast are
 * (actor-npc.mjs/actor-beast.mjs): a vehicle has no Attributes, no
 * Skills/Weapon Skills, no Class/Race/Size items, no MP, no action
 * economy, no Second Wind/Hero Points — none of the PC-shaped engine
 * applies to it. Every printed airship statblock (Chapter 11, p.176-177)
 * gives flat final numbers (Ref/Fort Defence, HP, DR, Break Threshold)
 * rather than a formula built from attributes+level, so those are all
 * plain entered fields here too, not derived — there is nothing in the
 * book to derive them FROM.
 *
 * Mounted weapons ("Gun Deck 1 (port) 10 Swivel Guns*") are their own
 * droppable "artillery" Item type (item-artillery.mjs), any number at
 * once, same pattern as a Beast's Natural Attacks — see
 * dice.mjs#rollArtilleryAttack for how Crew Quality and the vessel's
 * own size feed into that roll.
 */
export default class LastArcVehicleData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      details: new SchemaField({
        cr: new StringField({ required: true, initial: "1" }),
        size: new StringField({ required: true, initial: "huge", choices: Object.keys(LAST_ARC.vesselSizes) }),
        // Chapter 11's abstraction for crewing a vessel without a full
        // NPC statblock per gunner — see LAST_ARC.crewQuality and
        // dice.mjs#rollArtilleryAttack.
        crewQuality: new StringField({ required: true, initial: "standard", choices: Object.keys(LAST_ARC.crewQuality) }),
        // "Artillery pieces have no attribute damage modifier, but
        // otherwise gain 1/2 your level to damage" (p.174) — "your"
        // meaning whichever crew member is currently manning the gun,
        // which this system has no live link to (a vehicle isn't
        // crewed by a single fixed Actor). Set this to that crew
        // member's own level before rolling and rollArtilleryAttack
        // folds Math.floor(gunnerLevel / 2) into damage automatically.
        gunnerLevel: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
        biography: new HTMLField({ required: false, initial: "" })
      }),

      // Flat, directly-entered totals (Chapter 11, p.174: "Airships
      // only have 2 defences—Reflex and Fortitude") — not derived, see
      // this file's own header comment. reflex/fortitude are nested
      // under .total to match the {total} shape every other actor
      // type's Defences use (LastArcActor's own dice.mjs#
      // resolveAttackRoll reads `targetActor.system.defences.reflex.
      // total` for ANY attack roll, not just artillery, so a vehicle
      // boarded and attacked directly resolves the same way). Ref
      // Defence should already include this vessel's own size modifier
      // (LAST_ARC.vesselSizes) — entered here directly since a vehicle
      // has no live formula to apply it automatically. reflexFlatFooted
      // is the lower value used "if a pilot is not at the helm of the
      // ship" (every printed example statblock lists this as a flat 12
      // regardless of size, so that's the default here too, but it's a
      // plain editable field in case a GM's homebrew vessel differs).
      defences: new SchemaField({
        reflex: new SchemaField({ total: new NumberField({ required: true, integer: true, initial: 10 }) }),
        reflexFlatFooted: new NumberField({ required: true, integer: true, initial: 12 }),
        fortitude: new SchemaField({ total: new NumberField({ required: true, integer: true, initial: 10 }) }),
        pilotAtHelm: new BooleanField({ required: true, initial: true })
      }),

      resources: new SchemaField({
        hp: new SchemaField({
          value: new NumberField({ required: true, integer: true, initial: 10 }),
          max: new NumberField({ required: true, integer: true, initial: 10, min: 0 })
        })
      }),

      // .total mirrors the {total} shape LastArcActor#applyDamage reads
      // off every other actor type's damageReduction/breakThreshold
      // (`this.system.damageReduction?.total`,
      // `this.system.breakThreshold?.total` — see documents/actor.mjs)
      // — entered directly here rather than derived, same reasoning as
      // Defences above.
      damageReduction: new SchemaField({
        total: new NumberField({ required: true, integer: true, initial: 0, min: 0 })
      }),

      // Break Threshold (flat) + the same 0-5 Break Gauge track as
      // every other actor type (Chapter 10, p.166: "Objects and
      // vehicles all have their own Break Gauges... vehicles apply
      // their Break Gauge penalties to their occupants" — that
      // occupant half is automated through `occupants` below and
      // helpers/vehicle-occupants.mjs).
      breakThreshold: new SchemaField({
        total: new NumberField({ required: true, integer: true, initial: 10 })
      }),
      breakGauge: new SchemaField({
        value: new NumberField({ required: true, integer: true, initial: 0, min: 0, max: 5 })
      }),

      // Speed (p.176): "standard" is the squares/turn moved on the
      // normal combat grid (an airship's own "Fly 16 squares"); "naval"
      // is the separate, more abstract Naval Scale speed used for ship-
      // to-ship positioning (p.175's "Naval scale" — most vessels list
      // both, some (an airship too big for standard scale unless
      // boarded) list only naval).
      speed: new SchemaField({
        standard: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
        naval: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
        movementType: new StringField({ required: true, initial: "fly", choices: Object.keys(LAST_ARC.vehicleMovementTypes) }),
        hover: new BooleanField({ required: true, initial: false })
      }),

      // Airship Information (p.176) — the vehicle-only statblock fields
      // with no equivalent on a character/NPC/beast.
      cargo: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      crewRequired: new NumberField({ required: true, integer: true, initial: 1, min: 0 }),
      passengers: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      // Free text ("1 Air Skiff", "20 Gyrocopters") rather than a live
      // Actor link — this system has no fleet/sub-vessel-ownership
      // engine, same reasoning as Loot/Steal being dropped from the
      // Bestiary data model (see actor-beast.mjs).
      carriedCraft: new StringField({ required: true, initial: "" }),
      space: new StringField({ required: true, initial: "" }),

      // Actor UUIDs aboard this vehicle (dragged onto the sheet). Each
      // takes this vehicle's Break Gauge penalty if it's worse than
      // their own — see helpers/vehicle-occupants.mjs.
      occupants: new ArrayField(new StringField({ required: true, blank: false }), { initial: [] })
    };
  }
}
