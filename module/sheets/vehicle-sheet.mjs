import { LAST_ARC } from "../helpers/config.mjs";
import { applySheetTheme } from "../helpers/sheet-theme.mjs";
import { vehicleGaugePenalty } from "../helpers/vehicle-occupants.mjs";
import { ram, boardingAction, boardedWith } from "../helpers/naval.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/**
 * The Vehicle sheet for Last Arc: Tactics Analogue — Chapter 11's
 * Airships (the book's rules apply identically to any naval vessel, sea
 * or air, so this actor type just calls itself "vehicle" — see
 * data/actor-vehicle.mjs's own header comment).
 *
 * Deliberately NOT built on LastArcCharacterSheet: a vehicle has none of
 * the Attribute/Skill/action-economy/Second-Wind/Hero-Point machinery
 * that sheet's whole action set exists to drive, so duplicating that
 * inheritance chain just to override almost all of it would be more
 * confusing than a small, self-contained sheet with its own short
 * action list. What IS shared (embedded-item create/edit/delete, the
 * Break Gauge track, the per-document sheet-lock convention) is kept
 * deliberately simple here rather than reused, since a vehicle only has
 * one item type (artillery) and no drag-drop trading between actors —
 * unlike a Beast's rich array of item slots, a ship's inventory of guns
 * is added/removed with the header's own [+ Artillery] button.
 *
 * The one thing borrowed wholesale from that sheet is its CSS, not its
 * code: vehicle-sheet.hbs's <form> carries "last-arc-character" alongside
 * "last-arc-vehicle" purely so the General/Cargo-Passengers/Crew tabs
 * can reuse the same overhanging vertical tab rail (.sheet-tabs/
 * .tab-link, grid-area "tabs") that Character/NPC/Beast sheets already
 * use, instead of introducing a second tab-rail visual language for one
 * more sheet. See the header comment on .last-arc-character in
 * last-arc.css for how that 2x2 grid (header / tabs+body) works.
 */
export default class LastArcVehicleSheet extends HandlebarsApplicationMixin(ActorSheetV2) {

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["last-arc", "sheet", "actor", "vehicle"],
    position: { width: 640, height: 720 },
    window: { resizable: true },
    form: {
      submitOnChange: true,
      closeOnSubmit: false
    },
    actions: {
      itemCreate: LastArcVehicleSheet.#onItemCreate,
      itemEdit: LastArcVehicleSheet.#onItemEdit,
      itemDelete: LastArcVehicleSheet.#onItemDelete,
      itemRollAttack: LastArcVehicleSheet.#onItemRollAttack,
      navalRam: LastArcVehicleSheet.#onNavalRam,
      navalBoard: LastArcVehicleSheet.#onNavalBoard,
      navalBreakAway: LastArcVehicleSheet.#onNavalBreakAway,
      breakGaugeSet: LastArcVehicleSheet.#onBreakGaugeSet,
      changeVehicleTab: LastArcVehicleSheet.#onChangeVehicleTab,
      occupantOpen: LastArcVehicleSheet.#onOccupantOpen,
      occupantRemove: LastArcVehicleSheet.#onOccupantRemove
    }
  };

  /** @override */
  static PARTS = {
    // Both the body and the vertical tab rail scroll independently, same
    // as Character/NPC/Beast's own PARTS — see character-sheet.mjs and
    // .last-arc-character .sheet-tabs in last-arc.css (this sheet reuses
    // that same overhanging rail via the shared "last-arc-character"
    // class on its <form>, rather than duplicating the CSS).
    sheet: { template: "systems/last-arc-tactics-analogue/templates/actor/vehicle-sheet.hbs", scrollable: [".sheet-body", ".sheet-tabs"] }
  };

  /**
   * Which of the sheet-body's tabs is showing — "general" (Defences,
   * Break Gauge, Speed, Artillery, Biography), "cargo" (Cargo/
   * Passengers/Carried Craft) or "crew" (Crew Required/Gunner Level).
   * Same lightweight instance-property tab pattern as LastArcItemSheet's
   * own itemTab (see that class's doc comment) rather than Foundry's
   * built-in tabs API, since this sheet already hand-rolls its own
   * single-PARTS render.
   */
  vehicleTab = "general";

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.actor.system;

    context.actor = this.actor;
    context.system = system;
    context.vehicleTab = this.vehicleTab;
    context.enrichedBiography = await foundry.applications.ux.TextEditor.implementation.enrichHTML(
      system.details?.biography ?? "", { relativeTo: this.actor, secrets: this.actor.isOwner }
    );

    context.sizeOptions = Object.entries(LAST_ARC.vesselSizes).map(([key, s]) => ({ key, label: game.i18n.localize(s.label) }));
    context.crewQualityOptions = Object.entries(LAST_ARC.crewQuality).map(([key, q]) => ({ key, label: game.i18n.localize(q.label) }));
    context.movementTypeOptions = Object.entries(LAST_ARC.vehicleMovementTypes).map(([key, label]) => ({ key, label: game.i18n.localize(label) }));
    context.facingOptions = Object.entries(LAST_ARC.artilleryFacing).map(([key, label]) => ({ key, label: game.i18n.localize(label) }));
    context.artilleryTypeOptions = Object.entries(LAST_ARC.artilleryTypes).map(([key, a]) => ({ key, label: game.i18n.localize(a.label) }));
    context.damageTypeOptions = Object.entries(LAST_ARC.damageTypes).map(([key, label]) => ({ key, label: game.i18n.localize(label) }));

    // A 6-step track (0 = Normal ... 5 = Broken) — same visual language
    // as every other actor's Break Gauge (character-sheet.hbs), just
    // without the derived label/penalty text a vehicle's data model
    // doesn't compute (see actor-vehicle.mjs's own header comment on
    // why nothing here is derived).
    const hpMax = system.resources.hp.max;
    context.hpPct = hpMax > 0 ? Math.round((system.resources.hp.value / hpMax) * 100) : 0;

    const gaugeValue = system.breakGauge.value;
    // Same clickable 6-step track as the character sheet header.
    context.breakGaugeSteps = LAST_ARC.breakGauge.map((step, index) => ({
      index,
      label: game.i18n.localize(step.label),
      penalty: step.penalty,
      broken: !!step.broken,
      active: index === gaugeValue,
      filled: index <= gaugeValue
    }));
    context.gaugeLabel = game.i18n.localize((LAST_ARC.breakGauge[gaugeValue] ?? LAST_ARC.breakGauge[0]).label);
    context.broken = gaugeValue >= 5;
    context.gaugePenalty = vehicleGaugePenalty(this.actor);

    // Occupants (p.166): they take this vehicle's Break Gauge penalty.
    // An entry whose actor was deleted still shows, so it can be removed.
    context.occupants = (system.occupants ?? []).map(uuid => {
      const a = fromUuidSync(uuid, { strict: false });
      return { uuid, exists: !!a, name: a?.name ?? game.i18n.localize("LASTARC.VehicleOccupantMissing"), img: a?.img ?? "icons/svg/mystery-man.svg" };
    });

    // Boarding Action (p.175): the vessels this one is joined to.
    context.boardedWith = boardedWith(this.actor).map(uuid => fromUuidSync(uuid, { strict: false })?.name ?? "?").join(", ");

    context.artilleryItems = this.actor.items
      .filter(i => i.type === "artillery")
      .map(item => ({
        id: item.id,
        name: item.name,
        img: item.img,
        facingLabel: game.i18n.localize(LAST_ARC.artilleryFacing[item.system.facing] ?? item.system.facing),
        gunDeck: item.system.gunDeck,
        count: item.system.count,
        damage: item.system.damage,
        damageTypeLabel: game.i18n.localize(LAST_ARC.damageTypes[item.system.damageType] ?? item.system.damageType),
        capacity: item.system.capacity
      }))
      .sort((a, b) => (a.gunDeck - b.gunDeck) || a.facingLabel.localeCompare(b.facingLabel));

    return context;
  }

  /**
   * Not built on LastArcCharacterSheet (see this class's own doc comment
   * above), so unlike Character/NPC/Beast it doesn't pick up the sheet-
   * theme toggle through inheritance — see helpers/sheet-theme.mjs.
   * @override
   */
  _onRender(context, options) {
    super._onRender(context, options);
    applySheetTheme(this.element);
  }

  /**
   * Same live-form workaround the rest of this system's sheets use (see
   * LastArcCharacterSheet's own doc comment on this method) — Foundry's
   * default submit-data path can lag one keystroke behind on a numeric
   * input under some browsers/timing, so this re-reads the live DOM
   * form directly at submit time instead of trusting the framework's
   * own captured `formData`.
   * @override
   */
  async _processSubmitData(event, form, formData) {
    const liveForm = this.element?.querySelector("form.last-arc-vehicle") ?? form;
    const liveData = new foundry.applications.ux.FormDataExtended(liveForm).object;

    try {
      await this.document.update(liveData);
    } catch (err) {
      console.error("Last Arc | Vehicle form submission FAILED:", err);
      ui.notifications?.error(`Last Arc: failed to save vehicle changes — ${err.message}`);
      throw err;
    }
  }

  /** @override */
  async _onDropItem(event, item) {
    if (item.type !== "artillery") {
      ui.notifications?.warn(game.i18n.localize("LASTARC.VehicleOnlyAcceptsArtillery"));
      return;
    }
    return super._onDropItem(event, item);
  }

  /**
   * Dropping a character, NPC or beast onto the sheet boards it as an
   * occupant (helpers/vehicle-occupants.mjs). Item drops carry on as
   * before.
   * @override
   */
  async _onDropActor(event, actor) {
    if (!this.actor.isOwner || !actor) return null;
    if (!["character", "npc", "beast"].includes(actor.type)) {
      ui.notifications?.warn(game.i18n.localize("LASTARC.VehicleOccupantWrongType"));
      return null;
    }
    // A compendium actor isn't in the world, so it can never be aboard.
    if (actor.pack) {
      ui.notifications?.warn(game.i18n.localize("LASTARC.VehicleOccupantFromCompendium"));
      return null;
    }
    const occupants = this.actor.system.occupants ?? [];
    if (occupants.includes(actor.uuid)) return null;
    await this.actor.update({ "system.occupants": [...occupants, actor.uuid] });
    return actor;
  }

  static async #onOccupantOpen(event, target) {
    const uuid = target.closest("[data-occupant-uuid]")?.dataset.occupantUuid;
    (await fromUuid(uuid))?.sheet?.render(true);
  }

  static async #onOccupantRemove(event, target) {
    const uuid = target.closest("[data-occupant-uuid]")?.dataset.occupantUuid;
    const occupants = (this.actor.system.occupants ?? []).filter(u => u !== uuid);
    await this.actor.update({ "system.occupants": occupants });
  }

  static async #onItemCreate(event, target) {
    const type = target.dataset.type || "artillery";
    const name = game.i18n.format("LASTARC.NewItemName", { type: game.i18n.localize(`TYPES.Item.${type}`) });
    await Item.create({ name, type }, { parent: this.actor });
  }

  static #onItemEdit(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.sheet.render(true);
  }

  static async #onItemDelete(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    await this.actor.items.get(itemId)?.delete();
  }

  /** Ram the targeted vessel or creature (helpers/naval.mjs). */
  static async #onNavalRam() {
    await ram(this.actor);
  }

  /** Boarding Action against the targeted vessel (helpers/naval.mjs). */
  static async #onNavalBoard() {
    await boardingAction(this.actor);
  }

  /** Break away from the targeted vessel (helpers/naval.mjs). */
  static async #onNavalBreakAway() {
    await boardingAction(this.actor, { breakAway: true });
  }

  static #onItemRollAttack(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    this.actor.items.get(itemId)?.rollAttack();
  }

  // Clicking a dot fills the track up to it; clicking the current
  // (last filled) dot again steps back one — same as the character sheet.
  static #onBreakGaugeSet(event, target) {
    const step = Number(target.dataset.step);
    const current = this.actor.system.breakGauge.value;
    const next = (step === current) ? Math.max(0, step - 1) : step;
    this.actor.shiftBreakGauge(next - current);
  }

  static #onChangeVehicleTab(event, target) {
    this.vehicleTab = target.dataset.vehicleTab;
    this.render();
  }
}
