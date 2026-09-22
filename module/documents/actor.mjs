import { LAST_ARC } from "../helpers/config.mjs";
import { rollLastArcCheck } from "../dice.mjs";
import { PHYSICAL_TYPES, OFF_PERSON_DIVIDER_ID } from "./item.mjs";
import { CURRENCY_PERSONAL_KEY, getCoinBulkRate } from "../helpers/currencies.mjs";

// Fallback used by LastArcActor#_prepareCharacterData when no "class"/
// "advancedClass" Item is embedded on the actor yet — the old Warrior
// entry from LAST_ARC.classes (config.mjs no longer feeds this at
// runtime; that table is now only seed data for a "create the standard
// classes" macro). Treated as a single implicit level-1 class so HP/MP
// don't collapse to (near) zero on a freshly created sheet or one not
// yet migrated.
const DEFAULT_CLASS = {
  level: 1,
  hitDie: { start: 30, perLevel: 6 },
  manaDie: { start: 6, perLevel: 2 },
  initiativeDie: "d10",
  defenceBonus: { reflex: 0, fortitude: 2, will: 1 }
};

/**
 * Extend the base Actor document to implement Last Arc: Tactics Analogue
 * derived-data calculations and dice-rolling behaviour.
 */
export default class LastArcActor extends Actor {

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();

