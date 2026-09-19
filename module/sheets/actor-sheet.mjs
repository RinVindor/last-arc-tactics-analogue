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
      rollWeaponSkill: LastArcCharacterSheet.#onRollWeaponSkill,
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
      itemToggleHighArcana: LastArcCharacterSheet.#onItemToggleHighArcana,
      breakGaugeUp: LastArcCharacterSheet.#onBreakGaugeUp,
      breakGaugeDown: LastArcCharacterSheet.#onBreakGaugeDown,
      itemUseAction: LastArcCharacterSheet.#onItemUseAction,
      resetActions: LastArcCharacterSheet.#onResetActions,
      toggleActionSlot: LastArcCharacterSheet.#onToggleActionSlot,
      toggleCondition: LastArcCharacterSheet.#onToggleCondition
    }
  };

  /** @override */
  static PARTS = {
    sheet: { template: "systems/last-arc-tactics-analogue/templates/actor/character-sheet.hbs", scrollable: [".sheet-body"] }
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

    // Weapon Skills (Chapter 5) — distinct from Skills above: "proficient"
    // rather than "trained", and a different penalty/bonus shape.
    context.weaponSkills = Object.entries(LAST_ARC.weaponSkills).map(([key, weaponSkill]) => ({
      key,
      label: game.i18n.localize(weaponSkill.label),
      attrAbbr: game.i18n.localize(LAST_ARC.attributeAbbreviations[weaponSkill.attribute]),
      proficient: system.weaponSkills[key].proficient,
      total: system.weaponSkills[key].total
    }));

    // Class / Race / Size choice lists
    context.classOptions = Object.entries(LAST_ARC.classes).map(([key, c]) => ({
      key, label: game.i18n.localize(c.label)
    }));
    context.raceOptions = Object.entries(LAST_ARC.races).map(([key, r]) => ({
      key, label: game.i18n.localize(r.label)
    }));
    context.sizeOptions = Object.entries(LAST_ARC.sizes).map(([key, label]) => ({
      key, label: game.i18n.localize(label)
    }));
    context.highArcanaOptions = Object.entries(LAST_ARC.highArcana).map(([key, h]) => ({
      key, abbr: h.abbr, label: game.i18n.localize(h.label)
    }));

    // Items grouped by type
    context.weapons = this.actor.items.filter(i => i.type === "weapon");
    context.armors = this.actor.items.filter(i => i.type === "armor");
    context.gear = this.actor.items.filter(i => i.type === "gear");
    context.instruments = this.actor.items.filter(i => i.type === "instrument");
    context.accessories = this.actor.items.filter(i => i.type === "accessory");
    context.prosthetics = this.actor.items.filter(i => i.type === "prosthetic");
    context.ammunition = this.actor.items.filter(i => i.type === "ammunition");
    context.materials = this.actor.items.filter(i => i.type === "material");
    context.spells = this.actor.items.filter(i => i.type === "spell");
    context.technicks = this.actor.items.filter(i => i.type === "technick");

    // Combat Actions (Chapter 10) — dragged/added onto the actor, grouped
    // by category so Primary/Secondary/Minor/All-Out/Reaction are easy
    // to tell apart at a glance.
    const allActions = this.actor.items.filter(i => i.type === "action");
    context.actionsByCategory = Object.keys(LAST_ARC.actionCategories).map(key => ({
      key,
      label: game.i18n.localize(LAST_ARC.actionCategories[key]),
      items: allActions.filter(a => a.system.category === key)
    })).filter(group => group.items.length > 0);
    context.hasActions = allActions.length > 0;

    // Action economy slot state, for the tracker UI
    context.actionEconomy = system.actionEconomy;

    // Quick condition toggles (Chapter 10) — a small, extensible row of
    // single-click status switches for common back-and-forth states that
    // don't need a roll or a target, sitting above the action economy
    // tracker. Starts with just Prone/Stand Up; add more status pairs
    // here later the same way.
    const statuses = this.actor.statuses ?? new Set();
    context.conditionToggles = [
      {
        id: "prone",
        active: statuses.has("prone"),
        activeLabel: "LASTARC.ConditionToggleStandUp",
        inactiveLabel: "LASTARC.ConditionToggleFallProne"
      }
    ];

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
   * WORKAROUND: this Foundry build was observed to pass a stale,
   * already-detached `form` reference into `_processSubmitData` after a
   * submitOnChange-triggered re-render, causing edits to silently fail to
   * persist. This bypasses the default submission pipeline entirely:
   * read the live form directly and call document.update() ourselves.
   * @override
   */
  async _processSubmitData(event, form, formData) {
    const liveForm = this.element?.querySelector("form.last-arc-character") ?? form;
    const liveData = new foundry.applications.ux.FormDataExtended(liveForm).object;

    try {
      await this.document.update(liveData);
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

  static #onRollWeaponSkill(event, target) {
    this.actor.rollWeaponSkill(target.dataset.key);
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

  /**
   * Toggle which High Arcana is active for a spell's next cast (Chapter
   * 8). Enforces "cannot be stacked": turning one on turns every other
   * one off for that same spell.
   */
  static async #onItemToggleHighArcana(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    const item = this.actor.items.get(itemId);
    if (!item) return;

    const key = target.dataset.key;
    const currentlyActive = item.system.highArcanaActive[key];

    const update = {};
    for (const k of Object.keys(item.system.highArcanaActive)) {
      update[`system.highArcanaActive.${k}`] = (k === key) ? !currentlyActive : false;
    }
    await item.update(update);
  }

  static #onBreakGaugeUp() {
    this.actor.shiftBreakGauge(-1); // move up the track = fewer penalties
  }

  static #onBreakGaugeDown() {
    this.actor.shiftBreakGauge(1); // move down the track = more penalties
  }

  static #onItemUseAction(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.useAction();
  }

  static #onResetActions() {
    this.actor.resetActions();
  }

  /**
   * Manually toggle one action-economy slot without going through an
   * Item — useful for marking a slot used/free directly, or for
   * spending an All-Out action that isn't tied to a specific Item.
   */
  static #onToggleActionSlot(event, target) {
    const slot = target.dataset.slot; // "primary" | "secondary" | "minor" | "allOut"
    const econ = this.actor.system.actionEconomy;

    if (slot === "allOut") {
      if (econ.allOutAvailable) this.actor.spendAction("allOut");
      else this.actor.resetActions();
      return;
    }

    const usedKey = `${slot}Used`;
    this.actor.update({ [`system.actionEconomy.${usedKey}`]: !econ[usedKey] });
  }

  /**
   * Toggle one of the quick condition switches (e.g. Prone/Stand Up).
   * Uses the actor's real status-effect state, not a stored flag, so it
   * stays in sync with the token's own status icons either way.
   */
  static #onToggleCondition(event, target) {
    const status = target.dataset.status;
    const active = this.actor.statuses?.has(status) ?? false;
    this.actor.toggleStatusEffect(status, { active: !active });
  }
}
