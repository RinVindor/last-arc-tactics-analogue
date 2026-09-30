import LastArcNpcSheet from "./npc-sheet.mjs";

/**
 * The Beast sheet for Last Arc: Tactics Analogue — Chapter 16's
 * ("Bestiary") GM-facing statblock format. Subclasses LastArcNpcSheet
 * (which itself subclasses LastArcCharacterSheet — see that file's own
 * doc comment) rather than duplicating anything: every action handler
 * (rollAttribute, rollSkill, itemRollAttack, drag-drop, the Divider
 * system, Second Wind, the Break Gauge track, the Race/Class/Advanced
 * Class/Size/Ethos/Trait singleton-drop handling, rollNaturalAttack,
 * etc.) is a plain function reference on LastArcCharacterSheet's own
 * DEFAULT_OPTIONS.actions object — none of it depends on being called
 * through that exact class. Only the template (Bestiary-specific
 * fields: Temperament, Space/Reach — everything else Chapter 16 added
 * now lives on the header, Main>Core, Actions, and Effects tabs
 * alongside this sheet's inherited content) and the CSS class used to
 * find the live `<form>` in _processSubmitData's workaround actually
 * differ.
 */
export default class LastArcBeastSheet extends LastArcNpcSheet {

  /** @override */
  static DEFAULT_OPTIONS = foundry.utils.mergeObject(
    LastArcNpcSheet.DEFAULT_OPTIONS,
    {
      classes: ["last-arc", "sheet", "actor", "beast"]
    },
    { inplace: false }
  );

  /** @override */
  // .sheet-tabs included alongside .sheet-body so the tab rail's own
  // scroll position survives a re-render too — see the longer comment on
  // LastArcCharacterSheet's own static PARTS for why this matters.
  static PARTS = {
    sheet: { template: "systems/last-arc-tactics-analogue/templates/actor/beast-sheet.hbs", scrollable: [".sheet-body", ".sheet-tabs"] }
  };

  /** The currently active primary tab (see LastArcCharacterSheet#tab). */
  tab = "main";

  /**
   * Same live-form workaround as the parent classes, just pointed at
   * this template's own form class (beast-sheet.hbs's <form> is
   * "last-arc-beast", not "last-arc-npc" — see LastArcCharacterSheet's
   * own doc comment for why this re-query is needed at all).
   * @override
   */
  async _processSubmitData(event, form, formData) {
    const liveForm = this.element?.querySelector("form.last-arc-beast") ?? form;
    const liveData = new foundry.applications.ux.FormDataExtended(liveForm).object;

    try {
      await this.document.update(liveData);
    } catch (err) {
      console.error("Last Arc | Beast form submission FAILED:", err);
      ui.notifications?.error(`Last Arc: failed to save Beast changes — ${err.message}`);
      throw err;
    }
  }
}
