import { LAST_ARC } from "../helpers/config.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;

export default class LastArcItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["last-arc", "sheet", "item"],
    position: { width: 480, height: 520 },
    window: { resizable: true },
    form: {
      submitOnChange: true,
      closeOnSubmit: false
    }
  };

  /** @override */
  static PARTS = {
    sheet: { template: "systems/last-arc-tactics-analogue/templates/item/item-sheet.hbs" }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.item = this.item;
    context.system = this.item.system;
    context.skillOptions = Object.entries(LAST_ARC.skills).map(([key, s]) => ({
      key, label: game.i18n.localize(s.label)
    }));
    context.attributeOptions = Object.entries(LAST_ARC.attributes).map(([key, l]) => ({
      key, label: game.i18n.localize(l)
    }));
    context.damageTypeOptions = Object.entries(LAST_ARC.damageTypes).map(([key, l]) => ({
      key, label: game.i18n.localize(l)
    }));
    return context;
  }

  /**
   * WORKAROUND: this Foundry build has been observed to pass a stale,
   * already-detached `form` reference into `_processSubmitData` after a
   * submitOnChange-triggered re-render, causing edits to silently fail to
   * persist (the update executes against an empty/orphaned form). Detect
   * this and substitute the live DOM form before letting the normal
   * framework submission pipeline proceed. (Confirmed via diagnostic
   * logging against the actor sheet; applying the same fix here since
   * item edits showed the identical symptom.)
   * @override
   */
  async _processSubmitData(event, form, formData) {
    const liveForm = this.element?.querySelector("form.last-arc-item");
    let effectiveForm = form;
    let effectiveFormData = formData;

    if (liveForm && liveForm !== form) {
      console.warn("Last Arc | Stale form reference detected on submit — substituting live DOM form.");
      effectiveForm = liveForm;
      effectiveFormData = new foundry.applications.ux.FormDataExtended(liveForm);
    }

    try {
      return await super._processSubmitData(event, effectiveForm, effectiveFormData);
    } catch (err) {
      console.error("Last Arc | Item form submission FAILED:", err);
      ui.notifications?.error(`Last Arc: failed to save item changes — ${err.message}`);
      throw err;
    }
  }
}
