import {
  rollWeaponAttack,
  rollWeaponDamage,
  rollSpellCast,
  rollTechnickUse,
  useCombatAction
} from "../dice.mjs";
import { LAST_ARC } from "../helpers/config.mjs";

// Physical equipment types that track Object Statistics (Chapter 10:
// size-based Durability/Break DC/Reflex Modifier) and can have a
// Material item socketed into them.
export const EQUIPMENT_TYPES = ["weapon", "armor", "instrument", "accessory", "prosthetic", "ammunition"];

export default class LastArcItem extends Item {

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();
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
   */
  async rollAttack() {
    if (this.type !== "weapon") return;
    if (!this.actor) return;
    return rollWeaponAttack(this);
  }

  /**
   * Roll this weapon's damage directly, without an attack roll.
   */
  async rollDamage() {
    if (this.type !== "weapon") return;
    return rollWeaponDamage(this);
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
}
