import { craftItem, repairItem } from "../helpers/crafting.mjs";
import { LAST_ARC } from "../helpers/config.mjs";
import { EQUIPMENT_TYPES } from "../documents/item.mjs";
import { getCategoryBenefitsForKey } from "../helpers/creature-category.mjs";
import { playItemAnimation } from "../dice.mjs";
import { defaultForSpell, resolveItemAnimation } from "../helpers/spell-animations.mjs";
import { applySheetTheme } from "../helpers/sheet-theme.mjs";
import { optionalRuleEnabled } from "../helpers/optional-rules.mjs";
import { SHARD_KINDS } from "../helpers/aetheryte.mjs";
import { ZODIAC_SIGNS, OPHIUCHUS, isOphiuchus } from "../helpers/zodiac.mjs";
import { AEONS, aeonKeyForIdol } from "../helpers/aeons.mjs";
import { itemKey } from "../helpers/item-keys.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;

/**
 * Item types with no Quantity/Bulk/Price of their own — either a Combat
 * Action (pre-existing) or one of the new Race/Class/Advanced Class/
 * Class Feature/Size/Ethos/Trait types dropped onto an actor (or, for
 * Class Feature, onto a Class item) rather than carried as a
 * possession. The shared top field-row in item-sheet.hbs is hidden for
 * all of these via context.isConceptualItem below.
 */
const CONCEPTUAL_TYPES = [
  "action", "race", "class", "advancedClass", "classFeature", "talent", "size", "ethos", "trait",
  "naturalAttack", "naturalArmor", "temperament", "additionalTrait", "creatureCategory",
  // Chapter 17 optional rules: a learned ability and a birth sign, not
  // possessions (the Relic that teaches a Last Resort is a Gear item).
  "lastResort", "starSign",
  // Chapter 15: a condition of the body and soul, not a possession.
  "affliction",
  // A permanent ship fixture, not a tradeable possession with its own
  // Bulk/Price — see item-artillery.mjs's own header comment.
  "artillery"
];

