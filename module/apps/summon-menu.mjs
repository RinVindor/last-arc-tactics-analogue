import { LAST_ARC } from "../helpers/config.mjs";
import {
  getSummoningContext, getSummonableCreatures, summonLevelCap, callOfTheWildAvailable,
  summonAeon, summonCreature, commandSummon, unsummon, getSummonDaily,
  reanimateDead, soulHunt, unsummonMinion, commandAllUndead, useEncounterCommand, useFocus
} from "../helpers/summoning.mjs";
import { AEONS } from "../helpers/aeons.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * Summon menu: every summon the character can make, in one window — the
 * Summoner's Aeons, and the creatures Summon Elemental, Summon Wild and
 * Summon Darkness can call (with portraits, levels and MP costs) — plus
 * the active summon's Command and Unsummon. Picking one goes on to
 * choosing where it appears on the map (helpers/placement.mjs).
 * Opened from the sheet's Summoning panel or the token HUD.
 */
export default class LastArcSummonMenu extends HandlebarsApplicationMixin(ApplicationV2) {

  constructor(actor, options = {}) {
    super({ id: `last-arc-summon-menu-${actor.id}`, ...options });
    this.actor = actor;
    this.callOfTheWild = false;
    this.astralFlow = false;
    this.armyOfDarkness = false;
  }

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["last-arc", "summon-menu"],
    window: { title: "LASTARC.SummonMenuTitle", icon: "fa-solid fa-hat-wizard", resizable: true },
    position: { width: 460, height: "auto" },
    actions: {
      summonAeon: LastArcSummonMenu.#onSummonAeon,
      summonCreature: LastArcSummonMenu.#onSummonCreature,
      command: LastArcSummonMenu.#onCommand,
      unsummon: LastArcSummonMenu.#onUnsummon,
      toggleCallOfTheWild: LastArcSummonMenu.#onToggleCallOfTheWild,
      toggleAstralFlow: LastArcSummonMenu.#onToggleAstralFlow,
      toggleArmy: LastArcSummonMenu.#onToggleArmy,
      reanimate: LastArcSummonMenu.#onReanimate,
      soulHunt: LastArcSummonMenu.#onSoulHunt,
      unsummonMinion: LastArcSummonMenu.#onUnsummonMinion,
      commandAllUndead: LastArcSummonMenu.#onCommandAllUndead,
      encounterCommand: LastArcSummonMenu.#onEncounterCommand,
      focus: LastArcSummonMenu.#onFocus
    }
  };

  /** @override */
  static PARTS = {
    body: { template: "systems/last-arc-tactics-analogue/templates/apps/summon-menu.hbs" }
  };

  get title() {
    return game.i18n.format("LASTARC.SummonMenuTitleFor", { name: this.actor.name });
  }

  /** Open (or bring forward) the menu for an actor. */
  static open(actor) {
    // One window per actor.
    const id = `last-arc-summon-menu-${actor.id}`;
    const existing = foundry.applications.instances?.get?.(id) ?? [...(ApplicationV2.instances?.() ?? [])].find(a => a.id === id);
    if (existing) return existing.render({ force: true });
    return new LastArcSummonMenu(actor).render({ force: true });
  }

  /** @override */
  async _prepareContext() {
    const actor = this.actor;
    const ctx = getSummoningContext(actor) ?? {};
    const daily = getSummonDaily(actor);
    const aeons = (ctx.aeons ?? []).map(a => ({
      ...a,
      title: AEONS[a.key]?.title ?? "",
      element: game.i18n.localize(LAST_ARC.damageTypes[AEONS[a.key]?.affinity] ?? "")
    }));
    const modes = (ctx.creatureModes ?? []).map(({ mode, label }) => {
      const callOfTheWild = mode === "wild" && this.callOfTheWild;
      return {
        mode, label,
        cap: summonLevelCap(actor, mode, { callOfTheWild }),
        canCallOfTheWild: mode === "wild" && callOfTheWildAvailable(actor),
        callOfTheWild,
        canAstralFlow: mode === "elemental" && ctx.hasAstralFlow && !daily.astralFlowUsed,
        canArmy: mode === "darkness" && ctx.armyAvailable,
        army: mode === "darkness" && this.armyOfDarkness,
        astralFlow: mode === "elemental" && this.astralFlow,
        creatures: getSummonableCreatures(actor, mode, { callOfTheWild }).map(c => ({
          id: c.id, name: c.name, img: c.prototypeToken?.texture?.src || c.img,
          level: c.system.details.level ?? 1,
          mp: (mode === "elemental" && this.astralFlow) ? 0 : 2 * (c.system.details.level ?? 1),
          size: game.i18n.localize(LAST_ARC.sizes[c.system.details.size] ?? c.system.details.size ?? "")
        }))
      };
    });
    const target = Array.from(game.user.targets)[0] ?? null;
    return {
      actor,
      ctx,
      aeons,
      modes,
      targetName: target?.name ?? null,
      army: this.armyOfDarkness,
      hasNecromancy: !!(ctx.canLivingDead || ctx.soulHunter),
      hasAnything: !!(ctx.canSummonAeon || modes.length || ctx.active || ctx.minions?.length),
      mp: actor.system.resources?.mp?.value ?? 0
    };
  }

  static async #onSummonAeon(event, target) {
    await this.minimize?.();
    await summonAeon(this.actor, target.dataset.aeon);
    await this.maximize?.();
    this.render();
  }

  static async #onSummonCreature(event, target) {
    const { mode, id } = target.dataset;
    await this.minimize?.();
    await summonCreature(this.actor, mode, id, {
      callOfTheWild: mode === "wild" && this.callOfTheWild,
      astralFlow: mode === "elemental" && this.astralFlow,
      armyOfDarkness: mode === "darkness" && this.armyOfDarkness
    });
    this.callOfTheWild = false;
    this.astralFlow = false;
    this.armyOfDarkness = false;
    await this.maximize?.();
    this.render();
  }

  static async #onCommand() {
    await commandSummon(this.actor);
    this.render();
  }

  static async #onUnsummon() {
    await unsummon(this.actor);
    this.render();
  }

  static #onToggleCallOfTheWild() {
    this.callOfTheWild = !this.callOfTheWild;
    this.render();
  }

  static #onToggleAstralFlow() {
    this.astralFlow = !this.astralFlow;
    this.render();
  }

  static #onToggleArmy() {
    this.armyOfDarkness = !this.armyOfDarkness;
    this.render();
  }

  static async #onReanimate() {
    await reanimateDead(this.actor, { armyOfDarkness: this.armyOfDarkness });
    this.armyOfDarkness = false;
    this.render();
  }

  static async #onSoulHunt() {
    await soulHunt(this.actor);
    this.render();
  }

  static async #onUnsummonMinion(event, target) {
    await unsummonMinion(this.actor, Number(target.dataset.index));
    this.render();
  }

  static async #onCommandAllUndead() {
    await commandAllUndead(this.actor);
  }

  static async #onEncounterCommand(event, target) {
    await useEncounterCommand(this.actor, target.dataset.key);
    this.render();
  }

  static async #onFocus(event, target) {
    await useFocus(this.actor, target.dataset.key);
    this.render();
  }
}

