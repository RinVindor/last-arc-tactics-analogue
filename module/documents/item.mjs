import {
  rollWeaponAttack,
  rollWeaponDamage,
  rollSpellCast,
  rollPerformanceUse,
  rollTechnickUse,
  useCombatAction
} from "../dice.mjs";
import { placeAreaTemplate } from "../helpers/area-template.mjs";
import { LAST_ARC } from "../helpers/config.mjs";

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
  }

  /**
   * Resolve an attack with this weapon: roll 1d20 + weapon skill against
   * the targeted token's Reflex Defence, then automatically roll damage
   * on a hit (see module/dice.mjs for the full resolution logic).
   * @param {string|null} [ammoUuid]  UUID of the Ammunition selected for
   *   this shot (bows only — capacity weapons use their loaded ammo).
   */
  async rollAttack(ammoUuid = null) {
    if (this.type !== "weapon") return;
    if (!this.actor) return;
    return rollWeaponAttack(this, { ammoUuid });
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
  async rollCast() {
    if (this.type !== "spell") return;
    if (!this.actor) return;
    return rollSpellCast(this);
  }

  /**
   * Use this bardic performance: spends the configured action, rolls a
   * Perform check, and rolls/applies its damage or MP-drain tier if the
   * performance has one.
   */
  async rollPerform() {
    if (this.type !== "performance") return;
    if (!this.actor) return;
    return rollPerformanceUse(this);
  }

  /**
   * Draw this spell or performance's Area of Effect template on the
   * active scene (Chapter 8/9), for the player to drag into position and
   * confirm. Doesn't require this item to be embedded on an actor, so
   * it also works from an item's own sheet.
   */
  async placeTemplate() {
    if (!["spell", "performance"].includes(this.type)) return;
    return placeAreaTemplate(this);
  }

  /**
   * Use this technick: spends its Mana Point cost (if any) and posts
   * its description to chat. Mechanical resolution is left to the
   * table, since technick effects vary too widely to auto-resolve.
   */
  async rollUse() {
    if (this.type !== "technick") return;
    if (!this.actor) return;
    return rollTechnickUse(this);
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

  /**
   * Load this weapon's magazine (capacity > 0 only — crossbows,
   * firearms) with a specific Ammunition item, per Chapter 10. Draws up
   * to the weapon's capacity from that ammo's on-hand quantity (loading
   * fewer if there isn't enough), decrementing it accordingly. Refuses
   * if the weapon is already loaded — Unload first to switch types.
   *
   * Spends a Secondary action from the actor's turn first (Chapter 10:
   * "Reloading a crossbow is a secondary action" — no Quick Reload
   * talent, which would reduce this to a Minor action, exists in this
   * system yet), refusing if none is available this turn. An
   * actor-less weapon (no owning Actor) skips the action-economy check
   * entirely, since there's no turn to spend it from.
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
      const spent = await this.actor.spendAction("secondary");
      if (!spent) {
        ui.notifications?.warn(game.i18n.format("LASTARC.NoActionAvailable", {
          name: this.name,
          category: game.i18n.localize(LAST_ARC.actionCategories.secondary)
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
   * Also spends a Secondary action, same as Load — the book doesn't
   * give this its own distinct cost, so it's treated as the same kind
   * of reload-family process.
   */
  async unloadAmmo() {
    if (this.type !== "weapon" || this.system.capacity <= 0) return;
    if (this.system.loadedCount <= 0) return;

    if (this.actor) {
      const spent = await this.actor.spendAction("secondary");
      if (!spent) {
        ui.notifications?.warn(game.i18n.format("LASTARC.NoActionAvailable", {
          name: this.name,
          category: game.i18n.localize(LAST_ARC.actionCategories.secondary)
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
