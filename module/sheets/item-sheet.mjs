import { LAST_ARC } from "../helpers/config.mjs";
import { EQUIPMENT_TYPES } from "../documents/item.mjs";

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
    },
    // Unlike ActorSheetV2, ItemSheetV2 gets no automatic drag-drop
    // handling — this has to be wired up manually. Used here only as a
    // DROP target (dragSelector left null) for the Material socket and,
    // on a Bag's own sheet, its contents drop zone (Chapter 10).
    dragDrop: [
      { dragSelector: null, dropSelector: ".material-slot" },
      { dragSelector: null, dropSelector: ".bag-slot" }
    ],
    actions: {
      clearMaterial: LastArcItemSheet.#onClearMaterial,
      takeOutOfBag: LastArcItemSheet.#onTakeOutOfBag
    }
  };

  #dragDrop;

  constructor(options = {}) {
    super(options);
    this.#dragDrop = this.#createDragDropHandlers();
  }

  /** @override */
  static PARTS = {
    sheet: { template: "systems/last-arc-tactics-analogue/templates/item/item-sheet.hbs", scrollable: [".sheet-body"] }
  };

  #createDragDropHandlers() {
    const dropHandlers = {
      ".material-slot": this.#onDropMaterial.bind(this),
      ".bag-slot": this.#onDropIntoBag.bind(this)
    };
    return (this.options.dragDrop ?? []).map(cfg => {
      const config = {
        ...cfg,
        permissions: { drop: () => this.isEditable },
        callbacks: { drop: dropHandlers[cfg.dropSelector] ?? this.#onDropMaterial.bind(this) }
      };
      return new foundry.applications.ux.DragDrop(config);
    });
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    this.#dragDrop.forEach(d => d.bind(this.element));
  }

  /**
   * Handle a document dropped onto the Material slot: only accepts
   * "material"-type Items, storing a live UUID reference on this item.
   *
   * If the dropped Material came from a Compendium, import a real copy
   * first (onto the same actor this item belongs to, or into the world
   * if it doesn't have one) before socketing it. prepareDerivedData runs
   * synchronously and resolves the socket via fromUuidSync, which only
   * sees documents already loaded in memory — true for world/actor
   * items, but compendiums are lazy-loaded, so a live reference straight
   * into one isn't reliably resolvable. Importing sidesteps that and
   * also puts the Material in your own inventory list. World/actor-
   * sourced drops are unaffected — those already resolve fine and are
   * socketed as a true live reference (edit the original, every item
   * it's socketed into updates).
   */
  async #onDropMaterial(event) {
    event.preventDefault();
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    if (data?.type !== "Item") return;

    let dropped = await Item.implementation.fromDropData(data);
    if (!dropped) return;

    if (dropped.type !== "material") {
      ui.notifications?.warn(game.i18n.localize("LASTARC.MaterialSlotWrongType"));
      return;
    }

    if (dropped.pack) {
      const materialData = dropped.toObject();
      if (this.item.actor) {
        const [created] = await this.item.actor.createEmbeddedDocuments("Item", [materialData]);
        dropped = created;
      } else {
        dropped = await Item.create(materialData);
      }
      ui.notifications?.info(game.i18n.format("LASTARC.MaterialImported", { name: dropped.name }));
    }

    await this.item.setMaterial(dropped.uuid);
  }

  static async #onClearMaterial() {
    await this.item.setMaterial(null);
  }

  /**
   * Handle a document dropped onto a Bag's own Contents drop zone
   * (Chapter 10 container system): stores the dropped item inside this
   * bag via LastArcItem#setContainer, which enforces the bag's own Bulk
   * capacity and warns/refuses if it doesn't fit.
   *
   * A bag's contents are tracked by matching sibling items' containerId
   * against this bag's own ID within the SAME actor's embedded items
   * (see LastArcItem#prepareDerivedData), so this only works for a bag
   * that's actually embedded on a character. A dropped item from a
   * different actor, or from a Compendium, is imported onto this bag's
   * actor first — the same fix used for the Material socket, since
   * Bulk/containment math needs a real sibling Item, not a lazily
   * resolved Compendium/cross-actor reference.
   */
  async #onDropIntoBag(event) {
    event.preventDefault();

    if (!this.item.actor) {
      ui.notifications?.warn(game.i18n.localize("LASTARC.BagNeedsActor"));
      return;
    }

    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    if (data?.type !== "Item") return;

    let dropped = await Item.implementation.fromDropData(data);
    if (!dropped) return;

    if (dropped.type === "bag") {
      ui.notifications?.warn(game.i18n.localize("LASTARC.BagsCannotNest"));
      return;
    }

    if (dropped.pack || dropped.actor?.id !== this.item.actor.id) {
      const itemData = dropped.toObject();
      const [created] = await this.item.actor.createEmbeddedDocuments("Item", [itemData]);
      dropped = created;
      ui.notifications?.info(game.i18n.format("LASTARC.ItemImportedToBag", { name: dropped.name }));
    }

    await dropped.setContainer(this.item.id);
  }

  static #onTakeOutOfBag(event, target) {
    const itemId = target.dataset.itemId;
    this.item.actor?.items.get(itemId)?.setContainer(null);
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.item = this.item;
    context.system = this.item.system;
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
    context.highArcanaOptions = Object.entries(LAST_ARC.highArcana).map(([key, h]) => ({
      key, abbr: h.abbr, label: game.i18n.localize(h.label)
    }));
    context.performMethodOptions = Object.entries(LAST_ARC.performMethods).map(([key, m]) => ({
      key, label: game.i18n.localize(m.label)
    }));
    context.areaShapeOptions = [
      { key: "none", label: game.i18n.localize("LASTARC.AreaShapeNone") },
      { key: "circle", label: game.i18n.localize("LASTARC.AreaShapeCircle") },
      { key: "cone", label: game.i18n.localize("LASTARC.AreaShapeCone") },
      { key: "ray", label: game.i18n.localize("LASTARC.AreaShapeRay") }
    ];
    context.sizeOptions = Object.entries(LAST_ARC.sizes).map(([key, label]) => ({
      key, label: game.i18n.localize(label)
    }));
    context.isEquipment = EQUIPMENT_TYPES.includes(this.item.type);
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
