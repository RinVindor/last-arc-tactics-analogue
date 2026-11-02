import { getShapeContext, learnBeastForm, takeBeastForm, revertBeastForm, forgetBeastForm, shapeOwner } from "../helpers/shapeshift.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * Beast Shape menu: the character's learned forms (portrait, level, size,
 * MP to take it), taking or forgetting one, learning the form of the
 * targeted beast, and — while transformed — the turns left and Revert.
 * Opened from the sheet's Beast Shape panel or the token HUD, for the
 * character or their current form.
 */
export default class LastArcShapeMenu extends HandlebarsApplicationMixin(ApplicationV2) {

  constructor(actor, options = {}) {
    super({ id: `last-arc-shape-menu-${actor.id}`, ...options });
    this.actor = actor;
  }

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["last-arc", "summon-menu", "shape-menu"],
    window: { title: "LASTARC.BeastShape", icon: "fa-solid fa-paw", resizable: true },
    position: { width: 440, height: "auto" },
    actions: {
      learn: LastArcShapeMenu.#onLearn,
      take: LastArcShapeMenu.#onTake,
      forget: LastArcShapeMenu.#onForget,
      revert: LastArcShapeMenu.#onRevert
    }
  };

  /** @override */
  static PARTS = {
    body: { template: "systems/last-arc-tactics-analogue/templates/apps/shape-menu.hbs" }
  };

  get title() {
    return game.i18n.format("LASTARC.ShapeMenuTitleFor", { name: this.actor.name });
  }

  /** Open (or bring forward) the menu; a form Actor opens its character's. */
  static async open(actor) {
    const character = await shapeOwner(actor);
    if (!character) return null;
    const id = `last-arc-shape-menu-${character.id}`;
    const existing = foundry.applications.instances?.get?.(id) ?? [...(ApplicationV2.instances?.() ?? [])].find(a => a.id === id);
    if (existing) return existing.render({ force: true });
    return new LastArcShapeMenu(character).render({ force: true });
  }

  /** @override */
  async _prepareContext() {
    const ctx = getShapeContext(this.actor) ?? { forms: [] };
    const target = Array.from(game.user.targets)[0] ?? null;
    return {
      ctx,
      mp: this.actor.system.resources?.mp?.value ?? 0,
      targetName: target?.name ?? null,
      full: ctx.forms.length >= (ctx.maxForms ?? 1)
    };
  }

  static async #onLearn() {
    await learnBeastForm(this.actor);
    this.render();
  }

  static async #onTake(event, target) {
    await takeBeastForm(this.actor, Number(target.dataset.index));
    this.render();
  }

  static async #onForget(event, target) {
    const index = Number(target.dataset.index);
    const form = getShapeContext(this.actor)?.forms?.[index];
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("LASTARC.ShapeForget") },
      content: `<p>${game.i18n.format("LASTARC.ShapeForgetConfirm", { name: foundry.utils.escapeHTML(form?.name ?? "") })}</p>`
    }).catch(() => false);
    if (!ok) return;
    await forgetBeastForm(this.actor, index);
    this.render();
  }

  static async #onRevert() {
    await revertBeastForm(this.actor);
    this.render();
  }
}