export default class LastArcItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["last-arc", "sheet", "item"],
    position: { width: 580, height: 600 },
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
      { dragSelector: null, dropSelector: ".bag-slot" },
      { dragSelector: null, dropSelector: ".feature-slot" },
      { dragSelector: null, dropSelector: ".grant-slot" }
    ],
    actions: {
      clearMaterial: LastArcItemSheet.#onClearMaterial,
      takeOutOfBag: LastArcItemSheet.#onTakeOutOfBag,
      changeItemTab: LastArcItemSheet.#onChangeItemTab,
      removeFeature: LastArcItemSheet.#onRemoveFeature,
      editFeature: LastArcItemSheet.#onEditFeature,
      grantFeature: LastArcItemSheet.#onGrantFeature,
      removeGrantItem: LastArcItemSheet.#onRemoveGrantItem,
      toggleSheetLock: LastArcItemSheet.#onToggleSheetLock,
      testAnimation: LastArcItemSheet.#onTestAnimation,
      addIdolCreature: LastArcItemSheet.#onAddIdolCreature,
      craftItem: LastArcItemSheet.#onCraftItem,
      repairItem: LastArcItemSheet.#onRepairItem,
      removeIdolCreature: LastArcItemSheet.#onRemoveIdolCreature
    }
  };

  /**
   * Same per-document sheet lock as the actor sheets (see
   * actor-sheet.mjs's LOCKABLE_SELECTOR doc comment for the full
   * reasoning) — "build/config" fields lock, while anything tagged
   * ".misc-input" or ".always-editable" (a stack's Quantity, an
   * equipment item's current Break Gauge value — both change during
   * ordinary play rather than at build time) and all checkboxes stay
   * editable regardless of lock state.
   */
  static LOCKABLE_SELECTOR = 'input:not([type="checkbox"]):not(.misc-input):not(.always-editable), select:not(.always-editable), textarea:not(.always-editable)';

  /**
   * Which of a Class/Advanced Class item's own two tabs is showing —
   * "general" (description + level-gated Features) or "numbers"
   * (level/hit die/mana die/initiative die/Defence bonus/trained
   * skills). Every other item type is a single flat page and ignores
   * this entirely.
   */
  itemTab = "general";

  #dragDrop;

  constructor(options = {}) {
    super(options);
    this.#dragDrop = this.#createDragDropHandlers();
  }

  /** @override */
  static PARTS = {
    sheet: { template: "systems/last-arc-tactics-analogue/templates/item/item-sheet.hbs", scrollable: [".sheet-body"] }
  };

  /** Add a Multi-Summon creature to an idol; the first add seeds the Aeon's own (Pleiades' sisters). */
  static async #onAddIdolCreature() {
    const creatures = foundry.utils.deepClone(this.item.system.idol.creatures);
    const builtIn = AEONS[aeonKeyForIdol(this.item)]?.multiSummon ?? [];
    if (!creatures.length && builtIn.length) creatures.push(...builtIn.map(m => ({ name: m.name, portrait: "", token: "" })));
    else creatures.push({ name: "", portrait: "", token: "" });
    await this.item.update({ "system.idol.creatures": creatures });
  }

  /** Remove the last Multi-Summon creature from an idol. */
  static async #onRemoveIdolCreature() {
    const creatures = foundry.utils.deepClone(this.item.system.idol.creatures);
    if (!creatures.length) return;
    creatures.pop();
    await this.item.update({ "system.idol.creatures": creatures });
  }

  #createDragDropHandlers() {
    const dropHandlers = {
      ".material-slot": this.#onDropMaterial.bind(this),
      ".bag-slot": this.#onDropIntoBag.bind(this),
      ".feature-slot": this.#onDropFeature.bind(this),
      ".grant-slot": this.#onDropGrantItem.bind(this)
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
    applySheetTheme(this.element);
    LastArcItemSheet.#groupFields(this.element);

    // Gear rules (helpers/gear-rules.mjs) are edited as a JSON list and
    // saved on their own, so a typo is reported instead of wiping them.
    const rulesInput = this.element.querySelector("textarea[data-gear-rules]");
    rulesInput?.addEventListener("change", (event) => {
      event.stopPropagation();
      let rules;
      try {
        rules = JSON.parse(rulesInput.value.trim() || "[]");
        if (!Array.isArray(rules) || rules.some(r => typeof r !== "object" || !r?.kind)) throw new Error("not a list of rules");
      } catch (err) {
        ui.notifications.warn(game.i18n.format("LASTARC.GearRulesInvalid", { error: err.message }));
        return;
      }
      this.item.update({ "system.gearRules": rules });
    });
    // Idol Multi-Summon creatures are a list, saved whole on any change.
    for (const input of this.element.querySelectorAll("[data-idol-creature]")) {
      input.addEventListener("change", (event) => {
        event.stopPropagation();
        const creatures = foundry.utils.deepClone(this.item.system.idol.creatures);
        const entry = creatures[Number(input.dataset.idolCreature)];
        if (!entry) return;
        entry[input.dataset.field] = input.value ?? "";
        this.item.update({ "system.idol.creatures": creatures });
      });
    }
    this.#dragDrop.forEach(d => d.bind(this.element));

    const form = this.element.querySelector("form.last-arc-item");
    if (form) {
      form.classList.toggle("sheet-locked", context.locked);
      if (context.locked) {
        for (const el of form.querySelectorAll(LastArcItemSheet.LOCKABLE_SELECTOR)) {
          if (el.tagName === "SELECT") el.disabled = true;
          else el.readOnly = true;
        }
      }
    }
  }

  /**
   * Wrap each bare <label> and the control right after it in a .la-field
   * so a .field-row can lay its fields out as a grid (label above input)
   * instead of every label and input wrapping onto its own line. Labels
   * that hold their own input (checkbox toggles) are left alone.
   */
  static #groupFields(root) {
    const CONTROL = "INPUT, SELECT, TEXTAREA, PROSE-MIRROR";
    for (const row of root.querySelectorAll(".sheet-body .field-row")) {
      if (row.classList.contains("description")) continue;
      for (const label of [...row.children]) {
        if (label.tagName !== "LABEL" || label.querySelector("input")) continue;
        const control = label.nextElementSibling;
        if (!control?.matches(CONTROL)) continue;
        const field = document.createElement("div");
        field.className = "la-field";
        if (control.matches("input[type='checkbox']")) field.classList.add("la-field-check");
        label.before(field);
        field.append(label, control);
      }
      if (row.querySelector(":scope > .la-field")) row.classList.add("la-grid");
    }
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

  static #onChangeItemTab(event, target) {
    this.itemTab = target.dataset.itemTab;
    this.render();
  }

  /**
   * Handle a document dropped onto a Class/Advanced Class item's
   * Features zone: only accepts "classFeature"-type Items, adding a
   * live UUID reference (see LastArcItem#addFeature). Compendium-only
   * drops are imported first — same reasoning as the Material socket's
   * #onDropMaterial: prepareDerivedData resolves featureUuids via
   * fromUuidSync, which only sees documents already loaded in memory.
   */
  async #onDropFeature(event) {
    event.preventDefault();
    if (!["class", "advancedClass"].includes(this.item.type)) return;

    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    if (data?.type !== "Item") return;

    let dropped = await Item.implementation.fromDropData(data);
    if (!dropped) return;

    if (dropped.type !== "classFeature") {
      ui.notifications?.warn(game.i18n.localize("LASTARC.FeatureSlotWrongType"));
      return;
    }

    if (dropped.pack) {
      const featureData = dropped.toObject();
      if (this.item.actor) {
        const [created] = await this.item.actor.createEmbeddedDocuments("Item", [featureData]);
        dropped = created;
      } else {
        dropped = await Item.create(featureData);
      }
      ui.notifications?.info(game.i18n.format("LASTARC.FeatureImported", { name: dropped.name }));
    }

    await this.item.addFeature(dropped.uuid);
  }

  static async #onRemoveFeature(event, target) {
    await this.item.removeFeature(target.dataset.uuid);
  }

  /**
   * Open a referenced Class Feature's own sheet (it isn't embedded on
   * this item, so there's no actor.items.get(id) shortcut — resolve it
   * by UUID instead).
   */
  static #onEditFeature(event, target) {
    fromUuidSync(target.dataset.uuid)?.sheet?.render(true);
  }

  /**
   * Actually grant a Class Feature's referenced items to this Class/
   * Advanced Class item's own actor (see LastArcItem#grantFeatureItems)
   * — the explicit, player-clicked action a feature with any Grants
   * needs, since nothing here happens automatically just from reaching
   * the feature's level.
   */
  static async #onGrantFeature(event, target) {
    await this.item.grantFeatureItems(target.dataset.uuid);
  }

  /**
   * Handle a document dropped onto a Class Feature's own Grants zone:
   * accepts any Item EXCEPT another Class/Advanced Class/Class Feature
   * (granting one of those doesn't make sense here), storing a live
   * UUID reference (see LastArcItem#addGrantItem). A Class Feature is
   * usually a standalone world Item with no actor of its own, so a
   * Compendium-only drop is imported straight into the world (there's
   * no actor to embed it on) rather than left unresolvable — same
   * reasoning as the Material socket's #onDropMaterial.
   */
  async #onDropGrantItem(event) {
    event.preventDefault();
    if (this.item.type !== "classFeature") return;

    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    if (data?.type !== "Item") return;

    let dropped = await Item.implementation.fromDropData(data);
    if (!dropped) return;

    if (["class", "advancedClass", "classFeature"].includes(dropped.type)) {
      ui.notifications?.warn(game.i18n.localize("LASTARC.GrantSlotWrongType"));
      return;
    }

    if (dropped.pack) {
      const itemData = dropped.toObject();
      if (this.item.actor) {
        const [created] = await this.item.actor.createEmbeddedDocuments("Item", [itemData]);
        dropped = created;
      } else {
        dropped = await Item.create(itemData);
      }
      ui.notifications?.info(game.i18n.format("LASTARC.GrantItemImported", { name: dropped.name }));
    }

    await this.item.addGrantItem(dropped.uuid);
  }

  static async #onRemoveGrantItem(event, target) {
    await this.item.removeGrantItem(target.dataset.uuid);
  }

  /** Flip this Item's own sheet lock (per-document memory). */
  static async #onToggleSheetLock() {
    const locked = this.item.getFlag(game.system.id, "locked") ?? true;
    await this.item.setFlag(game.system.id, "locked", !locked);
  }

  /**
   * "Play" button next to a Weapon/Spell/Technick/Artillery's Animation
   * fields — fires the currently-typed/saved JB2A path once, right now,
   * so a GM entering a path can confirm it's spelled correctly and
   * looks right before relying on it to fire automatically off a real
   * roll. Needs this item embedded on an actor with an active token on
   * the current scene (playItemAnimation's own caster-token lookup);
   * warns instead of failing silently since this is an explicit,
   * deliberate click, unlike the automatic on-roll firing.
   */
  static async #onTestAnimation() {
    if (!this.item.actor) {
      ui.notifications?.warn(game.i18n.localize("LASTARC.AnimationTestNeedsActor"));
      return;
    }
    if (!resolveItemAnimation(this.item)) {
      ui.notifications?.warn(game.i18n.localize("LASTARC.AnimationTestNeedsPath"));
      return;
    }
    await playItemAnimation(this.item, Array.from(game.user.targets)[0] ?? null);
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.item = this.item;
    context.system = this.item.system;
    context.itemTab = this.itemTab;
    // The stable key the rules look this item up by (helpers/item-keys.mjs), GM only.
    context.isGM = game.user.isGM;
    context.itemKey = itemKey(this.item);
    context.enrichedDescription = await foundry.applications.ux.TextEditor.implementation.enrichHTML(
      this.item.system.description ?? "", { relativeTo: this.item, secrets: this.item.isOwner }
    );
    // Advanced Class entry-requirement eligibility (see item.mjs's
    // prepareDerivedData) — null for a world/compendium item with no
    // actor to check against, an object of met/unmet flags once this
    // item is embedded on one. See the Requirements tab below.
    context.eligibility = this.item.system.eligibility ?? null;
    context.locked = this.item.getFlag(game.system.id, "locked") ?? true;
    context.skillOptions = Object.entries(LAST_ARC.skills).map(([key, s]) => ({
      key, label: game.i18n.localize(s.label)
    }));
    context.weaponSkillOptions = Object.entries(LAST_ARC.weaponSkills).map(([key, s]) => ({
      key, label: game.i18n.localize(s.label)
    }));
    context.weaponCategoryOptions = Object.entries(LAST_ARC.weaponCategories).map(([key, label]) => ({
      key, label: game.i18n.localize(label)
    }));
    context.attributeOptions = Object.entries(LAST_ARC.attributes).map(([key, l]) => ({
      key, label: game.i18n.localize(l)
    }));
    context.defenceOptions = Object.entries(LAST_ARC.defences).map(([key, d]) => ({
      key, label: game.i18n.localize(d.label)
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
    context.poisonStatusOptions = [{ key: "", label: game.i18n.localize("LASTARC.PoisonGaugeStatusNone") }]
      .concat((Array.isArray(CONFIG.statusEffects) ? CONFIG.statusEffects : Object.values(CONFIG.statusEffects))
        .filter(e => e?.id).map(e => ({ key: e.id, label: game.i18n.localize(e.name ?? e.label ?? e.id) }))
        .sort((a, b) => a.label.localeCompare(b.label)));
    context.areaShapeOptions = [
      { key: "none", label: game.i18n.localize("LASTARC.AreaShapeNone") },
      { key: "circle", label: game.i18n.localize("LASTARC.AreaShapeCircle") },
      { key: "cone", label: game.i18n.localize("LASTARC.AreaShapeCone") },
      { key: "ray", label: game.i18n.localize("LASTARC.AreaShapeRay") }
    ];
    context.sizeOptions = Object.entries(LAST_ARC.sizes).map(([key, label]) => ({
      key, label: game.i18n.localize(label)
    }));
    context.availabilityOptions = Object.entries(LAST_ARC.availability).map(([key, label]) => ({
      key, label: game.i18n.localize(label)
    }));
    context.isEquipment = EQUIPMENT_TYPES.includes(this.item.type);
    context.gearRulesJson = JSON.stringify(this.item.system.gearRules ?? [], null, 1);
    context.isConceptualItem = CONCEPTUAL_TYPES.includes(this.item.type);
    // Chapter 17 optional rules (see helpers/optional-rules.mjs).
    context.aetheryteEnabled = optionalRuleEnabled("aetheryteShards");
    context.shardKindOptions = Object.entries(SHARD_KINDS).map(([key, label]) => ({ key, label: game.i18n.localize(label) }));
    context.afflictionAttributes = Object.entries(LAST_ARC.attributes).map(([key, label]) => ({
      key, label: game.i18n.localize(label), value: this.item.system.adjustments?.[key] ?? 0
    }));
    context.isOphiuchus = isOphiuchus(this.item);
    context.starSignSkills = Object.entries(LAST_ARC.skills)
      .filter(([key]) => !context.isOphiuchus || !OPHIUCHUS.excludedSkills.includes(key))
      .map(([key, s]) => ({
        key, label: game.i18n.localize(s.label), checked: !!this.item.system.skills?.[key]
      }));
    if (context.isOphiuchus) {
      // One dropdown per pick (2 compatible, 3 incompatible), each
      // pre-selected from the stored comma-separated list.
      const picks = (text, count) => {
        const chosen = String(text ?? "").split(",").map(s => s.trim()).filter(Boolean);
        return Array.from({ length: count }, (_, i) => ({
          index: i,
          options: ZODIAC_SIGNS.map(name => ({
            name, selected: chosen[i]?.toLowerCase() === name.toLowerCase()
          }))
        }));
      };
      context.ophiuchusCompatible = picks(this.item.system.compatible, OPHIUCHUS.compatibleCount);
      context.ophiuchusIncompatible = picks(this.item.system.incompatible, OPHIUCHUS.incompatibleCount);
      context.ophiuchusSkillCount = context.starSignSkills.filter(s => s.checked).length;
      context.ophiuchusSkillMax = OPHIUCHUS.skillCount;
    }
    context.traitCategoryOptions = ["language", "sense", "immunity", "resistance", "weakness"].map(key => ({
      key, label: game.i18n.localize(`LASTARC.TraitCategory${key.charAt(0).toUpperCase()}${key.slice(1)}`)
    }));

    // Chapter 16 Bestiary item types (Natural Attack/Natural Armour/
    // Temperament/Additional Trait — see data/item-natural-attack.mjs
    // etc.), same option-list pattern as everything else above.
    context.naturalAttackTypeOptions = Object.entries(LAST_ARC.naturalAttackTypes).map(([key, l]) => ({
      key, label: game.i18n.localize(l)
    }));
    context.naturalAttackAttributeOptions = ["str", "agi", "vit", "mnd", "chr"].map(key => ({
      key, label: game.i18n.localize(LAST_ARC.attributeAbbreviations[key])
    }));
    context.temperamentOptions = Object.entries(LAST_ARC.temperaments).map(([key, l]) => ({
      key, label: game.i18n.localize(l)
    }));
    context.temperamentFallbackOptions = ["aggressive", "territorial", "defensive", "timid"].map(key => ({
      key, label: game.i18n.localize(LAST_ARC.temperaments[key])
    }));
    context.additionalTraitKeyOptions = Object.entries(LAST_ARC.additionalTraits).map(([key, l]) => ({
      key, label: game.i18n.localize(l)
    }));
    context.creatureCategoryOptions = Object.entries(LAST_ARC.creatureCategories).map(([key, l]) => ({
      key, label: game.i18n.localize(l)
    }));

    // Chapter 11 Airships (see data/item-artillery.mjs) — same option-
    // list pattern as everything else above. artilleryRangeHint is this
    // item's own current artilleryType's reference range text (null for
    // "custom"), so the template can show it without its own lookup.
    context.artilleryTypeOptions = Object.entries(LAST_ARC.artilleryTypes).map(([key, a]) => ({
      key, label: game.i18n.localize(a.label)
    }));
    context.artilleryFacingOptions = Object.entries(LAST_ARC.artilleryFacing).map(([key, l]) => ({
      key, label: game.i18n.localize(l)
    }));
    if (this.item.type === "artillery") {
      // "0-2 / 3-4 / 5-10 / 11-20" -> one cell per band, shown as a table.
      const range = LAST_ARC.artilleryTypes[this.item.system.artilleryType]?.range;
      context.artilleryRangeBands = range ? range.split("/").map(r => r.trim()) : null;
    }

    // JB2A animation (see data/shared-fields.mjs's animationSchema) —
    // shown on Weapon/Spell/Technick/Artillery only (see item-sheet.hbs),
    // but built unconditionally here, same as every other option list
    // above, since it's cheap either way.
    context.animationTypeOptions = [
      { key: "ranged", label: game.i18n.localize("LASTARC.AnimationTypeRanged") },
      { key: "melee", label: game.i18n.localize("LASTARC.AnimationTypeMelee") },
      { key: "self", label: game.i18n.localize("LASTARC.AnimationTypeSelf") },
      { key: "target", label: game.i18n.localize("LASTARC.AnimationTypeTarget") }
    ];
    // A spell with a blank path plays its built-in default (see
    // helpers/spell-animations.mjs) — shown as the path's placeholder.
    context.defaultAnimationPath = defaultForSpell(this.item)?.file ?? "";

    // Chapter 16 per-category mechanical benefits — see
    // LAST_ARC.creatureCategoryBenefits — for whichever category is
    // currently selected on THIS item, so the sheet can show the
    // attribute-point allocation controls only when they apply
    // (attributePointsAmount > 0), and a plain-text reminder line for
    // each of the other benefits this category (plus the Beast baseline
    // every category is built on) grants. categoryAttributePoints
    // (available/assigned) only exists once this item is actually
    // embedded on an actor — Foundry already recomputed it in
    // LastArcActor#_prepareCharacterData by the time the item sheet
    // renders, so it's read straight off there rather than recalculated
    // here.
    if (this.item.type === "creatureCategory") {
      const categoryBenefits = getCategoryBenefitsForKey(this.item.system.category);
      context.categoryBenefits = categoryBenefits;
      const classSkillsHint = categoryBenefits.classSkills === "all"
        ? game.i18n.localize("LASTARC.CategoryClassSkillsAllHint")
        : (categoryBenefits.classSkills === "nonheroic"
          ? game.i18n.localize("LASTARC.CategoryClassSkillsNonheroicHint")
          : game.i18n.localize("LASTARC.CategoryClassSkillsBeastHint"));
      context.categoryReminders = [
        game.i18n.localize("LASTARC.CategoryNoHeroPointsHint"),
        classSkillsHint,
        (categoryBenefits.classSkillsAdd ?? []).length
          ? game.i18n.localize("LASTARC.CategoryClassSkillsAddSpellcraftHint")
          : null,
        categoryBenefits.cannotBeProne ? game.i18n.localize("LASTARC.CategoryCannotBeProneHint") : null,
        categoryBenefits.proficientWithEquipped ? game.i18n.localize("LASTARC.CategoryProficientWithEquippedHint") : null,
        LAST_ARC.nonLivingCreatureCategories.includes(this.item.system.category)
          ? game.i18n.localize("LASTARC.CategoryNotLivingHint")
          : null,
        categoryBenefits.destroyedNoCorpse
          ? game.i18n.localize(categoryBenefits.destroyedTrigger === "hpOnly"
            ? "LASTARC.CategoryDestroyedNoCorpseHpOnlyHint"
            : "LASTARC.CategoryDestroyedNoCorpseHint")
          : null
      ].filter(Boolean);

      if (categoryBenefits.attributePointsAmount > 0) {
        // categoryAttributePoints (available/assigned) only exists once
        // this item is actually embedded on an actor — Foundry already
        // recomputed it in LastArcActor#_prepareCharacterData by the
        // time this sheet renders, so it's read straight off there
        // rather than recalculated here. Editing the item before it's
        // ever been dropped on a Beast (e.g. straight from a compendium)
        // still shows the rule text, just without a live count.
        const points = this.item.actor?.system.categoryAttributePoints ?? null;
        context.categoryAttributePointsHint = points
          ? game.i18n.format("LASTARC.CategoryAttributePointsHint", {
              amount: categoryBenefits.attributePointsAmount,
              perLevels: categoryBenefits.attributePointsPerLevels,
              available: points.available,
              assigned: points.assigned
            })
          : game.i18n.format("LASTARC.CategoryAttributePointsHintNoActor", {
              amount: categoryBenefits.attributePointsAmount,
              perLevels: categoryBenefits.attributePointsPerLevels
            });
      }
    }

    // Class/Advanced Class's own referenced Class Features (already
    // resolved live as system.features — see item.mjs), annotated with
    // whether this item's own current Level has reached each one yet,
    // and whether it has any fixed Grants worth showing a Grant button
    // for — kept out of the template so it doesn't need a Handlebars
    // "and"/"lte" helper for something this simple.
    if (["class", "advancedClass"].includes(this.item.type)) {
      context.classFeatures = (this.item.system.features ?? []).map(f => ({
        id: f.id,
        uuid: f.uuid,
        name: f.name,
        img: f.img,
        level: f.system.level,
        unlocked: (f.system.level ?? 1) <= (this.item.system.level ?? 1),
        hasGrants: (f.system.grantItemUuids ?? []).length > 0
      }));
    }

    // Class Feature's own "Grants" list (already resolved live as
    // system.grantItems — see item.mjs), for its Grants drop zone.
    if (this.item.type === "classFeature") {
      context.grantItems = this.item.system.grantItems ?? [];
    }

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
    if (isOphiuchus(this.item)) this._applyOphiuchusPicks(liveData);

    try {
      await this.document.update(liveData);
    } catch (err) {
      console.error("Last Arc | Item form submission FAILED:", err);
      ui.notifications?.error(`Last Arc: failed to save item changes — ${err.message}`);
      throw err;
    }
  }

  /**
   * Ophiuchus (Zodiac System, p.375): enforce "any 3 skills (not weapon
   * skills, Spellcraft, or Perform)", and fold the sign dropdowns
   * (ophCompat.N / ophIncompat.N) back into the comma-separated
   * compatible/incompatible strings helpers/zodiac.mjs reads. A sign
   * can't be both, and can't be picked twice in one list.
   */
  _applyOphiuchusPicks(data) {
    const warn = (msg) => ui.notifications?.warn(msg);

    for (const key of OPHIUCHUS.excludedSkills) data[`system.skills.${key}`] = false;
    const prev = this.item.system.skills ?? {};
    const checked = Object.keys(LAST_ARC.skills).filter(k => data[`system.skills.${k}`]);
    if (checked.length > OPHIUCHUS.skillCount) {
      // Keep what was already ticked; drop the newly ticked extras.
      const keep = [...checked.filter(k => prev[k]), ...checked.filter(k => !prev[k])].slice(0, OPHIUCHUS.skillCount);
      for (const k of checked) if (!keep.includes(k)) data[`system.skills.${k}`] = false;
      warn(game.i18n.format("LASTARC.OphiuchusSkillLimit", { count: OPHIUCHUS.skillCount }));
    }

    const collect = (prefix, count) => {
      const out = [];
      for (let i = 0; i < count; i++) {
        const v = data[`${prefix}.${i}`];
        delete data[`${prefix}.${i}`];
        if (!v) continue;
        if (out.includes(v)) { warn(game.i18n.format("LASTARC.OphiuchusDuplicateSign", { sign: v })); continue; }
        out.push(v);
      }
      return out;
    };
    const compat = collect("ophCompat", OPHIUCHUS.compatibleCount);
    let incompat = collect("ophIncompat", OPHIUCHUS.incompatibleCount);
    const clash = incompat.filter(s => compat.includes(s));
    if (clash.length) {
      warn(game.i18n.format("LASTARC.OphiuchusSignClash", { signs: clash.join(", ") }));
      incompat = incompat.filter(s => !compat.includes(s));
    }
    data["system.compatible"] = compat.join(", ");
    data["system.incompatible"] = incompat.join(", ");
  }

  /** Craft a copy of this item from its recipe (helpers/crafting.mjs). */
  static async #onCraftItem() {
    await craftItem(this.item);
  }

  /** Repair this damaged item against its recipe's DC (helpers/crafting.mjs). */
  static async #onRepairItem() {
    await repairItem(this.item);
  }
}
