import LastArcEquipmentBaseData from "./item-equipment-base.mjs";
import { LAST_ARC } from "../helpers/config.mjs";
import { animationSchema } from "./shared-fields.mjs";

const { SchemaField, NumberField, StringField, BooleanField } = foundry.data.fields;

export default class LastArcWeaponData extends LastArcEquipmentBaseData {

  static defineSchema() {
    const schema = super.defineSchema();

    // Weapon Category (Chapter 7: "Weapons are divided into a number of
    // categories, based on their form and function") — a separate,
    // finer-grained proficiency layer from the 5 broad Weapon Skills
    // above `system.skill`. Feeds LastArcActor#_prepareCharacterData's
    // weaponCategoryProficiencies check (see config.mjs's
    // LAST_ARC.weaponCategories and the "Weapon Proficiency (<category>)"
    // technicks), which applies the same flat nonProficientWeaponPenalty
    // on top of the broad Weapon Skill's own proficiency check.
    schema.category = new StringField({ required: true, initial: "swords", choices: Object.keys(LAST_ARC.weaponCategories) });
    // Which of the 5 Weapon Skills (Chapter 5) resolves this weapon's
    // attack rolls — not one of the general Skills list. No `choices`
    // restriction here so existing items with an old value don't fail
    // validation on load; the dropdown only offers valid weapon skills.
    schema.skill = new StringField({ required: true, initial: "oneHanded" });
    schema.attackAttribute = new StringField({ required: true, initial: "str", choices: Object.keys(LAST_ARC.attributes) });

    // The weapon table's "Atk Bonus" column (Chapter 7): added to every
    // attack roll with this weapon (dice.mjs reads it through
    // LastArcItem's derived totalAtkBonus, which also folds in a
    // socketed Material and an Aetheryte Stellar infusion).
    schema.attackBonus = new NumberField({ required: true, integer: true, initial: 0 });

    // Melee weapons add the attack attribute's modifier to damage (doubled
    // if two-handed); ranged weapons do not (Chapter 10: Combat Statistics).
    schema.ranged = new BooleanField({ required: true, initial: false });
    schema.handedness = new StringField({
      required: true,
      initial: "one",
      choices: ["one", "two", "light"]
    });

    schema.damage = new SchemaField({
      formula: new StringField({ required: true, initial: "1d8" }),
      type: new StringField({ required: true, initial: "slashing", choices: Object.keys(LAST_ARC.damageTypes) }),
      // Exploding Dice (NOTE 7): every weapon's damage dice explode by
      // default — a die landing on its own maximum is rerolled and added,
      // cascading until one doesn't. 0 here means exactly that (the
      // default rule); set above 0 to override it with a *lower*
      // threshold instead, for a weapon like the rulebook's Calamity
      // Greatmaul ("damage dice explode on the result of an 8 or
      // higher") even though its own die isn't a d8.
      explodeThreshold: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      // How many new dice each explosion adds when the toggle below is
      // switched on — 1 (its default/inert value) behaves as if the
      // toggle didn't exist. A couple of item+technick combos in the
      // book call for 2 per explosion instead (e.g. Bec de Corbin with
      // Mighty Strikes: "each explosive damage die generates 2
      // additional dice, rather than 1"); set this to whatever number
      // that combo calls for once, here on the item's own sheet.
      explodeExtraDice: new NumberField({ required: true, integer: true, initial: 1, min: 1 }),
      // Per-use runtime switch, shown as a checkbox on the weapon's own
      // inventory row (only when explodeExtraDice above is set above 1 —
      // same "only shown when it does something" pattern as a spell's
      // High Arcana toggles) rather than a standing property of the
      // weapon: since this system doesn't auto-detect which technick is
      // active, the player flips this on right before rolling damage for
      // the turn that combo actually applies, and back off once it
      // doesn't — LastArcActor's damage roll only uses explodeExtraDice
      // above while this is true, and treats it as 1 (NOTE 7's normal
      // rule) otherwise.
      explodeExtraDiceActive: new BooleanField({ required: true, initial: false })
    });

    schema.range = new SchemaField({
      value: new NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      units: new StringField({ required: false, initial: "ft" })
    });

    schema.properties = new StringField({ required: false, initial: "" });
    schema.equipped = new BooleanField({ required: true, initial: false });

    // ----- Ammunition (Chapter 10) -----
    // Which ammunition categories this weapon can fire. Bows (Capacity 0
    // below) let the player pick per-shot from any compatible ammo on
    // hand; crossbows/firearms (Capacity > 0) load a batch of one type
    // at a time and must be Reloaded once empty or Unloaded to switch.
    schema.acceptedAmmo = new SchemaField({
      arrow: new BooleanField({ required: true, initial: false }),
      bolt: new BooleanField({ required: true, initial: false }),
      bullet: new BooleanField({ required: true, initial: false }),
      shot: new BooleanField({ required: true, initial: false }),
      other: new BooleanField({ required: true, initial: false })
    });

    // 0 = no magazine (bows — pick ammo per shot, nothing persists).
    // >0 = a crossbow/firearm's magazine size (matches the book's
    // Capacity column for Crossbows/Firearms; Bows have none).
    schema.capacity = new NumberField({ required: true, integer: true, initial: 0, min: 0 });

    // Only meaningful when capacity > 0: which specific Ammunition item
    // is currently loaded, and how many rounds of it remain.
    schema.loadedAmmoUuid = new StringField({ required: false, initial: "" });
    schema.loadedCount = new NumberField({ required: true, integer: true, initial: 0, min: 0 });

    // Remembers whichever Ammunition item is currently picked in the
    // per-shot dropdown (Capacity 0 — bows) or the reload dropdown
    // (Capacity > 0, while unloaded), purely so the sheet can mark it
    // `selected` again after a re-render (e.g. after firing a shot).
    // Doesn't affect firing/loading on its own — those still read
    // whatever the dropdown's live DOM value is at the moment of the
    // click — this only fixes the dropdown visually snapping back to
    // its first option every time the sheet redraws.
    schema.selectedAmmoUuid = new StringField({ required: false, initial: "" });

    // ----- Applied Poison (Chapter 7) -----
    // "A poison may be applied to a single weapon... remaining effective
    // until the end of the encounter. Applying a new poison removes the
    // previous poison." Set via a poison Item's own "Apply to Weapon"
    // action (LastArcItem#applyToWeapon) rather than a live UUID
    // reference: the poison Item is consumed (its own quantity drops by
    // 1) the moment it's applied, so a snapshot of what it does is
    // copied here instead — this keeps working even if the source
    // poison Item is later deleted (e.g. its last copy got used up
    // elsewhere), and matches the book's own "the poison is now on the
    // weapon, not in the vial" framing. Cleared back to inert
    // automatically the first time it triggers (module/dice.mjs's
    // rollAppliedPoisonAttack) — a single application per the quote
    // above, not "until the end of the encounter" in a literal turn-
    // tracking sense, since this system has no encounter-end hook to
    // key that off of; ask if you'd like that tracked instead.
    schema.appliedPoison = new SchemaField({
      active: new BooleanField({ required: true, initial: false }),
      uuid: new StringField({ required: false, initial: "" }),
      name: new StringField({ required: false, initial: "" }),
      attackFormula: new StringField({ required: false, initial: "" }),
      effectFormula: new StringField({ required: false, initial: "" }),
      effectResource: new StringField({ required: true, initial: "hp", choices: ["hp", "mp"] }),
      effectText: new StringField({ required: false, initial: "" }),
      missEffect: new StringField({ required: true, initial: "none", choices: ["none", "half"] }),
      breakGaugeSteps: new NumberField({ required: true, integer: true, initial: 0, min: 0, max: 5 }),
      breakGaugePersistent: new BooleanField({ required: true, initial: true }),
      gaugeStatus: new StringField({ required: true, initial: "", blank: true }),
      gaugeStatusAt: new NumberField({ required: true, integer: true, initial: 4, min: 1, max: 5 }),
      removalDC: new NumberField({ required: false, integer: true, nullable: true, initial: null, min: 0 })
    });

    // JB2A animation (see shared-fields.mjs) — plays automatically when
    // this weapon's attack roll resolves (dice.mjs#rollWeaponAttack).
    schema.animation = animationSchema();

    return schema;
  }
}
