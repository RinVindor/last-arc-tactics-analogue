import { useTalent } from "../helpers/talents.mjs";
import {
  rollWeaponAttack,
  rollWeaponDamage,
  rollSpellCast,
  rollPerformanceUse,
  rollTechnickUse,
  useCombatAction,
  applyPoisonToTarget,
  rollNaturalAttack,
  rollArtilleryAttack
} from "../dice.mjs";
import { placeAreaTemplate } from "../helpers/area-template.mjs";
import { useAeonUltimate } from "../helpers/summoning.mjs";
import { applyInfusionBonuses, infuseShard } from "../helpers/aetheryte.mjs";
import { useLastResort, studyRelic } from "../helpers/last-resorts.mjs";
import { triggerTrap } from "../helpers/traps.mjs";
import { LAST_ARC } from "../helpers/config.mjs";
import { assignKeyOnCreate, itemKey, slugKey, hasItemNamed, KEY_FLAG } from "../helpers/item-keys.mjs";
import { lightOf } from "../helpers/light.mjs";

// Physical equipment types that track Object Statistics (Chapter 10:
// size-based Durability/Break DC/Reflex Modifier) and can have a
// Material item socketed into them.
export const EQUIPMENT_TYPES = ["weapon", "armor", "instrument", "accessory", "prosthetic", "ammunition", "bag"];

// Every physical item type — everything a Bag can hold, and everything
// that contributes to an actor's own carried Bulk total (Chapter 10).
// Spells/Technicks/Actions are abilities, not objects, so they're left
// out even though they share the same base data model.
export const PHYSICAL_TYPES = [...EQUIPMENT_TYPES, "gear", "material"];

// Fixed dividerId for the "Off Person" tab's own general/unsorted bucket
// (items filed directly under Off Person, not inside one of its
// player-created sub-groupings — see LastArcCharacterData's `dividers`
// field). Not itself an entry in system.dividers.
export const OFF_PERSON_DIVIDER_ID = "off-person";

export default class LastArcItem extends Item {

