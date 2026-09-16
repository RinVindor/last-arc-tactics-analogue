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
   * Surface any form-submission failure loudly (console + on-screen
   * notification) instead of letting it fail silently, and log a
   * confirmation of what actually got persisted on success. This exists
   * purely to diagnose an intermittent save issue — remove once resolved.
   * @override
   */
  async _processSubmitData(event, form, formData) {
    try {
      const result = await super._processSubmitData(event, form, formData);
      console.debug("Last Arc | Item update submitted OK:", foundry.utils.expandObject(formData.object));
      console.debug("Last Arc | Item system after update:", this.item.system);
      return result;
    } catch (err) {
      console.error("Last Arc | Item form submission FAILED:", err);
      ui.notifications?.error(`Last Arc: failed to save item changes — ${err.message}`);
      throw err;
    }
  }
}
