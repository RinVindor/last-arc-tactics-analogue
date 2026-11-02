import { LAST_ARC } from "../helpers/config.mjs";

const { SchemaField, NumberField, StringField } = foundry.data.fields;

/**
 * The Chapter 7 "Smithing: DC ##(materials)" / "Alchemy: DC ##(materials)"
 * crafting-recipe shape, shared by every physical item type that can
 * carry one (equipment, gear, and materials that are themselves
 * synthesized from other materials — see item-equipment-base.mjs,
 * item-gear.mjs, and item-material.mjs). Which Skill resolves the check,
 * the DC, and up to 3 material slots — 3 because no recipe in the book
 * lists more than 3 distinct materials; a recipe using fewer just leaves
 * the extra slot(s) blank (a filled slot's own quantity still covers
 * "more than one of that material", e.g. "Adamantite 2").
 */
export function craftingSchema() {
  return new SchemaField({
    skill: new StringField({ required: false, initial: "", blank: true, choices: ["", ...Object.keys(LAST_ARC.skills)] }),
    dc: new NumberField({ required: false, integer: true, nullable: true, initial: null, min: 0 }),
    material1: materialSlot(),
    material2: materialSlot(),
    material3: materialSlot()
  });
}

function materialSlot() {
  return new SchemaField({
    name: new StringField({ required: false, initial: "" }),
    quantity: new NumberField({ required: true, integer: true, initial: 1, min: 1 })
  });
}

/**
 * An optional JB2A (Jules & Ben's Animated Assets) animation, shared by
 * every item type whose use fires an automated attack roll (Weapon,
 * Spell, Technick, Artillery — see dice.mjs's playItemAnimation). Purely
 * cosmetic and entirely optional: an empty `path` (the default) means
 * "no animation," and even a filled one silently does nothing unless
 * the Sequencer module (and a JB2A asset pack) is installed and active
 * — this system has no hard dependency on either.
 */
export function animationSchema() {
  return new SchemaField({
    // Sequencer's own dot-path into the JB2A database, e.g.
    // "jb2a.sword.melee.01.blue" — open Sequencer's Database Viewer
    // (its own button in the Foundry sidebar, or the scene controls)
    // to browse every installed pack's paths with a one-click Copy.
    path: new StringField({ required: false, initial: "" }),
    // How the effect is aimed, once played:
    //  - "ranged": travels from the user's token to their current
    //    target (a projectile/bolt/beam-style JB2A asset).
    //  - "melee": plays at the user's own token, rotated to face their
    //    current target (a swing/slash-style JB2A asset).
    //  - "self": plays at the user's own token only — no target/
    //    rotation (a buff/aura/cast-only effect).
    //  - "target": plays on the current target, or on the user's own
    //    token when nothing's targeted (a heal/buff/debuff landing).
    type: new StringField({ required: true, initial: "ranged", choices: ["ranged", "melee", "self", "target"] }),
    // Most JB2A effects already read well at their native size; this
    // only needs touching for an oversized/undersized target.
    scale: new NumberField({ required: true, initial: 1, min: 0.1 })
  });
}
