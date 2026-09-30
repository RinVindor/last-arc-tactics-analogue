import LastArcItemBaseData from "./item-base.mjs";
import { LAST_ARC } from "../helpers/config.mjs";
import { animationSchema } from "./shared-fields.mjs";

const { NumberField, StringField, BooleanField } = foundry.data.fields;

export default class LastArcTechnickData extends LastArcItemBaseData {

  static defineSchema() {
    const schema = super.defineSchema();
    schema.prerequisite = new StringField({ required: false, initial: "" });
    // Only meaningful on a copy of the generic, repeatable "Weapon
    // Proficiency" technick (Chapter 6 — "Select one weapon group...
    // you may take this technick more than once, each time selecting a
    // different weapon group"): which weapon category (config.mjs's
    // LAST_ARC.weaponCategories) THIS copy was taken for, so
    // LastArcActor#_prepareCharacterData can tell them apart. Left ""
    // (not shown on the sheet) for every other technick, including the
    // 8 already-specific "Weapon Proficiency (<category>)" items, which
    // are instead matched by their own fixed name.
    schema.weaponCategory = new StringField({ required: false, blank: true, initial: "", choices: ["", ...Object.keys(LAST_ARC.weaponCategories)] });
    schema.manaCost = new NumberField({ required: true, integer: true, initial: 0, min: 0 });
    // "passive" isn't a real action-economy category (see
    // LastArcActor#spendAction) — it just means Use posts the
    // reminder/description card without spending or checking any
    // action slot at all, for the many technicks (Chapter 6) that are
    // always-on bonuses rather than something actively triggered.
    schema.actionType = new StringField({
      required: true,
      initial: "passive",
      choices: ["primary", "secondary", "minor", "allOut", "reaction", "passive"]
    });
    // "This technick may be taken more than once" (Chapter 6) — e.g.
    // Extra Second Wind, Skill Focus, Weapon Proficiency. Informational
    // only (shown as a small badge); this system doesn't stop a second
    // copy of a non-repeatable technick from being added by hand.
    schema.repeatable = new BooleanField({ required: true, initial: false });

    // JB2A animation (see shared-fields.mjs) — plays automatically when
    // this technick is used (dice.mjs#rollTechnickUse), for the rarer
    // active/offensive technicks a table wants a visual flourish on; a
    // passive one obviously just never gets Used to trigger it.
    schema.animation = animationSchema();

    return schema;
  }
}
