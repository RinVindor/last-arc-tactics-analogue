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
