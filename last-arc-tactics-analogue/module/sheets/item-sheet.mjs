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
}
