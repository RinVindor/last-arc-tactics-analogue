import { LAST_ARC } from "../helpers/config.mjs";
import { rollLastArcCheck } from "../dice.mjs";

/**
 * Extend the base Actor document to implement Last Arc: Tactics Analogue
 * derived-data calculations and dice-rolling behaviour.
 */
export default class LastArcActor extends Actor {

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();

    if (this.type === "character") this._prepareCharacterData();
  }

  /* -------------------------------------------- */

  _prepareCharacterData() {
    const system = this.system;
    const classKey = system.details.class;
    const classData = LAST_ARC.classes[classKey] ?? LAST_ARC.classes.warrior;
    const level = system.details.level;

    // ----- Attribute modifiers: floor((score - 10) / 2) -----
    for (const key of Object.keys(LAST_ARC.attributes)) {
      const attr = system.attributes[key];
      attr.mod = Math.floor((attr.value - 10) / 2);
    }

    // ----- Class Defence bonus (half-level rounded down, per Chapter 3) -----
    system.levelBonus = Math.floor(level / 2);

    // ----- Break Gauge penalty (Chapter 10): applies to all Defences,
    // attack rolls, skill checks, and attribute checks. -----
    const gaugeTier = LAST_ARC.breakGauge[system.breakGauge.value] ?? LAST_ARC.breakGauge[0];
    system.breakGauge.label = gaugeTier.label;
    system.breakGauge.penalty = gaugeTier.penalty;
    system.breakGauge.broken = !!gaugeTier.broken;

    // ----- Equipped armour: find the most-restrictive Max Agility Bonus
    // cap among all equipped pieces (Chapter 10), factoring in each
    // piece's own socketed Material adjustment. null = uncapped. -----
    const equippedArmor = this.items.filter(i => i.type === "armor" && i.system.equipped);
    let maxAgiBonusCap = null;
    for (const piece of equippedArmor) {
      const pieceCap = piece.system.maxAgiBonus;
      if (pieceCap === null || pieceCap === undefined) continue;
      const adjustedCap = pieceCap + (piece.system.materialMaxAgiBonusChange ?? 0);
      maxAgiBonusCap = (maxAgiBonusCap === null) ? adjustedCap : Math.min(maxAgiBonusCap, adjustedCap);
    }

    // ----- Defences: 10 + level + attribute mod + class bonus + misc + Break Gauge -----
    // Reflex Defence's Agi contribution is capped by equipped armour's
    // Max Agility Bonus, if any (Chapter 10).
    for (const [key, def] of Object.entries(LAST_ARC.defences)) {
      const target = system.defences[key];
      let attrMod = system.attributes[def.attribute].mod;
      if (key === "reflex" && maxAgiBonusCap !== null) attrMod = Math.min(attrMod, maxAgiBonusCap);
      const classBonus = classData.defenceBonus?.[key] ?? 0;
      target.attribute = def.attribute;
      target.classBonus = classBonus;
      target.total = 10 + level + attrMod + classBonus + (target.misc ?? 0) + system.breakGauge.penalty;
    }

    // ----- Apply equipped armour bonuses to Defences (including each
    // piece's socketed Material), and sum Damage Reduction -----
    let armorDR = 0;
    for (const piece of equippedArmor) {
      system.defences.reflex.total += (piece.system.defenceBonus.reflex ?? 0) + (piece.system.materialArmorRefBonus ?? 0);
      system.defences.fortitude.total += piece.system.defenceBonus.fortitude ?? 0;
      armorDR += (piece.system.damageReduction ?? 0) + (piece.system.materialDrBonus ?? 0);
    }
    system.damageReduction.total = Math.max(0, armorDR + (system.damageReduction.misc ?? 0));

    // ----- Hit Points -----
    const vitMod = system.attributes.vit.mod;
    const hpMax = classData.hitDie.start + vitMod + (classData.hitDie.perLevel + vitMod) * (level - 1)
      + (system.resources.hp.miscMax ?? 0);
    system.resources.hp.max = Math.max(1, hpMax);
    system.resources.hp.value = Math.clamp
      ? Math.clamp(system.resources.hp.value, 0, system.resources.hp.max)
      : Math.min(Math.max(system.resources.hp.value, 0), system.resources.hp.max);

    // ----- Mana Points -----
    const mndMod = system.attributes.mnd.mod;
    const mpMax = classData.manaDie.start + mndMod + (classData.manaDie.perLevel + mndMod) * (level - 1)
      + (system.resources.mp.miscMax ?? 0);
    system.resources.mp.max = Math.max(0, mpMax);
    system.resources.mp.value = Math.clamp
      ? Math.clamp(system.resources.mp.value, 0, system.resources.mp.max)
      : Math.min(Math.max(system.resources.mp.value, 0), system.resources.mp.max);

    // ----- Break Threshold: Fortitude Defence + size bonus + misc (Chapter 10) -----
    const sizeBonus = LAST_ARC.breakThresholdSizeBonus[system.details.size] ?? 0;
    system.breakThreshold.total = system.defences.fortitude.total + sizeBonus + (system.breakThreshold.misc ?? 0);

    // ----- Skills (including Break Gauge penalty) -----
    for (const [key, skill] of Object.entries(LAST_ARC.skills)) {
      const target = system.skills[key];
      const attrMod = system.attributes[skill.attribute].mod;
      const trainedBonus = target.trained ? LAST_ARC.trainedSkillBonus : 0;
      target.attribute = skill.attribute;
      target.total = attrMod + trainedBonus + (target.misc ?? 0) + system.breakGauge.penalty;
    }

    // ----- Weapon Skills (Chapter 5): non-proficient use applies a flat
    // penalty rather than a Trained bonus; also affected by Break Gauge. -----
    for (const [key, weaponSkill] of Object.entries(LAST_ARC.weaponSkills)) {
      const target = system.weaponSkills[key];
      const attrMod = system.attributes[weaponSkill.attribute].mod;
      const proficiencyPenalty = target.proficient ? 0 : LAST_ARC.nonProficientWeaponPenalty;
      target.attribute = weaponSkill.attribute;
      target.total = attrMod + proficiencyPenalty + (target.misc ?? 0) + system.breakGauge.penalty;
    }

    // ----- Initiative & damage bonus -----
    system.initiative.die = classData.initiativeDie;
    system.initiative.total = (system.initiative.misc ?? 0);
    system.damageBonus = system.levelBonus + (system.damageBonusMisc ?? 0);

    // ----- Action Economy availability (Chapter 10) -----
    // A slot is "available" as a given category if either its own named
    // slot is unused, or a higher, still-unused slot could downgrade
    // into it (Primary -> Secondary/Minor; Secondary -> Minor).
    const econ = system.actionEconomy;
    econ.primaryAvailable = !econ.primaryUsed;
    econ.secondaryAvailable = !econ.secondaryUsed || !econ.primaryUsed;
    econ.minorAvailable = !econ.minorUsed || !econ.secondaryUsed || !econ.primaryUsed;
    econ.allOutAvailable = !econ.primaryUsed && !econ.secondaryUsed && !econ.minorUsed;
  }

  /* -------------------------------------------- */
  /*  Rolls                                        */
  /* -------------------------------------------- */

  /**
   * Roll a raw attribute check: d20 + attribute modifier + Break Gauge penalty.
   * @param {string} attributeKey  e.g. "str"
   */
  async rollAttribute(attributeKey) {
    const attr = this.system.attributes[attributeKey];
    const label = game.i18n.localize(LAST_ARC.attributes[attributeKey]);
    return rollLastArcCheck({
      actor: this,
      parts: ["@mod"],
      data: { mod: attr.mod + this.system.breakGauge.penalty },
      flavor: game.i18n.format("LASTARC.RollAttributeCheck", { attribute: label })
    });
  }

  /**
   * Roll a skill check: d20 + attribute modifier + trained bonus + misc.
   * @param {string} skillKey  e.g. "stealth"
   */
  async rollSkill(skillKey) {
    const skill = this.system.skills[skillKey];
    const label = game.i18n.localize(LAST_ARC.skills[skillKey].label);
    return rollLastArcCheck({
      actor: this,
      parts: ["@total"],
      data: { total: skill.total },
      flavor: game.i18n.format("LASTARC.RollSkillCheck", { skill: label })
    });
  }

  /**
   * Roll a standalone Weapon Skill check (Chapter 5): d20 + attribute
   * modifier + proficiency penalty (if any) + misc + Break Gauge penalty.
   * Note: this is a plain check for reference (e.g. "what's my bonus?");
   * the special natural-1/natural-20 attack-resolution rules only apply
   * when actually attacking with a weapon Item — see dice.mjs's
   * rollWeaponAttack for that.
   * @param {string} weaponSkillKey  e.g. "oneHanded"
   */
  async rollWeaponSkill(weaponSkillKey) {
    const weaponSkill = this.system.weaponSkills[weaponSkillKey];
    const label = game.i18n.localize(LAST_ARC.weaponSkills[weaponSkillKey].label);
    return rollLastArcCheck({
      actor: this,
      parts: ["@total"],
      data: { total: weaponSkill.total },
      flavor: game.i18n.format("LASTARC.RollSkillCheck", { skill: label })
    });
  }

  /**
   * Roll one of the character's three Defences as a passive/opposed value,
   * or as an active d20 roll (e.g. for a Save-style prompt).
   * @param {string} defenceKey  e.g. "reflex"
   */
  async rollDefence(defenceKey) {
    const def = this.system.defences[defenceKey];
    const label = game.i18n.localize(LAST_ARC.defences[defenceKey].label);
    return rollLastArcCheck({
      actor: this,
      parts: ["@total"],
      data: { total: def.total - 10 - this.system.details.level }, // isolate the modifier portion
      flavor: game.i18n.format("LASTARC.RollDefenceCheck", { defence: label })
    });
  }

  /**
   * Roll initiative-die based combat initiative (class die + misc).
   */
  /**
   * Roll initiative-die based combat initiative (class die + misc).
   * Also syncs the result into the active Combat Tracker: if this
   * actor's token isn't already a combatant, it's added first (the
   * same effect as the token HUD's "Toggle Combat State"), mirroring
   * the sheet button's behaviour to the Tracker's own Roll Initiative
   * icon so either one keeps things in sync.
   */
  async rollLastArcInitiative() {
    const { die, misc } = this.system.initiative;
    const roll = await new Roll(`${die} + @misc`, { misc }).evaluate();
    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor: this }),
      flavor: game.i18n.localize("LASTARC.RollInitiative")
    });

    const combat = game.combat;
    if (combat) {
      let combatant = combat.getCombatantByActor(this.id);
      if (!combatant) {
        const token = this.getActiveTokens()[0];
        if (token) {
          await token.document.toggleCombatant(true);
          combatant = combat.getCombatantByActor(this.id);
        }
      }
      if (combatant) await combatant.update({ initiative: roll.total });
    }

    return roll;
  }

  /**
   * Move the character's Break Gauge position up or down by one step,
   * clamped to the 0–5 track (Chapter 10).
   * @param {number} delta  +1 to move up (recover), -1 to move down (break).
   */
  async shiftBreakGauge(delta) {
    const current = this.system.breakGauge.value;
    const next = Math.min(5, Math.max(0, current + delta));
    if (next === current) return;
    return this.update({ "system.breakGauge.value": next });
  }

  /**
   * Attempt to spend an action of the given category from this turn's
   * economy (Chapter 10). Applies the downgrade rules: a Primary action
   * can cover a Secondary or Minor use; a Secondary can cover a Minor
   * use (but never the reverse). An All-Out use consumes all three at
   * once, and is only available if none have been spent yet. Reactions
   * (Block, Counterattack, etc.) don't touch the economy at all.
   *
   * @param {"primary"|"secondary"|"minor"|"allOut"|"reaction"} category
   * @returns {Promise<boolean>}  Whether an action was actually available and spent.
   */
  async spendAction(category) {
    const econ = this.system.actionEconomy;

    if (category === "reaction") return true;

    if (category === "primary") {
      if (econ.primaryUsed) return false;
      await this.update({ "system.actionEconomy.primaryUsed": true });
      return true;
    }

    if (category === "secondary") {
      if (!econ.secondaryUsed) {
        await this.update({ "system.actionEconomy.secondaryUsed": true });
        return true;
      }
      if (!econ.primaryUsed) {
        await this.update({ "system.actionEconomy.primaryUsed": true });
        return true;
      }
      return false;
    }

    if (category === "minor") {
      if (!econ.minorUsed) {
        await this.update({ "system.actionEconomy.minorUsed": true });
        return true;
      }
      if (!econ.secondaryUsed) {
        await this.update({ "system.actionEconomy.secondaryUsed": true });
        return true;
      }
      if (!econ.primaryUsed) {
        await this.update({ "system.actionEconomy.primaryUsed": true });
        return true;
      }
      return false;
    }

    if (category === "allOut") {
      if (econ.primaryUsed || econ.secondaryUsed || econ.minorUsed) return false;
      await this.update({
        "system.actionEconomy.primaryUsed": true,
        "system.actionEconomy.secondaryUsed": true,
        "system.actionEconomy.minorUsed": true
      });
      return true;
    }

    return false;
  }

  /**
   * Reset all three action economy slots — call at the start of the
   * character's turn. Also clears the Block cumulative-penalty counter,
   * since that resets "before the beginning of your next turn" too
   * (Chapter 10) — the same timing as the action economy reset.
   */
  async resetActions() {
    await this.unsetFlag(game.system.id, "blocksThisRound");
    return this.update({
      "system.actionEconomy.primaryUsed": false,
      "system.actionEconomy.secondaryUsed": false,
      "system.actionEconomy.minorUsed": false
    });
  }
}
