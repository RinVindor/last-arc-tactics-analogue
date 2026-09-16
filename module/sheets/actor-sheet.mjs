import { LAST_ARC } from "../helpers/config.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/**
 * The Character sheet for Last Arc: Tactics Analogue.
 */
export default class LastArcCharacterSheet extends HandlebarsApplicationMixin(ActorSheetV2) {

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["last-arc", "sheet", "actor", "character"],
    position: { width: 720, height: 780 },
    window: { resizable: true },
    form: {
      submitOnChange: true,
      closeOnSubmit: false
    },
    actions: {
      rollAttribute: LastArcCharacterSheet.#onRollAttribute,
      rollSkill: LastArcCharacterSheet.#onRollSkill,
      rollDefence: LastArcCharacterSheet.#onRollDefence,
      rollInitiative: LastArcCharacterSheet.#onRollInitiative,
      changeTab: LastArcCharacterSheet.#onChangeTab,
      itemCreate: LastArcCharacterSheet.#onItemCreate,
      itemEdit: LastArcCharacterSheet.#onItemEdit,
      itemDelete: LastArcCharacterSheet.#onItemDelete,
      itemRollAttack: LastArcCharacterSheet.#onItemRollAttack,
      itemRollDamage: LastArcCharacterSheet.#onItemRollDamage,
      itemRollCast: LastArcCharacterSheet.#onItemRollCast,
      itemRollUse: LastArcCharacterSheet.#onItemRollUse,
      itemToggleEquip: LastArcCharacterSheet.#onItemToggleEquip,
      breakGaugeUp: LastArcCharacterSheet.#onBreakGaugeUp,
      breakGaugeDown: LastArcCharacterSheet.#onBreakGaugeDown
    }
  };

  /** @override */
  static PARTS = {
    sheet: { template: "systems/last-arc-tactics-analogue/templates/actor/character-sheet.hbs" }
  };

  /** The currently active primary tab. */
  tab = "main";

  /* -------------------------------------------- */

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.actor.system;

    context.actor = this.actor;
    context.system = system;
    context.tab = this.tab;
    context.isGM = game.user.isGM;

    // Attributes with localized labels
    context.attributes = Object.entries(LAST_ARC.attributes).map(([key, labelKey]) => ({
      key,
      label: game.i18n.localize(labelKey),
      abbr: game.i18n.localize(LAST_ARC.attributeAbbreviations[key]),
      value: system.attributes[key].value,
      mod: system.attributes[key].mod
    }));

    // Defences
    context.defences = Object.entries(LAST_ARC.defences).map(([key, def]) => ({
      key,
      label: game.i18n.localize(def.label),
      total: system.defences[key].total,
      misc: system.defences[key].misc
    }));

    // Skills
    context.skills = Object.entries(LAST_ARC.skills).map(([key, skill]) => ({
      key,
      label: game.i18n.localize(skill.label),
      attrAbbr: game.i18n.localize(LAST_ARC.attributeAbbreviations[skill.attribute]),
      trained: system.skills[key].trained,
      total: system.skills[key].total
    }));

    // Class / Race choice lists
    context.classOptions = Object.entries(LAST_ARC.classes).map(([key, c]) => ({
      key, label: game.i18n.localize(c.label)
    }));
    context.raceOptions = Object.entries(LAST_ARC.races).map(([key, r]) => ({
      key, label: game.i18n.localize(r.label)
    }));

    // Items grouped by type
    context.weapons = this.actor.items.filter(i => i.type === "weapon");
    context.armors = this.actor.items.filter(i => i.type === "armor");
    context.gear = this.actor.items.filter(i => i.type === "gear");
    context.spells = this.actor.items.filter(i => i.type === "spell");
    context.technicks = this.actor.items.filter(i => i.type === "technick");

    // Break Gauge track (6 steps, 0 = Normal ... 5 = Broken)
    context.breakGaugeSteps = LAST_ARC.breakGauge.map((step, index) => ({
      index,
      label: game.i18n.localize(step.label),
      penalty: step.penalty,
      broken: !!step.broken,
      active: index === system.breakGauge.value,
      filled: index <= system.breakGauge.value
    }));

    return context;
  }

  /**
   * Surface any form-submission failure loudly (console + on-screen
   * notification) instead of letting it fail silently, and log the raw
   * form contents at the moment of submission. This exists purely to
   * diagnose an intermittent save issue — remove once resolved.
   * @override
   */
  async _processSubmitData(event, form, formData) {
    // Compare the `form` argument Foundry gave us against the form that's
    // actually live in the DOM right now, to check for a stale reference.
    const liveForm = this.element?.querySelector("form.last-arc-character");
    console.debug("Last Arc | form param === live DOM form?", form === liveForm);
    console.debug("Last Arc | form param tag/class:", form?.tagName, form?.className);
    console.debug("Last Arc | form param input[name] count:", form?.querySelectorAll?.("input[name]").length);
    console.debug("Last Arc | form param outerHTML (first 400 chars):", form?.outerHTML?.slice(0, 400));
    console.debug("Last Arc | form param isConnected (still attached to page)?", form?.isConnected);

    // Read the DOM directly, bypassing any assumptions about Foundry's
    // FormDataExtended wrapper shape, so we can see exactly what the
    // browser thinks the form's current values are at this instant.
    const rawEntries = Object.fromEntries(new FormData(form).entries());
    console.debug("Last Arc | RAW form snapshot at submit:", rawEntries);
    console.debug("Last Arc | formData param received:", formData);

    try {
      const result = await super._processSubmitData(event, form, formData);
      console.debug("Last Arc | Actor update resolved OK. mp.value is now:", this.actor.system.resources.mp.value);
      return result;
    } catch (err) {
      console.error("Last Arc | Actor form submission FAILED:", err);
      ui.notifications?.error(`Last Arc: failed to save character changes — ${err.message}`);
      throw err;
    }
  }

  /* -------------------------------------------- */
  /*  Actions                                      */
  /* -------------------------------------------- */

  static #onChangeTab(event, target) {
    this.tab = target.dataset.tab;
    this.render();
  }

  static #onRollAttribute(event, target) {
    this.actor.rollAttribute(target.dataset.key);
  }

  static #onRollSkill(event, target) {
    this.actor.rollSkill(target.dataset.key);
  }

  static #onRollDefence(event, target) {
    this.actor.rollDefence(target.dataset.key);
  }

  static #onRollInitiative() {
    this.actor.rollLastArcInitiative();
  }

  static async #onItemCreate(event, target) {
    const type = target.dataset.type;
    const name = game.i18n.format("LASTARC.NewItemName", {
      type: game.i18n.localize(`TYPES.Item.${type}`)
    });
    await Item.create({ name, type }, { parent: this.actor });
  }

  static #onItemEdit(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    const item = this.actor.items.get(itemId);
    item?.sheet.render(true);
  }

  static async #onItemDelete(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    const item = this.actor.items.get(itemId);
    await item?.delete();
  }

  static #onItemRollAttack(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.rollAttack();
  }

  static #onItemRollDamage(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.rollDamage();
  }

  static #onItemRollCast(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.rollCast();
  }

  static #onItemRollUse(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.rollUse();
  }

  static async #onItemToggleEquip(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    const item = this.actor.items.get(itemId);
    await item?.update({ "system.equipped": !item.system.equipped });
  }

  static #onBreakGaugeUp() {
    this.actor.shiftBreakGauge(-1); // move up the track = fewer penalties
  }

  static #onBreakGaugeDown() {
    this.actor.shiftBreakGauge(1); // move down the track = more penalties
  }
}
