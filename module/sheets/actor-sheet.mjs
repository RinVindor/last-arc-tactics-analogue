import { LAST_ARC } from "../helpers/config.mjs";
import { learnedHighArcana, canUseHighArcana } from "../helpers/high-arcana.mjs";
import { PHYSICAL_TYPES, OFF_PERSON_DIVIDER_ID } from "../documents/item.mjs";
import { getCurrencyDefinitions, CURRENCY_PERSONAL_KEY } from "../helpers/currencies.mjs";
import { RECURRING_FLAG } from "../helpers/recurring-effects.mjs";
import { tryRemoveRecurringEffect, triggerRecurringEffect, rollParry, rollShieldBash } from "../dice.mjs";
import { hasFeature } from "../helpers/gear-rules.mjs";
import { classFeatureActions, useClassFeature } from "../helpers/class-feature-actions.mjs";
import { usableTalentInfo } from "../helpers/talents.mjs";
import { applySheetTheme } from "../helpers/sheet-theme.mjs";
import { getSummoningContext, summonAeon, summonElemental, commandSummon, unsummon, resetSummonDaily } from "../helpers/summoning.mjs";
import { getShapeContext, revertBeastForm } from "../helpers/shapeshift.mjs";
import LastArcSummonMenu from "../apps/summon-menu.mjs";
import LastArcShapeMenu from "../apps/shape-menu.mjs";
import { optionalRuleEnabled } from "../helpers/optional-rules.mjs";
import { maxLastResorts, lastResortFormula, LAST_RESORT_USED_FLAG } from "../helpers/last-resorts.mjs";
import { heroPointDialog } from "../helpers/hero-points.mjs";
import { xpProgress, levelUp } from "../helpers/advancement.mjs";
import { canSeeAttitudes, attitudeTabContext, activateAttitudeTab } from "../helpers/attitudes.mjs";
import { toggleLight } from "../helpers/light.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/**
 * The Character sheet for Last Arc: Tactics Analogue.
 */
