import LastArcCharacterSheet from "./actor-sheet.mjs";

/**
 * The NPC sheet for Last Arc: Tactics Analogue — Chapter 15's ("Allies
 * and Adversaries") GM-facing statblock format (see data/actor-npc.mjs
 * for why this shares its whole data model and derived-data math with
 * the player Character sheet).
 *
 * This subclasses LastArcCharacterSheet rather than duplicating it:
 * every action handler (rollAttribute, rollSkill, itemRollAttack, drag-
 * drop, the Divider system, Second Wind, the Break Gauge track, the
 * Race/Class/Advanced Class/Size/Ethos/Trait singleton-drop handling,
 * etc.) is a plain function reference on LastArcCharacterSheet's own
 * DEFAULT_OPTIONS.actions object — none of it depends on being called
 * through that exact class, since every handler body only ever touches
 * `this.actor`/`this.element`/`this.tab`, all of which resolve the same
 * way on an NPC-sheet instance. Only two things actually need to differ
 * for the NPC statblock format: the template (a different header — CR/XP
 * Reward/Class Levels flavour text instead of a levelling PC's XP total,
 * plus no Loot/Steal tab — Inventory already covers that) and the CSS
 * class used to find the live `<form>` in _processSubmitData's
 * workaround (see that method's own comment on the parent class).
 */
export default class LastArcNpcSheet extends LastArcCharacterSheet {

  /** @override */
  static DEFAULT_OPTIONS = foundry.utils.mergeObject(
    LastArcCharacterSheet.DEFAULT_OPTIONS,
    {
      classes: ["last-arc", "sheet", "actor", "npc"]
    },
    { inplace: false }
  );

  /** @override */
  // .sheet-tabs included alongside .sheet-body so the tab rail's own
  // scroll position survives a re-render too — see the longer comment on
  // LastArcCharacterSheet's own static PARTS for why this matters.
  static PARTS = {
    sheet: { template: "systems/last-arc-tactics-analogue/templates/actor/npc-sheet.hbs", scrollable: [".sheet-body", ".sheet-tabs"] }
  };

  /** The currently active primary tab (see LastArcCharacterSheet#tab). */
  tab = "main";

  /**
   * Same live-form workaround as the parent class, just pointed at this
   * template's own form class (npc-sheet.hbs's <form> is
   * "last-arc-npc", not "last-arc-character" — see the parent method's
   * own doc comment for why this re-query is needed at all).
   * @override
   */
  async _processSubmitData(event, form, formData) {
    const liveForm = this.element?.querySelector("form.last-arc-npc") ?? form;
    const liveData = new foundry.applications.ux.FormDataExtended(liveForm).object;

    try {
      await this.document.update(liveData);
    } catch (err) {
      console.error("Last Arc | NPC form submission FAILED:", err);
      ui.notifications?.error(`Last Arc: failed to save NPC changes — ${err.message}`);
      throw err;
    }
  }
}