    // "npc" is built on the "character" data model (see data/actor-npc.mjs)
    // and uses exactly the same attributes/Defences/HP-MP/skills/Break
    // Gauge math — a GM statblock is just a character presented compactly,
    // not a different engine — so both types share this one method.
    if (this.type === "character" || this.type === "npc") this._prepareCharacterData();
  }

  /* -------------------------------------------- */

  _prepareCharacterData() {
    const system = this.system;

    // ----- Race/Size/Ethos: each a singleton Item (see item-race.mjs/
    // item-size.mjs/item-ethos.mjs and LastArcCharacterSheet#_onDropItem),
    // rather than a fixed LAST_ARC.races/sizes dropdown. system.details.
    // race/size/ethos are overwritten here from whichever item is
    // currently embedded — see the comment on actor-character.mjs's own
    // schema.details for why those fields still exist at all.
    //
    // Class/Advanced Class are NOT singletons — multiclassing means any
    // number of each can be embedded, each leveled independently via its
    // own `level` field (see item-class.mjs and the Classes tab). Total
    // character level is the sum of every class-type item's own level;
    // system.details.class is a display-only "Warrior 3 / Sorcerer 2"
    // join of all of them. DEFAULT_CLASS is a single implicit level-1
    // class, used only when nothing's been dropped yet.
    const raceItem = this.items.find(i => i.type === "race") ?? null;
    const classItems = this.items.filter(i => i.type === "class" || i.type === "advancedClass");
    const sizeItem = this.items.find(i => i.type === "size") ?? null;
    const ethosItem = this.items.find(i => i.type === "ethos") ?? null;

    system.details.race = raceItem?.name ?? "";
    system.details.ethos = ethosItem?.name ?? "";
    if (sizeItem) system.details.size = sizeItem.system.sizeKey;

    // Each class-type item's own referenced Class Features (item-class-
    // feature.mjs) already resolved as a live array on i.system.features
    // (see LastArcItem#prepareDerivedData) — fold in the bonus fields of
    // whichever ones this item's OWN level has reached, so "levels
    // bestow certain things" actually applies automatically for features
    // that grant a flat numeric benefit. A feature above the class's
    // current level, or one that only grants a choice (bonus fields left
    // at 0), simply contributes nothing yet.
    const classEntries = classItems.length
      ? classItems.map(i => {
        const unlocked = (i.system.features ?? []).filter(f => (f.system.level ?? 1) <= (i.system.level ?? 1));
        const featureDefenceBonus = {};
        for (const key of Object.keys(LAST_ARC.defences)) {
          featureDefenceBonus[key] = unlocked.reduce((sum, f) => sum + (f.system.defenceBonus?.[key] ?? 0), 0);
        }
        return {
          name: i.name,
          ...i.system,
          featureHpBonus: unlocked.reduce((sum, f) => sum + (f.system.hpBonus ?? 0), 0),
          featureMpBonus: unlocked.reduce((sum, f) => sum + (f.system.mpBonus ?? 0), 0),
          featureTrainedSkillsBonus: unlocked.reduce((sum, f) => sum + (f.system.trainedSkillsBonus ?? 0), 0),
          featureDefenceBonus
        };
      })
      : [DEFAULT_CLASS];

    system.details.class = classItems.length
      ? classItems.map(i => `${i.name} ${i.system.level}`).join(" / ")
      : "";

    const level = classEntries.reduce((sum, c) => sum + (c.level ?? 1), 0) || 1;
    // Initiative die comes from whichever class-type item is currently
    // the character's highest-level one (first found wins a tie) — the
    // class they've most invested in is the one shaping their reflexes.
    const primaryClass = classEntries.reduce((best, c) => (c.level ?? 1) > (best.level ?? 1) ? c : best, classEntries[0]);
    system.details.level = level;

    // ----- Attributes: `.value` is the player-entered BASE score;
    // `.racial` is this actor's single Race item's contribution (its
    // fixed adjustments, plus its freeAdjustment if this is the
    // attribute that free point was assigned to); `.total` is the sum,
    // clamped to the Race item's cap for that attribute if it set one;
    // `.mod` — used by every Defence/skill/HP/MP calc below — is floor
    // ((total - 10) / 2), i.e. computed from the RACIAL-ADJUSTED score,
    // not the raw base value. -----
    for (const key of Object.keys(LAST_ARC.attributes)) {
      const attr = system.attributes[key];
      const raceSystem = raceItem?.system;
      let racial = raceSystem?.adjustments?.[key] ?? 0;
      if (raceSystem?.freeAdjustmentAttribute === key) racial += raceSystem.freeAdjustment ?? 0;
      let total = attr.value + racial;
      const cap = raceSystem?.caps?.[key];
      if (typeof cap === "number") total = Math.min(total, cap);
      attr.racial = racial;
      attr.total = total;
      attr.mod = Math.floor((total - 10) / 2);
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
      // Every class-type item's own Defence bonus stacks flatly — a
      // multiclassed character adds each class's (and each Advanced
      // Class's) bonus together, same as HP/MP below. Any unlocked Class
      // Feature's own defenceBonus (see above) stacks in the same way.
      const classBonus = classEntries.reduce((sum, c) => sum + (c.defenceBonus?.[key] ?? 0) + (c.featureDefenceBonus?.[key] ?? 0), 0);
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

    // ----- Hit Points: each class-type item contributes its own hit
    // die's start value once, plus its per-level increment for every
    // level beyond its own first, same as a standard d20 multiclass
    // table — summed across every class the character has taken. -----
    const vitMod = system.attributes.vit.mod;
    const hpMax = classEntries.reduce((sum, c) => {
      const lvl = c.level ?? 1;
      return sum + c.hitDie.start + vitMod + (c.hitDie.perLevel + vitMod) * (lvl - 1) + (c.featureHpBonus ?? 0);
    }, 0) + (system.resources.hp.miscMax ?? 0);
    system.resources.hp.max = Math.max(1, hpMax);
    system.resources.hp.value = Math.clamp(system.resources.hp.value, 0, system.resources.hp.max);

    // ----- Mana Points (same per-class-item summation as HP above) -----
    const mndMod = system.attributes.mnd.mod;
    const mpMax = classEntries.reduce((sum, c) => {
      const lvl = c.level ?? 1;
      return sum + c.manaDie.start + mndMod + (c.manaDie.perLevel + mndMod) * (lvl - 1) + (c.featureMpBonus ?? 0);
    }, 0) + (system.resources.mp.miscMax ?? 0);
    system.resources.mp.max = Math.max(0, mpMax);
    system.resources.mp.value = Math.clamp(system.resources.mp.value, 0, system.resources.mp.max);

    // ----- Break Threshold: Fortitude Defence + size bonus + misc (Chapter 10) -----
    const sizeBonus = LAST_ARC.breakThresholdSizeBonus[system.details.size] ?? 0;
    system.breakThreshold.total = system.defences.fortitude.total + sizeBonus + (system.breakThreshold.misc ?? 0);

    // ----- Bulk & Encumbrance (Chapter 10): max carried Bulk is 5 + Str
    // score, Overencumbered above 10 + Str score. An item counts toward
    // carried Bulk (its own effective Bulk — own Bulk stat, adjusted by
    // any socketed Material's Bulk Change — times its quantity) only
    // when its EFFECTIVE Divider is Personal (id "") and it isn't
    // sitting in a Magic Bag:
    //  - An uncontained item's effective Divider is just its own
    //    dividerId. Anything outside Personal ("Off Person" or a custom
    //    Divider) doesn't count — it isn't on the character's body.
    //  - A contained item's effective Divider is its Bag's dividerId
    //    (its own dividerId is ignored the whole time it's contained —
    //    a Bag's contents are wherever the Bag itself is), and it's
    //    additionally exempt whenever that Bag's "ignoresContentsBulk"
    //    toggle is on (the default — this build's "magic bag/pouch"
    //    reinterpretation of the book's flat "+N max Bulk" wording). A
    //    GM can flip that toggle off per-bag so an ordinary sack's
    //    contents still weigh the carrier down while it's Personal. -----
    const bagsById = new Map();
    for (const item of this.items) {
      if (item.type === "bag") bagsById.set(item.id, item);
    }
    let totalBulk = 0;
    for (const item of this.items) {
      if (!PHYSICAL_TYPES.includes(item.type)) continue;

      const bag = item.system.containerId ? bagsById.get(item.system.containerId) : null;
      if (item.system.containerId && !bag) continue; // stale container reference — don't count a limbo item
      const effectiveDivider = bag ? (bag.system.dividerId ?? "") : (item.system.dividerId ?? "");
      if (effectiveDivider !== "") continue; // not Personal
      if (bag && bag.system.ignoresContentsBulk) continue; // Magic bag

      const bulkPerUnit = item.system.effectiveBulk ?? item.system.bulk ?? 0;
      totalBulk += bulkPerUnit * (item.system.quantity ?? 1);
    }
    // Coins contribute to Personal Bulk too, on the same exemption rule
    // as items — only what's actually on the character's person (the
    // "personal" location) counts; Off Person's general bucket and its
    // own sub-dividers are exempt, same as an Off Person item. All
    // denominations are weighed equally (a copper counts the same as a
    // platinum), matching the usual d20 "N coins per unit of Bulk/weight"
    // convention — the GM sets N and the resulting Bulk via the "Coin
    // Bulk" world settings (see helpers/currencies.mjs#getCoinBulkRate).
    let coinCount = 0;
    for (const amount of Object.values(system.currency?.[CURRENCY_PERSONAL_KEY] ?? {})) {
      coinCount += Number(amount) || 0;
    }
    const { coinsPerBulk, bulkPerCoins } = getCoinBulkRate();
    totalBulk += (coinCount / coinsPerBulk) * bulkPerCoins;

    const strScore = system.attributes.str.total;
    system.bulkCarried = {
      total: Math.round(totalBulk * 100) / 100,
      max: 5 + strScore,
      overencumberedAt: 10 + strScore
    };
    system.bulkCarried.state = (system.bulkCarried.total > system.bulkCarried.overencumberedAt)
      ? "overencumbered"
      : (system.bulkCarried.total > system.bulkCarried.max ? "encumbered" : "normal");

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
    system.initiative.die = primaryClass.initiativeDie;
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
   * Apply a single instance of damage to this actor's HP (Chapter 10):
   * subtracts this actor's total Damage Reduction from the raw amount
   * (never below 0), then reduces current HP by what's left, clamped to
   * 0..max.
   *
   * Also implements the Break Threshold trigger (Chapter 10: "A single
   * instance of damage that beats one's Break Threshold moves them one
   * (-1) step down the Break Gauge. No matter how much damage is taken,
   * you only move -1 step down the Break Gauge, unless otherwise
   * stated."): if the post-DR amount meets or beats this actor's Break
   * Threshold, the Break Gauge worsens by exactly one step, however far
   * over the threshold the hit was.
   *
   * Full Injury & Dismemberment rolls and the Hero Point death-save
   * (also triggered per the book when a Break-Threshold-beating hit
   * lands while the target is at, or reduced to, 0 HP) aren't automated
   * here — the returned summary flags that case (`lethalRisk`) so the
   * caller can surface it as a manual prompt instead of the system
   * silently killing a character.
   *
   * @param {number} rawAmount           The rolled damage total, before Damage Reduction.
   * @param {object} [options]
   * @param {boolean} [options.ignoreDR] Skip the Damage Reduction subtraction entirely.
   * @returns {Promise<{rawAmount:number, damageReduction:number, damageDealt:number, hpBefore:number, hpAfter:number, beatsThreshold:boolean, gaugeShifted:boolean, lethalRisk:boolean}>}
   */
  async applyDamage(rawAmount, { ignoreDR = false } = {}) {
    const dr = ignoreDR ? 0 : (this.system.damageReduction?.total ?? 0);
    const damageDealt = Math.max(0, Math.round(rawAmount) - dr);

    const hp = this.system.resources.hp;
    const hpMax = hp.max ?? hp.value;
    const hpBefore = hp.value;
    const hpAfter = Math.max(0, Math.min(hpMax, hpBefore - damageDealt));

    const threshold = this.system.breakThreshold?.total ?? Infinity;
    const beatsThreshold = damageDealt > 0 && damageDealt >= threshold;

    const updateData = { "system.resources.hp.value": hpAfter };

    let gaugeShifted = false;
    if (beatsThreshold) {
      const currentGauge = this.system.breakGauge.value;
      const nextGauge = Math.min(5, currentGauge + 1);
      if (nextGauge !== currentGauge) {
        updateData["system.breakGauge.value"] = nextGauge;
        gaugeShifted = true;
      }
    }

    await this.update(updateData);

    return {
      rawAmount,
      damageReduction: dr,
      damageDealt,
      hpBefore,
      hpAfter,
      beatsThreshold,
      gaugeShifted,
      lethalRisk: beatsThreshold && (hpBefore <= 0 || hpAfter <= 0)
    };
  }

  /**
   * Drain a flat amount of this actor's MP (e.g. Scamp's Nocturne,
   * Chapter 9's bardic performance that drains an enemy's mana) — a
   * plain subtraction, clamped to 0, with no Damage Reduction or Break
   * Gauge interaction (the book only describes those for HP damage).
   *
   * @param {number} rawAmount  The rolled amount to remove.
   * @returns {Promise<{rawAmount:number, mpBefore:number, mpAfter:number, mpLost:number}>}
   */
  async applyMpLoss(rawAmount) {
    const mp = this.system.resources.mp;
    const mpBefore = mp.value;
    const mpAfter = Math.max(0, mpBefore - Math.max(0, Math.round(rawAmount)));
    await this.update({ "system.resources.mp.value": mpAfter });
    return { rawAmount, mpBefore, mpAfter, mpLost: mpBefore - mpAfter };
  }

  /**
   * Apply healing to this actor's HP, clamped to max. Symmetric to
   * applyDamage, but with no Damage Reduction or Break Gauge
   * interaction — healing isn't damage, and the book never describes
   * either applying to it.
   * @param {number} rawAmount  The amount of HP to restore.
   * @returns {Promise<{rawAmount:number, hpBefore:number, hpAfter:number, hpHealed:number}>}
   */
  async applyHealing(rawAmount) {
    const hp = this.system.resources.hp;
    const hpBefore = hp.value;
    const hpAfter = Math.min(hp.max, hpBefore + Math.max(0, Math.round(rawAmount)));
    await this.update({ "system.resources.hp.value": hpAfter });
    return { rawAmount, hpBefore, hpAfter, hpHealed: hpAfter - hpBefore };
  }

  /**
   * Restore a flat amount of this actor's MP, clamped to max. Symmetric
   * to applyMpLoss.
   * @param {number} rawAmount  The amount of MP to restore.
   * @returns {Promise<{rawAmount:number, mpBefore:number, mpAfter:number, mpRecovered:number}>}
   */
  async applyMpRecovery(rawAmount) {
    const mp = this.system.resources.mp;
    const mpBefore = mp.value;
    const mpAfter = Math.min(mp.max, mpBefore + Math.max(0, Math.round(rawAmount)));
    await this.update({ "system.resources.mp.value": mpAfter });
    return { rawAmount, mpBefore, mpAfter, mpRecovered: mpAfter - mpBefore };
  }

  /**
   * Take a Second Wind (Chapter 10, p.164-165): a minor action, usable
   * only while at or below half max HP, that heals max(Vit score, 1/4
   * max HP) HP, plus this actor's configured secondWind.bonusHp (see
   * that field's own comment in actor-character.mjs for how to reflect
   * talents/racial traits this system doesn't automatically detect).
   * Refuses (with a notification, taking no action and healing
   * nothing) if the actor is above half HP, has no daily uses left, or
   * — while secondWind.unlimitedPerEncounter is off and a combat is
   * active — has already used one this encounter.
   * @returns {Promise<{hpBefore:number, hpAfter:number, hpHealed:number}|null>}
   */
  async takeSecondWind() {
    const system = this.system;
    const hp = system.resources.hp;
    const sw = system.secondWind;

    if (hp.value > Math.floor(hp.max / 2)) {
      ui.notifications?.warn(game.i18n.format("LASTARC.SecondWindTooHealthy", { name: this.name }));
      return null;
    }
    if (sw.usedToday >= sw.maxPerDay) {
      ui.notifications?.warn(game.i18n.format("LASTARC.SecondWindNoneLeftToday", { name: this.name }));
      return null;
    }
    if (game.combat && !sw.unlimitedPerEncounter && sw.usedThisEncounter >= 1) {
      ui.notifications?.warn(game.i18n.format("LASTARC.SecondWindNoneLeftEncounter", { name: this.name }));
      return null;
    }

    const spent = await this.spendAction("minor");
    if (!spent) {
      ui.notifications?.warn(game.i18n.format("LASTARC.NoActionAvailable", {
        name: game.i18n.localize("LASTARC.SecondWind"),
        category: game.i18n.localize(LAST_ARC.actionCategories.minor)
      }));
      return null;
    }

    const vitScore = system.attributes.vit.value;
    const quarterMax = Math.floor(hp.max / 4);
    const healAmount = Math.max(vitScore, quarterMax) + (sw.bonusHp ?? 0);

    const result = await this.applyHealing(healAmount);
    await this.update({
      "system.secondWind.usedToday": sw.usedToday + 1,
      "system.secondWind.usedThisEncounter": sw.usedThisEncounter + 1
    });

    const content = `<div class="last-arc-attack"><strong>${game.i18n.localize("LASTARC.SecondWind")}</strong>`
      + `<div class="attack-note">${game.i18n.format("LASTARC.SecondWindHealed", {
          name: this.name, amount: result.hpHealed, hpAfter: result.hpAfter, hpMax: hp.max
        })}</div></div>`;
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content });

    return result;
  }

  /**
   * Rest & Recovery (Chapter 10, p.164-165): out-of-combat downtime
   * healing. Restores (Vit modifier + level) x hours HP and (Mnd
   * modifier + level) x hours MP; resting more than 8 hours within a
   * 24-hour period yields no additional benefit, so the hours actually
   * applied are capped at 8. An 8+ hour rest also restores all per-day
   * abilities this system tracks (currently: Second Wind's daily use
   * count).
   *
   * The book also denies HP recovery here to a character suffering a
   * persistent condition or status effect that directly impacts HP or
   * MP (disease, poison, etc.) — this system doesn't track a
   * detectable "persistent" flag for that, so a GM should skip or
   * adjust this call by hand for an affected character.
   *
   * @param {number} hours  Hours spent resting.
   * @returns {Promise<{hpHealed:number, mpRecovered:number, hoursApplied:number, fullDay:boolean}>}
   */
  async restAndRecover(hours) {
    const cappedHours = Math.max(0, Math.min(8, Math.round(hours) || 0));
    const system = this.system;
    const level = system.details.level;
    const vitMod = system.attributes.vit.mod;
    const mndMod = system.attributes.mnd.mod;

    const hpAmount = Math.max(0, (vitMod + level) * cappedHours);
    const mpAmount = Math.max(0, (mndMod + level) * cappedHours);

    const hpResult = hpAmount > 0
      ? await this.applyHealing(hpAmount)
      : { hpHealed: 0, hpAfter: system.resources.hp.value };
    const mpResult = mpAmount > 0
      ? await this.applyMpRecovery(mpAmount)
      : { mpRecovered: 0, mpAfter: system.resources.mp.value };

    const fullDay = cappedHours >= 8;
    if (fullDay && system.secondWind.usedToday > 0) {
      await this.update({ "system.secondWind.usedToday": 0 });
    }

    const content = `<div class="last-arc-attack"><strong>${game.i18n.localize("LASTARC.RestAndRecovery")}</strong>`
      + `<div class="attack-note">${game.i18n.format("LASTARC.RestRecovered", {
          name: this.name, hours: cappedHours, hp: hpResult.hpHealed, mp: mpResult.mpRecovered
        })}</div>`
      + (fullDay ? `<div class="attack-note">${game.i18n.format("LASTARC.RestFullDay", { name: this.name })}</div>` : "")
      + `</div>`;
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this }), content });

    return { hpHealed: hpResult.hpHealed, mpRecovered: mpResult.mpRecovered, hoursApplied: cappedHours, fullDay };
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

  /**
   * Create a new sub-grouping within the "Off Person" tab — its own
   * horizontal-rule-separated block of items, alongside Off Person's own
   * general/unsorted bucket (e.g. "Camp", "My Horse", "Home Chest").
   * @param {string} [label]
   */
  async addDivider(label = "New Divider") {
    const dividers = this.system.dividers.map(d => ({ ...d }));
    dividers.push({ id: foundry.utils.randomID(), label });
    await this.update({ "system.dividers": dividers });
  }

  /**
   * Rename an existing Divider. A blank label is ignored rather than
   * saved, so clearing the text field by accident doesn't leave the
   * divider unlabeled.
   * @param {string} id
   * @param {string} label
   */
  async renameDivider(id, label) {
    if (!label) return;
    const dividers = this.system.dividers.map(d => (d.id === id ? { ...d, label } : d));
    await this.update({ "system.dividers": dividers });
  }

  /**
   * Delete a Divider (a sub-grouping within Off Person). Anything filed
   * under it (directly, or as a Bag whose contents were relying on the
   * Bag's own Divider) moves back to Off Person's own general bucket —
   * not all the way back to Personal, since it's still not on the
   * character's person — so nothing is left pointing at a Divider that
   * no longer exists.
   * @param {string} id
   */
  async deleteDivider(id) {
    const affected = this.items.filter(i => (i.system.dividerId ?? "") === id);
    if (affected.length) {
      await this.updateEmbeddedDocuments(
        "Item",
        affected.map(i => ({ _id: i.id, "system.dividerId": OFF_PERSON_DIVIDER_ID }))
      );
    }
    const dividers = this.system.dividers.filter(d => d.id !== id);
    await this.update({ "system.dividers": dividers });
  }
}