export default class LastArcCharacterSheet extends HandlebarsApplicationMixin(ActorSheetV2) {

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["last-arc", "sheet", "actor", "character"],
    // Width bumped from the previous 720 to make room for the vertical
    // overhanging tab rail (see .last-arc-character .sheet-tabs in
    // last-arc.css) without cramping the existing body content.
    position: { width: 760, height: 780 },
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
      changeMainTab: LastArcCharacterSheet.#onChangeMainTab,
      itemCreate: LastArcCharacterSheet.#onItemCreate,
      createNonheroicClass: LastArcCharacterSheet.#onCreateNonheroicClass,
      itemEdit: LastArcCharacterSheet.#onItemEdit,
      itemDelete: LastArcCharacterSheet.#onItemDelete,
      itemRollAttack: LastArcCharacterSheet.#onItemRollAttack,
      itemRollDamage: LastArcCharacterSheet.#onItemRollDamage,
      itemParry: LastArcCharacterSheet.#onItemParry,
      itemShieldBash: LastArcCharacterSheet.#onItemShieldBash,
      itemRollCast: LastArcCharacterSheet.#onItemRollCast,
      itemRollPerform: LastArcCharacterSheet.#onItemRollPerform,
      itemRollUse: LastArcCharacterSheet.#onItemRollUse,
      useClassFeature: LastArcCharacterSheet.#onUseClassFeature,
      itemPlaceTemplate: LastArcCharacterSheet.#onItemPlaceTemplate,
      itemApplyToWeapon: LastArcCharacterSheet.#onItemApplyToWeapon,
      itemApplyPoison: LastArcCharacterSheet.#onItemApplyPoison,
      itemInfuseShard: LastArcCharacterSheet.#onItemInfuseShard,
      itemStudyRelic: LastArcCharacterSheet.#onItemStudyRelic,
      itemTriggerTrap: LastArcCharacterSheet.#onItemTriggerTrap,
      itemToggleLight: LastArcCharacterSheet.#onItemToggleLight,
      rollSkillField: LastArcCharacterSheet.#onRollSkillField,
      addSkillField: LastArcCharacterSheet.#onAddSkillField,
      removeSkillField: LastArcCharacterSheet.#onRemoveSkillField,
      resetLastResortDay: LastArcCharacterSheet.#onResetLastResortDay,
      effectCreate: LastArcCharacterSheet.#onEffectCreate,
      effectEdit: LastArcCharacterSheet.#onEffectEdit,
      effectDelete: LastArcCharacterSheet.#onEffectDelete,
      effectToggleDisabled: LastArcCharacterSheet.#onEffectToggleDisabled,
      effectTriggerRecurring: LastArcCharacterSheet.#onEffectTriggerRecurring,
      effectTryRemove: LastArcCharacterSheet.#onEffectTryRemove,
      itemToggleEquip: LastArcCharacterSheet.#onItemToggleEquip,
      itemToggleHighArcana: LastArcCharacterSheet.#onItemToggleHighArcana,
      itemToggleExplodeExtraDice: LastArcCharacterSheet.#onItemToggleExplodeExtraDice,
      breakGaugeUp: LastArcCharacterSheet.#onBreakGaugeUp,
      breakGaugeDown: LastArcCharacterSheet.#onBreakGaugeDown,
      breakGaugeSet: LastArcCharacterSheet.#onBreakGaugeSet,
      itemUseAction: LastArcCharacterSheet.#onItemUseAction,
      resetActions: LastArcCharacterSheet.#onResetActions,
      toggleActionSlot: LastArcCharacterSheet.#onToggleActionSlot,
      secondWind: LastArcCharacterSheet.#onSecondWind,
      recoveryAction: LastArcCharacterSheet.#onRecoveryAction,
      resetSecondWindDay: LastArcCharacterSheet.#onResetSecondWindDay,
      resetSecondWindEncounter: LastArcCharacterSheet.#onResetSecondWindEncounter,
      spendHeroPoint: LastArcCharacterSheet.#onSpendHeroPoint,
      levelUp: LastArcCharacterSheet.#onLevelUp,
      resetHeroPointsDay: LastArcCharacterSheet.#onResetHeroPointsDay,
      restAndRecover: LastArcCharacterSheet.#onRestAndRecover,
      toggleCondition: LastArcCharacterSheet.#onToggleCondition,
      weaponLoadAmmo: LastArcCharacterSheet.#onWeaponLoadAmmo,
      weaponUnloadAmmo: LastArcCharacterSheet.#onWeaponUnloadAmmo,
      itemTakeOut: LastArcCharacterSheet.#onItemTakeOut,
      switchDivider: LastArcCharacterSheet.#onSwitchDivider,
      addDivider: LastArcCharacterSheet.#onAddDivider,
      renameDivider: LastArcCharacterSheet.#onRenameDivider,
      deleteDivider: LastArcCharacterSheet.#onDeleteDivider,
      toggleSheetLock: LastArcCharacterSheet.#onToggleSheetLock,
      summonAeon: LastArcCharacterSheet.#onSummonAeon,
      summonElemental: LastArcCharacterSheet.#onSummonElemental,
      commandSummon: LastArcCharacterSheet.#onCommandSummon,
      unsummon: LastArcCharacterSheet.#onUnsummon,
      resetSummonDaily: LastArcCharacterSheet.#onResetSummonDaily,
      openSummon: LastArcCharacterSheet.#onOpenSummon,
      openSummonMenu: LastArcCharacterSheet.#onOpenSummonMenu,
      openShapeMenu: LastArcCharacterSheet.#onOpenShapeMenu,
      revertShape: LastArcCharacterSheet.#onRevertShape
    },
    // Unlike the earlier attempts in this file, this doesn't lean on any
    // assumed "ActorSheetV2 wires drag-drop for me automatically"
    // behaviour — that assumption was never actually confirmed and kept
    // producing dead ends (no dragstart payload, then a drop that
    // silently went nowhere with no console error at all). Instead this
    // mirrors item-sheet.mjs's OWN drag-drop wiring below (#dragDrop /
    // #createDragDropHandlers), which is proven to work in this exact
    // codebase for the Material socket and Bag contents drop zone: a
    // DragDrop instance built and bound by hand, with its own explicit
    // callbacks, not inherited magic.
    // ".sortable-item" (Spells/Technicks/Performances) is a second,
    // narrower marker alongside ".physical-item": both are draggable for
    // the SAME dragstart/drop plumbing below, but only ".physical-item"
    // is also eligible for the cross-actor trade/relocate logic in
    // _onDropItem (see PHYSICAL_TYPES there) — a spell or technick isn't
    // a possession that can be handed to another character, only
    // reordered in place (see #trySortItem), so it deliberately doesn't
    // carry the "physical-item" class even though it's just as draggable.
    dragDrop: [
      { dragSelector: ".item-list .physical-item, .item-list .sortable-item", dropSelector: null }
    ]
  };

  /** @override */
  // .sheet-tabs (the vertical tab rail) is scrollable too — Beast alone
  // has 10 tabs and doesn't all fit in the sheet's height. Without also
  // listing it here, ApplicationV2's own scroll-position preservation
  // (see the framework's HandlebarsApplicationMixin#_preSyncPartState)
  // only remembers .sheet-body's scroll, so clicking a tab below the
  // fold re-rendered the sheet and reset the rail to the top, leaving no
  // visual trace of which tab was now active without scrolling back
  // down to it.
  static PARTS = {
    sheet: { template: "systems/last-arc-tactics-analogue/templates/actor/character-sheet.hbs", scrollable: [".sheet-body", ".sheet-tabs"] }
  };

  /**
   * Item types of which an actor may only ever carry one at a time —
   * dropping a new one replaces whichever one is already there, rather
   * than stacking or being treated as a normal reorder/create. See
   * #dropSingletonItem. Trait ("language"/"sense"/etc.) is deliberately
   * NOT here, and neither is Class/Advanced Class — the system expects
   * multiclassing, so any number of those may be dropped on (each
   * leveled independently on the Classes sub-tab — see item-class.mjs).
   */
  static SINGLETON_TYPES = ["race", "size", "ethos", "temperament", "naturalArmor", "creatureCategory", "starSign", "affliction"];

  /**
   * dnd5e-style sheet lock: while locked (the default, per-document —
   * see #onToggleSheetLock/getFlag below), "build/config" fields (Attributes,
   * item field-rows, etc.) render as plain text instead of live inputs so
   * the sheet isn't a wall of open text boxes during ordinary play. A field
   * stays editable regardless of lock state by carrying either class below:
   * ".misc-input" (the situational roll-modifier fields already tagged that
   * way throughout the templates — Defence/Skill/Weapon Skill misc), or
   * ".always-editable" (current HP/MP value, and anything else meant to be
   * adjusted freely during play rather than at build time). Checkboxes are
   * excluded outright — a checkbox toggle (equipped, conditions,
   * proficiency, trained, etc.) isn't an "open text box" and dnd5e itself
   * leaves those clickable in locked mode too.
   */
  static LOCKABLE_SELECTOR = 'input:not([type="checkbox"]):not(.misc-input):not(.always-editable), select:not(.always-editable), textarea:not(.always-editable)';

  /** The currently active primary tab. */
  tab = "main";

  /** The Main tab's own sub-tab — "core" (Traits/Attributes/Defences/etc.) or "classes". */
  mainTab = "core";

  /** The Inventory tab's currently active top-level location — "" is Personal, OFF_PERSON_DIVIDER_ID is Off Person. */
  inventoryDivider = "";

  #dragDrop;

  constructor(options = {}) {
    super(options);
    this.#dragDrop = this.#createDragDropHandlers();
  }

  /**
   * Build this sheet's own DragDrop handler(s) by hand, the same way
   * item-sheet.mjs already does successfully — a real
   * foundry.applications.ux.DragDrop instance per DEFAULT_OPTIONS.dragDrop
   * entry, given its own dragstart/drop callbacks and permission checks,
   * bound to the rendered element in _onRender below. The DragDrop class
   * itself takes care of the dragover-preventDefault plumbing a native
   * HTML5 drop needs, so nothing extra is needed for that here.
   */
  #createDragDropHandlers() {
    return (this.options.dragDrop ?? []).map(cfg => {
      const config = {
        ...cfg,
        permissions: {
          dragstart: () => this.isEditable,
          drop: () => this.isEditable
        },
        callbacks: {
          dragstart: this.#onDragStartItem.bind(this),
          drop: this.#onSheetDrop.bind(this)
        }
      };
      return new foundry.applications.ux.DragDrop(config);
    });
  }

  /**
   * dragstart callback for the DragDrop instance above — fires only on
   * elements matching the dragSelector (".item-list .physical-item" or
   * ".item-list .sortable-item"), with `event.currentTarget` being that
   * exact element.
   */
  #onDragStartItem(event) {
    const itemId = event.currentTarget?.dataset?.itemId;
    const item = itemId ? this.actor.items.get(itemId) : null;
    if (!item) return;
    event.dataTransfer.setData("text/plain", JSON.stringify({ type: "Item", uuid: item.uuid }));
  }

  /**
   * drop callback for the DragDrop instance above — since dropSelector is
   * null, this fires for a drop anywhere on the bound element (the whole
   * sheet), matching the "switch to the tab you want it filed under, then
   * drop it in from wherever" behaviour described on _onDropItem below.
   * Resolves the dropped payload itself (same TextEditor/fromDropData
   * pattern already proven in item-sheet.mjs) rather than trusting any
   * inherited automatic resolution.
   *
   * A same-actor drop landing directly on another row of one of the
   * sheet's reorderable lists (see #trySortItem/REORDERABLE_LIST_SELECTOR)
   * is handled as a reorder and stops there; everything else — including
   * a same-actor drop that misses every row — falls through to
   * _onDropItem exactly as before.
   */
  async #onSheetDrop(event) {
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    if (data?.type !== "Item") return;
    const item = await Item.implementation.fromDropData(data);
    if (!item) return;

    if (item.actor?.id === this.actor.id && await this.#trySortItem(event, item)) return;

    event.target?.closest?.(".divider-tab-wrap")?.classList.remove("drop-hover");
    await this._onDropItem(event, item);
  }

  /**
   * Drag-to-reorder for the Combat/Magick/Performances/Technicks/Gear
   * lists (Weapons, Armor, Ammunition, Actions — grouped and reordered
   * per category — and, on a Beast, Natural Attack; Spells; Performances;
   * Technicks; Gear, Instruments, Accessories, Prosthetics, Bags,
   * Resources, and every Personal/Off Person/custom-divider items or
   * bags list in the Gear tab — each marked with `data-sortable="true"`
   * on its own `<ol class="item-list">` in the templates). Dropping one
   * of this actor's own items directly onto another row inside the SAME
   * such list rewrites both items' (and, if needed, their siblings')
   * core `sort` field to reflect the new on-screen order, using the same
   * integer-sort convention Foundry's own sidebar directories use —
   * nothing else about the item changes.
   *
   * Deliberately narrow: this only fires for a drop that lands on top of
   * another row already inside a `[data-sortable]` list, and only when
   * that row's item shares the list with the dragged one (checked via
   * actual sibling `<li>` elements in the DOM, not by item type, since
   * the Off Person/divider lists already mix several physical types in
   * one list on purpose, and Actions are grouped into a separate `<ol>`
   * per category so a reorder never crosses between categories).
   * Anything else — an empty area, a different list, the Personal/Off
   * Person tab pill, a list without the marker (Active Effects, Bag
   * contents) — returns false so the caller's existing handling
   * (re-filing, creation, cross-actor trade) runs unchanged.
   * @param {DragEvent} event
   * @param {Item} item  The dragged Item, already same-actor.
   * @returns {Promise<boolean>} Whether the drop was consumed as a reorder.
   */
  async #trySortItem(event, item) {
    const list = event.target?.closest?.('.item-list[data-sortable="true"]');
    if (!list) return false;

    const targetRow = event.target.closest("li[data-item-id]");
    const targetId = targetRow?.dataset.itemId;
    if (!targetId || targetId === item.id) return false;
    const targetItem = this.actor.items.get(targetId);
    if (!targetItem) return false;

    // Siblings are read straight from this list's own direct-child <li>
    // rows (in their current on-screen order), not recomputed from the
    // context data — the simplest way to stay correct for the Off
    // Person/divider lists' mixed-type rows without duplicating their
    // filtering logic here.
    const siblings = Array.from(list.children)
      .filter(li => li.matches("li[data-item-id]") && li.dataset.itemId !== item.id)
      .map(li => this.actor.items.get(li.dataset.itemId))
      .filter(Boolean);
    if (!siblings.some(s => s.id === targetItem.id)) return false;

    const rect = targetRow.getBoundingClientRect();
    const sortBefore = (event.clientY - rect.top) < (rect.height / 2);

    const updates = foundry.utils.SortingHelpers.performIntegerSort(item, { target: targetItem, siblings, sortBefore });
    if (updates.length) {
      await this.actor.updateEmbeddedDocuments("Item", updates.map(u => ({ _id: u.target.id, ...u.update })));
    }
    return true;
  }

  /* -------------------------------------------- */

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    // An unlinked token's own art (Multi-Summon creatures) over the prototype's.
    context.tokenArt = (this.actor.isToken ? this.actor.token?.texture?.src : null) || this.actor.prototypeToken?.texture?.src;
    const system = this.actor.system;

    context.actor = this.actor;
    context.system = system;
    context.tab = this.tab;
    context.enrichedBiography = await foundry.applications.ux.TextEditor.implementation.enrichHTML(
      system.details?.biography ?? "", { relativeTo: this.actor, secrets: this.actor.isOwner }
    );
    context.mainTab = this.mainTab;
    context.isGM = game.user.isGM;
    // Attitudes tab (helpers/attitudes.mjs): characters only, GM-only
    // unless the GM shows it to the player.
    context.showAttitudes = this.actor.type === "character" && canSeeAttitudes(this.actor);
    if (this.tab === "attitudes" && !context.showAttitudes) context.tab = this.tab = "main";
    if (context.showAttitudes && context.tab === "attitudes") context.attitudes = attitudeTabContext(this.actor);
    // XP to the next character level, and whether Level Up is ready (helpers/advancement.mjs).
    if (this.actor.type === "character") context.xpProgress = xpProgress(this.actor);

    // Per-document sheet lock (see LOCKABLE_SELECTOR above) — defaults to
    // locked when the flag has never been set, per the user's chosen
    // "per-document memory" behaviour (each Actor/Item remembers its own
    // state, rather than one global client-wide switch).
    context.locked = this.actor.getFlag(game.system.id, "locked") ?? true;

    // Active Effects tab — real core ActiveEffect documents (Actor#effects),
    // not this system's own lightweight condition toggles (see
    // toggleCondition/CONFIG.statusEffects in last-arc-tactics-analogue.mjs).
    // duration.label is a core getter ("1 Round", "Until removed", etc.);
    // isSuppressed covers an effect disabled by its own (unmet) prerequisites
    // (e.g. an unequipped item's transferred effect), shown as its own state
    // distinct from a manually disabled one.
    //
    // A "recurring" effect (poison today; Diseases/spell-DoTs later — see
    // helpers/recurring-effects.mjs) additionally carries the
    // RECURRING_FLAG payload, surfaced here so the template can show a
    // kind badge plus "Trigger Now" (a manual fallback for out-of-combat
    // use — the normal path is automatic, once per the carrier's own
    // combat turn) and "Try to Remove (<Skill> DC ##)" buttons.
    context.effects = this.actor.effects.contents.map(effect => {
      const recurring = effect.flags?.[game.system.id]?.[RECURRING_FLAG] ?? null;
      return {
        id: effect.id,
        name: effect.name,
        img: effect.img,
        disabled: effect.disabled,
        suppressed: effect.isSuppressed,
        durationLabel: effect.duration?.label || game.i18n.localize("LASTARC.EffectNoDuration"),
        sourceName: effect.origin ? (fromUuidSync(effect.origin)?.name ?? "") : "",
        recurring: recurring ? {
          kind: recurring.kind,
          kindLabel: game.i18n.localize(LAST_ARC.recurringEffectKinds?.[recurring.kind] ?? recurring.kind),
          removalSkillLabel: game.i18n.localize(LAST_ARC.skills[recurring.removalSkill]?.label ?? recurring.removalSkill),
          removalDC: recurring.removalDC,
          // Chapter 7's poison-fades-after-2-consecutive-misses rule,
          // generalized (see helpers/recurring-effects.mjs's
          // fadeAfterConsecutiveMisses) — only shown when this recurring
          // effect actually uses that behavior.
          fadeThreshold: recurring.fadeAfterConsecutiveMisses ?? null,
          missStreak: recurring.consecutiveMisses ?? 0
        } : null
      };
    });

    // Currency (GM-configurable — see helpers/currencies.mjs and
    // apps/currency-settings.mjs) is location-scoped, same as items:
    // Personal has its own stash, Off Person's general bucket has its
    // own, and each of Off Person's own sub-dividers has its own too
    // (see the currency row built for each below). currencyRow() builds
    // one location's row of {id, label, abbr, value} — any denomination
    // not yet present at that location (e.g. a brand new currency the GM
    // just added, or one this location has never held) reads as 0 rather
    // than throwing/undefined.
    const currencyDefs = getCurrencyDefinitions();
    const currencyRow = locationId => currencyDefs.map(c => ({
      id: c.id,
      label: c.label,
      abbr: c.abbr,
      value: system.currency?.[locationId]?.[c.id] ?? 0
    }));
    context.personalCurrency = currencyRow(CURRENCY_PERSONAL_KEY);

    // Attributes with localized labels. checkTotal (mod + misc, already
    // computed in LastArcActor#_prepareCharacterData) is the actual bonus
    // rollAttribute applies — distinct from system.attributes[key].total,
    // which is the racially-adjusted ability SCORE used to derive mod,
    // not a roll bonus. The Score column shows the raw base value
    // (system.attributes[key].value) rather than that adjusted total;
    // raceAdjustment/sizeAdjustment (item-race.mjs's adjustments, item-
    // size.mjs's attributeAdjustments) get their own read-only Racial/
    // Size columns instead, so Ability Bonus's math is visible rather
    // than silently folded into a Score you didn't type. A hover
    // tooltip on Score/Ability Bonus still spells the whole sum out
    // whenever either adjustment is nonzero.
    context.attributes = Object.entries(LAST_ARC.attributes).map(([key, labelKey]) => {
      const attr = system.attributes[key];
      const racial = attr.racial ?? 0;
      return {
        key,
        label: game.i18n.localize(labelKey),
        abbr: game.i18n.localize(LAST_ARC.attributeAbbreviations[key]),
        value: attr.value,
        raceAdjustment: attr.raceAdjustment ?? 0,
        sizeAdjustment: attr.sizeAdjustment ?? 0,
        mod: attr.mod,
        misc: attr.misc,
        checkTotal: attr.checkTotal,
        tooltip: racial !== 0
          ? game.i18n.format("LASTARC.AttributeAdjustedScoreHint", {
              base: attr.value,
              racial: racial > 0 ? `+${racial}` : `${racial}`,
              total: attr.total
            })
          : ""
      };
    });

    // Movement (Land/Burrow/Climb/Fly/Swim) — all five live together in
    // the header's Speed resource slot (see .movement-resource in the
    // header-row markup), each its own narrow entry box labelled with a
    // short abbreviation and a full-name tooltip. Climb and Swim's
    // tooltip instead states their quarter/half-speed values: Chapter 13
    // caps an all-out action's climb/swim distance at half speed and a
    // secondary action's at a quarter, so that's worked out here once
    // rather than in the template.
    context.movementTypes = Object.entries(LAST_ARC.movementTypes)
      .map(([key, labelKey]) => {
        const value = system.speed[key];
        const isClimbOrSwim = key === "climb" || key === "swim";
        const label = game.i18n.localize(labelKey);
        return {
          key,
          label,
          abbr: game.i18n.localize(LAST_ARC.movementAbbreviations[key]),
          value,
          tooltip: isClimbOrSwim
            ? game.i18n.format("LASTARC.MovementQuarterHint", {
                half: Math.floor(value / 2),
                quarter: Math.floor(value / 4)
              })
            : label
        };
      });

    // Defences. base is the Score column (everything the Defence Total
    // folds in EXCEPT the misc modifier) — derived here at display time
    // rather than as its own stored/derived-data field, since it's just
    // total minus misc and nothing else reads it.
    // Laid out like the printed sheet: 10 + Lvl + Attr + Class + Tech +
    // Bonus. Anything left over (armour, Break Gauge, beast size) shows
    // as a small "other" figure beside the Bonus input.
    context.defences = Object.entries(LAST_ARC.defences).map(([key, def]) => {
      const d = system.defences[key];
      const attr = d.attrMod ?? 0;
      const cls = d.classBonus ?? 0;
      const misc = d.misc ?? 0;
      const lvl = d.levelBonus ?? 0;
      const tech = d.techBonus ?? 0;
      const sources = d.classSources ?? [];
      const bestBase = Math.max(0, ...sources.map(s => s.base));
      let bestCounted = false;
      const lines = sources.flatMap(s => {
        const out = [];
        if (s.base) {
          const counts = s.base === bestBase && !bestCounted;
          if (counts) bestCounted = true;
          out.push(`${s.name}: ${s.base >= 0 ? "+" : ""}${s.base}${counts ? "" : ` (${game.i18n.localize("LASTARC.DefenceClassNoStack")})`}`);
        }
        if (s.feature) out.push(`${s.name} ${game.i18n.localize("LASTARC.DefenceClassFeatures")}: ${s.feature >= 0 ? "+" : ""}${s.feature}`);
        return out;
      });
      return {
        key,
        label: game.i18n.localize(`${def.label}Short`),
        level: lvl,
        tech,
        other: d.total - 10 - lvl - attr - cls - tech - misc,
        attr,
        attrLabel: game.i18n.localize(LAST_ARC.attributeAbbreviations[def.attribute]),
        classBonus: cls,
        classTooltip: lines.length ? lines.join("\n") : game.i18n.localize("LASTARC.DefenceClassNone"),
        total: d.total,
        misc: d.misc
      };
    });

    // Damage Modifiers (Chapter 11): per-damage-type Immunity/Resistance/
    // Weakness, read directly off system.damageAffinities (no derived
    // math) — see LastArcActor#applyDamage's damageType option.
    context.damageAffinities = Object.entries(LAST_ARC.damageTypes).map(([key, labelKey]) => ({
      key,
      label: game.i18n.localize(labelKey),
      value: system.damageAffinities?.[key] ?? "normal"
    }));

    // Passive Perception (Chapter 5, p.4527): "Passive Perception is
    // (10 + Perception skill total)". Shown ahead of the Senses trait
    // chips on the Main > Core traits panel (see traits-panel.hbs) since
    // it's referenced constantly (Stealth checks, traps, disguises...).
    // An NPC statblock lists its own Passive Perception directly rather
    // than the full skill build behind it (see actor-npc.mjs's own
    // system.npc.passivePerception, entered by hand on the sheet header)
    // — so NPCs show that manual value here instead of re-deriving one
    // that may not match the statblock's printed number.
    context.passivePerception = ["npc", "beast"].includes(this.actor.type)
      ? (system.npc?.passivePerception ?? 10)
      : (10 + (system.skills.perception?.total ?? 0));

    // Skills. Total already folds in every contributor (attribute mod,
    // trained bonus, misc, Break Gauge penalty, Armour Check Penalty,
    // Beast size modifier, Swarm/Pack/Horde bonus) into one number, so
    // there's no separate "Score" column to look mismatched the way
    // Attributes' was — but Stealth's size contribution (target.sizeBonus,
    // see LastArcActor#_prepareCharacterData) is otherwise invisible, so
    // it gets the same kind of hover tooltip whenever it's nonzero.
    context.skills = Object.entries(LAST_ARC.skills).map(([key, skill]) => {
      const sizeBonus = system.skills[key].sizeBonus ?? 0;
      // isClassSkill (LastArcActor#_prepareCharacterData, via
      // helpers/creature-category.mjs#resolveClassSkills) is always true
      // except for a restricted Beast's own class-skill list — the
      // "not a class skill" hint is only ever worth showing then, never
      // hard-disabling the Trained checkbox (see actor.mjs's own comment
      // on why: the GM can still flip it, e.g. as a one-off exception).
      const isClassSkill = system.skills[key].isClassSkill ?? true;
      return {
        key,
        label: game.i18n.localize(skill.label),
        attrAbbr: game.i18n.localize(LAST_ARC.attributeAbbreviations[skill.attribute]),
        trained: system.skills[key].trained,
        misc: system.skills[key].misc,
        total: system.skills[key].total,
        isClassSkill,
        tooltip: !isClassSkill
          ? game.i18n.localize("LASTARC.NotClassSkillHint")
          : (sizeBonus !== 0
            ? game.i18n.format("LASTARC.SkillSizeBonusHint", {
                bonus: sizeBonus > 0 ? `+${sizeBonus}` : `${sizeBonus}`
              })
            : ""),
        // Lore fields / Perform categories added to this actor (Chapter 5).
        hasFields: key in LAST_ARC.skillFields,
        fields: (system.skillFieldTotals ?? []).filter(f => f.skill === key)
      };
    });

    // Weapon Skills (Chapter 5) — distinct from Skills above: "proficient"
    // rather than "trained", and a different penalty/bonus shape.
    context.weaponSkills = Object.entries(LAST_ARC.weaponSkills).map(([key, weaponSkill]) => ({
      key,
      label: game.i18n.localize(weaponSkill.label),
      attrAbbr: game.i18n.localize(LAST_ARC.attributeAbbreviations[weaponSkill.attribute]),
      proficient: system.weaponSkills[key].proficient,
      misc: system.weaponSkills[key].misc,
      total: system.weaponSkills[key].total,
      isClassSkill: system.weaponSkills[key].isClassSkill ?? true
    }));

    // Weapon Category / Armour Category proficiencies (Chapter 7) —
    // "manual" reflects only the hand-set override; "effective" (what
    // actually applies — see LastArcActor#_prepareCharacterData) also
    // counts any matching Technick automatically. The checkbox stays
    // bound to the manual field only, same reasoning as Second Wind's
    // recovery-config inputs above.
    context.weaponCategoryProficiencies = Object.entries(LAST_ARC.weaponCategories).map(([key, label]) => ({
      key,
      label: game.i18n.localize(label),
      manual: system.weaponCategoryProficiencies[key].proficient,
      effective: system.weaponCategoryProficiencies[key].effectiveProficient
    }));
    context.armorProficiencies = ["light", "heavy", "mystic"].map(key => ({
      key,
      label: game.i18n.localize(`LASTARC.ArmourCategory${key.charAt(0).toUpperCase()}${key.slice(1)}`),
      manual: system.armorProficiencies[key].proficient,
      effective: system.armorProficiencies[key].effectiveProficient
    }));

    // Race / Size / Ethos — singleton dropped Items rather than dropdowns
    // (see item-race.mjs/item-size.mjs/item-ethos.mjs and
    // #dropSingletonItem below). At most one of each ever lives on this
    // actor, so these are null or a single Item, not arrays.
    // Language/Sense/Immunity/Resistance/Weakness are the shared "trait"
    // type instead, filtered by system.category — any number of each can
    // be dropped on.
    context.raceItem = this.actor.items.find(i => i.type === "race") ?? null;
    context.sizeItem = this.actor.items.find(i => i.type === "size") ?? null;
    context.ethosItem = this.actor.items.find(i => i.type === "ethos") ?? null;

    const traitsByCategory = category => this.actor.items.filter(i => i.type === "trait" && i.system.category === category);
    context.languageTraits = traitsByCategory("language");
    context.senseTraits = traitsByCategory("sense");
    context.immunityTraits = traitsByCategory("immunity");
    context.resistanceTraits = traitsByCategory("resistance");
    context.weaknessTraits = traitsByCategory("weakness");

    // Classes sub-tab: Class and Advanced Class are NOT singletons — the
    // system expects multiclassing, so this actor may carry any number
    // of each, one entry per class taken (each leveled independently via
    // its own system.level — see item-class.mjs and LastArcActor#
    // _prepareCharacterData, which sums these into total character level).
    context.classItems = this.actor.items.filter(i => i.type === "class" || i.type === "advancedClass");
    // Class features with a Use button (helpers/class-feature-actions.mjs).
    context.classFeatureActions = classFeatureActions(this.actor);
    context.itemTypeLabels = {
      class: game.i18n.localize("TYPES.Item.class"),
      advancedClass: game.i18n.localize("TYPES.Item.advancedClass")
    };

    // Talents (Chapter 3/12) — picked from any class's Talent Trees,
    // dropped directly onto the character same as a Technick; not tied
    // to a specific Class item via any relationship field, but grouped
    // here for display by each talent's own free-text talentTree (see
    // item-talent.mjs) so the Classes sub-tab reads as an actual set of
    // trees rather than one flat pile. A blank talentTree groups under
    // "Other" rather than being dropped. Order of trees follows first-
    // seen order among this actor's own talents (no fixed tree list
    // exists yet — see item-talent.mjs's header comment) with "Other"
    // always sorted last.
    context.talentItems = this.actor.items.filter(i => i.type === "talent");
    context.talentTrees = (() => {
      const groups = new Map();
      for (const item of context.talentItems) {
        const tree = item.system.talentTree?.trim() || game.i18n.localize("LASTARC.TalentTreeOther");
        if (!groups.has(tree)) groups.set(tree, []);
        groups.get(tree).push(item);
      }
      const other = game.i18n.localize("LASTARC.TalentTreeOther");
      const bySortLocal = (a, b) => (a.sort ?? 0) - (b.sort ?? 0);
      // Talents with a Use button carry their uses left (helpers/talents.mjs).
      const row = (item) => ({ id: item.id, img: item.img, name: item.name, system: item.system, use: usableTalentInfo(this.actor, item.name) });
      return Array.from(groups.entries())
        .sort(([a], [b]) => (a === other) - (b === other))
        .map(([tree, items]) => ({ tree, items: items.sort(bySortLocal).map(row) }));
    })();
    context.talentPicksAvailable = system.talentPicksAvailable ?? 0;
    context.talentPicksUsed = system.talentPicksUsed ?? 0;
    context.talentPicksRemaining = system.talentPicksRemaining ?? 0;

    // A character sees only the High Arcana it has learned (helpers/high-arcana.mjs).
    const learnedArcana = learnedHighArcana(this.actor);
    context.highArcanaOptions = Object.entries(LAST_ARC.highArcana).filter(([key]) => learnedArcana.includes(key)).map(([key, h]) => ({
      key, abbr: h.abbr, label: game.i18n.localize(h.label)
    }));

    // Items grouped by type, for the Personal Divider view. Items stored
    // inside a Bag (system.containerId set) are left out of their normal
    // section entirely — they're shown nested under their Bag in the
    // Bags section below instead (Chapter 10). "Personal" is the fixed
    // default Divider (dividerId ""); anything filed under a different
    // Divider ("Off Person" or a custom one) shows in the flat Divider
    // view instead — see below.
    const inPersonal = i => !i.system.containerId && (i.system.dividerId || "") === "";
    // Every list the Combat/Magick/Performances/Technicks/Gear tabs
    // render with a `data-sortable` marker (see #trySortItem) is ordered
    // by this — Foundry's own core `sort` field on each Item, the same
    // one the sidebar directories use, rather than raw creation order.
    const bySort = (a, b) => (a.sort ?? 0) - (b.sort ?? 0);
    context.weapons = this.actor.items.filter(i => i.type === "weapon" && inPersonal(i)).sort(bySort);
    context.armors = this.actor.items.filter(i => i.type === "armor" && inPersonal(i)).sort(bySort);
    // Parry (Sabreur) and Shield Bash buttons on the weapon and shield rows.
    context.canParry = hasFeature(this.actor, "Parry");
    context.canShieldBash = hasFeature(this.actor, "Shield Bash");
    context.gear = this.actor.items.filter(i => i.type === "gear" && inPersonal(i)).sort(bySort);
    context.instruments = this.actor.items.filter(i => i.type === "instrument" && inPersonal(i)).sort(bySort);
    context.accessories = this.actor.items.filter(i => i.type === "accessory" && inPersonal(i)).sort(bySort);
    context.prosthetics = this.actor.items.filter(i => i.type === "prosthetic" && inPersonal(i)).sort(bySort);
    context.ammunition = this.actor.items.filter(i => i.type === "ammunition" && inPersonal(i)).sort(bySort);
    context.materials = this.actor.items.filter(i => i.type === "material" && inPersonal(i)).sort(bySort);
    context.spells = this.actor.items.filter(i => i.type === "spell").sort(bySort);
    context.performances = this.actor.items.filter(i => i.type === "performance").sort(bySort);
    context.performMethodLabels = Object.fromEntries(
      Object.entries(LAST_ARC.performMethods).map(([key, m]) => [key, game.i18n.localize(m.label)])
    );
    context.technicks = this.actor.items.filter(i => i.type === "technick").sort(bySort);

    // Chapter 17 optional rules. A section still shows while its rule is
    // off if the actor already has something in it, so nothing vanishes
    // from the sheet when a GM turns a rule off.
    const level = system.details?.level ?? 1;
    context.lastResorts = this.actor.items.filter(i => i.type === "lastResort").sort(bySort).map(item => ({
      id: item.id,
      img: item.img,
      name: item.name,
      talentTree: item.system.talentTree,
      formula: lastResortFormula(item, level)
    }));
    context.lastResortsEnabled = optionalRuleEnabled("lastResorts");
    context.showLastResorts = context.lastResortsEnabled || context.lastResorts.length > 0;
    context.lastResortLimit = maxLastResorts(level);
    context.lastResortUsedToday = !!this.actor.getFlag(game.system.id, LAST_RESORT_USED_FLAG);
    context.starSignItem = this.actor.items.find(i => i.type === "starSign") ?? null;
    context.afflictionItem = this.actor.items.find(i => i.type === "affliction") ?? null;
    context.showStarSign = optionalRuleEnabled("zodiac") || !!context.starSignItem;
    // Header badge left of the name: only while the Zodiac optional rule is on and a sign is set.
    context.showZodiacBadge = optionalRuleEnabled("zodiac") && !!context.starSignItem;
    context.aetheryteEnabled = optionalRuleEnabled("aetheryteShards");

    // Bags (Chapter 10 container system) — each bag's own contents list
    // is already computed in LastArcItem#prepareDerivedData. containerOptions
    // is the shared "which bag is this in?" dropdown list used by every
    // other physical-item section via the item-container-select partial —
    // every Bag regardless of Divider, since moving an item into a Bag
    // that's filed elsewhere is how it travels there (see LastArcItem#setContainer).
    context.bags = this.actor.items.filter(i => i.type === "bag" && (i.system.dividerId || "") === "").sort(bySort);
    context.containerOptions = this.actor.items.filter(i => i.type === "bag").map(b => ({ id: b.id, name: b.name }));
    // The label shows the creature's overall encumbrance (Bulk, heavy
    // armour and the Encumbered status together, helpers/encumbrance.mjs).
    context.bulkCarried = { ...system.bulkCarried, state: system.encumbrance?.state ?? system.bulkCarried?.state };

    // Inventory: the Inventory tab has two fixed top-level locations,
    // Personal (above) and Off Person — items filed under Off Person
    // don't count toward carried Bulk and can't be equipped (they're
    // not on the character's body). realDividers is the list of
    // player-created sub-groupings *within* Off Person (e.g. "Camp"),
    // each rendered as its own block below (dividerGroups) — filing an
    // item into one of these, or into Personal/Off Person generally, is
    // drag-and-drop only now (see _onDropItem); there's no longer a
    // dropdown alternative.
    // Defensive: an actor saved by an earlier build of this system could
    // still have a stray sub-grouping literally named/ided "off-person"
    // (that used to be a separate top-level tab). Filter it out so it
    // doesn't render as a duplicate "Off Person" block — its items still
    // show up fine in the general bucket either way, since their own
    // dividerId already reads as OFF_PERSON_DIVIDER_ID regardless of
    // whether this stray array entry exists.
    const realDividers = system.dividers.filter(d => d.id !== OFF_PERSON_DIVIDER_ID);
    context.inventoryDivider = this.inventoryDivider;

    if (this.inventoryDivider !== "") {
      // Off Person's own flat, type-agnostic contents — "should support
      // all items but just in general houses them", unlike Personal's
      // type-divided sections above. Split into the general/unsorted
      // bucket (dividerId exactly OFF_PERSON_DIVIDER_ID) plus one block
      // per player-created sub-grouping, each separated by a horizontal
      // rule in the template. Bags get their own nested-contents
      // rendering, same as in Personal; everything else is one generic
      // list per bucket.
      const bagsIn = id => this.actor.items.filter(i => i.type === "bag" && (i.system.dividerId || "") === id).sort(bySort);
      const itemsIn = id => this.actor.items
        .filter(i => PHYSICAL_TYPES.includes(i.type) && i.type !== "bag" && !i.system.containerId && (i.system.dividerId || "") === id)
        .sort(bySort)
        .map(item => ({ item, typeLabel: game.i18n.localize(`TYPES.Item.${item.type}`) }));

      context.offPersonBags = bagsIn(OFF_PERSON_DIVIDER_ID);
      context.offPersonItems = itemsIn(OFF_PERSON_DIVIDER_ID);
      context.offPersonCurrency = currencyRow(OFF_PERSON_DIVIDER_ID);
      context.dividerGroups = realDividers.map(d => ({
        id: d.id,
        label: d.label,
        bags: bagsIn(d.id),
        items: itemsIn(d.id),
        currency: currencyRow(d.id)
      }));
    }

    // Combat Actions (Chapter 10) — dragged/added onto the actor, grouped
    // by category so Primary/Secondary/Minor/All-Out/Reaction are easy
    // to tell apart at a glance.
    const allActions = this.actor.items.filter(i => i.type === "action");
    context.actionsByCategory = Object.keys(LAST_ARC.actionCategories).map(key => ({
      key,
      label: game.i18n.localize(LAST_ARC.actionCategories[key]),
      items: allActions.filter(a => a.system.category === key).sort(bySort)
    })).filter(group => group.items.length > 0);
    context.hasActions = allActions.length > 0;

    // Action economy slot state, for the tracker UI
    context.actionEconomy = system.actionEconomy;

    // Second Wind / Rest & Recovery (Chapter 10) — remaining-use counts
    // for the recovery panel UI.
    context.secondWind = {
      ...system.secondWind,
      // maxPerDayTotal already folds in owned "Extra Second Wind"
      // technicks (see LastArcActor#_prepareCharacterData) on top of the
      // manual maxPerDay base.
      dailyRemaining: Math.max(0, system.secondWind.maxPerDayTotal - system.secondWind.usedToday),
      canUse: system.resources.hp.value <= Math.floor(system.resources.hp.max / 2)
    };

    // Hero Points (Chapter 10, p.171) — maxPerDay/remaining are already
    // fully derived in LastArcActor#_prepareCharacterData.
    context.heroPoints = { ...system.heroPoints };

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

    // Summoning panel (Summon Elemental / Summon Aeon — see
    // helpers/summoning.mjs): null, and hidden, for anyone who can't
    // summon and has nothing summoned.
    context.summoning = getSummoningContext(this.actor);
    // Beast Shape panel (helpers/shapeshift.mjs), likewise.
    context.shapeshift = getShapeContext(this.actor);

    const bt = system.breakThreshold;
    const sgn = n => `${n >= 0 ? "+" : ""}${n}`;
    context.breakThresholdTooltip = [
      `${game.i18n.localize("LASTARC.DefenceFortitudeShort")}: ${system.defences.fortitude.total}`,
      `${game.i18n.localize("LASTARC.DefenceColTech")}: ${sgn(bt.techBonus ?? 0)}`,
      `${game.i18n.localize("LASTARC.Size")}: ${sgn(bt.sizeBonus ?? 0)}`,
      `${game.i18n.localize("LASTARC.DefenceColBonus")}: ${sgn(bt.misc ?? 0)}`
    ].join("\n");

    // Break Gauge track (6 steps, 0 = Normal ... 5 = Broken)
    context.breakGaugeSteps = LAST_ARC.breakGauge.map((step, index) => ({
      index,
      label: game.i18n.localize(step.label),
      penalty: step.penalty,
      broken: !!step.broken,
      active: index === system.breakGauge.value,
      filled: index <= system.breakGauge.value
    }));
    // Recovery action progress (Chapter 10): "2/3" while one is underway.
    const recoveryRequired = hasFeature(this.actor, "Shake it Off") ? 2 : 3;
    const recoveryCount = this.actor.getFlag(game.system.id, "recoveryProgress")?.count ?? 0;
    context.recovery = {
      available: system.breakGauge.value > 0,
      label: recoveryCount ? `${recoveryCount}/${recoveryRequired}` : "",
      hint: game.i18n.format("LASTARC.RecoveryHint", { required: recoveryRequired })
    };

    // Status Immunities (Chapter 16 statblock line, e.g. "Immunity
    // Paralysis, Poison") — meaningful on all 3 actor types (schema.
    // statusImmunities lives at the base actor-character.mjs level), so
    // this is built unconditionally rather than only for "beast", and
    // rendered on the Effects tab of all 3 sheets, matching where
    // Damage Affinities already lives.
    context.statusImmunityList = LAST_ARC.statusImmunityIds.map(id => ({
      id,
      label: game.i18n.localize(LAST_ARC.statusImmunityLabels[id] ?? id),
      active: system.statusImmunities?.[id] ?? false
    }));

    // Bestiary (Chapter 16) — only meaningful for a "beast" actor, but
    // built here (base class) rather than overridden on the beast sheet
    // subclass, matching this system's existing pattern of keeping every
    // context/derived-data addition centralized rather than duplicated
    // per sheet subclass. Temperament, Creature Category, Additional
    // Traits, Natural Attacks, and Natural Armour are all their own
    // droppable Item types now (see data/item-temperament.mjs etc.) —
    // this just lists what's actually on the actor for the template to
    // render, the same way classItems/technicks/spells above do for
    // their own item types.
    if (this.actor.type === "beast") {
      context.temperamentItem = this.actor.items.find(i => i.type === "temperament") ?? null;
      context.naturalArmorItem = this.actor.items.find(i => i.type === "naturalArmor") ?? null;
      context.creatureCategoryItem = this.actor.items.find(i => i.type === "creatureCategory") ?? null;
      context.additionalTraitItems = this.actor.items.filter(i => i.type === "additionalTrait");
      context.naturalAttackItems = this.actor.items.filter(i => i.type === "naturalAttack").sort(bySort);
      context.temperamentOptions = Object.entries(LAST_ARC.temperaments).map(([key, label]) => ({ key, label }));
      context.additionalTraitLabelLookup = LAST_ARC.additionalTraits;
      context.temperamentFallbackOptions = ["aggressive", "territorial", "defensive", "timid"].map(key => ({
        key, label: LAST_ARC.temperaments[key]
      }));
      context.additionalTraitOptions = Object.entries(LAST_ARC.additionalTraits).map(([key, label]) => ({ key, label }));
      context.naturalAttackTypeOptions = Object.entries(LAST_ARC.naturalAttackTypes).map(([key, label]) => ({ key, label }));
      context.naturalAttackAttributeOptions = ["str", "agi", "vit", "mnd", "chr"].map(key => ({
        key,
        label: game.i18n.localize(LAST_ARC.attributeAbbreviations[key])
      }));
      context.swarmTier = system.swarmTier ?? 0;
    }

    return context;
  }

  /**
   * Wire up plain (non-form-bound) <select> dropdowns nested inside the
   * actor's item lists — these write directly to the specific embedded
   * Item they belong to, since they aren't part of the actor-level form
   * submission this sheet's _processSubmitData handles below.
   *
   * - .ammo-select: persists whichever Ammunition a weapon's per-shot/
   *   reload dropdown currently has picked, so it stays selected across
   *   the sheet's next re-render instead of visually snapping back to
   *   the dropdown's first option (e.g. immediately after firing a shot).
   * - .container-select: moves an item into the chosen Bag (or out of
   *   any Bag, for the blank option) — Chapter 10's container system,
   *   via LastArcItem#setContainer, which also enforces the bag's own
   *   Bulk capacity.
   * - .class-level-input: persists a class-type item's own `level` field
   *   from the Classes sub-tab's row (not part of the actor-level form —
   *   it belongs to the embedded Class/Advanced Class item, same reason
   *   as the two selects above).
   *
   * (Moving an item to Personal/Off Person/a sub-grouping used to have
   * its own .divider-select dropdown here too, alongside drag-and-drop —
   * removed now that drag-and-drop (see #dragDrop/_onDropItem) is fully
   * working, per the standing plan to drop the fallback once it was.
   * Renaming a Divider is handled by the renameDivider action below via
   * a dialog prompt, not a listener here.)
   * @override
   */
  _onRender(context, options) {
    super._onRender(context, options);

    if (context.attitudes) activateAttitudeTab(this, this.element);

    // Skill field rows (Lore fields / Perform categories) save through
    // their own handler: system.skillFields is an array, which a plain
    // form field name can't update one entry of safely.
    for (const input of this.element.querySelectorAll("[data-skill-field-index]")) {
      input.addEventListener("change", (event) => {
        event.stopPropagation();
        const index = Number(input.dataset.skillFieldIndex);
        const fields = foundry.utils.deepClone(this.actor.system.toObject().skillFields ?? []);
        if (!fields[index]) return;
        if (input.dataset.skillFieldProp === "trained") fields[index].trained = input.checked;
        else fields[index].misc = Number(input.value) || 0;
        this.actor.update({ "system.skillFields": fields });
      });
    }

    // Inherited by NPC/Beast sheets too (both extend this class), so this
    // one call covers all three — see helpers/sheet-theme.mjs.
    applySheetTheme(this.element);

    this.#dragDrop.forEach(d => d.bind(this.element));

    // Sheet lock (see LOCKABLE_SELECTOR/context.locked above): the template
    // itself renders every field the same way regardless of lock state —
    // this is what actually flattens "build/config" fields into read-only
    // text once rendered, keeping the huge per-tab field list out of the
    // .hbs files themselves. readOnly still lets a value be selected/
    // copied but blocks typing; <select> has no readonly equivalent so it
    // gets disabled instead. The visible "flattened, no border" look is
    // driven by the .sheet-locked class in last-arc.css.
    const form = this.element.querySelector("form.last-arc-character");
    if (form) {
      form.classList.toggle("sheet-locked", context.locked);
      if (context.locked) {
        for (const el of form.querySelectorAll(LastArcCharacterSheet.LOCKABLE_SELECTOR)) {
          if (el.tagName === "SELECT") el.disabled = true;
          else el.readOnly = true;
        }
      }
    }

    for (const select of this.element.querySelectorAll(".ammo-select")) {
      select.addEventListener("change", () => {
        const itemId = select.dataset.itemId;
        this.actor.items.get(itemId)?.update({ "system.selectedAmmoUuid": select.value });
      });
    }

    for (const select of this.element.querySelectorAll(".container-select")) {
      select.addEventListener("change", () => {
        const itemId = select.dataset.itemId;
        this.actor.items.get(itemId)?.setContainer(select.value || null);
      });
    }

    for (const input of this.element.querySelectorAll(".class-level-input")) {
      input.addEventListener("change", () => {
        const itemId = input.dataset.itemId;
        const level = Math.max(1, Math.round(Number(input.value)) || 1);
        this.actor.items.get(itemId)?.update({ "system.level": level });
      });
    }


    // Purely visual feedback for dragging a same-actor item onto the
    // Personal/Off Person tab pill (see _onDropItem) — highlights the
    // pill while a drag is lined up over it, so it's clear that's a
    // valid, distinct drop target rather than just part of the tab bar.
    for (const pill of this.element.querySelectorAll(".divider-tab-wrap")) {
      pill.addEventListener("dragenter", () => pill.classList.add("drop-hover"));
      pill.addEventListener("dragleave", () => pill.classList.remove("drop-hover"));
    }

    // Purely visual feedback for the drag-to-reorder feature (see
    // #trySortItem): while a drag is lined up over another row in one of
    // the marked lists, show a line above or below that row for whichever
    // side of it the cursor is currently on, so it's clear where the
    // dragged item will land before the drop actually happens. Cleared on
    // dragleave (the drag lined up over something else, or left the
    // list) and on drop (the drag is over, whichever way it resolved).
    for (const list of this.element.querySelectorAll('.item-list[data-sortable="true"]')) {
      const clearIndicators = () => {
        for (const row of list.querySelectorAll(".sort-drop-before, .sort-drop-after")) {
          row.classList.remove("sort-drop-before", "sort-drop-after");
        }
      };
      list.addEventListener("dragover", event => {
        const row = event.target.closest("li[data-item-id]");
        if (!row || !list.contains(row)) return;
        const rect = row.getBoundingClientRect();
        const before = (event.clientY - rect.top) < (rect.height / 2);
        clearIndicators();
        row.classList.add(before ? "sort-drop-before" : "sort-drop-after");
      });
      list.addEventListener("dragleave", event => {
        if (!list.contains(event.relatedTarget)) clearIndicators();
      });
      list.addEventListener("drop", clearIndicators);
    }
  }

  /**
   * Handle an Item document dropped onto the sheet.
   *
   * - **Already on this actor, Inventory tab open**: re-files it under
   *   the drop's target location. Personal and Off Person are two
   *   separate tab *views* on the same actor — only one is ever visible
   *   at a time — so a same-actor drag between them can't be expressed
   *   as "drop it anywhere while the destination tab is open" the way a
   *   drop from elsewhere can: you'd have to see an item that's on the
   *   hidden tab to drag it. The one thing that stays visible and
   *   clickable no matter which tab is active is the Personal/Off Person
   *   tab-pill pair itself, so dropping directly on one of those pills
   *   (".divider-tab-wrap", checked via the drop event's own target)
   *   names the destination explicitly; dropping anywhere else on the
   *   sheet re-files it under whichever tab is currently showing, same
   *   as a drop from elsewhere. Never falls through to the default
   *   (super) handling for this case, so there's exactly one outcome and
   *   no risk of also triggering its own create-as-fallback behaviour
   *   alongside this.
   * - **Already on this actor, elsewhere (or not a physical item)**:
   *   unchanged default reorder-in-place.
   * - **From a different Actor's sheet** (trading between characters):
   *   rather than leaving a duplicate behind on the giving character
   *   (the base implementation's default), this moves it — deletes the
   *   original there and creates a fresh copy here — after a
   *   confirmation prompt, so a stray drag can't hand away gear by
   *   accident. Requires permission to edit both actors; Foundry's own
   *   permission checks on the create/delete calls enforce that, and a
   *   failure is reported rather than left to fail silently.
   * - **From a compendium or the Items sidebar**: default creation,
   *   landing in whichever Gear location is currently showing (a drop
   *   while the Off Person tab is open shouldn't silently land in
   *   Personal).
   * @override
   */
  async _onDropItem(event, item) {
    // Race/Class/Advanced Class/Size/Ethos are singletons — at most one of
    // each may ever sit on an actor at a time (Language/Sense/Immunity/
    // Resistance/Weakness are the "trait" type instead, and stack freely,
    // so they're excluded here and just fall through to the default
    // create/reorder/trade handling below like any other Item).
    if (LastArcCharacterSheet.SINGLETON_TYPES.includes(item.type)) {
      return this.#dropSingletonItem(item);
    }

    const wasAlreadyOurs = item.actor?.id === this.actor.id;
    // Weapons/Armor/Ammunition moved to the Combat tab (see that tab's
    // own item-section markup), but the Personal/Off Person divider
    // pills only ever showed on this one — a drop landing on Combat
    // just falls through to the default creation below (new items
    // default to the Personal divider already), same as any other tab
    // that isn't Gear.
    const onGearTab = this.tab === "gear";

    // A drop landing directly on the Personal/Off Person tab pill names
    // its destination explicitly, overriding whichever tab happens to be
    // showing right now — see the doc comment above for why that's the
    // only way to express a same-actor move between them.
    const tabPill = event.target?.closest?.(".divider-tab-wrap");
    const targetDivider = tabPill ? (tabPill.dataset.divider ?? "") : this.inventoryDivider;

    if (wasAlreadyOurs) {
      if (onGearTab && PHYSICAL_TYPES.includes(item.type)) {
        await item.setDivider(targetDivider);
        return item;
      }
      return super._onDropItem(event, item);
    }

    // Cross-actor: hand it over instead of duplicating it.
    if (item.actor) {
      const created = await this.#receiveItem(item);
      if (created && onGearTab && PHYSICAL_TYPES.includes(created.type)) {
        await created.setDivider(targetDivider);
      }
      return created;
    }

    // Plain compendium/world Item: fall back to the default creation.
    const created = await super._onDropItem(event, item);
    if (created && onGearTab && PHYSICAL_TYPES.includes(created.type)) {
      await created.setDivider(targetDivider);
    }
    return created;
  }

  /**
   * Move an Item from another Actor onto this one: confirm with the
   * user first, then delete the original and create a fresh copy here
   * (rather than leaving a duplicate behind), landing in Personal with
   * its containerId cleared — whatever bag or divider it was in on the
   * other character doesn't carry over. Returns the new Item, or null
   * if the user cancelled or the move failed (e.g. a permissions
   * error deleting the original, reported via a notification).
   * @param {Item} item  The Item document, still owned by its source actor.
   * @returns {Promise<Item|null>}
   */
  async #receiveItem(item) {
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("LASTARC.TradeConfirmTitle") },
      content: `<p>${game.i18n.format("LASTARC.TradeConfirmContent", {
        item: item.name, from: item.actor.name, to: this.actor.name
      })}</p>`
    }).catch(() => false);
    if (!confirmed) return null;

    // Capture the data before deleting, rather than after, so nothing
    // depends on the state of an already-deleted document.
    const itemData = item.toObject();
    delete itemData._id;
    itemData.system ??= {};
    itemData.system.containerId = "";
    itemData.system.dividerId = "";

    try {
      await item.delete();
    } catch (err) {
      console.error("Last Arc | Trade FAILED (couldn't remove item from giving character):", err);
      ui.notifications?.error(game.i18n.format("LASTARC.TradeNoPermission", { name: item.actor.name }));
      return null;
    }

    const [created] = await this.actor.createEmbeddedDocuments("Item", [itemData]);
    return created ?? null;
  }

  /**
   * Drop-replace handling for the singleton item types (Race/Class/
   * Advanced Class/Size/Ethos — see SINGLETON_TYPES): deletes whichever
   * item of that same type is already on this actor (if any, and if it
   * isn't the dropped item itself), then either leaves the dropped item
   * in place (already this actor's own, nothing to replace) or creates a
   * fresh embedded copy (dropped from elsewhere — a compendium, another
   * actor, the Items sidebar). Cross-actor drops are NOT offered the
   * trade-confirmation dialog #receiveItem gives ordinary items — a
   * Race/Class/etc. item is just flavour/config data, not a possession
   * worth guarding against an accidental drag.
   * @param {Item} item  The dropped Item document.
   * @returns {Promise<Item|null>}
   */
  async #dropSingletonItem(item) {
    const type = item.type;
    const wasAlreadyOurs = item.actor?.id === this.actor.id;

    const existing = this.actor.items.filter(i => i.type === type && i.id !== item.id);
    if (existing.length) {
      await this.actor.deleteEmbeddedDocuments("Item", existing.map(i => i.id));
    }

    if (wasAlreadyOurs) return item;

    const itemData = item.toObject();
    delete itemData._id;
    const [created] = await this.actor.createEmbeddedDocuments("Item", [itemData]);
    return created ?? null;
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

  static #onChangeMainTab(event, target) {
    this.mainTab = target.dataset.mainTab;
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

  /**
   * Add the Nonheroic class (Chapter 15, p.249). Copies the world's own
   * "Nonheroic" class item when there is one (it carries the Starting
   * Technicks feature); otherwise builds it from LAST_ARC.nonheroicClass.
   */
  static async #onCreateNonheroicClass() {
    const n = LAST_ARC.nonheroicClass;
    const world = game.items.find(i => i.type === "class" && i.system.nonheroic);
    let data;
    if (world) {
      data = world.toObject();
      delete data._id; delete data.folder; delete data.sort; delete data.ownership;
      data.system.level = 1;
    } else {
      data = {
        name: n.name,
        type: "class",
        system: {
          description: `<p>${game.i18n.localize("LASTARC.NonheroicDescription")}</p>`
            + `<p><strong>${game.i18n.localize("LASTARC.ClassSkills")}</strong> (${game.i18n.format("LASTARC.TrainedInPlusInt", { count: n.trainedSkills })}): ${n.classSkills}.</p>`
            + `<p><strong>${game.i18n.localize("LASTARC.StartingTechnicks")}</strong>: ${game.i18n.format("LASTARC.NonheroicStartingTechnicks", { list: n.startingTechnicks.join(", ") })}</p>`
            + `<p><em>Rules Cyclopedia, p.${n.page}.</em></p>`,
          level: 1,
          nonheroic: true,
          hitDie: n.hitDie,
          manaDie: n.manaDie,
          initiativeDie: n.initiativeDie,
          defenceBonus: n.defenceBonus,
          trainedSkills: n.trainedSkills
        }
      };
    }
    await Item.create(data, { parent: this.actor });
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
    const li = target.closest("[data-item-id]");
    const itemId = li?.dataset.itemId;
    // Read whatever's currently picked in this weapon's per-shot ammo
    // dropdown (bows), if it has one — nothing persists this selection,
    // it's just read fresh at the moment of firing.
    const ammoUuid = li?.querySelector(".ammo-select")?.value || null;
    // Shift-click skips the Roll Options dialog.
    this.actor.items.get(itemId)?.rollAttack(ammoUuid, { skipDialog: event.shiftKey });
  }

  static #onItemParry(event, target) {
    const item = this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    if (item) rollParry(item);
  }

  static #onItemShieldBash(event, target) {
    const item = this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    if (item) rollShieldBash(item);
  }

  static #onItemRollDamage(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.rollDamage();
  }

  static #onWeaponLoadAmmo(event, target) {
    const li = target.closest("[data-item-id]");
    const itemId = li?.dataset.itemId;
    const ammoUuid = li?.querySelector(".ammo-select")?.value;
    if (!ammoUuid) return;
    this.actor.items.get(itemId)?.loadAmmo(ammoUuid);
  }

  static #onWeaponUnloadAmmo(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.unloadAmmo();
  }

  static #onItemTakeOut(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.setContainer(null);
  }

  static #onSwitchDivider(event, target) {
    this.inventoryDivider = target.dataset.divider ?? "";
    this.render();
  }

  static async #onAddDivider() {
    await this.actor.addDivider();
  }

  /**
   * Rename a Divider via a small dialog prompt, rather than an
   * always-editable inline text field (which was fiddly to click
   * precisely inside a flex row).
   */
  static async #onRenameDivider(event, target) {
    const dividerId = target.dataset.dividerId;
    if (!dividerId) return;
    const currentLabel = target.dataset.dividerLabel ?? "";
    // Escape by hand rather than relying on foundry.utils.escapeHTML,
    // which isn't confirmed present across all supported Foundry
    // builds — a missing/renamed util here would otherwise throw and
    // silently kill the whole rename before the dialog even opens.
    const safeLabel = currentLabel
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    let result;
    try {
      result = await foundry.applications.api.DialogV2.prompt({
        window: { title: game.i18n.localize("LASTARC.RenameDividerTitle") },
        content: `<input type="text" name="label" value="${safeLabel}" autofocus>`,
        // Explicit, rather than relying on prompt()'s default form-data
        // auto-extraction — that was observed to resolve to the button's
        // own id ("ok") instead of the input's value in practice.
        ok: {
          label: game.i18n.localize("LASTARC.Confirm"),
          callback: (evt, button) => button.form.elements.label.value
        }
      });
    } catch (err) {
      // A rejection here just means the dialog was dismissed/cancelled.
      return;
    }
    if (!result) return;

    const newLabel = (typeof result === "string" ? result : result.label ?? "").trim();
    if (!newLabel || newLabel === currentLabel) return;
    await this.actor.renameDivider(dividerId, newLabel);
  }

  static async #onDeleteDivider(event, target) {
    const dividerId = target.dataset.dividerId;
    if (!dividerId) return;
    await this.actor.deleteDivider(dividerId);
  }

  static #onItemRollCast(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.rollCast({ skipDialog: event.shiftKey });
  }

  static #onItemRollPerform(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.rollPerform({ skipDialog: event.shiftKey });
  }

  static #onItemPlaceTemplate(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.placeTemplate();
  }

  static #onItemApplyToWeapon(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.promptApplyToWeapon();
  }

  static #onItemApplyPoison(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.applyPoison();
  }

  /**
   * Create a new, blank ActiveEffect on this actor (Foundry's real core
   * document, not this system's own condition toggles — see the Active
   * Effects tab). Opens straight into the core ActiveEffectConfig sheet
   * so the GM fills in its name/icon/duration/changes there — same
   * "create, then open it to fill in" flow as itemCreate/#onItemEdit.
   */
  static async #onEffectCreate() {
    const [effect] = await this.actor.createEmbeddedDocuments("ActiveEffect", [{
      name: game.i18n.localize("LASTARC.NewEffectName"),
      img: "icons/svg/aura.svg",
      disabled: false
    }]);
    effect?.sheet.render(true);
  }

  static #onEffectEdit(event, target) {
    const effectId = target.closest("[data-effect-id]")?.dataset.effectId;
    this.actor.effects.get(effectId)?.sheet.render(true);
  }

  static async #onEffectDelete(event, target) {
    const effectId = target.closest("[data-effect-id]")?.dataset.effectId;
    await this.actor.effects.get(effectId)?.delete();
  }

  static async #onEffectToggleDisabled(event, target) {
    const effectId = target.closest("[data-effect-id]")?.dataset.effectId;
    const effect = this.actor.effects.get(effectId);
    if (!effect) return;
    await effect.update({ disabled: !effect.disabled });
  }

  /**
   * Manually fire a recurring effect's attack roll right now (see
   * helpers/recurring-effects.mjs and dice.mjs's triggerRecurringEffect)
   * — a fallback for out-of-combat use; the normal path is automatic,
   * once per the carrier's own combat turn (see the updateCombat hook
   * in last-arc-tactics-analogue.mjs).
   */
  static async #onEffectTriggerRecurring(event, target) {
    const effectId = target.closest("[data-effect-id]")?.dataset.effectId;
    const effect = this.actor.effects.get(effectId);
    if (!effect) return;
    await triggerRecurringEffect(effect);
  }

  /**
   * Attempt to remove a recurring effect via its own removal skill check
   * (Medicine, for poison) against its removalDC — see dice.mjs's
   * tryRemoveRecurringEffect, which posts the roll to chat and deletes
   * the effect on a success.
   */
  static async #onEffectTryRemove(event, target) {
    const effectId = target.closest("[data-effect-id]")?.dataset.effectId;
    if (!effectId) return;
    await tryRemoveRecurringEffect(this.actor, effectId);
  }

  static #onItemRollUse(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.rollUse();
  }

  /** Use a class feature (Hunter's Mark, Faith's Armour...). */
  static #onUseClassFeature(event, target) {
    const name = target.closest("[data-feature]")?.dataset.feature;
    if (name) useClassFeature(this.actor, name);
  }

  /** Infuse an Aetheryte Shard into one of this actor's items (Chapter 17). */
  static #onItemInfuseShard(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.infuse();
  }

  /** Study a Relic to learn its Last Resort (Chapter 17). */
  static #onItemStudyRelic(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.study();
  }

  /** Roll one Lore field / Perform category. */
  static #onRollSkillField(event, target) {
    this.actor.rollSkillField(Number(target.dataset.index));
  }

  /**
   * Add a Lore field / Perform category: one of the book's (Chapter 5),
   * or a custom name for a field the GM allows.
   */
  static async #onAddSkillField(event, target) {
    const skill = target.dataset.key;
    const presets = LAST_ARC.skillFields[skill] ?? {};
    const have = new Set((this.actor.system.skillFields ?? []).filter(f => f.skill === skill).map(f => f.field));
    const options = Object.entries(presets).filter(([k]) => !have.has(k))
      .map(([k, label]) => `<option value="${k}">${label}</option>`).join("");
    let field;
    try {
      field = await foundry.applications.api.DialogV2.prompt({
        window: { title: game.i18n.localize("LASTARC.SkillFieldAdd") },
        content: `<div class="form-group"><label>${game.i18n.localize("LASTARC.SkillFieldPick")}</label>
          <select name="preset"><option value="">${game.i18n.localize("LASTARC.SkillFieldCustom")}</option>${options}</select></div>
          <div class="form-group"><label>${game.i18n.localize("LASTARC.SkillFieldCustomName")}</label><input type="text" name="custom"></div>`,
        ok: {
          label: game.i18n.localize("LASTARC.AddItem"),
          callback: (evt, button) => button.form.elements.preset.value || button.form.elements.custom.value.trim()
        }
      });
    } catch (err) {
      return;
    }
    if (!field) return;
    const fields = foundry.utils.deepClone(this.actor.system.toObject().skillFields ?? []);
    fields.push({ skill, field, trained: false, misc: 0 });
    await this.actor.update({ "system.skillFields": fields });
  }

  /** Remove a Lore field / Perform category. */
  static async #onRemoveSkillField(event, target) {
    const index = Number(target.dataset.index);
    const fields = foundry.utils.deepClone(this.actor.system.toObject().skillFields ?? []);
    fields.splice(index, 1);
    await this.actor.update({ "system.skillFields": fields });
  }

  /** Trigger a trap or hazard against the user's targets (Chapter 14). */
  static #onItemTriggerTrap(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.trigger();
  }

  /** Light or put out a candle, torch or lantern (helpers/light.mjs). */
  static async #onItemToggleLight(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    const item = this.actor.items.get(itemId);
    if (item) await toggleLight(item);
  }

  /** Manually clear today's Last Resort use (normally cleared by a full day's rest). */
  static async #onResetLastResortDay() {
    await this.actor.unsetFlag(game.system.id, LAST_RESORT_USED_FLAG);
  }

  static async #onItemToggleEquip(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    const item = this.actor.items.get(itemId);
    if (!item) return;
    // Items filed under Off Person (general bucket or a sub-grouping)
    // aren't on the character's body, so they can't be equipped — the
    // template already hides this control for them, but this guard
    // covers it either way.
    if (item.system.dividerId) {
      ui.notifications?.warn(game.i18n.localize("LASTARC.CannotEquipOffPerson"));
      return;
    }
    await item.update({ "system.equipped": !item.system.equipped });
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
    if (!currentlyActive && !canUseHighArcana(this.actor, key)) return;

    const update = {};
    for (const k of Object.keys(item.system.highArcanaActive)) {
      update[`system.highArcanaActive.${k}`] = (k === key) ? !currentlyActive : false;
    }
    await item.update(update);
  }

  /**
   * Toggle a weapon's "N extra dice per explosion" effect on/off for its
   * next damage roll (see item-weapon.mjs's schema.damage.explodeExtraDiceActive)
   * — a per-use switch rather than a standing property, since this
   * system doesn't auto-detect which technick is active.
   */
  static async #onItemToggleExplodeExtraDice(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    const item = this.actor.items.get(itemId);
    if (!item) return;
    await item.update({ "system.damage.explodeExtraDiceActive": !item.system.damage.explodeExtraDiceActive });
  }

  static #onBreakGaugeUp() {
    this.actor.shiftBreakGauge(-1); // move up the track = fewer penalties
  }

  static #onBreakGaugeDown() {
    this.actor.shiftBreakGauge(1); // move down the track = more penalties
  }

  // Clicking a dot fills the track up to it; clicking the current
  // (last filled) dot again clears it, stepping back one.
  static #onBreakGaugeSet(event, target) {
    const step = Number(target.dataset.step);
    const current = this.actor.system.breakGauge.value;
    const next = (step === current) ? Math.max(0, step - 1) : step;
    this.actor.shiftBreakGauge(next - current);
  }

  static #onItemUseAction(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.useAction();
  }

  static #onResetActions() {
    this.actor.resetActions();
  }

  static #onOpenSummonMenu() {
    LastArcSummonMenu.open(this.actor);
  }

  static #onOpenShapeMenu() {
    LastArcShapeMenu.open(this.actor);
  }

  static #onRevertShape() {
    revertBeastForm(this.actor);
  }

  static #onSummonAeon(event, target) {
    summonAeon(this.actor, target.dataset.aeon || null);
  }

  static #onSummonElemental() {
    summonElemental(this.actor);
  }

  static #onCommandSummon() {
    commandSummon(this.actor);
  }

  static #onUnsummon() {
    unsummon(this.actor);
  }

  static #onResetSummonDaily() {
    resetSummonDaily(this.actor);
  }

  static #onOpenSummon() {
    const actorId = this.actor.getFlag(game.system.id, "summon")?.actorId;
    game.actors.get(actorId)?.sheet?.render(true);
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

  static #onSecondWind() {
    this.actor.takeSecondWind();
  }

  /** One minor action of a Recovery action — see LastArcActor#takeRecoveryStep. */
  static #onRecoveryAction() {
    this.actor.takeRecoveryStep();
  }

  /**
   * Spend a Hero Point (Chapter 10, p.171) — see LastArcActor#spendHeroPoint.
   */
  static #onSpendHeroPoint() {
    heroPointDialog(this.actor);
  }

  /** Advance a class by one level, once the XP is there (helpers/advancement.mjs). */
  static #onLevelUp() {
    levelUp(this.actor);
  }

  /**
   * Manually clear Hero Points' daily-use counter — a fallback for a
   * rest handled narratively rather than through the Rest & Recovery
   * prompt below (which also clears it automatically on an 8+ hour rest).
   */
  static #onResetHeroPointsDay() {
    this.actor.update({ "system.heroPoints.usedToday": 0 });
  }

  /**
   * Manually clear Second Wind's daily-use counter — a fallback for a
   * rest handled narratively rather than through the Rest & Recovery
   * prompt below (which also clears it automatically on an 8+ hour rest).
   */
  static #onResetSecondWindDay() {
    this.actor.update({ "system.secondWind.usedToday": 0 });
  }

  /**
   * Manually clear Second Wind's once-per-encounter counter — a
   * fallback for tables not using the Combat Tracker (which also clears
   * it automatically when a new encounter starts).
   */
  static #onResetSecondWindEncounter() {
    this.actor.update({ "system.secondWind.usedThisEncounter": 0 });
  }

  /**
   * Prompt for hours rested, then apply Rest & Recovery (Chapter 10).
   */
  static async #onRestAndRecover() {
    let result;
    try {
      result = await foundry.applications.api.DialogV2.prompt({
        window: { title: game.i18n.localize("LASTARC.RestAndRecovery") },
        content: `<p>${game.i18n.localize("LASTARC.RestPromptHours")}</p>
          <input type="number" name="hours" value="8" min="1" max="24" step="1" autofocus>`,
        ok: {
          label: game.i18n.localize("LASTARC.Confirm"),
          callback: (evt, button) => Number(button.form.elements.hours.value)
        }
      });
    } catch (err) {
      // Dialog dismissed/cancelled.
      return;
    }
    if (!result || result <= 0) return;
    await this.actor.restAndRecover(result);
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

  /**
   * Flip this actor's own sheet lock (per-document memory, per the user's
   * explicit choice — not a single global client setting). Defaults to
   * locked when unset, so a brand new actor opens locked the first time.
   */
  static async #onToggleSheetLock() {
    const locked = this.actor.getFlag(game.system.id, "locked") ?? true;
    await this.actor.setFlag(game.system.id, "locked", !locked);
  }
}