  /**
   * A new item gets its stable key from its name (helpers/item-keys.mjs).
   * @override
   */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;
    assignKeyOnCreate(this);
    return allowed;
  }

  /**
   * Renaming keeps the key of an item that came from a compendium (so a
   * renamed book item keeps its rules), but a home-made item's key still
   * follows its name until someone sets the key by hand.
   * @override
   */
  async _preUpdate(changed, options, user) {
    const allowed = await super._preUpdate(changed, options, user);
    if (allowed === false) return false;
    const newName = changed.name;
    const keyPath = `flags.${game.system.id}.${KEY_FLAG}`;
    // A key typed on the sheet is stored in key form ("Rapid Counter" → "rapid-counter").
    if (foundry.utils.hasProperty(changed, keyPath)) {
      foundry.utils.setProperty(changed, keyPath, slugKey(foundry.utils.getProperty(changed, keyPath)) || slugKey(changed.name ?? this.name));
    }
    if (typeof newName === "string" && newName !== this.name && !foundry.utils.hasProperty(changed, keyPath)) {
      const fromPack = !!(this._stats?.compendiumSource || this.flags?.core?.sourceId);
      if (!fromPack && itemKey(this) === slugKey(this.name)) foundry.utils.setProperty(changed, keyPath, slugKey(newName));
    }
    return allowed;
  }

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();

    // ----- Bag contents (Chapter 10) — computed for every Bag before
    // the equipment-only block below returns early for non-equipment
    // physical types (gear, material), which still need their own
    // Bulk contribution but have no Object Statistics/Material socket. -----
    if (this.type === "bag") {
      // Reads each contained item's raw system.bulk rather than its
      // derived effectiveBulk (which folds in a socketed Material's Bulk
      // Change): sibling items' own prepareDerivedData isn't guaranteed
      // to have already run by the time this bag's does, in the same
      // pass, so this only reads the always-available source field.
      // (Known limitation: a Bulk-Change material on a contained item
      // isn't reflected in this bag's capacity math.)
      const contents = this.actor
        ? this.actor.items.filter(i => i.system.containerId === this.id)
        : [];
      this.system.contents = contents.map(i => ({
        id: i.id,
        uuid: i.uuid,
        name: i.name,
        img: i.img,
        type: i.type,
        quantity: i.system.quantity ?? 1,
        bulk: Math.round(((i.system.bulk ?? 0) * (i.system.quantity ?? 1)) * 100) / 100
      }));
      this.system.usedCapacity = Math.round(
        this.system.contents.reduce((sum, c) => sum + c.bulk, 0) * 100
      ) / 100;
      this.system.remainingCapacity = Math.max(0, (this.system.capacity ?? 0) - this.system.usedCapacity);
    }

    // ----- Class Features (Chapter 3/12) — resolve every "classFeature"
    // Item this Class/Advanced Class item references (system.featureUuids)
    // into a live array, same "always current, not copied" technique as
    // the Material socket below: editing a Class Feature once updates
    // every Class item (and every character) referencing it immediately.
    // A reference that no longer resolves (its source item was deleted)
    // is silently dropped rather than erroring. See item-class.mjs,
    // item-class-feature.mjs, and #addFeature/#removeFeature below. -----
    if (this.type === "class" || this.type === "advancedClass") {
      const uuids = Array.isArray(this.system.featureUuids) ? this.system.featureUuids : [];
      const resolved = [];
      for (const uuid of uuids) {
        try {
          // A compendium reference resolves once its pack is loaded (see
          // preloadClassFeatures); before that it's an index entry with
          // no system data, so it's skipped until then.
          const feature = fromUuidSync(uuid);
          if (feature?.type === "classFeature" && feature.system) resolved.push(feature);
        } catch (err) {
          // stale/unresolvable reference — drop it
        }
      }
      // A class with no links at all (copied from an older build of the
      // compendium, or made before create-class-features.js ran) falls
      // back to the features named for it ("Initiate: Talent (Level 1)"),
      // from the world's Items or the loaded Classes compendium.
      if (!uuids.length && this.name) {
        const prefix = `${this.name}: `;
        const named = d => d.type === "classFeature" && d.name.startsWith(prefix) && d.system;
        const fromWorld = game.items?.filter(named) ?? [];
        const pack = game.packs?.get(`${game.system.id}.classes`);
        resolved.push(...(fromWorld.length ? fromWorld : (pack?.contents ?? []).filter(named)));
      }
      resolved.sort((a, b) => (a.system.level - b.system.level) || a.name.localeCompare(b.name));
      this.system.features = resolved;
    }

    // ----- Advanced Class entry-requirement eligibility (Chapter 12) —
    // only the parts of a Requirements checklist a computer can verify
    // outright: total character level, whether specific Skills are
    // Trained, and whether specific Technicks are owned (see
    // item-class.mjs's own comment on requirements for why Talents/
    // Special stay reference-only). Computed only once this item is
    // actually embedded on an actor — same "this.actor &&" guard used
    // for compatibleAmmo below — so a world/compendium copy of the
    // item (nothing to check eligibility against yet) just gets a null
    // system.eligibility and the sheet falls back to showing the raw
    // requirements as plain text. Never blocks anything; it's a
    // met/unmet readout only, same restraint as the Talent Tree pick
    // counter on the actor sheet. -----
    if (this.type === "advancedClass") {
      const req = this.system.requirements ?? {};
      if (this.actor) {
        // The character's level from their OTHER classes, read off the
        // items themselves: the actor's own derived level isn't ready yet
        // (embedded items prepare before their actor), and the minimum is
        // the level needed to enter, so this class's own levels don't count.
        const actorLevel = this.actor.items
          .filter(i => (i.type === "class" || i.type === "advancedClass") && i.id !== this.id)
          .reduce((sum, i) => sum + (i.system.level ?? 1), 0);
        const levelMet = (req.minLevel ?? 0) <= actorLevel;

        // "lore" is met by the base row or any trained Lore field;
        // "lore (occult)" needs that field.
        const requiredSkills = (req.trainedSkills ?? "")
          .split(",").map(s => s.trim().toLowerCase()).filter(Boolean)
          .map(entry => {
            const m = entry.match(/^([a-z]+)\s*\(([^)]+)\)$/i);
            return m ? { key: m[1], field: m[2].trim() } : { key: entry, field: null };
          });
        const skillLabel = ({ key, field }) => {
          const base = game.i18n.localize(LAST_ARC.skills[key]?.label ?? key);
          if (!field) return base;
          const fieldLabel = LAST_ARC.skillFields[key]?.[field];
          return `${base} (${fieldLabel ? game.i18n.localize(fieldLabel) : field})`;
        };
        const skillFields = this.actor.system.skillFields ?? [];
        const isTrained = ({ key, field }) => {
          const fields = skillFields.filter(f => f.skill === key && f.trained);
          if (field) return fields.some(f => f.field.toLowerCase() === field
            || game.i18n.localize(LAST_ARC.skillFields[key]?.[f.field] ?? "").toLowerCase() === field);
          return !!this.actor.system.skills?.[key]?.trained || fields.length > 0;
        };
        const missingSkills = requiredSkills.filter(s => !isTrained(s)).map(skillLabel);

        const requiredWeaponSkills = (req.weaponSkillsProficient ?? "")
          .split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
        const weaponSkillLabel = key => game.i18n.localize(LAST_ARC.weaponSkills[key]?.label ?? key);
        const missingWeaponSkills = requiredWeaponSkills
          .filter(key => !this.actor.system.weaponSkills?.[key]?.proficient)
          .map(weaponSkillLabel);

        const requiredTechnicks = (req.technicks ?? "")
          .split(",").map(s => s.trim()).filter(Boolean);
        const ownedTechnickNames = new Set(this.actor.items.filter(i => i.type === "technick").map(i => i.name));
        const missingTechnicks = requiredTechnicks.filter(name => !ownedTechnickNames.has(name));

        this.system.eligibility = {
          levelMet,
          actorLevel,
          skillsMet: missingSkills.length === 0 && missingWeaponSkills.length === 0,
          missingSkills: [...missingSkills, ...missingWeaponSkills],
          technicksMet: missingTechnicks.length === 0,
          missingTechnicks,
          allAutomatedMet: levelMet && missingSkills.length === 0 && missingWeaponSkills.length === 0 && missingTechnicks.length === 0
        };
      } else {
        this.system.eligibility = null;
      }
    }

    // ----- Class Feature's own "Grants" (a fixed, no-choice bundle of
    // other Items, e.g. a Warrior's Starting Technicks) — resolved live
    // the same way, for display on this Class Feature's own sheet and
    // for #grantFeatureItems (below) to actually import when clicked. -----
    if (this.type === "classFeature") {
      const grantUuids = Array.isArray(this.system.grantItemUuids) ? this.system.grantItemUuids : [];
      const resolvedGrants = [];
      for (const uuid of grantUuids) {
        try {
          const granted = fromUuidSync(uuid);
          if (granted) resolvedGrants.push(granted);
        } catch (err) {
          // stale/unresolvable reference — drop it
        }
      }
      this.system.grantItems = resolvedGrants;
    }

    if (!EQUIPMENT_TYPES.includes(this.type)) return;

    const system = this.system;
    const sizeData = LAST_ARC.objectSizes[system.size] ?? LAST_ARC.objectSizes.medium;

    // Resolve the socketed Material, if any — a live reference (re-read
    // every time derived data runs), not a copy, so editing the
    // Material updates every item it's socketed into. fromUuidSync only
    // resolves documents already loaded (world/actor-embedded items
    // it's normally socketed from work fine; a compendium-only Material
    // that hasn't been imported into the world/actor won't resolve).
    let material = null;
    if (system.materialUuid) {
      try {
        const resolved = fromUuidSync(system.materialUuid);
        if (resolved?.type === "material") material = resolved;
      } catch (err) {
        material = null;
      }
    }
    system.material = material;

    // ----- Effective Bulk (Chapter 10) — this item's own per-unit Bulk,
    // adjusted by a socketed Material's Bulk Change, if any. Read by
    // LastArcActor's carried-Bulk total and by a Bag's own contents/
    // capacity math above. -----
    system.materialBulkChange = material?.system.bulkChange ?? 0;
    system.effectiveBulk = Math.max(0, (system.bulk ?? 0) + system.materialBulkChange);

    // ----- Object Statistics (Chapter 10) -----
    system.durability = sizeData.durability + (system.durabilityMisc ?? 0) + (material?.system.durabilityBonus ?? 0);
    system.breakDC = sizeData.breakDC + (system.breakDCMisc ?? 0) + (material?.system.breakDCBonus ?? 0);
    system.objectRefDefence = sizeData.reflexModifier + (system.objectRefDefenceMisc ?? 0) + (material?.system.objectRefDefenceBonus ?? 0);

    // ----- Material bonuses folded in for weapon/armour rolls (dice.mjs
    // and LastArcActor read these derived fields directly). -----
    if (this.type === "weapon") {
      system.materialAtkBonus = material?.system.atkBonus ?? 0;
      system.materialDamageBonus = material?.system.damageBonus ?? 0;
      system.materialDamageDice = material?.system.damageDiceBonus ?? "";
      system.materialCapacityBonus = material?.system.capacityBonus ?? 0;

      // ----- Ammunition (Chapter 10) -----
      // Which of this actor's Ammunition items this weapon can fire
      // (category matches one of its accepted types), for the per-shot
      // dropdown (bows) or the reload dropdown (crossbows/firearms).
      const acceptedKeys = Object.entries(system.acceptedAmmo ?? {})
        .filter(([, accepted]) => accepted)
        .map(([key]) => key);
      system.compatibleAmmo = (this.actor && acceptedKeys.length)
        ? this.actor.items
          .filter(i => i.type === "ammunition" && acceptedKeys.includes(i.system.category))
          .map(i => ({ uuid: i.uuid, name: i.name, quantity: i.system.quantity }))
        : [];

      // The specific Ammunition item currently loaded (capacity > 0
      // weapons only) — a live reference, resolved fresh each pass.
      system.loadedAmmo = null;
      if (system.capacity > 0 && system.loadedAmmoUuid) {
        try {
          const resolved = fromUuidSync(system.loadedAmmoUuid);
          if (resolved?.type === "ammunition") system.loadedAmmo = resolved;
        } catch (err) {
          system.loadedAmmo = null;
        }
      }
    }

    if (this.type === "armor") {
      system.materialArmorRefBonus = material?.system.armorRefBonus ?? 0;
      system.materialDrBonus = material?.system.drBonus ?? 0;
      system.materialMaxAgiBonusChange = material?.system.maxAgiBonusChange ?? 0;
    }

    // ----- Aetheryte Shard infusions (Chapter 17 optional rule) — sets
    // totalAtkBonus/totalDamageBonus (weapons), totalPerformBonus
    // (instruments) and shardDrBonus (armour), which dice.mjs and
    // LastArcActor read in place of the Material-only values. -----
    applyInfusionBonuses(this);
  }

  /**
   * Resolve an attack with this weapon: roll 1d20 + weapon skill against
   * the targeted token's Reflex Defence, then automatically roll damage
   * on a hit (see module/dice.mjs for the full resolution logic).
   * @param {string|null} [ammoUuid]  UUID of the Ammunition selected for
   *   this shot (bows only — capacity weapons use their loaded ammo).
   * @param {object} [options]
   * @param {boolean} [options.skipDialog]  Skip the Roll Options dialog (shift-click).
   */
  async rollAttack(ammoUuid = null, { skipDialog = false } = {}) {
    if (this.type === "naturalAttack") return rollNaturalAttack(this, { skipDialog });
    if (this.type === "artillery") return rollArtilleryAttack(this);
    if (this.type !== "weapon") return;
    if (!this.actor) return;
    return rollWeaponAttack(this, { ammoUuid, skipDialog });
  }

  /**
   * Roll this weapon's damage directly, without an attack roll. Applies
   * to the user's current target, if any, same as an attack's automatic
   * damage roll would.
   */
  async rollDamage() {
    if (this.type !== "weapon") return;
    const target = Array.from(game.user.targets)[0] ?? null;
    return rollWeaponDamage(this, { target });
  }

  /**
   * Cast this spell: spends its Mana Point cost, rolls a Spellcraft
   * check, and rolls damage if the spell has a damage formula set.
   */
  async rollCast({ skipDialog = false } = {}) {
    if (this.type !== "spell") return;
    if (!this.actor) return;
    return rollSpellCast(this, { skipDialog });
  }

  /**
   * Use this bardic performance: spends the configured action, rolls a
   * Perform check, and rolls/applies its damage or MP-drain tier if the
   * performance has one.
   */
  async rollPerform({ skipDialog = false } = {}) {
    if (this.type !== "performance") return;
    if (!this.actor) return;
    return rollPerformanceUse(this, { skipDialog });
  }

  /**
   * Draw this spell or performance's Area of Effect template on the
   * active scene (Chapter 8/9), for the player to drag into position and
   * confirm. Doesn't require this item to be embedded on an actor, so
   * it also works from an item's own sheet.
   *
   * Also covers an Inhaled poison (Chapter 7) — same area-template
   * placement code (system.area is the same shape on both), since a gas/
   * vapour poison is targeted the same way a burst spell is.
   */
  async placeTemplate() {
    const isInhaledPoison = this.type === "gear" && this.system.category === "poison" && this.system.poison?.types?.inhaled;
    if (!["spell", "performance"].includes(this.type) && !isInhaledPoison) return;
    return placeAreaTemplate(this);
  }

  /**
   * Administer this poison directly to the user's current target
   * (Contact/Ingested/Inhaled's own "Apply Poison" button — Injury
   * poisons go through applyToWeapon/promptApplyToWeapon instead, since
   * they need a weapon to land a hit with first). Applies a persistent
   * recurring effect rather than rolling an immediate attack — see
   * module/dice.mjs's applyPoisonToTarget for why.
   */
  async applyPoison() {
    if (this.type !== "gear" || this.system.category !== "poison") return;
    return applyPoisonToTarget(this);
  }

  /**
   * Apply this Injury poison to a weapon on the same actor (Chapter 7:
   * "A poison may be applied to a single weapon... Applying a new poison
   * removes the previous poison"). Copies a snapshot of this poison's
   * mechanics onto the weapon (see item-weapon.mjs's `appliedPoison` for
   * why a snapshot rather than a live reference) and spends one unit of
   * this poison Item's own quantity — matching how Ammunition is
   * consumed elsewhere in this system, this never auto-deletes at 0, it
   * just sits at 0 until restocked.
   * @param {string} weaponId  Id of a "weapon" Item on this poison's own actor.
   * @returns {Promise<boolean>}  Whether the poison was actually applied.
   */
  async applyToWeapon(weaponId) {
    if (this.type !== "gear" || this.system.category !== "poison") return false;
    if (!this.actor) {
      ui.notifications?.warn(game.i18n.localize("LASTARC.PoisonNeedsActor"));
      return false;
    }
    if (!this.system.poison?.types?.injury) {
      ui.notifications?.warn(game.i18n.format("LASTARC.PoisonNotInjury", { name: this.name }));
      return false;
    }
    if ((this.system.quantity ?? 0) <= 0) {
      ui.notifications?.warn(game.i18n.format("LASTARC.PoisonNoneLeft", { name: this.name }));
      return false;
    }

    const weapon = this.actor.items.get(weaponId);
    if (!weapon || weapon.type !== "weapon") return false;

    await weapon.update({
      "system.appliedPoison": {
        active: true,
        uuid: this.uuid,
        name: this.name,
        attackFormula: this.system.poison.attackFormula,
        effectFormula: this.system.poison.effectFormula,
        effectResource: this.system.poison.effectResource,
        effectText: this.system.description,
        missEffect: this.system.poison.missEffect,
        breakGaugeSteps: this.system.poison.breakGaugeSteps,
        breakGaugePersistent: this.system.poison.breakGaugePersistent,
        gaugeStatus: this.system.poison.gaugeStatus,
        gaugeStatusAt: this.system.poison.gaugeStatusAt,
        removalDC: this.system.poison.removalDC
      }
    });
    await this.update({ "system.quantity": Math.max(0, this.system.quantity - 1) });

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="last-arc-attack">${game.i18n.format("LASTARC.PoisonApplied", { poison: this.name, weapon: weapon.name })}</div>`
    });

    return true;
  }

  /**
   * Prompt for which weapon on this poison's own actor to apply it to
   * (a small DialogV2 select), then delegate to #applyToWeapon. Split
   * out from that method so a sheet's click handler can call this one
   * directly without building the dialog itself.
   */
  async promptApplyToWeapon() {
    if (this.type !== "gear" || this.system.category !== "poison") return;
    if (!this.actor) {
      ui.notifications?.warn(game.i18n.localize("LASTARC.PoisonNeedsActor"));
      return;
    }
    const weapons = this.actor.items.filter(i => i.type === "weapon");
    if (!weapons.length) {
      ui.notifications?.warn(game.i18n.localize("LASTARC.NoWeaponsAvailable"));
      return;
    }

    const options = weapons.map(w => `<option value="${w.id}">${w.name}</option>`).join("");
    let weaponId;
    try {
      weaponId = await foundry.applications.api.DialogV2.prompt({
        window: { title: game.i18n.format("LASTARC.ApplyPoisonTitle", { name: this.name }) },
        content: `<div class="form-group"><label>${game.i18n.localize("LASTARC.SelectWeapon")}</label><select name="weaponId">${options}</select></div>`,
        ok: {
          label: game.i18n.localize("LASTARC.Confirm"),
          callback: (evt, button) => button.form.elements.weaponId.value
        }
      });
    } catch (err) {
      // Dialog dismissed/cancelled.
      return;
    }
    if (!weaponId) return;

    await this.applyToWeapon(weaponId);
  }

  /**
   * Use this technick: spends its Mana Point cost (if any) and posts
   * its description to chat. Mechanical resolution is left to the
   * table, since technick effects vary too widely to auto-resolve.
   */
  async rollUse() {
    if (!this.actor) return;
    // A Last Resort (Chapter 17) shares the technick row's Use button.
    if (this.type === "lastResort") return useLastResort(this);
    // A talent with a Use button (Indomitable — helpers/talents.mjs).
    if (this.type === "talent") return useTalent(this);
    if (this.type !== "technick") return;
    return rollTechnickUse(this);
  }

  /** Infuse this Aetheryte Shard into one of the owner's items (Chapter 17). */
  async infuse() {
    if (this.type !== "gear" || this.system.category !== "aetheryteShard") return;
    return infuseShard(this);
  }

  /** Study this Relic to learn its Last Resort (Chapter 17). */
  async study() {
    if (this.type !== "gear" || this.system.category !== "relic") return;
    return studyRelic(this);
  }

  /** Trigger this trap or hazard against the user's targets (Chapter 14). */
  async trigger() {
    if (this.type !== "gear" || !["trap", "hazard"].includes(this.system.category)) return;
    return triggerTrap(this);
  }

  /**
   * Use this combat action: spends the appropriate slot from the
   * actor's turn (Primary/Secondary/Minor/All-Out, with downgrade
   * rules — see LastArcActor#spendAction), or, for a Reaction, spends
   * nothing. Posts a reference card to chat either way; warns instead
   * if no matching action was available this turn.
   */
  async useAction() {
    if (this.type !== "action") return;
    if (!this.actor) return;
    // An Aeon's Ultimate (Chapter 13) resolves its own area attack and
    // unsummons the Aeon — see helpers/summoning.mjs.
    if (this.getFlag(game.system.id, "aeonUltimate")) return useAeonUltimate(this);
    return useCombatAction(this);
  }

  /**
   * Socket a Material item into this piece of equipment (Chapter 10 —
   * an original system for this build, see item-material.mjs). Stores a
   * live UUID reference; pass null to clear the socket.
   * @param {string|null} uuid
   */
  async setMaterial(uuid) {
    if (!EQUIPMENT_TYPES.includes(this.type)) return;
    await this.update({ "system.materialUuid": uuid ?? "" });
  }

  /**
   * Reference a "classFeature" Item on this Class/Advanced Class item —
   * dropped from its own General tab's Features zone (item-sheet.mjs's
   * #onDropFeature). Stores a live UUID reference; a feature already
   * referenced isn't added twice.
   * @param {string} uuid
   */
  async addFeature(uuid) {
    if (!["class", "advancedClass"].includes(this.type)) return;
    const list = Array.isArray(this.system.featureUuids) ? [...this.system.featureUuids] : [];
    if (uuid && !list.includes(uuid)) list.push(uuid);
    await this.update({ "system.featureUuids": list });
  }

  /**
   * Remove a previously referenced Class Feature (see #addFeature).
   * Only clears the reference on this Class item — never deletes the
   * Class Feature Item itself, since it may be shared by other classes.
   * @param {string} uuid
   */
  async removeFeature(uuid) {
    if (!["class", "advancedClass"].includes(this.type)) return;
    const list = (this.system.featureUuids ?? []).filter(u => u !== uuid);
    await this.update({ "system.featureUuids": list });
  }

  /**
   * Reference another Item on this Class Feature's own "Grants" list —
   * dropped from its own sheet (item-sheet.mjs's #onDropGrantItem). See
   * item-class-feature.mjs's header comment: this is for a fixed,
   * no-choice grant (e.g. a Warrior's Starting Technicks), never for a
   * choice-driven one (a Talent pick, a Bonus Technick pick).
   * @param {string} uuid
   */
  async addGrantItem(uuid) {
    if (this.type !== "classFeature") return;
    const list = Array.isArray(this.system.grantItemUuids) ? [...this.system.grantItemUuids] : [];
    if (uuid && !list.includes(uuid)) list.push(uuid);
    await this.update({ "system.grantItemUuids": list });
  }

  /**
   * Remove a previously referenced Grant (see #addGrantItem). Only
   * clears the reference — never deletes the granted Item itself.
   * @param {string} uuid
   */
  async removeGrantItem(uuid) {
    if (this.type !== "classFeature") return;
    const list = (this.system.grantItemUuids ?? []).filter(u => u !== uuid);
    await this.update({ "system.grantItemUuids": list });
  }

  /**
   * Actually grant a referenced Class Feature's fixed items to this
   * Class/Advanced Class item's own actor — an explicit, player-clicked
   * action (see item-class-feature.mjs's header comment for why this
   * isn't automatic), skipping anything the actor already has a
   * same-type, same-name copy of, so clicking again after picking up
   * new levels (or just by mistake) can't duplicate what's already
   * there. `this` is the CLASS item; `featureUuid` is one of its own
   * referenced Class Features (system.features).
   * @param {string} featureUuid
   * @returns {Promise<{granted: number, skipped: number}|null>}
   */
  async grantFeatureItems(featureUuid) {
    if (!["class", "advancedClass"].includes(this.type)) return null;
    if (!this.actor) {
      ui.notifications?.warn(game.i18n.localize("LASTARC.FeatureGrantNeedsActor"));
      return null;
    }

    const feature = fromUuidSync(featureUuid);
    if (!feature || feature.type !== "classFeature") return null;

    const uuids = feature.system.grantItemUuids ?? [];
    const toCreate = [];
    let skipped = 0;
    for (const uuid of uuids) {
      // fromUuid loads a compendium Technick in full; fromUuidSync would
      // only give its index entry.
      let source;
      try {
        source = await fromUuid(uuid);
      } catch (err) {
        source = null;
      }
      if (!source?.toObject) continue;

      const alreadyHave = this.actor.items.some(i => i.type === source.type && itemKey(i) === itemKey(source));
      if (alreadyHave) {
        skipped++;
        continue;
      }
      toCreate.push(source.toObject());
    }

    if (toCreate.length) await this.actor.createEmbeddedDocuments("Item", toCreate);

    ui.notifications?.info(game.i18n.format("LASTARC.FeatureGranted", {
      feature: feature.name, granted: toCreate.length, skipped
    }));

    return { granted: toCreate.length, skipped };
  }

  /**
   * Move this item into a Bag on the same actor, or out of any Bag
   * entirely (pass null/"" to take it out) — Chapter 10's container
   * system: "the player may place any other items they desire as long
   * as it does not exceed the bulk capacity of the container". Refuses,
   * with a warning, if this item's own Bulk (× its quantity) wouldn't
   * fit in the bag's remaining capacity. Bags can't be nested inside
   * other bags (kept simple to avoid cycles and doubly-exempted Bulk).
   *
   * Storing an item unequips it — gear tucked away in a bag isn't being
   * worn/wielded. Taking an item back out lands it in whichever Divider
   * the bag currently sits in (not wherever the item's own dividerId
   * happened to say before it went in — that field is ignored the whole
   * time it's contained, since a Bag's contents are wherever the Bag
   * itself is; see LastArcActor#_prepareCharacterData), so it doesn't
   * "teleport" back to Personal if the bag has since moved.
   * @param {string|null} bagId  ID of a "bag" Item on this item's actor, or null/"" to remove from any container.
   */
  async setContainer(bagId) {
    if (!this.actor) return;

    if (!bagId) {
      const currentBag = this.actor.items.get(this.system.containerId);
      const updateData = { "system.containerId": "" };
      if (currentBag) updateData["system.dividerId"] = currentBag.system.dividerId ?? "";
      await this.update(updateData);
      return;
    }

    if (this.type === "bag") {
      ui.notifications?.warn(game.i18n.localize("LASTARC.BagsCannotNest"));
      return;
    }

    const bag = this.actor.items.get(bagId);
    if (!bag || bag.type !== "bag") return;

    const ownBulk = (this.system.bulk ?? 0) * (this.system.quantity ?? 1);
    const alreadyInThisBag = this.system.containerId === bagId;
    const projectedUsed = (alreadyInThisBag ? 0 : (bag.system.usedCapacity ?? 0)) + ownBulk;
    if (projectedUsed > (bag.system.capacity ?? 0)) {
      ui.notifications?.warn(game.i18n.format("LASTARC.BagOverCapacity", {
        item: this.name,
        bag: bag.name,
        used: Math.round((bag.system.usedCapacity ?? 0) * 100) / 100,
        capacity: bag.system.capacity ?? 0
      }));
      return;
    }

    const updateData = { "system.containerId": bagId };
    if (this.system.equipped) updateData["system.equipped"] = false;
    await this.update(updateData);
  }

  /**
   * Move this item to a different Divider — "Personal" (""), the "Off
   * Person" tab's own general bucket (OFF_PERSON_DIVIDER_ID), or one of
   * that tab's player-created sub-groupings (an id from this actor's
   * system.dividers). Pass "" (or omit) to move it back to Personal.
   * Anything outside Personal doesn't count toward the actor's carried
   * Bulk (see LastArcActor#_prepareCharacterData) and can't be equipped
   * — it represents something stashed somewhere other than on the
   * character's own body.
   *
   * Always takes the item out of any Bag it's currently stored in first
   * (a direct Divider change and "still sitting in a Bag" would
   * disagree about where the item physically is), and unequips it when
   * moving away from Personal, since gear stashed off-person isn't
   * being worn/wielded.
   * @param {string} [dividerId]  "" for Personal, OFF_PERSON_DIVIDER_ID for Off Person's general bucket, or the id of one of its sub-groupings.
   */
  async setDivider(dividerId = "") {
    if (!this.actor) return;
    const id = dividerId || "";
    const valid = id === "" || id === OFF_PERSON_DIVIDER_ID || this.actor.system.dividers.some(d => d.id === id);
    if (!valid) return;

    const updateData = { "system.dividerId": id, "system.containerId": "" };
    if (id !== "" && this.system.equipped) updateData["system.equipped"] = false;
    await this.update(updateData);
  }

  /** Whether this is a light source (helpers/light.mjs): a candle, torch, lantern or any Gear with a Light radius. */
  get isLightSource() {
    return !!lightOf(this);
  }

  /**
   * Which action category Load/Unload Ammo spend — "secondary" (Chapter
   * 10's base rule) unless the owning actor has taken the Quick Reload
   * technick ("You can reload a ranged weapon, with capacity, as a
   * minor action"), matched by exact name like every other Tier 1/2
   * Technick automation (see LastArcActor#_prepareCharacterData).
   * @type {string}
   */
  get reloadActionCategory() {
    const hasQuickReload = hasItemNamed(this.actor, "technick", "Quick Reload");
    // Severed Arm (Chapter 10, p.164): "increase the reload action by 1 step".
    const steps = ["minor", "secondary", "primary"];
    const base = hasQuickReload ? 0 : 1;
    const slower = (this.actor?.system.injuries?.severedArm ?? 0) > 0 ? 1 : 0;
    return steps[Math.min(steps.length - 1, base + slower)];
  }

  /**
   * Load this weapon's magazine (capacity > 0 only — crossbows,
   * firearms) with a specific Ammunition item, per Chapter 10. Draws up
   * to the weapon's capacity from that ammo's on-hand quantity (loading
   * fewer if there isn't enough), decrementing it accordingly. Refuses
   * if the weapon is already loaded — Unload first to switch types.
   *
   * Spends a Secondary action from the actor's turn first (Chapter 10:
   * "Reloading a crossbow is a secondary action"), or a Minor action if
   * the actor owns the Quick Reload technick ("You can reload a ranged
   * weapon, with capacity, as a minor action" — see
   * LastArcItem#reloadActionCategory), refusing if none is available
   * this turn. An actor-less weapon (no owning Actor) skips the
   * action-economy check entirely, since there's no turn to spend it from.
   * @param {string} ammoUuid  UUID of an "ammunition" Item, normally on this actor.
   */
  async loadAmmo(ammoUuid) {
    if (this.type !== "weapon" || this.system.capacity <= 0) return;
    if (this.system.loadedCount > 0) {
      ui.notifications?.warn(game.i18n.format("LASTARC.WeaponAlreadyLoaded", { name: this.name }));
      return;
    }

    const ammo = fromUuidSync(ammoUuid);
    if (!ammo || ammo.type !== "ammunition") return;

    const loadAmount = Math.min(this.system.capacity, ammo.system.quantity);
    if (loadAmount <= 0) {
      ui.notifications?.warn(game.i18n.format("LASTARC.NoAmmoAvailable", { name: ammo.name }));
      return;
    }

    if (this.actor) {
      const spent = await this.actor.spendAction(this.reloadActionCategory);
      if (!spent) {
        ui.notifications?.warn(game.i18n.format("LASTARC.NoActionAvailable", {
          name: this.name,
          category: game.i18n.localize(LAST_ARC.actionCategories[this.reloadActionCategory])
        }));
        return;
      }
    }

    await ammo.update({ "system.quantity": ammo.system.quantity - loadAmount });
    await this.update({ "system.loadedAmmoUuid": ammo.uuid, "system.loadedCount": loadAmount });
  }

  /**
   * Unload this weapon's magazine (Chapter 10's "removing the bolts" —
   * its own process, separate from Reloading): returns whatever's left
   * to that Ammunition item's on-hand quantity, if it still exists, and
   * clears the magazine so a different ammo type can be loaded.
   *
   * Also spends this.reloadActionCategory, same as Load — the book
   * doesn't give this its own distinct cost, so it's treated as the
   * same kind of reload-family process.
   */
  async unloadAmmo() {
    if (this.type !== "weapon" || this.system.capacity <= 0) return;
    if (this.system.loadedCount <= 0) return;

    if (this.actor) {
      const spent = await this.actor.spendAction(this.reloadActionCategory);
      if (!spent) {
        ui.notifications?.warn(game.i18n.format("LASTARC.NoActionAvailable", {
          name: this.name,
          category: game.i18n.localize(LAST_ARC.actionCategories[this.reloadActionCategory])
        }));
        return;
      }
    }

    const ammo = this.system.loadedAmmo;
    if (ammo) {
      await ammo.update({ "system.quantity": ammo.system.quantity + this.system.loadedCount });
    }
    await this.update({ "system.loadedAmmoUuid": "", "system.loadedCount": 0 });
  }
}
