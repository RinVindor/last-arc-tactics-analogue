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

    if (this.item.type === "action") {
      console.debug("Last Arc | Action sheet _prepareContext — item:", this.item.name,
        "| this.item.system.category:", this.item.system.category,
        "| context.system.category:", context.system.category,
        "| this.item._source.system.category:", this.item._source?.system?.category);
    }

    context.skillOptions = Object.entries(LAST_ARC.skills).map(([key, s]) => ({
      key, label: game.i18n.localize(s.label)
    }));
    context.weaponSkillOptions = Object.entries(LAST_ARC.weaponSkills).map(([key, s]) => ({
      key, label: game.i18n.localize(s.label)
    }));
    context.attributeOptions = Object.entries(LAST_ARC.attributes).map(([key, l]) => ({
      key, label: game.i18n.localize(l)
    }));
    context.damageTypeOptions = Object.entries(LAST_ARC.damageTypes).map(([key, l]) => ({
      key, label: game.i18n.localize(l)
    }));
    context.actionCategoryOptions = Object.entries(LAST_ARC.actionCategories).map(([key, l]) => ({
      key, label: game.i18n.localize(l)
    }));
    return context;
  }

  /**
   * WORKAROUND: this Foundry build was observed to pass a stale,
   * already-detached `form` reference into `_processSubmitData` after a
   * submitOnChange-triggered re-render, causing edits to silently fail to
   * persist. This bypasses the default submission pipeline entirely:
   * read the live form directly and call document.update() ourselves.
   * @override
   */
  async _processSubmitData(event, form, formData) {
    const liveForm = this.element?.querySelector("form.last-arc-item") ?? form;
    const liveData = new foundry.applications.ux.FormDataExtended(liveForm).object;

    try {
      await this.document.update(liveData);
    } catch (err) {
      console.error("Last Arc | Item form submission FAILED:", err);
      ui.notifications?.error(`Last Arc: failed to save item changes — ${err.message}`);
      throw err;
    }
  }
}
