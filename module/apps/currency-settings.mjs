import {
  CURRENCY_SETTING_KEY,
  CURRENCY_PRESET_SINGLE,
  CURRENCY_PRESET_STANDARD,
  slugifyCurrencyId
} from "../helpers/currencies.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

// ApplicationV2's actual instance registry is the static generator
// ApplicationV2.instances() (there is no foundry.applications.instances
// Map) — confirmed against the current API docs rather than assumed, per
// the lesson learned the hard way earlier in this project's drag-and-drop
// work: guessed internal Foundry API shapes have repeatedly turned out
// wrong, so this was checked directly instead.

/**
 * GM-facing "Currencies" system settings menu: lets the GM define
 * however many currencies they want (each with its own label and
 * abbreviation), reset to the single-gp default or the standard
 * pp/gp/sp/cp preset, or add/remove/rename freely. The saved list is
 * read by every character sheet's Currency row (see
 * LastArcCharacterSheet#_prepareContext) and is also what a module like
 * Item Piles should be pointed at, one system.currency.<id> path per
 * currency.
 */
export default class LastArcCurrencySettings extends HandlebarsApplicationMixin(ApplicationV2) {

  /** @override */
  static DEFAULT_OPTIONS = {
    id: "last-arc-currency-settings",
    classes: ["last-arc", "currency-settings"],
    tag: "form",
    window: { title: "LASTARC.SettingCurrenciesMenuLabel", icon: "fa-solid fa-coins" },
    position: { width: 420, height: "auto" },
    form: { closeOnSubmit: false },
    actions: {
      addCurrency: LastArcCurrencySettings.#onAddCurrency,
      deleteCurrency: LastArcCurrencySettings.#onDeleteCurrency,
      presetSingle: LastArcCurrencySettings.#onPresetSingle,
      presetStandard: LastArcCurrencySettings.#onPresetStandard,
      saveCurrencies: LastArcCurrencySettings.#onSave
    }
  };

  /** @override */
  static PARTS = {
    form: { template: "systems/last-arc-tactics-analogue/templates/apps/currency-settings.hbs" }
  };

  /** Working copy — edits here only take effect once Save is clicked. */
  #currencies;

  constructor(options = {}) {
    super(options);
    const saved = game.settings.get(game.system.id, CURRENCY_SETTING_KEY);
    this.#currencies = foundry.utils.deepClone(Array.isArray(saved) && saved.length ? saved : CURRENCY_PRESET_SINGLE);
  }

  /** @override */
  async _prepareContext(options) {
    return { currencies: this.#currencies };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    // Plain label/abbr <input>s, kept in sync with the working copy as
    // the GM types — not tied to form submission, since Save (below)
    // reads this.#currencies directly rather than the form's own data.
    for (const input of this.element.querySelectorAll("[data-field]")) {
      input.addEventListener("change", () => {
        const row = input.closest("[data-index]");
        const idx = Number(row?.dataset.index);
        if (Number.isNaN(idx) || !this.#currencies[idx]) return;
        this.#currencies[idx][input.dataset.field] = input.value;
      });
    }
  }

  static #onAddCurrency() {
    this.#currencies.push({ id: "", label: "New Currency", abbr: "" });
    this.render();
  }

  static #onDeleteCurrency(event, target) {
    const idx = Number(target.closest("[data-index]")?.dataset.index);
    if (Number.isNaN(idx)) return;
    this.#currencies.splice(idx, 1);
    this.render();
  }

  static #onPresetSingle() {
    this.#currencies = foundry.utils.deepClone(CURRENCY_PRESET_SINGLE);
    this.render();
  }

  static #onPresetStandard() {
    this.#currencies = foundry.utils.deepClone(CURRENCY_PRESET_STANDARD);
    this.render();
  }

  static async #onSave() {
    // A brand-new row (added via #onAddCurrency) has no id yet — assign
    // one now, from its current label, unique against every other id in
    // the list. An existing row's id is never touched here, even if its
    // label changed, so a routine rename can't orphan amounts already
    // stored on actors under the old id.
    const ids = [];
    for (const c of this.#currencies) {
      if (!c.id) c.id = slugifyCurrencyId(c.label, ids);
      ids.push(c.id);
      c.label = (c.label || c.id).trim();
      c.abbr = (c.abbr || c.id).trim().slice(0, 6);
    }

    await game.settings.set(game.system.id, CURRENCY_SETTING_KEY, this.#currencies);

    // Refresh any open character sheets so the Currency row picks up the
    // new list immediately, rather than waiting for their next
    // unrelated re-render.
    for (const app of ApplicationV2.instances?.() ?? []) {
      if (app?.document?.type === "character" || app?.document?.type === "npc") app.render();
    }

    ui.notifications?.info(game.i18n.localize("LASTARC.SettingCurrenciesSaved"));
    this.close();
  }
}
